// =====================================================================
//  V12: PNEUS
//  - Na manutenção com "Pneu" nos itens (ou no botão "🛞 Trocou pneus?"),
//    a pessoa marca quais pneus foram trocados no desenho do carro.
//  - Relatório · Pneus: os pneus de agora (desde quando e quantos km) e
//    quanto os pneus trocados duraram (datas, km, tempo e R$/km).
//  - "Informar uma troca antiga": a última troca antes de usar o app
//    (fica no cadastro do veículo; não é gasto).
// =====================================================================
const Pneus = (() => {
  const App = () => window.App;
  const $ = (id) => document.getElementById(id);
  const U = () => Veiculos._util;
  const esc = (s) => App().esc(s);
  const POS_CARRO = ['de', 'dd', 'te', 'td', 'estepe'];
  const POS_MOTO = ['fr', 'tr']; // V15: a moto tem 2 pneus e não tem estepe
  const TODOS = POS_CARRO.concat(POS_MOTO);
  const NOME = { de: 'Dianteiro esquerdo', dd: 'Dianteiro direito', te: 'Traseiro esquerdo', td: 'Traseiro direito', estepe: 'Estepe', fr: 'Dianteiro', tr: 'Traseiro' };
  const ATALHOS = { quatro: ['de', 'dd', 'te', 'td'], frente: ['de', 'dd'], tras: ['te', 'td'], dois: ['fr', 'tr'] };
  const ehMoto = (v) => !!(v && v.tipo === 'moto');
  const posDo = (v) => (ehMoto(v) ? POS_MOTO : POS_CARRO);
  let POS = POS_CARRO; // as posições do veículo da vez

  const temPneu = (t) => /\bpneus?\b/i.test(String(t || ''));
  const NUM_INT = new Intl.NumberFormat('pt-BR'); // guardado (v17)
  const fmtKm = (n) => NUM_INT.format(Math.round(Number(n))) + ' km';
  const dataBR = (d) => (d ? d.split('-').reverse().join('/') : '');

  /**
   * "Pirelli P400 165/70 R13" → marca "Pirelli P400", medida "165/70 R13".
   * V16: também a medida de moto: "80/100-14", "100/80 R17", "2.75-18".
   */
  function separarMarcaMedida(texto) {
    const t = String(texto || '').replace(/\bpneus?\b/ig, ' ').replace(/\b(dianteiro|traseiro|da frente|de trás|de tras)\b/ig, ' ').replace(/\s+/g, ' ').trim();
    let m = /\b(\d{2,3})\s*\/\s*(\d{2,3})\s*[-–]\s*(\d{2})\b/.exec(t);
    let medida = m ? `${m[1]}/${m[2]}-${m[3]}` : '';
    if (!m) { m = /\b(\d{2,3})\s*\/\s*(\d{2,3})\s*(?:Z?R)?\s*(\d{2})\b/i.exec(t); medida = m ? `${m[1]}/${m[2]} R${m[3]}` : ''; }
    if (!m) { m = /\b(\d[.,]\d{2})\s*[-–]\s*(\d{2})\b/.exec(t); medida = m ? `${m[1].replace(',', '.')}-${m[2]}` : ''; }
    if (!m) return { marca: t.slice(0, 60), medida: '' };
    const marca = (t.slice(0, m.index) + ' ' + t.slice(m.index + m[0].length)).replace(/\s+/g, ' ').replace(/^[-–·,\s]+|[-–·,\s]+$/g, '').trim();
    return { marca: marca.slice(0, 60), medida };
  }
  /** V16: o texto de um pneu (marca, modelo e medida numa caixa só), limpo. */
  function limparTexto(t) { return String(t || '').replace(/\s+/g, ' ').trim().slice(0, 80); }
  /** V16: marca/medida de cada posição de um registro (o "por" tem o texto de cada pneu). */
  function mmDoRegistro(r, p) {
    const por = r.pneus && r.pneus.por;
    if (por && por[p]) return separarMarcaMedida(por[p]);
    if (r.pneus && (r.pneus.marca || r.pneus.medida)) return { marca: r.pneus.marca || '', medida: r.pneus.medida || '' };
    return separarMarcaMedida(nomeDoItemPara(itensDePneu(r), p));
  }
  /** O item de pneu que serve para a posição (ex.: "Pneu dianteiro …" para os da frente). */
  function nomeDoItemPara(itens, p) {
    const nomes = itens.map(i => i.nome || '').filter(n => temPneu(n));
    if (!nomes.length) return '';
    const frente = ['de', 'dd', 'fr'].includes(p);
    const tras = ['te', 'td', 'tr'].includes(p);
    const achou = nomes.find(n => (frente && /diant|frente/i.test(n)) || (tras && /tras|trás/i.test(n)));
    return achou || nomes.find(n => !/diant|frente|tras|trás/i.test(n)) || nomes[0];
  }
  /** O texto que aparece na caixa (sem a palavra "pneu"). */
  function textoDoItem(nome) {
    const mm = separarMarcaMedida(nome);
    return limparTexto([mm.marca, mm.medida].filter(Boolean).join(' '));
  }

  function itensDePneu(r) { return (r.itens || []).filter(i => i && temPneu(i.nome)); }

  /** Cada pneu colocado: { pos, data, km, marca, medida, chave, valorPorPneu, antigo }. */
  function eventos(v, regs, excetoId) {
    const lista = [];
    const ini = (v && v.pneusInicio) || {};
    posDo(v).forEach((p) => {
      const x = ini[p];
      if (!x || (!x.data && x.km == null)) return;
      lista.push({ pos: p, data: x.data || '', km: x.km != null ? Number(x.km) : null, marca: x.marca || '', medida: x.medida || '', antigo: true,
        chave: 'antigo|' + (x.data || '') + '|' + (x.km == null ? '' : x.km) + '|' + (x.marca || '') + '|' + (x.medida || ''), valorPorPneu: null });
    });
    regs.forEach((r) => {
      if (r.id === excetoId || r.excluirPendente || r.tipo !== 'manutencao' || !r.pneus || !(r.pneus.pos || []).length) return;
      const pos = r.pneus.pos.filter(p => posDo(v).includes(p));
      const comValor = itensDePneu(r).filter(i => i.valor != null);
      const soma = comValor.reduce((s, i) => s + Number(i.valor), 0);
      pos.forEach((p) => {
        const mm = mmDoRegistro(r, p); // V16: cada pneu com a sua marca e medida
        lista.push({
          pos: p, data: r.data || '', km: r.hodometro != null ? Number(r.hodometro) : null, marca: mm.marca, medida: mm.medida, antigo: false,
          chave: 'reg|' + r.id + '|' + mm.marca + '|' + mm.medida, valorPorPneu: comValor.length && pos.length ? soma / pos.length : null, regId: r.id
        });
      });
    });
    return lista.sort((a, b) => (a.data || '').localeCompare(b.data || '') || ((a.km || 0) - (b.km || 0)) || (a.antigo ? -1 : 0));
  }

  /** Por pneu: o que está agora e as "vidas" (de uma troca à seguinte). */
  function historico(v, regs, excetoId) {
    const evs = eventos(v, regs, excetoId);
    const atual = {};
    const vidas = [];
    posDo(v).forEach((p) => {
      const meus = evs.filter(e => e.pos === p);
      for (let i = 0; i + 1 < meus.length; i++) {
        const de = meus[i];
        const ate = meus[i + 1];
        vidas.push({ pos: p, de, ate, km: de.km != null && ate.km != null && ate.km >= de.km ? ate.km - de.km : null, dias: dias(de.data, ate.data) });
      }
      atual[p] = meus.length ? meus[meus.length - 1] : null;
    });
    return { evs, atual, vidas };
  }

  /** O pneu que estava em cada posição antes de uma data (para a manutenção que está sendo lançada). */
  function antesDe(v, regs, excetoId, data, km) {
    const evs = eventos(v, regs, excetoId).filter(e => !data || !e.data || e.data < data || (e.data === data && km != null && e.km != null && e.km < km));
    const r = {};
    posDo(v).forEach((p) => { const m = evs.filter(e => e.pos === p); r[p] = m.length ? m[m.length - 1] : null; });
    return r;
  }

  function dias(a, b) {
    if (!a || !b) return null;
    const d = (Date.parse(b + 'T12:00:00') - Date.parse(a + 'T12:00:00')) / 86400000;
    return isFinite(d) && d >= 0 ? Math.round(d) : null;
  }
  /** "5 anos e 6 meses", "8 meses", "20 dias". */
  function tempo(a, b) {
    if (!a || !b || b < a) return '';
    const [y1, m1, d1] = a.split('-').map(Number);
    const [y2, m2, d2] = b.split('-').map(Number);
    let meses = (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0);
    if (meses < 1) { const n = dias(a, b); return !n ? '' : n === 1 ? '1 dia' : n + ' dias'; }
    const anos = Math.floor(meses / 12);
    meses %= 12;
    const pa = anos ? (anos === 1 ? '1 ano' : anos + ' anos') : '';
    const pm = meses ? (meses === 1 ? '1 mês' : meses + ' meses') : '';
    return [pa, pm].filter(Boolean).join(' e ');
  }
  function hojeISO() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  /** Nome de um conjunto de pneus: "Os 4", "Dianteiros (2)", "Traseiro esquerdo"... */
  function nomeGrupo(pos) {
    const s = TODOS.filter(p => pos.includes(p));
    const sem = s.filter(p => p !== 'estepe');
    let t;
    if (sem.length === 2 && sem.join() === 'fr,tr') t = 'Os 2';
    else if (sem.length === 4) t = 'Os 4';
    else if (sem.length === 2 && sem.join() === 'de,dd') t = 'Dianteiros (2)';
    else if (sem.length === 2 && sem.join() === 'te,td') t = 'Traseiros (2)';
    else t = sem.map(p => NOME[p]).join(', ');
    if (s.includes('estepe')) t = t ? t + ' + estepe' : 'Estepe';
    return t;
  }
  function listaTexto(nomes) { return nomes.length < 2 ? nomes.join('') : nomes.slice(0, -1).join(', ') + ' e ' + nomes[nomes.length - 1]; }

  // ------------------------------------------------------------------
  //  No formulário da manutenção
  // ------------------------------------------------------------------
  let F = null; // { r, v, outros, pos: Set, aberto, aoMudar }

  function iniciarForm({ r, v, outros, somenteLeitura, aoMudar }) {
    POS = posDo(v);
    F = { r, v, outros: outros || [], pos: new Set(((r.pneus && r.pneus.pos) || []).filter(p => POS.includes(p))), aberto: false, somenteLeitura, aoMudar, txt: {}, editado: new Set() };
    // V16: o texto (marca, modelo e medida) de cada pneu; os já salvos contam como digitados
    const pn = r.pneus || {};
    F.pos.forEach((p) => {
      const t = pn.por && pn.por[p] ? pn.por[p] : (pn.marca || pn.medida) ? [pn.marca, pn.medida].filter(Boolean).join(' ') : '';
      if (t) { F.txt[p] = limparTexto(t); F.editado.add(p); }
    });
    F.aberto = F.pos.size > 0;
    desenharForm();
  }

  function itensDoForm() {
    return Array.from(document.querySelectorAll('#vr-itens .item-man .i-nome')).map(i => ({ nome: i.value }));
  }
  function deveMostrar() { return F && (F.aberto || F.pos.size > 0 || itensDoForm().some(i => temPneu(i.nome))); }

  function botaoPneu(p, lado, sub, on) {
    return `<button type="button" class="pn${lado === 'd' ? ' dir' : ''}${on ? ' on' : ''}" data-pn="${p}" aria-pressed="${on}"${F.somenteLeitura ? ' disabled' : ''}>` +
      `<span class="roda" aria-hidden="true"></span><span><b>${NOME[p]}</b><small>${sub}</small></span></button>`;
  }

  function desenharForm() {
    const caixa = $('vr-pneus');
    if (!caixa || !F) return;
    if (!deveMostrar()) {
      caixa.innerHTML = F.somenteLeitura ? '' : '<button type="button" class="link-pequeno" id="pn-abrir">🛞 Trocou pneus?</button>';
      return;
    }
    const data = ($('vr-data') && $('vr-data').value) || F.r.data || hojeISO();
    const km = kmDoForm();
    const antes = antesDe(F.v, F.outros, F.r.id, data, km);
    const sub = (p) => (F.pos.has(p) ? 'NOVO ✓' : antes[p] ? (antes[p].data ? 'desde ' + dataBR(antes[p].data) : 'desde ' + fmtKm(antes[p].km)) : 'sem registro');
    const igual = (lista) => lista.length === [...F.pos].filter(p => p !== 'estepe').length && lista.every(p => F.pos.has(p));
    const porItem = itensDoForm().some(i => temPneu(i.nome));
    const cab = '<div class="pn-bloco"><div class="pn-tit">🛞 Quais pneus foram trocados?</div>' +
      `<div class="pn-sub">${porItem ? 'Apareceu porque tem “Pneu” nos itens. ' : ''}Toque nos pneus trocados: o app guarda a data e o km de cada um para dizer quanto ele durou.</div>`;
    if (ehMoto(F.v)) { // V15: moto
      caixa.innerHTML = cab + '<div class="pn-moto">' + botaoPneu('fr', 'e', sub('fr'), F.pos.has('fr')) + CORPO_MOTO + botaoPneu('tr', 'e', sub('tr'), F.pos.has('tr')) + '</div>' +
        (F.somenteLeitura ? '' : `<div class="pn-rapidos"><button class="chip${igual(ATALHOS.dois) ? ' on' : ''}" type="button" data-pn-atalho="dois">Os 2</button></div>`) +
        caixasDosPneus() + resumoForm(antes, data, km) + '</div>';
      return;
    }
    caixa.innerHTML = cab +
      '<div class="pn-carro">' + botaoPneu('de', 'e', sub('de'), F.pos.has('de')) + '<div class="pn-corpo" aria-hidden="true"><span>▲ FRENTE</span></div>' +
      botaoPneu('dd', 'd', sub('dd'), F.pos.has('dd')) + botaoPneu('te', 'e', sub('te'), F.pos.has('te')) + botaoPneu('td', 'd', sub('td'), F.pos.has('td')) + '</div>' +
      `<button type="button" class="pn-estepe${F.pos.has('estepe') ? ' on' : ''}" data-pn="estepe" aria-pressed="${F.pos.has('estepe')}"${F.somenteLeitura ? ' disabled' : ''}>` +
      `<span class="roda-e" aria-hidden="true"></span>Estepe <span class="pn-estepe-sub">${F.pos.has('estepe') ? 'NOVO ✓' : '(toque se trocou)'}</span></button>` +
      (F.somenteLeitura ? '' : '<div class="pn-rapidos">' +
        `<button class="chip${igual(ATALHOS.quatro) ? ' on' : ''}" type="button" data-pn-atalho="quatro">Os 4</button>` +
        `<button class="chip${igual(ATALHOS.frente) ? ' on' : ''}" type="button" data-pn-atalho="frente">Os 2 da frente</button>` +
        `<button class="chip${igual(ATALHOS.tras) ? ' on' : ''}" type="button" data-pn-atalho="tras">Os 2 de trás</button></div>`) +
      caixasDosPneus() + resumoForm(antes, data, km) + '</div>';
  }

  const CORPO_MOTO = '<div class="pn-corpo-moto" aria-hidden="true"><span>▲ FRENTE</span><i></i><i></i><span></span></div>';

  // ---- V16: uma caixa para cada pneu trocado (marca, modelo e medida), com o botão de copiar ----
  const ICONE_COPIAR = '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
  function caixaPneu(p, valor, atributo, somenteLeitura) {
    return `<div class="pn-mod"><div class="pn-mod-n"><i></i>${NOME[p]}</div><div class="pn-mod-c">` +
      `<input ${atributo}="${p}" value="${esc(valor)}" autocapitalize="words" autocomplete="off" maxlength="80" placeholder="Ex.: ${p === 'fr' ? 'Pirelli Super City 60/100-17' : p === 'tr' ? 'Pirelli Super City 80/100-14' : 'Pirelli Cinturato P1 175/70 R14'}"` +
      `${somenteLeitura ? ' readonly' : ''} aria-label="Marca, modelo e medida: ${NOME[p]}">` +
      `<button type="button" class="bt-copiar" data-copiar="${p}" aria-label="Copiar o texto do ${NOME[p].toLowerCase()}" title="Copiar">${ICONE_COPIAR}</button></div></div>`;
  }
  function caixasHtml(lista, valorDe, atributo, somenteLeitura) {
    if (!lista.length) return '';
    return '<div class="pn-mods"><div class="pn-mods-tit">Marca, modelo e medida de cada pneu <small class="opcional">(opcional)</small></div>' +
      lista.map(p => caixaPneu(p, valorDe(p), atributo, somenteLeitura)).join('') + '</div>';
  }
  function textoPadrao(p) { return textoDoItem(nomeDoItemPara(itensDoForm(), p)); }
  function caixasDosPneus() {
    const sel = POS.filter(p => F.pos.has(p));
    sel.forEach((p) => { if (!F.editado.has(p)) F.txt[p] = textoPadrao(p); });
    if (F.somenteLeitura && !sel.some(p => F.txt[p])) return '';
    return caixasHtml(sel, p => F.txt[p] || '', 'data-pn-txt', F.somenteLeitura);
  }
  async function copiarTexto(texto, botao) {
    let ok = false;
    try { await navigator.clipboard.writeText(texto); ok = true; } catch (e) {
      try { // celular antigo: copia pela seleção
        const t = document.createElement('textarea');
        t.value = texto; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
        document.body.appendChild(t); t.select(); ok = document.execCommand('copy'); t.remove();
      } catch (e2) { ok = false; }
    }
    if (!ok) { App().toast('Não deu para copiar. Toque e segure no texto para copiar.', 3500); return; }
    if (botao) { botao.classList.add('ok'); setTimeout(() => botao.classList.remove('ok'), 1600); }
    App().toast('✓ Copiado. Para colar, toque e segure na outra caixa.', 3000);
  }
  function tocarCopiar(b, raiz) {
    const inp = raiz.querySelector(`input[data-pn-txt="${b.dataset.copiar}"], input[data-pa-txt="${b.dataset.copiar}"]`);
    const t = inp ? inp.value.trim() : '';
    if (!t) { App().toast('A caixa está vazia: escreva a marca, o modelo e a medida primeiro.', 3000); if (inp && !inp.readOnly) inp.focus(); return; }
    copiarTexto(t, b);
  }

  function kmDoForm() {
    const t = ($('vr-km') && $('vr-km').value) || '';
    const n = Number(t.replace(/\D/g, ''));
    return t.trim() && isFinite(n) ? n : (F && F.r.hodometro != null ? Number(F.r.hodometro) : null);
  }

  function resumoForm(antes, data, km) {
    if (!F.pos.size) return '';
    const sel = POS.filter(p => F.pos.has(p));
    let h = `✔ Trocados agora: <b>${listaTexto(sel.map(p => NOME[p].toLowerCase()))}</b>${km != null ? ` (${fmtKm(km)})` : ''}.`;
    // os que saíram: agrupados pela troca em que tinham sido colocados
    const grupos = {};
    sel.forEach((p) => { const e = antes[p]; const k = e ? e.chave : 'nada'; (grupos[k] = grupos[k] || { e, pos: [] }).pos.push(p); });
    const lista = Object.values(grupos);
    lista.forEach((g) => {
      const quem = lista.length > 1 ? `<br>${nomeGrupo(g.pos)}: ` : '<br>';
      if (!g.e) { h += quem + 'não sei quando os que saíram foram colocados.'; return; }
      const partes = [];
      if (g.e.km != null && km != null && km >= g.e.km) partes.push(fmtKm(km - g.e.km));
      const t = tempo(g.e.data, data);
      if (t) partes.push(t);
      const de = [g.e.marca, g.e.data ? 'colocados em ' + dataBR(g.e.data) : ''].filter(Boolean).join(', ');
      h += quem + `Os que saíram${de ? ` (${esc(de)})` : ''} ${partes.length ? `<b>duraram ${partes.join(' · ')}</b>.` : 'saíram agora.'}`;
    });
    return `<div class="pn-resumo">${h}</div>`;
  }

  function aoClicarForm(ev) {
    const cp = ev.target.closest('[data-copiar]');
    if (cp) { tocarCopiar(cp, $('vr-pneus')); return; }
    if (!F || F.somenteLeitura) return;
    if (ev.target.closest('#pn-abrir')) { F.aberto = true; desenharForm(); return; }
    const b = ev.target.closest('[data-pn]');
    const a = ev.target.closest('[data-pn-atalho]');
    if (!b && !a) return;
    if (b) { const p = b.dataset.pn; if (F.pos.has(p)) F.pos.delete(p); else F.pos.add(p); }
    if (a) {
      const lista = ATALHOS[a.dataset.pnAtalho];
      const estepe = F.pos.has('estepe');
      F.pos = new Set(lista.concat(estepe ? ['estepe'] : []));
    }
    F.aberto = true;
    desenharForm();
    if (F.aoMudar) F.aoMudar();
  }

  /** O que vai para o registro: sempre manda (com a lista vazia, os pneus saem). */
  function lerForm() {
    if (!F) return undefined;
    const pos = POS.filter(p => F.pos.has(p));
    if (!pos.length) return { pos: [] };
    // V16: o texto de cada pneu (o que a pessoa escreveu, ou o que veio do item)
    const por = {};
    pos.forEach((p) => { const t = limparTexto(F.editado.has(p) ? F.txt[p] : (F.txt[p] || textoPadrao(p))); if (t) por[p] = t; });
    const o = { pos };
    const primeiro = por[pos.find(p => por[p])];
    const mm = separarMarcaMedida(primeiro || (itensDoForm().find(i => temPneu(i.nome)) || {}).nome || '');
    if (mm.marca) o.marca = mm.marca; // continua indo (apps antigos e o Administrador mostram este)
    if (mm.medida) o.medida = mm.medida;
    if (Object.keys(por).length) o.por = por;
    return o;
  }

  /** Os pneus de um lançamento, para a tela de ver. */
  function textoVer(r) {
    if (!r || !r.pneus || !(r.pneus.pos || []).length) return '';
    const por = r.pneus.por || {};
    const textos = r.pneus.pos.map(p => por[p] || '');
    if (textos.some(Boolean) && new Set(textos).size > 1) { // V16: pneus diferentes
      return nomeGrupo(r.pneus.pos) + ': ' + r.pneus.pos.map(p => NOME[p] + (por[p] ? ' ' + por[p] : '')).join('; ');
    }
    const extra = textos[0] || [r.pneus.marca, r.pneus.medida].filter(Boolean).join(' ');
    return nomeGrupo(r.pneus.pos) + (extra ? ` (${extra})` : '');
  }

  // ------------------------------------------------------------------
  //  Relatório · Pneus
  // ------------------------------------------------------------------
  const RP = { veiculoId: null, ordem: 'recentes', antiga: null };

  async function preparar(dados) {
    const v = await U().veiculoAtivo(dados.veiculoId);
    if (!v) return false;
    if (RP.veiculoId !== v.id) RP.antiga = null;
    POS = posDo(v);
    RP.veiculoId = v.id;
    RP.ordem = (await Banco.lerConfig('ordemPneus', 'recentes')) || 'recentes';
    $('rp-sub').textContent = `${v.modelo} · ${v.placa}`;
    await desenhar();
    return true;
  }

  async function dadosDoVeiculo() {
    const v = await U().veiculoAtivo(RP.veiculoId);
    if (!v) return null;
    const regs = await U().gastosDo(v.id);
    return { v, regs };
  }

  function kmAtual(v, regs) {
    let m = null;
    regs.forEach((r) => { if (!r.excluirPendente && r.hodometro != null && Number(r.hodometro) > (m || 0)) m = Number(r.hodometro); });
    Object.values((v && v.pneusInicio) || {}).forEach((x) => { if (x && x.km != null && x.km > (m || 0)) m = Number(x.km); });
    return m;
  }

  function pnFixo(p, lado, e, kmHoje) {
    const km = e && e.km != null && kmHoje != null ? kmHoje - e.km : null;
    const em = !e ? '—' : km == null ? '' : km < 100 ? 'novo' : fmtKm(km);
    const sub = !e ? 'sem registro' : e.data ? 'desde ' + dataBR(e.data).slice(3) : 'desde ' + fmtKm(e.km);
    const mm = e ? [e.marca, e.medida].filter(Boolean).join(' ') : ''; // V16: o modelo e a medida de cada pneu
    return `<div class="pn${lado === 'd' ? ' dir' : ''}"><span class="roda" aria-hidden="true"></span><span><b>${NOME[p]}</b>${em ? `<em>${em}</em>` : ''}<small>${sub}</small>` +
      `${mm ? `<small class="mm">${esc(mm)}</small>` : ''}</span></div>`;
  }

  function linhaTq(titulo, meta, direita) {
    return `<div class="tanque"><div><div class="tq-datas">${titulo}</div><div class="tq-meta">${meta}</div></div><div class="tq-kml">${direita}</div></div>`;
  }

  async function desenhar() {
    const d = await dadosDoVeiculo();
    const corpo = $('rp-corpo');
    if (!d) { corpo.innerHTML = ''; return; }
    POS = posDo(d.v);
    if (RP.antiga) { corpo.innerHTML = htmlAntiga(); prepararAntiga(); return; }
    const h = historico(d.v, d.regs);
    const somenteLeitura = d.v.meu === false;
    if (!h.evs.length) {
      corpo.innerHTML = '<div class="grupo"><div class="vazio-pn"><div class="ic">🛞</div>' +
        '<h3>Ainda não sei quando os pneus de agora foram colocados</h3>' +
        '<p>Daqui para frente, ao lançar uma manutenção com pneu, é só marcar quais pneus foram trocados.</p>' +
        (somenteLeitura ? '' : '<p>Se você lembra da última troca, conte aqui: o app já começa a contar a partir dela.</p>' +
          '<button class="botao primario" type="button" id="rp-antiga">🛞 Informar uma troca antiga</button>') + '</div></div>';
      return;
    }
    const kmHoje = kmAtual(d.v, d.regs);
    const hoje = hojeISO();
    const moto = ehMoto(d.v);
    let html = '<div class="grupo"><div class="grupo-titulo">Pneus de agora</div>' + (moto
      ? '<div class="pn-moto">' + pnFixo('fr', 'e', h.atual.fr, kmHoje) + CORPO_MOTO + pnFixo('tr', 'e', h.atual.tr, kmHoje) + '</div>'
      : '<div class="pn-carro">' + pnFixo('de', 'e', h.atual.de, kmHoje) + '<div class="pn-corpo" aria-hidden="true"><span>▲ FRENTE</span></div>' +
        pnFixo('dd', 'd', h.atual.dd, kmHoje) + pnFixo('te', 'e', h.atual.te, kmHoje) + pnFixo('td', 'd', h.atual.td, kmHoje) + '</div>');
    // uma linha para cada troca que está no carro agora (ex.: dianteiros juntos)
    const agora = {};
    POS.forEach((p) => { const e = h.atual[p]; if (e) (agora[e.chave] = agora[e.chave] || { e, pos: [] }).pos.push(p); });
    Object.values(agora).sort((a, b) => POS.indexOf(a.pos[0]) - POS.indexOf(b.pos[0])).forEach((g) => {
      const km = g.e.km != null && kmHoje != null ? kmHoje - g.e.km : null;
      const marca = [g.e.marca, g.e.medida].filter(Boolean).join(' ');
      const meta = [g.e.data ? 'desde ' + dataBR(g.e.data) : '', g.e.km != null ? `(${fmtKm(g.e.km)})` : ''].filter(Boolean).join(' ') +
        (g.e.data && tempo(g.e.data, hoje) ? ' · ' + tempo(g.e.data, hoje) : '');
      html += linhaTq(esc(nomeGrupo(g.pos) + (marca ? ' · ' + marca : '')), meta, km == null ? '—' : km < 100 ? 'novos' : fmtKm(km));
    });
    if (!moto && !h.atual.estepe) html += '<div class="pn-evento">Estepe: nenhuma troca registrada.</div>';
    html += '</div>';
    // quanto duraram (agrupados: os pneus que entraram e saíram juntos)
    const grupos = {};
    h.vidas.forEach((x) => { const k = x.de.chave + '>' + x.ate.chave; (grupos[k] = grupos[k] || { de: x.de, ate: x.ate, pos: [], km: x.km }).pos.push(x.pos); });
    let lista = Object.values(grupos).sort((a, b) => (a.ate.data || '').localeCompare(b.ate.data || '') || ((a.ate.km || 0) - (b.ate.km || 0)) || POS.indexOf(a.pos[0]) - POS.indexOf(b.pos[0]));
    if (RP.ordem !== 'antigos') lista = lista.reverse();
    html += '<div class="grupo pn-hist"><div class="grupo-titulo">Quanto duraram' +
      (lista.length > 1 ? ` <button class="ordem-btn" type="button" data-pn-ordem>⇅ ${RP.ordem === 'antigos' ? 'Mais antigos primeiro' : 'Mais recentes primeiro'}</button>` : '') + '</div>';
    if (!lista.length) {
      html += '<p class="dica sem-margem">Quando um pneu registrado for trocado, aparece aqui quanto ele durou (km e tempo).</p>';
    } else {
      lista.forEach((g) => {
        const marca = [g.de.marca, g.de.medida].filter(Boolean).join(' ');
        const t = tempo(g.de.data, g.ate.data);
        const datas = (g.de.data && g.ate.data ? `${dataBR(g.de.data)} → ${dataBR(g.ate.data)}` : '') + (t ? ' · ' + t : '');
        const kms = g.de.km != null && g.ate.km != null ? `de ${fmtKm(g.de.km).replace(' km', '')} a ${fmtKm(g.ate.km)}` : '';
        const porKm = g.de.valorPorPneu != null && g.km > 0 ? ' · R$ ' + (g.de.valorPorPneu * g.pos.length / g.km).toFixed(3).replace('.', ',') + '/km' : '';
        html += linhaTq(esc(nomeGrupo(g.pos) + (marca ? ' · ' + marca : '')), [datas, kms + porKm].filter(Boolean).join('<br>'), g.km != null ? fmtKm(g.km) : '—');
      });
      const comKm = h.vidas.filter(x => x.pos !== 'estepe' && x.km != null && x.km > 0);
      if (comKm.length) {
        const media = Math.round(comKm.reduce((s, x) => s + x.km, 0) / comKm.length / 100) * 100;
        html += `<div class="pn-media">Em média, cada pneu durou ${fmtKm(media)} (${comKm.length} ${comKm.length === 1 ? 'pneu' : 'pneus'}).</div>`;
      }
    }
    html += '</div>';
    if (!somenteLeitura) html += '<button class="link-pequeno pn-link" type="button" id="rp-antiga">🛞 Informar uma troca antiga</button>';
    corpo.innerHTML = html;
  }

  // ---- Informar uma troca antiga ----
  function htmlAntiga() {
    const A = RP.antiga;
    const igual = (l) => !A.escolher && l.length === A.pos.size && l.every(p => A.pos.has(p));
    const atalhos = POS === POS_MOTO
      ? `<button class="chip${igual(ATALHOS.dois) ? ' on' : ''}" type="button" data-pa="dois">Os 2</button>`
      : `<button class="chip${igual(ATALHOS.quatro) ? ' on' : ''}" type="button" data-pa="quatro">Os 4</button>` +
        `<button class="chip${igual(ATALHOS.frente) ? ' on' : ''}" type="button" data-pa="frente">Os 2 da frente</button>` +
        `<button class="chip${igual(ATALHOS.tras) ? ' on' : ''}" type="button" data-pa="tras">Os 2 de trás</button>`;
    return '<div class="grupo"><div class="grupo-titulo">Informar uma troca antiga</div>' +
      '<label for="rp-a-data">Quando foi?</label><button type="button" class="campo-data" id="rp-a-data"></button>' +
      `<label for="rp-a-km">Hodômetro (km) <small class="opcional">(se lembrar)</small></label><input id="rp-a-km" inputmode="numeric" autocomplete="off" value="${A.km != null ? A.km.toLocaleString('pt-BR') : ''}">` +
      '<label>Quais pneus?</label><div class="pn-rapidos">' + atalhos +
      `<button class="chip${A.escolher ? ' on' : ''}" type="button" data-pa="escolher">Escolher…</button></div>` +
      (A.escolher ? '<div class="pn-escolher">' + POS.map(p => `<button type="button" class="chip${A.pos.has(p) ? ' on' : ''}" data-pa-pos="${p}">${NOME[p]}</button>`).join('') + '</div>' : '') +
      caixasHtml(POS.filter(p => A.pos.has(p)), p => A.txt[p] || '', 'data-pa-txt', false) + // V16: uma caixa por pneu
      '<p class="dica">Não entra como gasto (não precisa do valor). Fica só para contar quanto os pneus duraram.</p>' +
      '<p class="erro" id="rp-a-erro"></p>' +
      '<div class="linha-botoes"><button class="botao" type="button" id="rp-a-cancelar">Cancelar</button>' +
      '<button class="botao primario" type="button" id="rp-a-salvar">Salvar</button></div></div>';
  }
  function prepararAntiga() { U().definirData($('rp-a-data'), RP.antiga.data || ''); }
  function lerAntiga() {
    const A = RP.antiga;
    if (!A) return;
    if ($('rp-a-data')) A.data = $('rp-a-data').value || '';
    if ($('rp-a-km')) { const t = $('rp-a-km').value.replace(/\D/g, ''); A.km = t ? Number(t) : null; }
    document.querySelectorAll('#rp-corpo [data-pa-txt]').forEach((i) => { A.txt[i.dataset.paTxt] = i.value; });
  }
  async function salvarAntiga() {
    lerAntiga();
    const A = RP.antiga;
    const erro = (m) => { $('rp-a-erro').textContent = m; };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(A.data || '')) return erro('Informe quando foi a troca.');
    if (A.data > hojeISO()) return erro('A data não pode ser depois de hoje.');
    if (!A.pos.size) return erro('Escolha quais pneus foram trocados.');
    if (A.km != null && A.km > 1000000) return erro('Confira o hodômetro.');
    const v = await Banco.obter('veiculos', RP.veiculoId);
    if (!v || v.excluirPendente) return;
    if (v.meu === false) return erro('Só quem cadastrou o veículo pode informar.');
    const ini = Object.assign({}, v.pneusInicio || {});
    A.pos.forEach((p) => {
      const mm = separarMarcaMedida(limparTexto(A.txt[p])); // V16: cada pneu com o seu
      const x = { data: A.data, km: A.km };
      if (mm.marca) x.marca = mm.marca;
      if (mm.medida) x.medida = mm.medida;
      ini[p] = x;
    });
    v.pneusInicio = ini;
    v.alteradoEm = Date.now();
    v.sync = 'pendente';
    await Banco.gravar('veiculos', v);
    RP.antiga = null;
    App().toast('Troca antiga guardada 🛞');
    await desenhar();
    window.scrollTo(0, 0);
    App().agendarSync(800);
  }

  function ligar() {
    document.addEventListener('click', (ev) => { if (ev.target.closest('#vr-pneus')) aoClicarForm(ev); });
    document.addEventListener('input', (ev) => { // V16: o texto de cada pneu
      const i = ev.target.closest && ev.target.closest('#vr-pneus [data-pn-txt]');
      if (!i || !F || F.somenteLeitura) return;
      F.txt[i.dataset.pnTxt] = i.value;
      F.editado.add(i.dataset.pnTxt);
      if (F.aoMudar) F.aoMudar();
    });
    $('rp-corpo').addEventListener('click', async (ev) => {
      const t = ev.target;
      if (t.closest('button.campo-data')) { U().abrirCalendario(t.closest('button.campo-data')); return; }
      if (t.closest('[data-copiar]')) { tocarCopiar(t.closest('[data-copiar]'), $('rp-corpo')); return; } // V16
      if (t.closest('#rp-antiga')) {
        RP.antiga = { data: '', km: null, pos: new Set(POS === POS_MOTO ? ATALHOS.dois : ATALHOS.quatro), escolher: false, txt: {} };
        await desenhar();
        window.scrollTo(0, 0);
        return;
      }
      if (t.closest('[data-pn-ordem]')) {
        RP.ordem = RP.ordem === 'antigos' ? 'recentes' : 'antigos';
        Banco.gravarConfig('ordemPneus', RP.ordem);
        const y = window.scrollY;
        await desenhar();
        window.scrollTo(0, y);
        return;
      }
      if (!RP.antiga) return;
      const pa = t.closest('[data-pa]');
      const pp = t.closest('[data-pa-pos]');
      if (pa || pp) {
        lerAntiga();
        if (pa && pa.dataset.pa === 'escolher') RP.antiga.escolher = true;
        else if (pa) { RP.antiga.escolher = false; RP.antiga.pos = new Set(ATALHOS[pa.dataset.pa]); }
        if (pp) { const p = pp.dataset.paPos; if (RP.antiga.pos.has(p)) RP.antiga.pos.delete(p); else RP.antiga.pos.add(p); }
        $('rp-corpo').innerHTML = htmlAntiga();
        prepararAntiga();
        return;
      }
      if (t.closest('#rp-a-cancelar')) { RP.antiga = null; await desenhar(); return; }
      if (t.closest('#rp-a-salvar')) salvarAntiga();
    });
    $('rp-corpo').addEventListener('input', (ev) => {
      if (ev.target.id === 'rp-a-km') {
        const t = ev.target.value.replace(/\D/g, '').slice(0, 7);
        ev.target.value = t ? Number(t).toLocaleString('pt-BR') : '';
      }
    });
    $('rp-voltar').onclick = () => App().voltar();
  }
  ligar();

  return {
    preparar, iniciarForm, atualizarForm: desenharForm, lerForm, textoVer, temPneu, ehMoto,
    // usados nos testes
    _historico: historico, _separarMarcaMedida: separarMarcaMedida, _textoDoItem: textoDoItem, _tempo: tempo, _nomeGrupo: nomeGrupo
  };
})();
