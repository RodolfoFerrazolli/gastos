// =====================================================================
//  v20: CALENDÁRIO da tela Lançamentos ("Lista | Calendário")
//  - o mês: cada dia com o total gasto (azul mais forte = dia mais caro), hoje marcado;
//  - em cima: total do mês, média por dia e o dia mais caro;
//  - trocar de mês pelas setas ou arrastando para o lado; "📆 Ano" mostra os 12 meses;
//  - tocar num dia: os lançamentos dele embaixo (v25: o "+" de baixo lança no dia escolhido);
//  - marcas: bolinha laranja (para revisar) e ⛽ (abastecimento); as contas fixas aparecem tracejadas;
//  - v21: tudo o que está na Lista (lançamentos, gastos dos veículos e dos grupos), com ou sem filtro.
// =====================================================================
const Calendario = (() => {
  const App = () => window.App;
  const esc = (s) => App().esc(s);
  const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  const MES_CURTO = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  const SEMANA = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
  const hoje0 = () => { const h = new Date(); return new Date(h.getFullYear(), h.getMonth(), h.getDate()); };
  const S = { ano: null, mes: null, sel: null, modo: 'mes', anoVista: null, ctx: null, el: null, animar: '', ligado: false };

  function curto(v) {
    if (v >= 999.5e6) return (v / 1e9).toFixed(1).replace('.', ',').replace(',0', '') + ' bi'; // v25
    if (v >= 1000000) return (v / 1000000).toFixed(1).replace('.', ',') + ' mi';
    if (v >= 9950) return Math.round(v / 1000) + ' mil'; // v22: "12 mil" (o "12,3 mil" não cabia no quadradinho do dia)
    if (v >= 1000) return (v / 1000).toFixed(1).replace('.', ',').replace(',0', '') + ' mil';
    return String(Math.round(v));
  }
  // v25: o valor do dia com um "R$" pequeno colado (R$87, R$2,4 mil, R$125 mil, R$1 mi, R$1,2 bi)
  function curtoDia(v) {
    const un = (x, d, nome) => { const q = x / d; return (q < 9.95 ? q.toFixed(1).replace('.', ',').replace(',0', '') : String(Math.round(q))) + ' ' + nome; };
    let t;
    if (v >= 999.5e6) t = un(v, 1e9, 'bi');
    else if (v >= 999500) t = un(v, 1e6, 'mi');
    else if (v >= 999.5) t = un(v, 1e3, 'mil');
    else t = String(Math.round(v));
    return '<small class="rs">R$</small>' + t;
  }
  // v25: se o valor não couber no quadradinho, a letra diminui só naquele dia
  function caber(el) {
    el.querySelectorAll('.cal-d .v').forEach((v) => {
      v.style.fontSize = '';
      let f = parseFloat(getComputedStyle(v).fontSize) || 13;
      while (v.scrollWidth > v.clientWidth + 0.5 && f > 7.5) { f -= 0.5; v.style.fontSize = f + 'px'; }
    });
  }
  const brl = (v) => App().brl(Math.round(v * 100) / 100);
  const doisDig = (n) => String(n).padStart(2, '0');
  function precisaRevisar(l) { return l.status === 'revisar' || l.status === 'erro_ia'; }

  function irPara(ano, mes, sel) { S.ano = ano; S.mes = mes; S.sel = sel || null; }
  function garantirMes() {
    if (S.ano == null) { const h = hoje0(); irPara(h.getFullYear(), h.getMonth(), h.getDate()); }
  }
  function mudarMes(d) {
    const x = new Date(S.ano, S.mes + d, 1);
    const h = hoje0();
    irPara(x.getFullYear(), x.getMonth(), x.getFullYear() === h.getFullYear() && x.getMonth() === h.getMonth() ? h.getDate() : null);
    S.animar = d > 0 ? 'vem-dir' : 'vem-esq';
    redesenhar();
  }

  /**
   * ctx: { itens (os do extrato, já filtrados: { quando, valor, l | html, fonte, tipo, status }), todos (todos os lançamentos), porLanc,
   *        cartao(l, anexos), tocarCartao(evento), semLancamentos (o filtro tirou os lançamentos: sem contas fixas), buscando, nRevisar,
   *        revisar(lista), lancarDia(ms), aoMudar() }
   */
  async function desenhar(el, ctx) {
    S.el = el;
    S.ctx = ctx;
    garantirMes();
    if (!S.ligado) ligar(el);
    await redesenhar();
  }
  async function redesenhar() {
    const el = S.el;
    if (!el || !S.ctx) return;
    const html = S.modo === 'ano' ? htmlAno() : await htmlMes();
    el.innerHTML = html;
    el.classList.toggle('ano', S.modo === 'ano');
    if (S.modo !== 'ano') caber(el);
    if (S.animar) {
      const g = el.querySelector('.cm-grade, .ano-g');
      if (g) { g.classList.add(S.animar); }
      S.animar = '';
    }
  }

  function porDia(itens, ano, mes) {
    const m = {};
    itens.forEach((x) => {
      const d = new Date(x.quando || 0);
      if (d.getFullYear() === ano && d.getMonth() === mes) (m[d.getDate()] = m[d.getDate()] || []).push(x);
    });
    return m;
  }
  const soma = (ls) => (ls || []).reduce((s, x) => s + (x.valor != null ? Number(x.valor) : 0), 0);
  const revisarItem = (x) => (x.l ? precisaRevisar(x.l) : x.status === 'revisar');
  const combustivel = (x) => (x.l ? x.l.categoria === 'Combustível' : x.tipo === 'abastecimento');

  async function htmlMes() {
    const { itens, todos } = S.ctx;
    const ano = S.ano;
    const mes = S.mes;
    const nd = new Date(ano, mes + 1, 0).getDate();
    const ini = new Date(ano, mes, 1).getDay();
    const h = hoje0();
    const dias = porDia(itens, ano, mes);
    const tot = Array.from({ length: nd }, (_, i) => soma(dias[i + 1]));
    const max = Math.max(1, ...tot);
    const totMes = tot.reduce((a, b) => a + b, 0);
    const ehMesAtual = ano === h.getFullYear() && mes === h.getMonth();
    const passou = new Date(ano, mes, 1) < new Date(h.getFullYear(), h.getMonth(), 1);
    const nDiasMedia = ehMesAtual ? h.getDate() : nd;
    let maior = -1;
    tot.forEach((v, i) => { if (v > 0 && (maior < 0 || v > tot[maior])) maior = i; });
    const comGasto = tot.filter(v => v > 0).length;
    // contas fixas previstas (não aparecem durante uma busca)
    let prev = {};
    if (!S.ctx.buscando && !S.ctx.semLancamentos && typeof ContasFixas !== 'undefined') {
      const ids = new Set((todos || []).map(l => l.id));
      (await ContasFixas.previstos(ano, mes, ids)).forEach((p) => { (prev[p.dia] = prev[p.dia] || []).push(p.cf); });
    }
    S.prev = prev;
    let o = '';
    // v21: os lançamentos e os abastecimentos para revisar (os mesmos da lista "Para revisar")
    const nRev = S.ctx.nRevisar != null ? S.ctx.nRevisar : (todos || []).filter(precisaRevisar).length;
    if (nRev) {
      o += `<div class="cal-rev"><span class="pt"></span><span>${nRev > 1 ? `<b>${nRev} lançamentos</b> para revisar` : '<b>1 lançamento</b> para revisar'}</span>` +
        '<button type="button" class="ver" data-cal="revisar">Revisar</button></div>';
    }
    o += '<div class="cal-cab"><button type="button" class="seta" data-cal="ant" aria-label="Mês anterior">‹</button>' +
      `<span class="mes"><b>${MESES[mes]} ${ano}</b><small>${comGasto ? (comGasto === 1 ? '1 dia com gastos' : comGasto + ' dias com gastos') : 'nenhum gasto'}</small></span>` +
      '<button type="button" class="cal-ano" data-cal="ano">📆 Ano</button>' +
      '<button type="button" class="seta" data-cal="prox" aria-label="Próximo mês">›</button></div>';
    o += `<div class="cal-res"><div><small>Total do mês</small><b>${brl(totMes)}</b></div>` +
      `<div><small>Média por dia</small><b>${totMes && (passou || ehMesAtual) ? brl(totMes / nDiasMedia) : '—'}</b></div>` +
      `<div><small>Dia mais caro</small><b>${maior >= 0 ? doisDig(maior + 1) + '/' + doisDig(mes + 1) : '—'}</b>${maior >= 0 ? ` <small class="ib">${curto(tot[maior])}</small>` : ''}</div></div>`;
    o += '<div class="cm-grade"><div class="cal-g cm-sem">' + ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map(x => `<span>${x}</span>`).join('') + '</div><div class="cal-g">';
    for (let i = 0; i < ini; i++) o += '<span class="cal-d vz"></span>';
    for (let d = 1; d <= nd; d++) {
      const v = tot[d - 1];
      const dt = new Date(ano, mes, d);
      const ls = dias[d] || [];
      const nivel = !v ? '' : v < max * 0.2 ? ' h1' : v < max * 0.45 ? ' h2' : v < max * 0.75 ? ' h3' : ' h4';
      const rev = ls.some(revisarItem);
      const comb = ls.some(combustivel);
      const pv = prev[d];
      const cls = 'cal-d' + nivel + (dt > h ? ' fut' : '') + (dt.getTime() === h.getTime() ? ' hoje' : '') + (d === S.sel ? ' sel' : '') + (ls.length && !v ? ' sem-valor' : '');
      const marca = rev ? '<i class="rv" title="Para revisar"></i>' : comb ? '<i class="mk">⛽</i>' : pv && v ? '<i class="mk">📌</i>' : '';
      const valor = v ? `<span class="v">${curtoDia(v)}</span>` : ls.length ? '<span class="v">•</span>' : pv ? `<span class="prev">${curto(pv.reduce((s, c) => s + (Number(c.valor) || 0), 0))}</span>` : '';
      const rotulo = `${d} de ${MESES[mes].toLowerCase()}${v ? ', ' + brl(v) : ''}${pv && !v ? ', conta fixa prevista' : ''}`;
      o += `<button type="button" class="${cls}" data-dia="${d}" aria-label="${esc(rotulo)}"><span class="n">${d}</span>${marca}${valor}</button>`;
    }
    o += '</div></div>';
    o += '<div class="cal-leg"><span>menos <i style="background:#e8f1fa"></i><i style="background:#c6dcf1"></i><i style="background:#8fb8e2"></i><i style="background:#4f8ccb"></i> mais</span>' +
      '<span><i class="pt"></i> para revisar</span><span>⛽ combustível</span>' +
      (Object.keys(prev).length ? '<span><i class="pv"></i> conta fixa prevista</span>' : '') + '</div>';
    o += htmlDia(dias, prev);
    return o;
  }

  function htmlDia(dias, prev) {
    const d = S.sel;
    if (!d) return '<div class="cm-dia vazio-sel"><p class="cal-dica">Toque num dia para ver os lançamentos dele.</p></div>';
    const { porLanc, cartao } = S.ctx;
    const dt = new Date(S.ano, S.mes, d);
    const h = hoje0();
    const ehHoje = dt.getTime() === h.getTime();
    const ls = (dias[d] || []).slice().sort((a, b) => (b.quando || 0) - (a.quando || 0));
    const pv = prev[d] || [];
    const t = soma(ls);
    let o = `<div class="cm-dia"><h3><span>${ehHoje ? 'Hoje, ' + SEMANA[dt.getDay()].toLowerCase() : SEMANA[dt.getDay()]} ${doisDig(d)}/${doisDig(S.mes + 1)}` +
      `<small>${ls.length ? (ls.length === 1 ? '1 lançamento' : ls.length + ' lançamentos') : 'nenhum lançamento'}</small></span><span>${ls.length ? brl(t) : ''}</span></h3>`;
    o += `<div class="cal-lista">${ls.map(x => (x.l ? cartao(x.l, porLanc[x.l.id] || []) : x.html)).join('')}</div>`;
    pv.forEach((cf) => {
      o += `<div class="prev-card"><b>📌 Previsto: ${esc(cf.nome)}${cf.valor != null ? ' · ' + brl(Number(cf.valor)) : ''}</b>` +
        `<small>Conta fixa, todo dia ${cf.dia}. Ainda não foi lançada.</small>` +
        `<div class="bts"><button type="button" class="ok" data-cf-lancar="${esc(cf.id)}">✓ Já paguei: lançar</button>` +
        `<button type="button" class="no" data-cf-pular="${esc(cf.id)}">Este mês não</button></div></div>`;
    });
    if (!ls.length && !pv.length) {
      o += `<div class="cal-vazio">${dt <= h ? (S.ctx.buscando ? 'Nada achado neste dia.' : 'Nada lançado neste dia.<br>Esqueceu de lançar algum gasto?') : 'Nada lançado neste dia.'}</div>`;
    }
    o += '</div>';
    return o;
  }

  function htmlAno() {
    const { itens } = S.ctx;
    const ano = S.anoVista;
    const h = hoje0();
    const porDiaAno = {};
    let totAno = 0;
    const totM = Array(12).fill(0);
    itens.forEach((x) => {
      const d = new Date(x.quando || 0);
      if (d.getFullYear() !== ano || x.valor == null) return;
      const k = d.getMonth() + '-' + d.getDate();
      porDiaAno[k] = (porDiaAno[k] || 0) + Number(x.valor);
      totM[d.getMonth()] += Number(x.valor);
      totAno += Number(x.valor);
    });
    const max = Math.max(1, ...Object.values(porDiaAno));
    const mesesMedia = ano === h.getFullYear() ? h.getMonth() + 1 : 12;
    let mm = -1;
    totM.forEach((v, i) => { if (v > 0 && (mm < 0 || v > totM[mm])) mm = i; });
    let o = '<div class="cal-cab"><button type="button" class="seta" data-cal="ant" aria-label="Ano anterior">‹</button>' +
      `<span class="mes"><b>${ano}</b><small>toque num mês para abrir</small></span>` +
      '<button type="button" class="cal-ano" data-cal="mes">📅 Mês</button>' +
      '<button type="button" class="seta" data-cal="prox" aria-label="Próximo ano">›</button></div>';
    o += `<div class="cal-res"><div><small>Total do ano</small><b>${brl(totAno)}</b></div>` +
      `<div><small>Média por mês</small><b>${totAno && ano <= h.getFullYear() ? brl(totAno / mesesMedia) : '—'}</b></div>` +
      `<div><small>Mês mais caro</small><b>${mm >= 0 ? MES_CURTO[mm] : '—'}</b>${mm >= 0 ? ` <small class="ib">${curto(totM[mm])}</small>` : ''}</div></div>`;
    o += '<div class="ano-g">';
    for (let m = 0; m < 12; m++) {
      const nd = new Date(ano, m + 1, 0).getDate();
      const ini = new Date(ano, m, 1).getDay();
      let g = '';
      for (let i = 0; i < ini; i++) g += '<i class="x"></i>';
      for (let d = 1; d <= nd; d++) {
        const v = porDiaAno[m + '-' + d] || 0;
        g += `<i class="${!v ? '' : v < max * 0.15 ? 'h1' : v < max * 0.35 ? 'h2' : v < max * 0.6 ? 'h3' : 'h4'}"></i>`;
      }
      const fut = new Date(ano, m, 1) > h;
      const at = ano === h.getFullYear() && m === h.getMonth();
      o += `<button type="button" class="ano-m${at ? ' at' : ''}${fut ? ' fut' : ''}" data-mes="${m}" aria-label="${MESES[m]} de ${ano}${totM[m] ? ', ' + brl(totM[m]) : ''}">` +
        `<span class="t"><span>${MES_CURTO[m]}</span><small>${totM[m] ? curto(totM[m]) : ''}</small></span><span class="mg">${g}</span></button>`;
    }
    o += '</div>';
    return o;
  }

  const nRev0 = () => (S.ctx && S.ctx.nRevisar != null ? S.ctx.nRevisar : (S.ctx.todos || []).filter(precisaRevisar).length);
  function ligar(el) {
    S.ligado = true;
    el.addEventListener('click', async (e) => {
      const ctx = S.ctx;
      if (!ctx) return;
      if (ctx.tocarCartao && ctx.tocarCartao(e)) return; // v21: lançamento, gasto do veículo ou do grupo (igual à Lista)
      const dia = e.target.closest('[data-dia]');
      if (dia) { S.sel = Number(dia.dataset.dia); await redesenhar(); return; } // v21: só troca o dia (a tela não rola sozinha)
      const mesB = e.target.closest('[data-mes]');
      if (mesB) {
        const m = Number(mesB.dataset.mes);
        const h = hoje0();
        irPara(S.anoVista, m, S.anoVista === h.getFullYear() && m === h.getMonth() ? h.getDate() : null);
        S.modo = 'mes';
        redesenhar();
        return;
      }
      const lan = e.target.closest('[data-cf-lancar]');
      const pul = e.target.closest('[data-cf-pular]');
      if (lan || pul) {
        const id = (lan || pul).dataset[lan ? 'cfLancar' : 'cfPular'];
        const cf = (await ContasFixas.ativas()).find(x => x.id === id);
        if (!cf) return;
        if (lan) { await ContasFixas.lancar(cf, S.ano, S.mes); App().toast(`${cf.nome} lançado.`); }
        else { await ContasFixas.pular(cf, S.ano, S.mes); App().toast(`${cf.nome}: fora deste mês.`); }
        if (ctx.aoMudar) ctx.aoMudar(); else redesenhar();
        return;
      }
      const b = e.target.closest('[data-cal]');
      if (!b) return;
      const a = b.dataset.cal;
      if (a === 'ant' || a === 'prox') {
        const d = a === 'prox' ? 1 : -1;
        if (S.modo === 'ano') { S.anoVista += d; S.animar = d > 0 ? 'vem-dir' : 'vem-esq'; redesenhar(); } else mudarMes(d);
      } else if (a === 'ano') { S.modo = 'ano'; S.anoVista = S.ano; redesenhar(); }
      else if (a === 'mes') { S.modo = 'mes'; redesenhar(); }
      else if (a === 'revisar') ctx.revisar((ctx.todos || []).filter(precisaRevisar), nRev0());
    });
    // arrastar para o lado troca o mês (ou o ano); para cima e para baixo continua rolando a tela
    let t0 = null;
    el.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1 || !e.target.closest('.cm-grade, .ano-g, .cal-cab, .cal-res')) { t0 = null; return; }
      t0 = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() };
    }, { passive: true });
    el.addEventListener('touchend', (e) => {
      if (!t0) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - t0.x;
      const dy = t.clientY - t0.y;
      t0 = null;
      if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.6) return;
      const d = dx < 0 ? 1 : -1;
      if (S.modo === 'ano') { S.anoVista += d; S.animar = d > 0 ? 'vem-dir' : 'vem-esq'; redesenhar(); } else mudarMes(d);
    }, { passive: true });
  }

  /** O mês aberto (testes e "voltar"). */
  function estado() { return { ano: S.ano, mes: S.mes, sel: S.sel, modo: S.modo, anoVista: S.anoVista }; }
  function definir(o) { Object.assign(S, o); }
  function voltarParaHoje() { S.ano = null; S.modo = 'mes'; garantirMes(); }
  /** v25: o dia escolhido no calendário (para o "+" lançar nele). null = nenhum, ou o calendário não está aberto. */
  function diaEscolhido() {
    if (S.ano == null || !S.sel || S.modo !== 'mes') return null;
    return new Date(S.ano, S.mes, S.sel).getTime();
  }

  return { desenhar, redesenhar, estado, definir, voltarParaHoje, diaEscolhido, _curto: curto, _curtoDia: curtoDia, _mudarMes: mudarMes };
})();
