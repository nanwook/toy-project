import type { Chart } from "@/lib/game/chart";

/**
 * Pachelbel's ground bass (D A B F# G D G A) and two upper canon voices,
 * arranged here from the public-domain score and synthesized in the browser.
 */
const BASS = [146.83, 110.0, 123.47, 92.5, 98.0, 73.42, 98.0, 110.0];
const MELODY = [739.99, 659.25, 587.33, 554.37, 493.88, 440.0, 493.88, 554.37];
const HARMONY = [587.33, 554.37, 493.88, 440.0, 392.0, 369.99, 392.0, 440.0];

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

  /** Starts the song shortly from now and schedules backing beats by the current stage. */
  start(chart: Chart, stage: () => number) {
    this.stop();
    this.songStart = this.ctx.currentTime + 0.1;
    const beats = chart.sections.flatMap((section) => {
      const beat = 60 / section.bpm;
      const count = Math.round((section.end - section.start) / beat);
      return Array.from({ length: count }, (_, i) => ({ time: section.start + i * beat, index: i, beat }));
    });
    let next = 0;
    this.timer = setInterval(() => {
      const horizon = this.songTime() + LOOKAHEAD;
      while (next < beats.length && beats[next].time < horizon) {
        const { time, index, beat } = beats[next++];
        this.playBackingBeat(this.songStart + time, index, beat, stage());
      }
      if (next >= beats.length) this.clearTimer();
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
  playTap(instrument: "cello" | "drums", step: number) {
    const at = this.ctx.currentTime;
    if (instrument === "cello") {
      this.tone(BASS[step % 8] * 2, at, 0.45, "triangle", 0.5, 1800);
    } else {
      this.kick(at, 0.9);
      this.snare(at, 0.6);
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

  private playBackingBeat(at: number, index: number, beat: number, stage: number) {
    const chord = index % 8;
    // Stage 1: cello ground bass.
    this.tone(BASS[chord], at, beat * 0.95, "triangle", 0.35, 900);
    if (stage >= 2) {
      // Stage 2: drums — kick on 1 and 3, snare on 2 and 4, eighth-note hats.
      if (index % 2 === 0) this.kick(at, 0.7);
      else this.snare(at, 0.35);
      this.hat(at, 0.18);
      this.hat(at + beat / 2, 0.12);
    }
    if (stage >= 3) {
      // Stage 3: violin harmony a third under the player's melody.
      this.tone(HARMONY[chord], at, beat * 0.9, "sawtooth", 0.08, 2600);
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
