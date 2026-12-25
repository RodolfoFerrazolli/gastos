// =====================================================================
//  VX2: AS VERSÕES DO APP NESTE CELULAR
//  No site, cada versão fica numa pasta própria (x2, x3...) que nunca muda depois de publicada; versoes.json diz quais existem.
//  O celular baixa a versão inteira, confere arquivo por arquivo e só troca quando a pessoa toca em "Atualizar". A de antes continua
//  guardada: dá para voltar na hora, até sem internet.
//  Quem decide a versão de cada pessoa é o organizador (Administrador > Versões do app): a nova chega primeiro para os testadores,
//  e para todos quando ele liberar.
//  Este arquivo roda na página e no service worker (sw.js).
// =====================================================================
const Versoes = (() => {
  const COMECO = Base.cache, RAIZ = Base.raiz;
  const QUAL = COMECO + 'qual', EM_USO = RAIZ + 'versao-em-uso'; // qual versão este celular usa
  const COMPLETA = RAIZ + 'versao-completa';                     // dentro da gaveta de cada versão: a lista dos arquivos (só quando chegaram todos)
  const gaveta = (v) => COMECO + v;
  const valida = (v) => /^[a-z]{0,3}\d[\w.-]{0,15}$/.test(String(v || ''));
  const TIPOS = {
    html: 'text/html; charset=utf-8', js: 'application/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json; charset=utf-8',
    webmanifest: 'application/manifest+json', png: 'image/png', jpg: 'image/jpeg', svg: 'image/svg+xml'
  };
  // (a resposta é feita de novo, sem o endereço da pasta: para o navegador, o arquivo é do endereço de cima, onde o app roda)
  const resposta = (corpo, nome) => new Response(corpo, { headers: { 'Content-Type': TIPOS[String(nome).split('.').pop()] || 'application/octet-stream' } });

  async function lerDe(cache, chave) {
    try { if (!(await caches.has(cache))) return null; const r = await (await caches.open(cache)).match(chave); return r ? await r.json() : null; } catch (e) { return null; }
  }
  /**
   * Vazio: nenhuma versão guardada ainda. Senão: { atual, anterior, proxima, ruim }.
   * proxima: já baixada: entra quando a pessoa tocar em "Atualizar" ou, sozinha, na próxima vez que o app abrir (sw.js).
   * ruim: não abriu neste celular e a pessoa voltou para a anterior: não entra de novo sozinha.
   */
  async function emUso() { return (await lerDe(QUAL, EM_USO)) || {}; }
  const anotarUso = async (u) => { await (await caches.open(QUAL)).put(EM_USO, resposta(JSON.stringify(u), '.json')); return u; };
  /** Passa a usar esta versão (vale quando a página abrir de novo). A de agora fica como a "anterior". */
  async function usar(v, ruim) {
    const u = await emUso();
    return anotarUso({ atual: v, anterior: u.atual && u.atual !== v ? u.atual : u.anterior || '', proxima: '', ruim: ruim || (u.ruim !== v && u.ruim) || '', em: Date.now() });
  }
  /** Deixa anotada a que entra na próxima vez que o app abrir ('' = nenhuma). */
  async function deixarProxima(v) {
    const u = await emUso();
    if (u.atual && (u.proxima || '') !== (v || '')) await anotarUso(Object.assign(u, { proxima: v || '' }));
  }
  const listaDa = (v) => (valida(v) ? lerDe(gaveta(v), COMPLETA) : Promise.resolve(null));
  const completa = async (v) => !!(await listaDa(v));

  // ---------- o que existe no site e o que o organizador liberou ----------
  async function pegar(url, op, ms = 60000) {
    const c = new AbortController(), r = setTimeout(() => c.abort(), ms);
    try {
      const x = await fetch(url, Object.assign({ signal: c.signal }, op));
      if (!x.ok) throw Object.assign(new Error(url.split('/').pop().split('?')[0] + ': ' + x.status), { status: x.status });
      return await x.arrayBuffer();
    } finally { clearTimeout(r); }
  }
  const emJson = (b) => JSON.parse(new TextDecoder().decode(b));
  /** As versões publicadas, da mais antiga para a mais nova: { ultima, lista: [{ v, nome }], casca: { arquivo da raiz: resumo } }. */
  async function noSite() {
    const j = emJson(await pegar(RAIZ + 'versoes.json?t=' + Date.now(), { cache: 'no-store' }, 15000));
    const lista = (Array.isArray(j.versoes) ? j.versoes : []).filter(x => x && valida(x.v));
    if (!lista.some(x => x.v === j.ultima)) throw new Error('versoes.json: falta a última versão');
    return { ultima: j.ultima, lista, casca: j.casca || {} };
  }
  /** Quem ainda não entrou na conta pergunta ao servidor qual é a versão liberada para todos. */
  async function doServidor() {
    const u = Base.servidor();
    if (!u || !Base.novo()) return null;
    try { const j = emJson(await pegar(u + '?app=1', { cache: 'no-store' }, 8000)); return j && j.ok && j.versoes ? j.versoes : null; } catch (e) { return null; }
  }
  /** A versão que esta pessoa deve usar ('' = fica como está). */
  function escolher(site, info) {
    if (Base.antiga) return site.ultima; // v28: no endereço antigo só existe a última
    const { liberada = '', suspensa = '', testador = false } = info || {};
    if (testador && site.ultima !== suspensa) return site.ultima;
    if (liberada) return site.lista.some(x => x.v === liberada) ? liberada : '';
    return site.ultima; // o servidor não disse (ainda não foi atualizado): vale a última
  }
  const nomeDe = (site, v) => ((site.lista.find(x => x.v === v) || {}).nome) || String(v).toUpperCase();
  const ordem = (site, v) => site.lista.findIndex(x => x.v === v);

  // ---------- baixar uma versão ----------
  async function resumo(b) { return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', b))).map(x => x.toString(16).padStart(2, '0')).join(''); }
  const baixando = {};
  /** Deixa a versão inteira guardada no celular (ou dá erro, e nada muda). aoAndar(prontos, total). O que for igual ao da versão em uso não é baixado de novo. */
  function preparar(v, aoAndar) {
    if (!valida(v)) return Promise.reject(new Error('versão inválida'));
    return baixando[v] || (baixando[v] = baixar(v, aoAndar).finally(() => { delete baixando[v]; }));
  }
  async function baixar(v, aoAndar) {
    if (await completa(v)) return;
    const pasta = RAIZ + v + '/';
    const l = emJson(await pegar(pasta + 'arquivos.json', { cache: 'no-cache' }, 30000)), nomes = Object.keys(l.arquivos || {});
    if (l.versao !== v || !nomes.includes('index.html')) throw new Error('a lista da versão ' + v + ' não confere');
    const nova = await caches.open(gaveta(v));
    const daqui = (await emUso()).atual, velhos = (await listaDa(daqui)) || {}, velha = velhos.arquivos ? await caches.open(gaveta(daqui)) : null;
    let feitos = 0;
    const guardar = async (n) => {
      const ja = await nova.match(RAIZ + n); // (a internet caiu no meio da outra vez: continua de onde parou)
      if (ja && await resumo(await ja.arrayBuffer()) === l.arquivos[n]) return;
      if (velha && velhos.arquivos[n] === l.arquivos[n]) {
        const r = await velha.match(RAIZ + n), b = r && await r.arrayBuffer();
        if (b && await resumo(b) === l.arquivos[n]) { await nova.put(RAIZ + n, resposta(b, n)); return; }
      }
      for (let vez = 0; ; vez++) {
        try {
          const b = await pegar(pasta + n + (vez ? '?v=' + Date.now() : ''), { cache: vez ? 'reload' : 'no-cache' });
          if (await resumo(b) !== l.arquivos[n]) throw new Error(n + ': chegou diferente');
          await nova.put(RAIZ + n, resposta(b, n));
          return;
        } catch (e) {
          if (vez >= 2 || (e && e.name === 'QuotaExceededError')) throw e;
          await new Promise(ok => setTimeout(ok, 700 * (vez + 1)));
        }
      }
    };
    const fila = nomes.slice(), um = async () => { while (fila.length) { await guardar(fila.shift()); feitos++; if (aoAndar) aoAndar(feitos, nomes.length); } };
    await Promise.all(Array.from({ length: 8 }, um));
    await nova.put(COMPLETA, resposta(JSON.stringify(l), '.json'));
    if (!(await completa(v))) throw new Error('a versão não ficou guardada'); // (a gaveta foi apagada no meio)
  }
  /** Ficam a versão em uso, a anterior e a próxima; as mais antigas saem do celular. */
  async function limpar() {
    const u = await emUso();
    if (!u.atual) return;
    for (const k of await caches.keys()) {
      if (k.indexOf(COMECO) !== 0 || k === QUAL || k.indexOf(COMECO + 'casca-') === 0) continue;
      const v = k.slice(COMECO.length);
      if (v !== u.atual && v !== u.anterior && v !== u.proxima && !baixando[v]) await caches.delete(k);
    }
  }

  // ---------- a página ----------
  let aberto = false;
  /** O app avisa que abriu (a primeira tela apareceu). */
  function abriu() {
    aberto = true;
    const el = document.getElementById('nao-abriu');
    if (el) el.remove();
    try { sessionStorage.removeItem(Base.chave('abrindo')); } catch (e) { /* opcional */ }
  }
  /** Se a versão nova não abrir (um defeito, um arquivo estragado), a pessoa não fica presa: volta para a de antes ou baixa o app de novo. Nada do que ela lançou se perde. */
  async function naoAbriu() {
    if (aberto || document.getElementById('nao-abriu')) return;
    const u = await emUso(), volta = u.anterior && await completa(u.anterior) ? u.anterior : '';
    if (aberto || document.getElementById('nao-abriu')) return;
    const cx = document.createElement('div');
    cx.id = 'nao-abriu';
    cx.style.cssText = 'position:fixed;inset:0;z-index:99999;background:' + (Base.teste ? '#46286b' : '#1d3a5c') + ';color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px;text-align:center;font:17px/1.45 system-ui,sans-serif';
    const botao = (t, forte, fn) => {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = t;
      b.style.cssText = 'width:100%;max-width:330px;padding:14px;border-radius:12px;font:600 17px system-ui,sans-serif;cursor:pointer;' + (forte ? 'border:0;background:#fff;color:#1c2733' : 'border:1px solid rgba(255,255,255,.6);background:transparent;color:#fff');
      b.onclick = fn;
      cx.appendChild(b);
      return b;
    };
    cx.innerHTML = '<b style="font-size:21px">O app não abriu direito</b><span style="max-width:360px">O que você lançou continua guardado neste celular.</span>';
    botao('Tentar de novo', !volta, () => location.reload());
    if (volta) botao('Voltar para a versão anterior', true, async () => { await usar(volta, u.atual); location.reload(); });
    else if (!Base.naPasta) {
      const b = botao('Baixar o app de novo', false, async () => {
        b.textContent = 'Baixando…';
        try { await noSite(); } catch (e) { b.textContent = 'Sem internet. Tentar de novo'; return; }
        for (const k of [gaveta(u.atual), QUAL]) await caches.delete(k);
        location.reload(); // (sem versão guardada, abre o abridor, que baixa tudo)
      });
    }
    document.body.appendChild(cx);
  }
  if (typeof document !== 'undefined') {
    // abriram o endereço da pasta num navegador que tem service worker (ex.: "Abrir no navegador", de dentro de outro app): o app é no endereço de cima
    if (Base.naPasta && navigator.serviceWorker && window.caches) {
      let direto = true;
      try { direto = sessionStorage.getItem(Base.chave('direto')) === '1'; } catch (e) { /* fica por aqui mesmo */ }
      if (!direto) location.replace(RAIZ + location.search + location.hash);
    }
    window.addEventListener('load', () => setTimeout(naoAbriu, 25000));
    window.addEventListener('error', (e) => { if (e.target && e.target.tagName === 'SCRIPT') setTimeout(naoAbriu, 5000); }, true); // um arquivo do app não carregou
  }

  return { valida, resumo, emUso, usar, deixarProxima, completa, listaDa, noSite, doServidor, escolher, nomeDe, ordem, preparar, limpar, abriu, naoAbriu };
})();
