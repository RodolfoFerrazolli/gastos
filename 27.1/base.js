// =====================================================================
//  VX1: O QUE A PÁGINA E O SERVICE WORKER TÊM EM COMUM
//  1) Os nomes do que o app guarda no celular. O navegador separa o que é
//     guardado por SITE, não por app: o app de teste (config.js com "TESTE")
//     tem nomes próprios, e um nunca mexe no que é do outro. No oficial, os
//     nomes são os de sempre.
//  2) O endereço do servidor (config.js) e se ele é o novo (Supabase) ou
//     o de antes (Apps Script). O app fala com os dois.
//  3) VX2: onde fica a raiz do app no site (raiz).
// =====================================================================
const Base = (() => {
  const C = typeof CONFIG !== 'undefined' ? CONFIG : {};
  const teste = String(C.TESTE || '').trim(); // ex.: 'VX1'; vazio = app oficial
  const p = teste ? teste.toLowerCase().replace(/[^a-z0-9]/g, '') + '-' : '';
  // v28: o app mudou de endereço. No endereço de antes, este mesmo app avisa da mudança e, na data, para (mudanca.js). Quem liga é o montar_app.py.
  const antiga = true;

  // VX2: cada versão do app fica numa pasta do site (x2, x3...), mas o app roda sempre no endereço de cima: quem entrega os arquivos da versão em uso
  // é o service worker (sw.js). Só num navegador sem service worker ele roda direto da pasta da versão: aí a "raiz" é a pasta de cima.
  const naPasta = typeof PASTA_DA_VERSAO !== 'undefined';
  const raiz = new URL(naPasta ? '../' : './', self.location.href).href;

  /** Aceita o endereço inteiro, só o do projeto ("https://abc.supabase.co") ou o da página do painel do Supabase. */
  function servidor() {
    const u = String(C.URL_SERVIDOR || '').trim();
    const m = /^https:\/\/([a-z0-9]{15,})\.supabase\.co\/?$/i.exec(u) || /^https:\/\/supabase\.com\/dashboard\/project\/([a-z0-9]{15,})/i.exec(u);
    if (m) return 'https://' + m[1].toLowerCase() + '.supabase.co/functions/v1/gastos';
    return (/^https:\/\//.test(u) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(u)) ? u : '';
  }

  /** O endereço do servidor mudou no site (config.js) depois que esta página abriu? (no dia da troca, quem deixa o app aberto precisa saber) */
  async function mudouEndereco() {
    try {
      const r = await fetch(raiz + 'config.js', { cache: 'no-cache' });
      const m = r.ok && /^\s*URL_SERVIDOR\s*:\s*(['"])(.*?)\1/m.exec(await r.text());
      return !!m && !!m[2].trim() && m[2].trim() !== String(C.URL_SERVIDOR || '').trim();
    } catch (e) { return false; }
  }

  // o app de teste é roxo e se apresenta como teste: ninguém confunde com o de sempre
  if (teste && typeof document !== 'undefined') document.documentElement.classList.add('app-teste');

  return {
    teste, antiga,
    icone: teste ? 'Gastos ' + teste : 'Gastos',   // o nome embaixo do ícone (manifest.webmanifest)
    banco: p + 'controle-gastos',                  // IndexedDB
    cache: teste ? p + 'app-' : 'gastos-',         // as versões do app guardadas para abrir sem internet (sw.js)
    video: p + 'video-intro',                      // o vídeo de introdução
    trava: p + 'gastos-envio-pedidos',             // um envio de pedidos do 🐞 por vez
    chave: (k) => p + k,                           // localStorage
    /** Esta chave do localStorage é deste app? (as do Administrador começam com "adm"; as dos testes, com "vx") */
    minha: (k) => (teste ? k.indexOf(p) === 0 && k.indexOf(p + 'adm') !== 0 : !/^(adm|vx\d)/.test(k)),
    servidor, mudouEndereco, raiz, naPasta,
    /** O servidor é o novo (Supabase)? */
    novo: () => /\/functions\/v1\//.test(servidor())
  };
})();
