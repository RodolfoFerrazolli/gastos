// =====================================================================
//  v26: VÍDEO DE INTRODUÇÃO ("🎬 Como usar o app")
//  O vídeo (720p, ~6 MB) fica no GitHub, junto do app, mas NÃO entra no pacote do app (sw.js): só é baixado
//  quando a pessoa quer assistir. Baixado uma vez, fica guardado no celular (num cache só dele, 'video-intro',
//  que a atualização do app não apaga) e abre até sem internet. Só sai pelo 🧹 Limpar dados.
//  Quem acaba de criar a conta recebe o convite "Quer assistir a um vídeo de introdução?".
// =====================================================================
const Video = (() => {
  const App = () => window.App;
  const $ = (id) => document.getElementById(id);
  const ARQUIVO = 'video-intro.mp4';
  const CAPA = 'video-capa.jpg';
  const CACHE = Base.video; // 'video-intro' (o app de teste tem o dele)
  const VERSAO_VIDEO = '1'; // mudou o vídeo? aumente: o celular baixa o novo
  const TAMANHO = 6004417;  // bytes (se o servidor não disser o tamanho)
  const DURACAO = '2:51';
  let player = null;  // { el, url }
  let baixando = null; // AbortController

  const chave = () => new URL(ARQUIVO + '?v=' + VERSAO_VIDEO, Base.raiz).href;
  function mb(bytes) { return (bytes / 1e6).toFixed(1).replace('.', ',') + ' MB'; } // como o celular mostra (6,0 MB)
  const tamanhoTexto = () => Math.round(TAMANHO / 1e6) + ' MB';

  async function guardado() {
    try {
      if (!('caches' in window)) return null;
      const c = await caches.open(CACHE);
      return (await c.match(chave())) || null;
    } catch (e) { return null; }
  }
  /** Tamanho do vídeo guardado neste celular (0 = não está). */
  async function tamanho() {
    const r = await guardado();
    if (!r) return 0;
    return Number(r.headers.get('content-length')) || TAMANHO;
  }
  async function apagar() {
    try { await caches.delete(CACHE); } catch (e) { /* segue */ }
  }

  // ---------------- convite logo depois de criar a conta ----------------
  async function oferecer(nome, tentativas = 0) {
    // espera a tela inicial ficar livre (sem outra janela aberta)
    if (tentativas < 20 && (App().telaAtual() !== 'inicio' || $('dialogo').firstElementChild)) {
      setTimeout(() => oferecer(nome, tentativas + 1), 700);
      return;
    }
    if (App().telaAtual() !== 'inicio' || $('dialogo').firstElementChild) return;
    const primeiro = String(nome || '').trim().split(/\s+/)[0] || '';
    const html = '<div class="fundo-dialogo"><div class="dialogo intro-video" role="dialog" aria-label="Vídeo de introdução">' +
      `<div class="iv-capa"><img src="${CAPA}" alt=""><span class="pl">▶</span><span class="du">${DURACAO}</span></div>` +
      `<h2>👋 Olá${primeiro ? ', ' + App().esc(primeiro) : ''}!</h2>` +
      '<p>Quer assistir a um <b>vídeo de introdução</b>? Em menos de 3 minutos ele mostra como usar o app e lançar os gastos por <b>voz</b>, <b>foto</b>, <b>arquivo</b> e <b>texto</b>.</p>' +
      `<span class="iv-nota">${tamanhoTexto()} · baixa uma vez e fica no celular</span>` +
      '<div class="botoes"><button class="botao primario" type="button" id="iv-assistir">▶ Assistir</button><button class="botao" type="button" id="iv-depois">Agora não</button></div></div></div>';
    const depois = () => App().toast('Quando quiser, o vídeo fica em Configurações › 🎬 Como usar o app.', 6000);
    App().abrirDialogo(html, depois);
    $('iv-assistir').onclick = () => { App().fecharDialogo({ passar: true }); assistir({ veioDoDialogo: true }); };
    $('iv-depois').onclick = () => { App().fecharDialogo(); depois(); };
  }

  // ---------------- assistir (baixa se ainda não está no celular) ----------------
  async function assistir({ veioDoDialogo = false } = {}) {
    const r = await guardado();
    if (r) { abrirPlayer(await r.blob()); return; }
    if (navigator.onLine === false) { semInternet(veioDoDialogo); return; }
    const blob = await baixar();
    if (blob) abrirPlayer(blob);
  }

  function semInternet() {
    const html = '<div class="fundo-dialogo"><div class="dialogo" role="dialog"><h2>📶 Sem internet</h2>' +
      `<p>Para assistir pela primeira vez, o vídeo (${tamanhoTexto()}) precisa ser baixado. Conecte-se à internet (Wi-Fi ou dados móveis) e tente de novo.</p>` +
      '<p>Depois de baixado, ele abre mesmo sem internet.</p>' +
      '<div class="botoes"><button class="botao primario" type="button" id="iv-entendi">Entendi</button></div></div></div>';
    App().abrirDialogo(html, () => {});
    $('iv-entendi').onclick = () => App().fecharDialogo();
  }

  /** Baixa com a porcentagem e os MB; devolve o vídeo (Blob) ou null (cancelou ou falhou). */
  async function baixar() {
    const ctrl = new AbortController();
    baixando = ctrl;
    let cancelou = false;
    const html = '<div class="fundo-dialogo"><div class="dialogo iv-baixando" role="dialog" aria-label="Baixando o vídeo"><h2>🎬 Como usar o app</h2>' +
      `<div class="iv-capa"><img src="${CAPA}" alt=""></div>` +
      '<p>Baixando o vídeo…</p><p class="iv-pc" id="iv-pc">0%</p><div class="iv-barra"><i id="iv-barra" style="width:0%"></i></div>' +
      `<span class="iv-mb" id="iv-mb">0,0 de ${mb(TAMANHO)}</span><p class="iv-lento oculto" id="iv-lento">🐢 A internet está lenta: pode levar alguns minutos.</p>` +
      '<div class="botoes"><button class="botao" type="button" id="iv-cancelar">Cancelar</button></div></div></div>';
    App().abrirDialogo(html, () => { cancelou = true; ctrl.abort(); });
    $('iv-cancelar').onclick = () => { cancelou = true; ctrl.abort(); App().fecharDialogo(); };
    const inicio = Date.now();
    let recebido = 0;
    let total = TAMANHO;
    const mostrar = () => {
      if (!$('iv-pc')) return;
      const pc = Math.min(100, Math.floor(recebido / total * 100));
      $('iv-pc').textContent = pc + '%';
      $('iv-barra').style.width = pc + '%';
      $('iv-mb').textContent = `${mb(recebido)} de ${mb(total)}`;
      // lenta: no ritmo de agora, vai passar de 1 minuto
      const seg = (Date.now() - inicio) / 1000;
      const lenta = seg > 4 && recebido / seg * 60 < total - recebido;
      $('iv-lento').classList.toggle('oculto', !lenta);
    };
    try {
      const resp = await fetch(ARQUIVO + '?v=' + VERSAO_VIDEO, { signal: ctrl.signal, cache: 'no-store' });
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      total = Number(resp.headers.get('content-length')) || TAMANHO;
      const partes = [];
      if (resp.body && resp.body.getReader) {
        const leitor = resp.body.getReader();
        for (;;) {
          const { done, value } = await leitor.read();
          if (done) break;
          partes.push(value);
          recebido += value.length;
          mostrar();
        }
      } else {
        partes.push(new Uint8Array(await resp.arrayBuffer()));
        recebido = total;
      }
      recebido = Math.max(recebido, 1);
      total = recebido;
      mostrar();
      const blob = new Blob(partes, { type: 'video/mp4' });
      try {
        const c = await caches.open(CACHE);
        await c.put(chave(), new Response(blob, { headers: { 'Content-Type': 'video/mp4', 'Content-Length': String(blob.size) } }));
      } catch (e) { /* sem espaço para guardar: assiste assim mesmo (baixa de novo da próxima vez) */ }
      if ($('iv-pc')) App().fecharDialogo({ passar: true });
      return blob;
    } catch (e) {
      if (cancelou) return null;
      if ($('iv-pc')) App().fecharDialogo();
      if (navigator.onLine === false) { semInternet(); return null; }
      App().toast('Não deu para baixar o vídeo agora. Confira a internet e tente de novo.', 5000);
      return null;
    } finally {
      baixando = null;
    }
  }

  // ---------------- player em tela cheia ----------------
  function abrirPlayer(blob) {
    fechar();
    const url = URL.createObjectURL(blob); // pelo blob dá para adiantar e voltar o vídeo à vontade
    const el = document.createElement('div');
    el.className = 'iv-player';
    el.id = 'iv-player';
    el.innerHTML = `<video src="${url}" controls playsinline autoplay preload="auto"></video><button class="fx" type="button" aria-label="Fechar">✕</button>`;
    document.body.appendChild(el);
    document.body.classList.add('sem-rolagem');
    player = { el, url };
    el.querySelector('.fx').onclick = () => fecharPeloBotao();
    App().abrirCamada('video');
    const v = el.querySelector('video');
    const tocar = v.play();
    if (tocar && tocar.catch) tocar.catch(() => { /* o celular pediu um toque para tocar: o botão ▶ do vídeo aparece */ });
  }
  function aberto() { return !!player; }
  function fechar() {
    if (!player) return;
    const v = player.el.querySelector('video');
    try { v.pause(); v.removeAttribute('src'); v.load(); } catch (e) { /* segue */ }
    player.el.remove();
    URL.revokeObjectURL(player.url);
    player = null;
    document.body.classList.remove('sem-rolagem');
  }
  function fecharPeloBotao() {
    if (!player) return;
    fechar();
    App().fecharCamada();
  }

  return { oferecer, assistir, aberto, fechar, tamanho, apagar, guardado, mb, emDownload: () => !!baixando };
})();
