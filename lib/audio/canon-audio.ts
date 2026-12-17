import type { Beat, Chart } from "@/lib/game/chart";

/**
 * Pachelbel's ground bass (D A B F# G D G A) and two upper canon voices,
 * arranged here from the public-domain score and synthesized in the browser.
 */
const BASS = [146.83, 110.0, 123.47, 92.5, 98.0, 73.42, 98.0, 110.0];
const MELODY = [739.99, 659.25, 587.33, 554.37, 493.88, 440.0, 493.88, 554.37];
const HARMONY = [587.33, 554.37, 493.88, 440.0, 392.0, 369.99, 392.0, 440.0];

/** Pitch multipliers by where a note sits in its beat: on the beat, eighth, first and last sixteenth. */
const DEGREE_PITCH = [1, 1.5, 2, 1.5];

/** The climax figure: sixteenths climbing through the chord, as multiples of the harmony note. */
const RUN = [1, 1.25, 1.5, 2];

const LOOKAHEAD = 0.12;
const TICK_MS = 25;

/**
 * Owns the AudioContext, the backing-track scheduler, and the player's hit sounds.
 * The context clock doubles as the game clock so judgment and sound share one timeline.
 */
export class CanonAudio {
  private ctx: AudioContext;
  private master: GainNode;
  private noise: AudioBuffer;
  private timer: ReturnType<typeof setInterval> | null = null;
  /** Audio-clock time the song started; Infinity while no song is running. */
  private songStart = Infinity;
  private holdVoice: { osc: OscillatorNode; gain: GainNode } | null = null;

  constructor() {
    this.ctx = new AudioContext();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.8;
    this.master.connect(this.ctx.destination);
    this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }

  /**
   * Must run inside a user gesture so the browser lets sound play. Also rewinds the
   * clock so a new round never sees the previous song's time before `start`.
   */
  async unlock() {
    this.stop();
    this.songStart = Infinity;
    if (this.ctx.state !== "running") await this.ctx.resume();
  }

  /**
   * Freezes the audio clock, which also freezes the game clock and the backing
   * scheduler, so the song resumes exactly where it stopped.
   */
  async pause() {
    this.stopHold();
    if (this.ctx.state === "running") await this.ctx.suspend();
  }

  /**
   * Restarts the clock from a gesture, rewound by `leadIn` seconds so notes fall
   * back into place before play reaches the point where it paused.
   */
  async resume(leadIn: number) {
    this.songStart += leadIn;
    if (this.ctx.state !== "running") await this.ctx.resume();
  }

  /** Seconds since the song started, on the audio clock. */
  songTime() {
    return this.ctx.currentTime - this.songStart;
  }

  /**
   * Starts the song shortly from now. The chart is written as the song plays, so the
   * scheduler re-reads its beats every tick and layers the instruments the player has earned.
   */
  start(chart: Chart, stage: () => number) {
    this.stop();
    this.songStart = this.ctx.currentTime + 0.1;
    let scheduledTo = -Infinity;
    this.timer = setInterval(() => {
      const horizon = this.songTime() + LOOKAHEAD;
      for (const beat of chart.beats ?? []) {
        if (beat.time <= scheduledTo || beat.time >= horizon) continue;
        scheduledTo = beat.time;
        this.playBackingBeat(this.songStart + beat.time, beat, stage());
      }
    }, TICK_MS);
  }

  /** Silences the backing and any held note. */
  stop() {
    this.clearTimer();
    this.stopHold();
  }

  dispose() {
    this.stop();
    void this.ctx.close();
  }

  /** The player's own note for a tap, played immediately. */
  playTap(instrument: "cello" | "drums" | "violin", step: number, degree = 0) {
    const at = this.ctx.currentTime;
    if (instrument === "cello") {
      this.tone(BASS[step % 8] * 2 * DEGREE_PITCH[degree], at, 0.45, "triangle", 0.5, 1800);
    } else if (instrument === "violin") {
      this.tone(MELODY[step % 8] * DEGREE_PITCH[degree], at, 0.28, "sawtooth", 0.2, 3200);
    } else if (degree === 0) {
      this.kick(at, 0.9);
      this.snare(at, 0.6);
    } else if (degree === 1) {
      this.snare(at, 0.7);
    } else {
      this.hat(at, 0.5);
      this.snare(at, 0.25);
    }
  }

