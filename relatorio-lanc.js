// =====================================================================
//  RELATÓRIO DA TELA LANÇAMENTOS (v19)
//  + da tela Lançamentos > "📊 Relatório (Excel ou PDF)".
//  Modelo "Completo" (tudo, só muda o período) ou "Personalizado"
//  (o que mostrar, mais filtros e as partes). As contas são feitas aqui
//  (montar = função pura, usada nos testes). O Excel, o LibreOffice e o
//  link do Google Planilhas são desenhados pelo servidor; o PDF é feito
//  aqui mesmo, no celular (funciona sem internet).
//  Depois de pronto, o compartilhar e o e-mail são os do relatório do
//  veículo (exportar.js).
// =====================================================================
const RelLanc = (() => {
  const $ = (id) => document.getElementById(id);
  const App = () => window.App;
  const esc = (s) => App().esc(s);

  const PARTES = [
    ['resumo', 'Resumo', 'Total, média por dia, maior gasto, comparação com o período anterior e gráficos'],
    ['lancamentos', 'Lançamentos', 'Um por linha, com todos os dados (data, lugar, categoria, pagamento, cartão, cidade…)'],
    ['itens', 'Itens das notas', 'Cada produto de cada nota: quantidade, preço, lugar e data'],
    ['categorias', 'Categorias por mês', 'Tabela: cada categoria em cada mês'],
    ['dias', 'Dia a dia', 'Total de cada dia e o dia da semana mais caro'],
    ['lugares', 'Lugares', 'Onde mais gastou: vezes, total e gasto médio'],
    ['pagamentos', 'Pagamentos e cartões', 'Total por forma de pagamento, cartão e banco'],
    ['cidades', 'Cidades', 'Quanto gastou em cada cidade'],
    ['grupos', 'Grupos', 'Por pessoa: pagou, consumiu e saldo; os acertos'],
    ['precos', 'Preços', 'O mesmo produto em lugares diferentes: mais barato e mais caro'],
    ['taxas', 'Taxas e descontos', 'Taxa do garçom, descontos e arredondamentos'],
    ['pendencias', 'Pendências', 'Para revisar, sem forma de pagamento, notas não lidas']
  ];
  const ATALHOS = [['mes', 'Este mês'], ['passado', 'Mês passado'], ['30', 'Últimos 30 dias'], ['ano', 'Este ano'], ['tudo', 'Tudo']];
  const TIPOS = [['lanc', '🧾 Lançamentos'], ['veic', '🚗 Veículos'], ['grupo', '👥 Grupos']];
  const FORMATOS = [
    { id: 'xlsx', sigla: 'XLSX', cor: '#1e7145', nome: 'Excel', texto: 'Uma aba para cada parte', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
    { id: 'ods', sigla: 'ODS', cor: '#18a303', nome: 'LibreOffice', texto: 'Formato aberto e gratuito', mime: 'application/vnd.oasis.opendocument.spreadsheet' },
    { id: 'link', sigla: 'G', cor: '#0f9d58', nome: 'Google Planilhas', texto: 'Um link (vale por 30 dias)' },
    { id: 'pdf', sigla: 'PDF', cor: '#c62828', nome: 'PDF', texto: 'Para ver ou imprimir', mime: 'application/pdf' }
  ];
  const FILTROS = [['cat', 'Categoria'], ['meio', 'Forma de pagamento'], ['cartao', 'Cartão'], ['cidade', 'Cidade'], ['lugar', 'Lugar'], ['como', 'Como foi lançado']];
  const COMO = { voz: '🎤 Voz', foto: '📷 Foto', arquivo: '📄 Arquivo', texto: '✏️ Texto', veiculo: '🚗 Veículo', grupo: '👥 Grupo' };
  const SEM = { cartao: 'Sem cartão', cidade: 'Sem cidade', lugar: 'Sem lugar', meio: 'Não informado', cat: 'Sem categoria' };
  const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

  // ------------------------------------------------------------------
  //  Utilidades
  // ------------------------------------------------------------------
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const dataBR = (s) => { const p = String(s || '').split('-'); return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : ''; };
  const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
  const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  function brl(v) { return 'R$ ' + (Number(v) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function diasEntre(de, ate) { const a = new Date(de + 'T12:00'), b = new Date(ate + 'T12:00'); return Math.round((b - a) / 86400000) + 1; }
  function somaDias(s, n) { const d = new Date(s + 'T12:00'); d.setDate(d.getDate() + n); return iso(d); }

  /** Período de um atalho (Este mês etc.). */
  function periodoAtalho(qual, hoje = new Date(), primeiro = '') {
    const y = hoje.getFullYear(), m = hoje.getMonth();
    if (qual === 'mes') return { de: iso(new Date(y, m, 1)), ate: iso(hoje) };
    if (qual === 'passado') return { de: iso(new Date(y, m - 1, 1)), ate: iso(new Date(y, m, 0)) };
    if (qual === '30') { const d = new Date(hoje); d.setDate(d.getDate() - 29); return { de: iso(d), ate: iso(hoje) }; }
    if (qual === 'ano') return { de: iso(new Date(y, 0, 1)), ate: iso(hoje) };
    return { de: primeiro || iso(new Date(y, 0, 1)), ate: iso(hoje) };
  }

  /** "Rua X, 10 - Centro, Piraju - SP, 18800-000" -> "Piraju". */
  function cidadeDe(endereco) {
    const t = String(endereco || '').replace(/\b\d{5}-?\d{3}\b/g, '').replace(/,?\s*Brasil\s*$/i, '').trim();
    if (!t) return '';
    const m = t.match(/([^,\-–]+?)\s*[-,–]\s*([A-Za-z]{2})\s*[,.]?\s*$/);
    if (m && /^[A-Za-z]{2}$/.test(m[2]) && m[1].trim().length > 1) return arrumarNome(m[1].trim());
    return '';
  }
  function arrumarNome(s) {
    if (s !== s.toUpperCase()) return s;
    return s.toLowerCase().replace(/(^|\s)(\S)/g, (x, a, b) => a + b.toUpperCase()).replace(/\b(De|Da|Do|Das|Dos|E)\b/g, (x) => x.toLowerCase());
  }

  // ------------------------------------------------------------------
  //  Os gastos (lançamentos, veículos e grupos) num formato só
  // ------------------------------------------------------------------
  async function coletar(opts = {}) {
    const perfil = (await Perfil.obter()) || {};
    const eu = perfil.nome || '';
    const lancs = (await Banco.todos('lancamentos')).filter(l => !l.excluirPendente);
    const arqs = await Banco.todos('arquivos');
    const temArq = new Set(arqs.filter(a => !a.remover && (a.tipo === 'foto' || a.tipo === 'documento' || a.tipo === 'audio')).map(a => a.lancamentoId));
    const itens = lancs.map((l) => {
      const d = new Date(l.dataHora || l.criadoEm || Date.now());
      return {
        tipo: 'lanc', id: l.id, quando: d.getTime(), data: iso(d), hora: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`,
        descricao: l.descricao || l.estabelecimento || (l.status === 'aguardando_ia' ? 'Esperando a IA' : 'Lançamento'), estabelecimento: l.estabelecimento || '',
        categoria: l.categoria || '', meio: l.meioPagamento || '', cartao: l.meioPagamento && !App().ehDinheiro(l.meioPagamento) ? (l.banco || '') : '',
        titular: l.titular || '', valor: l.valorTotal == null ? null : Number(l.valorTotal), cidade: cidadeDe(l.endereco), quem: l.participante || eu,
        como: l.origem || 'texto', status: l.status || 'confirmado', itens: Array.isArray(l.itens) ? l.itens : [],
        lat: l.lat, lng: l.lng, temArquivo: temArq.has(l.id), noServidor: !!l.versaoBase
      };
    });
    const doVeiculo = typeof Veiculos !== 'undefined' && Veiculos.paraRelatorio ? await Veiculos.paraRelatorio() : [];
    doVeiculo.forEach(r => itens.push(Object.assign({ tipo: 'veic', como: 'veiculo', quem: eu, status: 'confirmado', cidade: cidadeDe(r.endereco) }, r)));
    const g = typeof Grupos !== 'undefined' && Grupos.paraRelatorio ? await Grupos.paraRelatorio(opts.grupoId) : { itens: [], grupos: [] };
    g.itens.forEach(x => itens.push(Object.assign({ tipo: 'grupo', como: 'grupo', status: 'confirmado', cidade: '', itens: [] }, x)));
    return { itens: itens.sort((a, b) => a.quando - b.quando), grupos: g.grupos, eu };
  }

  /** As opções de cada filtro (o que existe no período). */
  function opcoesFiltros(itens) {
    const o = { cat: new Set(), meio: new Set(), cartao: new Set(), cidade: new Set(), lugar: new Set(), como: new Set() };
    itens.forEach((x) => {
      o.cat.add(x.categoria || SEM.cat); o.meio.add(x.meio || SEM.meio); o.cartao.add(x.cartao || SEM.cartao);
      o.cidade.add(x.cidade || SEM.cidade); o.lugar.add(x.estabelecimento || SEM.lugar); o.como.add(COMO[x.como] || COMO.texto);
    });
    const r = {};
    Object.keys(o).forEach((k) => {
      const lista = [...o[k]];
      const sem = Object.values(SEM);
      r[k] = lista.filter(v => !sem.includes(v)).sort((a, b) => a.localeCompare(b, 'pt-BR')).concat(lista.filter(v => sem.includes(v)));
    });
    return r;
  }
  function valorFiltro(x, k) {
    if (k === 'cat') return x.categoria || SEM.cat;
    if (k === 'meio') return x.meio || SEM.meio;
    if (k === 'cartao') return x.cartao || SEM.cartao;
    if (k === 'cidade') return x.cidade || SEM.cidade;
    if (k === 'lugar') return x.estabelecimento || SEM.lugar;
    return COMO[x.como] || COMO.texto;
  }

  /** Os gastos que entram: período, o que mostrar e os filtros (null = todos). */
  function filtrar(itens, o) {
    return itens.filter((x) => {
      if (x.data < o.de || x.data > o.ate) return false;
      if (o.modelo !== 'personalizado') return true;
      if (o.mostrar && !o.mostrar[x.tipo]) return false;
      for (const [k] of FILTROS) { const sel = o.filtros && o.filtros[k]; if (sel && !sel.includes(valorFiltro(x, k))) return false; }
      if (o.filtros && o.filtros.vmin != null && (x.valor == null || x.valor < o.filtros.vmin)) return false;
      if (o.filtros && o.filtros.vmax != null && (x.valor == null || x.valor > o.filtros.vmax)) return false;
      return true;
    });
  }

  // ------------------------------------------------------------------
  //  As abas do relatório (função pura)
  // ------------------------------------------------------------------
  const C = (n, f, w, extra) => Object.assign({ n, f: f || 'texto', w: w || 0 }, extra || {});
  function agrupar(lista, chave) {
    const m = new Map();
    lista.forEach((x) => { const k = chave(x); if (k == null) return; const g = m.get(k) || { k, n: 0, total: 0, lista: [] }; g.n++; g.total = r2(g.total + (x.valor || 0)); g.lista.push(x); m.set(k, g); });
    return [...m.values()];
  }
  function nomeAquivo(eu, de, ate) {
    const limpar = (s) => semAcento(s).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    const f = (s) => s.slice(8, 10) + '-' + s.slice(5, 7) + '-' + s.slice(0, 4);
    return `Gastos_${limpar((eu || '').split(' ')[0]) || 'relatorio'}_${f(de)}_a_${f(ate)}`;
  }
  function ehTaxa(nome) { return /\b(taxa (de )?servi[cç]o|gorjeta|gar[cç]om|couvert)\b/i.test(String(nome || '')); }
  function ehDesconto(it) { return /desconto/i.test(String(it.nome || '')) || (it.valor != null && it.valor < 0); }
  function ehArredonda(nome) { return /arredonda/i.test(String(nome || '')); }
  function precoUnit(it) { if (it.unitario != null) return Number(it.unitario); if (it.valor != null && it.qtd) return Number(it.valor) / Number(it.qtd); return it.valor != null ? Number(it.valor) : null; }

  /**
   * dados: { itens (todos), grupos, eu }; o: { modelo, de, ate, mostrar, filtros, partes[], grupoId, agora }
   * Devolve { nome, titulo, sub, abas: [{ nome, titulo, sub, blocos }] } (o mesmo que o servidor desenha).
   */
  function montar(dados, o) {
    const partes = o.modelo === 'personalizado' && o.partes && o.partes.length ? o.partes : PARTES.map(p => p[0]);
    const lista = filtrar(dados.itens, o);
    const comValor = lista.filter(x => x.valor != null);
    const total = r2(comValor.reduce((s, x) => s + x.valor, 0));
    const n = diasEntre(o.de, o.ate);
    const antesDe = somaDias(o.de, -n), antesAte = somaDias(o.de, -1);
    const anterior = filtrar(dados.itens, Object.assign({}, o, { de: antesDe, ate: antesAte }));
    const totalAnt = r2(anterior.filter(x => x.valor != null).reduce((s, x) => s + x.valor, 0));
    const agora = o.agora || new Date();
    const periodo = `${dataBR(o.de)} a ${dataBR(o.ate)}`;
    const mostrarTxt = o.modelo === 'personalizado' && o.mostrar ? TIPOS.filter(t => o.mostrar[t[0]]).map(t => t[1].replace(/^\S+\s/, '').toLowerCase()).join(', ') : 'lançamentos, veículos e grupos';
    const sub = `${periodo} · ${mostrarTxt} · gerado em ${agora.toLocaleDateString('pt-BR')} às ${agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} · app Controle de Gastos`;
    const abas = [];
    const aba = (id, titulo, blocos, cor) => abas.push({ id, nome: (PARTES.find(p => p[0] === id) || [id, titulo])[1], titulo, blocos, cor });
    const pct = (v) => (total > 0 ? r2(v / total * 10000) / 10000 : 0);

    if (partes.includes('resumo')) {
      const maior = comValor.slice().sort((a, b) => b.valor - a.valor)[0];
      const porDia = agrupar(comValor, x => x.data).sort((a, b) => b.total - a.total);
      const porLugar = agrupar(comValor.filter(x => x.estabelecimento), x => x.estabelecimento).sort((a, b) => b.total - a.total);
      const variacao = totalAnt > 0 ? (total - totalAnt) / totalAnt : null;
      const cats = agrupar(comValor, x => x.categoria || SEM.cat).sort((a, b) => b.total - a.total);
      const meios = agrupar(comValor, x => x.meio || SEM.meio).sort((a, b) => b.total - a.total);
      const blocos = [
        { t: 'cartoes', itens: [
          { r: 'Total gasto', v: total, f: 'brl', n: App().plural(lista.length, '1 lançamento', '# lançamentos') },
          { r: 'Média por dia', v: r2(total / n), f: 'brl', n: App().plural(n, '1 dia', '# dias'), cor: '#2f6fb0' },
          { r: 'Período anterior', v: totalAnt, f: 'brl', n: variacao == null ? `${dataBR(antesDe)} a ${dataBR(antesAte)}` : `${variacao >= 0 ? '▲' : '▼'} ${Math.abs(Math.round(variacao * 100))}% ${variacao >= 0 ? 'a mais agora' : 'a menos agora'}`, cor: variacao != null && variacao > 0 ? '#b03a2e' : '#1f7a45' }
        ] },
        { t: 'cartoes', itens: [
          { r: 'Maior gasto', v: maior ? maior.valor : '', f: 'brl', n: maior ? maior.descricao : '', cor: '#d9822b' },
          { r: 'Dia mais caro', v: porDia[0] ? porDia[0].total : '', f: 'brl', n: porDia[0] ? `${dataBR(porDia[0].k)} (${DIAS[new Date(porDia[0].k + 'T12:00').getDay()]})` : '', cor: '#7a5cc7' },
          { r: 'Onde mais gastou', v: porLugar[0] ? porLugar[0].total : '', f: 'brl', n: porLugar[0] ? porLugar[0].k : '', cor: '#1f7a45' }
        ] },
        { t: 'tabela', titulo: 'Por categoria', cols: [C('Categoria', 'texto', 170), C('Lançamentos', 'int', 100), C('Total', 'brl', 120), C('%', 'pct', 70)],
          linhas: cats.map(g => [g.k, g.n, g.total, pct(g.total)]), total: ['Total', comValor.length, total, total > 0 ? 1 : 0], grafico: { tipo: 'pizza', titulo: 'Gastos por categoria', rot: 0, val: 2, max: 10 } },
        { t: 'tabela', titulo: 'Por forma de pagamento', cols: [C('Forma de pagamento', 'texto', 170), C('Lançamentos', 'int', 100), C('Total', 'brl', 120), C('%', 'pct', 70)],
          linhas: meios.map(g => [g.k, g.n, g.total, pct(g.total)]), total: ['Total', comValor.length, total, total > 0 ? 1 : 0] }
      ];
      if (n <= 62) {
        const dias = [];
        for (let k = 0; k < n; k++) { const d = somaDias(o.de, k); const g = porDia.find(x => x.k === d); dias.push([d, g ? g.total : 0]); }
        blocos.push({ t: 'tabela', titulo: 'Por dia', cols: [C('Dia', 'data', 170), C('Total', 'brl', 100)], linhas: dias, grafico: { tipo: 'colunas', titulo: 'Gastos por dia', rot: 0, val: 1, max: 62 } });
      } else {
        const porMes = agrupar(comValor, x => x.data.slice(0, 7)).sort((a, b) => a.k.localeCompare(b.k));
        blocos.push({ t: 'tabela', titulo: 'Por mês', cols: [C('Mês', 'texto', 170), C('Total', 'brl', 100)], linhas: porMes.map(g => [`${MESES[Number(g.k.slice(5)) - 1]}/${g.k.slice(0, 4)}`, g.total]), grafico: { tipo: 'colunas', titulo: 'Gastos por mês', rot: 0, val: 1, max: 36 } });
      }
      aba('resumo', `Relatório de gastos — ${dados.eu || 'você'}`, blocos, '#1d3a5c');
    }

    if (partes.includes('lancamentos')) {
      const linhas = lista.map(x => [x.data, x.tipo === 'lanc' ? x.hora : '', x.descricao, x.estabelecimento, x.categoria, x.meio, [x.cartao, x.titular].filter(Boolean).join(' · '),
        x.valor, x.cidade, x.tipo === 'lanc' ? 'Lançamento' : x.tipo === 'veic' ? 'Veículo' + (x.veiculo ? ' · ' + x.veiculo : '') : 'Grupo' + (x.grupo ? ' · ' + x.grupo : ''),
        (COMO[x.como] || '').replace(/^\S+\s/, ''), x.quem,
        x.temArquivo && x.noServidor ? { t: x.como === 'voz' ? 'ouvir' : x.como === 'arquivo' ? 'ver arquivo' : 'ver foto', a: x.id } : '',
        x.lat != null && x.lng != null ? { t: 'mapa', u: `https://www.google.com/maps/search/?api=1&query=${Number(x.lat).toFixed(6)},${Number(x.lng).toFixed(6)}` } : '']);
      aba('lancamentos', 'Lançamentos', [{ t: 'tabela', cols: [C('Data', 'data', 85), C('Hora', 'hora', 55), C('Descrição', 'texto', 170), C('Estabelecimento', 'texto', 180), C('Categoria', 'texto', 110),
        C('Pagamento', 'texto', 90), C('Cartão', 'texto', 110), C('Valor', 'brl', 100), C('Cidade', 'texto', 110), C('Tipo', 'texto', 120), C('Lançado por', 'texto', 90),
        C('Quem lançou', 'texto', 120, { p: 0 }), C('Nota / áudio', 'link', 90, { p: 0 }), C('Mapa', 'link', 60, { p: 0 })],
      linhas, total: ['', '', '', '', '', '', 'Total', total] }]);
    }

    const comItens = [];
    lista.forEach(x => (x.itens || []).forEach(it => comItens.push({ x, it })));
    if (partes.includes('itens')) {
      const linhas = comItens.map(({ x, it }) => [x.data, x.estabelecimento || x.descricao, (it.nome || 'Item') + (it.auto ? ' 🤖' : ''), it.qtd, it.unidade || '', it.unitario, it.valor, x.categoria]);
      const somaItens = r2(comItens.reduce((s, c) => s + (Number(c.it.valor) || 0), 0));
      const porProduto = agrupar(comItens.filter(c => !(Number(c.it.valor) < 0)).map(c => ({ valor: Number(c.it.valor) || 0, nome: c.it.nome })), c => arrumarNome(String(c.nome || 'Item').split(' ').slice(0, 2).join(' '))).sort((a, b) => b.total - a.total).slice(0, 10);
      aba('itens', 'Itens das notas', [
        { t: 'tabela', cols: [C('Data', 'data', 85), C('Estabelecimento', 'texto', 180), C('Produto', 'texto', 220), C('Qtd', 'num3', 70), C('Unid.', 'texto', 50), C('Preço unit.', 'brl', 95), C('Valor', 'brl', 95), C('Categoria', 'texto', 110)],
          linhas, total: ['', '', 'Total dos itens', '', '', '', somaItens, ''] },
        { t: 'tabela', titulo: 'O que mais pesou', cols: [C('Produto', 'texto', 180), C('Vezes', 'int', 70), C('Total', 'brl', 100)], linhas: porProduto.map(g => [g.k, g.n, g.total]), grafico: { tipo: 'barras', titulo: 'O que mais pesou (itens)', rot: 0, val: 2, max: 10 } }
      ]);
    }

    if (partes.includes('categorias')) {
      const meses = [...new Set(comValor.map(x => x.data.slice(0, 7)))].sort();
      const cats = agrupar(comValor, x => x.categoria || SEM.cat).sort((a, b) => b.total - a.total);
      const nomeMes = (k) => `${MESES[Number(k.slice(5)) - 1]}/${k.slice(2, 4)}`;
      const linhas = cats.map(g => [g.k].concat(meses.map(m => r2(g.lista.filter(x => x.data.slice(0, 7) === m).reduce((s, x) => s + x.valor, 0)))).concat([g.total]));
      const tot = ['Total'].concat(meses.map(m => r2(comValor.filter(x => x.data.slice(0, 7) === m).reduce((s, x) => s + x.valor, 0)))).concat([total]);
      aba('categorias', 'Categorias por mês', [{ t: 'tabela', cols: [C('Categoria', 'texto', 160)].concat(meses.map(m => C(nomeMes(m), 'brlz', 100))).concat([C('Total', 'brl', 110)]),
        linhas, total: tot, grafico: meses.length ? { tipo: 'colunas', titulo: 'Categorias por mês', rot: 0, val: meses.slice(-6).map(m => 1 + meses.indexOf(m)), max: 10 } : null }]);
    }

    if (partes.includes('dias')) {
      const porDia = agrupar(comValor, x => x.data).sort((a, b) => a.k.localeCompare(b.k));
      const semana = DIAS.map((d, i) => { const g = comValor.filter(x => new Date(x.data + 'T12:00').getDay() === i); const t = r2(g.reduce((s, x) => s + x.valor, 0)); const nd = new Set(g.map(x => x.data)).size; return [d, g.length, t, nd ? r2(t / nd) : 0]; });
      aba('dias', 'Dia a dia', [
        { t: 'tabela', cols: [C('Data', 'data', 100), C('Dia da semana', 'texto', 110), C('Lançamentos', 'int', 100), C('Total', 'brl', 110)],
          linhas: porDia.map(g => [g.k, DIAS[new Date(g.k + 'T12:00').getDay()], g.n, g.total]), total: ['Total', '', comValor.length, total], grafico: { tipo: 'colunas', titulo: 'Gastos por dia', rot: 0, val: 3, max: 60 } },
        { t: 'tabela', titulo: 'Por dia da semana', cols: [C('Dia', 'texto', 110), C('Lançamentos', 'int', 100), C('Total', 'brl', 110), C('Média por dia', 'brl', 110)], linhas: semana }
      ]);
    }

    if (partes.includes('lugares')) {
      const g = agrupar(comValor.filter(x => x.estabelecimento), x => semAcento(x.estabelecimento)).sort((a, b) => b.total - a.total);
      aba('lugares', 'Lugares', [{ t: 'tabela', cols: [C('Lugar', 'texto', 220), C('Categoria', 'texto', 120), C('Cidade', 'texto', 120), C('Vezes', 'int', 70), C('Total', 'brl', 110), C('Gasto médio', 'brl', 110), C('Última vez', 'data', 95)],
        linhas: g.map(x => { const ult = x.lista[x.lista.length - 1]; return [ult.estabelecimento, ult.categoria, ult.cidade, x.n, x.total, r2(x.total / x.n), ult.data]; }),
        grafico: { tipo: 'barras', titulo: 'Onde mais gastou', rot: 0, val: 4, max: 10 } }]);
    }

    if (partes.includes('pagamentos')) {
      const g = agrupar(comValor, x => [x.meio || SEM.meio, x.cartao || '—', x.titular || ''].join('|')).sort((a, b) => b.total - a.total);
      const credito = comValor.filter(x => /cr[eé]dito/i.test(x.meio));
      aba('pagamentos', 'Pagamentos e cartões', [
        { t: 'tabela', cols: [C('Forma de pagamento', 'texto', 160), C('Cartão / banco', 'texto', 140), C('Titular', 'texto', 130), C('Lançamentos', 'int', 100), C('Total', 'brl', 110)],
          linhas: g.map(x => x.k.split('|').concat([x.n, x.total])), total: ['Total', '', '', comValor.length, total], grafico: { tipo: 'pizza', titulo: 'Formas de pagamento', rot: 0, val: 4, max: 8 } },
        { t: 'tabela', titulo: 'Compras no crédito (para conferir a fatura)', cols: [C('Conferido', 'caixa', 80), C('Data', 'data', 85), C('Descrição', 'texto', 170), C('Estabelecimento', 'texto', 170), C('Cartão', 'texto', 120), C('Valor', 'brl', 100)],
          linhas: credito.map(x => [false, x.data, x.descricao, x.estabelecimento, [x.cartao, x.titular].filter(Boolean).join(' · '), x.valor]),
          total: ['', '', '', '', 'Total no crédito', r2(credito.reduce((s, x) => s + x.valor, 0))] }
      ]);
    }

    if (partes.includes('cidades')) {
      const g = agrupar(comValor, x => x.cidade || SEM.cidade).sort((a, b) => b.total - a.total);
      aba('cidades', 'Cidades', [{ t: 'tabela', cols: [C('Cidade', 'texto', 170), C('Lançamentos', 'int', 100), C('Total', 'brl', 110), C('%', 'pct', 70)],
        linhas: g.map(x => [x.k, x.n, x.total, pct(x.total)]), total: ['Total', comValor.length, total, total > 0 ? 1 : 0], grafico: { tipo: 'barras', titulo: 'Gastos por cidade', rot: 0, val: 2, max: 10 } }]);
    }

    if (partes.includes('grupos')) {
      const blocos = [];
      (dados.grupos || []).forEach((G) => {
        const desp = G.despesas.filter(d => d.data >= o.de && d.data <= o.ate);
        const acs = G.acertos.filter(a => a.data >= o.de && a.data <= o.ate);
        blocos.push({ t: 'tabela', titulo: `${G.nome} · cada um`, cols: [C('Pessoa', 'texto', 160), C('Pagou', 'brl', 100), C('Parte (consumiu)', 'brl', 120), C('Acertou', 'brlz', 100), C('Recebeu', 'brlz', 100), C('Saldo', 'brlz', 110), C('Situação', 'texto', 110)],
          linhas: G.pessoas.map(p => [p.nome, p.pagou, p.parte, p.pagos, p.recebidos, p.saldo, p.saldo > 0.009 ? 'recebe' : p.saldo < -0.009 ? 'deve' : 'quite']) });
        blocos.push({ t: 'tabela', titulo: `${G.nome} · despesas`, cols: [C('Data', 'data', 85), C('Descrição', 'texto', 200), C('Categoria', 'texto', 110), C('Pago por', 'texto', 140), C('Valor', 'brl', 100)],
          linhas: desp.map(d => [d.data, d.descricao, d.categoria, d.pagoPor, d.valor]), total: ['', '', '', 'Total', r2(desp.reduce((s, d) => s + d.valor, 0))] });
        if (acs.length) blocos.push({ t: 'tabela', titulo: `${G.nome} · acertos feitos`, cols: [C('Data', 'data', 85), C('De', 'texto', 140), C('Para', 'texto', 140), C('Valor', 'brl', 100)], linhas: acs.map(a => [a.data, a.de, a.para, a.valor]) });
      });
      if (!blocos.length) blocos.push({ t: 'nota', texto: 'Nenhum grupo com despesas neste período.' });
      aba('grupos', 'Grupos', blocos);
    }

    if (partes.includes('precos')) {
      const m = new Map();
      comItens.forEach(({ x, it }) => {
        const p = precoUnit(it);
        if (p == null || p <= 0 || !x.estabelecimento || ehTaxa(it.nome) || ehDesconto(it)) return;
        const k = semAcento(it.nome).replace(/\s+/g, ' ');
        const g = m.get(k) || { nome: it.nome, un: it.unidade || '', lugares: new Map() };
        const lk = semAcento(x.estabelecimento);
        const atual = g.lugares.get(lk);
        if (!atual || p < atual.p) g.lugares.set(lk, { lugar: x.estabelecimento, p });
        m.set(k, g);
      });
      const linhas = [];
      m.forEach((g) => {
        if (g.lugares.size < 2) return;
        const ls = [...g.lugares.values()].sort((a, b) => a.p - b.p);
        const barato = ls[0], caro = ls[ls.length - 1];
        linhas.push([g.nome + (g.un && g.un !== 'un' ? ` (${g.un})` : ''), barato.lugar, r2(barato.p), caro.lugar, r2(caro.p), barato.p > 0 ? r2((caro.p - barato.p) / barato.p * 10000) / 10000 : 0]);
      });
      linhas.sort((a, b) => b[5] - a[5]);
      aba('precos', 'Preços', [linhas.length
        ? { t: 'tabela', cols: [C('Produto', 'texto', 220), C('Mais barato em', 'texto', 170), C('Preço', 'brl', 90), C('Mais caro em', 'texto', 170), C('Preço', 'brl', 90), C('Diferença', 'pct', 90)], linhas }
        : { t: 'nota', texto: 'Nenhum produto comprado em mais de um lugar neste período (os preços vêm dos itens das notas).' }]);
    }

    if (partes.includes('taxas')) {
      const det = [];
      comItens.forEach(({ x, it }) => {
        const tipo = ehTaxa(it.nome) ? 'Taxa do garçom' : ehDesconto(it) ? 'Desconto' : ehArredonda(it.nome) ? 'Arredondamento' : '';
        if (tipo) det.push([x.data, x.estabelecimento || x.descricao, tipo + (it.auto ? ' 🤖' : ''), it.nome, Number(it.valor) || 0]);
      });
      const soma = (t) => det.filter(d => d[2].indexOf(t) === 0);
      aba('taxas', 'Taxas e descontos', [
        { t: 'tabela', cols: [C('O quê', 'texto', 170), C('Vezes', 'int', 70), C('Total', 'brl', 110)],
          linhas: ['Taxa do garçom', 'Desconto', 'Arredondamento'].map(t => [t, soma(t).length, r2(soma(t).reduce((s, d) => s + d[4], 0))]) },
        { t: 'tabela', titulo: 'Onde', cols: [C('Data', 'data', 85), C('Lugar', 'texto', 180), C('O quê', 'texto', 140), C('Item', 'texto', 180), C('Valor', 'brl', 100)], linhas: det }
      ]);
    }

    if (partes.includes('pendencias')) {
      const linhas = [];
      lista.forEach((x) => {
        const falta = [];
        if (x.status === 'revisar') falta.push('Para revisar');
        if (x.status === 'erro_ia') falta.push('A IA não conseguiu ler');
        if (x.status === 'aguardando_ia') falta.push('Esperando a IA');
        if (x.tipo === 'lanc' && !x.meio && x.status === 'confirmado') falta.push('Sem forma de pagamento');
        if (x.tipo === 'lanc' && !x.categoria && x.status === 'confirmado') falta.push('Sem categoria');
        if (x.valor == null) falta.push('Sem valor');
        if (falta.length) linhas.push([x.data, x.descricao, x.valor, falta.join(' · ')]);
      });
      aba('pendencias', 'Pendências', [linhas.length
        ? { t: 'tabela', cols: [C('Data', 'data', 85), C('Lançamento', 'texto', 220), C('Valor', 'brl', 100), C('O que falta', 'texto', 260)], linhas }
        : { t: 'nota', texto: 'Nada pendente neste período. 👍' }]);
    }

    return { nome: nomeAquivo(dados.eu, o.de, o.ate), titulo: 'Relatório de gastos', sub, qtd: lista.length, total, abas };
  }

  // ------------------------------------------------------------------
  //  PDF (desenhado aqui: cada página vira uma imagem JPEG dentro do PDF)
  // ------------------------------------------------------------------
  const PW = 794, PH = 1123, MARG = 48, ESC = 1.6;
  function fmtCel(v, f) {
    if (v === '' || v == null) return '';
    if (f === 'caixa') return v === true ? '☑' : '☐';
    if (f === 'link') return typeof v === 'object' ? '' : String(v);
    if (f === 'brl') return brl(v);
    if (f === 'brlz') return Number(v) ? brl(v) : '–';
    if (f === 'int') return String(Math.round(v));
    if (f === 'pct') return (Number(v) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%';
    if (f === 'num') return Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    if (f === 'num3') return Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 3 });
    if (f === 'data') return dataBR(v);
    return String(v);
  }
  const CORES = ['#2f6fb0', '#e39b2f', '#7c5cc4', '#2fa36b', '#d64541', '#1d3a5c', '#4fb3c9', '#b0763b', '#8a97a5', '#c45c9a'];

  /** Monta as páginas (lista de comandos de desenho) e depois desenha cada uma. */
  function paginar(rel, medir) {
    const paginas = [];
    let pag = null, y = 0;
    const nova = () => { pag = []; paginas.push(pag); y = MARG; };
    const cabe = (h) => y + h <= PH - MARG - 24;
    const garantir = (h) => { if (!pag || !cabe(h)) nova(); };
    nova();
    pag.push({ k: 'titulo', y, t: rel.titulo }); y += 34;
    pag.push({ k: 'sub', y, t: rel.sub }); y += 30;
    rel.abas.forEach((a, ia) => {
      garantir(60);
      if (ia > 0 || a.titulo !== rel.titulo) { pag.push({ k: 'h2', y, t: a.titulo }); y += 30; }
      a.blocos.forEach((b) => {
        if (b.t === 'nota') { garantir(28); pag.push({ k: 'nota', y, t: b.texto }); y += 28; return; }
        if (b.t === 'cartoes') { garantir(70); pag.push({ k: 'cartoes', y, itens: b.itens }); y += 76; return; }
        const cols = b.cols.map((c, i) => Object.assign({ i }, c)).filter(c => c.p !== 0);
        const larg = cols.reduce((s, c) => s + (c.w || 100), 0);
        const util = PW - 2 * MARG;
        cols.forEach((c) => { c.px = (c.w || 100) / larg * util; });
        if (b.titulo) { garantir(30 + 24 + 20); pag.push({ k: 'h3', y, t: b.titulo }); y += 26; }
        if (b.grafico && b.linhas.length) {
          garantir(200);
          pag.push({ k: 'grafico', y, g: b.grafico, b }); y += 196;
        }
        garantir(24 + 20);
        pag.push({ k: 'thead', y, cols }); y += 24;
        if (!b.linhas.length) { pag.push({ k: 'vazio', y }); y += 20; }
        b.linhas.forEach((l, k) => {
          if (!cabe(20)) { nova(); pag.push({ k: 'thead', y, cols }); y += 24; }
          pag.push({ k: 'linha', y, cols, l, zebra: k % 2 === 1 }); y += 20;
        });
        if (b.total) { if (!cabe(22)) nova(); pag.push({ k: 'linha', y, cols, l: b.total, total: true }); y += 22; }
        y += 16;
      });
      y += 6;
    });
    return paginas;
  }

  function desenharPagina(ctx, ops, num, totalPag, rel) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, PW, PH);
    const texto = (t, x, y, { cor = '#1d2b3a', tam = 12, peso = '400', alinhar = 'left', max = 0 } = {}) => {
      ctx.fillStyle = cor;
      ctx.font = `${peso} ${tam}px Roboto, Inter, Arial, sans-serif`;
      ctx.textAlign = alinhar;
      ctx.textBaseline = 'middle';
      let s = String(t == null ? '' : t);
      if (max > 0 && ctx.measureText(s).width > max) {
        while (s.length > 1 && ctx.measureText(s + '…').width > max) s = s.slice(0, -1);
        s += '…';
      }
      ctx.fillText(s, x, y);
    };
    ops.forEach((o) => {
      if (o.k === 'titulo') texto(o.t, MARG, o.y + 14, { cor: '#1d3a5c', tam: 26, peso: '700' });
      else if (o.k === 'sub') texto(o.t, MARG, o.y + 8, { cor: '#5a6b7d', tam: 11.5, max: PW - 2 * MARG });
      else if (o.k === 'h2') { texto(o.t, MARG, o.y + 12, { cor: '#1d3a5c', tam: 17, peso: '700' }); }
      else if (o.k === 'h3') { texto(o.t, MARG, o.y + 10, { cor: '#1d3a5c', tam: 13.5, peso: '700' }); ctx.fillStyle = '#1d3a5c'; ctx.fillRect(MARG, o.y + 21, PW - 2 * MARG, 1.5); }
      else if (o.k === 'nota') texto(o.t, MARG, o.y + 10, { cor: '#5a6b7d', tam: 12, max: PW - 2 * MARG });
      else if (o.k === 'vazio') texto('Nada neste período.', MARG + 6, o.y + 10, { cor: '#8a97a5', tam: 11 });
      else if (o.k === 'cartoes') {
        const n = o.itens.length, gap = 12, w = (PW - 2 * MARG - gap * (n - 1)) / n;
        o.itens.forEach((c, i) => {
          const x = MARG + i * (w + gap);
          ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#dfe6ee'; ctx.lineWidth = 1;
          ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, o.y, w, 64, 9); else ctx.rect(x, o.y, w, 64); ctx.fill(); ctx.stroke();
          ctx.fillStyle = c.cor || '#1d3a5c'; ctx.fillRect(x, o.y + 8, 3, 48);
          texto(String(c.r || '').toUpperCase(), x + 12, o.y + 14, { cor: '#5a6b7d', tam: 9.5, peso: '600', max: w - 20 });
          texto(c.v === '' ? '—' : fmtCel(c.v, c.f), x + 12, o.y + 34, { cor: '#1d3a5c', tam: 17, peso: '700', max: w - 20 });
          texto(c.n || '', x + 12, o.y + 52, { cor: '#7a8794', tam: 9.5, max: w - 20 });
        });
      } else if (o.k === 'thead') {
        ctx.fillStyle = '#1d3a5c'; ctx.fillRect(MARG, o.y, PW - 2 * MARG, 24);
        let x = MARG;
        o.cols.forEach((c) => {
          const dir = ['brl', 'brlz', 'int', 'pct', 'num', 'num3'].includes(c.f);
          texto(c.n, dir ? x + c.px - 6 : x + 6, o.y + 12, { cor: '#ffffff', tam: 10.5, peso: '600', alinhar: dir ? 'right' : 'left', max: c.px - 10 });
          x += c.px;
        });
      } else if (o.k === 'linha') {
        if (o.total) { ctx.fillStyle = '#dfe8f1'; ctx.fillRect(MARG, o.y, PW - 2 * MARG, 22); ctx.fillStyle = '#1d3a5c'; ctx.fillRect(MARG, o.y, PW - 2 * MARG, 1.5); }
        else if (o.zebra) { ctx.fillStyle = '#f6f9fc'; ctx.fillRect(MARG, o.y, PW - 2 * MARG, 20); }
        ctx.fillStyle = '#e6ebf0'; ctx.fillRect(MARG, o.y + (o.total ? 22 : 20) - 1, PW - 2 * MARG, 1);
        let x = MARG;
        o.cols.forEach((c) => {
          const dir = ['brl', 'brlz', 'int', 'pct', 'num', 'num3'].includes(c.f);
          texto(fmtCel(o.l[c.i], c.f), dir ? x + c.px - 6 : x + 6, o.y + (o.total ? 11 : 10), { tam: 10.5, peso: o.total ? '700' : '400', alinhar: dir ? 'right' : 'left', max: c.px - 10 });
          x += c.px;
        });
      } else if (o.k === 'grafico') {
        desenharGrafico(ctx, o, texto);
      }
    });
    ctx.fillStyle = '#e6ebf0'; ctx.fillRect(MARG, PH - 34, PW - 2 * MARG, 1);
    texto('Controle de Gastos · ' + rel.titulo, MARG, PH - 22, { cor: '#8a97a5', tam: 9.5 });
    texto(`página ${num} de ${totalPag}`, PW - MARG, PH - 22, { cor: '#8a97a5', tam: 9.5, alinhar: 'right' });
  }

  function desenharGrafico(ctx, o, texto) {
    const g = o.g, b = o.b;
    const n = Math.min(b.linhas.length, g.max || 12);
    const rot = b.linhas.slice(0, n).map(l => fmtCel(l[g.rot], b.cols[g.rot].f));
    const val = b.linhas.slice(0, n).map(l => Math.max(0, Number(l[(Array.isArray(g.val) ? g.val[0] : g.val)]) || 0));
    texto(g.titulo, MARG, o.y + 8, { cor: '#45566a', tam: 11.5, peso: '600' });
    const top = o.y + 22, h = 160;
    const soma = val.reduce((s, v) => s + v, 0);
    if (g.tipo === 'pizza') {
      const cx = MARG + 85, cy = top + h / 2, r = 72;
      let a0 = -Math.PI / 2;
      val.forEach((v, i) => {
        const a1 = a0 + (soma > 0 ? v / soma : 0) * Math.PI * 2;
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, r, a0, a1); ctx.closePath(); ctx.fillStyle = CORES[i % CORES.length]; ctx.fill();
        a0 = a1;
      });
      ctx.beginPath(); ctx.arc(cx, cy, r * 0.45, 0, Math.PI * 2); ctx.fillStyle = '#ffffff'; ctx.fill();
      rot.forEach((t, i) => {
        if (i > 9) return;
        const y = top + 12 + i * 15;
        ctx.fillStyle = CORES[i % CORES.length]; ctx.fillRect(MARG + 190, y - 5, 10, 10);
        texto(t, MARG + 206, y, { tam: 10.5, max: 230 });
        texto(soma > 0 ? Math.round(val[i] / soma * 100) + '%' : '', MARG + 470, y, { tam: 10.5, peso: '700', alinhar: 'right' });
      });
      return;
    }
    const max = Math.max(...val, 0.01);
    const util = PW - 2 * MARG;
    if (g.tipo === 'barras') {
      const bh = Math.min(16, (h - 4) / n - 3);
      rot.forEach((t, i) => {
        const y = top + i * (bh + 3);
        texto(t, MARG, y + bh / 2, { tam: 10, max: 150 });
        ctx.fillStyle = '#2f6fb0'; ctx.fillRect(MARG + 160, y, (util - 260) * val[i] / max, bh);
        texto(brl(val[i]), MARG + 166 + (util - 260) * val[i] / max, y + bh / 2, { tam: 10, peso: '600' });
      });
      return;
    }
    const bw = Math.max(3, Math.min(34, util / n - 4));
    rot.forEach((t, i) => {
      const x = MARG + i * (util / n) + (util / n - bw) / 2;
      const bh = (h - 20) * val[i] / max;
      ctx.fillStyle = '#2f6fb0'; ctx.fillRect(x, top + h - 20 - bh, bw, bh);
      if (n <= 31 || i % Math.ceil(n / 31) === 0) texto(t.length > 5 && /^\d\d\/\d\d\//.test(t) ? t.slice(0, 2) : t.slice(0, 6), x + bw / 2, top + h - 10, { cor: '#5a6b7d', tam: 9, alinhar: 'center' });
    });
  }

  /** PDF com uma imagem JPEG por página (sem depender de nada de fora). */
  async function gerarPdf(rel) {
    const paginas = paginar(rel);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(PW * ESC); canvas.height = Math.round(PH * ESC);
    const ctx = canvas.getContext('2d');
    const imgs = [];
    for (let k = 0; k < paginas.length; k++) {
      ctx.setTransform(ESC, 0, 0, ESC, 0, 0);
      desenharPagina(ctx, paginas[k], k + 1, paginas.length, rel);
      const blob = await new Promise(ok => canvas.toBlob(ok, 'image/jpeg', 0.86));
      imgs.push(new Uint8Array(await blob.arrayBuffer()));
      await new Promise(ok => setTimeout(ok, 0)); // deixa a tela respirar
    }
    return montarPdf(imgs, canvas.width, canvas.height);
  }
  function montarPdf(imgs, wpx, hpx) {
    const enc = new TextEncoder();
    const partes = [];
    const offs = [];
    let tam = 0;
    const add = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; partes.push(b); tam += b.length; };
    add('%PDF-1.4\n%\xC7\xEC\n');
    const nPag = imgs.length;
    // 1 catálogo, 2 páginas, depois para cada página: página, conteúdo, imagem
    const obj = (id, corpo) => { offs[id] = tam; add(`${id} 0 obj\n`); corpo(); add('\nendobj\n'); };
    obj(1, () => add('<< /Type /Catalog /Pages 2 0 R >>'));
    const kids = imgs.map((_, i) => `${3 + i * 3} 0 R`).join(' ');
    obj(2, () => add(`<< /Type /Pages /Kids [${kids}] /Count ${nPag} >>`));
    imgs.forEach((img, i) => {
      const p = 3 + i * 3;
      const cont = `q 595.28 0 0 841.89 0 0 cm /Im${i} Do Q`;
      obj(p, () => add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im${i} ${p + 2} 0 R >> >> /Contents ${p + 1} 0 R >>`));
      obj(p + 1, () => { add(`<< /Length ${cont.length} >>\nstream\n`); add(cont); add('\nendstream'); });
      obj(p + 2, () => { add(`<< /Type /XObject /Subtype /Image /Width ${wpx} /Height ${hpx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.length} >>\nstream\n`); add(img); add('\nendstream'); });
    });
    const xref = tam;
    const nObj = 3 + nPag * 3;
    let x = `xref\n0 ${nObj}\n0000000000 65535 f \n`;
    for (let i = 1; i < nObj; i++) x += String(offs[i]).padStart(10, '0') + ' 00000 n \n';
    add(x);
    add(`trailer\n<< /Size ${nObj} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
    return { blob: new Blob(partes, { type: 'application/pdf' }), paginas: nPag };
  }

  // ------------------------------------------------------------------
  //  A janela (3 passos; no Completo, 2)
  // ------------------------------------------------------------------
  const E = { aberto: false, vez: 0, passo: 1, modelo: 'completo', atalho: 'mes', de: '', ate: '', mostrar: { lanc: true, veic: true, grupo: true },
    filtros: {}, partes: PARTES.map(p => p[0]), formato: 'xlsx', dados: null, grupoId: '', erro: '' };

  function janela(html) { const c = $('exp-caixa'); if (c) c.innerHTML = html; }

  async function abrir(opts = {}) {
    E.dados = await coletar({ grupoId: opts.grupoId || '' });
    E.grupoId = opts.grupoId || '';
    const primeiro = E.dados.itens.length ? E.dados.itens[0].data : '';
    if (opts.grupoId) {
      Object.assign(E, { modelo: 'personalizado', atalho: 'tudo', mostrar: { lanc: false, veic: false, grupo: true }, filtros: {}, partes: ['resumo', 'lancamentos', 'categorias', 'dias', 'grupos'] });
    } else {
      Object.assign(E, { modelo: 'completo', atalho: 'mes', mostrar: { lanc: true, veic: true, grupo: true }, filtros: {}, partes: PARTES.map(p => p[0]) });
    }
    const p = periodoAtalho(E.atalho, new Date(), primeiro);
    E.de = p.de; E.ate = p.ate;
    E.formato = 'xlsx';
    E.aberto = true;
    E.vez++;
    App().abrirDialogo('<div class="fundo-dialogo"><div class="dialogo exportar rel-lanc" role="dialog" aria-label="Relatório" id="exp-caixa"></div></div>',
      () => { E.aberto = false; E.vez++; if (typeof Exportar !== 'undefined' && Exportar.soltar) Exportar.soltar(); });
    passo1();
  }
  function fechar() { if (!E.aberto) return; E.aberto = false; E.vez++; App().fecharDialogo(); }

  const nPassos = () => (E.modelo === 'completo' ? 2 : 3);
  const barra = (n) => '<div class="rel-passos">' + Array.from({ length: nPassos() }, (_, k) => `<i class="${k < n ? 'on' : ''}"></i>`).join('') + '</div>';
  function qtdFiltrosMudados() { return FILTROS.filter(([k]) => E.filtros[k]).length + (E.filtros.vmin != null || E.filtros.vmax != null ? 1 : 0); }
  function textoFiltrosMudados() {
    const ops = opcoesFiltros(filtrar(E.dados.itens, { de: E.de, ate: E.ate, modelo: 'completo' }));
    const l = FILTROS.filter(([k]) => E.filtros[k]).map(([k, n]) => `${n} (${E.filtros[k].length} de ${ops[k].length})`);
    if (E.filtros.vmin != null || E.filtros.vmax != null) l.push('Valor');
    return l.length ? `${App().plural(l.length, '1 mudado', '# mudados')}: ${l.join(', ')}` : 'Categoria, pagamento, cartão, cidade, lugar, valor…';
  }

  function passo1(erro = '') {
    const pers = E.modelo === 'personalizado';
    const nf = qtdFiltrosMudados();
    janela(barra(1) + `<h2>📊 Relatório</h2><p class="exp-sub">Passo 1 de ${nPassos()} · ${pers ? 'o que vai entrar' : 'o período'}</p>` +
      '<div class="exp-rotulo">Modelo</div><div class="rel-modelos dois" id="rl-modelos">' +
      [['completo', '📋', 'Completo', 'Tudo: todas as partes, todos os gastos'], ['personalizado', '🛠️', 'Personalizado', 'Você escolhe o que entra']].map(([id, ic, n, t]) =>
        `<button type="button" class="rel-modelo${E.modelo === id ? ' marcado' : ''}" data-modelo="${id}" aria-pressed="${E.modelo === id}"><span class="ic">${ic}</span><span><b>${n}</b><small>${t}</small></span><span class="radio"></span></button>`).join('') + '</div>' +
      '<div class="exp-rotulo">Período</div>' +
      `<div class="periodo"><div><label for="rl-de">De</label><input type="date" id="rl-de" value="${esc(E.de)}"></div><div><label for="rl-ate">Até</label><input type="date" id="rl-ate" value="${esc(E.ate)}"></div></div>` +
      '<div class="exp-atalhos" id="rl-atalhos">' + ATALHOS.map(([id, t]) => `<button type="button" data-atalho="${id}" class="${E.atalho === id ? 'marcado' : ''}">${t}</button>`).join('') + '</div>' +
      (pers ? '<div class="exp-rotulo">Mostrar</div><div class="rel-chips" id="rl-mostrar">' + TIPOS.map(([id, t]) => `<button type="button" class="${E.mostrar[id] ? 'on' : ''}" data-mostrar="${id}" aria-pressed="${!!E.mostrar[id]}">${t}</button>`).join('') + '</div>' +
        `<button type="button" class="rel-mais" id="rl-mais"><span style="font-size:20px" aria-hidden="true">🔎</span><span><b>Mais filtros</b><small>${esc(textoFiltrosMudados())}</small></span>${nf ? `<span class="n">${nf}</span>` : ''}</button>`
        : '<div class="rel-info">📋 <b>Completo</b>: entram todos os gastos (lançamentos, veículos e grupos) e todas as 12 partes. Só o período muda.</div>') +
      `<p class="erro" id="rl-erro">${esc(erro)}</p>` +
      '<div class="botoes"><button class="botao" type="button" id="rl-cancelar">Cancelar</button><button class="botao primario" type="button" id="rl-continuar">Continuar</button></div>');
    $('rl-modelos').onclick = (e) => { const b = e.target.closest('[data-modelo]'); if (!b) return; E.modelo = b.dataset.modelo; passo1(); };
    const primeiro = E.dados.itens.length ? E.dados.itens[0].data : '';
    $('rl-atalhos').onclick = (e) => {
      const b = e.target.closest('[data-atalho]'); if (!b) return;
      E.atalho = b.dataset.atalho;
      const p = periodoAtalho(E.atalho, new Date(), primeiro);
      E.de = p.de; E.ate = p.ate;
      $('rl-de').value = E.de; $('rl-ate').value = E.ate;
      document.querySelectorAll('#rl-atalhos [data-atalho]').forEach(x => x.classList.toggle('marcado', x === b));
    };
    const digitou = () => { // a pessoa pôs a data: nenhum atalho fica marcado
      E.atalho = '';
      document.querySelectorAll('#rl-atalhos [data-atalho]').forEach(x => x.classList.remove('marcado'));
    };
    $('rl-de').onchange = () => { E.de = $('rl-de').value; if (E.de && E.ate && E.de > E.ate) { E.ate = E.de; $('rl-ate').value = E.ate; } digitou(); };
    $('rl-ate').onchange = () => { E.ate = $('rl-ate').value; if (E.de && E.ate && E.de > E.ate) { E.de = E.ate; $('rl-de').value = E.de; } digitou(); };
    $('rl-de').oninput = digitou; $('rl-ate').oninput = digitou;
    if (pers) {
      $('rl-mostrar').onclick = (e) => {
        const b = e.target.closest('[data-mostrar]'); if (!b) return;
        E.mostrar[b.dataset.mostrar] = !E.mostrar[b.dataset.mostrar];
        b.classList.toggle('on', E.mostrar[b.dataset.mostrar]);
        b.setAttribute('aria-pressed', String(E.mostrar[b.dataset.mostrar]));
      };
      $('rl-mais').onclick = () => passoFiltros();
    }
    $('rl-cancelar').onclick = () => fechar();
    $('rl-continuar').onclick = () => {
      if (!E.de || !E.ate) { passo1('Escolha as datas do período.'); return; }
      if (pers && !TIPOS.some(([id]) => E.mostrar[id])) {
        avisoVazio('Mostrar', 'tudo (lançamentos, veículos e grupos)', () => { TIPOS.forEach(([id]) => { E.mostrar[id] = true; }); passo1(); }, () => passo1());
        return;
      }
      const lista = filtrar(E.dados.itens, opcoes());
      if (!lista.length) { passo1('Nenhum gasto neste período' + (pers ? ' com esses filtros.' : '.')); return; }
      if (pers) passoPartes(); else passoFormato();
    };
  }

  /** Aviso dentro da janela: uma parte ficou sem nada marcado. */
  function avisoVazio(onde, oque, entendi, voltar) {
    const c = $('exp-caixa');
    if (!c) return;
    c.style.position = 'relative';
    c.insertAdjacentHTML('beforeend', '<div class="rel-aviso-fundo" id="rl-aviso"><div class="rel-aviso" role="alertdialog">' +
      `<h2>⚠️ Nada marcado</h2><p>Em <b>${esc(onde)}</b> não foi marcado nada. Por isso, <b>${esc(oque)}</b> vai entrar no relatório.</p>` +
      '<div class="botoes"><button class="botao" type="button" id="rl-aviso-voltar">Voltar e escolher</button><button class="botao primario" type="button" id="rl-aviso-ok">Entendi</button></div></div></div>');
    $('rl-aviso-ok').onclick = () => { $('rl-aviso').remove(); entendi(); };
    $('rl-aviso-voltar').onclick = () => { $('rl-aviso').remove(); if (voltar) voltar(); };
  }

  function passoFiltros() {
    const ops = opcoesFiltros(filtrar(E.dados.itens, { de: E.de, ate: E.ate, modelo: 'personalizado', mostrar: E.mostrar }));
    const sel = {};
    FILTROS.forEach(([k]) => { sel[k] = new Set(E.filtros[k] || ops[k]); });
    const desenhar = () => {
      janela('<h2>🔎 Mais filtros</h2><p class="exp-sub">Tudo vem marcado. Desmarque o que não quer no relatório.</p>' +
        FILTROS.map(([k, nome]) => {
          const lista = ops[k];
          const n = lista.filter(v => sel[k].has(v)).length;
          const tudo = n === lista.length;
          return `<div class="ff-cab"><div class="ff-sec${n ? '' : ' aviso'}">${esc(nome)}<span class="cont">· ${n ? `${n} de ${lista.length}` : 'nenhum'}</span></div>` +
            `<button type="button" class="ff-todas" data-todas="${k}">${tudo ? 'Desmarcar todas' : 'Marcar todas'}</button></div>` +
            `<div class="rel-chips${n ? '' : ' semnada'}" data-grupo="${k}">` + lista.map(v => `<button type="button" class="${sel[k].has(v) ? 'on' : ''}" data-v="${esc(v)}" aria-pressed="${sel[k].has(v)}">${esc(v)}</button>`).join('') + '</div>';
        }).join('') +
        '<div class="ff-cab"><div class="ff-sec">Valor<span class="cont">· opcional</span></div></div>' +
        `<div class="periodo"><div><label for="rl-vmin">A partir de</label><input id="rl-vmin" inputmode="decimal" data-num="2" placeholder="R$ 0,00" value="${E.filtros.vmin != null ? String(E.filtros.vmin).replace('.', ',') : ''}"></div>` +
        `<div><label for="rl-vmax">Até</label><input id="rl-vmax" inputmode="decimal" data-num="2" placeholder="sem limite" value="${E.filtros.vmax != null ? String(E.filtros.vmax).replace('.', ',') : ''}"></div></div>` +
        '<div class="botoes"><button class="botao" type="button" id="rl-tudo">Voltar a tudo marcado</button><button class="botao primario" type="button" id="rl-aplicar">Aplicar</button></div>');
      const caixa = $('exp-caixa');
      caixa.querySelectorAll('[data-grupo]').forEach((g) => {
        g.onclick = (e) => {
          const b = e.target.closest('[data-v]'); if (!b) return;
          const k = g.dataset.grupo, v = b.dataset.v;
          if (sel[k].has(v)) sel[k].delete(v); else sel[k].add(v);
          guardarValores(); desenhar();
        };
      });
      caixa.querySelectorAll('[data-todas]').forEach((b) => {
        b.onclick = () => { const k = b.dataset.todas; if (sel[k].size === ops[k].length) sel[k].clear(); else sel[k] = new Set(ops[k]); guardarValores(); desenhar(); };
      });
      $('rl-tudo').onclick = () => { FILTROS.forEach(([k]) => { sel[k] = new Set(ops[k]); }); $('rl-vmin').value = ''; $('rl-vmax').value = ''; guardarValores(); desenhar(); };
      $('rl-aplicar').onclick = () => {
        guardarValores();
        const vazios = FILTROS.filter(([k]) => ops[k].length && !sel[k].size);
        const aplicar = () => {
          FILTROS.forEach(([k]) => { E.filtros[k] = sel[k].size && sel[k].size < ops[k].length ? [...sel[k]] : null; });
          passo1();
        };
        if (vazios.length) {
          const nomes = vazios.map(v => v[1]);
          const onde = nomes.length > 1 ? nomes.slice(0, -1).join(', ') + ' e ' + nomes[nomes.length - 1] : nomes[0];
          avisoVazio(onde, vazios.length > 1 ? 'todas as opções dessas partes' : `todas as opções de ${nomes[0].toLowerCase()}`,
            () => { vazios.forEach(([k]) => { sel[k] = new Set(ops[k]); }); aplicar(); }, () => {});
          return;
        }
        aplicar();
      };
    };
    const guardarValores = () => {
      const num = (id) => { const el = $(id); if (!el) return undefined; const t = el.value.replace(/[^\d,.-]/g, '').replace(/\./g, '').replace(',', '.'); const n = parseFloat(t); return isFinite(n) ? n : null; };
      const a = num('rl-vmin'), b = num('rl-vmax');
      if (a !== undefined) E.filtros.vmin = a;
      if (b !== undefined) E.filtros.vmax = b;
    };
    desenhar();
  }

  function passoPartes(erro = '') {
    const n = E.partes.length;
    janela(barra(2) + '<h2>📊 Relatório</h2><p class="exp-sub">Passo 2 de 3 · as partes (cada uma vira uma aba no Excel)</p>' +
      `<div class="rel-todas"><span>${n} de ${PARTES.length} marcadas</span><button type="button" class="ff-todas" id="rl-todas">${n === PARTES.length ? 'Desmarcar todas' : 'Marcar todas'}</button></div>` +
      '<div class="rel-partes" id="rl-partes">' + PARTES.map(([id, nome, txt]) => {
        const on = E.partes.includes(id);
        return `<button type="button" class="rel-parte ${on ? 'on' : 'off'}" data-parte="${id}" aria-pressed="${on}"><span class="cx">${on ? '✓' : ''}</span><span><b>${nome}</b><small>${txt}</small></span></button>`;
      }).join('') + '</div>' +
      `<p class="erro" id="rl-erro">${esc(erro)}</p>` +
      '<div class="botoes"><button class="botao" type="button" id="rl-voltar">Voltar</button><button class="botao primario" type="button" id="rl-continuar">Continuar</button></div>');
    const rolagem = $('exp-caixa').scrollTop;
    $('rl-partes').onclick = (e) => {
      const b = e.target.closest('[data-parte]'); if (!b) return;
      const id = b.dataset.parte;
      E.partes = E.partes.includes(id) ? E.partes.filter(x => x !== id) : PARTES.map(p => p[0]).filter(x => x === id || E.partes.includes(x));
      const y = $('exp-caixa').scrollTop; passoPartes(); $('exp-caixa').scrollTop = y;
    };
    $('rl-todas').onclick = () => { E.partes = E.partes.length === PARTES.length ? [] : PARTES.map(p => p[0]); passoPartes(); };
    $('rl-voltar').onclick = () => passo1();
    $('rl-continuar').onclick = () => { if (!E.partes.length) { passoPartes('Marque pelo menos uma parte.'); return; } passoFormato(); };
    $('exp-caixa').scrollTop = rolagem;
  }

  function opcoes() {
    return { modelo: E.modelo, de: E.de, ate: E.ate, mostrar: E.mostrar, filtros: E.filtros, partes: E.partes, grupoId: E.grupoId, agora: new Date() };
  }

  function passoFormato(erro = '') {
    const o = opcoes();
    const lista = filtrar(E.dados.itens, o);
    const tot = r2(lista.filter(x => x.valor != null).reduce((s, x) => s + x.valor, 0));
    const nAbas = E.modelo === 'completo' ? PARTES.length : E.partes.length;
    const atalho = ATALHOS.find(a => a[0] === E.atalho);
    const mostrar = E.modelo === 'completo' ? 'Lançamentos, veículos e grupos' : TIPOS.filter(t => E.mostrar[t[0]]).map(t => t[1].replace(/^\S+\s/, '')).join(', ');
    const nf = qtdFiltrosMudados();
    janela(barra(nPassos()) + `<h2>📊 Relatório</h2><p class="exp-sub">Passo ${nPassos()} de ${nPassos()} · o formato</p>` +
      '<div class="rel-formatos" id="rl-formatos">' + FORMATOS.map(f =>
        `<button type="button" class="exp-formato${f.id === E.formato ? ' marcado' : ''}" data-formato="${f.id}" aria-pressed="${f.id === E.formato}"><span class="exp-sigla" style="background:${f.cor}">${f.sigla}</span>` +
        `<span class="exp-ftexto"><b>${esc(f.nome)}</b><small>${esc(f.texto)}</small></span></button>`).join('') + '</div>' +
      `<div class="exp-resumo"><b>${E.modelo === 'completo' ? 'Completo' : 'Personalizado'}</b> · ${atalho ? atalho[1] + ' (' : ''}${dataBR(E.de)} a ${dataBR(E.ate)}${atalho ? ')' : ''}<br>` +
      `${esc(mostrar)} · ${E.modelo === 'completo' ? 'todas as partes' : App().plural(nAbas, '1 parte', '# partes')}${nf ? ' · ' + App().plural(nf, '1 filtro', '# filtros') : ''}<br>` +
      `<b>${App().plural(lista.length, '1 gasto', '# gastos')} · ${brl(tot)} · ${App().plural(nAbas, '1 aba', '# abas')}</b></div>` +
      `<p class="erro" id="rl-erro">${esc(erro)}</p>` +
      '<div class="botoes"><button class="botao" type="button" id="rl-voltar">Voltar</button><button class="botao primario" type="button" id="rl-gerar">Gerar relatório</button></div>');
    $('rl-formatos').onclick = (e) => {
      const b = e.target.closest('[data-formato]'); if (!b) return;
      E.formato = b.dataset.formato;
      document.querySelectorAll('#rl-formatos [data-formato]').forEach((x) => { x.classList.toggle('marcado', x === b); x.setAttribute('aria-pressed', String(x === b)); });
    };
    $('rl-voltar').onclick = () => (E.modelo === 'completo' ? passo1() : passoPartes());
    $('rl-gerar').onclick = () => gerar();
  }

  async function blobParaBase64(blob) {
    const buf = new Uint8Array(await blob.arrayBuffer());
    let s = '';
    for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
    return btoa(s);
  }

  async function gerar() {
    const o = opcoes();
    const rel = montar(E.dados, o);
    const f = FORMATOS.find(x => x.id === E.formato) || FORMATOS[0];
    if (f.id !== 'pdf' && !navigator.onLine) { passoFormato('Sem internet: o Excel é montado no servidor. Conecte, ou escolha PDF (funciona sem internet).'); return; }
    const minha = ++E.vez;
    janela('<div class="exp-montando"><div class="exp-giro"></div><div><b>Montando o relatório…</b>' +
      `<small>${f.id === 'pdf' ? 'Desenhando as páginas aqui no celular.' : 'Calculando e desenhando os gráficos no servidor. Pode levar uns 30 segundos.'}</small></div></div>` +
      '<div class="botoes"><button class="botao" type="button" id="rl-cancelar">Cancelar</button></div>');
    $('rl-cancelar').onclick = () => fechar();
    const periodo = `${dataBR(E.de)} a ${dataBR(E.ate)}`;
    let res;
    try {
      if (f.id === 'pdf') {
        const pdf = await gerarPdf(rel);
        const nome = rel.nome + '.pdf';
        res = { link: false, nome, mime: f.mime, tamanho: pdf.blob.size, base64: await blobParaBase64(pdf.blob), arquivo: new File([pdf.blob], nome, { type: f.mime }), meta: App().plural(pdf.paginas, '1 página', '# páginas') };
      } else {
        const r = await Api.chamar('exportarRelatorio', { formato: f.id, relatorio: rel }, { tempoMs: 180000 });
        if (r.formato === 'link') res = { link: true, url: r.url, nome: r.nome, apagaEm: r.apagaEm, meta: '' };
        else {
          const bin = atob(r.base64); const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          const blob = new Blob([bytes], { type: r.mime });
          res = { link: false, nome: r.nome, mime: r.mime, tamanho: r.tamanho || blob.size, base64: r.base64, arquivo: new File([blob], r.nome, { type: r.mime }), meta: App().plural(r.abas || rel.abas.length, '1 aba', '# abas') };
        }
      }
    } catch (e) {
      if (minha !== E.vez || !E.aberto) return;
      passoFormato(e && e.codigo === 'acao_desconhecida'
        ? 'O servidor ainda está na versão antiga (o Excel do relatório precisa do servidor v18). Escolha PDF ou avise o organizador.'
        : App().mensagemErroGeral(e));
      return;
    }
    if (minha !== E.vez || !E.aberto) return;
    Exportar.mostrarResultado(res, { titulo: 'Relatório de gastos', periodo, formato: f.id, tituloPronto: 'Relatório pronto!' });
  }

  return { abrir, montar, filtrar, coletar, opcoesFiltros, periodoAtalho, cidadeDe, gerarPdf, montarPdf, paginar, PARTES, _E: E };
})();
