// =====================================================================
//  CÂMERA DENTRO DO APP
//  Tira a foto direto (sem a tela "Repetir / OK" da câmera do celular)
//  e já entrega para a tela de recorte.
//  - Escolhe a câmera principal de trás (em celulares com várias câmeras,
//    o Chrome às vezes abre a grande-angular, que não foca de perto e
//    não tem flash). A escolha fica guardada no celular.
//  - Foco automático contínuo e "toque para focar".
//  - Flash: lanterna (fica acesa) ou flash na hora da foto, conforme o
//    celular permitir. Se ele não permitir, o botão explica o porquê.
//  Se não der para usar a câmera aqui (permissão negada, por exemplo),
//  oferece a câmera do próprio celular.
// =====================================================================
/**
 * V12: enquanto a câmera, o recorte ou o visor de fotos estão abertos, a pinça não pode aumentar a página
 * (no Android, os botões saíam da tela). Trava o zoom da página e volta como estava quando a última camada fecha.
 */
const travarZoomDaPagina = (() => {
  const quem = new Set();
  let original = null;
  return function (ligar, nome) {
    const meta = document.querySelector('meta[name="viewport"]');
    if (!meta) return;
    if (original === null) original = meta.getAttribute('content') || 'width=device-width, initial-scale=1';
    if (ligar) quem.add(nome || 'camada'); else quem.delete(nome || 'camada');
    const conteudo = quem.size ? original.replace(/,\s*(maximum-scale|user-scalable)=[^,]*/g, '') + ', maximum-scale=1, user-scalable=no' : original;
    if (meta.getAttribute('content') !== conteudo) meta.setAttribute('content', conteudo);
  };
})();

