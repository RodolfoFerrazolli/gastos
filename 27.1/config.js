// Só é usado quando o app roda direto desta pasta (um navegador sem service worker). O endereço do servidor fica no config.js da pasta de cima.
const PASTA_DA_VERSAO = '27.1';
document.write('<script src="../config.js"></scr' + 'ipt>');
document.querySelector('link[rel="manifest"]').href = '../manifest.webmanifest';
