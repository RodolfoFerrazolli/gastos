// =====================================================================
//  A MUDANÇA PARA O APP NOVO (v28)
//  O app novo fica em outro endereço, com o mesmo ícone, as mesmas contas e o mesmo servidor.
//  NO APP ANTIGO (Base.antiga): o aviso na tela inicial (um cartão; "Depois" vira uma faixa fina até o dia seguinte) e a tela "Passar para
//  o app novo", que guarda tudo no servidor, abre o app novo já com a conta da pessoa (o "passe") e diz como instalar. Quem já abriu o app
//  novo instalado, ou depois da data, não usa mais o antigo: ele manda o que faltava e ensina a apagar o ícone.
//  Quem é avisado, até quando e onde fica o app novo: tudo vem do servidor (Administrador > Mudança para o app novo).
//  NO APP NOVO: entra com o passe, mostra o que falta (instalar) e, na primeira vez que abre instalado, lembra de apagar o ícone antigo.
// =====================================================================
const Mudanca = (() => {
  const $ = (id) => document.getElementById(id);
  const app = () => window.App;
  const esc = (t) => app().esc(t);
  const DIA = 86400000, DATA = { timeZone: 'America/Sao_Paulo' };
  // as escolhas que ficam só no celular e vão junto para o app novo (a lente da câmera não vai: para o Chrome, cada endereço tem as suas)
  const AJUSTES = ['cameraSistema', 'mostrarGrupos', 'vistaExtrato', 'ordemPneus', 'ordemDesempenho', 'radarFiltros', 'dicaLentesVista'];
  const iphone = () => /iPhone|iPad|iPod/i.test(navigator.userAgent) || (/Macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  const celular = () => iphone() || /Android/i.test(navigator.userAgent);

  // ------------------------------------------------------------------
  //  NO APP ANTIGO
  // ------------------------------------------------------------------
  let M = null;            // { link, ate, mudou, desvio } ou null (esta pessoa ainda não foi avisada)
  let depois = '';         // o dia em que a pessoa tocou em "Depois"
  let liberado = false;    // abriu para terminar o que ficou pela metade (só até fechar o app)
  const agora = () => Date.now() + ((M && M.desvio) || 0);
  const hoje = () => new Date(agora()).toLocaleDateString('pt-BR', DATA);
  const dataLimite = () => new Date(M.ate).toLocaleDateString('pt-BR', DATA);
  const ultimoDia = () => new Date(M.ate - 1).toLocaleDateString('pt-BR', Object.assign({ day: '2-digit', month: '2-digit' }, DATA));
  /** Os dias que ainda dá para usar o app antigo, contando hoje. */
  const faltam = () => Math.max(0, Math.ceil((M.ate - agora()) / DIA));
  /** '' = nada a dizer; 'avisar'; 'mudou' = já está no app novo; 'acabou' = passou da data. */
  function situacao() { return !Base.antiga || !M ? '' : M.mudou ? 'mudou' : agora() >= M.ate ? 'acabou' : 'avisar'; }
  const parou = () => ['mudou', 'acabou'].includes(situacao()), travado = () => !liberado && parou();
  const dialogo = () => !!document.getElementById('dialogo').firstElementChild;

  async function lembrar() {
    if (!Base.antiga) return;
    M = await Banco.lerConfig('mudanca', null);
    depois = await Banco.lerConfig('mudancaDepois', '');
  }
  /** Veio do servidor (na sincronização ou ao entrar na conta). undefined = este servidor não fala disso; null = ninguém avisou esta pessoa. */
  async function receber(m) {
    if (!Base.antiga || m === undefined) return;
    const novo = m && m.link ? { link: String(m.link), ate: Number(m.ate), mudou: Number(m.mudou) || 0, desvio: Number(m.agora) ? m.agora - Date.now() : 0 } : null;
    const antes = M, igual = (a, b) => (!a && !b) || (!!a && !!b && a.link === b.link && a.ate === b.ate && a.mudou === b.mudou);
    if (igual(antes, novo) && (!novo || Math.abs(antes.desvio - novo.desvio) < 60000)) return;
    M = novo;
    await Banco.gravarConfig('mudanca', M);
    if (igual(antes, novo)) return;
    if (novo && novo.mudou && !(antes && antes.mudou)) liberado = false;
    const t = app().telaAtual();
    if (t === 'antigo' || (t === 'mudanca' && novo && novo.mudou)) app().exibirInicio();
    else if (['inicio', 'lancamentos'].includes(t) && !dialogo()) { if (travado()) app().exibirInicio(); else app().renderInicio(); } // (no meio de um lançamento, espera a pessoa terminar)
  }

  /** O aviso da tela inicial. */
  function htmlInicio() {
    if (parou()) return '<div class="faixa-mud"><i class="ponto" aria-hidden="true"></i><span>Este é o app antigo. Termine só o que ficou pela metade.</span><button class="botao pequeno" type="button" data-mud="pronto">Pronto</button></div>';
    if (situacao() !== 'avisar') return '';
    const n = faltam(), texto = n <= 1 ? 'Hoje é o último dia deste app' : `Faltam ${n} dias para este app parar`;
    if (depois === hoje() && n > 2) {
      return `<div class="faixa-mud"><i class="ponto" aria-hidden="true"></i><span>${texto}</span><button class="botao pequeno" type="button" data-acao="mudar">Passar para o novo</button></div>`;
    }
    return `<div class="mud${n <= 2 ? ' urgente' : ''}" id="mud"><div class="mud-dentro"><div class="lin"><div class="ic" aria-hidden="true"><img src="icones/icone-192.png" alt=""><i>novo</i></div>` +
      `<div class="tx"><h4>Chegou o app novo</h4><p>Este aqui para de funcionar em <b>${dataLimite()}</b>. A troca leva 2 minutos, e tudo o que você lançou vai junto.</p></div>` +
      `<div class="dias"><b>${n}</b><small>${n === 1 ? 'dia' : 'dias'}</small></div></div>` +
      '<button class="botao" type="button" data-acao="mudar">Passar para o app novo</button>' +
      (n > 2 ? '<button class="depois" type="button" data-acao="mudar-depois">Depois</button>' : '') + '</div></div>';
  }
  async function deixarParaDepois() { depois = hoje(); await Banco.gravarConfig('mudancaDepois', depois); app().exibirInicio(); }

  // ---- "Passar para o app novo" ----
  const faltaMandar = () => Sync.pendentes({ semLeitura: true, tudo: true });
  /** Outra conta já foi usada neste celular e deixou lançamentos que não chegaram ao servidor (voltam quando ela entrar de novo aqui). */
  const deOutraConta = async () => (await Banco.todos('config')).some(x => String(x.chave).indexOf('guardados:') === 0 && x.valor);
  const P = { guardado: '', falta: 0, link: '', em: 0, erro: '', vez: 0, tudo: '' };
  const contar = async () => {
    const vivo = (x) => !x.excluirPendente && !x.excluido, n = async (s) => (await Banco.todos(s)).filter(vivo).length, pl = app().plural;
    const l = await n('lancamentos'), v = await n('veiculos'), r = await n('registros'), f = (await Banco.todos('arquivos')).filter(a => !a.remover).length;
    return [l && pl(l, '1 lançamento', l.toLocaleString('pt-BR') + ' lançamentos'), v && pl(v, '1 veículo', '# veículos'), r && pl(r, '1 gasto de veículo', r.toLocaleString('pt-BR') + ' gastos de veículos'), f && pl(f, '1 foto ou áudio', f.toLocaleString('pt-BR') + ' fotos e áudios')].filter(Boolean);
  };
  const juntar = (l) => (l.length > 1 ? l.slice(0, -1).join(', ') + ' e ' + l[l.length - 1] : l[0] || '');

  async function abrir() {
    if (!M) return;
    Object.assign(P, { guardado: '', erro: '', link: '', em: 0 });
    app().mostrarTela('mudanca', { empilhar: !['mudanca', 'antigo'].includes(app().telaAtual()) });
    desenhar();
    preparar();
  }
  /** Primeiro, tudo o que ainda está só neste celular vai para o servidor. Só então o app novo pode ser aberto. */
  async function preparar() {
    const vez = ++P.vez, eu = () => vez === P.vez && app().telaAtual() === 'mudanca';
    P.guardado = 'indo'; P.erro = '';
    P.falta = await faltaMandar();
    if (eu()) desenhar();
    const rascunhos = (await Rascunho.lista()).length;
    if (rascunhos) { P.guardado = 'rascunho'; P.falta = rascunhos; if (eu()) desenhar(); return; }
    const relogio = setInterval(async () => { const n = await faltaMandar(); if (eu() && P.guardado === 'indo' && n !== P.falta) { P.falta = n; desenhar(); } }, 700);
    let r = 'falhou';
    try { r = P.falta ? (Sync.conexao() === 'offline' ? 'offline' : await Sync.enviarTudoAgora()) : 'ok'; if (r === 'ok') await pedirPasse(); } catch (e) { r = e instanceof Api.ErroRede ? 'offline' : 'erro'; P.erro = e.message; } finally { clearInterval(relogio); }
    if (vez !== P.vez) return;
    if (r === 'falhou') r = (await Sync.recusados()).length ? 'recusado' : 'offline';
    P.guardado = r;
    if (r === 'ok') P.tudo = juntar(await contar());
    if (eu()) desenhar();
  }
  async function pedirPasse() {
    const p = await Perfil.obter();
    if (iphone()) { P.link = M.link + '?codigo=' + encodeURIComponent(p.codigo || ''); P.em = Date.now(); return; } // (no iPhone, o app da tela de início não enxerga o que foi feito no navegador: lá a pessoa entra com a senha)
    const cfg = {};
    for (const k of AJUSTES) { const v = await Banco.lerConfig(k, undefined); if (v !== undefined && v !== null) cfg[k] = v; }
    let dados = null;
    try { dados = localStorage.getItem(Base.chave('dadosMoveis')); } catch (e) { /* sem armazenamento */ }
    const r = await Api.chamar('criarPasse', { ajustes: { cfg, dadosMoveis: dados } }, { tempoMs: 20000 });
    P.link = r.link + '?passe=' + r.passe; P.em = Date.now();
  }
  // o passe vale meia hora: com a tela aberta, ele é renovado
  setInterval(async () => {
    if (!app() || !M) return;
    const t = app().telaAtual();
    if (t === 'mudanca' && P.guardado === 'ok' && Date.now() - P.em > 20 * 60000) preparar();
    if (['inicio', 'lancamentos'].includes(t) && travado() && !dialogo()) app().exibirInicio(); // chegou a data com o app aberto
    if (t === 'antigo') mandarResto();
  }, 20000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !M) return;
    if (app().telaAtual() === 'mudanca' && P.guardado === 'ok') preparar(); // voltou do app novo: o passe de antes já foi usado
    app().agendarSync(300); // (se já está no app novo, este fica sabendo)
  });

  const passo = (n, feito, titulo, corpo) => `<li class="${feito ? 'feito' : ''}"><i aria-hidden="true">${feito ? '✓' : n}</i><div><b class="t">${titulo}</b>${corpo}</div></li>`;
  async function desenhar() {
    const el = $('mud-corpo');
    if (!el || !M) return;
    const tudo = P.tudo, ok = P.guardado === 'ok', s = situacao(), acabou = s !== 'avisar', p = await Perfil.obter();
    const guardar = {
      ok: `<p>Está tudo guardado na sua conta${tudo ? ': ' + tudo : ''}.</p>`,
      indo: `<p class="indo"><span class="roda" aria-hidden="true"></span>${P.falta ? `Mandando para o servidor… ${app().plural(P.falta, 'falta 1 coisa', 'faltam # coisas')}.` : 'Conferindo…'}</p>`,
      offline: '<p class="ruim">Sem internet agora. Ligue o Wi-Fi ou os dados móveis e toque no botão.</p><button class="botao pequeno" type="button" data-mud="preparar">Tentar de novo</button>',
      rascunho: `<p class="ruim">${app().plural(P.falta, 'Um lançamento foi começado e não foi salvo.', '# lançamentos foram começados e não foram salvos.')} Termine ou descarte antes.</p><button class="botao pequeno" type="button" data-mud="terminar">Ver na tela inicial</button>`,
      recusado: '<p class="ruim">O servidor não aceitou alguma coisa. Veja o cartão laranja na tela inicial: corrija ou exclua, para não perder.</p><button class="botao pequeno" type="button" data-mud="terminar">Ver na tela inicial</button>',
      erro: `<p class="ruim">${esc(P.erro || 'Não deu certo agora.')}</p><button class="botao pequeno" type="button" data-mud="preparar">Tentar de novo</button>`
    }[P.guardado] || '';
    const botao = `<a class="botao verde grande${ok ? '' : ' desligado'}" ${ok ? `href="${esc(P.link)}" target="_blank" rel="noopener"` : 'aria-disabled="true"'} data-mud="abrir">Abrir o app novo</a>`;
    const passos = iphone() ? [
      ['Guardar o que falta', guardar],
      ['Abrir o app novo no Safari', `<p>Se abrir dentro deste app, toque no ícone do Safari, embaixo.</p>${botao}`],
      ['Pôr na tela do iPhone', '<p>No Safari, toque em <b>Compartilhar</b> e em <b>Adicionar à Tela de Início</b>.</p>'],
      ['Entrar', `<p>Abra pelo ícone novo, toque em <b>Já tenho conta</b> e entre com ${p && p.email ? `o e-mail <b>${esc(p.email)}</b>` : 'o seu nome e sobrenome'} e a sua senha.</p>`]
    ] : [
      ['Guardar o que falta', guardar],
      ['Abrir o app novo', `<p>Ele já abre com a sua conta: não precisa digitar nada.</p>${botao}`],
      ...(celular() ? [['Instalar', '<p>A página que abrir mostra o botão (ou os passos). O ícone é igual a este.</p>'],
        ['Apagar o ícone antigo', '<p>Depois que você abrir o app novo pelo ícone, este aqui avisa que já pode sair do celular.</p>']] : [])
    ];
    el.innerHTML = `<p class="mud-frase">${s === 'acabou' ? 'Este app já parou de funcionar. O novo é igual a ele, e tudo o que você lançou está lá.' : s === 'mudou' ? 'Você já usa o app novo. Instale neste celular também: tudo o que você lançou está lá.'
      : 'É o mesmo app, em um endereço novo. Tudo o que você lançou vai junto, sem repetir nada.'}</p>` +
      `<ol class="mud-passos">${passos.map(([t, c], i) => passo(i + 1, i === 0 && ok, t, c)).join('')}</ol>` +
      (acabou ? '' : `<p class="mud-nota">Não dá para fazer agora? Este aqui continua funcionando até <b>${ultimoDia()}</b>. O que você lançar em um aparece no outro.</p>`);
  }
  /** Volta para a tela inicial por um instante, para terminar o que ficou pela metade. */
  function terminar() { liberado = true; app().exibirInicio(); }

  // ---- o app antigo parado: "Este é o app antigo" ----
  async function mostrarTrava() {
    $('ant-corpo').innerHTML = await htmlTrava();
    app().mostrarTela('antigo', { empilhar: false });
    if (!(await mandarResto())) app().agendarSync(200);
  }
  /** O que ficou só aqui vai agora, em qualquer internet (nesta tela não há as setas de sincronizar). */
  async function mandarResto() {
    if (Sync.conexao() === 'offline' || Sync.estaRodando() || !(await faltaMandar())) return false;
    Sync.sincronizar({ manual: true, silencioso: true });
    return true;
  }
  async function desenharTrava() {
    if (app().telaAtual() !== 'antigo' || !parou()) return;
    const h = await htmlTrava();
    if (app().telaAtual() === 'antigo') $('ant-corpo').innerHTML = h;
  }
  async function htmlTrava() {
    const mudou = situacao() === 'mudou', falta = await faltaMandar(), rasc = (await Rascunho.lista()).length, recus = (await Sync.recusados()).length, outra = await deOutraConta();
    const resto = rasc || recus || outra ? `<div class="ant-resto"><p>${rasc ? app().plural(rasc, 'Um lançamento foi começado aqui e não foi salvo.', '# lançamentos foram começados aqui e não foram salvos.') : recus ? 'O servidor não aceitou uma coisa que foi lançada aqui.'
      : 'Outra pessoa já usou este celular e deixou lançamentos que não foram enviados. Antes de apagar, saia da sua conta (em Configurações) e peça para ela entrar aqui.'}</p><button class="botao" type="button" data-mud="terminar">Ver antes de apagar</button></div>`
      : falta ? `<div class="ant-resto"><p><span class="roda" aria-hidden="true"></span>${Sync.conexao() === 'offline' ? `Sem internet: ${app().plural(falta, 'falta mandar 1 coisa', 'falta mandar # coisas')} daqui. Ligue a internet e deixe este app aberto um instante.` : `Mandando o que ainda estava só aqui (${falta})…`} <b>Ainda não apague o ícone.</b></p></div>` : '';
    return mudou
      ? `<h1>Este é o app antigo</h1><p>Você já está no app novo, com tudo o que lançou. O ícone dele é igual a este.</p><a class="botao primario grande" href="${esc(M.link)}" target="_blank" rel="noopener">Abrir o app novo</a>${resto}` +
        (resto ? '' : !Instalar.instalado() ? '<p class="mud-nota">Pode fechar esta página. Se o link antigo está nos seus favoritos, troque pelo do app novo.</p>'
          : '<div class="caixa-ia passos"><b>Este aqui já pode sair do celular:</b><ol><li>Volte para a tela do celular.</li><li>Toque e segure <b>este ícone</b> (o que você acabou de abrir).</li><li>Toque em <b>Desinstalar</b> ou <b>Remover</b>.</li></ol></div>') +
        '<button class="link-botao" type="button" data-mud="passar">O app novo não está neste celular</button>'
      : `<h1>Este app parou de funcionar</h1><p>Desde ${dataLimite()}, o Controle de Gastos é só no app novo. Nada se perdeu: tudo o que você lançou está guardado na sua conta.</p>${resto}<button class="botao primario grande" type="button" data-mud="passar">Passar para o app novo</button>`;
  }
  /** Quem abre o link antigo sem ter conta neste celular: o app mudou de endereço (só depois que todo mundo foi avisado). */
  async function avisarSemConta(codigo) {
    if (!Base.antiga || !Base.novo()) return false;
    let j = null;
    try { const r = await fetch(Base.servidor() + '?app=1', { cache: 'no-store' }); j = await r.json(); } catch (e) { return false; }
    if (!j || !j.mudou || !j.mudou.link || app().telaAtual() !== 'boas-vindas') return false;
    app().mostrarTela('antigo', { empilhar: false });
    $('ant-corpo').innerHTML = '<h1>O app mudou de endereço</h1><p>Instale o app novo e entre com a sua conta, ou crie uma por lá.</p>' +
      `<a class="botao primario grande" href="${esc(j.mudou.link + (codigo ? '?codigo=' + encodeURIComponent(codigo) : ''))}">Abrir o app novo</a>`;
    return true;
  }

  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-mud]');
    if (!b) return;
    const o = b.dataset.mud;
    if (o === 'abrir' && P.guardado !== 'ok') { e.preventDefault(); return; }
    if (o === 'preparar') preparar();
    if (o === 'terminar') terminar();
    if (o === 'pronto') { liberado = false; app().exibirInicio(); }
    if (o === 'passar') abrir();
    if (o === 'instalar') Instalar.instalar('');
    if (o === 'navegador') { N = null; Banco.apagar('config', 'chegada').then(() => app().exibirInicio()); }
    if (o === 'tentar') chegar(passe);
    if (o === 'senha') { esquecerPasse(); app().entrarComSenha(); }
    if (o === 'ja-apaguei') { icone = false; Banco.apagar('config', 'iconeAntigo').then(() => app().exibirInicio()); }
  });

  // ------------------------------------------------------------------
  //  NO APP NOVO
  // ------------------------------------------------------------------
  let N = null;            // { em, nome, instalou }: entrou com o passe e ainda não instalou
  let icone = false;       // lembrar de apagar o ícone antigo
  let passe = '';
  const GUARDADO = Base.chave('passe');
  /** O passe vem no link que o app antigo abriu; sai logo da barra de endereço (fica até entrar, para o caso de a internet cair). */
  function passeDoLink() {
    if (Base.antiga || (Instalar.soNoChrome && Instalar.soNoChrome())) return ''; // (em outro navegador, o passe segue no link do botão "Abrir no Chrome")
    const q = new URLSearchParams(location.search), p = q.get('passe') || '';
    if (p) {
      q.delete('passe');
      const resto = q.toString();
      try { history.replaceState(history.state, '', location.pathname + (resto ? '?' + resto : '') + location.hash); } catch (e) { /* segue */ }
      try { sessionStorage.setItem(GUARDADO, p); } catch (e) { /* segue */ }
    }
    let g = p;
    try { g = p || sessionStorage.getItem(GUARDADO) || ''; } catch (e) { /* segue */ }
    return /^[0-9a-f]{64}$/.test(g) ? g : '';
  }
  function esquecerPasse() { passe = ''; try { sessionStorage.removeItem(GUARDADO); } catch (e) { /* segue */ } }
  /** Devolve true se a tela da chegada tomou conta. */
  async function aoAbrir(perfil) {
    if (Base.antiga) return false;
    N = await Banco.lerConfig('chegada', null);
    icone = await Banco.lerConfig('iconeAntigo', false);
    passe = passeDoLink();
    if (passe && !(perfil && perfil.token)) { chegar(passe); return true; }
    if (passe && perfil && perfil.token) { esquecerPasse(); if (!Instalar.instalado() && celular()) { N = N || { em: Date.now(), nome: perfil.nome }; await Banco.gravarConfig('chegada', N); } } // (já tinha entrado: falta instalar)
    if (!N) return false;
    if (Instalar.instalado()) { // a primeira vez que o app novo abre pelo ícone
      N = null; icone = true;
      await Banco.gravarConfig('iconeAntigo', true); await Banco.apagar('config', 'chegada');
      return false;
    }
    mostrarChegada();
    return true;
  }
  async function chegar(p) {
    passe = p;
    app().mostrarTela('chegada', { empilhar: false });
    $('che-corpo').innerHTML = '<h1>Entrando na sua conta…</h1><p><span class="roda" aria-hidden="true"></span>Um instante.</p>';
    try {
      const r = await app().entrarComPasse(p);
      const a = r.ajustes || {};
      for (const k of AJUSTES) if (a.cfg && a.cfg[k] !== undefined) await Banco.gravarConfig(k, a.cfg[k]);
      try { if (a.dadosMoveis === '1' || a.dadosMoveis === '0') localStorage.setItem(Base.chave('dadosMoveis'), a.dadosMoveis); } catch (e) { /* segue */ }
      esquecerPasse();
      if (celular() && !Instalar.instalado()) { N = { em: Date.now(), nome: r.conta.nome }; await Banco.gravarConfig('chegada', N); mostrarChegada(); return; }
      if (celular()) { icone = true; await Banco.gravarConfig('iconeAntigo', true); } // (já estava instalado: o link abriu dentro dele)
      await app().exibirInicio();
      await Permissoes.primeiraVez({ nome: r.conta.nome });
    } catch (e) {
      if (e instanceof Api.ErroRede || e.codigo === 'ocupado') {
        $('che-corpo').innerHTML = `<h1>Falta pouco</h1><p>${e.codigo === 'ocupado' ? esc(e.message) : 'Sem conexão com o servidor. Confira a internet e tente de novo.'}</p><button class="botao verde grande" type="button" data-mud="tentar">Tentar de novo</button><button class="link-botao" type="button" data-mud="senha">Entrar com e-mail e senha</button>`;
        return;
      }
      esquecerPasse();
      app().entrarComSenha(e.message);
    }
  }
  /** A conta já está aberta: falta instalar. */
  function mostrarChegada() {
    const s = Instalar.situacao();
    if (!N || !['chrome-prompt', 'chrome-menu', 'chrome-ja'].includes(s)) { app().exibirInicio(); return; }
    if (app().telaAtual() !== 'chegada') app().mostrarTela('chegada', { empilhar: false });
    const oi = `<h1>Oi, ${esc(String(N.nome || '').split(' ')[0])}!</h1>`, navegador = '<button class="link-botao" type="button" data-mud="navegador">Agora não, usar pelo navegador</button>';
    $('che-corpo').innerHTML = s === 'chrome-ja' || N.instalou
      ? `<h1>✓ Instalado</h1><p>Agora feche esta página e abra pelo ícone <b>${Base.icone}</b>, na tela do celular. A sua conta já está lá.</p><p class="mud-nota">Vão ficar dois ícones iguais. O antigo, quando você tocar nele, diz que é o antigo e que já pode ser apagado.</p><button class="link-botao" type="button" data-mud="navegador">Usar pelo navegador</button>`
      : oi + '<p>A sua conta já está aqui, com tudo o que você lançou. <b>Falta só instalar.</b></p>' + (s === 'chrome-prompt'
        ? '<button class="botao verde grande" type="button" data-mud="instalar">📲 Instalar o app</button><p class="mud-nota">Na janelinha do Chrome, toque em <b>Instalar</b>.</p>'
        : '<ol class="mud-passos"><li><i aria-hidden="true">1</i><div>Toque em <span class="ico">⋮</span>, no alto, à direita. Se aparecer <b>Abrir no Chrome</b>, toque nele: a página abre de novo, com o botão de instalar.</div></li>' +
          '<li><i aria-hidden="true">2</i><div>Se não aparecer, toque em <b>Instalar e criar atalho</b> (ou <b>Adicionar à tela inicial</b>) e escolha <b>Instalar</b>.</div></li></ol>') + navegador;
  }
  Instalar.aoMudar(() => { if (app() && app().telaAtual() === 'chegada' && N) mostrarChegada(); });
  window.addEventListener('appinstalled', () => {
    if (!N) return;
    N.instalou = true;
    Banco.gravarConfig('chegada', N);
    if (app().telaAtual() === 'chegada') mostrarChegada();
    app().agendarSync(300); // (o servidor já fica sabendo: se a pessoa tocar no ícone antigo, ele diz que é o antigo)
  });

  /** O cartão da tela inicial do app novo, na primeira vez. */
  function htmlIcone() {
    if (Base.antiga || !icone) return '';
    return '<div class="alerta-caixa azul coluna"><span><b>Falta só apagar o ícone antigo.</b> Ficaram dois iguais na tela do celular. Toque no outro: se aparecer “Este é o app antigo”, segure esse ícone e toque em <b>Desinstalar</b>.</span>' +
      '<div class="linha-botoes"><button class="botao pequeno" type="button" data-mud="ja-apaguei">Já apaguei</button></div></div>';
  }

  return { lembrar, receber, situacao, travado, mostrarTrava, desenharTrava, htmlInicio, htmlIcone, abrir, deixarParaDepois, avisarSemConta, aoAbrir, instalou: () => !!(N && N.instalou) };
})();
