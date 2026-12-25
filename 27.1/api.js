// =====================================================================
//  COMUNICAÇÃO COM O SERVIDOR
//  VX1: o novo (Supabase) e o de antes (Apps Script): quem diz qual é o
//  endereço do config.js (base.js).
// =====================================================================
// Versão do app (fica aqui, e não no config.js, para o config.js de quem já
// instalou continuar valendo nas atualizações).
const VERSAO_DO_APP = '27.1'; // é também o nome da pasta desta versão no site
const NOME_DA_VERSAO = (/^\d/.test(VERSAO_DO_APP) ? 'v' : 'V') + VERSAO_DO_APP; // como aparece na tela: "v28"

// v27: os erros do próprio app (que a pessoa nem vê) ficam anotados neste celular, só os 10 últimos, e vão junto com o próximo
// pedido do 🐞. Só o texto do erro e o lugar do código; nada do que a pessoa lançou.
const ErrosApp = (() => {
  const CHAVE = Base.chave('gastosErros');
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
    'ocupado', // v27: o servidor está ocupado (muita gente ao mesmo tempo): tenta de novo mais tarde
    'teste_encerrado']; // VX1: o sistema novo virou o oficial: este app de teste não vale mais

  const urlConfigurada = () => Base.servidor();

  // VX1: o que dá para mandar de novo sem perigo quando a ligação cai no meio (cada coisa tem um código único: não duplica).
  // Ficam fora: entrar e criar conta, senhas, e-mails e a leitura pela IA.
  const PODE_REPETIR = ['salvar', 'excluir', 'salvarVeiculo', 'excluirVeiculo', 'salvarRegistro', 'excluirRegistro', 'arquivo', 'excluirArquivo',
    'baixarArquivo', 'sincronizar', 'atualizacoes', 'sincronizarGrupos', 'lugares', 'radar', 'contasFixas', 'conferirIds', 'historico', 'endereco', 'procurarLoja'];

  /** opcoes: tempoMs; perfil; arquivo (Blob que vai junto, sem virar texto) e cru (a resposta pode ser o próprio arquivo): só no servidor novo. */
  async function chamar(acao, dados = {}, { tempoMs = 30000, perfil = null, arquivo = null, cru = false } = {}) {
    const p = perfil || await Perfil.obter();
    const url = urlConfigurada();
    if (!url) throw new ErroServidor('sem_url', 'O app ainda não tem o endereço do servidor (arquivo config.js).');
    if (!p) throw new ErroServidor('sem_perfil', 'Perfil não configurado.');
    const corpo = Object.assign({
      acao,
      codigo: p.codigo,
      aparelhoId: p.aparelhoId,
      versaoApp: VERSAO_DO_APP
    }, Base.teste ? { teste: Base.teste } : Base.antiga ? { casa: 'antiga' } : { casa: 'nova', instalado: typeof Instalar !== 'undefined' && (Instalar.situacao() === 'instalado' || (typeof Mudanca !== 'undefined' && Mudanca.instalou())) }, // v28: o servidor sabe quem já está no app novo
    p.token ? { token: p.token } : {}, dados);

    const inicio = Date.now();
    try {
      return await pedir(url, corpo, { tempoMs, arquivo, cru });
    } catch (e) {
      // VX1: a ligação caiu ou o servidor estava trocando de máquina: tenta mais uma vez, na hora
      if (!e.caiu || !Base.novo() || !PODE_REPETIR.includes(acao) || !navigator.onLine || Date.now() - inicio > 20000) throw e;
      await new Promise(ok => setTimeout(ok, 600));
      return pedir(url, corpo, { tempoMs, arquivo, cru });
    }
  }

  async function pedir(url, corpo, { tempoMs, arquivo, cru }) {
    const controle = new AbortController();
    const relogio = setTimeout(() => controle.abort(), tempoMs);
    let texto;
    try {
      let conteudo = JSON.stringify(corpo);
      if (arquivo) {
        const f = new FormData();
        f.append('pedido', conteudo);
        f.append('arquivo', arquivo, 'arquivo');
        conteudo = f;
      }
      // text/plain evita a "pré-verificação" de CORS (uma ida e volta a mais; e o Apps Script nem aceita)
      const resp = await fetch(url, {
        method: 'POST',
        body: conteudo,
        headers: arquivo ? undefined : { 'Content-Type': 'text/plain;charset=utf-8' },
        redirect: 'follow',
        cache: 'no-store',
        signal: controle.signal
      });
      if (cru && resp.ok && !/json/i.test(resp.headers.get('content-type') || '')) return { ok: true, blob: await resp.blob() };
      texto = await resp.text();
    } catch (e) {
      const demorou = !!e && e.name === 'AbortError';
      throw Object.assign(new ErroRede(demorou ? 'O servidor demorou demais para responder.' : 'Sem conexão com o servidor.'), { caiu: !demorou });
    } finally {
      clearTimeout(relogio);
    }

    let j;
    try {
      j = JSON.parse(texto);
    } catch (e) {
      // v17: a página de entrar do Google = implantação sem acesso para "Qualquer pessoa" (coisa do organizador).
      // Outra página (servidor ocupado, cota do dia, erro passageiro) = tenta de novo depois, sem susto.
      if (/accounts\.google\.com|ServiceLogin|ServiceSignin/i.test(String(texto || ''))) {
        throw new ErroServidor('resposta_invalida', 'O servidor não respondeu corretamente. Confira o endereço em config.js e se a implantação está com acesso para "Qualquer pessoa".');
      }
      throw Object.assign(new ErroRede('O servidor está ocupado agora. Tente de novo daqui a pouco.'), { caiu: true });
    }
    // VX1: quem respondeu foi a portaria do Supabase, e não o nosso servidor (as respostas dele sempre dizem "ok")
    if (!j || typeof j.ok !== 'boolean') {
      const cod = String((j && (j.code || j.error)) || '') + ' ' + String((j && (j.message || j.msg)) || '');
      if (/NOT_FOUND|not found/i.test(cod)) throw new ErroServidor('resposta_invalida', 'O servidor não foi encontrado. Confira o endereço em config.js.');
      if (/UNAUTHORIZED|authorization|JWT/i.test(cod)) throw new ErroServidor('resposta_invalida', 'O servidor está pedindo uma chave. No Supabase, desligue a opção "Verify JWT" da função "gastos".');
      throw Object.assign(new ErroRede('O servidor está ocupado agora. Tente de novo daqui a pouco.'), { caiu: true });
    }
    if (!j.ok) {
      const erro = new ErroServidor(j.erro || 'erro', j.mensagem || 'Erro no servidor.');
      erro.dados = j; // ex.: contato do organizador em "Esqueci minha senha"
      throw erro;
    }
    return j;
  }

  // ---- fotos, áudios e documentos ----
  function paraBase64(bytes) {
    const b = new Uint8Array(bytes);
    let s = '';
    for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function deBase64(base64, mime) {
    const bin = atob(base64 || '');
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: mime });
  }
  /** Manda um arquivo. dados: { id, lancamentoId, tipo, mime, nome }; bytes: ArrayBuffer. No servidor novo vai sem virar texto (um terço menor). */
  function enviarArquivo(dados, bytes) {
    if (Base.novo()) return chamar('arquivo', { arquivo: dados }, { tempoMs: 180000, arquivo: new Blob([bytes], { type: dados.mime || 'application/octet-stream' }) });
    return chamar('arquivo', { arquivo: Object.assign({}, dados, { base64: paraBase64(bytes) }) }, { tempoMs: 180000 });
  }
  /** Traz um arquivo que está no servidor, como Blob. */
  async function baixarArquivo(arquivoId) {
    const novo = Base.novo();
    const r = await chamar('baixarArquivo', novo ? { arquivoId, cru: true } : { arquivoId }, { tempoMs: 90000, cru: novo });
    return r.blob || deBase64(r.base64, r.mime || 'application/octet-stream');
  }

  function eErroGeral(e) {
    return e instanceof ErroRede || (e instanceof ErroServidor && ERROS_GERAIS.includes(e.codigo));
  }

  return { chamar, enviarArquivo, baixarArquivo, ErroRede, ErroServidor, eErroGeral, urlConfigurada };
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
