// =====================================================================
//  v20: CONTAS FIXAS (aluguel, internet, academia...)
//  Gastos que se repetem todo mês. Aparecem no calendário da tela Lançamentos, no dia certo e tracejados,
//  até a pessoa lançar ("✓ Já paguei: lançar") ou dizer "Este mês não". Não entram nos totais enquanto não
//  forem lançados. Ficam guardadas neste celular e no servidor (aba "Contas fixas"), como os Lugares.
// =====================================================================
const ContasFixas = (() => {
  const App = () => window.App;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => App().esc(s);
  const toast = (m, ms) => App().toast(m, ms);
  const TELAS = ['contas-fixas'];
  const ICONES = { 'Moradia': '🏠', 'Contas': '🧾', 'Saúde': '💊', 'Transporte': '🚌', 'Alimentação': '🍽️', 'Lazer': '🎉', 'Compras': '🛍️', 'Educação': '📚', 'Outros': '📌' };
  let guardadas = null;

  const mesDe = (ano, mes) => `${ano}-${String(mes + 1).padStart(2, '0')}`;
  const mesDoMs = (ms) => { const d = new Date(ms); return mesDe(d.getFullYear(), d.getMonth()); };
  function icone(cf) { return ICONES[cf.categoria] || '📌'; }
  function novoId() { return 'cf' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

  async function carregar() {
    if (!guardadas) guardadas = ((await Banco.lerConfig('contasFixas', [])) || []).filter(x => x && x.id);
    return guardadas;
  }
  async function gravar(lista) { guardadas = lista; await Banco.gravarConfig('contasFixas', lista); }
  async function ativas() { return (await carregar()).filter(x => !x.excluido).sort((a, b) => (a.dia - b.dia) || String(a.nome).localeCompare(b.nome)); }
  async function salvarUma(cf) {
    const lista = (await carregar()).slice();
    const i = lista.findIndex(x => x.id === cf.id);
    const nova = Object.assign({}, cf, { alteradoEm: Date.now(), sync: 'pendente' });
    if (i >= 0) lista[i] = nova; else lista.push(nova);
    await gravar(lista);
    App().agendarSync(800);
    return nova;
  }

  /** O dia da conta naquele mês (dia 31 em fevereiro vira o último dia). */
  function diaNoMes(cf, ano, mes) { return Math.min(cf.dia || 1, new Date(ano, mes + 1, 0).getDate()); }

  /**
   * As contas previstas do mês: [{ cf, dia }]. Some quando foi lançada (e o lançamento ainda existe) ou quando a
   * pessoa disse "Este mês não". Só a partir do mês em que a conta foi cadastrada.
   */
  async function previstos(ano, mes, idsLancamentos) {
    const m = mesDe(ano, mes);
    const ids = idsLancamentos || new Set();
    return (await ativas()).filter((cf) => {
      if ((cf.desde || mesDoMs(cf.criadoEm || Date.now())) > m) return false;
      if ((cf.pulados || []).includes(m)) return false;
      const lid = (cf.lancados || {})[m];
      return !(lid && ids.has(lid));
    }).map(cf => ({ cf, dia: diaNoMes(cf, ano, mes) }));
  }

  /** "✓ Já paguei: lançar": vira um lançamento confirmado no dia (sem GPS: a pessoa pode estar em outro lugar). */
  async function lancar(cf, ano, mes) {
    const dia = diaNoMes(cf, ano, mes);
    const hoje = new Date();
    const ehHoje = hoje.getFullYear() === ano && hoje.getMonth() === mes && hoje.getDate() === dia;
    const quando = ehHoje ? Date.now() : new Date(ano, mes, dia, 12, 0).getTime();
    const agora = Date.now();
    const l = {
      id: (crypto.randomUUID ? crypto.randomUUID() : novoId()), origem: 'texto', status: 'confirmado', dataHora: quando, criadoEm: agora, alteradoEm: agora,
      descricao: cf.nome, itens: [], valorTotal: cf.valor, categoria: cf.categoria || '', meioPagamento: cf.meioPagamento || '',
      banco: cf.banco || '', titular: cf.titular || '', estabelecimento: '', lat: null, lng: null, precisao: null,
      contaFixa: cf.id, sync: 'pendente', versaoBase: 0
    };
    await Banco.gravar('lancamentos', l);
    const lancados = Object.assign({}, cf.lancados || {});
    lancados[mesDe(ano, mes)] = l.id;
    await salvarUma(Object.assign({}, cf, { lancados }));
    App().agendarSync(500);
    return l;
  }
  async function pular(cf, ano, mes) {
    const m = mesDe(ano, mes);
    const pulados = (cf.pulados || []).filter(x => x !== m).concat([m]);
    await salvarUma(Object.assign({}, cf, { pulados }));
  }

  // ------------------------------------------------------------------
  //  Tela "📌 Contas fixas" (nas Configurações)
  // ------------------------------------------------------------------
  function ehTela(t) { return TELAS.includes(t); }
  async function ir() { await render(); App().mostrarTela('contas-fixas'); }
  async function mostrar() { await render(); App().mostrarTela('contas-fixas', { empilhar: false }); }
  async function aoSincronizar() { if (App().telaAtual() === 'contas-fixas') render(); }

  async function render() {
    const lista = await ativas();
    const total = lista.reduce((s, x) => s + (Number(x.valor) || 0), 0);
    $('cf-corpo').innerHTML =
      '<p class="cf-intro">Gastos que se repetem todo mês. Eles aparecem no <b>calendário</b> da tela Lançamentos, no dia certo e <b>tracejados</b>, até você lançar. ' +
      'Não entram nos totais enquanto não forem lançados.</p>' +
      (lista.length ? lista.map(cf => `<button type="button" class="cf-cart" data-cf="${esc(cf.id)}"><span class="ic">${icone(cf)}</span>` +
        `<span class="tx"><b>${esc(cf.nome)}</b><small>todo dia ${cf.dia}${cf.categoria ? ' · ' + esc(cf.categoria) : ''}${cf.meioPagamento ? ' · ' + esc(cf.meioPagamento) : ''}</small></span>` +
        `<span class="vl">${cf.valor != null ? App().brl(cf.valor) : '—'}</span></button>`).join('') +
        `<div class="cf-total"><span>Total por mês</span><b>${App().brl(Math.round(total * 100) / 100)}</b></div>`
        : '<div class="cf-vazio">Nenhuma conta fixa ainda.</div>') +
      '<button class="botao primario" type="button" id="cf-nova">＋ Nova conta fixa</button>';
  }

  async function editar(cf) {
    const L = await App().listas();
    const novo = !cf;
    const c = cf || { id: novoId(), nome: '', valor: null, dia: new Date().getDate(), categoria: '', meioPagamento: '', criadoEm: Date.now(), pulados: [], lancados: {} };
    const dias = Array.from({ length: 31 }, (_, i) => i + 1);
    App().abrirDialogo('<div class="fundo-dialogo"><div class="dialogo cf-dialogo" role="dialog" aria-label="Conta fixa">' +
      `<h2>${novo ? '📌 Nova conta fixa' : '📌 ' + esc(c.nome)}</h2>` +
      `<label for="cf-nome">Nome</label><input id="cf-nome" maxlength="80" placeholder="Ex.: Aluguel" value="${esc(c.nome)}">` +
      `<label for="cf-valor">Valor (R$)</label><input id="cf-valor" inputmode="decimal" data-num="2" placeholder="0,00" value="${c.valor != null ? Number(c.valor).toFixed(2).replace('.', ',') : ''}">` +
      '<label for="cf-dia">Todo dia</label><select id="cf-dia">' + dias.map(d => `<option value="${d}"${d === c.dia ? ' selected' : ''}>${d}</option>`).join('') + '</select>' +
      '<small class="dica">Se o mês não tiver esse dia (ex.: 31), fica no último dia do mês.</small>' +
      '<label for="cf-cat">Categoria</label><select id="cf-cat"></select>' +
      '<label for="cf-meio">Forma de pagamento</label><select id="cf-meio"></select>' +
      '<p class="erro" id="cf-erro"></p>' +
      '<div class="botoes">' + (novo ? '' : '<button class="botao perigo" type="button" id="cf-excluir">Excluir</button>') +
      '<button class="botao" type="button" id="cf-cancelar">Cancelar</button><button class="botao primario" type="button" id="cf-salvar">Salvar</button></div></div></div>',
    () => { /* só fecha */ });
    App().preencherSelect($('cf-cat'), L.categorias, c.categoria, 'Escolha');
    App().preencherSelect($('cf-meio'), L.meios, c.meioPagamento, 'Escolha');
    if (novo) setTimeout(() => { const el = $('cf-nome'); if (el) el.focus(); }, 80);
    $('cf-cancelar').onclick = () => App().fecharDialogo();
    if (!novo) {
      $('cf-excluir').onclick = async () => {
        App().fecharDialogo();
        if (!await App().confirmar(`Excluir a conta fixa “${c.nome}”? Os lançamentos já feitos continuam.`, 'Excluir', 'Cancelar')) return;
        await salvarUma(Object.assign({}, c, { excluido: true }));
        toast('Conta fixa excluída.');
        render();
      };
    }
    $('cf-salvar').onclick = async () => {
      const nome = $('cf-nome').value.replace(/\s+/g, ' ').trim();
      const txt = $('cf-valor').value.trim().replace(/[R$\s]/g, '');
      let valor = null;
      if (txt) {
        const s = txt.includes(',') ? txt.replace(/\./g, '').replace(',', '.') : txt;
        valor = Number(s);
        if (!isFinite(valor) || valor < 0) { $('cf-erro').textContent = 'Confira o valor.'; return; }
        valor = Math.round(valor * 100) / 100;
      }
      if (!nome) { $('cf-erro').textContent = 'Digite o nome da conta.'; return; }
      if (valor == null) { $('cf-erro').textContent = 'Digite o valor.'; return; }
      const dados = Object.assign({}, c, { nome, valor, dia: Number($('cf-dia').value) || 1, categoria: $('cf-cat').value, meioPagamento: $('cf-meio').value });
      if (novo) dados.desde = mesDoMs(Date.now());
      App().fecharDialogo();
      await salvarUma(dados);
      toast(novo ? 'Conta fixa guardada. Ela aparece no calendário.' : 'Conta fixa alterada.');
      render();
    };
  }

  // eventos da tela
  document.addEventListener('DOMContentLoaded', () => {
    const corpo = $('cf-corpo');
    if (!corpo) return;
    corpo.addEventListener('click', async (e) => {
      if (e.target.closest('#cf-nova')) { editar(null); return; }
      const b = e.target.closest('[data-cf]');
      if (b) { const cf = (await carregar()).find(x => x.id === b.dataset.cf); if (cf) editar(cf); }
    });
    $('cf-voltar').onclick = () => App().voltar();
  });

  // ------------------------------------------------------------------
  //  Sincronização (o servidor guarda as contas fixas de cada conta)
  // ------------------------------------------------------------------
  /** v27: o que falta enviar (vai junto com o resto, num pedido só). */
  async function prepararEnvio({ enviar = true } = {}) {
    if (!enviar) return [];
    return (await carregar()).filter(x => x.sync === 'pendente').map(x => { const o = Object.assign({}, x); delete o.sync; return o; });
  }
  async function aplicarResposta(r) {
    const doServidor = new Map((r.contas || []).map(x => [x.id, x]));
    const atual = await carregar();
    const nova = [];
    const vistos = new Set();
    atual.forEach((x) => {
      const s = doServidor.get(x.id);
      vistos.add(x.id);
      if (!s) { nova.push(x); return; }
      if (x.sync === 'pendente' && (x.alteradoEm || 0) > (s.alteradoEm || 0)) { nova.push(x); return; } // mudou durante o envio
      nova.push(Object.assign({}, s, { sync: 'ok' }));
    });
    doServidor.forEach((s, id) => { if (!vistos.has(id)) nova.push(Object.assign({}, s, { sync: 'ok' })); });
    if (JSON.stringify(nova) !== JSON.stringify(atual)) await gravar(nova);
    aoSincronizar();
  }
  async function sincronizar({ enviar = true } = {}) {
    const corpo = await prepararEnvio({ enviar });
    let r;
    try {
      r = await Api.chamar('contasFixas', { contas: corpo }, { tempoMs: 30000 });
    } catch (e) {
      if (e && e.codigo === 'acao_desconhecida') return { antigo: true }; // servidor ainda na v18
      throw e;
    }
    await aplicarResposta(r);
    return { enviados: corpo.length };
  }
  async function pendentes() { return (await carregar()).filter(x => x.sync === 'pendente').length; }
  function invalidar() { guardadas = null; }

  return { ehTela, ir, mostrar, render, previstos, lancar, pular, ativas, sincronizar, prepararEnvio, aplicarResposta, pendentes, invalidar, mesDe, icone, _editar: editar };
})();
