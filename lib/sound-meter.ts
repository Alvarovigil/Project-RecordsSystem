import { openMicrophone } from "@/lib/platform";

/** del bombo a los platos: por debajo y por encima no hay nada que ver */
const LOW = 45;
const HIGH = 11000;
/** cuánto margen hay entre lo más fuerte y lo que ya no levanta barra */
const RANGE = 42;

/** junta las muestras de 128 en 128 hasta unas pocas por segundo, y las manda */
const TAP = `registerProcessor("tap", class extends AudioWorkletProcessor {
  constructor() { super(); this.all = new Float32Array(4096); this.n = 0; this.port.onmessage = (e) => { this.to = e.data; }; }
  process([[x]]) {
    if (!x || !this.to) return true;
    this.all.set(x, this.n);
    this.n += x.length;
    if (this.n >= this.all.length) { this.to.postMessage(this.all, [this.all.buffer]); this.all = new Float32Array(4096); this.n = 0; }
    return true;
  }
});`;

/**
 * Lo que suena, en barras.
 *
 * Oye por el micro y reparte el sonido en bandas como lo hace el oído: cada
 * barra es el mismo salto de tono, no los mismos hercios.
 * El volumen se ajusta solo, porque un tocadiscos al fondo del salón llega
 * veinte veces más flojo que uno al lado del portátil.
 *
 * Aquí el sonido ni se graba ni sale del navegador. Quien quiera saber qué
 * canción es recibe una copia por `tap` (lib/ear, que la mira aquí mismo) o graba
 * unos segundos de `mic` (lib/recognise, solo si está encendido).
 */
export class SoundMeter {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private stream: MediaStream | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private freq = new Float32Array(0);
  private wave = new Float32Array(0);
  private loudest = -40;
  private turn = 0;

  get open(): boolean {
    return this.stream !== null;
  }

  /** el micro abierto, para quien quiera grabar un trozo; cerrarlo es cosa de aquí */
  get mic(): MediaStream | null {
    return this.stream;
  }

  /**
   * Las muestras tal cual, por un canal: se pueden escuchar en otro hilo sin
   * pasar por este, que está dibujando. Null si el navegador no sabe.
   */
  async tap(): Promise<{ port: MessagePort; rate: number } | null> {
    const { ctx, source } = this;
    if (!ctx || !source || !ctx.audioWorklet) return null;
    const file = URL.createObjectURL(new Blob([TAP], { type: "text/javascript" }));
    try {
      await ctx.audioWorklet.addModule(file);
      if (this.ctx !== ctx) return null;
      const node = new AudioWorkletNode(ctx, "tap", { numberOfInputs: 1, numberOfOutputs: 0, channelCount: 1, channelCountMode: "explicit" });
      const { port1, port2 } = new MessageChannel();
      node.port.postMessage(port1, [port1]);
      source.connect(node);
      return { port: port2, rate: ctx.sampleRate };
    } catch {
      return null;
    } finally {
      URL.revokeObjectURL(file);
    }
  }

  /** falla si la persona dice que no, o si no hay micro. `onLost`: lo han quitado */
  async listen(onLost: () => void): Promise<void> {
    this.stop();
    const turn = this.turn;
    const ctx = new AudioContext();
    this.ctx = ctx;
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 4096;
    analyser.minDecibels = -120;
    analyser.smoothingTimeConstant = 0.55;
    this.freq = new Float32Array(analyser.frequencyBinCount);
    this.wave = new Float32Array(1024);
    this.loudest = -40;
    this.analyser = analyser;
    const stream = await openMicrophone();
    // cerraron mientras el navegador preguntaba: el micro no se queda abierto
    if (turn !== this.turn) return stream.getTracks().forEach((t) => t.stop());
    this.stream = stream;
    const track = stream.getAudioTracks()[0];
    track?.addEventListener("ended", () => this.stream === stream && onLost());
    this.source = ctx.createMediaStreamSource(stream);
    this.source.connect(analyser);
    // una llamada o el bloqueo de pantalla lo dejan mudo sin avisar: se intenta
    // despertar, y si no vuelve se dice
    const well = () => ctx.state === "running" && !track?.muted;
    const wake = () => {
      if (this.ctx !== ctx) return document.removeEventListener("visibilitychange", wake);
      if (document.hidden || well()) return;
      void ctx.resume().catch(() => {});
      setTimeout(() => this.ctx === ctx && !document.hidden && !well() && onLost(), 4000);
    };
    ctx.addEventListener("statechange", wake);
    track?.addEventListener("mute", wake);
    document.addEventListener("visibilitychange", wake);
    // con el micro concedido ya no hace falta otro toque para que arranque
    wake();
  }

  stop() {
    this.turn++;
    this.stream?.getTracks().forEach((t) => t.stop());
    void this.ctx?.close().catch(() => {});
    this.ctx = this.analyser = this.stream = this.source = null;
  }

  /** la onda tal cual, ahora mismo; ceros si no hay micro */
  trace(out: Float32Array<ArrayBuffer>) {
    if (this.analyser) this.analyser.getFloatTimeDomainData(out);
    else out.fill(0);
  }

  /** rellena `bars` de 0 a 1 y dice si de verdad está sonando algo */
  read(bars: Float32Array, dt: number): boolean {
    const { analyser, ctx } = this;
    if (!analyser || !ctx) {
      bars.fill(0);
      return false;
    }
    analyser.getFloatFrequencyData(this.freq);
    analyser.getFloatTimeDomainData(this.wave);
    let power = 0;
    for (const w of this.wave) power += w * w;
    const heard = 10 * Math.log10(power / this.wave.length + 1e-12) > -56;

    const perBin = ctx.sampleRate / analyser.fftSize;
    const step = Math.pow(HIGH / LOW, 1 / bars.length);
    let peak = -120;
    for (let i = 0; i < bars.length; i++) {
      const from = (LOW * Math.pow(step, i)) / perBin;
      const to = Math.max(from + 1, from * step);
      // en los graves caben varias barras en un mismo tramo: se reparte
      let db = -120;
      for (let b = from; b < to; b++) {
        const k = Math.floor(b);
        const here = this.freq[k] + (this.freq[k + 1] - this.freq[k]) * (b - k);
        if (here > db) db = here;
      }
      // los agudos llegan siempre más flojos; sin esto la derecha no se mueve
      db += 3.4 * Math.log2((from * perBin) / 200);
      bars[i] = db;
      if (db > peak) peak = db;
    }
    // sube enseguida y baja despacio; con suelo, o el silencio parecería música
    this.loudest = Math.max(-66, peak > this.loudest ? peak : this.loudest - 2.5 * dt);
    for (let i = 0; i < bars.length; i++) {
      const v = Math.max(0, Math.min(1, (bars[i] - this.loudest + RANGE) / RANGE));
      bars[i] = heard ? Math.pow(v, 1.7) : 0;
    }
    return heard;
  }
}
