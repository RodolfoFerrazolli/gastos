// =====================================================================
//  BANCO LOCAL (IndexedDB): guarda lançamentos, fotos e áudios no
//  aparelho até que sejam enviados ao servidor. Na V4 entram os
//  veículos e os gastos de cada um ("registros").
// =====================================================================
const Banco = (() => {
  const NOME = Base.banco; // 'controle-gastos' (o app de teste tem o dele)
  const VERSAO = 2; // 2 = V4 (veículos)
  let conexao = null;
  let desativado = false; // depois de "Remover app" o banco não é criado de novo

  function abrir() {
    if (desativado) return Promise.reject(new Error('O app foi removido deste celular.'));
    if (conexao) return Promise.resolve(conexao);
    return new Promise((ok, falha) => {
      const req = indexedDB.open(NOME, VERSAO);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('lancamentos')) db.createObjectStore('lancamentos', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('arquivos')) {
          const s = db.createObjectStore('arquivos', { keyPath: 'id' });
          s.createIndex('lancamentoId', 'lancamentoId', { unique: false });
        }
        if (!db.objectStoreNames.contains('config')) db.createObjectStore('config', { keyPath: 'chave' });
        // V4: veículos e os gastos de cada veículo (as fotos e o áudio deles ficam em "arquivos")
        if (!db.objectStoreNames.contains('veiculos')) db.createObjectStore('veiculos', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('registros')) {
          const r = db.createObjectStore('registros', { keyPath: 'id' });
          r.createIndex('veiculoId', 'veiculoId', { unique: false });
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        conexao = db;
        db.onversionchange = () => { db.close(); if (conexao === db) conexao = null; };
        // v17: o Android/Chrome pode fechar a conexão (app muito tempo em segundo plano, pouco espaço).
        // Sem isto, toda leitura dava erro até reabrir o app.
        db.onclose = () => { if (conexao === db) conexao = null; };
        ok(db);
      };
      req.onerror = () => falha(req.error);
      req.onblocked = () => falha(new Error('O banco local está em uso por outra aba. Feche as outras abas do app.'));
    });
  }

  /** v17: roda com a conexão; se ela estava fechando ("InvalidStateError"), abre de novo e tenta mais uma vez. */
  async function comConexao(fn) {
    try {
      return await fn(await abrir());
    } catch (e) {
      if (!e || e.name !== 'InvalidStateError' || desativado) throw e;
      conexao = null;
      return fn(await abrir());
    }
  }

  function pedido(r) {
    return new Promise((ok, falha) => {
      r.onsuccess = () => ok(r.result);
      r.onerror = () => falha(r.error);
    });
  }

  // depois de "Remover app", leituras voltam vazias e gravações não fazem nada
  // (algo que ainda estava em andamento não recria o banco nem dá erro)
  async function obter(store, chave) {
    if (desativado) return undefined;
    return comConexao(db => pedido(db.transaction(store).objectStore(store).get(chave)));
  }

  async function todos(store) {
    if (desativado) return [];
    return comConexao(db => pedido(db.transaction(store).objectStore(store).getAll()));
  }

  async function porIndice(store, indice, valor) {
    if (desativado) return [];
    return comConexao(db => pedido(db.transaction(store).objectStore(store).index(indice).getAll(valor)));
  }

  async function escrever(store, fn) {
    if (desativado) return;
    return comConexao(db => new Promise((ok, falha) => {
      const t = db.transaction(store, 'readwrite');
      fn(t.objectStore(store));
      t.oncomplete = () => ok();
      t.onerror = () => falha(t.error);
      t.onabort = () => falha(t.error || new Error('Gravação cancelada'));
    }));
  }

  /**
   * v17: grava várias coisas DE UMA VEZ (tudo ou nada: o lançamento nunca fica sem as fotos) e só responde depois
   * de estar gravado de verdade no armazenamento do celular ("strict": vale até se a bateria acabar logo depois).
   * operacoes: [['lancamentos', obj], ['arquivos', obj], ['apagar', 'arquivos', id], ...]
   */
  async function gravarJunto(operacoes) {
    if (desativado || !operacoes.length) return;
    const stores = [...new Set(operacoes.map(o => (o[0] === 'apagar' ? o[1] : o[0])))];
    return comConexao(db => new Promise((ok, falha) => {
      const t = db.transaction(stores, 'readwrite', { durability: 'strict' });
      for (const o of operacoes) {
        if (o[0] === 'apagar') t.objectStore(o[1]).delete(o[2]);
        else t.objectStore(o[0]).put(o[1]);
      }
      t.oncomplete = () => ok();
      t.onerror = () => falha(t.error);
      t.onabort = () => falha(t.error || new Error('Gravação cancelada'));
    }));
  }

  const gravar = (store, obj) => escrever(store, s => s.put(obj)).then(() => obj);
  const apagar = (store, chave) => escrever(store, s => s.delete(chave));
  const limpar = (store) => escrever(store, s => s.clear());

  async function lerConfig(chave, padrao) {
    const r = await obter('config', chave);
    return r === undefined ? padrao : r.valor;
  }
  const gravarConfig = (chave, valor) => gravar('config', { chave, valor });

  /** "Remover app": fecha e apaga o banco inteiro deste celular. */
  function apagarTudo() {
    desativado = true;
    if (conexao) { try { conexao.close(); } catch (e) { /* já fechado */ } conexao = null; }
    if (typeof Perfil !== 'undefined') Perfil._cache = null;
    return new Promise((ok) => {
      let feito = false;
      const fim = () => { if (!feito) { feito = true; ok(); } };
      try {
        const r = indexedDB.deleteDatabase(NOME);
        r.onsuccess = fim;
        r.onerror = fim;
        r.onblocked = () => setTimeout(fim, 1500);
      } catch (e) {
        fim();
      }
      setTimeout(fim, 5000);
    });
  }

  return { abrir, obter, todos, porIndice, gravar, gravarJunto, apagar, limpar, lerConfig, gravarConfig, apagarTudo };
})();

// Perfil deste aparelho: identificador do aparelho, código do grupo e a conta
// conectada (contaId, nome e a sessão "token"; sem token = precisa entrar).
const Perfil = {
  _cache: null,
  async obter() {
    if (!this._cache) this._cache = await Banco.lerConfig('perfil', null);
    return this._cache;
  },
  async salvar(p) {
    this._cache = p;
    await Banco.gravarConfig('perfil', p);
    return p;
  }
};

function novoId() {
  if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
