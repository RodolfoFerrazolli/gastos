// =====================================================================
//  GRAVAÇÃO DE ÁUDIO (o Chrome grava em WebM/Opus, aceito pelo Gemini)
// =====================================================================
const Gravador = (() => {
  let rec = null;
  let fluxo = null;
  let partes = [];
  let inicio = 0;
  let travaTela = null;

  function suportado() {
    return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
  }

  function tipoPreferido() {
    const tipos = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
    return tipos.find(t => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || '';
  }

  async function iniciar() {
    fluxo = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 }
    });
    const tipo = tipoPreferido();
    try {
      rec = new MediaRecorder(fluxo, tipo ? { mimeType: tipo, audioBitsPerSecond: 32000 } : { audioBitsPerSecond: 32000 });
    } catch (e) {
      rec = new MediaRecorder(fluxo);
    }
    partes = [];
    rec.ondataavailable = (e) => { if (e.data && e.data.size) partes.push(e.data); };
    rec.start(1000);
    inicio = Date.now();
    // mantém a tela acesa durante a gravação
    try {
      if ('wakeLock' in navigator) travaTela = await navigator.wakeLock.request('screen');
    } catch (e) { travaTela = null; }
  }

  function parar() {
    return new Promise((ok) => {
      if (!rec) return ok(null);
      const r = rec;
      r.onstop = async () => {
        const tipo = r.mimeType || 'audio/webm';
        let blob = new Blob(partes, { type: tipo });
        const ms = Date.now() - inicio;
        const duracao = Math.max(1, Math.round(ms / 1000));
        limpar();
        if (blob.size && /webm/i.test(tipo)) blob = await comDuracao(blob, ms); // v19: o tocador mostra a barra certa
        ok(blob.size ? { blob, duracao } : null);
      };
      try { r.stop(); } catch (e) { limpar(); ok(null); }
    });
  }

  /**
   * v19: o Chrome grava o webm sem a duração (por isso a barrinha do tocador ia direto para o fim).
   * Aqui a duração é escrita no começo do arquivo (no bloco "Info"). Se algo não bater, fica o arquivo como veio.
   */
  async function comDuracao(blob, ms) {
    try {
      const cab = new Uint8Array(await blob.slice(0, Math.min(blob.size, 4096)).arrayBuffer());
      const lerId = (p) => { const b = cab[p]; const n = b >= 0x80 ? 1 : b >= 0x40 ? 2 : b >= 0x20 ? 3 : b >= 0x10 ? 4 : 0; if (!n) throw 0; let v = 0; for (let i = 0; i < n; i++) v = v * 256 + cab[p + i]; return { v, n }; };
      const lerTam = (p) => {
        const b = cab[p]; let n = 1; while (n <= 8 && !(b & (0x80 >> (n - 1)))) n++; if (n > 8) throw 0;
        let v = b & (0xff >> n), cheio = v === (0xff >> n);
        for (let i = 1; i < n; i++) { v = v * 256 + cab[p + i]; if (cab[p + i] !== 0xff) cheio = false; }
        return { v: cheio ? -1 : v, n };
      };
      let p = 0;
      let e = lerId(p); if (e.v !== 0x1A45DFA3) return blob; // EBML
      let t = lerTam(p + e.n); p += e.n + t.n + t.v;
      e = lerId(p); if (e.v !== 0x18538067) return blob; // Segment
      t = lerTam(p + e.n); p += e.n + t.n;
      for (let volta = 0; volta < 8 && p < cab.length - 12; volta++) {
        e = lerId(p); t = lerTam(p + e.n);
        if (e.v === 0x1549A966) { // Info
          const ini = p + e.n + t.n, fim = ini + t.v;
          if (t.v < 0 || fim > cab.length) return blob;
          for (let q = ini; q < fim;) { const f = lerId(q); const ft = lerTam(q + f.n); if (f.v === 0x4489) return blob; q += f.n + ft.n + ft.v; } // já tem
          const dur = new Uint8Array(11); dur.set([0x44, 0x89, 0x88]); new DataView(dur.buffer).setFloat64(3, ms); // em milissegundos (TimecodeScale padrão)
          const novoTam = t.v + 11;
          const tam = new Uint8Array(8); tam[0] = 0x01; let x = novoTam; for (let i = 7; i >= 1; i--) { tam[i] = x % 256; x = Math.floor(x / 256); }
          return new Blob([cab.slice(0, p + e.n), tam, dur, cab.slice(ini, fim), blob.slice(fim)], { type: blob.type });
        }
        if (t.v < 0) return blob;
        p += e.n + t.n + t.v;
      }
    } catch (x) { /* fica como veio */ }
    return blob;
  }

  function cancelar() {
    try {
      if (rec && rec.state !== 'inactive') { rec.onstop = null; rec.stop(); }
    } catch (e) { /* ignora */ }
    limpar();
  }

  function limpar() {
    if (fluxo) fluxo.getTracks().forEach(t => t.stop());
    fluxo = null;
    rec = null;
    partes = [];
    if (travaTela) { travaTela.release().catch(() => {}); travaTela = null; }
  }

  const segundos = () => (rec ? Math.floor((Date.now() - inicio) / 1000) : 0);
  const gravando = () => !!rec && rec.state === 'recording';
  /** v17: o que já foi gravado até agora (vai para o rascunho, caso o app seja fechado no meio da gravação). */
  function parcial() {
    if (!rec || !partes.length) return null;
    return { blob: new Blob(partes, { type: rec.mimeType || 'audio/webm' }), duracao: Math.max(1, segundos()) };
  }

  return { suportado, iniciar, parar, cancelar, segundos, gravando, parcial };
})();
