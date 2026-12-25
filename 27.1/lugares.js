// =====================================================================
//  V12: LUGARES (postos, oficinas, mercados, restaurantes...)
//  O app aprende os lugares com os lançamentos:
//  - junta pelo CNPJ da nota (vem na chave do QR Code ou a IA lê na nota);
//  - sem nota, pelo nome (sem diferença de maiúsculas, acentos e "Ltda");
//  - aprende o ponto no mapa quando 2 ou mais lançamentos do mesmo lugar
//    têm o GPS a menos de ~150 m um do outro;
//  - o que a pessoa corrige (nome, categoria, endereço, ponto) fica guardado
//    e vai para o servidor (os outros celulares da conta recebem).
//  Um lugar vira favorito ⭐ sozinho a partir do 4º lançamento; a pessoa
//  também pode pôr ou tirar a ⭐.
//  O mapa para marcar o lugar usa o Leaflet com o OpenStreetMap (grátis).
// =====================================================================
const Lugares = (() => {
  const App = () => window.App;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => App().esc(s);
  const toast = (m, ms) => App().toast(m, ms);
  const RAIO = 150; // metros: dois lançamentos "no mesmo lugar"
  const TELAS = ['lugares', 'lugar'];
  const CATS_VEIC = {
    posto: { k: 'posto', nome: 'Postos', ic: '⛽', um: 'abastecimento', varios: 'abastecimentos', singular: 'Posto' },
    oficina: { k: 'oficina', nome: 'Oficinas', ic: '🔧', um: 'manutenção', varios: 'manutenções', singular: 'Oficina' }
  };
  const ICONES = { 'Alimentação': '🍽️', 'Transporte': '🚌', 'Hospedagem': '🏨', 'Passeios': '🎡', 'Compras': '🛍️', 'Outros': '📌', 'Saúde': '💊', 'Lazer': '🎉', 'Mercado': '🛒' };

  function infoCat(k) {
    return CATS_VEIC[k] || { k, nome: k || 'Outros', ic: ICONES[k] || '📌', um: 'lançamento', varios: 'lançamentos', singular: k || 'Lugar' };
  }
  function catDeLanc(l) { return l.categoria === 'Combustível' ? 'posto' : (l.categoria || 'Outros'); }
  function catDeReg(r) { return r.tipo === 'abastecimento' ? 'posto' : r.tipo === 'manutencao' ? 'oficina' : null; }

  /** "Mercado Nicolau Max LTDA." e "mercado nicolau max" são o mesmo nome. */
  function normalizar(t) {
    return String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .replace(/\b(ltda|me|eireli|epp|s ?a|cia|comercio de|com)\b/g, ' ')
      .replace(/\s+/g, ' ').trim();
  }
  /** v18: a chave do endereço: "R. Benedito Pires, 120 - Centro" e "Rua Benedito Pires 120" são o mesmo. */
  function chaveEndereco(t) {
    let x = String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
      .replace(/\b(n[oº°]|num|numero)\.?\s*(?=\d)/g, ' ')
      .replace(/\br\.?(?=\s)/g, 'rua').replace(/\bav\.?(?=\s)/g, 'avenida').replace(/\bal\.?(?=\s)/g, 'alameda')
      .replace(/\bpca\.?(?=\s)|\bpc\.?(?=\s)/g, 'praca').replace(/\brod\.?(?=\s)/g, 'rodovia').replace(/\best\.?(?=\s)/g, 'estrada')
      .replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim();
    const m = /^(.*?\b\d+)\b/.exec(x); // até o número (o bairro, a cidade e o CEP podem vir ou não)
    return m ? m[1] : x;
  }
  function mesmoEndereco(a, b) { const x = chaveEndereco(a); return !!x && x === chaveEndereco(b); }
  /** v18: nomes parecidos ("Oficina do Zé" e "Oficina Zé"), mas não iguais. */
  function parecidos(a, b) {
    const x = normalizar(a);
    const y = normalizar(b);
    if (!x || !y || x === y) return false;
    const sem = (t) => t.replace(/\b(do|da|de|dos|das|e|o|a)\b/g, ' ').replace(/\s+/g, ' ').trim();
    if (sem(x) === sem(y)) return true;
    if (x.length >= 5 && y.length >= 5 && (x.includes(y) || y.includes(x))) return true;
    // v18: as palavras que contam são as mesmas ("Rest. Sabor Caseiro" e "Restaurante Sabor Caseiro")
    const GERAIS = /^(restaurante|rest|lanchonete|bar|posto|auto|oficina|mecanica|mec|ltda|me|eireli|comercio|com|de|do|da|dos|das|e|o|a)$/;
    const palavras = (t) => t.split(/[^a-z0-9]+/).filter(p => p.length >= 3 && !GERAIS.test(p));
    const px = palavras(x), py = palavras(y);
    if (px.length && py.length) {
      const [menor, maior] = px.length <= py.length ? [px, py] : [py, px];
      if (menor.join('').length >= 5 && menor.every(p => maior.includes(p))) return true;
    }
    if (Math.min(x.length, y.length) < 6) return false;
    const d = Array.from({ length: x.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= y.length; j++) d[0][j] = j;
    for (let i = 1; i <= x.length; i++) for (let j = 1; j <= y.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
    }
    return d[x.length][y.length] <= 2;
  }
  // v24: lojas online (só existem na internet): sem endereço, sem ponto no mapa e nunca "Você está aqui"
  const ONLINE_CONHECIDAS = ['mercado livre', 'mercadolivre', 'amazon', 'shopee', 'aliexpress', 'shein', 'temu', 'ifood', 'netflix', 'spotify'].map(normalizar);
  function conhecidaOnline(nome) {
    const k = normalizar(nome);
    return !!k && ONLINE_CONHECIDAS.some(x => k === x || k.startsWith(x + ' '));
  }
  /** O lugar é uma loja online? (marcada pela pessoa, ou uma das conhecidas que ela não desmarcou) */
  function ehOnline(g) { if (!g) return false; if (g.online === true) return true; if (g.online === false) return false; return conhecidaOnline(g.nome); }
  const ehCoord = (t) => /^\s*-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?\s*$/.test(String(t || ''));
  function nomeDoLocal(local) { return !local || ehCoord(local) ? '' : String(local).split(' — ')[0].trim(); }
  function enderecoDoLocal(local) { const p = String(local || '').split(' — '); return p.length > 1 ? p.slice(1).join(' — ').trim() : ''; }
  function distancia(a, b) {
    const R = 6371000;
    const rad = (x) => x * Math.PI / 180;
    const dLat = rad(b.lat - a.lat);
    const dLng = rad(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  const temPonto = (x) => x && x.lat != null && x.lng != null && isFinite(x.lat) && isFinite(x.lng);
  function textoDistancia(m) { return m < 1000 ? `a ${Math.max(5, Math.round(m / 5) * 5)} m` : `a ${(m / 1000).toFixed(1).replace('.', ',')} km`; }
  function dataBR(iso) { return iso ? iso.slice(0, 10).split('-').reverse().join('/') : ''; }
  function novoIdLugar() { return 'l' + (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)); }

  // ------------------------------------------------------------------
  //  Dados: os lugares guardados (corrigidos pela pessoa) + o que o app aprende com os lançamentos
  // ------------------------------------------------------------------
  let guardados = null;
  let cache = null;
  async function carregar() {
    if (!guardados) guardados = ((await Banco.lerConfig('lugares', [])) || []).filter(x => x && x.id);
    return guardados;
  }
  async function gravarGuardados(lista) { guardados = lista; cache = null; await Banco.gravarConfig('lugares', lista); }
  function invalidar() { cache = null; guardados = null; }

  /** Cada lançamento com um lugar: { nome, chave, cat, cnpj, lat, lng, endereco, data, tipo, id }. */
  async function usos() {
    const lista = [];
    const veic = new Set((await Banco.todos('veiculos')).filter(v => !v.excluirPendente).map(v => v.id));
    (await Banco.todos('lancamentos')).forEach((l) => {
      if (l.excluirPendente || !l.estabelecimento) return;
      const d = l.dataHora ? new Date(l.dataHora) : null;
      lista.push({
        nome: String(l.estabelecimento).trim(), chave: normalizar(l.estabelecimento), cat: catDeLanc(l), cnpj: l.cnpj || '',
        online: l.online === true ? true : (l.online === false ? false : null), // v24
        lat: l.online === true || l.lat == null ? null : Number(l.lat), lng: l.online === true || l.lng == null ? null : Number(l.lng),
        gpsDaFoto: (l.origem === 'foto' || l.origem === 'arquivo') && l.enderecoDe !== 'mapa', // GPS de onde a foto foi tirada (pode não ser o lugar)
        endereco: l.online !== true && (l.enderecoDe === 'nota' || l.enderecoDe === 'mapa') ? l.endereco || '' : '',
        data: d ? App().chaveDia(d.getTime()) : '', tipo: 'lanc', id: l.id, quando: l.criadoEm || l.dataHora || 0
      });
    });
    (await Banco.todos('registros')).forEach((r) => {
      const cat = catDeReg(r);
      const nome = nomeDoLocal(r.local);
      // V14: só os lugares da própria pessoa (o que outra pessoa lançou num veículo compartilhado não entra)
      if (!cat || r.excluirPendente || r.meu === false || !veic.has(r.veiculoId) || !nome) return;
      lista.push({
        nome, chave: normalizar(nome), cat, cnpj: r.cnpj || '', lat: r.lat != null ? Number(r.lat) : null, lng: r.lng != null ? Number(r.lng) : null,
        endereco: enderecoDoLocal(r.local), data: r.data || '', tipo: 'reg', id: r.id, combustivel: r.combustivel || '', precoLitro: r.precoLitro,
        quando: r.criadoEm || 0
      });
    });
    return lista.filter(u => u.chave).sort((a, b) => (a.data || '').localeCompare(b.data || ''));
  }

  /** O ponto aprendido: 2 ou mais lançamentos com o GPS a menos de 150 m um do outro (o centro deles). */
  function aprenderPonto(us) {
    const pts = us.filter(u => temPonto(u) && !u.gpsDaFoto);
    let melhor = [];
    pts.forEach((p) => {
      const viz = pts.filter(q => distancia(p, q) <= RAIO);
      if (viz.length > melhor.length) melhor = viz;
    });
    if (melhor.length < 2) return null;
    return { lat: melhor.reduce((s, p) => s + p.lat, 0) / melhor.length, lng: melhor.reduce((s, p) => s + p.lng, 0) / melhor.length, n: melhor.length };
  }

  /** O ponto de um lugar: o marcado, o aprendido ou o GPS do único lançamento que tem. */
  function pontoDe(c) {
    if (temPonto(c)) return c;
    return aprenderPonto(c.usos) || c.usos.find(x => temPonto(x) && !x.gpsDaFoto) || null;
  }

  async function indice() {
    if (cache) return cache;
    const todosGuardados = await carregar();
    const chavesDe = (g) => new Set([normalizar(g.nome)].concat((g.apelidos || []).map(normalizar)).filter(Boolean));
    // v18: os excluídos (os lançamentos de antes não trazem o lugar de volta) e os juntados (os lançamentos vão para o outro)
    const exc = todosGuardados.filter(g => g.excluido).map(g => Object.assign({}, g, { chaves: chavesDe(g) }));
    const gs = todosGuardados.filter(g => !g.excluido).map(g => Object.assign({}, g, {
      guardado: true, usos: [], chaves: chavesDe(g), apel: new Set((g.apelidos || []).map(normalizar).filter(Boolean))
    }));
    const porCnpj = new Map();
    gs.forEach((g) => { g.online = ehOnline(g); if (g.cnpj && !g.online) porCnpj.set(g.cnpj, g); });
    const maisUsado = (l) => l.slice().sort((a, b) => b.usos.length - a.usos.length)[0];
    // v24: a pessoa desmarcou "loja online" numa conhecida (ex.: Amazon física): os lançamentos com esse nome vão para a física
    const desmarcadas = new Set(todosGuardados.filter(g => g.online === false && !g.excluido).map(g => g.categoria + '|' + normalizar(g.nome)));
    for (const u of await usos()) {
      if (u.tipo === 'lanc') {
        u.on = u.online === true || (u.online !== false && conhecidaOnline(u.nome) && !desmarcadas.has(u.cat + '|' + u.chave));
        if (u.on) { u.lat = null; u.lng = null; u.endereco = ''; }
      } else u.on = false;
      let g = u.cnpj && !u.on ? porCnpj.get(u.cnpj) : null;
      if (!g) {
        const x = exc.find(e => e.categoria === u.cat && e.chaves.has(u.chave) && (!u.endereco || !e.endereco || mesmoEndereco(u.endereco, e.endereco)));
        if (x && x.juntadoEm) g = gs.find(y => y.id === x.juntadoEm) || null;
        else if (x && (u.quando || 0) <= (x.alteradoEm || 0)) continue; // excluído pela pessoa
      }
      if (!g) {
        const cands = gs.filter(x => x.categoria === u.cat && x.chaves.has(u.chave) && (!u.cnpj || !x.cnpj || u.on) && !!x.online === !!u.on); // v24: online com online
        const porApelido = cands.filter(x => x.apel && x.apel.has(u.chave)); // juntado pela pessoa: vale sempre
        if (porApelido.length) g = porApelido[0];
        else if (cands.length) {
          if (u.endereco) {
            // v18: o mesmo nome em outro endereço é outro lugar (ex.: duas lojas da mesma rede); o GPS não separa mais
            g = cands.find(c => c.endereco && mesmoEndereco(c.endereco, u.endereco)) || null;
            if (!g) { const sem = cands.filter(c => !c.endereco); if (sem.length) g = maisUsado(sem); }
          } else if (cands.length === 1) {
            g = cands[0];
          } else {
            // várias lojas com o mesmo nome e o lançamento sem endereço: a mais perto pelo GPS, senão a mais usada
            if (temPonto(u) && !u.gpsDaFoto) {
              const perto = cands.map((c) => { const p = pontoDe(c); return { c, d: p ? distancia(u, p) : null }; })
                .filter(z => z.d !== null && z.d <= 1000).sort((a, b) => a.d - b.d);
              if (perto.length) g = perto[0].c;
            }
            if (!g) g = maisUsado(cands);
          }
        }
      }
      if (!g) {
        let id = u.cnpj && !u.on ? 'c:' + u.cnpj : 'v:' + u.cat + ':' + u.chave + (u.on && !conhecidaOnline(u.nome) ? ':online' : '');
        if (gs.some(x => x.id === id)) { let n = 2; while (gs.some(x => x.id === id + ':' + n)) n++; id += ':' + n; }
        g = { id, nome: u.nome, categoria: u.cat, cnpj: u.on ? '' : (u.cnpj || ''), endereco: u.endereco || '', lat: null, lng: null,
          favorito: null, apelidos: [], guardado: false, usos: [], chaves: new Set([u.chave]), online: !!u.on };
        gs.push(g);
        if (u.cnpj && !u.on) porCnpj.set(u.cnpj, g);
      } else {
        if (u.cnpj && !g.cnpj && !g.online) { g.cnpj = u.cnpj; porCnpj.set(u.cnpj, g); }
        if (!g.endereco && u.endereco && !g.online) g.endereco = u.endereco; // aprende o endereço
        g.chaves.add(u.chave);
      }
      g.usos.push(u);
    }
    gs.forEach((g) => {
      const us = g.usos;
      g.qtd = us.length;
      g.ultima = us.length ? us[us.length - 1].data : '';
      if (!g.guardado && us.length) {
        g.nome = us[us.length - 1].nome; // o nome mais recente
        const conta = {};
        us.forEach((u) => { conta[u.cat] = (conta[u.cat] || 0) + 1; });
        g.categoria = Object.keys(conta).sort((a, b) => conta[b] - conta[a])[0];
      }
      if (g.online) { // v24: loja online: sem endereço e sem ponto (nunca "Você está aqui")
        g.lat = null; g.lng = null; g.endereco = ''; g.pontoAprendido = false;
      } else {
        if (!temPonto(g)) {
          const p = aprenderPonto(us);
          if (p) { g.lat = p.lat; g.lng = p.lng; g.pontoAprendido = true; }
        }
        if (!g.endereco) { const e = us.slice().reverse().find(u => u.endereco); g.endereco = e ? e.endereco : ''; }
      }
      g.fav = g.favorito === true || (g.favorito !== false && g.qtd > 3);
      g.nomes = Array.from(new Set(us.map(u => u.nome))).filter(n => normalizar(n) !== normalizar(g.nome));
    });
    cache = gs.filter(g => g.qtd > 0 || g.guardado);
    return cache;
  }

  function ordenar(lista) {
    return lista.slice().sort((a, b) => (b.fav - a.fav) || (b.qtd - a.qtd) || String(b.ultima).localeCompare(String(a.ultima)) || a.nome.localeCompare(b.nome));
  }
  async function daCategoria(cat) { return ordenar((await indice()).filter(g => g.categoria === cat)); }
  async function porId(id) { return (await indice()).find(g => g.id === id) || null; }
  /** O lugar com ponto mais perto (até 150 m) do GPS, da categoria. */
  async function perto(pos, cat) {
    if (!temPonto(pos)) return null;
    const l = (await indice()).filter(g => (!cat || g.categoria === cat) && temPonto(g)).map(g => ({ g, d: distancia(pos, g) }))
      .filter(x => x.d <= Math.max(RAIO, Math.min(400, (pos.precisao || 0)))).sort((a, b) => a.d - b.d);
    return l[0] || null;
  }
  /** v27: "Piraju - SP": a cidade do lançamento (com endereço) mais perto desse dia, até 45 dias (para procurar uma loja sem o GPS). */
  async function cidadeDoDia(ms) {
    let melhor = '';
    let dif = 45 * 86400000;
    (await Banco.todos('lancamentos')).forEach((l) => {
      if (l.excluirPendente || !l.endereco || l.online === true) return;
      const d = Math.abs((l.dataHora || l.criadoEm || 0) - ms);
      if (d >= dif) return;
      const m = String(l.endereco).replace(/\b\d{5}-?\d{3}\b/g, '').replace(/,?\s*Brasil\s*$/i, '').replace(/[\s,]+$/, '').match(/([^,\-–]+?)\s*[-–,]\s*([A-Z]{2})$/);
      if (m && m[1].trim().length > 2 && !/\d/.test(m[1])) { melhor = m[1].trim() + ' - ' + m[2]; dif = d; }
    });
    return melhor;
  }
  async function doNome(nome, cat) {
    const k = normalizar(nome);
    if (!k) return [];
    return (await indice()).filter(g => (!cat || g.categoria === cat) && g.chaves.has(k));
  }

  /** Guarda (cria ou atualiza) um lugar corrigido pela pessoa. */
  async function guardar(g, mudancas) {
    const lista = (await carregar()).slice();
    let x = g.guardado ? lista.find(y => y.id === g.id) : null;
    if (!x) {
      x = { id: novoIdLugar(), nome: g.nome, categoria: g.categoria, endereco: g.endereco || '', lat: g.pontoAprendido ? null : (g.lat != null ? g.lat : null),
        lng: g.pontoAprendido ? null : (g.lng != null ? g.lng : null), cnpj: g.cnpj || '', favorito: g.favorito != null ? g.favorito : null,
        apelidos: (g.nomes || []).slice(0, 10), pontoManual: false };
      lista.push(x);
    }
    Object.assign(x, mudancas || {}, { alteradoEm: Date.now(), sync: 'pendente' });
    x.apelidos = Array.from(new Set((x.apelidos || []).filter(a => normalizar(a) && normalizar(a) !== normalizar(x.nome)))).slice(0, 10);
    await gravarGuardados(lista);
    return x;
  }

  /** Marca o ponto de um lugar (pelo nome e categoria; cria o lugar se for preciso). */
  async function marcarPontoDoNome(nome, cat, ponto) {
    if (!nome || !cat || !temPonto(ponto)) return null;
    const lista = await doNome(nome, cat);
    let g = lista.length === 1 ? lista[0] : lista.find(x => temPonto(x) && distancia(x, ponto) <= RAIO * 2) || null;
    if (!g) g = { id: '', nome, categoria: cat, endereco: '', lat: null, lng: null, cnpj: '', favorito: null, nomes: [], guardado: false };
    return guardar(g, { lat: ponto.lat, lng: ponto.lng, pontoManual: true, endereco: ponto.endereco || g.endereco || '' });
  }

  // ------------------------------------------------------------------
  //  v18: excluir, juntar e não deixar cadastrar igual (mesmo nome e mesmo endereço)
  // ------------------------------------------------------------------
  /** Exclui o lugar das listas (os lançamentos continuam, com o nome escrito neles). */
  async function excluir(id) {
    const g = await porId(id);
    if (!g) return false;
    await guardar(g, { excluido: true, apelidos: (g.apelidos || []).concat(g.nomes || []) });
    return true;
  }
  /** Junta o lugar "deId" no "paraId": os lançamentos de um passam a contar no outro; nada é apagado. */
  async function juntar(deId, paraId) {
    const de = await porId(deId);
    const para = await porId(paraId);
    if (!de || !para || de.id === para.id) return false;
    const nomes = [de.nome].concat(de.apelidos || [], de.nomes || []);
    const destino = await guardar(para, { apelidos: (para.apelidos || []).concat(para.nomes || [], nomes),
      endereco: para.endereco || de.endereco || '', favorito: para.favorito != null ? para.favorito : (de.favorito === true ? true : null) });
    invalidar();
    const de2 = await porId(deId);
    if (de2) await guardar(de2, { excluido: true, juntadoEm: destino.id, apelidos: nomes });
    invalidar();
    return destino;
  }
  /**
   * Antes de cadastrar (ou salvar) um lugar: { igual: g } quando já existe um com o mesmo nome e o mesmo endereço
   * (ou a menos de 50 m, ou os dois sem endereço); { parecido: g } quando o nome é parecido no mesmo lugar, ou é o
   * mesmo nome e um dos dois não tem endereço. Sem problema: null.
   */
  async function checarNovo({ nome, cat, endereco = '', ponto = null, excetoId = '', online = false }) {
    // v24: a loja online e a física com o mesmo nome podem existir juntas (ex.: Casas Bahia)
    const lista = (await indice()).filter(g => g.categoria === cat && g.id !== excetoId && !!g.online === !!online);
    const k = normalizar(nome);
    if (!k) return null;
    const perto = (g) => !!(ponto && temPonto(ponto) && temPonto(g) && distancia(ponto, g) <= 50);
    const mesmoLugar = (g) => (endereco && g.endereco && mesmoEndereco(endereco, g.endereco)) || perto(g);
    for (const g of lista) {
      const igualNome = g.chaves && g.chaves.has(k);
      if (igualNome && (mesmoLugar(g) || (!endereco && !g.endereco && !perto(g) && !(ponto && temPonto(g))))) return { igual: g };
    }
    for (const g of lista) {
      const igualNome = g.chaves && g.chaves.has(k);
      if (igualNome && (!endereco || !g.endereco)) return { parecido: g };
      if (!igualNome && parecidos(nome, g.nome) && mesmoLugar(g)) return { parecido: g };
    }
    return null;
  }
  /** O aviso de "já existe" / "é o mesmo?". Devolve 'usar' (usar o que já existe), 'cadastrar' ou null (voltar). */
  async function perguntarDuplicado(r, nomeNovo, info) {
    const g = r.igual || r.parecido;
    const caixa = `<div class="dlg-lugar"><b>${g.fav ? '⭐ ' : ''}${esc(g.nome)}</b>${g.endereco ? `<small>${esc(g.endereco)}</small>` : '<small>sem endereço</small>'}</div>`;
    const tipo = info.singular.toLowerCase();
    const artigo = info.k === 'oficina' || info.feminino ? 'a' : 'o'; // v21: "localização" (feminino)
    if (r.igual) {
      return App().escolher(`<h2 class="aviso">⚠️ ${artigo === 'a' ? 'Essa' : 'Esse'} ${esc(tipo)} já existe</h2>${caixa}` +
        '<p>Não dá para cadastrar outra localização com o <b>mesmo nome</b> e o <b>mesmo endereço</b>.</p>', [
        { valor: null, texto: 'Voltar' },
        { valor: 'usar', texto: 'Usar ' + (artigo === 'a' ? 'essa' : 'esse'), classe: 'primario' }
      ], { html: true });
    }
    return App().escolher(`<h2>É ${artigo} mesm${artigo} ${esc(tipo)}?</h2><p>Você escreveu <b>“${esc(nomeNovo)}”</b>. Já existe:</p>${caixa}`, [
      { valor: 'usar', texto: `É ${artigo} mesm${artigo}: usar “${g.nome}”`, classe: 'primario' },
      { valor: 'cadastrar', texto: `É outr${artigo}: cadastrar “${nomeNovo}”` }
    ], { html: true, coluna: true });
  }

  // ------------------------------------------------------------------
  //  Sincronização (o servidor guarda os lugares de cada conta)
  // ------------------------------------------------------------------
  /** v27: o que falta enviar (vai junto com o resto, num pedido só). */
  async function prepararEnvio({ enviar = true } = {}) {
    if (!enviar) return [];
    return (await carregar()).filter(x => x.sync === 'pendente').map(x => { const o = Object.assign({}, x); delete o.sync; return o; });
  }
  /** v27: a resposta do servidor (a lista da conta) entra aqui; o que mudou durante o envio continua na fila. */
  async function aplicarResposta(r) {
    const doServidor = new Map((r.lugares || []).map(x => [x.id, x]));
    const atual = await carregar();
    const novo = [];
    const vistos = new Set();
    atual.forEach((x) => {
      const s = doServidor.get(x.id);
      vistos.add(x.id);
      if (!s) { novo.push(x); return; } // ainda não chegou ao servidor
      if (x.sync === 'pendente' && (x.alteradoEm || 0) > (s.alteradoEm || 0)) { novo.push(x); return; } // mudou durante o envio
      novo.push(Object.assign({}, s, { sync: 'ok' }));
    });
    doServidor.forEach((s, id) => { if (!vistos.has(id)) novo.push(Object.assign({}, s, { sync: 'ok' })); });
    if (JSON.stringify(novo) !== JSON.stringify(atual)) await gravarGuardados(novo); // (igual: não refaz as contas dos lugares)
  }
  async function sincronizar({ enviar = true } = {}) {
    const corpo = await prepararEnvio({ enviar });
    let r;
    try {
      r = await Api.chamar('lugares', { lugares: corpo }, { tempoMs: 30000 });
    } catch (e) {
      if (e && e.codigo === 'acao_desconhecida') return { antigo: true }; // servidor ainda na v11
      throw e;
    }
    await aplicarResposta(r);
    return { enviados: corpo.length };
  }
  async function pendentes() { return (await carregar()).filter(x => x.sync === 'pendente').length; }

  // ------------------------------------------------------------------
  //  Mapa para marcar o lugar (Leaflet + OpenStreetMap)
  // ------------------------------------------------------------------
  let M = null; // { mapa, resolver, relogio, ultimo }
  function mapaAberto() { return !!M; }
  // V16: registro do que aconteceu no mapa (vai junto no pedido do 🐞, para achar o problema em celulares mais lentos)
  const DIAG = [];
  let diagInicio = 0;
  function diag(msg) {
    const t = diagInicio ? ((Date.now() - diagInicio) / 1000).toFixed(1) + 's' : '';
    DIAG.push(`${t} ${msg}`);
    if (DIAG.length > 40) DIAG.shift();
  }
  function diagnostico() {
    if (!diagInicio || Date.now() - diagInicio > 60 * 60000) return '';
    return DIAG.join('\n');
  }

  function fecharMapa(resultado) {
    if (!M) return;
    const { resolver } = M;
    clearTimeout(M.relogio);
    clearInterval(M.vigia);
    if (M.obs) { try { M.obs.disconnect(); } catch (e) { /* segue */ } }
    diag('fechou' + (resultado ? ' (usou o ponto)' : ''));
    try { M.mapa.remove(); } catch (e) { /* já removido */ }
    M = null;
    $('mapa-lugar').classList.add('oculto');
    document.body.classList.remove('sem-rolagem');
    if (typeof travarZoomDaPagina === 'function') travarZoomDaPagina(false, 'mapa');
    if (App().fecharCamada) App().fecharCamada(); // tira a entrada do histórico (se o "voltar" já não tirou)
    resolver(resultado || null);
  }

  /** Abre o mapa. Devolve { lat, lng, endereco } ou null. */
  function escolherNoMapa({ lat = null, lng = null, titulo = 'Marcar o lugar', sub = '', botao = 'Usar este lugar', dica = '' } = {}) {
    if (M) fecharMapa(null);
    return new Promise((resolver) => {
      if (typeof L === 'undefined') { toast('O mapa não carregou. Confira a internet e tente de novo.'); resolver(null); return; }
      $('ml-titulo').textContent = titulo;
      $('ml-sub').textContent = sub;
      $('ml-usar').textContent = botao; // V14: "Cadastrar o posto aqui"
      $('ml-dica').textContent = dica || 'Arraste o mapa até o alfinete ficar em cima do lugar, ou toque no lugar. Dá para aumentar com dois dedos.';
      $('ml-end').textContent = 'Arraste o mapa…';
      $('ml-gps').innerHTML = ''; // VX2
      $('mapa-lugar').classList.remove('oculto');
      document.body.classList.add('sem-rolagem');
      if (typeof travarZoomDaPagina === 'function') travarZoomDaPagina(true, 'mapa');
      if (App().abrirCamada) App().abrirCamada('mapa');
      const temInicio = lat != null && lng != null;
      DIAG.length = 0;
      diagInicio = Date.now();
      const caixa = $('ml-mapa');
      diag(`abriu (${caixa.clientWidth}x${caixa.clientHeight}, ${navigator.userAgent.replace(/^.*?\(|\).*$/g, '').slice(0, 60)})`);
      const mapa = L.map('ml-mapa', { zoomControl: false, attributionControl: true }).setView(temInicio ? [lat, lng] : [-15.78, -47.93], temInicio ? 17 : 4);
      const camada = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(mapa);
      let errosTile = 0;
      camada.on('tileerror', () => { errosTile++; if (errosTile <= 3) diag('erro ao baixar um pedaço do mapa'); });
      mapa.attributionControl.setPrefix(false);
      M = { mapa, resolver, relogio: null, ultimo: null, buscando: false, vigia: null, obs: null };
      // V16: o texto nunca fica só em "…": mostra as coordenadas na hora e o endereço quando chegar
      mapa.on('movestart', () => { $('ml-end').textContent = 'Procurando o endereço…'; });
      mapa.on('move', () => { if (M) M.ultMov = Date.now(); mostrarCoordenadas(); });
      mapa.on('moveend', () => buscarEnderecoDoCentro());
      mapa.on('click', (e) => { if (e && e.latlng) mapa.panTo(e.latlng); }); // V14: tocar no lugar leva o alfinete até lá
      // V16: em celular mais lento, a tela do mapa termina de abrir depois: o mapa se redesenha quando o tamanho muda
      const ajustar = (motivo) => {
        if (!M || M.mapa !== mapa) return;
        const w = caixa.clientWidth;
        const h = caixa.clientHeight;
        if (!w || !h) return;
        if (M.tam !== w + 'x' + h) { M.tam = w + 'x' + h; diag(`tamanho ${M.tam} (${motivo})`); }
        mapa.invalidateSize({ pan: false });
      };
      [120, 400, 1000, 2500].forEach(ms => setTimeout(() => ajustar(ms + 'ms'), ms));
      if (typeof ResizeObserver !== 'undefined') { M.obs = new ResizeObserver(() => ajustar('mudou')); M.obs.observe(caixa); }
      setTimeout(() => { if (M && M.mapa === mapa) buscarEnderecoDoCentro(); }, 150);
      // vigia: se o endereço ficou para trás (o mapa parou sem avisar), busca de novo
      M.vigia = setInterval(() => {
        if (!M || M.mapa !== mapa || M.buscando || Date.now() - (M.ultMov || 0) < 1500) return;
        const c = mapa.getCenter();
        if (!M.ultimo || Math.abs(M.ultimo.lat - c.lat) > 1e-6 || Math.abs(M.ultimo.lng - c.lng) > 1e-6) { diag('vigia: buscando de novo'); buscarEnderecoDoCentro(0); }
      }, 2000);
      if (!temInicio) irParaOndeEstou(true);
    });
  }
  async function irParaOndeEstou(silencioso) {
    if (!M) return;
    if (!silencioso) toast('Buscando a sua localização…', 2000);
    const t0 = Date.now();
    const pos = await App().obterLocalizacao(12000);
    if (!M) return;
    diag(pos ? `GPS em ${((Date.now() - t0) / 1000).toFixed(1)}s` : 'GPS não respondeu');
    if (!pos) { if (!silencioso) Permissoes.caixaGps($('ml-gps'), (p) => { if (M) M.mapa.setView([p.lat, p.lng], 18, { animate: false }); }); return; } // VX2: o motivo e o botão, em cima do mapa
    $('ml-gps').innerHTML = '';
    M.mapa.setView([pos.lat, pos.lng], 18, { animate: false });
  }
  const textoCoord = (c) => `📍 ${c.lat.toFixed(5)}, ${c.lng.toFixed(5)}`;
  function mostrarCoordenadas() {
    if (!M) return;
    const mapa = M.mapa;
    if (mapa.getZoom() < 14) { $('ml-end').textContent = 'Aproxime o mapa do lugar'; return; }
    $('ml-end').textContent = textoCoord(mapa.getCenter()) + ' · procurando o endereço…';
  }
  /** V16: o endereço do ponto pelo serviço do OpenStreetMap (o mesmo do mapa), direto do celular. Plano B. */
  async function enderecoOSM(lat, lng) {
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const rel = setTimeout(() => { if (ctl) ctl.abort(); }, 8000);
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1&accept-language=pt-BR`,
        { signal: ctl ? ctl.signal : undefined, headers: { Accept: 'application/json' } });
      if (!r.ok) return '';
      const j = await r.json();
      const a = (j && j.address) || {};
      const rua = [a.road || a.pedestrian || a.footway || '', a.house_number || ''].filter(Boolean).join(', ');
      const bairro = a.suburb || a.neighbourhood || a.quarter || '';
      const cidade = a.city || a.town || a.village || a.municipality || '';
      const uf = (a['ISO3166-2-lvl4'] || '').replace(/^BR-/, '');
      const t = [rua, bairro, [cidade, uf].filter(Boolean).join(' - ')].filter(Boolean).join(', ');
      return t || String((j && j.display_name) || '').split(',').slice(0, 4).join(',').trim();
    } catch (e) {
      return '';
    } finally {
      clearTimeout(rel);
    }
  }
  function buscarEnderecoDoCentro(espera = 650) {
    if (!M) return;
    clearTimeout(M.relogio);
    const mapa = M.mapa;
    M.relogio = setTimeout(async () => {
      if (!M || M.mapa !== mapa) return;
      const c = mapa.getCenter();
      const coord = textoCoord(c);
      M.ultimo = { lat: c.lat, lng: c.lng, endereco: '' };
      const atual = () => M && M.mapa === mapa && M.ultimo && M.ultimo.lat === c.lat && M.ultimo.lng === c.lng;
      if (mapa.getZoom() < 14) { $('ml-end').textContent = 'Aproxime o mapa do lugar'; return; }
      if (Sync.conexao() === 'offline') { $('ml-end').textContent = coord + ' (sem internet para o endereço)'; return; }
      $('ml-end').textContent = coord + ' · procurando o endereço…';
      M.buscando = true;
      const t0 = Date.now();
      let end = '';
      try {
        const r = await Api.chamar('endereco', { lat: c.lat, lng: c.lng }, { tempoMs: 9000 });
        end = (r && r.endereco) || '';
        diag(`endereço pelo servidor em ${((Date.now() - t0) / 1000).toFixed(1)}s${end ? '' : ' (vazio)'}`);
      } catch (e) {
        diag(`servidor não deu o endereço em ${((Date.now() - t0) / 1000).toFixed(1)}s: ${String((e && (e.codigo || e.message)) || e).slice(0, 60)}`);
      }
      if (!end && atual()) { // plano B
        const t1 = Date.now();
        end = await enderecoOSM(c.lat, c.lng);
        diag(`endereço pelo OpenStreetMap em ${((Date.now() - t1) / 1000).toFixed(1)}s${end ? '' : ' (não veio)'}`);
      }
      if (M && M.mapa === mapa) M.buscando = false;
      if (!atual()) return;
      M.ultimo.endereco = end;
      $('ml-end').textContent = end || coord + ' (endereço não encontrado; dá para usar o ponto assim mesmo)';
    }, espera);
  }
  function usarCentro() {
    if (!M) return;
    if (M.mapa.getZoom() < 14) { toast('Aproxime o mapa (com dois dedos) até ver as ruas do lugar.'); return; }
    const c = M.mapa.getCenter();
    const r = { lat: Math.round(c.lat * 1e6) / 1e6, lng: Math.round(c.lng * 1e6) / 1e6, endereco: M.ultimo && M.ultimo.lat === c.lat ? M.ultimo.endereco : '' };
    fecharMapa(r);
  }

  // ------------------------------------------------------------------
  //  "Qual Mercado Nicolau Max?" (o mesmo nome em lugares diferentes, sem o GPS para decidir)
  // ------------------------------------------------------------------
  /** Devolve o lugar escolhido, 'mapa' (marcar outro lugar), 'nao-sei' ou null (voltou). */
  function perguntarQual(nome, opcoes) {
    return new Promise((ok) => {
      const op = opcoes.map((g, i) => {
        const u = infoCat(g.categoria);
        const quando = g.ultima ? (g.qtd === 1 ? ` · em ${dataBR(g.ultima)}` : ` · a última em ${dataBR(g.ultima)}`) : '';
        return `<label class="opcao-lugar${i === 0 ? ' marcada' : ''}"><input type="radio" name="ql" value="${i}"${i === 0 ? ' checked' : ''}>` +
          `<span><b>${esc(g.endereco || g.nome)}</b><small>${g.qtd} ${g.qtd === 1 ? u.um : u.varios}${quando}</small></span></label>`;
      }).join('');
      App().abrirDialogo(`<div class="fundo-dialogo"><div class="dialogo" role="dialog"><h2>Qual ${esc(nome)}?</h2>` +
        `<p class="dica">Você já lançou ${opcoes.length === 2 ? 'dois' : opcoes.length} lugares com esse nome. Qual foi este?</p>${op}` +
        '<label class="opcao-lugar"><input type="radio" name="ql" value="mapa"><span><b>🗺️ Outra localização</b><small>marcar no mapa</small></span></label>' +
        '<label class="opcao-lugar"><input type="radio" name="ql" value="nao-sei"><span><b>Não sei</b><small>fica só o nome (o mapa procura pelo nome)</small></span></label>' +
        '<div class="botoes"><button class="botao" type="button" id="ql-voltar">Voltar</button><button class="botao primario" type="button" id="ql-ok">Salvar</button></div></div></div>',
      () => ok(null));
      const caixa = $('dialogo');
      caixa.querySelectorAll('input[name="ql"]').forEach((r) => {
        r.onchange = () => caixa.querySelectorAll('.opcao-lugar').forEach(l => l.classList.toggle('marcada', l.contains(caixa.querySelector('input[name="ql"]:checked'))));
      });
      $('ql-voltar').onclick = () => { App().fecharDialogo(); ok(null); };
      $('ql-ok').onclick = () => {
        const v = (caixa.querySelector('input[name="ql"]:checked') || {}).value;
        App().fecharDialogo();
        ok(v === 'mapa' || v === 'nao-sei' ? v : opcoes[Number(v)]);
      };
    });
  }

  /**
   * Na hora de salvar: o lugar pelo nome. Se o nome é de um lugar só (com o ponto), usa o ponto dele.
   * Se é de mais de um lugar e o GPS não decide, pergunta. Devolve { lat, lng, endereco? } ou null (fica como está),
   * ou false (a pessoa voltou: não salva).
   */
  async function pontoPeloNome(nome, cat, gps) {
    const lista = (await doNome(nome, cat)).filter(g => temPonto(g));
    if (!lista.length) return null;
    if ((await doNome(nome, cat)).some(g => g.online) && !lista.some(g => !g.online)) return null; // v24
    if (temPonto(gps)) {
      const p = lista.map(g => ({ g, d: distancia(gps, g) })).sort((a, b) => a.d - b.d)[0];
      if (p.d <= RAIO * 2) return null; // o GPS já está no lugar
    }
    const distintos = [];
    lista.forEach((g) => { if (!distintos.some(x => distancia(x, g) <= RAIO * 2)) distintos.push(g); });
    if (distintos.length === 1) return temPonto(gps) ? null : { lat: distintos[0].lat, lng: distintos[0].lng };
    const r = await perguntarQual(nome, distintos.sort((a, b) => b.qtd - a.qtd));
    if (r === null) return false;
    if (r === 'nao-sei') return null;
    if (r === 'mapa') {
      const m = await escolherNoMapa({ titulo: 'Marcar no mapa', sub: nome, lat: gps && gps.lat, lng: gps && gps.lng });
      return m ? { lat: m.lat, lng: m.lng, endereco: m.endereco, mapa: true } : false;
    }
    return { lat: r.lat, lng: r.lng, endereco: r.endereco };
  }

  // ------------------------------------------------------------------
  //  Chips de lugares nos formulários (posto do abastecimento; lugares da categoria no lançamento)
  // ------------------------------------------------------------------
  /** HTML: "Você está no X" (pelo GPS) + os lugares (favoritos primeiro) + "+ Outro". */
  function chipsHtml({ lista, marcado, detectado, rotulo, outro }) {
    let h = '';
    if (detectado) {
      h += `<div class="posto-detectado" data-lugar="${esc(detectado.g.id)}"><span class="pd-ic" aria-hidden="true">📍</span><div class="pd-tx"><b>Você está no ${esc(detectado.g.nome)}</b>` +
        `<small>${esc([detectado.g.endereco, textoDistancia(detectado.d)].filter(Boolean).join(' · '))}</small></div><span class="pd-ok" aria-hidden="true">✓</span></div>`;
    }
    const mostrar = lista.slice(0, 6);
    if (mostrar.length) {
      h += `<span class="rotulo-lugares">${esc(rotulo)}</span><div class="chips-lugares">` +
        mostrar.map(g => `<button class="chip-lugar${marcado && marcado === g.id ? ' marcado' : ''}" type="button" data-lugar="${esc(g.id)}">${g.fav ? '⭐ ' : ''}${esc(g.nome)}</button>`).join('') +
        (outro ? `<button class="chip-lugar outro" type="button" data-lugar-outro="1">${esc(outro)}</button>` : '') + '</div>';
    }
    return h;
  }

  /** O chip tocado é de um lugar sem ponto: "Você está no X agora?" (guarda o ponto pelo GPS). */
  async function talvezGuardarPonto(g) {
    if (!g || temPonto(g) || g.online) return null; // v24: loja online não tem lugar
    const r = await App().escolher(`Você está no ${g.nome} agora? Ele ainda não foi marcado no mapa. Se você estiver lá, o app guarda a localização pelo GPS e, ` +
      'da próxima vez, já reconhece sozinho.', [
      { valor: 'sim', texto: '📍 Estou lá, guardar a localização', classe: 'primario' },
      { valor: 'nao', texto: 'Não estou lá agora' }
    ]);
    if (r !== 'sim') return null;
    toast('Buscando a sua localização…', 2500);
    const pos = await Permissoes.gpsPedido(15000); // VX2: (se não deu, o app diz o motivo e mostra o botão que permite)
    if (!pos) return null;
    let endereco = '';
    try { endereco = (await Api.chamar('endereco', { lat: pos.lat, lng: pos.lng }, { tempoMs: 12000 })).endereco || ''; } catch (e) { /* sem endereço */ }
    await guardar(g, { lat: pos.lat, lng: pos.lng, pontoManual: true, endereco: g.endereco || endereco });
    toast(`Localização do ${g.nome} guardada 📍`);
    return pos;
  }

  // ------------------------------------------------------------------
  //  Telas: Meus lugares e um lugar
  // ------------------------------------------------------------------
  const T = { cat: 'posto', id: null, alterado: false, ponto: null };
  function ehTela(n) { return TELAS.includes(n); }

  async function preparar(tela, dados) {
    if (tela === 'lugares') return renderLista(dados || {});
    if (tela === 'lugar') return renderLugar(dados || {});
    return false;
  }
  async function ir(tela, dados = {}) {
    if (!(await preparar(tela, dados))) { toast('Esta localização não existe mais.'); return; }
    App().mostrarTela(tela, { dados });
  }
  async function mostrar(tela, dados) {
    if (!(await preparar(tela, dados))) { history.back(); return; }
    App().mostrarTela(tela, { empilhar: false, dados: dados || {} });
  }
  async function podeSair() {
    if (App().telaAtual() === 'lugar' && T.alterado) {
      const ok = await App().confirmar('Descartar as alterações desta localização?', 'Descartar', 'Continuar editando');
      if (ok) T.alterado = false;
      return ok;
    }
    return true;
  }
  async function aoSincronizar() {
    invalidar();
    if (App().telaAtual() === 'lugares') renderLista(App().dadosTela() || {});
  }

  async function categoriasComLugares() {
    const todos = await indice();
    const conta = {};
    todos.forEach((g) => { conta[g.categoria] = (conta[g.categoria] || 0) + 1; });
    const ordem = ['posto', 'oficina'].concat(Object.keys(conta).filter(k => k !== 'posto' && k !== 'oficina').sort());
    return ordem.map(k => ({ k, n: conta[k] || 0 })).filter(x => x.n || x.k === 'posto' || x.k === 'oficina');
  }

  async function renderLista(dados) {
    if (dados.cat) T.cat = dados.cat;
    const cats = await categoriasComLugares();
    if (!cats.some(c => c.k === T.cat)) T.cat = cats[0] ? cats[0].k : 'posto';
    const lista = await daCategoria(T.cat);
    const info = infoCat(T.cat);
    let h = '<div class="cats" role="tablist">' + cats.map(c => { const i = infoCat(c.k); return `<button type="button" role="tab" class="cat${c.k === T.cat ? ' ativa' : ''}" data-cat="${esc(c.k)}">${i.ic} ${esc(i.nome)} ${c.n}</button>`; }).join('') + '</div>';
    h += '<p class="nota-lugares">Toque numa localização para mudar o nome ou o endereço, <b>juntar com outra</b> (quando a mesma aparece duas vezes) ou <b>excluir</b>. ' +
      'Uma localização vira favorita ⭐ sozinha quando tem mais de 3 lançamentos.</p>';
    const linha = (g) => {
      const u = infoCat(g.categoria);
      const meta = `${g.qtd} ${g.qtd === 1 ? u.um : u.varios}${g.ultima ? (g.qtd === 1 ? ' · em ' : (u.k === 'oficina' ? ' · a última em ' : ' · o último em ')) + dataBR(g.ultima) : ''}`;
      const situ = g.online ? '<span class="ok online">🌐 Loja online · sem endereço</span>' // v24
        : temPonto(g) ? `<span class="ok">📍 ${esc(g.endereco || 'Marcada no mapa')}</span>`
        : g.endereco ? `<span>${esc(g.endereco)}</span> · <span class="sem">sem o ponto no mapa</span>` : '<span class="sem">⚠️ Ainda não marcada no mapa</span>';
      return `<div class="lugar" data-abrir-lugar="${esc(g.id)}" role="button" tabindex="0">` +
        `<button type="button" class="estrela${g.fav ? '' : ' vazia'}" data-estrela="${esc(g.id)}" aria-label="${g.fav ? 'Tirar dos favoritos' : 'Pôr nos favoritos'}">${g.fav ? '⭐' : '☆'}</button>` +
        `<div class="lt"><b>${esc(g.nome)}</b><small>${meta}</small><small>${situ}</small></div>` +
        (temPonto(g) || g.online ? '<span class="seta" aria-hidden="true">›</span>' : `<button class="botao pequeno" type="button" data-marcar-lugar="${esc(g.id)}">📍 Marcar</button>`) + '</div>';
    };
    const favs = lista.filter(g => g.fav);
    const outros = lista.filter(g => !g.fav);
    if (!lista.length) h += `<div class="vazio">Nenhuma localização de ${esc(info.nome.toLowerCase())} ainda. Eles aparecem aqui conforme você lança.</div>`;
    if (favs.length) h += '<div class="secao-lugares">Favoritos</div>' + favs.map(linha).join('');
    // v24: "Os compras que você já usou" ficava errado nas categorias: posto e oficina continuam com o nome; as outras, "Localizações"
    const tituloOutros = info.k === 'posto' ? (favs.length ? 'Outros postos' : 'Os postos') + ' que você já usou'
      : info.k === 'oficina' ? (favs.length ? 'Outras oficinas' : 'As oficinas') + ' que você já usou'
      : (favs.length ? 'Outras localizações' : 'Localizações') + ' de ' + info.nome.toLowerCase() + ' que você já usou';
    if (outros.length) h += `<div class="secao-lugares">${esc(tituloOutros)}</div>` + outros.map(linha).join('');
    $('lg-corpo').innerHTML = h;
    return true;
  }

  function miniMapa(g) {
    const el = $('lu-mapa');
    if (!el) return;
    if (T.mini) { try { T.mini.remove(); } catch (e) { /* já removido */ } T.mini = null; }
    if (!temPonto(g) || typeof L === 'undefined') { el.classList.add('oculto'); return; }
    el.classList.remove('oculto');
    const m = L.map(el, { zoomControl: false, attributionControl: true, dragging: false, touchZoom: false, scrollWheelZoom: false, doubleClickZoom: false, boxZoom: false, keyboard: false })
      .setView([g.lat, g.lng], 16);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(m);
    m.attributionControl.setPrefix(false);
    T.mini = m;
    setTimeout(() => { try { m.invalidateSize(); } catch (e) { /* fechou */ } }, 150);
  }

  // ------------------------------------------------------------------
  //  v23: o app aprende o estabelecimento pela nota.
  //  Cada vendedor vira uma "ficha" com o que veio nas notas dele: CPF/CNPJ, nome e endereço.
  //  Qualquer um desses dados numa nota nova reconhece a pessoa (o documento vale mais que o nome;
  //  o endereço sozinho só decide quando todo mundo daquele endereço é o mesmo lugar).
  //  As 2 últimas notas da ficha com o mesmo estabelecimento: da 3ª em diante ele vem sozinho (e a categoria, se as 2 forem iguais).
  //  Um CPF que aparece com nomes diferentes não é de um vendedor (ex.: o CPF da própria pessoa na nota): não conta.
  // ------------------------------------------------------------------
  const GENERICOS = /^(mercado|supermercado|minimercado|mini|feira|feirante|posto|padaria|farmacia|drogaria|loja|restaurante|bar|lanchonete|acougue|hortifruti|sacolao|quitanda|comercio|comercial|empresa|cliente|consumidor|vendedor|cupom|nota|fiscal|de|da|do|dos|das|e)$/;
  /** O nome que reconhece o vendedor: nome completo (2 palavras ou mais), sem números, sem "Ltda" e sem ser só palavras gerais. */
  function chaveNomeNota(t) {
    const x = normalizar(t).replace(/\d+/g, ' ').replace(/\b(mei|cpf|cnpj)\b/g, ' ').replace(/\s+/g, ' ').trim();
    const palavras = x.split(' ').filter(p => p.length >= 2);
    if (palavras.length < 2 || palavras.join('').length < 8) return '';
    if (palavras.every(p => GENERICOS.test(p))) return '';
    return palavras.join(' ');
  }
  function docDe(l) { const d = String(l.notaDoc || '').replace(/\D/g, ''); return d.length === 11 || d.length === 14 ? d : ''; }
  function mascararDoc(d) {
    d = String(d || '');
    if (d.length === 11) return `CPF ***.${d.slice(3, 6)}.${d.slice(6, 9)}-**`;
    if (d.length === 14) return `CNPJ ${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
    return '';
  }
  const quandoL = (l) => Number(l.dataHora || l.criadoEm || 0);

  /** As fichas dos vendedores (sem o lançamento "fora", que está sendo reconhecido agora). */
  async function fichas(fora) {
    const todos = (await Banco.todos('lancamentos')).filter(l => !l.excluirPendente && l.id !== fora && l.status !== 'aguardando_ia' &&
      String(l.estabelecimento || '').trim() && (l.notaNome || l.notaDoc) && !l.fichaEsquecida).sort((a, b) => quandoL(a) - quandoL(b));
    const nomesPorCpf = new Map();
    todos.forEach((l) => {
      const d = docDe(l);
      if (d.length !== 11) return;
      if (!nomesPorCpf.has(d)) nomesPorCpf.set(d, new Set());
      const k = chaveNomeNota(l.notaNome);
      if (k) nomesPorCpf.get(d).add(k);
    });
    const cpfRuim = new Set(Array.from(nomesPorCpf).filter(([, n]) => n.size > 1).map(([d]) => d));
    const docOk = (l) => { const d = docDe(l); return d && !cpfRuim.has(d) ? d : ''; };
    const pai = todos.map((_, i) => i);
    const docRaiz = todos.map(l => docOk(l));
    const raiz = (i) => (pai[i] === i ? i : (pai[i] = raiz(pai[i])));
    const juntar = (a, b, porNome) => {
      a = raiz(a); b = raiz(b);
      if (a === b) return;
      if (porNome && docRaiz[a] && docRaiz[b] && docRaiz[a] !== docRaiz[b]) return; // documentos diferentes: são vendedores diferentes
      pai[b] = a;
      if (!docRaiz[a]) docRaiz[a] = docRaiz[b];
    };
    const porDoc = new Map();
    todos.forEach((l, i) => { const d = docOk(l); if (!d) return; if (porDoc.has(d)) juntar(porDoc.get(d), i, false); else porDoc.set(d, i); });
    const porNome = new Map();
    todos.forEach((l, i) => { const n = chaveNomeNota(l.notaNome); if (!n) return; if (porNome.has(n)) juntar(porNome.get(n), i, true); else porNome.set(n, i); });
    const grupos = new Map();
    todos.forEach((l, i) => { const r = raiz(i); if (!grupos.has(r)) grupos.set(r, []); grupos.get(r).push(l); });
    return Array.from(grupos.values()).map((ls) => {
      const ult = ls.slice(-2);
      const mesmo = ult.length === 2 && normalizar(ult[0].estabelecimento) === normalizar(ult[1].estabelecimento);
      const docs = [];
      const nomes = [];
      const chavesNome = new Set();
      const enderecos = [];
      const chavesEnd = new Set();
      ls.slice().reverse().forEach((l) => { // o mais novo primeiro
        const d = docOk(l);
        if (d && !docs.includes(d)) docs.push(d);
        const n = String(l.notaNome || '').trim();
        if (n && !nomes.some(x => normalizar(x) === normalizar(n))) nomes.push(n);
        const k = chaveNomeNota(n);
        if (k) chavesNome.add(k);
        const e = String(l.notaEndereco || '').trim();
        const ke = e ? chaveEndereco(e) : '';
        if (ke && /\d/.test(ke) && !chavesEnd.has(ke)) { chavesEnd.add(ke); enderecos.push(e); }
      });
      return {
        ids: ls.map(l => l.id), qtd: ls.length, docs, nomes, chavesNome, enderecos, chavesEnd,
        estab: String(ls[ls.length - 1].estabelecimento).trim(),
        aprendido: mesmo ? String(ult[1].estabelecimento).trim() : '',
        categoria: mesmo && ult[0].categoria && ult[0].categoria === ult[1].categoria ? ult[1].categoria : '',
        renomeado: ls.some(l => normalizar(l.estabelecimento) !== normalizar(l.notaNome)),
        cpfRuim
      };
    });
  }

  /** A ficha de quem vendeu nesta nota (ou null se não der para ter certeza). */
  function reconhecer(l, lista) {
    if (!lista.length) return null;
    const ruins = lista[0].cpfRuim;
    let d = docDe(l);
    if (d && ruins.has(d)) d = '';
    const n = chaveNomeNota(l.notaNome);
    const e = l.notaEndereco ? chaveEndereco(l.notaEndereco) : '';
    const fD = d ? lista.find(f => f.docs.includes(d)) : null;
    const fN = n ? lista.find(f => f.chavesNome.has(n)) : null;
    if (fD && fN && fD !== fN) return null; // o documento é de uma pessoa e o nome de outra: não decide
    let f = fD || fN;
    if (f && d && f.docs.length && !f.docs.includes(d)) return null; // o mesmo nome, mas outro documento: outra pessoa
    if (!f && e && /\d/.test(e)) {
      const pelo = lista.filter(x => x.chavesEnd.has(e));
      const nomesAprendidos = new Set(pelo.map(x => normalizar(x.aprendido)));
      if (pelo.length && !nomesAprendidos.has('') && nomesAprendidos.size === 1 && !(d && pelo.some(x => x.docs.length && !x.docs.includes(d)))) f = pelo[0];
    }
    return f && f.aprendido ? f : null;
  }

  /**
   * v23: o lançamento que a IA acabou de ler: se o vendedor já foi reconhecido 2 vezes, o estabelecimento (e a categoria) vêm sozinhos.
   * Devolve true se mudou alguma coisa (quem chama grava e manda para o servidor).
   */
  async function aplicarAprendido(l) {
    if (!l || l.estabAprendido || l.fichaEsquecida || !(l.notaNome || l.notaDoc)) return false;
    const f = reconhecer(l, await fichas(l.id));
    if (!f) return false;
    let mudou = false;
    const antes = String(l.estabelecimento || '');
    if (normalizar(antes) !== normalizar(f.aprendido)) {
      if (!String(l.descricao || '').trim() || normalizar(l.descricao) === normalizar(antes) || normalizar(l.descricao) === normalizar(l.notaNome)) l.descricao = f.aprendido;
      l.estabelecimento = f.aprendido;
      l.estabAprendido = true;
      mudou = true;
    }
    if (f.categoria && l.categoria !== f.categoria) { l.categoria = f.categoria; l.catAprendida = true; mudou = true; }
    if (mudou) {
      // a localização é a do lugar (o endereço impresso na nota do feirante pode ser o da casa dele)
      const g = (await indice()).find(x => normalizar(x.nome) === normalizar(f.aprendido) && temPonto(x));
      if (g && (l.enderecoDe === 'nota' || l.lat == null)) {
        l.lat = g.lat; l.lng = g.lng;
        if (g.endereco) l.enderecoMapa = g.endereco;
      }
      l.alteradoEm = Date.now();
      l.sync = 'pendente';
      cache = null;
    }
    return mudou;
  }

  /** v23: o aviso embaixo do estabelecimento, enquanto a pessoa revisa: "Na nota: …" e se o app está aprendendo. */
  async function avisoDaNota(l, digitado) {
    if (!l || !(l.notaNome || l.notaDoc)) return '';
    const partes = [l.notaNome ? `<b>${esc(l.notaNome)}</b>` : '', mascararDoc(docDe(l)), esc(String(l.notaEndereco || '').split(',').slice(0, 2).join(','))].filter(Boolean);
    let html = `<span class="na-nota">🧾 Na nota: ${partes.join(' · ')}</span>`;
    const t = String(digitado || '').trim();
    if (t && normalizar(t) !== normalizar(l.notaNome) && !l.fichaEsquecida) {
      const lista = await fichas(l.id);
      const ruins = lista.length ? lista[0].cpfRuim : new Set();
      const d = docDe(l);
      const n = chaveNomeNota(l.notaNome);
      const f = (d && !ruins.has(d) ? lista.find(x => x.docs.includes(d)) : null) || (n ? lista.find(x => x.chavesNome.has(n)) : null);
      const quem = esc(primeiroNomeNota(l));
      if (f && normalizar(f.estab) === normalizar(t)) {
        html += `<div class="aprendendo ok">✨ <b>Aprendido:</b> da próxima nota ${quem ? 'de ' + quem + ' ' : ''}em diante, o app já põe <b>${esc(t)}</b> sozinho.</div>`;
      } else if (n || (d && !ruins.has(d))) {
        html += `<div class="aprendendo">📝 <b>Aprendendo:</b> se na próxima nota ${quem ? 'de ' + quem + ' ' : ''}você também usar <b>${esc(t)}</b>, da 3ª vez em diante o app já põe sozinho.</div>`;
      }
    }
    return html;
  }
  function primeiroNomeNota(l) {
    const n = String(l.notaNome || '').trim();
    if (!n) return '';
    return chaveNomeNota(n) && n.split(/\s+/).length <= 6 ? n.split(/\s+/)[0] : n.split(/\s+/).slice(0, 3).join(' ');
  }

  /** v23: "Quem vende aqui" na tela do lugar. */
  async function renderFichas(g) {
    const el = $('lu-fichas');
    if (!el) return;
    const lista = (await fichas(null)).filter(f => f.renomeado && normalizar(f.estab) === normalizar(g.nome))
      .sort((a, b) => b.qtd - a.qtd);
    T.fichas = lista;
    if (!lista.length) { el.innerHTML = ''; el.classList.add('oculto'); return; }
    el.innerHTML = '<h3>🧾 Quem vende aqui</h3><p class="sub">Aprendido das notas. Qualquer um destes dados numa nota (nome, CPF/CNPJ ou endereço) já reconhece a pessoa.</p>' +
      lista.map((f, i) => {
        const titulo = f.nomes[0] || mascararDoc(f.docs[0]) || 'Vendedor';
        const detalhes = [f.nomes[0] ? mascararDoc(f.docs[0]) : '', f.enderecos[0] || ''].filter(Boolean).join(' · ') || (f.nomes[0] ? '' : '(a nota não traz o nome)');
        const st = f.aprendido && normalizar(f.aprendido) === normalizar(g.nome)
          ? `<span class="fx-st">✓ Automático · ${f.qtd} ${f.qtd === 1 ? 'nota' : 'notas'}</span>`
          : `<span class="fx-st fx-ap">Aprendendo · ${f.qtd} ${f.qtd === 1 ? 'nota' : 'notas'} (falta 1)</span>`;
        return `<div class="ficha"><span class="ic" aria-hidden="true">👤</span><div class="tx"><b>${esc(titulo)}</b>${detalhes ? `<small>${esc(detalhes)}</small>` : ''}${st}</div>` +
          `<button class="x" type="button" data-esquecer-ficha="${i}" aria-label="Esquecer ${esc(titulo)}">✕</button></div>`;
      }).join('') + '<p class="sub">O ✕ esquece a pessoa: as próximas notas dela voltam a vir com o nome da nota.</p>';
    el.classList.remove('oculto');
  }
  async function esquecerFicha(i) {
    const f = (T.fichas || [])[i];
    if (!f) return;
    const titulo = f.nomes[0] || mascararDoc(f.docs[0]) || 'esta pessoa';
    if (!(await App().confirmar(`Esquecer ${titulo}? As próximas notas dessa pessoa voltam a vir com o nome da nota (e o app aprende de novo se você trocar 2 vezes).`, 'Esquecer', 'Cancelar'))) return;
    const agora = Date.now();
    for (const id of f.ids) {
      const l = await Banco.obter('lancamentos', id);
      if (!l) continue;
      l.fichaEsquecida = true;
      l.alteradoEm = agora;
      l.sync = 'pendente';
      await Banco.gravar('lancamentos', l);
    }
    cache = null;
    toast('Pronto: esquecido.');
    App().agendarSync(1500);
    const g = await porId(T.id);
    if (g) renderFichas(g);
  }

  // ------------------------------------------------------------------
  //  v24: lançamentos de loja online ficam sem endereço e sem ponto no mapa
  // ------------------------------------------------------------------
  async function marcarLancamentosOnline(ids, on) {
    let n = 0;
    for (const id of ids || []) {
      const l = await Banco.obter('lancamentos', id);
      if (!l || l.excluirPendente) continue;
      if (on) {
        if (l.online === true && l.lat == null && !l.endereco) continue;
        Object.assign(l, { online: true, lat: null, lng: null, precisao: null, endereco: '', enderecoDe: '', enderecoMapa: '' });
      } else {
        if (l.online !== true) continue;
        l.online = false;
      }
      l.alteradoEm = Date.now();
      l.sync = 'pendente';
      await Banco.gravar('lancamentos', l);
      n++;
    }
    if (n) invalidar();
    return n;
  }
  /** Os lançamentos das lojas online (as conhecidas e as marcadas) que ainda têm endereço ou ponto: ficam sem. */
  let corrigindo = null;
  function corrigirOnline() {
    if (corrigindo) return corrigindo;
    corrigindo = (async () => {
      try {
        const ids = [];
        for (const g of await indice()) {
          if (!g.online) continue;
          for (const u of g.usos || []) if (u.tipo === 'lanc') ids.push(u.id);
        }
        const n = await marcarLancamentosOnline(ids, true);
        if (n && App().agendarSync) App().agendarSync(3000);
        return n;
      } finally { corrigindo = null; }
    })();
    return corrigindo;
  }

  async function renderLugar(dados) {
    const g = await porId(dados.id);
    if (!g) return false;
    T.id = g.id;
    T.alterado = false;
    T.ponto = temPonto(g) ? { lat: g.lat, lng: g.lng } : null;
    const u = infoCat(g.categoria);
    $('lu-sub').textContent = `${u.ic} ${u.singular} · ${g.qtd} ${g.qtd === 1 ? u.um : u.varios}`;
    const cats = await categoriasComLugares();
    const listas = await App().listas();
    const opcoes = ['posto', 'oficina'].concat(listas.categorias.filter(c => c !== 'Combustível'));
    cats.forEach((c) => { if (!opcoes.includes(c.k)) opcoes.push(c.k); });
    $('lu-nome').value = g.nome;
    $('lu-cat').innerHTML = opcoes.map(k => { const i = infoCat(k); return `<option value="${esc(k)}"${k === g.categoria ? ' selected' : ''}>${i.ic} ${esc(i.nome)}</option>`; }).join('');
    $('lu-end').value = g.endereco || '';
    $('lu-fav').checked = !!g.fav;
    // v24: loja online (sem endereço e sem ponto no mapa)
    T.online = !!g.online;
    $('lu-online').checked = T.online;
    mostrarOnline(T.online, g.qtd);
    const ap = (g.apelidos || []).concat(g.nomes || []).filter((n, i, a) => a.findIndex(x => normalizar(x) === normalizar(n)) === i && normalizar(n) !== normalizar(g.nome));
    $('lu-apelidos').innerHTML = ap.length ? `Também contam como esta localização os lançamentos com o nome ${ap.slice(0, 5).map(n => `<b>“${esc(n)}”</b>`).join(', ')}.` : '';
    $('lu-apelidos').classList.toggle('oculto', !ap.length);
    $('lu-ponto').textContent = T.ponto ? (g.pontoAprendido ? '📍 Aprendida pelo GPS dos seus lançamentos.' : '📍 Marcada no mapa.') : '⚠️ Ainda não marcada no mapa.';
    // v18: juntar e excluir
    const a = u.k === 'oficina' ? 'a' : 'o';
    const tipo = (u.k === 'posto' || u.k === 'oficina') ? u.singular.toLowerCase() : 'lugar';
    const art = (u.k === 'posto' || u.k === 'oficina') ? a : 'o';
    $('lu-juntar').textContent = `🔗 Juntar com outr${art} ${tipo}`;
    // v19: o "Juntar" só aparece quando existe outro lugar do mesmo tipo
    const outrosMesmoTipo = (await indice()).some(x => x.categoria === g.categoria && x.id !== g.id);
    $('lu-juntar').classList.toggle('oculto', !outrosMesmoTipo);
    $('lu-excluir').textContent = `🗑️ Excluir est${art === 'a' ? 'a' : 'e'} ${tipo}`;
    if (!T.online) setTimeout(() => miniMapa(Object.assign({}, g, T.ponto || {})), 60);
    renderFichas(g).catch(() => { /* opcional */ }); // v23
    return true;
  }
  /** v24: com "Loja online" marcada, somem o endereço, o mapa e os botões do mapa. */
  function mostrarOnline(on, qtd) {
    ['lu-end-bloco', 'lu-mapa-bloco'].forEach(id => $(id).classList.toggle('oculto', on));
    const n = Number(qtd) || 0;
    $('lu-online-nota').innerHTML = on ? 'Os lançamentos desta loja ficam <b>sem endereço e sem ponto no mapa</b>, e ela nunca aparece como “Você está aqui”.' +
      (n === 1 ? ' O lançamento que já tem o endereço de onde você lançou fica sem ele.' : n > 1 ? ` Os ${n} lançamentos que já têm o endereço de onde você lançou ficam sem ele.` : '') : '';
    $('lu-online-nota').classList.toggle('oculto', !on);
    if (!on && T.id) setTimeout(() => porId(T.id).then((g) => { if (g) miniMapa(Object.assign({}, g, T.ponto || {})); }).catch(() => {}), 60);
  }

  async function salvarLugar() {
    const g = await porId(T.id);
    if (!g) return;
    const nome = $('lu-nome').value.replace(/\s+/g, ' ').trim();
    if (!nome) { toast('Escreva o nome.'); return; }
    // v18: não deixa ficar igual a outro (mesmo nome e mesmo endereço): aí é para juntar
    const online = $('lu-online').checked; // v24
    const dup = await checarNovo({ nome, cat: $('lu-cat').value, endereco: online ? '' : $('lu-end').value.trim(), ponto: online ? null : T.ponto, excetoId: g.id, online });
    if (dup && dup.igual) {
      await App().escolher(`<h2 class="aviso">⚠️ Já existe uma localização igual</h2><div class="dlg-lugar"><b>${esc(dup.igual.nome)}</b>` +
        `<small>${esc(dup.igual.endereco || 'sem endereço')}</small></div><p>Não dá para ter duas localizações com o mesmo nome e o mesmo endereço. ` +
        'Se for a mesma, use <b>Juntar</b>.</p>', [{ valor: null, texto: 'Entendi', classe: 'primario' }], { html: true });
      return;
    }
    const apelidos = (g.apelidos || []).concat(g.nomes || []);
    if (normalizar(nome) !== normalizar(g.nome)) apelidos.push(g.nome); // os lançamentos com o nome antigo continuam contando
    const fav = $('lu-fav').checked;
    const m = { nome, categoria: $('lu-cat').value, endereco: $('lu-end').value.replace(/\s+/g, ' ').trim(), apelidos,
      favorito: fav === (g.qtd > 3) && g.favorito == null ? null : fav };
    if (T.ponto && (T.ponto.lat !== g.lat || T.ponto.lng !== g.lng || g.pontoAprendido)) Object.assign(m, { lat: T.ponto.lat, lng: T.ponto.lng, pontoManual: true });
    // v24: loja online: sem endereço e sem ponto; desmarcar numa conhecida (ex.: Amazon) guarda o "não"
    if (online) Object.assign(m, { online: true, endereco: '', lat: null, lng: null, pontoManual: false });
    else if (g.online || conhecidaOnline(nome)) m.online = false;
    const ids = (g.usos || []).filter(u => u.tipo === 'lanc').map(u => u.id);
    await guardar(g, m);
    if (!!online !== !!g.online) await marcarLancamentosOnline(ids, online);
    await corrigirOnline();
    T.alterado = false;
    toast('Localização salva');
    App().voltar();
    App().agendarSync(800);
  }

  /** v18: "Juntar com outro": a pessoa escolhe com qual. */
  async function abrirJuntar() {
    const g = await porId(T.id);
    if (!g) return;
    const outros = ordenar((await indice()).filter(x => x.categoria === g.categoria && x.id !== g.id));
    const u = infoCat(g.categoria);
    if (!outros.length) { toast('Não tem outra localização desta categoria para juntar.'); return; }
    let escolhido = outros[0].id;
    const linha = (x) => `<button class="junt-lin${x.id === escolhido ? ' marcado' : ''}" type="button" data-junt="${esc(x.id)}"><span class="r"></span><span>` +
      `<b>${x.fav ? '⭐ ' : ''}${esc(x.nome)}</b><small>${esc(x.endereco || 'sem endereço')}</small>` +
      `<small>${x.qtd} ${x.qtd === 1 ? u.um : u.varios}${x.ultima ? (x.qtd === 1 ? ' · em ' : (u.k === 'oficina' ? ' · a última em ' : ' · o último em ')) + dataBR(x.ultima) : ''}</small></span></button>`;
    App().abrirDialogo('<div class="fundo-dialogo folha-fundo"><div class="dialogo g-folha posto-folha" role="dialog"><div class="puxador"></div>' +
      `<h3>Juntar com qual?</h3><p class="sub">“${esc(g.nome)}” (${g.qtd} ${g.qtd === 1 ? u.um : u.varios}) vai virar parte da localização que você escolher.</p>` +
      `<div id="junt-lista">${outros.map(linha).join('')}</div>` +
      `<div class="junt-exp">Depois de juntar: ${g.qtd === 1 ? `${esc(u.um)} de` : `${g.qtd} ${esc(u.varios)} de`} “${esc(g.nome)}” passa${g.qtd === 1 ? '' : 'm'} a contar na localização escolhida, e o nome “${esc(g.nome)}” continua sendo reconhecido como ele. Nada é apagado.</div>` +
      '<div class="botoes"><button class="botao" type="button" id="junt-nao">Cancelar</button><button class="botao primario" type="button" id="junt-sim">🔗 Juntar</button></div></div></div>',
    () => { /* só fecha */ }, { fora: true });
    $('junt-lista').addEventListener('click', (e) => {
      const b = e.target.closest('[data-junt]');
      if (!b) return;
      escolhido = b.dataset.junt;
      $('junt-lista').querySelectorAll('.junt-lin').forEach(x => x.classList.toggle('marcado', x.dataset.junt === escolhido));
    });
    $('junt-nao').onclick = () => App().fecharDialogo();
    $('junt-sim').onclick = async () => {
      const alvo = outros.find(x => x.id === escolhido);
      App().fecharDialogo();
      const r = await juntar(g.id, escolhido);
      if (!r) { toast('Não foi possível juntar. Tente de novo.'); return; }
      T.alterado = false;
      toast(`Pronto: “${g.nome}” agora conta em “${alvo ? alvo.nome : r.nome}”.`, 4000);
      App().voltar();
      App().agendarSync(800);
    };
  }
  async function excluirLugar() {
    const g = await porId(T.id);
    if (!g) return;
    const u = infoCat(g.categoria);
    const r = await App().escolher('<h2>Excluir esta localização?</h2>' +
      `<div class="dlg-lugar"><b>${esc(g.nome)}</b><small>${esc(g.endereco || 'sem endereço')}</small></div>` +
      (g.qtd ? `<p>${g.qtd === 1 ? `O ${esc(u.um)} lançado com ele <b>continua</b>` : `Os ${g.qtd} ${esc(u.varios)} lançados com ele <b>continuam</b>`}, com o nome escrito. A localização só sai das listas.</p>` +
        '<p class="dica">Se você lançar de novo com esse nome, ele volta.</p>' : '<p>Ele sai das listas.</p>'),
    [{ valor: null, texto: 'Cancelar' }, { valor: 'sim', texto: '🗑️ Excluir', classe: 'vermelho-cheio' }], { html: true });
    if (r !== 'sim') return;
    await excluir(g.id);
    T.alterado = false;
    toast(`“${g.nome}” saiu das listas.`);
    App().voltar();
    App().agendarSync(800);
  }

  async function alternarEstrela(id) {
    const g = await porId(id);
    if (!g) return;
    const novo = !g.fav;
    await guardar(g, { favorito: novo === (g.qtd > 3) ? null : novo });
    toast(novo ? `${g.nome} está nos favoritos ⭐` : `${g.nome} saiu dos favoritos`);
    await renderLista({});
    App().agendarSync(1500);
  }

  async function marcarLugar(id) {
    const g = await porId(id);
    if (!g) return;
    const p = await escolherNoMapa({ titulo: 'Marcar no mapa', sub: g.nome, lat: g.lat, lng: g.lng });
    if (!p) return;
    await guardar(g, { lat: p.lat, lng: p.lng, pontoManual: true, endereco: g.endereco || p.endereco || '' });
    toast(`Localização do ${g.nome} marcada 📍`);
    if (App().telaAtual() === 'lugares') await renderLista({});
    App().agendarSync(1500);
  }

  function ligar() {
    $('lg-corpo').addEventListener('click', (e) => {
      const c = e.target.closest('[data-cat]');
      if (c) { T.cat = c.dataset.cat; renderLista({}); return; }
      const est = e.target.closest('[data-estrela]');
      if (est) { alternarEstrela(est.dataset.estrela); return; }
      const mk = e.target.closest('[data-marcar-lugar]');
      if (mk) { marcarLugar(mk.dataset.marcarLugar); return; }
      const ab = e.target.closest('[data-abrir-lugar]');
      if (ab) ir('lugar', { id: ab.dataset.abrirLugar });
    });
    $('lg-voltar').onclick = () => App().voltar();
    $('lu-voltar').onclick = () => App().voltar();
    $('lu-salvar').onclick = salvarLugar;
    $('lu-juntar').onclick = abrirJuntar; // v18
    $('lu-excluir').onclick = excluirLugar; // v18
    $('lu-fichas').addEventListener('click', (e) => { const b = e.target.closest('[data-esquecer-ficha]'); if (b) esquecerFicha(Number(b.dataset.esquecerFicha)); }); // v23
    ['lu-nome', 'lu-cat', 'lu-end', 'lu-fav'].forEach((id) => {
      $(id).addEventListener('input', () => { T.alterado = true; });
      $(id).addEventListener('change', () => { T.alterado = true; });
    });
    $('lu-online').addEventListener('change', async (e) => { // v24
      T.alterado = true;
      const g = await porId(T.id);
      mostrarOnline(e.target.checked, g ? g.qtd : 0);
    });
    $('lu-mudar').onclick = async () => {
      const g = await porId(T.id);
      const p = await escolherNoMapa({ titulo: 'Marcar no mapa', sub: $('lu-nome').value || (g && g.nome) || '', lat: T.ponto && T.ponto.lat, lng: T.ponto && T.ponto.lng });
      if (!p) return;
      T.ponto = { lat: p.lat, lng: p.lng };
      T.alterado = true;
      if (!$('lu-end').value.trim() && p.endereco) $('lu-end').value = p.endereco;
      $('lu-ponto').textContent = '📍 Marcada no mapa (toque em Salvar).';
      miniMapa(Object.assign({}, g || {}, T.ponto));
    };
    $('lu-aqui').onclick = async () => {
      toast('Buscando a sua localização…', 2500);
      const pos = await Permissoes.gpsPedido(15000); // VX2
      if (!pos) return;
      T.ponto = { lat: pos.lat, lng: pos.lng };
      T.alterado = true;
      $('lu-ponto').textContent = '📍 Pelo GPS de agora (toque em Salvar).';
      const g = await porId(T.id);
      miniMapa(Object.assign({}, g || {}, T.ponto));
      if (!$('lu-end').value.trim()) {
        try { const r = await Api.chamar('endereco', { lat: pos.lat, lng: pos.lng }, { tempoMs: 12000 }); if (r.endereco && !$('lu-end').value.trim()) $('lu-end').value = r.endereco; } catch (e) { /* sem endereço */ }
      }
    };
    // mapa
    $('ml-voltar').onclick = () => fecharMapa(null);
    $('ml-usar').onclick = usarCentro;
    $('ml-onde').onclick = () => irParaOndeEstou(false);
  }
  ligar();

  return {
    ehTela, ir, mostrar, podeSair, aoSincronizar, invalidar, sincronizar, prepararEnvio, aplicarResposta, pendentes,
    indice, daCategoria, porId, perto, doNome, guardar, marcarPontoDoNome, pontoPeloNome, talvezGuardarPonto,
    excluir, juntar, checarNovo, perguntarDuplicado, mesmoEndereco, // v18
    escolherNoMapa, mapaAberto, fecharMapa: () => fecharMapa(null), chipsHtml, infoCat, catDeLanc, catDeReg, nomeDoLocal, temPonto,
    enderecoDoLocal, textoDistancia, distancia, dataBR, // V14: o campo do posto/oficina
    diagnostico, // V16: vai junto no pedido do 🐞
    aplicarAprendido, avisoDaNota, mascararDoc, fichas, // v23: o estabelecimento aprendido pela nota
    conhecidaOnline, ehOnline, corrigirOnline, marcarLancamentosOnline, // v24: lojas online
    cidadeDoDia, // v27
    // usados nos testes
    _normalizar: normalizar, _aprenderPonto: aprenderPonto, _distancia: distancia, _mapaAtual: () => (M ? M.mapa : null)
  };
})();
