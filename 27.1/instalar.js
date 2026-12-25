// =====================================================================
//  INSTALAR (v17): ajuda para instalar o app, do jeito de cada celular.
//  - Primeira tela: um cartão com o passo a passo (Chrome, outro navegador,
//    dentro do Instagram/Facebook, iPhone).
//  - Tela inicial: enquanto o app não estiver instalado, o lembrete
//    "📲 Instale o app" (com "Lembrar mais tarde", vira uma faixa fina até
//    a próxima vez que o app abrir). Não impede nada: só lembra.
//  - "Abrir no Chrome": antes, o que ainda está só neste navegador vai para
//    o servidor (o Chrome não enxerga o que ficou aqui).
// =====================================================================
const Instalar = (() => {
  let prompt = null;            // o "Instalar" do Chrome (beforeinstallprompt)
  let jaInstalado = false;      // o Chrome diz que o app já está instalado neste celular
  let adiado = false;           // "Lembrar mais tarde" (até o app abrir de novo)
  let fechouCartao = false;     // "Agora não" na primeira tela
  const ouvintes = [];

  const SVG_COMPARTILHAR = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5" fill="none" stroke="#2f6fb0" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<path d="M8 10H6.5A1.5 1.5 0 0 0 5 11.5v8A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5v-8A1.5 1.5 0 0 0 17.5 10H16" fill="none" stroke="#2f6fb0" stroke-width="2" stroke-linecap="round"/></svg>';
  const SVG_MAIS = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4" fill="none" stroke="#2f6fb0" stroke-width="2"/>' +
    '<path d="M12 8v8M8 12h8" stroke="#2f6fb0" stroke-width="2" stroke-linecap="round"/></svg>';
  const ico = (c) => `<span class="ico">${c}</span>`;

  const ua = () => navigator.userAgent || '';
  function instalado() {
    try { return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true; } catch (e) { return false; }
  }
  function ehIphone() { return /iPhone|iPad|iPod/i.test(ua()) || (/Macintosh/i.test(ua()) && navigator.maxTouchPoints > 1); }
  function ehAndroid() { return /Android/i.test(ua()); }
  /** Aberto dentro de outro app (Instagram, Facebook…): de lá não dá para instalar. */
  function appDeDentro() {
    const u = ua();
    if (/Instagram/i.test(u)) return 'Instagram';
    if (/FBAN|FBAV|FB_IAB|FBIOS|FB4A/i.test(u)) return 'Facebook';
    if (/musical_ly|TikTok|BytedanceWebview/i.test(u)) return 'TikTok';
    if (/\bLine\//i.test(u)) return 'Line';
    if (ehAndroid() && /; wv\)/.test(u)) return 'outro app';
    if (ehIphone() && !/Safari\//.test(u)) return 'outro app'; // navegador de dentro de um app (sem o "Safari/")
    return '';
  }
  /** Android: o nome do navegador que não é o Chrome ('' = é o Chrome). */
  function outroNavegador() {
    const u = ua();
    const nomes = [[/SamsungBrowser/i, 'Samsung Internet'], [/EdgA\//i, 'Microsoft Edge'], [/OPR\/|OPX\/|Opera/i, 'Opera'], [/Firefox\//i, 'Firefox'],
      [/YaBrowser/i, 'Yandex'], [/UCBrowser/i, 'UC Browser'], [/MiuiBrowser/i, 'navegador da Xiaomi'], [/HuaweiBrowser/i, 'navegador da Huawei'],
      [/HeyTapBrowser/i, 'navegador da Oppo'], [/VivoBrowser/i, 'navegador da Vivo'], [/DuckDuckGo/i, 'DuckDuckGo']];
    for (const [re, nome] of nomes) if (re.test(u)) return nome;
    // os que se apresentam como Chrome no texto, mas dizem o próprio nome nas "marcas" (ex.: Brave)
    const uad = navigator.userAgentData;
    const marcas = (uad && Array.isArray(uad.brands)) ? uad.brands.map(b => b.brand).join(' | ') : '';
    const m = /Samsung|Edge|Opera|Brave|Yandex|DuckDuckGo|Vivaldi|Kiwi|Mi Browser|Huawei/i.exec(marcas);
    return m ? (m[0] === 'Samsung' ? 'Samsung Internet' : m[0]) : '';
  }

  /** O que este celular precisa para instalar. */
  function situacao() {
    const dentro = appDeDentro();
    // VX2.3: instalado pelo navegador da Samsung (ou outro) não vale: abre com a barra dele em cima. O caminho é o mesmo de quem abriu nele
    if (ehAndroid() && (dentro || outroNavegador())) return dentro ? 'android-app' : 'android-outro';
    if (instalado()) return 'instalado';
    if (ehIphone()) {
      if (dentro) return 'iphone-app';
      return /CriOS|FxiOS|EdgiOS|OPiOS|OPT\//i.test(ua()) ? 'iphone-outro' : 'iphone-safari';
    }
    if (ehAndroid()) return jaInstalado ? 'chrome-ja' : prompt ? 'chrome-prompt' : 'chrome-menu';
    return 'pc'; // no computador, o app não lembra de instalar
  }
  /** Ainda não está instalado (e dá para instalar por aqui ou pelo Chrome/Safari). */
  function falta() { return !['instalado', 'pc', 'chrome-ja'].includes(situacao()); }

  // VX2: o endereço do app é sempre o de cima (e não o da pasta da versão)
  const enderecoDoApp = () => { const u = new URL(Base.raiz); u.search = location.search; return u; };
  function linkChrome(codigo) {
    const u = enderecoDoApp();
    if (codigo) u.searchParams.set('codigo', codigo);
    const reserva = 'https://play.google.com/store/apps/details?id=com.android.chrome';
    return `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=${u.protocol.replace(':', '')};package=com.android.chrome;` +
      `S.browser_fallback_url=${encodeURIComponent(reserva)};end`;
  }

  // VX1: aberto em outro navegador do Android (ou dentro do Instagram…): o caminho é só pelo Chrome
  const soNoChrome = () => ['android-outro', 'android-app'].includes(situacao());
  /** VX2.3: o ícone foi criado por outro navegador (ex.: o da Samsung ofereceu instalar). */
  const instaladoPorOutro = () => soNoChrome() && instalado();
  // VX2.3: nesses navegadores, a página não se oferece para instalar (a ficha do app sai antes de o navegador ler)
  if (soNoChrome()) { const ficha = document.querySelector('link[rel="manifest"]'); if (ficha) ficha.remove(); }
  /** O link deste app, com o código do grupo (para copiar e colar no Chrome). */
  function linkParaColar(codigo) { const u = enderecoDoApp(); if (codigo) u.searchParams.set('codigo', codigo); return u.href; }
  /** A primeira tela inteira de quem abriu em outro navegador: só "Abrir no Chrome" e o que fazer sem o Chrome. */
  function telaSoChrome(codigo) {
    const esc = window.App.esc, app = appDeDentro();
    const onde = app ? (app === 'outro app' ? 'dentro de outro app' : `dentro do <b>${esc(app)}</b>`) : `no <b>${esc(outroNavegador())}</b>`;
    return '<div class="inst so-chrome"><h3>Abra pelo Google Chrome</h3>' +
      (instaladoPorOutro() ? `<p class="sub">Este ícone foi criado pelo <b>${esc(outroNavegador())}</b>, e por ele o app não funciona direito. Abra no Chrome, instale por lá e depois apague este ícone.</p>`
        : `<p class="sub">O link abriu ${onde}, e por aqui o app não instala direito.</p>`) +
      `<a class="botao verde" data-chrome="abrir" href="${esc(linkChrome(codigo))}">Abrir no Chrome</a>` +
      '<div class="nao-abriu">Não abriu? <button type="button" data-chrome="copiar">Copie o link</button>, abra o Chrome e cole na barra de endereço.</div>' +
      '<div class="sem-chrome"><h4>Não tem o Chrome?</h4>' +
      lista(['Abra a <b>Play Store</b>, procure por <b>Google Chrome</b> e instale. É grátis.', 'Quando terminar, volte a esta página e toque em <b>Abrir no Chrome</b>.']) + '</div></div>';
  }

  // ---- passo a passo de cada celular ----
  const PASSOS_IPHONE_SAFARI = [
    `Toque em ${ico('⋯')} (embaixo) e depois em <b>Compartilhar</b> ${ico(SVG_COMPARTILHAR)}`,
    `Role a lista e toque em <b>Adicionar à Tela de Início</b> ${ico(SVG_MAIS)}`,
    'Deixe ligado <b>Abrir como app web</b> e toque em <b>Adicionar</b>'
  ];
  const PASSOS_IPHONE_OUTRO = [
    `Toque em <b>Compartilhar</b> ${ico(SVG_COMPARTILHAR)} (perto da barra de endereço ou no menu)`,
    `Toque em <b>Adicionar à Tela de Início</b> ${ico(SVG_MAIS)}`,
    'Deixe ligado <b>Abrir como app web</b> (se aparecer) e toque em <b>Adicionar</b>'
  ];
  const PASSOS_CHROME_MENU = [ // VX2.3: os nomes que o Chrome mostra hoje
    `Toque em ${ico('⋮')} (no alto, à direita). Se aparecer <b>Abrir no Chrome</b>, toque nele e depois em ${ico('⋮')} de novo`,
    'Toque em <b>Instalar e criar atalho</b> (ou <b>Adicionar à tela inicial</b>) e escolha <b>Instalar</b>. Não escolha <b>Criar atalho</b>',
    `Abra pelo ícone <b>${Base.icone}</b> na tela do celular`
  ];
  const lista = (passos) => `<ol>${passos.map(p => `<li>${p}</li>`).join('')}</ol>`;
  const NOTA_IPHONE = 'Por que pelo ícone? No iPhone, o app da tela de início não enxerga o que foi feito aqui no navegador. ' +
    'E o Safari pode apagar os dados de quem fica 7 dias sem abrir; instalado, isso não acontece.';

  const LA_DENTRO = Base.teste ? 'toque em <b>Já tenho conta</b>' : '<b>crie sua conta lá</b>'; // VX1: quem testa já tem conta
  /** O cartão da primeira tela (criar conta / entrar). */
  function cartaoBoasVindas(codigo) {
    if (fechouCartao) return '';
    const s = situacao();
    const esc = window.App.esc;
    switch (s) {
      case 'chrome-prompt':
        return '<div class="inst"><h3>📲 Instale o app no celular</h3><p class="sub">Fica com ícone na tela, abre mais rápido e funciona até sem internet.</p>' +
          lista(['Toque no botão verde <b>Instalar o app</b>', 'Na janelinha do Chrome, toque em <b>Instalar</b>', `Abra pelo ícone <b>${Base.icone}</b> na tela do celular`]) +
          '<button class="botao verde" type="button" data-inst="instalar">📲 Instalar o app</button>' +
          '<button class="depois" type="button" data-inst="agora-nao">Agora não</button></div>';
      case 'chrome-menu':
        return '<div class="inst"><h3>📲 Instale o app no celular</h3><p class="sub">Fica com ícone na tela, abre mais rápido e funciona até sem internet.</p>' +
          lista(PASSOS_CHROME_MENU) + '<button class="depois" type="button" data-inst="agora-nao">Agora não</button></div>';
      case 'chrome-ja':
        return `<div class="inst ok"><h3>✅ O app já está no seu celular</h3><p class="sub">Feche esta página e abra pelo ícone <b>${Base.icone}</b> na tela do celular. ` +
          'Lá você entra com o seu e-mail e a sua senha.</p></div>';
      case 'android-outro':
        return `<div class="inst laranja"><h3>⚠️ Abra no Google Chrome</h3><p class="sub">${porQue(esc)}</p>` +
          `<a class="botao verde" href="${esc(linkChrome(codigo))}">Abrir no Chrome</a>` +
          '<p class="nota">Não tem o Chrome? O botão abre a Play Store para instalar (é grátis). O código do grupo vai junto.</p></div>';
      case 'android-app': {
        const app = appDeDentro();
        return `<div class="inst laranja"><h3>⚠️ Você abriu dentro ${app === 'outro app' ? 'de outro app' : 'do ' + esc(app)}</h3>` +
          '<p class="sub">Dentro de outro app não dá para instalar. Toque no botão para abrir no Google Chrome.</p>' +
          `<a class="botao verde" href="${esc(linkChrome(codigo))}">Abrir no Chrome</a>` +
          `<p class="nota">Se o botão não funcionar: toque em ${ico('⋮')} (no alto, à direita) e depois em <b>Abrir no Chrome</b> (ou <b>Abrir no navegador</b>).</p></div>`;
      }
      case 'iphone-safari':
        return '<div class="inst"><h3>📲 Coloque o app na tela do iPhone</h3><p class="sub">No iPhone não tem botão de instalar: são poucos toques no Safari. ' +
          '<b>Faça isso antes de criar a conta.</b></p>' +
          lista(PASSOS_IPHONE_SAFARI.concat(`Abra pelo ícone <b>${Base.icone}</b> e ${LA_DENTRO}`)) + `<p class="nota">${NOTA_IPHONE}</p></div>`;
      case 'iphone-outro':
        return '<div class="inst"><h3>📲 Coloque o app na tela do iPhone</h3><p class="sub">São poucos toques. <b>Faça isso antes de criar a conta.</b></p>' +
          lista(PASSOS_IPHONE_OUTRO.concat(`Abra pelo ícone <b>${Base.icone}</b> e ${LA_DENTRO}`)) +
          `<p class="nota">Se não achar o <b>Adicionar à Tela de Início</b>, abra este link no Safari. ${NOTA_IPHONE}</p></div>`;
      case 'iphone-app': {
        const app = appDeDentro();
        return `<div class="inst laranja"><h3>⚠️ Você abriu dentro ${app === 'outro app' ? 'de outro app' : 'do ' + esc(app)}</h3>` +
          '<p class="sub">Dentro de outro app não dá para instalar. Abra este link no <b>Safari</b>.</p>' +
          `<p class="nota">Toque em ${ico('⋯')} (no alto, à direita) e depois em <b>Abrir no navegador</b> (ou <b>Abrir no Safari</b>).</p></div>`;
      }
      default:
        return '';
    }
  }

  /** Por que não dá por este navegador (quem já usava o app por ele). */
  const porQue = (esc) => (instaladoPorOutro() ? `Este ícone foi criado pelo <b>${esc(outroNavegador())}</b>. Instale pelo Chrome e depois apague este ícone.`
    : `Por este navegador (${esc(outroNavegador())}) o celular bloqueia a instalação e diz que é “app de risco”. Pelo Chrome instala normalmente.`);

  /** O lembrete da tela inicial (forte, mas sem atrapalhar). */
  function htmlInicio() {
    if (!falta()) return '';
    if (adiado) {
      return '<div class="faixa-inst"><i class="ponto" aria-hidden="true"></i><span>📲 O app ainda não está instalado</span>' +
        '<button class="botao pequeno" type="button" data-acao="instalar">Instalar</button></div>';
    }
    return '<div class="lemb" id="lemb"><div class="lin"><div class="ic" aria-hidden="true"><span>📲</span></div><div><h4>Instale o app: leva 1 minuto</h4>' +
      (instaladoPorOutro() ? `<p>Este ícone foi criado pelo <b>${window.App.esc(outroNavegador())}</b>. Instalado pelo Chrome, o app abre mais rápido e seus lançamentos ficam mais protegidos.</p></div></div>`
        : '<p>Pelo navegador funciona, mas instalado ele abre mais rápido, funciona sem internet e seus lançamentos ficam mais protegidos.</p></div></div>') +
      '<button class="botao verde" type="button" data-acao="instalar">📲 Instalar agora</button>' +
      '<button class="depois" type="button" data-acao="instalar-depois">Lembrar mais tarde</button></div>';
  }

  /** "Instalar agora": no Chrome que oferece, a janelinha dele; nos outros, o passo a passo deste celular. */
  async function instalar(codigo) {
    if (situacao() === 'chrome-prompt' && prompt) {
      const p = prompt;
      try {
        await p.prompt();
        const r = await p.userChoice;
        if (r && r.outcome === 'accepted') jaInstalado = true;
      } catch (e) { /* o Chrome não abriu a janelinha */ }
      prompt = null;
      avisar();
      return;
    }
    await janela(codigo);
  }

  /** A janela "Como instalar" de cada celular. */
  async function janela(codigo) {
    const App = window.App;
    const s = situacao();
    let corpo = '';
    let botoes = '<button class="botao primario" type="button" data-inst-fechar="1">Entendi</button>';
    if (s === 'chrome-menu' || s === 'chrome-prompt') {
      corpo = '<h3>📲 Como instalar</h3><p class="sub">No Chrome:</p>' + lista(PASSOS_CHROME_MENU);
    } else if (s === 'android-outro' || s === 'android-app') {
      const app = appDeDentro();
      corpo = (s === 'android-outro'
        ? `<h3>⚠️ Abra no Google Chrome</h3><p class="sub">${porQue(App.esc)}</p>`
        : `<h3>⚠️ Você abriu dentro ${app === 'outro app' ? 'de outro app' : 'do ' + App.esc(app)}</h3><p class="sub">Dentro de outro app não dá para instalar. Abra no Google Chrome.</p>`) +
        '<p class="nota">No Chrome, toque em <b>Já tenho conta</b> e entre com o seu e-mail e a sua senha. Não tem o Chrome? O botão abre a Play Store (é grátis).' +
        (s === 'android-app' ? ` Se o botão não funcionar: toque em ${ico('⋮')} (no alto, à direita) e depois em <b>Abrir no Chrome</b>.` : '') + '</p>';
      botoes = '<button class="botao" type="button" data-inst-fechar="1">Agora não</button>' +
        '<button class="botao verde" type="button" data-inst-chrome="1">Abrir no Chrome</button>';
    } else if (s === 'iphone-safari' || s === 'iphone-outro') {
      // no iPhone, o app instalado não enxerga o que ficou aqui no navegador: o que falta vai antes para o servidor
      const n = await Sync.pendentes({ semLeitura: true, tudo: true }); // v27: também localizações, contas fixas e Radar
      if (n && Sync.conexao() !== 'offline') Sync.enviarTudoAgora();
      const nota = !n ? 'No iPhone, o app instalado não enxerga o que foi feito aqui no navegador: por isso você entra de novo, com o seu e-mail e a sua senha.'
        : Sync.conexao() === 'offline' ? 'Antes de instalar, ligue o Wi-Fi ou os dados móveis por um instante: o app envia o que ainda está só aqui (no iPhone, o app instalado não enxerga o que ficou no navegador).'
          : 'O app já está enviando o que ainda está só aqui: no iPhone, o app instalado não enxerga o que ficou no navegador.';
      corpo = '<h3>📲 Como instalar no iPhone</h3><p class="sub">São poucos toques:</p>' +
        lista((s === 'iphone-safari' ? PASSOS_IPHONE_SAFARI : PASSOS_IPHONE_OUTRO)
          .concat(`Abra pelo ícone <b>${Base.icone}</b>, toque em <b>Já tenho conta</b> e entre com o seu e-mail e a sua senha`)) + `<p class="nota">${nota}</p>`;
    } else if (s === 'iphone-app') {
      corpo = '<h3>⚠️ Abra no Safari</h3><p class="sub">Dentro de outro app não dá para instalar.</p>' +
        `<p class="nota">Toque em ${ico('⋯')} (no alto, à direita) e depois em <b>Abrir no navegador</b> (ou <b>Abrir no Safari</b>).</p>`;
    } else {
      return;
    }
    App.abrirDialogo(`<div class="fundo-dialogo"><div class="dialogo janela-inst" role="dialog" aria-label="Como instalar"><div class="inst na-janela">${corpo}</div>` +
      `<div class="botoes">${botoes}</div></div></div>`, () => { /* só fecha */ }, { fora: true });
    const d = document.getElementById('dialogo');
    const fechar = d.querySelector('[data-inst-fechar]');
    if (fechar) fechar.onclick = () => App.fecharDialogo();
    const chrome = d.querySelector('[data-inst-chrome]');
    if (chrome) chrome.onclick = () => { App.fecharDialogo(); abrirNoChrome(codigo); };
  }

  /** "Abrir no Chrome": antes, o que ainda está só neste navegador vai para o servidor (até pelos dados móveis). */
  async function abrirNoChrome(codigo) {
    const App = window.App;
    const r = await App.enviarAntes('Um instante…');
    if (r === 'offline') { await App.avisar('Para abrir no Chrome agora, ligue o Wi-Fi ou os dados móveis.'); return; }
    if (r === 'falhou') { await App.avisar('Não foi possível falar com o servidor agora. Tente de novo daqui a pouco.'); return; }
    location.href = linkChrome(codigo);
  }

  function lembrarDepois() { adiado = true; avisar(); }
  function agoraNao() { fechouCartao = true; avisar(); }
  function aoMudar(fn) { ouvintes.push(fn); }
  function avisar() { ouvintes.forEach((fn) => { try { fn(); } catch (e) { /* segue */ } }); }

  /** O Chrome diz se o app já está instalado neste celular (manifest: related_applications). */
  async function verificarInstalado() {
    try {
      if (!navigator.getInstalledRelatedApps || instalado()) return;
      const apps = await navigator.getInstalledRelatedApps();
      const antes = jaInstalado;
      jaInstalado = Array.isArray(apps) && apps.some(a => a && a.platform === 'webapp');
      if (antes !== jaInstalado) avisar();
    } catch (e) { /* sem como saber */ }
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // o app mostra o próprio cartão (no lugar da barrinha do Chrome)
    prompt = e;
    avisar();
  });
  window.addEventListener('appinstalled', () => {
    prompt = null;
    jaInstalado = true;
    avisar();
  });
  verificarInstalado();

  return {
    situacao, falta, cartaoBoasVindas, htmlInicio, instalar, janela, abrirNoChrome, lembrarDepois, agoraNao, aoMudar,
    linkChrome, outroNavegador, verificarInstalado, instalado, soNoChrome, telaSoChrome, linkParaColar
  };
})();
