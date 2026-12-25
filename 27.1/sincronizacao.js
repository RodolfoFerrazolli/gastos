// =====================================================================
//  SINCRONIZAÇÃO
//  - No Wi-Fi: automática enquanto o app está aberto.
//  - Nos dados móveis: só quando a pessoa toca nas setas (ou em
//    "Sincronizar agora").
//  - Cada lançamento e cada arquivo têm um identificador único: reenviar
//    nunca duplica nada no servidor.
//  - Os lançamentos são da conta: entrando em outro celular, o histórico
//    vem junto (fotos e áudios ficam no servidor; o celular mostra um aviso).
//  - V4: os veículos e os gastos de cada um seguem as mesmas regras. O
//    áudio e a nota do posto de um abastecimento são lidos pela IA a
//    pedido do celular (no Wi-Fi sozinho; nos dados móveis pelas setas).
//  - V5: veículos compartilhados. O celular diz ao servidor quais
//    veículos já tem; o servidor responde quais a conta enxerga (os dela
//    e os compartilhados com ela). O compartilhado que sumiu dessa lista
//    (a pessoa saiu, o dono tirou ou excluiu) sai do celular.
// =====================================================================
const Sync = (() => {
  let rodando = false;
  let deNovo = null; // v17: pedido que chegou enquanto rodava
  let esperarAte = 0;      // v27: o servidor está ocupado: a sincronização sozinha espera um pouco mais a cada vez
  let vezesOcupado = 0;
  let semPedidoUnico = ''; // v27: versão do servidor que ainda não conhece o pedido único (cai nos pedidos separados)

  // Campos que a pessoa edita no aparelho
  const CAMPOS_EDITAVEIS = ['dataHora', 'descricao', 'itens', 'valorTotal', 'categoria', 'meioPagamento', 'banco',
    'titular', 'estabelecimento', 'origem', 'status', 'lat', 'lng', 'precisao', 'alteradoEm', 'qrNota', 'fotosNota',
    'enderecoMapa', // V12: o endereço do lugar marcado no mapa
    'ajusteAuto', // v18: o aviso do ajuste automático (a pessoa pode tirar)
    'audiosVoz', // v19: quantos áudios o lançamento por voz tem (o servidor espera todos chegarem)
    'estabAprendido', 'catAprendida', 'fichaEsquecida', // v23: o que o app preencheu sozinho (aprendido das notas); vendedor esquecido
    'online']; // v24: compra numa loja online (sem endereço)
  // Campos que só o servidor preenche
  const CAMPOS_SERVIDOR = ['endereco', 'participante', 'transcricao', 'observacaoIA', 'qtdFotos', 'temAudio', 'fonteDados', 'chaveNota',
    'enderecoDe', 'alteradoPor', 'cnpj', // V11: de onde veio o endereço; quem mexeu por último ("IA" = entrou direto: ✨)
    'notas', // v19: as notas de um lançamento com mais de uma nota
    'notaNome', 'notaDoc', 'notaEndereco', // v23: quem vendeu, como veio na nota (para aprender o estabelecimento)
    'tipoLoja']; // v25: mercado, restaurante ou outro (o Radar de Preços usa só os de mercado)
  // Veículos (V4; a cor entrou na V5)
  const CAMPOS_VEICULO = ['montadora', 'modelo', 'ano', 'placa', 'cor', 'observacao', 'alteradoEm',
    'tanque', 'pneusInicio', // V12: capacidade do tanque e a troca antiga dos pneus
    'tipo']; // V15: carro ou moto
  // do veículo, só o servidor sabe: se é da conta ("meu") ou compartilhado com ela, e quem é o dono (V5)
  const CAMPOS_VEICULO_SERVIDOR = ['meu', 'dono'];
  const CAMPOS_REGISTRO = ['veiculoId', 'tipo', 'data', 'valor', 'formaPagamento', 'descricao', 'hodometro', 'combustivel',
    'tanqueCheio', 'precoLitro', 'litros', 'seguradora', 'apolice', 'validade', 'local', 'lat', 'lng', 'status', 'fonte',
    'qrNota', 'observacao', 'alteradoEm',
    'desconto', 'itens', // V11: desconto do abastecimento (o "valor" é o valor pago) e itens da manutenção
    'pneus', 'cnpj', // V12: pneus trocados na manutenção; CNPJ do posto ou da oficina
    'conferido']; // v21: os avisos da conferência da bomba que a pessoa confirmou ("litros", "tanque")
  const CAMPOS_REGISTRO_SERVIDOR = ['qtdFotos', 'participante', 'alteradoPor', 'meu'];

  function conexao() {
    if (!navigator.onLine) return 'offline';
    const c = navigator.connection;
    if (c && c.type) {
      if (c.type === 'wifi' || c.type === 'ethernet') return 'wifi';
      if (c.type === 'cellular') return 'celular';
      if (c.type === 'none') return 'offline';
    }
    return 'desconhecida';
  }
  /** v18: o celular diz se é Wi-Fi ou dados móveis? (o iPhone e o computador não dizem) */
  function dadosMoveisPadrao() { const c = navigator.connection; return !(c && c.type); }
  /** v18: Configurações › "Usar os dados móveis também": marcado, envia sozinho em qualquer internet.
   *  Vem marcado onde o celular não diz o tipo de internet (senão nada iria sozinho para o servidor). */
  function usaDadosMoveis() {
    try { const v = localStorage.getItem(Base.chave('dadosMoveis')); if (v === '1') return true; if (v === '0') return false; } catch (e) { /* segue */ }
    return dadosMoveisPadrao();
  }
  function definirDadosMoveis(sim) { try { localStorage.setItem(Base.chave('dadosMoveis'), sim ? '1' : '0'); } catch (e) { /* segue */ } }
  /** Pode sincronizar sozinho? No Wi-Fi, sim; fora do Wi-Fi, só com a opção dos dados móveis marcada. */
  function automatico(tipo) {
    const t = tipo || conexao();
    if (t === 'wifi') return true;
    if (t === 'offline') return false;
    return usaDadosMoveis();
  }

  function avisarSync(estado, extra) {
    window.dispatchEvent(new CustomEvent('sync-estado', { detail: Object.assign({ estado }, extra || {}) }));
  }

  function blobParaBase64(blob) {
    return new Promise((ok, falha) => {
      const r = new FileReader();
      r.onload = () => { const s = String(r.result); ok(s.slice(s.indexOf(',') + 1)); };
      r.onerror = () => falha(r.error);
      r.readAsDataURL(blob);
    });
  }

  // ------------------------------------------------------------------
  //  v27: o que o servidor não aceitou. Antes, o celular mandava de novo a cada minuto, para sempre, sem dizer nada.
  //  Agora a espera cresce (1, 5, 15 minutos, 1 hora, 6 horas) e, depois de 3 recusas, a tela inicial mostra o que é e por quê.
  // ------------------------------------------------------------------
  const ESPERAS_RECUSA = [1, 5, 15, 60, 360].map(m => m * 60000);
  const RECUSAS_PARA_AVISAR = 3;
  function podeTentar(o, manual) {
    const r = o && o.recusa;
    return !r || manual || Date.now() - (r.em || 0) >= ESPERAS_RECUSA[Math.min(Math.max(r.n || 1, 1), ESPERAS_RECUSA.length) - 1];
  }
  async function anotarRecusa(loja, id, e) {
    const o = await Banco.obter(loja, id);
    if (!o) return;
    o.recusa = { n: ((o.recusa && o.recusa.n) || 0) + 1, em: Date.now(), codigo: e.codigo || '', motivo: String(e.message || '').slice(0, 300) };
    await Banco.gravar(loja, o);
    if (o.recusa.n >= RECUSAS_PARA_AVISAR) await Banco.gravarConfig('temRecusados', true); // (a tela inicial só procura quando há algum)
  }
  /** O que está parado porque o servidor não aceita: [{ loja, id, motivo, codigo, n, obj }] (o mais antigo primeiro). */
  async function recusados() {
    if (!(await Banco.lerConfig('temRecusados', false))) return [];
    const lista = [];
    for (const loja of ['lancamentos', 'veiculos', 'registros', 'arquivos']) {
      for (const o of await Banco.todos(loja)) {
        if (!o.recusa || (o.recusa.n || 0) < RECUSAS_PARA_AVISAR) continue;
        if (loja === 'arquivos' ? (o.enviado && !o.remover) : (o.sync !== 'pendente' && !o.excluirPendente)) continue; // já foi
        lista.push({ loja, id: o.id, motivo: o.recusa.motivo, codigo: o.recusa.codigo, n: o.recusa.n, em: o.recusa.em, obj: o });
      }
    }
    if (!lista.length) await Banco.apagar('config', 'temRecusados');
    return lista.sort((a, b) => (a.em || 0) - (b.em || 0));
  }

  /** Quantos lançamentos (e veículos e gastos dos veículos) ainda têm algo para enviar (dados, exclusão ou arquivos).
   *  tudo (v27): conta também localizações, contas fixas, Radar e eventos do histórico (para sair da conta sem perder nada). */
  async function pendentes(opcoes = {}) {
    const { semLeitura = false, tudo = false } = opcoes; // v17: sem contar o abastecimento que só espera a leitura da IA (os dados já estão no servidor)
    const lancs = await Banco.todos('lancamentos');
    const arqs = await Banco.todos('arquivos');
    const veics = await Banco.todos('veiculos');
    const regs = await Banco.todos('registros');
    const ids = new Set();
    lancs.forEach(l => { if (l.sync === 'pendente' || l.excluirPendente) ids.add(l.id); });
    veics.forEach(v => { if (v.sync === 'pendente' || v.excluirPendente) ids.add(v.id); });
    // os gastos de um veículo que está sendo excluído saem junto com ele (não contam separado)
    const saindo = new Set(veics.filter(v => v.excluirPendente).map(v => v.id));
    const ignorar = new Set();
    regs.forEach(r => {
      if (saindo.has(r.veiculoId)) { ignorar.add(r.id); return; }
      // abastecimento com áudio ou nota esperando a leitura: é o celular que gravou que manda ler
      if (r.sync === 'pendente' || r.excluirPendente || (!semLeitura && r.status === 'aguardando_ia' && (r.lerVoz || r.lerNota))) ids.add(r.id);
    });
    arqs.forEach(a => {
      if (ignorar.has(a.lancamentoId)) return;
      if ((!a.enviado && !a.remover && a.blob) || (a.remover && a.enviado)) ids.add(a.lancamentoId);
    });
    // pedidos de correção ou melhoria esperando o envio (V6)
    ((await Banco.lerConfig('melhoriasPendentes', [])) || []).forEach(m => ids.add('melhoria:' + m.id));
    // alterações nos grupos esperando o envio (V9)
    const nGrupos = typeof Grupos !== 'undefined' ? await Grupos.pendentes() : 0;
    let extras = 0;
    if (tudo) {
      if (typeof Lugares !== 'undefined') extras += await Lugares.pendentes();
      if (typeof ContasFixas !== 'undefined') extras += await ContasFixas.pendentes();
      if (typeof Radar !== 'undefined') extras += await Radar.pendentes();
      extras += ((await Banco.lerConfig('histEventos', [])) || []).length ? 1 : 0;
      extras += ((await Banco.lerConfig('vistosPorEnviar', [])) || []).length ? 1 : 0; // VX2
    }
    return ids.size + nGrupos + extras;
  }

  // v19: "mudou" = os campos que este celular mudou desde a última versão que veio do servidor (local.srv).
  // Se alguém salvou no meio do caminho, o servidor junta: vale o que este celular mudou, o resto fica como está lá.
  function camposMudados(local, campos) {
    if (!local.srv || typeof local.srv !== 'object') return null; // de antes da v19: o servidor faz como antes
    const igual = (a, b) => JSON.stringify(a === undefined ? null : a) === JSON.stringify(b === undefined ? null : b);
    return campos.filter(k => k !== 'alteradoEm' && !igual(local[k], local.srv[k]));
  }
  function retrato(s, campos) {
    const r = {};
    campos.forEach((k) => { if (k !== 'alteradoEm') r[k] = s[k] === undefined ? null : JSON.parse(JSON.stringify(s[k])); });
    return r;
  }
  function paraServidor(l) {
    const o = { id: l.id, criadoEm: l.criadoEm, versaoBase: l.versaoBase || 0 };
    CAMPOS_EDITAVEIS.forEach(k => { o[k] = l[k] === undefined ? null : l[k]; });
    const m = camposMudados(l, CAMPOS_EDITAVEIS);
    if (m) o.mudou = m;
    if (l.recuperar) { // v27: o servidor voltou para uma cópia antiga: vai o lançamento inteiro, com o que só ele escreve
      o.recuperar = true;
      Object.assign(o, soDoServidor(l));
    } else if ((l.versaoBase || 0) > 0) o.extras = soDoServidor(l); // (se o servidor perdeu este lançamento, ele volta completo)
    return o;
  }

  function soDoServidor(l) {
    const o = {};
    CAMPOS_SERVIDOR.forEach(k => { if (l[k] !== undefined && l[k] !== null && l[k] !== '') o[k] = l[k]; });
    return o;
  }

  function copiarDoServidor(local, s) {
    CAMPOS_EDITAVEIS.forEach(k => { if (s[k] !== undefined) local[k] = s[k]; });
    CAMPOS_SERVIDOR.forEach(k => { if (s[k] !== undefined) local[k] = s[k]; });
    local.versaoBase = s.versao || local.versaoBase || 0;
    local.srv = retrato(local, CAMPOS_EDITAVEIS); // v19
  }

  function copiarCamposServidor(local, s) {
    CAMPOS_SERVIDOR.forEach(k => { if (s[k] !== undefined) local[k] = s[k]; });
  }

  async function apagarLocal(id, store = 'lancamentos') {
    const arqs = await Banco.porIndice('arquivos', 'lancamentoId', id);
    for (const a of arqs) await Banco.apagar('arquivos', a.id);
    await Banco.apagar(store, id);
  }

  /** Tira do celular o veículo, os gastos dele e as fotos e áudios desses gastos. */
  async function apagarVeiculoLocal(id) {
    for (const r of await Banco.porIndice('registros', 'veiculoId', id)) await apagarLocal(r.id, 'registros');
    for (const a of await Banco.porIndice('arquivos', 'lancamentoId', id)) await Banco.apagar('arquivos', a.id); // V10: fotos do veículo
    await Banco.apagar('veiculos', id);
  }

  /**
   * Acerta a lista de fotos/áudio do lançamento com a do servidor: o que só existe
   * no servidor (enviado por outro celular da conta) aparece como "guardado no servidor";
   * o que foi removido em outro celular sai daqui.
   */
  async function sincronizarArquivos(lancamentoId, lista) {
    if (!Array.isArray(lista)) return; // servidor antigo: não mexe
    const locais = await Banco.porIndice('arquivos', 'lancamentoId', lancamentoId);
    const noServidor = new Set(lista.map(a => a.id));
    for (const a of locais) {
      if (a.enviado && !a.remover && !noServidor.has(a.id)) await Banco.apagar('arquivos', a.id);
    }
    const aqui = new Set(locais.map(a => a.id));
    for (const a of lista) {
      if (!a || !a.id || aqui.has(a.id)) continue;
      await Banco.gravar('arquivos', arquivoDoServidor(lancamentoId, a));
    }
  }
  function arquivoDoServidor(lancamentoId, a) {
    return {
      id: a.id, lancamentoId, tipo: a.tipo === 'audio' ? 'audio' : a.tipo === 'documento' ? 'documento' : 'foto', mime: a.mime || '', blob: null,
      nome: a.nome || '', tamanho: a.tamanho || 0, // v18: PDF e XML do "Lançar por arquivo"
      criadoEm: a.criadoEm || Date.now(), enviado: true, enviadoEm: a.criadoEm || Date.now(), doServidor: true
    };
  }

  /** Resposta do servidor depois de enviar um lançamento. */
  async function aplicarRespostaEnvio(enviado, s, aviso) {
    const local = await Banco.obter('lancamentos', enviado.id);
    if (!local) return;
    if (s.excluido) { await apagarLocal(local.id); return; }
    delete local.recusa; delete local.recuperar; // v27: chegou
    const editadoDuranteEnvio = local.alteradoEm !== enviado.alteradoEm;
    if (aviso === 'conflito') {
      // o servidor tinha uma alteração mais recente (administrador, IA ou outro celular)
      if (!editadoDuranteEnvio) { copiarDoServidor(local, s); local.sync = 'ok'; }
      else local.versaoBase = s.versao;
    } else if (!editadoDuranteEnvio) {
      // v19: o servidor devolve o lançamento como ficou lá (com o que outro celular mudou, se juntou)
      copiarDoServidor(local, s);
      local.sync = 'ok';
    } else {
      local.versaoBase = s.versao;
      copiarCamposServidor(local, s);
      local.srv = retrato(Object.assign({}, local, pick(s, CAMPOS_EDITAVEIS)), CAMPOS_EDITAVEIS); // a base agora é o que está no servidor
    }
    await Banco.gravar('lancamentos', local);
  }
  function pick(o, campos) { const r = {}; campos.forEach((k) => { if (o[k] !== undefined) r[k] = o[k]; }); return r; }

  /** Lançamento vindo do servidor (histórico, outro celular, IA, administrador, endereço). */
  async function aplicarDoServidor(s) {
    const local = await Banco.obter('lancamentos', s.id);
    if (!local) {
      if (s.excluido) return null;
      const novo = { id: s.id, criadoEm: s.criadoEm || s.dataHora || Date.now(), sync: 'ok', tentouEnviar: true };
      copiarDoServidor(novo, s);
      await Banco.gravar('lancamentos', novo);
      await sincronizarArquivos(s.id, s.arquivos);
      return 'novo';
    }
    if (s.excluido) { await apagarLocal(s.id); return 'excluido'; }
    if (local.recuperar) return 'ok'; // v27: o daqui é mais novo que o da cópia restaurada (vai para o servidor antes)
    const antes = local.status;
    if (local.excluirPendente) {
      copiarCamposServidor(local, s);
    } else if (local.sync === 'pendente') {
      // v19: com o "mudou", quem junta é o servidor (na hora de enviar): o que foi mudado aqui não se perde
      const servidorMaisNovo = !local.srv && (s.versao || 0) > (local.versaoBase || 0) && (s.alteradoEm || 0) > (local.alteradoEm || 0);
      if (servidorMaisNovo) { copiarDoServidor(local, s); local.sync = 'ok'; }
      else copiarCamposServidor(local, s);
    } else if ((s.versao || 0) >= (local.versaoBase || 0)) {
      copiarDoServidor(local, s);
    } else {
      copiarCamposServidor(local, s);
    }
    await Banco.gravar('lancamentos', local);
    await sincronizarArquivos(s.id, s.arquivos);
    // v23: a IA acabou de ler a nota: se o vendedor já foi reconhecido 2 vezes, o estabelecimento (e a categoria) vêm sozinhos
    if (antes === 'aguardando_ia' && local.status !== 'aguardando_ia' && !local.excluirPendente && typeof Lugares !== 'undefined' && Lugares.aplicarAprendido) {
      try {
        if (await Lugares.aplicarAprendido(local)) {
          await Banco.gravar('lancamentos', local);
          if (rodando) deNovo = Object.assign({ silencioso: true }, deNovo || {}); // manda logo a mudança (uma volta a mais da sincronização)
        }
      } catch (e) { /* aprender é opcional */ }
    }
    return antes === 'aguardando_ia' && local.status === 'revisar' ? 'interpretado' : 'ok';
  }

  // ------------------------------------------------------------------
  //  Veículos e gastos dos veículos (V4)
  // ------------------------------------------------------------------
  function veiculoParaServidor(v) {
    const o = { id: v.id, criadoEm: v.criadoEm, versaoBase: v.versaoBase || 0 };
    CAMPOS_VEICULO.forEach(k => { o[k] = v[k] === undefined ? null : v[k]; });
    if (!o.cor) delete o.cor; // veículo de antes da V5, ainda sem cor: o servidor guarda a que já tem
    if (v.recuperar) o.recuperar = true; // v27
    return o;
  }
  function copiarVeiculo(local, s) {
    CAMPOS_VEICULO.forEach(k => { if (s[k] !== undefined) local[k] = s[k]; });
    CAMPOS_VEICULO_SERVIDOR.forEach(k => { if (s[k] !== undefined) local[k] = s[k]; });
    local.versaoBase = s.versao || local.versaoBase || 0;
  }
  async function aplicarRespostaVeiculo(enviado, s, aviso) {
    const local = await Banco.obter('veiculos', enviado.id);
    if (!local) return;
    if (aviso === 'excluido' || s.excluido) { await apagarVeiculoLocal(local.id); return; } // excluído em outro celular
    delete local.recusa; delete local.recuperar; // v27: chegou
    const editadoDuranteEnvio = local.alteradoEm !== enviado.alteradoEm;
    if (aviso === 'conflito') {
      if (!editadoDuranteEnvio) { copiarVeiculo(local, s); local.sync = 'ok'; }
      else local.versaoBase = s.versao;
    } else {
      local.versaoBase = s.versao;
      CAMPOS_VEICULO_SERVIDOR.forEach(k => { if (s[k] !== undefined) local[k] = s[k]; });
      if (!editadoDuranteEnvio) local.sync = 'ok';
    }
    await Banco.gravar('veiculos', local);
  }
  async function aplicarVeiculoDoServidor(s) {
    const local = await Banco.obter('veiculos', s.id);
    if (!local) {
      if (s.excluido) return null;
      const novo = { id: s.id, criadoEm: s.criadoEm || Date.now(), sync: 'ok', tentouEnviar: true };
      copiarVeiculo(novo, s);
      await Banco.gravar('veiculos', novo);
      await sincronizarArquivos(s.id, s.arquivos); // V10: fotos do veículo
      return s.meu === false ? 'compartilhado' : 'novo';
    }
    if (s.excluido) { await apagarVeiculoLocal(s.id); return 'excluido'; }
    if (local.excluirPendente || local.recuperar) return 'ok';
    if (local.sync === 'pendente') {
      const servidorMaisNovo = (s.versao || 0) > (local.versaoBase || 0) && (s.alteradoEm || 0) > (local.alteradoEm || 0);
      CAMPOS_VEICULO_SERVIDOR.forEach(k => { if (s[k] !== undefined) local[k] = s[k]; });
      if (servidorMaisNovo) {
        copiarVeiculo(local, s);
        local.sync = 'ok';
      }
    } else if ((s.versao || 0) >= (local.versaoBase || 0)) {
      copiarVeiculo(local, s);
    } else {
      CAMPOS_VEICULO_SERVIDOR.forEach(k => { if (s[k] !== undefined) local[k] = s[k]; });
    }
    await Banco.gravar('veiculos', local);
    await sincronizarArquivos(s.id, s.arquivos); // V10: fotos do veículo
    return 'ok';
  }

  /**
   * V5: o servidor diz quais veículos a conta enxerga. Um compartilhado que não está mais na lista
   * (a pessoa saiu, o dono tirou ou excluiu o veículo, ou ficou pendente) sai do celular com os gastos dele.
   * Os veículos da própria conta nunca saem por aqui (a exclusão deles chega como "excluido").
   */
  async function aplicarAcessiveis(acessiveis, resumo) {
    if (!Array.isArray(acessiveis)) return; // servidor de antes da V5
    const pode = new Set(acessiveis.map(String));
    for (const v of await Banco.todos('veiculos')) {
      if (v.meu !== false || !v.versaoBase || pode.has(v.id)) continue;
      await apagarVeiculoLocal(v.id);
      if (!v.excluirPendente) resumo.descompartilhados.push(`O ${v.modelo} (${v.placa}) não está mais compartilhado com você.`);
    }
  }

  function registroParaServidor(r) {
    const o = { id: r.id, criadoEm: r.criadoEm, versaoBase: r.versaoBase || 0 };
    CAMPOS_REGISTRO.forEach(k => { o[k] = r[k] === undefined ? null : r[k]; });
    const m = camposMudados(r, CAMPOS_REGISTRO); // v19
    if (m) o.mudou = m;
    if (r.recuperar) o.recuperar = true; // v27
    return o;
  }
  function copiarCamposServidorRegistro(local, s) {
    CAMPOS_REGISTRO_SERVIDOR.forEach(k => { if (s[k] !== undefined) local[k] = s[k]; });
  }
  function copiarRegistro(local, s) {
    CAMPOS_REGISTRO.forEach(k => { if (s[k] !== undefined) local[k] = s[k]; });
    copiarCamposServidorRegistro(local, s);
    local.versaoBase = s.versao || local.versaoBase || 0;
    local.srv = retrato(local, CAMPOS_REGISTRO); // v19
    if (local.status !== 'aguardando_ia') { delete local.lerVoz; delete local.lerNota; } // já foi lido (talvez em outro celular)
  }
  async function aplicarRespostaRegistro(enviado, s, aviso) {
    const local = await Banco.obter('registros', enviado.id);
    if (!local) return;
    if (aviso === 'excluido' || s.excluido) { await apagarLocal(local.id, 'registros'); return; } // o veículo foi excluído
    delete local.recusa; delete local.recuperar; // v27: chegou
    const editadoDuranteEnvio = local.alteradoEm !== enviado.alteradoEm;
    if (aviso === 'conflito') {
      if (!editadoDuranteEnvio) { copiarRegistro(local, s); local.sync = 'ok'; }
      else local.versaoBase = s.versao;
    } else if (!editadoDuranteEnvio) {
      copiarRegistro(local, s); // v19: como ficou no servidor (juntado, se outro celular mudou no meio)
      local.sync = 'ok';
    } else {
      local.versaoBase = s.versao;
      copiarCamposServidorRegistro(local, s);
      local.srv = retrato(Object.assign({}, local, pick(s, CAMPOS_REGISTRO)), CAMPOS_REGISTRO);
    }
    await Banco.gravar('registros', local);
  }
  async function aplicarRegistroDoServidor(s) {
    const local = await Banco.obter('registros', s.id);
    if (!local) {
      if (s.excluido) return null;
      const novo = { id: s.id, criadoEm: s.criadoEm || Date.now(), sync: 'ok', tentouEnviar: true };
      copiarRegistro(novo, s);
      await Banco.gravar('registros', novo);
      await sincronizarArquivos(s.id, s.arquivos);
      return 'novo';
    }
    if (s.excluido) { await apagarLocal(s.id, 'registros'); return 'excluido'; }
    if (local.recuperar) return 'ok'; // v27
    const antes = local.status;
    if (local.excluirPendente) {
      copiarCamposServidorRegistro(local, s);
    } else if (local.sync === 'pendente') {
      const servidorMaisNovo = !local.srv && (s.versao || 0) > (local.versaoBase || 0) && (s.alteradoEm || 0) > (local.alteradoEm || 0); // v19: com "mudou", o servidor junta
      if (servidorMaisNovo) { copiarRegistro(local, s); local.sync = 'ok'; }
      else copiarCamposServidorRegistro(local, s);
    } else if ((s.versao || 0) >= (local.versaoBase || 0)) {
      copiarRegistro(local, s);
    } else {
      copiarCamposServidorRegistro(local, s);
    }
    await Banco.gravar('registros', local);
    await sincronizarArquivos(s.id, s.arquivos);
    return antes === 'aguardando_ia' && local.status === 'revisar' ? 'interpretado' : 'ok';
  }

  // ---- leitura do abastecimento pela IA (áudio) ou pela nota do posto (SEFAZ ou IA) ----
  async function base64DoArquivo(a) {
    if (a.blob) return blobParaBase64(a.blob);
    if (!a.enviado) return '';
    return blobParaBase64(await Api.baixarArquivo(a.id)); // a cópia daqui já foi apagada
  }

  /**
   * Nota do posto: com o QR Code, tenta primeiro só pelo site da SEFAZ (sem mandar a foto, que gasta mais dados);
   * se não der, manda as fotos para a IA. obterFotos() devolve [{ mime, base64 }].
   */
  async function lerNotaPosto(qr, obterFotos) {
    if (qr) {
      try {
        return await Api.chamar('lerVeiculo', { modo: 'nota', qr }, { tempoMs: 120000 });
      } catch (e) {
        if (!(e instanceof Api.ErroServidor && e.codigo === 'dados_invalidos')) throw e; // "mande a foto": a SEFAZ não trouxe a nota
      }
    }
    const fotos = await obterFotos();
    if (!fotos.length) throw new Api.ErroServidor('dados_invalidos', 'A foto da nota não está neste celular.');
    return Api.chamar('lerVeiculo', { modo: 'nota', qr: qr || '', fotos }, { tempoMs: 150000 });
  }

  /** Texto com os avisos da leitura (outros itens da nota, desconto, dúvidas da IA). */
  function avisosDaLeitura(resp) {
    const partes = [];
    if (resp.aviso) partes.push(resp.aviso);
    if (resp.observacao) partes.push(resp.observacao);
    if (resp.outrosItens && resp.outrosItens.length) partes.push('Outros itens na nota (fora do abastecimento): ' + resp.outrosItens.join('; ') + '.');
    return partes.join(' ');
  }

  /**
   * Passa para o gasto o que a leitura trouxe, só nos campos vazios ou que o app preencheu sozinho
   * ("automaticos": data de hoje, último preço do litro, local do GPS). O que a pessoa digitou fica.
   */
  function mesclarLeitura(reg, resp) {
    const c = (resp && resp.campos) || {};
    const auto = new Set(reg.automaticos || []);
    // V6: o que a IA preencheu antes também pode ser trocado por uma leitura nova (com mais áudios ou fotos)
    const ia = new Set(reg.lidosIA || []);
    const livre = (k) => reg[k] == null || reg[k] === '' || auto.has(k) || ia.has(k);
    const usar = (k, v) => { if (v != null && v !== '' && livre(k)) { reg[k] = v; auto.delete(k); ia.add(k); } };
    // V11: aqui dentro o "valor" é o total da bomba; no fim volta a ser o valor pago (total − desconto)
    if (reg.valor != null && Number(reg.desconto) > 0) reg.valor = Math.round((Number(reg.valor) + Number(reg.desconto)) * 100) / 100;
    if (c.desconto > 0 && (reg.desconto == null || reg.desconto === '' || !(Number(reg.desconto) > 0) || ia.has('desconto'))) { reg.desconto = c.desconto; ia.add('desconto'); }
    usar('combustivel', c.combustivel);
    usar('hodometro', c.hodometro);
    usar('precoLitro', c.precoLitro);
    usar('valor', c.valorTotal);
    usar('formaPagamento', c.formaPagamento);
    usar('data', c.data);
    usar('litros', c.litros);
    if (c.local && livre('local')) { reg.local = c.local; auto.delete('local'); reg.localPendente = false; }
    if (c.tanqueCheio === true && !reg.tanqueCheio && auto.has('tanqueCheio')) { reg.tanqueCheio = true; auto.delete('tanqueCheio'); }
    // valor do litro × litros = valor total: com dois informados, o terceiro é calculado (V5)
    const T = ['precoLitro', 'litros', 'valor'];
    const tem = (k) => Number(reg[k]) > 0;
    let base = T.filter(k => tem(k) && !auto.has(k));
    if (base.length < 2 && tem('precoLitro') && auto.has('precoLitro') && reg.calculado !== 'precoLitro') base = base.concat('precoLitro'); // o último preço pago
    if (base.length === 2) {
      const falta = T.find(k => !base.includes(k));
      reg[falta] = calcularTerceiro(falta, reg);
      reg.calculado = reg[falta] != null ? falta : '';
      auto.add(falta);
    } else if (base.length < 2 && reg.calculado && auto.has(reg.calculado)) {
      reg[reg.calculado] = null;
      reg.calculado = '';
    } else if (base.length === 3) {
      reg.calculado = '';
    }
    if (reg.valor != null && Number(reg.desconto) > 0) reg.valor = Math.round((Number(reg.valor) - Number(reg.desconto)) * 100) / 100;
    reg.automaticos = Array.from(auto);
    reg.lidosIA = Array.from(ia).filter(k => !auto.has(k));
    return reg;
  }

  /**
   * V11: o que falta num abastecimento lido pela IA (vazio = nada). Sem nada faltando e sem dúvida da leitura,
   * ele entra confirmado direto (com o selo "✨ IA"); senão vai para "Revisar", com o que falta marcado.
   */
  function faltaNoAbastecimento(reg) {
    const falta = [];
    if (!reg.combustivel) falta.push('combustivel');
    if (!(Number(reg.precoLitro) > 0)) falta.push('precoLitro');
    if (!(Number(reg.litros) > 0)) falta.push('litros');
    if (!(Number(reg.valor) > 0)) falta.push('valor');
    if (reg.hodometro == null || reg.hodometro === '') falta.push('hodometro');
    if (!reg.formaPagamento) falta.push('formaPagamento');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(reg.data || ''))) falta.push('data');
    return falta;
  }
  /** Os três valores não batem (com o total da bomba = valor pago + desconto)? */
  function valoresNaoBatem(reg) {
    const p = Number(reg.precoLitro), l = Number(reg.litros), t = Number(reg.valor) + (Number(reg.desconto) > 0 ? Number(reg.desconto) : 0);
    if (!(p > 0 && l > 0 && t > 0)) return false;
    return Math.abs(t - Math.round(p * l * 100) / 100) > 0.05 + 0.0005 * (l + p);
  }

  /**
   * Leitura do abastecimento (V6): todos os áudios e todas as fotos (nota, bomba e painel) numa leitura só.
   * audios e fotos: [{ mime, qr?, base64: async () => texto }]. Com o servidor ainda na V5, lê o último
   * áudio e a nota separados (como antes). Devolve { campos, fonte, transcricao, tiposFotos, falhas, ... }.
   */
  async function lerAbastecimento({ audios = [], fotos = [], qr = '', lerVoz = true, lerNota = true }) {
    const perfil = await Perfil.obter();
    const antigo = !!(perfil && perfil.versaoServidor && Number(perfil.versaoServidor) < 6);
    if (!antigo) {
      const A = [];
      for (const a of audios) { const b = await a.base64(); if (b) A.push({ mime: a.mime || 'audio/webm', base64: b }); }
      const F = [];
      for (const f of fotos) { const b = await f.base64(); if (b) F.push({ mime: f.mime || 'image/jpeg', base64: b, qr: !!f.qr }); }
      if (!A.length && !F.length && !qr) throw new Api.ErroServidor('dados_invalidos', 'Os áudios e as fotos não estão neste celular.');
      try {
        const r = await Api.chamar('lerVeiculo', { modo: 'tudo', audios: A, fotos: F, qr: qr || '' }, { tempoMs: 170000 });
        return Object.assign(r, { audiosLidos: A.length, falhas: [] });
      } catch (e) {
        if (!(e instanceof Api.ErroServidor && e.codigo === 'dados_invalidos' && /modo de leitura/i.test(e.message || ''))) throw e;
        // o servidor ainda não foi atualizado para a V6: lê como antes
      }
    }
    const respostas = {};
    const falhas = [];
    const falhou = (e, texto) => {
      if (e instanceof Api.ErroServidor && ['ia_falhou', 'dados_invalidos', 'arquivo_inexistente'].includes(e.codigo)) { falhas.push(texto); return; }
      throw e;
    };
    const ultimo = audios[audios.length - 1];
    if (lerVoz && ultimo) {
      try {
        respostas.voz = await Api.chamar('lerVeiculo', { modo: 'audio', mime: ultimo.mime || 'audio/webm', base64: await ultimo.base64() }, { tempoMs: 150000 });
      } catch (e) { falhou(e, 'A IA não conseguiu entender o áudio.'); }
    }
    if (lerNota && (fotos.length || qr)) {
      try {
        respostas.nota = await lerNotaPosto(qr, async () => {
          const lista = [];
          for (const f of fotos) { const b = await f.base64(); if (b) lista.push({ mime: f.mime || 'image/jpeg', base64: b }); }
          return lista;
        });
      } catch (e) { falhou(e, 'Não foi possível ler a nota.'); }
    }
    if (!respostas.voz && !respostas.nota) throw new Api.ErroServidor('ia_falhou', falhas.join(' ') || 'Nada para ler.');
    // a nota vale mais que o áudio; o hodômetro vem do áudio
    const n = (respostas.nota && respostas.nota.campos) || {};
    const v = (respostas.voz && respostas.voz.campos) || {};
    const campos = {};
    ['combustivel', 'precoLitro', 'litros', 'valorTotal', 'formaPagamento', 'data', 'local'].forEach((k) => {
      campos[k] = n[k] != null && n[k] !== '' ? n[k] : (v[k] != null && v[k] !== '' ? v[k] : null);
    });
    campos.hodometro = v.hodometro != null ? v.hodometro : null;
    campos.tanqueCheio = v.tanqueCheio != null ? v.tanqueCheio : null;
    return {
      ok: true, campos, falhas, audiosLidos: respostas.voz ? 1 : 0,
      fonte: [respostas.nota ? respostas.nota.fonte || 'ia' : '', respostas.voz ? 'voz' : ''].filter(Boolean).join('+'),
      transcricao: respostas.voz ? respostas.voz.transcricao || '' : '',
      tiposFotos: respostas.nota ? fotos.map(() => 'nota') : [],
      outrosItens: respostas.nota ? respostas.nota.outrosItens : [],
      aviso: [respostas.nota && respostas.nota.aviso, respostas.voz && respostas.voz.aviso].filter(Boolean).join(' '),
      observacao: [respostas.nota && respostas.nota.observacao, respostas.voz && respostas.voz.observacao].filter(Boolean).join(' '),
      chave: respostas.nota ? respostas.nota.chave || '' : ''
    };
  }

  /** O que a leitura leu, em palavras (ex.: "a nota (pelo site da SEFAZ), a foto da bomba e o áudio"). */
  function resumoDaLeitura(resp) {
    const f = String((resp && resp.fonte) || '').split('+');
    const tipos = (resp && resp.tiposFotos) || [];
    const conta = (t) => tipos.filter(x => x === t).length;
    const partes = [];
    const de = (n, um, varios) => (n > 1 ? varios.replace('#', n) : um);
    if (f.includes('sefaz')) partes.push('a nota (pelo site da SEFAZ, com o QR Code)');
    else if (conta('nota')) partes.push(de(conta('nota'), 'a foto da nota', 'as # fotos da nota'));
    if (conta('bomba')) partes.push(de(conta('bomba'), 'a foto da bomba', 'as # fotos da bomba'));
    if (conta('painel')) partes.push(de(conta('painel'), 'a foto do painel', 'as # fotos do painel'));
    if (f.includes('voz')) partes.push(de(resp.audiosLidos || 1, 'o áudio', 'os # áudios'));
    if (!partes.length && f.includes('ia')) partes.push('as fotos');
    let texto = partes.length > 1 ? partes.slice(0, -1).join(', ') + ' e ' + partes[partes.length - 1] : (partes[0] || '');
    if (conta('outra')) texto += (texto ? ' ' : '') + `(${de(conta('outra'), '1 foto não era', '# fotos não eram')} da nota, da bomba nem do painel)`;
    return texto;
  }

  /** O valor que falta no abastecimento: total = litro × litros; litros = total ÷ litro; litro = total ÷ litros. */
  function calcularTerceiro(falta, v) {
    const p = Number(v.precoLitro);
    const l = Number(v.litros);
    const t = Number(v.valor);
    if (falta === 'valor') return p > 0 && l > 0 ? Math.round(p * l * 100) / 100 : null;
    if (falta === 'litros') return p > 0 && t > 0 ? Math.round(t / p * 1000) / 1000 : null;
    if (falta === 'precoLitro') return l > 0 && t > 0 ? Math.round(t / l * 1000) / 1000 : null;
    return null;
  }

  /**
   * Lê os áudios e as fotos de um abastecimento salvo e grava o resultado para a pessoa revisar.
   * Devolve 'lido', 'nada', ou { parar: 'limite' | 'config', mensagem }.
   */
  // v23: abastecimento que a tela ainda está lendo (a pessoa salvou no meio): a sincronização espera, sem ler de novo
  const lendoAgora = new Set();
  function marcarLendo(id, sim) { if (sim) lendoAgora.add(id); else lendoAgora.delete(id); }

  /** v23: depois de uma leitura, o que ainda falta ler (fotos e áudios que não foram lidos) e, se nada faltar, se precisa revisar. */
  async function concluirLeitura(atual, resp, idsLidos, qrUsado) {
    mesclarLeitura(atual, resp);
    const partes = !!atual.lidaEmPartes; // v23: uma parte já tinha sido lida (na tela ou antes): junta, sem apagar
    if (resp.transcricao) atual.transcricao = ((partes && atual.transcricao ? atual.transcricao + ' · ' : '') + resp.transcricao).slice(0, 1500);
    if (resp.fonte) atual.fonte = partes && atual.fonte ? Array.from(new Set(String(atual.fonte).split('+').concat(String(resp.fonte).split('+')))).join('+') : resp.fonte;
    if (resp.chave) atual.chaveNota = resp.chave;
    const avisos = [avisosDaLeitura(resp)];
    if (resp.falhas && resp.falhas.length) avisos.push(resp.falhas.join(' ') + ' Preencha você mesmo.');
    const novosAvisos = avisos.filter(Boolean).join(' ');
    const resumo = resumoDaLeitura(resp);
    if (partes) {
      atual.observacao = [atual.observacao, novosAvisos].filter(Boolean).join(' ').slice(0, 500);
      atual.resumoLeitura = [atual.resumoLeitura, resumo].filter(Boolean).join('; ');
    } else {
      atual.observacao = novosAvisos.slice(0, 500);
      atual.resumoLeitura = resumo;
    }
    if (qrUsado) atual.qrLido = true;
    // as fotos e os áudios lidos ficam marcados (só neste celular): a próxima leitura manda só os novos
    const arqs = (await Banco.porIndice('arquivos', 'lancamentoId', atual.id)).filter(a => !a.remover);
    for (const a of arqs) {
      if (idsLidos.includes(a.id) && !a.lido) { a.lido = true; await Banco.gravar('arquivos', a); }
    }
    const restaF = atual.tipo === 'abastecimento' && (arqs.some(a => a.tipo === 'foto' && !a.lido) || (!!atual.qrNota && !atual.qrLido));
    const restaA = arqs.some(a => a.tipo === 'audio' && !a.lido);
    atual.lerNota = !!(atual.lerNota && restaF);
    atual.lerVoz = !!(atual.lerVoz && restaA);
    atual.duvidaLeitura = !!atual.duvidaLeitura || (resp.duvida !== undefined ? !!resp.duvida || !!(resp.falhas && resp.falhas.length)
      : !!(resp.aviso || resp.observacao || (resp.falhas && resp.falhas.length))); // servidor antigo: qualquer aviso
    if (atual.lerNota || atual.lerVoz) {
      atual.lidaEmPartes = true; // ainda falta uma parte: continua "aguardando a IA"
    } else {
      // V11: revisar só quando falta algo ou a leitura ficou em dúvida
      const revisar = atual.duvidaLeitura || valoresNaoBatem(atual) || (atual.tipo === 'abastecimento' && faltaNoAbastecimento(atual).length > 0);
      atual.status = revisar ? 'revisar' : 'confirmado';
      atual.autoIA = !revisar; // fica só neste celular: mostra o selo "✨ IA" até a pessoa abrir e salvar
      atual.lidaEmPartes = false;
      atual.duvidaLeitura = false;
    }
    atual.alteradoEm = Date.now();
    atual.sync = 'pendente';
    await Banco.gravar('registros', atual);
  }

  /** v23: a tela estava lendo quando a pessoa salvou: a resposta vai para o abastecimento salvo (a IA não lê de novo). */
  async function concluirLeituraSalva(id, resp, idsLidos, qrUsado) {
    const atual = await Banco.obter('registros', id);
    if (!atual || atual.excluirPendente || atual.status !== 'aguardando_ia') return false;
    await concluirLeitura(atual, resp, idsLidos || [], !!qrUsado);
    return true;
  }

  /**
   * Lê os áudios e as fotos de um abastecimento salvo e grava o resultado para a pessoa revisar.
   * v23: lê só as fotos e os áudios que ainda não foram lidos (os lidos na tela ficam marcados).
   * Devolve 'lido', 'nada', ou { parar: 'limite' | 'config', mensagem }.
   */
  async function lerGastoVeiculo(id) {
    if (lendoAgora.has(id)) return 'nada'; // a tela ainda está lendo: a resposta dela vem para cá
    const reg = await Banco.obter('registros', id);
    if (!reg || reg.status !== 'aguardando_ia' || reg.excluirPendente) return 'nada';
    const arqs = (await Banco.porIndice('arquivos', 'lancamentoId', id)).filter(a => !a.remover);
    const porData = (a, b) => (a.criadoEm || 0) - (b.criadoEm || 0);
    const audiosTodos = arqs.filter(a => a.tipo === 'audio').sort(porData);
    const fotosTodas = arqs.filter(a => a.tipo === 'foto').sort(porData);
    const audios = audiosTodos.filter(a => !a.lido);
    const fotos = fotosTodas.filter(a => !a.lido);
    const qr = reg.qrNota && !reg.qrLido ? reg.qrNota : '';
    // só o celular que gravou o áudio ou tirou a foto manda ler (assim a IA gratuita não lê duas vezes);
    // nos outros celulares da conta a pessoa pode pedir "Ler agora" abrindo o abastecimento
    const querVoz = !!reg.lerVoz && audios.length > 0;
    const querNota = !!reg.lerNota && reg.tipo === 'abastecimento' && (fotos.length > 0 || !!qr);
    if (!querVoz && !querNota) {
      // v23: tudo o que está aqui já foi lido (ex.: a tela leu e a pessoa salvou): termina sem chamar a IA
      const tudoLidoVoz = !reg.lerVoz || (audiosTodos.length > 0 && !audios.length);
      const tudoLidoNota = !reg.lerNota || (fotosTodas.length > 0 && !fotos.length && !qr);
      if ((reg.lerVoz || reg.lerNota) && tudoLidoVoz && tudoLidoNota) {
        await concluirLeitura(reg, { campos: {} }, [], false);
        return 'lido';
      }
      return 'nada'; // o áudio ou a foto ainda não estão aqui: espera
    }
    let resp;
    try {
      resp = await lerAbastecimento({
        audios: querVoz ? audios.map(a => ({ mime: a.mime || 'audio/webm', base64: () => base64DoArquivo(a) })) : [],
        fotos: querNota ? fotos.map(f => ({ mime: f.mime || 'image/jpeg', qr: !!f.qr, base64: () => base64DoArquivo(f) })) : [],
        qr: querNota ? qr : '', lerVoz: querVoz, lerNota: querNota
      });
    } catch (e) {
      if (e instanceof Api.ErroServidor && e.codigo === 'ia_limite') return { parar: 'limite' };
      if (e instanceof Api.ErroServidor && e.codigo === 'ia_config') return { parar: 'config', mensagem: e.message };
      if (!(e instanceof Api.ErroServidor && ['ia_falhou', 'dados_invalidos', 'arquivo_inexistente'].includes(e.codigo))) throw e; // sem internet, IA ocupada... tenta de novo depois
      const oque = querVoz && querNota ? 'os áudios e as fotos' : querVoz ? (audios.length > 1 ? 'os áudios' : 'o áudio') : (fotos.length > 1 ? 'as fotos' : 'a foto');
      resp = { campos: {}, falhas: [`A IA não conseguiu ler ${oque}.`] };
    }
    if (lendoAgora.has(id)) return 'nada';
    const atual = await Banco.obter('registros', id); // pode ter mudado enquanto a IA lia
    if (!atual || atual.excluirPendente || atual.status !== 'aguardando_ia') return 'nada';
    const ids = (querVoz ? audios.map(a => a.id) : []).concat(querNota ? fotos.map(f => f.id) : []);
    await concluirLeitura(atual, resp, ids, !!(querNota && qr));
    return 'lido';
  }

  async function aplicarPerfilServidor(r) {
    const perfil = await Perfil.obter();
    if (perfil) {
      let mudou = false;
      if (r.nome && r.nome !== perfil.nome) { perfil.nome = r.nome; mudou = true; } // o organizador pode ter corrigido o nome
      // WhatsApp da conta e se ela é a do organizador (servidor V2)
      ['whatsapp', 'precisaWhatsapp', 'organizador', 'email', 'precisaEmail', 'versaoServidor'].forEach((k) => {
        if (r[k] !== undefined && r[k] !== perfil[k]) { perfil[k] = r[k]; mudou = true; }
      });
      // servidor da versão 1.1 (ainda não atualizado): não sabe ler notas por foto
      const antigo = r.precisaWhatsapp === undefined;
      if (!!perfil.servidorAntigo !== antigo) { perfil.servidorAntigo = antigo; mudou = true; }
      // servidor de antes da V4: ainda não guarda os veículos (eles esperam no celular até o servidor ser atualizado)
      const semVeiculos = r.veiculos === undefined;
      if (!!perfil.servidorSemVeiculos !== semVeiculos) { perfil.servidorSemVeiculos = semVeiculos; mudou = true; }
      // sincronizou: o código do grupo não está atrapalhando (a partir da V3, quem já entrou não depende dele)
      if (perfil.codigoInvalido) { perfil.codigoInvalido = false; mudou = true; }
      if (mudou) await Perfil.salvar(perfil);
    }
    if (r.listas && r.listas.categorias && r.listas.categorias.length) await Banco.gravarConfig('listas', r.listas);
  }

  /** VX1: faz "fn" com cada item da lista, até "juntos" ao mesmo tempo. Um erro geral (sem internet, servidor parado) interrompe o resto. */
  async function emParalelo(lista, juntos, fn) {
    let i = 0;
    let erro = null;
    await Promise.all(Array.from({ length: Math.min(juntos, lista.length) }, async () => {
      while (i < lista.length && !erro) {
        try { await fn(lista[i++]); } catch (e) { erro = erro || e; }
      }
    }));
    if (erro) throw erro;
  }

  /** Executa uma chamada de um item; erros só deste item não interrompem o resto. dono (v27): { loja, id } de quem foi recusado. */
  async function item(fn, resumo, ref, dono) {
    try {
      return await fn();
    } catch (e) {
      if (Api.eErroGeral(e)) throw e;
      resumo.erros.push(`${ref}: ${e.message}`);
      if (dono) await anotarRecusa(dono[0], dono[1], e);
      return null;
    }
  }

  /**
   * manual: a pessoa pediu (vale também nos dados móveis).
   * somenteBaixar: só busca as novidades do servidor, sem enviar nada (usado ao entrar na conta fora do Wi-Fi).
   * relogio (VX1): é a pergunta de minuto em minuto (sem novidade, a tela aberta não é refeita).
   */
  async function sincronizar(opcoes = {}) {
    const { manual = false, somenteBaixar = false, silencioso = false, relogio = false } = opcoes;
    if (rodando) {
      // v17: algo foi salvo (ou a pessoa tocou nas setas) enquanto a sincronização rodava: roda de novo logo depois,
      // em vez de esperar a próxima verificação (1 minuto)
      if (!somenteBaixar) deNovo = Object.assign({}, deNovo || {}, opcoes, { manual: manual || !!(deNovo && deNovo.manual) });
      return { ignorado: 'rodando' };
    }
    // silencioso (V7, puxar a tela): sem "Sincronizado" nem avisos de erro; só as setas da tela inicial giram
    const avisar = (estado, extra) => avisarSync(estado, Object.assign({ silencioso }, extra || {}));
    const tipo = conexao();
    if (tipo === 'offline') { avisar('offline', { manual }); return { ignorado: 'offline' }; }
    if (!manual && !somenteBaixar && !automatico(tipo)) { avisar('aguardando'); return { ignorado: 'sem_wifi' }; }
    if (!manual && Date.now() < esperarAte) return { ignorado: 'ocupado' }; // v27
    const perfil = await Perfil.obter();
    if (!perfil || !perfil.token) return { ignorado: 'sem_sessao' };
    if (!Api.urlConfigurada()) {
      avisar('erro', { manual, mensagem: 'O app ainda não tem o endereço do servidor (config.js).' });
      return { ignorado: 'sem_url' };
    }

    rodando = true;
    const primeiraVez = !(await Banco.lerConfig('desde', 0)); // logo depois de entrar na conta: traz o histórico
    const visivel = manual || primeiraVez || (!somenteBaixar && (await pendentes()) > 0);
    avisar('sincronizando', { manual, visivel });
    const resumo = { enviados: 0, arquivos: 0, interpretados: 0, notas: 0, veiculosLidos: 0, novos: 0, limite: false, iaIndisponivel: '', erros: [],
      compartilhados: [], descompartilhados: [] };
    try {
      if (!somenteBaixar) {
        // 1) exclusões feitas no aparelho
        for (const l of (await Banco.todos('lancamentos')).filter(x => x.excluirPendente && podeTentar(x, manual))) {
          const r = await item(() => Api.chamar('excluir', { id: l.id }), resumo, 'exclusão', ['lancamentos', l.id]);
          if (r) { await apagarLocal(l.id); resumo.enviados++; }
        }

        // 2) lançamentos novos ou alterados
        const paraEnviar = (await Banco.todos('lancamentos'))
          .filter(x => x.sync === 'pendente' && !x.excluirPendente && podeTentar(x, manual))
          .sort((a, b) => (a.criadoEm || 0) - (b.criadoEm || 0));
        for (const l of paraEnviar) {
          avisar('sincronizando', { manual, visivel, detalhe: 'Enviando lançamentos…' });
          const atual = await Banco.obter('lancamentos', l.id);
          if (!atual || atual.excluirPendente) continue;
          if (!atual.tentouEnviar) { atual.tentouEnviar = true; await Banco.gravar('lancamentos', atual); }
          const enviado = Object.assign({}, atual);
          const r = await item(() => Api.chamar('salvar', { lancamento: paraServidor(enviado) }), resumo, 'lançamento', ['lancamentos', l.id]);
          if (!r) continue;
          await aplicarRespostaEnvio(enviado, r.lancamento, r.aviso);
          resumo.enviados++;
        }

        // (depois de bater no limite gratuito da IA, só tenta de novo após 30 min ou pelo botão)
        const limiteEm = await Banco.lerConfig('iaLimite', null);
        const pularIA = !manual && limiteEm && (Date.now() - limiteEm < 30 * 60 * 1000);

        // V1) veículos excluídos no aparelho (o servidor exclui os gastos deles junto)
        for (const v of (await Banco.todos('veiculos')).filter(x => x.excluirPendente && podeTentar(x, manual))) {
          const r = await item(() => Api.chamar('excluirVeiculo', { id: v.id }), resumo, 'exclusão do veículo', ['veiculos', v.id]);
          if (r) { await apagarVeiculoLocal(v.id); resumo.enviados++; }
        }

        // V2) veículos novos ou alterados
        const veiculosParaEnviar = (await Banco.todos('veiculos'))
          .filter(x => x.sync === 'pendente' && !x.excluirPendente && podeTentar(x, manual))
          .sort((a, b) => (a.criadoEm || 0) - (b.criadoEm || 0));
        for (const v of veiculosParaEnviar) {
          avisar('sincronizando', { manual, visivel, detalhe: 'Enviando veículos…' });
          const atual = await Banco.obter('veiculos', v.id);
          if (!atual || atual.excluirPendente) continue;
          if (!atual.tentouEnviar) { atual.tentouEnviar = true; await Banco.gravar('veiculos', atual); }
          const enviado = Object.assign({}, atual);
          const r = await item(() => Api.chamar('salvarVeiculo', { veiculo: veiculoParaServidor(enviado) }), resumo, 'veículo', ['veiculos', v.id]);
          if (!r) continue;
          await aplicarRespostaVeiculo(enviado, r.veiculo, r.aviso);
          resumo.enviados++;
        }

        // V3) gastos dos veículos excluídos no aparelho
        for (const g of (await Banco.todos('registros')).filter(x => x.excluirPendente && podeTentar(x, manual))) {
          const r = await item(() => Api.chamar('excluirRegistro', { id: g.id }), resumo, 'exclusão do gasto do veículo', ['registros', g.id]);
          if (r) { await apagarLocal(g.id, 'registros'); resumo.enviados++; }
        }

        // V4) abastecimento com áudio ou nota do posto esperando a leitura (só os campos vazios são preenchidos)
        let iaParada = !!pularIA;
        for (const g of (await Banco.todos('registros')).filter(x => x.status === 'aguardando_ia' && (x.lerVoz || x.lerNota) && !x.excluirPendente)) {
          if (iaParada) break;
          const v = await Banco.obter('veiculos', g.veiculoId);
          if (!v || v.excluirPendente) continue;
          avisar('sincronizando', { manual, visivel, detalhe: 'Lendo o abastecimento…' });
          const res = await item(() => lerGastoVeiculo(g.id), resumo, 'leitura do abastecimento');
          if (!res) continue;
          if (res.parar === 'limite') { resumo.limite = true; iaParada = true; }
          else if (res.parar === 'config') { resumo.iaIndisponivel = res.mensagem || 'IA indisponível'; iaParada = true; }
          else if (res === 'lido') resumo.veiculosLidos++;
        }

        // V5) local que ficou só com as coordenadas do GPS (lançado sem internet): busca o endereço
        for (const g of (await Banco.todos('registros')).filter(x => x.localPendente && !x.excluirPendente && x.lat != null && x.lng != null)) {
          if ((g.tentativasEndereco || 0) >= 3) continue;
          let endereco = '';
          try {
            endereco = (await Api.chamar('endereco', { lat: g.lat, lng: g.lng }, { tempoMs: 20000 })).endereco || '';
          } catch (e) {
            if (Api.eErroGeral(e)) throw e;
          }
          const atual = await Banco.obter('registros', g.id);
          if (!atual || !atual.localPendente) continue;
          atual.tentativasEndereco = (atual.tentativasEndereco || 0) + 1;
          if (endereco) {
            // só troca se ainda estiver o texto das coordenadas (a pessoa pode ter escrito outro local)
            if (atual.local === atual.localCoordenadas) {
              atual.local = endereco;
              atual.alteradoEm = Date.now();
              atual.sync = 'pendente';
            }
            atual.localPendente = false;
          }
          await Banco.gravar('registros', atual);
        }

        // V6) gastos dos veículos novos ou alterados (depois que o veículo já está no servidor)
        const gastosParaEnviar = (await Banco.todos('registros'))
          .filter(x => x.sync === 'pendente' && !x.excluirPendente && podeTentar(x, manual))
          .sort((a, b) => (a.criadoEm || 0) - (b.criadoEm || 0));
        for (const g of gastosParaEnviar) {
          const v = await Banco.obter('veiculos', g.veiculoId);
          if (!v || v.excluirPendente || !v.versaoBase) continue; // o veículo ainda não chegou ao servidor
          avisar('sincronizando', { manual, visivel, detalhe: 'Enviando gastos dos veículos…' });
          const atual = await Banco.obter('registros', g.id);
          if (!atual || atual.excluirPendente) continue;
          if (!atual.tentouEnviar) { atual.tentouEnviar = true; await Banco.gravar('registros', atual); }
          const enviado = Object.assign({}, atual);
          const r = await item(() => Api.chamar('salvarRegistro', { registro: registroParaServidor(enviado) }), resumo, 'gasto do veículo', ['registros', g.id]);
          if (!r) continue;
          await aplicarRespostaRegistro(enviado, r.registro, r.aviso);
          resumo.enviados++;
        }

        // 3) fotos e áudios (VX1: no servidor novo, três ao mesmo tempo)
        const arquivos = (await Banco.todos('arquivos'))
          .filter(a => !a.enviado && !a.remover && a.blob && podeTentar(a, manual))
          .sort((a, b) => (a.tipo === 'audio' ? 0 : 1) - (b.tipo === 'audio' ? 0 : 1) || (a.criadoEm || 0) - (b.criadoEm || 0));
        await emParalelo(arquivos, Base.novo() ? 3 : 1, async (a) => {
          // o arquivo é de um lançamento, de um gasto de veículo (V4) ou do próprio veículo (V10)
          const l = (await Banco.obter('lancamentos', a.lancamentoId)) || (await Banco.obter('registros', a.lancamentoId)) ||
            (await Banco.obter('veiculos', a.lancamentoId));
          if (!l || l.excluirPendente || (l.sync === 'pendente' && !l.versaoBase)) return; // o lançamento ainda não chegou ao servidor
          avisar('sincronizando', { manual, visivel, detalhe: a.tipo === 'audio' ? 'Enviando áudio…' : a.tipo === 'documento' ? 'Enviando arquivos…' : 'Enviando fotos…' });
          const r = await item(async () => {
            let bytes;
            try { bytes = await a.blob.arrayBuffer(); } catch (e) { // VX1: o celular não consegue mais abrir este arquivo: os outros vão assim mesmo
              throw new Api.ErroServidor('arquivo_ilegivel', 'O celular não conseguiu abrir este arquivo.');
            }
            return Api.enviarArquivo({ id: a.id, lancamentoId: a.lancamentoId, tipo: a.tipo, mime: a.mime, nome: a.nome || '' }, bytes); // v18: o nome do arquivo (PDF)
          }, resumo, a.tipo, ['arquivos', a.id]);
          if (!r) return;
          if (r.apagado) { await Banco.apagar('arquivos', a.id); return; } // v27: o lançamento foi apagado de vez no servidor
          const atual = await Banco.obter('arquivos', a.id);
          if (atual) {
            delete atual.recusa;
            atual.enviado = true;
            atual.driveId = r.driveId;
            atual.enviadoEm = Date.now();
            // "Limpar dados" foi usado antes de o arquivo subir: agora que está no servidor, sai do celular
            if (atual.limparAoEnviar) { atual.blob = null; atual.limparAoEnviar = false; atual.limpoEm = Date.now(); }
            await Banco.gravar('arquivos', atual);
          }
          resumo.arquivos++;
        });

        // 4) fotos removidas pela pessoa
        for (const a of (await Banco.todos('arquivos')).filter(x => x.remover && podeTentar(x, manual))) {
          if (a.enviado) {
            const r = await item(() => Api.chamar('excluirArquivo', { arquivoId: a.id }), resumo, 'remoção de foto', ['arquivos', a.id]);
            if (!r) continue;
          }
          await Banco.apagar('arquivos', a.id);
        }

        // 5) interpretar áudios e ler notas que já estão no servidor
        //    (depois de bater no limite gratuito, só tenta de novo após 30 min ou pelo botão;
        //     enquanto isso a rotina do servidor continua tentando sozinha)
        const aguardando = (pularIA || iaParada) ? [] : (await Banco.todos('lancamentos'))
          .filter(x => x.status === 'aguardando_ia' && x.sync === 'ok' && !x.excluirPendente);
        for (const l of aguardando) {
          const arqs = await Banco.porIndice('arquivos', 'lancamentoId', l.id);
          const nota = l.origem === 'foto' || l.origem === 'arquivo'; // v18: os arquivos (PDF, XML) também
          if (arqs.some(a => a.tipo === 'audio' && !a.remover && !a.enviado)) continue; // v19: espera todos os áudios
          if (arqs.some(a => (a.tipo === 'foto' || a.tipo === 'documento') && !a.remover && !a.enviado)) continue; // espera todos os arquivos (e as fotos do lançamento por voz)
          avisar('sincronizando', { manual, visivel, detalhe: l.origem === 'arquivo' ? 'Lendo o arquivo…' : nota ? 'Lendo a nota…' : 'Interpretando áudio…' });
          const r = await item(() => Api.chamar('interpretar', { id: l.id }, { tempoMs: 150000 }), resumo, nota ? 'leitura da nota' : 'interpretação');
          if (!r) continue;
          if (r.lancamento) {
            const res = await aplicarDoServidor(r.lancamento);
            if (res === 'interpretado') { resumo.interpretados++; if (nota) resumo.notas++; }
          }
          if (r.aviso === 'limite') { resumo.limite = true; break; }
          if (r.aviso === 'config') { resumo.iaIndisponivel = r.mensagem || 'IA indisponível'; break; }
        }
      }

      // M) pedidos de correção ou melhoria (V6): sobem com o áudio e a imagem da tela
      const perfilAgora = await Perfil.obter();
      const servidorAntesDaV6 = !!(perfilAgora && perfilAgora.versaoServidor && Number(perfilAgora.versaoServidor) < 6);
      if (!somenteBaixar && !servidorAntesDaV6 && ((await Banco.lerConfig('melhoriasPendentes', [])) || []).length) {
        // V12: o mesmo envio do segundo plano (com a mesma trava: nunca manda o mesmo pedido duas vezes ao mesmo tempo)
        avisar('sincronizando', { manual, visivel, detalhe: 'Enviando o pedido de melhoria…' });
        const r = await PedidosFundo.enviarTodos();
        resumo.melhorias = (resumo.melhorias || 0) + (r.enviados || 0);
        (r.erros || []).forEach(x => resumo.erros.push('pedido de melhoria: ' + (x.mensagem || x.codigo || 'recusado')));
        if (r.semRede && !r.enviados) resumo.erros.push('pedido de melhoria: sem conexão com o servidor');
      }

      // 6) o resto, num pedido só (v27; eram 5): grupos, localizações, Radar, contas fixas, eventos do histórico e as novidades da conta
      const desde = (await Banco.lerConfig('desde', 0)) || 0;
      const enviar = !somenteBaixar;
      if (enviar && typeof Grupos !== 'undefined' && (await Grupos.pendentes()) > 0) avisar('sincronizando', { manual, visivel, detalhe: 'Enviando os grupos…' });
      else avisar('sincronizando', { manual, visivel, detalhe: desde ? 'Buscando novidades…' : 'Buscando seus lançamentos…' });
      // o endereço do app vai junto: o painel do organizador monta o link de convite com ele;
      // V5: os veículos que o celular já tem (o que for novo para ele, ex.: acabou de ser compartilhado, vem com todos os gastos)
      const conhecidos = (await Banco.todos('veiculos')).filter(v => v.versaoBase > 0).map(v => v.id);
      // V10: "pedidos": os pedidos do 🐞 desta conta que o organizador resolveu ou descartou
      const pedido = Object.assign({ desde, conhecidos, pedidos: true }, Base.antiga ? {} : { urlApp: Base.raiz }); // (v28: o link de convite é sempre o do app novo)
      let r = await pedidoUnico(pedido, { manual, enviar, resumo });
      if (!r) r = await pedidosSeparados(pedido, { enviar, resumo }); // o servidor ainda não foi atualizado
      esperarAte = 0;
      vezesOcupado = 0;
      if (r.versoes && window.App && App.receberVersoes) await App.receberVersoes(r.versoes); // VX2: a versão do app que esta conta recebe
      if (typeof Mudanca !== 'undefined') await Mudanca.receber(r.mudanca); // v28
      if (r.nadaNovo) { // nada mudou desde a última vez
        await Banco.gravarConfig('ultimaSync', Date.now());
        await Banco.gravarConfig('ultimoErro', null);
        const parado = relogio && !Object.keys(resumo).some(k => (Array.isArray(resumo[k]) ? resumo[k].length : resumo[k])); // VX1: nada foi nem veio
        avisar('concluido', { manual, visivel, resumo, parado });
        return resumo;
      }
      // v27: uma cópia de segurança foi restaurada no servidor: antes de receber qualquer coisa, este celular confere e manda o que falta lá
      if (r.epocaNova !== undefined) {
        await conferirComServidor(r.epocaNova);
        deNovo = Object.assign({ silencioso: true }, deNovo || {}, { manual: manual || !!(deNovo && deNovo.manual), somenteBaixar: false });
        avisar('concluido', { manual, visivel, resumo });
        return resumo;
      }
      await aplicarPerfilServidor(r);
      if (Array.isArray(r.pedidos) && window.App && App.receberPedidosRespondidos) {
        try { await App.receberPedidosRespondidos(r.pedidos); } catch (e) { /* não atrapalha a sincronização */ }
      }
      await tirarApagados(r.apagados);
      const novos = await gravarNovosEmBloco(r.lancamentos || []); // v27: celular novo: em blocos (era um por um)
      resumo.novos += novos.size;
      for (const s of r.lancamentos || []) {
        if (novos.has(s.id)) continue;
        const res = await aplicarDoServidor(s);
        if (res === 'interpretado') { resumo.interpretados++; if (s.origem === 'foto') resumo.notas++; }
        if (res === 'novo') resumo.novos++;
      }
      // veículos e gastos dos veículos (V4): primeiro os veículos, depois os gastos
      for (const s of r.veiculos || []) {
        const res = await aplicarVeiculoDoServidor(s);
        if (res === 'compartilhado' && desde) resumo.compartilhados.push(`👥 ${primeiroNome(s.dono) || 'Alguém'} compartilhou o ${s.modelo} com você.`); // (v28: entrando neste celular agora, já era compartilhado antes: sem recado)
      }
      await aplicarAcessiveis(r.acessiveis, resumo);
      const veiculosAqui = new Set((await Banco.todos('veiculos')).map(v => v.id));
      const doCarro = (r.registros || []).filter(s => veiculosAqui.has(s.veiculoId)); // (gasto de um veículo que não está neste celular: fica fora)
      const novosR = await gravarNovosEmBloco(doCarro, 'registros');
      for (const s of doCarro) {
        if (novosR.has(s.id)) continue;
        const res = await aplicarRegistroDoServidor(s);
        if (res === 'interpretado') resumo.veiculosLidos++;
      }
      // compartilhamentos (V5): com quem cada veículo da conta está compartilhado e os pendentes com ela
      if (r.compartilhamentos !== undefined) await Banco.gravarConfig('compartilhamentos', r.compartilhamentos || {});
      if (r.compartilhamentosPendentes !== undefined) await Banco.gravarConfig('compartilhamentosPendentes', r.compartilhamentosPendentes || []);
      if (r.carimbo !== undefined) await Banco.gravarConfig('carimbo', r.carimbo || ''); // v27: "nada novo" da próxima vez (só depois de guardar tudo)
      await Banco.gravarConfig('desde', r.agora);
      await Banco.gravarConfig('ultimaSync', Date.now());
      await Banco.gravarConfig('ultimoErro', null);
      if (resumo.limite) await Banco.gravarConfig('iaLimite', Date.now());
      else if (resumo.interpretados > 0 || resumo.veiculosLidos > 0) await Banco.gravarConfig('iaLimite', null);
      avisar('concluido', { manual, visivel, resumo });
      return resumo;
    } catch (e) {
      const p = await Perfil.obter();
      if (p && e instanceof Api.ErroServidor && e.codigo === 'codigo_invalido') {
        p.codigoInvalido = true;
        await Perfil.salvar(p);
      }
      if (p && p.token && e instanceof Api.ErroServidor && e.codigo === 'conta_excluida') {
        // V7: o organizador excluiu a conta. Os dados ficam no celular (se ele aceitar a pessoa de volta
        // com os dados, ela entra de novo e continua de onde parou).
        p.token = null;
        p.contaExcluida = true;
        await Perfil.salvar(p);
      }
      if (p && p.token && e instanceof Api.ErroServidor && e.codigo === 'sessao_invalida') {
        // a sessão acabou (o organizador desconectou o celular, ou a pessoa saiu da conta em outro lugar):
        // os dados ficam no celular e são enviados depois que a pessoa entrar de novo
        p.token = null;
        p.sessaoInvalida = true;
        p.mensagemSessao = e.message;
        await Perfil.salvar(p);
      }
      if (e && (e.codigo === 'ocupado' || e instanceof Api.ErroRede)) { // v27: 1, 2, 5 e depois 10 minutos (quem toca nas setas não espera)
        vezesOcupado++;
        if (e.codigo === 'ocupado') esperarAte = Date.now() + [1, 2, 5, 10][Math.min(vezesOcupado, 4) - 1] * 60000;
      } else if (e && e.codigo === 'teste_encerrado') esperarAte = Date.now() + 600000; // VX1
      await Banco.gravarConfig('ultimoErro', { quando: Date.now(), mensagem: e.message, codigo: e.codigo || '' });
      avisar(e instanceof Api.ErroRede ? 'falhou' : 'erro', { manual, visivel, mensagem: e.message, codigo: e.codigo || '' });
      return { erro: e.message, codigo: e.codigo || '' };
    } finally {
      rodando = false;
      if (deNovo) { const o = deNovo; deNovo = null; setTimeout(() => { sincronizar(o); }, 50); }
    }
  }

  // ------------------------------------------------------------------
  //  v27: um pedido só, em vez de cinco (o servidor antigo não conhece: aí vai um de cada vez, como antes)
  // ------------------------------------------------------------------
  const PARTES = () => [
    ['grupos', typeof Grupos !== 'undefined' ? Grupos : null, 'grupos'], ['lugares', typeof Lugares !== 'undefined' ? Lugares : null, 'lugares'],
    ['radar', typeof Radar !== 'undefined' ? Radar : null, 'radar'], ['contasFixas', typeof ContasFixas !== 'undefined' ? ContasFixas : null, 'contas fixas'],
    ['eventos', typeof Historico !== 'undefined' ? Historico : null, 'histórico']
  ].filter(p => p[1]);
  /** Devolve as novidades da conta (como a ação "atualizacoes"), { nadaNovo: true } ou null (servidor antigo). */
  async function pedidoUnico(pedido, { manual, enviar, resumo }) {
    const p = await Perfil.obter();
    const versao = String((p && p.versaoServidor) || '');
    if (semPedidoUnico && semPedidoUnico === versao) return null;
    const corpo = Object.assign({ contaId: (p && p.contaId) || '' }, pedido);
    const preparados = {};
    let temEnvio = false;
    for (const [nome, M] of PARTES()) {
      if (nome === 'eventos' && !enviar) continue;
      const x = await M.prepararEnvio({ enviar });
      preparados[nome] = x;
      corpo[nome] = nome === 'grupos' ? x.corpo : x;
      if (nome === 'grupos' ? x.alts.length : x.length) temEnvio = true;
    }
    const carimbo = await Banco.lerConfig('carimbo', '');
    // só pergunta se há novidade (o carimbo é o da última vez); quem toca nas setas recebe tudo de novo
    const vistos = enviar && Base.novo() ? (await Banco.lerConfig('vistosPorEnviar', [])) || [] : []; // VX2: os avisos que a pessoa já viu
    if (vistos.length) { corpo.vistos = vistos; temEnvio = true; }
    if (carimbo && pedido.desde && !temEnvio && !manual) { corpo.carimbo = carimbo; corpo.soCarimbo = true; }
    let r;
    try {
      r = await Api.chamar('sincronizar', corpo, { tempoMs: 90000 });
    } catch (e) {
      if (e instanceof Api.ErroServidor && e.codigo === 'acao_desconhecida') { semPedidoUnico = versao || '?'; return null; }
      throw e;
    }
    if (r.nadaNovo) return r;
    semPedidoUnico = '';
    if (vistos.length && r.vistos && r.vistos.ok) await Banco.gravarConfig('vistosPorEnviar', ((await Banco.lerConfig('vistosPorEnviar', [])) || []).filter(x => !vistos.includes(x)));
    const at = r.atualizacoes || {};
    if (at.ok !== false && await mudouEpoca(at)) return { epocaNova: at.epoca }; // (nada do que veio é aplicado agora)
    for (const [nome, M, rotulo] of PARTES()) {
      const x = r[nome];
      if (!x || preparados[nome] === undefined) continue;
      if (x.ok === false) { if (x.erro !== 'acao_desconhecida') resumo.erros.push(`${rotulo}: ${x.mensagem || x.erro}`); continue; }
      const res = await item(() => M.aplicarResposta(x, preparados[nome]), resumo, rotulo);
      if (nome === 'grupos' && res && res.recusados) resumo.gruposRecusados = res.recusados;
    }
    if (at.ok === false) throw new Api.ErroServidor(at.erro || 'erro', at.mensagem || 'Erro no servidor.');
    return Object.assign(at, { carimbo: r.carimbo || '' }, r.versoes ? { versoes: r.versoes } : {}, r.mudanca !== undefined ? { mudanca: r.mudanca } : {});
  }
  async function pedidosSeparados(pedido, { enviar, resumo }) {
    for (const [nome, M, rotulo] of PARTES()) {
      if (nome === 'eventos') { if (enviar) await item(() => M.enviarEventos(), resumo, rotulo); continue; }
      const res = await item(() => M.sincronizar({ enviar }), resumo, rotulo);
      if (nome === 'grupos' && res && res.recusados) resumo.gruposRecusados = res.recusados;
    }
    return Object.assign(await Api.chamar('atualizacoes', pedido, { tempoMs: 60000 }), { carimbo: '' });
  }

  /** v27: celular novo (ou muitos lançamentos de uma vez): os que ainda não estão aqui são gravados em blocos. Devolve os ids gravados. */
  async function gravarNovosEmBloco(lista, loja = 'lancamentos') {
    const feitos = new Set();
    if (lista.length < 30) return feitos;
    const aqui = new Set((await Banco.todos(loja)).map(x => x.id));
    const arqAqui = new Set((await Banco.todos('arquivos')).map(x => x.id));
    let ops = [];
    let ids = [];
    const soltar = async () => { if (ops.length) await Banco.gravarJunto(ops); ids.forEach(i => feitos.add(i)); ops = []; ids = []; };
    for (const s of lista) {
      if (aqui.has(s.id) || s.excluido) continue; // o que já está aqui segue o caminho normal (junta com o que mudou neste celular)
      const novo = { id: s.id, criadoEm: s.criadoEm || s.dataHora || Date.now(), sync: 'ok', tentouEnviar: true };
      if (loja === 'registros') copiarRegistro(novo, s); else copiarDoServidor(novo, s);
      ops.push([loja, novo]);
      ids.push(s.id);
      (Array.isArray(s.arquivos) ? s.arquivos : []).forEach((a) => {
        if (!a || !a.id || arqAqui.has(a.id)) return;
        arqAqui.add(a.id);
        ops.push(['arquivos', arquivoDoServidor(s.id, a)]);
      });
      if (ops.length >= 400) await soltar();
    }
    await soltar();
    return feitos;
  }

  /** v27: o que foi apagado de vez no servidor (30 dias nos Excluídos) sai daqui também (este celular ficou meses desligado). */
  async function tirarApagados(ids) {
    for (const id of Array.isArray(ids) ? ids : []) {
      if (await Banco.obter('lancamentos', id)) await apagarLocal(id);
      else if (await Banco.obter('registros', id)) await apagarLocal(id, 'registros');
      else if (await Banco.obter('veiculos', id)) await apagarVeiculoLocal(id);
    }
  }

  // ------------------------------------------------------------------
  //  v27: o organizador restaurou uma cópia de segurança (a "época" do servidor mudou). O que foi lançado ou mudado depois da
  //  cópia continua neste celular: ele pergunta ao servidor o que falta lá e manda de novo.
  // ------------------------------------------------------------------
  async function mudouEpoca(r) {
    if (r.epoca === undefined) return false; // servidor antigo
    const minha = await Banco.lerConfig('epoca', null);
    if (minha === r.epoca) return false;
    const desde = (await Banco.lerConfig('desde', 0)) || 0;
    if (!desde || (minha === null && !r.epoca)) { await Banco.gravarConfig('epoca', r.epoca); return false; } // celular novo, ou nunca houve restauração
    return true;
  }
  /** Marca o que falta no servidor para ir na próxima volta (e pede tudo de novo). */
  async function conferirComServidor(epoca) {
    const lancs = (await Banco.todos('lancamentos')).filter(l => (l.versaoBase || 0) > 0 && !l.excluirPendente);
    const veics = (await Banco.todos('veiculos')).filter(v => (v.versaoBase || 0) > 0 && v.meu !== false && !v.excluirPendente);
    const regs = (await Banco.todos('registros')).filter(g => (g.versaoBase || 0) > 0 && g.meu !== false && !g.excluirPendente);
    const arqs = (await Banco.todos('arquivos')).filter(a => a.enviado && a.blob && !a.remover);
    const r = await Api.chamar('conferirIds', { itens: {
      lancamentos: lancs.map(l => [l.id, l.versaoBase]), veiculos: veics.map(v => [v.id, v.versaoBase]),
      registros: regs.map(g => [g.id, g.versaoBase]), arquivos: arqs.map(a => a.id)
    } }, { tempoMs: 120000 });
    await tirarApagados(r.apagados);
    const f = r.faltam || {};
    const marcar = async (loja, ids) => {
      const ops = [];
      for (const id of ids || []) {
        const o = await Banco.obter(loja, id);
        if (!o) continue;
        if (loja === 'arquivos') o.enviado = false;
        else { o.recuperar = true; o.sync = 'pendente'; }
        delete o.recusa;
        ops.push([loja, o]);
        if (ops.length >= 300) await Banco.gravarJunto(ops.splice(0));
      }
      if (ops.length) await Banco.gravarJunto(ops);
    };
    await marcar('lancamentos', f.lancamentos);
    await marcar('veiculos', f.veiculos);
    await marcar('registros', f.registros);
    await marcar('arquivos', f.arquivos);
    // listas da conta: vai tudo (o servidor fica com o mais novo de cada um)
    const st = await Banco.lerConfig('grupos', null);
    if (st && st.objetos && Object.keys(st.objetos).length) { st.recuperar = true; await Banco.gravarConfig('grupos', st); }
    for (const chave of ['lugares', 'contasFixas']) {
      const l = await Banco.lerConfig(chave, null);
      if (Array.isArray(l) && l.length) await Banco.gravarConfig(chave, l.map(x => Object.assign({}, x, { sync: 'pendente' })));
    }
    const rd = await Banco.lerConfig('radar', null);
    if (rd && Array.isArray(rd.itens) && rd.itens.length) await Banco.gravarConfig('radar', { itens: rd.itens.map(x => Object.assign({}, x, { sync: 'pendente' })) });
    if (typeof Lugares !== 'undefined') Lugares.invalidar();
    if (typeof ContasFixas !== 'undefined') ContasFixas.invalidar();
    await Banco.gravarConfig('desde', 0);
    await Banco.gravarConfig('carimbo', '');
    await Banco.gravarConfig('epoca', epoca); // (por último: se parar no meio, confere de novo)
  }

  // ------------------------------------------------------------------
  //  v17: nada se perde
  // ------------------------------------------------------------------
  async function esperarParar(ms = 120000) {
    const limite = Date.now() + ms;
    while ((rodando || deNovo) && Date.now() < limite) await new Promise(ok => setTimeout(ok, 200));
  }
  /**
   * v17: envia agora tudo o que ainda só está neste celular, até pelos dados móveis. Só para sair da conta,
   * remover o app ou trocar de navegador. Devolve 'ok' (nada ficou faltando), 'offline' (sem internet nenhuma)
   * ou 'falhou' (o servidor não respondeu ou não aceitou algo).
   */
  async function enviarTudoAgora() {
    if (!(await pendentes({ semLeitura: true, tudo: true }))) return 'ok';
    for (let tentativa = 0; tentativa < 2; tentativa++) {
      if (conexao() === 'offline') return 'offline';
      await esperarParar();
      await sincronizar({ manual: true, silencioso: true });
      await esperarParar();
      if (!(await pendentes({ semLeitura: true, tudo: true }))) return 'ok';
    }
    return conexao() === 'offline' ? 'offline' : 'falhou';
  }
  /** v17: manda só este veículo agora (para compartilhar um veículo que ainda não foi enviado). */
  async function enviarVeiculo(id) {
    await esperarParar();
    const atual = await Banco.obter('veiculos', id);
    if (!atual || atual.excluirPendente) return false;
    if (atual.versaoBase) return true; // já está no servidor
    const enviado = Object.assign({}, atual);
    const r = await Api.chamar('salvarVeiculo', { veiculo: veiculoParaServidor(enviado) }, { tempoMs: 30000 });
    await aplicarRespostaVeiculo(enviado, r.veiculo, r.aviso);
    const depois = await Banco.obter('veiculos', id);
    return !!(depois && depois.versaoBase);
  }

  /**
   * v17: outra pessoa vai entrar neste celular (ou a conta saiu com algo que o servidor não aceitou agora):
   * o que a conta ainda não enviou fica guardado aqui, separado, e volta quando ela entrar de novo neste celular.
   */
  async function guardarDaConta(contaId) {
    if (!contaId) return 0;
    const lancs = (await Banco.todos('lancamentos')).filter(l => l.sync === 'pendente' || l.excluirPendente);
    const veics = (await Banco.todos('veiculos')).filter(v => v.sync === 'pendente' || v.excluirPendente);
    const regs = (await Banco.todos('registros')).filter(r => r.sync === 'pendente' || r.excluirPendente ||
      (r.status === 'aguardando_ia' && (r.lerVoz || r.lerNota)));
    const donos = new Set(lancs.map(l => l.id).concat(veics.map(v => v.id), regs.map(r => r.id)));
    const arqs = (await Banco.todos('arquivos')).filter(a => donos.has(a.lancamentoId) ||
      (!a.enviado && !a.remover && a.blob) || (a.remover && a.enviado));
    // os arquivos guardados vão com o dono (lançamento, gasto ou veículo), mesmo que ele já esteja no servidor
    for (const a of arqs) {
      if (donos.has(a.lancamentoId)) continue;
      donos.add(a.lancamentoId);
      const l = await Banco.obter('lancamentos', a.lancamentoId);
      if (l) { lancs.push(l); continue; }
      const r = await Banco.obter('registros', a.lancamentoId);
      if (r) { regs.push(r); continue; }
      const v = await Banco.obter('veiculos', a.lancamentoId);
      if (v) veics.push(v);
    }
    // os gastos guardados precisam do veículo (mesmo que ele já esteja no servidor)
    const faltaVeic = new Set(regs.map(r => r.veiculoId).filter(id => id && !veics.some(v => v.id === id)));
    for (const id of faltaVeic) { const v = await Banco.obter('veiculos', id); if (v) veics.push(v); }
    const st = (await Banco.lerConfig('grupos', null)) || {};
    const grupos = Object.values(st.objetos || {}).filter(o => o.pendente);
    // v27: também o que a pessoa corrigiu nas localizações, contas fixas e Radar, os pedidos do 🐞 e os eventos do histórico (o que ela começou e não salvou já fica separado por conta)
    const pend = async (chave) => { const l = await Banco.lerConfig(chave, null); return (Array.isArray(l) ? l : (l && l.itens) || []).filter(x => x && x.sync === 'pendente'); };
    const lugares = await pend('lugares');
    const contasFixas = await pend('contasFixas');
    const radar = await pend('radar');
    const melhorias = (await Banco.lerConfig('melhoriasPendentes', [])) || [];
    const eventos = (await Banco.lerConfig('histEventos', [])) || [];
    const vistos = (await Banco.lerConfig('vistosPorEnviar', [])) || []; // VX2
    const n = lancs.length + veics.length + regs.length + arqs.length + grupos.length + lugares.length + contasFixas.length + radar.length + melhorias.length + eventos.length + vistos.length;
    if (!n) return 0;
    const chave = 'guardados:' + contaId;
    const antes = (await Banco.lerConfig(chave, null)) || {};
    const juntar = (velhos, novos) => { const m = new Map((velhos || []).map(o => [o.id, o])); novos.forEach(o => m.set(o.id, o)); return [...m.values()]; };
    await Banco.gravarConfig(chave, {
      quando: Date.now(),
      lancamentos: juntar(antes.lancamentos, lancs), veiculos: juntar(antes.veiculos, veics), registros: juntar(antes.registros, regs),
      arquivos: juntar(antes.arquivos, arqs), grupos: juntar(antes.grupos, grupos),
      lugares: juntar(antes.lugares, lugares), contasFixas: juntar(antes.contasFixas, contasFixas), radar: juntar(antes.radar, radar),
      melhorias: juntar(antes.melhorias, melhorias), eventos: (antes.eventos || []).concat(eventos).slice(-50), vistos: [...new Set((antes.vistos || []).concat(vistos))].slice(-400)
    });
    return n;
  }
  /** v17: a conta entrou de novo neste celular: o que estava guardado volta (e é enviado na sincronização). */
  async function restaurarDaConta(contaId) {
    if (!contaId) return 0;
    const chave = 'guardados:' + contaId;
    const g = await Banco.lerConfig(chave, null);
    if (!g) return 0;
    const ops = [];
    for (const [loja, lista] of [['veiculos', g.veiculos], ['lancamentos', g.lancamentos], ['registros', g.registros], ['arquivos', g.arquivos]]) {
      (lista || []).forEach(o => ops.push([loja, o]));
    }
    if (ops.length) await Banco.gravarJunto(ops);
    if ((g.grupos || []).length) {
      const st = (await Banco.lerConfig('grupos', null)) || {};
      st.objetos = st.objetos || {};
      g.grupos.forEach((o) => { const atual = st.objetos[o.id]; if (!atual || (atual.alteradoEm || 0) <= (o.alteradoEm || 0)) st.objetos[o.id] = o; });
      await Banco.gravarConfig('grupos', st);
    }
    // v27: volta para a lista (o mais novo de cada um vale; o que falta vai na próxima sincronização)
    const devolver = async (k, lista, embrulhar) => {
      if (!(lista || []).length) return;
      const l = await Banco.lerConfig(k, null);
      const m = new Map((Array.isArray(l) ? l : (l && l.itens) || []).map(x => [x.id, x]));
      lista.forEach((x) => { const a = m.get(x.id); if (!a || (a.alteradoEm || 0) <= (x.alteradoEm || 0)) m.set(x.id, x); });
      await Banco.gravarConfig(k, embrulhar ? { itens: [...m.values()] } : [...m.values()]);
    };
    await devolver('lugares', g.lugares);
    await devolver('contasFixas', g.contasFixas);
    await devolver('radar', g.radar, true);
    if (typeof Lugares !== 'undefined') Lugares.invalidar();
    if (typeof ContasFixas !== 'undefined') ContasFixas.invalidar();
    if ((g.melhorias || []).length) {
      const m = (await Banco.lerConfig('melhoriasPendentes', [])) || [];
      await Banco.gravarConfig('melhoriasPendentes', m.concat(g.melhorias.filter(x => !m.some(y => y.id === x.id))));
    }
    if ((g.vistos || []).length) await Banco.gravarConfig('vistosPorEnviar', [...new Set(g.vistos.concat((await Banco.lerConfig('vistosPorEnviar', [])) || []))].slice(-400)); // VX2
    if ((g.eventos || []).length) await Banco.gravarConfig('histEventos', g.eventos.concat((await Banco.lerConfig('histEventos', [])) || []).slice(-50));
    await Banco.apagar('config', chave);
    return ops.length + ['grupos', 'lugares', 'contasFixas', 'radar', 'melhorias', 'eventos'].reduce((s, k) => s + (g[k] || []).length, 0);
  }

  function primeiroNome(n) { return String(n || '').trim().split(/\s+/)[0]; }

  return {
    sincronizar, conexao, automatico, usaDadosMoveis, definirDadosMoveis, dadosMoveisPadrao, // v18
    pendentes, apagarLocal, apagarVeiculoLocal, estaRodando: () => rodando, calcularTerceiro,
    enviarTudoAgora, enviarVeiculo, guardarDaConta, restaurarDaConta, esperarParar, // v17: nada se perde
    recusados, // v27: o que o servidor não aceitou (cartão na tela inicial)
    // usados pelo formulário do abastecimento ("Lançar por voz" e "Ler nota do posto" na hora)
    lerNotaPosto, blobParaBase64, avisosDaLeitura, lerAbastecimento, resumoDaLeitura, marcarLendo, concluirLeituraSalva,
    faltaNoAbastecimento, valoresNaoBatem // V11
  };
})();
