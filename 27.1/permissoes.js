// =====================================================================
//  PERMISSÕES (VX2): câmera, microfone e localização
//  Quem pergunta é sempre o celular: nenhum app consegue permitir sozinho.
//  - Na primeira vez que a pessoa entra neste celular, uma tela mostra as
//    três e um botão pede tudo de uma vez.
//  - Negou a câmera ou o microfone: ao usar, o app explica e mostra o botão
//    do próprio Chrome (<camera>, <microphone>), que pergunta de novo mesmo
//    para quem escolheu "Nunca permitir".
//  - Negou a localização: nenhum aviso. O recado fica no botão da
//    localização do lançamento, e é ali que dá para permitir (<geolocation>).
//  - Onde esses botões não existem (iPhone, Chrome antigo): o app tenta
//    pedir de novo e mostra o caminho.
// =====================================================================
const Permissoes = (() => {
  const TIPOS = {
    camera: { ic: '📷', nome: 'Câmera', para: 'Fotografar as notas e ler o QR Code', falta: 'Sem ela, não dá para fotografar.', classe: 'HTMLCameraElement' },
    microphone: { ic: '🎤', nome: 'Microfone', para: 'Lançar falando', falta: 'Sem ele, não dá para lançar falando.', classe: 'HTMLMicrophoneElement', o: true },
    geolocation: { ic: '📍', nome: 'Localização', para: 'Guardar onde foi cada gasto', falta: 'Sem ela, o lançamento fica sem o lugar.', classe: 'HTMLGeolocationElement' }
  };
  const ORDEM = ['camera', 'microphone', 'geolocation'];
  const lembrado = {};        // o que aconteceu nesta abertura (o iPhone não conta como está cada permissão)
  let gps = '';               // por que não deu a localização: '' (deu ou ainda não tentou) | negado | desligado | demorou
  const iphone = () => /iPhone|iPad|iPod/i.test(navigator.userAgent) || (/Macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  const app = () => window.App;

  /** 'sim', 'nao' (negada) ou 'falta' (o celular ainda vai perguntar). */
  async function estado(t) {
    try {
      const r = await navigator.permissions.query({ name: t });
      if (r.state === 'granted') return 'sim';
      if (r.state === 'denied') return 'nao';
    } catch (e) { /* este navegador não conta */ }
    return lembrado[t] || 'falta';
  }
  const parar = (fluxo) => { if (fluxo) fluxo.getTracks().forEach((x) => { try { x.stop(); } catch (e) { /* já parou */ } }); };
  async function pedirMidia(quais) {
    try {
      parar(await navigator.mediaDevices.getUserMedia({ video: quais.includes('camera'), audio: quais.includes('microphone') }));
      quais.forEach((t) => { lembrado[t] = 'sim'; });
      return true;
    } catch (e) {
      const negou = !!e && (e.name === 'NotAllowedError' || e.name === 'SecurityError');
      // celular sem câmera ou sem microfone: pede um de cada vez
      if (!negou && quais.length > 1) { let ok = true; for (const t of quais) ok = (await pedirMidia([t])) && ok; return ok; }
      quais.forEach((t) => { lembrado[t] = 'nao'; });
      return false;
    }
  }
  async function pedirGps() {
    const p = await app().obterLocalizacao(20000);
    lembrado.geolocation = p ? 'sim' : gps === 'negado' ? 'nao' : 'falta';
    return p;
  }

  // ---- a localização: o motivo de não ter dado ----
  async function anotarGps(erro) {
    if (!erro) { gps = ''; return; }
    if (erro.code === 3) { gps = 'demorou'; return; }
    gps = erro.code === 1 && (await estado('geolocation')) !== 'sim' ? 'negado' : 'desligado'; // permitida, mas a localização do celular está desligada
  }
  const RECADOS = {
    negado: ['O GPS não foi permitido neste app', 'Toque para permitir ou escolher o lugar'],
    desligado: ['A localização do celular está desligada', 'Ligue e toque aqui, ou escolha o lugar'],
    demorou: ['O GPS demorou para responder', 'Toque para tentar de novo ou escolher o lugar']
  };
  /** O recado do botão da localização ({ titulo, linha }) ou null se não houve problema. */
  const recadoGps = () => (RECADOS[gps] ? { titulo: RECADOS[gps][0], linha: RECADOS[gps][1] } : null);

  // ---- o botão que pergunta de novo ----
  /**
   * Coloca em "onde" o botão que pede a permissão. No Chrome é o botão dele mesmo (só ele consegue perguntar de novo depois de negado);
   * nos outros, um botão do app. aoDar(posição) = deu certo; aoNegar() = continua sem.
   */
  function botao(onde, t, aoDar, aoNegar) {
    onde.innerHTML = '';
    const T = TIPOS[t];
    if (window[T.classe]) {
      const b = document.createElement(t);
      b.className = 'perm-chrome';
      if (t === 'geolocation') {
        b.setAttribute('accuracymode', 'precise');
        b.addEventListener('location', () => {
          if (b.position) { gps = ''; lembrado[t] = 'sim'; const c = b.position.coords; aoDar({ lat: c.latitude, lng: c.longitude, precisao: Math.round(c.accuracy) }); return; }
          anotarGps(b.error || { code: 2 }).then(aoNegar);
        });
        b.addEventListener('promptdismiss', () => aoNegar());
      } else {
        b.addEventListener('track', () => { if (b.track) b.track.stop(); lembrado[t] = 'sim'; aoDar(); });
        b.addEventListener('cancel', () => aoNegar());
        b.addEventListener('error', () => aoNegar());
      }
      onde.appendChild(b);
      return;
    }
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'botao grande perm-verde';
    b.textContent = `${T.ic} Permitir ${T.o ? 'o' : 'a'} ${T.nome.toLowerCase()}`;
    b.onclick = async () => {
      b.disabled = true;
      const r = t === 'geolocation' ? await pedirGps() : await pedirMidia([t]);
      b.disabled = false;
      if (r) aoDar(r === true ? undefined : r); else aoNegar();
    };
    onde.appendChild(b);
  }
  /** O caminho para quando o celular não pergunta mais. */
  function caminho(t) {
    if (iphone()) return 'Se o iPhone não perguntar: feche o app, abra de novo e tente outra vez.';
    return `Se o celular não perguntar: abra o Chrome, toque em ⋮ › Configurações › Configurações do site › ${TIPOS[t].nome} e permita este app.`;
  }

  /** Tentou usar o que foi negado: explica e mostra o botão. Devolve true (a localização devolve a posição) se permitiu, ou false. */
  function relembrar(t) {
    const T = TIPOS[t];
    return new Promise((ok) => {
      app().abrirDialogo(`<div class="fundo-dialogo"><div class="dialogo perm-lembrar" role="dialog" aria-label="${T.nome} sem permissão"><span class="perm-ic" aria-hidden="true">${T.ic}</span>` +
        `<h2>${T.o ? 'O' : 'A'} ${T.nome.toLowerCase()} não foi ${T.o ? 'permitido' : 'permitida'}</h2><p>${T.falta} Toque no botão e escolha <b>Permitir</b>.</p><div class="perm-lugar"></div>` +
        `<p class="perm-caminho oculto">${caminho(t)}</p><button class="botao" type="button" id="perm-agora-nao">Agora não</button></div></div>`, () => ok(false), { fora: true });
      const d = document.getElementById('dialogo');
      botao(d.querySelector('.perm-lugar'), t, (pos) => { app().fecharDialogo(); ok(pos || true); }, () => { const c = d.querySelector('.perm-caminho'); if (c) c.classList.remove('oculto'); });
      document.getElementById('perm-agora-nao').onclick = () => { app().fecharDialogo(); ok(false); };
    });
  }

  // ---- a pessoa tocou num botão que usa o GPS ("Usar minha localização", "Estou aqui agora"...) ----
  /** A posição, ou null. Não foi permitido: explica e mostra o botão que pergunta de novo. Nos outros casos, diz o motivo. */
  async function gpsPedido(tempo = 15000) {
    const p = await app().obterLocalizacao(tempo);
    if (p) return p;
    if (gps === 'negado') { const r = await relembrar('geolocation'); return r && r !== true ? r : null; }
    app().toast(gps === 'desligado' ? 'A localização do celular está desligada. Ligue e tente de novo.' : gps === 'demorou' ? 'O GPS demorou para responder. Tente de novo.'
      : 'Não foi possível pegar a localização. Confira se o GPS está ligado.', 5000);
    return null;
  }
  /** O mesmo dentro de uma janela que já está aberta (ou do mapa): o motivo e o botão aparecem em "onde". */
  function caixaGps(onde, aoDar) {
    const rec = recadoGps();
    onde.innerHTML = `<div class="sem-gps-caixa"><b>🚫 ${rec ? rec.titulo : 'Não foi possível pegar a localização'}</b><p>${gps === 'negado' ? 'Toque no botão e escolha <b>Permitir</b>.'
      : gps === 'desligado' ? 'Ligue a localização do celular e toque no botão.' : 'Toque no botão para tentar de novo.'}</p><div class="perm-lugar"></div><small class="perm-caminho oculto">${caminho('geolocation')}</small></div>`;
    botao(onde.querySelector('.perm-lugar'), 'geolocation', (pos) => { onde.innerHTML = ''; aoDar(pos); },
      () => { const c = onde.querySelector('.perm-caminho'); if (c) c.classList.toggle('oculto', gps !== 'negado'); });
  }

  // ---- a primeira vez neste celular ----
  function linha(t, e) {
    const T = TIPOS[t];
    const sit = { sim: `<i class="sim">✓ ${T.o ? 'Permitido' : 'Permitida'}</i>`, nao: `<i class="nao">Não ${T.o ? 'permitido' : 'permitida'}</i>`, falta: '' }[e];
    return `<li class="perm-${e}"><span class="perm-ic" aria-hidden="true">${T.ic}</span><div><b>${T.nome}</b><small>${e === 'nao' ? T.falta : T.para}</small></div>${sit}</li>`;
  }
  async function primeiraVez({ nome = '' } = {}) {
    if (await Banco.lerConfig('permissoesPedidas', false)) return;
    const como = {};
    for (const t of ORDEM) como[t] = await estado(t);
    if (ORDEM.every(t => como[t] === 'sim')) { await Banco.gravarConfig('permissoesPedidas', true); return; }
    await new Promise((ok) => {
      const fim = () => { Banco.gravarConfig('permissoesPedidas', true).then(ok, ok); };
      app().abrirDialogo('<div class="fundo-dialogo perm-fundo"><div class="perm-tela" role="dialog" aria-label="Permissões"><div class="perm-topo"><span class="perm-mao" aria-hidden="true">👋</span>' +
        `<h2>Tudo pronto${nome ? ', ' + app().esc(nome.split(' ')[0]) : ''}!</h2><p id="perm-sub">Falta só permitir ${ORDEM.filter(t => como[t] !== 'sim').length === 1 ? 'uma coisa' : 'estas ' + ORDEM.filter(t => como[t] !== 'sim').length + ' coisas'} para o app funcionar inteiro.</p></div>` +
        `<ul class="perm-lista" id="perm-lista"></ul><p class="perm-dica" id="perm-dica">${iphone() ? 'O iPhone vai perguntar uma de cada vez. Toque em <b>Permitir</b>.'
          : 'O celular vai perguntar. Escolha <b>Permitir ao acessar o site</b>, para ele não perguntar de novo.'}</p>` +
        '<button class="botao grande perm-verde" type="button" id="perm-tudo">Permitir tudo</button><button class="perm-depois" type="button" id="perm-depois">Agora não</button></div></div>', fim);
      const $ = (id) => document.getElementById(id);
      const desenhar = () => { if ($('perm-lista')) $('perm-lista').innerHTML = ORDEM.map(t => linha(t, como[t])).join(''); };
      const sair = () => { app().fecharDialogo(); fim(); };
      desenhar();
      $('perm-depois').onclick = sair;
      $('perm-tudo').onclick = async () => {
        const b = $('perm-tudo');
        b.disabled = true;
        b.textContent = 'Responda à pergunta do celular…';
        const midia = ['camera', 'microphone'].filter(t => como[t] !== 'sim');
        if (midia.length) { await pedirMidia(midia); for (const t of midia) como[t] = await estado(t); desenhar(); }
        if (como.geolocation !== 'sim') { await pedirGps(); como.geolocation = await estado('geolocation'); desenhar(); }
        if (!$('perm-tudo')) return; // fechou pelo "voltar"
        const faltou = ORDEM.filter(t => como[t] !== 'sim');
        $('perm-sub').textContent = faltou.length ? 'Pode usar assim mesmo.' : 'Está tudo permitido.';
        $('perm-dica').innerHTML = faltou.length ? 'Quando você for usar o que ficou de fora, o app mostra o botão para permitir.' : '';
        $('perm-depois').classList.add('oculto');
        b.disabled = false;
        b.textContent = faltou.length ? 'Continuar' : 'Começar a usar';
        b.onclick = sair;
      };
    });
  }

  return { estado, botao, caminho, relembrar, gpsPedido, caixaGps, primeiraVez, anotarGps, recadoGps, motivoGps: () => gps };
})();
