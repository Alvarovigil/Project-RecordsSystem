import { openMicrophone } from "@/lib/platform";

/** del bombo a los platos: por debajo y por encima no hay nada que ver */
const LOW = 45;
const HIGH = 11000;
/** cuánto margen hay entre lo más fuerte y lo que ya no levanta barra */
const RANGE = 42;

/**
 * Lo que suena, en barras.
 *
 * Oye por el micro o por un fragmento, y reparte el sonido en bandas como lo
 * hace el oído: cada barra es el mismo salto de tono, no los mismos hercios.
 * El volumen se ajusta solo, porque un tocadiscos al fondo del salón llega
 * veinte veces más flojo que uno al lado del portátil.
 *
 * El sonido no sale de aquí: ni se graba ni se manda a ningún sitio.
 */
export class SoundMeter {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private stream: MediaStream | null = null;
  private audio: HTMLAudioElement | null = null;
  private freq = new Float32Array(0);
  private wave = new Float32Array(0);
  private loudest = -40;
  private turn = 0;

  private async open() {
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
    await ctx.resume();
    return { ctx, analyser, turn };
  }

  /** falla si la persona dice que no, o si no hay micro */
  async listen(): Promise<void> {
    const { ctx, analyser, turn } = await this.open();
    const stream = await openMicrophone();
    // cerraron mientras el navegador preguntaba: el micro no se queda abierto
    if (turn !== this.turn) return stream.getTracks().forEach((t) => t.stop());
    this.stream = stream;
    ctx.createMediaStreamSource(stream).connect(analyser);
  }

  /** `src` tiene que ser de esta web: de fuera, el navegador no deja medirlo */
  async sample(src: string, onEnd: () => void): Promise<void> {
    const { ctx, analyser, turn } = await this.open();
    if (turn !== this.turn) return;
    const audio = new Audio(src);
    this.audio = audio;
    const node = ctx.createMediaElementSource(audio);
    node.connect(analyser);
    analyser.connect(ctx.destination);
    audio.addEventListener("ended", () => this.audio === audio && onEnd());
    await audio.play();
  }

  /** por dónde va el fragmento; con el micro no se sabe */
  get position(): { at: number; length: number } | null {
    const a = this.audio;
    return a && a.duration > 0 ? { at: a.currentTime, length: a.duration } : null;
  }

  stop() {
    this.turn++;
    this.stream?.getTracks().forEach((t) => t.stop());
    if (this.audio) {
      this.audio.pause();
      this.audio.removeAttribute("src");
      this.audio.load();
    }
    void this.ctx?.close().catch(() => {});
    this.ctx = this.analyser = this.stream = this.audio = null;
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
