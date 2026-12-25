// =====================================================================
//  V15: RADAR DE PREÇOS
//  - Produtos: os itens das notas (lançamentos com itens). Para cada
//    produto: o menor preço (onde e quando), o maior, a média, o último
//    e todas as compras. Os grupos ficam de fora.
//  - Combustível: os abastecimentos da própria pessoa (todos os veículos
//    dela): menor, maior, média e último preço do litro e os postos do
//    mais barato para o mais caro (preço médio).
//  - Juntar: cada mercado escreve o nome de um jeito. A pessoa junta os
//    nomes do mesmo produto (o app sugere os parecidos, sem IA) ou diz
//    que são diferentes. Isso vai e volta entre os celulares da conta.
// =====================================================================
const Radar = (() => {
  const App = () => window.App;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => App().esc(s);
  const brl = (v) => App().brl(v);
  const NUM_FMT = {}; // formatadores guardados (v17)
  const fmt = (v, c) => (NUM_FMT[c] || (NUM_FMT[c] = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }))).format(Number(v));
  const brl3 = (v) => 'R$ ' + fmt(v, 3);
  const TELAS = ['radar', 'radar-item', 'radar-parecidos'];
  const PERIODOS = [[0, 'Tudo'], [1, 'Último mês'], [2, 'Últimos 2 meses'], [3, 'Últimos 3 meses'], [12, 'Últimos 12 meses']];
  const R = { aba: 'produtos', meses: 0, busca: '', comb: '' };
  // V16: os filtros escolhidos (aba, período e combustível) ficam guardados no celular, mesmo fechando o app
  let filtrosLidos = false;
  async function lerFiltros() {
    if (filtrosLidos) return;
    filtrosLidos = true;
    try {
      const f = await Banco.lerConfig('radarFiltros', null);
      if (f && typeof f === 'object') {
        if (f.aba === 'produtos' || f.aba === 'combustivel') R.aba = f.aba;
        if (PERIODOS.some(([m]) => m === Number(f.meses))) R.meses = Number(f.meses);
        if (typeof f.comb === 'string') R.comb = f.comb;
      }
    } catch (e) { /* segue com o padrão */ }
  }
  function guardarFiltros() {
    Banco.gravarConfig('radarFiltros', { aba: R.aba, meses: R.meses, comb: R.comb }).catch(() => { /* não impede o uso */ });
  }

  // ------------------------------------------------------------------
  //  Nomes
  // ------------------------------------------------------------------
  const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '');
  /** A chave do nome: minúsculo, sem acento, "5 KG" = "5kg", "tipo 1" = "t1". */
  function chave(nome) {
    return semAcento(nome).toLowerCase()
      .replace(/(\d),(\d)/g, '$1.$2')
      .replace(/[^a-z0-9.]+/g, ' ')
      .replace(/\b(\d+(?:\.\d+)?)\s+(kg|g|gr|grs|ml|l|lt|lts|litros?|un|und|unid)\b/g, '$1$2')
      .replace(/\btipo\s*(\d)\b/g, 't$1').replace(/\btp\s*(\d)\b/g, 't$1')
      .replace(/\s+/g, ' ').trim();
  }
  /** O tamanho do nome, em kg ou litros: { n, un: 'kg'|'L' } */
  function tamanho(nome) {
    const m = /(\d+(?:\.\d+)?)(kg|g|gr|grs|ml|l|lt|lts|litros?)\b/.exec(chave(nome));
    if (!m) return null;
    const n = Number(m[1]);
    if (!(n > 0)) return null;
    const u = m[2];
    if (u === 'kg') return { n, un: 'kg' };
    if (/^g/.test(u)) return { n: n / 1000, un: 'kg' };
    if (u === 'ml') return { n: n / 1000, un: 'L' };
    return { n, un: 'L' };
  }
  const PEQUENAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'com', 'sem', 'em', 'p', 'c']);
  /** "LEITE INTEG ITALAC 1L" → "Leite Integ Italac 1L" (só quando está tudo em maiúsculas). */
  function bonito(nome) {
    const t = String(nome || '').replace(/\s+/g, ' ').trim();
    const letras = t.replace(/[^A-Za-zÀ-ú]/g, '');
    if (!letras || letras !== letras.toUpperCase()) return t;
    return t.toLowerCase().split(' ').map((p, i) => {
      if (i && PEQUENAS.has(p)) return p;
      if (/^\d/.test(p)) return p.replace(/(kg|g|ml|l|lt)$/i, (u) => (u.toLowerCase() === 'l' ? 'L' : u.toLowerCase()));
      return p.charAt(0).toUpperCase() + p.slice(1);
    }).join(' ');
  }
  /** As palavras que contam para comparar (sem o tamanho e as palavras pequenas). */
  function palavras(k) { return k.split(' ').filter(p => p && !/^\d+(\.\d+)?(kg|g|gr|grs|ml|l|lt|lts|litros?|un|und|unid)$/.test(p) && !PEQUENAS.has(p)); }
  /** 0 a 1: quanto dois nomes parecem o mesmo produto. */
  function parecido(a, b) {
    const ta = tamanho(a.nomeK);
    const tb = tamanho(b.nomeK);
    if (ta && tb && (ta.un !== tb.un || Math.abs(ta.n - tb.n) > 0.0001)) return 0;
    const pa = palavras(a.nomeK);
    const pb = palavras(b.nomeK);
    if (!pa.length || !pb.length) return 0;
    const casa = (x, y) => x === y || (x.length >= 3 && y.length >= 3 && (x.startsWith(y) || y.startsWith(x)));
    if (!casa(pa[0], pb[0])) return 0; // o tipo do produto (a 1ª palavra) tem que bater
    const [menor, maior] = pa.length <= pb.length ? [pa, pb] : [pb, pa];
    const usados = new Set();
    let n = 0;
    menor.forEach((x) => { const i = maior.findIndex((y, j) => !usados.has(j) && casa(x, y)); if (i >= 0) { usados.add(i); n++; } });
    return n / menor.length;
  }

  // ------------------------------------------------------------------
  //  O que a pessoa juntou (e o que disse que é diferente)
  // ------------------------------------------------------------------
  async function carregar() { return ((await Banco.lerConfig('radar', null)) || { itens: [] }).itens || []; }
  async function gravar(itens) { await Banco.gravarConfig('radar', { itens }); }
  const novoId = () => 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  async function mudar(fn) {
    const itens = await carregar();
    fn(itens);
    await gravar(itens);
    App().agendarSync(1500);
  }
  function tocar(x) { x.alteradoEm = Date.now(); x.sync = 'pendente'; }

  /** v27: o que falta enviar (vai junto com o resto, num pedido só). */
  async function prepararEnvio({ enviar = true } = {}) {
    if (!enviar) return [];
    let pend = (await carregar()).filter(x => x.sync === 'pendente');
    // v25: o servidor antes da v24 trocaria o "esconder" por um "juntar": espera ele ser atualizado
    try { const pf = await Perfil.obter(); if (pf && pf.versaoServidor && Number(pf.versaoServidor) < 24) pend = pend.filter(x => x.tipo !== 'esconde'); } catch (e) { /* segue */ }
    return pend.map(x => { const o = Object.assign({}, x); delete o.sync; return o; });
  }
  async function aplicarResposta(r) {
    const doServidor = new Map((r.itens || []).map(x => [x.id, x]));
    const atual = await carregar();
    const novo = [];
    const vistos = new Set();
    atual.forEach((x) => {
      const s = doServidor.get(x.id);
      vistos.add(x.id);
      if (!s) { novo.push(x); return; }
      if (x.sync === 'pendente' && (x.alteradoEm || 0) > (s.alteradoEm || 0)) { novo.push(x); return; }
      novo.push(Object.assign({}, s, { sync: 'ok' }));
    });
    doServidor.forEach((s, id) => { if (!vistos.has(id)) novo.push(Object.assign({}, s, { sync: 'ok' })); });
    if (JSON.stringify(novo) !== JSON.stringify(atual)) await gravar(novo);
  }
  async function sincronizar({ enviar = true } = {}) {
    const corpo = await prepararEnvio({ enviar });
    let r;
    try {
      r = await Api.chamar('radar', { itens: corpo }, { tempoMs: 30000 });
    } catch (e) {
      if (e && e.codigo === 'acao_desconhecida') return { antigo: true }; // servidor ainda na v14
      throw e;
    }
    await aplicarResposta(r);
    return { enviados: corpo.length };
  }
  async function pendentes() { return (await carregar()).filter(x => x.sync === 'pendente').length; }

  // ------------------------------------------------------------------
  //  Os dados: compras e abastecimentos
  // ------------------------------------------------------------------
  function desde() {
    if (!R.meses) return 0;
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setMonth(d.getMonth() - R.meses);
    return d.getTime();
  }
  const iso = (ms) => App().chaveDia(ms);
  const dataBR = (s) => (s ? s.split('-').reverse().join('/') : '');
  const ddmm = (s) => (s ? s.split('-').reverse().slice(0, 2).join('/') : '');

  /** Os nomes dos lugares como a pessoa vê (Meus lugares), por id do lançamento ou do abastecimento. */
  async function nomesDosLugares() {
    const m = new Map();
    try {
      (await Lugares.indice()).forEach((g) => { (g.usos || []).forEach((u) => { m.set(u.id, g.nome); }); });
    } catch (e) { /* sem os lugares, fica o nome da nota */ }
    return m;
  }

  // v25: o Radar compara só produtos de mercado. Ficam de fora os itens genéricos (refeição, taxa, frete…)
  // e as notas de restaurante, lanchonete, bar…
  const GENERICO = /^(self ?service|selfservice|rodizio|refeic|prato feito|prato do dia|pf$|pf |marmit|quentinha|buffet|bufe|couvert|taxa|gorjeta|servico|10 ?%|frete|entrega|embalage|sacol|diversos|desconto|acrescimo|troco|comida|almoco|jantar|kg (comida|refeicao)|comida a? ?kg|por kg|refeicao)/;
  const ehGenerico = (k) => GENERICO.test(k) || /\bself ?service\b/.test(k);
  const MERCADO = /\b(super ?mercados?|hiper ?mercados?|mercados?|mercadinhos?|mini ?mercados?|atacad\w*|atacarejo|atakarejo|hortifrut\w*|sacolao|feira|quitanda|acougue|casa de carnes|frigorifico|padaria|panificadora|panificacao|mercearia|emporio|armazem|assai|carrefour|makro|bompreco|pao de acucar|nicolau|mateus|gbarbosa|guanabara|sonda|tenda|roldao)\b/;
  const RESTAURANTE = /\b(restaurantes?|lanchonete|lanches?|bar|boteco|pizzaria|pizzas?|churrascaria|churrasco|hamburgueria|burgers?|sushi|temakeria|pastelaria|cafeteria|sorveteria|acaiteria|self ?service|grill|bistro|cantina|espetinho|petiscaria|choperia|cervejaria|galeteria|marmitaria|creperia|ifood)\b/;
  /** O tipo da loja: o que a leitura da nota disse (servidor v24) ou, nas notas antigas, pelo nome e pelos itens. */
  function tipoLoja(l, loja) {
    if (l.tipoLoja === 'mercado' || l.tipoLoja === 'restaurante' || l.tipoLoja === 'outro') return l.tipoLoja;
    const n = semAcento([loja, l.estabelecimento, l.descricao].filter(Boolean).join(' ')).toLowerCase();
    if (MERCADO.test(n)) return 'mercado';
    if (RESTAURANTE.test(n)) return 'restaurante';
    return (l.itens || []).length >= 4 ? 'mercado' : 'outro';
  }

  /** Os produtos, já juntados. Devolve { grupos: [...], porChave: Map, entradas, escondidos }. */
  async function produtos() {
    const entradas = (await carregar()).filter(x => !x.excluido);
    const lugares = await nomesDosLugares();
    const compras = [];
    (await Banco.todos('lancamentos')).forEach((l) => {
      if (l.excluirPendente || !(l.itens || []).length) return;
      const loja = lugares.get(l.id) || String(l.estabelecimento || '').trim() || 'Sem loja';
      if (tipoLoja(l, loja) !== 'mercado') return; // v25
      const quando = l.dataHora || l.criadoEm || 0;
      l.itens.forEach((it) => {
        if (!it || !String(it.nome || '').trim()) return;
        if (ehGenerico(chave(it.nome))) return; // v25
        const qtd = Number(it.qtd) > 0 ? Number(it.qtd) : 1;
        const valor = Number(it.valor);
        if (valor < 0) return; // v27: desconto não é produto
        const unit = Number(it.unitario) > 0 ? Number(it.unitario) : (valor > 0 ? valor / qtd : 0);
        if (!(unit > 0)) return;
        compras.push({ nome: String(it.nome).trim(), k: chave(it.nome), quando, data: iso(quando), loja, qtd, unit: Math.round(unit * 100) / 100,
          valor: valor > 0 ? valor : unit * qtd, porPeso: qtd % 1 !== 0, lancId: l.id });
      });
    });
    // juntar: união das chaves que a pessoa juntou
    const pai = new Map();
    const raiz = (k) => { let r = k; while (pai.has(r) && pai.get(r) !== r) r = pai.get(r); return r; };
    const unir = (a, b) => { const ra = raiz(a); const rb = raiz(b); if (ra !== rb) pai.set(rb, ra); };
    const nomeDe = new Map();
    entradas.filter(x => x.tipo === 'junta').forEach((x) => {
      const ks = (x.membros || []).map(chave).filter(Boolean);
      ks.forEach((k) => { if (!pai.has(k)) pai.set(k, k); });
      ks.slice(1).forEach(k => unir(ks[0], k));
    });
    const porRaiz = new Map();
    compras.forEach((c) => {
      const r = pai.has(c.k) ? raiz(c.k) : c.k;
      let g = porRaiz.get(r);
      if (!g) { g = { id: r, chaves: new Set(), compras: [], entrada: null }; porRaiz.set(r, g); }
      g.chaves.add(c.k);
      g.compras.push(c);
    });
    // o nome: o que a pessoa escolheu ou o nome mais usado
    entradas.filter(x => x.tipo === 'junta').forEach((x) => {
      const k = chave((x.membros || [])[0] || '');
      const g = k && porRaiz.get(pai.has(k) ? raiz(k) : k);
      if (g && (!g.entrada || (x.alteradoEm || 0) > (g.entrada.alteradoEm || 0))) g.entrada = x;
    });
    let grupos = Array.from(porRaiz.values());
    grupos.forEach((g) => {
      const conta = {};
      g.compras.forEach((c) => { conta[c.nome] = (conta[c.nome] || 0) + 1; });
      const nomes = Object.keys(conta).sort((a, b) => conta[b] - conta[a] || (a === a.toUpperCase()) - (b === b.toUpperCase()));
      g.nomes = nomes.map(n => ({ nome: n, n: conta[n], k: chave(n) }));
      g.nome = (g.entrada && g.entrada.nome) || bonito(nomes.find(n => n !== n.toUpperCase()) || nomes[0]);
      g.nomeK = chave(g.nome);
      g.compras.sort((a, b) => b.quando - a.quando);
      nomeDe.set(g.id, g.nome);
    });
    // v25: "Não mostrar no Radar"
    const esc0 = new Set();
    entradas.filter(x => x.tipo === 'esconde').forEach((x) => { (x.membros || []).forEach((m) => { const k = chave(m); if (k) esc0.add(k); }); });
    const escondidos = grupos.filter(g => Array.from(g.chaves).some(k => esc0.has(k)));
    grupos = grupos.filter(g => !escondidos.includes(g));
    const porChave = new Map();
    grupos.forEach(g => g.chaves.forEach(k => porChave.set(k, g)));
    return { grupos, porChave, entradas, escondidos };
  }

  /** As contas de um produto no período. */
  function resumo(g) {
    const d0 = desde();
    const cs = g.compras.filter(c => !d0 || c.quando >= d0);
    if (!cs.length) return null;
    let menor = cs[0];
    let maior = cs[0];
    cs.forEach((c) => { if (c.unit < menor.unit || (c.unit === menor.unit && c.quando > menor.quando)) menor = c; if (c.unit > maior.unit) maior = c; });
    const media = cs.reduce((s, c) => s + c.unit, 0) / cs.length;
    const ultimo = cs[0];
    const tam = tamanho(g.nome) || tamanho(menor.nome);
    return { cs, menor, maior, media, ultimo, tam, porPeso: cs.every(c => c.porPeso) };
  }
  function precoTxt(r, c) { return brl(c.unit) + (r.porPeso ? '/kg' : ''); }
  function porUnidadeTxt(r, c) {
    if (!r.tam || r.porPeso || r.tam.n < 0.05) return ''; // remédio de 1 g não tem "preço por kg"
    return `${brl(c.unit / r.tam.n)}/${r.tam.un}`;
  }
  const pct = (a, b) => Math.round((a / b - 1) * 100);

  /** Os pares de produtos que parecem o mesmo (sem os que a pessoa disse que são diferentes). */
  function pares(P, minimo = 0.75) {
    const dif = P.entradas.filter(x => x.tipo === 'dif');
    const ehDif = (g1, g2) => dif.some((x) => {
      const [a, b] = (x.membros || []).map(chave);
      return (g1.chaves.has(a) && g2.chaves.has(b)) || (g1.chaves.has(b) && g2.chaves.has(a));
    });
    const lista = [];
    const gs = P.grupos;
    // v27: a 1ª palavra (o tipo do produto) tem que bater: basta comparar os que começam com as mesmas 3 letras.
    // O resultado é o mesmo; com muitos itens, fica umas 10 vezes mais rápido.
    const baldes = new Map();
    const inicio = gs.map((g, i) => {
      const p = palavras(g.nomeK)[0];
      if (!p) return '';
      const k = p.slice(0, 3);
      if (!baldes.has(k)) baldes.set(k, []);
      baldes.get(k).push(i);
      return k;
    });
    for (let i = 0; i < gs.length; i++) {
      for (const j of (inicio[i] ? baldes.get(inicio[i]) : [])) {
        if (j <= i) continue;
        const s = parecido(gs[i], gs[j]);
        if (s >= minimo && !ehDif(gs[i], gs[j])) lista.push({ a: gs[i], b: gs[j], s });
      }
    }
    return lista.sort((x, y) => y.s - x.s || (y.a.compras.length + y.b.compras.length) - (x.a.compras.length + x.b.compras.length));
  }

  /** Os abastecimentos da pessoa (todos os veículos dela). */
  async function abastecimentos() {
    const veic = new Set((await Banco.todos('veiculos')).filter(v => !v.excluirPendente).map(v => v.id));
    const lugares = await nomesDosLugares();
    const d0 = desde();
    return (await Banco.todos('registros')).filter(r => !r.excluirPendente && r.tipo === 'abastecimento' && r.meu !== false && veic.has(r.veiculoId) &&
      Number(r.precoLitro) > 0 && r.combustivel).map((r) => {
      const [a, m, d] = String(r.data || '').split('-').map(Number);
      const quando = a ? new Date(a, m - 1, d, 12).getTime() : (r.criadoEm || 0);
      return { id: r.id, comb: r.combustivel, preco: Number(r.precoLitro), litros: Number(r.litros) || 0, data: r.data || iso(quando), quando,
        posto: lugares.get(r.id) || Lugares.nomeDoLocal(r.local) || '', veiculoId: r.veiculoId };
    }).filter(x => !d0 || x.quando >= d0).sort((a, b) => b.quando - a.quando);
  }

  // ------------------------------------------------------------------
  //  Tela inicial
  // ------------------------------------------------------------------
  async function resumoInicio() {
    const P = await produtos();
    const temComb = (await Banco.todos('registros')).some(r => !r.excluirPendente && r.tipo === 'abastecimento' && r.meu !== false && Number(r.precoLitro) > 0);
    const n = P.grupos.length;
    if (!n && !temComb) return 'Veja onde você pagou menos em cada item (das notas) e no combustível';
    const partes = [];
    if (n) partes.push(`<b>${App().plural(n, '1 item', '# itens')}</b>`);
    if (temComb) partes.push('o combustível');
    return 'Onde você pagou menos: ' + partes.join(' e ');
  }

  // ------------------------------------------------------------------
  //  Tela: Radar (Produtos | Combustível)
  // ------------------------------------------------------------------
  function rotuloPeriodo() { return (PERIODOS.find(p => p[0] === R.meses) || PERIODOS[0])[1]; }
  function desenharTopo() {
    $('rdr-periodo').textContent = '📅 ' + (R.meses ? rotuloPeriodo().replace('Últimos ', '').replace('Último ', '1 ') : 'Tudo') + ' ▾';
    $('rdr-periodo').classList.toggle('on', !!R.meses);
    document.querySelectorAll('#rdr-abas [data-rd-aba]').forEach(b => b.classList.toggle('ativa', b.dataset.rdAba === R.aba));
    $('rdr-busca').placeholder = R.aba === 'produtos' ? '🔎 Buscar um item (ex.: arroz)' : '🔎 Buscar um posto';
    if ($('rdr-busca').value !== R.busca) $('rdr-busca').value = R.busca;
  }
  async function renderRadar() {
    await lerFiltros();
    desenharTopo();
    $('rdr-corpo').innerHTML = R.aba === 'produtos' ? await htmlProdutos() : await htmlCombustivel();
    return true;
  }
  async function htmlProdutos() {
    const P = await produtos();
    const fimEscondidos = () => (P.escondidos.length
      ? `<button type="button" class="rd-escondidos" data-rd="escondidos">🚫 Itens escondidos (${P.escondidos.length}) ›</button>` : '');
    if (!P.grupos.length) {
      return '<div class="vazio">Nenhum item ainda.<br>Os itens aparecem aqui quando você lança uma <b>nota de mercado com itens</b> (foto da nota ou QR Code).</div>' + fimEscondidos();
    }
    const b = chave(R.busca);
    let lista = P.grupos.map(g => ({ g, r: resumo(g) })).filter(x => x.r && (!b || x.g.nomeK.includes(b) || x.g.nomes.some(n => n.k.includes(b))));
    lista.sort((x, y) => y.r.cs.length - x.r.cs.length || x.g.nome.localeCompare(y.g.nome));
    let h = '';
    const np = pares(P).length;
    if (np && !b) {
      h += `<div class="rd-sug"><span>🔗 <b>${np === 1 ? '1 par de itens' : np + ' pares de itens'}</b> ${np === 1 ? 'parece' : 'parecem'} ser o mesmo produto com nomes diferentes.</span>` +
        '<button class="botao pequeno" type="button" data-rd="parecidos">Conferir</button></div>';
    }
    if (!lista.length) return h + `<div class="vazio">${b ? 'Nenhum item com esse nome.' : 'Nenhuma compra nesse período.'}</div>` + (b ? '' : fimEscondidos());
    h += `<div class="rd-sec">${b ? 'Encontrados' : 'Os que você mais compra'}</div>`;
    // v25: cada item só com o nome, o menor e o maior preço (uma compra só, ou o mesmo preço sempre: só o menor)
    h += lista.slice(0, 300).map(({ g, r }) => {
      const mx = r.maior.unit > r.menor.unit
        ? `<span class="mx">Maior: <b>${precoTxt(r, r.maior)}</b> <span>· ${esc(r.maior.loja)}</span></span>` : '';
      return `<button type="button" class="rd-item" data-rd-item="${esc(g.id)}"><span class="nm">${esc(g.nome)}</span>` +
        `<span class="mn">Menor: <b>${precoTxt(r, r.menor)}</b> <span>· ${esc(r.menor.loja)}</span></span>${mx}</button>`;
    }).join('');
    if (!b) h += fimEscondidos();
    return h;
  }
  async function htmlCombustivel() {
    const ab = await abastecimentos();
    if (!ab.length) {
      return `<div class="vazio">${R.meses ? 'Nenhum abastecimento seu nesse período.' : 'Nenhum abastecimento seu ainda.<br>Os preços do litro aparecem aqui quando você lança abastecimentos nos seus veículos.'}</div>`;
    }
    const conta = {};
    ab.forEach((x) => { conta[x.comb] = (conta[x.comb] || 0) + 1; });
    const tipos = Object.keys(conta).sort((a, b) => conta[b] - conta[a]);
    if (!tipos.includes(R.comb)) R.comb = tipos[0];
    const xs = ab.filter(x => x.comb === R.comb);
    let menor = xs[0];
    let maior = xs[0];
    xs.forEach((x) => { if (x.preco < menor.preco || (x.preco === menor.preco && x.quando > menor.quando)) menor = x; if (x.preco > maior.preco) maior = x; });
    const media = xs.reduce((s, x) => s + x.preco, 0) / xs.length;
    const ult = xs[0];
    let h = '<div class="rd-tipos">' + tipos.map(t => `<button type="button" class="chip${t === R.comb ? ' on' : ''}" data-rd-comb="${esc(t)}">${esc(t)}</button>`).join('') + '</div>';
    const onde = (x) => esc(x.posto || 'posto sem nome');
    h += '<div class="rd-grade">' +
      `<div class="menor"><small>🏆 MENOR</small><b>${brl3(menor.preco)}</b><span>${onde(menor)}<br>${dataBR(menor.data)}</span></div>` +
      `<div class="maior"><small>MAIOR</small><b>${brl3(maior.preco)}</b><span>${onde(maior)}<br>${dataBR(maior.data)}</span></div>` +
      `<div><small>MÉDIA</small><b>${brl3(media)}</b><span>de ${App().plural(xs.length, '1 abastecimento', '# abastecimentos')}</span></div>` +
      `<div><small>ÚLTIMO</small><b>${brl3(ult.preco)}</b><span>${onde(ult)}<br>${dataBR(ult.data)}</span></div></div>`;
    if (xs.length > 1 && ult.preco > menor.preco) {
      h += `<div class="rd-var">📈 O último litro está <b>${pct(ult.preco, menor.preco) || '<1'}% acima</b> do menor que você já pagou.</div>`;
    }
    // os postos, do mais barato (preço médio)
    const postos = {};
    xs.forEach((x) => { const k = x.posto || ''; (postos[k] = postos[k] || []).push(x); });
    const b = chave(R.busca);
    const rank = Object.keys(postos).map(k => ({ nome: k, xs: postos[k], media: postos[k].reduce((s, x) => s + x.preco, 0) / postos[k].length }))
      .sort((a, c) => a.media - c.media || c.xs.length - a.xs.length);
    const mostrar = rank.map((p, i) => ({ p, i })).filter(({ p }) => !b || chave(p.nome).includes(b));
    h += '<div class="rd-sec">Seus postos, do mais barato <span>(preço médio)</span></div>';
    if (!mostrar.length) h += '<div class="vazio">Nenhum posto com esse nome.</div>';
    else {
      const med = ['🥇', '🥈', '🥉'];
      h += '<div class="rd-rank">' + mostrar.map(({ p, i }) => `<button type="button" data-rd-posto="${esc(p.nome)}"><span class="pos">${med[i] || (i + 1) + 'º'}</span>` +
        `<span class="tx"><b>${esc(p.nome || 'Posto sem nome')}</b><small>${p.xs.length === 1 ? '1 abastecimento · ' + ddmm(p.xs[0].data) : p.xs.length + ' abastecimentos · o último em ' + ddmm(p.xs[0].data)}</small></span>` +
        `<span class="pr">${brl3(p.media)}</span></button>`).join('') + '</div>';
    }
    h += '<p class="dica rd-dica">Toque num posto para ver os abastecimentos lá. Só entram os seus abastecimentos (de todos os seus veículos).</p>';
    return h;
  }
  async function folhaPosto(nome) {
    const xs = (await abastecimentos()).filter(x => x.comb === R.comb && (x.posto || '') === nome);
    const vs = new Map((await Banco.todos('veiculos')).map(v => [v.id, v]));
    const linhas = xs.map(x => `<div><div>${dataBR(x.data)}<div class="q">${esc((vs.get(x.veiculoId) || {}).modelo || '')}${x.litros ? ' · ' + fmt(x.litros, x.litros % 1 ? 2 : 0) + ' L' : ''}</div></div>` +
      `<div class="v">${brl3(x.preco)}</div></div>`).join('');
    abrirFolha(`<h3>${esc(nome || 'Posto sem nome')}</h3><p class="sub">${esc(R.comb)} · ${rotuloPeriodo().toLowerCase()}</p><div class="rd-hist folha">${linhas}</div>` +
      '<div class="botoes"><button class="botao primario" type="button" data-folha="fechar">Fechar</button></div>');
  }

  // ------------------------------------------------------------------
  //  Tela: o produto
  // ------------------------------------------------------------------
  async function acharGrupo(id) {
    const P = await produtos();
    return { P, g: P.grupos.find(x => x.id === id) || P.porChave.get(id) || null };
  }
  async function renderItem(dados) {
    const { g } = await acharGrupo(dados.id);
    if (!g) return false;
    const r = resumo(g);
    $('rdi-titulo').textContent = g.nome;
    $('rdi-sub').textContent = `${App().plural(r ? r.cs.length : 0, '1 compra', '# compras')} · ${R.meses ? rotuloPeriodo().toLowerCase() : 'todos os períodos'}`;
    let h = '';
    if (!r) h += '<div class="vazio">Nenhuma compra desse item no período escolhido.</div>';
    else {
      const pu = (c) => { const t = porUnidadeTxt(r, c); return t ? ' · ' + t : ''; };
      h += '<div class="rd-grade">' +
        `<div class="menor"><small>🏆 MENOR</small><b>${precoTxt(r, r.menor)}</b><span>${esc(r.menor.loja)}<br>${dataBR(r.menor.data)}${pu(r.menor)}</span></div>` +
        `<div class="maior"><small>MAIOR</small><b>${precoTxt(r, r.maior)}</b><span>${esc(r.maior.loja)}<br>${dataBR(r.maior.data)}</span></div>` +
        `<div><small>MÉDIA</small><b>${brl(Math.round(r.media * 100) / 100)}${r.porPeso ? '/kg' : ''}</b><span>de ${App().plural(r.cs.length, '1 compra', '# compras')}</span></div>` +
        `<div><small>ÚLTIMO</small><b>${precoTxt(r, r.ultimo)}</b><span>${esc(r.ultimo.loja)}<br>${dataBR(r.ultimo.data)}</span></div></div>`;
      if (r.cs.length > 1) {
        h += r.ultimo.unit > r.menor.unit
          ? `<div class="rd-var">📈 O último preço está <b>${pct(r.ultimo.unit, r.menor.unit) || '<1'}% acima</b> do menor que você já pagou (${brl(Math.round((r.ultimo.unit - r.menor.unit) * 100) / 100)} a mais).</div>`
          : '<div class="rd-var boa">✓ O último preço foi o menor que você já pagou.</div>';
      }
      h += '<div class="rd-sec">Todas as compras</div><div class="rd-hist">' + r.cs.map((c) => {
        const q = c.porPeso ? `${fmt(c.qtd, 3)} kg × ${brl(c.unit)}` : `${fmt(c.qtd, c.qtd % 1 ? 3 : 0)} × ${brl(c.unit)}`;
        return `<button type="button" data-rd-lanc="${esc(c.lancId)}"><div>${ddmm(c.data)} · ${esc(c.loja)}${c === r.menor ? ' <span class="top">🏆 menor</span>' : ''}<div class="q">${q}</div></div>` +
          `<div class="v">${brl(Math.round(c.valor * 100) / 100)}${!c.porPeso && c.qtd > 1 ? `<small>${brl(c.unit)} cada</small>` : ''}</div></button>`;
      }).join('') + '</div>';
    }
    h += '<div class="rd-sec">Nomes que vieram nas notas</div><div class="rd-nomes">' +
      g.nomes.map(n => `<div><code>${esc(n.nome)}</code><small>${App().plural(n.n, '1 compra', '# compras')}</small></div>`).join('') + '</div>';
    h += '<div class="rd-acoes"><button class="botao" type="button" data-rd="juntar">🔗 Juntar com outro item</button>' +
      '<button class="botao" type="button" data-rd="nome">✏️ Mudar o nome</button>' +
      (g.chaves.size > 1 ? '<button class="botao" type="button" data-rd="separar">✂️ Separar um nome</button>' : '') +
      '<button class="botao" type="button" data-rd="esconder">🚫 Não mostrar no Radar</button></div>'; // v25
    $('rdi-corpo').innerHTML = h;
    return true;
  }

  // ---- v25: "Não mostrar no Radar" e "Itens escondidos" (vai e volta entre os celulares da conta) ----
  async function esconderItem(id) {
    const { g } = await acharGrupo(id);
    if (!g) return;
    const ok = await App().confirmar(`Não mostrar “${g.nome}” no Radar? Ele fica em “Itens escondidos”, no fim da lista, para mostrar de novo quando quiser.`, 'Não mostrar', 'Cancelar');
    if (!ok) return;
    await mudar((itens) => {
      const e = { id: novoId(), tipo: 'esconde', nome: g.nome, membros: g.nomes.map(n => n.nome).slice(0, 40) };
      tocar(e);
      itens.push(e);
    });
    App().toast('Pronto: o item não aparece mais no Radar.');
    App().voltar();
  }
  async function mostrarDeNovo(g) {
    await mudar((itens) => {
      itens.filter(x => !x.excluido && x.tipo === 'esconde' && (x.membros || []).some(m => g.chaves.has(chave(m)))).forEach((x) => { x.excluido = true; tocar(x); });
    });
  }
  async function folhaEscondidos() {
    const P = await produtos();
    if (!P.escondidos.length) { renderRadar(); return; }
    const lista = P.escondidos.slice().sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    abrirFolha('<h3>Itens escondidos</h3><p class="sub">Não aparecem no Radar. Toque em <b>Mostrar</b> para voltar a ver.</p><div class="rd-esc-lista">' +
      lista.map(g => `<div><span>${esc(g.nome)}<small>${App().plural(g.compras.length, '1 compra', '# compras')}</small></span>` +
        `<button class="botao pequeno" type="button" data-rd-mostrar="${esc(g.id)}">Mostrar</button></div>`).join('') + '</div>' +
      '<div class="botoes"><button class="botao primario" type="button" data-folha="fechar">Fechar</button></div>', (f) => {
      f.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-rd-mostrar]');
        if (!b) return;
        const g = (await produtos()).escondidos.find(x => x.id === b.dataset.rdMostrar);
        if (g) await mostrarDeNovo(g);
        b.closest('div').remove();
        App().toast('Pronto: o item volta a aparecer no Radar.');
        if (!f.querySelector('[data-rd-mostrar]')) App().fecharDialogo();
        renderRadar();
      });
    });
  }

  // ---- juntar, mudar o nome, separar ----
  /** Junta os produtos (o primeiro dá o nome). */
  async function juntar(gs, nome) {
    const membros = [];
    gs.forEach(g => g.nomes.forEach((n) => { if (!membros.some(m => chave(m) === n.k)) membros.push(n.nome); }));
    await mudar((itens) => {
      const velhas = itens.filter(x => !x.excluido && x.tipo === 'junta' && (x.membros || []).some(m => gs.some(g => g.chaves.has(chave(m)))));
      velhas.forEach((x) => { (x.membros || []).forEach((m) => { if (!membros.some(y => chave(y) === chave(m))) membros.push(m); }); x.excluido = true; tocar(x); });
      const e = { id: novoId(), tipo: 'junta', nome: nome || '', membros: membros.slice(0, 40) };
      tocar(e);
      itens.push(e);
    });
  }
  async function mudarNome(g, nome) {
    await mudar((itens) => {
      let e = itens.find(x => !x.excluido && x.tipo === 'junta' && (x.membros || []).some(m => g.chaves.has(chave(m))));
      if (!e) { e = { id: novoId(), tipo: 'junta', membros: g.nomes.map(n => n.nome) }; itens.push(e); }
      e.nome = nome;
      tocar(e);
    });
  }
  async function separar(g, nomeK) {
    await mudar((itens) => {
      itens.filter(x => !x.excluido && x.tipo === 'junta' && (x.membros || []).some(m => g.chaves.has(chave(m)))).forEach((x) => {
        x.membros = (x.membros || []).filter(m => chave(m) !== nomeK);
        if (!x.membros.length) x.excluido = true;
        tocar(x);
      });
      // e não sugere juntar de novo
      const outro = g.nomes.find(n => n.k !== nomeK);
      const sep = g.nomes.find(n => n.k === nomeK);
      if (outro && sep) { const d = { id: novoId(), tipo: 'dif', nome: '', membros: [outro.nome, sep.nome] }; tocar(d); itens.push(d); }
    });
  }
  async function saoDiferentes(a, b) {
    await mudar((itens) => { const d = { id: novoId(), tipo: 'dif', nome: '', membros: [a.nomes[0].nome, b.nomes[0].nome] }; tocar(d); itens.push(d); });
  }

  function abrirFolha(html, aoAbrir) {
    App().abrirDialogo('<div class="fundo-dialogo folha-fundo"><div class="dialogo g-folha rd-folha" role="dialog"><div class="puxador" aria-hidden="true"></div>' + html + '</div></div>',
      () => { /* só fecha */ }, { fora: true });
    const f = document.querySelector('#dialogo .rd-folha');
    f.addEventListener('click', (e) => { if (e.target.closest('[data-folha="fechar"]')) App().fecharDialogo(); });
    if (aoAbrir) aoAbrir(f);
  }

  async function folhaJuntar(id) {
    const { P, g } = await acharGrupo(id);
    if (!g) return;
    const marcados = new Set();
    const outros = P.grupos.filter(x => x !== g).map(x => ({ x, s: parecido(g, x) }));
    const parecidos = outros.filter(o => o.s >= 0.5).sort((a, b) => b.s - a.s).slice(0, 8);
    const linha = (x) => {
      const r = x.compras;
      const menor = r.reduce((m, c) => (c.unit < m.unit ? c : m), r[0]);
      return `<button type="button" class="rd-sel${marcados.has(x.id) ? ' on' : ''}" data-rd-marca="${esc(x.id)}"><span class="ck">${marcados.has(x.id) ? '✓' : ''}</span>` +
        `<span><b>${esc(x.nome)}</b><small>${esc(r[0].loja)} · ${App().plural(r.length, '1 compra', '# compras')} · ${r.length > 1 ? 'menor ' : ''}${brl(menor.unit)}</small></span></button>`;
    };
    const lista = (busca) => {
      const b = chave(busca);
      if (b) {
        const achados = outros.filter(o => o.x.nomeK.includes(b) || o.x.nomes.some(n => n.k.includes(b))).slice(0, 30);
        return '<div class="folha-sec">Encontrados</div>' + (achados.length ? achados.map(o => linha(o.x)).join('') : '<p class="sub">Nenhum item com esse nome.</p>');
      }
      return parecidos.length ? '<div class="folha-sec">Parecidos</div>' + parecidos.map(o => linha(o.x)).join('')
        : '<p class="sub">Nenhum item parecido. Busque pelo nome.</p>';
    };
    abrirFolha(`<h3>Juntar com…</h3><p class="sub">Marque os itens que são o <b>mesmo produto</b> que “${esc(g.nome)}”.</p>` +
      '<input id="rd-j-busca" type="search" placeholder="🔎 Buscar outro item" autocomplete="off">' +
      `<div id="rd-j-lista">${lista('')}</div>` +
      '<div class="botoes"><button class="botao" type="button" data-folha="fechar">Voltar</button><button class="botao primario" type="button" id="rd-j-ok" disabled>Juntar</button></div>', (f) => {
      const atualizar = () => {
        $('rd-j-lista').innerHTML = lista($('rd-j-busca').value);
        $('rd-j-ok').disabled = !marcados.size;
        $('rd-j-ok').textContent = marcados.size ? `Juntar (${marcados.size})` : 'Juntar';
      };
      $('rd-j-busca').addEventListener('input', atualizar);
      f.addEventListener('click', async (e) => {
        const m = e.target.closest('[data-rd-marca]');
        if (m) { const k = m.dataset.rdMarca; if (marcados.has(k)) marcados.delete(k); else marcados.add(k); atualizar(); return; }
        if (e.target.closest('#rd-j-ok') && marcados.size) {
          const gs = [g].concat(P.grupos.filter(x => marcados.has(x.id)));
          App().fecharDialogo();
          await juntar(gs, g.entrada && g.entrada.nome ? g.entrada.nome : g.nome);
          App().toast(gs.length === 2 ? 'Itens juntados 🔗' : `${gs.length} itens juntados 🔗`);
          const { g: novo } = await acharGrupo(g.id);
          if (novo && novo.id !== g.id) App().mostrarTela('radar-item', { empilhar: false, dados: { id: novo.id } });
          await renderItem({ id: novo ? novo.id : g.id });
        }
      });
    });
  }
  async function pedirNome(id) {
    const { g } = await acharGrupo(id);
    if (!g) return;
    const ok = await App().dialogoCampos({
      titulo: 'Mudar o nome', texto: 'O nome que aparece no Radar. Os nomes das notas continuam iguais.',
      campos: [{ id: 'dlg-rd-nome', rotulo: 'Nome', valor: g.nome }],
      aoConfirmar: async (v) => {
        const nome = String(v['dlg-rd-nome'] || '').replace(/\s+/g, ' ').trim().slice(0, 120);
        if (!nome) return 'Escreva o nome.';
        await mudarNome(g, nome);
        return '';
      }
    });
    if (ok) { App().toast('Nome mudado'); await renderItem({ id: g.id }); }
  }
  async function folhaSeparar(id) {
    const { g } = await acharGrupo(id);
    if (!g || g.chaves.size < 2) return;
    const porK = new Map();
    g.nomes.forEach((n) => { if (!porK.has(n.k)) porK.set(n.k, n); });
    abrirFolha('<h3>Separar um nome</h3><p class="sub">O nome separado volta a ser um item sozinho (e o app não sugere juntar de novo).</p>' +
      Array.from(porK.values()).map(n => `<button type="button" class="pf-lin" data-rd-sep="${esc(n.k)}"><span class="pf-ic">✂️</span><span class="pf-tx"><b>${esc(n.nome)}</b>` +
        `<small>${App().plural(g.compras.filter(c => c.k === n.k).length, '1 compra', '# compras')}</small></span></button>`).join('') +
      '<div class="botoes"><button class="botao" type="button" data-folha="fechar">Voltar</button></div>', (f) => {
      f.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-rd-sep]');
        if (!b) return;
        App().fecharDialogo();
        await separar(g, b.dataset.rdSep);
        App().toast('Nome separado ✂️');
        const { g: novo } = await acharGrupo(g.id);
        const resto = novo || (await acharGrupo(Array.from(g.chaves).find(k => k !== b.dataset.rdSep))).g;
        if (resto && resto.id !== g.id) App().mostrarTela('radar-item', { empilhar: false, dados: { id: resto.id } });
        if (resto) await renderItem({ id: resto.id });
      });
    });
  }

  // ------------------------------------------------------------------
  //  Tela: itens parecidos
  // ------------------------------------------------------------------
  async function renderParecidos() {
    const P = await produtos();
    const ps = pares(P).slice(0, 60);
    const um = (g) => {
      const lojas = Array.from(new Set(g.compras.map(c => c.loja)));
      return `<div class="n"><span>🧾</span><div>${esc(g.nome)}<small>${esc(lojas.slice(0, 2).join(', '))}${lojas.length > 2 ? '…' : ''} · ${App().plural(g.compras.length, '1 compra', '# compras')}</small></div></div>`;
    };
    $('rdp-corpo').innerHTML = !ps.length
      ? '<div class="vazio">✓ Nenhum item parecido para conferir.</div>'
      : '<p class="dica rd-dica">Cada mercado escreve o nome de um jeito. Se for o mesmo produto, toque em <b>Juntar</b>: as compras passam a ser comparadas juntas.</p>' +
        ps.map(p => `<div class="rd-par">${um(p.a)}<div class="eq">parece o mesmo que</div>${um(p.b)}` +
          `<div class="bts"><button class="botao" type="button" data-rd-dif="${esc(p.a.id)}|${esc(p.b.id)}">São diferentes</button>` +
          `<button class="botao primario" type="button" data-rd-junta="${esc(p.a.id)}|${esc(p.b.id)}">🔗 Juntar</button></div></div>`).join('');
    return true;
  }

  // ------------------------------------------------------------------
  //  Navegação
  // ------------------------------------------------------------------
  function ehTela(n) { return TELAS.includes(n); }
  async function preparar(tela, dados) {
    await lerFiltros();
    if (tela === 'radar') return renderRadar();
    if (tela === 'radar-item') return renderItem(dados || {});
    if (tela === 'radar-parecidos') return renderParecidos();
    return false;
  }
  async function ir(tela, dados = {}) {
    if (!(await preparar(tela, dados))) { App().toast('Este item não existe mais.'); return; }
    App().mostrarTela(tela, { dados });
  }
  async function mostrar(tela, dados) {
    if (!(await preparar(tela, dados))) { history.back(); return; }
    App().mostrarTela(tela, { empilhar: false, dados: dados || {} });
  }
  async function podeSair() { return true; }
  async function aoSincronizar() {
    const t = App().telaAtual();
    if (ehTela(t)) preparar(t, App().dadosTela() || {});
  }
  function folhaPeriodo() {
    abrirFolha('<h3>Período</h3><p class="sub">Os preços de qual período o Radar usa.</p>' +
      PERIODOS.map(([m, t]) => `<button class="op-radio${m === R.meses ? ' on' : ''}" type="button" data-rd-meses="${m}"><span class="bola"></span>${t}</button>`).join(''), (f) => {
      f.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-rd-meses]');
        if (!b) return;
        R.meses = Number(b.dataset.rdMeses);
        guardarFiltros();
        App().fecharDialogo();
        const t = App().telaAtual();
        if (ehTela(t)) await preparar(t, App().dadosTela() || {});
      });
    });
  }

  function ligar() {
    $('rdr-voltar').onclick = () => App().voltar();
    $('rdi-voltar').onclick = () => App().voltar();
    $('rdp-voltar').onclick = () => App().voltar();
    $('rdr-periodo').onclick = folhaPeriodo;
    let relogio = null;
    $('rdr-busca').addEventListener('input', (e) => {
      R.busca = e.target.value;
      clearTimeout(relogio);
      relogio = setTimeout(async () => { $('rdr-corpo').innerHTML = R.aba === 'produtos' ? await htmlProdutos() : await htmlCombustivel(); }, 200);
    });
    $('rdr-abas').addEventListener('click', (e) => {
      const b = e.target.closest('[data-rd-aba]');
      if (!b || b.dataset.rdAba === R.aba) return;
      R.aba = b.dataset.rdAba;
      R.busca = '';
      guardarFiltros();
      renderRadar();
    });
    $('rdr-corpo').addEventListener('click', (e) => {
      const it = e.target.closest('[data-rd-item]');
      if (it) { ir('radar-item', { id: it.dataset.rdItem }); return; }
      if (e.target.closest('[data-rd="parecidos"]')) { ir('radar-parecidos', {}); return; }
      if (e.target.closest('[data-rd="escondidos"]')) { folhaEscondidos(); return; } // v25
      const c = e.target.closest('[data-rd-comb]');
      if (c) { R.comb = c.dataset.rdComb; guardarFiltros(); renderRadar(); return; }
      const p = e.target.closest('[data-rd-posto]');
      if (p) folhaPosto(p.dataset.rdPosto);
    });
    $('rdi-corpo').addEventListener('click', (e) => {
      const id = (App().dadosTela() || {}).id;
      const l = e.target.closest('[data-rd-lanc]');
      if (l) { App().abrirVer({ tipo: 'lanc', id: l.dataset.rdLanc }); return; }
      const b = e.target.closest('[data-rd]');
      if (!b || !id) return;
      if (b.dataset.rd === 'juntar') folhaJuntar(id);
      if (b.dataset.rd === 'nome') pedirNome(id);
      if (b.dataset.rd === 'separar') folhaSeparar(id);
      if (b.dataset.rd === 'esconder') esconderItem(id); // v25
    });
    $('rdp-corpo').addEventListener('click', async (e) => {
      const j = e.target.closest('[data-rd-junta]');
      const d = e.target.closest('[data-rd-dif]');
      if (!j && !d) return;
      const [a, b] = (j || d).dataset[j ? 'rdJunta' : 'rdDif'].split('|');
      const P = await produtos();
      const ga = P.grupos.find(x => x.id === a);
      const gb = P.grupos.find(x => x.id === b);
      if (!ga || !gb) { renderParecidos(); return; }
      const y = window.scrollY;
      if (j) { await juntar([ga, gb], ga.entrada && ga.entrada.nome ? ga.entrada.nome : (gb.entrada && gb.entrada.nome) || ''); App().toast('Itens juntados 🔗'); }
      else { await saoDiferentes(ga, gb); App().toast('Certo: não pergunto de novo.'); }
      await renderParecidos();
      window.scrollTo(0, y);
    });
  }
  ligar();

  return {
    ehTela, ir, mostrar, podeSair, aoSincronizar, resumoInicio, sincronizar, prepararEnvio, aplicarResposta, pendentes,
    abrir: () => ir('radar', {}),
    // usados nos testes
    _chave: chave, _tamanho: tamanho, _tipoLoja: tipoLoja, _generico: (n) => ehGenerico(chave(n)), _bonito: bonito, _parecido: (a, b) => parecido({ nomeK: chave(a) }, { nomeK: chave(b) }), _produtos: produtos, _pares: pares, _R: R
  };
})();
