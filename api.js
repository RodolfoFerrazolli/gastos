// =====================================================================
//  COMUNICAÇÃO COM O SERVIDOR (Apps Script)
// =====================================================================
// Versão do app (fica aqui, e não no config.js, para o config.js de quem já
// instalou continuar valendo nas atualizações).
const VERSAO_DO_APP = '27';

// v27: os erros do próprio app (que a pessoa nem vê) ficam anotados neste celular, só os 10 últimos, e vão junto com o próximo
// pedido do 🐞. Só o texto do erro e o lugar do código; nada do que a pessoa lançou.
const ErrosApp = (() => {
  const CHAVE = 'gastosErros';
  function lista() { try { const l = JSON.parse(localStorage.getItem(CHAVE) || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } }
  function limpar() { try { localStorage.removeItem(CHAVE); } catch (e) { /* segue */ } }
  function anotar(onde, msg) {
    try {
      msg = String(msg || '').replace(/\s+/g, ' ').trim().slice(0, 400);
      if (!msg || /ResizeObserver|^Script error/.test(msg)) return; // avisos do navegador, sem importância
      const l = lista();
      const igual = l.find(x => x.msg === msg && x.onde === onde);
      if (igual) { igual.em = Date.now(); igual.n = (igual.n || 1) + 1; } else l.push({ em: Date.now(), onde: String(onde || '').slice(0, 120), msg, v: VERSAO_DO_APP });
      localStorage.setItem(CHAVE, JSON.stringify(l.slice(-10)));
    } catch (e) { /* nunca atrapalha */ }
  }
  const lugar = (u, l, c) => String(u || '').split('/').pop().split('?')[0] + (l ? ':' + l + (c ? ':' + c : '') : '');
  window.addEventListener('error', (e) => { if (e && e.message) anotar(lugar(e.filename, e.lineno, e.colno), e.message); });
  window.addEventListener('unhandledrejection', (e) => {
    const r = e && e.reason;
    if (!r || (typeof Api !== 'undefined' && (r instanceof Api.ErroRede || r instanceof Api.ErroServidor)) || r.name === 'AbortError') return; // sem internet não é erro do app
    const m = /([\w.-]+\.js)(?:\?[^:)]*)?:(\d+):(\d+)/.exec(String(r.stack || ''));
    anotar(m ? m[1] + ':' + m[2] + ':' + m[3] : 'promessa', r.message || r);
  });
  document.addEventListener('securitypolicyviolation', (e) => { // algo que a proteção da página (index.html) barrou
    if (!/^(chrome|moz|safari)?-?extension|^about/i.test(e.blockedURI || '')) anotar('protecao', (e.violatedDirective || '') + ' ' + String(e.blockedURI || '').slice(0, 120));
  });
  return { lista, limpar, anotar };
})();

const Api = (() => {
  class ErroRede extends Error {}
  class ErroServidor extends Error {
    constructor(codigo, mensagem) {
      super(mensagem || codigo);
      this.codigo = codigo;
    }
  }

  // Erros que impedem qualquer sincronização (não adianta tentar o próximo item).
  const ERROS_GERAIS = ['codigo_invalido', 'servidor_nao_configurado', 'sem_url', 'resposta_invalida', 'aparelho_invalido', 'sessao_invalida', 'conta_excluida',
    'ocupado']; // v27: o servidor está ocupado (muita gente ao mesmo tempo ou limite do Google): tenta de novo mais tarde

  function urlConfigurada() {
    const u = (typeof CONFIG !== 'undefined' && CONFIG.URL_SERVIDOR) || '';
    return (/^https:\/\//.test(u) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(u)) ? u : '';
  }

  async function chamar(acao, dados = {}, { tempoMs = 30000, perfil = null } = {}) {
    const p = perfil || await Perfil.obter();
    const url = urlConfigurada();
    if (!url) throw new ErroServidor('sem_url', 'O app ainda não tem o endereço do servidor (arquivo config.js).');
    if (!p) throw new ErroServidor('sem_perfil', 'Perfil não configurado.');
    const corpo = Object.assign({
      acao,
      codigo: p.codigo,
      aparelhoId: p.aparelhoId,
      versaoApp: VERSAO_DO_APP
    }, p.token ? { token: p.token } : {}, dados);

    const controle = new AbortController();
    const relogio = setTimeout(() => controle.abort(), tempoMs);
    let texto;
    try {
      // text/plain evita a "pré-verificação" de CORS, que o Apps Script não aceita
      const resp = await fetch(url, {
        method: 'POST',
        body: JSON.stringify(corpo),
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        redirect: 'follow',
        cache: 'no-store',
        signal: controle.signal
      });
      texto = await resp.text();
    } catch (e) {
      throw new ErroRede(e && e.name === 'AbortError' ? 'O servidor demorou demais para responder.' : 'Sem conexão com o servidor.');
    } finally {
      clearTimeout(relogio);
    }

    let j;
    try {
      j = JSON.parse(texto);
    } catch (e) {
      // v17: a página de entrar do Google = implantação sem acesso para "Qualquer pessoa" (coisa do organizador).
      // Outra página (servidor ocupado, cota do dia, erro passageiro do Google) = tenta de novo depois, sem susto.
      if (/accounts\.google\.com|ServiceLogin|ServiceSignin/i.test(String(texto || ''))) {
        throw new ErroServidor('resposta_invalida', 'O servidor não respondeu corretamente. Confira o endereço em config.js e se a implantação está com acesso para "Qualquer pessoa".');
      }
      throw new ErroRede('O servidor do Google está ocupado agora. Tente de novo daqui a pouco.');
    }
    if (!j.ok) {
      const erro = new ErroServidor(j.erro || 'erro', j.mensagem || 'Erro no servidor.');
      erro.dados = j; // ex.: contato do organizador em "Esqueci minha senha"
      throw erro;
    }
    return j;
  }

  function eErroGeral(e) {
    return e instanceof ErroRede || (e instanceof ErroServidor && ERROS_GERAIS.includes(e.codigo));
  }

  return { chamar, ErroRede, ErroServidor, eErroGeral, urlConfigurada };
})();

// Informações do aparelho (modelo e versão do Android, quando o navegador informa).
const Aparelho = {
  async info() {
    let modelo = '', android = '', navegador = '';
    try {
      if (navigator.userAgentData && navigator.userAgentData.getHighEntropyValues) {
        const v = await navigator.userAgentData.getHighEntropyValues(['model', 'platformVersion', 'fullVersionList']);
        modelo = v.model || '';
        if ((navigator.userAgentData.platform || '').toLowerCase() === 'android') android = v.platformVersion || '';
        const marca = (v.fullVersionList || []).find(b => /Chrome|Samsung|Edge|Opera/i.test(b.brand) && !/Chromium/i.test(b.brand));
        if (marca) navegador = `${marca.brand} ${marca.version.split('.')[0]}`;
      }
    } catch (e) { /* o navegador não informou */ }
    const ua = navigator.userAgent || '';
    if (!android) { const m = ua.match(/Android\s([\d.]+)/); if (m) android = m[1]; }
    if (!modelo) { const m = ua.match(/Android [\d.]+; ([^;)]+)[;)]/); if (m && m[1] !== 'K') modelo = m[1].trim(); }
    if (!navegador) { const m = ua.match(/(SamsungBrowser|Chrome|Firefox)\/(\d+)/); if (m) navegador = `${m[1]} ${m[2]}`; }
    return { modelo, android, navegador };
  }
};
