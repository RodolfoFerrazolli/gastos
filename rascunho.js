// =====================================================================
//  RASCUNHO (v17): nada se perde, nem antes de tocar em Salvar.
//  Enquanto a pessoa preenche um lançamento (voz, foto ou texto), um gasto
//  do veículo ou o cadastro do veículo, tudo vai sendo guardado sozinho no
//  celular. Se o app for fechado antes do Salvar, a tela inicial mostra o
//  cartão "📝 … não salvo" com Continuar ou Descartar.
//  - 'rascunhos'            lista dos rascunhos guardados (só os ids)
//  - 'rascunho:<id>'        o que estava preenchido (sem as fotos e os áudios)
//  - 'rascunho-arq:<id>'    cada foto ou áudio (gravado uma vez só)
//  Cada rascunho é da conta que estava aberta: outra pessoa não vê.
// =====================================================================
const Rascunho = (() => {
  const LISTA = 'rascunhos';
  const PREF = 'rascunho:';
  const PREF_ARQ = 'rascunho-arq:';
  let fonte = null;            // { id, tela, estado() } do formulário aberto
  let relogio = null;
  let gravados = new Map();    // arquivo -> tamanho já guardado (não grava de novo)
  const apagados = new Set();  // rascunhos que saíram (uma gravação que ainda estava na fila não os traz de volta)
  let fila = Promise.resolve(); // uma gravação de cada vez
  const urls = new Map();      // miniaturas do cartão (uma por rascunho)

  function enfileirar(fn) {
    const t = fila.then(fn);
    fila = t.catch(() => { /* o rascunho é só uma garantia: um erro aqui não atrapalha a tela */ });
    return t;
  }
  async function contaAtual() {
    const p = await Perfil.obter();
    return (p && p.contaId) || '';
  }

  /** O formulário abriu: daqui em diante, cada mudança é guardada sozinha. */
  function comecar(f) {
    clearTimeout(relogio);
    document.querySelectorAll('.recuperado').forEach(el => el.remove()); // a faixa de um rascunho anterior
    fonte = f;
    apagados.delete(f.id);
    gravados = new Map();
  }
  /** Algo mudou no formulário: guarda daqui a pouco (várias mudanças seguidas viram uma gravação só). */
  function mudou(ms = 600) {
    if (!fonte) return;
    clearTimeout(relogio);
    relogio = setTimeout(() => { guardarAgora(); }, ms);
  }
  function guardarAgora() {
    clearTimeout(relogio);
    const f = fonte;
    if (!f) return fila;
    let pego;
    try { pego = f.estado(); } catch (x) { return fila; } // pega agora, do jeito que a tela está
    return enfileirar(async () => {
      const e = await pego;
      if (!e || apagados.has(f.id)) return; // nada mudou ainda (ou já salvou/descartou)
      const conta = await contaAtual();
      const antes = await Banco.lerConfig(PREF + f.id, null);
      const arqs = (e.arquivos || []).filter(a => a && a.id);
      for (const a of arqs) {
        if (!a.blob) continue;
        if (gravados.get(a.id) === a.blob.size) continue; // já guardado (o áudio que está sendo gravado cresce: grava de novo)
        await Banco.gravarConfig(PREF_ARQ + a.id, a.blob);
        gravados.set(a.id, a.blob.size);
      }
      // fotos tiradas do formulário saem daqui também
      const ids = new Set(arqs.map(a => a.id));
      for (const a of ((antes && antes.arquivos) || [])) {
        if (!ids.has(a.id)) { await Banco.apagar('config', PREF_ARQ + a.id); gravados.delete(a.id); }
      }
      const r = Object.assign({}, e, {
        id: f.id, contaId: conta, quando: Date.now(), criadoEm: (antes && antes.criadoEm) || Date.now(),
        arquivos: arqs.map(a => { const c = Object.assign({}, a); delete c.blob; return c; })
      });
      await Banco.gravarConfig(PREF + f.id, r);
      const lista = (await Banco.lerConfig(LISTA, [])) || [];
      if (!lista.includes(f.id)) await Banco.gravarConfig(LISTA, lista.concat(f.id));
    });
  }
  /** Salvou ou descartou: o rascunho sai (sem id: o do formulário aberto). */
  function apagar(id) {
    const alvo = id || (fonte && fonte.id);
    if (!id || (fonte && fonte.id === id)) { clearTimeout(relogio); fonte = null; gravados = new Map(); }
    if (!alvo) return fila;
    apagados.add(alvo);
    const u = urls.get(alvo);
    if (u) { URL.revokeObjectURL(u.url); urls.delete(alvo); }
    return enfileirar(async () => {
      const r = await Banco.lerConfig(PREF + alvo, null);
      for (const a of ((r && r.arquivos) || [])) await Banco.apagar('config', PREF_ARQ + a.id);
      await Banco.apagar('config', PREF + alvo);
      const lista = ((await Banco.lerConfig(LISTA, [])) || []).filter(x => x !== alvo);
      if (lista.length) await Banco.gravarConfig(LISTA, lista); else await Banco.apagar('config', LISTA);
    });
  }
  /** Saiu da tela sem salvar nem descartar (ex.: a sessão acabou): guarda o que estava e para de acompanhar. */
  function parar() {
    if (!fonte) return;
    guardarAgora();
    fonte = null;
  }
  const acompanhando = () => (fonte ? fonte.id : '');
  const telaAcompanhada = () => (fonte ? fonte.tela : '');

  /** Os rascunhos desta conta (o mais novo primeiro), sem o do formulário que está aberto agora. */
  async function lista() {
    await fila;
    const ids = (await Banco.lerConfig(LISTA, [])) || [];
    if (!ids.length) return [];
    const conta = await contaAtual();
    const res = [];
    for (const id of ids) {
      if (fonte && fonte.id === id) continue;
      const r = await Banco.lerConfig(PREF + id, null);
      if (!r || (r.contaId || '') !== conta) continue;
      // o app fechou logo depois de gravar (antes de apagar o rascunho): já está salvo, o rascunho sai sozinho
      // v27: só quando foi este formulário que salvou (salvoEm). Antes, bastava outro celular ou a leitura da IA mudar o
      // lançamento depois do rascunho, e o que a pessoa tinha digitado sumia.
      const salvo = r.alvo && r.alvo.id ? await Banco.obter(r.alvo.loja, r.alvo.id) : null;
      const d = r.dados || {};
      const eraNovo = r.tipo === 'veiculo' ? !d.veiculoId : (r.tipo === 'lanc' || r.tipo === 'reg') ? d.modo === 'novo' : true;
      if (salvo && !salvo.excluirPendente && (eraNovo || (salvo.salvoEm || 0) >= (r.quando || 0))) { apagar(id); continue; }
      res.push(r);
    }
    return res.sort((a, b) => (b.quando || 0) - (a.quando || 0));
  }
  /** O rascunho com as fotos e os áudios (para continuar). */
  async function comArquivos(id) {
    await fila;
    const r = await Banco.lerConfig(PREF + id, null);
    if (!r) return null;
    for (const a of (r.arquivos || [])) a.blob = await Banco.lerConfig(PREF_ARQ + a.id, null);
    r.arquivos = (r.arquivos || []).filter(a => a.blob);
    return r;
  }

  // ---- o cartão da tela inicial ----
  function quandoTexto(ms) {
    const App = window.App;
    return App && App.quando ? App.quando(ms).replace(' às ', ', ') : '';
  }
  async function miniatura(r) {
    const foto = (r.arquivos || []).find(a => a.tipo === 'foto');
    if (!foto) return '';
    const u = urls.get(r.id);
    if (u && u.foto === foto.id) return u.url;
    const blob = await Banco.lerConfig(PREF_ARQ + foto.id, null);
    if (!blob) return '';
    if (u) URL.revokeObjectURL(u.url);
    const url = URL.createObjectURL(blob);
    urls.set(r.id, { foto: foto.id, url });
    return url;
  }
  async function cartaoHtml(r) {
    const esc = window.App.esc;
    const mini = await miniatura(r);
    const icone = r.icone || (r.tipo === 'veiculo' ? '🚗' : '📝');
    const det = [r.detalhe, quandoTexto(r.quando)].filter(Boolean).join(' · ');
    return `<div class="rasc" data-rascunho="${esc(r.id)}">` +
      (mini ? `<img class="mini" src="${mini}" alt="">` : `<div class="mini vazio" aria-hidden="true">${icone}</div>`) +
      `<div class="tx"><h4>📝 ${esc(r.titulo || 'Lançamento não salvo')}</h4>${det ? `<div class="det">${esc(det)}</div>` : ''}` +
      '<p>O app foi fechado antes de salvar, mas ficou tudo guardado aqui.</p>' +
      `<div class="bts"><button class="botao verde" type="button" data-acao="rascunho-continuar" data-id="${esc(r.id)}">Continuar</button>` +
      `<button class="botao" type="button" data-acao="rascunho-descartar" data-id="${esc(r.id)}">Descartar</button></div></div></div>`;
  }
  /** Os cartões de todos os rascunhos desta conta (para a tela inicial). */
  async function cartoesHtml() {
    try {
      const l = await lista();
      const h = [];
      for (const r of l) h.push(await cartaoHtml(r));
      return h.join('');
    } catch (e) {
      return '';
    }
  }
  /** "📝 Recuperado do jeito que estava. Confira e toque em Salvar." no alto do formulário. */
  function faixaRecuperado(el) {
    if (!el) return;
    const velha = el.querySelector(':scope > .recuperado');
    if (velha) velha.remove();
    el.insertAdjacentHTML('afterbegin', '<div class="recuperado" role="status">📝 <b>Recuperado</b> do jeito que estava. Confira e toque em <b>Salvar</b>.</div>');
  }

  return { comecar, mudou, guardarAgora, apagar, parar, acompanhando, telaAcompanhada, lista, comArquivos, cartoesHtml, faixaRecuperado, esperar: () => fila };
})();
