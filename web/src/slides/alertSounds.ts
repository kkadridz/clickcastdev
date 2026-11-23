/**
 * Sons d'alerte urgente, synthétisés par le navigateur (Web Audio) :
 * aucun fichier audio à télécharger, fonctionne hors ligne.
 *
 *  - EVACUATION : sirène montante « whoop » (3 montées rapides, puis courte pause) ;
 *  - SAFETY     : alarme deux tons aigu / grave (type pompiers), puis pause ;
 *  - INFO       : carillon de 3 notes (annonce), puis longue pause.
 *
 * Le son est répété en boucle tant que l'alerte est affichée.
 *
 * Attention : les navigateurs bloquent le son tant que personne n'a touché la page.
 * Sur les mini PC, le navigateur est lancé avec l'option
 * --autoplay-policy=no-user-gesture-required (voir le guide d'installation des écrans).
 * Sinon, le son démarre au premier clic / toucher / appui sur une touche.
 */
import type { AlertSound } from '@baladna/shared';

interface Pattern {
  /** Programme un cycle complet à partir de l'instant t (secondes, horloge audio). */
  schedule: (ctx: AudioContext, out: AudioNode, t: number) => void;
  /** Durée d'un cycle, pause comprise (secondes). */
  cycle: number;
}

/** Note simple avec enveloppe (attaque / maintien / extinction). */
function tone(ctx: AudioContext, out: AudioNode, opts: { type: OscillatorType; from: number; to?: number; start: number; duration: number; volume: number; release?: number }) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = opts.type;
  osc.frequency.setValueAtTime(opts.from, opts.start);
  if (opts.to) osc.frequency.exponentialRampToValueAtTime(opts.to, opts.start + opts.duration);
  const release = opts.release ?? 0.03;
  gain.gain.setValueAtTime(0.0001, opts.start);
  gain.gain.exponentialRampToValueAtTime(opts.volume, opts.start + 0.02);
  gain.gain.setValueAtTime(opts.volume, opts.start + Math.max(0.02, opts.duration - release));
  gain.gain.exponentialRampToValueAtTime(0.0001, opts.start + opts.duration + release);
  osc.connect(gain).connect(out);
  osc.start(opts.start);
  osc.stop(opts.start + opts.duration + release + 0.05);
}

/** Cloche (fondamentale + harmoniques, extinction lente). */
function bell(ctx: AudioContext, out: AudioNode, freq: number, start: number) {
  [
    [1, 0.35],
    [2, 0.12],
    [3, 0.05],
  ].forEach(([mult, vol]) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq * mult!;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(vol!, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 1.6);
    osc.connect(gain).connect(out);
    osc.start(start);
    osc.stop(start + 1.7);
  });
}

export const SOUND_PATTERNS: Record<AlertSound, Pattern> = {
  EVACUATION: {
    cycle: 3.6,
    schedule(ctx, out, t) {
      for (let i = 0; i < 3; i++) tone(ctx, out, { type: 'sawtooth', from: 420, to: 1350, start: t + i * 0.95, duration: 0.85, volume: 0.22, release: 0.06 });
    },
  },
  SAFETY: {
    cycle: 3.4,
    schedule(ctx, out, t) {
      for (let i = 0; i < 6; i++) tone(ctx, out, { type: 'square', from: i % 2 === 0 ? 960 : 720, start: t + i * 0.36, duration: 0.33, volume: 0.13 });
    },
  },
  INFO: {
    cycle: 6.5,
    schedule(ctx, out, t) {
      [659.25, 830.61, 987.77].forEach((f, i) => bell(ctx, out, f, t + i * 0.42));
    },
  },
};

/** Lecteur de sons d'alerte (un seul son à la fois). */
export class AlertSoundPlayer {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private playing: AlertSound | null = null;
  private unlockBound = () => void this.unlock();

  /** Appelé quand le navigateur bloque / débloque le son. */
  constructor(private readonly onBlockedChange?: (blocked: boolean) => void) {}

  private context(): AudioContext {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      // Compresseur : évite la saturation, volume homogène entre les 3 sons.
      const comp = this.ctx.createDynamicsCompressor();
      this.master = this.ctx.createGain();
      this.master.gain.value = 1;
      this.master.connect(comp).connect(this.ctx.destination);
      this.ctx.onstatechange = () => this.reportBlocked();
    }
    return this.ctx;
  }

  private reportBlocked() {
    const blocked = !!this.playing && this.ctx?.state !== 'running';
    this.onBlockedChange?.(blocked);
    if (blocked) {
      // Le premier geste (clic, toucher, touche) débloque le son.
      for (const ev of ['pointerdown', 'keydown', 'touchstart'] as const) window.addEventListener(ev, this.unlockBound, { once: true });
    }
  }

  private async unlock() {
    try {
      await this.ctx?.resume();
    } catch {
      /* toujours bloqué : on réessaiera au prochain geste */
    }
    this.reportBlocked();
  }

  /** Joue un son : en boucle (écrans) ou une seule fois (écoute dans le back-office). */
  play(sound: AlertSound, { loop = true, onEnd }: { loop?: boolean; onEnd?: () => void } = {}) {
    this.stop();
    const ctx = this.context();
    this.playing = sound;
    void ctx.resume().catch(() => undefined);
    const pattern = SOUND_PATTERNS[sound];
    const run = () => {
      if (this.playing !== sound) return;
      // Si le son est bloqué, on n'empile pas de notes : on réessaie au cycle suivant.
      if (ctx.state === 'running') pattern.schedule(ctx, this.master!, ctx.currentTime + 0.05);
      this.timer = setTimeout(
        () => {
          if (loop) run();
          else {
            this.playing = null;
            onEnd?.();
          }
        },
        pattern.cycle * 1000,
      );
    };
    // Petit délai : laisse au navigateur le temps de démarrer l'audio.
    this.timer = setTimeout(run, 60);
    setTimeout(() => this.reportBlocked(), 400);
  }

  stop() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.playing = null;
    // Coupe net les notes déjà programmées.
    if (this.ctx && this.master) {
      this.master.disconnect();
      const comp = this.ctx.createDynamicsCompressor();
      this.master = this.ctx.createGain();
      this.master.connect(comp).connect(this.ctx.destination);
    }
    this.onBlockedChange?.(false);
  }

  dispose() {
    this.stop();
    void this.ctx?.close().catch(() => undefined);
    this.ctx = null;
  }
}