  startHold(step: number) {
    this.stopHold();
    const at = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.value = MELODY[step % 8];
    filter.type = "lowpass";
    filter.frequency.value = 3200;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(0.22, at + 0.04);
    osc.connect(filter).connect(gain).connect(this.master);
    osc.start(at);
    this.holdVoice = { osc, gain };
  }

  stopHold() {
    if (!this.holdVoice) return;
    const { osc, gain } = this.holdVoice;
    const at = this.ctx.currentTime;
    gain.gain.cancelScheduledValues(at);
    gain.gain.setValueAtTime(gain.gain.value, at);
    gain.gain.linearRampToValueAtTime(0, at + 0.08);
    osc.stop(at + 0.1);
    this.holdVoice = null;
  }

  /** A soft click for a press that met no note. */
  playEmpty() {
    this.tone(330, this.ctx.currentTime, 0.06, "sine", 0.12);
  }

  /**
   * One beat of the fixed excerpt. `stage` is how many instruments the player has earned;
   * `beat.energy` is how busy the music itself is at this point, so the piece builds the
   * same way every play and never changes tempo or position.
   */
  private playBackingBeat(at: number, beat: Beat, stage: number) {
    const { chord, length, energy } = beat;
    const half = length / 2;
    const quarter = half / 2;
    // Cello: the ground bass, with driving eighth-note pulses once the variations get busy.
    this.tone(BASS[chord], at, length * 0.95, "triangle", 0.35, 900);
    if (energy >= 1) this.tone(BASS[chord] * 2, at + half, half * 0.9, "triangle", 0.16, 1400);
    if (stage >= 2) {
      // Drums: kick on the odd beats, snare on the even ones, eighth-note hats.
      if (chord % 2 === 0) this.kick(at, 0.7);
      else this.snare(at, 0.35);
      this.hat(at, 0.18);
      this.hat(at + half, 0.12);
      if (energy >= 2) {
        // Sixteenth hats and a pushed kick.
        this.hat(at + quarter, 0.1);
        this.hat(at + half + quarter, 0.1);
        this.kick(at + half, 0.45);
      }
    }
    if (stage >= 3) {
      // Violin: a harmony a third under the player's melody; in the runs it fills with sixteenths.
      this.tone(HARMONY[chord], at, length * 0.9, "sawtooth", 0.08, 2600);
      if (energy >= 2) {
        this.tone(HARMONY[chord] * 2, at + quarter, quarter * 1.6, "sawtooth", 0.06, 3600);
        this.tone(MELODY[chord], at + half, half * 0.9, "sawtooth", 0.07, 3600);
      }
      if (energy >= 3) {
        // The climax's running sixteenths, climbing through the chord.
        RUN.forEach((ratio, i) => this.tone(HARMONY[chord] * ratio, at + i * quarter, quarter * 0.9, "triangle", 0.07, 4200));
      }
    }
  }

  private tone(freq: number, at: number, dur: number, type: OscillatorType, vol: number, cutoff = 8000) {
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    filter.type = "lowpass";
    filter.frequency.value = cutoff;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(vol, at + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, at + dur);
    osc.connect(filter).connect(gain).connect(this.master);
    osc.start(at);
    osc.stop(at + dur + 0.02);
  }

  private kick(at: number, vol: number) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.frequency.setValueAtTime(140, at);
    osc.frequency.exponentialRampToValueAtTime(45, at + 0.12);
    gain.gain.setValueAtTime(vol, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.25);
    osc.connect(gain).connect(this.master);
    osc.start(at);
    osc.stop(at + 0.26);
  }

  private snare(at: number, vol: number) {
    this.noiseBurst(at, 0.15, vol, "highpass", 1200);
  }

  private hat(at: number, vol: number) {
    this.noiseBurst(at, 0.04, vol, "highpass", 7000);
  }

  private noiseBurst(at: number, dur: number, vol: number, type: BiquadFilterType, freq: number) {
    const src = this.ctx.createBufferSource();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    src.buffer = this.noise;
    filter.type = type;
    filter.frequency.value = freq;
    gain.gain.setValueAtTime(vol, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + dur);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(at);
    src.stop(at + dur);
  }

  private clearTimer() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}
