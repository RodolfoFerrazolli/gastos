// =====================================================================
//  APLICATIVO — telas e interações
// =====================================================================
// VX1: logo depois de publicar uma versão, por alguns minutos a internet pode entregar um arquivo novo junto com um antigo (a página de antes
// não chama o base.js, que é novo). Só acontece com quem abre pela primeira vez, sem o app instalado. Em vez de a tela ficar parada, busca tudo de novo e abre outra vez, sozinho.
if (typeof Base === 'undefined') {
  const cx = document.createElement('div');
  cx.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#1d3a5c;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:24px;text-align:center;font:18px/1.4 system-ui,sans-serif';
  cx.innerHTML = '<b style="font-size:22px">🔄 Atualizando o app</b><span>A versão nova está chegando. Pode levar alguns minutos.<br>Deixe aberto: ele abre sozinho.</span>';
  document.body.appendChild(cx);
  let n = 0; try { n = Number(sessionStorage.getItem('de_novo')) || 0; sessionStorage.setItem('de_novo', String(n + 1)); } catch (e) { n = 1; }
  setTimeout(() => Promise.all(['./', './base.js', './banco.js', './api.js', './app.js'].map(u => fetch(u, { cache: 'reload' }))).catch(() => { /* sem internet: tenta de novo */ }).then(() => location.reload()), n ? 15000 : 1500);
  throw new Error('a página é de uma versão e os arquivos são de outra');
}
// v24/v15: campos de valor e quantidade só aceitam números e uma vírgula ("." vira vírgula).
// Vale para todo <input data-num="N"> (N = casas depois da vírgula; 0 = só números).
(function () {
  function limpar(txt, casas, colado, podeNeg) {
    let s = String(txt == null ? '' : txt);
    const neg = podeNeg && /^\s*-/.test(s);
    if (colado) {
      s = s.replace(/[R$\s]/g, '');
      if (s.includes(',')) s = s.replace(/\./g, '');
      else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); // "1.500" colado = mil e quinhentos
    }
    s = s.replace(/\./g, ',').replace(/[^\d,]/g, '');
    if (casas <= 0) s = s.replace(/,/g, '');
    const i = s.indexOf(',');
    if (i >= 0) s = s.slice(0, i + 1) + s.slice(i + 1).replace(/,/g, '').slice(0, casas);
    return (neg ? '-' : '') + s;
  }
  function aplicar(el, colado) {
    const casas = Number(el.dataset.num || 0);
    const antes = el.value;
    // v27: o "–" num item do lançamento vira (ou desvira) desconto: o campo fica só com os números e avisa a linha
    const sinal = !!el.dataset.sinal && /[-\u2010-\u2015\u2212]/.test(antes);
    const podeNeg = !el.dataset.sinal && /^\s*-/.test(el.dataset.numAntes || ''); // um valor negativo que já existia (ex.: desconto) não perde o sinal
    const novo = limpar(antes, casas, colado, podeNeg);
    if (novo !== antes) {
      let pos = el.selectionStart == null ? antes.length : el.selectionStart;
      const vale = limpar(antes.slice(0, pos), casas, colado, podeNeg).length; // o cursor fica depois do mesmo número
      el.value = novo;
      try { pos = Math.min(vale, novo.length); el.setSelectionRange(pos, pos); } catch (e) { /* alguns tipos de campo */ }
    }
    el.dataset.numAntes = el.value;
    if (sinal) el.dispatchEvent(new CustomEvent('sinal', { detail: { colado: !!colado } }));
  }
  document.addEventListener('focusin', (e) => { const el = e.target; if (el && el.matches && el.matches('input[data-num]')) el.dataset.numAntes = el.value; }, true);
  document.addEventListener('beforeinput', (e) => {
    const el = e.target;
    if (!el || !el.matches || !el.matches('input[data-num]')) return;
    if (e.inputType === 'insertFromPaste' || e.inputType === 'insertFromDrop') el.dataset.numColado = '1';
  }, true);
  document.addEventListener('input', (e) => {
    const el = e.target;
    if (!el || !el.matches || !el.matches('input[data-num]')) return;
    const colado = el.dataset.numColado === '1' || e.inputType === 'insertFromPaste';
    delete el.dataset.numColado;
    aplicar(el, colado);
  }, true);
  window.SoNumeros = { limpar };
})();

(() => {
  const CATEGORIAS_PADRAO = ['Alimentação', 'Transporte', 'Hospedagem', 'Combustível', 'Passeios', 'Compras', 'Outros'];
  const MEIOS_PADRAO = ['Dinheiro', 'PIX', 'Débito', 'Crédito'];
  const NOMES_CONEXAO = { wifi: 'Wi-Fi', celular: 'dados móveis', offline: 'sem internet', desconhecida: 'conexão não identificada' };

  const $ = (id) => document.getElementById(id);

  /** v19: áudio gravado sem a duração (webm do Chrome): o navegador descobre a duração e volta ao começo. */
  function consertarDuracao(el) {
    if (!el || el.dataset.dur) return;
    el.dataset.dur = '1';
    el.preload = 'metadata';
    const arrumar = () => {
      if (el.duration !== Infinity && !isNaN(el.duration)) return;
      const tocava = !el.paused;
      const volta = () => { el.removeEventListener('timeupdate', volta); el.currentTime = 0; if (tocava) el.play().catch(() => {}); };
      el.addEventListener('timeupdate', volta);
      try { el.currentTime = 1e101; } catch (e) { el.removeEventListener('timeupdate', volta); }
    };
    if (el.readyState >= 1) arrumar(); else el.addEventListener('loadedmetadata', arrumar, { once: true });
  }
  // qualquer <audio> que aparecer na tela passa pelo conserto
  new MutationObserver((ms) => ms.forEach(m => m.addedNodes.forEach(n => {
    if (n.nodeType !== 1) return;
    if (n.tagName === 'AUDIO') consertarDuracao(n);
    else n.querySelectorAll && n.querySelectorAll('audio').forEach(consertarDuracao);
  }))).observe(document.documentElement, { childList: true, subtree: true });
  if (Base.teste) document.querySelector('meta[name="theme-color"]').content = '#46286b'; // VX2.3: a barra de cima do celular fica da cor do app
  $('bv-sobre-link').href = new URL('../', Base.raiz).href; // (o app também pode estar rodando direto da pasta da versão)
  if (Base.antiga) $('bv-sobre-link').remove(); // v28: a página "Sobre" só existe no endereço novo
  let telaAtual = null;
  let dadosTela = null; // dados da tela atual (ex.: qual veículo está aberto), guardados também no histórico
  let urlsTemporarias = [];
  let versaoPronta = null; // VX2: { v, nome, volta, teste }: a versão já baixada, esperando a pessoa tocar em "Atualizar"
  const MINHA_VERSAO = VERSAO_DO_APP.toLowerCase(); // VX2: o nome da pasta desta versão no site
  const podeTrocarVersao = !Base.naPasta && !!navigator.serviceWorker && !!window.caches;
  let versaoVistaEm = 0, conferindoVersao = null;
  let agendado = null;
  let aparelhoNovo = null; // identificador criado no primeiro acesso, antes de existir perfil
  let prefCameraSistema = false; // configurações: usar a câmera do próprio celular em vez da câmera do app
  let removido = false; // "Remover app" foi usado: não grava nem sincroniza mais nada
  let pedidosSenha = []; // organizador: pedidos de senha nova em aberto
  let ultimaBuscaPedidos = 0;

  // Histórico das versões (o mais novo primeiro). Aparece em Configurações > "O que há de novo"
  // e abre sozinho uma vez depois de cada atualização.
  const NOVIDADES = [
    ...(Base.antiga ? [] : [{ versao: '28', titulo: 'Versão 28', itens: [
      '🏠 <b>App novo:</b> é o mesmo app, em um endereço novo. As telas são as mesmas, e tudo o que você já tinha lançado está aqui.',
      '⚡ <b>Bem mais rápido:</b> as fotos sobem até três ao mesmo tempo, a nota começa a ser lida assim que a última chega, e o que for lançado em outro celular aparece em até 1 minuto (antes, 5).',
      '📧 <b>Entrar com o e-mail:</b> para entrar na conta (e em “Esqueci minha senha”) agora é o <b>e-mail</b> e a senha. Se a sua conta ainda não tem e-mail, o nome e sobrenome continuam valendo.',
      '✅ <b>Permissões de uma vez:</b> na primeira vez, o app pede juntos a câmera, o microfone e a localização. Se alguma ficar de fora, ele explica na hora de usar e mostra o botão para permitir.',
      '🎉 <b>Pedidos resolvidos:</b> quem mandou mais de um pedido pelo 🐞 vê todos numa tela só (é só passar para o lado). E o que você já viu não aparece de novo, nem em outro celular.',
      '🚀 <b>Atualizações:</b> a versão nova é baixada em silêncio e troca na hora.',
      '🌐 <b>Só pelo Chrome:</b> no Android, em outro navegador aparece só o caminho para o Chrome (por ele o app instala direito).'
    ] }]),
    { titulo: 'Versão 27', itens: [
      '🕘 <b>Histórico com botões:</b> alterou errado? Toque em <b>↩ Voltar como estava antes</b>. Lançou errado? <b>🗑️ Excluir</b>. Excluiu sem querer? <b>↩ Restaurar</b>. O app sempre pergunta antes, e o que você fizer também fica anotado. O modelo do celular não aparece mais.',
      '📍 <b>Localização sozinha:</b> digitou o Estabelecimento, o app procura onde ele fica (nas suas localizações, nas lojas online e na internet) e mostra um <b>✓</b> verde quando acha. Escolheu à mão? Aí fica a que você escolheu.',
      '🏷️ <b>Descontos:</b> o desconto geral da nota vira um item “Desconto”; o desconto de um produto já vem descontado no preço dele. Lançando à mão, tecle <b>–</b> na quantidade, no preço ou no valor do item e ele vira desconto; tecle <b>–</b> de novo e volta ao normal.',
      '🔑 <b>Trocar senha:</b> dá para <b>desconectar os outros celulares</b> na hora (se você perdeu ou vendeu um). Senha nova precisa de 6 letras ou números; a sua de hoje continua valendo.',
      '✏️ <b>Nada se perde ao editar:</b> se a IA terminar de ler a nota, ou outro celular mudar o lançamento, enquanto ele está aberto, o app junta tudo. O que você digitou sempre vale.',
      '⚠️ Se o servidor não aceitar alguma coisa, a tela inicial mostra o que foi e o motivo.',
      '⚡ O app usa bem menos internet para sincronizar e, num celular novo, os seus lançamentos chegam bem mais rápido.'
    ] },
    { titulo: 'Versão 26', itens: [
      '🎬 <b>Como usar o app:</b> um vídeo curto (menos de 3 minutos) que mostra como lançar por voz, foto, arquivo e texto. Fica em Configurações, logo abaixo deste botão. Baixa uma vez (6 MB) e depois abre até sem internet.',
      '🕘 <b>Histórico:</b> em Configurações. Mostra tudo o que foi feito na sua conta, em ordem: o que você lançou, o que a IA leu, o que foi alterado (antes → depois), o que foi excluído, os veículos, as localizações e as configurações. Lançamento excluído sem querer? Toque em <b>↩ Restaurar</b>. Alterou errado? Toque na alteração e em <b>↩ Voltar como estava antes</b>. Cada lançamento também mostra o histórico dele.',
      '🎤 <b>Data falada no áudio:</b> se você falar a data (“no dia 10/12”, “ontem”, “sexta passada”), o lançamento fica com essa data e sempre fica para <b>revisar</b>, para você conferir.',
      '📍 <b>Marcar no mapa</b> (editar localização): o mapa pequeno não fica mais por cima do mapa grande.'
    ] },
    { titulo: 'Versão 25', itens: [
      '📷 <b>Configurações da câmera:</b> em Configurações › Câmera. Lá ficam o “Usar a câmera do próprio celular” e as <b>lentes</b>: toque em <b>🔍 Identificar as lentes</b> uma vez, confira pela imagem e salve. Depois a câmera abre na hora, já com as lentes (0,6 · 1× · 3×…).',
      '📅 <b>Calendário:</b> o valor de cada dia aparece com o <b>R$</b> (R$87, R$2,4 mil, R$1 mi). Quando não cabe, a letra diminui só naquele dia.',
      '➕ O <b>+</b> da tela Lançamentos lança <b>no dia escolhido no calendário</b> (o “Lançar neste dia” saiu). Por foto, voz ou arquivo, vale a data da nota ou a que você falar; sem data, fica o dia escolhido.',
      '👥 <b>Grupos</b> saiu da tela inicial. Se você usa, marque em Configurações › Tela inicial.',
      '🚪 Qualquer pessoa do grupo pode <b>sair</b> quando quiser. As despesas e os pagamentos dela continuam no grupo (marcados “saiu”), e quem criou o grupo é avisado.',
      '📡 <b>Radar de Preços:</b> cada item mostra só o <b>menor</b> e o <b>maior</b> preço, com a loja. Entram só as notas de mercado (sem restaurante e sem itens como “self service”, taxa ou frete). E dá para tocar num item e escolher <b>🚫 Não mostrar no Radar</b> (no fim da lista ficam os “Itens escondidos”).'
    ] },
    { titulo: 'Versão 24', itens: [
      '📷 <b>Câmera com lentes:</b> no lugar do botão de trocar a câmera, agora tem os botões das lentes de trás do seu celular (ex.: <b>0,6 · 1× · 3×</b>). A câmera abre sempre no 1×, e o zoom com dois dedos aparece no botão (ex.: 1,8×). As lentes encontradas ficam em Configurações › Câmera.',
      '🔢 Nos campos de <b>valor e quantidade</b> só entram números e a vírgula. O ponto vira vírgula, e letras não fazem nada.',
      '🌐 <b>Lojas online:</b> Mercado Livre, Amazon, Shopee e outras ficam <b>sem endereço</b> (antes pegavam o endereço de onde você lançou) e nunca aparecem como “Você está aqui”. Dá para <b>cadastrar como loja online</b> e ter a mesma loja física e online (ex.: duas Casas Bahia).',
      '🔄 Quando a nota é lida, o <b>“Aguardando leitura”</b> muda sozinho na tela que estiver aberta.',
      '📍 O lançamento mostra o <b>nome da localização</b> cadastrada (com a rua embaixo).'
    ] },
    { titulo: 'Versão 23', itens: [
      '📷 <b>Lançar por foto</b> abre <b>direto na câmera</b>. Para escolher uma foto já tirada, toque em <b>🖼️ Galeria</b>, ao lado do botão de tirar a foto.',
      '✂️ No recorte, o botão novo <b>📷 Usar e tirar outra</b> guarda a foto do jeito que você recortou e já abre a câmera para a próxima (nota comprida, nota + comprovante...).',
      '⛽ <b>Abastecimento:</b> a IA lê as fotos <b>em segundo plano</b>. Não precisa mais esperar: tire a da nota, a da bomba e a do painel em seguida, grave áudio ou salve. Cada foto mostra ✓ lida, ⏳ lendo, ⏳ na fila ou ☁️ aguarda. Sem internet, ela lê quando o Wi-Fi voltar.',
      '🧾 <b>O app aprende o estabelecimento pela nota.</b> Trocou o nome que veio na nota (ex.: "Ivanildo Ismael de Almeida" por "Feirinha da Lua") 2 vezes? Da 3ª em diante ele já vem certo, com ✨ e o nome original embaixo ("Na nota: …"). A categoria também.',
      '👤 Em <b>Minhas localizações</b>, cada lugar mostra <b>Quem vende aqui</b>: os vendedores reconhecidos pelas notas (nome, CPF/CNPJ ou endereço). O ✕ esquece. O seu CPF da Nota Fiscal Paulista nunca conta.'
    ] },
    { titulo: 'Versão 22', itens: [
      '🔧 <b>Revisão geral:</b> o app foi testado em celulares lentos, telas pequenas e grandes, com a <b>letra grande</b> do Android, tablet e computador. O que estava apertado ou cortado foi arrumado.',
      '📅 <b>Calendário:</b> o número do dia não fica mais em cima do valor, e valores de 10 mil para cima aparecem como "12 mil".',
      '📱 Com a letra grande ou tela pequena, os valores (Hoje, Total lançado, totais do calendário, dos grupos e do período) não quebram mais no meio: quando não cabem lado a lado, ficam um embaixo do outro, sem a tela andar para o lado.',
      '👆 Botões pequenos ficaram mais fáceis de tocar: Revisar e Ano do calendário, estrelas das localizações, ✕ das fotos, atalhos de período e os grupos do relatório.',
      '📝 Um texto comprido sem espaço (um link na observação, por exemplo) não alarga mais a tela do lançamento. E o texto embaixo do título de cada tela agora usa até 2 linhas (antes era cortado com "…" logo na primeira).',
      '🔙 Depois de sair da conta e entrar de novo, o "voltar" leva para a tela inicial (antes podia voltar para as Configurações).'
    ] },
    { titulo: 'Versão 21', itens: [
      '📅 <b>Calendário com tudo:</b> os gastos dos veículos e dos grupos também aparecem no calendário (os mesmos da Lista), com ou sem filtro. O abastecimento ganha o ⛽ no dia.',
      '👆 Tocar num dia do calendário só troca o dia: a tela não rola mais sozinha.',
      '📆 Entrando em Lançamentos, o calendário abre sempre em <b>hoje</b>. Voltando de um lançamento, continua no mesmo dia e na mesma parte da tela.',
      '📍 <b>Localização no lançamento:</b> campo novo depois do Estabelecimento (também ao revisar e editar). Tocar abre "Qual localização?", com <b>Cadastrar nova localização</b> e <b>Gerenciar localizações</b>, igual ao posto nos Veículos.',
      '📍 Configurações › <b>Minhas localizações</b> (antes "Meus lugares").',
      '⛽ <b>Conferência da bomba:</b> nos avisos "Litros demais para o km rodado" e "Não cabe no tanque", o botão <b>✓ Está certo, confirmar</b>: o ⚠️ vira ✓ verde e o 🔍 Conferir sai da lista.'
    ] },
    { titulo: 'Versão 20', itens: [
      '📅 <b>Calendário:</b> na tela Lançamentos, o botão <b>Lista | Calendário</b>. Cada dia mostra o total gasto (azul mais forte = dia mais caro). Troque de mês pelas setas ou arrastando para o lado; o <b>📆 Ano</b> mostra os 12 meses. O app lembra a sua escolha.',
      '👆 Toque num dia para ver os lançamentos dele. Num dia que passou, o <b>＋ Lançar neste dia</b> já abre com a data certa (sem pegar a localização).',
      '📌 <b>Contas fixas</b> (Configurações): aluguel, internet… aparecem no calendário no dia certo, tracejadas, até você lançar com um toque ("✓ Já paguei").',
      '🔎 A <b>busca</b> agora fica dentro do <b>Filtrar</b> (sobra mais espaço na tela). Enquanto houver uma busca, ela aparece em cima, com o ✕ para limpar.',
      '📱 O app funciona com o celular <b>deitado</b>: a lista em duas colunas e o calendário ao lado dos lançamentos do dia. (Se o app instalado ainda não girar, espere um pouco: o Chrome atualiza isso sozinho.)'
    ] },
    { titulo: 'Versão 19', itens: [
      '📊 <b>Relatório dos lançamentos:</b> no + da tela Lançamentos, "Relatório (Excel ou PDF)". <b>Completo</b> (você só escolhe o período) ou <b>Personalizado</b> (escolhe o que mostrar, os filtros e as partes). Sai em Excel, LibreOffice, link do Google Planilhas ou PDF.',
      '👥 <b>Relatório da viagem em grupo:</b> na tela do relatório do grupo, o botão "Exportar o relatório da viagem".',
      '🧾 <b>Várias fotos:</b> a IA lê <b>todas</b> as fotos. Mais de uma nota vira um lançamento só: os itens ficam separados por nota e o total é a soma.',
      '🎤 <b>Vários áudios:</b> no lançamento por voz, "➕ Gravar mais" para completar o que faltou, e a 🗑️ apaga um áudio. A IA ouve todos e olha as fotos.',
      '🔎 <b>Busca:</b> na tela Lançamentos, procure pelo lugar, pela descrição ou por um item da nota. Mostra onde achou, quantos e a soma.',
      '⚠️ <b>Lançamento repetido:</b> mesmo valor, no mesmo lugar, em até 30 minutos: o app avisa antes de salvar (dá para salvar mesmo assim). No grupo também.',
      '🧹 <b>Limpar dados:</b> mostra o espaço usado (fotos, áudios e arquivos) e deixa escolher o que apagar.',
      '🔗 O "Juntar" do lugar só aparece quando existe outro lugar do mesmo tipo.',
      '▶️ O tocador do áudio mostra o tempo certo (antes a barrinha ia direto para o fim).',
      '🤝 Duas pessoas mexendo no mesmo gasto ao mesmo tempo: o app junta as mudanças das duas.'
    ] },
    { titulo: 'Versão 18', itens: [
      '📄 <b>Lançar por arquivo:</b> no + da tela Lançamentos, escolha a nota, o recibo ou o comprovante em <b>PDF</b>, <b>foto</b> ou o <b>XML da nota fiscal</b>. A IA lê e preenche. Mais de um arquivo vira um lançamento só. (Fatura de cartão e extrato não valem.)',
      '🍽️ <b>Taxa do garçom:</b> quando o total pago passa da soma dos itens em até 10%, o app inclui o item "10% taxa do garçom" e avisa que foi ele (🤖), não você. "O total foi mudado por você" só aparece quando você mexe no total.',
      '⛽ <b>Itens com litros e quilos:</b> a unidade (L, kg) fica dentro da caixa da quantidade e as três caixas cabem na linha. Nota de combustível com só os litros: o app completa o preço do litro pelo total.',
      '📍 <b>Lugares:</b> "⚙️ Gerenciar" na hora de escolher o posto, a oficina ou o estabelecimento. Dá para mudar, <b>juntar</b> (quando o mesmo lugar aparece duas vezes) e <b>excluir</b>. Mesmo nome e mesmo endereço não deixa cadastrar de novo.',
      '🔧 <b>Nota da oficina:</b> na manutenção do veículo, tire a foto ou escolha o arquivo da nota: a IA preenche os serviços, as peças e o total.',
      '📋 <b>Para revisar:</b> com mais de um lançamento para revisar, aparece a lista com todos. Depois de confirmar um, você volta para a lista.',
      '📷 <b>Câmera:</b> a foto sai igual ao que aparece na tela, na hora do toque (sem esperar). Se a mão tremer, o app usa a imagem mais nítida daquele instante.',
      '📶 <b>Dados móveis:</b> em Configurações, a opção "Usar os dados móveis também": marcada, o app envia sozinho também fora do Wi-Fi.',
      '📅 A data e a hora aparecem como 06/12/2026 12:38.'
    ] },
    { titulo: 'Versão 17', itens: [
      '📝 <b>Nada se perde:</b> o que você está preenchendo (lançamento por voz, por foto ou por texto, gastos do veículo e o cadastro do veículo) vai sendo guardado sozinho. Se o app fechar antes do Salvar, a tela inicial mostra o que ficou, com <b>Continuar</b> ou <b>Descartar</b>.',
      '💾 <b>Salvo de verdade:</b> ao tocar em Salvar, o lançamento e as fotos são gravados juntos no celular, de uma vez só.',
      '📶 <b>Envio em segundo plano:</b> o app envia tudo sozinho quando o celular está no Wi-Fi (no iPhone, que não diz se é Wi-Fi, com qualquer internet). As setas lá em cima ficam sempre brancas e só giram enquanto envia; a etiqueta "Na fila" saiu. Para enviar na hora pelos dados móveis, toque nas setas.',
      '🚪 <b>Sair da conta e Remover o app:</b> antes, o app envia o que falta (no Wi-Fi ou nos dados móveis). Sem internet nenhuma, ele pede para ligar e não apaga nada. Se outra pessoa entrar neste celular, o que você não enviou fica guardado e volta quando você entrar de novo.',
      '📲 <b>Instalar o app:</b> a primeira tela mostra o passo a passo do seu celular (Chrome, outro navegador, Instagram/Facebook ou iPhone). Quem usa pelo navegador vê na tela inicial o lembrete <b>Instale o app</b> (dá para deixar para depois).',
      '📷 <b>Galeria do veículo:</b> as fotos tiradas no cadastro do veículo aparecem no começo da Galeria. Para colocar ou tirar fotos, toque no lápis ✏️.',
      '👥 <b>Grupos:</b> a tela inicial, a tela Lançamentos e a lista de grupos mostram <b>a receber</b> e <b>você deve</b> separados, iguais aos de dentro do grupo.',
      '⚡ <b>Mais rápido:</b> o extrato da tela Lançamentos aparece aos poucos (o resto ao rolar) e as fotos carregam só quando aparecem. Em Configurações › Informações, veja a <b>Velocidade deste celular</b>.',
      '🐞 <b>Correções:</b> "1.500" digitado vira mil e quinhentos (antes virava R$ 1,50); tocar duas vezes em Salvar não salva duas vezes; quando o servidor do Google está ocupado, a mensagem diz isso (em vez de "sem conexão").'
    ] },
    { titulo: 'Versão 16', itens: [
      '🔎 <b>Filtrar:</b> em Lançamentos, um botão só, <b>Filtrar</b>, com <b>📅 Personalizado</b> (você digita De e Até). Em <b>Mostrar</b> dá para marcar mais de um (ex.: Lançamentos e Veículos).',
      '🚗 <b>Filtrar dentro do veículo:</b> só abastecimentos, só manutenções ou só despesas (ou mais de um), por 1, 2, 3 ou 12 meses ou Personalizado. O total passa a ser só do que está filtrado.',
      '⛽ <b>Galão no abastecimento:</b> ao lado do "Teve desconto?", um galão mostra quanto do tanque você abasteceu (de 0 a 100%). Aparece quando o veículo tem a capacidade do tanque cadastrada.',
      '🛞 <b>Cada pneu com o seu:</b> ao trocar pneus, escreva a marca, o modelo e a medida de cada um (moto: dianteiro e traseiro). O botão <b>copiar</b> no fim da caixa copia o texto para colar em outra.',
      '👥 <b>Grupo mais simples:</b> abas Despesas, Acertar e Pessoas, cada uma com uma explicação curtinha. No <b>Acertar</b>, toque numa despesa e marque quem já pagou a parte dele. No alto, <b>Você tem a receber</b> e <b>Você deve</b> aparecem separados.',
      '📡 <b>Radar de Preços:</b> o filtro que você escolher fica guardado, mesmo fechando o app.',
      '🔧 <b>Capacidade do tanque:</b> a busca ficou mais esperta. Se a pesquisa na internet não funcionar, a IA dá uma estimativa (avisando para conferir) e mostra o motivo.',
      '📍 <b>Mapa:</b> as coordenadas aparecem na hora e o endereço vem logo depois (com um segundo jeito de buscar). Em alguns celulares o endereço ficava parado em "…".'
    ] },
    { titulo: 'Versão 15', itens: [
      '📡 <b>Radar de Preços</b> (na tela inicial): onde você pagou <b>menos</b> em cada item das notas, com o maior, a média, o último e todas as compras. Na aba <b>⛽ Combustível</b>, o preço do litro e os seus postos do mais barato para o mais caro. O botão <b>📅</b> escolhe o período.',
      '🔗 <b>Mesmo produto, nomes diferentes:</b> no Radar, o app mostra os itens que parecem o mesmo produto. Toque em <b>Juntar</b> ou <b>São diferentes</b>. No item também dá para juntar com outro, mudar o nome ou separar.',
      '🔎 <b>Filtro no extrato:</b> em Lançamentos, na frente de Extrato, escolha o período (30, 60, 90 dias ou todos) e o que mostrar (lançamentos, veículos ou grupos). Com filtro, os totais viram <b>(filtrado)</b>.',
      '🏍️ <b>Carro ou moto:</b> no cadastro do veículo, escolha o tipo. Na moto, os pneus são 2 (dianteiro e traseiro), sem estepe. Os veículos que já existem ficam como carro: na sua moto, é só editar e tocar em Moto.',
      '👥 <b>Grupos: cada um paga direto para quem pagou a despesa.</b> No Acertar, cada Pix mostra <b>de onde vem</b>. Em Saldos, <b>toque numa pessoa</b> para ver para quem ela paga, o que recebe e por quê. Os Pix já marcados continuam valendo.'
    ] },
    { titulo: 'Versão 14', itens: [
      '⛽ <b>Posto no fim do abastecimento:</b> agora ele fica logo antes do Salvar. Se o GPS reconhecer um posto seu, ele já vem escolhido; se não, aparece a coordenada. <b>Toque no Posto</b> para escolher entre os seus postos ou <b>✏️ Cadastrar novo posto</b> (com GPS, com o mapa ou sem localização).',
      '🔧 <b>Manutenção:</b> a <b>Oficina</b> funciona do mesmo jeito, no fim do formulário.',
      '👤 <b>Só os seus lugares:</b> os postos e oficinas que outra pessoa lançou num veículo compartilhado não aparecem mais na sua lista.',
      '✅ <b>Tanque cheio:</b> se o último abastecimento foi de tanque cheio, o novo já vem marcado.',
      '📍 <b>Mapa:</b> o alfinete voltou a aparecer. Arraste o mapa até ele ficar em cima do lugar, ou toque no lugar.'
    ] },
    { titulo: 'Versão 13', itens: [
      '👆 <b>Segure o dedo num lançamento</b> (meio segundo) para <b>✏️ Editar</b> ou <b>🗑️ Excluir</b>. Vale em Lançamentos, nos gastos do veículo e nas despesas do grupo. Excluir sempre pergunta antes. Tocar normal continua abrindo para ver.',
      '👥 <b>Despesa do grupo: quem não paga.</b> Em <b>Valor individual</b>, toque no valor da pessoa e escolha <b>não paga (R$ 0,00)</b>: ela participou, mas não paga nada. Os outros dividem o total.',
      '⏳ <b>Ninguém pagou ainda:</b> em <b>Quem pagou?</b>, escolha <b>⏳ Ninguém ainda</b> (ex.: o hotel que só é cobrado no check-in). A despesa fica como <b>A pagar</b>, fora dos Saldos e do Acertar. Quando alguém pagar, abra a despesa e toque em <b>✓ Foi pago</b>.',
      '🔎 <b>Acertar com filtro:</b> escolha a pessoa e veja só o que ela <b>deve</b> ou o que ela <b>recebe</b>, e se quer ver o que <b>falta pagar</b> ou o que <b>já foi pago</b>.'
    ] },
    { titulo: 'Versão 12', itens: [
      '🛞 <b>Pneus:</b> na manutenção com pneu, toque no desenho do carro para marcar <b>quais pneus foram trocados</b>. Em <b>Relatório › Pneus</b> você vê desde quando está cada pneu e <b>quanto os trocados duraram</b> (km, tempo e R$ por km). Lembra da última troca? Toque em <b>Informar uma troca antiga</b>.',
      '⛽ <b>Capacidade do tanque e conferência da bomba:</b> no cadastro do veículo, o app busca a capacidade do tanque na internet e mostra de onde veio. No abastecimento, avisa quando os litros <b>não cabem no tanque</b>, e a tela do abastecimento confere a conta, o tanque e os litros para o km rodado. O que precisa de atenção fica com <b>🔍 Conferir</b>.',
      '📍 <b>Lugares:</b> o app aprende os postos, oficinas e lugares que você usa. No abastecimento, o posto vem em cima: o GPS reconhece onde você está e os <b>favoritos ⭐</b> aparecem para tocar (com o preço do litro do último abastecimento lá). Dá para <b>marcar o lugar no mapa</b> e corrigir o lugar de uma foto tirada depois. Em <b>Configurações › Meus lugares</b>, os lugares por categoria.',
      '🔧 <b>Relatório › Gastos:</b> toque numa manutenção com vários itens para ver cada item e o valor.',
      '🐞 <b>Pedido de melhoria em segundo plano:</b> a janela fecha na hora e o pedido vai com qualquer internet (Wi-Fi ou dados). Sem internet, ele vai sozinho quando ela voltar, <b>mesmo com o app fechado</b>.',
      '🔍 <b>Zoom na câmera:</b> com dois dedos você aproxima a câmera do app (toque no <b>1,6×</b> para voltar). A tela não aumenta mais inteira e os botões não somem.'
    ] },
    { titulo: 'Versão 11', itens: [
      '🔧 <b>Manutenção com itens:</b> o botão agora é <b>+ Adicionar manutenção</b>. Dê um nome (opcional) e lance cada serviço ou peça com <b>quantidade × valor de cada</b>. O total vai somando sozinho; se teve desconto, é só mudar o total.',
      '🏷️ <b>Desconto no abastecimento:</b> toque em <b>Teve desconto?</b> e digite o desconto (de app do posto, por exemplo). O app mostra o total da bomba, o desconto, o <b>valor pago</b> e quanto o litro saiu. Pela foto, o desconto da nota já vem preenchido.',
      '⛽ <b>Combustível certo pela foto da bomba:</b> o app divide o total pelos litros e confere com os preços da bomba para saber qual combustível foi. Os valores que valem são os da bomba.',
      '✨ <b>Menos Revisar:</b> o que a IA leu inteiro entra direto, com o selo <b>✨ IA</b>. Só vai para <b>Revisar</b> quando falta alguma coisa ou há dúvida, e o que falta aparece marcado em laranja.',
      '📉 <b>Consumo caindo:</b> se o consumo do veículo cair bastante (15% ou mais), aparece um aviso na tela do veículo. No <b>Desempenho</b> tem o gráfico <b>Consumo a cada ~1.000 km</b>, os gráficos mostram todos os tanques (arraste para o lado) com o ano nas datas, e as listas têm o botão <b>⇅</b> para mudar a ordem.',
      '📍 <b>Mapa:</b> o lançamento pela foto da nota abre no endereço da nota.',
      '👆 <b>Segurar um ícone</b> mostra o nome dele. E ao voltar para uma lista, ela fica onde você estava.',
      '🛠️ Correções: as miniaturas das fotos na tela de ver, o aviso "km fora de ordem" em dois abastecimentos no mesmo dia e o aviso de pedido resolvido mostrando o texto inteiro.'
    ] },
    { titulo: 'Versão 10', itens: [
      '🧾 <b>Tela inicial:</b> o cartão Lançamentos mostra <b>quanto você gastou neste mês</b> e o último lançamento. Para lançar, entre em <b>Lançamentos</b> e toque no <b>+</b> (Lançar por voz, por foto ou por texto).',
      '👀 <b>Ver antes de editar:</b> tocar num lançamento, num gasto do veículo ou numa despesa do grupo agora só <b>mostra</b> tudo. Para mudar, toque no lápis ✏️ lá em cima.',
      '📍 <b>Abrir no mapa:</b> o endereço do lançamento abre no app de mapas que você escolher.',
      '⚖️ <b>Itens por peso:</b> o que é vendido por quilo aparece assim: <b>0,194 kg × R$ 35,99 o kg</b>.',
      '🚗 <b>Fotos do veículo:</b> no cadastro do veículo, logo abaixo da Observação, dá para tirar fotos ou escolher da galeria. Elas aparecem no ℹ️ do veículo (também para quem tem o veículo compartilhado).',
      '🐞 <b>Problema ou ideia:</b> além da imagem da tela (que agora dá para tirar no ×), você pode <b>tirar fotos</b> ou escolher da <b>galeria</b> (até 5). E quando o organizador resolver ou não aceitar o seu pedido, o app te avisa.'
    ] },
    { titulo: 'Versão 9', itens: [
      '👥 <b>Grupos:</b> para dividir as despesas de uma viagem ou de um grupo. Crie o grupo, coloque as pessoas (quem tem o app entra pelo e-mail do cadastro e também vê e lança) e lance as despesas dizendo <b>quem pagou</b>.',
      '➗ <b>Como dividir:</b> <b>Igual</b> (é só desmarcar quem não participou) ou <b>Valor individual</b> (toque no valor de cada um para escolher <b>inteira</b>, <b>meia</b> ou digitar outro valor; o app acerta os outros para a soma fechar). <b>Criança até 6 anos</b> já vem desmarcada.',
      '🤝 <b>Saldos e Acertar:</b> quanto cada um pagou, a parte de cada um e quem deve ou recebe, com o menor número de pagamentos para acertar tudo. Quando alguém pagar, toque em <b>Marcar como pago</b>. O <b>relatório do grupo</b> mostra tudo junto.',
      '🧾 <b>Nos seus lançamentos</b> entra só o que saiu do seu bolso: a despesa que <b>você</b> pagou, pelo <b>valor cheio</b> (para bater com a fatura ou o extrato), com a sua parte e o que tem a receber, e o pagamento do acerto que você fizer.',
      '🖐️ Com uma janela aberta (filtros, avisos, foto…), a tela de trás não se mexe mais ao arrastar o dedo.'
    ] },
    { titulo: 'Versão 8', itens: [
      '📥 <b>Exportar planilha do veículo:</b> no <b>Relatório</b> do veículo, o botão <b>Exportar planilha</b> monta uma planilha caprichada com 5 abas: <b>Resumo</b> (totais e gráfico de para onde foi o dinheiro), <b>Gastos</b>, <b>Abastecimentos</b>, <b>Desempenho</b> (média por tanque, etanol x gasolina e gráfico do consumo) e <b>Mês a mês</b>. Você escolhe o período e o formato: <b>Excel</b>, <b>LibreOffice</b>, <b>Google Planilhas</b> (um link que vale por 30 dias) ou <b>PDF</b>. Num veículo compartilhado, todos podem exportar.',
      '📤 <b>Mandar a planilha:</b> pelo celular (WhatsApp, Bluetooth, Drive…) ou por <b>e-mail</b>. O e-mail do seu cadastro já vem preenchido, mas dá para trocar (ou colocar mais de um) sem mudar o cadastro.',
      '🔙 <b>Botão voltar do celular:</b> depois de abrir uma foto (ex.: o comprovante no fim do lançamento) e fechar com o voltar, o próximo voltar não fecha mais o app: volta para a tela anterior. Vale também para a câmera e o recorte da foto.'
    ] },
    { titulo: 'Versão 7', itens: [
      '🏠 <b>Tela inicial nova:</b> os avisos, o <b>Hoje</b> e o <b>Total lançado</b>, o cartão <b>🧾 Lançamentos</b> e o cartão <b>🚗 Veículos</b>. Os botões <b>Voz</b>, <b>Foto</b> e <b>Texto</b> abrem direto (um toque só). Tocando no resto do cartão, abre a tela <b>Lançamentos</b>, com os mesmos 3 botões e o histórico completo (os gastos dos veículos continuam juntos). O botão <b>+</b> da tela inicial saiu.',
      '📊 <b>Relatório do veículo:</b> no <b>+</b> do veículo. <b>Gastos</b> mostra o período (do primeiro ao último gasto, dá para mudar) em lista (abastecimentos, manutenções e despesas, com o total de cada um) ou em gráfico: é só arrastar para o lado. <b>Desempenho</b> mostra os km rodados, o consumo médio, o custo por km, o combustível (preço médio, mais barato e mais caro), etanol x gasolina e a <b>média por tanque(s)</b>: tocando, aparecem os abastecimentos daquele trecho. Quem nunca enche o tanque vê a <b>média aproximada</b>, mês a mês. Num veículo compartilhado, o relatório soma os gastos de todos.',
      '🔄 <b>Puxar a tela para baixo</b> agora atualiza em segundo plano, sem nenhum desenho na tela. As setas da tela inicial giram enquanto sincroniza.',
      '🧾 <b>QR Code da nota:</b> o app procura o QR Code em partes da foto, com zoom. Assim lê mais notas e também fotos com mais de um QR Code.'
    ] },
    { titulo: 'Versão 6', itens: [
      '🚗 <b>Gastos dos veículos na tela inicial:</b> agora eles aparecem junto com os outros lançamentos e entram no <b>Hoje</b> e no <b>Total lançado</b> (a Galeria fica de fora; num veículo compartilhado, só os que você lançou). Tocando no gasto, ele abre direto.',
      '🔄 <b>Puxar a tela para baixo</b> atualiza (sincroniza) sem sair da tela em que você está e sem perder o que estiver digitado.',
      '⛽ <b>Abastecimento com vários áudios e várias fotos:</b> cada áudio novo fica guardado (dá para ouvir e apagar cada um). O botão <b>📷 Fotos</b> serve para a nota, a bomba (valor do litro, litros e total) e o painel (hodômetro): a IA descobre qual é qual e lê tudo junto.',
      '👆 <b>Tocar fora</b> fecha os avisos e os menus. As perguntas importantes (como “Salvar mesmo assim?”) continuam pedindo uma resposta.',
      '🐞 <b>Avisar um problema ou dar uma ideia:</b> o ícone discreto no topo de cada tela grava um áudio (ou você escreve) e manda junto uma imagem da tela. Só o organizador vê.',
      '📝 <b>Observação</b> no cadastro do veículo (até 1000 letras), para deixar um comentário (ex.: “Carro alugado para o passeio”).',
      'ℹ️ <b>Informações do veículo:</b> o ícone ℹ️ na tela do veículo mostra tudo o que está cadastrado, inclusive para quem recebeu o compartilhamento.'
    ] },
    { titulo: 'Versão 5', itens: [
      '👥 <b>Compartilhar veículo:</b> na tela do veículo, a engrenagem ⚙️ tem <b>Editar veículo</b> e <b>Compartilhar veículo</b>. Você informa o primeiro nome e o e-mail da pessoa e o veículo aparece na lista dela, com 👥. Ela vê tudo e lança gastos, mas só altera ou exclui o que ela mesma lançou. Você, que é o dono, pode tudo e tira a pessoa quando quiser. O extrato mostra quem lançou cada gasto.',
      '📧 <b>E-mail:</b> toda conta agora tem um e-mail (cada e-mail só pode estar em uma conta). Quem já tinha conta cadastra pelo aviso que aparece ao abrir o app ou nas Configurações.',
      '🎨 <b>Cor do veículo:</b> agora é obrigatória. Veículo sem cor mostra um aviso até você completar o cadastro.',
      '⛽ <b>Abastecimento:</b> valor do litro, litros e valor total. Com dois deles, o app calcula o terceiro. Se você digitar os três e eles não baterem, aparece ⚠️ (toque nele para ver o porquê). O próximo abastecimento já vem com o combustível, o valor do litro e a forma de pagamento do último daquele veículo.',
      '📅 <b>Datas dos veículos:</b> calendário novo. No ✏️ você digita a data num campo vazio (dd/mm/aaaa).',
      '✖️ O campo <b>Local</b> tem um × no fim para apagar tudo de uma vez.',
      '💰 Os totais viraram etiquetas: no veículo fica só o <b>Total</b>; na tela inicial, <b>Hoje</b> e <b>Total lançado</b>.',
      '👆 <b>Tocar e segurar:</b> nas setas, a situação aparece por 3 segundos; na engrenagem aparece “Configurações” e no + aparece “Adicionar um item”.',
      '➕ Com o menu do + aberto, arrastar a tela fecha o menu.'
    ] },
    { titulo: 'Versão 4', itens: [
      '➕ <b>Botão +</b> no meio da parte de baixo da tela inicial: ele abre o <b>Lançar por voz</b>, o <b>Lançar por foto</b>, o <b>Lançar por texto</b> e o novo <b>Veículos</b>. O histórico fica logo abaixo do título.',
      '🚗 <b>Veículos:</b> cadastre seus veículos (montadora, modelo, ano e placa) e lance os gastos de cada um: <b>abastecimento</b>, <b>manutenção</b>, <b>despesas</b> (seguro, IPVA, licenciamento, multas e outros) e uma <b>galeria</b> de fotos. Cada veículo tem o extrato dele, do mais novo para o mais velho, com o total. Esses gastos não entram no histórico da tela inicial.',
      '⛽ <b>Abastecimento:</b> combustível e tanque cheio, hodômetro (o último fica de fundo), valor do litro (vem com o último que você pagou), valor total, litros calculados, data, pagamento e local pelo GPS. Dá para <b>lançar por voz</b> ou <b>ler a nota do posto</b>: a IA preenche só os campos vazios.',
      '🔢 Nos valores dos veículos você digita só os números, como numa calculadora (6 → 0,006 → 0,061 → 6,199).',
      '⚠️ Abastecimento ou manutenção sem hodômetro, ou com o km fora de ordem, ficam marcados com ⚠️.',
      '💵 Pagando em <b>Dinheiro</b>, o campo Banco/conta fica desligado.',
      '⚙️ Nas Configurações, o botão <b>Sair da conta neste celular</b> foi para junto do <b>Remover app</b>.'
    ] },
    { titulo: 'Versão 3', itens: [
      '🔍 <b>Ver as fotos:</b> toque na foto para abrir em tela cheia. Amplie com dois dedos (ou com dois toques) e arraste para o lado para ver a próxima. Foto ou áudio que já saiu do celular é baixado do servidor na hora (precisa de internet).',
      '📸 <b>Câmera melhor:</b> o app usa a câmera principal de trás, com foco automático, e você pode tocar na nota para focar. O botão do flash aparece sempre (se o celular não liberar o flash para o app, ele explica o que fazer). Celular com várias câmeras atrás: o botão 🔄 troca de câmera.',
      '🧾 <b>Lançar por foto:</b> primeiro você escolhe entre <b>Tirar foto</b> e <b>Galeria</b>.',
      '🔄 <b>Setas de sincronização:</b> giram sem texto. Tocando nelas enquanto estão amarelas aparece “Sincronizando…”; tocando e segurando aparece a situação (ex.: “Sincronizado”).',
      '🧹 <b>Limpar dados</b> (em Configurações): apaga do celular as fotos e os áudios que já estão no servidor, para liberar espaço. Os gastos continuam aqui.',
      '🔑 O <b>código do grupo</b> saiu das Configurações: ele já vem no link do app.',
      '✨ E mais: o “voltar” do celular fecha estas janelas, os botões de foto têm o mesmo tamanho e os textos não ficam selecionados ao tocar.'
    ] },
    { titulo: 'Versão 2', itens: [
      '📷 <b>Lançar por foto:</b> tire a foto da nota fiscal e o app preenche os itens (com quantidade e preço de cada um), o total, o local, a data e a hora. Se a nota tiver QR Code, os dados vêm direto do site da SEFAZ.',
      '📸 <b>Câmera dentro do app</b>, com lanterna: depois da foto você vai direto para o recorte, que agora tem o botão <b>Repetir foto</b>.',
      '🧮 <b>Itens com quantidade e preço de cada um</b> (ex.: 2 × R$ 5,00 = R$ 10,00), também por voz e por texto.',
      '🔑 <b>Esqueci minha senha:</b> o organizador manda um código pelo seu WhatsApp para você criar uma senha nova.',
      '⚙️ Nas configurações: <b>Trocar senha</b>, <b>Alterar WhatsApp</b>, código do grupo escondido (toque no olho para ver) e o botão <b>Remover app</b>.',
      '🏷️ A versão do app aparece ao lado do nome, na tela inicial.'
    ] },
    { titulo: 'Versão 1.1', itens: [
      'Conta com nome e senha: entre em qualquer celular e veja os seus lançamentos.',
      'Recorte e giro das fotos antes de salvar.',
      'Ícone de sincronização no alto da tela (vermelho: falta enviar; amarelo: enviando; verde: tudo enviado).',
      'Exemplo de como falar no lançamento por voz.',
      'Aviso para instalar pelo Google Chrome (sem o bloqueio do Play Protect).'
    ] },
    { titulo: 'Versão 1.0', itens: [
      'Lançamento por voz (a IA preenche) e por texto, com fotos e localização.',
      'Funciona sem internet: os lançamentos ficam no celular e são enviados depois.'
    ] }
  ];

  // ------------------------------------------------------------------
  //  Utilidades
  // ------------------------------------------------------------------
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  // Formatadores guardados (v17): criar um a cada chamada custava ~30 µs (3.000 valores = 86 ms; guardado, 1 ms)
  const FORMATADORES = {};
  function formatador(chave, criar) { return FORMATADORES[chave] || (FORMATADORES[chave] = criar()); }
  function brl(v) {
    if (v == null || v === '' || isNaN(v)) return '—';
    return formatador('brl', () => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })).format(Number(v));
  }
  function lerValor(t) {
    if (t == null) return null;
    let s = String(t).trim().replace(/[R$\s]/g, '');
    if (!s) return null;
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); // "1.500" é mil e quinhentos, não 1,50 (v17)
    const n = Number(s);
    return isFinite(n) ? Math.round(n * 100) / 100 : null;
  }
  function valorParaCampo(v) {
    if (v == null || isNaN(v)) return '';
    return Number(v).toFixed(2).replace('.', ',');
  }
  function lerQtd(t) {
    const s = String(t == null ? '' : t).trim().replace(',', '.');
    if (!s) return null;
    const n = Number(s);
    return isFinite(n) && n > 0 ? Math.round(n * 1000) / 1000 : null;
  }
  function lerUnit(t) {
    if (t == null) return null;
    let s = String(t).trim().replace(/[R$\s]/g, '');
    if (!s) return null;
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    const n = Number(s);
    return isFinite(n) ? Math.round(n * 1000) / 1000 : null;
  }
  function qtdParaCampo(q) { return q == null ? '' : String(q).replace('.', ','); }
  function unitParaCampo(v) {
    if (v == null || isNaN(v)) return '';
    const tres = Math.abs(Math.round(v * 100) - v * 100) > 1e-6; // ex.: litro a R$ 6,199
    return Number(v).toFixed(tres ? 3 : 2).replace('.', ',');
  }
  // WhatsApp: guardado só com os números; na tela, "(83) 99999-8888"
  function digitosZap(v) {
    let d = String(v || '').replace(/\D/g, '');
    if ((d.length === 12 || d.length === 13) && d.startsWith('55')) d = d.slice(2);
    return d.replace(/^0+/, '');
  }
  function zapValido(v) {
    const d = digitosZap(v);
    return (d.length === 10 || d.length === 11) && Number(d.slice(0, 2)) >= 11;
  }
  function formatarZap(v) {
    const d = digitosZap(v).slice(0, 11);
    if (!d) return '';
    if (d.length <= 2) return '(' + d;
    if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
    if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
    return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  }
  // E-mail (V5): minúsculas e sem espaços; '' se não parecer um e-mail
  function normalizarEmail(v) {
    const e = String(v || '').trim().toLowerCase();
    return e.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) ? e : '';
  }
  function mascaraZap(input) {
    input.addEventListener('input', () => {
      const noFim = input.selectionStart === input.value.length;
      const novo = formatarZap(input.value);
      if (novo !== input.value) {
        input.value = novo;
        if (noFim) input.setSelectionRange(novo.length, novo.length);
      }
    });
  }
  function linkZap(numero, texto) {
    return 'https://wa.me/' + String(numero || '').replace(/\D/g, '') + (texto ? '?text=' + encodeURIComponent(texto) : '');
  }
  function primeiroNome(n) { return String(n || '').trim().split(/\s+/)[0] || ''; }
  function paraInputLocal(ms) {
    const d = new Date(ms || Date.now());
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 16);
  }
  function deInputLocal(v) {
    const t = v ? new Date(v).getTime() : NaN;
    return isNaN(t) ? Date.now() : t;
  }
  function hora(ms) {
    const d = new Date(ms);
    if (isNaN(d.getTime())) return '—';
    return formatador('hora', () => new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' })).format(d);
  }
  function chaveDia(ms) {
    const d = new Date(ms);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  function rotuloDia(ms) {
    const hoje = chaveDia(Date.now());
    const ontem = chaveDia(Date.now() - 86400000);
    const k = chaveDia(ms);
    if (k === hoje) return 'Hoje';
    if (k === ontem) return 'Ontem';
    const d = new Date(ms);
    if (isNaN(d.getTime())) return '—';
    const t = formatador('dia', () => new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })).format(d);
    return t.charAt(0).toUpperCase() + t.slice(1);
  }
  function quando(ms) {
    if (!ms) return '—';
    const k = chaveDia(ms);
    if (k === chaveDia(Date.now())) return 'hoje às ' + hora(ms);
    if (k === chaveDia(Date.now() - 86400000)) return 'ontem às ' + hora(ms);
    return formatador('diaMes', () => new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit' })).format(new Date(ms)) + ' às ' + hora(ms);
  }
  function fmtDuracao(s) {
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }
  function normalizarNome(n) {
    const minusculas = ['da', 'de', 'do', 'das', 'dos', 'e'];
    return String(n || '').replace(/\s+/g, ' ').trim().split(' ').map((p, i) => {
      if (!p) return p;
      const baixo = p.toLocaleLowerCase('pt-BR');
      if (i > 0 && minusculas.includes(baixo)) return baixo;
      return p === p.toLocaleLowerCase('pt-BR') ? baixo.charAt(0).toLocaleUpperCase('pt-BR') + baixo.slice(1) : p;
    }).join(' ');
  }
  function nomeValido(n) {
    return n.length >= 4 && n.split(' ').filter(Boolean).length >= 2;
  }
  function plural(n, um, varios) {
    return n === 1 ? um : varios.replace('#', n);
  }
  function urlDe(blob) {
    const u = URL.createObjectURL(blob);
    urlsTemporarias.push(u);
    return u;
  }
  function liberarUrls() {
    urlsTemporarias.forEach(u => URL.revokeObjectURL(u));
    urlsTemporarias = [];
  }
  let toastRelogio = null;
  function toast(msg, ms = 3200) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.remove('oculto');
    clearTimeout(toastRelogio);
    toastRelogio = setTimeout(() => t.classList.add('oculto'), ms);
  }
  /** v17: o envio fica em segundo plano (no Wi-Fi, sozinho): sem "salvo no celular… toque nas setas". */
  function toastSalvo(msg) { toast(msg + '.'); }
  // ------------------------------------------------------------------
  //  Diálogos: o "voltar" do Android fecha o diálogo (como "Cancelar").
  //  Cada diálogo aberto ganha uma entrada no histórico; quando ele fecha
  //  por um botão, o próprio app tira essa entrada.
  // ------------------------------------------------------------------
  let dialogoAberto = null; // { aoVoltar, entrada }
  let popsPendentes = 0;    // "voltar" feitos pelo app para tirar a entrada de um diálogo
  let aoTerminarPops = [];
  // V14: a entrada de um diálogo que fechou para abrir outro logo em seguida (folha -> pergunta, janela -> mapa):
  // em vez de "voltar" e criar outra entrada (o Chrome pularia a nova), a mesma entrada passa para o próximo.
  let reserva = null;
  function usarReserva(estado) {
    if (!reserva) return false;
    clearTimeout(reserva.relogio);
    reserva = null;
    try { history.replaceState(estado, ''); } catch (e) { /* fica o estado anterior */ }
    return true;
  }
  function quandoHistoricoPronto(fn) {
    if (popsPendentes) aoTerminarPops.push(fn); else fn();
  }
  /** fora: tocar fora da caixa fecha (vale como "cancelar"); só nos avisos e menus, nunca nas decisões importantes. */
  function abrirDialogo(html, aoVoltar, { fora = false } = {}) {
    $('dialogo').innerHTML = html;
    const d = { aoVoltar, entrada: false };
    dialogoAberto = d;
    const fundo = $('dialogo').firstElementChild;
    if (fora && fundo) {
      fundo.addEventListener('click', (e) => {
        if (e.target !== e.currentTarget || dialogoAberto !== d) return;
        fecharDialogo();
        d.aoVoltar();
      });
    }
    if (usarReserva(Object.assign(estadoTela(), { dialogo: true }))) { d.entrada = true; return; } // V14
    quandoHistoricoPronto(() => {
      if (dialogoAberto !== d) return;
      d.entrada = true;
      history.pushState(Object.assign(estadoTela(), { dialogo: true }), '');
    });
  }
  /** passar (V14): outro diálogo (ou o mapa) abre logo em seguida e fica com a mesma entrada do histórico. */
  function fecharDialogo({ passar = false } = {}) {
    $('dialogo').innerHTML = '';
    const d = dialogoAberto;
    dialogoAberto = null;
    if (!d || !d.entrada) return;
    if (passar && !reserva) {
      const r = { relogio: null };
      r.relogio = setTimeout(() => { if (reserva === r) { reserva = null; popsPendentes++; history.back(); } }, 2500);
      reserva = r;
      return;
    }
    popsPendentes++; history.back();
  }
  // ------------------------------------------------------------------
  //  V8: camadas de tela cheia (foto aberta, câmera, recorte). Cada uma ganha
  //  uma entrada no histórico AO ABRIR (no toque da pessoa). O "voltar" do
  //  celular tira essa entrada e só fecha a camada; fechando pelo botão da
  //  tela, o próprio app tira a entrada. Antes, o app recolocava a entrada
  //  da tela depois do "voltar", e o Chrome pulava essa entrada (criada sem
  //  toque): o "voltar" seguinte fechava o app.
  //  A câmera que tira a foto deixa a entrada para o recorte, que vem logo depois.
  // ------------------------------------------------------------------
  let camada = null; // { tipo }
  function abrirCamada(tipo) {
    // da câmera para o recorte ("Usar foto") e do recorte para a câmera ("Repetir foto"): a mesma entrada
    if (camada && ((camada.tipo === 'camera' && tipo === 'recorte') || (camada.tipo === 'recorte' && tipo === 'camera'))) { camada.tipo = tipo; return; }
    const c = { tipo };
    camada = c;
    const estado = Object.assign(estadoTela(), { camada: tipo });
    if (usarReserva(estado)) return; // V14: da janela "Cadastrar" para o mapa: a mesma entrada
    quandoHistoricoPronto(() => { if (camada === c) history.pushState(estado, ''); });
  }
  function fecharCamada() {
    if (!camada) return;
    camada = null;
    popsPendentes++;
    history.back();
  }
  /** Chamado pelo "voltar": devolve true se o "voltar" era de um diálogo (e ele foi fechado). */
  function voltarNoDialogo() {
    if (popsPendentes > 0) {
      popsPendentes--;
      if (!popsPendentes) { const fila = aoTerminarPops; aoTerminarPops = []; fila.forEach(f => f()); }
      return true;
    }
    if (reserva) { clearTimeout(reserva.relogio); reserva = null; return true; } // V14: a pessoa voltou entre um diálogo e o próximo
    if (!dialogoAberto || camada) return false; // V10: câmera ou foto aberta por cima do diálogo: o "voltar" é dela
    const d = dialogoAberto;
    dialogoAberto = null;
    $('dialogo').innerHTML = '';
    if (!d.entrada) history.pushState(estadoTela(), ''); // o "voltar" tirou a entrada da tela: devolve
    d.aoVoltar();
    return true;
  }
  /**
   * Diálogo com várias opções (cada uma vira um botão). Devolve o "valor" da escolhida (null no "voltar" ou tocando fora).
   * importante: decisão que precisa de resposta (tocar fora não fecha).
   */
  function escolher(msg, opcoes, { importante = false, html = false } = {}) { // v18: html = a mensagem já vem montada
    return new Promise((ok) => {
      abrirDialogo(`<div class="fundo-dialogo"><div class="dialogo" role="dialog">${html ? msg : `<p>${esc(msg)}</p>`}<div class="botoes coluna">` +
        opcoes.map((o, i) => `<button class="botao ${o.classe || ''}" data-opcao="${i}">${esc(o.texto)}</button>`).join('') + '</div></div></div>',
      () => ok(null), { fora: !importante });
      $('dialogo').querySelectorAll('[data-opcao]').forEach((b) => {
        b.onclick = () => { fecharDialogo(); ok(opcoes[Number(b.dataset.opcao)].valor); };
      });
    });
  }
  /**
   * Diálogo com campos. aoConfirmar(valores) devolve '' (deu certo) ou a mensagem de erro (o diálogo continua aberto).
   */
  function dialogoCampos({ titulo, texto = '', campos, sim = 'Salvar', mostrarSenha = false, marcar = null, aoConfirmar }) { // v27: marcar = uma caixinha com explicação
    return new Promise((ok) => {
      abrirDialogo(`<div class="fundo-dialogo"><div class="dialogo" role="dialog"><h2>${esc(titulo)}</h2>${texto ? `<p class="dica">${esc(texto)}</p>` : ''}` +
        campos.map(c => `<label for="${c.id}">${esc(c.rotulo)}</label><input id="${c.id}" type="${c.tipo || 'text'}"` +
          `${c.inputmode ? ` inputmode="${c.inputmode}"` : ''} autocomplete="${c.autocomplete || 'off'}" placeholder="${esc(c.placeholder || '')}" value="${esc(c.valor || '')}">`).join('') +
        (mostrarSenha ? '<label class="marcar"><input type="checkbox" id="dlg-mostrar"> Mostrar senha</label>' : '') +
        (marcar ? `<label class="marcar com-texto"><input type="checkbox" id="${marcar.id}"${marcar.marcado ? ' checked' : ''}><span><b>${esc(marcar.titulo)}</b><small>${esc(marcar.texto)}</small></span></label>` : '') +
        `<p class="erro" id="dlg-erro"></p><div class="botoes"><button class="botao" id="dlg-nao">Cancelar</button>` +
        `<button class="botao primario" id="dlg-sim">${esc(sim)}</button></div></div></div>`, () => ok(false));
      campos.forEach((c) => {
        if (c.mascaraZap) mascaraZap($(c.id));
        $(c.id).addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('dlg-sim').click(); } });
      });
      if (mostrarSenha) {
        $('dlg-mostrar').onchange = () => campos.forEach((c) => { if (c.tipo === 'password' || c.senha) { c.senha = true; $(c.id).type = $('dlg-mostrar').checked ? 'text' : 'password'; } });
      }
      $('dlg-nao').onclick = () => { fecharDialogo(); ok(false); };
      $('dlg-sim').onclick = async () => {
        const valores = {};
        campos.forEach((c) => { valores[c.id] = $(c.id).value; });
        if (marcar) valores[marcar.id] = $(marcar.id).checked;
        $('dlg-sim').disabled = true;
        let erro = '';
        try { erro = await aoConfirmar(valores); } catch (e) { erro = e.message; }
        if (!$('dlg-sim')) return;
        $('dlg-sim').disabled = false;
        if (erro) { $('dlg-erro').textContent = erro; return; }
        fecharDialogo();
        ok(true);
      };
      setTimeout(() => { const f = $(campos[0].id); if (f) f.focus(); }, 50);
    });
  }
  /**
   * Menu do botão "+": opções grandes acima do botão (que vira um "×"). Tocar fora, no "×" ou no
   * "voltar" do celular fecha. Devolve o "valor" da opção escolhida (null se fechou).
   */
  function menuMais(rotulo, opcoes) {
    $('toast').classList.add('oculto'); // o aviso que estava na tela não cobre as opções
    return new Promise((ok) => {
      abrirDialogo(`<div class="fundo-dialogo menu-mais" id="mm-fundo"><div class="folha-mais" role="dialog" aria-label="${esc(rotulo)}">` +
        opcoes.map((o, i) => `<button class="opcao-mais${o.larga ? ' larga' : ''}" type="button"${o.id ? ` id="${esc(o.id)}"` : ''} data-opcao="${i}">` +
          `<span class="icone-mais" aria-hidden="true">${o.icone}</span>${esc(o.texto)}</button>`).join('') +
        '</div><button class="fab fechar" type="button" id="mm-fechar" aria-label="Fechar"><span aria-hidden="true">+</span></button></div>',
      () => ok(null));
      $('dialogo').querySelectorAll('[data-opcao]').forEach((b) => {
        b.onclick = () => { fecharDialogo(); ok(opcoes[Number(b.dataset.opcao)].valor); };
      });
      const fundo = $('mm-fundo');
      const fechar = () => { if ($('mm-fundo') === fundo) { fecharDialogo(); ok(null); } };
      $('mm-fechar').onclick = fechar;
      fundo.addEventListener('click', (e) => { if (e.target === e.currentTarget) fechar(); });
      // arrastar a tela (a lista que está atrás do menu) também fecha o menu (V5)
      let inicio = null;
      fundo.addEventListener('pointerdown', (e) => { inicio = e.target === e.currentTarget ? { x: e.clientX, y: e.clientY } : null; });
      fundo.addEventListener('pointermove', (e) => { if (inicio && Math.hypot(e.clientX - inicio.x, e.clientY - inicio.y) > 12) fechar(); });
      fundo.addEventListener('pointerup', () => { setTimeout(() => { inicio = null; }, 0); });
      fundo.addEventListener('pointercancel', () => { if (inicio) fechar(); }); // o navegador começou a rolar a tela
      fundo.addEventListener('touchmove', (e) => { if (e.target === e.currentTarget) fechar(); }, { passive: true });
      fundo.addEventListener('wheel', fechar, { passive: true });
      const aoRolar = (e) => {
        if ($('mm-fundo') !== fundo) { document.removeEventListener('scroll', aoRolar, true); return; } // o menu já fechou
        if (!(e.target instanceof Node) || !fundo.contains(e.target)) fechar();
      };
      document.addEventListener('scroll', aoRolar, { capture: true, passive: true });
    });
  }
  /** v17: o celular sem espaço é o erro mais comum ao gravar. A tela continua aberta (e o rascunho, guardado). */
  function erroAoGravar(e) {
    const cheio = !!e && (e.name === 'QuotaExceededError' || /quota|space|espa[çc]o/i.test(e.message || ''));
    toast(cheio
      ? 'O celular está sem espaço. Libere espaço (apague fotos ou apps que não usa) e toque em Salvar de novo: o que você preencheu continua aqui.'
      : 'Não foi possível salvar no celular (' + ((e && e.message) || 'erro desconhecido') + '). Toque em Salvar de novo.', 8000);
  }
  /** v17: um aviso com um botão só ("Entendi"). */
  function avisar(msg) { return escolher(msg, [{ texto: 'Entendi', valor: true, classe: 'primario' }]); }
  function confirmar(msg, sim = 'Confirmar', nao = 'Cancelar', { perigo = false } = {}) {
    return new Promise((ok) => {
      abrirDialogo(`<div class="fundo-dialogo"><div class="dialogo" role="dialog"><p>${esc(msg)}</p>
        <div class="botoes"><button class="botao" id="dlg-nao">${esc(nao)}</button><button class="botao ${perigo ? 'vermelho-cheio' : 'primario'}" id="dlg-sim">${esc(sim)}</button></div></div></div>`,
      () => ok(false));
      const fim = (r) => { fecharDialogo(); ok(r); };
      $('dlg-nao').onclick = () => fim(false);
      $('dlg-sim').onclick = () => fim(true);
    });
  }
  async function listas() {
    const l = await Banco.lerConfig('listas', null);
    return (l && l.categorias && l.categorias.length) ? l : { categorias: CATEGORIAS_PADRAO, meios: MEIOS_PADRAO };
  }
  function preencherSelect(sel, lista, atual, rotuloVazio) {
    const valores = lista.slice();
    if (atual && !valores.includes(atual)) valores.unshift(atual);
    sel.innerHTML = `<option value="">${esc(rotuloVazio)}</option>` +
      valores.map(v => `<option${v === atual ? ' selected' : ''}>${esc(v)}</option>`).join('');
  }
  function estaInstalado() {
    return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  }
  function obterLocalizacao(tempo = 15000) {
    return new Promise((ok) => {
      if (!navigator.geolocation) return ok(null);
      navigator.geolocation.getCurrentPosition(
        p => { Permissoes.anotarGps(null); ok({ lat: p.coords.latitude, lng: p.coords.longitude, precisao: Math.round(p.coords.accuracy) }); },
        e => { Permissoes.anotarGps(e).then(() => ok(null), () => ok(null)); }, // VX2: o motivo aparece no botão da localização
        { enableHighAccuracy: true, timeout: tempo, maximumAge: 60000 }
      );
    });
  }
  function mensagemErroGeral(e) {
    if (e instanceof Api.ErroRede) return 'Sem conexão com o servidor. Confira a internet e tente de novo.';
    if (e && e.codigo === 'acao_desconhecida') return 'O servidor ainda está na versão antiga. Avise o organizador para atualizar o servidor.';
    return (e && e.message) || 'Algo deu errado. Tente de novo.';
  }
  function abrirNovidades() {
    const blocos = NOVIDADES.map((v, i) => `<div class="${i === 0 ? 'atual' : ''}"><h4>${esc(v.titulo)}${i === 0 ? ' <small>(esta versão)</small>' : ''}</h4>` +
      `<ul>${v.itens.map(t => `<li>${t}</li>`).join('')}</ul></div>`).join('');
    abrirDialogo(`<div class="fundo-dialogo" id="nov-fundo"><div class="dialogo novidades" role="dialog" aria-label="O que há de novo"><h2>✨ O que há de novo</h2>${blocos}` +
      '<div class="botoes"><button class="botao primario" id="nov-ok">Entendi</button></div></div></div>', () => { /* só fecha */ }, { fora: true });
    $('nov-ok').onclick = () => fecharDialogo();
  }

  // v17: a ajuda para instalar (e o "Abrir no Chrome") ficou em instalar.js

  // ------------------------------------------------------------------
  //  Navegação (o botão "voltar" do Android também funciona)
  // ------------------------------------------------------------------
  function estadoTela() {
    return dadosTela ? { tela: telaAtual, dados: dadosTela } : { tela: telaAtual };
  }
  /**
   * V11: voltar para uma lista volta no mesmo lugar. Ao abrir uma tela nova, a posição da tela de baixo fica guardada
   * no histórico; ao voltar, a tela é desenhada e a posição volta (espera a lista aparecer; para se a pessoa mexer).
   */
  let rolagemPendente = null;
  function restaurarRolagem(y) {
    const marca = {};
    rolagemPendente = marca;
    const fim = Date.now() + 1500;
    let certo = 0;
    const passo = () => {
      if (rolagemPendente !== marca) return;
      extratoAte(y); // v17: o extrato é montado aos poucos; monta até a posição guardada
      if (Math.abs(window.scrollY - y) > 2) { window.scrollTo(0, y); certo = 0; } else certo++;
      if (certo < 6 && Date.now() < fim) setTimeout(passo, 50); else rolagemPendente = null;
    };
    passo();
  }
  ['touchstart', 'wheel', 'keydown'].forEach(ev => window.addEventListener(ev, () => { rolagemPendente = null; }, { passive: true }));
  function mostrarTela(nome, { empilhar = true, dados = null } = {}) {
    // v17: saiu do formulário sem salvar nem descartar (ex.: a sessão acabou): o que estava preenchido fica guardado
    const acompanhada = Rascunho.telaAcompanhada();
    if (acompanhada && acompanhada !== nome) Rascunho.parar();
    document.querySelectorAll('[data-ultimo-toque]').forEach((b) => { delete b.dataset.ultimoToque; }); // v17: tela nova, Salvar vale de novo
    const yAntes = window.scrollY;
    document.querySelectorAll('.tela').forEach(t => t.classList.add('oculto'));
    $('tela-' + nome).classList.remove('oculto');
    Versoes.abriu(); // VX2: esta versão abriu direito
    telaAtual = nome;
    dadosTela = dados;
    document.body.classList.toggle('tem-fab', nome === 'veiculo' || nome === 'lancamentos'); // o aviso (toast) sobe acima do "+"
    rolagemPendente = null;
    const st = history.state;
    if (!empilhar && st && st.tela === nome && st.rolagem > 0) {
      const y = st.rolagem;
      try { const n = Object.assign({}, st); delete n.rolagem; history.replaceState(n, ''); } catch (e) { /* segue */ }
      window.scrollTo(0, 0);
      restaurarRolagem(y);
    } else {
      window.scrollTo(0, 0);
    }
    if (empilhar) {
      const estado = estadoTela();
      quandoHistoricoPronto(() => {
        try { if (history.state && history.state.tela) history.replaceState(Object.assign({}, history.state, { rolagem: yAntes }), ''); } catch (e) { /* segue */ }
        history.pushState(estado, '');
      });
    }
  }
  async function podeSairDaTela() {
    // v17: descartou: o rascunho também sai
    if (telaAtual === 'form' && (Form.alterado || Form.fotosNovas.length)) {
      const ok = await confirmar('Descartar as alterações deste lançamento?', 'Descartar', 'Continuar editando');
      if (ok) { Form.alterado = false; Form.fotosNovas = []; Rascunho.apagar(); }
      return ok;
    }
    if (telaAtual === 'voz' && (Gravador.gravando() || Voz.audios.length || Voz.fotos.length)) {
      const ok = await confirmar(Voz.audios.length > 1 ? 'Descartar as gravações?' : Voz.audios.length || Gravador.gravando() ? 'Descartar a gravação?' : 'Descartar as fotos?', 'Descartar', 'Continuar');
      if (ok) { Gravador.cancelar(); clearInterval(Voz.relogio); pararAudioVoz(); Voz.audios = []; Voz.fotos = []; Rascunho.apagar(); }
      return ok;
    }
    if (telaAtual === 'foto' && Foto.fotos.length) {
      const ok = await confirmar('Descartar as fotos desta nota?', 'Descartar', 'Continuar');
      if (ok) { Foto.fotos = []; Rascunho.apagar(); }
      return ok;
    }
    if (telaAtual === 'arquivo' && Arq.itens.length) { // v18
      const ok = await confirmar('Descartar os arquivos escolhidos?', 'Descartar', 'Continuar');
      if (ok) { Arq.itens = []; Rascunho.apagar(); }
      return ok;
    }
    if (['form', 'voz', 'foto', 'arquivo'].includes(telaAtual)) Rascunho.apagar(); // nada mudou: não fica rascunho
    return true;
  }
  window.addEventListener('popstate', async () => {
    if (voltarNoDialogo()) return;
    // V8: o "voltar" tirou a entrada da camada (foto, câmera ou recorte): só fecha a camada.
    // Sem entrada própria (não deveria acontecer), faz como antes: fecha e devolve a entrada da tela.
    const tinhaCamada = !!camada;
    camada = null;
    const devolver = () => { if (!tinhaCamada) history.pushState(estadoTela(), ''); };
    if (Lugares.mapaAberto()) { Lugares.fecharMapa(); devolver(); return; } // V12: mapa para marcar o lugar
    if (Visor.aberto()) { Visor.fechar(); devolver(); return; }      // foto aberta em tela cheia
    if (Video.aberto()) { Video.fechar(); devolver(); return; }      // v26: vídeo de introdução
    if (Camera.aberta()) { Camera.cancelar(); devolver(); return; }  // câmera do app
    if (Recorte.aberto()) { Recorte.cancelar(); devolver(); return; } // tela de recorte
    if (tinhaCamada) return; // entrada que sobrou (ex.: a câmera fechou e o recorte não abriu): só some
    if (telaAtual === 'senha') { mostrarTela('boas-vindas', { empilhar: false }); return; }
    if (['inicio', 'boas-vindas', 'whatsapp', 'removido', 'antigo', 'chegada'].includes(telaAtual)) return;
    if (telaAtual === 'ver') { irParaBase(history.state); return; } // V10: tela de ver (só olhar)
    if (Veiculos.ehTela(telaAtual)) {
      // telas dos veículos: uma dentro da outra; o "voltar" vai para a tela anterior (guardada no histórico)
      const destino = history.state;
      if (!(await Veiculos.podeSair())) { quandoHistoricoPronto(() => history.pushState(estadoTela(), '')); return; }
      if (destino && Veiculos.ehTela(destino.tela)) Veiculos.mostrar(destino.tela, destino.dados);
      else irParaBase(destino);
      return;
    }
    for (const Mod of [Grupos, Lugares, Radar]) {
      // telas dos grupos (V9) e dos lugares (V12): igual às dos veículos
      if (!Mod.ehTela(telaAtual)) continue;
      const destino = history.state;
      if (!(await Mod.podeSair())) { quandoHistoricoPronto(() => history.pushState(estadoTela(), '')); return; }
      if (destino && Mod.ehTela(destino.tela)) Mod.mostrar(destino.tela, destino.dados);
      else irParaBase(destino);
      return;
    }
    if (await podeSairDaTela()) irParaBase(history.state);
    else quandoHistoricoPronto(() => history.pushState(estadoTela(), '')); // depois que a pergunta sair do histórico
  });
  function voltar() {
    quandoHistoricoPronto(() => {
      if (history.state && history.state.tela) history.back();
      else exibirInicio();
    });
  }
  // v17: toque duplo no "Salvar" salvava e voltava DUAS telas. O segundo toque logo em seguida (0,8 s) num botão de
  // salvar/criar/enviar da mesma tela é ignorado (ao trocar de tela, vale de novo: mostrarTela limpa a marca).
  document.addEventListener('click', (e) => {
    const b = e.target && e.target.closest ? e.target.closest('button') : null;
    if (!b || !/-(salvar|criar|enviar)$/.test(b.id || '') || b.id === 'bv-aba-criar') return;
    const agora = Date.now();
    if (Number(b.dataset.ultimoToque || 0) > agora - 800) { e.stopImmediatePropagation(); e.preventDefault(); return; }
    b.dataset.ultimoToque = String(agora);
  }, true);
  function concluirEVoltar() {
    Form.alterado = false;
    Form.fotosNovas = []; // v17: já foram gravadas (o "voltar" não pergunta se quer descartar)
    Form.removerIds = [];
    pararAudioVoz();
    Voz.audios = [];
    Voz.fotos = [];
    Foto.fotos = [];
    Arq.itens = []; // v18
    voltar();
    depoisDeRevisar(); // v18: veio da lista "Para revisar": ela abre de novo
  }
  /** v18: depois de confirmar um que veio da lista "Para revisar", a lista abre de novo (na tela que ficar embaixo). */
  function depoisDeRevisar() {
    if (!Revisao.voltar) return;
    quandoHistoricoPronto(() => setTimeout(talvezVoltarParaLista, 80));
  }
  /** Volta para a tela de baixo (V7): a tela Lançamentos, se veio dela; senão, a tela inicial. */
  function irParaBase(destino) {
    // v18: voltando de "Gerenciar" (Meus lugares) para o formulário aberto: ele continua como estava
    if (destino && destino.tela === 'form' && Form.l && Form.token) {
      mostrarTela('form', { empilhar: false, dados: destino.dados || null });
      renderLocalForm(); // v21
      Rascunho.comecar(rascunhoForm());
      return;
    }
    if (destino && destino.tela === 'v-registro' && Veiculos.registroAberto()) { Veiculos.voltarAoRegistro(destino.dados); return; }
    if (destino && destino.tela === 'ver' && destino.dados) { abrirVer(destino.dados, false); return; } // V10
    if (destino && Veiculos.ehTela(destino.tela)) { Veiculos.mostrar(destino.tela, destino.dados); return; }
    if (destino && Grupos.ehTela(destino.tela)) { Grupos.mostrar(destino.tela, destino.dados); return; }
    if (destino && Lugares.ehTela(destino.tela)) { Lugares.mostrar(destino.tela, destino.dados); return; } // V12
    if (destino && Radar.ehTela(destino.tela)) { Radar.mostrar(destino.tela, destino.dados); return; } // V15
    if (destino && ContasFixas.ehTela(destino.tela)) { ContasFixas.mostrar(); return; } // v20
    if (destino && Historico.ehTela(destino.tela)) { Historico.mostrar(); return; } // v26
    if (destino && destino.tela === 'config') { abrirConfig(false); return; } // V12: voltando de Meus lugares
    if (destino && destino.tela === 'lancamentos') exibirLancamentos(false);
    else exibirInicio();
  }
  /** As telas que mostram os lançamentos (a inicial e a Lançamentos) e que a sincronização redesenha. */
  function naPrincipal() { return telaAtual === 'inicio' || telaAtual === 'lancamentos'; }
  async function exibirLancamentos(empilhar = true) {
    liberarUrls();
    Form.token = null;
    Voz.token = null;
    Foto.token = null;
    if (removido) return;
    if (Mudanca.travado()) { Mudanca.mostrarTrava(); return; } // v28
    mostrarTela('lancamentos', { empilhar });
    renderInicio();
  }
  async function exibirInicio() {
    liberarUrls();
    Form.token = null;
    Voz.token = null;
    Foto.token = null;
    if (removido) return;
    const p = await Perfil.obter();
    // contas antigas: o WhatsApp passa a ser obrigatório (para o "Esqueci minha senha")
    if (p && p.token && Mudanca.travado()) { await Mudanca.mostrarTrava(); return; } // v28: já está no app novo, ou passou da data
    if (p && p.token && p.precisaWhatsapp && navigator.onLine && Api.urlConfigurada()) { abrirTelaWhatsapp(); return; }
    mostrarTela('inicio', { empilhar: false });
    // v22: a tela inicial é a base do histórico. Se a entrada atual ainda era de outra tela (ex.: saiu da conta nas
    // Configurações e entrou de novo, ou o app recarregou), ela vira a base; senão o "voltar" de Lançamentos ia para as Configurações.
    quandoHistoricoPronto(() => { try { if (telaAtual === 'inicio' && history.state && history.state.tela && history.state.tela !== 'inicio') history.replaceState(null, ''); } catch (e) { /* segue */ } });
    await renderInicio();
    talvezVoltarParaLista(); // v18
  }

  // ------------------------------------------------------------------
  //  Conta: criar (nome, senha, WhatsApp e e-mail) ou entrar (VX2: e-mail e senha; quem ainda não tem e-mail na conta usa o nome e sobrenome)
  // ------------------------------------------------------------------
  const Conta = { modo: '', digitado: { criar: '', entrar: '' } };
  const INTRO = {
    novo: 'Crie sua conta ou entre, se você já tem uma.',
    migracao: 'Novidade: agora cada pessoa tem uma conta com e-mail e senha, para poder usar o app em outro celular. Crie a sua para continuar. Os lançamentos deste celular continuam aqui.',
    sessao: 'Sua sessão terminou. Entre de novo na sua conta.',
    saiu: 'Você saiu da conta neste celular. Entre com seu e-mail e senha, ou crie uma conta.',
    excluida: 'Esta conta foi excluída pelo organizador. Para usar o app de novo, fale com ele.'
  };

  function motivoEntrada(p) {
    if (!p) return 'novo';
    if (p.contaExcluida) return 'excluida';
    if (p.sessaoInvalida) return 'sessao';
    if (!p.contaId && (p.nome || p.registrado)) return 'migracao';
    if (p.saiuEm) return 'saiu';
    return 'novo';
  }

  // v28: o app antigo, enquanto ainda usa o servidor de antes, entra pelo nome (aquele servidor não conhece o e-mail)
  const pelaConta = () => (Base.novo() ? { rotulo: 'E-mail', exemplo: 'nome@gmail.com', teclado: 'email', falta: 'Informe o e-mail da sua conta.', errado: 'Confira o e-mail (ex.: nome@gmail.com).' }
    : { rotulo: 'Nome e sobrenome', exemplo: 'Ex.: Maria Silva', teclado: 'text', falta: 'Informe nome e sobrenome.', errado: 'Entre com o nome e sobrenome da sua conta.' });
  function modoConta(modo) {
    const criar = modo === 'criar', campo = $('bv-nome'), P = pelaConta();
    if (Conta.modo && Conta.modo !== modo) { // o mesmo campo serve para o nome (criar) e para o e-mail (entrar): cada um guarda o que foi digitado
      Conta.digitado[Conta.modo] = campo.value;
      if (!criar && !Conta.digitado.entrar) Conta.digitado.entrar = $('bv-email').value;
      if (criar && !$('bv-email').value && Conta.digitado.entrar.includes('@')) $('bv-email').value = Conta.digitado.entrar;
      campo.value = Conta.digitado[modo];
    }
    Conta.modo = modo;
    $('bv-rot-nome').textContent = criar ? 'Nome e sobrenome' : P.rotulo;
    $('bv-dica-nome').classList.toggle('oculto', criar || !Base.novo());
    campo.placeholder = criar ? 'Ex.: Maria Silva' : P.exemplo;
    campo.setAttribute('inputmode', criar ? 'text' : P.teclado);
    campo.setAttribute('autocomplete', criar ? 'name' : 'username');
    campo.setAttribute('autocapitalize', criar ? 'words' : 'off');
    campo.spellcheck = criar;
    $('bv-aba-criar').classList.toggle('ativa', criar);
    $('bv-aba-entrar').classList.toggle('ativa', !criar);
    $('bv-aba-criar').setAttribute('aria-selected', String(criar));
    $('bv-aba-entrar').setAttribute('aria-selected', String(!criar));
    $('bv-bloco-confirma').classList.toggle('oculto', !criar);
    $('bv-bloco-zap').classList.toggle('oculto', !criar);
    $('bv-bloco-email').classList.toggle('oculto', !criar);
    $('bv-esqueci').classList.toggle('oculto', criar);
    $('bv-senha').setAttribute('autocomplete', criar ? 'new-password' : 'current-password');
    $('bv-senha').placeholder = criar ? 'Mínimo 6 letras ou números' : 'Sua senha';
    $('bv-comecar').textContent = criar ? 'Criar conta' : 'Entrar';
    $('bv-dica').textContent = criar
      ? 'Guarde o e-mail e a senha: com eles você entra na sua conta em qualquer celular.'
      : 'Use o e-mail e a senha da sua conta.';
    $('bv-erro').textContent = '';
  }
  $('bv-aba-criar').onclick = () => modoConta('criar');
  $('bv-aba-entrar').onclick = () => modoConta('entrar');
  $('bv-mostrar').onchange = () => {
    const tipo = $('bv-mostrar').checked ? 'text' : 'password';
    $('bv-senha').type = tipo;
    $('bv-senha2').type = tipo;
  };
  $('bv-codigo').addEventListener('input', () => renderAvisoChromeBoasVindas());
  mascaraZap($('bv-zap'));
  ['bv-nome', 'bv-senha', 'bv-senha2', 'bv-zap', 'bv-codigo'].forEach(id => {
    $(id).addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('bv-comecar').click(); } });
  });

  /** v17: o cartão com o passo a passo para instalar, do jeito deste celular (instalar.js). */
  // VX1: aberto em outro navegador do Android, aparece só o caminho para o Chrome (sem os campos da conta). Quem ainda tem alguma coisa guardada
  // neste navegador (a conta foi desconectada, um lançamento não foi enviado, um rascunho) continua podendo entrar por aqui: nada fica preso.
  let podeSerSoChrome = false;
  async function nadaGuardadoAqui(motivo, p) {
    if (!['novo', 'saiu'].includes(motivo) || (p && (p.token || p.nomeServidor))) return false;
    if (await Sync.pendentes({ tudo: true, semLeitura: true }) || (await Banco.todos('lancamentos')).length) return false;
    if (((await Banco.lerConfig('rascunhos', [])) || []).length) return false;
    return !(await Banco.todos('config')).some(c => String(c.chave).indexOf('guardados:') === 0 && c.valor); // o que não foi aceito antes de alguém sair da conta
  }
  function renderAvisoChromeBoasVindas() {
    const codigo = $('bv-codigo').value.trim(), so = podeSerSoChrome && !!Instalar.soNoChrome && Instalar.soNoChrome();
    $('tela-boas-vindas').classList.toggle('so-chrome', so);
    trocarHtml($('bv-chrome'), so ? Instalar.telaSoChrome(codigo) : Instalar.cartaoBoasVindas(codigo));
  }
  async function copiarLinkDoApp() {
    const link = Instalar.linkParaColar($('bv-codigo').value.trim());
    let ok = false;
    try { await navigator.clipboard.writeText(link); ok = true; } catch (e) {
      try { // navegador antigo ou de dentro de outro app: copia pela seleção
        const t = document.createElement('textarea');
        t.value = link; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
        document.body.appendChild(t); t.select(); ok = document.execCommand('copy'); t.remove();
      } catch (x) { ok = false; }
    }
    if (ok) { toast('✓ Link copiado. Agora abra o Chrome e cole na barra de endereço.', 6000); return; }
    escolher(`<p>Este navegador não deixou copiar. Toque e segure no link para copiar, depois cole no Chrome:</p><input class="link-mao" readonly aria-label="Link do app" value="${esc(link)}">`,
      [{ texto: 'Entendi', valor: true, classe: 'primario' }], { html: true });
    const i = document.querySelector('#dialogo .link-mao');
    if (i) { i.onfocus = () => i.select(); }
  }
  $('bv-chrome').addEventListener('click', (e) => {
    const c = e.target.closest('[data-chrome]');
    if (c && c.dataset.chrome === 'copiar') copiarLinkDoApp();
    const b = e.target.closest('[data-inst]');
    if (!b) return;
    if (b.dataset.inst === 'instalar') Instalar.instalar($('bv-codigo').value.trim());
    if (b.dataset.inst === 'agora-nao') Instalar.agoraNao();
  });

  // ------------------------------------------------------------------
  //  Código do grupo: vem no link de convite (?codigo=...) e fica guardado no celular.
  //  Só aparece para digitar se o app não souber o código ou se o servidor recusar.
  // ------------------------------------------------------------------
  async function guardarCodigoDoLink() {
    const params = new URLSearchParams(location.search);
    const codigo = (params.get('codigo') || '').trim();
    if (!codigo) return;
    await Banco.gravarConfig('codigoGrupo', codigo);
    const p = await Perfil.obter();
    if (p && p.codigo !== codigo) {
      p.codigo = codigo;
      p.codigoInvalido = false;
      await Perfil.salvar(p);
    }
    // tira o código da barra de endereço (ele já está guardado)
    params.delete('codigo');
    const resto = params.toString();
    try { history.replaceState(history.state, '', location.pathname + (resto ? '?' + resto : '') + location.hash); } catch (e) { /* opcional */ }
  }
  async function codigoConhecido() {
    const p = await Perfil.obter();
    return String((await Banco.lerConfig('codigoGrupo', '')) || (p && p.codigo) || '').trim();
  }
  function mostrarCampoCodigo(bloco, campo, focar) {
    $(bloco).classList.remove('oculto');
    if (focar) setTimeout(() => { $(campo).focus(); $(campo).select(); }, 50);
  }

  async function iniciarBoasVindas(motivo = 'novo') {
    const p = await Perfil.obter();
    $('bv-intro').textContent = motivo === 'saiu' && !Base.novo() ? 'Você saiu da conta neste celular. Entre com seu nome e senha, ou crie uma conta.' : INTRO[motivo] || INTRO.novo;
    $('bv-intro').classList.toggle('alerta-intro', motivo === 'excluida');
    Conta.modo = '';
    Conta.digitado = { criar: '', entrar: '' };
    $('bv-nome').value = motivo === 'migracao' ? (p.nomeServidor || p.nome || '') : motivo === 'sessao' ? ((Base.novo() && p.email) || p.nome || '') : '';
    $('bv-senha').value = '';
    $('bv-senha2').value = '';
    $('bv-zap').value = '';
    $('bv-email').value = '';
    $('bv-mostrar').checked = false;
    $('bv-senha').type = 'password';
    $('bv-senha2').type = 'password';
    const codigo = await codigoConhecido();
    $('bv-codigo').value = codigo;
    $('bv-bloco-codigo').classList.toggle('oculto', !!codigo);
    modoConta(motivo === 'sessao' || motivo === 'saiu' || (motivo === 'novo' && !codigo) ? 'entrar' : 'criar'); // VX2.3: sem o link do convite não dá para criar a conta
    podeSerSoChrome = await nadaGuardadoAqui(motivo, p).catch(() => false);
    renderAvisoChromeBoasVindas();
    mostrarTela('boas-vindas', { empilhar: false });
    entrarVersaoNova();
    if (podeSerSoChrome) Mudanca.avisarSemConta(codigo); // v28: abriu o link antigo num celular sem nada guardado
  }

  /** VX2: o que a pessoa digitou para entrar: o e-mail; ou, sem "@", o nome e sobrenome (contas que ainda não têm e-mail). '' = não serve. */
  function quemEntra(v) {
    if (String(v || '').includes('@')) return Base.novo() ? normalizarEmail(String(v).replace(/\s+/g, '')) : '';
    const nome = normalizarNome(v);
    return nomeValido(nome) ? nome : '';
  }
  function mensagemErroConta(e) {
    if (e instanceof Api.ErroRede) return 'Sem conexão com o servidor. Confira a internet e tente de novo.';
    if (e.codigo === 'codigo_invalido') return 'O código do grupo não confere. Digite o código que está no link do app (ou peça ao organizador).';
    if (e.codigo === 'senha_incorreta') return 'Senha incorreta. Se esqueceu, toque em “Esqueci minha senha”.';
    if (e.codigo === 'cadastro_em_analise' || e.codigo === 'conta_excluida') return e.message; // V7
    if (e.codigo === 'acao_desconhecida') return 'O servidor ainda está na versão antiga. Avise o organizador para atualizar o servidor.';
    return e.message;
  }

  $('bv-comecar').onclick = async () => {
    const criar = Conta.modo === 'criar';
    const nome = criar ? normalizarNome($('bv-nome').value) : quemEntra($('bv-nome').value);
    const senha = $('bv-senha').value;
    const codigo = $('bv-codigo').value.trim();
    const erro = (m) => { $('bv-erro').textContent = m; };
    erro('');
    if (criar && !nomeValido(nome)) return erro('Informe nome e sobrenome.');
    if (!criar && !nome) return erro($('bv-nome').value.includes('@') ? pelaConta().errado : pelaConta().falta);
    if (criar ? senha.length < 6 : !senha) return erro(criar ? 'A senha precisa ter pelo menos 6 letras ou números.' : 'Digite sua senha.'); // v27 (as senhas de antes continuam valendo)
    if (criar && senha !== $('bv-senha2').value) return erro('As duas senhas não estão iguais.');
    if (criar && !zapValido($('bv-zap').value)) return erro('Informe seu WhatsApp com DDD (ex.: (83) 99999-8888).');
    const email = normalizarEmail($('bv-email').value);
    if (criar && !email) return erro('Informe seu e-mail (ex.: nome@gmail.com).');
    if (!codigo) {
      mostrarCampoCodigo('bv-bloco-codigo', 'bv-codigo', true);
      return erro('Informe o código do grupo. Ele vem no link do app que o organizador mandou.');
    }
    if (!Api.urlConfigurada()) return erro('O app ainda não tem o endereço do servidor. Avise o organizador (arquivo config.js).');
    if (!navigator.onLine) return erro('Sem internet. Para criar a conta ou entrar, o celular precisa estar conectado.');

    const anterior = await Perfil.obter();
    const aparelhoId = (anterior && anterior.aparelhoId) || aparelhoNovo || (aparelhoNovo = novoId());
    const temp = { aparelhoId, codigo };
    const botao = $('bv-comecar');
    botao.disabled = true;
    botao.textContent = criar ? 'Criando a conta…' : 'Entrando…';
    try {
      const dados = { nome, senha, aparelho: await Aparelho.info() };
      if (criar) { dados.whatsapp = digitosZap($('bv-zap').value); dados.email = email; }
      const r = await Api.chamar(criar ? 'criarConta' : 'entrar', dados, { perfil: temp, tempoMs: 30000 });
      await concluirEntrada(r, anterior, temp, { criou: criar });
      if (criar) Video.oferecer(r.conta.nome); // v26: "Quer assistir a um vídeo de introdução?"
    } catch (e) {
      if (e.codigo === 'cadastro_em_analise') {
        // V7: quem foi excluído e se cadastrou de novo: o organizador precisa aprovar
        erro('');
        escolher(e.message, [{ valor: 'ok', texto: 'Entendi', classe: 'primario' }]);
        return;
      }
      erro(mensagemErroConta(e));
      if (e.codigo === 'codigo_invalido') mostrarCampoCodigo('bv-bloco-codigo', 'bv-codigo', true);
    } finally {
      botao.disabled = false;
      botao.textContent = criar ? 'Criar conta' : 'Entrar';
    }
  };

  async function limparDadosLocais() {
    await Banco.limpar('lancamentos');
    await Banco.limpar('arquivos');
    await Banco.limpar('veiculos');
    await Banco.limpar('registros');
    // v27: também o Radar, o histórico, os pedidos do 🐞, os avisos de grupos e os compartilhamentos (ficavam para a próxima pessoa)
    for (const k of ['desde', 'ultimaSync', 'ultimoErro', 'iaLimite', 'grupos', 'lugares', 'contasFixas', 'radar', 'radarFiltros', 'histCache', 'histEventos',
      'melhoriasPendentes', 'pedidosRespondidos', 'avisosPedidosVistos', 'pedidosVistos', 'gruposSaidas', 'compartilhamentos', 'compartilhamentosPendentes',
      'consumoFechado', 'carimbo', 'epoca', 'temRecusados', 'versoesApp', 'vistosPorEnviar', 'vistosNaConta']) await Banco.apagar('config', k);
    Historico.esquecer();
    Lugares.invalidar();
    ContasFixas.invalidar(); // v20
  }

  /** v28: veio do app antigo com o passe: entra na conta sem digitar nada. */
  async function entrarComPasse(passe) {
    const anterior = await Perfil.obter(), aparelhoId = (anterior && anterior.aparelhoId) || aparelhoNovo || (aparelhoNovo = novoId());
    const r = await Api.chamar('entrarComPasse', { passe, aparelho: await Aparelho.info() }, { perfil: { aparelhoId, codigo: '' }, tempoMs: 30000 });
    await concluirEntrada(r, anterior, { aparelhoId, codigo: r.codigo }, { passe: true });
    return r;
  }
  /** O passe não valeu: a tela de sempre, já em "Já tenho conta", com o motivo. */
  async function entrarComSenha(motivo) {
    await iniciarBoasVindas('novo');
    modoConta('entrar');
    if (motivo) { $('bv-intro').textContent = motivo; $('bv-intro').classList.add('alerta-intro'); }
  }

  async function concluirEntrada(r, anterior, temp, { criou = false, passe = false } = {}) {
    const contaAnterior = anterior && anterior.contaId;
    if (contaAnterior && contaAnterior !== r.conta.id) {
      // outra pessoa entrando neste celular: os dados da conta anterior saem daqui (continuam no servidor).
      // v17: o que ela ainda não enviou fica guardado neste celular, separado, e volta quando ela entrar de novo aqui.
      await Sync.esperarParar();
      await Sync.guardarDaConta(contaAnterior);
      await limparDadosLocais();
    }
    // v17: a conta que está entrando tinha coisas guardadas neste celular? voltam agora (e vão na sincronização)
    try { await Sync.restaurarDaConta(r.conta.id); } catch (e) { /* fica guardado para a próxima vez */ }
    await Banco.gravarConfig('codigoGrupo', temp.codigo);
    await Perfil.salvar({
      aparelhoId: temp.aparelhoId, codigo: temp.codigo, token: r.token, contaId: r.conta.id, nome: r.conta.nome,
      criadoEm: (anterior && anterior.criadoEm) || Date.now(), entrouEm: Date.now(),
      whatsapp: r.whatsapp || '', precisaWhatsapp: !!r.precisaWhatsapp, organizador: !!r.organizador,
      email: r.email || '', precisaEmail: r.precisaEmail === true, // servidor de antes da V5 não manda: sem aviso
      servidorAntigo: r.precisaWhatsapp === undefined
    });
    await Banco.gravarConfig('versaoVista', passe ? '27' : VERSAO_DO_APP); // quem acabou de entrar não precisa ver o "O que há de novo" (v28: quem veio do app antigo vê, quando abrir instalado)
    // v24: cliente novo neste celular: "Usar os dados móveis também" já vem marcado (quem já usava continua como estava)
    try { if (!anterior && localStorage.getItem(Base.chave('dadosMoveis')) === null) Sync.definirDadosMoveis(true); } catch (e) { /* opcional */ }
    if (r.listas && r.listas.categorias && r.listas.categorias.length) await Banco.gravarConfig('listas', r.listas);
    await receberVersoes(r.versoes); // VX2
    await Mudanca.receber(r.mudanca); // v28
    await Banco.gravarConfig('desde', 0);
    await Banco.apagar('config', 'ultimoErro');
    try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch (e) { /* opcional */ }
    pedidosSenha = [];
    if (passe) { Sync.sincronizar(Sync.automatico() ? {} : { somenteBaixar: true }); return; } // v28: quem mostra a tela é a chegada (mudanca.js); as permissões vêm depois de instalar
    exibirInicio();
    if (!criou) toast(`Olá, ${r.conta.nome.split(' ')[0]}!`); // v26: quem acabou de criar a conta vê o convite do vídeo
    // traz o histórico da conta (no Wi-Fi também envia o que estiver pendente neste celular)
    Sync.sincronizar(Sync.automatico() ? {} : { somenteBaixar: true });
    if (r.organizador) buscarPedidos(true);
    if (!Base.antiga) await Permissoes.primeiraVez({ nome: r.conta.nome }); // VX2: câmera, microfone e localização, todas de uma vez
    talvezPedirEmail();
  }

  // ------------------------------------------------------------------
  //  Esqueci minha senha: o organizador manda um código pelo WhatsApp
  // ------------------------------------------------------------------
  const Esqueci = { nome: '', grupo: '' };

  function erroEsqueci(m) { $('es-erro').textContent = m || ''; }
  function renderContatoOrganizador(org, quem) {
    const el = $('es-org');
    if (org && org.whatsapp) {
      const msg = String(quem).includes('@') ? `Oi! Pedi um código para trocar a minha senha do Controle de Gastos. O e-mail da minha conta é ${quem}`
        : `Oi! Aqui é ${quem || 'do grupo'}. Pedi um código para trocar a minha senha do Controle de Gastos.`;
      el.innerHTML = `<a class="botao zap grande" target="_blank" rel="noopener" href="${esc(linkZap(org.whatsapp, msg))}">💬 Falar com o organizador no WhatsApp</a>` +
        `<small class="dica">Se o código demorar, mande uma mensagem: o organizador (${esc(org.nome)}) pode não estar com o app aberto.</small>`;
    } else {
      el.innerHTML = '<small class="dica">Se o código demorar, avise o organizador do grupo.</small>';
    }
  }
  function abrirEsqueci() {
    const P = pelaConta();
    document.querySelector('label[for="es-nome"]').textContent = P.rotulo;
    $('es-passo1').querySelector('.dica-grande').innerHTML = `Digite o ${Base.novo() ? 'e-mail' : 'nome e sobrenome'} da sua conta e toque em <b>Pedir código</b>. O organizador vai mandar um código de 6 números para o seu WhatsApp.`;
    $('es-nome').nextElementSibling.classList.toggle('oculto', !Base.novo());
    $('es-nome').placeholder = P.exemplo;
    $('es-nome').setAttribute('inputmode', P.teclado);
    $('es-nome').value = $('bv-nome').value.trim();
    $('es-grupo').value = $('bv-codigo').value.trim();
    $('es-bloco-grupo').classList.toggle('oculto', !!$('es-grupo').value);
    $('es-passo1').classList.remove('oculto');
    $('es-passo2').classList.add('oculto');
    ['es-cod', 'es-senha', 'es-senha2'].forEach((id) => { $(id).value = ''; });
    $('es-mostrar').checked = false;
    $('es-senha').type = $('es-senha2').type = 'password';
    $('es-org').innerHTML = '';
    erroEsqueci('');
    mostrarTela('senha');
  }
  $('bv-esqueci').onclick = () => abrirEsqueci();
  $('es-voltar').onclick = () => voltar();
  $('es-mostrar').onchange = () => { $('es-senha').type = $('es-senha2').type = $('es-mostrar').checked ? 'text' : 'password'; };
  ['es-nome', 'es-grupo'].forEach((id) => $(id).addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('es-pedir').click(); } }));
  ['es-cod', 'es-senha', 'es-senha2'].forEach((id) => $(id).addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('es-trocar').click(); } }));

  async function aparelhoParaConta() {
    const anterior = await Perfil.obter();
    return { anterior, aparelhoId: (anterior && anterior.aparelhoId) || aparelhoNovo || (aparelhoNovo = novoId()) };
  }

  async function pedirCodigo() {
    const nome = quemEntra($('es-nome').value);
    const grupo = $('es-grupo').value.trim();
    erroEsqueci('');
    if (!nome) return erroEsqueci($('es-nome').value.includes('@') ? pelaConta().errado : pelaConta().falta);
    if (!grupo) {
      mostrarCampoCodigo('es-bloco-grupo', 'es-grupo', true);
      return erroEsqueci('Informe o código do grupo. Ele vem no link do app que o organizador mandou.');
    }
    if (!Api.urlConfigurada()) return erroEsqueci('O app ainda não tem o endereço do servidor. Avise o organizador (arquivo config.js).');
    if (!navigator.onLine) return erroEsqueci('Sem internet. Conecte o celular para pedir o código.');
    const { aparelhoId } = await aparelhoParaConta();
    const botao = $('es-pedir');
    botao.disabled = true;
    botao.textContent = 'Pedindo…';
    try {
      const r = await Api.chamar('pedirCodigoSenha', { nome }, { perfil: { aparelhoId, codigo: grupo }, tempoMs: 30000 });
      Esqueci.nome = nome;
      Esqueci.grupo = grupo;
      const quem = r.organizador ? `O organizador (${esc(r.organizador.nome)})` : 'O organizador';
      $('es-info').innerHTML = `<b>Pedido enviado!</b> ${quem} vai mandar um código de 6 números para o seu WhatsApp` +
        `${r.whatsappFinal ? ` terminado em <b>${esc(r.whatsappFinal)}</b>` : ''}. Quando chegar, digite abaixo e crie a senha nova.`;
      $('es-passo1').classList.add('oculto');
      $('es-passo2').classList.remove('oculto');
      renderContatoOrganizador(r.organizador, nome);
      setTimeout(() => $('es-cod').focus(), 50);
    } catch (e) {
      if (e.codigo === 'codigo_invalido') {
        mostrarCampoCodigo('es-bloco-grupo', 'es-grupo', true);
        erroEsqueci('O código do grupo não confere. Digite o código que está no link do app (ou peça ao organizador).');
      } else {
        erroEsqueci(mensagemErroGeral(e));
      }
      if (e.dados && e.dados.organizador !== undefined) renderContatoOrganizador(e.dados.organizador, nome);
    } finally {
      botao.disabled = false;
      botao.textContent = 'Pedir código';
    }
  }
  $('es-pedir').onclick = () => pedirCodigo();
  $('es-pedir-de-novo').onclick = () => {
    $('es-passo2').classList.add('oculto');
    $('es-passo1').classList.remove('oculto');
    erroEsqueci('');
  };
  $('es-trocar').onclick = async () => {
    const codigo = $('es-cod').value.replace(/\D/g, '');
    const senha = $('es-senha').value;
    erroEsqueci('');
    if (codigo.length !== 6) return erroEsqueci('Digite o código de 6 números que chegou no seu WhatsApp.');
    if (senha.length < 6) return erroEsqueci('A senha nova precisa ter pelo menos 6 letras ou números.');
    if (senha !== $('es-senha2').value) return erroEsqueci('As duas senhas não estão iguais.');
    if (!navigator.onLine) return erroEsqueci('Sem internet. Conecte o celular e tente de novo.');
    const { anterior, aparelhoId } = await aparelhoParaConta();
    const temp = { aparelhoId, codigo: Esqueci.grupo };
    const botao = $('es-trocar');
    botao.disabled = true;
    botao.textContent = 'Trocando a senha…';
    try {
      const r = await Api.chamar('redefinirSenha', { nome: Esqueci.nome, codigoSenha: codigo, senhaNova: senha, aparelho: await Aparelho.info() },
        { perfil: temp, tempoMs: 30000 });
      await concluirEntrada(r, anterior, temp);
      toast('Senha nova criada. Você já entrou na sua conta.', 4500);
    } catch (e) {
      erroEsqueci(mensagemErroGeral(e));
    } finally {
      botao.disabled = false;
      botao.textContent = 'Trocar a senha e entrar';
    }
  };

  // ------------------------------------------------------------------
  //  WhatsApp das contas antigas (obrigatório a partir da V2)
  // ------------------------------------------------------------------
  mascaraZap($('zap-numero'));
  function abrirTelaWhatsapp() {
    $('zap-numero').value = '';
    $('zap-erro').textContent = '';
    mostrarTela('whatsapp', { empilhar: false });
  }
  async function salvarWhatsapp(numero) {
    const r = await Api.chamar('salvarWhatsapp', { whatsapp: digitosZap(numero) }, { tempoMs: 20000 });
    const p = await Perfil.obter();
    p.whatsapp = r.whatsapp || digitosZap(numero);
    p.precisaWhatsapp = false;
    await Perfil.salvar(p);
    return p;
  }
  $('zap-numero').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('zap-salvar').click(); } });
  $('zap-salvar').onclick = async () => {
    const v = $('zap-numero').value;
    $('zap-erro').textContent = '';
    if (!zapValido(v)) { $('zap-erro').textContent = 'Informe o WhatsApp com DDD (ex.: (83) 99999-8888).'; return; }
    const botao = $('zap-salvar');
    botao.disabled = true;
    try {
      await salvarWhatsapp(v);
      toast('WhatsApp salvo. Obrigado!');
      exibirInicio();
    } catch (e) {
      if (e.codigo === 'sessao_invalida') { iniciarBoasVindas('sessao'); return; }
      $('zap-erro').textContent = mensagemErroGeral(e);
    } finally {
      botao.disabled = false;
    }
  };

  // ------------------------------------------------------------------
  //  Organizador: pedidos de senha nova (código para mandar pelo WhatsApp)
  // ------------------------------------------------------------------
  function textoCodigo(pd) {
    const v = new Date(pd.validoAte);
    return `Olá, ${primeiroNome(pd.nome)}! Aqui é do Controle de Gastos. Seu código para criar uma senha nova é *${pd.codigo}*.\n` +
      `Digite no app, na tela "Esqueci minha senha". O código vale até ${v.toLocaleDateString('pt-BR')} às ` +
      `${v.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}.`;
  }
  async function buscarPedidos(forcar = false) {
    if (removido) return;
    const p = await Perfil.obter();
    if (!p || !p.token || !p.organizador || !navigator.onLine || !Api.urlConfigurada()) return;
    if (!forcar && Date.now() - ultimaBuscaPedidos < 60000) return;
    ultimaBuscaPedidos = Date.now();
    let r;
    try { r = await Api.chamar('pedidosSenha', {}, { tempoMs: 20000 }); } catch (e) { return; }
    const antes = JSON.stringify(pedidosSenha);
    pedidosSenha = Array.isArray(r.pedidos) ? r.pedidos : [];
    if (r.organizador === false) {
      const atual = await Perfil.obter();
      if (atual && atual.organizador) { atual.organizador = false; await Perfil.salvar(atual); }
    }
    if (JSON.stringify(pedidosSenha) !== antes && naPrincipal()) renderInicio();
  }

  // ------------------------------------------------------------------
  //  Tela inicial
  // ------------------------------------------------------------------
  function descricaoLanc(l) {
    const nota = l.origem === 'foto';
    const arq = l.origem === 'arquivo'; // v18
    let desc = l.descricao || (l.itens && l.itens.length ? l.itens.filter(i => !ehDesconto(i)).map(i => i.nome).filter(Boolean).join(', ') : '');
    if (!desc) {
      desc = l.status === 'aguardando_ia' ? (arq ? 'Arquivo aguardando leitura' : nota ? 'Nota aguardando leitura' : 'Áudio aguardando interpretação')
        : l.status === 'erro_ia' ? (arq ? 'Arquivo não lido' : nota ? 'Nota não lida' : 'Áudio não interpretado') : (l.categoria || 'Lançamento');
    }
    return desc;
  }
  /** "hoje, 20:37", "ontem, 18:02" ou "17/11" (com a hora, quando ela é conhecida). */
  function quandoCurto(ms, comHora) {
    if (!ms) return '';
    const k = chaveDia(ms);
    const ontem = chaveDia(Date.now() - 86400000);
    if (k === chaveDia(Date.now())) return comHora ? 'hoje, ' + hora(ms) : 'hoje';
    if (k === ontem) return comHora ? 'ontem, ' + hora(ms) : 'ontem';
    const d = new Date(ms);
    return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0');
  }
  /** V11: o que falta num lançamento (campos do formulário: valor, descrição, categoria e forma de pagamento). */
  function faltaNoLancamento(l) {
    const falta = [];
    if (!(Number(l.valorTotal) > 0)) falta.push('valor');
    if (!String(l.descricao || '').trim() && !(l.itens || []).length) falta.push('descricao');
    if (!l.categoria) falta.push('categoria');
    if (!l.meioPagamento) falta.push('meio');
    return falta;
  }
  const CAMPO_FALTA_L = { valor: 'f-valor', descricao: 'f-desc', categoria: 'f-cat', meio: 'f-meio' };
  const NOME_FALTA_L = { valor: 'o valor', descricao: 'a descrição', categoria: 'a categoria', meio: 'a forma de pagamento' };
  /** V11: no "Revisar", o que falta fica marcado (só ali). */
  function marcarFaltandoLanc() {
    if (!$('f-valor')) return;
    if (Form.modo !== 'revisar') { // fora do Revisar não marca nada (limpa o que tiver ficado)
      document.querySelectorAll('#tela-form .falta').forEach(e => e.classList.remove('falta'));
      document.querySelectorAll('#tela-form .falta-txt').forEach(e => e.remove());
      return;
    }
    const x = { valorTotal: lerValor($('f-valor').value), descricao: $('f-desc').value, itens: lerItensForm(), categoria: $('f-cat').value, meioPagamento: $('f-meio').value };
    const falta = faltaNoLancamento(x);
    Object.keys(CAMPO_FALTA_L).forEach((k) => {
      const el = $(CAMPO_FALTA_L[k]);
      const marcar = falta.includes(k);
      el.classList.toggle('falta', marcar);
      const ao = el.nextElementSibling && el.nextElementSibling.classList.contains('falta-txt') ? el.nextElementSibling : null;
      if (marcar && !ao) el.insertAdjacentHTML('afterend', '<small class="falta-txt">⚠️ Falta preencher</small>');
      if (!marcar && ao) ao.remove();
    });
    const resumo = $('f-falta-resumo');
    if (resumo) {
      const nomes = falta.map(k => NOME_FALTA_L[k]);
      resumo.innerHTML = nomes.length ? `<b>Falta ${nomes.length === 1 ? '1 coisa' : nomes.length + ' coisas'}:</b> ` +
        esc(nomes.length > 1 ? nomes.slice(0, -1).join(', ') + ' e ' + nomes[nomes.length - 1] : nomes[0]) + '.' : '';
    }
  }
  function cartao(l, anexos) {
    const fotos = anexos.filter(a => a.tipo === 'foto').length;
    const temAudio = l.origem === 'voz';
    const nota = l.origem === 'foto' || l.origem === 'arquivo';
    const desc = descricaoLanc(l);
    const meta = [hora(l.dataHora), l.categoria, l.meioPagamento].filter(Boolean).join(' · ');
    const selos = [];
    if (l.status === 'revisar') {
      const falta = faltaNoLancamento(l).length; // V11
      selos.push(`<span class="selo revisar">Revisar${falta ? ' · falta ' + falta : ''}</span>`);
    }
    if (l.status === 'confirmado' && /^(IA|SEFAZ|XML)$/.test(l.alteradoPor || '') && (l.origem === 'voz' || l.origem === 'foto' || l.origem === 'arquivo')) {
      selos.push('<span class="selo ia" title="Lido pela IA, sem faltar nada">✨ IA</span>'); // V11: entrou direto, sem revisar
    }
    if (l.status === 'aguardando_ia') selos.push(`<span class="selo aguardando">${nota ? 'Aguardando leitura' : 'Aguardando IA'}</span>`);
    if (l.status === 'erro_ia') selos.push('<span class="selo erro">Preencher</span>');
    // v17: sem a etiqueta "Na fila" (o envio fica em segundo plano)
    const icones = (l.origem === 'arquivo' ? '📄 ' : nota ? `🧾${fotos > 1 ? fotos : ''} ` : fotos ? `📷${fotos > 1 ? fotos : ''} ` : '') + (temAudio ? '🎤 ' : '') + (l.lat != null ? '📍' : '');
    return `<div class="cartao" data-id="${esc(l.id)}">
      <div><div class="desc">${esc(desc)}</div><div class="meta">${esc(meta)} ${icones}</div></div>
      <div class="direita"><span class="valor">${l.valorTotal != null ? brl(l.valorTotal) : '—'}</span>${selos.join('')}</div>
    </div>`;
  }

  /** V14: 'pedir' | 'bloqueada' | '' (o Administrador ligou os avisos neste celular e este app ainda não pode notificar). */
  function permissaoAvisosAdmin() {
    try {
      if (localStorage.getItem(Base.chave('adm_avisos')) !== '1' || !('Notification' in window)) return '';
      if (Notification.permission === 'granted') return '';
      return Notification.permission === 'denied' ? 'bloqueada' : 'pedir';
    } catch (e) { return ''; }
  }
  function alerta(cor, texto, botao, acao) {
    return `<div class="alerta-caixa ${cor}"><span>${esc(texto)}</span>${botao ? `<button class="botao pequeno" data-acao="${acao}">${esc(botao)}</button>` : ''}</div>`;
  }

  // ------------------------------------------------------------------
  //  V15: filtro do extrato (tela Lançamentos). Fica até limpar ou fechar o app.
  // ------------------------------------------------------------------
  // V16: o filtro do extrato (Lançamentos) e o do veículo usam a mesma folha (App.folhaFiltro).
  // Período: uma escolha (ou Personalizado, com De e Até digitados). Mostrar: dá para marcar mais de um;
  // marcando todos (ou nenhum), volta para "Tudo".
  const EXT = { periodo: 0, de: '', ate: '', tipos: [] };
  const EXT_TIPOS = [['lancamentos', '🧾', 'Lançamentos', 'lançamentos'], ['veiculos', '🚗', 'Veículos', 'veículos'], ['grupos', '👥', 'Grupos', 'grupos']];
  const EXT_PERIODOS = [[30, '30 dias'], [60, '60 dias'], [90, '90 dias']];
  function isoParaBR(iso) { return iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : ''; }
  /** {desde, ate} (ms) do período: unidade 'dias' ou 'meses'; 'pers' usa de/até (datas iso). */
  function limitesFiltro(F, unidade = 'dias') {
    if (!F.periodo) return { desde: 0, ate: 0 };
    if (F.periodo === 'pers') {
      const a = F.de ? new Date(F.de + 'T00:00:00').getTime() : 0;
      const b = F.ate ? new Date(F.ate + 'T23:59:59.999').getTime() : 0;
      return { desde: a, ate: b };
    }
    const d = new Date(); d.setHours(0, 0, 0, 0);
    if (unidade === 'meses') d.setMonth(d.getMonth() - Number(F.periodo)); else d.setDate(d.getDate() - Number(F.periodo) + 1);
    return { desde: d.getTime(), ate: 0 };
  }
  function filtroAtivo(F) { return !!F.periodo || (F.tipos && F.tipos.length > 0); }
  function qtdFiltros(F) { return (F.periodo ? 1 : 0) + (F.tipos && F.tipos.length ? 1 : 0) + (F.busca ? 1 : 0); }
  function juntarE(l) { return l.length < 2 ? (l[0] || '') : l.slice(0, -1).join(', ') + ' e ' + l[l.length - 1]; }
  /** "lançamentos e veículos, de 01/11/2026 a 30/11/2026" */
  function textoFiltro(F, tipos, unidade = 'dias') {
    const partes = [];
    if (F.tipos && F.tipos.length) partes.push(juntarE(tipos.filter(t => F.tipos.includes(t[0])).map(t => t[3])));
    if (F.periodo === 'pers') {
      if (F.de && F.ate) partes.push(`de ${isoParaBR(F.de)} a ${isoParaBR(F.ate)}`);
      else if (F.de) partes.push(`a partir de ${isoParaBR(F.de)}`);
      else if (F.ate) partes.push(`até ${isoParaBR(F.ate)}`);
    } else if (F.periodo) {
      const n = Number(F.periodo);
      partes.push(unidade === 'meses' ? (n === 1 ? 'último mês' : `últimos ${n} meses`) : `últimos ${n} dias`);
    }
    return partes.join(', ');
  }
  function botaoFiltrarHtml(F, dataAttr) {
    const n = qtdFiltros(F);
    return `<button type="button" class="bt-filtrar${n ? ' on' : ''}" ${dataAttr}>🔎 Filtrar${n ? `<span class="n">${n}</span>` : ''}</button>`;
  }
  function avisoFiltroHtml(F, tipos, unidade, dataLimpar) {
    return filtroAtivo(F) ? `<div class="ext-aviso"><span>Mostrando só: ${esc(textoFiltro(F, tipos, unidade))}</span><button type="button" ${dataLimpar}>Limpar filtro</button></div>` : '';
  }
  /**
   * Folha "Filtrar". opts: { titulo, estado {periodo, de, ate, tipos[]}, periodos [[valor, texto]], tipos [[chave, emoji, nome, nomeMinusculo]],
   *   tiposPrimeiro, nota, aoAplicar(estado) }
   */
  function folhaFiltro(opts) {
    const R = { periodo: opts.estado.periodo || 0, de: opts.estado.de || '', ate: opts.estado.ate || '', tipos: (opts.estado.tipos || []).slice() };
    const txt = { de: isoParaBR(R.de), ate: isoParaBR(R.ate) };
    const secPeriodo = () => '<div class="folha-sec">Período</div><div class="chips-f">' +
      opts.periodos.concat([[0, 'Todos'], ['pers', '📅 Personalizado']]).map(([v, t]) =>
        `<button type="button" class="chip${R.periodo === v ? ' on' : ''}" data-ff-per="${v}">${t}</button>`).join('') + '</div>' +
      (R.periodo === 'pers' ? '<div class="de-ate">' +
        `<div><label for="ff-de">De</label><input id="ff-de" inputmode="numeric" autocomplete="off" placeholder="dd/mm/aaaa" maxlength="10" value="${esc(txt.de)}"></div>` +
        `<div><label for="ff-ate">Até</label><input id="ff-ate" inputmode="numeric" autocomplete="off" placeholder="dd/mm/aaaa" maxlength="10" value="${esc(txt.ate)}"></div></div>` : '');
    const secTipos = () => '<div class="folha-sec">Mostrar</div><div class="chips-f">' +
      `<button type="button" class="chip${R.tipos.length ? '' : ' on'}" data-ff-tipo="">Tudo</button>` +
      opts.tipos.map(([k, em, nome]) => `<button type="button" class="chip${R.tipos.includes(k) ? ' on' : ''}" data-ff-tipo="${k}">${em} ${nome}</button>`).join('') + '</div>' +
      '<p class="sub ff-dica">Dá para marcar mais de um. Marcando todos, volta para <b>Tudo</b>.</p>';
    const corpo = () => (opts.tiposPrimeiro ? secTipos() + secPeriodo() : secPeriodo() + secTipos());
    const temBusca = opts.busca != null; // v20: a busca da tela Lançamentos
    abrirDialogo('<div class="fundo-dialogo folha-fundo" id="ff-fundo"><div class="dialogo g-folha ff-folha" role="dialog" aria-label="Filtrar">' +
      `<div class="puxador" aria-hidden="true"></div><h3>${esc(opts.titulo || 'Filtrar')}</h3>` +
      (temBusca ? '<div class="folha-sec">🔎 Buscar</div>' +
        `<input id="ff-busca" class="ff-busca" type="search" placeholder="Lugar, descrição, item da nota ou categoria" autocomplete="off" enterkeyhint="search" value="${esc(opts.busca)}" aria-label="Buscar nos lançamentos">` +
        '<p class="sub ff-dica">Procura no lugar, na descrição, nos itens das notas e na categoria.</p>' : '') +
      `<div id="ff-chips">${corpo()}</div>` +
      '<p class="erro" id="ff-erro"></p>' +
      (opts.nota ? `<p class="sub ext-nota">${esc(opts.nota)}</p>` : '') +
      '<div class="botoes"><button class="botao" type="button" id="ff-limpar">Limpar</button><button class="botao primario" type="button" id="ff-pronto">Pronto</button></div></div></div>',
    () => { /* só fecha */ }, { fora: true });
    const U = () => Veiculos._util;
    const mascarar = () => ['ff-de', 'ff-ate'].forEach((id) => { const el = $(id); if (el) U().mascaraData(el); });
    const redesenhar = () => { $('ff-chips').innerHTML = corpo(); mascarar(); };
    mascarar();
    $('ff-chips').addEventListener('input', (e) => {
      if (e.target.id === 'ff-de') txt.de = e.target.value;
      if (e.target.id === 'ff-ate') txt.ate = e.target.value;
      $('ff-erro').textContent = '';
    });
    $('ff-chips').addEventListener('click', (e) => {
      const p = e.target.closest('[data-ff-per]');
      const t = e.target.closest('[data-ff-tipo]');
      if (p) {
        const v = p.dataset.ffPer;
        R.periodo = v === 'pers' ? 'pers' : Number(v);
        redesenhar();
        if (R.periodo === 'pers' && !txt.de) setTimeout(() => { const el = $('ff-de'); if (el) el.focus(); }, 60);
      } else if (t) {
        const k = t.dataset.ffTipo;
        if (!k) R.tipos = [];
        else if (R.tipos.includes(k)) R.tipos = R.tipos.filter(x => x !== k);
        else R.tipos.push(k);
        if (R.tipos.length >= opts.tipos.length) R.tipos = []; // marcou todos: volta para "Tudo"
        redesenhar();
      }
    });
    $('ff-limpar').onclick = () => { fecharDialogo(); opts.aoAplicar(Object.assign({ periodo: 0, de: '', ate: '', tipos: [] }, temBusca ? { busca: '' } : {})); };
    if (temBusca) $('ff-busca').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('ff-pronto').click(); } });
    $('ff-pronto').onclick = () => {
      if (R.periodo === 'pers') {
        const de = txt.de.trim() ? U().lerDataDigitada(txt.de) : '';
        const ate = txt.ate.trim() ? U().lerDataDigitada(txt.ate) : '';
        if ((txt.de.trim() && !de) || (txt.ate.trim() && !ate)) { $('ff-erro').textContent = 'Confira a data (dd/mm/aaaa).'; return; }
        if (!de && !ate) { $('ff-erro').textContent = 'Digite a data de início, a de fim, ou as duas.'; return; }
        R.de = de; R.ate = ate;
        if (de && ate && de > ate) { R.de = ate; R.ate = de; }
      } else { R.de = ''; R.ate = ''; }
      const busca = temBusca ? $('ff-busca').value.replace(/\s+/g, ' ').trim() : undefined;
      fecharDialogo();
      opts.aoAplicar(Object.assign({ periodo: R.periodo, de: R.de, ate: R.ate, tipos: R.tipos.slice() }, temBusca ? { busca } : {}));
    };
  }

  function filtrarExtrato(itens) {
    const { desde, ate } = limitesFiltro(EXT, 'dias');
    return itens.filter(x => (!desde || x.quando >= desde) && (!ate || x.quando <= ate) && (!EXT.tipos.length || EXT.tipos.includes(x.fonte)));
  }
  function desenharFiltrosExtrato() {
    $('ext-filtros').innerHTML = botaoFiltrarHtml(Object.assign({ busca: BUSCA.texto.trim() }, EXT), 'data-ext="abrir"');
    $('ext-aviso').innerHTML = avisoFiltroHtml(EXT, EXT_TIPOS, 'dias', 'data-ext="limpar"');
    // v20: a busca fica dentro do Filtrar; enquanto houver uma busca, ela aparece aqui (com o ✕ para limpar)
    const q = BUSCA.texto.trim();
    trocarHtml($('ext-buscando'), q ? `<div class="busca-ativa"><button type="button" class="txt" data-ext="abrir">🔎 ${esc(q)}</button>` +
      '<button type="button" class="x" data-ext="busca-limpar" aria-label="Limpar a busca">✕</button></div>' : '');
  }
  function abrirFiltroExtrato() {
    folhaFiltro({
      titulo: 'Filtrar', estado: EXT, periodos: EXT_PERIODOS, tipos: EXT_TIPOS, busca: BUSCA.texto, // v20: a busca entra aqui
      nota: 'Veículos: todos os gastos dos veículos (abastecimentos, manutenções e despesas). Grupos: o que você pagou nos grupos.',
      aoAplicar: (F) => { BUSCA.texto = F.busca != null ? F.busca : BUSCA.texto; delete F.busca; Object.assign(EXT, F); window.scrollTo(0, 0); renderInicio(); }
    });
  }

  // v17: a montagem da tela principal. Só a última montagem escreve na tela (a sincronização e o "voltar" podem pedir
  // ao mesmo tempo); o extrato só é montado na tela Lançamentos, aos poucos (100 de cada vez, o resto ao rolar),
  // e só é montado de novo se alguma coisa mudou.
  let montagemInicio = 0;
  let tempoInicioMs = null; // "Velocidade deste celular" (Configurações › Informações)
  const LOTE_EXTRATO = 100;
  const EXTRATO = { assinatura: '', itens: [], porLanc: {}, pos: 0, dia: '', observador: null };
  const htmlEscrito = new Map();
  /** Só troca o conteúdo se mudou (não reinicia animações nem mexe na rolagem à toa). */
  function trocarHtml(el, html) {
    if (!el) return;
    if (htmlEscrito.get(el) === html && el.innerHTML) return;
    el.innerHTML = html;
    htmlEscrito.set(el, html);
  }
  // v19: a busca da tela Lançamentos (lugar, descrição, itens das notas, o que foi falado e o endereço)
  const BUSCA = { texto: '', relogio: null };
  const VISTA = { v: 'lista' }; // v20: 'lista' ou 'cal' (fica guardado no celular)
  const normBusca = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  function buscarNoExtrato(itens, termo) {
    const q = normBusca(termo).trim();
    if (!q) return itens;
    const tem = (t) => normBusca(t).includes(q);
    const marca = (t) => { // o pedaço achado em destaque
      const n = normBusca(t); const i = n.indexOf(q);
      return i < 0 ? esc(t) : esc(t.slice(0, i)) + '<mark>' + esc(t.slice(i, i + q.length)) + '</mark>' + esc(t.slice(i + q.length));
    };
    return itens.filter((x) => {
      x.achou = '';
      if (x.l) {
        const l = x.l;
        if (tem(l.descricao) || tem(l.categoria) || tem(l.meioPagamento) || tem(l.banco)) return true;
        if (tem(l.estabelecimento)) { if (normBusca(l.descricao) !== normBusca(l.estabelecimento)) x.achou = '📍 ' + marca(l.estabelecimento); return true; }
        const it = (l.itens || []).find(i => tem(i.nome));
        if (it) { x.achou = '🧾 item: ' + marca(it.nome) + (it.valor != null ? ` (${brl(it.valor)})` : ''); return true; }
        if (tem(l.transcricao)) { x.achou = '🎤 no que foi falado'; return true; }
        if (tem(l.endereco)) { x.achou = '📍 ' + marca(l.endereco); return true; }
        return false;
      }
      const txt = String(x.resumo || '') + ' ' + String(x.html || '').replace(/<[^>]+>/g, ' ');
      return tem(txt);
    });
  }
  function assinaturaDoExtrato(itensExt, porLanc) {
    const partes = [JSON.stringify(EXT), BUSCA.texto, chaveDia(Date.now()), itensExt.length];
    for (const x of itensExt) {
      if (x.l) {
        const a = porLanc[x.l.id] || [];
        partes.push(x.l.id + '|' + (x.l.alteradoEm || 0) + '|' + (x.l.status || '') + '|' + x.l.valorTotal + '|' + a.length);
      } else partes.push(x.html);
    }
    return partes.join('\n');
  }
  function htmlDoLote(fim) {
    let html = '';
    const E = EXTRATO;
    for (; E.pos < fim && E.pos < E.itens.length; E.pos++) {
      const x = E.itens[E.pos];
      const k = chaveDia(x.quando);
      if (k !== E.dia) { E.dia = k; html += `<div class="dia">${esc(rotuloDia(x.quando))}</div>`; }
      let h = x.l ? cartao(x.l, E.porLanc[x.l.id] || []) : x.html;
      // v19: onde a busca achou (dentro do cartão, embaixo da descrição)
      if (x.achou && BUSCA.texto) h = h.replace(/(<div class="meta">[\s\S]*?<\/div>)/, `$1<div class="achou-linha">${x.achou}</div>`);
      html += h;
    }
    return html;
  }
  /** Põe mais um lote no fim do extrato (chamado ao rolar perto do fim). */
  function maisExtrato() {
    const E = EXTRATO;
    const fim = $('extrato-fim');
    if (!fim || E.pos >= E.itens.length) return false;
    fim.insertAdjacentHTML('beforebegin', htmlDoLote(E.pos + LOTE_EXTRATO));
    if (E.pos >= E.itens.length) { if (E.observador) E.observador.disconnect(); fim.remove(); }
    return true;
  }
  /** v17: ao voltar para a lista no mesmo lugar, monta os lotes que faltam até a posição guardada. */
  function extratoAte(y) {
    if (telaAtual !== 'lancamentos') return;
    let voltas = 0;
    while (document.documentElement.scrollHeight < y + window.innerHeight + 200 && voltas++ < 200) {
      if (!maisExtrato()) break;
    }
  }
  function montarExtrato(itens, itensExt, porLanc) {
    const lista = $('lista');
    const E = EXTRATO;
    if (!itens.length) {
      E.assinatura = '';
      trocarHtml(lista, '<div class="vazio">Nenhum lançamento ainda.<br>Toque no <b>+</b> lá embaixo para lançar seu primeiro gasto (por voz, foto ou texto).</div>');
      return;
    }
    if (!itensExt.length) {
      E.assinatura = '';
      trocarHtml(lista, BUSCA.texto.trim() ? `<div class="vazio">Nada encontrado para “${esc(BUSCA.texto.trim())}”${filtroAtivo(EXT) ? ' com esse filtro' : ''}.</div>`
        : '<div class="vazio">Nada aqui com esse filtro.</div>');
      return;
    }
    const assinatura = assinaturaDoExtrato(itensExt, porLanc);
    if (assinatura === E.assinatura && lista.querySelector('.cartao, [data-registro], [data-gdesp], [data-gpag]')) return; // nada mudou
    E.assinatura = assinatura;
    E.itens = itensExt;
    E.porLanc = porLanc;
    E.pos = 0;
    E.dia = '';
    if (E.observador) { E.observador.disconnect(); E.observador = null; }
    const jaMontados = lista.querySelectorAll('.cartao, [data-registro], [data-gdesp], [data-gpag]').length;
    let html = htmlDoLote(Math.max(LOTE_EXTRATO, jaMontados)); // mantém a mesma quantidade já vista (não encurta a lista embaixo do dedo)
    if (E.pos < E.itens.length) html += '<div id="extrato-fim" class="extrato-fim" aria-hidden="true"></div>';
    lista.innerHTML = html;
    htmlEscrito.delete(lista);
    const fim = $('extrato-fim');
    if (fim && 'IntersectionObserver' in window) {
      E.observador = new IntersectionObserver((ent) => { if (ent.some(e => e.isIntersecting)) maisExtrato(); }, { rootMargin: '1200px 0px' });
      E.observador.observe(fim);
    } else if (fim) {
      while (maisExtrato()) { /* sem IntersectionObserver: monta tudo */ }
    }
  }

  async function renderInicio() {
    if (removido) return;
    const minha = ++montagemInicio;
    const t0 = performance.now();
    const perfil = await Perfil.obter();
    if (minha !== montagemInicio) return;
    if (!perfil || !perfil.token) { iniciarBoasVindas(motivoEntrada(perfil)); return; }
    $('ini-nome').textContent = 'Olá, ' + perfil.nome;
    aplicarMostrarGrupos(); // v25
    const lancs = (await Banco.todos('lancamentos'))
      .filter(l => !l.excluirPendente)
      .sort((a, b) => (b.dataHora || 0) - (a.dataHora || 0));
    const porLanc = {};
    (await Banco.todos('arquivos')).forEach(a => {
      if (!a.remover) (porLanc[a.lancamentoId] = porLanc[a.lancamentoId] || []).push(a);
    });

    // V6: os gastos dos veículos (os que a pessoa lançou; menos a Galeria) entram na lista e nos totais
    const doVeiculo = await Veiculos.paraInicio();
    // V9: dos grupos, só o que saiu do bolso da pessoa (a despesa que ela pagou, pelo valor cheio, e o acerto que ela pagou)
    const doGrupo = await Grupos.paraInicio();
    if (minha !== montagemInicio) return;
    const itens = lancs.map(l => ({ quando: l.dataHora || 0, valor: l.valorTotal, l, fonte: 'lancamentos' }))
      .concat(doVeiculo.map(g => ({ quando: g.quando, valor: g.valor, html: g.html, resumo: g.resumo, comHora: g.comHora, fonte: 'veiculos', tipo: g.tipo, status: g.status })))
      .concat(doGrupo.map(g => ({ quando: g.quando, valor: g.valor, html: g.html, resumo: g.resumo, comHora: g.comHora, fonte: 'grupos' })))
      .sort((a, b) => b.quando - a.quando);

    const hoje = chaveDia(Date.now());
    const comValor = itens.filter(x => x.valor != null);
    const totalHoje = comValor.filter(x => chaveDia(x.quando) === hoje).reduce((s, x) => s + Number(x.valor), 0);
    const total = comValor.reduce((s, x) => s + Number(x.valor), 0);
    // tela inicial (V7): Hoje e Total, o último lançamento e o resumo dos veículos
    trocarHtml($('ini-numeros'), `<div><small>Hoje</small><b>${brl(Math.round(totalHoje * 100) / 100)}</b></div><div><small>Total lançado</small><b>${brl(Math.round(total * 100) / 100)}</b></div>`);
    const ult = itens[0];
    // V10: o que entrou no extrato neste mês (lançamentos, gastos dos veículos e o que a pessoa pagou nos grupos)
    const agoraD = new Date();
    const doMes = itens.filter((x) => { const d = new Date(x.quando); return d.getMonth() === agoraD.getMonth() && d.getFullYear() === agoraD.getFullYear(); });
    const somaMes = doMes.filter(x => x.valor != null).reduce((s2, x) => s2 + Number(x.valor), 0);
    $('ini-ultimo').classList.add('ini-resumo');
    trocarHtml($('ini-ultimo'), !ult ? 'Nenhum lançamento ainda. Toque aqui e depois no <b>+</b> para lançar.'
      : `<div>Este mês: <b>${brl(Math.round(somaMes * 100) / 100)}</b> · ${plural(doMes.length, '1 lançamento', '# lançamentos')}</div>` +
        '<div>Último: ' + esc([ult.l ? descricaoLanc(ult.l) : ult.resumo, ult.valor != null ? brl(ult.valor) : '', quandoCurto(ult.quando, ult.l ? true : ult.comHora)].filter(Boolean).join(' · ')) + '</div>');
    Veiculos.resumoInicio().then((r) => { if (minha === montagemInicio) $('ini-veiculos').textContent = r.texto; }).catch(() => { /* fica como estava */ });
    Grupos.resumoInicio().then((h) => { if (minha === montagemInicio) trocarHtml($('ini-grupos'), h); }).catch(() => { /* fica como estava */ });
    Radar.resumoInicio().then((h) => { if (minha === montagemInicio) trocarHtml($('ini-radar'), h); }).catch(() => { /* fica como estava */ }); // V15
    Grupos.cartaoLancamentos().then((h) => { if (minha === montagemInicio) trocarHtml($('lc-grupos'), h); }).catch(() => { /* fica como estava */ });

    // V15: o extrato da tela Lançamentos pode ser filtrado (a tela inicial continua com tudo).
    // v17: só é montado quando a tela Lançamentos está aberta.
    if (telaAtual === 'lancamentos') {
      const buscando = !!BUSCA.texto.trim();
      const filtrando = filtroAtivo(EXT) || buscando;
      const itensExt = buscarNoExtrato(filtroAtivo(EXT) ? filtrarExtrato(itens) : itens, BUSCA.texto);
      const somaAchados = itensExt.filter(x => x.valor != null).reduce((s2, x) => s2 + Number(x.valor), 0);
      trocarHtml($('ext-achou'), buscando ? `Achou <b>${plural(itensExt.length, '1 lançamento', '# lançamentos')}</b> · ${brl(Math.round(somaAchados * 100) / 100)}` +
        ' <small>(no lugar, na descrição ou nos itens das notas)</small>' : '');
      const comValorExt = itensExt.filter(x => x.valor != null);
      const hojeExt = comValorExt.filter(x => chaveDia(x.quando) === hoje).reduce((s, x) => s + Number(x.valor), 0);
      const totalExt = comValorExt.reduce((s, x) => s + Number(x.valor), 0);
      const f = filtrando ? ' class="filt"' : '';
      trocarHtml($('totais'), `<div><small${f}>Hoje${filtrando ? ' (filtrado)' : ''}</small> <b>${brl(Math.round(hojeExt * 100) / 100)}</b></div>` +
        `<div><small${f}>Total lançado${filtrando ? ' (filtrado)' : ''}</small> <b>${brl(Math.round(totalExt * 100) / 100)}</b></div>`);
      desenharFiltrosExtrato();
      // v20: Lista | Calendário
      const vistaCal = VISTA.v === 'cal';
      $('cal').classList.toggle('oculto', !vistaCal);
      $('lista').classList.toggle('oculto', vistaCal);
      document.querySelectorAll('#ext-vista [data-vista]').forEach((b) => { const on = b.dataset.vista === VISTA.v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      if (vistaCal) {
        await Calendario.desenhar($('cal'), {
          // v21: tudo o que está na Lista (lançamentos, gastos dos veículos e dos grupos), já com o filtro
          itens: itensExt, todos: lancs, porLanc, cartao, tocarCartao: tocarItemExtrato,
          semLancamentos: !!(EXT.tipos.length && !EXT.tipos.includes('lancamentos')), buscando,
          nRevisar: lancs.filter(l => l.status === 'revisar' || l.status === 'erro_ia').length + (await Veiculos.paraRevisar()).length,
          revisar: async (lista, n) => {
            if (n === 1 && lista.length === 1) { abrirLancamento(lista[0].id); return; }
            if (n === 1) { const r = (await Veiculos.paraRevisar())[0]; if (r) { Veiculos.abrirRegistro(r.id); return; } }
            abrirListaRevisar();
          },
          aoMudar: () => renderInicio()
        });
        if (minha !== montagemInicio) return;
      }
      montarExtrato(itens, itensExt, porLanc);
    }
    await renderAlertas(lancs, perfil, minha);
    if (minha !== montagemInicio) return;
    await atualizarIconeSync();
    if (minha === montagemInicio && telaAtual === 'inicio') tempoInicioMs = performance.now() - t0;
  }

  async function renderAlertas(lancs, perfil, minha) {
    const html = [Mudanca.htmlInicio(), Mudanca.htmlIcone()]; // v28
    // v17: o que foi preenchido e não foi salvo (o app fechou antes do Salvar): Continuar ou Descartar
    const rascunhos = await Rascunho.cartoesHtml();
    if (rascunhos) html.push(rascunhos);
    if (!Api.urlConfigurada()) html.push(alerta('vermelho', 'O app ainda não tem o endereço do servidor. Avise o organizador (arquivo config.js).'));
    if (perfil.codigoInvalido) html.push(alerta('vermelho', 'O código do grupo mudou. Peça ao organizador o link novo do app e abra-o neste celular.'));
    if (versaoPronta) { // VX2
      html.push(versaoPronta.volta ? alerta('laranja', `O app vai voltar para a versão ${versaoPronta.nome}. O que você lançou continua igual.`, 'Voltar', 'atualizar-app')
        : alerta('azul', versaoPronta.teste ? `🧪 A versão ${versaoPronta.nome} chegou para você testar.` : 'Há uma nova versão do app.', 'Atualizar', 'atualizar-app'));
    }
    html.push(await cartaoRecusados()); // v27
    // organizador: pedidos de senha nova (manda o código pelo WhatsApp da pessoa)
    const vistos = await Banco.lerConfig('pedidosVistos', []);
    pedidosSenha.filter(pd => !pd.enviado && !vistos.includes(pd.contaId + '|' + pd.codigo)).forEach((pd) => {
      html.push(`<div class="alerta-caixa laranja coluna"><span>🔑 <b>${esc(pd.nome)}</b> pediu uma senha nova. Código: <b class="codigo">${esc(pd.codigo)}</b></span>` +
        `<div class="linha-botoes"><a class="botao pequeno zap" target="_blank" rel="noopener" href="${esc(linkZap(pd.whatsapp, textoCodigo(pd)))}">Enviar pelo WhatsApp</a>` +
        `<button class="botao pequeno" data-acao="pedido-ok" data-pedido="${esc(pd.contaId + '|' + pd.codigo)}">Já enviei</button></div></div>`);
    });
    // v18: com mais de um para revisar (lançamentos e abastecimentos juntos), o botão abre a lista
    const revisar = lancs.filter(l => l.status === 'revisar');
    const regsRevisar = await Veiculos.paraRevisar();
    const nRev = revisar.length + regsRevisar.length;
    if (nRev === 1 && revisar.length) {
      const l = revisar[0];
      const texto = l.origem === 'foto' ? '1 nota foi lida e está pronta para revisar.' : l.origem === 'arquivo' ? '1 arquivo foi lido e está pronto para revisar.'
        : '1 áudio foi interpretado e está pronto para revisar.';
      html.push(alerta('azul', texto, 'Revisar', 'revisar'));
    } else if (nRev === 1) {
      html.push(alerta('azul', '1 abastecimento foi lido e está pronto para revisar.', 'Revisar', 'revisar-veiculo'));
    } else if (nRev > 1) {
      html.push(alerta('azul', `${nRev} lançamentos estão prontos para revisar.`, 'Ver a lista', 'revisar-lista'));
    }
    const comErro = lancs.filter(l => l.status === 'erro_ia');
    if (comErro.length) {
      const notas = comErro.filter(l => l.origem === 'foto' || l.origem === 'arquivo').length;
      const audios = comErro.length - notas;
      const texto = !notas ? (audios === 1 ? 'A IA não conseguiu interpretar 1 áudio. Preencha você mesmo.' : `A IA não conseguiu interpretar ${audios} áudios. Preencha você mesmo.`)
        : !audios ? (notas === 1 ? 'Não foi possível ler 1 nota. Preencha você mesmo.' : `Não foi possível ler ${notas} notas. Preencha você mesmo.`)
          : `${comErro.length} lançamentos não foram lidos pela IA. Preencha você mesmo.`;
      html.push(alerta('vermelho', texto, 'Ver', comErro.length > 1 || nRev ? 'revisar-lista' : 'erro-ia'));
    }
    const aguardando = lancs.filter(l => l.status === 'aguardando_ia').length;
    const limite = await Banco.lerConfig('iaLimite', null);
    if (aguardando && limite && Date.now() - limite < 6 * 3600 * 1000) {
      html.push(alerta('laranja', 'O limite gratuito da IA foi atingido. Os áudios e as notas serão lidos automaticamente mais tarde.'));
    }
    // V14: neste celular o Administrador recebe avisos (o mesmo endereço do app). No Android, o app aberto por último
    // decide a permissão de notificação dos dois: sem a permissão aqui, os avisos do Administrador são desligados.
    const pn = permissaoAvisosAdmin();
    if (pn === 'pedir') html.push(alerta('laranja', '🔔 Este celular recebe os avisos do Administrador. Para eles não serem desligados, permita as notificações também neste app.', 'Permitir', 'permitir-notificacoes'));
    if (pn === 'bloqueada') html.push(alerta('laranja', '🔔 Este celular recebe os avisos do Administrador, mas as notificações deste app estão bloqueadas. Ligue em Configurações › Aplicativos › Gastos › Notificações.'));
    // v17: enquanto não estiver instalado, o lembrete (forte, mas sem atrapalhar)
    if (!Base.antiga) html.push(Instalar.htmlInicio()); // (v28: ninguém mais instala o app antigo)
    if (minha != null && minha !== montagemInicio) return; // v17: uma montagem mais nova já vai escrever
    trocarHtml($('alertas'), html.join(''));
  }

  /** v27: "1 lançamento não foi aceito pelo servidor", com o motivo (só depois de 3 recusas seguidas; antes, o app tenta sozinho). */
  let recusadosNaTela = [];
  async function cartaoRecusados() {
    const lista = await Sync.recusados();
    recusadosNaTela = lista;
    if (!lista.length) return '';
    const x = lista[0];
    const nomes = { lancamentos: ['1 lançamento não foi aceito', 'lançamentos'], registros: ['1 gasto do veículo não foi aceito', 'gastos dos veículos'],
      veiculos: ['1 veículo não foi aceito', 'veículos'], arquivos: ['1 foto ou áudio não foi aceito', 'fotos ou áudios'] };
    const so = lista.every(y => y.loja === x.loja);
    const titulo = lista.length === 1 ? nomes[x.loja][0] : `${lista.length} ${so ? nomes[x.loja][1] : 'itens'} não foram aceitos`;
    const linhas = lista.slice(0, 3);
    const det = [];
    for (const y of linhas) det.push(`<span class="rec-l">${esc(await nomeRecusado(y))}</span><span class="rec-m">Motivo: ${esc(motivoRecusa(y))}</span>`);
    return `<div class="alerta-caixa laranja coluna recusados"><span><b>⚠️ ${esc(titulo)} pelo servidor.</b></span>${det.join('')}` +
      (lista.length > 3 ? `<span class="rec-m">e mais ${lista.length - 3}</span>` : '') +
      '<div class="linha-botoes"><button class="botao pequeno" data-acao="recusado-abrir">Abrir</button><button class="botao pequeno" data-acao="recusado-tentar">Tentar de novo</button></div></div>';
  }
  async function donoDoRecusado(y) {
    if (y.loja !== 'arquivos') return y;
    for (const loja of ['lancamentos', 'registros', 'veiculos']) { const o = await Banco.obter(loja, y.obj.lancamentoId); if (o) return { loja, id: o.id, obj: o }; }
    return y;
  }
  async function nomeRecusado(y) {
    const d = await donoDoRecusado(y);
    const o = d.obj || {};
    const pre = y.loja === 'arquivos' ? (y.obj.tipo === 'audio' ? 'Áudio de ' : y.obj.tipo === 'documento' ? 'Arquivo de ' : 'Foto de ') : (o.excluirPendente ? 'Exclusão de ' : '');
    if (d.loja === 'lancamentos') return pre + [descricaoLanc(o), o.valorTotal != null ? brl(o.valorTotal) : ''].filter(Boolean).join(' · ');
    if (d.loja === 'veiculos') return pre + [o.modelo, o.placa].filter(Boolean).join(' · ');
    if (d.loja === 'registros') { const v = await Banco.obter('veiculos', o.veiculoId); return pre + [o.descricao || (o.tipo === 'abastecimento' ? 'Abastecimento' : 'Gasto'), v ? v.modelo : '', o.valor != null ? brl(o.valor) : ''].filter(Boolean).join(' · '); }
    return pre || 'item';
  }
  function motivoRecusa(y) {
    if (y.codigo === 'erro_servidor') return 'o servidor teve um problema para guardar. O app continua tentando; se não resolver, mande um pedido pelo 🐞.';
    if (y.codigo === 'sem_permissao' && y.loja === 'registros') return 'você não tem mais acesso a este veículo. Fale com o dono dele.';
    const m = String(y.motivo || 'o servidor não disse o motivo').trim();
    return m.charAt(0).toLowerCase() + m.slice(1) + (/[.!?]$/.test(m) ? '' : '.');
  }
  async function abrirRecusado() {
    const y = recusadosNaTela[0];
    if (!y) return;
    const d = await donoDoRecusado(y);
    if (d.loja === 'lancamentos') { if (d.obj.excluirPendente) { toast('Este lançamento está sendo excluído.'); return; } await editarLancamento(d.id); }
    else if (d.loja === 'registros') await Veiculos.abrirRegistro(d.id);
    else if (d.loja === 'veiculos') Veiculos.ir('veiculo', { veiculoId: d.id });
  }
  async function tentarRecusados() {
    toast('Tentando de novo…', 20000);
    await Sync.esperarParar(15000);
    const r = await Sync.sincronizar({ manual: true, silencioso: true });
    const ainda = await Sync.recusados();
    if (r && r.ignorado === 'offline') toast('Sem internet no momento.');
    else if (r && r.erro) toast(r.erro, 5000);
    else toast(ainda.length ? 'Ainda não foi aceito: ' + motivoRecusa(ainda[0]) : 'Pronto: foi aceito.', ainda.length ? 6000 : 3000);
    if (naPrincipal()) renderInicio();
  }

  // ---- ícone de sincronização no topo: vermelho = falta enviar, amarelo = enviando, verde = tudo certo
  let rotuloRelogio = null;
  function rotulo(texto, cor, ms) {
    const el = $('sync-rotulo');
    clearTimeout(rotuloRelogio);
    if (!texto) { el.classList.add('oculto'); return; }
    el.textContent = texto;
    el.className = 'sync-rotulo ' + (cor || '');
    if (ms) rotuloRelogio = setTimeout(() => el.classList.add('oculto'), ms);
  }

  /** v17: as setas ficam sempre brancas, sem número (o envio fica em segundo plano); só giram enquanto o app envia e recebe. */
  async function atualizarIconeSync() {
    if (removido) return;
    const btn = $('btn-sync');
    const rodando = Sync.estaRodando();
    btn.classList.remove('ok', 'pendente');
    btn.classList.add('neutro');
    btn.classList.toggle('sincronizando', rodando);
    const titulo = rodando ? 'Sincronizando…' : 'Sincronizar agora';
    if (btn.title !== titulo) { btn.title = titulo; btn.setAttribute('aria-label', titulo); }
    $('sync-contador').classList.add('oculto');
  }

  /** v21: tocar num item do extrato (na Lista e no Calendário): lançamento, gasto do veículo ou despesa/acerto de grupo. */
  function tocarItemExtrato(e) {
    const aviso = e.target.closest('[data-aviso]');
    if (aviso) { Veiculos.explicarAviso(aviso.dataset.aviso, aviso.dataset.id); return true; } // ⚠️ de um gasto do veículo
    const g = e.target.closest('[data-registro]');
    if (g) { Veiculos.abrirRegistro(g.dataset.registro); return true; } // gasto do veículo: abre direto (V6)
    const gd = e.target.closest('[data-gdesp],[data-gpag]');
    if (gd) { Grupos.abrirDoLancamento(gd); return true; } // despesa ou acerto de um grupo (V9)
    const c = e.target.closest('.cartao');
    if (c && c.dataset.id) { abrirLancamento(c.dataset.id); return true; }
    return false;
  }
  $('lista').addEventListener('click', (e) => { tocarItemExtrato(e); });

  $('alertas').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-acao]');
    if (!b) return;
    const acao = b.dataset.acao;
    if (acao === 'abrir-config') abrirConfig();
    if (acao === 'recusado-abrir') { abrirRecusado(); return; } // v27
    if (acao === 'recusado-tentar') { tentarRecusados(); return; }
    if (acao === 'pedido-ok') {
      const vistos = (await Banco.lerConfig('pedidosVistos', [])).concat(b.dataset.pedido).slice(-50);
      await Banco.gravarConfig('pedidosVistos', vistos);
      const pd = pedidosSenha.find(x => x.contaId + '|' + x.codigo === b.dataset.pedido);
      if (pd && pd.enviado === false) anotarNaConta([`senha:${pd.contaId}:${pd.validoAte}`]); // VX2: vale também no outro celular do organizador
      renderInicio();
    }
    if (acao === 'permitir-notificacoes') { // V14
      try { await Notification.requestPermission(); } catch (x) { /* sem pedido */ }
      if (Notification.permission === 'granted') toast('Pronto: os avisos do Administrador continuam ligados.', 3500);
      renderInicio();
    }
    if (acao === 'atualizar-app' && versaoPronta) { trocarVersao(); return; }
    if (acao === 'revisar-lista') { abrirListaRevisar(); return; } // v18
    if (acao === 'revisar-veiculo') {
      const r = (await Veiculos.paraRevisar())[0];
      if (r) Veiculos.abrirRegistro(r.id);
    }
    if (acao === 'revisar' || acao === 'erro-ia') {
      const alvo = acao === 'revisar' ? 'revisar' : 'erro_ia';
      const l = (await Banco.todos('lancamentos'))
        .filter(x => x.status === alvo && !x.excluirPendente)
        .sort((a, b) => (a.dataHora || 0) - (b.dataHora || 0))[0];
      if (l) abrirLancamento(l.id);
    }
    if (acao === 'mudar') { Mudanca.abrir(); return; } // v28
    if (acao === 'mudar-depois') { Mudanca.deixarParaDepois(); return; }
    if (acao === 'instalar') Instalar.instalar((await Perfil.obter() || {}).codigo || ''); // v17
    if (acao === 'instalar-depois') Instalar.lembrarDepois(); // v17: vira a faixa fina até o app abrir de novo
    if (acao === 'rascunho-continuar') continuarRascunho(b.dataset.id); // v17
    if (acao === 'rascunho-descartar') descartarRascunho(b.dataset.id); // v17
  });

  // Setas de sincronização: tocar sincroniza (se já estão girando, mostra "Sincronizando…" por 3 s);
  // tocar e segurar mostra a situação atual por 3 s.
  let seguraRelogio = null;
  let segurou = false;
  /** v17: "tocar e segurar" mostra a situação só para quem pediu, sem vermelho (o envio fica em segundo plano). */
  async function mostrarSituacaoSync() {
    if (Sync.estaRodando()) { rotulo('Sincronizando…', '', 3000); return; }
    const n = await Sync.pendentes();
    const ultima = await Banco.lerConfig('ultimaSync', 0);
    if (n > 0) rotulo(plural(n, '1 lançamento para enviar', '# lançamentos para enviar') + (Sync.automatico() ? '' : ' · vai no Wi-Fi'), '', 3500);
    else rotulo(ultima ? 'Sincronizado ' + quando(ultima) : 'Toque para sincronizar', '', 3000);
  }
  $('btn-sync').addEventListener('pointerdown', () => {
    segurou = false;
    clearTimeout(seguraRelogio);
    seguraRelogio = setTimeout(() => { segurou = true; mostrarSituacaoSync(); }, 500);
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => $('btn-sync').addEventListener(ev, () => clearTimeout(seguraRelogio)));
  $('btn-sync').addEventListener('contextmenu', (e) => {
    // no Android, segurar o dedo também gera este evento: vale como "tocar e segurar"
    e.preventDefault();
    if (!segurou) { segurou = true; clearTimeout(seguraRelogio); mostrarSituacaoSync(); }
  });
  $('btn-sync').onclick = () => {
    if (segurou) { segurou = false; return; } // foi "tocar e segurar": só mostra a situação
    if (Sync.estaRodando()) { rotulo('Sincronizando…', '', 3000); return; }
    Sync.sincronizar({ manual: true });
  };
  // ------------------------------------------------------------------
  //  v18: a lista "Para revisar" (lançamentos lidos pela IA, abastecimentos e os que a IA não conseguiu ler)
  // ------------------------------------------------------------------
  const Revisao = { voltar: false, id: '' };
  async function itensParaRevisar() {
    const lancs = (await Banco.todos('lancamentos')).filter(l => !l.excluirPendente && (l.status === 'revisar' || l.status === 'erro_ia'));
    const regs = await Veiculos.paraRevisar();
    const veics = new Map((await Banco.todos('veiculos')).map(v => [v.id, v]));
    const tipoL = (l) => l.origem === 'foto' ? ['📷', 'Nota'] : l.origem === 'arquivo' ? ['📄', 'Arquivo'] : l.origem === 'voz' ? ['🎤', 'Áudio'] : ['✏️', 'Lançamento'];
    const lidos = lancs.filter(l => l.status === 'revisar').map((l) => {
      const [ic, tipo] = tipoL(l);
      const falta = faltaNoLancamento(l);
      const aviso = /soma dos itens|menor que o total|diferente do total/.test(l.observacaoIA || '') ? '⚠️ a soma dos itens não fecha com o total'
        : falta.length ? '⚠️ falta ' + falta.map(k => NOME_FALTA_L[k]).join(', ') : '';
      return { ic, titulo: descricaoLanc(l), sub: `${tipo} · ${quandoCurto(l.dataHora || l.criadoEm, true)}`, valor: l.valorTotal, aviso, quando: l.dataHora || 0, abrir: { lanc: l.id } };
    }).concat(regs.map((r) => {
      const v = veics.get(r.veiculoId);
      const local = Lugares.nomeDoLocal(r.local);
      const quando = r.data ? new Date(r.data + 'T12:00').getTime() : r.criadoEm;
      return { ic: '⛽', titulo: 'Abastecimento' + (v ? ' · ' + v.modelo : ''), sub: [local, quandoCurto(quando, false)].filter(Boolean).join(' · '), valor: r.valor, aviso: '', quando, abrir: { reg: r.id } };
    })).sort((a, b) => (a.quando || 0) - (b.quando || 0));
    const erros = lancs.filter(l => l.status === 'erro_ia').map((l) => {
      const [ic, tipo] = tipoL(l);
      return { ic, titulo: descricaoLanc(l), sub: `${tipo} · ${quandoCurto(l.dataHora || l.criadoEm, true)} · preencha você mesmo`, valor: l.valorTotal, aviso: '', quando: l.dataHora || 0, abrir: { lanc: l.id } };
    });
    return { lidos, erros };
  }
  async function abrirListaRevisar() {
    const { lidos, erros } = await itensParaRevisar();
    if (!lidos.length && !erros.length) { renderInicio(); return; }
    const lin = (x, i, erro) => `<button class="rv-lin${erro ? ' erro' : ''}" type="button" data-rv="${i}"><span class="rv-ic" aria-hidden="true">${x.ic}</span>` +
      `<span class="rv-tx"><b>${esc(x.titulo)}</b><small>${esc(x.sub)}</small>${x.aviso ? `<small class="av">${esc(x.aviso)}</small>` : ''}</span>` +
      `<span class="rv-v">${x.valor != null ? brl(x.valor) : '—'}</span><span class="rv-seta" aria-hidden="true">›</span></button>`;
    const todos = lidos.concat(erros);
    abrirDialogo('<div class="fundo-dialogo folha-fundo"><div class="dialogo g-folha posto-folha rv-folha" role="dialog" aria-label="Para revisar"><div class="puxador"></div>' +
      '<h3>Para revisar</h3><p class="sub">Toque no que quiser revisar. Depois de confirmar, você volta para esta lista.</p>' +
      (lidos.length ? `<div class="rv-sec">Lidos pela IA · ${lidos.length}</div>` + lidos.map((x, i) => lin(x, i, false)).join('') : '') +
      (erros.length ? `<div class="rv-sec verm">A IA não conseguiu ler · ${erros.length}</div>` + erros.map((x, i) => lin(x, lidos.length + i, true)).join('') : '') +
      '</div></div>', () => { Revisao.voltar = false; }, { fora: true });
    $('dialogo').querySelectorAll('[data-rv]').forEach((b) => {
      b.onclick = () => {
        const x = todos[Number(b.dataset.rv)];
        fecharDialogo();
        Revisao.voltar = true;
        Revisao.id = x.abrir.lanc || x.abrir.reg;
        quandoHistoricoPronto(() => { if (x.abrir.lanc) abrirLancamento(x.abrir.lanc); else Veiculos.abrirRegistro(x.abrir.reg); });
      };
    });
  }
  /** Voltando para a tela inicial depois de revisar um da lista: a lista abre de novo (até acabar). */
  async function talvezVoltarParaLista() {
    if (!Revisao.voltar || telaAtual === 'form' || telaAtual === 'v-registro' || dialogoAberto) return;
    Revisao.voltar = false;
    const { lidos, erros } = await itensParaRevisar();
    const faltam = lidos.length + erros.length;
    const ainda = lidos.concat(erros).some(x => (x.abrir.lanc || x.abrir.reg) === Revisao.id);
    if (!faltam) { if (!ainda) toast('Confirmado. Não falta mais nada para revisar ✓'); return; }
    await abrirListaRevisar();
    if (!ainda) toast(faltam === 1 ? 'Confirmado. Falta 1 para revisar.' : `Confirmado. Faltam ${faltam} para revisar.`, 3500);
  }

  // V10: o cartão da tela inicial abre a tela Lançamentos; lá, o "+" mostra Lançar por voz, por foto e por texto.
  // Depois de salvar, o "voltar" leva para a tela de onde a pessoa veio.
  const LANCAR = { voz: (o) => abrirVoz(o), foto: (o) => abrirFoto(o), arquivo: (o) => abrirArquivo(o), texto: (o) => abrirNovoTexto(o) }; // v18: arquivo
  function lancar(tipo, opts) { if (LANCAR[tipo]) LANCAR[tipo](opts || {}); } // v20: opts.dia (o dia escolhido no calendário)
  // v25: o "+" da tela Lançamentos lança no dia escolhido no calendário (hoje ou nenhum dia = como sempre)
  function diaDoCalendario() {
    if (telaAtual !== 'lancamentos' || VISTA.v !== 'cal' || typeof Calendario === 'undefined') return null;
    const ms = Calendario.diaEscolhido();
    if (!ms || new Date(ms).toDateString() === new Date().toDateString()) return null;
    return ms;
  }
  // v25: num dia que não é hoje, a data do lançamento (se a nota ou o áudio não disser outra) é o meio-dia daquele dia
  const meioDia = (ms) => { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12, 0).getTime(); };
  $('tela-lancamentos').addEventListener('click', (e) => { // V15: filtro do extrato
    const b = e.target.closest('[data-ext]');
    if (!b) return;
    if (b.dataset.ext === 'limpar') { Object.assign(EXT, { periodo: 0, de: '', ate: '', tipos: [] }); renderInicio(); return; }
    if (b.dataset.ext === 'busca-limpar') { BUSCA.texto = ''; renderInicio(); return; } // v20
    abrirFiltroExtrato();
  });
  $('lc-mais').addEventListener('click', async () => {
    const tipo = await menuMais('Lançar', [
      { valor: 'voz', id: 'lm-voz', icone: '🎤', texto: 'Lançar por voz' },
      { valor: 'foto', id: 'lm-foto', icone: '📷', texto: 'Lançar por foto' },
      { valor: 'arquivo', id: 'lm-arquivo', icone: '📄', texto: 'Lançar por arquivo' }, // v18
      { valor: 'texto', id: 'lm-texto', icone: '✏️', texto: 'Lançar por texto' },
      { valor: 'relatorio', id: 'lm-relatorio', icone: '📊', texto: 'Relatório (Excel ou PDF)', larga: true } // v19
    ]);
    if (tipo === 'relatorio') { quandoHistoricoPronto(() => RelLanc.abrir()); return; }
    if (tipo) { const dia = diaDoCalendario(); quandoHistoricoPronto(() => lancar(tipo, dia ? { dia } : {})); }
  });
  $('btn-lancamentos').addEventListener('click', () => { Calendario.voltarParaHoje(); exibirLancamentos(); }); // v21: entrando, o calendário abre em hoje
  // v20: Lista | Calendário (o app lembra a escolha)
  $('ext-vista').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-vista]');
    if (!b || VISTA.v === b.dataset.vista) return;
    VISTA.v = b.dataset.vista;
    if (VISTA.v === 'cal') Calendario.voltarParaHoje();
    try { await Banco.gravarConfig('vistaExtrato', VISTA.v); } catch (er) { /* fica só nesta vez */ }
    window.scrollTo(0, 0);
    renderInicio();
  });
  $('btn-veiculos').addEventListener('click', () => Veiculos.abrirLista());
  $('btn-grupos').addEventListener('click', () => Grupos.abrirLista());
  $('btn-radar').addEventListener('click', () => Radar.abrir()); // V15
  $('lc-grupos').addEventListener('click', (e) => { if (e.target.closest('[data-acao="abrir-grupos"]')) Grupos.abrirSaldos(); });
  ['btn-lancamentos', 'btn-veiculos', 'btn-grupos', 'btn-radar'].forEach((id) => $(id).addEventListener('keydown', (e) => {
    if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); $(id).click(); }
  }));
  $('lc-voltar').onclick = () => voltar();

  // Tocar e segurar a engrenagem ou o "+" mostra o nome do botão por 3 s (V5)
  let dicaRelogio = null;
  function mostrarDica(botao, texto) {
    let el = $('dica-flutuante');
    if (!el) {
      el = document.createElement('div');
      el.id = 'dica-flutuante';
      el.className = 'dica-flutuante oculto';
      el.setAttribute('role', 'status');
      document.body.appendChild(el);
    }
    el.textContent = texto;
    el.classList.remove('oculto', 'acima', 'abaixo');
    const r = botao.getBoundingClientRect();
    const acima = r.top > window.innerHeight / 2; // botão lá embaixo (o "+"): a dica fica em cima dele
    el.classList.add(acima ? 'acima' : 'abaixo');
    const centro = r.left + r.width / 2;
    const esquerda = Math.max(8, Math.min(window.innerWidth - el.offsetWidth - 8, centro - el.offsetWidth / 2));
    el.style.left = esquerda + 'px';
    el.style.top = (acima ? r.top - el.offsetHeight - 12 : r.bottom + 10) + 'px';
    el.style.setProperty('--seta', (centro - esquerda) + 'px');
    clearTimeout(dicaRelogio);
    dicaRelogio = setTimeout(() => el.classList.add('oculto'), 3000);
  }
  /**
   * V11: tocar e segurar qualquer botão que é só um ícone (⚙️, ✏️, ←, 🐞, ✕...) mostra o nome dele.
   * O nome vem de data-dica, aria-label ou title.
   */
  function nomeDoIcone(el) {
    if (!el || el.disabled) return '';
    const nome = el.dataset.dica || el.getAttribute('aria-label') || el.getAttribute('title') || '';
    if (!nome) return '';
    const txt = (el.textContent || '').replace(/\s+/g, '');
    const soIcone = el.classList.contains('botao-icone') || !/[A-Za-zÀ-ÿ0-9]{2}/.test(txt);
    return soIcone ? nome : '';
  }
  (function dicasDosIcones() {
    let relogio = null, segurado = null, x0 = 0, y0 = 0;
    const parar = () => { clearTimeout(relogio); relogio = null; };
    document.addEventListener('pointerdown', (e) => {
      parar(); segurado = null;
      const b = e.target.closest && e.target.closest('button, [role="button"]');
      const nome = nomeDoIcone(b);
      if (!nome) return;
      x0 = e.clientX; y0 = e.clientY;
      relogio = setTimeout(() => { segurado = b; mostrarDica(b, nome); }, 500);
    }, true);
    document.addEventListener('pointermove', (e) => { if (relogio && Math.hypot(e.clientX - x0, e.clientY - y0) > 12) parar(); }, true);
    ['pointerup', 'pointercancel'].forEach(ev => document.addEventListener(ev, parar, true));
    // no Android, segurar o dedo gera este evento: vale como "tocar e segurar"
    document.addEventListener('contextmenu', (e) => {
      const b = e.target.closest && e.target.closest('button, [role="button"]');
      const nome = nomeDoIcone(b);
      if (!nome) return;
      e.preventDefault();
      if (segurado !== b) { parar(); segurado = b; mostrarDica(b, nome); }
    }, true);
    // depois de segurar, soltar o dedo não vale como toque no botão
    document.addEventListener('click', (e) => {
      if (!segurado) return;
      const b = e.target.closest && e.target.closest('button, [role="button"]');
      if (b === segurado) { e.stopImmediatePropagation(); e.preventDefault(); }
      segurado = null;
    }, true);
  })();
  function dicaAoSegurar(botao, texto) {
    if (!botao) return;
    botao.dataset.dica = texto; // V11: quem mostra é o "dicasDosIcones" (vale para todos os ícones)
  }
  dicaAoSegurar($('ini-config'), 'Configurações');
  dicaAoSegurar($('vx-mais'), 'Adicionar um item');
  dicaAoSegurar($('vx-config'), 'Configurações do veículo');
  $('ini-config').onclick = () => abrirConfig();

  // ------------------------------------------------------------------
  //  Formulário: novo, editar e revisar
  // ------------------------------------------------------------------
  const Form = { modo: 'novo', l: null, fotosNovas: [], removerIds: [], gps: null, alterado: false, token: null };

  async function abrirNovoTexto(opts = {}) {
    let agora = Date.now();
    // v20: "＋ Lançar neste dia" (calendário): a data é a do dia escolhido; num dia que não é hoje, sem o GPS
    // (a pessoa provavelmente não está onde o gasto aconteceu)
    let diaEscolhido = null;
    if (opts.dia) {
      const d = new Date(opts.dia);
      const h = new Date();
      if (d.toDateString() !== h.toDateString()) { diaEscolhido = d; agora = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12, 0).getTime(); }
    }
    Form.diaEscolhido = diaEscolhido;
    Form.modo = 'novo';
    Form.repetidoOk = false; // v19
    Form.l = {
      id: novoId(), origem: 'texto', status: 'confirmado', dataHora: agora, criadoEm: agora, itens: [],
      valorTotal: null, categoria: '', meioPagamento: '', banco: '', titular: '', estabelecimento: '', descricao: '',
      lat: null, lng: null, precisao: null, versaoBase: 0
    };
    Form.fotosNovas = [];
    Form.removerIds = [];
    Form.gps = null;
    Form.alterado = false;
    Form.token = novoId();
    await preencherForm();
    mostrarTela('form');
    Rascunho.comecar(rascunhoForm()); // v17
    if (!diaEscolhido) capturarGpsForm(Form.token);
  }

  // v21: a localização aparece no campo "Localização" (o GPS de agora, a localização conhecida ou a da nota)
  function capturarGpsForm(token) {
    Form.buscandoGps = true;
    renderLocalForm();
    obterLocalizacao().then((pos) => {
      if (Form.token !== token) return;
      Form.buscandoGps = false;
      Form.gps = pos;
      renderLocalForm();
    });
  }

  // ------------------------------------------------------------------
  //  v21: o campo "Localização" do lançamento (o mesmo esquema do posto nos Veículos):
  //  tocar abre "Qual localização?" (as localizações da pessoa), "Cadastrar nova localização" e "Gerenciar localizações".
  //  Escolhida uma localização, o Estabelecimento recebe o nome dela e o lançamento fica com o ponto dela.
  // ------------------------------------------------------------------
  const catLugarDoForm = () => { const c = $('f-cat').value; return c === 'Combustível' ? 'posto' : (c || ''); };
  /** A localização (da pessoa) com o nome do Estabelecimento: a da categoria; senão, de qualquer categoria. */
  async function lugarDoForm() {
    if (Form.localEscolhido && Form.lugarManual) { const g = await Lugares.porId(Form.lugarManual); if (g) return g; } // v27: a escolhida pela pessoa não muda mais sozinha
    const estab = $('f-estab').value.trim();
    if (!estab) return null;
    const cat = catLugarDoForm();
    let cands = cat ? await Lugares.doNome(estab, cat) : [];
    if (!cands.length) cands = await Lugares.doNome(estab, null);
    if (!cands.length) return null;
    const escolhido = cands.find(g => g.id === Form.lugarId);
    if (escolhido) return escolhido;
    // v24: o lançamento é de loja online: a online com esse nome (ex.: Casas Bahia online e a física)
    if (Form.l && Form.l.online === true) { const on = cands.find(g => g.online); if (on) return on; }
    if (Form.l && Form.l.online === false && cands.some(g => !g.online)) cands = cands.filter(g => !g.online);
    const ref = Lugares.temPonto(Form.gps) ? Form.gps : (Form.l && Lugares.temPonto(Form.l) ? Form.l : null);
    if (cands.length > 1 && ref) {
      const perto = cands.filter(g => Lugares.temPonto(g)).sort((a, b) => Lugares.distancia(ref, a) - Lugares.distancia(ref, b))[0];
      if (perto) return perto;
    }
    // mais de uma com esse nome e nada para decidir: a pessoa escolhe (no campo, ou o app pergunta "Qual …?" ao salvar)
    if (cands.length > 1 && cands.filter(g => Lugares.temPonto(g)).length > 1) { Form.ambiguo = cands.length; return null; }
    return cands[0];
  }
  const textoCoord = (p) => `${Number(p.lat).toFixed(5)}, ${Number(p.lng).toFixed(5)}`;

  // ------------------------------------------------------------------
  //  v27: digitou o Estabelecimento: o app procura a localização sozinho. Primeiro nas localizações da pessoa, depois nas lojas
  //  online conhecidas e, por último, na internet (perto do GPS ou, sem ele, na cidade dos lançamentos daqueles dias).
  //  Escolheu à mão no campo "Localização": nada muda mais sozinho.
  //  Form.busca = { nome, estado: 'procurando' | 'achou' | 'nao' | '', promessa }; Form.achado = o que veio da internet.
  // ------------------------------------------------------------------
  const SEM_LUGAR = /^(uber|99|99 ?pop|99 ?app|indrive|in drive|cabify|blablacar|taxi|taxista|moto ?taxi|sem parar|veloe|conectcar)\b/; // serviços sem loja
  const procuradas = new Map(); // o que já foi procurado enquanto o app está aberto
  let relogioBusca = null;
  let servidorSemProcura = false;
  /** Dá para o app trocar a localização? (não, se a pessoa escolheu, se o endereço veio da nota ou se foi marcado no mapa) */
  function podeProcurarLocal() {
    const l = Form.l;
    if (!l || Form.localEscolhido) return false;
    if (Form.modo === 'novo') return true;
    return !((Lugares.temPonto(l) || l.endereco) && (l.enderecoDe === 'mapa' || /nota|sefaz|ia|xml/i.test(l.enderecoDe || '') || (l.endereco && (l.origem === 'foto' || l.origem === 'arquivo') && l.enderecoDe !== 'gps')));
  }
  /** Resolvido sem a internet: uma localização da pessoa (com o ponto no mapa ou online) ou uma loja online conhecida. */
  async function resolvidoAqui(nome) {
    const g = await lugarDoForm();
    if (g && (g.online || Lugares.temPonto(g))) return true;
    if (Form.ambiguo) return true; // mais de uma com esse nome: a pessoa escolhe
    return !g && Lugares.conhecidaOnline(nome) && (!Form.l || Form.l.online !== false);
  }
  function digitouEstab() {
    clearTimeout(relogioBusca);
    Form.detectado = null;
    const nome = $('f-estab').value.trim();
    if (!Form.busca || Lugares._normalizar(Form.busca.nome) !== Lugares._normalizar(nome)) Form.achado = null;
    const chave = Lugares._normalizar(nome);
    if (!podeProcurarLocal() || chave.length < 3 || SEM_LUGAR.test(chave)) { Form.busca = null; renderLocalForm(); return; }
    if (Form.busca && Lugares._normalizar(Form.busca.nome) === chave && Form.busca.estado !== 'procurando') { Form.busca.nome = nome; renderLocalForm(); return; }
    Form.busca = { nome, estado: 'procurando' };
    renderLocalForm();
    relogioBusca = setTimeout(procurarLocal, 800); // espera a pessoa parar de digitar
  }
  /** Procura o que está escrito agora. A promessa (o achado, ou null) fica em Form.busca: se a pessoa salvar antes, o app completa depois. */
  function procurarLocal() {
    clearTimeout(relogioBusca);
    const b = Form.busca;
    if (!b || b.estado !== 'procurando') return null;
    if (b.promessa) return b.promessa;
    const token = Form.token;
    const l = Form.l;
    const ref = Form.modo === 'novo' ? (Lugares.temPonto(Form.gps) ? Form.gps : null) : (Lugares.temPonto(l) ? l : null);
    const fim = (estado, achado) => {
      b.estado = estado;
      if (Form.token === token && Form.busca === b) { Form.achado = achado || null; renderLocalForm(); }
      return achado || null;
    };
    b.promessa = (async () => {
      if (Form.busca === b && await resolvidoAqui(b.nome)) return fim('achou');
      if (servidorSemProcura || !navigator.onLine || !Api.urlConfigurada()) return fim('');
      const cidade = await Lugares.cidadeDoDia(deInputLocal($('f-data').value) || Date.now());
      if (!ref && !cidade) return fim('');
      const chave = Lugares._normalizar(b.nome) + '|' + (ref ? Number(ref.lat).toFixed(2) + ',' + Number(ref.lng).toFixed(2) : cidade);
      if (!procuradas.has(chave)) {
        try {
          const r = await Api.chamar('procurarLoja', Object.assign({ nome: b.nome }, ref ? { lat: ref.lat, lng: ref.lng } : { cidade }), { tempoMs: 15000 });
          procuradas.set(chave, (r && r.achou) || null);
        } catch (e) {
          if (e && e.codigo === 'acao_desconhecida') servidorSemProcura = true; // o servidor ainda é o de antes
          return fim('');
        }
      }
      const a = procuradas.get(chave);
      return a ? fim('achou', Object.assign({}, a, { nomeBusca: b.nome, de: ref ? (Form.modo === 'novo' ? 'gps' : 'lanc') : 'cidade' })) : fim('nao');
    })();
    return b.promessa;
  }
  /** Põe no lançamento o ponto e o endereço da localização achada na internet, e ela passa a ser uma das localizações da pessoa. */
  async function usarAchado(l, a) {
    Object.assign(l, { lat: a.lat, lng: a.lng, precisao: null, endereco: a.endereco || '', enderecoDe: a.endereco ? 'mapa' : '', enderecoMapa: a.endereco || '' });
    const nome = Lugares._normalizar(a.nome) === Lugares._normalizar(l.estabelecimento) ? a.nome : l.estabelecimento;
    try { await Lugares.marcarPontoDoNome(nome, Lugares.catDeLanc(l), { lat: a.lat, lng: a.lng, endereco: a.endereco || '' }); } catch (e) { /* o lançamento já tem o ponto */ }
  }
  /** Salvou antes de a procura terminar: quando a localização chega, ela entra no lançamento (se ele não foi mexido de novo). */
  async function completarLocalDepois(id, marca, nome, promessa) {
    let a = null;
    try { a = await promessa; } catch (e) { a = null; }
    if (!a) return;
    const l = await Banco.obter('lancamentos', id);
    if (!l || l.excluirPendente || l.salvoEm !== marca || l.online === true || Lugares._normalizar(l.estabelecimento) !== Lugares._normalizar(nome)) return;
    await usarAchado(l, a);
    l.alteradoEm = Date.now();
    l.sync = 'pendente';
    await Banco.gravar('lancamentos', l);
    toast(`📍 Localização encontrada: ${a.nome}`, 3000);
    if (naPrincipal()) renderInicio();
    agendarSync(500);
  }
  const NOMES_ONLINE = { mercadolivre: 'Mercado Livre', aliexpress: 'AliExpress', ifood: 'iFood' };
  function nomeOnline(t) {
    const k = Lugares._normalizar(t).replace(/ /g, '');
    const x = Object.keys(NOMES_ONLINE).find(n => k.startsWith(n));
    return x ? NOMES_ONLINE[x] : t.toLowerCase().replace(/(^|\s)(\S)/g, (m, a, c) => a + c.toUpperCase());
  }
  function iconeDoNome(nome) {
    const k = Lugares._normalizar(nome);
    const cat = catLugarDoForm();
    return /mercad|atacad|hortifruti|quitanda|mercearia/.test(k) ? '🛒' : /farmac|drogar|droga/.test(k) ? '💊' : /posto|auto ?posto/.test(k) ? '⛽'
      : /padaria|panific|restauran|lanchon|pizza|churrasc|burg|bar\b|cafe|sorvet|acai/.test(k) ? '🍽️' : /hotel|pousada|hostel/.test(k) ? '🏨' : cat ? Lugares.infoCat(cat).ic : '📍';
  }
  /** O endereço do GPS de agora (o servidor procura; sem internet fica a coordenada). */
  async function enderecoDoGps(token) {
    const p = Form.gps;
    if (!Lugares.temPonto(p) || Form.gpsEndereco !== undefined || !navigator.onLine || !Api.urlConfigurada()) return;
    Form.gpsEndereco = null;
    try {
      const r = await Api.chamar('endereco', { lat: p.lat, lng: p.lng }, { tempoMs: 8000 });
      if (Form.token === token && Form.gps === p) { Form.gpsEndereco = (r && r.endereco) || ''; renderLocalForm(); }
    } catch (e) { /* fica a coordenada */ }
  }
  async function renderLocalForm() {
    const b = $('f-local');
    if (!b || !Form.l || (telaAtual !== 'form' && Form.l == null)) return;
    const token = Form.token;
    const vez = Form.vezLocal = (Form.vezLocal || 0) + 1; // v27: duas chamadas ao mesmo tempo: só a última escreve na tela
    const l = Form.l;
    const estab = $('f-estab').value.trim();
    // o GPS reconheceu uma localização da pessoa (só no lançamento novo, com o Estabelecimento vazio): já vem escolhida
    if (Form.modo === 'novo' && Lugares.temPonto(Form.gps) && !estab && !Form.localEscolhido && !Form.jaDetectou) {
      Form.jaDetectou = true; // só uma vez (se a pessoa apagar o Estabelecimento, não volta sozinho)
      const det = await Lugares.perto(Form.gps, catLugarDoForm() || null);
      if (Form.token !== token) return;
      if (det && !$('f-estab').value.trim()) {
        Form.detectado = det;
        escolherLocalForm(det.g, false);
        return;
      }
    }
    Form.ambiguo = 0;
    let g = await lugarDoForm();
    if (Form.token !== token || Form.vezLocal !== vez) return;
    // revisando/editando: o lançamento já tem o ponto dele e a localização com esse nome fica longe: mostra o do lançamento
    if (g && !g.online && Form.modo !== 'novo' && !Form.localEscolhido && !Form.busca && Lugares.temPonto(l) && (!Lugares.temPonto(g) || Lugares.distancia(l, g) > 300)) g = null;
    Form.lugarId = g ? g.id : null;
    let ic = '📍';
    let titulo;
    let linha = '';
    let classe = '';
    // v27: o que a procura achou (na internet, só se não houver uma localização da pessoa com o ponto dela)
    const busca = Form.busca;
    const achado = busca && Form.achado && (!g || (!g.online && !Lugares.temPonto(g))) ? Form.achado : null;
    const online = !g && !!estab && !Form.localEscolhido && l.online !== false && Lugares.conhecidaOnline(estab);
    const manual = !!(Form.localEscolhido && g);
    if (achado) {
      ic = iconeDoNome(achado.nome);
      titulo = achado.nome;
      const dist = achado.m != null ? `, ${Lugares.textoDistancia(achado.m)} de ${achado.de === 'lanc' ? 'onde você lançou' : 'você'}` : '';
      linha = ['🔎 Achado na internet' + dist, achado.endereco].filter(Boolean).join(' · ');
      classe = 'conhecido';
    } else if (online) {
      ic = '🌐';
      titulo = nomeOnline(estab);
      linha = '🌐 Loja online · sem endereço';
      classe = 'conhecido';
    } else if (g) {
      ic = Lugares.infoCat(g.categoria).ic;
      titulo = g.nome;
      classe = 'conhecido';
      if (g.online) { ic = '🌐'; linha = Form.cadastradoAgora === 'online' && Form.cadastradoId === g.id ? '🌐 Loja online, cadastrada agora (sem endereço)' : '🌐 Loja online · sem endereço'; } // v24
      else if (Form.cadastradoAgora === 'gps' && Form.cadastradoId === g.id) linha = '📍 Cadastrada agora, com o GPS (da próxima vez já vem escolhida)';
      else if (Form.cadastradoAgora === 'mapa' && Form.cadastradoId === g.id) linha = '🗺️ Cadastrada agora, com o mapa (da próxima vez já vem escolhida)';
      else if (Form.detectado && Form.detectado.g.id === g.id) linha = ['📍 Você está aqui', Lugares.textoDistancia(Form.detectado.d), g.endereco].filter(Boolean).join(' · ');
      else if (Lugares.temPonto(g)) linha = g.endereco || (g.pontoAprendido ? '📍 aprendida pelo GPS dos seus lançamentos' : '📍 marcada no mapa');
      else { linha = 'Ainda não marcada no mapa: dá para marcar depois, em Configurações › Minhas localizações'; classe = 'sem-local'; }
      if (busca && !manual && classe === 'conhecido' && !g.online) linha = 'Sua localização' + (g.endereco ? ' · ' + g.endereco : ''); // v27
      if (manual && estab && !g.chaves.has(Lugares._normalizar(estab)) && classe === 'conhecido') linha = 'Você escolheu: não muda mais sozinha, mesmo mudando o Estabelecimento';
    } else if (Form.ambiguo && estab) {
      titulo = estab;
      linha = `Você tem ${Form.ambiguo} localizações com esse nome: toque e escolha a certa.`;
      classe = 'coord';
    } else if (busca && busca.estado === 'procurando') { // v27
      ic = '🔎';
      titulo = `Procurando “${estab}”…`;
      linha = 'Nas suas localizações e na internet';
      classe = 'vazio buscando';
    } else if (Form.modo === 'novo' && Lugares.temPonto(Form.gps)) {
      titulo = Form.gpsEndereco || textoCoord(Form.gps);
      linha = busca && busca.estado === 'nao' ? `Não achei “${estab}”: fica onde você está agora (GPS). Toque para escolher outra.`
        : 'Onde você está agora (GPS). Nenhuma localização sua aqui: toque para escolher.';
      classe = 'coord';
      enderecoDoGps(token);
    } else if (Form.modo !== 'novo' && (Lugares.temPonto(l) || l.endereco)) {
      titulo = l.endereco || textoCoord(l);
      const de = l.enderecoDe || '';
      linha = de === 'mapa' ? '🗺️ Marcada no mapa. Toque para trocar.'
        : /nota|sefaz|ia|xml/i.test(de) || ((l.origem === 'foto' || l.origem === 'arquivo') && l.endereco && de !== 'gps') ? '🧾 Endereço da nota. Toque para trocar.'
          : (busca && busca.estado === 'nao' ? `Não achei “${estab}”: fica o GPS` : 'Pelo GPS') + ', na hora em que você lançou. Se não foi aqui, toque e escolha a localização certa.';
      classe = 'coord';
    } else if (busca && busca.estado === 'nao') { // v27
      const rec = Permissoes.recadoGps(); // VX2: sem o GPS, o motivo
      titulo = `Não achei “${estab}”`;
      linha = rec ? rec.titulo + '. ' + rec.linha + '.' : 'Toque para escolher uma localização sua, marcar no mapa ou cadastrar';
      classe = 'vazio' + (rec ? ' sem-gps' : '');
    } else {
      const rec = Form.modo === 'novo' && Form.buscandoGps ? null : Permissoes.recadoGps(); // VX2: o recado de por que não deu fica aqui (sem aviso na tela)
      if (rec) ic = '🚫';
      titulo = Form.modo === 'novo' && Form.buscandoGps ? 'Buscando a localização…' : rec ? rec.titulo : 'Toque para escolher a localização';
      linha = rec ? rec.linha : '';
      classe = 'vazio' + (rec ? ' sem-gps' : '');
    }
    b.className = 'campo-posto' + (classe ? ' ' + classe : '');
    b.innerHTML = `<span class="cp-ic" aria-hidden="true">${ic}</span><span class="cp-tx"><b>${esc(titulo)}</b>${linha ? `<small>${esc(linha)}</small>` : ''}</span>` +
      '<span class="cp-seta" aria-hidden="true">▾</span>';
    // v27: o aviso ao lado de "Localização": procurando…, ✓ achou, não achei ou escolhida por você
    const st = manual ? 'mao' : !busca || Form.ambiguo ? '' : achado || online || (g && classe !== 'sem-local') ? 'ok' : busca.estado === 'procurando' ? 'busca' : busca.estado === 'nao' ? 'nao' : '';
    $('f-local-st').innerHTML = !st ? '' : `<span class="lc-st ${st}">` + { busca: '<i></i>procurando…', ok: '<i>✓</i>achou', nao: 'não achei', mao: '✋ escolhida por você' }[st] + '</span>';
  }
  /** Escolheu (ou o GPS reconheceu) uma localização: o nome vai para o Estabelecimento. */
  async function escolherLocalForm(g, pelaPessoa) {
    if (!g) return;
    $('f-estab').value = g.nome;
    Form.lugarId = g.id;
    if (pelaPessoa) { Form.lugarManual = g.id; Form.busca = null; Form.achado = null; clearTimeout(relogioBusca); } // v27
    if (pelaPessoa) { Form.localEscolhido = true; Form.alterado = true; if (!Form.detectado || Form.detectado.g.id !== g.id) Form.detectado = null; }
    // a categoria ainda vazia: vem a da localização
    if (!$('f-cat').value) {
      const c = g.categoria === 'posto' ? 'Combustível' : g.categoria;
      if ([...$('f-cat').options].some(o => o.value === c)) $('f-cat').value = c;
    }
    renderLocalForm();
  }
  /** VX2: o GPS não deu (não foi permitido, a localização do celular está desligada…): o motivo e o botão que pede de novo, no alto da janela. */
  function semGpsHtml() {
    const rec = Permissoes.recadoGps();
    return rec ? `<div class="sem-gps-caixa"><b>🚫 ${esc(rec.titulo)}</b><p>Com ele, o app já sabe onde foi o gasto.</p><div id="sem-gps-botao"></div><small class="oculto" id="sem-gps-caminho">${Permissoes.caminho('geolocation')}</small></div>` : '';
  }
  function ligarSemGps(aoDar) {
    const onde = $('sem-gps-botao');
    if (onde) Permissoes.botao(onde, 'geolocation', aoDar, () => { const c = $('sem-gps-caminho'); if (c) c.classList.remove('oculto'); });
  }
  async function abrirFolhaLocal() {
    if (!Form.l) return;
    const token = Form.token;
    const lista = await Lugares.indice();
    if (Form.token !== token) return;
    const ordem = (a, b) => (b.fav - a.fav) || (b.qtd - a.qtd) || String(b.ultima).localeCompare(String(a.ultima)) || a.nome.localeCompare(b.nome);
    // os postos e as oficinas (dos veículos) só aparecem num lançamento de Combustível (aí os postos vêm primeiro)
    const catF = catLugarDoForm();
    const todos = lista.filter(g => (g.categoria !== 'posto' || catF === 'posto') && g.categoria !== 'oficina')
      .sort((a, b) => (catF === 'posto' ? (b.categoria === 'posto') - (a.categoria === 'posto') : 0) || ordem(a, b));
    const atual = await lugarDoForm();
    const marcado = atual ? atual.id : '';
    const aqui = Lugares.temPonto(Form.gps) ? Form.gps : null;
    const linha = (g) => {
      const info = Lugares.infoCat(g.categoria);
      const l1 = g.online ? '<small class="on">🌐 Loja online · sem endereço</small>' // v24
        : Lugares.temPonto(g)
        ? `<small>${esc([g.endereco, aqui ? Lugares.textoDistancia(Lugares.distancia(aqui, g)) : ''].filter(Boolean).join(' · ') || (g.pontoAprendido ? '📍 aprendida pelo GPS' : '📍 marcada no mapa'))}</small>`
        : `<small class="sem">⚠️ ainda não marcada no mapa${g.endereco ? ' · ' + esc(g.endereco) : ''}</small>`;
      const l2 = g.qtd ? `<small>${g.qtd === 1 ? '1 ' + info.um + ' · em ' + Lugares.dataBR(g.ultima) : g.qtd + ' ' + info.varios + ' · o último em ' + Lugares.dataBR(g.ultima)}</small>`
        : '<small>cadastrada por você</small>';
      return `<button type="button" class="pf-lin${g.id === marcado ? ' marcado' : ''}" data-local-folha="${esc(g.id)}"${Form.modo === 'novo' && !Lugares.temPonto(g) && !g.online ? ' data-pergunta="1"' : ''}>` +
        `<span class="pf-ic" aria-hidden="true">${g.online ? '🌐' : g.fav ? '⭐' : info.ic}</span><span class="pf-tx"><b>${esc(g.nome)}</b>${l1}${l2}</span>` +
        (g.id === marcado ? '<span class="pf-ok" aria-hidden="true">✓</span>' : '') + '</button>';
    };
    const favs = todos.filter(g => g.fav);
    const outros = todos.filter(g => !g.fav);
    abrirDialogo('<div class="fundo-dialogo folha-fundo"><div class="dialogo g-folha posto-folha local-folha" role="dialog" aria-label="Qual localização?">' +
      '<div class="puxador"></div><h3>Qual localização?</h3>' + (aqui ? '' : semGpsHtml()) + '<p class="sub">As suas localizações: as que você já usou ou cadastrou.</p>' +
      (favs.length ? '<div class="pf-sec">⭐ Favoritas</div>' + favs.map(linha).join('') : '') +
      (outros.length ? '<div class="pf-sec">Outras localizações que você já usou</div>' + outros.map(linha).join('') : '') +
      (!todos.length ? '<p class="dica" style="margin:10px 2px 0">Nenhuma ainda. Cadastre a primeira.</p>' : '') +
      '<div class="pf-acoes">' + (Form.localEscolhido ? '<button class="botao" type="button" id="lf-sozinho">🔎 Procurar pelo nome do Estabelecimento</button>' : '') + // v27
      '<button class="botao" type="button" id="lf-cadastrar">✏️ Cadastrar nova localização</button>' +
      '<button class="botao pf-gerenciar" type="button" id="lf-gerenciar"><span>⚙️ Gerenciar localizações</span><small>mudar, juntar ou excluir</small></button></div></div></div>',
    () => { /* só fecha */ }, { fora: true });
    const caixa = $('dialogo');
    caixa.querySelectorAll('[data-local-folha]').forEach((el) => {
      el.onclick = async () => {
        const id = el.dataset.localFolha;
        fecharDialogo({ passar: !!el.dataset.pergunta });
        if (Form.token !== token) return;
        const g = await Lugares.porId(id);
        if (!g) return;
        await escolherLocalForm(g, true);
        // sem o ponto no mapa: "Você está no X agora?" (guarda pelo GPS)
        if (Form.modo === 'novo' && !Lugares.temPonto(g) && !g.online) {
          const pos = await Lugares.talvezGuardarPonto(g);
          if (pos && Form.token === token) { Form.gps = pos; renderLocalForm(); }
        }
      };
    });
    ligarSemGps((pos) => { // VX2: permitiu o GPS por aqui: já vale para este lançamento
      fecharDialogo();
      if (Form.token !== token) return;
      Form.gps = pos;
      Form.gpsEndereco = undefined;
      renderLocalForm();
    });
    if ($('lf-sozinho')) $('lf-sozinho').onclick = () => { // v27: desfaz a escolha feita à mão
      fecharDialogo();
      if (Form.token !== token) return;
      Form.localEscolhido = false; Form.lugarManual = ''; Form.lugarId = null; Form.cadastradoAgora = ''; Form.busca = null;
      digitouEstab();
    };
    $('lf-cadastrar').onclick = () => { fecharDialogo({ passar: true }); if (Form.token === token) cadastrarLocalNovo(); };
    $('lf-gerenciar').onclick = () => { fecharDialogo(); quandoHistoricoPronto(() => Lugares.ir('lugares', catLugarDoForm() ? { cat: catLugarDoForm() } : {})); };
  }
  /** "Cadastrar nova localização": nome, categoria e com GPS, com Mapa ou sem marcar no mapa. */
  async function cadastrarLocalNovo() {
    const token = Form.token;
    let posDada = null; // VX2: a posição que veio do botão que pede a permissão
    const L = await listas();
    const catForm = $('f-cat').value || '';
    const cats = L.categorias.slice();
    const op = (k, ic, t, sub, cls) => `<button class="botao cad-op${cls ? ' ' + cls : ''}" type="button" data-cad="${k}"><b>${ic} ${t}</b><small>${sub}</small></button>`;
    abrirDialogo('<div class="fundo-dialogo"><div class="dialogo" role="dialog" aria-label="Cadastrar nova localização">' +
      '<h2>Cadastrar nova localização</h2><label for="cl-nome">Nome da localização</label>' +
      `<input id="cl-nome" autocomplete="off" autocapitalize="words" maxlength="80" placeholder="Ex.: Mercado do Bairro" value="${esc(Form.lugarId ? '' : $('f-estab').value.trim())}">` +
      '<label for="cl-cat">Categoria</label><select id="cl-cat">' +
      cats.map(c => `<option value="${esc(c)}"${c === (catForm || 'Outros') ? ' selected' : ''}>${esc(c)}</option>`).join('') + '</select>' +
      '<p class="erro" id="cl-erro"></p><div id="cl-gps"></div><div class="botoes coluna">' +
      op('gps', '📍', 'Cadastrar com GPS', 'usa onde o celular está agora (esteja lá)', 'primario') +
      op('mapa', '🗺️', 'Cadastrar com Mapa', 'você marca no mapa onde fica') +
      op('sem', '📝', 'Cadastrar sem marcar no mapa', 'só o nome; dá para marcar depois') +
      op('online', '🌐', 'Cadastrar como loja online', 'compra pela internet: fica sem endereço', 'online') + // v24
      '<button class="botao" type="button" data-cad="voltar">Voltar</button></div></div></div>', () => { /* só fecha */ });
    const erro = (t) => { const e = $('cl-erro'); if (e) e.textContent = t; };
    setTimeout(() => { const c = $('cl-nome'); if (c && !c.value) c.focus(); }, 60);
    const INFO = { k: 'loc', singular: 'localização', feminino: true };
    $('dialogo').querySelectorAll('[data-cad]').forEach((btn) => {
      btn.onclick = async () => {
        const k = btn.dataset.cad;
        if (k === 'voltar') { fecharDialogo(); return; }
        const nome = ($('cl-nome').value || '').replace(/\s+/g, ' ').trim();
        if (nome.length < 2) { erro('Escreva o nome.'); $('cl-nome').focus(); return; }
        const catEsc = $('cl-cat').value || 'Outros';
        const cat = catEsc === 'Combustível' ? 'posto' : catEsc;
        const base = { id: '', nome, categoria: cat, endereco: '', lat: null, lng: null, cnpj: '', favorito: null, nomes: [], guardado: false };
        const conferir = async (endereco, ponto, online) => {
          const r = await Lugares.checarNovo({ nome, cat, endereco, ponto, online: !!online });
          if (!r) return 'cadastrar';
          const resp = await Lugares.perguntarDuplicado(r, nome, INFO);
          if (resp === 'usar') { if (Form.token === token) escolherLocalForm(r.igual || r.parecido, true); return 'usou'; }
          return resp === 'cadastrar' ? 'cadastrar' : 'voltou';
        };
        const usar = async (id, como) => {
          if (Form.token !== token) return;
          const g = await Lugares.porId(id);
          if (!g) return;
          Form.cadastradoAgora = como;
          Form.cadastradoId = g.id;
          Form.detectado = null;
          if (!$('f-cat').value && [...$('f-cat').options].some(o => o.value === catEsc)) $('f-cat').value = catEsc;
          await escolherLocalForm(g, true);
          toastSalvo(como === 'sem' ? 'Cadastrada (sem marcar no mapa)' : como === 'online' ? 'Loja online cadastrada' : 'Cadastrada');
          agendarSync(1500);
        };
        if (k === 'online') { // v24: loja online: só o nome e a categoria (sem endereço e sem ponto)
          fecharDialogo();
          if (await conferir('', null, true) !== 'cadastrar') return;
          const x = await Lugares.guardar(base, { pontoManual: false, online: true });
          Lugares.invalidar();
          await usar(x.id, 'online');
          return;
        }
        if (k === 'sem') {
          fecharDialogo();
          if (await conferir('', null) !== 'cadastrar') return;
          const x = await Lugares.guardar(base, { pontoManual: false });
          await usar(x.id, 'sem');
          return;
        }
        if (k === 'gps') {
          const botoes = $('dialogo').querySelectorAll('[data-cad]');
          botoes.forEach(x => { x.disabled = true; });
          btn.querySelector('small').textContent = 'buscando a localização…';
          erro('');
          const pos = posDada || await obterLocalizacao(15000);
          posDada = null;
          if (!$('cl-nome')) return; // a janela fechou
          if (!pos) { // VX2: o motivo e o botão que pede de novo; deu certo, continua daqui
            botoes.forEach(x => { x.disabled = false; });
            btn.querySelector('small').textContent = 'usa onde o celular está agora (esteja lá)';
            Permissoes.caixaGps($('cl-gps'), (p) => { posDada = p; btn.click(); });
            return;
          }
          $('cl-gps').innerHTML = '';
          let endereco = '';
          try { endereco = (await Api.chamar('endereco', { lat: pos.lat, lng: pos.lng }, { tempoMs: 8000 })).endereco || ''; } catch (e) { /* sem endereço */ }
          fecharDialogo();
          if (await conferir(endereco, pos) !== 'cadastrar') return;
          const x = await Lugares.guardar(base, { lat: pos.lat, lng: pos.lng, pontoManual: true, endereco });
          await usar(x.id, 'gps');
          return;
        }
        if (k === 'mapa') {
          fecharDialogo({ passar: true });
          const ponto = Lugares.temPonto(Form.gps) ? Form.gps : Lugares.temPonto(Form.l) ? Form.l : null;
          const p = await Lugares.escolherNoMapa({ titulo: 'Onde fica?', sub: nome, botao: 'Cadastrar aqui', lat: ponto && ponto.lat, lng: ponto && ponto.lng,
            dica: 'Arraste o mapa até o alfinete ficar em cima do lugar, ou toque nele. Dá para aumentar com dois dedos.' });
          if (!p) return;
          if (await conferir(p.endereco || '', p) !== 'cadastrar') return;
          const x = await Lugares.guardar(base, { lat: p.lat, lng: p.lng, pontoManual: true, endereco: p.endereco || '' });
          await usar(x.id, 'mapa');
        }
      };
    });
  }
  $('f-cat').addEventListener('change', () => renderLocalForm());
  $('f-estab').addEventListener('input', digitouEstab); // v27
  $('f-estab').addEventListener('change', () => { Form.detectado = null; renderLocalForm(); if (Form.busca && Form.busca.estado === 'procurando') procurarLocal(); });
  // v23: "Na nota: …" embaixo do estabelecimento e o aviso de que o app está aprendendo
  let relogioEstab = null;
  async function renderEstabNota() {
    const el = $('f-estab-nota');
    if (!el) return;
    const l = Form.l;
    const html = l && typeof Lugares !== 'undefined' && Lugares.avisoDaNota ? await Lugares.avisoDaNota(l, $('f-estab').value) : '';
    const aprendido = l && l.estabAprendido && Form.estab0 && $('f-estab').value.trim() === Form.estab0.trim()
      ? '<div class="aprendendo ok">✨ <b>Reconhecido pela nota:</b> nas outras notas desta pessoa você usou este nome.</div>' : '';
    el.innerHTML = aprendido ? html.replace(/<div class="aprendendo[\s\S]*$/, '') + aprendido : html;
    el.classList.toggle('oculto', !el.innerHTML);
  }
  $('f-estab').addEventListener('input', () => { clearTimeout(relogioEstab); relogioEstab = setTimeout(renderEstabNota, 350); });
  $('f-local').addEventListener('click', () => abrirFolhaLocal());

  /** V10: lançamento confirmado abre para ver (o lápis edita); o que precisa de revisão abre direto no formulário. */
  async function abrirLancamento(id) {
    const l = await Banco.obter('lancamentos', id);
    if (!l) return;
    if (l.status === 'confirmado') { abrirVer({ tipo: 'lanc', id }); return; }
    await editarLancamento(id);
  }
  async function editarLancamento(id, empilhar = true) {
    const l = await Banco.obter('lancamentos', id);
    if (!l) return;
    Form.modo = (l.status === 'revisar' || l.status === 'erro_ia') ? 'revisar' : 'editar';
    Form.repetidoOk = false; // v19
    Form.l = JSON.parse(JSON.stringify(l));
    Form.fotosNovas = [];
    Form.removerIds = [];
    Form.gps = null;
    Form.alterado = false;
    Form.token = novoId();
    await preencherForm();
    mostrarTela('form', { empilhar });
    Rascunho.comecar(rascunhoForm()); // v17
  }

  async function preencherForm() {
    const l = Form.l;
    const L = await listas();
    $('form-titulo').textContent = Form.modo === 'novo' ? 'Novo lançamento' : Form.modo === 'revisar' ? 'Revisar lançamento' : 'Editar lançamento';
    $('f-data').value = paraInputLocal(l.dataHora);
    mostrarData(); // v18: 06/12/2026 12:38
    // v20: veio do "＋ Lançar neste dia" do calendário
    const dEsc = Form.modo === 'novo' && Form.diaEscolhido;
    $('f-dia-aviso').classList.toggle('oculto', !dEsc);
    if (dEsc) $('f-dia-aviso').innerHTML = `📅 Lançando no dia <b>${String(dEsc.getDate()).padStart(2, '0')}/${String(dEsc.getMonth() + 1).padStart(2, '0')}</b> (escolhido no calendário). Dá para mudar a data aqui embaixo.`;
    $('f-desc').value = l.descricao || '';
    $('f-valor').value = l.valorTotal != null ? valorParaCampo(l.valorTotal) : '';
    Form.totalAuto = l.valorTotal == null; // V11: total vazio = acompanha a soma dos itens até a pessoa digitar outro
    // v18: de onde veio o total (a mensagem "o total foi mudado por você" só quando foi a pessoa)
    Form.totalDe = l.valorTotal == null ? 'auto' : l.totalPessoa ? 'pessoa'
      : (l.origem === 'foto' || l.origem === 'arquivo') && l.fonteDados ? 'nota' : l.origem === 'voz' && l.transcricao ? 'falado' : 'pessoa';
    Form.itensMexidos = false;
    preencherSelect($('f-cat'), L.categorias, l.categoria, 'Escolha a categoria');
    preencherSelect($('f-meio'), L.meios, l.meioPagamento, 'Não informado');
    $('f-banco').value = l.banco || '';
    travarBanco();
    $('f-titular').value = l.titular || '';
    $('f-estab').value = l.estabelecimento || '';
    Form.estab0 = l.estabelecimento || ''; // v23: para saber se a pessoa trocou o estabelecimento ou a categoria aprendidos
    Form.cat0 = l.categoria || '';
    renderEstabNota();
    $('f-itens').innerHTML = '';
    Form.notas = Array.isArray(l.notas) && l.notas.length > 1 ? l.notas : []; // v19: mais de uma nota no lançamento
    let notaAtual = 0;
    (l.itens || []).forEach(i => {
      if (Form.notas.length && i.nota && i.nota !== notaAtual) { notaAtual = i.nota; addSeparadorNota(i.nota); }
      addItem(i);
    });
    atualizarSoma();
    await renderCaixaIA();
    marcarFaltandoLanc(); // V11
    await renderFotosForm();
    Form.lugarId = null;
    Form.localEscolhido = false; // v21
    Form.lugarManual = ''; Form.busca = null; Form.achado = null; clearTimeout(relogioBusca); // v27
    Form.jaDetectou = false;
    Form.detectado = null;
    Form.cadastradoAgora = '';
    Form.gpsEndereco = undefined;
    Form.buscandoGps = false;
    renderLocalForm(); // v21
    $('form-salvar').textContent = Form.modo === 'revisar' ? 'Confirmar' : 'Salvar';
    $('form-excluir').classList.toggle('oculto', Form.modo === 'novo');
    Form.mostrado = lerCamposForm(); // v27: para saber o que a pessoa mudou
    Form.leituraChegou = false;
  }

  async function renderCaixaIA() {
    const l = Form.l;
    const el = $('form-ia');
    if (l.origem === 'foto' || l.origem === 'arquivo') { renderCaixaNota(); return; }
    if (l.origem !== 'voz') { el.innerHTML = ''; return; }
    // v19: todos os áudios do lançamento, na ordem em que foram gravados
    const audios = (await Banco.porIndice('arquivos', 'lancamentoId', l.id)).filter(a => a.tipo === 'audio')
      .sort((x, y) => (x.ordem || 0) - (y.ordem || 0) || (x.criadoEm || 0) - (y.criadoEm || 0));
    const varios = audios.length > 1;
    const player = audios.map((audio, k) => {
      const rot = varios ? `<div class="ver-aud-n">🎤 Áudio ${k + 1}</div>` : '';
      const baixado = !audio.blob ? baixados.get(audio.id) : null;
      return rot + (audio.blob || baixado
        ? `<audio controls src="${urlDe(audio.blob || baixado)}"></audio>`
        : audio.enviado
          ? `<div class="ouvir-audio f-ouvir-caixa"${varios ? '' : ' id="f-ouvir-caixa"'}><button class="botao pequeno f-ouvir" type="button"${varios ? '' : ' id="f-ouvir"'} data-arquivo="${esc(audio.id)}">▶️ Ouvir ${varios ? 'o áudio ' + (k + 1) : 'o áudio'}</button>` +
            (k === audios.length - 1 ? '<small class="dica">O áudio está guardado no servidor (precisa de internet).</small>' : '') + '</div>'
          : '<div class="dica">O áudio está guardado no servidor.</div>');
    }).join('') || (l.audiosVoz || l.temAudio ? '<div class="dica">O áudio está guardado no servidor.</div>' : '');
    let classe = '';
    let msg = '';
    if (l.status === 'aguardando_ia') {
      classe = 'laranja';
      msg = '<b>Aguardando a IA.</b> A IA interpreta o áudio sozinha. Se preferir, preencha você mesmo: com valor e categoria preenchidos, o lançamento fica confirmado.';
    } else if (l.status === 'revisar') {
      msg = '<b>A IA preencheu os campos abaixo.</b> Confira, corrija se precisar e toque em Confirmar.<div id="f-falta-resumo"></div>';
    } else if (l.status === 'erro_ia') {
      classe = 'vermelho';
      msg = '<b>A IA não conseguiu interpretar este áudio.</b> Ouça e preencha os campos abaixo.';
    } else {
      msg = '<b>Lançamento feito por voz.</b>';
    }
    const transc = l.transcricao ? `<div class="transcricao">“${esc(l.transcricao)}”</div>` : '';
    const obs = l.observacaoIA ? `<div class="dica">${esc(l.observacaoIA)}</div>` : '';
    el.innerHTML = `<div class="caixa-ia ${classe}">${msg}${transc}${obs}${htmlAjuste(l)}${player}</div>`;
  }

  $('form-ia').addEventListener('click', async (e) => {
    const b = e.target.closest('.f-ouvir');
    if (!b) return;
    const texto = b.textContent;
    b.disabled = true;
    b.textContent = 'Baixando o áudio…';
    try {
      const blob = await baixarArquivo(b.dataset.arquivo);
      const caixa = b.closest('.f-ouvir-caixa');
      if (caixa) caixa.innerHTML = `<audio controls autoplay src="${urlDe(blob)}"></audio>`;
    } catch (err) {
      toast(erroAoBaixar(err, 'o áudio'), 5000);
      if (document.body.contains(b)) { b.disabled = false; b.textContent = texto; }
    }
  });

  /** v18: "🤖 Ajuste automático do app" (o que o app mudou sozinho, não a pessoa). */
  function htmlAjuste(l) {
    return l && l.ajusteAuto ? `<div class="ajuste-auto">🤖 <b>Ajuste automático do app:</b> ${esc(l.ajusteAuto)} Se não foi isso, é só mudar.</div>` : '';
  }
  function renderCaixaNota() {
    const l = Form.l;
    const arq = l.origem === 'arquivo';
    const fonte = arq ? ({ ia: 'do arquivo, pela IA', xml: 'do XML da nota fiscal' }[l.fonteDados] || '')
      : ({ sefaz: 'do site da SEFAZ (pelo QR Code da nota)', ia: 'da foto da nota, pela IA', 'sefaz+ia': 'da nota pela IA (foto e site da SEFAZ)' }[l.fonteDados] || '');
    let classe = '';
    let msg = '';
    if (l.status === 'aguardando_ia') {
      classe = 'laranja';
      msg = `<b>Aguardando a leitura ${arq ? 'do arquivo' : 'da nota'}.</b> A IA lê sozinha. Se preferir, preencha você mesmo: com valor e categoria preenchidos, o lançamento fica confirmado.`;
    } else if (l.status === 'revisar') {
      msg = `<b>Os dados vieram ${fonte || 'da nota'}.</b> Confira, corrija se precisar e toque em Confirmar.<div id="f-falta-resumo"></div>`;
    } else if (l.status === 'erro_ia') {
      classe = 'vermelho';
      msg = arq ? '<b>Não foi possível ler este arquivo.</b> Abra o arquivo abaixo e preencha os campos.' : '<b>Não foi possível ler esta nota.</b> Veja a foto abaixo e preencha os campos.';
    } else {
      msg = `<b>${arq ? 'Lançamento feito por arquivo.' : 'Lançamento feito pela foto da nota.'}</b>${fonte ? ` Dados lidos ${fonte}.` : ''}`;
    }
    const obs = l.observacaoIA ? `<div class="dica">${esc(l.observacaoIA)}</div>` : '';
    $('form-ia').innerHTML = `<div class="caixa-ia ${classe}">${msg}${obs}${htmlAjuste(l)}</div>`;
  }

  /** v19: "🧾 Nota 2 · Padaria Pão Quente · R$ 18,40" antes dos itens de cada nota. */
  function addSeparadorNota(n) {
    const info = (Form.notas || []).find(x => x.n === n) || {};
    const div = document.createElement('div');
    div.className = 'nota-sep';
    div.dataset.nota = String(n);
    div.innerHTML = `<span>🧾 Nota ${n}${info.estabelecimento ? ' · ' + esc(info.estabelecimento) : ''}</span>${info.valor != null ? `<b>${brl(info.valor)}</b>` : ''}`;
    $('f-itens').appendChild(div);
  }
  // item: nome; quantidade × preço de cada = valor (o valor é calculado sozinho)
  // v27: desconto. Na nota, o desconto de um produto já vem descontado no preço dele (item.desconto = quanto foi); o desconto geral é um item
  // com o valor negativo. À mão: o "–" na quantidade, no preço ou no valor transforma a linha em desconto (vermelha, sempre 1); o "–" de novo desfaz.
  const ehDesconto = (i) => !!i && i.valor != null && Number(i.valor) < 0;
  const brlDesconto = (v) => '– ' + brl(Math.abs(v));
  const SEM_TECLA_MENOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (/Macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1); // o teclado de números do iPhone não tem o "–"
  function addItem(i = {}) {
    const div = document.createElement('div');
    const menos = ehDesconto(i);
    if (menos) { const x = Math.abs(Number(i.valor)); i = { nome: i.nome || 'Desconto', qtd: 1, unitario: x, valor: x, auto: i.auto, nota: i.nota }; }
    const comUn = !!(i.unidade && i.unidade !== 'un');
    div.className = 'item-linha' + (comUn ? ' com-un' : '') + (i.auto ? ' auto' : '') + (SEM_TECLA_MENOS ? ' com-menos' : '');
    const tirado = !menos && Number(i.desconto) > 0 ? Number(i.desconto) : 0;
    if (tirado) div.dataset.desconto = String(tirado);
    if (i.unidade) div.dataset.unidade = i.unidade; // V10: kg, un… (vem da nota)
    if (i.auto) div.dataset.auto = '1'; // v18: incluído pelo app (taxa do garçom)
    if (i.nota) div.dataset.nota = String(i.nota); // v19: de qual nota é o item
    const qtd = `<input class="i-qtd" inputmode="decimal" data-num="3" data-sinal="1" placeholder="Qtd" aria-label="Quantidade" value="${esc(qtdParaCampo(i.qtd))}">`;
    div.innerHTML = `<input class="i-nome" placeholder="Item" autocapitalize="sentences" value="${esc(i.nome || '')}">` +
      (SEM_TECLA_MENOS ? '<button type="button" class="i-menos" aria-label="Desconto (liga e desliga)">–</button>' : '') +
      '<button type="button" class="i-tirar" aria-label="Remover item">✕</button>' +
      // v18: a unidade (L, kg) fica dentro da caixa da quantidade (antes ela empurrava as outras caixas)
      '<div class="item-calc">' + (comUn ? `<div class="qtd-un">${qtd}<span class="i-un">${esc(i.unidade)}</span></div>` : qtd) +
      `<span>×</span><input class="i-unit" inputmode="decimal" data-num="3" data-sinal="1" placeholder="${i.unidade && i.unidade !== 'un' ? 'Preço do ' + esc(i.unidade) : 'Preço un.'}" aria-label="Preço de cada" value="${esc(unitParaCampo(i.unitario))}">` +
      `<span>=</span><input class="i-valor" inputmode="decimal" data-num="2" data-sinal="1" placeholder="Valor" aria-label="Valor do item" value="${i.valor != null ? esc(valorParaCampo(i.valor)) : ''}"></div>` +
      (tirado ? `<div class="i-desc">🏷️ Já com o desconto de ${brl(tirado)}${i.valor != null ? ` (sem o desconto: ${brl(Number(i.valor) + tirado)})` : ''}</div>` : '') +
      (i.auto ? '<div class="i-auto">🤖 incluído pelo app</div>' : '');
    const q = div.querySelector('.i-qtd');
    const u = div.querySelector('.i-unit');
    const v = div.querySelector('.i-valor');
    const nome = div.querySelector('.i-nome');
    const ligado = () => div.classList.contains('desc');
    const calcular = (e) => {
      if (ligado()) { // desconto: sempre 1; o preço e o valor são o mesmo número
        const de = e && e.target === v ? v : u;
        const n = lerValor(de.value);
        (de === u ? v : u).value = n != null ? valorParaCampo(n) : '';
        return;
      }
      if (e && e.target === v) return;
      const nq = lerQtd(q.value);
      const nu = lerUnit(u.value);
      if (nq != null && nu != null) v.value = valorParaCampo(Math.round(nq * nu * 100) / 100);
    };
    const marcar = (liga) => {
      div.classList.toggle('desc', liga);
      q.readOnly = liga;
      if (liga) q.tabIndex = -1; else q.removeAttribute('tabindex');
      u.dataset.num = liga ? '2' : '3';
    };
    let antes = null; // como a linha estava antes do "–" (para desfazer sem perder nada)
    const trocar = (liga) => {
      if (liga === ligado()) return;
      Form.alterado = true;
      Form.itensMexidos = true;
      if (liga) {
        antes = { q: q.value, u: u.value, v: v.value, nome: nome.value };
        const de = document.activeElement === v || !u.value.trim() ? v : u; // vale o campo em que o "–" foi teclado
        const n = lerValor(de.value);
        const noQtd = document.activeElement === q;
        marcar(true);
        q.value = '1';
        [u, v].forEach((x) => { if (x !== document.activeElement) x.value = n != null ? valorParaCampo(n) : ''; });
        if (!nome.value.trim()) { nome.value = 'Desconto'; antes.nomeAuto = true; } // o nome pode ser outro: é só escrever
        antes.depois = lerValor(v.value);
        if (noQtd) u.focus();
      } else {
        marcar(false);
        if (antes && antes.depois === lerValor(v.value)) { q.value = antes.q; u.value = antes.u; v.value = antes.v; } // não mudou o número: volta como estava
        else { q.value = '1'; u.value = v.value; }
        if (nome.value.trim() === 'Desconto' && (!antes || antes.nomeAuto)) nome.value = '';
        antes = null;
      }
      atualizarSoma();
    };
    if (menos) marcar(true);
    [q, u, v].forEach(x => x.addEventListener('sinal', (e) => trocar(e.detail && e.detail.colado ? true : !ligado())));
    const bMenos = div.querySelector('.i-menos');
    if (bMenos) bMenos.onclick = () => { trocar(!ligado()); (lerValor(v.value) == null ? v : nome).focus(); };
    [q, u, v].forEach(x => x.addEventListener('input', (e) => {
      calcular(e);
      if (div.dataset.desconto) { delete div.dataset.desconto; const t = div.querySelector('.i-desc'); if (t) t.remove(); } // a pessoa mudou o preço: a etiqueta não vale mais
    }));
    div.querySelector('.i-tirar').onclick = () => { div.remove(); Form.alterado = true; Form.itensMexidos = true; atualizarSoma(); };
    div.querySelectorAll('input').forEach(x => x.addEventListener('input', atualizarSoma));
    $('f-itens').appendChild(div);
  }
  function lerItensForm() {
    return Array.from($('f-itens').querySelectorAll('.item-linha')).map(d => {
      const qtd = lerQtd(d.querySelector('.i-qtd').value);
      const unitario = lerUnit(d.querySelector('.i-unit').value);
      let valor = lerValor(d.querySelector('.i-valor').value);
      if (d.classList.contains('desc')) { // v27: desconto: 1 item com o valor negativo
        const n = valor != null ? valor : unitario;
        const nome = d.querySelector('.i-nome').value.trim();
        if (!n) return { nome: nome === 'Desconto' ? '' : nome, qtd: null, unitario: null, valor: null }; // sem o número, não é nada
        const item = { nome: nome || 'Desconto', qtd: 1, unitario: -n, valor: -n };
        if (d.dataset.auto) item.auto = true;
        if (d.dataset.nota) item.nota = Number(d.dataset.nota);
        return item;
      }
      if (valor == null && qtd != null && unitario != null) valor = Math.round(qtd * unitario * 100) / 100;
      const item = { nome: d.querySelector('.i-nome').value.trim(), qtd, unitario, valor };
      if (Number(d.dataset.desconto) > 0) item.desconto = Number(d.dataset.desconto); // v27: já descontado no preço
      if (d.dataset.unidade) item.unidade = d.dataset.unidade;
      if (d.dataset.auto) item.auto = true; // v18
      if (d.dataset.nota) item.nota = Number(d.dataset.nota); // v19
      return item;
    }).filter(i => i.nome || i.valor != null);
  }
  function atualizarSoma(preencher = true) { // preencher=false: a pessoa está mexendo no total
    const it = lerItensForm();
    const soma = Math.round(it.reduce((s, i) => s + (i.valor || 0), 0) * 100) / 100;
    const temValor = it.some(i => i.valor != null);
    // V11: o total vai sendo preenchido sozinho com a soma (itens negativos, como um desconto, entram na conta);
    // se a pessoa digitar outro total, vale o dela
    if (Form.totalAuto && preencher) $('f-valor').value = temValor ? valorParaCampo(soma) : '';
    $('f-soma').innerHTML = !temValor ? '' : textoSoma(soma, lerValor($('f-valor').value));
  }
  /** v18: a data e a hora aparecem como 06/12/2026 12:38 (em alguns celulares o campo mostrava 2026-12-06T12:38). */
  function mostrarData() {
    const v = $('f-data').value || '';
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(v);
    $('f-data-txt').textContent = m ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}` : '';
    $('f-data').classList.toggle('com-txt', !!m);
  }
  ['input', 'change'].forEach(ev => $('f-data').addEventListener(ev, mostrarData));
  /** v18: a mensagem embaixo do total diz de onde veio a diferença (nota, arredondamento, desconto ou a pessoa). */
  function textoSoma(soma, total) {
    const s = `Soma dos itens: ${brl(soma)}`;
    const span = (t, c) => `<span class="soma18 ${c}">${t}</span>`;
    if (Form.totalAuto || total == null) return span(`${s} (o total acompanha a soma)`, 'neutro');
    const dif = Math.round((total - soma) * 100) / 100;
    const deQuem = Form.totalDe === 'falado' ? 'o total que você falou' : 'o total da nota';
    if (Math.abs(dif) < 0.005) return span(`${s} ✓ igual ${Form.totalDe === 'nota' ? 'ao total da nota' : Form.totalDe === 'falado' ? 'ao total que você falou' : 'ao total'}`, 'ok');
    if (Form.totalDe === 'pessoa') return span(`${s} (o total foi mudado por você)`, 'neutro');
    if (Math.abs(dif) <= 0.05) return span(`${s} · ${Form.totalDe === 'falado' ? 'o total é o que você falou' : 'o total é o da nota'} (${brl(Math.abs(dif))} de arredondamento)`, 'neutro');
    if (dif < 0) return span(`${s} · desconto de ${brl(-dif)} ✓`, 'ok');
    return span(`${s} · faltam ${brl(dif)} para ${deQuem} (${brl(total)}): confira os itens`, 'aviso');
  }
  /** v18: o aviso do ajuste automático continua enquanto o que o app fez continua lá. */
  function ajusteParaSalvar(itens) {
    const a = (Form.l && Form.l.ajusteAuto) || '';
    if (!a) return '';
    if (/taxa do garçom/.test(a)) return itens.some(i => i.auto) ? a : '';
    return Form.itensMexidos ? '' : a;
  }
  $('f-itens').addEventListener('input', (e) => {
    Form.itensMexidos = true;
    const d = e.target.closest('.item-linha');
    if (d && d.dataset.auto) { delete d.dataset.auto; d.classList.remove('auto'); const t = d.querySelector('.i-auto'); if (t) t.remove(); } // mudou: agora é da pessoa
  });
  $('f-add-item').onclick = () => { addItem(); Form.alterado = true; Form.itensMexidos = true; };
  // pagamento em dinheiro: o dinheiro está com a pessoa, não tem banco/conta (o titular continua)
  function ehDinheiro(meio) {
    return /^(dinheiro|especie|em especie)$/.test(String(meio || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase());
  }
  function travarBanco() {
    const dinheiro = ehDinheiro($('f-meio').value);
    const b = $('f-banco');
    if (dinheiro) b.value = '';
    b.disabled = dinheiro;
    b.placeholder = dinheiro ? 'Não se aplica (dinheiro)' : 'Ex.: Nubank';
  }
  $('f-meio').addEventListener('change', travarBanco);
  $('f-valor').addEventListener('input', () => {
    Form.totalAuto = !$('f-valor').value.trim();
    Form.totalDe = Form.totalAuto ? 'auto' : 'pessoa'; // v18
    Form.itensMexidos = true;
    atualizarSoma(false);
  });
  // (escolher foto não conta como alteração sozinho: só se a pessoa usar a foto no recorte)
  $('tela-form').addEventListener('input', (e) => { if (e.target.type !== 'file') { Form.alterado = true; marcarFaltandoLanc(); } });
  $('tela-form').addEventListener('change', (e) => { if (e.target.type !== 'file') { Form.alterado = true; marcarFaltandoLanc(); } });

  function miniatura(blob, chave) {
    const conteudo = blob ? `<img src="${urlDe(blob)}" alt="foto" decoding="async">` : '<div class="sem-arquivo">☁️ Foto guardada no servidor<b>Toque para ver</b></div>';
    return `<div class="foto" data-ver="${esc(chave)}" role="button" aria-label="Ver a foto">${conteudo}` +
      `<button class="remover" type="button" data-remover="${esc(chave)}" aria-label="Remover foto">✕</button></div>`;
  }

  // ------------------------------------------------------------------
  //  Ver as fotos em tela cheia (e baixar do servidor as que já saíram do celular)
  // ------------------------------------------------------------------
  const listasVisor = {}; // id da lista na tela -> [{ chave, blob, arquivoId }]
  const baixados = new Map(); // arquivos baixados nesta sessão (não são gravados de volta no celular)
  async function baixarArquivo(arquivoId) {
    if (baixados.has(arquivoId)) return baixados.get(arquivoId);
    if (!navigator.onLine) throw new Api.ErroRede('Sem internet.');
    const blob = await Api.baixarArquivo(arquivoId);
    baixados.set(arquivoId, blob);
    return blob;
  }
  function erroAoBaixar(e, oque = 'a foto') {
    if (e instanceof Api.ErroRede) return `Sem internet para baixar ${oque}. Ela continua guardada no servidor: tente de novo quando estiver conectado.`;
    return mensagemErroGeral(e);
  }
  function abrirVisor(lista, chave) {
    const itens = listasVisor[lista] || [];
    const i = itens.findIndex(x => x.chave === chave);
    if (i < 0) return;
    Visor.abrir(itens.map(x => ({ blob: x.blob, arquivoId: x.arquivoId })), i, {
      baixar: (item) => baixarArquivo(item.arquivoId),
      mensagemErro: (e) => erroAoBaixar(e)
    });
  }
  /** Toque na miniatura: abre a foto. Toque no "✕": devolve a chave para remover. */
  function toqueNaMiniatura(e, lista) {
    const b = e.target.closest('[data-remover]');
    if (b) return b.dataset.remover;
    const f = e.target.closest('[data-ver]');
    if (f) abrirVisor(lista, f.dataset.ver);
    return null;
  }
  async function renderFotosForm() {
    const existentes = Form.modo === 'novo' ? [] : (await Banco.porIndice('arquivos', 'lancamentoId', Form.l.id))
      .filter(a => a.tipo === 'foto' && !a.remover && !Form.removerIds.includes(a.id));
    const html = existentes.map(a => miniatura(a.blob, 'e:' + a.id)).concat(Form.fotosNovas.map(f => miniatura(f.blob, 'n:' + f.id)));
    listasVisor['f-fotos'] = existentes.map(a => ({ chave: 'e:' + a.id, blob: a.blob || null, arquivoId: a.id }))
      .concat(Form.fotosNovas.map(f => ({ chave: 'n:' + f.id, blob: f.blob, arquivoId: '' })));
    $('f-fotos').innerHTML = html.join('') || '<small class="dica">Nenhuma foto.</small>';
    // v18: os PDF e XML do "Lançar por arquivo" (para abrir enquanto confere)
    const docs = Form.modo === 'novo' ? [] : (await Banco.porIndice('arquivos', 'lancamentoId', Form.l.id)).filter(a => a.tipo === 'documento' && !a.remover);
    const caixaDocs = $('f-docs');
    if (caixaDocs) { caixaDocs.innerHTML = docs.map(a => htmlArquivo(a, true)).join(''); caixaDocs.classList.toggle('oculto', !docs.length); }
    Rascunho.mudou(); // v17
  }
  $('f-fotos').addEventListener('click', (e) => {
    const chave = toqueNaMiniatura(e, 'f-fotos');
    if (!chave) return;
    const [tipo, id] = chave.split(/:(.+)/);
    if (tipo === 'e') Form.removerIds.push(id);
    else Form.fotosNovas = Form.fotosNovas.filter(f => f.id !== id);
    Form.alterado = true;
    renderFotosForm();
  });

  /** Abre a tela de recorte para cada foto escolhida na galeria; guarda as que a pessoa usar. */
  async function adicionarFotos(input, destino, opcoes = {}) {
    const arquivos = Array.from(input.files || []);
    input.value = '';
    let n = 0;
    for (let i = 0; i < arquivos.length; i++) {
      try {
        const r = await Recorte.abrir(arquivos[i], Object.assign({ titulo: arquivos.length > 1 ? `Foto ${i + 1} de ${arquivos.length}` : '' }, opcoes));
        if (r.acao === 'voltar') break; // "voltar" do Android: desiste das fotos restantes
        if (r.acao === 'usar') { destino.push({ id: novoId(), blob: r.blob, qr: r.qr || null }); n++; }
      } catch (e) {
        toast('Não foi possível usar uma das fotos: ' + e.message, 4500);
      }
    }
    return n;
  }
  // câmera do app (ou a do celular, se a pessoa preferir nas configurações)
  function usaCameraDoCelular() { return prefCameraSistema || !Camera.suportada(); }
  function obterFotoCamera(titulo, galeria) {
    if (usaCameraDoCelular()) return Camera.abrirSistema();
    return Camera.abrir({ titulo, galeria: !!galeria });
  }
  /**
   * Tira a foto e vai direto para o recorte ("Repetir foto" volta para a câmera). Devolve quantas fotos foram guardadas.
   * v23: opcoes.galeria mostra o botão "Galeria" na câmera do app; opcoes.outra mostra "Usar e tirar outra" no recorte
   * (guarda a foto e abre a câmera de novo); opcoes.aoUsar(foto) é chamado a cada foto guardada (ex.: a IA já começa a ler).
   */
  async function tirarFotos(destino, opcoes = {}) {
    let n = 0;
    const guardar = (r) => {
      const foto = { id: novoId(), blob: r.blob, qr: r.qr || null };
      destino.push(foto);
      n++;
      if (opcoes.aoUsar) { try { opcoes.aoUsar(foto); } catch (e) { /* segue */ } }
    };
    for (;;) {
      const titulo = typeof opcoes.tituloFoto === 'function' ? opcoes.tituloFoto(n) : opcoes.tituloCamera;
      const arquivo = await obterFotoCamera(titulo, opcoes.galeria);
      if (!arquivo) return n;
      if (arquivo.galeria) { // v23: escolheu na galeria pela câmera: recorta cada uma
        const arqs = arquivo.galeria;
        for (let i = 0; i < arqs.length; i++) {
          try {
            const r = await Recorte.abrir(arqs[i], Object.assign({}, opcoes, { repetir: false, outra: false, titulo: arqs.length > 1 ? `Foto ${i + 1} de ${arqs.length}` : '' }));
            if (r.acao === 'voltar') break;
            if (r.acao === 'usar') guardar(r);
          } catch (e) {
            toast('Não foi possível usar uma das fotos: ' + e.message, 4500);
          }
        }
        return n;
      }
      let r;
      try {
        // (com a câmera do próprio celular, abrir de novo precisa de um toque logo antes: lá o "Usar e tirar outra" não aparece)
        r = await Recorte.abrir(arquivo, Object.assign({ repetir: true }, opcoes, { outra: !!opcoes.outra && !usaCameraDoCelular() }));
      } catch (e) {
        fecharCamada(); // a entrada que a câmera deixou para o recorte
        toast('Não foi possível usar a foto: ' + e.message, 4500);
        return n;
      }
      if (r.acao === 'repetir') continue;
      if (r.acao === 'outra') { guardar(r); continue; } // v23: guarda e abre a câmera de novo
      if (r.acao === 'usar') { guardar(r); return n; }
      return n;
    }
  }
  const OPCOES_COMPROVANTE = { tituloCamera: 'Foto da nota ou comprovante' };
  $('f-camera').onclick = async () => {
    if (await tirarFotos(Form.fotosNovas, OPCOES_COMPROVANTE)) { Form.alterado = true; renderFotosForm(); }
  };
  $('f-galeria').onchange = async (e) => {
    if (await adicionarFotos(e.target, Form.fotosNovas)) { Form.alterado = true; renderFotosForm(); }
  };

  // ------------------------------------------------------------------
  //  v27: enquanto o formulário está aberto, o lançamento pode mudar por outro caminho (a IA acabou de ler a nota, outro
  //  celular, o organizador). Ao salvar, o app parte do que está guardado AGORA e põe por cima só o que a pessoa mudou aqui.
  //  Form.mostrado = o que os campos mostravam quando o formulário abriu.
  // ------------------------------------------------------------------
  function lerCamposForm() {
    const itens = lerItensForm();
    let valor = lerValor($('f-valor').value);
    if (valor == null && itens.some(i => i.valor != null)) valor = Math.round(itens.reduce((s, i) => s + (i.valor || 0), 0) * 100) / 100;
    const meio = $('f-meio').value;
    return {
      dataHora: deInputLocal($('f-data').value), descricao: $('f-desc').value.trim(), itens, valorTotal: valor, categoria: $('f-cat').value,
      meioPagamento: meio, banco: ehDinheiro(meio) ? '' : $('f-banco').value.trim(), titular: $('f-titular').value.trim(), estabelecimento: $('f-estab').value.trim()
    };
  }
  const igualCampo = (a, b) => JSON.stringify(a === undefined ? null : a) === JSON.stringify(b === undefined ? null : b);
  /** O lançamento guardado agora + o que a pessoa mudou neste formulário. null = foi excluído enquanto isso. */
  async function juntarForm() {
    const campos = lerCamposForm();
    if (Form.modo === 'novo') return Object.assign(Form.l, campos);
    const salvo = await Banco.obter('lancamentos', Form.l.id);
    if (!salvo || salvo.excluirPendente) return null;
    const l = JSON.parse(JSON.stringify(salvo));
    Object.keys(campos).forEach((k) => { if (!Form.mostrado || !igualCampo(campos[k], Form.mostrado[k])) l[k] = campos[k]; });
    if (Form.l.estabAprendido === false) l.estabAprendido = false;
    Form.l = l;
    return l;
  }

  /** O lançamento foi excluído enquanto a pessoa mexia nele: o que está na tela não se perde (se ela quiser, vira um novo). */
  const PERGUNTA_EXCLUIDO = (oque) => escolher(`${oque} foi excluído em outro celular enquanto você mexia nele.`, [
    { texto: 'Guardar como novo', valor: 'novo', classe: 'primario' }, { texto: 'Não guardar', valor: 'nao' }], { importante: true });
  function virarNovo() {
    const l = Object.assign({}, Form.l, { id: novoId(), criadoEm: Date.now(), versaoBase: 0, status: 'confirmado' });
    ['srv', 'tentouEnviar', 'qtdFotos', 'temAudio', 'participante', 'notas', 'recusa', 'recuperar', 'salvoEm', 'fotosNota', 'qrNota', 'observacaoIA'].forEach(k => { delete l[k]; });
    Form.l = l;
    Form.modo = 'novo';
    Form.mostrado = null;
    Form.removerIds = [];
    Rascunho.apagar();
    Rascunho.comecar(rascunhoForm());
    Rascunho.guardarAgora();
  }

  async function salvarForm() {
    const mudouItens = !Form.mostrado || !igualCampo(lerItensForm(), Form.mostrado.itens);
    let l = await juntarForm();
    if (!l) { // (outro celular da conta ou o organizador excluiu enquanto o formulário estava aberto)
      const r = await PERGUNTA_EXCLUIDO('Este lançamento');
      if (!r) return; // continua no formulário
      if (r === 'nao') { Rascunho.apagar(); concluirEVoltar(); return; }
      virarNovo();
      l = await juntarForm();
    }
    const itens = l.itens || [];
    const valor = l.valorTotal;
    const categoria = l.categoria;
    const aguardandoIA = l.status === 'aguardando_ia';
    const completo = valor != null && valor > 0 && !!categoria;
    if (!aguardandoIA && !completo) {
      const descontao = valor != null && valor <= 0 && itens.some(ehDesconto);
      toast(descontao ? 'O desconto está maior que os itens: confira os valores.' : valor == null || valor <= 0 ? 'Informe o valor.' : 'Escolha a categoria.', descontao ? 4000 : undefined);
      return;
    }
    if (!l.descricao && itens.length) l.descricao = (itens.some(i => i.nome && !ehDesconto(i)) ? itens.filter(i => !ehDesconto(i)) : itens).map(i => i.nome).filter(Boolean).join(', ');
    if (mudouItens || Form.modo === 'novo') l.ajusteAuto = ajusteParaSalvar(itens); // v18
    // v23: a pessoa trocou o que o app aprendeu: sai o ✨ (e a próxima nota já conta o nome novo)
    if (l.estabAprendido && l.estabelecimento !== String(Form.estab0 || '').trim()) l.estabAprendido = false;
    if (l.catAprendida && l.categoria !== Form.cat0) l.catAprendida = false;
    if (Form.totalDe === 'pessoa' && l.valorTotal != null) l.totalPessoa = true; // v18: só neste celular (a mensagem do total)
    // v19: o mesmo gasto lançado duas vezes (mesmo valor, mesmo lugar, até 30 minutos): pergunta (a pessoa pode salvar mesmo assim)
    if ((Form.modo === 'novo' || Form.modo === 'revisar') && !Form.repetidoOk && completo) {
      const dup = await lancamentoParecido(l);
      if (dup) {
        const r = await perguntarRepetido(l, dup, Form.modo === 'novo');
        if (r === 'ver') { abrirLancamento(dup.id); return; }
        if (r === 'nao') {
          Form.alterado = false; Form.fotosNovas = [];
          if (Form.modo === 'novo') { Rascunho.apagar(); toast('Não foi salvo (era repetido).'); concluirEVoltar(); }
          else { await excluirLancamentoId(l.id); concluirEVoltar(); }
          return;
        }
        if (r !== 'salvar') return;
        Form.repetidoOk = true;
      }
    }
    if (Form.modo === 'revisar' || (aguardandoIA && completo)) l.status = 'confirmado';
    // v21: a localização escolhida no campo "Localização" (ou reconhecida pelo GPS) vale: o ponto e o endereço dela
    const gLocal = l.estabelecimento || Form.localEscolhido ? await lugarDoForm() : null;
    const procurou = Form.busca; // v27: a pessoa digitou o Estabelecimento (e o app podia procurar)
    // v24: loja online (a escolhida, ou uma conhecida como o Mercado Livre): sem endereço e sem ponto no mapa
    const online = gLocal ? !!gLocal.online : !!(l.estabelecimento && Lugares.conhecidaOnline(l.estabelecimento) && l.online !== false);
    if (online) Object.assign(l, { online: true, lat: null, lng: null, precisao: null, endereco: '', enderecoDe: '', enderecoMapa: '' });
    else if (l.online === true) l.online = false;
    if (Form.modo === 'novo' && Form.gps && !online) Object.assign(l, Form.gps);
    const usarLocal = !online && gLocal && Lugares.temPonto(gLocal) && (Form.localEscolhido || Form.modo === 'novo' || !Lugares.temPonto(l) || !!procurou);
    // v27: a localização achada na internet pelo nome do Estabelecimento (ou que ainda está sendo procurada: completa depois)
    const achado = !online && !usarLocal && !Form.ambiguo && procurou && Form.achado ? Form.achado : null;
    const procurando = !online && !usarLocal && !Form.ambiguo && procurou && procurou.estado === 'procurando' && navigator.onLine ? procurarLocal() : null;
    if (achado) await usarAchado(l, achado);
    if (usarLocal) {
      Object.assign(l, { lat: gLocal.lat, lng: gLocal.lng, precisao: null });
      let end = gLocal.endereco || '';
      if (!end && Form.localEscolhido) { // sem o endereço guardado: o servidor procura; sem internet, fica a coordenada
        try { if (navigator.onLine && Api.urlConfigurada()) end = (await Api.chamar('endereco', { lat: gLocal.lat, lng: gLocal.lng }, { tempoMs: 6000 })).endereco || ''; } catch (e) { /* sem endereço */ }
        if (!end) end = '📍 ' + textoCoord(gLocal);
      }
      if (end) Object.assign(l, { endereco: end, enderecoDe: 'mapa', enderecoMapa: end });
    }
    // V12: o lugar pelo nome (o app aprende: um lugar só com esse nome usa o ponto dele; mais de um, pergunta qual)
    if (!online && !usarLocal && !achado && l.estabelecimento && (Form.modo === 'novo' || l.lat == null) && l.origem !== 'foto' && l.origem !== 'arquivo') {
      const p = await Lugares.pontoPeloNome(l.estabelecimento, Lugares.catDeLanc(l), l.lat != null ? { lat: l.lat, lng: l.lng } : null);
      if (p === false) return; // voltou na pergunta: continua no formulário
      if (p) {
        Object.assign(l, { lat: p.lat, lng: p.lng, precisao: null });
        if (p.endereco) Object.assign(l, { endereco: p.endereco, enderecoDe: 'mapa', enderecoMapa: p.endereco });
        if (p.mapa) await Lugares.marcarPontoDoNome(l.estabelecimento, Lugares.catDeLanc(l), p);
      }
    }
    if (/^(IA|SEFAZ|XML)$/.test(l.alteradoPor || '')) l.alteradoPor = ''; // V11: a pessoa conferiu: sai o "✨ IA"
    l.alteradoEm = Date.now();
    l.salvoEm = l.alteradoEm; // v27: foi este formulário que salvou (o rascunho dele pode sair)
    l.sync = 'pendente';

    const botao = $('form-salvar');
    botao.disabled = true;
    try {
      // pega o estado mais recente salvo no aparelho (a sincronização pode ter atualizado algo)
      const salvo = await Banco.obter('lancamentos', l.id);
      if (salvo) {
        // (o endereço que a pessoa acabou de escolher no campo "Localização" vale mais que o guardado)
        ['versaoBase', 'tentouEnviar', 'participante', 'transcricao', 'observacaoIA', 'qtdFotos', 'temAudio', 'fonteDados', 'chaveNota', 'srv', 'notas', 'recusa', 'recuperar']
          .concat(usarLocal || online || achado || l.enderecoDe === 'mapa' ? [] : ['endereco', 'enderecoDe']).forEach(k => {
            if (salvo[k] !== undefined) l[k] = salvo[k];
          });
        delete l.recusa; // v27: foi mudado: o servidor confere de novo logo
      }
      // v17: o lançamento e as fotos vão juntos, numa gravação só (ou tudo, ou nada), gravada de verdade no celular
      const ops = [['lancamentos', l]];
      const agora = Date.now();
      Form.fotosNovas.forEach((f, i) => ops.push(['arquivos', {
        id: f.id, lancamentoId: l.id, tipo: 'foto', mime: 'image/jpeg', blob: f.blob,
        tamanho: f.blob.size, criadoEm: agora + i, enviado: false
      }]));
      for (const id of Form.removerIds) {
        const a = await Banco.obter('arquivos', id);
        if (!a) continue;
        if (a.enviado) { a.remover = true; ops.push(['arquivos', a]); } else ops.push(['apagar', 'arquivos', id]);
      }
      await Banco.gravarJunto(ops);
    } catch (e) {
      erroAoGravar(e);
      return;
    } finally {
      botao.disabled = false;
    }
    Rascunho.apagar(); // v17
    toastSalvo(Form.modo === 'revisar' ? 'Lançamento confirmado' : 'Lançamento salvo');
    if (procurando) completarLocalDepois(l.id, l.salvoEm, procurou.nome, procurando); // v27
    concluirEVoltar();
    agendarSync(800);
  }
  $('form-salvar').onclick = salvarForm;

  /** Apaga o lançamento (V13: também usado pelo menu de segurar). */
  /** v19: outro lançamento com o mesmo valor, no mesmo lugar, até 30 minutos antes ou depois. */
  async function lancamentoParecido(l) {
    if (l.valorTotal == null) return null;
    const lugar = (x) => normBusca(x.estabelecimento || x.descricao || '').replace(/[^a-z0-9]+/g, ' ').trim();
    const meu = lugar(l);
    if (!meu) return null;
    const quando = l.dataHora || Date.now();
    const todos = await Banco.todos('lancamentos');
    return todos.find(x => x.id !== l.id && !x.excluirPendente && x.valorTotal != null && Math.abs(Number(x.valorTotal) - Number(l.valorTotal)) < 0.005 &&
      Math.abs((x.dataHora || 0) - quando) <= 30 * 60 * 1000 && lugar(x) === meu) || null;
  }
  async function perguntarRepetido(l, dup, novo) {
    const hm = (t) => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    const dia = (t) => (chaveDia(t) === chaveDia(Date.now()) ? 'hoje' : new Date(t).toLocaleDateString('pt-BR'));
    const quem = dup.participante && dup.participante !== ((await Perfil.obter()) || {}).nome ? `lançado por ${dup.participante}` : 'lançado por você';
    const html = '<h2 class="aviso">⚠️ Parece repetido</h2><p>Já tem um lançamento igual, quase no mesmo horário:</p>' +
      `<div class="rep-caixa"><b>${esc(descricaoLanc(dup))}${dup.estabelecimento && dup.estabelecimento !== dup.descricao ? ' · ' + esc(dup.estabelecimento) : ''}</b>` +
      `<small>${esc(dia(dup.dataHora))} às ${esc(hm(dup.dataHora))} · ${esc(brl(dup.valorTotal))}${dup.meioPagamento ? ' · ' + esc(dup.meioPagamento) : ''} · ${esc(quem)}</small></div>` +
      `<p class="dica">O novo: <b>${esc(brl(l.valorTotal))}</b> no mesmo lugar, ${esc(dia(l.dataHora))} às ${esc(hm(l.dataHora))}.</p>`;
    return escolher(html, [
      { texto: 'É outro gasto: salvar mesmo assim', valor: 'salvar', classe: 'primario' },
      { texto: '👁️ Ver o que já existe', valor: 'ver' },
      { texto: novo ? 'Não salvar (era repetido)' : 'Excluir este (era repetido)', valor: 'nao' }
    ], { html: true });
  }

  async function excluirLancamentoId(id) {
    const l = await Banco.obter('lancamentos', id);
    let precisaEnviar = false;
    if (l) {
      if (!l.tentouEnviar && !l.versaoBase) {
        await Sync.apagarLocal(l.id); // nunca foi enviado: basta apagar daqui
      } else {
        l.excluirPendente = true;
        l.alteradoEm = Date.now();
        await Banco.gravar('lancamentos', l);
        precisaEnviar = true;
      }
    }
    if (precisaEnviar) toastSalvo('Lançamento excluído');
    else toast('Lançamento excluído.');
    agendarSync(800);
  }
  $('form-excluir').onclick = async () => {
    if (!await confirmar('Excluir este lançamento?', 'Excluir', 'Cancelar')) return;
    await excluirLancamentoId(Form.l.id);
    concluirEVoltar();
  };
  $('form-voltar').onclick = () => voltar();

  // ------------------------------------------------------------------
  //  Lançamento por voz
  // ------------------------------------------------------------------
  // v19: mais de um áudio no mesmo lançamento ("Gravar mais"); a IA ouve todos e olha as fotos
  const Voz = { audios: [], fotos: [], gps: null, relogio: null, token: null, audioId: '', tocando: null };
  const MAX_AUDIOS = 6;

  function abrirVoz(opts = {}) {
    if (!Gravador.suportado()) { toast('Este navegador não permite gravar áudio. Use o Chrome.', 4500); return; }
    pararAudioVoz();
    Voz.audios = [];
    Voz.fotos = [];
    Voz.gps = null;
    Voz.dia = opts.dia || null; // v25: dia escolhido no calendário
    Voz.token = novoId();
    $('voz-mic').classList.remove('gravando');
    $('voz-mic').textContent = '🎤';
    Voz.audioId = novoId(); // v17: o áudio no rascunho
    renderAudiosVoz();
    renderFotosVoz();
    mostrarTela('voz');
    Rascunho.comecar(rascunhoVoz()); // v17
    if (!Voz.dia) capturarGpsVoz(Voz.token); // v25: num dia que passou, sem a localização
  }

  // a localização é registrada sem aparecer na tela
  function capturarGpsVoz(token) {
    obterLocalizacao().then(pos => { if (Voz.token === token) Voz.gps = pos; });
  }

  function atualizarTempo() {
    $('voz-tempo').textContent = `Gravando${Voz.audios.length ? ' o áudio ' + (Voz.audios.length + 1) : ''}… ${fmtDuracao(Gravador.segundos())} — toque para parar`;
  }

  async function comecarGravacao() {
    if (Voz.audios.length >= MAX_AUDIOS) { toast(`Dá para gravar até ${MAX_AUDIOS} áudios num lançamento.`); return; }
    pararAudioVoz();
    try {
      await Gravador.iniciar();
    } catch (e) {
      if (e && e.name === 'NotAllowedError') { if (await Permissoes.relembrar('microphone')) comecarGravacao(); return; } // VX2
      toast('Não foi possível usar o microfone: ' + (e && e.message), 4500);
      return;
    }
    $('voz-salvar').disabled = true;
    $('voz-mais').disabled = true;
    $('voz-mic').classList.add('gravando');
    $('voz-mic').textContent = '⏹';
    atualizarTempo();
    Voz.audioId = novoId(); // v17: áudio novo no rascunho
    let n = 0;
    Voz.relogio = setInterval(() => { atualizarTempo(); if (++n % 10 === 0) Rascunho.mudou(0); }, 500); // v17: a cada 5 s
  }
  $('voz-mic').onclick = async () => {
    if (Gravador.gravando()) { await pararGravacao(); return; }
    await comecarGravacao();
  };
  $('voz-mais').onclick = () => { if (!Gravador.gravando()) comecarGravacao(); };

  async function pararGravacao() {
    clearInterval(Voz.relogio);
    const r = await Gravador.parar();
    $('voz-mic').classList.remove('gravando');
    $('voz-mic').textContent = '🎤';
    if (!r) { renderAudiosVoz(Voz.audios.length ? '' : 'Nada foi gravado. Toque para tentar de novo.'); return; }
    Voz.audios.push({ id: Voz.audioId, blob: r.blob, duracao: r.duracao || 1 });
    renderAudiosVoz();
    Rascunho.mudou(0); // v17
  }

  /** A lista dos áudios gravados (cada um com o play e a lixeira). */
  function renderAudiosVoz(msg = '') {
    const n = Voz.audios.length;
    $('voz-tempo').textContent = msg || (!n ? 'Toque para gravar' : n === 1 ? `Áudio de ${fmtDuracao(Voz.audios[0].duracao)} gravado` : `${n} áudios gravados`);
    $('voz-previa').classList.toggle('oculto', !n);
    $('voz-audios').innerHTML = Voz.audios.map((a, i) =>
      `<div class="aud" data-aud="${esc(a.id)}"><span class="n">Áudio ${i + 1}</span><button type="button" class="play" data-tocar="${esc(a.id)}" aria-label="Ouvir o áudio ${i + 1}">▶</button>` +
      `<span class="bar"><b></b><i></i></span><span class="t">0:00 / ${fmtDuracao(a.duracao)}</span>` +
      `<button type="button" class="x" data-apagar-aud="${esc(a.id)}" aria-label="Apagar o áudio ${i + 1}">🗑️</button></div>`).join('');
    $('voz-salvar').disabled = !n;
    $('voz-mais').disabled = n >= MAX_AUDIOS;
    atualizarJuntaVoz();
  }
  function atualizarJuntaVoz() {
    const n = Voz.audios.length, f = Voz.fotos.length;
    const el = $('voz-junta');
    el.classList.toggle('oculto', !(n && (n > 1 || f)));
    el.innerHTML = `🤖 A IA ${n > 1 ? `<b>ouve os ${n} áudios</b>` : '<b>ouve o áudio</b>'}${f ? ` e <b>olha ${f > 1 ? 'as ' + f + ' fotos' : 'a foto'}</b>` : ''}, tudo junto, e faz um lançamento só.`;
  }
  /** O play de cada áudio: a barra anda pela duração que o app mediu (não depende do arquivo). */
  function pararAudioVoz() {
    const t = Voz.tocando;
    Voz.tocando = null;
    if (t) { try { t.el.pause(); } catch (e) { /* já parou */ } clearInterval(t.relogio); }
    document.querySelectorAll('#voz-audios .aud').forEach((x) => { x.classList.remove('tocando'); const p = x.querySelector('.play'); if (p) p.textContent = '▶'; });
  }
  $('voz-audios').addEventListener('click', async (e) => {
    const ap = e.target.closest('[data-apagar-aud]');
    if (ap) {
      if (!await confirmar('Apagar este áudio?', 'Apagar', 'Cancelar')) return;
      pararAudioVoz();
      Voz.audios = Voz.audios.filter(a => a.id !== ap.dataset.apagarAud);
      renderAudiosVoz();
      Rascunho.mudou(0);
      return;
    }
    const pl = e.target.closest('[data-tocar]');
    if (!pl) return;
    const a = Voz.audios.find(x => x.id === pl.dataset.tocar);
    if (!a) return;
    if (Voz.tocando && Voz.tocando.id === a.id) { pararAudioVoz(); return; }
    pararAudioVoz();
    const linha = pl.closest('.aud');
    const el = new Audio(urlDe(a.blob));
    const t0 = Date.now();
    const desenhar = () => {
      const seg = Math.min(a.duracao, isFinite(el.currentTime) && el.currentTime > 0 ? el.currentTime : (Date.now() - t0) / 1000);
      const pct = Math.min(100, seg / a.duracao * 100);
      linha.querySelector('.bar b').style.width = pct + '%';
      linha.querySelector('.bar i').style.left = pct + '%';
      linha.querySelector('.t').textContent = `${fmtDuracao(Math.floor(seg))} / ${fmtDuracao(a.duracao)}`;
    };
    Voz.tocando = { id: a.id, el, relogio: setInterval(desenhar, 200) };
    linha.classList.add('tocando');
    pl.textContent = '❚❚';
    el.onended = () => { desenhar(); pararAudioVoz(); linha.querySelector('.bar b').style.width = '0%'; linha.querySelector('.bar i').style.left = '0%'; linha.querySelector('.t').textContent = `0:00 / ${fmtDuracao(a.duracao)}`; };
    try { await el.play(); } catch (err) { pararAudioVoz(); toast('Não deu para tocar o áudio.'); }
  });

  function renderFotosVoz() {
    listasVisor['voz-fotos'] = Voz.fotos.map(f => ({ chave: 'n:' + f.id, blob: f.blob, arquivoId: '' }));
    $('voz-fotos').innerHTML = Voz.fotos.map(f => miniatura(f.blob, 'n:' + f.id)).join('') || '<small class="dica">Nenhuma foto.</small>';
    atualizarJuntaVoz();
    Rascunho.mudou(); // v17
  }
  $('voz-fotos').addEventListener('click', (e) => {
    const chave = toqueNaMiniatura(e, 'voz-fotos');
    if (!chave) return;
    const id = chave.split(/:(.+)/)[1];
    Voz.fotos = Voz.fotos.filter(f => f.id !== id);
    renderFotosVoz();
  });
  $('voz-camera').onclick = async () => { if (await tirarFotos(Voz.fotos, OPCOES_COMPROVANTE)) renderFotosVoz(); };
  $('voz-galeria').onchange = async (e) => { if (await adicionarFotos(e.target, Voz.fotos)) renderFotosVoz(); };

  $('voz-salvar').onclick = async () => {
    if (Gravador.gravando()) await pararGravacao();
    if (!Voz.audios.length) return;
    pararAudioVoz();
    const agora = Date.now();
    const gps = Voz.gps || {};
    const l = {
      id: Voz.token || novoId(), origem: 'voz', status: 'aguardando_ia', dataHora: Voz.dia ? meioDia(Voz.dia) : agora, criadoEm: agora, alteradoEm: agora, // v17: o id é o do rascunho
      descricao: '', itens: [], valorTotal: null, categoria: '', meioPagamento: '', banco: '', titular: '', estabelecimento: '',
      lat: gps.lat != null ? gps.lat : null, lng: gps.lng != null ? gps.lng : null, precisao: gps.precisao != null ? gps.precisao : null,
      audiosVoz: Voz.audios.length, fotosNota: Voz.fotos.length, // v19: o servidor espera todos chegarem antes de chamar a IA
      sync: 'pendente', versaoBase: 0
    };
    $('voz-salvar').disabled = true;
    try {
      // v17: tudo junto, numa gravação só (ou tudo, ou nada), gravada de verdade no celular
      const ops = [['lancamentos', l]];
      Voz.audios.forEach((a, i) => ops.push(['arquivos', {
        id: novoId(), lancamentoId: l.id, tipo: 'audio', mime: a.blob.type || 'audio/webm', blob: a.blob,
        tamanho: a.blob.size, duracao: a.duracao, criadoEm: agora + i, enviado: false, ordem: i + 1
      }]));
      Voz.fotos.forEach((f, i) => ops.push(['arquivos', {
        id: f.id, lancamentoId: l.id, tipo: 'foto', mime: 'image/jpeg', blob: f.blob,
        tamanho: f.blob.size, criadoEm: agora + 20 + i, enviado: false
      }]));
      await Banco.gravarJunto(ops);
    } catch (e) {
      erroAoGravar(e);
      $('voz-salvar').disabled = false;
      return;
    }
    Rascunho.apagar(); // v17
    toast(Voz.audios.length > 1 ? 'Áudios salvos. A IA preenche o resto sozinha.' : 'Áudio salvo. A IA preenche o resto sozinha.', 4000); // v17: o envio fica em segundo plano
    concluirEVoltar();
    agendarSync(500);
  };
  $('voz-voltar').onclick = () => voltar();

  // ------------------------------------------------------------------
  //  Lançar por foto: fotos da nota fiscal (o servidor lê pela SEFAZ ou pela IA)
  // ------------------------------------------------------------------
  const Foto = { fotos: [], gps: null, token: null };
  const OPCOES_NOTA = { lerQr: true, ladoMaximo: 2400, qualidade: 0.8, tituloCamera: 'Foto da nota' };

  function qrDaNota() {
    const f = Foto.fotos.find(x => x.qr);
    return f ? f.qr : '';
  }
  function renderFotoNota() {
    listasVisor['foto-lista'] = Foto.fotos.map(f => ({ chave: 'n:' + f.id, blob: f.blob, arquivoId: '' }));
    $('foto-lista').innerHTML = Foto.fotos.map(f => miniatura(f.blob, 'n:' + f.id)).join('') || '<small class="dica">Nenhuma foto ainda.</small>';
    const qr = qrDaNota();
    const el = $('foto-qr');
    el.className = 'foto-qr' + (qr ? ' achou' : '');
    const n = Foto.fotos.length;
    el.textContent = !n ? ''
      : n > 1 ? (qr ? '✓ QR Code encontrado. Como há mais de uma foto, a IA também lê todas elas.' : 'QR Code não encontrado nas fotos: a IA vai ler todas as fotos.')
        : qr ? '✓ QR Code da nota encontrado: os dados virão do site da SEFAZ.'
          : 'QR Code não encontrado nas fotos: a IA vai ler a nota.';
    // v19: a IA lê todas as fotos; mais de uma nota vira um lançamento só
    $('foto-junta').classList.toggle('oculto', n < 2);
    $('foto-junta').innerHTML = `🤖 A IA lê <b>as ${n} fotos</b>. Se forem notas diferentes, tudo vira <b>um lançamento só</b>: os itens ficam separados por nota e o total é a soma.`;
    $('foto-camera-texto').textContent = Foto.fotos.length ? 'Tirar mais uma foto' : 'Tirar foto';
    $('foto-salvar').disabled = !Foto.fotos.length;
    Rascunho.mudou(); // v17
  }
  // v23: a câmera do app tem o botão "Galeria" e o recorte tem "Usar e tirar outra"
  const tituloFotoNota = (n) => (Foto.fotos.length ? `Foto ${Foto.fotos.length + 1} da nota` : 'Foto da nota');
  async function tirarFotoNota() {
    const titulo = Foto.fotos.length ? `Foto ${Foto.fotos.length + 1} da nota` : 'Foto da nota';
    const n = await tirarFotos(Foto.fotos, Object.assign({ titulo }, OPCOES_NOTA, { galeria: true, outra: true, tituloFoto: tituloFotoNota, aoUsar: () => renderFotoNota() }));
    if (n) renderFotoNota();
    return n;
  }
  async function abrirFoto(opcoes = {}) {
    Foto.dia = opcoes.dia || null; // v25: dia escolhido no calendário
    const p = await Perfil.obter();
    if (p && p.servidorAntigo) {
      toast('O servidor ainda está na versão antiga e não lê notas por foto. Avise o organizador para atualizar o servidor.', 6000);
      return;
    }
    Foto.fotos = [];
    Foto.gps = null;
    Foto.token = novoId();
    const token = Foto.token;
    renderFotoNota();
    mostrarTela('foto');
    Rascunho.comecar(rascunhoFoto()); // v17
    if (!Foto.dia) obterLocalizacao().then(pos => { if (Foto.token === token) Foto.gps = pos; });
    // v23: a câmera já abre (com o botão "Galeria" dentro). Fechou sem tirar foto: volta para onde estava.
    // Com a câmera do próprio celular (não dá para pôr botão nela), fica nesta tela, que tem a Galeria.
    if (opcoes.semCamera) return; // v23: recuperando o rascunho (as fotos já estão aqui)
    const doCelular = usaCameraDoCelular();
    const n = await tirarFotoNota();
    if (!n && !doCelular && Foto.token === token && telaAtual === 'foto' && !Foto.fotos.length) setTimeout(() => { if (Foto.token === token && telaAtual === 'foto' && !Foto.fotos.length) voltar(); }, 60);
  }
  $('foto-camera').onclick = () => tirarFotoNota();
  $('foto-galeria').onchange = async (e) => { if (await adicionarFotos(e.target, Foto.fotos, OPCOES_NOTA)) renderFotoNota(); };
  $('foto-lista').addEventListener('click', (e) => {
    const chave = toqueNaMiniatura(e, 'foto-lista');
    if (!chave) return;
    const id = chave.split(/:(.+)/)[1];
    Foto.fotos = Foto.fotos.filter(f => f.id !== id);
    renderFotoNota();
  });
  $('foto-voltar').onclick = () => voltar();
  $('foto-salvar').onclick = async () => {
    if (!Foto.fotos.length) return;
    const agora = Date.now();
    const gps = Foto.gps || {};
    const l = {
      id: Foto.token || novoId(), origem: 'foto', status: 'aguardando_ia', dataHora: Foto.dia ? meioDia(Foto.dia) : agora, criadoEm: agora, alteradoEm: agora, // v17: o id é o do rascunho
      descricao: '', itens: [], valorTotal: null, categoria: '', meioPagamento: '', banco: '', titular: '', estabelecimento: '',
      qrNota: qrDaNota(), fotosNota: Foto.fotos.length,
      lat: gps.lat != null ? gps.lat : null, lng: gps.lng != null ? gps.lng : null, precisao: gps.precisao != null ? gps.precisao : null,
      sync: 'pendente', versaoBase: 0
    };
    $('foto-salvar').disabled = true;
    try {
      // v17: tudo junto, numa gravação só (ou tudo, ou nada), gravada de verdade no celular
      const ops = [['lancamentos', l]];
      Foto.fotos.forEach((f, i) => ops.push(['arquivos', {
        id: f.id, lancamentoId: l.id, tipo: 'foto', mime: 'image/jpeg', blob: f.blob,
        tamanho: f.blob.size, criadoEm: agora + i, enviado: false // a ordem das fotos é a ordem da nota
      }]));
      await Banco.gravarJunto(ops);
    } catch (e) {
      erroAoGravar(e);
      $('foto-salvar').disabled = false;
      return;
    }
    Rascunho.apagar(); // v17
    toast('Nota salva. A IA preenche o resto sozinha.', 4000); // v17: o envio fica em segundo plano
    concluirEVoltar();
    agendarSync(500);
  };

  // ------------------------------------------------------------------
  //  v18: Lançar por arquivo (PDF, fotos ou o XML da nota fiscal). Vários arquivos = um lançamento só.
  // ------------------------------------------------------------------
  const Arq = { itens: [], gps: null, token: null };
  const LIMITE_ARQ = 10 * 1024 * 1024;
  const MAX_ARQS = 6;
  function tipoDoArquivo(f) {
    const nome = String(f.name || '').toLowerCase();
    const mime = String(f.type || '').toLowerCase();
    if (mime === 'application/pdf' || /\.pdf$/.test(nome)) return { tipo: 'documento', mime: 'application/pdf', rotulo: 'PDF' };
    // (o Word e o Excel novos também têm "xml" no tipo: wordprocessingml, spreadsheetml)
    if (/^(text|application)\/xml$/.test(mime) || /\.xml$/.test(nome)) return { tipo: 'documento', mime: 'text/xml', rotulo: 'XML' };
    if (/^image\//.test(mime) || /\.(jpe?g|png|webp|heic|heif)$/.test(nome)) return { tipo: 'foto', mime: mime || 'image/jpeg', rotulo: 'Foto' };
    if (/word|officedocument\.wordprocessing|msword|opendocument\.text/.test(mime) || /\.(docx?|odt|rtf)$/.test(nome)) return { proibido: 'Word' };
    if (/excel|spreadsheet|officedocument\.spreadsheet/.test(mime) || /\.(xlsx?|ods|csv)$/.test(nome)) return { proibido: 'Excel' };
    return { proibido: '' };
  }
  /** Word, Excel ou um formato que a IA não lê: pede para salvar como PDF. */
  function avisoArquivoProibido(t, f) {
    return new Promise((ok) => {
      abrirDialogo('<div class="fundo-dialogo"><div class="dialogo" role="dialog">' +
        (t.proibido ? `<h2>Esse arquivo é do ${esc(t.proibido)}</h2><p>A IA não lê arquivos do <b>Word</b> (.docx) nem do <b>Excel</b> (.xlsx).</p><p>Abra o arquivo, salve como <b>PDF</b> e escolha de novo.</p>`
          : `<h2>Esse arquivo não dá</h2><p>“${esc(f.name || 'arquivo')}” não é PDF, foto nem XML de nota fiscal.</p>`) +
        '<div class="botoes"><button class="botao primario" id="dlg-ok" type="button">Entendi</button></div></div></div>', () => ok());
      $('dlg-ok').onclick = () => { fecharDialogo(); ok(); };
    });
  }
  /** Quantas páginas tem o PDF (o número do "/Count" da árvore de páginas; sem achar, não mostra). */
  async function paginasPdf(blob) {
    try {
      const t = await blob.slice(0, Math.min(blob.size, 4 * 1024 * 1024)).text();
      let n = 0;
      const re = /\/Type\s*\/Pages\b[^>]*?\/Count\s+(\d+)/g;
      let m;
      while ((m = re.exec(t))) n = Math.max(n, Number(m[1]));
      if (!n) { const c = t.match(/\/Type\s*\/Page\b(?!s)/g); n = c ? c.length : 0; }
      return n || null;
    } catch (e) { return null; }
  }
  /** Foto escolhida como arquivo: fica menor (como as fotos da nota), sem a tela de recorte. */
  async function reduzirFoto(blob) {
    try {
      const bmp = await createImageBitmap(blob);
      const k = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas');
      c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      if (bmp.close) bmp.close();
      const b = await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.85));
      c.width = c.height = 0;
      return b && b.size ? b : blob;
    } catch (e) { return blob; } // o celular não abre esse formato (ex.: HEIC): vai como está
  }
  function htmlArquivo(a, verOuAbrir) {
    const doc = a.tipo === 'documento';
    const rotulo = doc ? (/xml/.test(a.mime || '') ? 'XML' : 'PDF') : '';
    const ic = doc ? `<span class="ic${rotulo === 'XML' ? ' xml' : ''}">${rotulo}</span>`
      : (a.blob ? `<img class="ic" src="${urlDe(a.blob)}" alt="">` : '<span class="ic foto">🖼️</span>');
    const det = [doc ? (a.paginas ? plural(a.paginas, '1 página', '# páginas') : rotulo) : 'Foto', tamanhoTexto(a.tamanho || (a.blob && a.blob.size))].filter(Boolean).join(' · ');
    const nome = a.nome || (doc ? 'arquivo.' + rotulo.toLowerCase() : 'foto.jpg');
    const acao = verOuAbrir
      ? `<button class="botao pequeno abrir" type="button" data-abrir-arq="${esc(a.id)}">Abrir</button>`
      : `<button class="x" type="button" data-tirar-arq="${esc(a.id)}" aria-label="Tirar este arquivo">✕</button>`;
    return `<div class="arq">${ic}<div class="tx"><b>${esc(nome)}</b><small>${esc(det)}</small></div>${acao}</div>`;
  }
  /** Abre o PDF, o XML ou a foto no leitor do celular (baixa do servidor se o celular já apagou a cópia). */
  async function abrirArquivoGuardado(id) {
    const a = await Banco.obter('arquivos', id);
    if (!a) return;
    let blob = a.blob || baixados.get(id) || null;
    if (!blob) {
      toast('Baixando o arquivo…', 2500);
      try { blob = await baixarArquivo(id); } catch (e) { toast(erroAoBaixar(e, 'o arquivo'), 5000); return; }
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url; link.target = '_blank'; link.rel = 'noopener';
    if (a.tipo === 'documento') link.download = a.nome || ('arquivo.' + (/xml/.test(a.mime || '') ? 'xml' : 'pdf'));
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-abrir-arq]');
    if (b) { e.preventDefault(); abrirArquivoGuardado(b.dataset.abrirArq); }
  });
  function renderArquivos() {
    $('arq-lista').innerHTML = Arq.itens.map(a => htmlArquivo(a, false)).join('');
    $('arq-lista').classList.toggle('oculto', !Arq.itens.length);
    $('arq-ia').classList.toggle('oculto', !Arq.itens.length);
    $('arq-escolher-texto').textContent = Arq.itens.length ? 'Escolher mais um arquivo' : 'Escolher arquivo';
    $('arq-salvar').disabled = !Arq.itens.length;
    Rascunho.mudou();
  }
  async function abrirArquivo(opts = {}) {
    const p = await Perfil.obter();
    if (p && p.servidorAntigo) {
      toast('O servidor ainda está na versão antiga e não lê arquivos. Avise o organizador para atualizar o servidor.', 6000);
      return;
    }
    Arq.itens = [];
    Arq.gps = null;
    Arq.dia = opts.dia || null; // v25: dia escolhido no calendário
    Arq.token = novoId();
    const token = Arq.token;
    renderArquivos();
    mostrarTela('arquivo');
    Rascunho.comecar(rascunhoArquivo());
    if (!Arq.dia) obterLocalizacao().then(pos => { if (Arq.token === token) Arq.gps = pos; });
  }
  $('arq-input').onchange = async (e) => {
    const lista = Array.from(e.target.files || []);
    e.target.value = '';
    for (const f of lista) {
      const t = tipoDoArquivo(f);
      if (t.proibido !== undefined) { await avisoArquivoProibido(t, f); continue; }
      if (Arq.itens.length >= MAX_ARQS) { toast(`Dá para escolher até ${MAX_ARQS} arquivos num lançamento.`, 4000); break; }
      if (f.size > LIMITE_ARQ) { toast(`“${f.name}” tem mais de 10 MB. Escolha um arquivo menor.`, 5000); continue; }
      let blob = f;
      if (t.tipo === 'foto') blob = await reduzirFoto(f);
      const item = { id: novoId(), tipo: t.tipo, mime: t.tipo === 'foto' ? (blob.type || t.mime) : t.mime, blob, nome: String(f.name || '').slice(0, 120), tamanho: blob.size };
      if (t.rotulo === 'PDF') item.paginas = await paginasPdf(f);
      Arq.itens.push(item);
    }
    renderArquivos();
  };
  $('arq-lista').addEventListener('click', (e) => {
    const b = e.target.closest('[data-tirar-arq]');
    if (!b) return;
    Arq.itens = Arq.itens.filter(a => a.id !== b.dataset.tirarArq);
    renderArquivos();
  });
  $('arq-voltar').onclick = () => voltar();
  $('arq-salvar').onclick = async () => {
    if (!Arq.itens.length) return;
    const agora = Date.now();
    const gps = Arq.gps || {};
    const l = {
      id: Arq.token || novoId(), origem: 'arquivo', status: 'aguardando_ia', dataHora: Arq.dia ? meioDia(Arq.dia) : agora, criadoEm: agora, alteradoEm: agora,
      descricao: '', itens: [], valorTotal: null, categoria: '', meioPagamento: '', banco: '', titular: '', estabelecimento: '',
      qrNota: '', fotosNota: Arq.itens.length, // o servidor espera todos os arquivos chegarem
      lat: gps.lat != null ? gps.lat : null, lng: gps.lng != null ? gps.lng : null, precisao: gps.precisao != null ? gps.precisao : null,
      sync: 'pendente', versaoBase: 0
    };
    $('arq-salvar').disabled = true;
    try {
      const ops = [['lancamentos', l]];
      Arq.itens.forEach((a, i) => ops.push(['arquivos', {
        id: a.id, lancamentoId: l.id, tipo: a.tipo, mime: a.mime, blob: a.blob, nome: a.nome, paginas: a.paginas || null,
        tamanho: a.blob.size, criadoEm: agora + i, enviado: false
      }]));
      await Banco.gravarJunto(ops);
    } catch (e) {
      erroAoGravar(e);
      $('arq-salvar').disabled = false;
      return;
    }
    Rascunho.apagar();
    toast(Arq.itens.length > 1 ? 'Arquivos salvos. A IA preenche o lançamento sozinha.' : 'Arquivo salvo. A IA preenche o lançamento sozinha.', 4000);
    concluirEVoltar();
    agendarSync(500);
  };
  function rascunhoArquivo() {
    const id = 'arq:' + Arq.token;
    return {
      id, tela: 'arquivo',
      estado: () => {
        if ('arq:' + Arq.token !== id || !Arq.itens.length) return null;
        return {
          tipo: 'arquivo', titulo: 'Arquivo não salvo', icone: '📄', detalhe: Arq.itens.map(a => a.nome).filter(Boolean).join(', ').slice(0, 80) || plural(Arq.itens.length, '1 arquivo', '# arquivos'),
          alvo: { loja: 'lancamentos', id: Arq.token },
          dados: { gps: Arq.gps || null, token: Arq.token },
          arquivos: Arq.itens.map(a => Object.assign({}, a))
        };
      }
    };
  }
  async function restaurarArquivo(r) {
    const d = r.dados || {};
    await abrirArquivo();
    if (telaAtual !== 'arquivo') return;
    Arq.token = d.token || Arq.token;
    Arq.gps = d.gps || null;
    Arq.itens = r.arquivos.map(a => Object.assign({}, a));
    renderArquivos();
    Rascunho.comecar(rascunhoArquivo());
    Rascunho.faixaRecuperado($('tela-arquivo').querySelector('.conteudo'));
  }

  // ------------------------------------------------------------------
  //  v17: rascunho dos lançamentos (o que está preenchido fica guardado sozinho)
  // ------------------------------------------------------------------
  function rascunhoForm() {
    const id = 'lanc:' + Form.l.id;
    return {
      id, tela: 'form',
      estado: () => {
        if (!Form.l || 'lanc:' + Form.l.id !== id || !(Form.alterado || Form.fotosNovas.length)) return null;
        const l = JSON.parse(JSON.stringify(Form.l));
        Object.assign(l, {
          dataHora: deInputLocal($('f-data').value), descricao: $('f-desc').value, itens: lerItensForm(), valorTotal: lerValor($('f-valor').value),
          categoria: $('f-cat').value, meioPagamento: $('f-meio').value, banco: $('f-banco').value, titular: $('f-titular').value,
          estabelecimento: $('f-estab').value
        });
        const nFotos = $('f-fotos').querySelectorAll('.foto').length;
        const detalhe = [l.descricao.trim() || l.estabelecimento.trim(), l.valorTotal != null ? brl(l.valorTotal) : '',
          nFotos ? plural(nFotos, '1 foto', '# fotos') : ''].filter(Boolean).join(' · ');
        return {
          tipo: 'lanc', titulo: Form.modo === 'novo' ? 'Lançamento não salvo' : 'Alteração não salva', icone: '🧾', detalhe, alvo: { loja: 'lancamentos', id: l.id },
          dados: { modo: Form.modo, l, removerIds: Form.removerIds.slice(), gps: Form.gps || null, lugarId: Form.lugarId || null, localEscolhido: !!Form.localEscolhido, totalAuto: !!Form.totalAuto,
            mostrado: Form.mostrado || null, // v27: para juntar só o que a pessoa mudou
            lugarManual: Form.lugarManual || '', achado: Form.achado || null, busca: Form.busca ? { nome: Form.busca.nome, estado: Form.busca.estado } : null },
          arquivos: Form.fotosNovas.map(f => ({ id: f.id, tipo: 'foto', blob: f.blob, qr: f.qr || '' }))
        };
      }
    };
  }
  function rascunhoVoz() {
    const id = 'voz:' + Voz.token;
    return {
      id, tela: 'voz',
      estado: () => {
        if ('voz:' + Voz.token !== id) return null;
        const audios = Voz.audios.map(a => ({ id: a.id, tipo: 'audio', blob: a.blob, duracao: a.duracao, mime: a.blob.type || 'audio/webm' }));
        if (Gravador.gravando()) { const p = Gravador.parcial(); if (p) audios.push({ id: Voz.audioId, tipo: 'audio', blob: p.blob, duracao: p.duracao, mime: p.blob.type || 'audio/webm' }); }
        if (!audios.length && !Voz.fotos.length) return null;
        const arquivos = audios.concat(Voz.fotos.map(f => ({ id: f.id, tipo: 'foto', blob: f.blob })));
        const seg = audios.reduce((t, a) => t + (a.duracao || 0), 0);
        const detalhe = [audios.length > 1 ? `${audios.length} áudios (${fmtDuracao(seg)})` : audios.length ? 'áudio de ' + fmtDuracao(seg) : '', Voz.fotos.length ? plural(Voz.fotos.length, '1 foto', '# fotos') : ''].filter(Boolean).join(' · ');
        return { tipo: 'voz', titulo: 'Lançamento por voz não salvo', icone: '🎤', detalhe, alvo: { loja: 'lancamentos', id: Voz.token }, dados: { gps: Voz.gps || null, token: Voz.token }, arquivos };
      }
    };
  }
  function rascunhoFoto() {
    const id = 'foto:' + Foto.token;
    return {
      id, tela: 'foto',
      estado: () => {
        if ('foto:' + Foto.token !== id || !Foto.fotos.length) return null;
        return {
          tipo: 'foto', titulo: 'Nota não salva', icone: '🧾', detalhe: plural(Foto.fotos.length, '1 foto da nota', '# fotos da nota'), alvo: { loja: 'lancamentos', id: Foto.token },
          dados: { gps: Foto.gps || null, token: Foto.token },
          arquivos: Foto.fotos.map(f => ({ id: f.id, tipo: 'foto', blob: f.blob, qr: f.qr || '' }))
        };
      }
    };
  }
  async function restaurarForm(r) {
    const d = r.dados || {};
    Form.modo = d.modo || 'novo';
    Form.repetidoOk = false; // v19
    Form.l = d.l;
    Form.fotosNovas = r.arquivos.filter(a => a.tipo === 'foto').map(a => ({ id: a.id, blob: a.blob, qr: a.qr || '' }));
    Form.removerIds = d.removerIds || [];
    Form.gps = d.gps || null;
    Form.token = novoId();
    await preencherForm();
    Form.lugarId = d.lugarId || null;
    Form.localEscolhido = !!d.localEscolhido; // v21
    Form.lugarManual = d.lugarManual || (d.localEscolhido ? d.lugarId || '' : ''); // v27
    Form.achado = d.achado || null;
    Form.busca = d.busca && d.busca.nome ? { nome: d.busca.nome, estado: d.busca.estado } : null;
    Form.jaDetectou = true;
    Form.totalAuto = !!d.totalAuto;
    atualizarSoma(false);
    Form.mostrado = d.mostrado || null; // v27 (rascunho de antes: vale tudo o que está nele, como era)
    Form.alterado = true;
    mostrarTela('form');
    Rascunho.comecar(rascunhoForm());
    Rascunho.faixaRecuperado($('tela-form').querySelector('.conteudo'));
    renderLocalForm(); // v27: com a localização escolhida ou achada
    if (Form.busca && Form.busca.estado === 'procurando') procurarLocal();
  }
  async function restaurarVoz(r) {
    const d = r.dados || {};
    abrirVoz();
    if (telaAtual !== 'voz') return;
    Voz.token = d.token || Voz.token;
    Voz.gps = d.gps || null;
    Voz.fotos = r.arquivos.filter(a => a.tipo === 'foto').map(a => ({ id: a.id, blob: a.blob }));
    Voz.audios = r.arquivos.filter(a => a.tipo === 'audio' && a.blob).map(a => ({ id: a.id, blob: a.blob, duracao: a.duracao || 1 })); // v19: todos
    renderAudiosVoz();
    renderFotosVoz();
    Rascunho.comecar(rascunhoVoz());
    Rascunho.faixaRecuperado($('tela-voz').querySelector('.conteudo'));
  }
  async function restaurarFoto(r) {
    const d = r.dados || {};
    await abrirFoto({ semCamera: true });
    if (telaAtual !== 'foto') return;
    Foto.token = d.token || Foto.token;
    Foto.gps = d.gps || null;
    Foto.fotos = r.arquivos.filter(a => a.tipo === 'foto').map(a => ({ id: a.id, blob: a.blob, qr: a.qr || '' }));
    renderFotoNota();
    Rascunho.comecar(rascunhoFoto());
    Rascunho.faixaRecuperado($('tela-foto').querySelector('.conteudo'));
  }
  /** Continuar um rascunho (cartão da tela inicial). */
  async function continuarRascunho(id) {
    const r = await Rascunho.comArquivos(id);
    if (!r) { toast('Este rascunho não existe mais.'); renderInicio(); return; }
    if (r.tipo === 'lanc') await restaurarForm(r);
    else if (r.tipo === 'voz') await restaurarVoz(r);
    else if (r.tipo === 'foto') await restaurarFoto(r);
    else if (r.tipo === 'arquivo') await restaurarArquivo(r); // v18
    else await Veiculos.restaurarRascunho(r);
  }
  async function descartarRascunho(id) {
    if (!await confirmar('Descartar o que não foi salvo? O que estava preenchido (e as fotos e os áudios) será apagado.', 'Descartar', 'Cancelar', { perigo: true })) return;
    await Rascunho.apagar(id);
    renderInicio();
  }
  // cada mudança nos formulários é guardada sozinha (as fotos e os áudios também)
  ['tela-form', 'tela-voz', 'tela-foto', 'tela-arquivo'].forEach((t) => {
    ['input', 'change', 'click'].forEach(ev => $(t).addEventListener(ev, () => Rascunho.mudou(), true));
  });

  // ------------------------------------------------------------------
  //  Configurações
  // ------------------------------------------------------------------
  function renderConta(p) {
    $('cfg-conta').innerHTML = `<b>${esc(p.nome)}</b><small>Conta conectada neste celular</small>` +
      `<small>WhatsApp: ${p.whatsapp ? esc(formatarZap(p.whatsapp)) : 'não cadastrado'}</small>` +
      `<small>E-mail: ${p.email ? esc(p.email) : '<b class="texto-laranja">não cadastrado</b>'}</small>`;
    $('cfg-email').textContent = p.email ? 'Alterar e-mail' : 'Cadastrar e-mail';
  }

  /** E-mail da conta (V5): cada e-mail só pode estar em uma conta; precisa de internet. */
  function dialogoEmail(p) {
    return dialogoCampos({
      titulo: p.email ? 'Alterar e-mail' : 'Cadastrar e-mail',
      texto: 'É com ele que você entra no app. Cada e-mail só pode estar em uma conta. Ele também é usado para compartilhar veículos com você.',
      campos: [{ id: 'dlg-email', rotulo: 'E-mail', tipo: 'email', inputmode: 'email', autocomplete: 'email', placeholder: 'nome@gmail.com', valor: p.email || '' }],
      sim: 'Salvar',
      aoConfirmar: async (v) => {
        const email = normalizarEmail(v['dlg-email']);
        if (!email) return 'Informe um e-mail válido (ex.: nome@gmail.com).';
        if (!navigator.onLine) return 'Sem internet. Conecte o celular e tente de novo.';
        try {
          const r = await Api.chamar('salvarEmail', { email }, { tempoMs: 20000 });
          const atual = await Perfil.obter();
          atual.email = r.email || email;
          atual.precisaEmail = false;
          await Perfil.salvar(atual);
          if (telaAtual === 'config') renderConta(atual);
          toast('E-mail salvo.');
          return '';
        } catch (e) {
          return mensagemErroGeral(e);
        }
      }
    });
  }

  // Conta sem e-mail (criada antes da V5): toda vez que o app abre, pergunta se quer cadastrar (não bloqueia o uso)
  let emailPerguntado = false;
  async function talvezPedirEmail() {
    if (emailPerguntado || removido) return;
    const p = await Perfil.obter();
    if (!p || !p.token || p.precisaEmail !== true) return;
    emailPerguntado = true;
    let espera = 0;
    const tentar = async () => {
      // espera a tela inicial ficar livre (sem "O que há de novo" ou outro aviso aberto)
      if (dialogoAberto || telaAtual !== 'inicio') {
        if ((espera += 1) < 240) setTimeout(tentar, 500); // tenta por até 2 minutos
        else emailPerguntado = false;
        return;
      }
      const atual = await Perfil.obter();
      if (!atual || !atual.token || atual.precisaEmail !== true) return;
      const quer = await escolher('📧 Cadastre seu e-mail. É com ele que você vai entrar no app em outro celular (só um por conta). Ele também é usado para compartilhar veículos com você.', [
        { valor: true, texto: 'Cadastrar', classe: 'primario' },
        { valor: false, texto: 'Agora não' }
      ]);
      if (quer) await dialogoEmail(await Perfil.obter());
    };
    setTimeout(tentar, 900);
  }

  async function abrirConfig(empilhar = true) {
    const p = await Perfil.obter();
    if (!p || !p.token) { iniciarBoasVindas(motivoEntrada(p)); return; }
    renderConta(p);
    resumoCameraCfg(); // v25
    $('cfg-mostrar-grupos').checked = await mostrarGrupos(); // v25
    // v18: dados móveis (o celular que não diz o tipo de internet vem marcado, com a explicação)
    $('cfg-dados-moveis').checked = Sync.usaDadosMoveis();
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    $('cfg-dados-nota').textContent = !Sync.dadosMoveisPadrao() ? ''
      : (ios ? '📱 No iPhone, o app não consegue saber se é Wi-Fi ou dados móveis.' : '📱 Este aparelho não diz ao app se é Wi-Fi ou dados móveis.') +
        ' Por isso esta opção já vem marcada. Desmarcada, o app só envia quando você tocar nas setas ⟳.';
    $('cfg-dados-nota').classList.toggle('oculto', !Sync.dadosMoveisPadrao());
    mostrarTela('config', { empilhar });
    await renderInfo();
  }

  $('cfg-novidades').onclick = () => abrirNovidades();
  $('cfg-video').onclick = () => Video.assistir(); // v26
  $('cfg-historico').onclick = () => Historico.ir(); // v26
  $('cfg-dados-moveis').onchange = (e) => { // v18
    Sync.definirDadosMoveis(e.target.checked);
    toast(e.target.checked ? 'Pronto: o app envia sozinho também nos dados móveis.' : 'Pronto: o app envia sozinho só no Wi-Fi.');
    Historico.evento(e.target.checked ? 'Ligou “Usar os dados móveis também”' : 'Desligou “Usar os dados móveis também”', 'o app envia sozinho ' + (e.target.checked ? 'no Wi-Fi e nos dados móveis' : 'só no Wi-Fi')); // v26
    if (e.target.checked) agendarSync(800);
    atualizarIconeSync();
  };
  // ------------------------------------------------------------------
  //  v25: CONFIGURAÇÕES DA CÂMERA (qual câmera usar e as lentes). As lentes são identificadas só aqui,
  //  uma vez; a câmera abre sempre na hora, com as lentes salvas.
  // ------------------------------------------------------------------
  const textoLente = (f) => Camera.textoFator(f, true).replace(/^(0,\d)×$/, '$1');
  function fatoresSalvos(g) {
    if (!g) return null;
    if (g.modo === 'zoom') return [g.lentes && g.lentes[0] ? g.lentes[0].fator : 0.6, 1];
    return [1].concat((g.lentes || []).map(l => l.fator)).filter((f, i, a) => a.indexOf(f) === i).sort((a, b) => a - b);
  }
  async function resumoCameraCfg() {
    const el = $('cfg-camera-resumo');
    if (!el) return;
    if (prefCameraSistema) { el.textContent = 'Câmera do próprio celular'; return; }
    const fat = fatoresSalvos(await Camera.lentesGuardadas());
    el.textContent = 'Câmera do app · lentes: ' + (!fat ? 'só o 1× (ainda não identificadas)' : fat.map(textoLente).join(' · '));
  }
  async function renderCameraCfg() {
    $('cfg-camera-sistema').checked = prefCameraSistema;
    const g = await Camera.lentesGuardadas();
    const fat = fatoresSalvos(g);
    const box = $('cc-lentes');
    let h;
    if (!g) {
      h = '<p class="dica">Ainda não identificadas: na câmera aparece só o <b>1×</b>.</p>' +
        '<button class="botao primario" type="button" data-cc="identificar">🔍 Identificar as lentes</button>' +
        '<p class="dica">Faça uma vez: aponte para uma nota (ou algo com detalhes) e o app testa as câmeras de trás que o celular libera. Depois a câmera já abre com as lentes, na hora.</p>';
    } else {
      const chips = '<div class="cc-lentes">' + fat.map(f => `<span class="${f === 1 ? 'um' : ''}">${esc(textoLente(f))}</span>`).join('') + '</div>';
      const texto = g.modo === 'zoom' ? 'Este celular troca de lente sozinho, pelo zoom (a câmera já abre com elas):'
        : fat.length === 1 ? 'O celular só libera a lente normal (1×) para o app. Para aproximar, use a pinça (dois dedos).'
          : 'Lentes salvas (a câmera já abre com elas):';
      h = `<p class="dica">${texto}</p>${fat.length > 1 ? chips : ''}` +
        '<button class="botao" type="button" data-cc="identificar">🔍 Identificar de novo</button>' +
        '<p class="dica">Só precisa de novo se trocar de celular ou limpar os dados do Chrome.</p>';
    }
    box.innerHTML = h;
    box.classList.toggle('cc-off', prefCameraSistema);
    $('cc-lentes-nota').classList.toggle('oculto', !prefCameraSistema);
  }
  async function abrirCameraCfg() {
    await renderCameraCfg();
    mostrarTela('camera-cfg');
  }
  $('cfg-camera').onclick = () => abrirCameraCfg();
  $('cc-voltar').onclick = () => voltar();
  $('cc-lentes').addEventListener('click', (e) => {
    const b = e.target.closest('[data-cc="identificar"]');
    if (b) identificarLentes();
  });
  async function identificarLentes() {
    if (!Camera.suportada()) { toast('Este navegador não deixa o app usar a câmera.', 4000); return; }
    const r = await Camera.identificar();
    if (!r) { if (telaAtual === 'camera-cfg') renderCameraCfg(); return; }
    if (r.modo === 'zoom') { await renderCameraCfg(); toast(`Pronto: este celular troca de lente sozinho (${textoLente(r.fator)} e 1×).`, 4500); return; }
    if (r.modo === 'uma') { await renderCameraCfg(); toast('O celular só libera a lente normal (1×) para o app.', 4500); return; }
    await janelaLentes(r);
  }
  /** "Lentes encontradas": a miniatura de cada câmera, a medida e a lente (a pessoa confere e salva). */
  async function janelaLentes(r) {
    const OPS = [['', 'Não usar'], ['igual', 'igual à 1×'], ['0.5', '0,5'], ['0.6', '0,6'], ['0.7', '0,7'], ['2', '2×'], ['3', '3×'], ['5', '5×'], ['10', '10×']];
    const cands = r.candidatos || [];
    const nomeLente = (f) => (f < 1 ? `${textoLente(f)} (grande-angular)` : `${textoLente(f)} (zoom)`);
    const linha = (c, i) => {
      const img = c.miniatura ? `<img src="${c.miniatura}" alt="">` : '<span class="sem-img"></span>';
      let st;
      let ini = '';
      if (!c.abriu) st = '<span class="li-av">⚠️ não abriu neste celular</span>';
      else if (c.sugerido === 'igual') { st = '<span class="li-ok">✓ mostra a mesma imagem da 1×</span>'; ini = 'igual'; }
      else if (c.sugerido) { st = `<span class="li-ok">✓ medida: ${esc(nomeLente(c.sugerido))}</span>`; ini = String(c.sugerido); }
      else st = '<span class="li-av">⚠️ não deu para medir: escolha pela imagem</span>';
      const sel = `<select data-cand="${i}" aria-label="Lente da câmera ${i + 2}"${c.abriu ? '' : ' disabled'}>` +
        OPS.map(([v, t]) => `<option value="${v}"${v === ini ? ' selected' : ''}>${t}</option>`).join('') + '</select>';
      return `<div class="li-lin">${img}<div class="tx"><b>Câmera ${i + 2}</b>${st}</div>${sel}</div>`;
    };
    const html = '<h2>Lentes encontradas</h2>' +
      `<p class="dica">O celular liberou ${cands.length + 1} câmeras de trás. Confira pela imagem: a mais aberta (mostra mais coisa) é a 0,6; a mais fechada é a de zoom.</p>` +
      `<div class="li-lin">${r.miniatura1 ? `<img src="${r.miniatura1}" alt="">` : '<span class="sem-img"></span>'}<div class="tx"><b>Câmera 1 (principal)</b><span class="li-ok">✓ a normal</span></div><span class="um">1×</span></div>` +
      cands.map(linha).join('');
    const escolha = await new Promise((ok) => {
      abrirDialogo(`<div class="fundo-dialogo"><div class="dialogo lentes-dlg" role="dialog">${html}<div class="botoes coluna">` +
        '<button class="botao primario" id="li-salvar">Salvar</button><button class="botao" id="li-de-novo">Identificar de novo</button><button class="botao" id="li-cancelar">Cancelar</button></div></div></div>',
      () => ok(null), { fora: false });
      $('li-salvar').onclick = () => {
        const sel = Array.from($('dialogo').querySelectorAll('select[data-cand]')).map(x => ({ i: Number(x.dataset.cand), v: x.value }));
        fecharDialogo(); ok({ salvar: sel });
      };
      $('li-de-novo').onclick = () => { fecharDialogo(); ok({ deNovo: true }); };
      $('li-cancelar').onclick = () => { fecharDialogo(); ok(null); };
    });
    if (!escolha) { renderCameraCfg(); return; }
    if (escolha.deNovo) { quandoHistoricoPronto(() => identificarLentes()); return; }
    const lentes = escolha.salvar.filter(x => x.v && x.v !== 'igual' && cands[x.i] && cands[x.i].abriu)
      .map(x => ({ deviceId: cands[x.i].deviceId, fator: Number(x.v), medido: cands[x.i].medido }));
    const fat = lentes.map(l => l.fator);
    if (new Set(fat).size !== fat.length) {
      await avisar('Duas câmeras ficaram com a mesma lente. Só a primeira vai aparecer na câmera.');
    }
    await Camera.salvarLentes(r.assinatura, lentes);
    await renderCameraCfg();
    resumoCameraCfg();
    const f = fatoresSalvos(await Camera.lentesGuardadas()) || [1];
    toast(f.length > 1 ? 'Lentes salvas: ' + f.map(textoLente).join(' · ') : 'Salvo: a câmera vai mostrar só o 1×.', 3500);
    Historico.evento('Salvou as lentes da câmera', f.map(textoLente).join(' · ')); // v26
  }
  $('cfg-camera-sistema').onchange = async (e) => {
    prefCameraSistema = e.target.checked;
    await Banco.gravarConfig('cameraSistema', prefCameraSistema);
    toast(prefCameraSistema ? 'As fotos vão usar a câmera do celular.' : 'As fotos vão usar a câmera do app.');
    Historico.evento(prefCameraSistema ? 'Ligou “Usar a câmera do próprio celular”' : 'Desligou “Usar a câmera do próprio celular”'); // v26
    renderCameraCfg();
    resumoCameraCfg();
  };
  // v25: "Grupos" na tela inicial: escondido para todos, até a pessoa marcar em Configurações
  async function mostrarGrupos() { try { return !!(await Banco.lerConfig('mostrarGrupos', false)); } catch (e) { return false; } }
  async function aplicarMostrarGrupos() { $('btn-grupos').classList.toggle('oculto', !(await mostrarGrupos())); }
  $('cfg-mostrar-grupos').onchange = async (e) => {
    await Banco.gravarConfig('mostrarGrupos', e.target.checked);
    aplicarMostrarGrupos();
    toast(e.target.checked ? 'Pronto: “Grupos” aparece na tela inicial.' : 'Pronto: “Grupos” saiu da tela inicial.');
    Historico.evento(e.target.checked ? 'Ligou “Mostrar Grupos na tela inicial”' : 'Desligou “Mostrar Grupos na tela inicial”'); // v26
  };
  $('cfg-zap').onclick = async () => {
    const p = await Perfil.obter();
    await dialogoCampos({
      titulo: 'Alterar WhatsApp',
      texto: 'O número é usado se você esquecer a senha: o organizador manda um código para ele.',
      campos: [{ id: 'dlg-zap', rotulo: 'WhatsApp com DDD', tipo: 'tel', inputmode: 'tel', autocomplete: 'tel-national', placeholder: '(83) 99999-8888', valor: formatarZap(p.whatsapp || ''), mascaraZap: true }],
      sim: 'Salvar',
      aoConfirmar: async (v) => {
        if (!zapValido(v['dlg-zap'])) return 'Informe o WhatsApp com DDD (ex.: (83) 99999-8888).';
        if (!navigator.onLine) return 'Sem internet. Conecte o celular e tente de novo.';
        try {
          renderConta(await salvarWhatsapp(v['dlg-zap']));
          toast('WhatsApp salvo.');
          return '';
        } catch (e) {
          return mensagemErroGeral(e);
        }
      }
    });
  };
  $('cfg-email').onclick = async () => { await dialogoEmail(await Perfil.obter()); };
  $('cfg-senha').onclick = () => dialogoCampos({
    titulo: 'Trocar senha',
    campos: [
      { id: 'dlg-s1', rotulo: 'Senha nova', tipo: 'password', autocomplete: 'new-password', placeholder: 'Mínimo 6 letras ou números' },
      { id: 'dlg-s2', rotulo: 'Repita a senha nova', tipo: 'password', autocomplete: 'new-password' }
    ],
    mostrarSenha: true,
    // v27: celular perdido ou vendido: ele deixa de abrir a conta
    marcar: { id: 'dlg-desconectar', titulo: 'Desconectar os outros celulares', texto: 'Eles vão pedir a senha nova para entrar de novo. Use se você perdeu ou vendeu um celular.', marcado: true },
    sim: 'Trocar senha',
    aoConfirmar: async (v) => {
      if (v['dlg-s1'].length < 6) return 'A senha precisa ter pelo menos 6 letras ou números.';
      if (v['dlg-s1'] !== v['dlg-s2']) return 'As duas senhas não estão iguais.';
      if (!navigator.onLine) return 'Sem internet. Conecte o celular e tente de novo.';
      try {
        const r = await Api.chamar('trocarSenha', { senhaNova: v['dlg-s1'], desconectarOutros: v['dlg-desconectar'] === true }, { tempoMs: 30000 });
        const n = r.desconectados || 0;
        toast('Senha trocada.' + (n ? ' ' + plural(n, '1 outro celular foi desconectado.', '# outros celulares foram desconectados.') : ' Use a senha nova para entrar em outros celulares.'), 4500);
        return '';
      } catch (e) {
        return mensagemErroGeral(e);
      }
    }
  });

  /** v17: quanto tempo a tela inicial levou para ficar pronta da última vez (com os dados deste celular). */
  function textoVelocidade() {
    if (tempoInicioMs == null) return 'abra a tela inicial para medir';
    const seg = tempoInicioMs / 1000;
    const nivel = seg < 0.25 ? 'rápido' : seg < 0.7 ? 'médio' : 'lento';
    return `tela inicial pronta em ${seg.toFixed(2).replace('.', ',')} s (${nivel})`;
  }
  async function renderInfo() {
    const p = await Perfil.obter();
    if (!p) return;
    const ultima = await Banco.lerConfig('ultimaSync', null);
    const erro = await Banco.lerConfig('ultimoErro', null);
    let armazenamento = '—';
    try {
      const e = await navigator.storage.estimate();
      armazenamento = `${(e.usage / 1e6).toFixed(1).replace('.', ',')} MB usados`;
      if (navigator.storage.persisted && await navigator.storage.persisted()) armazenamento += ' (protegido)';
    } catch (x) { /* opcional */ }
    const itens = [
      ['Aparelho', p.aparelhoId.slice(0, 8)],
      ['Versão do app', NOME_DA_VERSAO.toUpperCase()],
      ['Conexão', NOMES_CONEXAO[Sync.conexao()]],
      ['Aguardando envio', String(await Sync.pendentes())],
      ['Última sincronização', ultima ? quando(ultima) : 'nunca'],
      ['Armazenamento', armazenamento],
      ['Velocidade deste celular', textoVelocidade()], // v17: para comparar celulares
      ['Último erro', erro && erro.mensagem ? `${quando(erro.quando)}: ${erro.mensagem}` : 'nenhum']
    ];
    $('cfg-info').innerHTML = itens.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('');
    renderEspaco().catch(() => {}); // v19
  }

  // "Limpar dados": apaga do celular as fotos e os áudios que já estão no servidor (os gastos ficam);
  // os que ainda não foram enviados ficam até serem enviados e depois saem sozinhos
  function tamanhoTexto(bytes) {
    if (!(bytes > 0)) return ''; // v27: tamanho que não se sabe não aparece (mostrava "1 KB")
    // v26: MB como o celular mostra (1 MB = 1.000.000 bytes)
    if (bytes >= 1e6) return (bytes / 1e6).toFixed(1).replace('.', ',') + ' MB';
    return Math.max(1, Math.round(bytes / 1000)) + ' KB';
  }
  $('cfg-lugares').onclick = () => Lugares.ir('lugares', {}); // V12
  $('cfg-contas-fixas').onclick = () => ContasFixas.ir(); // v20
  // v19: o espaço usado no celular (por tipo, já enviado, esperando o envio e o app inteiro)
  const TIPOS_ESPACO = [
    { tipo: 'foto', ic: '📷', nome: 'Fotos', cor: '#2f6fb0', um: '1 foto', varios: '# fotos', desc: 'notas, comprovantes e veículos' },
    { tipo: 'audio', ic: '🎤', nome: 'Áudios', cor: '#e39b2f', um: '1 áudio', varios: '# áudios', desc: 'lançamentos por voz' },
    { tipo: 'documento', ic: '📄', nome: 'Arquivos', cor: '#7c5cc4', um: '1 arquivo', varios: '# arquivos', desc: 'PDF e XML' }
  ];
  function tipoEspaco(a) { return a.tipo === 'foto' ? 'foto' : a.tipo === 'audio' ? 'audio' : 'documento'; }
  async function contarEspaco() {
    const arqs = (await Banco.todos('arquivos')).filter(a => a.blob && !a.remover);
    const r = { total: 0, enviados: 0, esperando: 0, porTipo: {} };
    TIPOS_ESPACO.forEach(t => { r.porTipo[t.tipo] = { n: 0, bytes: 0, nEnv: 0, bytesEnv: 0, nEsp: 0, bytesEsp: 0 }; });
    arqs.forEach(a => {
      const b = (a.blob && a.blob.size) || 0;
      const t = r.porTipo[tipoEspaco(a)];
      t.n++; t.bytes += b; r.total += b;
      if (a.enviado) { t.nEnv++; t.bytesEnv += b; r.enviados += b; } else { t.nEsp++; t.bytesEsp += b; r.esperando += b; }
    });
    return { r, arqs };
  }
  function mb(bytes) {
    if (!bytes) return '0 MB';
    return bytes < 1e6 ? (tamanhoTexto(bytes) || '0 KB') : (bytes / 1e6).toFixed(1).replace('.', ',') + ' MB';
  }
  async function renderEspaco() {
    const el = $('cfg-espaco');
    if (!el) return;
    const { r } = await contarEspaco();
    let app = null;
    try { const e = await navigator.storage.estimate(); app = e.usage || null; } catch (x) { /* opcional */ }
    const limpeza = await Banco.lerConfig('ultimaLimpeza', null);
    const barra = r.total ? TIPOS_ESPACO.map(t => {
      const pct = r.porTipo[t.tipo].bytes / r.total * 100;
      return pct ? `<i style="width:${Math.max(1, pct).toFixed(1)}%;background:${t.cor}"></i>` : '';
    }).join('') : '';
    const linhas = TIPOS_ESPACO.map(t => {
      const x = r.porTipo[t.tipo];
      const nome = x.n ? plural(x.n, t.um, t.varios) : '0 ' + t.nome.toLowerCase();
      const extra = t.tipo === 'documento' && x.n ? ' (PDF e XML)' : x.n && !x.nEnv ? ' (esperando o envio)' : '';
      return `<div class="lin"><span><i class="pt" style="background:${t.cor}"></i>${t.ic} ${nome}${extra}</span><b>${mb(x.bytes)}</b></div>`;
    }).join('');
    const hoje = limpeza && new Date(limpeza.em).toDateString() === new Date().toDateString();
    const ok = limpeza && limpeza.bytes && Date.now() - limpeza.em < 7 * 86400000
      ? `<div class="ok">✓ Limpo ${hoje ? 'hoje' : 'em ' + new Date(limpeza.em).toLocaleDateString('pt-BR')} às ${new Date(limpeza.em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}: ${mb(limpeza.bytes)} liberados</div>` : '';
    const partes = r.enviados && r.esperando
      ? `<div class="lin sep"><span>Já enviados (dá para apagar)</span><b>${mb(r.enviados)}</b></div><div class="lin"><span>Esperando o envio (ficam)</span><b>${mb(r.esperando)}</b></div>`
      : r.enviados ? `<div class="lin sep"><span>Já enviados (dá para apagar)</span><b>${mb(r.enviados)}</b></div>` : '';
    const vid = await Video.tamanho(); // v26
    const linhaVid = vid ? `<div class="lin"><span><i class="pt" style="background:#9ca3af"></i>🎬 Vídeo de introdução</span><b>${mb(vid)}</b></div>` : '';
    el.innerHTML = `<div class="tot"><span>📦 Guardado neste celular</span><b>${mb(r.total + vid)}</b></div>` +
      `<div class="barra">${barra}</div>${linhas}${linhaVid}${partes}${ok}` +
      (app ? `<small class="tudo">O app inteiro ocupa <b>${mb(Math.max(app, r.total))}</b> neste celular (contando o próprio app e os lançamentos, que não são apagados).</small>` : '');
    $('cfg-limpar').textContent = r.enviados ? `🧹 Limpar dados (liberar ${mb(r.enviados)})` : '🧹 Limpar dados';
  }

  // v19: ao tocar em "Limpar dados", escolher o que apagar (tudo vem marcado)
  $('cfg-limpar').onclick = async () => {
    const { r, arqs } = await contarEspaco();
    const vid = await Video.tamanho(); // v26: o vídeo de introdução (só sai se a pessoa marcar)
    if (!r.enviados && !vid) {
      toast(arqs.length ? 'Não há fotos, áudios nem arquivos para apagar agora: tudo ainda está esperando o envio.' : 'Não há fotos, áudios nem arquivos guardados neste celular.', 4500);
      return;
    }
    const marcados = new Set(TIPOS_ESPACO.filter(t => r.porTipo[t.tipo].nEnv).map(t => t.tipo));
    const montar = () => {
      const tot = TIPOS_ESPACO.reduce((s, t) => s + (marcados.has(t.tipo) ? r.porTipo[t.tipo].bytesEnv : 0), 0) + (marcados.has('video') ? vid : 0);
      const ops = TIPOS_ESPACO.map(t => {
        const x = r.porTipo[t.tipo];
        const on = marcados.has(t.tipo);
        const vazio = !x.nEnv;
        return `<button type="button" class="lp-op ${on ? 'on' : 'off'}" data-lp="${t.tipo}"${vazio ? ' disabled' : ''}><span class="cx">${on ? '✓' : ''}</span><span class="ic">${t.ic}</span>` +
          `<span class="tx"><b>${t.nome}</b><small>${vazio ? 'nada para apagar' : plural(x.nEnv, t.um, t.varios) + ' (' + t.desc + ')'}</small></span><span class="mb">${mb(x.bytesEnv)}</span></button>`;
      }).join('') + (vid ? `<button type="button" class="lp-op ${marcados.has('video') ? 'on' : 'off'}" data-lp="video"><span class="cx">${marcados.has('video') ? '✓' : ''}</span><span class="ic">🎬</span>` +
        `<span class="tx"><b>Vídeo de introdução</b><small>“Como usar o app” (baixa de novo se for assistir)</small></span><span class="mb">${mb(vid)}</span></button>` : '');
      return '<h2>🧹 Limpar dados</h2><p class="exp-sub">Escolha o que apagar <b>deste celular</b>. Tudo continua guardado no servidor (dá para ver de novo com internet).</p>' + ops +
        `<div class="lp-tot"><span>Vai liberar</span><b>${mb(tot)}</b></div>` +
        `<p class="lp-nota">Só sai o que já foi enviado.${r.esperando ? ` O que ainda está esperando o envio (${mb(r.esperando)}) fica, e sai sozinho depois de enviado.` : ''} Os gastos continuam aqui.</p>` +
        `<div class="botoes"><button class="botao" type="button" id="lp-cancelar">Cancelar</button><button class="botao primario" type="button" id="lp-ok"${tot ? '' : ' disabled'}>${tot ? 'Limpar ' + mb(tot) : 'Nada marcado'}</button></div>`;
    };
    const escolha = await new Promise((resolve) => {
      abrirDialogo('<div class="fundo-dialogo"><div class="dialogo exportar limpar-dados" role="dialog" aria-label="Limpar dados" id="exp-caixa"></div></div>', () => resolve(null));
      const caixa = $('exp-caixa');
      const desenhar = () => { caixa.innerHTML = montar(); };
      desenhar();
      caixa.addEventListener('click', (e) => {
        const op = e.target.closest('[data-lp]');
        if (op && !op.disabled) {
          const t = op.dataset.lp;
          if (marcados.has(t)) marcados.delete(t); else marcados.add(t);
          desenhar();
          return;
        }
        if (e.target.closest('#lp-cancelar')) { fecharDialogo(); resolve(null); }
        else if (e.target.closest('#lp-ok')) { fecharDialogo(); resolve(new Set(marcados)); }
      });
    });
    if (!escolha || !escolha.size) return;
    let liberados = 0;
    if (escolha.has('video')) { await Video.apagar(); liberados += vid; } // v26
    for (const a of arqs) {
      if (!escolha.has(tipoEspaco(a))) continue;
      const atual = await Banco.obter('arquivos', a.id);
      if (!atual || !atual.blob) continue;
      if (atual.enviado) {
        liberados += atual.blob.size || 0;
        atual.blob = null;
        atual.limpoEm = Date.now();
      } else if (!atual.limparAoEnviar) {
        atual.limparAoEnviar = true;
      } else continue;
      await Banco.gravar('arquivos', atual);
    }
    if (liberados) await Banco.gravarConfig('ultimaLimpeza', { em: Date.now(), bytes: liberados });
    Historico.evento('Limpou dados do celular', [liberados ? mb(liberados) + ' liberados' : '', Array.from(escolha).map(t => ({ foto: 'fotos', audio: 'áudios', documento: 'arquivos', video: 'vídeo de introdução' })[t]).join(', ')].filter(Boolean).join(' · ')); // v26
    toast(liberados ? `Pronto: ${mb(liberados)} liberados.` : 'Pronto.', 4500);
    renderInfo();
  };
  $('cfg-sync').onclick = async () => {
    await Sync.sincronizar({ manual: true });
    if (telaAtual === 'config') renderInfo();
  };
  $('cfg-atualizar').onclick = async () => {
    if (!podeTrocarVersao) { toast('O app já está na versão mais recente.'); return; }
    toast('Procurando atualização…', 60000);
    const r = await conferirVersao(true);
    toast(r === 'sem-rede' ? 'Sem conexão para verificar.' : versaoPronta ? (versaoPronta.volta ? 'Veja o aviso na tela inicial.' : 'Nova versão encontrada: veja o aviso na tela inicial.') : 'O app já está na versão mais recente.');
  };
  // v17: antes de sair da conta, remover o app ou trocar de navegador, o que falta vai para o servidor
  // (no Wi-Fi ou nos dados móveis; só nestes casos). Sem internet nenhuma, nada é apagado.
  async function enviarAntes(textoEspera) {
    if (!(await Sync.pendentes({ semLeitura: true, tudo: true }))) return 'ok'; // v27: conta também localizações, contas fixas e Radar
    if (Sync.conexao() === 'offline') return 'offline';
    toast(textoEspera || 'Um instante…', 120000);
    try { return await Sync.enviarTudoAgora(); } finally { $('toast').classList.add('oculto'); }
  }
  $('cfg-sair').onclick = async () => {
    if (!await confirmar('Sair da sua conta neste celular? Seus lançamentos continuam guardados e aparecem de novo quando você entrar.', 'Sair', 'Cancelar')) return;
    const r = await enviarAntes('Saindo da conta…');
    if (r === 'offline') { await avisar('Para sair da conta agora, ligue o Wi-Fi ou os dados móveis.'); return; }
    await Sync.esperarParar();
    const p = await Perfil.obter();
    // o servidor não aceitou algo agora: fica guardado neste celular e volta quando esta conta entrar de novo aqui
    if (r === 'falhou' || await Sync.pendentes({ semLeitura: true, tudo: true })) await Sync.guardarDaConta(p.contaId);
    try { await Api.chamar('sair', {}, { tempoMs: 8000 }); } catch (e) { /* sem internet: a sessão só deixa de ser usada */ }
    await limparDadosLocais();
    await Perfil.salvar({ aparelhoId: p.aparelhoId, codigo: p.codigo, criadoEm: p.criadoEm, saiuEm: Date.now() });
    rotulo('');
    toast('Você saiu da conta neste celular.');
    iniciarBoasVindas('saiu');
  };
  $('cfg-voltar').onclick = () => voltar();

  // Remover app: apaga tudo o que o app guardou neste celular (o que foi enviado continua no servidor)
  async function esperarSync() {
    const limite = Date.now() + 120000;
    while (Sync.estaRodando() && Date.now() < limite) await new Promise(ok => setTimeout(ok, 300));
  }
  async function removerApp() {
    removido = true;
    clearTimeout(agendado);
    toast('Removendo…', 20000);
    try { await Api.chamar('sair', {}, { tempoMs: 8000 }); } catch (e) { /* sem internet: a sessão só deixa de ser usada */ }
    try { await Banco.apagarTudo(); } catch (e) { /* segue */ }
    // v27: só o que é deste app (antes, apagava também a senha, os avisos e o app do Administrador deste celular)
    try { if (window.caches) for (const k of await caches.keys()) if (k.indexOf(Base.cache) === 0 || k === Base.video) await caches.delete(k); } catch (e) { /* segue */ }
    try {
      const meu = Base.raiz;
      if (navigator.serviceWorker) for (const r of await navigator.serviceWorker.getRegistrations()) if (r.scope === meu) await r.unregister();
    } catch (e) { /* segue */ }
    try { Object.keys(localStorage).forEach((k) => { if (Base.minha(k)) localStorage.removeItem(k); }); sessionStorage.clear(); } catch (e) { /* segue */ }
    $('toast').classList.add('oculto');
    $('dialogo').innerHTML = '';
    dialogoAberto = null;
    if (Base.teste) { // VX1: o ícone que sai é o roxo, e não o do app de sempre
      $('rem-titulo').textContent = 'App de teste removido';
      $('rem-texto').textContent = 'Os dados do app de teste foram apagados deste celular. O app de sempre não mudou.';
      $('rem-icone').textContent = Base.icone + ' (o roxo)';
      $('rem-voltar').classList.add('oculto');
    }
    mostrarTela('removido', { empilhar: false });
  }
  // VX1: o sistema novo virou o oficial. Este app de teste não envia mais nada: avisa (uma vez a cada abertura) e se oferece para sair.
  let fimAvisado = false;
  const testeAcabou = async () => !!Base.teste && ((await Banco.lerConfig('ultimoErro', null)) || {}).codigo === 'teste_encerrado';
  async function fimDoTeste() {
    if (fimAvisado || removido || dialogoAberto || !naPrincipal()) return;
    fimAvisado = true;
    const r = await escolher(`<h2>🧪 O teste acabou</h2><p>O sistema novo já está no app de sempre: continue por ele. O ícone roxo (<b>${esc(Base.icone)}</b>) pode sair do celular.</p>` +
      '<p>O que foi lançado só no teste não foi para o app de sempre. Se algum gasto daqui for de verdade, lance lá antes de remover este.</p>',
    [{ texto: 'Remover o app de teste', valor: 'remover', classe: 'primario' }, { texto: 'Agora não', valor: null }], { html: true });
    if (r !== 'remover') return;
    if (await confirmar('Remover o app de teste? Tudo o que foi lançado nele será apagado deste celular. O app de sempre não muda.', 'Remover', 'Cancelar')) await removerApp();
  }
  $('cfg-remover').onclick = async () => {
    if (await testeAcabou()) { fimAvisado = false; if (await confirmar('O teste acabou. Remover o app de teste? Tudo o que foi lançado nele será apagado deste celular. O app de sempre não muda.', 'Remover', 'Cancelar')) await removerApp(); return; } // VX1
    const naoSalvos = (await Rascunho.lista()).length; // v17: o que foi preenchido e não foi salvo não vai para o servidor
    if (!await confirmar('Remover o app deste celular? Tudo o que o app guardou aqui (lançamentos, fotos e áudios) será apagado deste celular. ' +
        'Seus lançamentos continuam guardados no servidor: para voltar, abra o link do app e entre com seu e-mail e senha.' +
        (naoSalvos ? ' Atenção: ' + plural(naoSalvos, 'o lançamento que você começou e não salvou também será apagado.', 'os # lançamentos que você começou e não salvou também serão apagados.') : ''),
    'Remover', 'Cancelar')) {
      return;
    }
    // v17: o que falta vai antes para o servidor (no Wi-Fi ou nos dados móveis); sem isso, nada é apagado
    const r = await enviarAntes('Removendo…');
    if (r === 'offline') { await avisar('Para remover o app agora, ligue o Wi-Fi ou os dados móveis.'); return; }
    if (r === 'falhou') { // v27: com algo que o servidor não aceita, a mensagem diz o que é
      const rec = await Sync.recusados();
      await avisar(rec.length ? `O servidor não aceitou ${rec.length === 1 ? 'um item' : rec.length + ' itens'} (veja no cartão laranja da tela inicial): corrija ou exclua antes, para não perder. Nada foi apagado.`
        : 'Não foi possível falar com o servidor agora. Tente de novo daqui a pouco: nada foi apagado.');
      return;
    }
    await esperarSync();
    await removerApp();
  };

  // ------------------------------------------------------------------
  //  Sincronização automática (só no Wi-Fi) e o ícone do topo
  // ------------------------------------------------------------------
  function agendarSync(atraso = 1500) {
    if (removido) return;
    clearTimeout(agendado);
    agendado = setTimeout(() => { if (!removido && Sync.automatico()) Sync.sincronizar(); }, atraso);
  }
  function textoLidos(r) {
    const notas = r.notas || 0;
    const audios = (r.interpretados || 0) - notas;
    if (notas && !audios) return notas === 1 ? 'Uma nota foi lida. Toque em Revisar.' : `${notas} notas foram lidas. Toque em Revisar.`;
    if (audios && !notas) return audios === 1 ? 'Um áudio foi interpretado. Toque em Revisar.' : `${audios} áudios interpretados. Toque em Revisar.`;
    return `${r.interpretados} lançamentos prontos para revisar. Toque em Revisar.`;
  }

  // VX1: o endereço do servidor mudou no site com o app aberto (o dia da troca): o app abre de novo sozinho, assim que a pessoa não estiver no meio de nada
  let enderecoMudou = false, enderecoVisto = 0, relogioEndereco = null;
  async function conferirEndereco(insistir) { // insistir: o servidor parou de receber: olha de novo a cada minuto, por até 1 hora
    if (removido || relogioEndereco) return;
    if (!enderecoMudou && navigator.onLine !== false && Date.now() - enderecoVisto > 50000) { enderecoVisto = Date.now(); enderecoMudou = await Base.mudouEndereco(); }
    const f = document.activeElement;
    if (enderecoMudou && naPrincipal() && !dialogoAberto && !Sync.estaRodando() && !(f && /^(INPUT|TEXTAREA|SELECT)$/.test(f.tagName))) { location.reload(); return; }
    if (relogioEndereco || !(enderecoMudou || insistir)) return;
    if (!enderecoMudou) insistir = insistir === true ? 60 : insistir - 1;
    relogioEndereco = setTimeout(() => { relogioEndereco = null; if (enderecoMudou || (insistir && document.visibilityState === 'visible')) conferirEndereco(insistir); }, enderecoMudou ? 3000 : 60000);
  }

  let refeitaEm = 0; // quando a tela aberta foi refeita depois de uma sincronização
  window.addEventListener('sync-estado', async (ev) => {
    const d = ev.detail;
    if (d.estado === 'sincronizando') {
      // as setas amarelas girando já mostram que está sincronizando (o texto só aparece se a pessoa tocar)
      if ($('sync-rotulo').classList.contains('vermelho')) rotulo('');
      atualizarIconeSync();
      return;
    }
    if (d.estado === 'concluido') {
      const r = d.resumo;
      // VX1: a pergunta de minuto em minuto quase sempre volta sem novidade: a tela aberta fica como está (refeita só de 5 em 5 minutos, como antes)
      if (d.parado && $('sync-rotulo').classList.contains('oculto') && Date.now() - refeitaEm < 5 * 60 * 1000) { atualizarIconeSync(); buscarPedidos(); return; }
      refeitaEm = Date.now();
      const faltam = await Sync.pendentes();
      // v17: em segundo plano não aparece nada; só quem tocou nas setas vê "Sincronizado"
      if ((d.manual && !d.silencioso) || !$('sync-rotulo').classList.contains('oculto')) {
        if (faltam === 0 && !r.erros.length && d.manual && !d.silencioso) rotulo('Sincronizado', 'verde', 2500);
        else rotulo('');
      }
      if (r.compartilhados && r.compartilhados.length) toast(r.compartilhados.join(' '), 6000);
      else if (r.descompartilhados && r.descompartilhados.length) toast(r.descompartilhados.join(' '), 6000);
      else if (r.interpretados) toast(textoLidos(r), 4500);
      else if (r.veiculosLidos) toast(r.veiculosLidos === 1 ? 'Um abastecimento foi lido. Abra para revisar.' : `${r.veiculosLidos} abastecimentos foram lidos. Abra para revisar.`, 4500);
      else if (r.limite) toast('Limite gratuito da IA atingido. Os áudios e as notas serão lidos mais tarde.', 4500);
      else if (r.iaIndisponivel) toast('IA indisponível agora: ' + r.iaIndisponivel, 4500);
      else if (r.gruposRecusados) toast('Algumas alterações nos grupos não foram aceitas (o grupo mudou em outro celular ou você não participa mais dele).', 5000);
      else if (r.erros.length && d.manual && !d.silencioso) toast('Alguns itens não foram enviados; vou tentar de novo.', 4000); // v17: só se a pessoa pediu
      else if (d.manual && telaAtual === 'config') toast('Sincronização concluída.');
      if (naPrincipal()) renderInicio();
      else atualizarIconeSync();
      if (telaAtual === 'config') renderInfo();
      if (telaAtual === 'antigo') Mudanca.desenharTrava(); // v28
      if (Veiculos.ehTela(telaAtual)) Veiculos.aoSincronizar();
      if (Grupos.ehTela(telaAtual)) Grupos.aoSincronizar();
      Lugares.invalidar(); // V12: os lugares aprendem com o que chegou
      Lugares.corrigirOnline().catch(() => { /* opcional */ }); // v24: lançamentos de loja online ficam sem endereço
      atualizarVerAberto().catch(() => { /* opcional */ }); // v24: a tela de ver aberta mostra o que chegou
      if (Lugares.ehTela(telaAtual)) Lugares.aoSincronizar();
      if (Radar.ehTela(telaAtual)) Radar.aoSincronizar(); // V15
      buscarPedidos();
      talvezPedirEmail(); // logo depois da atualização para a V5, o servidor avisa aqui que a conta está sem e-mail
      return;
    }
    if (d.estado === 'falhou' || d.estado === 'erro') {
      conferirEndereco(d.codigo === 'ocupado'); // VX1
      rotulo('');
      if (d.codigo === 'conta_excluida') {
        // V7: o organizador excluiu a conta. O app sai dela na hora, em qualquer tela.
        fecharDialogo();
        iniciarBoasVindas('excluida');
        return;
      }
      if (d.codigo === 'sessao_invalida') {
        if (naPrincipal() || telaAtual === 'config') iniciarBoasVindas('sessao');
        return; // nas outras telas, a pessoa termina o que está fazendo; o pedido para entrar aparece ao voltar
      }
      if (d.codigo === 'teste_encerrado') { fimDoTeste(); atualizarIconeSync(); return; } // VX1
      // v17: erro da sincronização automática não aparece (fica em Configurações › Informações, "Último erro")
      if (d.manual && !d.silencioso) {
        toast(d.mensagem, 5000);
      }
      if (naPrincipal()) renderInicio();
      else atualizarIconeSync();
      if (telaAtual === 'config') renderInfo();
      if (telaAtual === 'antigo') Mudanca.desenharTrava(); // v28
      return;
    }
    if (d.estado === 'offline' && d.manual && !d.silencioso) toast('Sem internet no momento.');
    atualizarIconeSync();
  });

  window.addEventListener('online', () => { atualizarIconeSync(); agendarSync(); buscarPedidos(); });
  window.addEventListener('offline', () => atualizarIconeSync());
  if (navigator.connection && navigator.connection.addEventListener) {
    navigator.connection.addEventListener('change', () => { atualizarIconeSync(); agendarSync(); });
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && !removido) { atualizarIconeSync(); agendarSync(500); buscarPedidos(); }
  });
  // VX1: no servidor novo, perguntar se há novidade custa quase nada: olha de 20 em 20 segundos e pergunta se a última vez foi há mais de 40 (o que muda
  // em outro celular aparece em até 1 minuto). No de antes: olha de minuto em minuto e pergunta a cada 5. Se não deu certo, a próxima tentativa espera igual.
  let ultimaVolta = 0;
  setInterval(async () => {
    if (removido || document.visibilityState !== 'visible') return;
    buscarPedidos(); // organizador: pedidos de senha (no máximo 1 consulta por minuto)
    if (!Sync.automatico() || Sync.estaRodando()) return;
    if (Base.novo() && Date.now() - ultimaVolta < 40000) return;
    const p = await Perfil.obter();
    if (!p || !p.token) return;
    const ultima = (await Banco.lerConfig('ultimaSync', 0)) || 0, faz = Date.now() - ultima;
    if (Base.novo() ? faz > 40000 : (faz > 300000 || (await Sync.pendentes()) > 0)) { ultimaVolta = Date.now(); Sync.sincronizar({ relogio: true }); }
  }, Base.novo() ? 20000 : 60000);

  // ------------------------------------------------------------------
  //  Puxar a tela para baixo atualiza (V7: em segundo plano, sem nenhum
  //  desenho na tela e sem vibrar). Sincroniza sem sair da tela e sem
  //  perder o que estiver digitado; só as setas da tela inicial giram.
  //  Nos dados móveis vale como tocar nas setas.
  // ------------------------------------------------------------------
  const PUXAR_LIMITE = 64;
  const SEM_PUXAR = new Set(['boas-vindas', 'senha', 'removido', 'whatsapp']);
  const puxar = { y0: null, x0: 0, d: 0 };
  function prepararPuxar() {
    const podeComecar = (e) => e.touches.length === 1 && !dialogoAberto && !removido && window.scrollY <= 0 &&
      !SEM_PUXAR.has(telaAtual) && !Visor.aberto() && !Camera.aberta() && !Recorte.aberto() &&
      !(e.target.closest && e.target.closest('textarea, select, .fundo-dialogo'));
    document.addEventListener('touchstart', (e) => {
      puxar.y0 = podeComecar(e) ? e.touches[0].clientY : null;
      puxar.x0 = e.touches.length ? e.touches[0].clientX : 0;
      puxar.d = 0;
    }, { passive: true });
    document.addEventListener('touchmove', (e) => {
      if (puxar.y0 == null) return;
      const dy = e.touches[0].clientY - puxar.y0;
      const dx = Math.abs(e.touches[0].clientX - puxar.x0);
      if (dy <= 0 || window.scrollY > 0 || dx > dy) { puxar.d = 0; puxar.y0 = null; return; } // rolou ou arrastou para o lado
      puxar.d = Math.min(dy * 0.5, 110);
    }, { passive: true });
    const soltar = () => {
      if (puxar.y0 == null) return;
      puxar.y0 = null;
      if (puxar.d >= PUXAR_LIMITE) atualizarPuxando();
      puxar.d = 0;
    };
    document.addEventListener('touchend', soltar, { passive: true });
    document.addEventListener('touchcancel', () => { puxar.y0 = null; puxar.d = 0; }, { passive: true });
  }
  async function atualizarPuxando() {
    if (Sync.estaRodando()) return; // já está sincronizando: as setas da tela inicial já estão girando
    try {
      const r = await Sync.sincronizar({ manual: true, silencioso: true });
      // a sincronização redesenha a tela inicial, a Lançamentos e as telas dos veículos; nas outras nada é apagado
      if (naPrincipal() && r && r.ignorado) renderInicio();
    } catch (e) { /* tenta de novo na próxima vez */ }
  }
  prepararPuxar();

  // ------------------------------------------------------------------
  //  Instalação e atualização do app
  // ------------------------------------------------------------------
  // v17: o "Instalar" do Chrome e o "já está instalado" ficam em instalar.js
  Instalar.aoMudar(() => {
    if (naPrincipal()) renderInicio();
    if (telaAtual === 'boas-vindas') renderAvisoChromeBoasVindas();
  });
  window.addEventListener('appinstalled', () => toast('App instalado na tela inicial!'));

  // VX2: as versões do app (versoes.js). O servidor diz qual é a liberada para todos e se esta conta recebe as novas antes (testador); o site diz quais
  // existem. Quando a versão desta pessoa é outra, o app baixa tudo em silêncio, confere e só então avisa na tela inicial: a troca é na hora.
  function conferirVersao(manual) {
    if (!conferindoVersao) conferindoVersao = procurarVersao(manual).finally(() => { conferindoVersao = null; });
    return conferindoVersao;
  }
  async function procurarVersao(manual) {
    if (removido || !podeTrocarVersao) return 'igual';
    if (navigator.onLine === false) return 'sem-rede';
    versaoVistaEm = Date.now();
    try {
      const p = await Perfil.obter();
      let info = p && p.token ? await Banco.lerConfig('versoesApp', null) : null;
      if (manual || !info) { // (na hora: o organizador pode ter liberado agora)
        const agora = await Versoes.doServidor();
        if (agora) info = Object.assign({}, agora, { testador: !!(info && info.testador) });
      }
      const site = await Versoes.noSite(), v = Versoes.escolher(site, info);
      const antes = versaoPronta;
      if (!v || v === MINHA_VERSAO || (!manual && v === (await Versoes.emUso()).ruim)) versaoPronta = null; // (a que não abriu neste celular só volta se a pessoa procurar)
      else {
        await Versoes.preparar(v);
        versaoPronta = { v, nome: Versoes.nomeDe(site, v), volta: Versoes.ordem(site, v) < Versoes.ordem(site, MINHA_VERSAO), teste: !Base.antiga && !!info && !!info.testador && v !== info.liberada };
      }
      if (removido) return 'igual';
      await Versoes.deixarProxima(versaoPronta ? versaoPronta.v : ''); // quem não tocar em "Atualizar" recebe na próxima vez que abrir o app
      if (JSON.stringify(antes) !== JSON.stringify(versaoPronta) && naPrincipal()) renderInicio();
      Versoes.limpar().catch(() => { /* fica para a próxima */ });
      entrarVersaoNova();
      return versaoPronta ? 'nova' : 'igual';
    } catch (e) { return 'sem-rede'; }
  }
  async function trocarVersao() {
    try { await Versoes.usar(versaoPronta.v); } catch (e) { toast('O celular está sem espaço para guardar a versão nova.'); return; }
    location.reload();
  }
  /** A sincronização (ou a entrada na conta) trouxe a versão liberada e se esta conta é testadora. */
  async function receberVersoes(v) {
    if (!v || typeof v !== 'object') return;
    if (JSON.stringify(await Banco.lerConfig('versoesApp', null)) === JSON.stringify(v)) return;
    await Banco.gravarConfig('versoesApp', v);
    if (versaoVistaEm) Promise.resolve(conferindoVersao).then(() => conferirVersao()); // (a primeira conferência, ao abrir, já vem logo)
  }
  // VX1: quem ainda não entrou na conta não vê o aviso "Há uma nova versão" (ele fica na tela inicial): sem nada digitado, a versão nova entra sozinha
  function entrarVersaoNova() {
    if (!versaoPronta || telaAtual !== 'boas-vindas' || dialogoAberto) return;
    if (['bv-nome', 'bv-senha', 'bv-senha2', 'bv-zap', 'bv-email'].some(id => $(id).value)) return;
    const chave = Base.chave('trocou'); // (uma vez só para cada versão: nunca fica abrindo de novo sem parar)
    try { if (sessionStorage.getItem(chave) === versaoPronta.v) return; sessionStorage.setItem(chave, versaoPronta.v); } catch (e) { return; }
    trocarVersao();
  }
  if (podeTrocarVersao) {
    window.addEventListener('load', async () => {
      try {
        await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }); // v27: vem sempre inteiro da internet (sem pedaço velho guardado pelo navegador)
      } catch (e) {
        console.warn('Service worker não registrado:', e);
      }
      setTimeout(conferirVersao, 4000);
    });
    document.addEventListener('visibilitychange', () => { // o app ficou aberto ou em segundo plano: confere de novo quando a pessoa volta
      if (document.visibilityState === 'visible' && versaoVistaEm && Date.now() - versaoVistaEm > 20 * 60000) conferirVersao();
    });
  }

  // ------------------------------------------------------------------
  //  Início
  // ------------------------------------------------------------------
  async function limparArquivosAntigos() {
    // fotos e áudios já enviados há mais de 30 dias saem do celular (continuam no servidor)
    const limite = Date.now() - 30 * 24 * 3600 * 1000;
    for (const a of await Banco.todos('arquivos')) {
      if (a.enviado && a.blob && (a.enviadoEm || a.criadoEm || 0) < limite) {
        a.blob = null;
        await Banco.gravar('arquivos', a);
      }
    }
  }

  // ------------------------------------------------------------------
  //  V10: ver antes de editar (lançamento, gasto do veículo, despesa do grupo)
  //  A tela "ver" só mostra; o lápis ✏️ no topo abre o formulário de sempre.
  // ------------------------------------------------------------------
  const Ver = { dados: null, editar: null };
  /** "0,194 kg × R$ 35,99 o kg", "2 un × R$ 3,00" ou "" (sem quantidade). */
  function textoQtdItem(i) {
    if (i.qtd == null || ehDesconto(i)) return '';
    const un = i.unidade || (Number.isInteger(i.qtd) ? 'un' : '');
    const q = String(i.qtd).replace('.', ',');
    if (i.unitario == null) return un ? `${q} ${un}` : q;
    const preco = unitParaCampo(i.unitario);
    return un && un !== 'un' ? `${q} ${un} × R$ ${preco} o ${un}` : `${q}${un ? ' un' : ''} × R$ ${preco}`;
  }
  function linhaVer(rotulo, valor) { return valor ? `<div class="ver-lin"><span>${esc(rotulo)}</span><b>${esc(valor)}</b></div>` : ''; }
  /** Botão "Abrir no mapa": no Android abre a escolha de apps de mapa (geo:); no computador, o Google Maps. */
  /**
   * Caixa "Abrir no mapa". V11: "de" diz de onde veio o lugar: 'nota' (endereço da loja impresso na nota: vale mais que o GPS,
   * que pode ser de onde a foto foi tirada), 'foto' (GPS de quando a foto foi tirada) ou '' (GPS ou o que foi escrito).
   */
  function mapaHtml(lat, lng, endereco, nome, de, lugarNome) {
    let temGps = lat != null && lng != null && isFinite(lat) && isFinite(lng);
    if (!temGps && !endereco) return '';
    const daNota = de === 'nota' && !!endereco;
    if (daNota) temGps = false; // o mapa procura o endereço da nota
    const texto = endereco || 'Localização registrada pelo GPS';
    const origem = daNota ? 'endereço da nota' : de === 'nome' && !temGps ? 'procura pelo nome' : !temGps ? '' : de === 'mapa' ? (lugarNome ? 'localização cadastrada' : 'marcado no mapa')
      : de === 'lugar' ? 'lugar marcado' : de === 'foto' ? 'onde você estava quando tirou a foto (GPS)' : 'pelo GPS';
    const busca = daNota && nome && endereco.toLowerCase().indexOf(String(nome).toLowerCase()) < 0 ? nome + ', ' + endereco : endereco;
    return `<button class="ver-mapa" type="button" id="ver-mapa" data-lat="${temGps ? lat : ''}" data-lng="${temGps ? lng : ''}" data-end="${esc(busca || '')}" data-nome="${esc(nome || '')}">` +
      `<span class="ic" aria-hidden="true">${de === 'nome' && !temGps ? '🔎' : '📍'}</span><span class="tx">` +
      (lugarNome ? `<b class="lugar-nome">${esc(lugarNome)}</b>${endereco ? `<span class="end">${esc(endereco)}</span>` : ''}` : `<b>${esc(texto)}</b>`) + // v24: o nome da localização cadastrada
      `<small>Abrir no mapa${origem ? ` · <i>${esc(origem)}</i>` : ''}</small></span>` +
      `<span class="seta" aria-hidden="true">›</span></button>`;
  }
  function linkDoMapa({ lat, lng, endereco, nome }) {
    const android = /Android/i.test(navigator.userAgent || '');
    const temGps = lat !== '' && lng !== '' && lat != null && lng != null;
    if (android) {
      if (temGps) return `geo:${lat},${lng}?q=${lat},${lng}(${encodeURIComponent(nome || 'Lançamento')})`;
      return 'geo:0,0?q=' + encodeURIComponent(endereco);
    }
    return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(temGps ? `${lat},${lng}` : endereco);
  }
  function abrirMapa(b) {
    const url = linkDoMapa({ lat: b.dataset.lat, lng: b.dataset.lng, endereco: b.dataset.end, nome: b.dataset.nome });
    const a = document.createElement('a');
    a.href = url;
    if (/^https:/.test(url)) { a.target = '_blank'; a.rel = 'noopener'; }
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
  /** Miniaturas das fotos (e o áudio) para a tela de ver. */
  function fotosVerHtml(lista, idLista, rotulos) {
    listasVisor[idLista] = lista.filter(a => a.tipo === 'foto').map(a => ({ chave: a.id, blob: a.blob || null, arquivoId: a.id }));
    return lista.map((a, k) => {
      if (a.tipo === 'audio') return '';
      const r = rotulos && rotulos[k] ? rotulos[k] : '';
      return `<div class="mini" data-ver="${esc(a.id)}" role="button" aria-label="Ver a foto">${a.blob ? `<img src="${urlDe(a.blob)}" alt="foto" loading="lazy" decoding="async">` : '☁️'}<small>${esc(r || (a.blob ? 'ver' : 'no servidor'))}</small></div>`;
    }).join('');
  }
  /** V11: sem o "toque no lápis" (só fica o aviso de quando não dá para mudar). */
  function rodapeVer(podeEditar, texto) {
    return podeEditar || !texto ? '' : `<div class="ver-rodape">${esc(texto)}</div>`;
  }
  /** V11: de onde veio o endereço do lançamento ('nota', 'foto' = GPS de quando tirou a foto, ou ''). */
  function deOndeEndereco(l) {
    if (l.enderecoDe === 'nota') return 'nota';
    if (l.enderecoDe === 'mapa') return 'mapa'; // V12
    const lida = l.origem === 'foto' && /ia|sefaz/.test(l.fonteDados || '');
    if (!l.enderecoDe && lida && l.endereco) return 'nota'; // lançamentos de antes da v11: a nota quase sempre traz o endereço
    return l.origem === 'foto' ? 'foto' : '';
  }
  /** v23: linha com um valor e um pedaço de HTML junto (ex.: o ✨ do aprendido). */
  function linhaVerHtml(rotulo, valor, extraHtml) {
    if (valor == null || valor === '') return '';
    return `<div class="ver-lin"><span>${esc(rotulo)}</span><b>${esc(valor)}${extraHtml || ''}</b></div>`;
  }
  /** v23: o estabelecimento, com o ✨ (aprendido) e o nome que veio na nota embaixo. */
  function linhaEstabVer(l) {
    if (!l.estabelecimento) return '';
    const naNota = l.notaNome && Lugares._normalizar(l.notaNome) !== Lugares._normalizar(l.estabelecimento)
      ? `<span class="na-nota">🧾 Na nota: <b>${esc(l.notaNome)}</b></span>` : '';
    return linhaVerHtml('Estabelecimento', l.estabelecimento, (l.estabAprendido ? ' <span class="ia-mark" title="Aprendido pelas notas">✨</span>' : '') + naNota);
  }
  /** v24: a caixa do lugar no lançamento: loja online, ou o nome da localização cadastrada com a rua embaixo. */
  async function caixaLocalVer(l) {
    let g = null;
    try { if (l.estabelecimento) g = (await Lugares.indice()).find(x => (x.usos || []).some(u => u.tipo === 'lanc' && u.id === l.id)) || null; } catch (e) { g = null; }
    if (l.online === true || (g && g.online)) {
      return '<div class="ver-online"><span class="ic" aria-hidden="true">🌐</span><span><b>Loja online</b>' +
        '<small>Compra pela internet: fica sem endereço e sem ponto no mapa.</small></span></div>';
    }
    const nomeLugar = g && (Lugares.temPonto(l) || l.endereco) ? g.nome : '';
    return mapaHtml(l.lat, l.lng, l.endereco, l.estabelecimento || descricaoLanc(l), deOndeEndereco(l), nomeLugar);
  }
  async function htmlVerLancamento(id) {
    const l = await Banco.obter('lancamentos', id);
    if (!l || l.excluirPendente) return null;
    const arqs = (await Banco.porIndice('arquivos', 'lancamentoId', id)).filter(a => !a.remover);
    const d = new Date(l.dataHora || l.criadoEm || Date.now());
    const dataTxt = d.toLocaleDateString('pt-BR') + ' · ' + hora(d.getTime());
    const banco = [l.banco, l.titular].filter(Boolean).join(' · ');
    let corpo = `<div class="ver-cab"><div><div class="t">${esc(descricaoLanc(l))}</div><div class="s">${esc([l.categoria, l.meioPagamento].filter(Boolean).join(' · '))}</div></div>` +
      `<div class="v">${l.valorTotal != null ? brl(l.valorTotal) : '—'}</div></div>` +
      '<div class="ver-caixa">' + linhaVer('Data e hora', dataTxt) + linhaVerHtml('Categoria', l.categoria, l.catAprendida ? ' <span class="ia-mark" title="Aprendido pelas notas">✨</span>' : '') +
      linhaVer('Pagamento', l.meioPagamento) + linhaVer('Banco / titular', banco) + linhaEstabVer(l) + '</div>' +
      (l.estabAprendido ? `<div class="aprendido-caixa">✨ <b>Reconhecido pela nota.</b> Nas outras notas ${l.notaNome ? 'de <b>' + esc(l.notaNome) + '</b> ' : 'desta pessoa '}você usou <b>${esc(l.estabelecimento)}</b>${l.catAprendida ? ' (' + esc(l.categoria) + ')' : ''}. Se não for, toque no ✏️ e troque.</div>` : '') +
      await caixaLocalVer(l);
    // V12: foto de um comprovante sem o endereço da loja: o mapa usa o GPS de onde a foto foi tirada (pode ser outro lugar)
    if (deOndeEndereco(l) === 'foto' && l.lat != null && !l.online) {
      corpo += '<div class="local-aviso"><span>A foto era de um comprovante sem o endereço da loja: o mapa mostra onde você estava quando tirou a foto. ' +
        'Tirou a foto depois, em outro lugar?</span><button class="botao pequeno" type="button" id="ver-corrigir-local">📍 Corrigir</button></div>';
    }
    const itens = (l.itens || []).filter(i => i.nome || i.valor != null);
    if (itens.length) {
      const soma = itens.reduce((s2, i) => s2 + (Number(i.valor) || 0), 0);
      const notas = Array.isArray(l.notas) && l.notas.length > 1 ? l.notas : []; // v19: itens separados por nota
      let notaAtual = 0;
      corpo += `<div class="ver-secao">${notas.length ? `Itens das ${notas.length} notas` : l.origem === 'foto' ? 'Itens da nota' : 'Itens'}</div><div class="ver-caixa">` +
        itens.map(i => {
          const q = textoQtdItem(i);
          let sep = '';
          if (notas.length && i.nota && i.nota !== notaAtual) {
            notaAtual = i.nota;
            const n = notas.find(x => x.n === i.nota) || {};
            sep = `<div class="nota-sep"><span>🧾 Nota ${i.nota}${n.estabelecimento ? ' · ' + esc(n.estabelecimento) : ''}</span>${n.valor != null ? `<b>${brl(n.valor)}</b>` : ''}</div>`;
          }
          if (ehDesconto(i)) return sep + `<div class="ver-item desc"><div>${esc(i.nome || 'Desconto')}</div><b>${brlDesconto(i.valor)}</b></div>`; // v27
          return sep + `<div class="ver-item"><div>${esc(i.nome || 'Item')}${q ? `<small>${esc(q)}</small>` : ''}${Number(i.desconto) > 0 ? `<small class="com-desc">🏷️ já com o desconto de ${brl(i.desconto)}</small>` : ''}` +
            `${i.auto ? '<small class="auto18">🤖 incluído pelo app</small>' : ''}</div><b>${i.valor != null ? brl(i.valor) : '—'}</b></div>`;
        }).join('') +
        (itens.length > 1 ? `<div class="ver-item total"><div><b>Total</b></div><b>${brl(l.valorTotal != null ? l.valorTotal : Math.round(soma * 100) / 100)}</b></div>` : '') + '</div>';
    }
    if (l.ajusteAuto) corpo += htmlAjuste(l); // v18
    if (l.transcricao) corpo += `<div class="ver-secao">O que você falou</div><div class="ver-caixa"><div class="ver-lin"><span>“${esc(l.transcricao)}”</span></div></div>`;
    const fotos = arqs.filter(a => a.tipo === 'foto');
    const audios = arqs.filter(a => a.tipo === 'audio').sort((x, y) => (x.ordem || 0) - (y.ordem || 0) || (x.criadoEm || 0) - (y.criadoEm || 0)); // v19: vários
    const audio = audios[0];
    const docs = arqs.filter(a => a.tipo === 'documento'); // v18: PDF e XML
    if (l.origem === 'arquivo' && (docs.length || fotos.length)) {
      corpo += `<div class="ver-secao">${docs.length + fotos.length > 1 ? 'Arquivos' : 'Arquivo'}</div><div class="arq-lista ver-arqs">` +
        docs.map(a => htmlArquivo(a, true)).join('') + '</div>';
    } else if (docs.length) {
      corpo += '<div class="ver-secao">Arquivos</div><div class="arq-lista ver-arqs">' + docs.map(a => htmlArquivo(a, true)).join('') + '</div>';
    }
    if (fotos.length || audio) {
      const pa = audios.length > 1 ? 'áudios' : 'áudio';
      if (l.origem !== 'arquivo') corpo += `<div class="ver-secao">${l.origem === 'foto' ? (fotos.length > 1 ? 'Fotos da nota' : 'Foto da nota') : (fotos.length ? 'Fotos e ' + pa : pa.charAt(0).toUpperCase() + pa.slice(1))}</div>`;
      corpo +=
        `<div class="ver-fotos" id="ver-fotos">${fotosVerHtml(fotos, 'ver-fotos')}` +
        audios.map((a, k) => (audios.length > 1 ? `<div class="ver-aud-n">🎤 Áudio ${k + 1}</div>` : '') +
          (a.blob ? `<audio controls src="${urlDe(a.blob)}" class="ver-audio"></audio>` : '<div class="audio">🎤 Áudio guardado no servidor</div>')).join('') + '</div>';
    }
    corpo += rodapeVer(true);
    return { titulo: 'Lançamento', sub: dataTxt, corpo, podeEditar: true, editar: () => editarLancamento(id) };
  }
  /** dados: { tipo: 'lanc' | 'reg' | 'gdesp', id } */
  /** v24: o "retrato" do que está aberto na tela de ver (muda quando a leitura chega ou outro celular altera). */
  async function assinaturaVer(dados) {
    try {
      const loja = dados.tipo === 'lanc' ? 'lancamentos' : dados.tipo === 'reg' ? 'registros' : dados.tipo === 'gdesp' ? 'gruposDespesas' : '';
      if (!loja) return '';
      const o = await Banco.obter(loja, dados.id);
      if (!o) return 'x';
      const c = Object.assign({}, o);
      delete c.sync; delete c.srv; delete c.versaoBase;
      const arqs = dados.tipo === 'gdesp' ? [] : (await Banco.porIndice('arquivos', 'lancamentoId', dados.id)).map(a => a.id + (a.remover ? '-' : '') + (a.blob ? 'b' : '')).sort();
      return JSON.stringify(c) + '|' + arqs.join(',');
    } catch (e) { return ''; }
  }
  /** v24: depois de sincronizar, a tela de ver se atualiza sozinha (ex.: "Aguardando leitura" vira a nota lida), sem sair do lugar. */
  async function atualizarVerAberto() {
    if (telaAtual === 'form') { await atualizarFormAguardando(); return; }
    if (telaAtual !== 'ver' || !Ver.dados || $('dialogo').innerHTML.trim()) return;
    const dados = Ver.dados;
    const assin = await assinaturaVer(dados);
    if (!assin || assin === Ver.assin || telaAtual !== 'ver' || Ver.dados !== dados) return;
    const y = window.scrollY;
    await abrirVer(dados, false);
    if (telaAtual === 'ver') window.scrollTo(0, y);
  }
  /**
   * v24: o formulário aberto de um lançamento "Aguardando leitura": quando a leitura chega, ele mostra a nota lida
   * (se a pessoa ainda não mexeu em nada; se mexeu, só avisa, para não mudar o que ela está digitando).
   */
  async function atualizarFormAguardando() {
    if (telaAtual !== 'form' || Form.modo === 'novo' || !Form.l || !Form.l.id || Form.l.status !== 'aguardando_ia' || $('dialogo').innerHTML.trim()) return;
    const id = Form.l.id;
    const agora = await Banco.obter('lancamentos', id);
    if (!agora || agora.status === 'aguardando_ia' || telaAtual !== 'form' || !Form.l || Form.l.id !== id) return;
    if (Form.alterado || (Form.fotosNovas || []).length) { // v27: a pessoa já mexeu: nada muda sozinho na tela; ao salvar, junta
      if (Form.leituraChegou) return;
      Form.leituraChegou = true;
      $('form-ia').innerHTML = ('<div class="caixa-ia leitura-chegou">✅ <b>A leitura chegou.</b> O que você já mudou continua valendo; o resto vem dela.' +
        '<div class="linha-botoes"><button class="botao pequeno" type="button" id="f-juntar">Mostrar aqui</button></div></div>');
      $('f-juntar').onclick = () => mostrarLeituraNoForm();
      return;
    }
    Rascunho.apagar(); // a pessoa não mexeu: não fica rascunho
    if (agora.status === 'confirmado') { // como quando abre de novo
      await abrirVer({ tipo: 'lanc', id }, false);
      quandoHistoricoPronto(() => { try { if (telaAtual === 'ver' && history.state && history.state.tela === 'form') history.replaceState(estadoTela(), ''); } catch (e) { /* segue */ } });
      toast('A nota foi lida.', 3000);
      return;
    }
    const y = window.scrollY;
    await editarLancamento(id, false);
    if (telaAtual === 'form') window.scrollTo(0, y);
    toast('A nota foi lida: confira.', 3000);
  }
  /** v27: "Mostrar aqui": o formulário passa a mostrar a leitura, com o que a pessoa já tinha mudado por cima. */
  async function mostrarLeituraNoForm() {
    const fotosNovas = Form.fotosNovas;
    const removerIds = Form.removerIds;
    const totalPessoa = Form.totalDe === 'pessoa' && !Form.totalAuto;
    const local = { localEscolhido: Form.localEscolhido, lugarManual: Form.lugarManual, lugarId: Form.lugarId, busca: Form.busca, achado: Form.achado };
    const junto = await juntarForm();
    if (!junto) return;
    const salvo = await Banco.obter('lancamentos', junto.id);
    const y = window.scrollY;
    Form.modo = (salvo.status === 'revisar' || salvo.status === 'erro_ia') ? 'revisar' : 'editar';
    // 1º, o que os campos mostrariam só com a leitura (para saber depois o que é da pessoa); 2º, com as mudanças dela
    Form.l = JSON.parse(JSON.stringify(salvo));
    await preencherForm();
    const mostrado = Form.mostrado;
    Form.l = junto;
    Form.fotosNovas = fotosNovas;
    Form.removerIds = removerIds;
    await preencherForm();
    if (totalPessoa) { Form.totalAuto = false; Form.totalDe = 'pessoa'; atualizarSoma(false); }
    Object.assign(Form, local);
    renderLocalForm();
    Form.mostrado = mostrado;
    Form.alterado = true;
    window.scrollTo(0, y);
    Rascunho.mudou();
  }
  async function abrirVer(dados, empilhar = true) {
    let r = null;
    liberarUrls(); // V11: antes era chamado depois de montar a tela e as miniaturas apareciam quebradas
    try {
      if (dados.tipo === 'lanc') r = await htmlVerLancamento(dados.id);
      else if (dados.tipo === 'reg') r = await Veiculos.htmlVer(dados.id);
      else if (dados.tipo === 'gdesp') r = await Grupos.htmlVer(dados.id);
      else if (dados.tipo === 'fotosVeiculo') r = await Veiculos.htmlFotosVeiculo(dados.id); // v17
    } catch (e) { r = null; }
    if (!r) {
      // não existe mais (excluído no formulário ou em outro celular): volta mais uma tela
      if (!empilhar) quandoHistoricoPronto(() => { if (history.state && history.state.tela) history.back(); else exibirInicio(); });
      return false;
    }
    Ver.dados = dados;
    Ver.assin = await assinaturaVer(dados); // v24: para redesenhar sozinha quando o que está aberto mudar
    Ver.editar = r.editar;
    $('ver-titulo').textContent = r.titulo;
    $('ver-sub').textContent = r.sub || '';
    $('ver-editar').classList.toggle('oculto', !r.podeEditar);
    $('ver-corpo').innerHTML = r.corpo;
    // v26: "🕘 Histórico deste lançamento" (vem do servidor; sem internet, não aparece)
    if (dados.tipo === 'lanc' || dados.tipo === 'reg') {
      $('ver-corpo').insertAdjacentHTML('beforeend', '<div class="ver-hist" id="ver-hist"></div>');
      Historico.secaoVer(dados.id, $('ver-hist'));
    }
    mostrarTela('ver', { empilhar, dados });
    return true;
  }
  /** V12: "📍 Corrigir": a pessoa marca no mapa onde a compra foi feita (o app também aprende o lugar). */
  async function corrigirLocalLanc() {
    const id = Ver.dados && Ver.dados.id;
    const l = id ? await Banco.obter('lancamentos', id) : null;
    if (!l) return;
    const p = await Lugares.escolherNoMapa({ titulo: 'Onde foi a compra?', sub: l.estabelecimento || descricaoLanc(l), lat: l.lat, lng: l.lng });
    if (!p) return;
    const atual = await Banco.obter('lancamentos', id);
    if (!atual) return;
    Object.assign(atual, { lat: p.lat, lng: p.lng, precisao: null, endereco: p.endereco || atual.endereco || '', enderecoDe: 'mapa',
      enderecoMapa: p.endereco || '', alteradoEm: Date.now(), sync: 'pendente' });
    await Banco.gravar('lancamentos', atual);
    if (atual.estabelecimento) await Lugares.marcarPontoDoNome(atual.estabelecimento, Lugares.catDeLanc(atual), p);
    toastSalvo('Lugar corrigido');
    await abrirVer(Ver.dados, false);
    agendarSync(800);
  }
  // ------------------------------------------------------------------
  //  V13: segurar o dedo num lançamento (meio segundo) abre o menu ✏️ Editar / 🗑️ Excluir.
  //  O cartão fica em destaque por cima do fundo escuro e o menu aparece colado nele.
  //  Tocar normal continua abrindo para ver.
  // ------------------------------------------------------------------
  let segurouEm = 0;
  function aoSegurar(el, seletor, fn) {
    if (!el) return;
    let relogio = null; let x0 = 0; let y0 = 0;
    const parar = () => { if (relogio) clearTimeout(relogio); relogio = null; };
    el.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return;
      const c = e.target.closest(seletor);
      if (!c || !el.contains(c) || e.target.closest('[data-aviso]')) return;
      x0 = e.clientX; y0 = e.clientY;
      parar();
      relogio = setTimeout(() => {
        relogio = null;
        segurouEm = Date.now();
        try { if (navigator.vibrate) navigator.vibrate(25); } catch (er) { /* sem vibração */ }
        fn(c);
      }, 500);
    });
    el.addEventListener('pointermove', (e) => { if (relogio && Math.hypot(e.clientX - x0, e.clientY - y0) > 10) parar(); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(n => el.addEventListener(n, parar));
    window.addEventListener('scroll', parar, { passive: true });
    el.addEventListener('contextmenu', (e) => { if (e.target.closest(seletor)) e.preventDefault(); });
    // o dedo que acabou de segurar não abre o lançamento ao soltar
    el.addEventListener('click', (e) => { if (Date.now() - segurouEm < 800) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  }
  /** opcoes: [{ ic, texto, perigo, desligado, acao }]; nota: texto pequeno embaixo (HTML). */
  function menuSegurar(cartao, opcoes, nota) {
    const limpar = () => cartao.classList.remove('seg-alto');
    cartao.classList.add('seg-alto');
    abrirDialogo('<div class="fundo-dialogo seg-fundo"><div class="seg-menu" role="menu">' +
      opcoes.map((o, i) => `<button type="button" role="menuitem" data-i="${i}" class="${o.perigo ? 'perigo' : ''}${o.desligado ? ' desligado' : ''}"` +
        `${o.desligado ? ' aria-disabled="true"' : ''}><span class="ic" aria-hidden="true">${o.ic}</span>${esc(o.texto)}</button>`).join('') +
      (nota ? `<div class="seg-nota">${nota}</div>` : '') + '</div></div>', limpar, { fora: true });
    const m = $('dialogo').querySelector('.seg-menu');
    const r = cartao.getBoundingClientRect();
    const alto = m.offsetHeight;
    const embaixo = r.bottom + 10 + alto < window.innerHeight - 10;
    m.style.top = Math.max(10, embaixo ? r.bottom + 10 : r.top - 10 - alto) + 'px';
    m.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-i]');
      if (!b) return;
      const o = opcoes[Number(b.dataset.i)];
      if (o.desligado) return;
      fecharDialogo();
      limpar();
      o.acao();
    });
  }
  /** Depois de excluir pelo menu: desenha de novo a tela que está aberta. */
  function redesenharDepoisDeExcluir() {
    if (telaAtual === 'lancamentos' || telaAtual === 'inicio') renderInicio();
    if (Veiculos.ehTela(telaAtual)) Veiculos.aoSincronizar();
    if (Grupos.ehTela(telaAtual)) Grupos.aoSincronizar();
  }
  async function segurarItem(cartao) {
    let info = null;
    if (cartao.dataset.registro) info = await Veiculos.paraSegurar(cartao.dataset.registro);
    else if (cartao.dataset.gdesp || cartao.dataset.despesa) info = await Grupos.paraSegurar(cartao.dataset.gdesp || cartao.dataset.despesa);
    else if (cartao.dataset.id) {
      const l = await Banco.obter('lancamentos', cartao.dataset.id);
      if (l) {
        const id = l.id;
        info = { pode: true, ver: () => abrirLancamento(id), editar: () => editarLancamento(id),
          pergunta: `Excluir o lançamento “${descricaoLanc(l)}”${l.valorTotal != null ? ' (' + brl(l.valorTotal) + ')' : ''}?`,
          excluir: () => excluirLancamentoId(id) };
      }
    }
    if (!info) return;
    const excluir = async () => {
      if (!(await confirmar(info.pergunta, 'Excluir', 'Cancelar', { perigo: true }))) return;
      await info.excluir();
      redesenharDepoisDeExcluir();
    };
    if (info.pode) {
      menuSegurar(cartao, [{ ic: '✏️', texto: 'Editar', acao: info.editar }, { ic: '🗑️', texto: 'Excluir', perigo: true, acao: excluir }]);
    } else {
      menuSegurar(cartao, [{ ic: '👁️', texto: 'Ver', acao: info.ver }, { ic: '✏️', texto: 'Editar', desligado: true }, { ic: '🗑️', texto: 'Excluir', desligado: true }],
        info.nota || 'Só quem lançou (ou o dono do veículo) pode alterar ou excluir.');
    }
  }
  aoSegurar($('lista'), '.cartao[data-id], [data-registro], [data-gdesp]', segurarItem);
  aoSegurar($('cal'), '.cartao[data-id], [data-registro], [data-gdesp]', segurarItem); // v21: no calendário também
  aoSegurar($('vx-lista'), '[data-registro]', segurarItem);
  aoSegurar($('vl-lista'), '[data-registro]', segurarItem);
  aoSegurar($('gx-corpo'), '[data-despesa]', segurarItem);

  $('ver-voltar').onclick = () => voltar();
  $('ver-editar').onclick = () => { if (Ver.editar) Ver.editar(); };
  $('ver-corpo').addEventListener('click', (e) => {
    const m = e.target.closest('#ver-mapa');
    if (m) { abrirMapa(m); return; }
    if (e.target.closest('#ver-corrigir-local')) { corrigirLocalLanc(); return; } // V12
    if (e.target.closest('#ver-marcar-local')) { Veiculos.marcarLocalDoRegistro(Ver.dados && Ver.dados.id); return; } // V12
    if (e.target.closest('#ver-foi-pago')) { Grupos.foiPago(Ver.dados && Ver.dados.id); return; } // V13
    const cOk = e.target.closest('[data-conf-ok]'); // v21: confirmar o aviso da conferência da bomba
    if (cOk) { Veiculos.confirmarConferencia(Ver.dados && Ver.dados.id, cOk.dataset.confOk); return; }
    const cDes = e.target.closest('[data-conf-desfazer]');
    if (cDes) { Veiculos.desfazerConferencia(Ver.dados && Ver.dados.id, cDes.dataset.confDesfazer); return; }
    const f = e.target.closest('[data-ver]');
    if (f) { const lista = f.closest('[id]'); abrirVisor(lista ? lista.id : 'ver-fotos', f.dataset.ver); }
  });

  // ------------------------------------------------------------------
  //  V10: aviso do pedido do 🐞 resolvido (festa) ou descartado (triste)
  //  Uma vez cada, ao abrir o app (depois do "O que há de novo"), um depois do outro.
  // ------------------------------------------------------------------
  function chaveAvisoPedido(p) { return p.id + ':' + p.situacao + ':' + p.situacaoEm; }
  function dataCurta(ms) { const d = new Date(ms); return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0'); }
  function confeteHtml() {
    let semente = 7;
    const rnd = () => { semente = (semente * 9301 + 49297) % 233280; return semente / 233280; };
    const cores = ['#2f6fb0', '#e0a400', '#2a9d8f', '#d9822b', '#7a5cc7', '#c0392b', '#3fb37f'];
    let h = '';
    for (let i = 0; i < 70; i++) {
      const x1 = Math.round((rnd() - 0.5) * 120);
      h += `<i style="--c:${cores[i % cores.length]};--x1:${x1}vw;--y1:${Math.round(-30 - rnd() * 45)}vh;--x2:${Math.round(x1 * 1.15 + (rnd() - 0.5) * 20)}vw;` +
        `--r:${Math.round(rnd() * 720 - 360)}deg;--t:${(1.6 + rnd() * 1.2).toFixed(2)}s;--d:${(0.35 + rnd() * 0.35).toFixed(2)}s"></i>`;
    }
    return `<div class="confete" aria-hidden="true">${h}</div>`;
  }
  function avisoPedidoHtml(p) {
    const feliz = p.situacao === 'Resolvido';
    const cab = `<div class="ap-pedido"><small>Pedido nº ${p.numero}${p.criadoEm ? ' · ' + dataCurta(p.criadoEm) : ''}${p.nomeTela ? ' · tela ' + esc(p.nomeTela) : ''}</small>` +
      (p.texto ? `<span class="ap-texto">“${esc(p.texto)}”</span>` : '') + '</div>'; // V11: o texto inteiro (rola se for grande)
    if (feliz) {
      return '<div class="fundo-dialogo"><div class="dialogo aviso-pedido feliz" role="dialog" aria-label="Pedido resolvido">' +
        '<svg class="ap-icone" viewBox="0 0 52 52" aria-hidden="true"><circle class="c" cx="26" cy="26" r="24"/><path class="v" d="M15 27 l7 7 l15 -16"/></svg>' +
        '<h2>Pedido resolvido! 🎉</h2><p class="ap-sub">Aquele pedido que você mandou pelo 🐞 já está no app.</p>' + cab +
        (p.resposta ? `<div class="ap-msg"><small>💬 Mensagem do organizador</small>${esc(p.resposta)}</div>` : '') +
        '<div class="botoes"><button class="botao primario" type="button" id="ap-ok">Oba! 🎉</button></div></div>' + confeteHtml() + '</div>';
    }
    return '<div class="fundo-dialogo triste-fundo"><div class="dialogo aviso-pedido triste" role="dialog" aria-label="Pedido não vai ser feito">' +
      '<div class="ap-chuva" aria-hidden="true"><span class="nuvem">☁️</span>' +
      [18, 34, 50, 66, 42, 58].map((x, k) => `<i style="--x:${x}%;--d:${(k * 0.17).toFixed(2)}s"></i>`).join('') + '<span class="cara">😔</span></div>' +
      '<h2>Esse pedido não vai ser feito</h2><p class="ap-sub">O organizador analisou o seu pedido, mas ele não vai entrar no app.</p>' + cab +
      (p.resposta ? `<div class="ap-msg triste"><small>💬 Motivo</small>${esc(p.resposta)}</div>` : '') +
      '<div class="botoes"><button class="botao primario" type="button" id="ap-ok">Entendi</button></div></div></div>';
  }
  /**
   * VX2: mais de um pedido respondido: em vez de uma janela atrás da outra, os papeizinhos ficam lado a lado (a pessoa passa com o dedo),
   * cada um recebe o seu carimbo quando chega ao meio da tela, e um botão só fecha todos.
   */
  function avisosPedidosHtml(l, total) {
    const n = l.length, ruins = l.filter(p => p.situacao !== 'Resolvido').length, bons = n - ruins;
    const titulo = !ruins ? `${n} pedidos resolvidos! 🎉` : !bons ? `${n} pedidos não vão ser feitos` : `${n} pedidos respondidos`;
    const sub = !ruins ? 'O que você pediu já está no app.' : !bons ? 'O organizador analisou, mas eles não vão entrar no app.'
      : `${plural(bons, '1 já está', '# já estão')} no app e ${plural(ruins, '1 não vai ser feito', '# não vão ser feitos')}.`;
    const papel = (p, i) => {
      const ok = p.situacao === 'Resolvido';
      return `<div class="pp-caixa"><article class="pp-papel${ok ? '' : ' nao'}" aria-label="Pedido ${i + 1} de ${n}">` +
        `<div class="pp-cab"><b>Pedido nº ${p.numero}</b><span>${i + 1} de ${n}</span></div>` +
        `<small class="pp-onde">${[p.criadoEm ? dataCurta(p.criadoEm) : '', p.nomeTela ? (/^tela\b/i.test(p.nomeTela) ? '' : 'tela ') + esc(p.nomeTela) : ''].filter(Boolean).join(' · ') || '&nbsp;'}</small>` +
        `<div class="pp-corpo">${p.texto ? `<p>“${esc(p.texto)}”</p>` : '<p class="pp-sem">(pedido sem texto)</p>'}` +
        (p.resposta ? `<div class="ap-msg${ok ? '' : ' triste'}"><small>💬 ${ok ? 'Mensagem do organizador' : 'Motivo'}</small>${esc(p.resposta)}</div>` : '') + '</div>' +
        `<div class="pp-carimbo">${ok ? '✓ Resolvido' : 'Não vai ser feito'}</div></article></div>`;
    };
    const fim = bons ? '<div class="pp-caixa"><article class="pp-papel fim"><span class="pp-taca" aria-hidden="true">🏆</span><b>É isso!</b>' +
      `<p>Com ${bons === 1 ? 'este' : 'estes'}, já são <strong>${total}</strong> pedidos seus resolvidos.<br>Obrigado por ajudar a melhorar o app!</p></article></div>` : '';
    const marcas = n <= 12 ? `<div class="pp-pontos" aria-hidden="true">${'<i></i>'.repeat(n)}${fim ? '<i class="taca">🏆</i>' : ''}</div>` : '<div class="pp-barra" aria-hidden="true"><i></i></div>';
    return `<div class="fundo-dialogo pp-fundo${bons ? '' : ' triste-fundo'}"><div class="pp" role="dialog" aria-label="${esc(titulo)}">` +
      `<div class="pp-topo"><h2>${titulo}</h2><p>${sub}<br><span class="pp-dica">Passe para o lado para ver cada um</span></p></div>` +
      `<div class="pp-meio"><button class="pp-seta esq" type="button" data-pp="-1" aria-label="Anterior">‹</button><div class="pp-trilho balanca" id="pp-trilho" tabindex="0">${l.map(papel).join('')}${fim}</div>` +
      `<button class="pp-seta dir" type="button" data-pp="1" aria-label="Próximo">›</button></div>${marcas}` +
      `<button class="botao pp-oba${ruins ? ' neutro' : ''}" type="button" id="ap-ok"><b>${ruins ? 'Entendi' : `Oba ×${n}! 🎉`}</b><small>Fechar os ${n}</small></button></div>` + (bons ? confeteHtml() : '') + '</div>';
  }
  /** Quem está no meio fica em destaque e leva o carimbo. aoVer(i) = o pedido i apareceu. */
  function prepararPapeis(aoVer) {
    const t = $('pp-trilho');
    const caixas = Array.from(t.children), marcas = Array.from(document.querySelectorAll('.pp-pontos i')), barra = document.querySelector('.pp-barra i');
    let atual = -1, pedido = 0;
    const olhar = () => {
      pedido = 0;
      const meio = t.scrollLeft + t.clientWidth / 2;
      let i = 0, menor = Infinity;
      caixas.forEach((c, k) => { const d = Math.abs(c.offsetLeft - t.offsetLeft + c.offsetWidth / 2 - meio); if (d < menor) { menor = d; i = k; } });
      if (i === atual) return;
      atual = i;
      caixas.forEach((c, k) => c.classList.toggle('aqui', k === i));
      caixas[i].classList.add('carimbado');
      marcas.forEach((m, k) => { m.classList.toggle('aqui', k === i); if (k === i) m.classList.add('visto'); });
      if (barra) barra.style.width = Math.round((i + 1) / caixas.length * 100) + '%';
      document.querySelectorAll('[data-pp]').forEach(b => { b.disabled = b.dataset.pp === '1' ? i === caixas.length - 1 : i === 0; });
      aoVer(i);
    };
    document.querySelectorAll('.pp-corpo').forEach((c) => { // texto grande: rola dentro do papel, e a última linha some aos poucos enquanto houver mais
      const ver = () => c.classList.toggle('rola', c.scrollHeight - c.scrollTop - c.clientHeight > 6);
      c.addEventListener('scroll', ver, { passive: true });
      ver();
    });
    const parar = () => t.classList.remove('balanca');
    ['touchstart', 'pointerdown', 'wheel', 'keydown'].forEach(e => t.addEventListener(e, parar, { passive: true, once: true }));
    t.addEventListener('scroll', () => { if (!pedido) pedido = requestAnimationFrame(olhar); }, { passive: true });
    document.querySelectorAll('[data-pp]').forEach((b) => {
      b.onclick = () => { parar(); const c = caixas[atual + Number(b.dataset.pp)]; if (c) t.scrollTo({ left: c.offsetLeft - t.offsetLeft - (t.clientWidth - c.offsetWidth) / 2, behavior: 'smooth' }); };
    });
    olhar();
  }
  let avisandoPedidos = false;
  let avisarDeNovo = false;
  async function mostrarAvisosPedidos() {
    if (avisandoPedidos) { avisarDeNovo = true; return; }
    avisandoPedidos = true;
    avisarDeNovo = false;
    try {
      // espera o "O que há de novo" (ou outra janela) fechar
      for (let k = 0; k < 600 && ($('dialogo').firstElementChild || !naPrincipal()); k++) await new Promise(ok => setTimeout(ok, 500));
      if ($('dialogo').firstElementChild || !naPrincipal()) return;
      const lista = ((await Banco.lerConfig('pedidosRespondidos', [])) || []).slice().sort((a, b) => a.situacaoEm - b.situacaoEm);
      const vistos = new Set((await Banco.lerConfig('avisosPedidosVistos', [])) || []);
      const anotar = async (ps) => {
        ps.forEach(p => vistos.add(chaveAvisoPedido(p)));
        await Banco.gravarConfig('avisosPedidosVistos', Array.from(vistos).slice(-200));
        await anotarNaConta(ps.map(chaveVistoPedido));
      };
      const novos = lista.filter(p => !p.visto && !vistos.has(chaveAvisoPedido(p)));
      if (novos.length > 1) { // VX2: todos numa tela só. Fechou (pelo botão ou pelo "voltar"): estão todos vistos; o app fechou no meio: só os que apareceram
        novos.sort((a, b) => (a.situacao !== 'Resolvido') - (b.situacao !== 'Resolvido') || a.numero - b.numero);
        await new Promise((ok) => {
          const fim = () => anotar(novos).then(ok, ok);
          abrirDialogo(avisosPedidosHtml(novos, lista.filter(p => p.situacao === 'Resolvido').length), fim);
          prepararPapeis((i) => { if (novos[i]) anotar([novos[i]]); });
          $('ap-ok').onclick = () => { fecharDialogo(); fim(); };
        });
        await new Promise(ok => quandoHistoricoPronto(() => setTimeout(ok, 250)));
        novos.length = 0;
      }
      for (const p of novos) {
        await anotar([p]);
        await new Promise((ok) => {
          abrirDialogo(avisoPedidoHtml(p), () => ok());
          $('ap-ok').onclick = () => { fecharDialogo(); ok(); };
        });
        await new Promise(ok => quandoHistoricoPronto(() => setTimeout(ok, 250)));
      }
    } finally {
      avisandoPedidos = false;
    }
    if (avisarDeNovo) mostrarAvisosPedidos(); // chegou a lista nova (sincronização) enquanto mostrava
  }
  // VX2: o que a pessoa já viu (o "Oba!" dos pedidos resolvidos e o "Já enviei" dos códigos de senha) vai para a conta dela, no servidor: não aparece de
  // novo em outro celular, nem depois de sair e entrar. Sem internet, espera na fila e vai com a próxima sincronização.
  async function anotarNaConta(itens) {
    if (!Base.novo() || !itens.length) return;
    const fila = (await Banco.lerConfig('vistosPorEnviar', [])) || [], novos = itens.filter(x => !fila.includes(x));
    if (!novos.length) return;
    await Banco.gravarConfig('vistosPorEnviar', fila.concat(novos).slice(-400));
    agendarSync(600);
  }
  const chaveVistoPedido = (p) => `pedido:${p.id}:${p.situacaoEm}`;
  /** O que foi visto neste celular antes da VX2 (ficava só aqui) sobe para a conta, uma vez. */
  async function levarVistosParaConta() {
    if (!Base.novo() || await Banco.lerConfig('vistosNaConta', false)) return;
    const vistos = (await Banco.lerConfig('avisosPedidosVistos', [])) || [];
    await anotarNaConta(((await Banco.lerConfig('pedidosRespondidos', [])) || []).filter(p => !p.visto && vistos.includes(chaveAvisoPedido(p))).map(chaveVistoPedido));
    await Banco.gravarConfig('vistosNaConta', true);
  }
  /** A sincronização trouxe a lista de pedidos respondidos (servidor v10). VX2: "visto" diz se a pessoa já viu a resposta, em qualquer celular. */
  async function receberPedidosRespondidos(lista) {
    if (!Array.isArray(lista)) return;
    const vistos = (await Banco.lerConfig('avisosPedidosVistos', null));
    // a primeira vez (app recém-instalado ou atualizado): os que já estavam respondidos antes desta versão também avisam
    if (vistos === null) await Banco.gravarConfig('avisosPedidosVistos', []);
    else await anotarNaConta(lista.filter(p => p.visto === false && vistos.includes(chaveAvisoPedido(p))).map(chaveVistoPedido)); // vistos aqui antes da VX2
    await Banco.gravarConfig('pedidosRespondidos', lista.slice(-100));
    if (avisarPedidosNestaAbertura) { avisarPedidosNestaAbertura = false; mostrarAvisosPedidos(); }
  }
  let avisarPedidosNestaAbertura = true; // só ao abrir o app (a 1ª sincronização); os que chegarem depois esperam a próxima abertura

  // ------------------------------------------------------------------
  //  Funções do app usadas pelas telas dos veículos (veiculos.js)
  // ------------------------------------------------------------------
  window.App = {
    esc, brl, plural, toast, confirmar, escolher, abrirDialogo, fecharDialogo, menuMais, listas, preencherSelect,
    obterLocalizacao, mensagemErroGeral, miniatura, listasVisor, toqueNaMiniatura, baixarArquivo, erroAoBaixar,
    tirarFotos, adicionarFotos, usaCameraDoCelular, fmtDuracao, urlDe, agendarSync, mostrarTela, voltar, exibirInicio, quandoHistoricoPronto,
    chaveDia, ehDinheiro, normalizarEmail, dialogoCampos, mostrarDica, abrirCamada, fecharCamada,
    // V10
    lancar, exibirLancamentos, abrirVer, mapaHtml, linhaVer, rodapeVer, fotosVerHtml, textoQtdItem, receberPedidosRespondidos, mostrarAvisosPedidos, receberVersoes, semGpsHtml, ligarSemGps,
    telaAtual: () => telaAtual,
    folhaFiltro, limitesFiltro, filtroAtivo, botaoFiltrarHtml, avisoFiltroHtml, // V16
    dadosTela: () => dadosTela,
    erroAoGravar, avisar, quando, enviarAntes, // v17
    tipoDoArquivo, reduzirFoto, htmlArquivo, avisoArquivoProibido, abrirArquivoGuardado, abrirListaRevisar, depoisDeRevisar, abrirLancamento, __addItem: addItem, // v18 (os dois últimos: testes)
    // v17: o lugar do aviso "Recuperado do jeito que estava" (rascunho.js)
    estaInstalado: () => estaInstalado(),
    excluirLancamentoId, descricaoLanc, // v27 (o Histórico)
    entrarComPasse, entrarComSenha, renderInicio // v28
  };
  $('mud-voltar').onclick = () => voltar();

  // V9: com uma janela aberta (diálogo, menu, foto, câmera ou recorte), a tela de trás não rola
  TravaFundo.vigiar(() => !!$('dialogo').firstElementChild ||
    ['visor', 'camera', 'recorte', 'mapa-lugar'].some((id) => { const el = $(id); return !!el && !el.classList.contains('oculto'); }),
  [$('dialogo'), $('visor'), $('camera'), $('recorte'), $('mapa-lugar')]);

  async function iniciar() {
    try {
      await Banco.abrir();
    } catch (e) {
      if (Instalar.soNoChrome && Instalar.soNoChrome()) { // VX1: outro navegador, que nem deixa guardar nada no celular: o caminho é o mesmo, pelo Chrome
        podeSerSoChrome = true;
        $('bv-codigo').value = (new URLSearchParams(location.search).get('codigo') || '').trim();
        renderAvisoChromeBoasVindas();
        mostrarTela('boas-vindas', { empilhar: false });
        return;
      }
      Versoes.abriu();
      document.body.innerHTML = `<p style="padding:24px">Não foi possível abrir o armazenamento do app: ${esc(e.message)}</p>`;
      return;
    }
    try { await guardarCodigoDoLink(); } catch (e) { /* segue */ }
    try { await limparArquivosAntigos(); } catch (e) { /* não impede o uso */ }
    $('ini-versao').textContent = NOME_DA_VERSAO;
    if (Base.teste) {
      document.title = Base.icone;
      $('bv-teste').innerHTML = `🧪 Este é o <b>app de teste (${esc(Base.teste)})</b>. Já tem conta? Toque em <b>Já tenho conta</b>.`;
      $('bv-teste').classList.remove('oculto');
    }
    try { VISTA.v = (await Banco.lerConfig('vistaExtrato', 'lista')) === 'cal' ? 'cal' : 'lista'; } catch (e) { /* lista */ }
    Melhorias.colocarIcones(); // ícone discreto do pedido de correção ou melhoria (V6)
    prefCameraSistema = !!(await Banco.lerConfig('cameraSistema', false));
    const perfil = await Perfil.obter();
    try { await Mudanca.lembrar(); if (await Mudanca.aoAbrir(perfil)) { agendarSync(800); return; } } catch (e) { console.error('mudança', e); } // v28
    if (!perfil || !perfil.token) { iniciarBoasVindas(motivoEntrada(perfil)); return; }
    await exibirInicio();
    try { await levarVistosParaConta(); } catch (e) { /* tenta na próxima vez */ } // VX2
    agendarSync(800);
    buscarPedidos(true);
    if (Base.antiga) { if (!Mudanca.travado()) talvezPedirEmail(); await Banco.gravarConfig('versaoVista', VERSAO_DO_APP); return; } // v28: o app antigo só avisa da mudança
    await Permissoes.primeiraVez({ nome: perfil.nome }); // VX2: quem já usava o app e ainda não permitiu tudo (só uma vez em cada celular)
    // "O que há de novo" abre sozinho uma vez depois de cada atualização (VX2: e não quando o app volta para uma versão anterior)
    const vista = await Banco.lerConfig('versaoVista', null);
    if (vista !== VERSAO_DO_APP && (!vista || !(Number(vista) > Number(VERSAO_DO_APP)))) {
      await Banco.gravarConfig('versaoVista', VERSAO_DO_APP);
      setTimeout(abrirNovidades, 700);
    }
    // V10: pedidos do 🐞 respondidos. VX2: primeiro pergunta ao servidor (o que já foi visto em outro celular não aparece); sem internet, vale o que está guardado aqui
    setTimeout(async () => {
      for (let k = 0; k < 16 && avisarPedidosNestaAbertura && navigator.onLine && Sync.estaRodando(); k++) await new Promise(ok => setTimeout(ok, 500));
      if (avisarPedidosNestaAbertura) mostrarAvisosPedidos();
    }, 1800);
    talvezPedirEmail(); // conta sem e-mail: pergunta toda vez que o app abre
  }

  iniciar();
})();
