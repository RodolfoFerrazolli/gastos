// =====================================================================
//  VEÍCULOS (V4)
//  Cada conta cadastra os seus veículos (montadora, modelo, ano e placa)
//  e lança os gastos de cada um: abastecimento, manutenção, despesas
//  (seguro, IPVA, licenciamento, multas e outros) e uma galeria de
//  fotos. Esses gastos não aparecem no histórico da tela inicial: cada
//  veículo tem o extrato dele. Tudo vai para o servidor, então nada se
//  perde ao entrar na conta em outro celular.
//  As telas ficam uma dentro da outra; cada uma guarda no histórico do
//  navegador quais dados mostra (o "voltar" do Android volta uma tela).
//  V5: cor do veículo, compartilhamento com outras contas (o dono pode
//  tudo; quem recebe lança e mexe só no que lançou), os três valores do
//  abastecimento (dois calculam o terceiro) e o calendário das datas.
//  V6: os gastos (menos a Galeria) também aparecem na tela inicial;
//  observação no cadastro e ℹ️ com as informações do veículo; o
//  abastecimento guarda vários áudios e várias fotos (nota, bomba e
//  painel), lidos juntos pela IA numa leitura só.
// =====================================================================
const Veiculos = (() => {
  const $ = (id) => document.getElementById(id);
  const App = () => window.App; // funções do app.js (que é carregado depois deste arquivo)

  const TELAS = ['veiculos', 'veiculo-form', 'veiculo', 'v-menu', 'v-lista', 'v-registro', 'v-compartilhar', 'v-relatorio', 'v-gastos', 'v-desempenho', 'v-pneus'];
  const COMBUSTIVEIS = ['Gasolina Comum', 'Gasolina Aditivada', 'Gasolina Premium', 'Etanol Comum', 'Etanol Aditivado',
    'Diesel S10', 'Diesel S500', 'GNV'];
  // sugestões no campo "Montadora" (dá para digitar outra)
  const MONTADORAS = ['Audi', 'BMW', 'BYD', 'Caoa Chery', 'Chevrolet', 'Citroën', 'Dafra', 'Fiat', 'Ford', 'GWM', 'Harley-Davidson',
    'Honda', 'Hyundai', 'Iveco', 'JAC', 'Jeep', 'Kawasaki', 'Kia', 'Land Rover', 'Mercedes-Benz', 'Mini', 'Mitsubishi', 'Nissan',
    'Peugeot', 'Porsche', 'RAM', 'Renault', 'Royal Enfield', 'Scania', 'Shineray', 'Subaru', 'Suzuki', 'Toyota', 'Triumph',
    'Volkswagen', 'Volvo', 'Yamaha'];
  // sugestões no campo "Cor" (dá para digitar qualquer outra)
  const CORES = ['Branco', 'Preto', 'Prata', 'Cinza', 'Grafite', 'Vermelho', 'Vinho', 'Azul', 'Verde', 'Amarelo', 'Laranja',
    'Bege', 'Marrom', 'Dourado', 'Rosa', 'Roxo'];
  const TIPOS = {
    abastecimento: { icone: '⛽', nome: 'Abastecimento', novo: 'Novo abastecimento', isto: 'este abastecimento', salvo: 'Abastecimento salvo', excluir: 'Excluir abastecimento' },
    manutencao: { icone: '🔧', nome: 'Manutenção', lista: 'Manutenção', novo: 'Nova manutenção', isto: 'esta manutenção', salvo: 'Manutenção salva', excluir: 'Excluir manutenção', adicionar: '+ Adicionar manutenção', vazio: 'Nenhuma manutenção lançada.' },
    seguro: { icone: '🛡️', nome: 'Seguro', lista: 'Seguro', novo: 'Novo seguro', isto: 'este seguro', salvo: 'Seguro salvo', excluir: 'Excluir seguro', adicionar: '+ Adicionar seguro', vazio: 'Nenhum seguro lançado.' },
    ipva: { icone: '🏛️', nome: 'IPVA', lista: 'IPVA', novo: 'Pagamento do IPVA', isto: 'este pagamento do IPVA', salvo: 'Pagamento salvo', excluir: 'Excluir pagamento', adicionar: '+ Adicionar pagamento', vazio: 'Nenhum pagamento do IPVA lançado.' },
    licenciamento: { icone: '📄', nome: 'Licenciamento', lista: 'Licenciamento', novo: 'Pagamento do licenciamento', isto: 'este pagamento do licenciamento', salvo: 'Pagamento salvo', excluir: 'Excluir pagamento', adicionar: '+ Adicionar pagamento', vazio: 'Nenhum pagamento do licenciamento lançado.' },
    multa: { icone: '🚨', nome: 'Multa', lista: 'Multas', novo: 'Nova multa', isto: 'esta multa', salvo: 'Multa salva', excluir: 'Excluir multa', adicionar: '+ Adicionar multa', vazio: 'Nenhuma multa lançada.' },
    outros: { icone: '📦', nome: 'Outros', lista: 'Outros', novo: 'Outra despesa', isto: 'esta despesa', salvo: 'Despesa salva', excluir: 'Excluir despesa', adicionar: '+ Adicionar despesa', vazio: 'Nenhuma despesa lançada.' },
    galeria: { icone: '📷', nome: 'Galeria', lista: 'Galeria', novo: 'Galeria', isto: 'este item da galeria (com as fotos)', salvo: 'Galeria salva', excluir: 'Excluir da galeria', adicionar: '+ Adicionar', vazio: 'Nenhuma foto na galeria ainda.' }
  };
  const TEM_KM = new Set(['abastecimento', 'manutencao']);
  const TEM_LOCAL = new Set(['abastecimento', 'manutencao', 'galeria']);
  const KM_MAXIMO = 1000000;
  // fotos do abastecimento (V6): da nota, da bomba e do painel; o QR Code da nota é procurado em todas
  const OPCOES_NOTA_POSTO = { lerQr: true, ladoMaximo: 2400, qualidade: 0.8, tituloCamera: 'Foto do abastecimento', titulo: 'Foto do abastecimento' };
  const OPCOES_FOTO_VEICULO = { tituloCamera: 'Foto do veículo', titulo: 'Foto do veículo' };
  const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  // campo da tela -> campo do gasto (o que a pessoa mexe deixa de ser "automático" e a IA não troca)
  const CAMPO = {
    'vr-combustivel': 'combustivel', 'vr-tanque': 'tanqueCheio', 'vr-km': 'hodometro', 'vr-preco': 'precoLitro', 'vr-valor': 'valor',
    'vr-litros': 'litros', 'vr-data': 'data', 'vr-pagamento': 'formaPagamento', 'vr-local': 'local', 'vr-descricao': 'descricao'
  };
  // abastecimento: valor do litro × litros = valor total (campo da tela -> campo do gasto)
  const TRES = { 'vr-preco': 'precoLitro', 'vr-litros': 'litros', 'vr-valor': 'valor' };
  const ID_TRES = { precoLitro: 'vr-preco', litros: 'vr-litros', valor: 'vr-valor' };

  // ------------------------------------------------------------------
  //  Utilidades
  // ------------------------------------------------------------------
  const esc = (s) => App().esc(s);
  const brl = (v) => App().brl(v);
  const toast = (m, ms) => App().toast(m, ms);
  function hoje() { return App().chaveDia(Date.now()); }
  function dataCurta(d) {
    const p = String(d || '').split('-');
    return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : '';
  }
  function rotuloMes(chave) {
    const [a, m] = String(chave).split('-');
    return MESES[Number(m) - 1] ? `${MESES[Number(m) - 1]} de ${a}` : '';
  }
  const NUM_FMT = {}; // formatadores guardados (v17)
  function numFmt(casas) {
    const k = casas == null ? 'n' : casas;
    return NUM_FMT[k] || (NUM_FMT[k] = casas == null ? new Intl.NumberFormat('pt-BR')
      : new Intl.NumberFormat('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }));
  }
  function fmtNum(n, casas) { return numFmt(casas).format(Number(n)); }
  function fmtKm(n) { return numFmt().format(Number(n)) + ' km'; }
  function brl3(v) { return 'R$\u00a0' + fmtNum(v, 3); } // valor do litro, com 3 casas
  function unidade(comb) { return comb === 'GNV' ? 'm³' : 'L'; }
  function nomeVeiculo(v) { return `${v.modelo} · ${v.placa}`; }
  /** O veículo é da conta (e não compartilhado com ela por outra pessoa)? */
  function ehMeu(v) { return !!v && v.meu !== false; }
  /** Quem pode mudar um gasto: quem lançou e o dono do veículo. */
  function podeAlterar(r, v) { return r.meu !== false || ehMeu(v); }
  function primeiroNome(n) { return String(n || '').trim().split(/\s+/)[0]; }
  /** Quem lançou: o primeiro nome; de uma conta que o organizador excluiu (V7): "Maria (conta excluída)". */
  function autorDe(participante) {
    const p = String(participante || '').trim();
    const excluida = /\(conta exclu[íi]da\)\s*$/i.test(p);
    const nome = primeiroNome(p.replace(/\(conta exclu[íi]da\)\s*$/i, ''));
    return nome && excluida ? nome + ' (conta excluída)' : nome;
  }
  async function compartilhamentosDe(veiculoId) {
    const m = (await Banco.lerConfig('compartilhamentos', {})) || {};
    return m[veiculoId] || [];
  }
  /**
   * Os três valores do abastecimento não batem? (litro × litros ≠ total)
   * Aceita alguns centavos de diferença, mais o arredondamento das 3 casas do litro e dos litros.
   */
  function difValores(preco, litros, total) {
    const p = Number(preco);
    const l = Number(litros);
    const t = Number(total);
    if (!(p > 0 && l > 0 && t > 0)) return null;
    const conta = Math.round(p * l * 100) / 100;
    const dif = Math.round((t - conta) * 100) / 100;
    return Math.abs(dif) > 0.05 + 0.0005 * (l + p) ? { conta, dif } : null;
  }
  function textoDifValores(p, l, t, comb) {
    const d = difValores(p, l, t);
    if (!d) return '';
    const u = unidade(comb);
    return `${brl3(p)} × ${fmtNum(l, 3)} ${u} = ${brl(d.conta)}, mas o valor total está ${brl(t)} ` +
      `(${d.dif > 0 ? 'sobram' : 'faltam'} ${brl(Math.abs(d.dif))}).`;
  }
  function primeiraLinha(t) { return String(t || '').split('\n')[0].trim(); }
  const arred2 = (n) => Math.round(Number(n) * 100) / 100;
  /** V11: total da bomba (litros × preço) = valor pago + desconto. */
  function totalBomba(r) { return r.valor != null ? arred2(Number(r.valor) + (Number(r.desconto) > 0 ? Number(r.desconto) : 0)) : null; }
  /** V11: nome da manutenção: o nome que a pessoa deu; sem nome, o 1º item "e mais N itens". */
  function nomeManutencao(r) {
    if (r.descricao) return primeiraLinha(r.descricao);
    const it = (r.itens || []).filter(i => i && i.nome);
    if (!it.length) return TIPOS.manutencao.nome;
    return it[0].nome + (it.length > 1 ? ' e mais ' + App().plural(it.length - 1, '1 item', '# itens') : '');
  }
  /** V11: número digitado com vírgula (aceita negativo: um desconto como item). */
  function lerNumBr(t, casas = 2) {
    let x = String(t == null ? '' : t).trim().replace(/[R$\s]/g, '');
    if (!x) return null;
    if (x.includes(',')) x = x.replace(/\./g, '').replace(',', '.');
    const n = Number(x);
    const f = Math.pow(10, casas);
    return isFinite(n) ? Math.round(n * f) / f : null;
  }
  function numParaCampo(v, casas = 2) {
    if (v == null || isNaN(v)) return '';
    const tres = casas > 2 && Math.abs(Math.round(v * 100) - v * 100) > 1e-6;
    return Number(v).toFixed(tres ? 3 : 2).replace('.', ',');
  }
  function semAcento(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim(); }
  function maiuscula(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  /** "ABC1D23" (Mercosul) ou "ABC-1234" (antiga); '' se não for placa. */
  function normalizarPlaca(v) {
    const s = String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (/^[A-Z]{3}\d{4}$/.test(s)) return s.slice(0, 3) + '-' + s.slice(3);
    if (/^[A-Z]{3}\d[A-Z]\d{2}$/.test(s)) return s;
    return '';
  }
  function normalizarMontadora(v) {
    const t = String(v || '').replace(/\s+/g, ' ').trim();
    return MONTADORAS.find(m => semAcento(m) === semAcento(t)) || t;
  }
  function normalizarCor(v) {
    const t = String(v || '').replace(/\s+/g, ' ').trim().slice(0, 40);
    return CORES.find(c => semAcento(c) === semAcento(t)) || (t ? maiuscula(t) : '');
  }
  /** Ordem dos gastos: pela data e, no mesmo dia, pela hora em que foram lançados. */
  /** Ordem dos gastos: data; no mesmo dia (não há hora), o km do painel; depois, a ordem em que foram lançados (V11). */
  function compararData(a, b) {
    const d = String(a.data || '').localeCompare(String(b.data || ''));
    if (d) return d;
    if (a.hodometro != null && b.hodometro != null && a.hodometro !== b.hodometro) return a.hodometro - b.hodometro;
    return (a.criadoEm || 0) - (b.criadoEm || 0);
  }
  function totalDe(regs) {
    return Math.round(regs.reduce((s, r) => s + (r.tipo !== 'galeria' && r.valor > 0 ? Number(r.valor) : 0), 0) * 100) / 100;
  }
  function meiosVeiculo(meios) {
    const lista = (meios || []).slice();
    if (!lista.some(m => /boleto/i.test(m))) lista.push('Boleto');
    return lista;
  }
  /** v17: o envio fica em segundo plano (no Wi-Fi, sozinho): sem "salvo no celular… toque nas setas". */
  function toastSalvo(msg) { toast(msg + '.'); }

  // ---- valores digitados como numa calculadora: 6 -> 0,006 -> 0,061 -> 0,619 -> 6,199 ----
  const MAX_DIGITOS = { 2: 9, 3: 6 }; // até R$ 9.999.999,99 e R$ 999,999 o litro
  function textoMascara(digitos, casas) {
    const d = String(digitos).padStart(casas + 1, '0');
    const inteiros = d.slice(0, d.length - casas).replace(/^0+(?=\d)/, '');
    return inteiros.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + d.slice(d.length - casas);
  }
  function paraMascara(v, casas) {
    if (v == null || v === '' || isNaN(v) || Number(v) <= 0) return '';
    return textoMascara(String(Math.round(Number(v) * Math.pow(10, casas))), casas);
  }
  function daMascara(input) {
    if (!input) return null;
    const d = input.value.replace(/\D/g, '');
    if (!d || !Number(d)) return null;
    return Number(d) / Math.pow(10, Number(input.dataset.casas || 2));
  }
  function fimDoCampo(input) {
    const n = input.value.length;
    try { input.setSelectionRange(n, n); } catch (e) { /* campo sem cursor */ }
  }
  function caixaRegistradora(input) {
    const casas = Number(input.dataset.casas || 2);
    const maximo = MAX_DIGITOS[casas] || 9;
    const formatar = (d) => {
      d = d.replace(/\D/g, '').replace(/^0+/, '').slice(0, maximo);
      input.value = d ? textoMascara(d, casas) : '';
      fimDoCampo(input);
    };
    // o número sempre entra pela direita e o "apagar" tira o último, onde quer que esteja o cursor;
    // num valor que o app pôs sozinho (calculado ou sugerido), o primeiro toque começa do zero (V5)
    input.addEventListener('beforeinput', (e) => {
      const semSelecao = input.selectionStart === input.selectionEnd;
      const doZero = input.dataset.substituir === '1';
      if (e.inputType === 'insertText' && e.data != null && semSelecao) {
        e.preventDefault();
        const novos = e.data.replace(/\D/g, '');
        if (!novos) return;
        delete input.dataset.substituir;
        formatar((doZero ? '' : input.value) + novos);
      } else if ((e.inputType === 'deleteContentBackward' || e.inputType === 'deleteContentForward') && semSelecao) {
        e.preventDefault();
        delete input.dataset.substituir;
        formatar(doZero ? '' : input.value.replace(/\D/g, '').slice(0, -1));
      } else {
        return; // colar, apagar uma seleção, teclados que compõem o texto: o "input" abaixo arruma
      }
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    input.addEventListener('input', () => formatar(input.value));
    ['focus', 'click'].forEach(ev => input.addEventListener(ev, () => setTimeout(() => fimDoCampo(input), 0)));
  }
  // ---- hodômetro: só números inteiros, até 1.000.000, com o ponto do milhar ----
  function mascaraKm(input) {
    input.addEventListener('input', () => {
      let d = input.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 7);
      if (Number(d) > KM_MAXIMO) { d = d.slice(0, 6); toast('O hodômetro vai até 1.000.000 km.'); }
      input.value = d ? Number(d).toLocaleString('pt-BR') : '';
      fimDoCampo(input);
    });
  }
  function daKm(input) {
    const d = input ? input.value.replace(/\D/g, '') : '';
    return d ? Number(d) : null;
  }
  function textoKm(n) { return n == null || n === '' ? '' : numFmt().format(Number(n)); }

  // ------------------------------------------------------------------
  //  Dados guardados no celular
  // ------------------------------------------------------------------
  async function veiculoAtivo(id) {
    const v = id ? await Banco.obter('veiculos', id) : null;
    return v && !v.excluirPendente ? v : null;
  }
  async function listaVeiculos() {
    return (await Banco.todos('veiculos')).filter(v => !v.excluirPendente)
      .sort((a, b) => semAcento(a.modelo).localeCompare(semAcento(b.modelo)) || String(a.placa).localeCompare(String(b.placa)));
  }
  async function gastosDo(veiculoId) {
    return (await Banco.porIndice('registros', 'veiculoId', veiculoId)).filter(r => !r.excluirPendente);
  }
  async function arquivosDe(ids) {
    const quero = new Set(ids);
    const por = {};
    (await Banco.todos('arquivos')).forEach((a) => {
      if (quero.has(a.lancamentoId) && !a.remover) (por[a.lancamentoId] = por[a.lancamentoId] || []).push(a);
    });
    return por;
  }

  /**
   * ⚠️ dos gastos com hodômetro: 'sem' (não informado) ou 'ordem' (km menor que o do gasto anterior).
   * Quando dois vizinhos não combinam, o aviso fica no que foi lançado por último (o que a pessoa
   * salvou mesmo com o aviso); corrigindo qualquer um dos dois, o aviso some.
   */
  function analisarKm(regs) {
    const res = new Map();
    const comKm = regs.filter(r => TEM_KM.has(r.tipo)).sort(compararData);
    comKm.forEach((r) => { if (r.hodometro == null && r.status !== 'aguardando_ia') res.set(r.id, 'sem'); });
    const lista = comKm.filter(r => r.hodometro != null);
    for (let i = 1; i < lista.length; i++) {
      const ant = lista[i - 1];
      const atual = lista[i];
      if (atual.hodometro < ant.hodometro) res.set(((atual.criadoEm || 0) >= (ant.criadoEm || 0) ? atual : ant).id, 'ordem');
    }
    return res;
  }

  // ------------------------------------------------------------------
  //  Navegação entre as telas dos veículos
  // ------------------------------------------------------------------
  const rolagens = {}; // posição da lista de cada tela, para voltar no mesmo lugar
  const chaveRolagem = (tela, dados) => tela + '|' + JSON.stringify(dados || {});
  const dadosAtuais = () => App().dadosTela() || {};
  let navegando = false;

  function ehTela(nome) { return TELAS.includes(nome); }

  /** Monta a tela com os dados; devolve false se o que ela mostraria não existe mais (ex.: veículo excluído). */
  async function preparar(tela, dados) {
    dados = dados || {};
    switch (tela) {
      case 'veiculos': return renderVeiculos();
      case 'veiculo-form': return prepararFormVeiculo(dados.veiculoId || null);
      case 'veiculo': return renderVeiculo(dados.veiculoId);
      case 'v-menu': return renderMenu(dados.veiculoId, dados.menu);
      case 'v-lista': return renderLista(dados.veiculoId, dados.tipo);
      case 'v-registro': return prepararRegistro(dados);
      case 'v-compartilhar': return renderCompartilhar(dados.veiculoId);
      case 'v-relatorio': case 'v-gastos': case 'v-desempenho': return Relatorio.preparar(tela, dados); // V7 (relatorio.js)
      case 'v-pneus': return Pneus.preparar(dados); // V12 (pneus.js)
      default: return false;
    }
  }

  /** Abre uma tela "por cima" da atual (ganha uma entrada no histórico). */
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

  /** Volta para uma tela que já estava no histórico (chamado pelo "voltar"). */
  async function mostrar(tela, dados) {
    if (!(await preparar(tela, dados))) { history.back(); return; } // não existe mais: volta mais uma tela
    App().mostrarTela(tela, { empilhar: false, dados: dados || {} });
    const y = rolagens[chaveRolagem(tela, dados)];
    if (y) window.scrollTo(0, y);
  }

  /** Antes de sair de uma tela: confirma se há alterações não salvas. */
  async function podeSair() {
    const tela = App().telaAtual();
    if (tela === 'v-registro' && VR) {
      const mudou = VR.alterado || VR.fotosNovas.length || VR.audiosNovos.length || Gravador.gravando();
      if (mudou && !(await App().confirmar('Descartar as alterações deste lançamento?', 'Descartar', 'Continuar editando'))) return false;
      if (Gravador.gravando()) { clearInterval(VR.relogio); Gravador.cancelar(); }
      VR.token = null; // a resposta da IA que ainda chegar é ignorada
      VR.alterado = false;
      VR.fotosNovas = [];
      VR.audiosNovos = [];
      Rascunho.apagar(); // v17: descartou (ou não mudou nada): o rascunho sai
      return true;
    }
    if (tela === 'veiculo-form' && (VF.alterado || VF.fotosNovas.length)) {
      const ok = await App().confirmar('Descartar as alterações do veículo?', 'Descartar', 'Continuar editando');
      if (ok) { VF.alterado = false; VF.fotosNovas = []; VF.removerIds = []; Rascunho.apagar(); }
      return ok;
    }
    if (tela === 'veiculo-form') Rascunho.apagar(); // v17: não mudou nada
    return true;
  }

  /** Terminou uma sincronização: as listas abertas mostram o que chegou. */
  async function aoSincronizar() {
    const tela = App().telaAtual();
    if (!['veiculos', 'veiculo', 'v-menu', 'v-lista', 'v-compartilhar', 'v-relatorio', 'v-gastos', 'v-desempenho', 'v-pneus'].includes(tela) || navegando) return;
    const y = window.scrollY;
    if (!(await preparar(tela, dadosAtuais()))) { history.back(); return; } // o veículo foi excluído em outro celular
    if (App().telaAtual() === tela) window.scrollTo(0, y);
  }

  // ------------------------------------------------------------------
  //  Lista dos veículos
  // ------------------------------------------------------------------
  async function renderVeiculos() {
    const vs = await listaVeiculos();
    const totais = {};
    (await Banco.todos('registros')).forEach((r) => {
      if (!r.excluirPendente && r.tipo !== 'galeria' && r.valor > 0) totais[r.veiculoId] = (totais[r.veiculoId] || 0) + Number(r.valor);
    });
    const perfil = await Perfil.obter();
    const comp = (await Banco.lerConfig('compartilhamentos', {})) || {};
    const pendentes = (await Banco.lerConfig('compartilhamentosPendentes', [])) || [];
    let html = perfil && perfil.servidorSemVeiculos
      ? '<div class="alerta-caixa laranja">O servidor ainda não foi atualizado para a versão 4. Os veículos e os gastos deles ficam guardados neste celular e são enviados depois que o organizador atualizar o servidor.</div>'
      : '';
    // compartilhamento pendente: a pessoa já tem um veículo com a mesma placa (precisa excluir o dela para receber)
    pendentes.forEach((p) => {
      const dele = vs.find(v => ehMeu(v) && v.placa === p.placa);
      const quem = esc(primeiroNome(p.dono) || 'Alguém');
      const carro = `<b>${esc(p.modelo || p.veiculo)} (${esc(p.placa)})</b>`;
      html += '<div class="alerta-caixa laranja coluna aviso-pendente">' + (dele
        ? `<div>👥 ${quem} compartilhou o ${carro} com você, mas você já tem um veículo com essa placa. ` +
          'Para receber o compartilhamento, exclua o seu veículo (os gastos dele também são excluídos). Até lá, ele fica pendente.</div>'
        : `<div>👥 ${quem} compartilhou o ${carro} com você. Ele aparece aqui depois da próxima sincronização.</div>`) +
        '<div class="linha-botoes">' +
        (dele ? `<button class="botao pequeno" type="button" data-acao="abrir-meu" data-id="${esc(dele.id)}">Abrir o meu veículo</button>` : '') +
        `<button class="botao pequeno" type="button" data-acao="recusar" data-id="${esc(p.veiculoId)}">Recusar</button></div></div>`;
    });
    // sem veículo: só o botão "Adicionar veículo"
    html += vs.map((v) => {
      const meta = [esc(v.placa)];
      if (v.cor) meta.push(esc(v.cor));
      if (!ehMeu(v)) meta.push(`👥 de ${esc(primeiroNome(v.dono) || 'outra conta')}`);
      else if ((comp[v.id] || []).length) meta.push('👥 compartilhado');
      if (ehMeu(v) && !v.cor) meta.push('<span class="aviso-km">⚠️ sem cor</span>');
      return `<div class="cartao" data-veiculo="${esc(v.id)}" role="button">` +
        `<div class="corpo"><div class="desc">${iconeVeiculo(v)} ${esc(v.modelo)}</div><div class="meta">${meta.join(' · ')}</div></div>` +
        `<div class="direita"><span class="valor">${brl(Math.round((totais[v.id] || 0) * 100) / 100)}</span>` +
        '</div></div>'; // v17: sem a etiqueta "Na fila"
    }).join('');
    $('vc-lista').innerHTML = html;
    return true;
  }

  /** Entrar em Veículos (pelo "+" da tela inicial): veículo da conta sem cor ganha um aviso, toda vez (não bloqueia). */
  async function abrirLista() {
    await ir('veiculos', {});
    if (App().telaAtual() !== 'veiculos') return;
    const semCor = (await listaVeiculos()).filter(v => ehMeu(v) && !v.cor);
    if (!semCor.length) return;
    const nomes = semCor.map(v => `${v.modelo} (${v.placa})`);
    const msg = semCor.length === 1
      ? `🎨 O ${nomes[0]} está sem a cor. Agora a cor do veículo é obrigatória: complete o cadastro.`
      : `🎨 Estes veículos estão sem a cor: ${nomes.join(', ')}. Agora a cor do veículo é obrigatória: complete o cadastro deles.`;
    const sim = semCor.length === 1 ? 'Informar a cor' : `Começar pelo ${semCor[0].modelo}`;
    if (await App().confirmar(msg, sim, 'Agora não') && App().telaAtual() === 'veiculos') ir('veiculo-form', { veiculoId: semCor[0].id });
  }

  /** Quem recebeu um compartilhamento pendente pode recusar (o veículo não aparece para ela). */
  async function recusarPendente(veiculoId) {
    const p = ((await Banco.lerConfig('compartilhamentosPendentes', [])) || []).find(x => x.veiculoId === veiculoId);
    if (!p) return;
    if (!(await App().confirmar(`Recusar o ${p.modelo} (${p.placa}) que ${primeiroNome(p.dono) || 'a pessoa'} compartilhou com você?`, 'Recusar', 'Cancelar'))) return;
    if (Sync.conexao() === 'offline') { toast('Sem internet. Para recusar, o celular precisa estar conectado.'); return; }
    try {
      await Api.chamar('sairCompartilhamento', { veiculoId }, { tempoMs: 20000 });
    } catch (e) {
      toast(App().mensagemErroGeral(e), 5000);
      return;
    }
    const resto = ((await Banco.lerConfig('compartilhamentosPendentes', [])) || []).filter(x => x.veiculoId !== veiculoId);
    await Banco.gravarConfig('compartilhamentosPendentes', resto);
    toast('Compartilhamento recusado.');
    if (App().telaAtual() === 'veiculos') renderVeiculos();
  }

  // ------------------------------------------------------------------
  //  Cadastro do veículo
  // ------------------------------------------------------------------
  const VF = { id: null, alterado: false, existentes: [], fotosNovas: [], removerIds: [], tanqueBusca: { chave: '', res: null } }; // V10: fotos do veículo

  async function prepararFormVeiculo(id) {
    let v = null;
    if (id) {
      v = await veiculoAtivo(id);
      if (!v || !ehMeu(v)) return false; // compartilhado: só o dono altera o cadastro
    }
    VF.id = id;
    VF.alterado = false;
    VF.aberto = v ? { montadora: v.montadora || '', modelo: v.modelo || '', ano: v.ano || null, placa: v.placa || '', cor: v.cor || '', observacao: v.observacao || '',
      tanque: v.tanque || null, tipo: v.tipo === 'moto' ? 'moto' : 'carro' } : null; // v27
    $('vf-titulo').textContent = v ? 'Editar veículo' : 'Novo veículo';
    $('vf-montadora').value = v ? v.montadora || '' : '';
    $('vf-modelo').value = v ? v.modelo || '' : '';
    $('vf-ano').value = v && v.ano ? String(v.ano) : '';
    $('vf-placa').value = v ? v.placa || '' : '';
    $('vf-cor').value = v ? v.cor || '' : '';
    $('vf-obs').value = v ? v.observacao || '' : '';
    $('vf-tanque').value = v && Number(v.tanque) > 0 ? fmtNum(v.tanque, v.tanque % 1 ? 1 : 0) : ''; // V12
    marcarTipo(v && v.tipo === 'moto' ? 'moto' : 'carro'); // V15
    VF.tanqueBusca = { chave: v ? chaveBuscaTanque(v.montadora, v.modelo, v.ano) : '', res: null };
    $('vf-tanque-res').innerHTML = '';
    contarLetrasObs();
    VF.existentes = v ? (await Banco.porIndice('arquivos', 'lancamentoId', v.id)).filter(a => a.tipo === 'foto' && !a.remover) : [];
    VF.fotosNovas = [];
    VF.removerIds = [];
    VF.rascId = id || novoId(); // v17: o rascunho do cadastro
    renderFotosVeiculo();
    Rascunho.comecar(rascunhoVeiculo()); // v17: o que for preenchido fica guardado sozinho
    // veículo de antes da V5, sem a cor: o campo já aparece marcado
    $('vf-erro').textContent = v && !v.cor ? 'Falta a cor do veículo.' : '';
    $('vf-cor').classList.toggle('falta', !!(v && !v.cor));
    $('vf-excluir').classList.toggle('oculto', !v);
    return true;
  }

  // V15: carro ou moto
  function marcarTipo(t) {
    VF.tipo = t === 'moto' ? 'moto' : 'carro';
    document.querySelectorAll('#vf-tipo [data-tipo]').forEach((b) => { const on = b.dataset.tipo === VF.tipo; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    $('vf-tipo-dica').classList.toggle('oculto', VF.tipo !== 'moto');
  }
  const iconeVeiculo = (v) => (v && v.tipo === 'moto' ? '🏍️' : '🚗');

  async function salvarVeiculo() {
    const erro = (m) => { $('vf-erro').textContent = m; };
    const montadora = normalizarMontadora($('vf-montadora').value);
    const modelo = $('vf-modelo').value.replace(/\s+/g, ' ').trim();
    const anoTexto = $('vf-ano').value.trim();
    const ano = Number(anoTexto);
    const anoMaximo = new Date().getFullYear() + 1;
    const placa = normalizarPlaca($('vf-placa').value);
    const cor = normalizarCor($('vf-cor').value);
    const observacao = $('vf-obs').value.trim().slice(0, 1000);
    const tanque = lerNumBr($('vf-tanque').value, 1); // V12
    if (!montadora) return erro('Informe a montadora.');
    if (!modelo) return erro('Informe o modelo.');
    if (!/^\d{4}$/.test(anoTexto) || ano < 1900 || ano > anoMaximo) return erro(`Informe o ano com 4 números (de 1900 a ${anoMaximo}).`);
    if (!placa) return erro('Placa inválida. Use o formato ABC1D23 (Mercosul) ou ABC-1234.');
    if (!cor) return erro('Informe a cor do veículo.');
    if ($('vf-tanque').value.trim() && !(tanque >= 5 && tanque <= 2000)) return erro('Confira a capacidade do tanque (em litros, ex.: 54).');
    const repetida = (await listaVeiculos()).find(x => x.id !== VF.id && x.placa === placa);
    if (repetida && ehMeu(repetida)) return erro(`Você já cadastrou um veículo com a placa ${placa} (${repetida.modelo}).`);
    if (repetida) return erro(`O veículo com a placa ${placa} (${repetida.modelo}) já está na sua lista: ${primeiroNome(repetida.dono) || 'outra pessoa'} compartilhou com você.`);
    const agora = Date.now();
    let v = VF.id ? await Banco.obter('veiculos', VF.id) : null;
    if (VF.id && (!v || v.excluirPendente)) { toast('Este veículo não existe mais.'); VF.alterado = false; App().voltar(); return; }
    if (!v) v = { id: VF.rascId || novoId(), criadoEm: agora, versaoBase: 0 }; // v17: o id é o do rascunho
    const campos = { montadora, modelo, ano, placa, cor, observacao, tanque: tanque || null, tipo: VF.tipo === 'moto' ? 'moto' : 'carro' };
    if (VF.id) juntarComSalvo(campos, VF.aberto, v, Object.keys(campos)); // v27: só o que mudou aqui entra por cima do que está guardado agora
    Object.assign(v, campos, { alteradoEm: agora, salvoEm: agora, sync: 'pendente' });
    delete v.recusa;
    const botao = $('vf-salvar');
    botao.disabled = true;
    try {
      // v17: o veículo e as fotos vão juntos, numa gravação só (ou tudo, ou nada), gravada de verdade no celular
      const ops = [['veiculos', v]];
      // V10: fotos do veículo (o "lancamentoId" do arquivo é o ID do veículo)
      const agoraF = Date.now();
      VF.fotosNovas.forEach((f, i) => ops.push(['arquivos', { id: f.id, lancamentoId: v.id, tipo: 'foto', mime: 'image/jpeg', blob: f.blob, tamanho: f.blob.size, criadoEm: agoraF + i, enviado: false }]));
      for (const id of VF.removerIds) {
        const a = await Banco.obter('arquivos', id);
        if (!a) continue;
        if (a.enviado) { a.remover = true; ops.push(['arquivos', a]); } else ops.push(['apagar', 'arquivos', id]);
      }
      await Banco.gravarJunto(ops);
      VF.fotosNovas = [];
      VF.removerIds = [];
    } catch (e) {
      App().erroAoGravar(e);
      return;
    } finally {
      botao.disabled = false;
    }
    Rascunho.apagar(); // v17
    toastSalvo(VF.id ? 'Veículo salvo' : 'Veículo cadastrado');
    VF.alterado = false;
    App().voltar();
    App().agendarSync(800);
  }

  // ---- V12: capacidade do tanque (a IA pesquisa na internet; mostra as fontes) ----
  function chaveBuscaTanque(montadora, modelo, ano) {
    const m = String(montadora || '').trim().toLowerCase();
    const mo = String(modelo || '').trim().toLowerCase();
    return m && mo && /^\d{4}$/.test(String(ano || '')) ? [m, mo, ano].join('|') : '';
  }
  let relogioTanque = null;
  function agendarBuscaTanque() {
    clearTimeout(relogioTanque);
    relogioTanque = setTimeout(() => {
      const chave = chaveBuscaTanque($('vf-montadora').value, $('vf-modelo').value, $('vf-ano').value);
      // sozinha: só quando o campo está vazio e o carro mudou
      if (!chave || chave === VF.tanqueBusca.chave || $('vf-tanque').value.trim() || App().telaAtual() !== 'veiculo-form') return;
      buscarTanque(false);
    }, 1500);
  }
  async function buscarTanque(pediu) {
    const montadora = normalizarMontadora($('vf-montadora').value);
    const modelo = $('vf-modelo').value.replace(/\s+/g, ' ').trim();
    const ano = $('vf-ano').value.trim();
    const res = $('vf-tanque-res');
    // V16: basta o que a pessoa escreveu (ex.: "Chevrolet Classic 2014"), mesmo sem todos os campos
    const texto = [montadora, modelo, /^\d{4}$/.test(ano) ? ano : ''].filter(Boolean).join(' ');
    const chave = chaveBuscaTanque(montadora, modelo, ano) || (pediu && (modelo || montadora) && texto.length >= 4 ? 'txt|' + texto.toLowerCase() : '');
    if (!chave) { if (pediu) res.innerHTML = '<div class="cap-res">Escreva pelo menos o modelo (ex.: Classic) para buscar. Com a montadora e o ano, fica mais certo.</div>'; return; }
    if (Sync.conexao() === 'offline') { if (pediu) res.innerHTML = '<div class="cap-res">Sem internet agora. Digite os litros ou busque depois.</div>'; return; }
    VF.tanqueBusca = { chave, res: null };
    const nome = texto;
    res.innerHTML = `<div class="cap-res"><span class="gira-peq" aria-hidden="true"></span> Procurando a capacidade do tanque do ${esc(nome)}…</div>`;
    const b = $('vf-buscar-tanque');
    b.disabled = true;
    let r;
    try {
      r = await Api.chamar('buscarTanque', { montadora, modelo, ano: Number(ano) || '', texto, tipo: VF.tipo === 'moto' ? 'moto' : 'carro' }, { tempoMs: 60000 });
    } catch (e) {
      if (VF.tanqueBusca.chave === chave) res.innerHTML = `<div class="cap-res">${esc(e.codigo === 'acao_desconhecida' ? 'O servidor ainda não tem a busca (precisa atualizar o servidor).' : e.message || 'Não foi possível buscar agora.')} Digite os litros, se souber.</div>`;
      return;
    } finally {
      b.disabled = false;
    }
    if (VF.tanqueBusca.chave !== chave || App().telaAtual() !== 'veiculo-form') return;
    VF.tanqueBusca.res = r;
    b.textContent = '🔎 Buscar de novo';
    if (!(r.litros > 0)) {
      res.innerHTML = `<div class="cap-res">Não achei a capacidade do tanque do ${esc(nome)}.${r.motivo ? ' <small>' + esc(r.motivo) + '</small>' : ''} ` +
        'Se souber, digite os litros (ela está no manual do veículo).</div>';
      return;
    }
    const fontes = (r.fontes || []).map(f => `<b>${esc(f)}</b>`);
    const listaF = fontes.length < 2 ? fontes.join('') : fontes.slice(0, -1).join(', ') + ' e ' + fontes[fontes.length - 1];
    let h = `<div class="cap-res"><div class="cap-top"><b>${fmtNum(r.litros, r.litros % 1 ? 1 : 0)} litros</b> · ${esc(nome)}</div>` +
      (fontes.length ? `<div class="cap-fontes">${fontes.length === 1 ? 'Fonte' : 'Fontes'}: ${listaF}.</div>` : '') +
      (r.nota ? `<div class="cap-fontes">${esc(r.nota)}</div>` : '');
    if (r.estimativa) { // V16: sem a pesquisa na internet, a IA respondeu com o que sabe
      h += `<div class="cap-aviso">⚠️ <b>Estimativa da IA, confira.</b> ${esc(r.motivo || 'A pesquisa na internet não funcionou agora.')} ` +
        'Se tiver o manual, confira lá.</div>';
    } else {
      h += r.oficial ? `<div class="cap-ok">✓ Está no site oficial da ${esc(montadora || 'montadora')}.</div>`
        : `<div class="cap-aviso">⚠️ Não achei no site da ${esc(montadora || 'montadora')} (fonte oficial). Se tiver o manual do carro, confira lá.</div>`;
    }
    // compara com o maior abastecimento já lançado neste veículo
    if (VF.id) {
      const maior = (await gastosDo(VF.id)).filter(x => x.tipo === 'abastecimento' && x.combustivel !== 'GNV' && Number(x.litros) > 0)
        .sort((a, b) => Number(b.litros) - Number(a.litros))[0];
      if (maior) {
        h += Number(maior.litros) <= r.litros * 1.1
          ? `<div class="cap-ok">✓ Combina com os seus abastecimentos: o maior foi de ${fmtNum(maior.litros, 1)} L (${dataCurta(maior.data)}).</div>`
          : `<div class="cap-aviso">⚠️ Um abastecimento seu foi de ${fmtNum(maior.litros, 1)} L (${dataCurta(maior.data)}), mais do que cabe. Confira a capacidade ou esse abastecimento.</div>`;
      }
    }
    h += `<div class="cap-bts"><button class="botao pequeno primario" type="button" id="vf-usar-tanque">Usar ${fmtNum(r.litros, r.litros % 1 ? 1 : 0)} L</button>` +
      '<button class="botao pequeno" type="button" id="vf-nao-tanque">Não é esse</button></div></div>';
    res.innerHTML = h;
  }

  function renderFotosVeiculo() {
    const existentes = VF.existentes.filter(a => !VF.removerIds.includes(a.id));
    const html = existentes.map(a => App().miniatura(a.blob, 'e:' + a.id)).concat(VF.fotosNovas.map(f => App().miniatura(f.blob, 'n:' + f.id)));
    App().listasVisor['vf-fotos'] = existentes.map(a => ({ chave: 'e:' + a.id, blob: a.blob || null, arquivoId: a.id }))
      .concat(VF.fotosNovas.map(f => ({ chave: 'n:' + f.id, blob: f.blob, arquivoId: '' })));
    $('vf-fotos').innerHTML = html.join('') || '<small class="dica">Nenhuma foto.</small>';
    Rascunho.mudou(); // v17
  }

  function contarLetrasObs() {
    const n = $('vf-obs').value.length;
    $('vf-obs-contador').textContent = n ? `${n} de 1000 letras` : '';
  }

  async function excluirVeiculo() {
    const v = await veiculoAtivo(VF.id);
    if (!v) return;
    const regs = await gastosDo(v.id);
    const n = regs.length;
    const comp = await compartilhamentosDe(v.id);
    const nomes = comp.map(c => primeiroNome(c.nome)).filter(Boolean);
    const msg = `Excluir o ${v.modelo} (${v.placa})?` +
      (n ? ` ${App().plural(n, 'O gasto lançado nele também será excluído', 'Os # gastos lançados nele também serão excluídos')}, com as fotos.` : '') +
      (nomes.length ? ` Ele também some para ${nomes.length === 1 ? nomes[0] : nomes.slice(0, -1).join(', ') + ' e ' + nomes[nomes.length - 1]}, com quem está compartilhado.` : '');
    if (!(await App().confirmar(msg, 'Excluir', 'Cancelar'))) return;
    if (!v.tentouEnviar && !v.versaoBase) {
      await Sync.apagarVeiculoLocal(v.id); // nunca foi enviado: basta apagar daqui
    } else {
      v.excluirPendente = true;
      v.alteradoEm = Date.now();
      await Banco.gravar('veiculos', v);
      // os gastos que nunca foram enviados saem daqui; os outros saem junto com o veículo, no servidor
      for (const r of regs) if (!r.tentouEnviar && !r.versaoBase) await Sync.apagarLocal(r.id, 'registros');
    }
    VF.alterado = false;
    toast('Veículo excluído.');
    App().voltar(); // a tela do veículo não existe mais: o "voltar" segue até a lista
    App().agendarSync(800);
  }

  // ------------------------------------------------------------------
  //  Extrato do veículo
  // ------------------------------------------------------------------
  /** autor: primeiro nome de quem lançou (só nos veículos compartilhados); '' para não mostrar. */
  // ------------------------------------------------------------------
  //  V12: conferência da bomba (a conta fecha? cabe no tanque? litros demais para o km rodado?)
  // ------------------------------------------------------------------
  const CONFERIR = new Set(); // abastecimentos marcados com "🔍 Conferir"
  const mediana = (l) => { const s = l.slice().sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

  /** Trechos de tanque cheio a tanque cheio: { fim (o abastecimento que fecha), km, litros, n }. */
  function trechosCheios(regs) {
    const ab = regs.filter(x => x.tipo === 'abastecimento' && !x.excluirPendente && x.combustivel !== 'GNV' && x.hodometro != null && Number(x.litros) > 0)
      .sort((a, b) => Number(a.hodometro) - Number(b.hodometro) || compararData(a, b));
    const lista = [];
    let ini = -1;
    ab.forEach((x, i) => {
      if (!x.tanqueCheio) return;
      if (ini >= 0) {
        const parte = ab.slice(ini + 1, i + 1);
        const km = Number(x.hodometro) - Number(ab[ini].hodometro);
        const litros = parte.reduce((s, y) => s + Number(y.litros), 0);
        if (km > 0 && litros > 0) lista.push({ fim: x, inicio: ab[ini], km, litros, n: parte.length });
      }
      ini = i;
    });
    return lista;
  }

  /** v21: os avisos que a pessoa conferiu e confirmou ("litros" = litros demais para o km rodado; "tanque" = não cabe no tanque). */
  function conferidos(r) { return new Set(String((r && r.conferido) || '').split(',').map(x => x.trim()).filter(Boolean)); }
  function conferenciaBomba(r, v, regs) {
    const linhas = [];
    let conferir = false;
    let dica = '';
    const ok = conferidos(r);
    if (!r || r.tipo !== 'abastecimento') return { linhas, conferir };
    const un = unidade(r.combustivel);
    const L = Number(r.litros);
    const p = Number(r.precoLitro);
    const total = totalBomba(r);
    if (p > 0 && L > 0 && total > 0) {
      const d = difValores(p, L, total);
      linhas.push(d
        ? { st: 'atencao', html: `<b>A conta não fecha:</b> ${brl3(p)} × ${fmtNum(L, 3)} ${un} = ${brl(d.conta)}, mas o total foi ${brl(total)}.` }
        : { st: 'ok', html: `<b>A conta fecha:</b> ${brl3(p)} × ${fmtNum(L, 3)} ${un} = ${brl(total)}.` });
    }
    if (r.combustivel === 'GNV' || !(L > 0)) return { linhas, conferir };
    const cap = Number(v && v.tanque);
    if (cap > 0) {
      if (L > cap * 1.1 && ok.has('tanque')) { // v21: a pessoa conferiu e confirmou
        linhas.push({ st: 'ok', desfazer: 'tanque', html: `<b>Litros conferidos por você:</b> ${fmtNum(L, 1)} L, com o tanque do ${esc(v.modelo)} de ${fmtNum(cap, cap % 1 ? 1 : 0)} L.` });
      } else if (L > cap * 1.1) {
        conferir = true;
        linhas.push({ st: 'atencao', confirmar: 'tanque', html: `<b>Não cabe no tanque:</b> ${fmtNum(L, 1)} L, e o tanque do ${esc(v.modelo)} é de ${fmtNum(cap, cap % 1 ? 1 : 0)} L.` });
        dica = 'Confira o que a bomba marcou. Se estiver certo, pode ser “bomba baixa”: a bomba marca mais do que coloca.';
      } else if (L > cap) {
        linhas.push({ st: 'ok', html: `<b>Cabe no tanque:</b> ${fmtNum(L, 1)} L de ${fmtNum(cap, cap % 1 ? 1 : 0)} L (o tubo do bocal leva um pouco mais).` });
      } else {
        linhas.push({ st: 'ok', html: `<b>Cabe no tanque:</b> ${fmtNum(L, 1)} L de ${fmtNum(cap, cap % 1 ? 1 : 0)} L.` });
      }
    }
    // litros demais para o km rodado (só entre dois tanques cheios)
    if (r.tanqueCheio) {
      const trechos = trechosCheios(regs);
      const este = trechos.find(t => t.fim.id === r.id);
      const outros = trechos.filter(t => t.fim.id !== r.id && t.km >= 50).map(t => t.km / t.litros).filter(k => k > 2 && k < 40);
      if (este && outros.length >= 2) {
        const normal = mediana(outros);
        const esperado = este.km / normal;
        const desde = dataCurta(este.inicio.data).slice(0, 5);
        if (este.litros > esperado * 1.25 && este.litros - esperado >= 5 && ok.has('litros')) { // v21: a pessoa confirmou que está certo
          linhas.push({ st: 'ok', desfazer: 'litros', html: `<b>Litros conferidos por você.</b> Neste tanque o ${esc(v.modelo)} fez ${fmtNum(este.km / este.litros, 1)} km/L ` +
            `(o normal dele é ${fmtNum(normal, 1)} km/L): o consumo caiu, mas está certo.` });
        } else if (este.litros > esperado * 1.25 && este.litros - esperado >= 5) {
          conferir = true;
          linhas.push({ st: 'atencao', confirmar: 'litros', html: `<b>Litros demais para o km rodado.</b> Desde o último tanque cheio (${desde}) o carro rodou ${fmtKm(este.km)}. ` +
            `Com o consumo normal do ${esc(v.modelo)} (${fmtNum(normal, 1)} km/L), deviam caber uns <b>${fmtNum(esperado, 1)} L</b>, e ` +
            (este.n > 1 ? `foram abastecidos <b>${fmtNum(este.litros, 1)} L</b>` : `a bomba marcou <b>${fmtNum(este.litros, 1)} L</b>`) +
            ` (${fmtNum(este.litros - esperado, 1)} L a mais).` });
          dica = 'Pode ter entrado menos combustível do que a bomba marcou. Se acontecer de novo no mesmo posto, desconfie da bomba. (Só dá para conferir assim entre dois tanques cheios.)';
        } else {
          linhas.push({ st: 'ok', html: `<b>Os litros combinam com o km rodado:</b> ${fmtKm(este.km)} desde o último tanque cheio (${desde}), ` +
            `${fmtNum(este.km / este.litros, 1)} km/L (o normal do ${esc(v.modelo)} é ${fmtNum(normal, 1)} km/L).` });
        }
      }
    }
    return { linhas, conferir, dica };
  }

  /** pode: a pessoa pode alterar este abastecimento (aparece o "✓ Está certo, confirmar" e o "Desfazer"). */
  function conferenciaHtml(c, pode) {
    if (!c.linhas.length) return '';
    const aConfirmar = c.linhas.filter(l => l.confirmar).map(l => l.confirmar);
    return '<div class="conferencia"><h4>🔍 Conferência da bomba</h4>' +
      c.linhas.map(l => `<div class="conf-lin ${l.st}"><span class="st">${l.st === 'ok' ? '✓' : '⚠️'}</span><span>${l.html}` +
        (l.desfazer && pode ? `<br><button type="button" class="conf-desfazer" data-conf-desfazer="${l.desfazer}">Desfazer</button>` : '') + '</span></div>').join('') +
      (c.dica ? `<div class="conf-dica">${c.dica}</div>` : '') +
      (aConfirmar.length && pode ? `<button type="button" class="botao conf-confirmar" data-conf-ok="${aConfirmar.join(',')}">✓ Está certo, confirmar</button>` : '') + '</div>';
  }
  /** v21: "✓ Está certo, confirmar": o aviso vira ✓ verde e o 🔍 Conferir sai (fica gravado e vai para o servidor). */
  async function confirmarConferencia(id, chaves) {
    const r = id ? await Banco.obter('registros', id) : null;
    if (!r) return;
    const k = String(chaves || '').split(',').filter(Boolean);
    const litros = k.includes('litros');
    const html = '<div class="fundo-dialogo"><div class="dialogo dlg-conf" role="dialog"><h2>Os litros estão certos?</h2>' +
      (litros ? '<p>Às vezes o consumo cai de verdade, por exemplo:</p><ul><li>o carro ficou muito tempo parado ligado, com o ar;</li><li>rebocou algo ou andou carregado;</li><li>pegou muito trânsito.</li></ul>'
        : '<p>Confira o que a bomba marcou. Se estiver certo (ou se o tanque for maior do que o cadastrado), pode confirmar.</p>') +
      '<p>Confirmando, o aviso vira <b class="verde">✓</b> e o <b>🔍 Conferir</b> sai da lista.</p>' +
      '<div class="botoes"><button class="botao" id="dlg-nao" type="button">Voltar</button><button class="botao primario" id="dlg-sim" type="button">✓ Confirmar</button></div></div></div>';
    const sim = await new Promise((fim) => {
      App().abrirDialogo(html, () => fim(false));
      $('dlg-nao').onclick = () => { App().fecharDialogo(); fim(false); };
      $('dlg-sim').onclick = () => { App().fecharDialogo(); fim(true); };
    });
    if (!sim) return;
    await mudarConferido(id, k, true);
    toastSalvo('Confirmado');
  }
  async function desfazerConferencia(id, chave) { await mudarConferido(id, [chave], false); toast('O aviso voltou.'); }
  async function mudarConferido(id, chaves, por) {
    const atual = await Banco.obter('registros', id);
    if (!atual) return;
    const v = await veiculoAtivo(atual.veiculoId);
    if (!v || !podeAlterar(atual, v)) return;
    const ok = conferidos(atual);
    chaves.forEach(c => (por ? ok.add(c) : ok.delete(c)));
    Object.assign(atual, { conferido: Array.from(ok).sort().join(','), alteradoEm: Date.now(), sync: 'pendente' });
    await Banco.gravar('registros', atual);
    const y = window.scrollY;
    await new Promise((fim) => App().quandoHistoricoPronto(async () => { await App().abrirVer({ tipo: 'reg', id }, false); window.scrollTo(0, y); fim(); }));
    App().agendarSync(800);
  }

  /** Marca os abastecimentos que precisam de conferência (para o selo 🔍 nos cartões). */
  function marcarConferir(regs, v) {
    regs.forEach((r) => {
      if (r.tipo !== 'abastecimento') return;
      if (conferenciaBomba(r, v, regs).conferir) CONFERIR.add(r.id); else CONFERIR.delete(r.id);
    });
  }

  // ---- V16: o galão ao lado do "Teve desconto?": quanto do tanque foi abastecido (0 a 100%) ----
  const GALAO_CORPO = 'M10 16 h30 l14 14 v32 a6 6 0 0 1 -6 6 h-38 a6 6 0 0 1 -6 -6 v-40 a6 6 0 0 1 6 -6 z';
  function svgGalao() {
    return '<svg viewBox="0 0 62 72" aria-hidden="true"><defs>' +
      '<linearGradient id="gl-cor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f7b955"/><stop offset="1" stop-color="#e28a12"/></linearGradient>' +
      '<linearGradient id="gl-cor-cheio" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7ccf98"/><stop offset="1" stop-color="#2f9e62"/></linearGradient>' +
      `<clipPath id="gl-clip"><path d="${GALAO_CORPO}"/></clipPath></defs>` +
      '<path d="M14 16 v-7 a4 4 0 0 1 4 -4 h12 a4 4 0 0 1 4 4 v7" fill="none" stroke="#33475b" stroke-width="3.2"/>' +
      '<rect x="45" y="6" width="9" height="15" rx="2.5" fill="#33475b" transform="rotate(38 49.5 13.5)"/>' +
      '<rect x="4" y="16" width="52" height="52" fill="#eef2f6" clip-path="url(#gl-clip)"/>' +
      '<g clip-path="url(#gl-clip)"><rect class="gl-nivel" x="0" y="16" width="62" height="52" style="transform:scaleY(0)"/></g>' +
      `<path d="${GALAO_CORPO}" fill="none" stroke="#33475b" stroke-width="3.2"/>` +
      '<text class="gl-txt" x="29" y="48" text-anchor="middle">0%</text></svg><small></small>';
  }
  function atualizarGalao() {
    const g = $('vr-galao');
    if (!g || !VR || VR.r.tipo !== 'abastecimento') return;
    const cap = Number(VR.veiculo && VR.veiculo.tanque);
    const gnv = $('vr-combustivel') && $('vr-combustivel').value === 'GNV';
    const mostrar = cap > 0 && !gnv;
    g.classList.toggle('oculto', !mostrar);
    const esq = $('vr-desc-esq');
    if (esq) esq.classList.toggle('estreito', mostrar && !$('vr-desc-bloco').classList.contains('oculto'));
    if (!mostrar) return;
    if (!g.firstElementChild) g.innerHTML = svgGalao();
    const L = daMascara($('vr-litros'));
    const pct = L > 0 ? Math.round(L / cap * 100) : 0;
    const p = Math.max(0, Math.min(1, pct / 100));
    const rot = Math.min(pct, 999) + '%';
    g.classList.toggle('cheio', pct >= 100);
    // o nível sobe devagar (animação)
    requestAnimationFrame(() => { const n = g.querySelector('.gl-nivel'); if (n) n.style.transform = `scaleY(${p})`; });
    const t = g.querySelector('.gl-txt');
    t.textContent = rot;
    t.style.fontSize = rot.length > 3 ? '13px' : '';
    g.querySelector('small').textContent = `do tanque (${fmtNum(cap, cap % 1 ? 1 : 0)} L)`;
    g.setAttribute('aria-label', `${rot} do tanque de ${fmtNum(cap, cap % 1 ? 1 : 0)} litros`);
  }

  /** No formulário do abastecimento: avisa na hora quando os litros não cabem no tanque. */
  function atualizarCabe() {
    const el = $('vr-cabe');
    if (!el || !VR || VR.r.tipo !== 'abastecimento') return;
    const cap = Number(VR.veiculo && VR.veiculo.tanque);
    const L = daMascara($('vr-litros'));
    if (!(cap > 0) || !(L > 0) || $('vr-combustivel').value === 'GNV' || L <= cap) { el.innerHTML = ''; return; }
    const c = fmtNum(cap, cap % 1 ? 1 : 0);
    if (L > cap * 1.1) {
      el.innerHTML = `<div class="bomba-alerta vermelho"><b>🚫 ${fmtNum(L, 1)} L não cabem no tanque do ${esc(VR.veiculo.modelo)}</b>` +
        `O tanque é de ${c} L (até uns ${fmtNum(Math.round(cap * 1.1), 0)} L contando o tubo do bocal). Confira o que a bomba marcou. ` +
        'Se estiver certo, pode ser “bomba baixa”: a bomba marca mais do que coloca.<small>Se salvar assim, o abastecimento fica marcado com 🔍 Conferir.</small></div>';
    } else {
      el.innerHTML = `<div class="bomba-alerta leve">⚠️ ${fmtNum(L, 1)} L é um pouco mais que o tanque (${c} L). Pode ser o tubo do bocal; confira o que a bomba marcou.</div>`;
    }
  }

  function cartaoGasto(r, arqs, avisoKm, comMiniatura, autor, veiculo) {
    const t = TIPOS[r.tipo] || { icone: '•', nome: r.tipo };
    const fotos = arqs.filter(a => a.tipo === 'foto');
    const nFotos = Math.max(fotos.length, Number(r.qtdFotos) || 0);
    let titulo = t.nome;
    const meta = [dataCurta(r.data)];
    if (r.tipo === 'abastecimento') {
      if (r.combustivel) titulo += ' · ' + r.combustivel;
      if (r.hodometro != null) meta.push(fmtKm(r.hodometro));
      if (r.litros > 0) meta.push(fmtNum(r.litros, 3) + ' ' + unidade(r.combustivel));
      if (r.tanqueCheio) meta.push('tanque cheio');
      if (Number(r.desconto) > 0) meta.push('desconto ' + brl(r.desconto)); // V11
    } else if (r.tipo === 'manutencao') {
      titulo = nomeManutencao(r); // V11
      if (r.hodometro != null) meta.push(fmtKm(r.hodometro));
      const n = (r.itens || []).length;
      if (n > 1) meta.push(App().plural(n, '1 item', '# itens'));
    } else if (r.tipo === 'seguro') {
      if (r.seguradora) titulo += ' · ' + r.seguradora;
      if (r.validade) meta.push('validade ' + dataCurta(r.validade));
    } else if (r.tipo === 'ipva' || r.tipo === 'licenciamento') {
      if (r.formaPagamento) meta.push(r.formaPagamento);
    } else if (r.tipo === 'multa') {
      if (r.descricao) titulo += ' · ' + primeiraLinha(r.descricao);
      meta[0] = 'infração em ' + meta[0];
    } else if (r.tipo === 'outros') {
      if (r.descricao) titulo = primeiraLinha(r.descricao);
    } else if (r.tipo === 'galeria') {
      if (r.descricao) titulo = primeiraLinha(r.descricao);
      meta.push(nFotos ? App().plural(nFotos, '1 foto', '# fotos') : 'sem fotos');
      if (r.local) meta.push(r.local);
    }
    if (autor) meta.push('por ' + autor);
    if (veiculo) meta[0] = iconeVeiculo(veiculo) + ' ' + nomeVeiculo(veiculo); // tela inicial (V6): a data já está no título do dia
    let metaHtml = meta.filter(Boolean).map(esc).join(' · ');
    // os avisos são botões: tocar explica o porquê (V5)
    const aviso = (tipo, texto) => ` · <button type="button" class="aviso-km aviso-botao" data-aviso="${tipo}" data-id="${esc(r.id)}">⚠️ ${texto}</button>`;
    if (avisoKm === 'sem') metaHtml += aviso('sem', 'sem hodômetro');
    if (avisoKm === 'ordem') metaHtml += aviso('ordem', 'km fora de ordem');
    if (r.tipo === 'abastecimento' && difValores(r.precoLitro, r.litros, totalBomba(r))) metaHtml += aviso('valores', 'valores não batem');
    const selos = [];
    if (r.status === 'aguardando_ia') selos.push('<span class="selo aguardando">Aguardando leitura</span>');
    if (r.status === 'revisar') {
      const falta = r.tipo === 'abastecimento' ? Sync.faltaNoAbastecimento(r).length : 0;
      selos.push(`<span class="selo revisar">Revisar${falta ? ' · falta ' + falta : ''}</span>`);
    }
    if (r.status === 'confirmado' && r.autoIA) selos.push('<span class="selo ia" title="Lido pela IA, sem faltar nada">✨ IA</span>'); // V11
    // v17: sem a etiqueta "Na fila" (o envio fica em segundo plano)
    if (CONFERIR.has(r.id)) selos.push('<span class="selo conferir">🔍 Conferir</span>'); // V12: a bomba pode ter marcado mais
    const valor = r.tipo === 'galeria' ? `📷${nFotos > 1 ? ' ' + nFotos : ''}` : brl(r.valor);
    let mini = '';
    if (comMiniatura) {
      const primeira = fotos.filter(a => a.blob).sort((a, b) => (a.criadoEm || 0) - (b.criadoEm || 0))[0];
      mini = `<div class="miniatura">${primeira ? `<img src="${App().urlDe(primeira.blob)}" alt="" loading="lazy" decoding="async">` : '📷'}</div>`;
    }
    return `<div class="cartao${comMiniatura ? ' com-miniatura' : ''}" data-registro="${esc(r.id)}" role="button">${mini}` +
      `<div class="corpo"><div class="desc"><span class="icone-tipo" aria-hidden="true">${t.icone}</span> ${esc(titulo)}</div><div class="meta">${metaHtml}</div></div>` +
      `<div class="direita"><span class="valor">${valor}</span>${selos.join('')}</div></div>`;
  }

  /** V11: cartão "O consumo caiu X%" (o ✕ esconde até o consumo melhorar e cair de novo). */
  async function cartaoConsumo(veiculoId, regs) {
    let a = null;
    try {
      const fechados = await Banco.lerConfig('consumoFechado', {});
      a = Relatorio.avisoConsumo(regs, fechados[veiculoId] || '');
    } catch (e) { a = null; }
    if (!a) return '';
    const n1 = (x) => x.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const d = (iso) => iso.split('-').reverse().join('/');
    const mesmoAno = a.de.slice(0, 4) === a.ate.slice(0, 4);
    const maior = Math.max(...a.mini.map(b => b.kml));
    const mini = a.mini.map(b => `<div class="${b.baixo ? 'baixo' : ''}" style="height:${Math.round(b.kml / maior * 100)}%"></div>`).join('');
    return `<div class="aviso-consumo" data-consumo="${esc(a.ate)}" role="button"><div class="ac-cab"><span class="ac-ic">📉</span>` +
      `<div class="ac-tit"><b>O consumo caiu ${a.pct}%</b><small>nos últimos ${Math.round(a.km).toLocaleString('pt-BR')} km ` +
      `(de ${mesmoAno ? d(a.de).slice(0, 5) : d(a.de)} a ${d(a.ate)})</small></div>` +
      '<button class="ac-x" type="button" data-fechar-consumo aria-label="Fechar o aviso">✕</button></div>' +
      `<div class="ac-corpo"><div class="ac-mini">${mini}</div><div class="ac-nums"><div><small>Agora</small><b class="lar">${n1(a.agora)} km/L</b></div>` +
      `<div><small>Antes</small><b>${n1(a.antes)} km/L</b></div></div></div>` +
      '<div class="ac-dica">Vale conferir a calibragem dos pneus, o filtro de ar e as velas. Ou mudou o jeito de rodar (mais cidade, trânsito, ar-condicionado)?</div>' +
      '<div class="ac-link">Ver no relatório ›</div></div>';
  }

  // V16: filtro do extrato do veículo (fica na memória enquanto o app está aberto, um por veículo)
  const VXF = {};
  const VXF_TIPOS = [['abastecimento', '⛽', 'Abastecimentos', 'abastecimentos'], ['manutencao', '🔧', 'Manutenções', 'manutenções'],
    ['despesa', '🧾', 'Despesas', 'despesas']];
  function filtroDoVeiculo(id) { return VXF[id] || (VXF[id] = { periodo: 0, de: '', ate: '', tipos: [] }); }
  function grupoDoTipo(t) { return t === 'abastecimento' || t === 'manutencao' ? t : t === 'galeria' ? 'galeria' : 'despesa'; }
  function filtrarRegs(regs, F) {
    const { desde, ate } = App().limitesFiltro(F, 'meses');
    return regs.filter((r) => {
      if (F.tipos.length && !F.tipos.includes(grupoDoTipo(r.tipo))) return false;
      if (!desde && !ate) return true;
      const q = new Date(String(r.data || '').slice(0, 10) + 'T12:00:00').getTime();
      if (isNaN(q)) return false;
      return (!desde || q >= desde) && (!ate || q <= ate);
    });
  }
  function aoTocarFiltroVeiculo(e) {
    const b = e.target.closest('[data-vxf]');
    const id = b ? (App().dadosTela() || {}).veiculoId : null;
    if (!id) return false;
    const F = filtroDoVeiculo(id);
    if (b.dataset.vxf === 'limpar') { Object.assign(F, { periodo: 0, de: '', ate: '', tipos: [] }); renderVeiculo(id); return true; }
    App().folhaFiltro({
      titulo: 'Filtrar os gastos' + ($('vx-titulo').textContent ? ' do ' + $('vx-titulo').textContent : ''),
      estado: F, periodos: [[1, '1 mês'], [2, '2 meses'], [3, '3 meses'], [12, '12 meses']], tipos: VXF_TIPOS, tiposPrimeiro: true,
      nota: 'Despesas: IPVA, licenciamento, seguro, multas e outras.',
      aoAplicar: (N) => { Object.assign(F, N); renderVeiculo(id); }
    });
    return true;
  }

  async function renderVeiculo(id) {
    const v = await veiculoAtivo(id);
    if (!v) return false;
    const regs = (await gastosDo(id)).sort((a, b) => compararData(b, a)); // do mais novo para o mais velho
    const arqs = await arquivosDe(regs.map(r => r.id));
    const km = analisarKm(regs);
    const autorDe = await autores(v, regs);
    $('vx-titulo').textContent = v.modelo;
    $('vx-sub').textContent = [v.placa, ehMeu(v) ? '' : '👥 de ' + (primeiroNome(v.dono) || 'outra conta'), [v.montadora, v.ano].filter(Boolean).join(' '), v.cor]
      .filter(Boolean).join(' · ');
    // V16: o extrato do veículo pode ser filtrado (tipo e período); o botão fica na ponta direita da linha do total
    const F = filtroDoVeiculo(v.id);
    const filtrando = App().filtroAtivo(F);
    const vis = filtrando ? filtrarRegs(regs, F) : regs;
    $('vx-totais').innerHTML = '<div class="vx-tot-linha">' +
      `<div><small${filtrando ? ' class="filt"' : ''}>Total${filtrando ? ' (filtrado)' : ''}</small> <b>${brl(totalDe(vis))}</b></div>` +
      (regs.length ? App().botaoFiltrarHtml(F, 'data-vxf="abrir"') : '') + '</div>' +
      App().avisoFiltroHtml(F, VXF_TIPOS, 'meses', 'data-vxf="limpar"');
    if (!regs.length) {
      $('vx-lista').innerHTML = '<div class="vazio">Nenhum gasto lançado ainda.<br>Toque no botão <b>+</b> lá embaixo para lançar.</div>';
      return true;
    }
    marcarConferir(regs, v); // V12
    if (!vis.length) {
      $('vx-lista').innerHTML = '<div class="vazio">Nenhum gasto neste filtro.<br><button type="button" class="link-pequeno" data-vxf="limpar">Limpar filtro</button></div>';
      return true;
    }
    let html = filtrando ? '' : await cartaoConsumo(v.id, regs); // V11: aviso de consumo caindo
    let mesAtual = '';
    vis.forEach((r) => {
      const m = String(r.data).slice(0, 7);
      if (m !== mesAtual) { mesAtual = m; html += `<div class="dia">${esc(rotuloMes(m))}</div>`; }
      html += cartaoGasto(r, arqs[r.id] || [], km.get(r.id), false, autorDe(r));
    });
    $('vx-lista').innerHTML = html;
    return true;
  }

  /**
   * Nos veículos compartilhados, o extrato mostra quem lançou cada gasto.
   * Devolve a função gasto -> primeiro nome (ou '' quando o veículo não é compartilhado).
   */
  async function autores(v, regs) {
    const compartilhado = !ehMeu(v) || (await compartilhamentosDe(v.id)).length > 0 || regs.some(r => r.meu === false);
    if (!compartilhado) return () => '';
    const eu = primeiroNome(((await Perfil.obter()) || {}).nome);
    return (r) => autorDe(r.participante) || (r.meu === false ? '' : eu);
  }

  /** Engrenagem da tela do veículo: o dono edita e compartilha; quem recebeu pode sair do compartilhamento. */
  async function configDoVeiculo() {
    const v = await veiculoAtivo(dadosAtuais().veiculoId);
    if (!v) return;
    if (ehMeu(v)) {
      const comp = await compartilhamentosDe(v.id);
      const escolha = await App().escolher(`${v.modelo} · ${v.placa}` + (comp.length ? ` (compartilhado com ${App().plural(comp.length, '1 pessoa', '# pessoas')})` : ''), [
        { valor: 'editar', texto: '✏️ Editar veículo' },
        { valor: 'compartilhar', texto: '👥 Compartilhar veículo' },
        { valor: null, texto: 'Cancelar' }
      ]);
      if (escolha === 'editar') ir('veiculo-form', { veiculoId: v.id });
      if (escolha === 'compartilhar') ir('v-compartilhar', { veiculoId: v.id });
      return;
    }
    const quem = primeiroNome(v.dono) || 'Outra pessoa';
    const escolha = await App().escolher(`👥 ${quem} compartilhou o ${v.modelo} (${v.placa}) com você. Você vê tudo e lança gastos; ` +
      'só altera ou exclui os gastos que você lançou.', [
      { valor: 'sair', texto: '🚪 Sair do compartilhamento', classe: 'perigo' },
      { valor: null, texto: 'Fechar' }
    ]);
    if (escolha === 'sair') sairDoCompartilhamento(v);
  }

  async function sairDoCompartilhamento(v) {
    const naFila = (await gastosDo(v.id)).filter(r => r.sync === 'pendente' && r.meu !== false).length;
    if (naFila) {
      toast(`Antes de sair, sincronize: ${App().plural(naFila, 'há 1 gasto seu', 'há # gastos seus')} deste veículo ainda não ${App().plural(naFila, 'enviado', 'enviados')}.`, 6000);
      return;
    }
    if (!(await App().confirmar(`Sair do compartilhamento do ${v.modelo} (${v.placa})? Ele some da sua lista. Os gastos que você lançou nele continuam no veículo.`,
      'Sair', 'Cancelar'))) return;
    if (Sync.conexao() === 'offline') { toast('Sem internet. Para sair do compartilhamento, o celular precisa estar conectado.'); return; }
    try {
      await Api.chamar('sairCompartilhamento', { veiculoId: v.id }, { tempoMs: 20000 });
    } catch (e) {
      toast(App().mensagemErroGeral(e), 5000);
      return;
    }
    await Sync.apagarVeiculoLocal(v.id);
    toast('Você saiu do compartilhamento.');
    App().voltar(); // a tela do veículo não existe mais: o "voltar" segue até a lista
  }

  /** ℹ️ da tela do veículo (V6): tudo o que está cadastrado, só para ver (também para quem recebeu o compartilhamento). */
  async function infoDoVeiculo() {
    const v = await veiculoAtivo(dadosAtuais().veiculoId);
    if (!v) return;
    const linha = (rot, val) => `<div class="info-linha"><small>${rot}</small><div>${val ? esc(val) : '<span class="dica">Não informado</span>'}</div></div>`;
    let comp = '';
    if (ehMeu(v)) {
      const lista = await compartilhamentosDe(v.id);
      comp = lista.length
        ? lista.map(c => esc(c.nome) + (c.situacao === 'pendente' ? ' <small class="texto-laranja">(pendente)</small>' : '')).join('<br>')
        : 'Não está compartilhado.';
    } else {
      comp = `${esc(primeiroNome(v.dono) || 'Outra pessoa')} compartilhou com você.`;
    }
    const obs = v.observacao ? `<div class="info-obs">${esc(v.observacao)}</div>` : '<span class="dica">Nenhuma observação.</span>';
    const fotos = (await Banco.porIndice('arquivos', 'lancamentoId', v.id)).filter(a => a.tipo === 'foto' && !a.remover);
    App().abrirDialogo('<div class="fundo-dialogo"><div class="dialogo info-veiculo" role="dialog"><h2>ℹ️ Informações do veículo</h2>' +
      linha('Montadora', v.montadora) + linha('Modelo', v.modelo) + linha('Ano', v.ano ? String(v.ano) : '') +
      linha('Placa', v.placa) + linha('Cor', v.cor) +
      `<div class="info-linha"><small>Observação</small><div>${obs}</div></div>` +
      linha('Dono', ehMeu(v) ? 'Você' : (v.dono || 'Outra pessoa')) +
      `<div class="info-linha"><small>Compartilhamento</small><div>${comp}</div></div>` +
      // V10: fotos do veículo
      `<div class="info-linha"><small>Fotos</small><div>${fotos.length ? `<div class="ver-fotos" id="vi-fotos">${App().fotosVerHtml(fotos, 'vi-fotos')}</div>` : '<span class="dica">Nenhuma foto.</span>'}</div></div>` +
      '<div class="botoes"><button class="botao primario" type="button" id="vi-ok">Fechar</button></div></div></div>',
    () => { /* só fecha */ }, { fora: true });
    $('vi-ok').onclick = () => App().fecharDialogo();
    const vf = $('vi-fotos');
    if (vf) vf.addEventListener('click', (e) => App().toqueNaMiniatura(e, 'vi-fotos'));
  }

  // ------------------------------------------------------------------
  //  V10: ver o gasto do veículo antes de editar (o lápis ✏️ abre o formulário de sempre)
  // ------------------------------------------------------------------
  async function abrirRegistro(id) {
    const r = await Banco.obter('registros', id);
    if (!r || r.excluirPendente) { toast('Este item não existe mais.'); return; }
    // o que ainda precisa de revisão (ou a leitura da IA) vai direto para o formulário
    if (r.status === 'revisar' || r.status === 'aguardando_ia' || r.status === 'erro_ia') { ir('v-registro', { registroId: id }); return; }
    App().abrirVer({ tipo: 'reg', id });
  }
  /** V11: os itens da manutenção na tela de ver ("4 × Óleo (R$ 42,90 cada)   R$ 171,60"). */
  function itensVerHtml(r) {
    const it = r.tipo === 'manutencao' ? (r.itens || []).filter(i => i && (i.nome || i.valor != null)) : [];
    if (!it.length) return '';
    const L = App().linhaVer;
    const soma = arred2(it.reduce((s, i) => s + (Number(i.valor) || 0), 0));
    let h = `<div class="ver-secao">Serviços e peças (${it.length})</div><div class="ver-caixa itens-man">`;
    it.forEach((i) => {
      const q = Number(i.qtd) || 1;
      const rot = (q !== 1 ? fmtNum(q, q % 1 ? 3 : 0).replace(/,?0+$/, '') + ' × ' : '') + (i.nome || 'Item') + (q !== 1 && i.unitario != null ? ` (${brl(i.unitario)} cada)` : '');
      h += `<div class="ver-lin"><span>${esc(rot)}</span><b>${esc(i.valor != null ? brl(i.valor) : '—')}</b></div>`;
    });
    if (r.valor != null && Math.abs(soma - Number(r.valor)) > 0.004) {
      h += L('Soma dos itens', brl(soma)) + L(Number(r.valor) < soma ? 'Desconto' : 'Diferença', brl(Math.abs(soma - Number(r.valor))));
    }
    return h + `<div class="ver-lin total"><span>Total</span><b>${esc(r.valor != null ? brl(r.valor) : brl(soma))}</b></div></div>`;
  }
  async function htmlVer(id) {
    const r = await Banco.obter('registros', id);
    if (!r || r.excluirPendente) return null;
    const v = await veiculoAtivo(r.veiculoId);
    if (!v) return null;
    const t = TIPOS[r.tipo] || { icone: '🚗', nome: 'Gasto' };
    const L = App().linhaVer;
    const arqs = (await Banco.porIndice('arquivos', 'lancamentoId', r.id)).filter(a => !a.remover);
    const titulo = r.tipo === 'abastecimento' ? (r.combustivel || 'Abastecimento') : r.tipo === 'manutencao' ? nomeManutencao(r)
      : (r.descricao && r.tipo !== 'galeria' ? r.descricao : t.nome);
    const sub = [r.tipo === 'abastecimento' && r.tanqueCheio ? 'Tanque cheio' : '', dataCurta(r.data)].filter(Boolean).join(' · ');
    const un = unidade(r.combustivel);
    let corpo = `<div class="ver-cab"><div><div class="t">${t.icone} ${esc(titulo)}</div><div class="s">${esc(sub)}</div></div>` +
      (r.tipo !== 'galeria' ? `<div class="v">${r.valor != null ? brl(r.valor) : '—'}</div>` : '') + '</div><div class="ver-caixa">';
    if (r.tipo === 'abastecimento') {
      corpo += L('Litros', r.litros != null ? fmtNum(r.litros, 3) + ' ' + un : '') + L(un === 'm³' ? 'Preço do m³' : 'Preço do litro', r.precoLitro != null ? brl3(r.precoLitro) : '');
      if (Number(r.desconto) > 0 && r.valor != null) { // V11
        corpo += L('Total da bomba', brl(totalBomba(r))) + `<div class="ver-lin desconto"><span>Desconto</span><b>− ${esc(brl(r.desconto))}</b></div>` +
          L('Valor pago', brl(r.valor)) + (r.litros > 0 ? L(`Com o desconto, o ${un === 'm³' ? 'm³' : 'litro'} saiu a`, brl3(r.valor / r.litros)) : '');
      }
    }
    corpo += L('Hodômetro', r.hodometro != null && TEM_KM.has(r.tipo) ? fmtKm(r.hodometro) : '') +
      L('Data', r.tipo !== 'abastecimento' ? dataCurta(r.data) : '') +
      L('Seguradora', r.seguradora) + L('Nº da apólice', r.apolice) + L('Validade', r.validade ? dataCurta(r.validade) : '') +
      L('Descrição', r.tipo !== 'abastecimento' && r.descricao && r.descricao !== titulo && primeiraLinha(r.descricao) !== titulo ? r.descricao : '') +
      (r.tipo === 'manutencao' && r.descricao && r.descricao.includes('\n') ? L('Descrição', r.descricao) : '') +
      L('Pneus trocados', r.tipo === 'manutencao' ? Pneus.textoVer(r) : '') + // V12
      L('Pagamento', r.formaPagamento) + L('Lançado por', autorDe(r.participante) || (r.meu === false ? 'outra pessoa' : 'você')) + '</div>';
    corpo += itensVerHtml(r); // V11: itens da manutenção
    if (r.tipo === 'abastecimento') corpo += conferenciaHtml(conferenciaBomba(r, v, await gastosDo(v.id)), podeAlterar(r, v)); // V12 (v21: confirmar)
    const coord = String(r.local || '').match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/);
    const lat = r.lat != null ? r.lat : (coord ? Number(coord[1]) : null);
    const lng = r.lng != null ? r.lng : (coord ? Number(coord[2]) : null);
    // V11: o local que veio da nota (SEFAZ ou IA) vale mais que o GPS
    const daNota = !coord && /sefaz|ia/.test(r.fonte || '') && String(r.local || '').indexOf(' — ') > 0; // "Posto — endereço" vem da nota
    // V12: sem o GPS, o lugar com esse nome (se já tem o ponto); senão, o mapa procura pelo nome e dá para marcar
    const catL = Lugares.catDeReg(r);
    const nomeL = catL ? Lugares.nomeDoLocal(r.local) : '';
    let latV = lat;
    let lngV = lng;
    let deV = daNota ? 'nota' : '';
    if (latV == null && nomeL && !daNota) {
      const g = (await Lugares.doNome(nomeL, catL)).find(x => Lugares.temPonto(x));
      if (g) { latV = g.lat; lngV = g.lng; deV = 'lugar'; } else deV = 'nome';
    }
    corpo += App().mapaHtml(latV, lngV, coord ? '' : r.local, r.local || t.nome, deV);
    if (deV === 'nome') {
      corpo += '<div class="local-aviso"><span>O lugar exato ainda não foi marcado: o mapa só procura pelo nome.</span>' +
        '<button class="botao pequeno" type="button" id="ver-marcar-local">📍 Marcar</button></div>';
    }
    const fotos = arqs.filter(a => a.tipo === 'foto');
    const audios = arqs.filter(a => a.tipo === 'audio');
    if (fotos.length || audios.length) {
      corpo += `<div class="ver-secao">${fotos.length && audios.length ? 'Fotos e áudio' : fotos.length ? 'Fotos' : 'Áudio'}</div>` +
        `<div class="ver-fotos" id="ver-fotos">${App().fotosVerHtml(fotos, 'ver-fotos')}` +
        audios.map(a => a.blob ? `<audio controls src="${App().urlDe(a.blob)}" class="ver-audio"></audio>` : '<div class="audio">🎤 Áudio guardado no servidor</div>').join('') + '</div>';
    }
    const docs = arqs.filter(a => a.tipo === 'documento'); // v18: a nota da oficina em PDF ou XML
    if (docs.length) corpo += '<div class="ver-secao">Arquivos</div><div class="arq-lista ver-arqs">' + docs.map(a => App().htmlArquivo(a, true)).join('') + '</div>';
    const pode = podeAlterar(r, v);
    corpo += App().rodapeVer(pode, 'Só quem lançou (ou o dono do veículo) pode alterar.');
    return { titulo: t.nome, sub: nomeVeiculo(v), corpo, podeEditar: pode, editar: () => ir('v-registro', { registroId: id }) };
  }

  /** Tocar no ⚠️ de um gasto explica o porquê. */
  async function explicarAviso(tipo, id) {
    const r = await Banco.obter('registros', id);
    if (!r) return;
    let msg = '';
    if (tipo === 'sem') {
      msg = 'Este lançamento está sem o hodômetro (o km do painel). Abra o lançamento e informe o km para tirar o ⚠️.';
    } else if (tipo === 'ordem') {
      const comKm = (await gastosDo(r.veiculoId)).filter(x => TEM_KM.has(x.tipo) && x.hodometro != null).sort(compararData);
      const i = comKm.findIndex(x => x.id === r.id);
      const ant = comKm[i - 1];
      const prox = comKm[i + 1];
      const de = (x) => `${x.tipo === 'manutencao' ? 'da manutenção' : 'do abastecimento'} de ${dataCurta(x.data)} (${fmtKm(x.hodometro)})`;
      if (ant && r.hodometro < ant.hodometro) msg = `O hodômetro deste lançamento (${fmtKm(r.hodometro)}) está menor que o ${de(ant)}, que é de antes.`;
      else if (prox && r.hodometro > prox.hodometro) msg = `O hodômetro deste lançamento (${fmtKm(r.hodometro)}) está maior que o ${de(prox)}, que é de depois.`;
      else msg = 'O hodômetro deste lançamento não combina com o de um lançamento vizinho.';
      msg += ' Confira os números (e as datas): corrigindo, o ⚠️ some.';
    } else if (tipo === 'valores') {
      msg = `Os três valores deste abastecimento não batem: ${textoDifValores(r.precoLitro, r.litros, r.valor, r.combustivel)} ` +
        'Confira o valor do litro, os litros e o valor total (ex.: no painel da bomba ou na nota). Se estiverem certos (um desconto, por exemplo), pode deixar assim.';
    }
    if (msg) await App().escolher('⚠️ ' + msg, [{ valor: true, texto: 'Entendi', classe: 'primario' }]);
  }

  async function menuDoVeiculo() {
    const d = dadosAtuais();
    const escolha = await App().menuMais('Lançar gasto do veículo', [
      { valor: 'abastecimento', id: 'vx-abastecimento', icone: '⛽', texto: 'Abastecimento' },
      { valor: 'manutencao', id: 'vx-manutencao', icone: '🔧', texto: 'Manutenção' },
      { valor: 'despesas', id: 'vx-despesas', icone: '🧾', texto: 'Despesas' },
      { valor: 'galeria', id: 'vx-galeria', icone: '📷', texto: 'Galeria' },
      { valor: 'relatorio', id: 'vx-relatorio', icone: '📊', texto: 'Relatório', larga: true } // V7
    ]);
    if (escolha === 'relatorio') ir('v-relatorio', { veiculoId: d.veiculoId });
    else if (escolha === 'abastecimento') ir('v-registro', { veiculoId: d.veiculoId, tipo: 'abastecimento' });
    else if (escolha === 'despesas') ir('v-menu', { veiculoId: d.veiculoId, menu: 'despesas' });
    else if (escolha) ir('v-lista', { veiculoId: d.veiculoId, tipo: escolha });
  }

  // ------------------------------------------------------------------
  //  Compartilhar o veículo (V5): pelo primeiro nome e o e-mail da pessoa; precisa de internet
  // ------------------------------------------------------------------
  async function renderCompartilhar(veiculoId) {
    const v = await veiculoAtivo(veiculoId);
    if (!v || !ehMeu(v)) return false;
    const lista = (await compartilhamentosDe(v.id)).slice().sort((a, b) => (a.criadoEm || 0) - (b.criadoEm || 0));
    $('vs-sub').textContent = nomeVeiculo(v);
    $('vs-pessoas').innerHTML = lista.length
      ? lista.map(c => '<div class="pessoa">' +
          `<div class="pessoa-nome"><b>${esc(c.nome)}</b>` +
          (c.situacao === 'pendente'
            ? '<small class="texto-laranja">⏳ Pendente: a pessoa já tem um veículo com a mesma placa. Vale quando ela excluir o dela.</small>'
            : `<small>Com acesso${c.criadoEm ? ' desde ' + dataCurta(App().chaveDia(c.criadoEm)) : ''}</small>`) +
          `</div><button class="botao pequeno perigo" type="button" data-remover-comp="${esc(c.id)}">Remover</button></div>`).join('')
      : '<p class="dica">Ainda não está compartilhado com ninguém.</p>';
    // v17: sem o aviso laranja do veículo ainda não enviado: ao compartilhar, ele vai na hora
    $('vs-aviso').innerHTML = '';
    $('vs-compartilhar').disabled = false;
    $('vs-erro').textContent = '';
    return true;
  }

  async function guardarCompartilhamentos(veiculoId, lista) {
    const m = (await Banco.lerConfig('compartilhamentos', {})) || {};
    if (lista.length) m[veiculoId] = lista; else delete m[veiculoId];
    await Banco.gravarConfig('compartilhamentos', m);
  }

  async function compartilhar() {
    const veiculoId = dadosAtuais().veiculoId;
    const v = await veiculoAtivo(veiculoId);
    if (!v) return;
    const erro = (m) => { $('vs-erro').textContent = m; };
    const nome = primeiroNome($('vs-nome').value.replace(/[^\p{L}\s'-]/gu, ' '));
    const email = App().normalizarEmail($('vs-email').value);
    erro('');
    if (!nome) return erro('Informe o primeiro nome da pessoa.');
    if (!email) return erro('Informe o e-mail da pessoa (ex.: nome@gmail.com).');
    if (Sync.conexao() === 'offline') return erro('Sem internet. Para compartilhar, o celular precisa estar conectado.');
    const botao = $('vs-compartilhar');
    botao.disabled = true;
    botao.textContent = 'Compartilhando…';
    let r;
    try {
      // v17: veículo que ainda não foi para o servidor vai agora (até pelos dados móveis)
      if (!v.versaoBase) {
        if (!(await Sync.enviarVeiculo(veiculoId))) { erro('Não foi possível enviar o veículo agora. Tente de novo daqui a pouco.'); return; }
      }
      r = await Api.chamar('compartilharVeiculo', { veiculoId, nome, email }, { tempoMs: 30000 });
    } catch (e) {
      erro(App().mensagemErroGeral(e));
      return;
    } finally {
      botao.disabled = false;
      botao.textContent = '👥 Compartilhar';
    }
    const c = r.compartilhamento;
    const lista = (await compartilhamentosDe(veiculoId)).filter(x => x.id !== c.id).concat(c);
    await guardarCompartilhamentos(veiculoId, lista);
    $('vs-nome').value = '';
    $('vs-email').value = '';
    const quem = primeiroNome(c.nome) || nome;
    if (r.jaTinha) toast(`${quem} já tinha acesso a este veículo.`, 4000);
    else if (c.situacao === 'pendente') toast(`Compartilhado, mas fica pendente: ${quem} já tem um veículo com a placa ${v.placa}. Vale quando ${quem} excluir esse veículo.`, 7000);
    else toast(`Pronto! O ${v.modelo} aparece para ${quem} na próxima sincronização.`, 6000);
    if (App().telaAtual() === 'v-compartilhar') renderCompartilhar(veiculoId);
  }

  async function removerCompartilhamento(id) {
    const veiculoId = dadosAtuais().veiculoId;
    const lista = await compartilhamentosDe(veiculoId);
    const c = lista.find(x => x.id === id);
    if (!c) return;
    const quem = primeiroNome(c.nome) || c.nome;
    if (!(await App().confirmar(`Tirar ${c.nome} do compartilhamento? O veículo some da lista de ${quem}. Os gastos que ${quem} lançou continuam aqui.`,
      'Remover', 'Cancelar'))) return;
    if (Sync.conexao() === 'offline') { toast('Sem internet. Para remover, o celular precisa estar conectado.'); return; }
    try {
      await Api.chamar('removerCompartilhamento', { id }, { tempoMs: 20000 });
    } catch (e) {
      toast(App().mensagemErroGeral(e), 5000);
      return;
    }
    await guardarCompartilhamentos(veiculoId, (await compartilhamentosDe(veiculoId)).filter(x => x.id !== id));
    toast(`${primeiroNome(c.nome)} não tem mais acesso ao veículo.`);
    if (App().telaAtual() === 'v-compartilhar') renderCompartilhar(veiculoId);
  }

  // ------------------------------------------------------------------
  //  Despesas (seguro, impostos, multas, outros) e Impostos (IPVA, licenciamento)
  // ------------------------------------------------------------------
  async function renderMenu(veiculoId, menu) {
    const v = await veiculoAtivo(veiculoId);
    if (!v || !['despesas', 'impostos'].includes(menu)) return false;
    const regs = await gastosDo(veiculoId);
    const resumo = (tipos) => {
      const rs = regs.filter(r => tipos.includes(r.tipo));
      return rs.length ? brl(totalDe(rs)) : 'Nenhum lançamento';
    };
    const opcoes = menu === 'impostos'
      ? [{ tipo: 'ipva', icone: '🏛️', nome: 'IPVA' }, { tipo: 'licenciamento', icone: '📄', nome: 'Licenciamento' }]
      : [{ tipo: 'seguro', icone: '🛡️', nome: 'Seguro' }, { menu: 'impostos', icone: '🏛️', nome: 'Impostos', tipos: ['ipva', 'licenciamento'] },
        { tipo: 'multa', icone: '🚨', nome: 'Multas' }, { tipo: 'outros', icone: '📦', nome: 'Outros' }];
    $('vm-titulo').textContent = menu === 'impostos' ? 'Impostos' : 'Despesas';
    $('vm-sub').textContent = nomeVeiculo(v);
    $('vm-opcoes').innerHTML = opcoes.map(o => `<button class="opcao-grande" type="button" id="vm-${o.tipo || o.menu}" ` +
      `${o.menu ? `data-menu="${o.menu}"` : `data-tipo="${o.tipo}"`}><span class="icone-mais" aria-hidden="true">${o.icone}</span>` +
      `<b>${esc(o.nome)}</b><small>${esc(resumo(o.tipos || [o.tipo]))}</small></button>`).join('');
    return true;
  }

  // ------------------------------------------------------------------
  //  Lista de um tipo de gasto (com o botão Adicionar)
  // ------------------------------------------------------------------
  async function renderLista(veiculoId, tipo) {
    const v = await veiculoAtivo(veiculoId);
    const t = TIPOS[tipo];
    if (!v || !t) return false;
    const todos = await gastosDo(veiculoId);
    const regs = todos.filter(r => r.tipo === tipo).sort((a, b) => compararData(b, a));
    const arqs = await arquivosDe(regs.map(r => r.id));
    const km = TEM_KM.has(tipo) ? analisarKm(todos) : new Map();
    $('vl-titulo').textContent = t.lista || t.nome;
    $('vl-sub').textContent = nomeVeiculo(v);
    $('vl-adicionar').textContent = t.adicionar || '+ Adicionar';
    $('vl-totais').innerHTML = tipo === 'galeria' ? '' : `<div><small>Total</small> <b>${brl(totalDe(regs))}</b></div>`;
    const autorDe = await autores(v, todos);
    marcarConferir(todos, v); // V12
    // v17: na Galeria, as fotos tiradas no cadastro do veículo aparecem primeiro, num cartão só
    const fotosV = tipo === 'galeria' ? await fotosDoCadastro(v.id) : [];
    $('vl-lista').innerHTML = (fotosV.length ? cartaoFotosVeiculo(fotosV, v.id) : '') + (regs.length
      ? regs.map(r => cartaoGasto(r, arqs[r.id] || [], km.get(r.id), tipo === 'galeria', autorDe(r))).join('')
      : `<div class="vazio">${esc(t.vazio || 'Nada lançado ainda.')}</div>`);
    return true;
  }

  /** v17: as fotos tiradas no cadastro do veículo (ficam guardadas no próprio veículo). */
  async function fotosDoCadastro(veiculoId) {
    return (await Banco.porIndice('arquivos', 'lancamentoId', veiculoId))
      .filter(a => a.tipo === 'foto' && !a.remover)
      .sort((a, b) => (a.criadoEm || 0) - (b.criadoEm || 0));
  }
  function cartaoFotosVeiculo(fotos, veiculoId) {
    const primeira = fotos.find(a => a.blob);
    const mini = `<div class="miniatura">${primeira ? `<img src="${App().urlDe(primeira.blob)}" alt="" loading="lazy" decoding="async">` : '📷'}</div>`;
    return `<div class="cartao com-miniatura cartao-cadastro" role="button" data-fotos-veiculo="${esc(veiculoId)}">${mini}` +
      '<div class="corpo"><div class="desc"><span class="icone-tipo" aria-hidden="true">🚗</span> Fotos do veículo</div>' +
      `<div class="meta">${App().plural(fotos.length, '1 foto', '# fotos')} · tiradas no cadastro</div></div>` +
      `<div class="direita"><span class="valor">📷 ${fotos.length}</span><span class="selo cadastro">Cadastro</span></div></div>` +
      '<div class="galeria-sep">Galeria</div>';
  }
  /** v17: tela de ver as fotos do cadastro (o lápis abre o Editar veículo, onde dá para colocar ou tirar fotos). */
  async function htmlFotosVeiculo(veiculoId) {
    const v = await veiculoAtivo(veiculoId);
    if (!v) return null;
    const fotos = await fotosDoCadastro(veiculoId);
    if (!fotos.length) return null;
    const dono = ehMeu(v);
    const corpo = '<div class="ver-cab"><div><div class="t">🚗 Fotos do cadastro</div>' +
      `<div class="s">${App().plural(fotos.length, '1 foto', '# fotos')} · tiradas ao cadastrar o veículo</div></div></div>` +
      `<div class="ver-secao">Fotos</div><div class="ver-fotos grande" id="ver-fotos">${App().fotosVerHtml(fotos, 'ver-fotos')}</div>` +
      (dono ? '<div class="ver-rodape">Para colocar ou tirar fotos daqui, toque no lápis ✏️ (abre o Editar veículo).</div>'
        : App().rodapeVer(false, 'Só o dono do veículo pode mudar estas fotos.'));
    return { titulo: 'Fotos do veículo', sub: nomeVeiculo(v), corpo, podeEditar: dono, editar: () => ir('veiculo-form', { veiculoId }) };
  }

  // ------------------------------------------------------------------
  //  Gasto do veículo: novo, editar e revisar (os campos mudam com o tipo)
  // ------------------------------------------------------------------
  let VR = null;

  function novoGasto(veiculoId, tipo) {
    return {
      id: novoId(), veiculoId, tipo, data: hoje(), valor: null, formaPagamento: '', descricao: '', hodometro: null,
      combustivel: '', tanqueCheio: false, precoLitro: null, litros: null, seguradora: '', apolice: '', validade: '',
      local: '', lat: null, lng: null, status: 'confirmado', fonte: '', qrNota: '', observacao: '',
      criadoEm: Date.now(), versaoBase: 0
    };
  }

  async function prepararRegistro(dados) {
    let r;
    let modo;
    if (dados.registroId) {
      const salvo = await Banco.obter('registros', dados.registroId);
      if (!salvo || salvo.excluirPendente) return false;
      r = JSON.parse(JSON.stringify(salvo));
      modo = r.status === 'revisar' ? 'revisar' : 'editar';
    } else {
      if (!TIPOS[dados.tipo]) return false;
      r = novoGasto(dados.veiculoId, dados.tipo);
      modo = 'novo';
    }
    const v = await veiculoAtivo(r.veiculoId);
    if (!v) return false;
    const arquivos = modo === 'novo' ? [] : (await Banco.porIndice('arquivos', 'lancamentoId', r.id)).filter(a => !a.remover);
    if (r.status === 'aguardando_ia' && r.lerVoz === undefined && r.lerNota === undefined) {
      // lançado em outro celular: lê o que estiver anexado (áudio e/ou nota do posto)
      r.lerVoz = arquivos.some(a => a.tipo === 'audio');
      r.lerNota = r.tipo === 'abastecimento' && (arquivos.some(a => a.tipo === 'foto') || !!r.qrNota);
    }
    const aberto = modo === 'novo' ? null : JSON.parse(JSON.stringify(r)); // v27: como estava guardado quando a tela abriu
    if (VR && VR.relogio) clearInterval(VR.relogio);
    if (Gravador.gravando()) Gravador.cancelar();
    VR = {
      modo, r, veiculo: v, token: novoId(), aberto,
      outros: (await gastosDo(v.id)).filter(x => x.id !== r.id),
      arquivos,
      fotosNovas: [], removerIds: [], audiosNovos: [], alterado: false, notaOficina: [], // v18: a nota da oficina
      // valores que o app pôs sozinho (a leitura da IA pode trocar); o que a pessoa digita sai daqui
      auto: new Set(modo === 'novo' ? ['data', 'precoLitro', 'local', 'tanqueCheio'] : (r.status === 'aguardando_ia' ? (r.automaticos || []) : [])),
      // V6: valores que a IA leu (uma leitura nova, com mais áudios ou fotos, pode trocar); o que a pessoa digita sai daqui
      ia: new Set(modo === 'novo' ? [] : (r.lidosIA || [])),
      gps: null, localPendente: !!r.localPendente, localCoordenadas: r.localCoordenadas || '',
      lendo: '', msgLeitura: null, leituraAgora: null, relogio: null,
      // v23: a IA lê em segundo plano, uma leva por vez, só o que ainda não foi lido (as fotos e os áudios lidos ficam marcados)
      lidas: new Set(arquivos.filter(a => a.lido || (a.tipo === 'foto' && !r.lerNota) || (a.tipo === 'audio' && !r.lerVoz)).map(a => a.id)),
      lidasAgora: new Set(), lendoIds: new Set(), lendoQr: false, qrLido: !!r.qrLido || (!r.lerNota && !!r.qrNota), lote: null, leituraManual: false,
      // valor do litro, litros e total: 'user' (digitado), 'ia' (lido pela IA), 'pre' (preço sugerido), 'calc' (calculado) ou 'vazio'
      calc: { precoLitro: 'vazio', litros: 'vazio', valor: 'vazio' },
      // compartilhado: quem não lançou (e não é o dono do veículo) só vê (V5)
      somenteLeitura: modo !== 'novo' && !podeAlterar(r, v),
      autor: '',
      conf0: { litros: r.litros, km: r.hodometro, cheio: !!r.tanqueCheio } // v21: para saber se o que foi confirmado mudou
    };
    if (modo !== 'novo' && (!ehMeu(v) || r.meu === false || (await compartilhamentosDe(v.id)).length)) {
      VR.autor = r.meu === false ? primeiroNome(r.participante) || 'outra pessoa' : 'você';
    }
    if (modo === 'novo' && r.tipo === 'abastecimento') {
      // o próximo abastecimento vem com o combustível, o valor do litro e a forma de pagamento do último deste veículo
      const ultimo = VR.outros.filter(x => x.tipo === 'abastecimento').sort(compararData).pop();
      if (ultimo && ultimo.combustivel) { r.combustivel = ultimo.combustivel; VR.auto.add('combustivel'); }
      if (ultimo && ultimo.formaPagamento) { r.formaPagamento = ultimo.formaPagamento; VR.auto.add('formaPagamento'); }
      if (ultimo && ultimo.tanqueCheio) r.tanqueCheio = true; // V14: o último foi de tanque cheio: este já vem marcado
      r.precoLitro = r.combustivel ? ultimoPreco(r.combustivel) : null;
    }
    // V11: no formulário, o "Valor total" do abastecimento é o total da bomba (valor pago + desconto)
    if (r.tipo === 'abastecimento' && Number(r.desconto) > 0 && r.valor != null) r.valor = totalBomba(r);
    VR.totalAuto = r.tipo === 'manutencao' && r.valor == null; // V11: o total acompanha a soma dos itens
    if (r.tipo === 'abastecimento') prepararTres();
    montarFormRegistro();
    await preencherFormRegistro();
    if (!VR.somenteLeitura) Rascunho.comecar(rascunhoRegistro()); // v17: o que for preenchido fica guardado sozinho
    if (modo === 'novo' && TEM_LOCAL.has(r.tipo) && !dados.restaurar) capturarLocal(VR.token, false);
    return true;
  }

  // ------------------------------------------------------------------
  //  v17: rascunho do gasto do veículo e do cadastro do veículo
  // ------------------------------------------------------------------
  function rascunhoRegistro() {
    const meu = VR;
    const id = 'reg:' + VR.r.id;
    return {
      id, tela: 'v-registro',
      estado: () => {
        if (VR !== meu || !VR || VR.somenteLeitura) return null;
        const gravando = Gravador.gravando();
        if (!(VR.alterado || VR.fotosNovas.length || VR.audiosNovos.length || gravando || (VR.notaOficina || []).length)) return null;
        const r = JSON.parse(JSON.stringify(VR.r));
        if ($('vr-conteudo').querySelector('#vr-data')) lerCamposDoForm(r);
        const arquivos = VR.fotosNovas.map(f => ({ id: f.id, tipo: 'foto', blob: f.blob, qr: f.qr || '' }))
          .concat(VR.audiosNovos.map(a => ({ id: a.id, tipo: 'audio', blob: a.blob, mime: a.mime, duracao: a.duracao })))
          .concat((VR.notaOficina || []).map(a => ({ id: a.id, tipo: a.tipo, blob: a.blob, mime: a.mime, nome: a.nome, oficina: true }))); // v18
        if (gravando && VR.gravandoId) {
          const p = Gravador.parcial();
          if (p) arquivos.push({ id: VR.gravandoId, tipo: 'audio', blob: p.blob, mime: p.blob.type || 'audio/webm', duracao: p.duracao });
        }
        const t = TIPOS[r.tipo];
        const nFotos = VR.arquivos.filter(a => a.tipo === 'foto' && !VR.removerIds.includes(a.id)).length + VR.fotosNovas.length;
        const nAudios = arquivos.filter(a => a.tipo === 'audio').length;
        const detalhe = [VR.veiculo.modelo, nFotos ? App().plural(nFotos, '1 foto', '# fotos') : '', nAudios ? App().plural(nAudios, '1 áudio', '# áudios') : '',
          r.hodometro != null ? fmtKm(r.hodometro) : '', r.valor > 0 ? brl(r.valor) : ''].filter(Boolean).join(' · ');
        return {
          tipo: 'reg', titulo: VR.modo === 'novo' ? `${t.nome === 'Galeria' ? 'Item da galeria' : t.nome} não ${/a$/.test(t.nome) ? 'salva' : 'salvo'}` : 'Alteração não salva',
          icone: t.icone, detalhe, alvo: { loja: 'registros', id: r.id },
          dados: {
            tela: VR.modo === 'novo' ? { veiculoId: r.veiculoId, tipo: r.tipo } : { registroId: r.id },
            modo: VR.modo, r, removerIds: VR.removerIds.slice(), auto: Array.from(VR.auto), ia: Array.from(VR.ia), calc: Object.assign({}, VR.calc),
            gps: VR.gps || null, localPendente: !!VR.localPendente, localCoordenadas: VR.localCoordenadas || '',
            marcadoNoMapa: !!VR.marcadoNoMapa, enderecoMapa: VR.enderecoMapa || '', totalAuto: !!VR.totalAuto, aberto: VR.aberto || null // v27
          },
          arquivos
        };
      }
    };
  }
  function rascunhoVeiculo() {
    const id = 'veic:' + VF.rascId;
    return {
      id, tela: 'veiculo-form',
      estado: () => {
        if ('veic:' + VF.rascId !== id || !(VF.alterado || VF.fotosNovas.length)) return null;
        const campos = {};
        ['vf-montadora', 'vf-modelo', 'vf-ano', 'vf-placa', 'vf-cor', 'vf-obs', 'vf-tanque'].forEach((c) => { campos[c] = $(c).value; });
        const nFotos = VF.existentes.filter(a => !VF.removerIds.includes(a.id)).length + VF.fotosNovas.length;
        const detalhe = [[campos['vf-modelo'].trim(), campos['vf-placa'].trim()].filter(Boolean).join(' '), nFotos ? App().plural(nFotos, '1 foto', '# fotos') : '']
          .filter(Boolean).join(' · ');
        return {
          tipo: 'veiculo', titulo: VF.id ? 'Alteração do veículo não salva' : 'Veículo não salvo', icone: VF.tipo === 'moto' ? '🏍️' : '🚗', detalhe,
          alvo: { loja: 'veiculos', id: VF.id || VF.rascId },
          dados: { veiculoId: VF.id || null, rascId: VF.rascId, campos, tipo: VF.tipo, removerIds: VF.removerIds.slice() },
          arquivos: VF.fotosNovas.map(f => ({ id: f.id, tipo: 'foto', blob: f.blob }))
        };
      }
    };
  }
  /** Continuar um rascunho de veículo (cartão da tela inicial). */
  async function restaurarRascunho(rs) {
    const d = rs.dados || {};
    if (rs.tipo === 'veiculo') {
      if (!(await preparar('veiculo-form', { veiculoId: d.veiculoId }))) { toast('Este veículo não existe mais.'); return; }
      App().mostrarTela('veiculo-form', { dados: { veiculoId: d.veiculoId } });
      VF.rascId = d.rascId || VF.rascId;
      Object.keys(d.campos || {}).forEach((c) => { if ($(c)) $(c).value = d.campos[c]; });
      marcarTipo(d.tipo);
      contarLetrasObs();
      VF.removerIds = d.removerIds || [];
      VF.fotosNovas = rs.arquivos.filter(a => a.tipo === 'foto').map(a => ({ id: a.id, blob: a.blob }));
      VF.alterado = true;
      renderFotosVeiculo();
      Rascunho.comecar(rascunhoVeiculo());
      Rascunho.faixaRecuperado($('tela-veiculo-form').querySelector('.conteudo'));
      return;
    }
    // gasto do veículo: a tela abre do jeito de sempre e recebe o que estava preenchido
    const tela = Object.assign({}, d.tela, { restaurar: true });
    if (!(await preparar('v-registro', tela))) { toast('Este veículo não existe mais.'); return; }
    App().mostrarTela('v-registro', { dados: d.tela });
    Object.assign(VR.r, d.r);
    VR.aberto = d.aberto || null; // v27 (rascunho de antes: vale tudo o que está nele, como era)
    VR.removerIds = d.removerIds || [];
    VR.auto = new Set(d.auto || []);
    VR.ia = new Set(d.ia || []);
    VR.calc = Object.assign(VR.calc, d.calc || {});
    VR.totalAuto = !!d.totalAuto;
    VR.fotosNovas = rs.arquivos.filter(a => a.tipo === 'foto' && !a.oficina).map(a => ({ id: a.id, blob: a.blob, qr: a.qr || '' }));
    VR.notaOficina = rs.arquivos.filter(a => a.oficina).map(a => ({ id: a.id, tipo: a.tipo, blob: a.blob, mime: a.mime || a.blob.type, nome: a.nome || '' })); // v18
    renderNotaOficina();
    VR.audiosNovos = rs.arquivos.filter(a => a.tipo === 'audio').map(a => ({ id: a.id, blob: a.blob, duracao: a.duracao || 1, mime: a.mime || a.blob.type || 'audio/webm' }));
    if (VR.audiosNovos.length) VR.r.lerVoz = true;
    montarFormRegistro();
    await preencherFormRegistro();
    VR.gps = d.gps || null;
    VR.localPendente = !!d.localPendente;
    VR.localCoordenadas = d.localCoordenadas || '';
    VR.marcadoNoMapa = !!d.marcadoNoMapa;
    VR.enderecoMapa = d.enderecoMapa || '';
    VR.alterado = true;
    if (VR.r.tipo === 'abastecimento') { renderAudios(); renderIA(); }
    Rascunho.comecar(rascunhoRegistro());
    Rascunho.faixaRecuperado($('vr-conteudo'));
  }

  function campoValorHtml(id, rotulo, casas = 2, exemplo) {
    return `<label for="${id}">${rotulo}</label><input id="${id}" class="caixa-registradora" data-casas="${casas}" ` +
      `inputmode="numeric" autocomplete="off" placeholder="${exemplo || (casas === 3 ? '0,000' : '0,00')}">`;
  }
  // as datas abrem o calendário do app (V5); o botão guarda a data em "value" (aaaa-mm-dd)
  function campoDataHtml(rotulo = 'Data', id = 'vr-data', opcional = false) {
    return `<label for="${id}">${rotulo}</label><button type="button" class="campo-data" id="${id}"${opcional ? ' data-opcional="1"' : ''}></button>`;
  }
  const HTML_KM = '<label for="vr-km">Hodômetro (km)</label><input id="vr-km" inputmode="numeric" autocomplete="off">' +
    '<small class="aviso-campo" id="vr-km-aviso"></small>';
  const HTML_PAGAMENTO = '<label for="vr-pagamento">Forma de pagamento</label><select id="vr-pagamento"></select>';
  const HTML_LOCAL = '<div class="rotulo-com-botao"><label for="vr-local">Local</label>' +
    '<button type="button" class="link-pequeno" id="vr-gps">📍 Usar minha localização</button></div>' +
    '<div class="campo-com-x"><input id="vr-local" autocomplete="off" autocapitalize="sentences" placeholder="Endereço ou nome do lugar">' +
    '<button type="button" class="limpar-campo oculto" id="vr-local-limpar" aria-label="Apagar o local" title="Apagar o local">×</button></div>';
  // V14: posto (abastecimento) e oficina (manutenção): um campo de tocar, no fim do formulário, antes do Salvar.
  // O valor continua no campo "vr-local" (escondido); tocar abre a folha com os lugares da pessoa e "Cadastrar novo".
  const htmlCampoLugar = (rotulo) => `<label for="vr-campo-lugar">${rotulo}</label><input type="hidden" id="vr-local">` +
    '<button type="button" class="campo-posto" id="vr-campo-lugar"></button>';
  function campoDescricaoHtml(rotulo, exemplo) {
    return `<label for="vr-descricao">${rotulo}</label><textarea id="vr-descricao" rows="3" autocapitalize="sentences" placeholder="${exemplo}"></textarea>`;
  }

  function montarFormRegistro() {
    const { r, modo } = VR;
    const t = TIPOS[r.tipo];
    $('vr-titulo').textContent = modo === 'novo' ? t.novo : modo === 'revisar' ? 'Revisar ' + t.nome.toLowerCase() : t.nome;
    $('vr-sub').textContent = nomeVeiculo(VR.veiculo);
    let html = '';
    switch (r.tipo) {
      case 'abastecimento':
        html = '<div class="linha-botoes botoes-foto botoes-leitura">' +
            '<button class="botao" type="button" id="vr-voz">🎤 Gravar áudio</button>' +
            '<button class="botao" type="button" id="vr-foto">📷 Fotos</button></div>' +
          '<small class="dica dica-leitura" id="vr-dica-leitura">Grave áudios contando o abastecimento e/ou tire fotos da nota, da bomba ' +
            '(valor do litro, litros e total) e do painel (hodômetro). A IA lê tudo junto e preenche os campos vazios.</small>' +
          '<div id="vr-ia"></div>' +
          '<div id="vr-audios"></div>' +
          '<div id="vr-bloco-fotos" class="oculto"><label>Fotos do abastecimento</label><div class="fotos" id="vr-fotos"></div></div>' +
          '<label for="vr-combustivel">Combustível</label>' +
          '<div class="linha-combustivel"><select id="vr-combustivel"></select>' +
            '<label class="marcar"><input type="checkbox" id="vr-tanque"> Tanque cheio</label></div>' +
          HTML_KM +
          // dois dos três valores bastam: o app calcula o outro
          '<div class="tres-colunas">' +
            `<div>${campoValorHtml('vr-preco', '<span id="vr-preco-rotulo">Valor do litro</span>', 3, 'R$ 0,000')}</div>` +
            `<div>${campoValorHtml('vr-litros', '<span id="vr-litros-rotulo">Litros</span>', 3)}</div>` +
            `<div>${campoValorHtml('vr-valor', '<span id="vr-valor-rotulo">Valor total</span>', 2, 'R$ 0,00')}</div></div>` +
          '<div class="tres-info" id="vr-tres"></div>' +
          '<small class="dica-preco" id="vr-preco-dica"></small>' + // V12: o preço do último abastecimento neste posto
          '<div id="vr-cabe"></div>' + // V12: não cabe no tanque
          // V11: desconto (o valor pago fica total da bomba − desconto)
          // V16: ao lado, o galão (quanto do tanque foi abastecido); o desconto fica mais estreito
          '<div class="desc-linha"><div class="esq" id="vr-desc-esq">' +
          '<button type="button" class="link-pequeno" id="vr-tem-desconto">🏷️ Teve desconto?</button>' +
          `<div id="vr-desc-bloco" class="oculto">${campoValorHtml('vr-desconto', 'Desconto (R$) <small class="opcional">(opcional)</small>')}` +
          '<div class="valor-pago" id="vr-pago"></div></div></div>' +
          '<div class="galao oculto" id="vr-galao" aria-live="polite"></div></div>' +
          campoDataHtml() + HTML_PAGAMENTO + htmlCampoLugar('Posto'); // V14: o posto vai para o fim
        break;
      case 'manutencao':
        // V11: nome (opcional) e os itens: quantidade × valor de cada; o total acompanha a soma até a pessoa mudar
        // v18: a IA lê a nota da oficina (foto, PDF ou o XML da nota) e preenche os campos vazios
        html = campoDataHtml() + HTML_KM +
          '<div class="ler-nota" id="vr-ler-oficina"><b>🧾 Tem a nota da oficina?</b><small class="dica">A IA lê e preenche os serviços, as peças e o total.</small>' +
          '<div class="linha-botoes botoes-foto"><button class="botao pequeno" type="button" id="vr-oficina-foto">📷 Tirar foto</button>' +
          '<label class="botao pequeno arquivo">📄 Arquivo<input type="file" multiple id="vr-oficina-arq" accept="application/pdf,.pdf,image/*,.xml,text/xml,application/xml,.doc,.docx,.xls,.xlsx"></label></div>' +
          '<div class="arq-lista oculto" id="vr-oficina-lista"></div><div id="vr-oficina-res"></div></div>' +
          '<label for="vr-descricao">Nome da manutenção <small class="opcional">(opcional)</small></label>' +
          '<textarea id="vr-descricao" rows="1" class="cresce" autocapitalize="sentences" placeholder="Ex.: Revisão dos 115 mil km"></textarea>' +
          '<label>Serviços e peças <small class="opcional">(quantidade × valor de cada)</small></label><div id="vr-itens"></div>' +
          '<button type="button" class="botao pequeno" id="vr-add-item">+ Adicionar item</button>' +
          '<div id="vr-pneus"></div>' + // V12: quais pneus foram trocados
          campoValorHtml('vr-valor', 'Valor total (R$)') + '<small class="dica" id="vr-soma"></small>' + HTML_PAGAMENTO + htmlCampoLugar('Oficina'); // V14
        break;
      case 'seguro':
        html = campoDataHtml() +
          '<label for="vr-seguradora">Nome da seguradora</label><input id="vr-seguradora" autocapitalize="words" autocomplete="off" placeholder="Ex.: Porto Seguro">' +
          campoValorHtml('vr-valor', 'Valor (R$)') +
          '<div class="duas-colunas"><div><label for="vr-apolice">Nº da apólice</label><input id="vr-apolice" autocomplete="off"></div>' +
          `<div>${campoDataHtml('Validade', 'vr-validade', true)}</div></div>` +
          HTML_PAGAMENTO;
        break;
      case 'ipva':
      case 'licenciamento':
        html = campoValorHtml('vr-valor', 'Valor pago (R$)') + campoDataHtml() + HTML_PAGAMENTO;
        break;
      case 'multa':
        html = campoDataHtml('Data da infração') + campoValorHtml('vr-valor', 'Valor (R$)') +
          campoDescricaoHtml('Descrição', 'Ex.: Excesso de velocidade') + HTML_PAGAMENTO;
        break;
      case 'outros':
        html = campoValorHtml('vr-valor', 'Valor (R$)') + campoDescricaoHtml('Descrição', 'Ex.: Lavagem completa') +
          campoDataHtml() + HTML_PAGAMENTO;
        break;
      case 'galeria':
        html = campoDataHtml() + HTML_LOCAL + campoDescricaoHtml('Texto', 'Ex.: Arranhão na porta de trás') +
          '<label>Fotos</label><div class="fotos" id="vr-fotos"></div>' +
          '<div class="linha-botoes botoes-foto"><button class="botao pequeno" type="button" id="vr-camera">📷 Tirar foto</button>' +
          '<label class="botao pequeno arquivo">🖼️ Galeria<input type="file" accept="image/*" multiple id="vr-galeria"></label></div>';
        break;
    }
    if (VR.somenteLeitura) {
      html = html.replace(/<div class="ler-nota" id="vr-ler-oficina">[\s\S]*?<div id="vr-oficina-res"><\/div><\/div>/, ''); // v18: só quem pode alterar lê a nota
      html = `<div class="nota-autor">👤 Lançado por <b>${esc(VR.autor)}</b>. Só quem lançou (ou o dono do veículo) pode alterar ou excluir.</div>` + html;
    } else {
      if (VR.autor) html = `<div class="nota-autor">👤 Lançado por <b>${esc(VR.autor)}</b>.</div>` + html;
      html += `<div class="rodape-form"><button class="botao primario grande" id="vr-salvar" type="button">${modo === 'revisar' ? 'Confirmar' : 'Salvar'}</button>` +
        (modo === 'novo' ? '' : `<button class="botao perigo" id="vr-excluir" type="button">${esc(t.excluir)}</button>`) + '</div>';
    }
    $('vr-conteudo').innerHTML = html;
    $('vr-conteudo').classList.toggle('somente-leitura', VR.somenteLeitura);
    $('vr-conteudo').querySelectorAll('.caixa-registradora').forEach(caixaRegistradora);
    if ($('vr-km')) mascaraKm($('vr-km'));
  }

  async function preencherFormRegistro() {
    const r = VR.r;
    const L = await App().listas();
    if ($('vr-data')) definirData($('vr-data'), r.data || hoje());
    if ($('vr-valor')) $('vr-valor').value = paraMascara(r.valor, 2);
    if ($('vr-pagamento')) App().preencherSelect($('vr-pagamento'), meiosVeiculo(L.meios), r.formaPagamento, 'Não informado');
    if ($('vr-descricao')) { $('vr-descricao').value = r.descricao || ''; crescer($('vr-descricao')); }
    if (r.tipo === 'manutencao') { // V11
      const itens = (r.itens || []).filter(i => i && (i.nome || i.valor != null));
      $('vr-itens').innerHTML = '';
      itens.forEach(i => addItemMan(i));
      if (!itens.length && VR.modo === 'novo') addItemMan({});
      atualizarItensMan();
      Pneus.iniciarForm({ r, v: VR.veiculo, outros: VR.outros, somenteLeitura: VR.somenteLeitura, aoMudar: () => { VR.alterado = true; } }); // V12
    }
    if ($('vr-local')) { $('vr-local').value = r.local || ''; atualizarXLocal(); }
    VR.lugar = null;
    VR.marcadoNoMapa = false;
    VR.enderecoMapa = '';
    VR.detectado = null; // V14
    VR.cadastradoAgora = '';
    VR.nomeVisto = null;
    if ($('vr-lugares') || $('vr-campo-lugar')) renderLugaresReg(); // V12
    if ($('vr-km')) $('vr-km').value = textoKm(r.hodometro);
    if ($('vr-seguradora')) {
      $('vr-seguradora').value = r.seguradora || '';
      $('vr-apolice').value = r.apolice || '';
      definirData($('vr-validade'), r.validade || '');
    }
    if (r.tipo === 'abastecimento') {
      const opcoes = COMBUSTIVEIS.slice();
      if (r.combustivel && !opcoes.includes(r.combustivel)) opcoes.unshift(r.combustivel);
      $('vr-combustivel').innerHTML = '<option value="">Escolha</option>' +
        opcoes.map(c => `<option${c === r.combustivel ? ' selected' : ''}>${esc(c)}</option>`).join('');
      $('vr-tanque').checked = !!r.tanqueCheio;
      $('vr-preco').value = paraMascara(r.precoLitro, 3);
      $('vr-litros').value = paraMascara(r.litros, 3);
      atualizarRotulosCombustivel();
      if (Number(r.desconto) > 0) { $('vr-desconto').value = paraMascara(r.desconto, 2); mostrarDesconto(false); } // V11
      recalcularTres(null);
      atualizarBotaoVoz();
      renderIA();
      renderAudios();
      if (VR.somenteLeitura && $('vr-dica-leitura')) $('vr-dica-leitura').classList.add('oculto');
    }
    if (TEM_KM.has(r.tipo)) { atualizarPlaceholderKm(); atualizarAvisoKm(); }
    if (r.tipo === 'abastecimento' || r.tipo === 'galeria') await renderFotos();
    marcarFaltando(); // V11: no "revisar", o que falta fica marcado
    if (VR.somenteLeitura) {
      // só ver: os campos ficam desligados (as fotos e o áudio continuam abrindo)
      $('vr-conteudo').querySelectorAll('input, select, textarea, button').forEach((el) => {
        if (el.dataset.ouvir || el.closest('#vr-fotos')) return;
        el.disabled = true;
      });
    }
  }

  // ---- abastecimento: combustível, último preço, litros e hodômetro ----
  function ultimoPreco(comb) {
    const todos = VR.outros.filter(x => x.tipo === 'abastecimento' && x.combustivel === comb && x.precoLitro > 0).sort(compararData);
    VR.precoDica = '';
    // V12: no posto escolhido, o preço do último abastecimento lá
    const g = VR.lugar;
    if (g) {
      const u = todos.filter(x => (g.cnpj && x.cnpj === g.cnpj) || g.chaves.has(Lugares._normalizar(Lugares.nomeDoLocal(x.local)))).pop();
      if (u) {
        VR.precoDica = `🧮 Valor do ${comb === 'GNV' ? 'm³' : 'litro'}: o último que você pagou de ${comb} no ${g.nome} (${dataCurta(u.data)}).`;
        return u.precoLitro;
      }
    }
    const r = todos.pop();
    return r ? r.precoLitro : null;
  }
  /** O valor do litro vem com o último que a pessoa pagou por esse combustível (ela pode trocar). */
  function aplicarUltimoPreco() {
    const campo = $('vr-preco');
    if (!campo || ['user', 'ia', 'calc'].includes(VR.calc.precoLitro)) return; // digitado, lido ou calculado: fica
    const comb = $('vr-combustivel').value;
    const preco = comb ? ultimoPreco(comb) : null;
    campo.value = paraMascara(preco, 3);
    VR.calc.precoLitro = preco ? 'pre' : 'vazio';
  }
  function atualizarRotulosCombustivel() {
    const gnv = $('vr-combustivel').value === 'GNV';
    if ($('vr-preco-rotulo')) $('vr-preco-rotulo').textContent = gnv ? 'Valor do m³' : 'Valor do litro';
    if ($('vr-litros-rotulo')) $('vr-litros-rotulo').textContent = gnv ? 'Metros cúbicos' : 'Litros';
  }
  function aoMudarCombustivel() {
    aplicarUltimoPreco();
    atualizarRotulosCombustivel();
    recalcularTres(null);
  }

  // ---- valor do litro × litros = valor total: com dois, o app calcula o terceiro (V5) ----
  /** De onde vem cada um dos três valores ao abrir o gasto. */
  function prepararTres() {
    const r = VR.r;
    const c = VR.calc;
    const tem = (k) => Number(r[k]) > 0;
    Object.keys(c).forEach((k) => { c[k] = tem(k) ? (VR.ia.has(k) ? 'ia' : 'user') : 'vazio'; });
    if (VR.modo === 'novo') { if (tem('precoLitro')) c.precoLitro = 'pre'; return; }
    const auto = new Set(r.automaticos || []);
    if (r.status === 'aguardando_ia' && tem('precoLitro') && auto.has('precoLitro') && r.calculado !== 'precoLitro') c.precoLitro = 'pre';
    // o que o app calculou continua automático (guardado neste celular; vindo de outro celular, os litros)
    // V11: lido da bomba/nota (IA ou SEFAZ): os três valores são os da bomba; nenhum é refeito pela conta
    const lidoDaBomba = /ia|sefaz/.test(String(r.fonte || '')) && !r.calculado;
    if (!lidoDaBomba && tem('precoLitro') && tem('litros') && tem('valor') && !difValores(r.precoLitro, r.litros, r.valor)) {
      c[Object.keys(c).includes(r.calculado) ? r.calculado : 'litros'] = 'calc';
    }
  }
  /**
   * Refaz a conta depois que um dos três mudou (origemId: o campo que a pessoa mexeu).
   * O campo calculado nunca é o que a pessoa está digitando: ele é refeito quando ela sai do campo.
   */
  function recalcularTres(origemId, { ignorarFoco = false } = {}) {
    if (!VR || VR.r.tipo !== 'abastecimento' || !$('vr-preco')) return;
    const c = VR.calc;
    const T = ['precoLitro', 'litros', 'valor'];
    const val = {};
    T.forEach((k) => { val[k] = daMascara($(ID_TRES[k])); });
    if (origemId && TRES[origemId]) { const k = TRES[origemId]; c[k] = val[k] > 0 ? 'user' : 'vazio'; }
    const ativo = document.activeElement;
    const focado = !ignorarFoco && ativo && TRES[ativo.id] ? ativo.id : '';
    const base = T.filter(k => (c[k] === 'user' || c[k] === 'ia') && val[k] > 0);
    if (base.length < 2 && c.precoLitro === 'pre' && val.precoLitro > 0) base.push('precoLitro'); // o último preço pago
    if (base.length === 2) {
      const falta = T.find(k => !base.includes(k));
      if (ID_TRES[falta] !== focado && origemId !== ID_TRES[falta]) {
        const novo = Sync.calcularTerceiro(falta, val);
        $(ID_TRES[falta]).value = paraMascara(novo, falta === 'valor' ? 2 : 3);
        c[falta] = novo ? 'calc' : 'vazio';
      }
    } else if (base.length < 2) {
      T.forEach((k) => {
        if (c[k] === 'calc' && ID_TRES[k] !== focado) { $(ID_TRES[k]).value = ''; c[k] = 'vazio'; }
      });
    }
    T.forEach((k) => { if (c[k] === 'calc' || c[k] === 'pre') VR.auto.add(k); else VR.auto.delete(k); });
    atualizarTres();
  }
  /** Mostra qual valor foi calculado ou o ⚠️ quando os três foram digitados e não batem. */
  function atualizarTres() {
    const el = $('vr-tres');
    if (!el) return;
    atualizarPago(); // V11
    atualizarCabe(); // V12
    atualizarGalao(); // V16
    if ($('vr-preco-dica')) $('vr-preco-dica').textContent = VR.calc.precoLitro === 'pre' ? (VR.precoDica || '') : '';
    const c = VR.calc;
    const T = ['precoLitro', 'litros', 'valor'];
    T.forEach((k) => {
      const campo = $(ID_TRES[k]);
      campo.classList.toggle('calculado', c[k] === 'calc');
      if ((c[k] === 'calc' || c[k] === 'pre') && campo.value) campo.dataset.substituir = '1';
      else delete campo.dataset.substituir;
    });
    const gnv = $('vr-combustivel').value === 'GNV';
    const val = {};
    T.forEach((k) => { val[k] = daMascara($(ID_TRES[k])); });
    const naoBate = T.every(k => c[k] === 'user' || c[k] === 'ia') && difValores(val.precoLitro, val.litros, val.valor);
    if (naoBate) {
      el.innerHTML = '<button type="button" class="aviso-botao aviso-valores" id="vr-aviso-valores">⚠️ Os três valores não batem. Toque para ver.</button>';
      return;
    }
    const nomes = {
      precoLitro: gnv ? 'Valor do m³ calculado' : 'Valor do litro calculado',
      litros: gnv ? 'Metros cúbicos calculados' : 'Litros calculados',
      valor: 'Valor total calculado'
    };
    const calc = T.find(k => c[k] === 'calc');
    el.innerHTML = calc ? `<small>🧮 ${nomes[calc]} pelo app.</small>`
      : '<small>Preencha dois dos três valores: o app calcula o outro.</small>';
  }
  function explicarValores() {
    const val = {};
    ['precoLitro', 'litros', 'valor'].forEach((k) => { val[k] = daMascara($(ID_TRES[k])); });
    const texto = textoDifValores(val.precoLitro, val.litros, val.valor, $('vr-combustivel').value);
    if (!texto) return;
    App().escolher(`⚠️ Os três valores não batem: ${texto} Confira o valor do litro, os litros e o valor total (no painel da bomba ou na nota). ` +
      'Se estiverem certos (um desconto, por exemplo), dá para salvar assim mesmo: o lançamento fica marcado com ⚠️.',
    [{ valor: true, texto: 'Entendi', classe: 'primario' }]);
  }
  function posicaoAtual() {
    return { data: ($('vr-data') && $('vr-data').value) || VR.r.data, criadoEm: VR.r.criadoEm };
  }
  /** O gasto com hodômetro logo antes deste (pela data); num gasto novo, é o mais recente. */
  function kmAnterior() {
    const atual = posicaoAtual();
    const antes = VR.outros.filter(x => TEM_KM.has(x.tipo) && x.hodometro != null && compararData(x, atual) < 0).sort(compararData);
    return antes.length ? antes[antes.length - 1] : null;
  }
  function atualizarPlaceholderKm() {
    const campo = $('vr-km');
    if (!campo) return;
    const ant = kmAnterior();
    campo.placeholder = ant ? 'Último: ' + fmtKm(ant.hodometro) : 'Ex.: 105.000';
  }
  /** O km digitado combina com os gastos de antes e de depois? */
  function conflitoKm(km) {
    if (km == null) return null;
    const atual = posicaoAtual();
    const comKm = VR.outros.filter(x => TEM_KM.has(x.tipo) && x.hodometro != null).sort(compararData);
    const antes = comKm.filter(x => compararData(x, atual) < 0);
    const depois = comKm.filter(x => compararData(x, atual) > 0);
    const ant = antes[antes.length - 1];
    const prox = depois[0];
    if (ant && km < ant.hodometro) return { ref: ant, menor: true };
    if (prox && km > prox.hodometro) return { ref: prox, menor: false };
    return null;
  }
  function textoConflito(c) {
    const de = c.ref.tipo === 'manutencao' ? 'da manutenção' : 'do abastecimento';
    return c.menor
      ? `menor que o ${de} de ${dataCurta(c.ref.data)} (${fmtKm(c.ref.hodometro)})`
      : `maior que o ${de} de ${dataCurta(c.ref.data)} (${fmtKm(c.ref.hodometro)}), que é de depois`;
  }
  function atualizarAvisoKm() {
    const el = $('vr-km-aviso');
    if (!el) return;
    const km = daKm($('vr-km'));
    if (km == null) {
      el.className = 'aviso-campo';
      el.textContent = 'Se ficar em branco, o lançamento fica marcado com ⚠️.';
      return;
    }
    const c = conflitoKm(km);
    el.className = 'aviso-campo' + (c ? ' laranja' : '');
    el.textContent = c ? `⚠️ O hodômetro está ${textoConflito(c)}.` : '';
  }

  // ---- local pelo GPS (com internet vira endereço; sem internet ficam as coordenadas) ----
  function textoCoordenadas(p) { return `${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}`; }
  /** O × no fim do campo Local aparece quando há algo escrito (V5). */
  function atualizarXLocal() {
    const x = $('vr-local-limpar');
    if (x) x.classList.toggle('oculto', !$('vr-local').value || !!VR.somenteLeitura);
    if ($('vr-campo-lugar')) renderCampoLugar(); // V14
  }
  function limparLocal() {
    const c = $('vr-local');
    if (!c) return;
    c.value = '';
    VR.lugar = null; // V12
    if ($('vr-lugares')) renderLugaresReg();
    VR.auto.delete('local'); // o GPS que ainda responder não escreve mais aqui
    VR.localPendente = false;
    VR.alterado = true;
    atualizarXLocal();
    c.focus();
  }
  // ---- V12: lugares no formulário (postos e oficinas que a pessoa já usou; o lugar marcado) ----
  async function renderLugaresReg() {
    if (!VR || (!$('vr-lugares') && !$('vr-campo-lugar'))) return;
    const token = VR.token;
    const cat = Lugares.catDeReg(VR.r);
    if (!cat) return;
    const lista = await Lugares.daCategoria(cat);
    if (!VR || VR.token !== token) return;
    const nome = Lugares.nomeDoLocal($('vr-local').value);
    const igual = nome ? lista.find(g => Lugares._normalizar(g.nome) === Lugares._normalizar(nome) || g.chaves.has(Lugares._normalizar(nome))) : null;
    VR.lugar = igual || null;
    if ($('vr-campo-lugar')) { // V14: o campo de tocar
      if (VR.detectado && (!igual || VR.detectado.g.id !== igual.id)) VR.detectado = null;
      let det2 = null;
      if (!VR.detectado && !igual && VR.modo === 'novo' && VR.gpsAparelho && !VR.marcadoNoMapa) det2 = await Lugares.perto(VR.gpsAparelho, cat);
      if (!VR || VR.token !== token) return;
      VR.nomeVisto = Lugares._normalizar(nome);
      // o GPS reconheceu um lugar da pessoa e ela ainda não escolheu: já vem escolhido
      if (det2 && (VR.auto.has('local') || !$('vr-local').value.trim())) { VR.detectado = det2; escolherLugarReg(det2.g, true); return; }
      renderCampoLugar();
      return;
    }
    const det = VR.modo === 'novo' && VR.gps && !VR.marcadoNoMapa ? await Lugares.perto(VR.gps, cat) : null;
    if (!VR || VR.token !== token) return;
    $('vr-lugares').innerHTML = VR.somenteLeitura ? '' : Lugares.chipsHtml({
      lista, marcado: igual ? igual.id : '', detectado: det && (!igual || det.g.id === igual.id) ? det : null,
      rotulo: cat === 'posto' ? 'Seus postos' : 'Suas oficinas'
    });
    // o GPS reconheceu o lugar e a pessoa ainda não escolheu: já preenche
    if (det && !igual && (VR.auto.has('local') || !$('vr-local').value.trim())) { escolherLugarReg(det.g); return; }
    renderCaixaLocal();
  }
  function escolherLugarReg(g, peloGps) {
    const c = $('vr-local');
    if (!c || !g) return;
    if (!peloGps && VR.detectado && VR.detectado.g.id !== g.id) VR.detectado = null; // V14
    c.value = g.endereco ? `${g.nome} — ${g.endereco}` : g.nome;
    atualizarXLocal();
    VR.auto.delete('local');
    VR.localPendente = false;
    VR.lugar = g;
    if (Lugares.temPonto(g)) VR.gps = { lat: g.lat, lng: g.lng };
    if (VR.r.tipo === 'abastecimento') { aplicarUltimoPreco(); recalcularTres(null); }
    renderLugaresReg();
  }
  async function tocarLugarReg(id) {
    const g = await Lugares.porId(id);
    if (!g || !VR) return;
    VR.alterado = true;
    VR.cadastradoAgora = ''; // V14
    escolherLugarReg(g);
    if (VR.modo === 'novo' && !Lugares.temPonto(g)) {
      const pos = await Lugares.talvezGuardarPonto(g);
      if (pos && VR) { VR.gps = pos; VR.gpsAparelho = pos; renderLugaresReg(); }
    }
  }
  /** A caixa do lugar: "✓ Lugar marcado no mapa" + endereço + "Mudar no mapa" e "Estou aqui agora". */
  function renderCaixaLocal() {
    const el = $('vr-caixa-local');
    if (!el || !VR) return;
    const ponto = VR.gps || (VR.r.lat != null ? { lat: VR.r.lat, lng: VR.r.lng } : null);
    if (!ponto || VR.somenteLeitura) { el.innerHTML = ''; return; }
    const nome = Lugares.nomeDoLocal($('vr-local').value);
    const titulo = VR.marcadoNoMapa ? '✓ Lugar marcado no mapa' : VR.lugar && Lugares.temPonto(VR.lugar) ? `✓ ${VR.lugar.nome}: lugar conhecido` : '📍 Lugar pelo GPS';
    el.innerHTML = `<div class="caixa-local"><span class="ok">${esc(titulo)}</span>` +
      (VR.enderecoMapa ? `<div class="end">${esc(VR.enderecoMapa)}</div>` : '') +
      '<div class="linha-botoes"><button class="botao pequeno" type="button" id="vr-mudar-mapa">🗺️ Mudar no mapa</button>' +
      '<button class="botao pequeno" type="button" id="vr-estou-aqui">📍 Estou aqui agora</button></div></div>' +
      (VR.marcadoNoMapa && nome ? `<small class="dica-lugar">Da próxima vez que você escrever “${esc(nome)}”, o app já usa este lugar.</small>` : '');
  }
  // ---- V14: o campo do posto / da oficina (tocar abre a folha com os lugares da pessoa) ----
  function textosCat(cat) {
    return cat === 'posto'
      ? { o: 'o posto', seu: 'Nenhum posto seu aqui', qual: 'Qual posto?', sub: 'Os seus postos: os que você já usou ou cadastrou. O preço é o último que você pagou lá.',
        fav: '⭐ Favoritos', outros: 'Outros postos que você já usou', novo: 'Cadastrar novo posto', nome: 'Nome do posto', ex: 'Ex.: Posto Ipiranga Centro', esteja: 'no posto',
        ondeFica: 'Onde fica o posto?', aqui: 'Cadastrar o posto aqui', jaTem: 'Você já tem um posto com esse nome: ele ficou escolhido.', gerenciar: 'Gerenciar postos' }
      : { o: 'a oficina', seu: 'Nenhuma oficina sua aqui', qual: 'Qual oficina?', sub: 'As suas oficinas: as que você já usou ou cadastrou.',
        fav: '⭐ Favoritas', outros: 'Outras oficinas que você já usou', novo: 'Cadastrar nova oficina', nome: 'Nome da oficina', ex: 'Ex.: Oficina do Zé', esteja: 'na oficina',
        ondeFica: 'Onde fica a oficina?', aqui: 'Cadastrar a oficina aqui', jaTem: 'Você já tem uma oficina com esse nome: ela ficou escolhida.', gerenciar: 'Gerenciar oficinas' };
  }
  function renderCampoLugar() {
    const b = $('vr-campo-lugar');
    if (!b || !VR) return;
    const cat = Lugares.catDeReg(VR.r);
    const T = textosCat(cat);
    const valor = ($('vr-local').value || '').trim();
    const nome = Lugares.nomeDoLocal(valor);
    // o nome mudou (a IA leu a nota, por exemplo): procura de novo entre os lugares da pessoa
    if (VR.nomeVisto !== null && VR.nomeVisto !== undefined && Lugares._normalizar(nome) !== VR.nomeVisto) {
      VR.nomeVisto = Lugares._normalizar(nome);
      if (VR.lugar && Lugares._normalizar(VR.lugar.nome) !== VR.nomeVisto) VR.lugar = null;
      renderLugaresReg();
    }
    let ic = Lugares.infoCat(cat).ic;
    let titulo;
    let linha = '';
    let classe = '';
    const g = VR.lugar;
    if (g) {
      titulo = g.nome;
      classe = 'conhecido';
      if (VR.cadastradoAgora === 'gps') linha = '📍 Cadastrado agora, com o GPS (da próxima vez já vem escolhido)';
      else if (VR.cadastradoAgora === 'mapa') linha = '🗺️ Cadastrado agora, com o mapa (da próxima vez já vem escolhido)';
      else if (VR.detectado && VR.detectado.g.id === g.id) linha = ['📍 Você está aqui', Lugares.textoDistancia(VR.detectado.d), g.endereco].filter(Boolean).join(' · ');
      else if (Lugares.temPonto(g)) linha = g.endereco || '📍 lugar marcado';
      else { linha = 'Ainda não marcado no mapa: dá para marcar depois, em Configurações › Minhas localizações'; classe = 'sem-local'; }
    } else if (nome) {
      titulo = nome;
      linha = Lugares.enderecoDoLocal(valor);
    } else if (valor || (VR.auto.has('local') && VR.localCoordenadas)) {
      ic = '📍';
      titulo = VR.auto.has('local') && VR.localCoordenadas ? VR.localCoordenadas : valor;
      linha = T.seu + '. Toque para escolher ' + T.o + '.';
      classe = 'coord';
    } else {
      const rec = VR.modo === 'novo' && !VR.buscandoGps && !VR.somenteLeitura ? Permissoes.recadoGps() : null; // VX2: por que o GPS não deu (sem aviso na tela)
      if (rec) ic = '🚫';
      titulo = VR.buscandoGps ? 'Buscando a localização…' : rec ? rec.titulo : 'Toque para escolher ' + T.o;
      linha = rec ? rec.linha : '';
      classe = 'vazio' + (rec ? ' sem-gps' : '');
    }
    // valor da coordenada com o endereço já trocado pelo GPS: continua mostrando a coordenada
    if (!g && nome && VR.auto.has('local') && VR.localCoordenadas) {
      ic = '📍'; titulo = VR.localCoordenadas; linha = T.seu + '. Toque para escolher ' + T.o + '.'; classe = 'coord';
    }
    b.className = 'campo-posto' + (classe ? ' ' + classe : '');
    b.disabled = !!VR.somenteLeitura;
    b.innerHTML = `<span class="cp-ic" aria-hidden="true">${ic}</span><span class="cp-tx"><b>${esc(titulo)}</b>${linha ? `<small>${esc(linha)}</small>` : ''}</span>` +
      (VR.somenteLeitura ? '' : '<span class="cp-seta" aria-hidden="true">▾</span>');
  }
  /** O último preço pago naquele posto (do combustível escolhido; se não tiver, do último abastecimento lá). */
  function precoNoLugar(g) {
    const comb = $('vr-combustivel') ? $('vr-combustivel').value : '';
    const us = (g.usos || []).filter(u => u.tipo === 'reg' && u.precoLitro > 0);
    const u = us.filter(x => !comb || x.combustivel === comb).pop() || us.pop();
    if (!u) return '';
    return `${u.combustivel || "Combustível"} ${brl3(u.precoLitro)} · ${dataCurta(u.data)}`;
  }
  async function abrirFolhaLugar() {
    if (!VR || VR.somenteLeitura) return;
    const token = VR.token;
    const cat = Lugares.catDeReg(VR.r);
    const T = textosCat(cat);
    const lista = await Lugares.daCategoria(cat);
    if (!VR || VR.token !== token) return;
    const aqui = VR.gpsAparelho || null;
    const marcado = VR.lugar ? VR.lugar.id : '';
    const info = Lugares.infoCat(cat);
    const linha = (g) => {
      const l1 = Lugares.temPonto(g)
        ? `<small>${esc([g.endereco, aqui ? Lugares.textoDistancia(Lugares.distancia(aqui, g)) : ''].filter(Boolean).join(' · ') || '📍 lugar marcado')}</small>`
        : '<small class="sem">⚠️ lugar ainda não marcado</small>';
      let l2;
      if (cat === 'posto') { const p = precoNoLugar(g); l2 = p ? `<small class="preco">${esc(p)}</small>` : (g.qtd ? '' : '<small>cadastrado por você</small>'); }
      else l2 = g.qtd ? `<small>${g.qtd === 1 ? '1 ' + info.um + ' · em ' + Lugares.dataBR(g.ultima) : g.qtd + ' ' + info.varios + ' · a última em ' + Lugares.dataBR(g.ultima)}</small>` : '<small>cadastrada por você</small>';
      return `<button type="button" class="pf-lin${g.id === marcado ? ' marcado' : ''}" data-lugar-folha="${esc(g.id)}"${VR.modo === 'novo' && !Lugares.temPonto(g) ? ' data-pergunta="1"' : ''}><span class="pf-ic" aria-hidden="true">${g.fav ? '⭐' : info.ic}</span>` +
        `<span class="pf-tx"><b>${esc(g.nome)}</b>${l1}${l2}</span>${g.id === marcado ? '<span class="pf-ok" aria-hidden="true">✓</span>' : ''}</button>`;
    };
    const favs = lista.filter(g => g.fav);
    const outros = lista.filter(g => !g.fav);
    const html = '<div class="fundo-dialogo folha-fundo" id="pf-fundo"><div class="dialogo g-folha posto-folha" role="dialog" aria-label="' + esc(T.qual) + '">' +
      `<div class="puxador"></div><h3>${esc(T.qual)}</h3>${VR.modo === 'novo' && !aqui ? App().semGpsHtml() : ''}<p class="sub">${esc(T.sub)}</p>` +
      (favs.length ? `<div class="pf-sec">${esc(T.fav)}</div>` + favs.map(linha).join('') : '') +
      (outros.length ? `<div class="pf-sec">${esc(T.outros)}</div>` + outros.map(linha).join('') : '') +
      (!lista.length ? '<p class="dica" style="margin:10px 2px 0">Nenhum ainda. Cadastre o primeiro.</p>' : '') +
      `<div class="pf-acoes"><button class="botao" type="button" id="pf-cadastrar">✏️ ${esc(T.novo)}</button>` +
      // v18: gerenciar (mudar, juntar ou excluir)
      `<button class="botao pf-gerenciar" type="button" id="pf-gerenciar"><span>⚙️ ${esc(T.gerenciar)}</span><small>mudar, juntar ou excluir</small></button></div></div></div>`;
    App().abrirDialogo(html, () => { /* só fecha */ }, { fora: true });
    const caixa = $('dialogo');
    App().ligarSemGps((pos) => { App().fecharDialogo(); if (VR && VR.token === token) usarPosicao(token, pos, false); }); // VX2: permitiu o GPS por aqui: já vale para este gasto
    caixa.querySelectorAll('[data-lugar-folha]').forEach((el) => {
      // sem lugar marcado: vem a pergunta "Você está no X agora?" (fica com a mesma entrada do histórico)
      el.onclick = () => { const id = el.dataset.lugarFolha; App().fecharDialogo({ passar: !!el.dataset.pergunta }); if (VR && VR.token === token) tocarLugarReg(id); };
    });
    $('pf-cadastrar').onclick = () => { App().fecharDialogo({ passar: true }); if (VR && VR.token === token) cadastrarLugarNovo(); };
    $('pf-gerenciar').onclick = () => { App().fecharDialogo(); App().quandoHistoricoPronto(() => Lugares.ir('lugares', { cat })); };
  }
  /** "Cadastrar novo posto/oficina": o nome e Cadastrar com GPS, com Mapa ou sem localização. */
  function cadastrarLugarNovo() {
    if (!VR || VR.somenteLeitura) return;
    const token = VR.token;
    let posDada = null; // VX2: a posição que veio do botão que pede a permissão
    const cat = Lugares.catDeReg(VR.r);
    const T = textosCat(cat);
    const op = (k, ic, t, sub, cls) => `<button class="botao cad-op${cls ? ' ' + cls : ''}" type="button" data-cad="${k}"><b>${ic} ${t}</b><small>${sub}</small></button>`;
    App().abrirDialogo('<div class="fundo-dialogo"><div class="dialogo" role="dialog" aria-label="' + esc(T.novo) + '">' +
      `<h2>${esc(T.novo)}</h2><label for="cl-nome">${esc(T.nome)}</label>` +
      `<input id="cl-nome" autocomplete="off" autocapitalize="words" maxlength="80" placeholder="${esc(T.ex)}"><p class="erro" id="cl-erro"></p><div id="cl-gps"></div>` +
      '<div class="botoes coluna">' +
      op('gps', '📍', 'Cadastrar com GPS', 'usa onde o celular está agora (esteja ' + T.esteja + ')', 'primario') +
      op('mapa', '🗺️', 'Cadastrar com Mapa', 'você marca no mapa onde fica') +
      op('sem', '📝', 'Cadastrar sem localização', 'só o nome; dá para marcar no mapa depois') +
      '<button class="botao" type="button" data-cad="voltar">Voltar</button></div></div></div>', () => { /* só fecha */ });
    const erro = (t) => { const e = $('cl-erro'); if (e) e.textContent = t; };
    setTimeout(() => { const c = $('cl-nome'); if (c) c.focus(); }, 60);
    $('dialogo').querySelectorAll('[data-cad]').forEach((btn) => {
      btn.onclick = async () => {
        const k = btn.dataset.cad;
        if (k === 'voltar') { App().fecharDialogo(); return; }
        const nome = ($('cl-nome').value || '').replace(/\s+/g, ' ').trim();
        if (nome.length < 2) { erro('Escreva o nome.'); $('cl-nome').focus(); return; }
        const base = { id: '', nome, categoria: cat, endereco: '', lat: null, lng: null, cnpj: '', favorito: null, nomes: [], guardado: false };
        // v18: mesmo nome e mesmo endereço (ou a menos de 50 m) não deixa; nome parecido no mesmo lugar, pergunta
        const conferir = async (endereco, ponto) => {
          const r = await Lugares.checarNovo({ nome, cat, endereco, ponto });
          if (!r) return 'cadastrar';
          const resp = await Lugares.perguntarDuplicado(r, nome, Lugares.infoCat(cat));
          if (resp === 'usar') { if (VR && VR.token === token) tocarLugarReg((r.igual || r.parecido).id); return 'usou'; }
          return resp === 'cadastrar' ? 'cadastrar' : 'voltou';
        };
        if (k === 'sem') {
          App().fecharDialogo();
          if (await conferir('', null) !== 'cadastrar') return;
          const x = await Lugares.guardar(base, { pontoManual: false });
          await usarLugarCadastrado(token, x.id, 'sem');
          return;
        }
        if (k === 'gps') {
          const botoes = $('dialogo').querySelectorAll('[data-cad]');
          botoes.forEach(x => { x.disabled = true; });
          btn.querySelector('small').textContent = 'buscando a localização…';
          erro('');
          const pos = posDada || await App().obterLocalizacao(15000);
          posDada = null;
          if (!$('cl-nome')) return; // a janela fechou
          if (!pos) { // VX2: o motivo e o botão que pede de novo; deu certo, continua daqui
            botoes.forEach(x => { x.disabled = false; });
            btn.querySelector('small').textContent = 'usa onde o celular está agora (esteja ' + T.esteja + ')';
            Permissoes.caixaGps($('cl-gps'), (p) => { posDada = p; btn.click(); });
            return;
          }
          $('cl-gps').innerHTML = '';
          let endereco = '';
          try { endereco = (await Api.chamar('endereco', { lat: pos.lat, lng: pos.lng }, { tempoMs: 8000 })).endereco || ''; } catch (e) { /* sem endereço */ }
          if (VR && VR.token === token) VR.gpsAparelho = pos;
          App().fecharDialogo();
          if (await conferir(endereco, pos) !== 'cadastrar') return;
          const x = await Lugares.guardar(base, { lat: pos.lat, lng: pos.lng, pontoManual: true, endereco });
          await usarLugarCadastrado(token, x.id, 'gps');
          return;
        }
        if (k === 'mapa') {
          App().fecharDialogo({ passar: true });
          const ponto = VR && (VR.gpsAparelho || VR.gps);
          const p = await Lugares.escolherNoMapa({ titulo: T.ondeFica, sub: nome, botao: T.aqui, lat: ponto && ponto.lat, lng: ponto && ponto.lng,
            dica: 'Arraste o mapa até o alfinete ficar em cima ' + (cat === 'posto' ? 'do posto' : 'da oficina') + ', ou toque no lugar. Dá para aumentar com dois dedos.' });
          if (!p) return;
          if (await conferir(p.endereco || '', p) !== 'cadastrar') return;
          const x = await Lugares.guardar(base, { lat: p.lat, lng: p.lng, pontoManual: true, endereco: p.endereco || '' });
          await usarLugarCadastrado(token, x.id, 'mapa');
        }
      };
    });
  }
  async function usarLugarCadastrado(token, id, como) {
    if (!VR || VR.token !== token) return;
    const g = await Lugares.porId(id);
    if (!g || !VR || VR.token !== token) return;
    VR.alterado = true;
    VR.detectado = null;
    VR.cadastradoAgora = como;
    escolherLugarReg(g);
    toastSalvo(como === 'sem' ? 'Cadastrado (sem localização)' : 'Cadastrado');
    App().agendarSync(1500); // o lugar novo vai para o servidor (os outros celulares da conta recebem)
  }
  async function mudarLocalNoMapa() {
    if (!VR) return;
    const token = VR.token;
    const ponto = VR.gps || (VR.r.lat != null ? { lat: VR.r.lat, lng: VR.r.lng } : null);
    const nome = Lugares.nomeDoLocal($('vr-local').value);
    const p = await Lugares.escolherNoMapa({ titulo: 'Marcar o lugar', sub: nome || TIPOS[VR.r.tipo].nome, lat: ponto && ponto.lat, lng: ponto && ponto.lng });
    if (!p || !VR || VR.token !== token) return;
    VR.gps = { lat: p.lat, lng: p.lng };
    VR.marcadoNoMapa = true;
    VR.enderecoMapa = p.endereco || '';
    VR.alterado = true;
    const c = $('vr-local');
    if (c && (!c.value.trim() || VR.localPendente || /^\s*-?\d/.test(c.value))) { c.value = p.endereco || textoCoordenadas(p); VR.localPendente = !p.endereco; VR.localCoordenadas = p.endereco ? '' : c.value; atualizarXLocal(); }
    renderCaixaLocal();
  }
  async function estouAquiAgora() {
    if (!VR) return;
    const token = VR.token;
    toast('Buscando a sua localização…', 2500);
    const pos = await Permissoes.gpsPedido(15000); // VX2
    if (!pos || !VR || VR.token !== token) return;
    VR.gps = pos;
    VR.marcadoNoMapa = true;
    VR.enderecoMapa = '';
    VR.alterado = true;
    renderCaixaLocal();
    try {
      const r = await Api.chamar('endereco', { lat: pos.lat, lng: pos.lng }, { tempoMs: 12000 });
      if (VR && VR.token === token && r.endereco) { VR.enderecoMapa = r.endereco; renderCaixaLocal(); }
    } catch (e) { /* sem o endereço */ }
  }
  /** Ver: "📍 Marcar" o lugar de um gasto que só tem o nome. */
  async function marcarLocalDoRegistro(id) {
    const r = id ? await Banco.obter('registros', id) : null;
    if (!r) return;
    const cat = Lugares.catDeReg(r);
    const nome = Lugares.nomeDoLocal(r.local);
    const p = await Lugares.escolherNoMapa({ titulo: 'Marcar o lugar', sub: nome || r.local || '' });
    if (!p) return;
    if (cat && nome) await Lugares.marcarPontoDoNome(nome, cat, p);
    const v = await veiculoAtivo(r.veiculoId);
    const atual = await Banco.obter('registros', id);
    if (atual && v && podeAlterar(atual, v)) {
      Object.assign(atual, { lat: p.lat, lng: p.lng, alteradoEm: Date.now(), sync: 'pendente' });
      await Banco.gravar('registros', atual);
    }
    toastSalvo('Lugar marcado');
    await App().abrirVer({ tipo: 'reg', id }, false);
    App().agendarSync(800);
  }

  function capturarLocal(token, forcar) {
    const campo = $('vr-local');
    if (!campo || !VR) return;
    if (forcar) toast('Buscando a sua localização…', 2500);
    campo.placeholder = 'Buscando a localização…';
    VR.buscandoGps = true; // V14
    if ($('vr-campo-lugar')) renderCampoLugar();
    (forcar ? Permissoes.gpsPedido() : App().obterLocalizacao()).then(async (pos) => { // VX2: (tocou em "Usar minha localização": se não deu, o app diz o motivo)
      if (!VR || VR.token !== token) return;
      const c = $('vr-local');
      if (!c) return;
      VR.buscandoGps = false;
      c.placeholder = 'Endereço ou nome do lugar';
      if (!pos) {
        if (!forcar) c.placeholder = Permissoes.motivoGps() === 'negado' ? 'Digite o local (o GPS não foi permitido)' : 'Digite o local (o GPS não respondeu)';
        if ($('vr-campo-lugar')) renderCampoLugar();
        return;
      }
      await usarPosicao(token, pos, forcar);
    });
  }
  /** A posição do celular chegou: escolhe o lugar conhecido que está perto ou põe as coordenadas (o endereço vem do servidor). */
  async function usarPosicao(token, pos, forcar) {
    const c = $('vr-local');
    if (!c || !VR || VR.token !== token) return;
    c.placeholder = 'Endereço ou nome do lugar';
    VR.gps = pos;
    VR.gpsAparelho = pos; // V14: a distância dos lugares na folha
    if (!forcar && ($('vr-lugares') || $('vr-campo-lugar'))) { await renderLugaresReg(); if (!VR || VR.token !== token || VR.lugar) return; } // V12: "Você está no X"
    if (!forcar && !VR.auto.has('local')) return; // a pessoa já escreveu o local: guarda só as coordenadas
    const coord = textoCoordenadas(pos);
    c.value = coord;
    atualizarXLocal();
    VR.auto.add('local');
    VR.localPendente = true;
    VR.localCoordenadas = coord;
    if (forcar) VR.alterado = true;
    if (Sync.conexao() === 'offline') return; // o endereço vem depois, na sincronização
    try {
      const r = await Api.chamar('endereco', { lat: pos.lat, lng: pos.lng }, { tempoMs: 15000 });
      if (!VR || VR.token !== token || !r.endereco) return;
      const c2 = $('vr-local');
      if (c2 && c2.value === coord) { c2.value = r.endereco; VR.localPendente = false; atualizarXLocal(); }
    } catch (e) { /* fica com as coordenadas; o endereço vem na sincronização */ }
  }

  // ---- fotos (nota do posto no abastecimento; fotos da galeria) ----
  async function renderFotos() {
    const el = $('vr-fotos');
    if (!el || !VR) return 0;
    const existentes = VR.arquivos.filter(a => a.tipo === 'foto' && !VR.removerIds.includes(a.id))
      .sort((a, b) => (a.criadoEm || 0) - (b.criadoEm || 0));
    const lista = existentes.map(a => ({ chave: 'e:' + a.id, blob: a.blob || null, arquivoId: a.id }))
      .concat(VR.fotosNovas.map(f => ({ chave: 'n:' + f.id, blob: f.blob, arquivoId: '' })));
    App().listasVisor['vr-fotos'] = lista;
    el.innerHTML = lista.map(x => comSituacao(App().miniatura(x.blob, x.chave), x.chave)).join('') || '<small class="dica">Nenhuma foto ainda.</small>';
    if ($('vr-bloco-fotos')) $('vr-bloco-fotos').classList.toggle('oculto', !lista.length);
    Rascunho.mudou(); // v17
    return lista.length;
  }
  /** v23: a situação de cada foto do abastecimento (✓ lida, ⏳ lendo, ⏳ na fila, ☁️ aguarda). */
  function situacaoFoto(id) {
    if (!VR || VR.r.tipo !== 'abastecimento') return null;
    if (!(VR.r.lerNota || VR.lendo || VR.lidasAgora.size)) return null; // abastecimento já lido antes: sem etiqueta
    if (VR.lendoIds.has(id)) return { c: 'lendo', t: '⏳ lendo' };
    if (VR.lidas.has(id)) return { c: 'ok', t: '✓ lida' };
    if (VR.lendo) return { c: 'fila', t: '⏳ na fila' };
    if (Sync.conexao() !== 'offline' && (Sync.automatico() || VR.leituraManual) && !VR.msgLeitura) return { c: 'fila', t: '⏳ na fila' };
    return { c: 'nuvem', t: '☁️ aguarda' };
  }
  function comSituacao(html, chave) {
    const id = String(chave).split(/:(.+)/)[1];
    const st = situacaoFoto(id);
    if (!st) return html;
    const i = html.lastIndexOf('</div>');
    const marca = `<span class="st-foto ${st.c}">${st.t}</span>`;
    return (i >= 0 ? html.slice(0, i) + marca + html.slice(i) : html + marca).replace('class="foto"', `class="foto${st.c === 'lendo' ? ' lendo-agora' : ''}"`);
  }
  async function removerFoto(chave) {
    const [tipo, id] = chave.split(/:(.+)/);
    if (VR.lendoIds.has(id)) { toast('A IA está lendo esta foto agora. Espere um instante para apagar.'); return; }
    if (tipo === 'e') VR.removerIds.push(id);
    else VR.fotosNovas = VR.fotosNovas.filter(f => f.id !== id);
    VR.alterado = true;
    let n = await renderFotos();
    if (VR.r.tipo === 'abastecimento') {
      if (!VR.fotosNovas.some(f => f.qr) && tipo === 'n' && VR.r.qrNota && !VR.arquivos.some(a => a.tipo === 'foto' && !VR.removerIds.includes(a.id))) VR.r.qrNota = '';
      if (!n && VR.r.lerNota) { VR.r.lerNota = false; VR.r.qrNota = ''; }
      if (VR.r.lerNota) atualizarPendencia(); // v23: a foto apagada era a única que faltava ler?
      n = await renderFotos();
      renderIA();
    }
  }
  /** Fotos escolhidas na galeria do celular (galeria do veículo): várias de uma vez, sem a tela de recorte. */
  async function adicionarDaGaleria(input) {
    const arquivos = Array.from(input.files || []);
    input.value = '';
    if (!arquivos.length || !VR) return;
    const token = VR.token;
    if (arquivos.length > 2) toast(`Preparando ${arquivos.length} fotos…`, 4000);
    let n = 0;
    for (const f of arquivos) {
      try {
        const blob = await Fotos.reduzir(f);
        if (!VR || VR.token !== token) return;
        VR.fotosNovas.push({ id: novoId(), blob });
        n++;
      } catch (e) {
        toast('Não foi possível usar uma das fotos: ' + e.message, 4500);
      }
    }
    if (n) { VR.alterado = true; renderFotos(); }
  }
  async function tirarFotoGaleria() {
    const token = VR.token;
    const novas = [];
    await App().tirarFotos(novas, OPCOES_FOTO_VEICULO);
    if (!VR || VR.token !== token || !novas.length) return;
    VR.fotosNovas.push(...novas);
    VR.alterado = true;
    renderFotos();
  }

  // ---- áudios e fotos do abastecimento (V6): todos ficam guardados e são lidos juntos pela IA ----
  function audiosAtuais() {
    return VR.arquivos.filter(a => a.tipo === 'audio' && !VR.removerIds.includes(a.id))
      .sort((a, b) => (a.criadoEm || 0) - (b.criadoEm || 0))
      .map(a => ({ chave: 'e:' + a.id, id: a.id, blob: a.blob || null, enviado: !!a.enviado, duracao: a.duracao, mime: a.mime }))
      .concat(VR.audiosNovos.map(a => ({ chave: 'n:' + a.id, id: a.id, blob: a.blob, enviado: false, duracao: a.duracao, mime: a.mime })));
  }
  function fotosAtuais() {
    return VR.arquivos.filter(a => a.tipo === 'foto' && !VR.removerIds.includes(a.id))
      .sort((a, b) => (a.criadoEm || 0) - (b.criadoEm || 0))
      .concat(VR.fotosNovas.map(f => ({ id: f.id, blob: f.blob, mime: 'image/jpeg', qr: f.qr || '' })));
  }
  function atualizarBotaoVoz() {
    const b = $('vr-voz');
    if (!b) return;
    b.classList.remove('gravando');
    b.textContent = audiosAtuais().length ? '🎤 Gravar outro áudio' : '🎤 Gravar áudio';
  }
  /** Lista dos áudios: cada um dá para ouvir e (para quem pode alterar) apagar. */
  function renderAudios() {
    const el = $('vr-audios');
    if (!el || !VR) return;
    Rascunho.mudou(); // v17
    const lista = audiosAtuais();
    if (!lista.length) { el.innerHTML = ''; return; }
    el.innerHTML = '<label>' + (lista.length > 1 ? `Áudios (${lista.length})` : 'Áudio') + '</label><div class="lista-audios">' +
      lista.map((a, i) => {
        const tempo = a.duracao ? ' · ' + App().fmtDuracao(a.duracao) : '';
        const tocar = a.blob ? `<audio controls preload="none" src="${App().urlDe(a.blob)}"></audio>`
          : a.enviado ? `<div class="ouvir-audio"><button class="botao pequeno" type="button" data-ouvir="${esc(a.id)}">▶️ Ouvir</button>` +
            '<small class="dica">Guardado no servidor (precisa de internet).</small></div>'
            : '<small class="dica">Este áudio está no celular de quem gravou.</small>';
        const apagar = VR.somenteLeitura ? '' :
          `<button type="button" class="botao-apagar-audio" data-remover-audio="${esc(a.chave)}" aria-label="Apagar o áudio ${i + 1}" title="Apagar este áudio">🗑️</button>`;
        return `<div class="audio-item"><div class="audio-topo"><span>🎤 Áudio ${i + 1}${tempo}</span>${apagar}</div>${tocar}</div>`;
      }).join('') + '</div>';
  }
  async function removerAudio(chave) {
    if (VR.lendoIds.has(String(chave).split(/:(.+)/)[1])) { toast('A IA está ouvindo este áudio agora. Espere um instante para apagar.'); return; }
    if (!(await App().confirmar('Apagar este áudio?', 'Apagar', 'Cancelar'))) return;
    if (!VR) return;
    const [tipo, id] = chave.split(/:(.+)/);
    if (tipo === 'e') VR.removerIds.push(id);
    else VR.audiosNovos = VR.audiosNovos.filter(a => a.id !== id);
    VR.alterado = true;
    if (!audiosAtuais().length && VR.r.lerVoz) VR.r.lerVoz = false;
    if (VR.r.lerVoz) atualizarPendencia(); // v23
    renderAudios();
    atualizarBotaoVoz();
    renderIA();
  }

  async function alternarGravacao() {
    if (Gravador.gravando()) { await pararGravacao(true); return; }
    if (!Gravador.suportado()) { toast('Este navegador não permite gravar áudio. Use o Chrome.', 4500); return; }
    try {
      await Gravador.iniciar();
    } catch (e) {
      if (e && e.name === 'NotAllowedError') { if (await Permissoes.relembrar('microphone') && VR) alternarGravacao(); return; } // VX2
      toast('Não foi possível usar o microfone: ' + (e && e.message), 4500);
      return;
    }
    const b = $('vr-voz');
    if (b) b.classList.add('gravando');
    const tique = () => { const x = $('vr-voz'); if (x && Gravador.gravando()) x.textContent = `⏹ Parar (${App().fmtDuracao(Gravador.segundos())})`; };
    tique();
    VR.gravandoId = novoId(); // v17: o áudio que está sendo gravado vai para o rascunho a cada 5 s
    let n = 0;
    VR.relogio = setInterval(() => { tique(); if (++n % 10 === 0) Rascunho.mudou(0); }, 500);
    if ($('vr-foto')) $('vr-foto').disabled = true;
  }

  /** lerJa: no Wi-Fi a IA lê na hora (ao salvar no meio da gravação, a leitura fica para a sincronização). */
  async function pararGravacao(lerJa) {
    clearInterval(VR.relogio);
    const token = VR.token;
    const res = await Gravador.parar();
    if (!VR || VR.token !== token) return;
    atualizarBotaoVoz();
    if ($('vr-foto')) $('vr-foto').disabled = false;
    if (!res) { toast('Nada foi gravado. Toque em “Gravar áudio” para tentar de novo.'); return; }
    // cada áudio novo fica guardado junto com os anteriores (V6)
    VR.audiosNovos.push({ id: VR.gravandoId || novoId(), blob: res.blob, duracao: res.duracao, mime: res.blob.type || 'audio/webm' });
    VR.gravandoId = null;
    VR.alterado = true;
    VR.r.lerVoz = true;
    VR.leituraAgora = null;
    VR.msgLeitura = null;
    atualizarBotaoVoz();
    renderAudios();
    if (lerJa && Sync.automatico()) lerAgora();
    else renderIA();
  }

  /** Fotos do abastecimento: tirar ou escolher na galeria (tocar fora fecha). */
  function escolherFotos() {
    return new Promise((ok) => {
      App().abrirDialogo('<div class="fundo-dialogo"><div class="dialogo" role="dialog"><h2>Fotos do abastecimento</h2>' +
        '<p>Tire a foto da <b>nota</b> (ou do cupom), da <b>bomba</b> (valor do litro, litros e total) ou do <b>painel</b> (hodômetro). ' +
        'A IA descobre qual é qual. Com o QR Code da nota, os dados vêm do site da SEFAZ.</p>' +
        '<div class="botoes coluna"><button class="botao primario" type="button" id="dlg-nota-camera">📷 Tirar foto</button>' +
        '<label class="botao arquivo">🖼️ Escolher da galeria<input type="file" accept="image/*" multiple id="dlg-nota-galeria"></label>' +
        '<button class="botao" type="button" id="dlg-nota-cancelar">Cancelar</button></div></div></div>', () => ok(null), { fora: true });
      $('dlg-nota-camera').onclick = () => { App().fecharDialogo(); ok({ modo: 'camera' }); };
      $('dlg-nota-cancelar').onclick = () => { App().fecharDialogo(); ok(null); };
      $('dlg-nota-galeria').onchange = (e) => { const input = e.target; App().fecharDialogo(); ok({ modo: 'galeria', input }); };
    });
  }

  /** v23: cada foto entra na hora (a IA já começa a ler em segundo plano, enquanto a pessoa tira a próxima). */
  function entrarFotoAbastecimento(token, foto) {
    if (!VR || VR.token !== token) return;
    VR.fotosNovas.push(foto);
    if (foto.qr && !VR.r.qrNota) VR.r.qrNota = foto.qr;
    VR.alterado = true;
    VR.r.lerNota = true;
    if (VR.msgLeitura && !VR.lendo) VR.msgLeitura = null;
    renderFotos();
    if (Sync.automatico() || VR.leituraManual) lerAgora();
    else renderIA();
  }
  async function adicionarFotosAbastecimento() {
    if (Gravador.gravando()) return; // v23: a leitura não trava mais as fotos
    const token = VR.token;
    const aoUsar = (foto) => entrarFotoAbastecimento(token, foto);
    const tituloFoto = () => {
      const n = VR && VR.token === token ? fotosAtuais().length : 0;
      return n ? `Foto ${n + 1} do abastecimento` : 'Foto do abastecimento';
    };
    if (!App().usaCameraDoCelular()) {
      // v23: direto na câmera do app, com o botão "Galeria" e o "Usar e tirar outra" no recorte
      await App().tirarFotos([], Object.assign({}, OPCOES_NOTA_POSTO, { galeria: true, outra: true, aoUsar, tituloFoto }));
      return;
    }
    // câmera do próprio celular (não dá para pôr o botão "Galeria" dentro dela): a escolha continua
    const escolha = await escolherFotos();
    if (!escolha) return;
    if (escolha.modo === 'camera') await App().tirarFotos([], Object.assign({}, OPCOES_NOTA_POSTO, { outra: true, aoUsar, tituloFoto }));
    else {
      const novas = [];
      await App().adicionarFotos(escolha.input, novas, OPCOES_NOTA_POSTO);
      novas.forEach(aoUsar);
    }
  }

  function qrAtual() {
    const f = VR.fotosNovas.find(x => x.qr);
    return VR.r.qrNota || (f ? f.qr : '');
  }
  async function base64DoArquivo(a) {
    if (a.blob) return Sync.blobParaBase64(a.blob);
    return Sync.blobParaBase64(await App().baixarArquivo(a.id)); // já saiu do celular: vem do servidor
  }

  /** O que ainda falta ler, em palavras ("o áudio", "as fotos", "os áudios e a foto"...). */
  function oQueFaltaLer() {
    const nA = audiosAtuais().length;
    const nF = fotosAtuais().length || (VR.r.qrNota ? 1 : 0);
    const a = VR.r.lerVoz && nA ? (nA > 1 ? 'os áudios' : 'o áudio') : '';
    const f = VR.r.lerNota && nF ? (nF > 1 ? 'as fotos' : 'a foto') : '';
    const plural = !!(a && f) || (a && nA > 1) || (f && nF > 1);
    const fem = !a && !!f;
    return {
      oque: [a, f].filter(Boolean).join(' e ') || 'o abastecimento',
      lido: (fem ? 'lida' : 'lido') + (plural ? 's' : ''), vai: plural ? 'vão' : 'vai', foi: plural ? 'foram' : 'foi'
    };
  }

  /** Passa para a tela o que a leitura trouxe: só nos campos vazios, preenchidos pelo app ou lidos antes pela IA. */
  function aplicarLeituraNoForm(resp) {
    const c = (resp && resp.campos) || {};
    const livre = (id, k) => { const el = $(id); return !!el && (!el.value || VR.auto.has(k) || VR.ia.has(k)); };
    const usou = (k) => { VR.auto.delete(k); VR.ia.add(k); };
    if (c.combustivel && livre('vr-combustivel', 'combustivel')) {
      const sel = $('vr-combustivel');
      if (!Array.from(sel.options).some(o => o.value === c.combustivel)) sel.add(new Option(c.combustivel, c.combustivel));
      sel.value = c.combustivel;
      usou('combustivel');
      aoMudarCombustivel();
    }
    if (c.hodometro != null && livre('vr-km', 'hodometro')) { $('vr-km').value = textoKm(c.hodometro); usou('hodometro'); }
    // os três valores: a leitura entra onde a pessoa não digitou (vazio, calculado, preço sugerido ou lido antes)
    const lidos = [];
    [['precoLitro', c.precoLitro, 3], ['litros', c.litros, 3], ['valor', c.valorTotal, 2]].forEach(([k, v, casas]) => {
      if (!(v > 0) || !$(ID_TRES[k]) || VR.calc[k] === 'user') return;
      $(ID_TRES[k]).value = paraMascara(v, casas);
      VR.calc[k] = 'ia';
      usou(k);
      lidos.push(k);
    });
    // a leitura trouxe os três e eles batem: um deles continua automático (se a pessoa mudar outro, ele é refeito)
    const T = ['precoLitro', 'litros', 'valor'];
    const vals = {};
    T.forEach((k) => { vals[k] = daMascara($(ID_TRES[k])); });
    if (lidos.length && T.every(k => VR.calc[k] === 'user' || VR.calc[k] === 'ia') && !difValores(vals.precoLitro, vals.litros, vals.valor)) {
      const k = ['litros', 'precoLitro', 'valor'].find(x => lidos.includes(x));
      VR.calc[k] = 'calc';
      VR.ia.delete(k);
    }
    if (c.formaPagamento && livre('vr-pagamento', 'formaPagamento')) {
      const sel = $('vr-pagamento');
      if (!Array.from(sel.options).some(o => o.value === c.formaPagamento)) sel.add(new Option(c.formaPagamento, c.formaPagamento));
      sel.value = c.formaPagamento;
      usou('formaPagamento');
    }
    if (c.data && livre('vr-data', 'data')) { definirData($('vr-data'), c.data); usou('data'); }
    if (c.desconto > 0 && $('vr-desconto') && !daMascara($('vr-desconto'))) { // V11: desconto da nota
      $('vr-desconto').value = paraMascara(c.desconto, 2);
      mostrarDesconto(false);
    }
    if (c.local && livre('vr-local', 'local')) { $('vr-local').value = c.local; usou('local'); VR.localPendente = false; atualizarXLocal(); }
    if (c.tanqueCheio === true && $('vr-tanque') && !$('vr-tanque').checked && VR.auto.has('tanqueCheio')) {
      $('vr-tanque').checked = true;
      VR.auto.delete('tanqueCheio');
    }
    VR.alterado = true;
    recalcularTres(null, { ignorarFoco: true });
    atualizarPlaceholderKm();
    atualizarAvisoKm();
  }

  /** v23: o que ainda falta ler, fora o que está sendo lido agora. */
  function naoLidos() {
    const audios = VR.r.lerVoz ? audiosAtuais().filter(a => !VR.lidas.has(a.id) && !VR.lendoIds.has(a.id)) : [];
    const fotos = VR.r.lerNota ? fotosAtuais().filter(f => !VR.lidas.has(f.id) && !VR.lendoIds.has(f.id)) : [];
    const qr = VR.r.lerNota && !VR.qrLido && !VR.lendoQr ? qrAtual() : '';
    return { audios, fotos, qr };
  }
  /** v23: "falta ler?" vem do que ainda não foi lido (as fotos e os áudios lidos ficam marcados). */
  function atualizarPendencia() {
    if (!VR || VR.r.tipo !== 'abastecimento') return;
    const restaA = audiosAtuais().some(a => !VR.lidas.has(a.id));
    const restaF = fotosAtuais().some(f => !VR.lidas.has(f.id)) || (!!qrAtual() && !VR.qrLido);
    VR.r.lerVoz = restaA;
    VR.r.lerNota = restaF;
  }

  /**
   * Lê o que ainda não foi lido (no Wi-Fi é automático; nos dados móveis, só se a pessoa pedir).
   * v23: em segundo plano, uma leva por vez: o que chega durante a leitura (mais fotos, outro áudio) vai na próxima leva.
   * Nada trava: dá para tirar fotos, gravar áudio e salvar. Salvou no meio? A resposta vai para o abastecimento salvo.
   */
  async function lerAgora(manual) {
    if (!VR) return;
    if (manual === true) VR.leituraManual = true;
    if (VR.lendo) return; // a leva que está sendo lida chama a próxima quando terminar
    const token = VR.token;
    const { audios, fotos, qr } = naoLidos();
    if (!audios.length && !fotos.length && !qr) { atualizarPendencia(); renderIA(); renderFotos(); return; }
    const lote = {
      regId: VR.r.id, token, salvo: false, qr: !!qr,
      ids: audios.map(a => a.id).concat(fotos.map(f => f.id)), lerVoz: audios.length > 0, lerNota: fotos.length > 0 || !!qr
    };
    VR.lote = lote;
    VR.lendo = 'tudo';
    lote.ids.forEach(id => VR.lendoIds.add(id));
    VR.lendoQr = !!qr;
    VR.msgLeitura = null;
    Sync.marcarLendo(lote.regId, true);
    renderIA();
    renderFotos();
    let resp = null;
    let erro = null;
    try {
      resp = await Sync.lerAbastecimento({
        audios: audios.map(a => ({ mime: a.mime || 'audio/webm', base64: () => base64DoArquivo(a) })),
        fotos: fotos.map(f => ({ mime: f.mime || 'image/jpeg', qr: !!f.qr, base64: () => base64DoArquivo(f) })),
        qr, lerVoz: lote.lerVoz, lerNota: lote.lerNota
      });
    } catch (e) { erro = e; }
    Sync.marcarLendo(lote.regId, false);
    if (!VR || VR.token !== token) {
      // a pessoa saiu da tela. Se salvou, a resposta vai para o abastecimento salvo (a IA não lê de novo);
      // se não deu certo, as fotos continuam "por ler" e a sincronização lê depois
      if (lote.salvo) {
        if (resp) { try { await Sync.concluirLeituraSalva(lote.regId, resp, lote.ids, lote.qr); } catch (e) { /* a sincronização lê depois */ } }
        App().agendarSync(1500);
      }
      return;
    }
    VR.lendo = '';
    VR.lote = null;
    lote.ids.forEach(id => VR.lendoIds.delete(id));
    VR.lendoQr = false;
    if (resp) {
      aplicarLeituraNoForm(resp);
      lote.ids.forEach(id => { VR.lidas.add(id); VR.lidasAgora.add(id); });
      if (lote.qr) VR.qrLido = true;
      const ant = VR.leituraAgora;
      if (resp.transcricao) VR.r.transcricao = ((ant && ant.transcricao ? ant.transcricao + ' · ' : '') + resp.transcricao).slice(0, 1500);
      if (resp.fonte) VR.r.fonte = ant && VR.r.fonte ? Array.from(new Set(String(VR.r.fonte).split('+').concat(String(resp.fonte).split('+')))).join('+') : resp.fonte;
      if (resp.chave) VR.r.chaveNota = resp.chave;
      const avisos = [Sync.avisosDaLeitura(resp)];
      if (resp.falhas && resp.falhas.length) avisos.push(resp.falhas.join(' ') + ' Preencha você mesmo o que faltar.');
      const resumo = Sync.resumoDaLeitura(resp);
      VR.r.resumoLeitura = [ant && ant.resumo, resumo].filter(Boolean).join('; ');
      VR.leituraAgora = {
        transcricao: VR.r.transcricao || '',
        avisos: [ant && ant.avisos, avisos.filter(Boolean).join(' ')].filter(Boolean).join(' '),
        resumo: VR.r.resumoLeitura
      };
      VR.r.observacao = VR.leituraAgora.avisos.slice(0, 500); // vai junto para o servidor (ex.: outros itens da nota)
    } else {
      const e = erro;
      const { oque, lido, foi } = oQueFaltaLer();
      const guardado = `${maiuscula(oque)} ${foi === 'foram' ? 'ficam' : 'fica'} ${lido.replace('lid', 'guardad')}`; // "o áudio fica guardado", "as fotos ficam guardadas"
      if (e instanceof Api.ErroServidor && ['ia_falhou', 'dados_invalidos', 'arquivo_inexistente'].includes(e.codigo)) {
        lote.ids.forEach(id => VR.lidas.add(id)); // não adianta ler de novo
        if (lote.qr) VR.qrLido = true;
        VR.msgLeitura = { classe: 'vermelho', texto: `<b>A IA não conseguiu ler ${oque}.</b> Preencha você mesmo.` };
      } else if (e instanceof Api.ErroServidor && e.codigo === 'ia_limite') {
        VR.msgLeitura = { texto: `<b>O limite gratuito da IA foi atingido agora.</b> ${guardado} e ${foi === 'foram' ? 'são' : 'é'} ${lido} mais tarde, na sincronização. Você pode salvar assim mesmo.` };
      } else if (e instanceof Api.ErroRede) {
        VR.msgLeitura = { rede: true, texto: `<b>Sem conexão com o servidor.</b> ${guardado} e ${foi === 'foram' ? 'são' : 'é'} ${lido} quando a internet voltar. Você pode salvar assim mesmo.` };
      } else {
        VR.msgLeitura = { texto: `<b>${esc(App().mensagemErroGeral(e))}</b> ${guardado} e ${foi === 'foram' ? 'são' : 'é'} ${lido} depois, na sincronização.` };
      }
    }
    atualizarPendencia();
    renderIA();
    renderFotos();
    // chegou mais coisa enquanto a IA lia: a próxima leva
    if (resp && (VR.r.lerVoz || VR.r.lerNota) && (Sync.automatico() || VR.leituraManual)) lerAgora();
  }

  /** v23: a internet (ou o Wi-Fi) voltou com o abastecimento aberto: a IA lê sozinha o que estava esperando. */
  function aoMudarConexao() {
    setTimeout(() => {
      if (!VR || !VR.token || !VR.r || VR.r.tipo !== 'abastecimento' || VR.somenteLeitura) return;
      if (!$('tela-v-registro') || $('tela-v-registro').classList.contains('oculto')) return;
      const espera = (VR.r.lerVoz || VR.r.lerNota) && !VR.lendo;
      if (espera && Sync.conexao() !== 'offline' && (Sync.automatico() || VR.leituraManual) && (!VR.msgLeitura || VR.msgLeitura.rede)) {
        VR.msgLeitura = null;
        lerAgora();
      } else if (!VR.lendo) { renderIA(); renderFotos(); }
    }, 1500);
  }
  window.addEventListener('online', aoMudarConexao);
  window.addEventListener('offline', aoMudarConexao);
  try { if (navigator.connection && navigator.connection.addEventListener) navigator.connection.addEventListener('change', aoMudarConexao); } catch (e) { /* opcional */ }

  /** De onde vieram os dados de um abastecimento já lido. */
  function textoFonte(f) {
    if (f === 'voz') return 'Lançado por voz.';
    if (f === 'sefaz') return 'Dados lidos da nota pelo site da SEFAZ.';
    if (f === 'ia') return 'Dados lidos da nota pela IA.';
    const p = String(f || '').split('+');
    if (!f) return '';
    return 'Dados lidos pela IA' + (p.includes('sefaz') ? ' e pelo site da SEFAZ (QR Code da nota)' : '') + '.';
  }

  /** Caixa de cima do abastecimento: leitura em andamento, esperando, resultado. */
  function renderIA() {
    const el = $('vr-ia');
    if (!el || !VR) return;
    const r = VR.r;
    const pendente = !!(r.lerVoz || r.lerNota);
    const partes = [];
    let classe = '';
    if (VR.lendo) {
      // v23: lendo em segundo plano (nada trava)
      const ids = Array.from(VR.lendoIds);
      const nF = fotosAtuais().filter(f => ids.includes(f.id)).length + (VR.lendoQr && !fotosAtuais().some(f => ids.includes(f.id)) ? 1 : 0);
      const nA = audiosAtuais().filter(x => ids.includes(x.id)).length;
      const o = [nF ? (nF > 1 ? `${nF} fotos` : '1 foto') : '', nA ? (nA > 1 ? `${nA} áudios` : 'o áudio') : ''].filter(Boolean).join(' e ') || 'a nota';
      const { audios, fotos } = naoLidos();
      const fila = audios.length + fotos.length;
      partes.push(`<b>⏳ A IA está lendo ${o}</b>${fila ? ` (${fila} na fila)` : ''}.` +
        (VR.leituraAgora && VR.leituraAgora.resumo ? ` Já leu: ${esc(VR.leituraAgora.resumo)}.` : '') +
        ' <b>Pode continuar:</b> tire mais fotos, grave áudio ou salve. Ela preenche só os campos vazios.');
    } else if (pendente) {
      // v17: caixa neutra (o envio e a leitura ficam em segundo plano: no Wi-Fi, sozinhos)
      const { oque } = oQueFaltaLer();
      const con = Sync.conexao();
      if (VR.msgLeitura) { partes.push(VR.msgLeitura.texto); classe = VR.msgLeitura.classe || ''; }
      else partes.push(`${/foto/.test(oque) || !/áudio/.test(oque) ? '📷' : '🎤'} A IA lê ${oque} sozinha e preenche os campos vazios. Pode salvar assim mesmo.`);
      if (con !== 'offline') {
        partes.push(`<div><button class="botao pequeno" type="button" id="vr-ler-agora">${VR.msgLeitura ? 'Tentar de novo' : con === 'wifi' ? 'Ler agora' : 'Ler agora pelos dados móveis'}</button></div>`);
      }
    } else {
      if (VR.msgLeitura) { partes.push(VR.msgLeitura.texto); classe = VR.msgLeitura.classe || ''; }
      else if (VR.leituraAgora) {
        const res = VR.leituraAgora.resumo;
        partes.push(res ? `<b>✓ Leitura feita:</b> ${esc(res)}. Os campos que estavam vazios foram preenchidos. Confira antes de salvar.`
          : '<b>✓ A IA preencheu os campos que estavam vazios.</b> Confira antes de salvar.');
      } else if (r.status === 'revisar') {
        partes.push((r.resumoLeitura ? `<b>Leitura feita:</b> ${esc(r.resumoLeitura)}.` : '<b>A leitura foi feita.</b>') +
          ' A IA preencheu os campos que estavam vazios. Confira e toque em Confirmar.' + '<div id="vr-falta-resumo"></div>');
      } else if (r.fonte) {
        partes.push(textoFonte(r.fonte));
      }
      const transcricao = (VR.leituraAgora && VR.leituraAgora.transcricao) || r.transcricao;
      if (transcricao) partes.push(`<div class="transcricao">“${esc(transcricao)}”</div>`);
      const avisos = VR.leituraAgora ? VR.leituraAgora.avisos : (r.status === 'revisar' || r.fonte ? r.observacao : '');
      if (avisos) partes.push(`<div class="dica">${esc(avisos)}</div>`);
    }
    el.innerHTML = partes.length ? `<div class="caixa-ia ${classe}">${partes.join(' ')}</div>` : '';
  }

  async function ouvirAudio(b) {
    b.disabled = true;
    b.textContent = 'Baixando…';
    try {
      const blob = await App().baixarArquivo(b.dataset.ouvir);
      const caixa = b.closest('.ouvir-audio');
      if (caixa) caixa.outerHTML = `<audio controls autoplay src="${App().urlDe(blob)}"></audio>`;
    } catch (err) {
      toast(App().erroAoBaixar(err, 'o áudio'), 5000);
      if (document.body.contains(b)) { b.disabled = false; b.textContent = '▶️ Ouvir'; }
    }
  }

  // ---- salvar e excluir ----
  function lerCamposDoForm(r) {
    const val = (id) => ($(id) ? $(id).value.trim() : '');
    r.data = val('vr-data');
    if ($('vr-valor')) r.valor = daMascara($('vr-valor'));
    if ($('vr-pagamento')) r.formaPagamento = $('vr-pagamento').value;
    if ($('vr-descricao')) r.descricao = $('vr-descricao').value.trim();
    if ($('vr-local')) r.local = val('vr-local');
    if ($('vr-km')) r.hodometro = daKm($('vr-km'));
    if (r.tipo === 'abastecimento') {
      r.combustivel = $('vr-combustivel').value;
      r.tanqueCheio = $('vr-tanque').checked;
      r.precoLitro = daMascara($('vr-preco'));
      r.litros = daMascara($('vr-litros'));
      // v21: mudou os litros, o hodômetro ou o tanque cheio: o que foi confirmado é conferido de novo
      if (r.conferido && VR.conf0 && (Number(r.litros || 0) !== Number(VR.conf0.litros || 0) || Number(r.hodometro || 0) !== Number(VR.conf0.km || 0) || !!r.tanqueCheio !== VR.conf0.cheio)) r.conferido = '';
      r.calculado = ['precoLitro', 'litros', 'valor'].find(k => VR.calc[k] === 'calc') || ''; // fica só neste celular
      r.desconto = $('vr-desconto') && !$('vr-desc-bloco').classList.contains('oculto') ? daMascara($('vr-desconto')) : null; // V11
    }
    if (r.tipo === 'manutencao' && $('vr-itens')) r.itens = lerItensMan(); // V11
    if (r.tipo === 'manutencao' && $('vr-pneus')) r.pneus = Pneus.lerForm(); // V12
    if (r.tipo === 'seguro') {
      r.seguradora = val('vr-seguradora');
      r.apolice = val('vr-apolice');
      r.validade = val('vr-validade');
    }
    if (r.tipo === 'galeria') { r.valor = null; r.formaPagamento = ''; }
  }

  // v27: a tela ficou aberta e o gasto mudou por outro caminho (a IA leu, outro celular, o organizador): só o que a pessoa mudou aqui entra por cima
  const CAMPOS_JUNTAR = ['data', 'valor', 'formaPagamento', 'descricao', 'hodometro', 'combustivel', 'tanqueCheio', 'precoLitro', 'litros', 'seguradora', 'apolice',
    'validade', 'local', 'lat', 'lng', 'observacao', 'desconto', 'itens', 'pneus', 'cnpj', 'conferido', 'qrNota', 'fonte'];
  function juntarComSalvo(meu, aberto, salvo, campos) {
    if (!aberto || !salvo) return;
    const txt = (v) => JSON.stringify(v === undefined || v === '' ? null : v);
    campos.forEach((k) => { if (txt(meu[k]) === txt(aberto[k]) && txt(salvo[k]) !== txt(aberto[k])) meu[k] = JSON.parse(JSON.stringify(salvo[k] === undefined ? null : salvo[k])); });
  }

  async function salvarRegistro() {
    if (!VR) return;
    if (VR.lendo && !VR.lote) { toast('Aguarde: a IA ainda está lendo.'); return; } // a nota da oficina (manutenção)
    if (Gravador.gravando()) await pararGravacao(false); // o áudio é lido depois, na sincronização
    if (VR.somenteLeitura) return;
    if (VR.r.tipo === 'manutencao' && VR.totalAuto) atualizarItensMan(); // total em branco: vale a soma dos itens
    const r = VR.r;
    const t = TIPOS[r.tipo];
    recalcularTres(null, { ignorarFoco: true }); // o campo calculado que estava sendo apagado volta
    lerCamposDoForm(r);
    const nFotos = VR.arquivos.filter(a => a.tipo === 'foto' && !VR.removerIds.includes(a.id)).length + VR.fotosNovas.length;
    // v23: a IA ainda está lendo uma leva: salva já, e a resposta vai para o abastecimento salvo
    const lendoLote = VR.lendo && VR.lote ? VR.lote : null;
    if (lendoLote) { if (lendoLote.lerVoz) r.lerVoz = true; if (lendoLote.lerNota) r.lerNota = true; }
    const pendente = !!(r.lerVoz || r.lerNota);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r.data)) { toast('Informe a data.'); return; }
    // campos obrigatórios (com áudio ou nota esperando a leitura, a IA ainda vai preencher)
    if (!pendente) {
      if (r.tipo === 'abastecimento') {
        const gnv = r.combustivel === 'GNV';
        if (!r.combustivel) { toast('Escolha o combustível.'); return; }
        if (!(r.valor > 0) && !(r.precoLitro > 0 && r.litros > 0)) { toast(`Informe o valor total (ou o valor do ${gnv ? 'm³' : 'litro'} e ${gnv ? 'os m³' : 'os litros'}).`); return; }
        if (!(r.precoLitro > 0)) { toast(`Informe o valor do ${gnv ? 'm³' : 'litro'} ou ${gnv ? 'os m³' : 'os litros'}.`); return; }
        if (r.desconto > 0 && r.valor > 0 && r.desconto >= r.valor) { toast('O desconto está maior que o total da bomba.'); return; } // V11
      } else if (r.tipo === 'galeria') {
        if (!nFotos && !r.descricao) { toast('Tire ou escolha uma foto (ou escreva um texto).'); return; }
      } else {
        if (r.tipo === 'manutencao' && (r.itens || []).some(i => !i.nome)) { toast('Escreva o nome de cada item (ou apague o item vazio).'); return; } // V11
        if (!(r.valor > 0)) { toast('Informe o valor.'); return; }
        if (r.tipo === 'outros' && !r.descricao) { toast('Escreva a descrição da despesa.'); return; }
      }
    }
    if (TEM_KM.has(r.tipo) && r.hodometro != null) {
      const c = conflitoKm(r.hodometro);
      if (c && !(await App().confirmar(`O hodômetro (${fmtKm(r.hodometro)}) está ${textoConflito(c)}. Confira o número. ` +
          'Salvar mesmo assim? O lançamento fica marcado com ⚠️.', 'Salvar assim', 'Corrigir'))) {
        if ($('vr-km')) $('vr-km').focus();
        return;
      }
    }
    // os três valores do abastecimento foram digitados e não batem (V5)
    if (r.tipo === 'abastecimento' && !pendente && difValores(r.precoLitro, r.litros, r.valor)) {
      if (!(await App().confirmar(`Os três valores não batem: ${textoDifValores(r.precoLitro, r.litros, r.valor, r.combustivel)} ` +
          'Salvar mesmo assim? O lançamento fica marcado com ⚠️.', 'Salvar assim', 'Corrigir'))) return;
    }
    // V12: o lugar pelo nome (um só com esse nome: usa o ponto dele; mais de um e o GPS não decide: pergunta qual)
    const catLugar = Lugares.catDeReg(r);
    const nomeLugar = catLugar ? Lugares.nomeDoLocal(r.local) : '';
    if (nomeLugar && !VR.marcadoNoMapa && (VR.modo === 'novo' || r.lat == null)) {
      const p = await Lugares.pontoPeloNome(nomeLugar, catLugar, VR.gps || (r.lat != null ? { lat: r.lat, lng: r.lng } : null));
      if (p === false) return; // voltou na pergunta: continua no formulário
      if (p) { VR.gps = { lat: p.lat, lng: p.lng }; if (p.mapa) await Lugares.marcarPontoDoNome(nomeLugar, catLugar, p); }
    }
    if (nomeLugar && VR.marcadoNoMapa && VR.gps) await Lugares.marcarPontoDoNome(nomeLugar, catLugar, Object.assign({ endereco: VR.enderecoMapa }, VR.gps));
    // V11: o que fica gravado é o valor pago (total da bomba − desconto)
    if (r.tipo === 'abastecimento' && r.desconto > 0 && r.valor != null) r.valor = arred2(r.valor - r.desconto);
    r.autoIA = false; // a pessoa conferiu: sai o "✨ IA"
    r.status = pendente ? 'aguardando_ia' : 'confirmado';
    r.lerVoz = !!r.lerVoz;
    r.lerNota = !!r.lerNota;
    if (r.tipo === 'abastecimento') {
      r.qrLido = !!VR.qrLido; // v23
      r.lidaEmPartes = pendente && VR.lidasAgora.size > 0; // uma parte já foi lida aqui: a próxima leitura junta
    }
    r.automaticos = pendente ? Array.from(VR.auto) : [];
    r.lidosIA = Array.from(VR.ia); // fica só neste celular (V6)
    if (VR.gps) { r.lat = VR.gps.lat; r.lng = VR.gps.lng; }
    // local que ficou só com as coordenadas: o endereço é buscado na sincronização
    r.localPendente = !!(VR.localPendente && r.local && r.local === VR.localCoordenadas);
    r.localCoordenadas = r.localPendente ? VR.localCoordenadas : '';
    r.alteradoEm = Date.now();
    r.salvoEm = r.alteradoEm; // v27: foi este formulário que salvou (o rascunho dele pode sair)
    r.sync = 'pendente';
    const botao = $('vr-salvar');
    botao.disabled = true;
    try {
      // o mais recente salvo no aparelho (a sincronização pode ter atualizado algo)
      const salvo = await Banco.obter('registros', r.id);
      if (VR.modo !== 'novo' && (!salvo || salvo.excluirPendente)) { // v27: excluído (em outro celular) enquanto a tela estava aberta
        const isto = t.isto ? (t.isto.charAt(0).toUpperCase() + t.isto.slice(1)).replace(/ \(.*\)/, '') : 'Este gasto';
        const fem = /^Esta /.test(isto);
        const resp = await App().escolher(`${isto} foi ${fem ? 'excluída' : 'excluído'} em outro celular enquanto você mexia ${fem ? 'nela' : 'nele'}.`, [
          { texto: 'Guardar como ' + (fem ? 'nova' : 'novo'), valor: 'novo', classe: 'primario' }, { texto: 'Não guardar', valor: 'nao' }], { importante: true });
        if (!resp) return; // continua na tela
        if (resp === 'nao') {
          Rascunho.apagar();
          VR.alterado = false; VR.fotosNovas = []; VR.audiosNovos = []; VR.notaOficina = [];
          App().voltar();
          return;
        }
        Object.assign(r, { id: novoId(), criadoEm: Date.now(), versaoBase: 0 });
        ['srv', 'tentouEnviar', 'qtdFotos', 'participante', 'recusa', 'recuperar', 'meu', 'conferido'].forEach((k) => { delete r[k]; });
        VR.modo = 'novo'; VR.aberto = null; VR.arquivos = []; VR.removerIds = [];
      }
      if (salvo) {
        ['versaoBase', 'tentouEnviar', 'qtdFotos', 'participante', 'chaveNota', 'tentativasEndereco', 'srv', 'recuperar'].forEach((k) => {
          if (salvo[k] !== undefined) r[k] = salvo[k];
        });
        juntarComSalvo(r, VR.aberto, salvo, CAMPOS_JUNTAR); // v27: o que a pessoa não mudou aqui fica como está guardado agora
        delete r.recusa;
      }
      // v17: o gasto, as fotos e os áudios vão juntos, numa gravação só (ou tudo, ou nada), gravada de verdade no celular
      const ops = [['registros', r]];
      const agora = Date.now();
      const lido = (id) => r.tipo === 'abastecimento' && VR.lidas.has(id) && !VR.lendoIds.has(id); // v23: lidas pela IA nesta tela
      VR.fotosNovas.forEach((f, i) => ops.push(['arquivos', {
        id: f.id, lancamentoId: r.id, tipo: 'foto', mime: 'image/jpeg', blob: f.blob,
        tamanho: f.blob.size, criadoEm: agora + i, enviado: false, qr: f.qr || '', lido: lido(f.id)
      }]));
      // v23: as fotos e os áudios que já estavam aqui e foram lidos ficam marcados (a sincronização não lê de novo)
      VR.arquivos.forEach((a) => {
        if (!VR.removerIds.includes(a.id) && !a.lido && (a.tipo === 'foto' || a.tipo === 'audio') && lido(a.id)) ops.push(['arquivos', Object.assign({}, a, { lido: true })]);
      });
      // v18: a nota da oficina (fotos, PDF ou XML) fica guardada com a manutenção
      (VR.notaOficina || []).forEach((a, i) => ops.push(['arquivos', {
        id: a.id, lancamentoId: r.id, tipo: a.tipo, mime: a.mime, blob: a.blob, nome: a.nome || '',
        tamanho: a.blob.size, criadoEm: agora + 50 + i, enviado: false
      }]));
      // todos os áudios novos ficam guardados, na ordem em que foram gravados (V6)
      VR.audiosNovos.forEach((a, i) => ops.push(['arquivos', {
        id: a.id, lancamentoId: r.id, tipo: 'audio', mime: a.mime, blob: a.blob,
        tamanho: a.blob.size, duracao: a.duracao, criadoEm: agora + i, enviado: false, lido: lido(a.id)
      }]));
      for (const id of VR.removerIds) {
        const a = await Banco.obter('arquivos', id);
        if (!a) continue;
        if (a.enviado) { a.remover = true; ops.push(['arquivos', a]); } else ops.push(['apagar', 'arquivos', id]);
      }
      await Banco.gravarJunto(ops);
    } catch (e) {
      App().erroAoGravar(e);
      return;
    } finally {
      if (document.body.contains(botao)) botao.disabled = false;
    }
    Rascunho.apagar(); // v17
    if (lendoLote) lendoLote.salvo = true; // v23: a leitura que está em andamento vai para o abastecimento salvo
    if (lendoLote) {
      toast(`${t.salvo}. A IA termina de ler e preenche sozinha o que faltar.`, 4500);
    } else if (pendente) {
      toast(`${t.salvo}. A IA preenche o resto sozinha.`, 4000); // v17: o envio e a leitura ficam em segundo plano
    } else {
      toastSalvo(VR.modo === 'revisar' ? `${t.nome} confirmado` : t.salvo);
    }
    VR.alterado = false;
    VR.fotosNovas = [];
    VR.audiosNovos = [];
    VR.token = null;
    App().voltar();
    App().depoisDeRevisar(); // v18: veio da lista "Para revisar"
    App().agendarSync(800);
  }

  /** V13: o menu de segurar o gasto do veículo (listas e Lançamentos). */
  async function paraSegurar(id) {
    const r = await Banco.obter('registros', id);
    if (!r || r.excluirPendente) return null;
    const v = await veiculoAtivo(r.veiculoId);
    if (!v) return null;
    const t = TIPOS[r.tipo] || { isto: 'este gasto' };
    const pode = podeAlterar(r, v);
    const quem = autorDe(r.participante) || primeiroNome(r.participante) || 'outra pessoa';
    return {
      pode,
      ver: () => abrirRegistro(id),
      editar: () => ir('v-registro', { registroId: id }),
      pergunta: `Excluir ${t.isto}${r.valor != null && r.valor !== '' ? ' (' + brl(r.valor) + ')' : ''}?`,
      excluir: () => apagarRegistro(id),
      nota: `👤 Lançado por <b>${esc(quem)}</b>. Só quem lançou (ou o dono do veículo) pode alterar ou excluir.`
    };
  }
  /** Apaga o gasto do veículo (o que nunca foi enviado sai daqui; o resto vai para o servidor como excluído). */
  async function apagarRegistro(id) {
    const r = await Banco.obter('registros', id);
    let precisaEnviar = false;
    if (r) {
      if (!r.tentouEnviar && !r.versaoBase) {
        await Sync.apagarLocal(r.id, 'registros');
      } else {
        r.excluirPendente = true;
        r.alteradoEm = Date.now();
        await Banco.gravar('registros', r);
        precisaEnviar = true;
      }
    }
    if (precisaEnviar) toastSalvo('Excluído');
    else toast('Excluído.');
    App().agendarSync(800);
  }

  async function excluirRegistro() {
    if (VR.somenteLeitura) return;
    const t = TIPOS[VR.r.tipo];
    if (!(await App().confirmar(`Excluir ${t.isto}?`, 'Excluir', 'Cancelar'))) return;
    if (Gravador.gravando()) { clearInterval(VR.relogio); Gravador.cancelar(); }
    const r = await Banco.obter('registros', VR.r.id);
    let precisaEnviar = false;
    if (r) {
      if (!r.tentouEnviar && !r.versaoBase) {
        await Sync.apagarLocal(r.id, 'registros'); // nunca foi enviado: basta apagar daqui
      } else {
        r.excluirPendente = true;
        r.alteradoEm = Date.now();
        await Banco.gravar('registros', r);
        precisaEnviar = true;
      }
    }
    VR.alterado = false;
    VR.fotosNovas = [];
    VR.audiosNovos = [];
    VR.token = null;
    if (precisaEnviar) toastSalvo('Excluído');
    else toast('Excluído.');
    App().voltar();
    App().agendarSync(800);
  }

  // ---- eventos do formulário (um ouvinte só para todos os campos, que mudam com o tipo) ----
  function aoEditarRegistro(e) {
    if (!VR) return;
    if (e.target.type === 'file') {
      if (e.type === 'change' && e.target.id === 'vr-galeria') adicionarDaGaleria(e.target);
      if (e.type === 'change' && e.target.id === 'vr-oficina-arq') escolherNotaOficinaArq(e.target); // v18
      return;
    }
    VR.alterado = true;
    const k = CAMPO[e.target.id];
    if (k) { VR.auto.delete(k); VR.ia.delete(k); }
    if (e.target.id === 'vr-local') { VR.localPendente = false; atualizarXLocal(); } // a pessoa escreveu o local
    if (e.target.id === 'vr-local' && e.type === 'change') renderLugaresReg(); // V12: o chip do lugar escrito fica marcado
    if (e.target.id === 'vr-combustivel' && e.type === 'change') aoMudarCombustivel();
    if (TRES[e.target.id] && e.type === 'input') recalcularTres(e.target.id);
    if (e.target.id === 'vr-data') atualizarPlaceholderKm();
    if (e.target.id === 'vr-km' || e.target.id === 'vr-data') atualizarAvisoKm();
    // V11
    if (e.target.id === 'vr-desconto') atualizarPago();
    if (e.target.id === 'vr-descricao') crescer(e.target);
    if (e.target.closest('#vr-itens')) { atualizarItensMan(); if (e.target.classList.contains('i-nome')) Pneus.atualizarForm(); } // V12: "Pneu" no item abre os pneus
    if ((e.target.id === 'vr-km' || e.target.id === 'vr-data') && VR.r.tipo === 'manutencao') Pneus.atualizarForm();
    if (e.target.id === 'vr-valor' && VR.r.tipo === 'manutencao' && e.type === 'input') { VR.totalAuto = !daMascara(e.target); atualizarItensMan(false); }
    marcarFaltando();
  }

  // ---- V11: itens da manutenção ----
  function addItemMan(i = {}) {
    const div = document.createElement('div');
    div.className = 'item-linha item-man';
    div.innerHTML = `<input class="i-nome" placeholder="Peça ou serviço" autocapitalize="sentences" aria-label="Peça ou serviço" value="${esc(i.nome || '')}">` +
      '<button type="button" class="remover-item" aria-label="Remover item">✕</button>' +
      `<div class="item-calc"><input class="i-qtd" inputmode="decimal" data-num="3" placeholder="Qtd" aria-label="Quantidade" value="${esc(i.qtd != null ? String(i.qtd).replace('.', ',') : '1')}">` +
      `<span>×</span><input class="i-unit" inputmode="decimal" data-num="3" placeholder="Valor de cada" aria-label="Valor de cada" value="${esc(numParaCampo(i.unitario != null ? i.unitario : (i.valor != null ? i.valor / (Number(i.qtd) || 1) : null), 3))}">` +
      '<span>=</span><span class="i-total"></span></div>';
    $('vr-itens').appendChild(div);
    return div;
  }
  function lerItensMan() {
    return Array.from($('vr-itens').querySelectorAll('.item-man')).map((d) => {
      let qtd = lerNumBr(d.querySelector('.i-qtd').value, 3);
      if (!(qtd > 0)) qtd = 1;
      const unitario = lerNumBr(d.querySelector('.i-unit').value, 3);
      const valor = unitario != null ? arred2(qtd * unitario) : null;
      return { nome: d.querySelector('.i-nome').value.trim(), qtd, unitario, valor };
    }).filter(i => i.nome || i.unitario != null);
  }
  // preencher=false: a pessoa está mexendo no próprio total (apagou tudo: o total volta a acompanhar a soma na próxima mudança dos itens)
  function atualizarItensMan(preencher = true) {
    if (!VR || VR.r.tipo !== 'manutencao' || !$('vr-itens')) return;
    $('vr-itens').querySelectorAll('.item-man').forEach((d) => {
      let q = lerNumBr(d.querySelector('.i-qtd').value, 3);
      if (!(q > 0)) q = 1;
      const u = lerNumBr(d.querySelector('.i-unit').value, 3);
      d.querySelector('.i-total').textContent = u != null ? brl(arred2(q * u)) : '';
    });
    const it = lerItensMan();
    const comValor = it.filter(i => i.valor != null);
    const soma = arred2(comValor.reduce((s, i) => s + i.valor, 0));
    if (VR.totalAuto && preencher) $('vr-valor').value = comValor.length ? paraMascara(soma, 2) : '';
    const total = daMascara($('vr-valor')) || 0;
    $('vr-soma').textContent = !comValor.length ? '' : VR.totalAuto ? `Soma dos itens: ${brl(soma)} (o total acompanha a soma)`
      : `Soma dos itens: ${brl(soma)}${Math.abs(total - soma) < 0.005 ? '' : total < soma ? ` · desconto de ${brl(arred2(soma - total))}` : ' (o total foi mudado por você)'}`;
  }
  function crescer(t) {
    if (!t || !t.classList.contains('cresce')) return;
    t.style.height = 'auto';
    t.style.height = Math.min(t.scrollHeight + 2, 160) + 'px';
  }

  // ---- V11: desconto do abastecimento ----
  function mostrarDesconto(focar) {
    if (!$('vr-desc-bloco')) return;
    $('vr-desc-bloco').classList.remove('oculto');
    $('vr-tem-desconto').classList.add('oculto');
    if ($('vr-desc-esq')) $('vr-desc-esq').classList.toggle('estreito', !!($('vr-galao') && !$('vr-galao').classList.contains('oculto')));
    if (focar) $('vr-desconto').focus();
    atualizarPago();
  }
  function atualizarPago() {
    const el = $('vr-pago');
    if (!el) return;
    const desc = !$('vr-desc-bloco').classList.contains('oculto') ? daMascara($('vr-desconto')) : null;
    const total = daMascara($('vr-valor'));
    const litros = daMascara($('vr-litros'));
    const comDesconto = desc > 0;
    $('vr-valor-rotulo').textContent = comDesconto ? 'Total da bomba' : 'Valor total';
    if (!comDesconto || !(total > 0)) { el.innerHTML = ''; el.classList.add('oculto'); return; }
    el.classList.remove('oculto');
    if (desc >= total) { el.innerHTML = '⚠️ O desconto está maior que o total da bomba.'; return; }
    const pago = arred2(total - desc);
    const un = $('vr-combustivel').value === 'GNV' ? 'm³' : 'litro';
    el.innerHTML = `Valor pago: <b>${esc(brl(pago))}</b>${litros > 0 ? ` · o ${un} saiu a ${esc(brl3(pago / litros))}` : ''}`;
  }

  // ---- V11: no "revisar", o que falta fica marcado (só ali) ----
  const CAMPO_FALTA = { combustivel: 'vr-combustivel', precoLitro: 'vr-preco', litros: 'vr-litros', valor: 'vr-valor', hodometro: 'vr-km', formaPagamento: 'vr-pagamento', data: 'vr-data' };
  const NOME_FALTA = { combustivel: 'o combustível', precoLitro: 'o valor do litro', litros: 'os litros', valor: 'o valor total', hodometro: 'o hodômetro', formaPagamento: 'a forma de pagamento', data: 'a data' };
  function marcarFaltando() {
    if (!VR || VR.modo !== 'revisar' || VR.r.tipo !== 'abastecimento' || VR.somenteLeitura || !$('vr-preco')) return;
    const x = JSON.parse(JSON.stringify(VR.r));
    lerCamposDoForm(x);
    const falta = Sync.faltaNoAbastecimento(x);
    Object.keys(CAMPO_FALTA).forEach((k) => {
      const el = $(CAMPO_FALTA[k]);
      if (!el) return;
      const marcar = falta.includes(k);
      el.classList.toggle('falta', marcar);
      const ao = el.nextElementSibling && el.nextElementSibling.classList.contains('falta-txt') ? el.nextElementSibling : null;
      if (marcar && !ao) el.insertAdjacentHTML('afterend', '<small class="falta-txt">⚠️ Falta preencher</small>');
      if (!marcar && ao) ao.remove();
    });
    const resumo = $('vr-falta-resumo');
    if (resumo) {
      const nomes = falta.map(k => NOME_FALTA[k]);
      resumo.innerHTML = nomes.length ? `<b>Falta ${nomes.length === 1 ? '1 coisa' : nomes.length + ' coisas'}:</b> ` +
        esc(nomes.length > 1 ? nomes.slice(0, -1).join(', ') + ' e ' + nomes[nomes.length - 1] : nomes[0]) + '.' : '';
    }
  }
  /** Saiu de um dos três valores: o calculado que ficou vazio é refeito. */
  function aoSairDoCampo(e) {
    if (VR && TRES[e.target.id]) setTimeout(() => { if (VR && $('vr-preco')) recalcularTres(null); }, 0);
  }
  function aoClicarRegistro(e) {
    if (!VR) return;
    if (e.target.closest('#vr-fotos')) {
      const chave = App().toqueNaMiniatura(e, 'vr-fotos');
      if (chave && !VR.somenteLeitura) removerFoto(chave);
      return;
    }
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    if (b.classList.contains('campo-data')) { abrirCalendario(b); return; }
    switch (b.id) {
      case 'vr-local-limpar': limparLocal(); break;
      case 'vr-aviso-valores': explicarValores(); break;
      case 'vr-salvar': salvarRegistro(); break;
      case 'vr-excluir': excluirRegistro(); break;
      case 'vr-voz': alternarGravacao(); break;
      case 'vr-foto': adicionarFotosAbastecimento(); break;
      case 'vr-ler-agora': lerAgora(true); break;
      case 'vr-gps': capturarLocal(VR.token, true); break;
      // V12: lugares
      case 'vr-mudar-mapa': mudarLocalNoMapa(); break;
      case 'vr-estou-aqui': estouAquiAgora(); break;
      case 'vr-campo-lugar': abrirFolhaLugar(); break; // V14
      case 'vr-camera': tirarFotoGaleria(); break;
      // V11
      case 'vr-tem-desconto': mostrarDesconto(true); VR.alterado = true; break;
      case 'vr-add-item': { const d = addItemMan({}); d.querySelector('.i-nome').focus(); VR.alterado = true; break; }
      case 'vr-oficina-foto': tirarNotaOficinaFoto(); break; // v18
      default:
        if (b.dataset.lugar && b.closest('#vr-lugares') && !VR.somenteLeitura) { tocarLugarReg(b.dataset.lugar); break; } // V12
        if (b.classList.contains('remover-item')) { b.closest('.item-man').remove(); VR.alterado = true; atualizarItensMan(); break; }
        if (b.dataset.tirarOficina) { VR.notaOficina = (VR.notaOficina || []).filter(a => a.id !== b.dataset.tirarOficina); VR.alterado = true; renderNotaOficina(); Rascunho.mudou(); break; } // v18
        if (b.dataset.ouvir) ouvirAudio(b);
        else if (b.dataset.removerAudio && !VR.somenteLeitura) removerAudio(b.dataset.removerAudio);
        break;
    }
  }

  // ------------------------------------------------------------------
  //  Calendário das datas dos veículos (V5): o ✏️ troca o calendário por um campo vazio (dd/mm/aaaa)
  // ------------------------------------------------------------------
  const SEMANA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
  const DIAS = ['dom.', 'seg.', 'ter.', 'qua.', 'qui.', 'sex.', 'sáb.'];
  const MESES_CURTOS = ['jan.', 'fev.', 'mar.', 'abr.', 'mai.', 'jun.', 'jul.', 'ago.', 'set.', 'out.', 'nov.', 'dez.'];
  const ANO_MIN = 1950;
  const ANO_MAX = 2100;

  /** Mostra a data no botão do campo (o valor fica em "value", no formato aaaa-mm-dd). */
  function definirData(campo, iso) {
    if (!campo) return;
    campo.value = iso || '';
    campo.textContent = iso ? dataCurta(iso) : (campo.dataset.opcional ? 'Não informada' : 'Escolha a data');
    campo.classList.toggle('vazio', !iso);
  }
  function isoDe(a, m, d) { return `${a}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`; }
  function dataLonga(iso) {
    const [a, m, d] = iso.split('-').map(Number);
    return `${DIAS[new Date(a, m - 1, d).getDay()]}, ${d} de ${MESES_CURTOS[m - 1]} de ${a}`;
  }
  /** "19/11/2026" (ou "19/11/26") -> "2026-11-19"; '' se não for uma data de verdade. */
  function lerDataDigitada(t) {
    const d = String(t || '').replace(/\D/g, '');
    if (d.length !== 8 && d.length !== 6) return '';
    const dia = Number(d.slice(0, 2));
    const mes = Number(d.slice(2, 4));
    const ano = Number(d.slice(4)) + (d.length === 6 ? 2000 : 0);
    const dt = new Date(ano, mes - 1, dia);
    if (ano < ANO_MIN || ano > ANO_MAX || dt.getFullYear() !== ano || dt.getMonth() !== mes - 1 || dt.getDate() !== dia) return '';
    return isoDe(ano, mes - 1, dia);
  }
  function mascaraData(input) {
    input.addEventListener('input', () => {
      const d = input.value.replace(/\D/g, '').slice(0, 8);
      let t = d.slice(0, 2);
      if (d.length > 2) t += '/' + d.slice(2, 4);
      if (d.length > 4) t += '/' + d.slice(4);
      if (t !== input.value) { input.value = t; fimDoCampo(input); }
    });
  }

  function abrirCalendario(campo) {
    const rotuloEl = document.querySelector(`label[for="${campo.id}"]`);
    const rotulo = rotuloEl ? rotuloEl.textContent.trim() : 'Data';
    const opcional = !!campo.dataset.opcional;
    const inicio = campo.value || hoje();
    const C = { sel: campo.value || '', ano: Number(inicio.slice(0, 4)), mes: Number(inicio.slice(5, 7)) - 1, digitar: false };
    App().abrirDialogo('<div class="fundo-dialogo" id="cal-fundo"><div class="dialogo calendario" role="dialog" aria-label="' + esc(rotulo) + '">' +
      `<div class="cal-topo"><div class="cal-titulo"><small>${esc(rotulo)}</small><b id="cal-escolhida"></b></div>` +
      '<button type="button" class="cal-modo" id="cal-modo"></button></div>' +
      '<div id="cal-corpo"></div><p class="erro" id="cal-erro"></p>' +
      '<div class="botoes cal-botoes">' + (opcional ? '<button class="botao" type="button" id="cal-limpar">Limpar</button>' : '') +
      '<span class="cal-espaco"></span><button class="botao" type="button" id="cal-cancelar">Cancelar</button>' +
      '<button class="botao primario" type="button" id="cal-ok">OK</button></div></div></div>', () => { /* o "voltar" só fecha */ });
    const desenhar = () => {
      $('cal-escolhida').textContent = C.sel ? dataLonga(C.sel) : 'Nenhuma data';
      const modo = $('cal-modo');
      modo.textContent = C.digitar ? '📅' : '✏️';
      modo.setAttribute('aria-label', C.digitar ? 'Escolher no calendário' : 'Digitar a data');
      modo.title = modo.getAttribute('aria-label');
      if (C.digitar) {
        // o campo para digitar começa vazio
        $('cal-corpo').innerHTML = '<label for="cal-texto">Digite a data</label>' +
          '<input id="cal-texto" inputmode="numeric" autocomplete="off" placeholder="dd/mm/aaaa" maxlength="10">';
        const t = $('cal-texto');
        mascaraData(t);
        t.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('cal-ok').click(); } });
        setTimeout(() => { if ($('cal-texto') === t) t.focus(); }, 50);
        return;
      }
      const primeiro = new Date(C.ano, C.mes, 1).getDay();
      const dias = new Date(C.ano, C.mes + 1, 0).getDate();
      const hj = hoje();
      let html = '<div class="cal-mes">' +
        `<button type="button" class="cal-seta" id="cal-ant" aria-label="Mês anterior"${C.ano <= ANO_MIN && C.mes === 0 ? ' disabled' : ''}>‹</button>` +
        `<b>${MESES[C.mes]} de ${C.ano}</b>` +
        `<button type="button" class="cal-seta" id="cal-prox" aria-label="Próximo mês"${C.ano >= ANO_MAX && C.mes === 11 ? ' disabled' : ''}>›</button></div>` +
        '<div class="cal-grade">' + SEMANA.map(d => `<span class="cal-sem">${d}</span>`).join('');
      for (let i = 0; i < primeiro; i++) html += '<span></span>';
      for (let d = 1; d <= dias; d++) {
        const iso = isoDe(C.ano, C.mes, d);
        html += `<button type="button" class="cal-dia${iso === C.sel ? ' escolhido' : ''}${iso === hj ? ' hoje' : ''}" data-dia="${iso}">${d}</button>`;
      }
      $('cal-corpo').innerHTML = html + '</div>';
    };
    const concluir = (iso) => {
      App().fecharDialogo();
      if (iso === campo.value) return;
      definirData(campo, iso);
      campo.dispatchEvent(new Event('change', { bubbles: true }));
    };
    $('cal-fundo').addEventListener('click', (e) => {
      if (e.target === e.currentTarget) { App().fecharDialogo(); return; } // tocar fora: cancela
      const b = e.target.closest('button');
      if (!b || b.disabled) return;
      $('cal-erro').textContent = '';
      if (b.dataset.dia) { C.sel = b.dataset.dia; desenhar(); return; }
      if (b.id === 'cal-ant' || b.id === 'cal-prox') {
        const m = C.ano * 12 + C.mes + (b.id === 'cal-ant' ? -1 : 1);
        C.ano = Math.floor(m / 12);
        C.mes = m % 12;
        desenhar();
      } else if (b.id === 'cal-modo') {
        if (C.digitar) {
          const iso = lerDataDigitada($('cal-texto').value);
          if (iso) { C.sel = iso; C.ano = Number(iso.slice(0, 4)); C.mes = Number(iso.slice(5, 7)) - 1; }
        }
        C.digitar = !C.digitar;
        desenhar();
      } else if (b.id === 'cal-cancelar') {
        App().fecharDialogo();
      } else if (b.id === 'cal-limpar') {
        concluir('');
      } else if (b.id === 'cal-ok') {
        let iso = C.sel;
        if (C.digitar) {
          const t = $('cal-texto').value;
          iso = lerDataDigitada(t);
          if (!iso) { $('cal-erro').textContent = t.trim() ? 'Data inválida. Use dd/mm/aaaa (ex.: 19/11/2026).' : 'Digite a data (dd/mm/aaaa).'; return; }
        }
        if (!iso) {
          if (opcional) concluir('');
          else $('cal-erro').textContent = 'Escolha uma data.';
          return;
        }
        concluir(iso);
      }
    });
    desenhar();
  }

  // ------------------------------------------------------------------
  //  Tela inicial (V6): os gastos dos veículos que a pessoa lançou (menos a Galeria)
  //  entram na lista e nos totais; tocando, o gasto abre direto.
  // ------------------------------------------------------------------
  async function paraInicio() {
    const veiculos = new Map((await Banco.todos('veiculos')).filter(v => !v.excluirPendente).map(v => [v.id, v]));
    const regs = (await Banco.todos('registros'))
      .filter(r => !r.excluirPendente && r.tipo !== 'galeria' && r.meu !== false && veiculos.has(r.veiculoId));
    if (!regs.length) return [];
    const arqs = await arquivosDe(regs.map(r => r.id));
    // ⚠️ do hodômetro: comparando com os outros gastos do mesmo veículo
    const km = new Map();
    const porVeiculo = {};
    (await Banco.todos('registros')).filter(r => !r.excluirPendente).forEach((r) => { (porVeiculo[r.veiculoId] = porVeiculo[r.veiculoId] || []).push(r); });
    Object.values(porVeiculo).forEach((lista) => { analisarKm(lista).forEach((v, k) => km.set(k, v)); });
    Object.keys(porVeiculo).forEach((id) => { if (veiculos.has(id)) marcarConferir(porVeiculo[id], veiculos.get(id)); }); // V12
    return regs.map((r) => {
      const [a, m, d] = String(r.data || '').split('-').map(Number);
      // o gasto de hoje entra na hora em que foi lançado; o de outro dia, ao meio-dia daquele dia
      let quando = a ? new Date(a, m - 1, d, 12).getTime() : (r.criadoEm || 0);
      if (r.criadoEm && App().chaveDia(r.criadoEm) === r.data) quando = r.criadoEm;
      return { quando, valor: r.valor > 0 ? Number(r.valor) : null, html: cartaoGasto(r, arqs[r.id] || [], km.get(r.id), false, '', veiculos.get(r.veiculoId)),
        resumo: resumoGasto(r, veiculos.get(r.veiculoId)), comHora: !!(r.criadoEm && App().chaveDia(r.criadoEm) === r.data), tipo: r.tipo, status: r.status }; // v21: tipo e status (calendário)
    });
  }
  /** v19: os gastos dos veículos para o relatório da tela Lançamentos (os mesmos que entram no extrato). */
  async function paraRelatorio() {
    const veiculos = new Map((await Banco.todos('veiculos')).filter(v => !v.excluirPendente).map(v => [v.id, v]));
    const regs = (await Banco.todos('registros'))
      .filter(r => !r.excluirPendente && r.tipo !== 'galeria' && r.meu !== false && veiculos.has(r.veiculoId));
    const arqs = new Set((await Banco.todos('arquivos')).filter(a => !a.remover).map(a => a.lancamentoId));
    return regs.map((r) => {
      const v = veiculos.get(r.veiculoId);
      const [a, m, d] = String(r.data || '').split('-').map(Number);
      const quando = a ? new Date(a, m - 1, d, 12).getTime() : (r.criadoEm || 0);
      const t = TIPOS[r.tipo] || { nome: r.tipo };
      const nome = r.tipo === 'manutencao' ? nomeManutencao(r) : r.tipo === 'outros' && r.descricao ? primeiraLinha(r.descricao) : t.nome;
      const itens = r.tipo === 'abastecimento' && r.litros
        ? [{ nome: r.combustivel ? 'Combustível · ' + r.combustivel : 'Combustível', qtd: Number(r.litros), unidade: 'L', unitario: r.precoLitro != null ? Number(r.precoLitro) : null, valor: r.valor != null ? Number(r.valor) : null }]
        : (Array.isArray(r.itens) ? r.itens : []);
      return {
        id: r.id, quando, data: r.data || App().chaveDia(quando), hora: '', descricao: nome + (v ? ' · ' + v.modelo : ''), estabelecimento: r.local || '',
        categoria: r.tipo === 'abastecimento' ? 'Combustível' : 'Veículo', meio: r.formaPagamento || '', cartao: '', titular: '',
        valor: r.valor > 0 ? Number(r.valor) : null, veiculo: v ? v.modelo + (v.placa ? ' ' + v.placa : '') : '', itens, lat: r.lat, lng: r.lng,
        temArquivo: arqs.has(r.id), noServidor: !!r.versaoBase, status: r.status === 'revisar' ? 'revisar' : r.status === 'aguardando_ia' ? 'aguardando_ia' : 'confirmado'
      };
    });
  }
  function resumoGasto(r, v) {
    const t = TIPOS[r.tipo] || { icone: '•', nome: r.tipo };
    const nome = r.tipo === 'manutencao' ? nomeManutencao(r) : r.tipo === 'outros' && r.descricao ? primeiraLinha(r.descricao) : t.nome;
    return `${t.icone} ${nome}${v ? ' · ' + v.modelo : ''}`;
  }

  /** Cartão "Veículos" da tela inicial (V7): quantos veículos e o último gasto (de qualquer pessoa, sem a Galeria). */
  async function resumoInicio() {
    const vs = await listaVeiculos();
    if (!vs.length) return { qtd: 0, texto: 'Cadastre seus veículos e lance os gastos de cada um' };
    const ids = new Map(vs.map(v => [v.id, v]));
    const ult = (await Banco.todos('registros')).filter(r => !r.excluirPendente && r.tipo !== 'galeria' && ids.has(r.veiculoId))
      .sort((a, b) => compararData(b, a))[0];
    const quem = vs.length === 1 ? vs[0].modelo : App().plural(vs.length, '1 veículo', '# veículos');
    if (!ult) return { qtd: vs.length, texto: quem + ' · nenhum gasto lançado ainda' };
    const t = TIPOS[ult.tipo] || { nome: ult.tipo };
    const nome = ult.tipo === 'manutencao' ? nomeManutencao(ult) : ult.tipo === 'outros' && ult.descricao ? primeiraLinha(ult.descricao) : t.nome;
    return { qtd: vs.length, texto: `${quem} · último gasto: ${nome}${vs.length > 1 ? ' (' + ids.get(ult.veiculoId).modelo + ')' : ''} · ${brl(ult.valor)}` };
  }

  /** Para o pedido de melhoria (V6): qual tipo de gasto (ou menu) a tela dos veículos está mostrando. */
  function tipoNaTela() {
    const tela = App().telaAtual();
    const d = dadosAtuais();
    if (tela === 'v-registro') return (VR && VR.r && VR.r.tipo) || d.tipo || '';
    if (tela === 'v-lista') return d.tipo || '';
    if (tela === 'v-menu') return d.menu || '';
    return '';
  }

  // ------------------------------------------------------------------
  //  Abastecimentos lidos pela IA esperando a revisão (aviso na tela inicial)
  // ------------------------------------------------------------------
  // ------------------------------------------------------------------
  //  v18: manutenção: a IA lê a nota da oficina (foto, PDF ou o XML da nota) e preenche os campos vazios
  // ------------------------------------------------------------------
  function renderNotaOficina() {
    const el = $('vr-oficina-lista');
    if (!el || !VR) return;
    const l = VR.notaOficina || [];
    el.innerHTML = l.map(a => {
      const doc = a.tipo === 'documento';
      const ic = doc ? `<span class="ic${/xml/.test(a.mime) ? ' xml' : ''}">${/xml/.test(a.mime) ? 'XML' : 'PDF'}</span>` : `<img class="ic" src="${App().urlDe(a.blob)}" alt="">`;
      return `<div class="arq">${ic}<div class="tx"><b>${esc(a.nome || (doc ? 'nota.pdf' : 'Foto da nota'))}</b><small>${doc ? (/xml/.test(a.mime) ? 'XML' : 'PDF') : 'Foto'}</small></div>` +
        `<button class="x" type="button" data-tirar-oficina="${esc(a.id)}" aria-label="Tirar">✕</button></div>`;
    }).join('');
    el.classList.toggle('oculto', !l.length);
  }
  async function tirarNotaOficinaFoto() {
    const fotos = [];
    if (!(await App().tirarFotos(fotos, { tituloCamera: 'Nota da oficina', ladoMaximo: 2400, qualidade: 0.85 }))) return;
    lerNotaOficina(fotos.map(f => ({ id: f.id, tipo: 'foto', mime: 'image/jpeg', blob: f.blob, nome: '' })));
  }
  async function escolherNotaOficinaArq(input) {
    const lista = Array.from(input.files || []);
    input.value = '';
    const novos = [];
    for (const f of lista) {
      const t = App().tipoDoArquivo(f);
      if (t.proibido !== undefined) { App().avisoArquivoProibido(t, f); continue; }
      if (f.size > 10 * 1024 * 1024) { toast(`“${f.name}” tem mais de 10 MB. Escolha um arquivo menor.`, 5000); continue; }
      const blob = t.tipo === 'foto' ? await App().reduzirFoto(f) : f;
      novos.push({ id: novoId(), tipo: t.tipo, mime: t.tipo === 'foto' ? (blob.type || t.mime) : t.mime, blob, nome: String(f.name || '').slice(0, 120) });
    }
    lerNotaOficina(novos);
  }
  async function lerNotaOficina(novos) {
    if (!VR || VR.somenteLeitura || !novos.length) return;
    const token = VR.token;
    VR.notaOficina = (VR.notaOficina || []).concat(novos);
    VR.alterado = true;
    renderNotaOficina();
    Rascunho.mudou();
    const res = $('vr-oficina-res');
    if (!navigator.onLine) {
      res.innerHTML = '<div class="caixa-ia laranja">Sem internet agora: a leitura da nota precisa de internet. A nota fica guardada com a manutenção; preencha você mesmo ou tente de novo quando tiver internet.</div>';
      return;
    }
    VR.lendo = true;
    res.innerHTML = '<div class="caixa-ia">⏳ A IA está lendo a nota…</div>';
    try {
      const arquivos = [];
      for (const a of VR.notaOficina) arquivos.push({ mime: a.mime, nome: a.nome || '', base64: await Sync.blobParaBase64(a.blob) });
      const r = await Api.chamar('lerManutencao', { arquivos }, { tempoMs: 120000 });
      if (!VR || VR.token !== token) return;
      preencherDaNotaOficina(r.campos || {});
      const ajuste = r.ajuste ? `<div class="ajuste-auto">🤖 <b>Ajuste automático do app:</b> ${esc(r.ajuste)}</div>` : '';
      res.innerHTML = `<div class="caixa-ia"><b>✓ A IA leu a nota e preencheu os campos vazios.</b> Confira antes de salvar.` +
        (r.aviso ? `<div class="dica">${esc(r.aviso)}</div>` : '') + ajuste + '</div>';
    } catch (e) {
      if (!VR || VR.token !== token) return;
      const msg = e && e.codigo === 'acao_desconhecida' ? 'O servidor ainda está na versão antiga e não lê a nota da oficina. Avise o organizador.'
        : (e && e.message) || 'Não foi possível ler a nota agora.';
      res.innerHTML = `<div class="caixa-ia laranja">${esc(msg)} A nota fica guardada com a manutenção.</div>`;
    } finally {
      if (VR && VR.token === token) VR.lendo = false;
    }
  }
  function preencherDaNotaOficina(c) {
    const vazio = (id) => $(id) && !String($(id).value || '').trim();
    if (c.descricao && vazio('vr-descricao')) { $('vr-descricao').value = c.descricao; crescer($('vr-descricao')); }
    if (c.data && VR.modo === 'novo' && $('vr-data')) definirData($('vr-data'), c.data);
    if (c.hodometro && vazio('vr-km')) { $('vr-km').value = textoKm(c.hodometro); }
    const temItens = lerItensMan().some(i => i.nome);
    if (!temItens && (c.itens || []).length) {
      $('vr-itens').innerHTML = '';
      c.itens.forEach(i => addItemMan(i));
    }
    if (c.valor != null && (vazio('vr-valor') || VR.totalAuto)) {
      $('vr-valor').value = paraMascara(c.valor, 2);
      VR.totalAuto = false;
    }
    atualizarItensMan(false);
    if (c.formaPagamento && $('vr-pagamento') && !$('vr-pagamento').value) $('vr-pagamento').value = c.formaPagamento;
    if (c.oficina && vazio('vr-local')) {
      $('vr-local').value = c.endereco ? `${c.oficina} — ${c.endereco}` : c.oficina;
      VR.localPendente = false;
      Lugares.doNome(c.oficina, 'oficina').then((l) => {
        if (!VR) return;
        const g = l.find(x => !c.endereco || !x.endereco || Lugares.mesmoEndereco(x.endereco, c.endereco)) || null;
        if (g) escolherLugarReg(g); else renderCampoLugar();
      });
    }
    VR.alterado = true;
    Rascunho.mudou();
  }

  /** v18: voltando de "Gerenciar" (Meus lugares) para o formulário que estava aberto: ele continua como estava. */
  function registroAberto() { return !!(VR && VR.token && !VR.somenteLeitura); }
  async function voltarAoRegistro(dados) {
    App().mostrarTela('v-registro', { empilhar: false, dados: dados || {} });
    if (VR.lugar) VR.lugar = await Lugares.porId(VR.lugar.id); // pode ter sido renomeado, juntado ou excluído
    VR.nomeVisto = null;
    await renderLugaresReg();
    renderCampoLugar();
    Rascunho.comecar(rascunhoRegistro());
  }
  async function paraRevisar() {
    const ativos = new Set((await Banco.todos('veiculos')).filter(v => !v.excluirPendente).map(v => v.id));
    // só os que a própria pessoa lançou (o de quem compartilha o veículo é ela que revisa)
    return (await Banco.todos('registros'))
      .filter(r => r.status === 'revisar' && !r.excluirPendente && r.meu !== false && ativos.has(r.veiculoId))
      .sort((a, b) => (a.alteradoEm || 0) - (b.alteradoEm || 0));
  }

  // ------------------------------------------------------------------
  //  Botões das telas (os elementos já estão no index.html)
  // ------------------------------------------------------------------
  function ligar() {
    $('vf-montadoras').innerHTML = MONTADORAS.map(m => `<option value="${m}"></option>`).join('');
    $('vf-cores').innerHTML = CORES.map(c => `<option value="${c}"></option>`).join('');
    ['vc-voltar', 'vf-voltar', 'vx-voltar', 'vm-voltar', 'vl-voltar', 'vr-voltar', 'vs-voltar'].forEach((id) => { $(id).onclick = () => App().voltar(); });
    $('vc-adicionar').onclick = () => ir('veiculo-form', {});
    $('vc-lista').addEventListener('click', (e) => {
      const b = e.target.closest('[data-acao]');
      if (b) {
        if (b.dataset.acao === 'abrir-meu') ir('veiculo', { veiculoId: b.dataset.id });
        if (b.dataset.acao === 'recusar') recusarPendente(b.dataset.id);
        return;
      }
      const c = e.target.closest('[data-veiculo]');
      if (c) ir('veiculo', { veiculoId: c.dataset.veiculo });
    });
    $('vx-config').onclick = () => configDoVeiculo();
    $('vx-info').onclick = () => infoDoVeiculo();
    $('vf-obs').addEventListener('input', contarLetrasObs);
    $('vx-mais').onclick = () => menuDoVeiculo();
    const abrirCartao = async (e) => {
      const consumo = e.target.closest('[data-consumo]'); // V11
      if (consumo) {
        const veiculoId = dadosAtuais().veiculoId;
        if (e.target.closest('[data-fechar-consumo]')) {
          const fechados = await Banco.lerConfig('consumoFechado', {});
          fechados[veiculoId] = consumo.dataset.consumo;
          await Banco.gravarConfig('consumoFechado', fechados);
          consumo.remove();
        } else {
          Relatorio.limpar();
          ir('v-desempenho', { veiculoId });
        }
        return;
      }
      const aviso = e.target.closest('[data-aviso]');
      if (aviso) { explicarAviso(aviso.dataset.aviso, aviso.dataset.id); return; } // o ⚠️ explica, não abre o gasto
      const fv = e.target.closest('[data-fotos-veiculo]'); // v17
      if (fv) { App().abrirVer({ tipo: 'fotosVeiculo', id: fv.dataset.fotosVeiculo }); return; }
      const c = e.target.closest('[data-registro]');
      if (c) abrirRegistro(c.dataset.registro);
    };
    $('vx-totais').addEventListener('click', aoTocarFiltroVeiculo); // V16
    $('vx-lista').addEventListener('click', (e) => { if (!aoTocarFiltroVeiculo(e)) abrirCartao(e); });
    $('vl-lista').addEventListener('click', abrirCartao);
    $('vm-opcoes').addEventListener('click', (e) => {
      const b = e.target.closest('[data-tipo], [data-menu]');
      if (!b) return;
      const d = dadosAtuais();
      if (b.dataset.menu) ir('v-menu', { veiculoId: d.veiculoId, menu: b.dataset.menu });
      else ir('v-lista', { veiculoId: d.veiculoId, tipo: b.dataset.tipo });
    });
    $('vl-adicionar').onclick = () => {
      const d = dadosAtuais();
      ir('v-registro', { veiculoId: d.veiculoId, tipo: d.tipo });
    };
    $('vf-salvar').onclick = salvarVeiculo;
    // V10: fotos do veículo (tirar foto ou da galeria)
    $('vf-camera').onclick = async () => { if (await App().tirarFotos(VF.fotosNovas, OPCOES_FOTO_VEICULO)) { VF.alterado = true; renderFotosVeiculo(); } };
    $('vf-galeria').onchange = async (e) => { if (await App().adicionarFotos(e.target, VF.fotosNovas, OPCOES_FOTO_VEICULO)) { VF.alterado = true; renderFotosVeiculo(); } };
    $('vf-fotos').addEventListener('click', (e) => {
      const chave = App().toqueNaMiniatura(e, 'vf-fotos');
      if (!chave) return;
      const [tipo, id] = chave.split(/:(.+)/);
      if (tipo === 'e') VF.removerIds.push(id); else VF.fotosNovas = VF.fotosNovas.filter(f => f.id !== id);
      VF.alterado = true;
      renderFotosVeiculo();
    });
    $('vf-excluir').onclick = excluirVeiculo;
    $('vf-tipo').addEventListener('click', (e) => { // V15
      const b = e.target.closest('[data-tipo]');
      if (!b || b.dataset.tipo === VF.tipo) return;
      marcarTipo(b.dataset.tipo);
      VF.alterado = true;
    });
    $('tela-veiculo-form').addEventListener('input', (e) => {
      VF.alterado = true;
      $('vf-erro').textContent = '';
      if (['vf-montadora', 'vf-modelo', 'vf-ano'].includes(e.target.id)) agendarBuscaTanque(); // V12
    });
    // V12: capacidade do tanque
    $('vf-buscar-tanque').onclick = () => buscarTanque(true);
    $('vf-tanque-res').addEventListener('click', (e) => {
      if (e.target.closest('#vf-usar-tanque') && VF.tanqueBusca.res) {
        const l = VF.tanqueBusca.res.litros;
        $('vf-tanque').value = fmtNum(l, l % 1 ? 1 : 0);
        VF.alterado = true;
        $('vf-tanque-res').innerHTML = '';
        toast(`Capacidade do tanque: ${fmtNum(l, l % 1 ? 1 : 0)} L. Toque em Salvar.`);
      } else if (e.target.closest('#vf-nao-tanque')) {
        $('vf-tanque-res').innerHTML = '';
        $('vf-tanque').focus();
      }
    });
    $('vf-tanque').addEventListener('input', (e) => { e.target.value = e.target.value.replace(/[^\d,]/g, '').slice(0, 6); }); // v24: o "." já virou vírgula (data-num)
    const placa = $('vf-placa');
    placa.addEventListener('input', () => {
      const v = placa.value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 8);
      if (v !== placa.value) { placa.value = v; fimDoCampo(placa); }
    });
    placa.addEventListener('blur', () => { const n = normalizarPlaca(placa.value); if (n) placa.value = n; });
    const ano = $('vf-ano');
    ano.addEventListener('input', () => { const v = ano.value.replace(/\D/g, '').slice(0, 4); if (v !== ano.value) ano.value = v; });
    $('vr-conteudo').addEventListener('input', aoEditarRegistro);
    $('vr-conteudo').addEventListener('change', aoEditarRegistro);
    $('vr-conteudo').addEventListener('click', aoClicarRegistro);
    $('vr-conteudo').addEventListener('focusout', aoSairDoCampo);
    // v17: cada mudança nos formulários é guardada sozinha (rascunho.js)
    ['tela-v-registro', 'tela-veiculo-form'].forEach((t) => {
      ['input', 'change', 'click', 'focusout'].forEach(ev => $(t).addEventListener(ev, () => Rascunho.mudou(), true));
    });
    // compartilhar (V5)
    $('vs-compartilhar').onclick = () => compartilhar();
    ['vs-nome', 'vs-email'].forEach((id) => {
      $(id).addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); if (id === 'vs-nome') $('vs-email').focus(); else compartilhar(); } });
      $(id).addEventListener('input', () => { $('vs-erro').textContent = ''; });
    });
    $('vs-pessoas').addEventListener('click', (e) => {
      const b = e.target.closest('[data-remover-comp]');
      if (b) removerCompartilhamento(b.dataset.removerComp);
    });
  }
  ligar();

  return {
    ehTela, mostrar, podeSair, aoSincronizar, paraRevisar, registroAberto, voltarAoRegistro, // v18
    abrirLista, paraInicio, paraRelatorio, resumoInicio, tipoNaTela, explicarAviso, ir,
    confirmarConferencia, desfazerConferencia, // v21
    // usados pelo relatório (relatorio.js, V7)
    _util: {
      veiculoAtivo, gastosDo, abrirCalendario, definirData,
      mascaraData, lerDataDigitada, // V16: datas digitadas na folha de filtro
      // V9 (grupos): valor digitado como numa calculadora
      caixaRegistradora, daMascara, paraMascara,
      // V8 (planilha): o veículo é compartilhado (soma os gastos de todos)?
      compartilhado: async (v, regs) => !ehMeu(v) || (await compartilhamentosDe(v.id)).length > 0 || regs.some(r => r.meu === false)
    },
    abrirRegistro: (id) => abrirRegistro(id),
    paraSegurar, // V13
    marcarLocalDoRegistro, // V12
    htmlVer, // V10: tela de ver (app.js)
    htmlFotosVeiculo, // v17: fotos tiradas no cadastro (Galeria)
    restaurarRascunho, // v17: continuar o que não foi salvo
    // usados nos testes
    _textoMascara: textoMascara, _normalizarPlaca: normalizarPlaca, _analisarKm: analisarKm,
    _difValores: difValores, _lerDataDigitada: lerDataDigitada, _normalizarCor: normalizarCor
  };
})();
