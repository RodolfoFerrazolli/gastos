// =====================================================================
//  SERVICE WORKER — permite abrir o app sem internet.
//  VX2: ele entrega os arquivos da versão em uso (Versoes.emUso), que ficam guardados por versão no celular. Publicar uma versão nova
//  NÃO mexe neste arquivo: basta a pasta dela (x3, x4...) e o versoes.json. O número abaixo só aumenta quando muda algum arquivo da
//  raiz (este, o abridor, base.js, versoes.js, pedidos-fundo.js ou os ícones).
// =====================================================================
const NUMERO = '28';
// VX1: o app de teste mora no mesmo site do app de hoje: o que ele guarda tem outro começo de nome ('vx1-app-'), e um não apaga o do
// outro. (Se estes arquivos não carregarem, o sw.js não entra: o navegador tenta de novo na próxima vez que o app abrir.)
importScripts('./config.js', './base.js?v=' + NUMERO, './versoes.js?v=' + NUMERO);
// V12: o envio dos pedidos de melhoria continua aqui, mesmo com o app fechado (quando a internet voltar)
try { importScripts('./pedidos-fundo.js?v=' + NUMERO); } catch (e) { /* sem o envio em segundo plano */ }
const COMECO = Base.cache, RAIZ = Base.raiz, CASCA = COMECO + 'casca-' + NUMERO;
const DA_CASCA = ['index.html', 'abrir.js', 'base.js', 'versoes.js', 'config.js', 'manifest.webmanifest', 'icones/icone-192.png', 'icones/icone-512.png', 'icones/icone-maskable-512.png'];

let emUso = null; // a versão em uso (lida de novo toda vez que uma página abre)
const versaoEmUso = async (deNovo) => { if (deNovo || !emUso) emUso = Versoes.emUso(); return (await emUso).atual || ''; };
/** O app está abrindo: se há uma versão nova já baixada e nenhuma outra janela dele aberta, ela entra agora. */
async function trocarAoAbrir() {
  const u = await Versoes.emUso();
  if (!u.proxima || u.proxima === u.atual || (await self.clients.matchAll({ type: 'window' })).length) return;
  if (await Versoes.completa(u.proxima)) await Versoes.usar(u.proxima); else await Versoes.deixarProxima('');
}

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const site = await Versoes.noSite(), c = await caches.open(CASCA);
    await Promise.all(DA_CASCA.map(async (n) => {
      const r = await fetch(RAIZ + n + '?v=' + NUMERO, { cache: 'reload' });
      if (!r.ok) throw new Error(n + ': ' + r.status);
      const b = await r.arrayBuffer();
      // logo depois de publicar, a internet pode entregar uma cópia velha por alguns minutos: aí o sw.js novo não entra (o navegador tenta de novo sozinho)
      if (site.casca[n] && await Versoes.resumo(b) !== site.casca[n]) throw new Error(n + ': ainda é o antigo');
      await c.put(RAIZ + n, new Response(b, { headers: { 'Content-Type': r.headers.get('content-type') || '' } }));
    }));
    if (await Versoes.completa(await versaoEmUso(true))) return self.skipWaiting(); // a versão em uso continua a mesma: entra sem ninguém perceber
    // quem vem do jeito de antes (até a VX1.2, em que tudo ficava numa pasta só): a versão nova fica pronta e espera a pessoa tocar em "Atualizar"
    const v = Versoes.escolher(site, await Versoes.doServidor()) || site.ultima;
    await Versoes.preparar(v);
    await Versoes.usar(v);
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    emUso = null;
    // V8: apaga só o que é deste app (o do administrador tem as gavetas dele, 'admin-...'): as cascas antigas e as versões do jeito de antes
    for (const k of await caches.keys()) {
      if (k.indexOf(COMECO) !== 0 || k === CASCA || k === COMECO + 'qual') continue;
      if (k.indexOf(COMECO + 'casca-') === 0 || !(await Versoes.completa(k.slice(COMECO.length)))) await caches.delete(k);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('sync', (e) => {
  if (typeof PedidosFundo === 'undefined' || e.tag !== PedidosFundo.ETIQUETA) return;
  e.waitUntil(PedidosFundo.enviarTodos().then(async (r) => {
    if (r.enviados) {
      for (const c of await self.clients.matchAll({ includeUncontrolled: true })) c.postMessage({ tipo: 'pedidosEnviados', enviados: r.enviados });
    }
    if (r.semRede) throw new Error('sem internet: o Android tenta de novo mais tarde');
  }));
});

self.addEventListener('message', (e) => {
  if (e.data === 'atualizar') self.skipWaiting(); // (a página da VX1.2, ao tocar em "Atualizar")
});

/** Um arquivo do app: da versão em uso; se faltar, da casca; se faltar também, da internet (a raiz e, por último, a pasta da versão). */
async function arquivo(n, req, abrindo) {
  if (abrindo) await trocarAoAbrir().catch(() => { /* segue com a de agora */ });
  const v = await versaoEmUso(abrindo), chave = RAIZ + n;
  if (v) { const r = await caches.match(chave, { cacheName: COMECO + v }); if (r) return r; }
  const daCasca = await caches.match(chave, { cacheName: CASCA });
  if (daCasca) return daCasca;
  const r = await fetch(req).catch(() => null);
  if (r && r.ok) return r;
  const p = v ? await fetch(RAIZ + v + '/' + n).catch(() => null) : null;
  return (p && p.ok ? p : r) || Response.error();
}
// VX1: o navegador não pode ficar 10 minutos com o endereço antigo na memória: ele pergunta aqui toda vez que o app abre
const semMemoria = async (r) => (r && r.ok ? new Response(await r.blob(), { headers: { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-store' } }) : r);
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (req.url.indexOf(RAIZ) !== 0) return; // o servidor e o mapa nunca passam por aqui
  const n = req.url.slice(RAIZ.length).split(/[?#]/)[0];

  // config.js: sempre tenta a versão da internet primeiro (para o endereço do servidor valer na hora).
  // v17: com sinal fraco a internet pode demorar muito; depois de 2,5 s usa a cópia guardada (e a da internet,
  // quando chegar, fica guardada para a próxima vez). Sem cópia guardada, espera a internet.
  if (n === 'config.js') {
    const daRede = fetch(req, { cache: 'no-cache' }).then(resp => { // VX1: confere com a internet (o navegador guardava por 10 minutos)
      if (resp && resp.ok) {
        const copia = resp.clone();
        e.waitUntil(caches.open(CASCA).then(c => c.put(RAIZ + 'config.js', copia)));
      }
      return resp;
    });
    e.waitUntil(daRede.catch(() => {}));
    e.respondWith(caches.match(RAIZ + 'config.js', { cacheName: CASCA }).then((guardada) => {
      if (!guardada) return daRede;
      const espera = new Promise(ok => setTimeout(() => ok(guardada), 2500));
      return Promise.race([daRede.then(r => (r && r.ok ? r : guardada)).catch(() => guardada), espera]);
    }).then(semMemoria));
    return;
  }
  // da internet, sem passar por aqui: a lista das versões, as pastas delas, este arquivo e o vídeo (que vem por pedaços)
  if (/^(versoes\.json|sw\.js|video-intro\.mp4)$|^[a-z]{0,3}\d[\w.-]*\//.test(n)) return;
  const abrindo = req.mode === 'navigate' && (n === '' || n === 'index.html');
  e.respondWith(arquivo(abrindo ? 'index.html' : n, req, abrindo));
});
