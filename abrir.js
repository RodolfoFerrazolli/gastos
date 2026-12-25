// =====================================================================
//  VX2: O ABRIDOR
//  Só aparece quando este celular ainda não tem o app guardado: pergunta qual versão vale, baixa a versão inteira, liga o service worker
//  (sw.js) e abre de novo. Daí em diante quem abre o app é o sw.js, e esta página não é mais usada.
// =====================================================================
(() => {
  const $ = (id) => document.getElementById(id);
  const dizer = (t) => { $('ab-texto').textContent = t; };
  const mostrarBotao = (sim) => { $('ab-tentar').hidden = !sim; $('ab-trilho').hidden = sim; };
  const ATUALIZANDO = 'O app está sendo atualizado agora. Ele abre sozinho daqui a pouco.';
  /** Busca de novo os arquivos desta página (o navegador guarda por 10 minutos) e abre outra vez. */
  function deNovo() {
    Promise.all(['./', 'config.js', 'base.js', 'versoes.js', 'abrir.js'].map(u => fetch(u, { cache: 'reload' }))).catch(() => { /* sem internet */ }).then(() => location.reload());
  }
  $('ab-tentar').onclick = deNovo;
  // logo depois de publicar, um destes arquivos ainda pode chegar antigo por alguns minutos
  if (typeof Base === 'undefined' || !Base.raiz || typeof Versoes === 'undefined') {
    dizer(ATUALIZANDO);
    mostrarBotao(true);
    setTimeout(deNovo, 15000);
    return;
  }
  const CONTA = Base.chave('abrindo');
  if (Base.teste) document.title = Base.icone;

  // quantas vezes esta página abriu o app e voltou para cá em seguida (o sw.js não assumiu): na terceira, o app abre direto da pasta
  let vezes = 0;
  try { const x = JSON.parse(sessionStorage.getItem(CONTA) || '{}'); vezes = Date.now() - (x.em || 0) < 60000 ? x.n || 0 : 0; } catch (e) { /* segue */ }
  const contar = () => { try { sessionStorage.setItem(CONTA, JSON.stringify({ n: vezes + 1, em: Date.now() })); } catch (e) { /* segue */ } };

  const andar = (n, total) => { $('ab-barra').style.width = Math.round(n / total * 100) + '%'; };

  async function qualVersao(deAntes) { // deAntes: a que este celular já usava (os arquivos dela sumiram): continua nela
    const [site, srv] = await Promise.all([Versoes.noSite(), deAntes ? null : Versoes.doServidor()]);
    return site.lista.some(x => x.v === deAntes) ? deAntes : Versoes.escolher(site, srv) || site.ultima;
  }
  /** Sem service worker (a janela de dentro de outro app, algumas janelas anônimas): o app abre direto da pasta da versão. */
  async function abrirDireto() {
    const v = await qualVersao();
    try { sessionStorage.setItem(Base.chave('direto'), '1'); } catch (e) { /* opcional */ } // (para a página da pasta saber que é de propósito)
    location.replace(Base.raiz + v + '/' + location.search + location.hash);
  }
  function ligado(reg) {
    const w = reg.installing || reg.waiting || reg.active;
    return new Promise((ok, falha) => {
      const ver = () => { if (w.state === 'activated') ok(); else if (w.state === 'redundant') falha(new Error('o service worker não ligou')); };
      w.addEventListener('statechange', ver);
      ver();
      setTimeout(() => falha(new Error('o service worker demorou')), 45000);
    });
  }
  const semInternet = (e) => navigator.onLine === false || (e && (e.name === 'TypeError' || e.name === 'AbortError')); // (o navegador não diz mais do que isso)

  async function abrir() {
    mostrarBotao(false);
    dizer('Abrindo…');
    const demora = setTimeout(() => dizer('Baixando o app…'), 1200);
    try {
      if (!navigator.serviceWorker || !window.caches || !window.crypto || !crypto.subtle || vezes >= 3) return await abrirDireto();
      let guardou = false;
      try {
        const u = await Versoes.emUso();
        if (!u.atual || !(await Versoes.completa(u.atual))) {
          const v = await qualVersao(u.atual);
          await Versoes.preparar(v, andar);
          await Versoes.usar(v);
        }
        guardou = true;
        const reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
        await ligado(reg);
      } catch (e) {
        if (!guardou && (semInternet(e) || e.status)) throw e;
        return await abrirDireto(); // o navegador não deixou guardar, ou não aceitou o service worker
      }
      andar(1, 1);
      contar();
      location.reload();
    } catch (e) {
      clearTimeout(demora);
      const sem = semInternet(e);
      mostrarBotao(true);
      dizer(sem ? 'Sem internet. Ligue o Wi-Fi ou os dados móveis para abrir o app pela primeira vez.' : ATUALIZANDO);
      if (sem) window.addEventListener('online', () => abrir(), { once: true });
      else setTimeout(deNovo, 15000);
    }
  }
  abrir();
})();
