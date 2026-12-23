// =====================================================================
//  GRUPOS (V9): despesas divididas (viagem em grupo, república…)
//  Cada grupo tem as pessoas (com ou sem o app), as despesas (quem
//  pagou e como dividir: igual ou valor individual, com inteira e meia)
//  e os pagamentos do acerto ("Marcar como pago"). O app calcula quanto
//  cada um pagou, a parte de cada um, quem deve e quem recebe, e o
//  menor número de pagamentos para acertar tudo.
//  Nada de cobrança: o app só mostra (e tem o relatório do grupo).
//  Os dados ficam no celular (no "config", chave 'grupos', para o banco
//  continuar na versão 2) e sobem para o servidor na sincronização.
//  Quem tem o app e foi colocada no grupo pelo e-mail vê e lança também.
//  Na tela Lançamentos entra só o que saiu do bolso da pessoa: a despesa
//  que ela pagou (pelo valor cheio) e o pagamento do acerto que ela fez.
// =====================================================================
const Grupos = (() => {
  const $ = (id) => document.getElementById(id);
  const App = () => window.App;
  const U = () => Veiculos._util; // valor "de calculadora" e calendário (veiculos.js)

  const TELAS = ['grupos', 'grupo', 'grupo-despesa', 'grupo-pessoa', 'grupo-relatorio', 'grupo-acerto'];
  // V16: abas Despesas, Acertar (por despesa) e Pessoas. A antiga "Saldos" saiu; a "Cobrar" está pronta, mas desligada por enquanto.
  const COBRAR_ATIVO = false;
  const ABAS = [['despesas', 'Despesas'], ['acertar', 'Acertar']].concat(COBRAR_ATIVO ? [['cobrar', 'Cobrar']] : []).concat([['pessoas', 'Pessoas']]);
  const DESC_ABA = {
    despesas: 'Cadastre aqui o que foi pago (hotel, passeios…), quem pagou e quem participa.',
    acertar: 'Escolha uma despesa e marque quem já pagou a parte dele.',
    cobrar: 'Quanto cada pessoa ainda falta pagar, somando todas as despesas.',
    pessoas: 'Quem está no grupo. Cadastre aqui as pessoas da viagem.'
  };
  const CORES = ['#2f6fb0', '#7a5cc7', '#d9822b', '#2a9d8f', '#c0392b', '#5fb3a8', '#8a6d3b', '#b04a8a', '#6b7785', '#4a6a8a',
    '#3f8f4f', '#a0522d', '#5d6fd6', '#c2185b', '#00897b', '#7b6f2a'];
  const ICONES = { 'Alimentação': '🍽️', 'Transporte': '✈️', 'Hospedagem': '🏨', 'Combustível': '⛽', 'Passeios': '🚙', 'Compras': '🛍️' };
  const CHIPS_VISIVEIS = 5;

  const esc = (s) => App().esc(s);
  const brl = (v) => App().brl(v);
  const toast = (m, ms) => App().toast(m, ms);
  const plural = (n, um, varios) => App().plural(n, um, varios);
  const hoje = () => App().chaveDia(Date.now());
  const c2v = (c) => Math.round(c) / 100;            // centavos -> reais
  const v2c = (v) => Math.round(Number(v || 0) * 100); // reais -> centavos
  function dataCurta(d) {
    const p = String(d || '').split('-');
    return p.length === 3 ? `${p[2]}/${p[1]}` : '';
  }
  function novoId(prefixo) {
    return prefixo + Date.now().toString(36).padStart(9, '0') + Math.random().toString(36).slice(2, 8);
  }
  const primeiroNome = (n) => String(n || '').trim().split(/\s+/)[0];

  // ------------------------------------------------------------------
  //  Dados no celular: { objetos: { id: { id, tipo, grupoId, dados, alteradoEm, excluido, pendente, noServidor } }, semServidor }
  // ------------------------------------------------------------------
  async function ler() {
    const st = (await Banco.lerConfig('grupos', null)) || {};
    if (!st.objetos || typeof st.objetos !== 'object') st.objetos = {};
    return st;
  }
  async function guardar(st) { await Banco.gravarConfig('grupos', st); }
  // v17: uma mudança de cada vez. Antes, duas gravações ao mesmo tempo (ex.: salvar uma despesa enquanto a
  // sincronização guardava a resposta do servidor) podiam apagar uma a outra.
  let filaGravacao = Promise.resolve();
  /** fn(st) muda o estado lido agora; se devolver outro estado, é ele que fica guardado. */
  function mudar(fn) {
    const tarefa = filaGravacao.then(async () => {
      const st = await ler();
      const novo = await fn(st);
      await guardar(novo || st);
    });
    filaGravacao = tarefa.catch(() => { /* o erro vai para quem chamou */ });
    return tarefa;
  }

  /** Grava uma alteração (fica "na fila" até a próxima sincronização). */
  async function alterar(obj) {
    await mudar((st) => {
      const ant = st.objetos[obj.id];
      obj.alteradoEm = Math.max(Date.now(), ((ant && ant.alteradoEm) || 0) + 1);
      if (ant && ant.baseEm !== undefined) { obj.baseEm = ant.baseEm; obj.baseDados = ant.baseDados; } // v19
      obj.pendente = true;
      obj.noServidor = !!(ant && ant.noServidor);
      st.objetos[obj.id] = obj;
    });
    App().agendarSync(1500);
    return obj;
  }
  /** Exclui (o que nunca foi para o servidor sai direto do celular). */
  async function excluir(ids) {
    await mudar((st) => {
      ids.forEach((id) => {
        const o = st.objetos[id];
        if (!o) return;
        if (!o.noServidor) { delete st.objetos[id]; return; }
        o.excluido = true;
        o.pendente = true;
        o.alteradoEm = Math.max(Date.now(), (o.alteradoEm || 0) + 1);
      });
    });
    App().agendarSync(1500);
  }

  /** Tudo de um grupo (sem o que foi excluído). */
  function montarGrupo(st, grupoId) {
    const g = st.objetos[grupoId];
    if (!g || g.tipo !== 'grupo' || g.excluido) return null;
    const doGrupo = Object.values(st.objetos).filter(o => o.grupoId === grupoId && o.tipo !== 'grupo' && !o.excluido);
    const pessoas = doGrupo.filter(o => o.tipo === 'pessoa').sort((a, b) => {
      if (!!b.dados.souEu !== !!a.dados.souEu) return b.dados.souEu ? 1 : -1; // você primeiro
      return a.id < b.id ? -1 : 1; // na ordem em que entraram
    });
    const ordem = [...pessoas].sort((a, b) => (a.id < b.id ? -1 : 1));
    const cor = {};
    ordem.forEach((p, i) => { cor[p.id] = CORES[i % CORES.length]; });
    const despesas = doGrupo.filter(o => o.tipo === 'despesa')
      .sort((a, b) => (String(b.dados.data).localeCompare(String(a.dados.data)) || (a.id < b.id ? 1 : -1)));
    const pagamentos = doGrupo.filter(o => o.tipo === 'pagamento')
      .sort((a, b) => (String(a.dados.data).localeCompare(String(b.dados.data)) || (a.id < b.id ? -1 : 1)));
    const porId = {};
    pessoas.forEach((p) => { porId[p.id] = p; });
    const eu = pessoas.find(p => p.dados.souEu) || null;
    return { g, pessoas, despesas, pagamentos, porId, eu, cor, pendente: [g].concat(doGrupo).some(o => o.pendente) };
  }
  async function grupos() {
    const st = await ler();
    return Object.values(st.objetos).filter(o => o.tipo === 'grupo' && !o.excluido)
      .map(o => montarGrupo(st, o.id)).filter(Boolean)
      .sort((a, b) => a.g.dados.nome.localeCompare(b.g.dados.nome, 'pt-BR'));
  }
  async function grupo(id) { return montarGrupo(await ler(), id); }

  // ------------------------------------------------------------------
  //  Contas (tudo em centavos)
  // ------------------------------------------------------------------
  /** Quanto cada um pagou, a parte de cada um e o saldo (positivo: recebe; negativo: deve). */
  function calcular(G) {
    const por = {};
    G.pessoas.forEach((p) => { por[p.id] = { pagou: 0, parte: 0, pagos: 0, recebidos: 0, saldo: 0 }; });
    let total = 0;
    const aPagar = [];
    G.despesas.forEach((d) => {
      if (d.dados.aPagar) { aPagar.push(d); return; } // V13: ninguém pagou ainda (fica fora dos saldos e do acerto)
      const v = v2c(d.dados.valor);
      total += v;
      if (por[d.dados.pagoPor]) por[d.dados.pagoPor].pagou += v;
      (d.dados.partes || []).forEach((pt) => { if (por[pt.p]) por[pt.p].parte += v2c(pt.v); });
    });
    G.pagamentos.forEach((pg) => {
      const v = v2c(pg.dados.valor);
      if (por[pg.dados.de]) por[pg.dados.de].pagos += v;
      if (por[pg.dados.para]) por[pg.dados.para].recebidos += v;
    });
    Object.values(por).forEach((c) => { c.saldo = c.pagou - c.parte + c.pagos - c.recebidos; });
    const totalAPagar = aPagar.reduce((s, d) => s + v2c(d.dados.valor), 0);
    const A = acertoDireto(G); // V15: cada um paga direto para quem pagou a despesa
    return { total, por, transf: A.transf, acertos: A.acertos, itens: A.itens, aPagar, totalAPagar };
  }
  /**
   * V15: o acerto direto. Cada um paga para quem pagou a despesa; entre duas pessoas, uma conta desconta a outra (um Pix só).
   * Os Pix já feitos "gastam" as contas daquele par, das mais antigas para as mais novas. Um Pix antigo (do jeito de antes,
   * que juntava contas) maior do que a pessoa devia direto é compensado em triângulo, para ninguém ter que devolver.
   * transf: [{ de, para, v, mais: [{ d, c, resto }], menos: [{ d, c }], ajuste, ajustes: [{ texto, c }] }]
   * acertos: { pagamentoId: [{ d, c, antes, total }] } (o que cada Pix já feito pagou)
   */
  function acertoDireto(G) {
    const porData = (a, b) => String(a.dados.data || '').localeCompare(String(b.dados.data || '')) || (a.id < b.id ? -1 : 1);
    const despesas = G.despesas.filter(d => !d.dados.aPagar && G.porId[d.dados.pagoPor]).slice().sort(porData);
    const itens = []; // V16: cada parte de cada despesa (quem deve, para quem, quanto falta e os pagamentos que a pagaram)
    const par = {};
    const contas = (a, b) => par[a + '|' + b] || (par[a + '|' + b] = { itens: [], excesso: 0 });
    despesas.forEach((d) => {
      const quem = d.dados.pagoPor;
      (d.dados.partes || []).forEach((x) => {
        const c = v2c(x.v);
        if (x.p === quem || c <= 0 || !G.porId[x.p]) return;
        const it = { d, c, resto: c, de: x.p, para: quem, pgs: [] };
        contas(x.p, quem).itens.push(it);
        itens.push(it);
      });
    });
    const acertos = {};
    // V16: o pagamento marcado numa despesa (Acertar → despesa) paga primeiro aquela despesa; os outros (antigos), das mais antigas para as mais novas
    const ordemPg = G.pagamentos.slice().sort(porData);
    ordemPg.filter(pg => pg.dados.despesaId).concat(ordemPg.filter(pg => !pg.dados.despesaId)).forEach((pg) => {
      if (!G.porId[pg.dados.de] || !G.porId[pg.dados.para]) { acertos[pg.id] = []; return; }
      const k = contas(pg.dados.de, pg.dados.para);
      let v = v2c(pg.dados.valor);
      const usados = [];
      const fila = pg.dados.despesaId ? k.itens.filter(it => it.d.id === pg.dados.despesaId).concat(k.itens.filter(it => it.d.id !== pg.dados.despesaId)) : k.itens;
      for (const it of fila) {
        if (!v) break;
        if (!it.resto) continue;
        const q = Math.min(v, it.resto);
        usados.push({ d: it.d, c: q, antes: it.resto, total: it.c });
        it.pgs.push({ pg, c: q });
        it.resto -= q;
        v -= q;
      }
      k.excesso += v;
      acertos[pg.id] = usados;
    });
    const deve = (x) => x.itens.reduce((s, it) => s + it.resto, 0);
    let transf = [];
    const vistos = new Set();
    Object.keys(par).forEach((chave) => {
      const [a, b] = chave.split('|');
      const k = [a, b].sort().join('|');
      if (vistos.has(k)) return;
      vistos.add(k);
      const ab = contas(a, b);
      const ba = contas(b, a);
      const liquido = deve(ab) - deve(ba) - ab.excesso + ba.excesso;
      if (!liquido) return;
      const [de, para, ida, volta] = liquido > 0 ? [a, b, ab, ba] : [b, a, ba, ab];
      transf.push({ de, para, v: Math.abs(liquido), ajustes: [],
        mais: ida.itens.filter(it => it.resto).map(it => ({ d: it.d, c: it.resto, resto: it.resto < it.c })),
        menos: volta.itens.filter(it => it.resto).map(it => ({ d: it.d, c: it.resto })),
        ajuste: volta.excesso - ida.excesso });
    });
    // Pix antigo a mais: x deve devolver para y (y pagou a mais). Se y deve para c e c deve para x, o triângulo se anula.
    const achar = (de, para) => transf.find(t => t.de === de && t.para === para && t.v > 0);
    transf.forEach((t) => {
      let r = Math.min(t.v, Math.max(0, t.ajuste));
      if (!r) return;
      transf.forEach((yc) => {
        if (!r || yc.de !== t.para || !yc.v || yc === t) return;
        const cx = achar(yc.para, t.de);
        if (!cx) return;
        const m = Math.min(r, yc.v, cx.v);
        if (!m) return;
        const texto = `Parte do Pix de ${nomeDe(G, t.para, { curto: true })} para ${nomeDe(G, t.de, { curto: true })} (já pago)`;
        t.v -= m; t.ajuste -= m; r -= m;
        yc.v -= m; yc.ajustes.push({ texto, c: m });
        cx.v -= m; cx.ajustes.push({ texto, c: m });
      });
    });
    transf = transf.filter(t => t.v > 0);
    const ordem = {};
    G.pessoas.forEach((p, i) => { ordem[p.id] = i; });
    transf.sort((x, y) => (ordem[x.de] - ordem[y.de]) || (y.v - x.v) || (ordem[x.para] - ordem[y.para]));
    return { transf, acertos, itens };
  }
  /** O menor número de pagamentos para acertar: quem mais deve paga para quem mais tem a receber. */
  function transferencias(G, por) {
    const ordem = (lista) => lista.sort((a, b) => b.v - a.v || (a.id < b.id ? -1 : 1));
    const dev = ordem(G.pessoas.filter(p => por[p.id].saldo < 0).map(p => ({ id: p.id, v: -por[p.id].saldo })));
    const cre = ordem(G.pessoas.filter(p => por[p.id].saldo > 0).map(p => ({ id: p.id, v: por[p.id].saldo })));
    const t = [];
    let i = 0;
    let j = 0;
    while (i < dev.length && j < cre.length) {
      const v = Math.min(dev[i].v, cre[j].v);
      if (v > 0) t.push({ de: dev[i].id, para: cre[j].id, v });
      dev[i].v -= v;
      cre[j].v -= v;
      if (!dev[i].v) i++;
      if (!cre[j].v) j++;
    }
    return t;
  }
  /**
   * Divide o valor (centavos) entre quem participou.
   * participantes: [{ p, t: 'base'|'meia'|'fixo', c (centavos, só no fixo) }]
   * Devolve { partes: [{ p, c, t }], inteira, meia, falta } (falta: o que sobra (+) ou passa (-) do total; 0 = fecha).
   */
  function dividir(totalC, participantes) {
    const fixos = participantes.filter(x => x.t === 'fixo');
    const somaFixos = fixos.reduce((s, x) => s + (x.c || 0), 0);
    const resto = totalC - somaFixos;
    const nBase = participantes.filter(x => x.t === 'base').length;
    const nMeia = participantes.filter(x => x.t === 'meia').length;
    const peso = nBase * 2 + nMeia; // em "meias"
    const partes = participantes.map(x => ({ p: x.p, t: x.t, c: x.t === 'fixo' ? (x.c || 0) : 0 }));
    if (!peso) return { partes, inteira: 0, meia: 0, falta: resto };
    if (resto < 0) return { partes, inteira: 0, meia: 0, falta: resto };
    const meia = Math.floor(resto / peso);
    partes.forEach((x) => { if (x.t === 'base') x.c = meia * 2; else if (x.t === 'meia') x.c = meia; });
    // os centavos que sobram da divisão: um para cada (primeiro quem paga inteira)
    let sobra = resto - meia * peso;
    const fila = partes.filter(x => x.t === 'base').concat(partes.filter(x => x.t === 'meia'));
    for (let k = 0; sobra > 0; k = (k + 1) % fila.length) { fila[k].c++; sobra--; }
    return { partes, inteira: meia * 2, meia, falta: 0 };
  }
  function dividirIgual(totalC, ids) { return dividir(totalC, ids.map(p => ({ p, t: 'base' }))); }

  // ------------------------------------------------------------------
  //  Sincronização (chamada pelo sincronizacao.js)
  // ------------------------------------------------------------------
  async function pendentes() {
    const st = await ler();
    if (st.semServidor) return 0; // servidor antigo: fica guardado aqui até ele ser atualizado
    return Object.values(st.objetos).filter(o => o.pendente).length;
  }
  function paraEnvio(o) {
    const d = Object.assign({}, o.dados);
    const env = { id: o.id, tipo: o.tipo, grupoId: o.grupoId, dados: d, alteradoEm: o.alteradoEm, excluido: !!o.excluido };
    // v19: a hora (do servidor) da versão em que a mudança foi feita e os campos mudados: o servidor junta se alguém mudou no meio
    env.base = Number(o.baseEm) || 0;
    const b = o.baseDados || null;
    const chaves = new Set(Object.keys(d).concat(b ? Object.keys(b) : []));
    env.mudou = [...chaves].filter(k => !b || JSON.stringify(d[k] === undefined ? null : d[k]) !== JSON.stringify(b[k] === undefined ? null : b[k]));
    return env;
  }
  /** Manda o que mudou aqui e traz os grupos de que a conta participa. Devolve { recusados, semServidor }. */
  async function sincronizar({ enviar = true } = {}) {
    const ctx = await prepararEnvio({ enviar });
    let r;
    try {
      r = await Api.chamar('sincronizarGrupos', ctx.corpo, { tempoMs: 60000 });
    } catch (e) {
      if (e instanceof Api.ErroServidor && e.codigo === 'acao_desconhecida') {
        await mudar((st) => { st.semServidor = true; });
        return { semServidor: true, recusados: 0 };
      }
      throw e;
    }
    return aplicarResposta(r, ctx);
  }
  /** v27: o que falta enviar (vai junto com o resto, num pedido só). recuperar: depois que uma cópia de segurança foi restaurada, vai tudo. */
  async function prepararEnvio({ enviar = true } = {}) {
    const antes = await ler();
    const recuperar = enviar && antes.recuperar === true;
    const alts = !enviar ? [] : Object.values(antes.objetos).filter(o => (recuperar ? o.noServidor || o.pendente : o.pendente)).map(paraEnvio);
    if (recuperar) alts.forEach((a) => { const o = antes.objetos[a.id]; a.alteradoEm = Math.max(Number(o.baseEm) || 0, o.pendente ? Number(o.alteradoEm) || 0 : 0) || Number(o.alteradoEm) || 1; });
    return { antes, alts, recuperar, corpo: recuperar ? { recuperar: true, alteracoes: alts } : { alteracoes: alts } };
  }
  async function aplicarResposta(r, { antes, alts, recuperar }) {
    const enviados = new Map(alts.map(a => [a.id, recuperar && antes.objetos[a.id] ? antes.objetos[a.id].alteradoEm : a.alteradoEm]));
    const recusados = new Map((r.recusados || []).map(x => [x.id, x.motivo]));
    await mudar((st) => { // o que mudou enquanto a resposta não vinha continua na fila
      const novo = {};
      (r.objetos || []).forEach((o) => {
        const loc = st.objetos[o.id];
        if (loc && loc.pendente && enviados.get(o.id) !== loc.alteradoEm) { // mudou aqui depois do envio
          loc.noServidor = true;
          if (o.tipo === 'pessoa') ['temApp', 'souEu', 'emailSemConta'].forEach((k) => { loc.dados[k] = o.dados[k]; });
          if (o.tipo === 'grupo') loc.dados.souDono = o.dados.souDono;
          novo[o.id] = loc;
          return;
        }
        novo[o.id] = { id: o.id, tipo: o.tipo, grupoId: o.grupoId, dados: o.dados || {}, alteradoEm: Number(o.alteradoEm) || 0, noServidor: true,
          baseEm: Number(o.alteradoEm) || 0, baseDados: JSON.parse(JSON.stringify(o.dados || {})) }; // v19: a versão do servidor (para juntar)
      });
      // o que está aqui e não veio: excluído ou o grupo saiu da conta (some); na fila e ainda não enviado: fica
      Object.values(st.objetos).forEach((loc) => {
        if (novo[loc.id]) return;
        if (loc.pendente && enviados.get(loc.id) !== loc.alteradoEm) novo[loc.id] = loc;
      });
      return { objetos: novo };
    });
    // v25: quem criou o grupo é avisado quando alguém sai dele
    const porIdSrv = {};
    (r.objetos || []).forEach((o) => { porIdSrv[o.id] = o; });
    const saidas = [];
    (r.objetos || []).forEach((o) => {
      if (o.tipo !== 'pessoa' || !o.dados || !o.dados.saiu || o.dados.souEu) return;
      const ant = antes.objetos[o.id];
      if (!ant || (ant.dados && ant.dados.saiu)) return; // já sabia (ou é a primeira vez que este celular vê o grupo)
      const g = porIdSrv[o.grupoId];
      if (!g || !g.dados || !g.dados.souDono) return;
      saidas.push({ nome: String(o.dados.nome || 'Alguém'), grupo: String(g.dados.nome || 'grupo'), id: o.id });
    });
    if (saidas.length) {
      try {
        const lista = (await Banco.lerConfig('gruposSaidas', null)) || [];
        saidas.forEach((x) => { if (!lista.some(y => y.id === x.id)) lista.push(x); });
        await Banco.gravarConfig('gruposSaidas', lista.slice(-20));
      } catch (e) { /* o aviso fica para a próxima */ }
    }
    mostrarSaidas();
    let nRecusados = 0;
    recusados.forEach((motivo) => { if (motivo !== 'antigo') nRecusados++; });
    return { recusados: nRecusados, semServidor: false };
  }
  // v25: "Fulano saiu do grupo" (um de cada vez, quando não há outra janela aberta)
  let mostrandoSaida = false;
  async function mostrarSaidas() {
    if (mostrandoSaida) return;
    let lista;
    try { lista = (await Banco.lerConfig('gruposSaidas', null)) || []; } catch (e) { return; }
    if (!lista.length) return;
    if (document.hidden || document.querySelector('#dialogo .fundo-dialogo')) { setTimeout(mostrarSaidas, 4000); return; }
    mostrandoSaida = true;
    const x = lista[0];
    try {
      await App().escolher(`<p>👋 <b>${esc(x.nome)} saiu do grupo “${esc(x.grupo)}”.</b></p>` +
        `<p>As despesas e os pagamentos com ${esc(primeiroNome(x.nome))} continuam no grupo, com o nome marcado como “saiu”. Se ainda havia saldo, acertem por fora.</p>`,
      [{ texto: 'Entendi', valor: true, classe: 'primario' }], { html: true, importante: true });
      const atual = (await Banco.lerConfig('gruposSaidas', null)) || [];
      await Banco.gravarConfig('gruposSaidas', atual.filter(y => y.id !== x.id));
    } catch (e) { /* tenta de novo depois */ } finally { mostrandoSaida = false; }
    setTimeout(mostrarSaidas, 600);
  }

  // ------------------------------------------------------------------
  //  Navegação (igual às telas dos veículos: uma dentro da outra)
  // ------------------------------------------------------------------
  const abas = {}; // grupoId -> aba aberta
  const rolagens = {};
  const chaveRolagem = (tela, dados) => tela + '|' + JSON.stringify(dados || {});
  let navegando = false;
  function ehTela(nome) { return TELAS.includes(nome); }
  async function preparar(tela, dados) {
    dados = dados || {};
    switch (tela) {
      case 'grupos': return renderGrupos();
      case 'grupo': return renderGrupo(dados.grupoId);
      case 'grupo-despesa': return prepararDespesa(dados);
      case 'grupo-pessoa': return prepararPessoa(dados);
      case 'grupo-relatorio': return renderRelatorio(dados.grupoId);
      case 'grupo-acerto': return renderAcerto(dados); // V16
      default: return false;
    }
  }
  async function ir(tela, dados = {}) {
    if (navegando) return;
    navegando = true;
    try {
      const atual = App().telaAtual();
      if (ehTela(atual)) rolagens[chaveRolagem(atual, App().dadosTela())] = window.scrollY;
      if (!(await preparar(tela, dados))) { toast('Este item não existe mais.'); return; }
      App().mostrarTela(tela, { dados });
    } finally {
      navegando = false;
    }
  }
  async function mostrar(tela, dados) {
    if (!(await preparar(tela, dados))) { history.back(); return; }
    App().mostrarTela(tela, { empilhar: false, dados: dados || {} });
    const y = rolagens[chaveRolagem(tela, dados)];
    if (y) window.scrollTo(0, y);
  }
  async function podeSair() {
    const tela = App().telaAtual();
    const F = tela === 'grupo-despesa' ? GD : tela === 'grupo-pessoa' ? GP : null;
    if (F && F.alterado) {
      const ok = await App().confirmar('Descartar as alterações?', 'Descartar', 'Continuar editando');
      if (ok) F.alterado = false;
      return ok;
    }
    return true;
  }
  async function aoSincronizar() {
    const tela = App().telaAtual();
    if (!['grupos', 'grupo', 'grupo-relatorio', 'grupo-acerto'].includes(tela) || navegando || document.querySelector('#dialogo .fundo-dialogo')) return;
    const y = window.scrollY;
    if (!(await preparar(tela, App().dadosTela() || {}))) { history.back(); return; }
    if (App().telaAtual() === tela) window.scrollTo(0, y);
  }
  const voltar = () => App().voltar();
  const dadosAtuais = () => App().dadosTela() || {};

  // ------------------------------------------------------------------
  //  Pedaços de tela
  // ------------------------------------------------------------------
  function avatar(G, p) {
    const letra = esc((String(p.dados.nome || '?').trim()[0] || '?').toUpperCase());
    return `<span class="g-av" style="background:${G.cor[p.id] || CORES[0]}" aria-hidden="true">${letra}</span>`;
  }
  function nomeDe(G, id, { voce = false, curto = false } = {}) {
    const p = G.porId[id];
    if (!p) return 'pessoa removida';
    if (p.dados.souEu && voce) return 'Você';
    const n = (curto ? primeiroNome(p.dados.nome) : p.dados.nome) + (saiu(p) ? ' (saiu)' : ''); // v25
    return p.dados.souEu ? n + ' (você)' : n;
  }
  function tags(p) {
    if (saiu(p)) return ' <span class="g-tag t-saiu">saiu do grupo</span>'; // v25
    return (p.dados.souEu ? ' <span class="g-tag t-voce">você</span>' : '') + (p.dados.temApp ? ' <span class="g-tag t-app">tem o app</span>' : '');
  }
  function icone(d) { return ICONES[d.dados.categoria] || '🧾'; }
  function textoDivisao(G, d) {
    const partes = d.dados.partes || [];
    if (!partes.length) return '';
    if (d.dados.modo === 'igual') {
      const v = Math.min(...partes.map(x => v2c(x.v)));
      const n = partes.length;
      if (n === G.pessoas.length && n > 1) return `Dividido igual entre ${n} · ${brl(c2v(v))} cada`;
      return n === 1 ? `Só para ${nomeDe(G, partes[0].p, { curto: true })}` : `Dividido igual entre ${n} · ${brl(c2v(v))} cada`;
    }
    const meias = partes.filter(x => x.t === 'meia').length;
    const nada = partes.filter(x => x.t === 'nada');
    return `Valor individual entre ${partes.length}` + (meias ? ` · ${plural(meias, '1 meia', '# meias')}` : '') +
      (nada.length === 1 ? ` · ${nomeDe(G, nada[0].p, { curto: true }).replace(' (você)', '')} não paga` : nada.length ? ` · ${nada.length} não pagam` : ''); // V13
  }
  function aviso(texto) { return `<div class="g-aviso">${texto}</div>`; }

  // ------------------------------------------------------------------
  //  V15: de onde vem cada Pix (linhas { t, sub, v, cls }; texto puro, para mostrar e para guardar no pagamento)
  // ------------------------------------------------------------------
  function linhasPix(G, t) {
    const eu = (id) => G.eu && G.eu.id === id;
    const nm = (id) => (eu(id) ? 'você' : nomeDe(G, id, { curto: true }));
    const L = t.mais.map(m => ({ t: m.d.dados.descricao || 'Despesa', sub: m.resto ? 'o resto' : '', v: brl(c2v(m.c)) }));
    t.menos.forEach((m) => {
      L.push({ t: '− ' + (m.d.dados.descricao || 'Despesa'), sub: `${eu(t.para) ? 'sua parte' : 'parte de ' + nm(t.para)}, que ${nm(t.de)} pagou`, v: '− ' + brl(c2v(m.c)), cls: 'menos' });
    });
    if (t.ajuste > 0) L.push({ t: '+ Devolver um Pix antigo', sub: `${nm(t.para)} pagou a mais`, v: brl(c2v(t.ajuste)) });
    if (t.ajuste < 0) L.push({ t: '− Já pago a mais num Pix antigo', sub: '', v: '− ' + brl(c2v(-t.ajuste)), cls: 'menos' });
    (t.ajustes || []).forEach(a => L.push({ t: '− ' + a.texto, sub: '', v: '− ' + brl(c2v(a.c)), cls: 'menos' }));
    return L;
  }
  function linhasAcerto(usados) {
    return (usados || []).map(u => ({ t: u.d.dados.descricao || 'Despesa', sub: u.antes < u.total ? 'o resto' : '',
      v: brl(c2v(u.c)) + (u.c < u.antes ? ' de ' + brl(c2v(u.antes)) : '') }));
  }
  /** Para guardar no pagamento: "texto|sub|valor|cls" por linha. */
  function origemTexto(L) {
    const limpo = (x) => String(x || '').replace(/[|\n\r]/g, ' ');
    return L.map(l => [limpo(l.t), limpo(l.sub), limpo(l.v), limpo(l.cls)].join('|')).join('\n').slice(0, 1500);
  }
  function origemLinhas(txt) {
    return String(txt || '').split('\n').filter(Boolean).map((x) => { const [t, sub, v, cls] = x.split('|'); return { t, sub, v, cls }; });
  }
  function htmlLinhas(L) {
    return L.map(l => `<div class="o-l${l.cls ? ' ' + esc(l.cls) : ''}"><span>${esc(l.t)}${l.sub ? ` <small>(${esc(l.sub)})</small>` : ''}</span><span>${esc(l.v || '')}</span></div>`).join('');
  }
  function htmlOrigem(titulo, L) {
    return L.length ? `<div class="g-origem"><div class="ttl">${esc(titulo)}</div>${htmlLinhas(L)}</div>` : '';
  }
  /** O que um Pix já feito pagou: o que ficou guardado na hora; nos antigos, a conta de hoje. */
  function origemDoPagamento(C, pg) {
    return pg.dados.origem ? origemLinhas(pg.dados.origem) : linhasAcerto(C.acertos && C.acertos[pg.id]);
  }

  /** V15: a folha da pessoa (Saldos → tocar na pessoa; "Você tem a receber"/"Você deve"). */
  function folhaPessoa(G, id) {
    const p = G.porId[id];
    if (!p) return;
    const C = calcular(G);
    const c = C.por[id];
    const eu = G.eu && G.eu.id === id;
    const nome = eu ? 'Você' : primeiroNome(p.dados.nome);
    const nm = (pid) => ((G.eu && pid === G.eu.id) ? 'você' : nomeDe(G, pid, { curto: true }));
    const paga = C.transf.filter(t => t.de === id);
    const recebe = C.transf.filter(t => t.para === id);
    const somaP = paga.reduce((s2, t) => s2 + t.v, 0);
    const somaR = recebe.reduce((s2, t) => s2 + t.v, 0);
    let h = `<h3 class="gd-tit">${avatar(G, p)}<span>${esc(p.dados.nome)}${eu ? ' <small>(você)</small>' : ''}</span></h3><p class="sub">${esc(G.g.dados.nome)}</p>`;
    if (c.saldo < 0) h += `<div class="gd-saldo deve">${esc(nome)} deve <b>${brl(c2v(-c.saldo))}</b> no total</div>`;
    else if (c.saldo > 0) h += `<div class="gd-saldo recebe">${esc(nome)} tem a receber <b>${brl(c2v(c.saldo))}</b> no total</div>`;
    else h += `<div class="gd-saldo">${esc(nome)} está quite: não deve e não tem nada a receber.</div>`;
    const cartao = (t, outro, cls) => `<div class="gd-para ${cls}"><div class="t"><span>${avatar(G, G.porId[outro])} ${cls === 'paga' ? 'Para' : 'De'} ${esc(nm(outro))}</span>` +
      `<span>${brl(c2v(t.v))}</span></div>${htmlOrigem('', linhasPix(G, t)).replace('<div class="ttl"></div>', '')}</div>`;
    const pessoas = (n) => (n > 1 ? n + ' pessoas' : '1 pessoa');
    if (paga.length) h += `<div class="gd-sec deve">${esc(nome)} paga <span>· ${brl(c2v(somaP))} para ${pessoas(paga.length)}</span></div>` + paga.map(t => cartao(t, t.para, 'paga')).join('');
    if (recebe.length) h += `<div class="gd-sec recebe">${esc(nome)} recebe <span>· ${brl(c2v(somaR))} de ${pessoas(recebe.length)}</span></div>` + recebe.map(t => cartao(t, t.de, 'recebe')).join('');
    if (paga.length && recebe.length) {
      h += `<div class="gd-conta">${brl(c2v(somaP))} que ${eu ? 'você paga' : esc(nome) + ' paga'} − ${brl(c2v(somaR))} que recebe = ` +
        `<b>${c.saldo < 0 ? 'deve' : c.saldo > 0 ? 'recebe' : 'fica quite'}${c.saldo ? ' ' + brl(c2v(Math.abs(c.saldo))) : ''}</b></div>`;
    }
    if (!paga.length && !recebe.length && c.saldo) h += '<p class="g-dica">O acerto aparece quando as despesas tiverem quem pagou.</p>';
    const feitos = G.pagamentos.filter(pg => pg.dados.de === id || pg.dados.para === id);
    if (feitos.length) {
      h += '<div class="gd-sec">Já pagos</div>' + feitos.map((pg) => {
        const o = origemDoPagamento(C, pg).map(l => l.t).filter(t => !/^[−+]/.test(t)).join(', ');
        const de = nm(pg.dados.de);
        return `<div class="gd-lin"><span class="ic">✅</span><span class="tx">${esc(de.charAt(0).toUpperCase() + de.slice(1))} → ${esc(nm(pg.dados.para))}` +
          `<small>${pg.dados.data ? 'em ' + esc(dataCurta(pg.dados.data)) : ''}${o ? ' · ' + esc(o) : ''}</small></span><span class="v mais">${brl(pg.dados.valor)}</span></div>`;
      }).join('');
    }
    App().abrirDialogo('<div class="fundo-dialogo folha-fundo" id="gf-fundo"><div class="dialogo g-folha gd-folha" role="dialog" aria-label="' + esc(p.dados.nome) + '">' +
      '<div class="puxador" aria-hidden="true"></div>' + h +
      '<div class="botoes"><button class="botao primario" type="button" id="gf-fechar">Fechar</button></div></div></div>', () => { /* só fecha */ }, { fora: true });
    $('gf-fechar').onclick = () => App().fecharDialogo();
  }

  // ------------------------------------------------------------------
  //  Lista dos grupos
  // ------------------------------------------------------------------
  async function renderGrupos() {
    const st = await ler();
    const lista = await grupos();
    let html = st.semServidor
      ? aviso('O servidor ainda não foi atualizado para os grupos. O que você lançar fica guardado neste celular e é enviado depois que o organizador atualizar o Apps Script.')
      : '';
    if (!lista.length) {
      html += '<div class="vazio">Nenhum grupo ainda.<br>Crie um grupo para dividir as despesas de uma viagem, de uma casa ou de um evento.</div>';
    }
    html += lista.map((G) => {
      const C = calcular(G);
      // v17: os mesmos números de dentro do grupo: "a receber" e "você deve" (os dois, quando tiver os dois)
      const { receber, dever } = minhasContas(G, C);
      const meta = [plural(G.pessoas.length, '1 pessoa', '# pessoas'), plural(G.despesas.length, '1 despesa', '# despesas')];
      let dir = '';
      if (receber && dever) {
        dir = `<span class="g-dir2 verde"><b>${brl(c2v(receber))}</b><br>a receber</span>` +
          `<span class="g-dir2 deve vermelho"><b>${brl(c2v(dever))}</b><br>você deve</span>`;
      } else if (receber) dir = `<span class="valor verde">${brl(c2v(receber))}</span><small class="g-dir">a receber</small>`;
      else if (dever) dir = `<span class="valor vermelho">${brl(c2v(dever))}</span><small class="g-dir">você deve</small>`;
      else dir = `<span class="valor">${brl(c2v(C.total))}</span><small class="g-dir">total</small>`;
      return `<div class="cartao" data-grupo="${esc(G.g.id)}" role="button"><div class="corpo"><div class="desc">👥 ${esc(G.g.dados.nome)}</div>` +
        `<div class="meta">${meta.join(' · ')} · total ${brl(c2v(C.total))}</div></div>` +
        `<div class="direita">${dir}</div></div>`;
    }).join('');
    $('gr-lista').innerHTML = html;
    return true;
  }
  async function criarGrupo() {
    const perfil = await Perfil.obter();
    let id = null;
    const ok = await App().dialogoCampos({
      titulo: 'Novo grupo',
      texto: 'Ex.: Viagem para Jeri, Casa da praia, Churrasco do fim de ano.',
      campos: [{ id: 'dlg-grupo-nome', rotulo: 'Nome do grupo', placeholder: 'Ex.: Viagem Jeri' }],
      sim: 'Criar',
      aoConfirmar: async (v) => {
        const nome = String(v['dlg-grupo-nome'] || '').trim().slice(0, 60);
        if (!nome) return 'Dê um nome ao grupo.';
        id = novoId('g');
        await alterar({ id, tipo: 'grupo', grupoId: id, dados: { nome, souDono: true } });
        await alterar({ id: novoId('p'), tipo: 'pessoa', grupoId: id, dados: { nome: (perfil && perfil.nome) || 'Eu', email: '', crianca: false, souEu: true, temApp: true } });
        return '';
      }
    });
    if (!ok || !id) return;
    abas[id] = 'pessoas';
    await ir('grupo', { grupoId: id });
    toast('Grupo criado. Agora adicione as pessoas.');
  }

  // ------------------------------------------------------------------
  //  Tela do grupo: resumo e as 4 abas
  // ------------------------------------------------------------------
  function abaAtual() {
    const d = dadosAtuais();
    return App().telaAtual() === 'grupo' ? (abas[d.grupoId] || 'despesas') : '';
  }
  async function renderGrupo(grupoId) {
    const G = await grupo(grupoId);
    if (!G) return false;
    const C = calcular(G);
    if (!ABAS.some(([k]) => k === abas[grupoId])) abas[grupoId] = 'despesas'; // V16: a antiga aba Saldos saiu
    const aba = abas[grupoId];
    $('gx-titulo').textContent = G.g.dados.nome;
    $('gx-sub').textContent = `${plural(G.pessoas.length, '1 pessoa', '# pessoas')} · ${plural(G.despesas.length, '1 despesa', '# despesas')}`;
    // resumo: total, a sua parte, o que você pagou e o seu saldo
    let resumo = '';
    if (G.eu) {
      const m = C.por[G.eu.id];
      // V16: "Você tem a receber" e "Você deve" separados (somando o que falta em cada despesa)
      const { receber, dever } = minhasContas(G, C);
      let saldo = '';
      if (receber) saldo += `<button type="button" class="g-saldo recebe clic" data-acao="a-receber"><span>Você tem a receber</span><span>${brl(c2v(receber))} ›</span></button>`;
      if (dever) saldo += `<button type="button" class="g-saldo deve clic" data-acao="a-pagar"><span>Você deve</span><span>${brl(c2v(dever))} ›</span></button>`;
      saldo = saldo ? `<div class="g-saldo2">${saldo}</div>`
        : `<div class="g-saldo ok"><span>${G.despesas.length ? 'Você está quite com o grupo' : 'Nenhuma despesa ainda'}</span><span>✓</span></div>`;
      resumo = '<div class="g-resumo"><div class="linha3">' +
        `<div><small>Total do grupo</small><b>${brl(c2v(C.total))}</b></div>` +
        `<div><small>Sua parte</small><b>${brl(c2v(m.parte))}</b></div>` +
        `<div><small>Você pagou</small><b>${brl(c2v(m.pagou))}</b></div></div>${linhaAPagar(G, C)}${saldo}</div>`;
    } else {
      resumo = `<div class="g-resumo"><div class="linha3 um"><div><small>Total do grupo</small><b>${brl(c2v(C.total))}</b></div></div>${linhaAPagar(G, C)}</div>`;
    }
    const st = await ler();
    if (st.semServidor) resumo = aviso('O servidor ainda não foi atualizado para os grupos: por enquanto, o grupo fica só neste celular.') + resumo;
    $('gx-resumo').innerHTML = resumo;
    $('gx-abas').innerHTML = ABAS.map(([k, n]) => `<button type="button" role="tab" class="${k === aba ? 'on' : ''}" aria-selected="${k === aba}" data-aba="${k}">${n}</button>`).join('');
    $('gx-abas').style.gridTemplateColumns = `repeat(${ABAS.length}, 1fr)`;
    $('gx-abas-desc').textContent = DESC_ABA[aba] || ''; // V16: o que é cada aba (sempre visível, pequeno)
    $('gx-corpo').innerHTML = ({ despesas: abaDespesas, saldos: abaSaldos, acertar: abaAcertar, cobrar: abaCobrar, pessoas: abaPessoas })[aba](G, C);
    return true;
  }

  /** V13: "⏳ A pagar (1 despesa · sua parte R$ 400,00)   R$ 1.600,00" */
  function linhaAPagar(G, C) {
    if (!C.aPagar.length) return '';
    const minha = G.eu ? C.aPagar.reduce((s, d) => s + (d.dados.partes || []).filter(x => x.p === G.eu.id).reduce((s2, x) => s2 + v2c(x.v), 0), 0) : 0;
    return `<div class="apagar-lin"><span>⏳ A pagar <small>(${plural(C.aPagar.length, '1 despesa', '# despesas')}${G.eu ? ' · sua parte ' + brl(c2v(minha)) : ''})</small></span>` +
      `<b>${brl(c2v(C.totalAPagar))}</b></div>`;
  }
  function cartaoDespesa(G, d) {
    const ap = !!d.dados.aPagar;
    return `<button type="button" class="g-desp${ap ? ' apagar' : ''}" data-despesa="${esc(d.id)}"><span class="ic" aria-hidden="true">${icone(d)}</span>` +
      `<span class="t"><b>${esc(d.dados.descricao || 'Despesa')}</b>` +
      (ap ? `<small class="quem">Ninguém pagou ainda · ${esc(dataCurta(d.dados.data))}</small>`
        : `<small>Pago por <b class="em-linha">${esc(nomeDe(G, d.dados.pagoPor))}</b> · ${esc(dataCurta(d.dados.data))}</small>`) +
      `<small>${esc(textoDivisao(G, d))}</small></span>` +
      `<span class="v">${brl(d.dados.valor)}${ap ? '<span class="selo apagar">⏳ A pagar</span>' : ''}</span></button>`;
  }
  function abaDespesas(G) {
    let html = '';
    if (!G.despesas.length) {
      html = G.pessoas.length < 2
        ? '<div class="vazio">Nenhuma despesa ainda.<br>Primeiro adicione as pessoas do grupo na aba <b>Pessoas</b>.</div>'
        : '<div class="vazio">Nenhuma despesa ainda.<br>Toque em <b>Despesa do grupo</b> para lançar a primeira.</div>';
    }
    // V13: as "A pagar" ficam no alto
    html += G.despesas.filter(d => d.dados.aPagar).concat(G.despesas.filter(d => !d.dados.aPagar)).map(d => cartaoDespesa(G, d)).join('');
    return html + '<button type="button" class="g-fab" data-acao="nova-despesa">＋ Despesa do grupo</button>';
  }

  function abaSaldos(G, C) {
    if (!G.despesas.length) return '<div class="vazio">Os saldos aparecem depois da primeira despesa.</div>';
    const maior = Math.max(1, ...G.pessoas.map(p => Math.abs(C.por[p.id].saldo)));
    return aviso('Saldo = o que a pessoa <b>pagou</b> − a <b>parte dela</b> nas despesas (contando os acertos já pagos). Verde recebe, vermelho deve.' +
      '<br><b>Toque numa pessoa</b> para ver de onde vem o que ela deve ou tem a receber.') +
      G.pessoas.map((p) => {
        const c = C.por[p.id];
        const cls = c.saldo > 0 ? 'verde' : c.saldo < 0 ? 'vermelho' : 'cinza';
        const rot = c.saldo > 0 ? 'recebe' : c.saldo < 0 ? 'deve' : 'quite';
        const extra = (c.pagos ? ` · acertou ${brl(c2v(c.pagos))}` : '') + (c.recebidos ? ` · recebeu ${brl(c2v(c.recebidos))}` : '');
        const larg = Math.max(4, Math.round(Math.abs(c.saldo) / maior * 100));
        return `<button type="button" class="g-pessoa" data-gsaldo="${esc(p.id)}">${avatar(G, p)}<span class="n"><b>${esc(p.dados.nome)}${tags(p)}</b>` +
          `<small>Pagou ${brl(c2v(c.pagou))} · parte ${brl(c2v(c.parte))}${extra}</small>` +
          (c.saldo ? `<span class="g-barra ${cls}" style="width:${larg}%"></span>` : '') + '</span>' +
          `<span class="s ${cls}">${brl(c2v(Math.abs(c.saldo)))}<small>${rot}</small></span><span class="seta" aria-hidden="true">›</span></button>`;
      }).join('') + previstoHtml(G, C) + '<button type="button" class="g-fab" data-acao="relatorio">📊 Ver o relatório do grupo</button>';
  }
  /** V13: as despesas que ninguém pagou ainda (fora dos saldos). */
  function previstoHtml(G, C) {
    if (!C.aPagar.length) return '';
    return '<div class="g-prev"><h4>⏳ Previsto, ainda não pago</h4><div class="sub">Fica fora do Acertar (e do que cada um deve ou tem a receber) até alguém pagar.</div>' +
      C.aPagar.map((d) => {
        const partes = d.dados.partes || [];
        const nomes = partes.filter(x => x.t !== 'nada').map(x => nomeDe(G, x.p, { voce: true, curto: true }));
        const quem = nomes.length > 1 ? nomes.slice(0, -1).join(', ') + ' e ' + nomes[nomes.length - 1] : (nomes[0] || '');
        const valores = partes.filter(x => x.t !== 'nada').map(x => v2c(x.v));
        const iguais = valores.length > 1 && valores.every(v => v === valores[0]);
        return `<button type="button" class="lin" data-despesa="${esc(d.id)}"><span>${icone(d)} ${esc(d.dados.descricao || 'Despesa')}` +
          `<small>${esc(quem)}${iguais ? ' · ' + brl(c2v(valores[0])) + ' cada' : ''}</small></span><b>${brl(d.dados.valor)}</b></button>`;
      }).join('') + '</div>';
  }

  // ------------------------------------------------------------------
  //  V16: Acertar por despesa. A lista é a mesma das despesas; tocando numa, marca quem já pagou a parte dele.
  // ------------------------------------------------------------------
  /** O que falta em cada despesa: { d, quem (pagou a conta), itens, n, pagos, falta, pago (centavos) } */
  function statusDespesa(G, C, d) {
    const its = C.itens.filter(it => it.d.id === d.id);
    const n = its.length;
    const pagos = its.filter(it => !it.resto).length;
    const falta = its.reduce((s2, it) => s2 + it.resto, 0);
    return { d, its, n, pagos, falta };
  }
  function minhasContas(G, C) {
    if (!G.eu) return { receber: 0, dever: 0 };
    const eu = G.eu.id;
    return {
      receber: C.itens.filter(it => it.para === eu).reduce((s2, it) => s2 + it.resto, 0),
      dever: C.itens.filter(it => it.de === eu).reduce((s2, it) => s2 + it.resto, 0)
    };
  }
  function cartaoAcerto(G, st) {
    const d = st.d;
    const quem = G.eu && d.dados.pagoPor === G.eu.id ? 'você' : nomeDe(G, d.dados.pagoPor, { curto: true });
    const partes = (d.dados.partes || []).filter(x => v2c(x.v) > 0);
    const valores = partes.map(x => v2c(x.v));
    const iguais = valores.length > 1 && valores.every(v => v === valores[0]);
    let linha;
    let cls;
    if (!st.n) { linha = 'Só quem pagou participa'; cls = 'acs-ok'; } else if (!st.falta) { linha = '✓ Todos pagaram'; cls = 'acs-ok'; } else if (!st.pagos) {
      linha = 'Ninguém pagou ainda'; cls = 'acs-nada';
    } else { linha = `${st.pagos} de ${st.n} já ${st.pagos === 1 ? 'pagou' : 'pagaram'}`; cls = 'acs-falta'; }
    const pct = st.n ? Math.round(st.pagos / st.n * 100) : 100;
    return `<button type="button" class="ac-desp" data-acdesp="${esc(d.id)}"><span class="l1"><span class="ic" aria-hidden="true">${icone(d)}</span>` +
      `<span class="t"><b>${esc(d.dados.descricao || 'Despesa')}</b><small>Pago por ${esc(quem)} · ${esc(dataCurta(d.dados.data))} · ` +
      `${plural(partes.length, '1 pessoa', '# pessoas')}${iguais ? ', ' + brl(c2v(valores[0])) + ' cada' : ''}</small></span>` +
      `<span class="v">${brl(d.dados.valor)}</span></span>` +
      `<span class="ac-st ${cls}"><span>${linha}</span>${st.falta ? `<span>falta ${brl(c2v(st.falta))}</span>` : ''}</span>` +
      `<span class="ac-barra" aria-hidden="true"><i style="width:${pct}%"></i></span></button>`;
  }
  function abaAcertar(G, C) {
    const lista = G.despesas.filter(d => !d.dados.aPagar && G.porId[d.dados.pagoPor]).map(d => statusDespesa(G, C, d));
    if (!lista.length) {
      return '<div class="vazio">Nada para acertar ainda.<br>As despesas aparecem aqui depois de cadastradas na aba <b>Despesas</b>.</div>' + previstoHtml(G, C);
    }
    // primeiro as que falta pagar (as que menos pagaram no alto); as já acertadas no fim
    const ordem = (x) => (x.falta ? (x.n ? x.pagos / x.n : 1) : 2);
    lista.sort((a, b) => ordem(a) - ordem(b) || String(b.d.dados.data).localeCompare(String(a.d.dados.data)));
    return lista.map(st => cartaoAcerto(G, st)).join('') + previstoHtml(G, C) +
      '<button type="button" class="g-fab" data-acao="relatorio">📊 Ver o relatório do grupo</button>';
  }

  // ---- Tela da despesa no Acertar: cada pessoa com a parte dela e "Marcar pago" ----
  async function renderAcerto(dados) {
    const G = await grupo(dados.grupoId);
    const d = G && G.despesas.find(x => x.id === dados.despesaId);
    if (!d || d.dados.aPagar) return false;
    const C = calcular(G);
    const st = statusDespesa(G, C, d);
    const eu = (id) => G.eu && G.eu.id === id;
    $('ga-sub').textContent = G.g.dados.nome;
    const partes = (d.dados.partes || []).filter(x => v2c(x.v) > 0);
    let h = '<p class="g-abas-desc ga-dica">Toque em <b>Marcar pago</b> quando a pessoa pagar a parte dela para quem pagou a conta.</p>';
    h += `<div class="ac-topo"><div class="l1"><span class="ic" aria-hidden="true">${icone(d)}</span><div class="t"><b class="n">${esc(d.dados.descricao || 'Despesa')}</b>` +
      `<small>Pago por ${esc(eu(d.dados.pagoPor) ? 'você' : nomeDe(G, d.dados.pagoPor, { curto: true }))} em ${esc(dataCurta(d.dados.data))} · ` +
      `${plural(partes.length, '1 pessoa', '# pessoas')}</small></div><span class="tot">${brl(d.dados.valor)}</span></div>` +
      (st.n ? `<div class="ac-st ${st.falta ? (st.pagos ? 'acs-falta' : 'acs-nada') : 'acs-ok'}"><span>${st.falta ? `${st.pagos} de ${st.n} já ${st.pagos === 1 ? 'pagou' : 'pagaram'}` : '✓ Todos pagaram'}</span>` +
        `${st.falta ? `<span>falta ${brl(c2v(st.falta))}</span>` : ''}</div><div class="ac-barra" aria-hidden="true"><i style="width:${Math.round(st.pagos / st.n * 100)}%"></i></div>` : '') + '</div>';
    const linhas = partes.map((x) => {
      const p = G.porId[x.p] || { id: x.p, dados: { nome: '?' } };
      const nome = eu(x.p) ? 'Você' : nomeDe(G, x.p, { curto: false });
      const parte = `<small><span class="vv">Parte: ${brl(c2v(v2c(x.v)))}</span></small>`;
      if (x.p === d.dados.pagoPor) {
        return `<div class="ac-p quem">${avatar(G, p)}<span class="n"><b>${esc(nome)}</b>${parte}<small>Pagou a conta, ${eu(x.p) ? 'sua' : 'a'} parte já está paga</small></span></div>`;
      }
      const it = st.its.find(i => i.de === x.p);
      if (!it) return '';
      const pago = !it.resto;
      const parcial = it.resto && it.resto < it.c;
      const pg = it.pgs.length ? it.pgs[it.pgs.length - 1].pg : null;
      const sub = pago ? `Pagou${pg && pg.dados.data ? ' em ' + dataCurta(pg.dados.data) : ''}${pg && pg.dados.marcadoPor ? ' (marcado por ' + primeiroNome(pg.dados.marcadoPor) + ')' : ''}`
        : parcial ? `Já pagou ${brl(c2v(it.c - it.resto))} · falta ${brl(c2v(it.resto))}` : 'Ainda não pagou';
      return `<div class="ac-p">${avatar(G, p)}<span class="n"><b>${esc(nome)}</b>${parte}<small${pago ? ' class="ok"' : ''}>${esc(sub)}</small></span>` +
        `<button type="button" class="ac-tg${pago ? ' on' : ''}" data-actg="${esc(x.p)}" aria-pressed="${pago}">${pago ? '✓ Pagou' : 'Marcar pago'}</button></div>`;
    }).join('');
    h += `<div class="ac-pes">${linhas}</div>`;
    if (st.falta) h += '<div class="ac-rodape"><button type="button" class="botao" data-acao="todos-pagos">✓ Marcar todos como pagos</button></div>';
    $('ga-conteudo').innerHTML = h;
    return true;
  }
  /** Marca (ou desmarca) que a pessoa pagou a parte dela nesta despesa. */
  async function alternarPago(pessoaId, todos) {
    const dados = dadosAtuais();
    const G = await grupo(dados.grupoId);
    const d = G && G.despesas.find(x => x.id === dados.despesaId);
    if (!d) return;
    const C = calcular(G);
    const st = statusDespesa(G, C, d);
    const alvo = todos ? st.its.filter(it => it.resto) : st.its.filter(it => it.de === pessoaId);
    if (!alvo.length) return;
    const perfil = await Perfil.obter();
    const desc = d.dados.descricao || 'Despesa';
    if (!todos && !alvo[0].resto) { // desmarcar: tira os pagamentos marcados nesta despesa
      const it = alvo[0];
      const nesta = it.pgs.filter(x => x.pg.dados.despesaId === d.id).map(x => x.pg);
      if (!nesta.length) {
        toast('Esta parte foi paga num acerto antigo (de várias despesas juntas). Não dá para desmarcar aqui.', 5000);
        return;
      }
      const nome = nomeDe(G, it.de, { voce: true, curto: true });
      const ok = await App().confirmar(`Desmarcar o pagamento de ${nome} em “${desc}”?`, 'Desmarcar', 'Cancelar');
      if (!ok) return;
      await excluir(nesta.map(x => x.id));
      toast('Desmarcado.');
    } else {
      if (todos) {
        const ok = await App().confirmar(`Marcar que todos pagaram a parte deles em “${desc}”?`, 'Marcar todos', 'Cancelar');
        if (!ok) return;
      }
      for (const it of alvo) {
        await alterar({ id: novoId('a'), tipo: 'pagamento', grupoId: G.g.id, dados: { de: it.de, para: it.para, valor: c2v(it.resto), data: hoje(),
          marcadoPor: (perfil && perfil.nome) || '', despesaId: d.id, origem: origemTexto([{ t: desc, sub: it.resto < it.c ? 'o resto' : '', v: brl(c2v(it.resto)) }]) } });
      }
      const euPaguei = G.eu && alvo.some(it => it.de === G.eu.id);
      toast(euPaguei ? 'Marcado. O que você pagou entra nos seus lançamentos.' : todos ? 'Todos marcados como pagos.' : 'Marcado como pago.');
    }
    await renderAcerto(dados);
  }

  /** V16: "Você tem a receber" / "Você deve": por pessoa, com as despesas. */
  function folhaMinhas(G, lado) {
    const C = calcular(G);
    const eu = G.eu.id;
    const its = C.itens.filter(it => it.resto && (lado === 'receber' ? it.para === eu : it.de === eu));
    const porPessoa = {};
    its.forEach((it) => { const o = lado === 'receber' ? it.de : it.para; (porPessoa[o] = porPessoa[o] || []).push(it); });
    const tot = its.reduce((s2, it) => s2 + it.resto, 0);
    let h = `<h3>${lado === 'receber' ? 'Você tem a receber' : 'Você deve'} <span class="${lado === 'receber' ? 'verde' : 'vermelho'}">${brl(c2v(tot))}</span></h3>` +
      `<p class="sub">${esc(G.g.dados.nome)}</p>`;
    h += Object.keys(porPessoa).sort((a, b) => porPessoa[b].reduce((s2, i) => s2 + i.resto, 0) - porPessoa[a].reduce((s2, i) => s2 + i.resto, 0)).map((pid) => {
      const lista = porPessoa[pid];
      const soma = lista.reduce((s2, i) => s2 + i.resto, 0);
      return `<div class="gd-para ${lado === 'receber' ? 'recebe' : 'paga'}"><div class="t"><span>${avatar(G, G.porId[pid])} ${lado === 'receber' ? 'De' : 'Para'} ${esc(nomeDe(G, pid, { curto: true }))}</span>` +
        `<span>${brl(c2v(soma))}</span></div><div class="g-origem">${htmlLinhas(lista.map(it => ({ t: it.d.dados.descricao || 'Despesa', sub: it.resto < it.c ? 'o resto' : '', v: brl(c2v(it.resto)) })))}</div></div>`;
    }).join('');
    h += '<p class="g-dica">Para marcar um pagamento, vá em <b>Acertar</b> e toque na despesa.</p>';
    App().abrirDialogo('<div class="fundo-dialogo folha-fundo" id="gf-fundo"><div class="dialogo g-folha gd-folha" role="dialog" aria-label="' + (lado === 'receber' ? 'Você tem a receber' : 'Você deve') + '">' +
      '<div class="puxador" aria-hidden="true"></div>' + h +
      '<div class="botoes"><button class="botao primario" type="button" id="gf-fechar">Fechar</button></div></div></div>', () => { /* só fecha */ }, { fora: true });
    $('gf-fechar').onclick = () => App().fecharDialogo();
  }

  // ---- V16: aba Cobrar (pronta, mas desligada: COBRAR_ATIVO) ----
  function abaCobrar(G, C) {
    const porPessoa = {};
    C.itens.filter(it => it.resto).forEach((it) => { (porPessoa[it.de] = porPessoa[it.de] || []).push(it); });
    const ids = Object.keys(porPessoa);
    if (!ids.length) return '<div class="g-ok grande">✓ Ninguém deve nada.</div>';
    const soma = (l) => l.reduce((s2, it) => s2 + it.resto, 0);
    ids.sort((a, b) => soma(porPessoa[b]) - soma(porPessoa[a]));
    return ids.map((pid) => {
      const l = porPessoa[pid];
      const ehEu = G.eu && pid === G.eu.id;
      const para = {};
      l.forEach((it) => { (para[it.para] = para[it.para] || []).push(it); });
      return `<div class="cb-card${ehEu ? ' eu' : ''}"><div class="l1">${avatar(G, G.porId[pid])}<b>${esc(ehEu ? 'Você' : nomeDe(G, pid, { curto: true }))}</b>` +
        `<span class="tot">${brl(c2v(soma(l)))}<small>${ehEu ? 'você deve' : 'falta pagar'}</small></span></div>` +
        Object.keys(para).map(q => `<div class="cb-para"><div class="pr"><span>Para ${esc(G.eu && q === G.eu.id ? 'você' : nomeDe(G, q, { curto: true }))}</span><span>${brl(c2v(soma(para[q])))}</span></div>` +
          para[q].map(it => `<div class="o-l"><span>${esc(it.d.dados.descricao || 'Despesa')}</span><span>${brl(c2v(it.resto))}</span></div>`).join('') + '</div>').join('') +
        (ehEu ? '' : `<button type="button" class="botao pequeno" data-cobrar="${esc(pid)}">📲 Cobrar pelo WhatsApp</button>`) + '</div>';
    }).join('');
  }
  async function cobrar(pid) {
    const G = await grupo(dadosAtuais().grupoId);
    if (!G) return;
    const C = calcular(G);
    const l = C.itens.filter(it => it.resto && it.de === pid);
    if (!l.length) return;
    const tot = l.reduce((s2, it) => s2 + it.resto, 0);
    const msg = `Oi, ${primeiroNome(G.porId[pid].dados.nome)}! Da *${G.g.dados.nome}* ainda falta você pagar ${brl(c2v(tot))}:\n` +
      l.map(it => `• ${it.d.dados.descricao || 'Despesa'}: ${brl(c2v(it.resto))} (para ${nomeDe(G, it.para, { curto: true })})`).join('\n');
    window.open('https://wa.me/?text=' + encodeURIComponent(msg), '_blank');
  }

  function abaPessoas(G) {
    return G.pessoas.map(p => `<button type="button" class="g-pessoa" data-pessoa="${esc(p.id)}">${avatar(G, p)}<span class="n"><b>${esc(p.dados.nome)}${tags(p)}</b>` +
      (p.dados.crianca ? '<small>criança até 6 anos</small>' : '') + `</span><span class="seta" aria-hidden="true">›</span></button>`).join('') +
      '<button type="button" class="g-fab" data-acao="nova-pessoa">＋ Adicionar pessoa</button>';
  }

  // "Você tem a receber" (ou "Você deve"): quem falta pagar (sem cobrança, só para ver)
  async function quemFalta() {
    const G = await grupo(dadosAtuais().grupoId);
    if (!G || !G.eu) return;
    folhaPessoa(G, G.eu.id); // V15: paga e recebe, com de onde vem
  }
  async function marcarPago(i) {
    const G = await grupo(dadosAtuais().grupoId);
    if (!G) return;
    const t = calcular(G).transf[i];
    if (!t) return;
    const de = nomeDe(G, t.de, { voce: true, curto: true });
    const para = nomeDe(G, t.para, { voce: true, curto: true }).replace(/^Você$/, 'você');
    const L = linhasPix(G, t);
    const ok = await new Promise((fim) => { // V15: a pergunta mostra o que está sendo pago
      App().abrirDialogo(`<div class="fundo-dialogo"><div class="dialogo" role="dialog"><p>Marcar que <b>${esc(de)}</b> pagou <b>${brl(c2v(t.v))}</b> para ${esc(para)}?</p>` +
        htmlOrigem('O que está sendo pago', L).replace('class="g-origem"', 'class="g-origem dlg-origem"') +
        '<div class="botoes"><button class="botao" type="button" id="dlg-nao">Cancelar</button><button class="botao primario" type="button" id="dlg-sim">Marcar como pago</button></div></div></div>',
      () => fim(false));
      const sair = (r) => { App().fecharDialogo(); fim(r); };
      $('dlg-nao').onclick = () => sair(false);
      $('dlg-sim').onclick = () => sair(true);
    });
    if (!ok) return;
    const perfil = await Perfil.obter();
    await alterar({ id: novoId('a'), tipo: 'pagamento', grupoId: G.g.id, dados: { de: t.de, para: t.para, valor: c2v(t.v), data: hoje(), marcadoPor: (perfil && perfil.nome) || '', origem: origemTexto(L) } });
    toast(t.de === (G.eu && G.eu.id) ? 'Pagamento marcado. Ele entra nos seus lançamentos.' : 'Pagamento marcado.');
    renderGrupo(G.g.id);
  }
  async function desfazerPagamento(id) {
    const G = await grupo(dadosAtuais().grupoId);
    const pg = G && G.pagamentos.find(x => x.id === id);
    if (!pg) return;
    const ok = await App().confirmar(`Desfazer o pagamento de ${brl(pg.dados.valor)} (${nomeDe(G, pg.dados.de, { curto: true })} → ${nomeDe(G, pg.dados.para, { curto: true })})?`, 'Desfazer', 'Cancelar');
    if (!ok) return;
    await excluir([id]);
    toast('Pagamento desfeito.');
    renderGrupo(G.g.id);
  }

  async function opcoesGrupo() {
    const G = await grupo(dadosAtuais().grupoId);
    if (!G) return;
    const dono = !!G.g.dados.souDono;
    const ops = [{ texto: '✏️ Mudar o nome do grupo', valor: 'nome' }, { texto: '📊 Relatório do grupo', valor: 'relatorio' }];
    ops.push(dono ? { texto: '🗑️ Excluir o grupo', valor: 'excluir', classe: 'perigo' } : { texto: '🚪 Sair do grupo', valor: 'sair', classe: 'perigo' });
    ops.push({ texto: 'Cancelar', valor: null });
    const r = await App().escolher(G.g.dados.nome, ops);
    if (r === 'relatorio') { ir('grupo-relatorio', { grupoId: G.g.id }); return; }
    if (r === 'nome') {
      const ok = await App().dialogoCampos({
        titulo: 'Nome do grupo',
        campos: [{ id: 'dlg-grupo-nome', rotulo: 'Nome', valor: G.g.dados.nome }],
        aoConfirmar: async (v) => {
          const nome = String(v['dlg-grupo-nome'] || '').trim().slice(0, 60);
          if (!nome) return 'Dê um nome ao grupo.';
          const g = await grupo(G.g.id);
          if (!g) return 'O grupo não existe mais.';
          await alterar(Object.assign({}, g.g, { dados: Object.assign({}, g.g.dados, { nome }) }));
          return '';
        }
      });
      if (ok) renderGrupo(G.g.id);
      return;
    }
    if (r === 'excluir') {
      const ok = await App().confirmar(`Excluir o grupo "${G.g.dados.nome}"? Ele some para todas as pessoas, com as despesas e os pagamentos. Não dá para desfazer.`, 'Excluir o grupo', 'Cancelar');
      if (!ok) return;
      await mudar((st) => {
        const ids = Object.values(st.objetos).filter(o => o.grupoId === G.g.id).map(o => o.id);
        // no servidor: vai só a exclusão do grupo (o servidor esconde o resto); o resto sai do celular agora
        ids.filter(id => !G.g.noServidor || id !== G.g.id).forEach((id) => { delete st.objetos[id]; });
        if (!G.g.noServidor) delete st.objetos[G.g.id];
      });
      if (G.g.noServidor) await excluir([G.g.id]);
      toast('Grupo excluído.');
      voltar();
      return;
    }
    if (r === 'sair') {
      if (!G.eu) return;
      // v25: qualquer pessoa do grupo sai quando quiser, sem pedir a quem criou. Quem está nas despesas ou nos pagamentos
      // continua neles (para as contas dos outros fecharem), com o nome marcado como "saiu". Quem criou o grupo é avisado.
      const esta = participa(G, G.eu.id);
      const { receber, dever } = minhasContas(G, calcular(G));
      const esc2 = esc;
      let msg = `<p><b>Sair do grupo “${esc2(G.g.dados.nome)}”?</b></p>`;
      if (receber || dever) {
        const partes = [];
        if (receber) partes.push(`<b>tem ${brl(c2v(receber))} a receber</b>`);
        if (dever) partes.push(`<b>deve ${brl(c2v(dever))}</b>`);
        msg += `<p>Você ainda ${partes.join(' e ')} neste grupo.</p>`;
      }
      if (esta) msg += '<p>As despesas e os pagamentos em que você está continuam no grupo (para as contas dos outros fecharem), com o seu nome marcado como “saiu”.</p>';
      msg += '<p>O grupo deixa de aparecer para você (e as despesas dele saem da sua tela Lançamentos). Quem criou o grupo é avisado.</p>';
      const ok = await App().escolher(msg, [{ texto: 'Sair do grupo', valor: true, classe: 'vermelho-cheio' }, { texto: 'Cancelar', valor: false }], { html: true });
      if (!ok) return;
      if (esta || G.eu.noServidor) await alterar(Object.assign({}, G.eu, { dados: Object.assign({}, G.eu.dados, { saiu: true }) }));
      else await excluir([G.eu.id]);
      // o grupo some daqui na próxima sincronização; até lá, fica escondido
      await mudar((st) => {
        Object.values(st.objetos).filter(o => o.grupoId === G.g.id && o.id !== G.eu.id).forEach((o) => { delete st.objetos[o.id]; });
      });
      toast('Você saiu do grupo.');
      voltar();
    }
  }
  const saiu = (p) => !!(p && p.dados && p.dados.saiu); // v25
  function participa(G, pessoaId) {
    return G.despesas.some(d => d.dados.pagoPor === pessoaId || (d.dados.partes || []).some(x => x.p === pessoaId)) ||
      G.pagamentos.some(pg => pg.dados.de === pessoaId || pg.dados.para === pessoaId);
  }

  // ------------------------------------------------------------------
  //  Despesa do grupo (nova ou editar)
  // ------------------------------------------------------------------
  // GD: { G, id, modo, pagoPor, marcados: Set, tipos: { pessoaId: 'base'|'meia'|'fixo' }, fixos: { pessoaId: centavos }, todosChips, alterado, pop }
  let GD = null;
  async function prepararDespesa(dados) {
    const G = await grupo(dados.grupoId);
    if (!G) return false;
    const d = dados.despesaId ? G.despesas.find(x => x.id === dados.despesaId) : null;
    if (dados.despesaId && !d) return false;
    const marcados = new Set();
    const tipos = {};
    const fixos = {};
    if (d) {
      (d.dados.partes || []).forEach((x) => {
        if (!G.porId[x.p]) return;
        marcados.add(x.p);
        tipos[x.p] = x.t || 'base';
        if (x.t === 'fixo') fixos[x.p] = v2c(x.v);
      });
    } else {
      G.pessoas.forEach((p) => { if (!p.dados.crianca && !saiu(p)) marcados.add(p.id); }); // criança até 6 anos vem desmarcada; v25: quem saiu também
    }
    const aPagar = !!(d && d.dados.aPagar); // V13: ninguém pagou ainda
    const pagoPor = aPagar ? '' : d ? d.dados.pagoPor : (G.eu ? G.eu.id : (G.pessoas[0] && G.pessoas[0].id));
    // v25: quem saiu do grupo só aparece na despesa em que já está
    const Gf = Object.assign({}, G, { pessoas: G.pessoas.filter(p => !saiu(p) || marcados.has(p.id) || p.id === pagoPor) });
    const idxPagador = Gf.pessoas.findIndex(p => p.id === pagoPor);
    GD = { G: Gf, d, id: d ? d.id : null, modo: d ? d.dados.modo : 'igual', pagoPor, aPagar, marcados, tipos, fixos, todosChips: idxPagador >= CHIPS_VISIVEIS, alterado: false, pop: null };
    $('gd-titulo').textContent = d ? 'Despesa do grupo' : 'Nova despesa do grupo';
    $('gd-sub').textContent = G.g.dados.nome;
    const l = await App().listas();
    $('gd-conteudo').innerHTML =
      '<label for="gd-desc">Descrição</label><input id="gd-desc" autocapitalize="sentences" autocomplete="off" maxlength="120" placeholder="Ex.: Passeio de barco">' +
      '<div class="g-precos"><div><label for="gd-valor">Valor total</label>' +
      '<input id="gd-valor" class="caixa-registradora" data-casas="2" inputmode="numeric" autocomplete="off" placeholder="R$ 0,00"></div>' +
      '<div><label for="gd-data">Data</label><button type="button" class="campo-data" id="gd-data"></button></div></div>' +
      '<label>Quem pagou?</label><div class="g-chips" id="gd-pagou"></div><div id="gd-apagar-dica"></div>' +
      '<div id="gd-forma-caixa"><label for="gd-forma">Forma de pagamento <small class="opcional">(aparece nos seus lançamentos)</small></label><select id="gd-forma"></select></div>' +
      '<label for="gd-cat">Categoria <small class="opcional">(opcional)</small></label><select id="gd-cat"></select>' +
      '<label>Como dividir?</label><div class="g-seg dois" id="gd-modo">' +
      '<button type="button" data-modo="igual">Igual</button><button type="button" data-modo="individual">Valor individual</button></div>' +
      '<label id="gd-rot-lista"></label><div class="g-lista" id="gd-lista"></div><div class="g-conta" id="gd-conta"></div>' +
      '<p class="erro" id="gd-erro"></p>' +
      '<div class="g-salvar"><button class="botao" type="button" id="gd-cancelar">Cancelar</button><button class="botao primario" type="button" id="gd-salvar">Salvar</button></div>' +
      (d ? '<button class="botao perigo largo" type="button" id="gd-excluir">Excluir despesa</button>' +
        `<p class="g-rodape">Lançada por ${esc(primeiroNome(d.dados.lancadoPor) || 'alguém')}</p>` : '');
    $('gd-desc').value = d ? d.dados.descricao || '' : '';
    const valor = $('gd-valor');
    U().caixaRegistradora(valor);
    valor.value = d ? U().paraMascara(d.dados.valor, 2) : '';
    U().definirData($('gd-data'), d ? d.dados.data || hoje() : hoje());
    App().preencherSelect($('gd-forma'), l.meios, d ? d.dados.formaPagamento || '' : '', 'Escolha');
    App().preencherSelect($('gd-cat'), l.categorias, d ? d.dados.categoria || '' : '', 'Sem categoria');
    desenharDespesa();
    return true;
  }
  function totalDigitado() { return v2c(U().daMascara($('gd-valor')) || 0); }
  function divisaoAtual() {
    const ids = GD.G.pessoas.filter(p => GD.marcados.has(p.id)).map(p => p.id);
    if (GD.modo === 'igual') return dividirIgual(totalDigitado(), ids);
    return dividir(totalDigitado(), ids.map(p => ({ p, t: GD.tipos[p] || 'base', c: GD.fixos[p] || 0 })));
  }
  function desenharDespesa() {
    const { G } = GD;
    // quem pagou: os 5 primeiros e "+ N" para ver o resto
    const chips = GD.todosChips ? G.pessoas : G.pessoas.slice(0, CHIPS_VISIVEIS);
    $('gd-pagou').innerHTML = chips.map(p => `<button type="button" class="${!GD.aPagar && p.id === GD.pagoPor ? 'on' : ''}" data-pagou="${esc(p.id)}">${esc(nomeDe(G, p.id))}</button>`).join('') +
      (!GD.todosChips && G.pessoas.length > CHIPS_VISIVEIS ? `<button type="button" data-acao="mais-chips">+ ${G.pessoas.length - CHIPS_VISIVEIS}</button>` : '') +
      `<button type="button" class="ninguem${GD.aPagar ? ' on' : ''}" data-pagou="__ninguem">⏳ Ninguém ainda</button>`; // V13
    $('gd-apagar-dica').innerHTML = GD.aPagar ? '<div class="apagar-dica">⏳ Fica como <b>A pagar</b>: aparece na lista do grupo, mas <b>não entra no Acertar</b> (nem no que cada um deve ou tem a receber). ' +
      'Quando alguém pagar, abra a despesa e toque em <b>✓ Foi pago</b>.</div>' : '';
    $('gd-forma-caixa').classList.toggle('oculto', GD.aPagar || !(G.eu && GD.pagoPor === G.eu.id));
    $('gd-modo').querySelectorAll('button').forEach((b) => { b.classList.toggle('on', b.dataset.modo === GD.modo); });
    $('gd-rot-lista').innerHTML = GD.modo === 'igual' ? 'Quem participou? <small class="opcional">(desmarque quem não foi)</small>'
      : 'Quem participou e quanto <small class="opcional">(toque no valor para mudar)</small>';
    const div = divisaoAtual();
    const parte = {};
    div.partes.forEach((x) => { parte[x.p] = x; });
    $('gd-lista').innerHTML = G.pessoas.map((p) => {
      const on = GD.marcados.has(p.id);
      const x = parte[p.id];
      let val = '<span class="val cinza">—</span>';
      if (on && GD.modo === 'igual') val = `<span class="val">${totalDigitado() ? brl(c2v(x.c)) : '—'}</span>`;
      if (on && GD.modo === 'individual') {
        const marca = x.t === 'meia' ? '<span class="g-tag t-meia">meia</span>' : x.t === 'fixo' ? '<span class="g-tag t-nome">outro</span>'
          : x.t === 'nada' ? '<span class="g-tag t-naopaga">não paga</span>' : '';
        val = `${marca}<button type="button" class="g-valbtn${GD.pop === p.id ? ' ativo' : ''}" data-valor="${esc(p.id)}">${brl(c2v(x.c))}</button>`;
      }
      let pop = '';
      if (on && GD.modo === 'individual' && GD.pop === p.id) {
        const t = GD.tipos[p.id] || 'base';
        pop = '<div class="g-pop" role="dialog" aria-label="Valor de ' + esc(p.dados.nome) + '">' +
          `<button type="button" class="${t === 'base' ? 'on' : ''}" data-tipo="base"><small>inteira</small>${div.inteira ? brl(c2v(div.inteira)) : 'Inteira'}</button>` +
          `<button type="button" class="${t === 'meia' ? 'on' : ''}" data-tipo="meia"><small>meia</small>${div.meia ? brl(c2v(div.meia)) : 'Meia'}</button>` +
          `<button type="button" class="${t === 'nada' ? 'on' : ''}" data-tipo="nada"><small>não paga</small>${brl(0)}</button>` + // V13
          `<span class="g-pop-outro"><input id="gd-outro" class="caixa-registradora" data-casas="2" inputmode="numeric" autocomplete="off" placeholder="R$ outro" aria-label="Outro valor">` +
          '<button type="button" class="botao pequeno primario" data-tipo="fixo">OK</button></span></div>';
      }
      return `<div class="l${pop ? ' g-linha-pop' : ''}"><button type="button" class="g-check-linha" data-marcar="${esc(p.id)}" aria-pressed="${on}">` +
        `<span class="g-check${on ? ' on' : ''}" aria-hidden="true">${on ? '✓' : ''}</span>${avatar(G, p)}<span class="nome">${esc(nomeDe(G, p.id))}</span></button>${val}${pop}</div>`;
    }).join('');
    if (GD.pop) {
      const outro = $('gd-outro');
      if (outro) {
        U().caixaRegistradora(outro);
        // V13: a caixa não mostra o zero sozinho; guarda que a pessoa digitou 0 (= não paga)
        outro.addEventListener('beforeinput', (e) => {
          if (e.data && /^0+$/.test(e.data) && !/[1-9]/.test(outro.value)) outro.dataset.zero = '1';
          else if (e.data && /[1-9]/.test(e.data)) delete outro.dataset.zero;
        }, true);
        if (GD.tipos[GD.pop] === 'fixo') outro.value = U().paraMascara(c2v(GD.fixos[GD.pop] || 0), 2);
        outro.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); aplicarTipo('fixo'); } });
      }
    }
    // a conta embaixo: "7 × R$ 100,00 + 2 × R$ 50,00" e se fecha com o total
    const tot = totalDigitado();
    const fora = G.pessoas.filter(p => !GD.marcados.has(p.id)).map(p => esc(primeiroNome(p.dados.nome))); // v17: com esc (nome vai no innerHTML)
    if (!div.partes.length) {
      $('gd-conta').innerHTML = 'Marque quem participou da despesa.';
    } else if (!tot) {
      $('gd-conta').innerHTML = `${plural(div.partes.length, '1 pessoa', '# pessoas')} · digite o valor total.`;
    } else {
      const grupos = {};
      div.partes.filter(x => x.t !== 'nada').forEach((x) => { grupos[x.c] = (grupos[x.c] || 0) + 1; });
      const naoPagam = div.partes.filter(x => x.t === 'nada').map(x => esc(primeiroNome(G.porId[x.p].dados.nome)));
      const conta = Object.keys(grupos).map(Number).sort((a, b) => b - a).map(c => `${grupos[c]} × ${brl(c2v(c))}`)
        .concat(naoPagam.length ? [`${naoPagam.length === 1 ? naoPagam[0] + ' não paga' : naoPagam.join(', ') + ' não pagam'} (${brl(0)})`] : []).join(' + ');
      const soma = div.partes.reduce((s, x) => s + x.c, 0);
      const ok = soma === tot;
      const quemNao = fora.length ? ` <small>(${fora.length === 1 ? fora[0] + ' não participou' : fora.length + ' não participaram'})</small>` : '';
      $('gd-conta').innerHTML = `${conta}${quemNao}<br><b>Soma: ${brl(c2v(soma))}</b>` +
        (ok ? '<div class="g-ok">✓ fecha com o valor total</div>'
          : `<div class="g-nao">⚠️ ${soma < tot ? 'faltam ' + brl(c2v(tot - soma)) : 'passa ' + brl(c2v(soma - tot))} para fechar com o valor total</div>`);
    }
  }
  function aplicarTipo(tipo) {
    const id = GD.pop;
    if (!id) return;
    if (tipo === 'fixo') {
      if (!/\d/.test($('gd-outro').value) && !$('gd-outro').dataset.zero) { toast('Digite o valor.'); return; }
      const c = v2c(U().daMascara($('gd-outro')) || 0);
      if (!c) tipo = 'nada'; // V13: R$ 0,00 = participou, mas não paga
      else GD.fixos[id] = c;
    }
    GD.tipos[id] = tipo;
    GD.pop = null;
    GD.alterado = true;
    desenharDespesa();
  }
  function aoClicarDespesa(e) {
    const b = e.target.closest('button');
    // tocar fora da janelinha do valor fecha
    if (GD && GD.pop && !e.target.closest('.g-pop') && !(b && b.dataset.valor)) { GD.pop = null; desenharDespesa(); if (!b) return; }
    if (!b || !GD) return;
    if (b.id === 'gd-data') { U().abrirCalendario(b); return; }
    if (b.id === 'gd-salvar') { salvarDespesa(); return; }
    if (b.id === 'gd-cancelar') { voltar(); return; }
    if (b.id === 'gd-excluir') { excluirDespesa(); return; }
    if (b.dataset.acao === 'mais-chips') { GD.todosChips = true; desenharDespesa(); return; }
    if (b.dataset.pagou) {
      if (b.dataset.pagou === '__ninguem') GD.aPagar = true; // V13
      else { GD.aPagar = false; GD.pagoPor = b.dataset.pagou; }
      GD.alterado = true; desenharDespesa(); return;
    }
    if (b.dataset.modo) { GD.modo = b.dataset.modo; GD.pop = null; GD.alterado = true; desenharDespesa(); return; }
    if (b.dataset.marcar) {
      const id = b.dataset.marcar;
      if (GD.marcados.has(id)) GD.marcados.delete(id); else GD.marcados.add(id);
      if (GD.pop === id) GD.pop = null;
      GD.alterado = true;
      desenharDespesa();
      return;
    }
    if (b.dataset.valor) { GD.pop = GD.pop === b.dataset.valor ? null : b.dataset.valor; desenharDespesa(); return; }
    if (b.dataset.tipo) aplicarTipo(b.dataset.tipo);
  }
  async function salvarDespesa() {
    const erro = (m) => { $('gd-erro').textContent = m; };
    const descricao = $('gd-desc').value.trim();
    const tot = totalDigitado();
    const data = $('gd-data').value;
    if (!descricao) return erro('Escreva a descrição da despesa.');
    if (!tot) return erro('Digite o valor total.');
    if (!data) return erro('Escolha a data.');
    if (!GD.aPagar && !GD.G.porId[GD.pagoPor]) return erro('Escolha quem pagou.');
    const div = divisaoAtual();
    if (!div.partes.length) return erro('Marque quem participou da despesa.');
    const soma = div.partes.reduce((s, x) => s + x.c, 0);
    if (soma !== tot) return erro('A soma dos valores não fecha com o valor total. Toque nos valores para acertar.');
    const perfil = await Perfil.obter();
    const souEu = !GD.aPagar && GD.G.eu && GD.pagoPor === GD.G.eu.id;
    const dados = {
      descricao, valor: c2v(tot), data, categoria: $('gd-cat').value, pagoPor: GD.aPagar ? '' : GD.pagoPor, aPagar: !!GD.aPagar,
      formaPagamento: GD.aPagar ? '' : souEu ? $('gd-forma').value : (GD.d ? GD.d.dados.formaPagamento || '' : ''),
      modo: GD.modo, partes: div.partes.map(x => ({ p: x.p, v: c2v(x.c), t: GD.modo === 'igual' ? 'base' : x.t })),
      lancadoPor: GD.d ? GD.d.dados.lancadoPor : ((perfil && perfil.nome) || '')
    };
    // v19: a mesma despesa já lançada no grupo (mesmo valor, mesmo dia e mesma descrição): pergunta (pode salvar mesmo assim)
    if (!GD.d && !GD.repetidoOk) {
      const norm = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      const dup = GD.G.despesas.find(x => x.id !== GD.id && Math.abs(Number(x.dados.valor) - c2v(tot)) < 0.005 && x.dados.data === data && norm(x.dados.descricao) === norm(descricao));
      if (dup) {
        const quem = dup.dados.lancadoPor && dup.dados.lancadoPor !== ((perfil && perfil.nome) || '') ? dup.dados.lancadoPor : '';
        const html = '<h2 class="aviso">⚠️ Parece repetido</h2>' + `<p>${quem ? `<b>${esc(quem)}</b> já lançou` : 'Já tem'} esta despesa no grupo:</p>` +
          `<div class="rep-caixa"><b>${esc(dup.dados.descricao || 'Despesa')}</b><small>${esc(dataCurta(dup.dados.data))} · ${brl(dup.dados.valor)}${dup.dados.pagoPor ? ' · pago por ' + esc(nomeDe(GD.G, dup.dados.pagoPor, { curto: true })) : ''}</small></div>` +
          `<p class="dica">A nova: <b>${brl(c2v(tot))}</b>, no mesmo dia.</p>`;
        const r = await App().escolher(html, [
          { texto: 'É outra despesa: salvar mesmo assim', valor: 'salvar', classe: 'primario' },
          { texto: '👁️ Ver a que já existe', valor: 'ver' },
          { texto: 'Não salvar (era repetida)', valor: 'nao' }
        ], { html: true });
        if (r === 'ver') { App().quandoHistoricoPronto(() => ir('grupo-despesa', { grupoId: GD.G.g.id, despesaId: dup.id })); return; }
        if (r === 'nao') { GD.alterado = false; App().quandoHistoricoPronto(() => voltar()); return; }
        if (r !== 'salvar') return;
        GD.repetidoOk = true;
      }
    }
    await alterar({ id: GD.id || novoId('d'), tipo: 'despesa', grupoId: GD.G.g.id, dados });
    GD.alterado = false;
    toast(GD.aPagar ? 'Despesa salva como ⏳ A pagar.' : souEu && !GD.d ? 'Despesa salva. Ela entra nos seus lançamentos pelo valor cheio.' : 'Despesa salva.');
    voltar();
  }
  async function excluirDespesa() {
    if (!(await App().confirmar('Excluir esta despesa? Ela sai do grupo para todas as pessoas.', 'Excluir', 'Cancelar'))) return;
    await excluir([GD.id]);
    GD.alterado = false;
    toast('Despesa excluída.');
    voltar();
  }

  // ------------------------------------------------------------------
  //  Pessoa do grupo (adicionar ou editar)
  // ------------------------------------------------------------------
  let GP = null;
  async function prepararPessoa(dados) {
    const G = await grupo(dados.grupoId);
    if (!G) return false;
    const p = dados.pessoaId ? G.porId[dados.pessoaId] : null;
    if (dados.pessoaId && !p) return false;
    const temApp = !!(p && (p.dados.email || p.dados.temApp)) && !(p && p.dados.souEu);
    GP = { G, p, temApp, alterado: false };
    $('gp-titulo').textContent = p ? (p.dados.souEu ? 'Você no grupo' : p.dados.nome) : 'Adicionar pessoa';
    $('gp-sub').textContent = G.g.dados.nome;
    let situacao = '';
    if (p && !p.dados.souEu && p.dados.temApp) situacao = '<div class="g-ok">✓ Ela tem o app: vê o grupo e lança despesas no celular dela.</div>';
    else if (p && p.dados.emailSemConta) situacao = aviso('Ainda não existe conta com esse e-mail. Quando ela criar a conta com ele, o grupo aparece para ela.');
    $('gp-conteudo').innerHTML =
      '<label for="gp-nome">Nome <small class="opcional">(obrigatório)</small></label><input id="gp-nome" autocapitalize="words" autocomplete="off" maxlength="60" placeholder="Ex.: Lucas">' +
      (p && p.dados.souEu ? '' :
        '<label>Ela tem o app Controle de Gastos?</label><div class="g-seg dois" id="gp-app">' +
        '<button type="button" data-app="nao">Não</button><button type="button" data-app="sim">Sim</button></div>' +
        '<div id="gp-email-caixa"><label for="gp-email">E-mail do cadastro dela</label>' +
        '<input id="gp-email" type="email" inputmode="email" autocomplete="off" autocapitalize="off" placeholder="nome@exemplo.com">' +
        '<p class="g-dica">Com o e-mail, ela passa a ver o grupo e lançar despesas no celular dela.</p></div>' + situacao +
        '<label class="marcar g-crianca"><input type="checkbox" id="gp-crianca"> <b>Criança até 6 anos</b></label>' +
        '<p class="g-dica recuo">Entra no grupo como qualquer pessoa, mas nas despesas já vem <b>desmarcada</b> (por padrão não gasta nada). Se em alguma despesa ela tiver que pagar, é só marcar.</p>') +
      '<p class="erro" id="gp-erro"></p>' +
      `<div class="g-salvar"><button class="botao" type="button" id="gp-cancelar">Cancelar</button><button class="botao primario" type="button" id="gp-salvar">${p ? 'Salvar' : 'Adicionar'}</button></div>` +
      (p && !p.dados.souEu ? '<button class="botao perigo largo" type="button" id="gp-excluir">Tirar do grupo</button>' : '');
    $('gp-nome').value = p ? p.dados.nome : '';
    if ($('gp-email')) $('gp-email').value = p ? p.dados.email || '' : '';
    if ($('gp-crianca')) $('gp-crianca').checked = !!(p && p.dados.crianca);
    desenharPessoa();
    setTimeout(() => { if (!p && $('gp-nome')) $('gp-nome').focus(); }, 80);
    return true;
  }
  function desenharPessoa() {
    if (!$('gp-app')) return;
    $('gp-app').querySelectorAll('button').forEach((b) => { b.classList.toggle('on', (b.dataset.app === 'sim') === GP.temApp); });
    $('gp-email-caixa').classList.toggle('oculto', !GP.temApp);
  }
  function aoClicarPessoa(e) {
    const b = e.target.closest('button');
    if (!b || !GP) return;
    if (b.dataset.app) { GP.temApp = b.dataset.app === 'sim'; GP.alterado = true; desenharPessoa(); if (GP.temApp) setTimeout(() => $('gp-email').focus(), 50); return; }
    if (b.id === 'gp-salvar') salvarPessoa();
    if (b.id === 'gp-cancelar') voltar();
    if (b.id === 'gp-excluir') excluirPessoa();
  }
  async function salvarPessoa() {
    const erro = (m) => { $('gp-erro').textContent = m; };
    const { G, p } = GP;
    const nome = $('gp-nome').value.trim().slice(0, 60);
    if (!nome) return erro('Digite o nome.');
    const igual = G.pessoas.find(x => x.id !== (p && p.id) && x.dados.nome.trim().toLowerCase() === nome.toLowerCase());
    if (igual) return erro('Já existe uma pessoa com esse nome no grupo. Use outro (ex.: com o sobrenome).');
    let email = '';
    if (!(p && p.dados.souEu) && GP.temApp) {
      const digitado = $('gp-email').value.trim();
      email = App().normalizarEmail(digitado);
      if (!email) return erro(digitado ? 'E-mail inválido.' : 'Digite o e-mail do cadastro dela (ou marque "Não").');
      if (G.pessoas.some(x => x.id !== (p && p.id) && x.dados.email === email)) return erro('Esse e-mail já está em outra pessoa do grupo.');
    }
    const dados = p ? Object.assign({}, p.dados) : {};
    dados.nome = nome;
    if (!(p && p.dados.souEu)) {
      if (!p || dados.email !== email) { dados.temApp = false; dados.emailSemConta = false; }
      dados.email = email;
      dados.crianca = $('gp-crianca').checked;
    }
    await alterar({ id: p ? p.id : novoId('p'), tipo: 'pessoa', grupoId: G.g.id, dados });
    GP.alterado = false;
    toast(p ? 'Pessoa salva.' : `${primeiroNome(nome)} entrou no grupo.`);
    voltar();
  }
  async function excluirPessoa() {
    const { G, p } = GP;
    if (participa(G, p.id)) {
      await App().escolher(`${primeiroNome(p.dados.nome)} está em despesas ou pagamentos do grupo. Tire ${primeiroNome(p.dados.nome)} dessas despesas antes (ou exclua as despesas).`, [{ texto: 'Entendi', valor: null, classe: 'primario' }]);
      return;
    }
    if (!(await App().confirmar(`Tirar ${p.dados.nome} do grupo?`, 'Tirar do grupo', 'Cancelar'))) return;
    await excluir([p.id]);
    GP.alterado = false;
    toast('Pessoa removida do grupo.');
    voltar();
  }

  // ------------------------------------------------------------------
  //  Relatório do grupo (só para ver no app)
  // ------------------------------------------------------------------
  async function renderRelatorio(grupoId) {
    const G = await grupo(grupoId);
    if (!G) return false;
    const C = calcular(G);
    $('gl-sub').textContent = G.g.dados.nome;
    const partes = G.pessoas.map(p => C.por[p.id].parte);
    const todosIguais = G.pessoas.length > 1 && partes.every(v => v === partes[0]) && partes[0] > 0;
    let html = '<div class="g-secao">Despesas</div><div class="g-tabela">' +
      (G.despesas.length ? G.despesas.filter(d => !d.dados.aPagar).map(d => `<div><span>${icone(d)} ${esc(d.dados.descricao || 'Despesa')} <small>(${esc(nomeDe(G, d.dados.pagoPor, { curto: true }).replace(' (você)', ''))} · ${esc(dataCurta(d.dados.data))})</small></span><b>${brl(d.dados.valor)}</b></div>`).join('')
        : '<div><span class="cinza">Nenhuma despesa ainda.</span></div>') +
      `<div class="total"><span><b>Total</b>${todosIguais ? ' · ' + brl(c2v(partes[0])) + ' por pessoa' : ''}</span><b>${brl(c2v(C.total))}</b></div></div>`;
    // V13: o que ninguém pagou ainda (fora da conta)
    if (C.aPagar.length) {
      html += '<div class="g-secao">⏳ A pagar (fora da conta)</div><div class="g-tabela">' +
        C.aPagar.map(d => `<div><span>${icone(d)} ${esc(d.dados.descricao || 'Despesa')} <small>(${esc(dataCurta(d.dados.data))})</small></span><b>${brl(d.dados.valor)}</b></div>`).join('') + '</div>';
    }
    html += '<div class="g-secao">Cada um</div><div class="g-tabela pequena">' + G.pessoas.map((p) => {
      const c = C.por[p.id];
      const s = c.saldo > 0 ? `<b class="verde">recebe ${brl(c2v(c.saldo))}</b>` : c.saldo < 0 ? `<b class="vermelho">deve ${brl(c2v(-c.saldo))}</b>` : '<b class="cinza">quite</b>';
      const extra = (c.pagos ? ` · acertou ${brl(c2v(c.pagos))}` : '') + (c.recebidos ? ` · recebeu ${brl(c2v(c.recebidos))}` : '');
      return `<div><span class="nome">${esc(p.dados.nome)}</span><span class="dir"><small>pagou ${brl(c2v(c.pagou))} · parte ${brl(c2v(c.parte))}${extra}</small>${s}</span></div>`;
    }).join('') + '</div>';
    // quem paga quem: os já pagos (✅) e os que faltam (iguais para a mesma pessoa ficam juntos)
    const linhas = G.pagamentos.map(pg => `<div><span>✅ ${esc(nomeDe(G, pg.dados.de, { curto: true }).replace(' (você)', ''))} → ${esc(nomeDe(G, pg.dados.para, { curto: true }).replace(' (você)', ''))}</span><b>${brl(pg.dados.valor)}</b></div>`);
    const juntos = [];
    C.transf.forEach((t) => {
      const j = juntos.find(x => x.para === t.para && x.v === t.v);
      if (j) j.de.push(t.de); else juntos.push({ para: t.para, v: t.v, de: [t.de] });
    });
    juntos.forEach((j) => {
      const nomes = j.de.map(id => nomeDe(G, id, { curto: true }).replace(' (você)', ''));
      const quem = nomes.length > 1 ? nomes.slice(0, -1).join(', ') + ' e ' + nomes[nomes.length - 1] : nomes[0];
      linhas.push(`<div><span>${esc(quem)} → ${esc(nomeDe(G, j.para, { curto: true }).replace(' (você)', ''))}</span><b class="sem-quebra">${brl(c2v(j.v))}${nomes.length > 1 ? ' cada' : ''}</b></div>`);
    });
    html += '<div class="g-secao">Quem paga quem</div><div class="g-tabela">' + (linhas.length ? linhas.join('') : '<div><span class="cinza">Ninguém deve nada.</span></div>') + '</div>' +
      '<p class="g-dica">✅ = já pago (marcado em "Acertar"). Os outros são os pagamentos que faltam para acertar tudo.</p>';
    // v19: exportar o relatório da viagem (Excel ou PDF), no modelo do grupo
    html = '<button type="button" class="g-exportar" id="gl-exportar"><span class="ic" aria-hidden="true">📥</span><span class="tx"><b>Exportar o relatório da viagem</b>' +
      '<small>Excel ou PDF, com as despesas, cada pessoa e os acertos</small></span><span class="sig" aria-hidden="true"><span style="background:#1e7145">XLSX</span><span style="background:#c62828">PDF</span></span></button>' + html;
    $('gl-conteudo').innerHTML = html;
    $('gl-exportar').onclick = () => RelLanc.abrir({ grupoId });
    return true;
  }

  // ------------------------------------------------------------------
  //  Tela inicial e Lançamentos
  // ------------------------------------------------------------------
  /** O que saiu do bolso da pessoa: as despesas que ela pagou (valor cheio) e os pagamentos do acerto que ela fez. */
  async function paraInicio() {
    const itens = [];
    for (const G of await grupos()) {
      if (!G.eu) continue;
      const quando = (d) => {
        const [a, m, dd] = String(d || '').split('-').map(Number);
        return a ? new Date(a, m - 1, dd, 12).getTime() : Date.now();
      };
      const tag = `<span class="g-grupo-tag">👥 ${esc(G.g.dados.nome)}</span>`;
      G.despesas.filter(d => d.dados.pagoPor === G.eu.id).forEach((d) => {
        const minha = (d.dados.partes || []).filter(x => x.p === G.eu.id).reduce((s, x) => s + v2c(x.v), 0);
        const receber = v2c(d.dados.valor) - minha;
        const meta = [d.dados.categoria, d.dados.formaPagamento].filter(Boolean).map(esc).join(' · ');
        itens.push({
          quando: quando(d.dados.data), valor: Number(d.dados.valor), comHora: false,
          resumo: `${icone(d)} ${d.dados.descricao || 'Despesa'} · ${G.g.dados.nome}`,
          html: `<div class="cartao g-cartao" data-gdesp="${esc(d.id)}" data-grupo="${esc(G.g.id)}" role="button"><div><div class="desc">${icone(d)} ${esc(d.dados.descricao || 'Despesa')}</div>` +
            (meta ? `<div class="meta">${meta}</div>` : '') +
            `<div class="meta">Sua parte: ${brl(c2v(minha))} · a receber: ${brl(c2v(receber))}</div>${tag}</div>` +
            `<div class="direita"><span class="valor">${brl(d.dados.valor)}</span></div></div>`
        });
      });
      G.pagamentos.filter(pg => pg.dados.de === G.eu.id).forEach((pg) => {
        itens.push({
          quando: quando(pg.dados.data), valor: Number(pg.dados.valor), comHora: false,
          resumo: `🤝 Acerto · ${G.g.dados.nome}`,
          html: `<div class="cartao g-cartao" data-gpag="${esc(pg.id)}" data-grupo="${esc(G.g.id)}" role="button"><div><div class="desc">🤝 Acerto · ${esc(G.g.dados.nome)}</div>` +
            `<div class="meta">Pago para ${esc(nomeDe(G, pg.dados.para, { curto: true }))}</div>${tag}</div>` +
            `<div class="direita"><span class="valor">${brl(pg.dados.valor)}</span></div></div>`
        });
      });
    }
    return itens;
  }
  /**
   * v19: para o relatório da tela Lançamentos. itens: o que saiu do bolso da pessoa (como no extrato);
   * com grupoId (o "Exportar" do relatório do grupo): todas as despesas daquele grupo, pelo valor cheio.
   * grupos: cada grupo com as pessoas (pagou, parte, acertos, saldo), as despesas e os acertos.
   */
  async function paraRelatorio(grupoId) {
    const itens = [];
    const lista = [];
    const quando = (d) => { const [a, m, dd] = String(d || '').split('-').map(Number); return a ? new Date(a, m - 1, dd, 12).getTime() : Date.now(); };
    const hoje = App().chaveDia(Date.now());
    for (const G of await grupos()) {
      if (grupoId && G.g.id !== grupoId) continue;
      if (!grupoId && !G.eu) continue;
      const nome = G.g.dados.nome;
      const quem = (id) => nomeDe(G, id, { curto: true }).replace(' (você)', '');
      const desp = G.despesas.filter(d => !d.dados.aPagar);
      desp.forEach((d) => {
        if (!grupoId && d.dados.pagoPor !== G.eu.id) return;
        itens.push({ id: d.id, quando: quando(d.dados.data), data: d.dados.data || hoje, hora: '', descricao: d.dados.descricao || 'Despesa', estabelecimento: '', categoria: d.dados.categoria || '',
          meio: d.dados.formaPagamento || '', cartao: '', titular: '', valor: Number(d.dados.valor) || 0, quem: quem(d.dados.pagoPor), grupo: nome });
      });
      G.pagamentos.forEach((pg) => {
        if (!grupoId && pg.dados.de !== G.eu.id) return;
        if (grupoId) return; // no relatório do grupo, o acerto não é gasto (fica na lista dos acertos)
        itens.push({ id: pg.id, quando: quando(pg.dados.data), data: pg.dados.data || hoje, hora: '', descricao: 'Acerto · pago para ' + quem(pg.dados.para), estabelecimento: '', categoria: 'Acerto',
          meio: 'PIX', cartao: '', titular: '', valor: Number(pg.dados.valor) || 0, quem: quem(pg.dados.de), grupo: nome });
      });
      const C = calcular(G);
      lista.push({
        nome,
        pessoas: G.pessoas.map((p) => { const c = C.por[p.id]; return { nome: p.dados.nome, pagou: c2v(c.pagou), parte: c2v(c.parte), pagos: c2v(c.pagos), recebidos: c2v(c.recebidos), saldo: c2v(c.saldo) }; }),
        despesas: desp.map(d => ({ data: d.dados.data || hoje, descricao: d.dados.descricao || 'Despesa', categoria: d.dados.categoria || '', pagoPor: quem(d.dados.pagoPor), valor: Number(d.dados.valor) || 0 }))
          .sort((a, b) => a.data.localeCompare(b.data)),
        acertos: G.pagamentos.map(pg => ({ data: pg.dados.data || hoje, de: quem(pg.dados.de), para: quem(pg.dados.para), valor: Number(pg.dados.valor) || 0 }))
          .sort((a, b) => a.data.localeCompare(b.data))
      });
    }
    return { itens, grupos: lista };
  }
  /** O que você tem a receber e o que você deve em todos os grupos (para a tela inicial e a Lançamentos).
   *  v17: os mesmos números de dentro do grupo ("Você tem a receber" e "Você deve"), não mais a conta líquida. */
  async function saldos() {
    const r = { receber: 0, dever: 0, nomesReceber: [], nomesDever: [], lista: await grupos() };
    r.lista.forEach((G) => {
      if (!G.eu) return;
      const { receber, dever } = minhasContas(G, calcular(G));
      if (receber > 0) { r.receber += receber; r.nomesReceber.push(G.g.dados.nome); }
      if (dever > 0) { r.dever += dever; r.nomesDever.push(G.g.dados.nome); }
    });
    return r;
  }
  async function resumoInicio() {
    const S = await saldos();
    const n = S.lista.length;
    if (!n) return 'Divida as despesas de uma viagem ou de um grupo';
    const partes = [];
    if (S.receber) partes.push(`<b class="verde">a receber ${brl(c2v(S.receber))}</b>`);
    if (S.dever) partes.push(`<b class="vermelho">você deve ${brl(c2v(S.dever))}</b>`);
    if (!partes.length) partes.push(S.lista.some(G => G.despesas.length) ? 'tudo acertado' : 'nenhuma despesa ainda');
    if (n === 1) {
      const G = S.lista[0];
      return `${esc(G.g.dados.nome)} · ${plural(G.pessoas.length, '1 pessoa', '# pessoas')} · ${partes.join(' · ')}`;
    }
    return `${plural(n, '1 grupo', '# grupos')} · ${partes.join(' · ')}`;
  }
  /** Cartão "A receber dos grupos" (ou "A pagar nos grupos") da tela Lançamentos. */
  async function cartaoLancamentos() {
    const S = await saldos();
    let html = '';
    if (S.receber) html += `<button type="button" class="g-receber" data-acao="abrir-grupos"><span>A receber dos grupos<small>${esc(S.nomesReceber.join(', '))}</small></span><b>${brl(c2v(S.receber))}</b></button>`;
    if (S.dever) html += `<button type="button" class="g-receber deve" data-acao="abrir-grupos"><span>A pagar nos grupos<small>${esc(S.nomesDever.join(', '))}</small></span><b>${brl(c2v(S.dever))}</b></button>`;
    return html;
  }
  async function abrirLista() { await ir('grupos', {}); }
  async function abrirDoLancamento(el) {
    const grupoId = el.dataset.grupo;
    if (el.dataset.gdesp) { App().abrirVer({ tipo: 'gdesp', id: el.dataset.gdesp, grupoId }); return; } // V10: ver antes de editar
    abas[grupoId] = 'acertar';
    ir('grupo', { grupoId });
  }
  async function abrirSaldos() {
    const S = await saldos();
    const com = S.lista.filter((G) => { if (!G.eu) return false; const m = minhasContas(G, calcular(G)); return m.receber > 0 || m.dever > 0; });
    if (com.length === 1) { abas[com[0].g.id] = 'acertar'; ir('grupo', { grupoId: com[0].g.id }); return; }
    ir('grupos', {});
  }

  // ------------------------------------------------------------------
  //  V10: ver a despesa do grupo antes de editar (o lápis ✏️ abre o formulário)
  // ------------------------------------------------------------------
  /** V13: "✓ Foi pago": escolhe quem pagou e a despesa vira normal (entra nos saldos). */
  async function foiPago(id) {
    const st = await ler();
    const o = st.objetos[id];
    const G = o && montarGrupo(st, o.grupoId);
    if (!G || !o.dados.aPagar) return;
    const quem = await App().escolher(`Quem pagou? ${o.dados.descricao || 'Despesa'} · ${brl(o.dados.valor)}`,
      G.pessoas.map(p => ({ texto: nomeDe(G, p.id), valor: p.id })).concat([{ texto: 'Cancelar', valor: null }]));
    if (!quem) return;
    await alterar({ id: o.id, tipo: 'despesa', grupoId: o.grupoId, dados: Object.assign({}, o.dados, { aPagar: false, pagoPor: quem }) });
    toast(G.eu && quem === G.eu.id ? 'Pronto: ela entra no Acertar e nos seus lançamentos.' : 'Pronto: ela entra no Acertar.');
    await App().abrirVer({ tipo: 'gdesp', id: o.id, grupoId: o.grupoId }, false);
  }
  /** V13: o menu de segurar a despesa do grupo. */
  async function paraSegurar(id) {
    const st = await ler();
    const o = st.objetos[id];
    if (!o || o.excluido || o.tipo !== 'despesa') return null;
    const grupoId = o.grupoId;
    return {
      pode: true,
      ver: () => App().abrirVer({ tipo: 'gdesp', id, grupoId }),
      editar: () => ir('grupo-despesa', { grupoId, despesaId: id }),
      pergunta: `Excluir a despesa “${o.dados.descricao || 'Despesa'}” (${brl(o.dados.valor)})? Ela sai do grupo para todas as pessoas.`,
      excluir: async () => { await excluir([id]); toast('Despesa excluída.'); }
    };
  }
  async function htmlVer(id) {
    const G = (await grupos()).find(x => x.despesas.some(d => d.id === id));
    if (!G) return null;
    const d = G.despesas.find(x => x.id === id);
    const L = App().linhaVer;
    const partes = d.dados.partes || [];
    const porPessoa = {};
    partes.forEach((x) => { porPessoa[x.p] = x; });
    const linhas = G.pessoas.map((p) => {
      const x = porPessoa[p.id];
      const marca = x && x.t === 'meia' ? ' <span class="g-tag t-meia">meia</span>' : x && x.t === 'fixo' && d.dados.modo === 'individual' ? ' <span class="g-tag t-nome">outro</span>'
        : x && x.t === 'nada' ? ' <span class="g-tag t-naopaga">não paga</span>' : '';
      const crianca = p.dados.crianca ? ' <span class="g-tag t-nome">criança</span>' : '';
      return `<div class="ver-pes${x ? '' : ' fora'}">${avatar(G, p)}<span class="n">${esc(nomeDe(G, p.id))}${marca}${x ? '' : crianca}</span>` +
        `<span class="v">${x ? brl(x.v) : 'não participou'}</span></div>`;
    }).join('');
    const soma = partes.reduce((s2, x) => s2 + v2c(x.v), 0);
    const fecha = soma === v2c(d.dados.valor);
    const corpo = '<div class="g-conteudo ver-grupo">' +
      `<div class="ver-cab"><div><div class="t">${icone(d)} ${esc(d.dados.descricao || 'Despesa')}</div>` +
      (d.dados.aPagar ? `<div class="s">Ninguém pagou ainda · ${esc(dataCurta(d.dados.data))}</div><div class="ver-apagar"><span class="selo apagar">⏳ A pagar</span></div></div>` +
        `<div class="v">${brl(d.dados.valor)}</div></div>` +
        '<div class="foi-pago-caixa"><p>Ainda não entra no Acertar (nem no que cada um deve ou tem a receber). Quando alguém pagar, toque aqui e escolha quem pagou.</p>' +
        '<button class="botao primario" type="button" id="ver-foi-pago">✓ Foi pago</button></div>'
        : `<div class="s">Pago por ${esc(nomeDe(G, d.dados.pagoPor))} · ${esc(dataCurta(d.dados.data))}</div></div><div class="v">${brl(d.dados.valor)}</div></div>`) +
      '<div class="ver-caixa">' + L('Categoria', d.dados.categoria) + L('Forma de pagamento', d.dados.formaPagamento) +
      L('Como foi dividido', d.dados.modo === 'individual' ? 'Valor individual' : 'Igual') + L('Lançada por', primeiroNome(d.dados.lancadoPor) || '') + '</div>' +
      `<div class="ver-secao">Quem participou</div><div class="ver-caixa">${linhas}</div>` +
      `<div class="ver-caixa ver-soma"><div class="ver-item total"><div><b>Soma</b></div><b>${brl(c2v(soma))}${fecha ? ' ✓' : ''}</b></div></div>` +
      App().rodapeVer(true) + '</div>';
    return { titulo: 'Despesa do grupo', sub: G.g.dados.nome, corpo, podeEditar: true, editar: () => ir('grupo-despesa', { grupoId: G.g.id, despesaId: id }) };
  }

  // ------------------------------------------------------------------
  //  Botões
  // ------------------------------------------------------------------
  function ligar() {
    $('gr-voltar').onclick = voltar;
    $('gr-criar').onclick = criarGrupo;
    $('gr-lista').addEventListener('click', (e) => {
      const c = e.target.closest('[data-grupo]');
      if (c) ir('grupo', { grupoId: c.dataset.grupo });
    });
    $('gx-voltar').onclick = voltar;
    $('gx-config').onclick = opcoesGrupo;
    $('gx-abas').addEventListener('click', (e) => {
      const b = e.target.closest('[data-aba]');
      if (!b) return;
      const id = dadosAtuais().grupoId;
      abas[id] = b.dataset.aba;
      renderGrupo(id);
    });
    $('tela-grupo').addEventListener('click', (e) => {
      const el = e.target.closest('[data-acao],[data-despesa],[data-pessoa],[data-pagamento],[data-gsaldo],[data-acdesp],[data-cobrar]');
      if (!el) return;
      const grupoId = dadosAtuais().grupoId;
      if (el.dataset.acdesp) { ir('grupo-acerto', { grupoId, despesaId: el.dataset.acdesp }); return; } // V16
      if (el.dataset.cobrar) { cobrar(el.dataset.cobrar); return; } // V16 (aba desligada)
      if (el.dataset.gsaldo) { grupo(grupoId).then((G) => { if (G) folhaPessoa(G, el.dataset.gsaldo); }); return; } // V15
      if (el.dataset.despesa) { App().abrirVer({ tipo: 'gdesp', id: el.dataset.despesa, grupoId }); return; } // V10
      if (el.dataset.pessoa) { ir('grupo-pessoa', { grupoId, pessoaId: el.dataset.pessoa }); return; }
      if (el.dataset.pagamento) { desfazerPagamento(el.dataset.pagamento); return; }
      const acao = el.dataset.acao;
      if (acao === 'nova-despesa') {
        grupo(grupoId).then((G) => {
          if (G && G.pessoas.length < 2) { toast('Primeiro adicione as pessoas do grupo (aba Pessoas).', 4000); abas[grupoId] = 'pessoas'; renderGrupo(grupoId); return; }
          ir('grupo-despesa', { grupoId });
        });
      }
      if (acao === 'nova-pessoa') ir('grupo-pessoa', { grupoId });
      if (acao === 'relatorio') ir('grupo-relatorio', { grupoId });
      if (acao === 'quem-falta') quemFalta();
      if (acao === 'a-receber' || acao === 'a-pagar') grupo(grupoId).then((G) => { if (G && G.eu) folhaMinhas(G, acao === 'a-receber' ? 'receber' : 'dever'); }); // V16
      if (acao === 'marcar-pago') marcarPago(Number(el.dataset.i));
    });
    $('gd-voltar').onclick = voltar;
    $('gd-conteudo').addEventListener('click', aoClicarDespesa);
    $('gd-conteudo').addEventListener('input', (e) => {
      if (!GD) return;
      if (e.target.id === 'gd-outro') return;
      GD.alterado = true;
      if (e.target.id === 'gd-valor') desenharDespesa();
      $('gd-erro').textContent = '';
    });
    $('gd-conteudo').addEventListener('change', () => { if (GD) GD.alterado = true; });
    $('gp-voltar').onclick = voltar;
    $('gp-conteudo').addEventListener('click', aoClicarPessoa);
    $('gp-conteudo').addEventListener('input', () => { if (GP) { GP.alterado = true; $('gp-erro').textContent = ''; } });
    $('gp-conteudo').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT' && e.target.type !== 'checkbox') { e.preventDefault(); salvarPessoa(); } });
    $('gl-voltar').onclick = voltar;
    // V16: a despesa no Acertar
    $('ga-voltar').onclick = voltar;
    $('ga-conteudo').addEventListener('click', (e) => {
      const t = e.target.closest('[data-actg]');
      if (t) { alternarPago(t.dataset.actg, false); return; }
      if (e.target.closest('[data-acao="todos-pagos"]')) alternarPago('', true);
    });
  }
  ligar();

  return {
    ehTela, mostrar, podeSair, aoSincronizar, ir, abrirLista, abrirDoLancamento, abrirSaldos, abaAtual,
    paraInicio, paraRelatorio, resumoInicio, cartaoLancamentos, sincronizar, prepararEnvio, aplicarResposta, pendentes, htmlVer, foiPago, paraSegurar, mostrarSaidas, // V13; v25: mostrarSaidas
    // usados nos testes
    _dividir: dividir, _calcular: calcular, _transferencias: transferencias, _minhasContas: minhasContas, _alterar: alterar // v17: teste da fila de gravação
  };
})();
