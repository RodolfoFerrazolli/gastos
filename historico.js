// =====================================================================
//  v26: HISTÓRICO (Configurações › 🕘 Histórico)
//  Tudo o que foi feito ou mudado na conta, em ordem, de todos os celulares da conta, da IA e do organizador.
//  Fica no servidor (12 meses). Lançamento excluído: "↩ Restaurar". Alteração: "↩ Voltar como estava antes".
//  No "Ver lançamento" aparece o "🕘 Histórico deste lançamento".
//  O que só o celular sabe (configurações, Limpar dados) vai para o servidor na sincronização (evento()).
// =====================================================================
const Historico = (() => {
  const App = () => window.App;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => App().esc(s);
  const TELAS = ['historico'];
  const FILTROS = [['tudo', 'Tudo'], ['lanc', 'Lançamentos'], ['vei', 'Veículos'], ['lug', 'Localizações'], ['cfg', 'Configurações']];
  const GRUPO = { lancamento: 'lanc', contaFixa: 'lanc', registro: 'vei', veiculo: 'vei', lugar: 'lug', config: 'cfg', conta: 'cfg' };
  const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  const E = { itens: [], fim: true, aparelhos: {}, filtro: 'tudo', busca: '', carregando: false, erro: '', offlineDe: 0, meuAparelho: '' };

  function ehTela(t) { return TELAS.includes(t); }
  async function ir() { E.filtro = 'tudo'; E.busca = ''; App().mostrarTela('historico'); montarBase(); await carregar(); }
  async function mostrar() { App().mostrarTela('historico', { empilhar: false }); montarBase(); render(); if (!E.itens.length) carregar(); }

  function montarBase() {
    $('hs-busca').value = E.busca;
    $('hs-chips').innerHTML = FILTROS.map(([v, t]) => `<button type="button" class="chip${E.filtro === v ? ' on' : ''}" data-hs-f="${v}">${t}</button>`).join('');
  }

  async function carregar({ mais = false } = {}) {
    if (E.carregando) return;
    E.carregando = true;
    E.erro = '';
    if (!mais) render();
    try {
      const p = await Perfil.obter();
      E.meuAparelho = (p && p.aparelhoId) || '';
      const antes = mais && E.itens.length ? E.itens[E.itens.length - 1].quando : 0;
      const r = await Api.chamar('historico', antes ? { antes } : {}, { tempoMs: 30000 });
      E.itens = mais ? E.itens.concat(r.itens || []) : (r.itens || []);
      E.fim = r.fim !== false;
      E.aparelhos = Object.assign({}, E.aparelhos, r.aparelhos || {});
      E.offlineDe = 0;
      if (!mais) try { await Banco.gravarConfig('histCache', { em: Date.now(), itens: E.itens.slice(0, 300), aparelhos: E.aparelhos, fim: E.fim }); } catch (e) { /* opcional */ }
    } catch (e) {
      if (e && e.codigo === 'acao_desconhecida') E.erro = 'O histórico precisa do servidor atualizado (servidor v25). Avise o organizador.';
      else if (!mais) {
        const c = await Banco.lerConfig('histCache', null).catch(() => null);
        if (c && c.itens && c.itens.length) { E.itens = c.itens; E.aparelhos = c.aparelhos || {}; E.fim = true; E.offlineDe = c.em; }
        else E.erro = Api.eErroGeral(e) ? 'Sem internet agora. O histórico fica no servidor: conecte-se e tente de novo.' : (e.message || 'Não deu para abrir o histórico.');
      } else App().toast(e.message || 'Não deu para carregar mais.', 4000);
    } finally {
      E.carregando = false;
    }
    if (App().telaAtual() === 'historico') render();
  }

  // ---------------- textos ----------------
  function hora(ms) { return new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); }
  function ddmm(d) { return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0'); }
  function tituloDia(ms) {
    const d = new Date(ms);
    const hoje = new Date();
    const ontem = new Date(Date.now() - 86400000);
    const ano = d.getFullYear() !== hoje.getFullYear() ? '/' + d.getFullYear() : '';
    const base = `${DIAS[d.getDay()]}, ${ddmm(d)}${ano}`;
    if (d.toDateString() === hoje.toDateString()) return 'Hoje · ' + base;
    if (d.toDateString() === ontem.toDateString()) return 'Ontem · ' + base;
    return base;
  }
  function nomeAparelho(h) {
    if (h.quem === 'IA') return '';
    if (h.quem === 'organizador') return 'organizador';
    if (!h.aparelhoId) return '';
    const n = String(E.aparelhos[h.aparelhoId] || '').trim();
    if (h.aparelhoId === E.meuAparelho) return n ? n.slice(0, 16) : 'este celular';
    return (n || 'outro celular').slice(0, 16);
  }
  function icone(h) {
    const t = h.titulo || '';
    if (h.tipo === 'ia') return ['✨', 'c-ia'];
    if (h.tipo === 'excluiu') return ['🗑️', 'c-ex'];
    if (h.tipo === 'restaurou') return ['♻️', 'c-novo'];
    if (h.tipo === 'desfez') return ['↩️', 'c-ed'];
    if (h.tipo === 'conferiu') return ['✅', 'c-ed'];
    if (h.tipo === 'aparelho') return ['📱', 'c-cfg'];
    if (h.tipo === 'cfg') return [/limp/i.test(t) ? '🧹' : /câmera|lente/i.test(t) ? '📷' : '⚙️', 'c-cfg'];
    if (h.objeto === 'lugar') return ['📍', 'c-lug'];
    if (h.objeto === 'contaFixa') return ['📌', h.tipo === 'novo' ? 'c-novo' : 'c-ed'];
    if (h.objeto === 'veiculo') return ['🚗', 'c-vei'];
    if (h.objeto === 'registro') {
      if (h.tipo === 'alterou') return ['✏️', 'c-ed'];
      return [/Abastec/.test(t) ? '⛽' : /Manuten/.test(t) ? '🔧' : /Seguro/.test(t) ? '🛡️' : /IPVA/.test(t) ? '🏛️' : /Licenc/.test(t) ? '📄' : /Multa/.test(t) ? '🚨' : /Foto/.test(t) ? '📷' : '📦', 'c-vei'];
    }
    if (h.tipo === 'alterou') return ['✏️', 'c-ed'];
    if (h.tipo === 'novo') return [/voz/.test(t) ? '🎤' : /foto/.test(t) ? '📷' : /arquivo/.test(t) ? '📄' : /QR/.test(t) ? '🔳' : /conta fixa/.test(t) ? '📌' : '⌨️', 'c-novo'];
    return ['•', 'c-cfg'];
  }
  function difHtml(det, max = 3) {
    if (!det || !det.length) return '';
    const linhas = det.slice(0, max).map(d => `${esc(d.l)}: <s>${esc(d.a)}</s> → <b>${esc(d.d)}</b>`);
    if (det.length > max) linhas.push(`e mais ${det.length - max}…`);
    return `<div class="dif">${linhas.join('<br>')}</div>`;
  }
  const podeRestaurar = (h) => h.tipo === 'excluiu' && (h.objeto === 'lancamento' || h.objeto === 'registro');
  const podeDesfazer = (h) => h.tipo === 'alterou' && (h.objeto === 'lancamento' || h.objeto === 'registro') && h.detalhes && h.detalhes.length;

  function normal(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  function filtrados() {
    const b = normal(E.busca).trim();
    const bNum = b.replace(/\s/g, '');
    return E.itens.filter((h) => {
      if (E.filtro !== 'tudo' && GRUPO[h.objeto] !== E.filtro) return false;
      if (!b) return true;
      const tudo = normal([h.titulo, h.resumo].concat((h.detalhes || []).map(d => d.l + ' ' + d.a + ' ' + d.d)).join(' '));
      return tudo.includes(b) || (bNum && tudo.replace(/\s/g, '').includes(bNum));
    });
  }

  function render() {
    const el = $('hs-corpo');
    if (!el) return;
    if (E.carregando && !E.itens.length) { el.innerHTML = '<p class="hs-fim">Carregando o histórico…</p>'; return; }
    if (E.erro) { el.innerHTML = `<p class="hs-vazio">${esc(E.erro)}</p><div class="botoes"><button class="botao" type="button" id="hs-tentar">Tentar de novo</button></div>`; return; }
    const lista = filtrados();
    let html = E.offlineDe ? `<p class="hs-off">📶 Sem internet: mostrando o histórico de ${new Date(E.offlineDe).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}.</p>` : '';
    if (!lista.length) {
      html += `<p class="hs-vazio">${E.itens.length ? 'Nada encontrado com esse filtro.' : 'Ainda não há nada no histórico.'}</p>`;
    } else {
      let dia = '';
      lista.forEach((h) => {
        const d = new Date(h.quando).toDateString();
        if (d !== dia) { dia = d; html += `<div class="hs-dia">${esc(tituloDia(h.quando))}</div>`; }
        const [ic, cor] = icone(h);
        const ap = nomeAparelho(h);
        html += `<div class="hs-it" data-hs="${esc(h.id)}"><span class="hs-ic ${cor}">${ic}</span><div class="hs-tx"><b>${esc(h.titulo)}</b>` +
          (h.resumo ? `<span class="sub">${esc(h.resumo)}</span>` : '') + difHtml(h.detalhes) +
          (podeRestaurar(h) ? `<div class="hs-res"><button class="botao" type="button" data-hs-res="${esc(h.id)}">↩ Restaurar</button></div>` : '') +
          `</div><div class="hs-hr">${hora(h.quando)}${ap ? `<br><span class="ap">${esc(ap)}</span>` : ''}</div></div>`;
      });
    }
    if (!E.fim && !E.offlineDe) html += `<div class="botoes"><button class="botao" type="button" id="hs-mais"${E.carregando ? ' disabled' : ''}>${E.carregando ? 'Carregando…' : 'Mostrar mais'}</button></div>`;
    html += '<div class="hs-fim">Mostrando os últimos 12 meses</div>';
    el.innerHTML = html;
  }

  // ---------------- detalhe ----------------
  async function existeLocal(h) {
    if (h.objeto === 'lancamento') { const l = await Banco.obter('lancamentos', h.objetoId); return !!(l && !l.excluido); }
    if (h.objeto === 'registro') { const r = await Banco.obter('registros', h.objetoId); return !!(r && !r.excluido); }
    return false;
  }
  async function detalhe(h) {
    const [ic] = icone(h);
    const ap = nomeAparelho(h);
    const d = new Date(h.quando);
    const quem = h.quem === 'IA' ? 'pela IA' : h.quem === 'organizador' ? 'pelo organizador' : h.aparelhoId === E.meuAparelho ? `neste celular${ap && ap !== 'este celular' ? ' (' + esc(ap) + ')' : ''}` : (ap ? 'no ' + esc(ap) : '');
    const tab = h.detalhes && h.detalhes.length
      ? '<table class="hs-tab"><tr><th></th><th>Antes</th><th>Depois</th></tr>' +
        h.detalhes.map(x => `<tr><td>${esc(x.l)}</td><td class="a">${esc(x.a)}</td><td class="d">${esc(x.d)}</td></tr>`).join('') + '</table>'
      : (h.resumo ? `<p>${esc(h.resumo)}</p>` : '');
    const abrir = await existeLocal(h);
    const nomeObj = h.objeto === 'registro' ? 'o gasto' : 'o lançamento';
    const html = '<div class="fundo-dialogo"><div class="dialogo hs-det" role="dialog">' +
      `<h3>${ic} ${esc(h.titulo)}</h3><div class="q">${ddmm(d)} às ${hora(h.quando)}${quem ? ' · ' + quem : ''}</div>${tab}` +
      '<div class="botoes coluna">' +
      (abrir ? `<button class="botao primario" type="button" id="hs-abrir">Abrir ${nomeObj}</button>` : '') +
      (podeDesfazer(h) ? '<button class="botao" type="button" id="hs-desfazer">↩ Voltar como estava antes</button>' : '') +
      (podeRestaurar(h) ? '<button class="botao primario" type="button" id="hs-restaurar">↩ Restaurar</button>' : '') +
      '<button class="botao" type="button" id="hs-fechar">Fechar</button></div></div></div>';
    App().abrirDialogo(html, () => {}, { fora: true });
    $('hs-fechar').onclick = () => App().fecharDialogo();
    if ($('hs-abrir')) $('hs-abrir').onclick = () => { App().fecharDialogo(); App().quandoHistoricoPronto(() => App().abrirVer({ tipo: h.objeto === 'registro' ? 'reg' : 'lanc', id: h.objetoId })); };
    if ($('hs-desfazer')) $('hs-desfazer').onclick = () => { App().fecharDialogo(); App().quandoHistoricoPronto(() => desfazer(h)); };
    if ($('hs-restaurar')) $('hs-restaurar').onclick = () => { App().fecharDialogo(); App().quandoHistoricoPronto(() => restaurar(h)); };
  }

  async function acaoNoServidor(acao, h, textoOk) {
    App().toast('Um instante…', 30000);
    try {
      await Sync.enviarTudoAgora().catch(() => null); // o que está esperando o envio vai antes (para comparar com o mais novo)
      await Api.chamar(acao, { histId: h.id });
      await Sync.sincronizar({ somenteBaixar: true });
      App().toast(textoOk, 4000);
      await carregar();
      return true;
    } catch (e) {
      $('toast').classList.add('oculto');
      await App().avisar(Api.eErroGeral(e) ? 'Sem internet agora. Conecte-se e tente de novo.' : (e.message || 'Não deu certo.'));
      return false;
    }
  }
  async function desfazer(h) {
    const lista = h.detalhes.map(d => `<li>${esc(d.l)}: volta para <b>${esc(d.a)}</b></li>`).join('');
    const ok = await App().escolher(`<h2>↩ Voltar como estava antes?</h2><ul class="hs-ul">${lista}</ul>`, [{ valor: 'sim', texto: 'Voltar', classe: 'primario' }, { valor: 'nao', texto: 'Cancelar' }], { html: true });
    if (ok !== 'sim') return;
    await acaoNoServidor('histDesfazer', h, 'Pronto: voltou como estava antes.');
  }
  async function restaurar(h) {
    await acaoNoServidor('histRestaurar', h, h.objeto === 'registro' ? 'Pronto: o gasto voltou.' : 'Pronto: o lançamento voltou.');
  }

  // ---------------- "🕘 Histórico deste lançamento" (Ver lançamento) ----------------
  async function secaoVer(id, el) {
    if (!el || !id) return;
    let itens = [];
    try {
      const r = await Api.chamar('historico', { objetoId: id, limite: 30 }, { tempoMs: 15000 });
      itens = r.itens || [];
      E.aparelhos = Object.assign({}, E.aparelhos, r.aparelhos || {});
    } catch (e) { return; } // sem internet ou servidor antigo: a seção não aparece
    if (!itens.length || !el.isConnected) return;
    const p = await Perfil.obter();
    E.meuAparelho = (p && p.aparelhoId) || E.meuAparelho;
    itens.sort((a, b) => a.quando - b.quando);
    const linha = (h) => {
      const d = new Date(h.quando);
      let tx = h.titulo;
      if (h.detalhes && h.detalhes.length) tx = h.detalhes.map(x => `${x.l}: ${x.a} → ${x.d}`).join(' · ');
      else if (h.tipo === 'ia') tx = h.titulo.replace(/:\s*“.*$/, '') + (h.resumo && /revisar|data falada/.test(h.resumo) ? ' · ' + h.resumo.split(' · ').filter(x => /revisar|data falada/.test(x)).join(' · ') : '');
      const ap = nomeAparelho(h);
      return `<div class="vh-l"><span class="p"></span><span class="q">${ddmm(d)} ${hora(h.quando)}</span><span>${esc(tx)}${ap && h.tipo !== 'ia' ? ` <small>(${esc(ap)})</small>` : ''}</span></div>`;
    };
    el.innerHTML = '<h4>🕘 Histórico deste lançamento</h4>' + itens.slice(-12).map(linha).join('') +
      (itens.length > 12 ? `<small class="dica">Mostrando as últimas 12 de ${itens.length} mudanças.</small>` : '');
  }

  // ---------------- eventos do celular (configurações) ----------------
  async function evento(titulo, resumo = '') {
    try {
      const fila = (await Banco.lerConfig('histEventos', [])) || [];
      fila.push({ quando: Date.now(), titulo: String(titulo).slice(0, 200), resumo: String(resumo || '').slice(0, 400) });
      await Banco.gravarConfig('histEventos', fila.slice(-50));
      App().agendarSync(1500);
    } catch (e) { /* o histórico é um extra */ }
  }
  async function enviarEventos() {
    const fila = (await Banco.lerConfig('histEventos', [])) || [];
    if (!fila.length) return { enviados: 0 };
    try {
      await Api.chamar('histEventos', { eventos: fila });
    } catch (e) {
      if (e && e.codigo === 'acao_desconhecida') { await Banco.gravarConfig('histEventos', []); return { enviados: 0 }; } // servidor antigo
      throw e;
    }
    const agora = (await Banco.lerConfig('histEventos', [])) || [];
    await Banco.gravarConfig('histEventos', agora.slice(fila.length)); // o que entrou durante o envio fica para a próxima
    return { enviados: fila.length };
  }

  // ---------------- toques ----------------
  function ligar() {
    $('hs-voltar').onclick = () => App().voltar();
    $('hs-busca').addEventListener('input', (e) => { E.busca = e.target.value; render(); });
    $('hs-chips').addEventListener('click', (e) => {
      const b = e.target.closest('[data-hs-f]');
      if (!b) return;
      E.filtro = b.dataset.hsF;
      montarBase();
      render();
    });
    $('hs-corpo').addEventListener('click', (e) => {
      if (e.target.closest('#hs-tentar')) { carregar(); return; }
      if (e.target.closest('#hs-mais')) { carregar({ mais: true }); render(); return; }
      const r = e.target.closest('[data-hs-res]');
      if (r) { const h = E.itens.find(x => x.id === r.dataset.hsRes); if (h) restaurar(h); return; }
      const it = e.target.closest('[data-hs]');
      if (it) { const h = E.itens.find(x => x.id === it.dataset.hs); if (h) detalhe(h); }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ligar); else ligar();

  return { ehTela, ir, mostrar, secaoVer, evento, enviarEventos };
})();