const Camera = (() => {
  const $ = (id) => document.getElementById(id);
  const CHAVE = 'cameraTraseira'; // configuração: { deviceId, label } da câmera escolhida
  let estado = null; // { stream, track, resolver, luz, lanterna, flash, ocupado, cap, fotoCap, traseiras, relogios }
  let esperaSistema = null; // câmera do próprio celular (quando a pessoa prefere ou a do app não funciona)

  const esperar = (ms) => new Promise(ok => setTimeout(ok, ms));
  const negado = (e) => !!(e && (e.name === 'NotAllowedError' || e.name === 'SecurityError'));

  function suportada() {
    return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  }

  let relogioAviso = null;
  function aviso(msg, ms = 3200) {
    const t = $('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.remove('oculto');
    clearTimeout(relogioAviso);
    relogioAviso = setTimeout(() => t.classList.add('oculto'), ms);
  }

  function pararStream() {
    if (estado && estado.stream) {
      estado.stream.getTracks().forEach(t => { try { t.stop(); } catch (e) { /* já parada */ } });
      estado.stream = null;
      estado.track = null;
    }
    const v = $('camera-video');
    try { v.pause(); } catch (e) { /* sem vídeo */ }
    v.srcObject = null;
  }

  function limparRelogios() {
    if (!estado) return;
    Object.values(estado.relogios).forEach(r => clearTimeout(r));
    estado.relogios = {};
  }

  function fechar(resultado) {
    if (!estado) return;
    const { resolver } = estado;
    const identificando = estado.modo === 'identificar';
    limparRelogios();
    pararStream();
    estado = null;
    aplicarZoom(1);
    $('camera').classList.add('oculto');
    $('camera-foco').classList.add('oculto');
    document.body.classList.remove('sem-rolagem');
    travarZoomDaPagina(false, 'camera');
    // V8: sem foto, tira a entrada do histórico; com foto, ela fica para o recorte que vem logo depois
    $('camera-ident').classList.add('oculto');
    $('camera').classList.remove('identificando');
    if ((!resultado || identificando) && window.App && App.fecharCamada) App.fecharCamada();
    resolver(resultado || null);
  }

  // ------------------------------------------------------------------
  //  Abrir e escolher a câmera
  // ------------------------------------------------------------------
  async function abrirStream(deviceId) {
    const tamanho = { width: { ideal: 2560 }, height: { ideal: 1440 } };
    const pedidos = deviceId
      ? [{ audio: false, video: Object.assign({ deviceId: { exact: deviceId } }, tamanho) },
        { audio: false, video: { deviceId: { exact: deviceId } } }]
      : [{ audio: false, video: Object.assign({ facingMode: { ideal: 'environment' } }, tamanho) },
        { audio: false, video: { facingMode: { ideal: 'environment' } } },
        { audio: false, video: true }];
    let ultimo = null;
    for (const p of pedidos) {
      try {
        return await navigator.mediaDevices.getUserMedia(p);
      } catch (e) {
        ultimo = e;
        if (negado(e)) break; // permissão negada: não adianta insistir
        if (e && e.name === 'NotReadableError') await esperar(400); // a câmera anterior ainda estava sendo liberada
      }
    }
    throw ultimo || new Error('câmera indisponível');
  }

  /** Guarda o stream novo (ou descarta, se a câmera foi fechada enquanto abria). */
  function usar(stream) {
    if (!estado) {
      stream.getTracks().forEach(t => { try { t.stop(); } catch (e) { /* já parada */ } });
      return false;
    }
    estado.stream = stream;
    estado.track = stream.getVideoTracks()[0] || null;
    estado.cap = {};
    estado.fotoCap = null;
    return true;
  }

  async function mostrarVideo() {
    const v = $('camera-video');
    v.srcObject = estado.stream;
    try { await v.play(); } catch (e) { /* toca sozinho (autoplay) */ }
  }

  function idAtual() {
    try { return (estado && estado.track && estado.track.getSettings().deviceId) || ''; } catch (e) { return ''; }
  }

  /** Câmeras de trás, a de número menor primeiro (no Android, a "camera2 0, facing back" é a principal). */
  async function camerasTraseiras() {
    let lista = [];
    try {
      lista = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
    } catch (e) {
      return [];
    }
    const tras = lista.filter(d => /back|rear|environment|traseira/i.test(d.label || ''));
    const numero = (d) => {
      const m = /(\d+)\s*,/.exec(d.label || '');
      return m ? Number(m[1]) : 99;
    };
    return tras.map((d, i) => ({ deviceId: d.deviceId, label: d.label || '', n: numero(d), i }))
      .sort((a, b) => (a.n - b.n) || (a.i - b.i));
  }

  /** As capacidades (lanterna, foco) aparecem alguns instantes depois de a câmera ligar: espera um pouco. */
  async function lerCapacidades(track, ms = 1600) {
    const fim = Date.now() + ms;
    let cap = {};
    for (;;) {
      try { cap = (track && track.getCapabilities) ? (track.getCapabilities() || {}) : {}; } catch (e) { cap = {}; }
      if (cap.torch || (cap.focusMode && cap.focusMode.length)) return cap;
      if (Date.now() >= fim || !track || track.readyState === 'ended') return cap;
      await esperar(200);
    }
  }

  async function capacidadesDaFoto(track) {
    if (!window.ImageCapture || !track) return null;
    try {
      const ic = new ImageCapture(track);
      return await Promise.race([ic.getPhotoCapabilities(), esperar(2500).then(() => null)]);
    } catch (e) {
      return null;
    }
  }

  function pontos(cap) {
    const f = (cap && cap.focusMode) || [];
    return (cap && cap.torch ? 2 : 0) + (f.includes('continuous') ? 2 : 0) + (f.includes('single-shot') ? 1 : 0);
  }

  async function lembrar() {
    if (!estado || !estado.track) return;
    try { await Banco.gravarConfig(CHAVE, { deviceId: idAtual(), label: estado.track.label || '' }); } catch (e) { /* opcional */ }
  }

  /** Troca para outra câmera. Se ela não abrir, volta para a câmera padrão. */
  async function trocarPara(deviceId) {
    if (!estado) return false;
    aplicarZoom(1);
    limparRelogios();
    pararStream();
    await esperar(150);
    if (!estado) return false;
    let stream = null;
    let certo = true;
    try {
      stream = await abrirStream(deviceId);
    } catch (e) {
      if (negado(e) || !estado) throw e;
      certo = false;
      stream = await abrirStream(null);
    }
    if (!usar(stream)) return false;
    await mostrarVideo();
    return certo;
  }

  /** Primeira vez: deixa ligada a câmera principal de trás (a que tem foco automático e flash). */
  async function escolherMelhor() {
    const tras = estado.traseiras;
    if (tras.length < 2) return;
    const atual = idAtual();
    const principal = tras.find(d => d.n === 0);
    if (principal) {
      if (principal.deviceId !== atual) await trocarPara(principal.deviceId);
      return;
    }
    // nomes sem número: testa as câmeras de trás (no máximo 3) e fica com a que tem foco e lanterna
    let melhor = { id: atual, p: pontos(await lerCapacidades(estado.track)) };
    let testadas = 0;
    for (const d of tras) {
      if (!estado || melhor.p >= 4 || testadas >= 3) break;
      if (d.deviceId === atual) continue;
      testadas++;
      if (!(await trocarPara(d.deviceId))) continue;
      const p = pontos(await lerCapacidades(estado.track));
      if (p > melhor.p) melhor = { id: d.deviceId, p };
    }
    if (estado && melhor.id && melhor.id !== idAtual()) await trocarPara(melhor.id);
  }

  async function ligar() {
    let salvo = null;
    try { salvo = await Banco.lerConfig(CHAVE, null); } catch (e) { salvo = null; }
    let stream = null;
    if (salvo && salvo.deviceId) {
      try { stream = await abrirStream(salvo.deviceId); } catch (e) { if (negado(e)) throw e; stream = null; }
    }
    if (!stream) stream = await abrirStream(null);
    if (!usar(stream)) return;
    await mostrarVideo();
    estado.traseiras = await camerasTraseiras();
    if (!estado) return;
    const usandoSalva = !!(salvo && salvo.deviceId && salvo.deviceId === idAtual());
    if (!usandoSalva) {
      $('camera-carregando').classList.remove('oculto');
      try { await escolherMelhor(); } finally { $('camera-carregando').classList.add('oculto'); }
      if (!estado) return;
      await lembrar();
    }
    estado.principal = idAtual(); // v24: a câmera do 1× (abre sempre nela)
    if (estado.modo === 'identificar') { await prepararIdentificar(); return; } // v25: Configurações da câmera › Identificar as lentes
    await prepararLentes();
    if (!estado) return;
    $('camera-disparo').disabled = false;
    mostrarDica();
    prepararRecursos();
  }

  /** Foco contínuo e luz (lanterna ou flash), depois que as capacidades da câmera aparecem. */
  async function prepararRecursos() {
    if (!estado || !estado.track) return;
    const track = estado.track;
    estado.luz = 'testar';
    estado.lanterna = false;
    estado.flash = false;
    atualizarBotaoLuz();
    const [cap, fotoCap] = await Promise.all([lerCapacidades(track), capacidadesDaFoto(track)]);
    if (!estado || estado.track !== track) return;
    estado.cap = cap;
    estado.fotoCap = fotoCap;
    const modos = cap.focusMode || [];
    if (modos.includes('continuous')) {
      try { await track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }); } catch (e) { /* opcional */ }
    }
    if (!estado || estado.track !== track) return;
    if (estado.luz === 'testar') {
      if (cap.torch) estado.luz = 'lanterna';
      else if (temFlash()) estado.luz = 'flash';
      atualizarBotaoLuz();
    }
  }

  function mostrarErro(e) {
    const msg = $('camera-msg');
    const nao = negado(e) && typeof Permissoes !== 'undefined'; // VX2: negada: explica e mostra o botão que pergunta de novo
    msg.innerHTML = (nao ? '<span class="perm-ic" aria-hidden="true">📷</span><h3>A câmera não foi permitida</h3><p>Toque no botão e escolha <b>Permitir</b>.</p><div id="camera-permitir"></div>' +
      `<p class="pequeno oculto" id="camera-caminho">${Permissoes.caminho('camera')}</p>` : '<p>Não foi possível abrir a câmera aqui.</p>') +
      `<label class="botao ${nao ? 'escuro' : 'primario'}" for="camera-sistema">Usar a câmera do celular</label>` +
      '<button class="botao escuro" type="button" id="camera-cancelar">Cancelar</button>';
    msg.classList.remove('oculto');
    $('camera-disparo').classList.add('oculto');
    $('camera-lentes').classList.add('oculto');
    $('camera-lanterna').classList.add('oculto');
    $('camera-carregando').classList.add('oculto');
    $('camera-cancelar').onclick = () => fechar(null);
    if (nao) {
      Permissoes.botao($('camera-permitir'), 'camera', () => { // permitiu: a câmera abre na hora
        if (!estado) return;
        msg.classList.add('oculto');
        $('camera-disparo').classList.remove('oculto');
        ligar().catch((x) => { if (estado) { pararStream(); mostrarErro(x); } });
      }, () => { const c = $('camera-caminho'); if (c) c.classList.remove('oculto'); });
    }
  }

  /**
   * Abre a câmera. Devolve a foto (Blob/File), { galeria: [fotos] } (v23: escolheu na galeria) ou null se a pessoa fechar.
   */
  function abrir({ titulo = '', galeria = false, modo = '' } = {}) {
    if (estado) fechar(null);
    return new Promise((resolver) => {
      $('camera-galeria').classList.toggle('oculto', !galeria); // v23: o botão "Galeria" dentro da câmera
      estado = {
        stream: null, track: null, resolver, luz: 'testar', lanterna: false, flash: false, modo,
        ocupado: false, cap: {}, fotoCap: null, traseiras: [], relogios: {}, lentes: [], lente: 0, modoLente: '', principal: ''
      };
      $('camera-ident').classList.add('oculto');
      $('camera').classList.toggle('identificando', modo === 'identificar');
      if (modo === 'identificar' && $('toast')) $('toast').classList.add('oculto'); // v25: o aviso não cobre o painel
      $('camera-titulo').textContent = titulo || 'Foto da nota';
      $('camera-msg').classList.add('oculto');
      $('camera-disparo').classList.remove('oculto');
      $('camera-disparo').disabled = true;
      $('camera-lanterna').classList.add('oculto');
      $('camera-lentes').classList.add('oculto');
      $('camera-carregando').classList.add('oculto');
      $('camera-dica').classList.add('oculto');
      $('camera-foco').classList.add('oculto');
      $('camera').classList.remove('oculto');
      document.body.classList.add('sem-rolagem');
      travarZoomDaPagina(true, 'camera'); // V12: a pinça não aumenta a página inteira (os botões sumiam)
      aplicarZoom(1);
      if (window.App && App.abrirCamada) App.abrirCamada('camera'); // V8: entrada própria no histórico
      if (!suportada()) { mostrarErro(null); return; }
      ligar().catch((e) => { if (estado) { pararStream(); mostrarErro(e); } });
    });
  }

  function mostrarDica() {
    const d = $('camera-dica');
    d.classList.remove('oculto', 'sumindo');
    clearTimeout(estado.relogios.dica);
    estado.relogios.dica = setTimeout(() => {
      d.classList.add('sumindo');
      if (estado) estado.relogios.dica = setTimeout(() => d.classList.add('oculto'), 600);
    }, 6000);
  }

  // ------------------------------------------------------------------
  //  Foto
  // ------------------------------------------------------------------
  function quadroDoVideo() {
    const v = $('camera-video');
    const c = document.createElement('canvas');
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    if (!c.width || !c.height) return Promise.resolve(null);
    c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
    return new Promise(ok => c.toBlob((b) => { c.width = c.height = 0; ok(b); }, 'image/jpeg', 0.92));
  }

  function temFlash() {
    return !!(estado && estado.fotoCap && (estado.fotoCap.fillLightMode || []).includes('flash'));
  }

  // v18: a foto é o que aparece na tela (antes o "modo foto" do celular pegava uma área bem maior que a da tela)
  // e sai na hora do toque (o "modo foto" levava ~1 s e, se a mão mexesse, a foto saía tremida).
  /** A parte do vídeo que aparece na tela: o vídeo enche a tela (corta as bordas) e, com o zoom, só o meio. */
  function areaVisivel(vw, vh) {
    const v = $('camera-video');
    const cw = v.clientWidth || vw;
    const ch = v.clientHeight || vh;
    const escala = Math.max(cw / vw, ch / vh) * ((estado && estado.zoom) || 1);
    const w = Math.min(vw, cw / escala);
    const h = Math.min(vh, ch / escala);
    return { x: (vw - w) / 2, y: (vh - h) / 2, w, h };
  }
  /** Nitidez de um quadro (quanto mais contraste entre pontos vizinhos, mais nítido), numa cópia pequena. */
  function nitidez(v, a, peq, ctx) {
    const W = 200;
    const H = Math.max(1, Math.round(W * a.h / a.w));
    if (peq.width !== W) peq.width = W;
    if (peq.height !== H) peq.height = H;
    ctx.drawImage(v, a.x, a.y, a.w, a.h, 0, 0, W, H);
    const d = ctx.getImageData(0, 0, W, H).data;
    let soma = 0;
    for (let y = 1; y < H; y++) {
      for (let x = 1; x < W; x++) {
        const i = (y * W + x) * 4;
        const l = d[i] + d[i + 1] + d[i + 2];
        const gx = l - (d[i - 4] + d[i - 3] + d[i - 2]);
        const gy = l - (d[i - W * 4] + d[i - W * 4 + 1] + d[i - W * 4 + 2]);
        soma += gx * gx + gy * gy;
      }
    }
    return soma / (W * H);
  }
  function proximoQuadro(v) {
    return new Promise((ok) => {
      let feito = false;
      const fim = () => { if (!feito) { feito = true; ok(); } };
      if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(fim);
      setTimeout(fim, 60);
    });
  }
  /** O quadro mais nítido entre o do toque e os dos ~0,2 s seguintes, recortado do jeito que aparece na tela. */
  async function quadroNitido(tempo = 220) {
    const v = $('camera-video');
    const vw = v.videoWidth;
    const vh = v.videoHeight;
    if (!vw || !vh) return null;
    const a = areaVisivel(vw, vh);
    const melhor = document.createElement('canvas');
    melhor.width = Math.max(1, Math.round(a.w));
    melhor.height = Math.max(1, Math.round(a.h));
    const mctx = melhor.getContext('2d');
    const peq = document.createElement('canvas');
    const pctx = peq.getContext('2d', { willReadFrequently: true });
    let melhorN = -1;
    const fim = performance.now() + tempo;
    for (let n = 0; n < 8; n++) {
      let s = 0;
      try { s = nitidez(v, a, peq, pctx); } catch (e) { s = 0; }
      if (s > melhorN) { melhorN = s; mctx.drawImage(v, a.x, a.y, a.w, a.h, 0, 0, melhor.width, melhor.height); }
      if (performance.now() >= fim) break;
      await proximoQuadro(v);
      if (!estado) return null;
    }
    peq.width = peq.height = 0;
    const b = await new Promise(ok => melhor.toBlob(ok, 'image/jpeg', 0.92));
    melhor.width = melhor.height = 0;
    return b && b.size ? b : null;
  }
  /** Foto do "modo foto" (com o flash): recorta a mesma área que aparecia na tela. */
  async function recortarComoNaTela(foto, vw, vh) {
    try {
      const img = await createImageBitmap(foto);
      const pw = img.width;
      const ph = img.height;
      // a área do vídeo dentro da foto (o vídeo é o meio da foto, no formato dele)
      let fw = pw;
      let fh = pw * vh / vw;
      if (fh > ph) { fh = ph; fw = ph * vw / vh; }
      const k = fw / vw;
      const a = areaVisivel(vw, vh);
      const x = (pw - fw) / 2 + a.x * k;
      const y = (ph - fh) / 2 + a.y * k;
      const c = document.createElement('canvas');
      c.width = Math.round(a.w * k);
      c.height = Math.round(a.h * k);
      c.getContext('2d').drawImage(img, x, y, a.w * k, a.h * k, 0, 0, c.width, c.height);
      if (img.close) img.close();
      const b = await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.92));
      c.width = c.height = 0;
      return b && b.size ? b : foto;
    } catch (e) {
      return foto;
    }
  }

  async function capturar() {
    if (!estado || estado.ocupado || !estado.track) return;
    estado.ocupado = true;
    $('camera-disparo').disabled = true;
    $('camera').classList.add('piscar');
    setTimeout(() => $('camera').classList.remove('piscar'), 180);
    let foto = null;
    const track = estado.track;
    const v = $('camera-video');
    const vw = v.videoWidth;
    const vh = v.videoHeight;
    // flash de verdade (celular sem lanterna): só o "modo foto" dispara o flash; a foto é recortada como na tela
    if (estado.luz === 'flash' && estado.flash && window.ImageCapture) {
      try {
        const ic = new ImageCapture(track);
        foto = await Promise.race([
          ic.takePhoto({ fillLightMode: 'flash' }),
          new Promise((_, falha) => setTimeout(() => falha(new Error('demorou')), 8000))
        ]);
      } catch (e) {
        foto = null;
      }
      if (!estado || estado.track !== track) return;
      if (foto && foto.size && vw && vh) foto = await recortarComoNaTela(foto, vw, vh);
    }
    if (!estado || estado.track !== track) return;
    if (!foto || !foto.size) foto = await quadroNitido();
    if (!estado) return;
    if (!foto) foto = await quadroDoVideo();
    if (!estado) return;
    if (!foto) {
      estado.ocupado = false;
      $('camera-disparo').disabled = false;
      return;
    }
    fechar(foto);
  }

  // ------------------------------------------------------------------
  //  Flash / lanterna
  // ------------------------------------------------------------------
  function atualizarBotaoLuz() {
    if (!estado) return;
    const b = $('camera-lanterna');
    const flash = estado.luz === 'flash';
    const ligada = flash ? estado.flash : estado.lanterna;
    b.classList.remove('oculto');
    b.classList.toggle('ligada', !!ligada);
    b.classList.toggle('apagada', estado.luz === 'nenhum');
    b.classList.toggle('modo-flash', flash);
    b.setAttribute('aria-pressed', String(!!ligada));
    b.setAttribute('aria-label', flash
      ? (ligada ? 'Desligar o flash' : 'Ligar o flash')
      : (ligada ? 'Desligar a lanterna' : 'Ligar a lanterna'));
  }

  async function ligarLanterna(track, ligar, conferir) {
    try {
      await track.applyConstraints({ advanced: [{ torch: ligar }] });
    } catch (e) {
      return false;
    }
    if (!conferir || !ligar) return true;
    // quando a lanterna não aparece nas capacidades, só vale se o próprio celular confirmar que acendeu
    await esperar(150);
    let s = {};
    try { s = track.getSettings() || {}; } catch (e) { s = {}; }
    return s.torch === true;
  }

  function explicarSemLuz() {
    const msg = $('camera-msg');
    const varias = (estado.lentes || []).length > 1;
    msg.innerHTML = '<p><b>O flash não está liberado para o app neste celular.</b></p>' +
      '<p>Se precisar de luz, use a câmera do próprio celular (ela tem o flash)' +
      (varias ? ', ou toque em outra lente (os botões acima do botão de tirar a foto)' : '') + '.</p>' +
      '<p class="pequeno">Dica: para usar sempre a câmera do celular, vá em Configurações → Câmera.</p>' +
      '<label class="botao primario" for="camera-sistema">📷 Usar a câmera do celular</label>' +
      '<button class="botao escuro" type="button" id="camera-continuar">Continuar aqui</button>';
    msg.classList.remove('oculto');
    $('camera-continuar').onclick = () => msg.classList.add('oculto');
  }

  async function alternarLuz() {
    if (!estado || !estado.track || estado.ocupado) return;
    const track = estado.track;
    if (estado.luz === 'testar') {
      // ainda não deu para saber: confere de novo (as capacidades podem ter chegado agora)
      let cap = {};
      try { cap = track.getCapabilities() || {}; } catch (e) { cap = {}; }
      if (!estado.fotoCap) estado.fotoCap = await capacidadesDaFoto(track);
      if (!estado || estado.track !== track) return;
      if (cap.torch) {
        estado.luz = 'lanterna';
      } else if (await ligarLanterna(track, true, true)) {
        if (!estado || estado.track !== track) return;
        estado.luz = 'lanterna';
        estado.lanterna = true;
        atualizarBotaoLuz();
        return;
      } else if (temFlash()) {
        estado.luz = 'flash';
      } else {
        estado.luz = 'nenhum';
      }
      if (!estado || estado.track !== track) return;
    }
    if (estado.luz === 'lanterna') {
      const ligar = !estado.lanterna;
      if (await ligarLanterna(track, ligar, false)) {
        if (!estado || estado.track !== track) return;
        estado.lanterna = ligar;
      } else if (ligar) {
        estado.luz = temFlash() ? 'flash' : 'nenhum';
        if (estado.luz === 'flash') { estado.flash = true; aviso('O flash vai disparar na hora da foto.'); }
      }
      atualizarBotaoLuz();
      if (estado.luz === 'nenhum') explicarSemLuz();
      return;
    }
    if (estado.luz === 'flash') {
      estado.flash = !estado.flash;
      atualizarBotaoLuz();
      aviso(estado.flash ? 'Flash ligado: ele dispara na hora da foto.' : 'Flash desligado.');
      return;
    }
    atualizarBotaoLuz();
    explicarSemLuz();
  }

  // ------------------------------------------------------------------
  //  Foco: toque na tela para focar naquele ponto
  // ------------------------------------------------------------------
  function mostrarAnel(x, y) {
    const a = $('camera-foco');
    a.style.left = x + 'px';
    a.style.top = y + 'px';
    a.classList.remove('oculto', 'ok', 'animar');
    void a.offsetWidth; // reinicia a animação
    a.classList.add('animar');
    clearTimeout(estado.relogios.anel);
    clearTimeout(estado.relogios.anelOk);
    estado.relogios.anelOk = setTimeout(() => a.classList.add('ok'), 700);
    estado.relogios.anel = setTimeout(() => a.classList.add('oculto'), 1600);
  }

  async function focarEm(ev) {
    if (!estado || !estado.track || estado.ocupado) return;
    if (ev.target.closest('button, label, .camera-msg, .camera-topo, .camera-baixo, .camera-zoom, .camera-lentes')) return;
    if (Date.now() - pincaEm < 400) return; // acabou de usar a pinça
    const v = $('camera-video');
    const vw = v.videoWidth;
    const vh = v.videoHeight;
    if (!vw || !vh) return;
    const r = v.getBoundingClientRect();
    const cobre = getComputedStyle(v).objectFit !== 'contain';
    const s = cobre ? Math.max(r.width / vw, r.height / vh) : Math.min(r.width / vw, r.height / vh);
    const dw = vw * s;
    const dh = vh * s;
    const x = Math.min(1, Math.max(0, (ev.clientX - r.left - (r.width - dw) / 2) / dw));
    const y = Math.min(1, Math.max(0, (ev.clientY - r.top - (r.height - dh) / 2) / dh));
    mostrarAnel(ev.clientX, ev.clientY);
    const dica = $('camera-dica');
    if (!dica.classList.contains('oculto')) dica.classList.add('sumindo');

    const track = estado.track;
    let cap = estado.cap || {};
    try { cap = track.getCapabilities() || cap; } catch (e) { /* usa o que tinha */ }
    const modos = cap.focusMode || [];
    let ponto = false;
    try { ponto = !!navigator.mediaDevices.getSupportedConstraints().pointsOfInterest; } catch (e) { ponto = false; }
    const pedido = {};
    if (ponto) pedido.pointsOfInterest = [{ x, y }];
    if (modos.includes('single-shot')) pedido.focusMode = 'single-shot';
    else if (modos.includes('continuous')) pedido.focusMode = 'continuous';
    if (!pedido.focusMode) return; // câmera de foco fixo
    try { await track.applyConstraints({ advanced: [pedido] }); } catch (e) { /* opcional */ }
    if (!estado || estado.track !== track) return;
    clearTimeout(estado.relogios.foco);
    if (pedido.focusMode === 'single-shot' && modos.includes('continuous')) {
      // depois de focar no ponto, volta ao foco contínuo (que continua dando prioridade ao ponto tocado)
      estado.relogios.foco = setTimeout(() => {
        if (!estado || estado.track !== track) return;
        const volta = { focusMode: 'continuous' };
        if (ponto) volta.pointsOfInterest = [{ x, y }];
        track.applyConstraints({ advanced: [volta] }).catch(() => { /* opcional */ });
      }, 3000);
    }
  }

  // ------------------------------------------------------------------
  //  v24: LENTES (0,6 · 1× · 3×…) no lugar do "trocar de câmera".
  //  1) Se a câmera principal aceita zoom abaixo de 1, o próprio celular troca de lente pelo zoom.
  //  2) Senão, usa as outras câmeras de trás que o celular libera. v25: quem identifica é a tela
  //     Configurações da câmera (uma vez): o app compara cada uma com o 1× (nos dois sentidos) e a pessoa
  //     confere pela miniatura e salva. A câmera abre na hora, só com as lentes salvas.
  //  Lente que não abre ou que mostra a mesma imagem do 1× não ganha botão. Sempre abre no 1×.
  // ------------------------------------------------------------------
  const CHAVE_LENTES = 'lentesCamera'; // { assinatura, lentes: [{ deviceId, fator }], em }
  const MAX_LENTES = 4;

  function textoFator(f, ativo) {
    const t = Number.isInteger(Math.round(f * 10) / 10) ? String(Math.round(f)) : (Math.round(f * 10) / 10).toFixed(1).replace('.', ',');
    if (ativo) return t + '×';
    return f < 1 ? t : (f === 1 ? '1' : t + '×');
  }

  /**
   * Uma cópia pequena, em tons de cinza, do quadro atual do vídeo: a faixa 16:9 do meio, com a LARGURA inteira.
   * v25: antes era 4:3; uma câmera em 4:3 e outra em 16:9 davam medidas erradas (0,8 ou 0,4 em vez de 0,6).
   * As câmeras do celular mostram a mesma largura; o 16:9 só corta em cima e embaixo.
   */
  function quadroCinza(W = 160, H = 90, perto = 1) {
    const v = $('camera-video');
    const vw = v.videoWidth;
    const vh = v.videoHeight;
    if (!vw || !vh) return null;
    let sw = vw;
    let sh = vw * H / W;
    if (sh > vh) { sh = vh; sw = vh * W / H; }
    sw /= perto; sh /= perto; // "perto": só o meio, aumentado (para medir lentes de zoom grande)
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(v, (vw - sw) / 2, (vh - sh) / 2, sw, sh, 0, 0, W, H);
    const d = ctx.getImageData(0, 0, W, H).data;
    const g = new Float32Array(W * H);
    for (let k = 0; k < W * H; k++) g[k] = d[k * 4] * 0.3 + d[k * 4 + 1] * 0.59 + d[k * 4 + 2] * 0.11;
    c.width = c.height = 0;
    return { g, W, H };
  }
  /** Amostra (bilinear) a imagem nas coordenadas x, y. */
  function amostra(q, x, y) {
    const { g, W, H } = q;
    if (x < 0 || y < 0 || x > W - 1 || y > H - 1) return NaN;
    const x0 = Math.floor(x); const y0 = Math.floor(y);
    const x1 = Math.min(W - 1, x0 + 1); const y1 = Math.min(H - 1, y0 + 1);
    const fx = x - x0; const fy = y - y0;
    return (g[y0 * W + x0] * (1 - fx) + g[y0 * W + x1] * fx) * (1 - fy) + (g[y1 * W + x0] * (1 - fx) + g[y1 * W + x1] * fx) * fy;
  }
  /**
   * Quanto a imagem B é maior (s > 1, mais fechada) ou menor (s < 1, mais aberta) que a A, perto do meio.
   * Testa vários tamanhos e pequenos deslocamentos (as lentes ficam a 1-2 cm uma da outra) e fica com o que mais combina.
   */
  function medirEscala(A, B) {
    const W = A.W; const H = A.H;
    const pts = [];
    for (let y = Math.round(H * 0.2); y < H * 0.8; y += 2) for (let x = Math.round(W * 0.2); x < W * 0.8; x += 2) pts.push([x, y]);
    const cx = (W - 1) / 2; const cy = (H - 1) / 2;
    function ncc(s, dx, dy) {
      // o ponto (x, y) da B corresponde ao ponto do meio + (x - meio)/s da A
      let n = 0; let sa = 0; let sb = 0; let saa = 0; let sbb = 0; let sab = 0;
      for (const [x, y] of pts) {
        const a = amostra(A, cx + (x - cx) / s + dx, cy + (y - cy) / s + dy);
        if (Number.isNaN(a)) continue;
        const b = B.g[y * W + x];
        n++; sa += a; sb += b; saa += a * a; sbb += b * b; sab += a * b;
      }
      if (n < pts.length * 0.3) return -1;
      const va = saa - sa * sa / n; const vb = sbb - sb * sb / n;
      if (va < n * 25 || vb < n * 25) return -1; // imagem lisa demais: não dá para medir
      return (sab - sa * sb / n) / Math.sqrt(va * vb);
    }
    const escalas = [];
    for (let s = 0.25; s < 0.97; s *= 1.04) escalas.push(s); // v25: de 0,25 (para conferir o 10× nos dois sentidos)
    escalas.push(1);
    for (let s = 1.06; s < 7; s *= 1.06) escalas.push(s);
    let melhor = { s: 1, r: -1 };
    for (const s of escalas) {
      const passo = Math.max(1, Math.round(W * 0.03));
      const lim = Math.round(W * 0.12 / Math.max(1, s)); // o deslocamento (em pontos da A)
      for (let dy = -lim; dy <= lim; dy += passo) {
        for (let dx = -lim; dx <= lim; dx += passo) {
          const r = ncc(s, dx, dy);
          if (r > melhor.r) melhor = { s, r, dx, dy };
        }
      }
    }
    // refina perto do melhor
    for (let k = 0; k < 2; k++) {
      const base = melhor;
      for (const f of [0.97, 0.985, 1.015, 1.03]) {
        for (let dy = base.dy - 2; dy <= base.dy + 2; dy++) for (let dx = base.dx - 2; dx <= base.dx + 2; dx++) {
          const r = ncc(base.s * f, dx, dy);
          if (r > melhor.r) melhor = { s: base.s * f, r, dx, dy };
        }
      }
    }
    return melhor;
  }

  async function quadroEstavel(ms = 700) {
    await esperar(ms); // a câmera nova acerta a luz e o foco
    const v = $('camera-video');
    for (let k = 0; k < 10 && estado && !(v.videoWidth && v.readyState >= 2); k++) await esperar(150);
    await proximoQuadro(v);
    return estado ? quadroCinza() : null;
  }
  const PERTO = 3.5;
  const PLAUSIVEIS = [0.5, 0.6, 0.7, 2, 3, 5, 10]; // v25: as lentes que os celulares costumam ter

  /** v25: miniatura do quadro atual (para a pessoa conferir pela imagem). */
  function miniatura() {
    const v = $('camera-video');
    const vw = v.videoWidth; const vh = v.videoHeight;
    if (!vw || !vh) return '';
    const c = document.createElement('canvas');
    c.width = 192; c.height = Math.round(192 * vh / vw);
    c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
    const u = c.toDataURL('image/jpeg', 0.7);
    c.width = c.height = 0;
    return u;
  }

  /**
   * v25: quanto a imagem q é maior (> 1) ou menor (< 1) que a do 1×, conferindo NOS DOIS SENTIDOS
   * (1× contra a outra e a outra contra o 1×): as duas medidas têm de bater, senão "não deu para medir".
   * Lente de zoom (2,2× ou mais): compara com o meio do 1× aumentado.
   */
  function medirDosDoisLados(ref, refPerto, q) {
    const perto = (W) => {
      if (!refPerto) return null;
      const p = medirEscala(refPerto, q);
      const pr = medirEscala(q, refPerto);
      if (p.r < 0.6 || pr.r < 0.6) return null;
      const s1 = p.s * PERTO; const s2 = PERTO / pr.s;
      if (Math.abs(Math.log(s1 / s2)) > 0.15 || s1 < 1.8) return null;
      return { f: Math.sqrt(s1 * s2), r: Math.min(p.r, pr.r) };
    };
    const a = medirEscala(ref, q);
    if (a.s < 2.2) {
      const b = medirEscala(q, ref);
      if (a.r >= 0.5 && b.r >= 0.5 && Math.abs(Math.log(a.s * b.s)) < 0.15) return { f: Math.sqrt(a.s / b.s), r: Math.min(a.r, b.r) };
      if (a.r < 0.5) return perto(); // pode ser uma lente de zoom grande (a primeira medida não alcança)
      return null;
    }
    return perto();
  }
  /** v25: a lente mais parecida com o que foi medido (ou null: não deu para medir). 'igual' = a mesma imagem do 1×. */
  function sugerir(f, r) {
    if (!f) return null;
    if (f > 0.87 && f < 1.15) return 'igual';
    const p = PLAUSIVEIS.reduce((m, x) => (Math.abs(Math.log(x / f)) < Math.abs(Math.log(m / f)) ? x : m), PLAUSIVEIS[0]);
    if (Math.abs(Math.log(p / f)) > 0.18) return null;
    if (p >= 10 && r < 0.75) return null; // 10× só quando a medida é bem clara
    return p;
  }

  /**
   * v25: testa as outras câmeras de trás comparando com o 1× (duas imagens de cada uma). Devolve, para cada uma,
   * a miniatura, a medida e a lente sugerida; quem decide é a pessoa (na janela "Lentes encontradas"). Volta para o 1× no fim.
   */
  async function identificarLentes(outras, progresso) {
    const ref = await quadroEstavel(900);
    if (!ref || !estado) return null;
    const refPerto = quadroCinza(160, 90, PERTO); // o meio do 1× aumentado: mede melhor as lentes de 3×, 5×, 10×
    const mini1 = miniatura();
    const cands = [];
    for (let i = 0; i < outras.length; i++) {
      const d = outras[i];
      if (!estado) return null;
      if (progresso) progresso(i + 2, outras.length + 1);
      let ok = false;
      try { ok = await trocarPara(d.deviceId); } catch (e) { ok = false; }
      if (!estado) return null;
      if (!ok || idAtual() !== d.deviceId) { cands.push({ deviceId: d.deviceId, abriu: false }); continue; }
      const q1 = await quadroEstavel(1200);
      if (!q1 || !estado) continue;
      await esperar(250);
      await proximoQuadro($('camera-video'));
      const q2 = estado ? quadroCinza() : null;
      const mini = miniatura();
      const m1 = medirDosDoisLados(ref, refPerto, q1);
      const m2 = q2 ? medirDosDoisLados(ref, refPerto, q2) : null;
      let m = null;
      if (m1 && m2) m = Math.abs(Math.log(m1.f / m2.f)) < 0.12 ? { f: Math.sqrt(m1.f * m2.f), r: Math.min(m1.r, m2.r) } : null;
      else if (m1 || m2) { const x = m1 || m2; if (x.r >= 0.7) m = x; }
      cands.push({ deviceId: d.deviceId, abriu: true, miniatura: mini, medido: m ? Math.round(m.f * 100) / 100 : null, r: m ? Math.round(m.r * 100) / 100 : null, sugerido: sugerir(m && m.f, m && m.r) });
    }
    if (!estado) return null;
    if (idAtual() !== estado.principal) { try { await trocarPara(estado.principal); } catch (e) { /* segue na que abriu */ } }
    return { miniatura1: mini1, candidatos: cands };
  }

  /** v25: assinatura das câmeras de trás (se mudar, as lentes guardadas não valem mais). */
  const assinaturaDe = (tras) => tras.map(d => d.deviceId).sort().join('|');

  /** v25: modo "Identificar as lentes": o painel com "Começar", o progresso e o resultado (devolvido para quem chamou). */
  async function prepararIdentificar() {
    if (!estado || !estado.track) return;
    let cap = {};
    try { cap = estado.track.getCapabilities ? (estado.track.getCapabilities() || {}) : {}; } catch (e) { cap = {}; }
    const z = cap.zoom;
    const painel = $('camera-ident');
    $('camera-disparo').classList.add('oculto');
    $('camera-dica').classList.add('oculto');
    if (z && typeof z.min === 'number' && z.min < 0.95) {
      const f = Math.round(z.min * 10) / 10;
      const r = { modo: 'zoom', fator: f };
      try { await Banco.gravarConfig(CHAVE_LENTES, { assinatura: 'zoom', modo: 'zoom', lentes: [{ fator: f }], em: Date.now(), confirmado: true }); } catch (e) { /* opcional */ }
      fechar(r);
      return;
    }
    const outras = (estado.traseiras || []).filter(d => d.deviceId !== estado.principal);
    if (!outras.length) {
      try { await Banco.gravarConfig(CHAVE_LENTES, { assinatura: 'uma', lentes: [], em: Date.now(), confirmado: true }); } catch (e) { /* opcional */ }
      fechar({ modo: 'uma' });
      return;
    }
    const comecar = (titulo, texto) => {
      painel.innerHTML = `<b>${titulo}</b><p>${texto}</p>` + '<button class="botao primario" type="button" id="camera-comecar">Começar</button>';
      $('camera-comecar').onclick = aoComecar;
    };
    const aoComecar = async (ev) => {
      ev.stopPropagation();
      if (!estado || estado.ocupado) return;
      estado.ocupado = true;
      const total = outras.length + 1;
      const mostrar = (n) => {
        painel.innerHTML = `<b>Testando a câmera ${n} de ${total}…</b><p>Segure firme, apontando para a nota.</p><div class="barra"><i style="width:${Math.round((n - 1) / total * 100)}%"></i></div>`;
      };
      mostrar(1);
      let r = null;
      try { r = await identificarLentes(outras, mostrar); } catch (e) { r = null; }
      if (!estado) return;
      if (!r) { estado.ocupado = false; comecar('Não deu para testar as lentes', 'Aponte para uma nota e toque em <b>Começar</b> de novo.'); return; }
      fechar(Object.assign({ modo: 'camera', assinatura: assinaturaDe(estado.traseiras), principal: estado.principal }, r));
    };
    comecar('Identificar as lentes', 'Aponte para uma nota (ou algo com letras e detalhes), a uns 30 cm, e toque em <b>Começar</b>. Leva uns segundos: segure firme.');
    painel.classList.remove('oculto');
    prepararRecursos();
  }

  async function prepararLentes() {
    if (!estado || !estado.track) return;
    const track = estado.track;
    let cap = {};
    try { cap = track.getCapabilities ? (track.getCapabilities() || {}) : {}; } catch (e) { cap = {}; }
    const lista = [{ fator: 1, deviceId: estado.principal }];
    const z = cap.zoom;
    if (z && typeof z.min === 'number' && z.min < 0.95) {
      // 1) o celular troca de lente pelo zoom (como na câmera dele)
      estado.modoLente = 'zoom';
      lista.unshift({ fator: Math.round(z.min * 10) / 10, zoom: z.min });
      lista.forEach((l) => { if (l.fator === 1) l.zoom = 1; });
      try { await Banco.gravarConfig(CHAVE_LENTES, { assinatura: 'zoom', modo: 'zoom', lentes: [{ fator: lista[0].fator }], em: Date.now(), confirmado: true }); } catch (e) { /* opcional */ }
    } else {
      estado.modoLente = 'camera';
      const outras = (estado.traseiras || []).filter(d => d.deviceId !== estado.principal);
      if (outras.length) {
        // v25: a câmera abre na hora, com as lentes que a pessoa salvou em Configurações da câmera (nunca mede aqui).
        // As medidas automáticas da v24 (sem "confirmado") não valem: algumas vieram erradas.
        const assinatura = assinaturaDe(estado.traseiras);
        let guardado = null;
        try { guardado = await Banco.lerConfig(CHAVE_LENTES, null); } catch (e) { guardado = null; }
        const lentes = guardado && guardado.confirmado && guardado.assinatura === assinatura ? guardado.lentes : null;
        (lentes || []).forEach(l => lista.push({ fator: l.fator, deviceId: l.deviceId }));
        if (!lentes) dicaLentes();
      } else {
        try { await Banco.gravarConfig(CHAVE_LENTES, { assinatura: 'uma', lentes: [], em: Date.now(), confirmado: true }); } catch (e) { /* opcional */ }
      }
    }
    if (!estado) return;
    // uma lente por número (a primeira), da mais aberta para a mais fechada, no máximo 4
    const vistos = new Set();
    estado.lentes = lista.sort((a, b) => a.fator - b.fator).filter((l) => { const k = String(l.fator); if (vistos.has(k)) return false; vistos.add(k); return true; });
    if (estado.lentes.length > MAX_LENTES) {
      const um = estado.lentes.find(l => l.fator === 1);
      const resto = estado.lentes.filter(l => l !== um);
      const abertas = resto.filter(l => l.fator < 1).slice(-1);
      const fechadas = resto.filter(l => l.fator > 1).slice(0, MAX_LENTES - 1 - abertas.length);
      estado.lentes = abertas.concat([um], fechadas);
    }
    estado.lente = estado.lentes.findIndex(l => l.fator === 1);
    renderLentes();
  }

  function renderLentes() {
    const box = $('camera-lentes');
    if (!estado || !estado.lentes.length) { box.classList.add('oculto'); return; }
    const z = estado.zoom || 1;
    box.innerHTML = estado.lentes.map((l, i) => {
      const ativo = i === estado.lente;
      const efetivo = ativo ? l.fator * z : l.fator;
      return `<button type="button" class="${ativo ? 'on' : ''}" data-lente="${i}" aria-pressed="${ativo}" aria-label="Lente ${textoFator(efetivo, true)}">${textoFator(efetivo, ativo)}</button>`;
    }).join('');
    box.classList.remove('oculto');
  }

  async function escolherLente(i) {
    if (!estado || estado.ocupado) return;
    const l = estado.lentes[i];
    if (!l) return;
    if (i === estado.lente) { aplicarZoom(1); return; } // a lente que já está: volta para o normal (sem a pinça)
    estado.ocupado = true;
    $('camera-disparo').disabled = true;
    $('camera-msg').classList.add('oculto');
    aplicarZoom(1);
    try {
      if (estado.modoLente === 'zoom') {
        try { await estado.track.applyConstraints({ advanced: [{ zoom: l.zoom != null ? l.zoom : l.fator }] }); } catch (e) { /* segue */ }
        if (!estado) return;
        estado.lente = i;
      } else {
        const ok = await trocarPara(l.deviceId);
        if (!estado) return;
        if (ok && idAtual() === l.deviceId) estado.lente = i;
        else {
          // não abriu: some o botão desta lente e volta para o 1×
          estado.lentes.splice(i, 1);
          if (idAtual() !== estado.principal) await trocarPara(estado.principal);
          estado.lente = estado.lentes.findIndex(x => x.fator === 1);
          aviso('Essa lente não abriu aqui.', 2200);
        }
      }
    } catch (e) {
      if (estado) { pararStream(); mostrarErro(e); }
      return;
    }
    if (!estado) return;
    renderLentes();
    estado.ocupado = false;
    $('camera-disparo').disabled = false;
    if (estado.modoLente !== 'zoom') prepararRecursos();
  }

  /** v24: Configurações › "Lentes encontradas" e "Identificar de novo". v25: só as que a pessoa salvou (confirmado). */
  async function lentesGuardadas() {
    try { const g = await Banco.lerConfig(CHAVE_LENTES, null); return g && g.confirmado ? g : null; } catch (e) { return null; }
  }
  /** v25: salva as lentes escolhidas na janela "Lentes encontradas". lentes: [{ deviceId, fator, medido }] */
  async function salvarLentes(assinatura, lentes) {
    const vistos = new Set();
    const ok = (lentes || []).filter((l) => { if (!l.deviceId || !(l.fator > 0) || l.fator === 1 || vistos.has(l.fator)) return false; vistos.add(l.fator); return true; });
    await Banco.gravarConfig(CHAVE_LENTES, { assinatura, lentes: ok, em: Date.now(), confirmado: true });
  }
  /** v25: abre a câmera no modo "Identificar as lentes". Devolve { modo: 'zoom'|'uma'|'camera', ... } ou null. */
  function identificar() { return abrir({ titulo: 'Identificar as lentes', modo: 'identificar' }); }
  /** v25: na câmera, uma vez: avisa que as lentes se configuram em Configurações da câmera. */
  async function dicaLentes() {
    try {
      if (await Banco.lerConfig('dicaLentesVista', false)) return;
      await Banco.gravarConfig('dicaLentesVista', true);
    } catch (e) { return; }
    setTimeout(() => { if (estado && estado.modo !== 'identificar') aviso('Dica: em Configurações › Configurações da câmera, o app identifica as lentes (0,6, 3×…).', 5500); }, 2500);
  }
  async function esquecerLentes() {
    try { await Banco.gravarConfig(CHAVE_LENTES, null); } catch (e) { /* opcional */ }
  }

  // ------------------------------------------------------------------
  //  V12: zoom com a pinça (dois dedos). É um zoom digital: o vídeo aumenta na tela e a foto
  //  sai recortada do centro, do mesmo tamanho que aparece. De 1× a 4×.
  // ------------------------------------------------------------------
  let pinca = null;
  let pincaEm = 0;
  const ZOOM_MAX = 4;

  function textoZoom(z) { return z.toFixed(1).replace('.', ',') + '×'; }

  function aplicarZoom(z) {
    z = Math.min(ZOOM_MAX, Math.max(1, z || 1));
    if (z < 1.04) z = 1;
    if (estado) estado.zoom = z;
    const v = $('camera-video');
    if (v) v.style.transform = z > 1 ? `scale(${z})` : '';
    const p = $('camera-zoom');
    const comLentes = !!(estado && estado.lentes && estado.lentes.length);
    if (p) {
      p.textContent = textoZoom(z);
      p.classList.toggle('oculto', z === 1 || comLentes);
      p.setAttribute('aria-label', z === 1 ? '' : `Zoom ${textoZoom(z)}. Toque para voltar ao normal`);
    }
    if (comLentes) renderLentes(); // v24: o botão da lente mostra o zoom (ex.: 1,8×)
  }

  function distancia(t) {
    const dx = t[0].clientX - t[1].clientX;
    const dy = t[0].clientY - t[1].clientY;
    return Math.hypot(dx, dy) || 1;
  }

  function aoTocarZoom(ev) {
    if (!estado || ev.touches.length !== 2) return;
    pinca = { d: distancia(ev.touches), z: estado.zoom || 1 };
    pincaEm = Date.now();
    ev.preventDefault();
  }
  function aoMoverZoom(ev) {
    if (!estado) return;
    if (ev.touches.length >= 2) ev.preventDefault(); // nunca deixa a página aumentar
    if (!pinca || ev.touches.length !== 2) return;
    aplicarZoom(pinca.z * distancia(ev.touches) / pinca.d);
    pincaEm = Date.now();
  }
  function aoSoltarZoom(ev) {
    if (pinca && ev.touches.length < 2) { pinca = null; pincaEm = Date.now(); }
  }

  /** Recorta o centro da foto pelo zoom (o que aparecia na tela). */
  async function recortarCentro(foto, z) {
    try {
      let img;
      if (window.createImageBitmap) img = await createImageBitmap(foto);
      else {
        img = await new Promise((ok, falha) => {
          const i = new Image();
          i.onload = () => ok(i);
          i.onerror = falha;
          i.src = URL.createObjectURL(foto);
        });
      }
      const w = img.width;
      const h = img.height;
      const cw = Math.round(w / z);
      const ch = Math.round(h / z);
      const c = document.createElement('canvas');
      c.width = cw;
      c.height = ch;
      c.getContext('2d').drawImage(img, Math.round((w - cw) / 2), Math.round((h - ch) / 2), cw, ch, 0, 0, cw, ch);
      if (img.close) img.close();
      const b = await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.92));
      c.width = c.height = 0;
      return b && b.size ? b : foto;
    } catch (e) {
      return foto;
    }
  }

  function iniciar() {
    const cam = $('camera');
    cam.addEventListener('touchstart', aoTocarZoom, { passive: false });
    cam.addEventListener('touchmove', aoMoverZoom, { passive: false });
    cam.addEventListener('touchend', aoSoltarZoom);
    cam.addEventListener('touchcancel', aoSoltarZoom);
    $('camera-zoom').onclick = (ev) => { ev.stopPropagation(); aplicarZoom(1); };
    $('camera-fechar').onclick = () => fechar(null);
    $('camera-disparo').onclick = () => capturar();
    $('camera-lanterna').onclick = () => alternarLuz();
    $('camera-lentes').addEventListener('click', (ev) => { // v24
      ev.stopPropagation();
      const b = ev.target.closest('[data-lente]');
      if (b) escolherLente(Number(b.dataset.lente));
    });
    $('camera').addEventListener('click', (ev) => { focarEm(ev); });
    // v23: "Galeria" dentro da câmera: fecha a câmera e devolve as fotos escolhidas (a entrada do histórico fica para o recorte)
    $('camera-galeria').addEventListener('click', (ev) => ev.stopPropagation());
    $('camera-galeria-input').addEventListener('change', (e) => {
      const fotos = Array.from(e.target.files || []);
      e.target.value = '';
      if (estado && fotos.length) fechar({ galeria: fotos });
    });
    const sistema = $('camera-sistema');
    sistema.addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0];
      e.target.value = '';
      if (estado) { if (f) fechar(f); return; }
      if (esperaSistema) { const fim = esperaSistema; esperaSistema = null; fim(f || null); }
    });
    sistema.addEventListener('cancel', () => {
      if (!estado && esperaSistema) { const fim = esperaSistema; esperaSistema = null; fim(null); }
    });
    document.addEventListener('visibilitychange', () => {
      // voltando de outro app: se a câmera foi desligada pelo Android, liga de novo
      if (document.visibilityState === 'visible' && estado && estado.track && estado.track.readyState === 'ended' && !estado.ocupado) {
        pararStream();
        ligar().catch((e) => { if (estado) mostrarErro(e); });
      }
    });
  }

  /** Câmera do próprio celular (tem a tela "Repetir / OK" do Android). Precisa ser chamada logo depois de um toque. */
  function abrirSistema() {
    return new Promise((ok) => {
      if (esperaSistema) esperaSistema(null);
      esperaSistema = ok;
      const inp = $('camera-sistema');
      inp.value = '';
      inp.click();
    });
  }

  /** Esquece a câmera escolhida (a próxima abertura escolhe de novo). */
  function esquecerEscolha() {
    return Banco.gravarConfig(CHAVE, null).catch(() => { /* opcional */ });
  }

  iniciar();
  return { abrir, abrirSistema, suportada, aberta: () => !!estado, cancelar: () => fechar(null), esquecerEscolha, travarZoomDaPagina, recortarCentro,
    lentesGuardadas, esquecerLentes, textoFator, identificar, salvarLentes, _medirEscala: medirEscala, _sugerir: sugerir, // v25
    _lentes: () => (estado ? estado.lentes.map(l => l.fator) : null) }; // v24
})();
