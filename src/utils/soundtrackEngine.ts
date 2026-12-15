import type { Soundtrack } from '../types/story';

const NOTE_FREQUENCIES: Record<string, number> = {
  C3: 130.81, 'C#3': 138.59, Db3: 138.59, D3: 146.83, 'D#3': 155.56, Eb3: 155.56,
  E3: 164.81, F3: 174.61, 'F#3': 185.0, Gb3: 185.0, G3: 196.0, 'G#3': 207.65,
  Ab3: 207.65, A3: 220.0, 'A#3': 233.08, Bb3: 233.08, B3: 246.94,
  C4: 261.63, 'C#4': 277.18, Db4: 277.18, D4: 293.66, 'D#4': 311.13, Eb4: 311.13,
  E4: 329.63, F4: 349.23, 'F#4': 369.99, Gb4: 369.99, G4: 392.0, 'G#4': 415.3,
  Ab4: 415.3, A4: 440.0, 'A#4': 466.16, Bb4: 466.16, B4: 493.88,
  C5: 523.25, 'C#5': 554.37, Db5: 554.37, D5: 587.33, 'D#5': 622.25, Eb5: 622.25,
  E5: 659.25, F5: 698.46, 'F#5': 739.99, Gb5: 739.99, G5: 783.99, A5: 880.0, B5: 987.77,
};

const CHORD_VOICINGS: Record<string, number[]> = {
  C: [130.81, 164.81, 196.0],
  Cm: [130.81, 155.56, 196.0],
  D: [146.83, 185.0, 220.0],
  Dm: [146.83, 174.61, 220.0],
  E: [164.81, 207.65, 246.94],
  Em: [164.81, 196.0, 246.94],
  E7: [164.81, 207.65, 293.66],
  F: [174.61, 220.0, 261.63],
  Fm: [174.61, 207.65, 261.63],
  G: [196.0, 246.94, 293.66],
  Gm: [196.0, 233.08, 293.66],
  A: [220.0, 277.18, 329.63],
  Am: [220.0, 261.63, 329.63],
  B: [246.94, 311.13, 369.99],
  Bm: [246.94, 293.66, 369.99],
};

function chordToFreqs(chordName: string): number[] {
  const clean = chordName.trim().replace(/maj7|7|sus2|sus4/g, '');
  return CHORD_VOICINGS[chordName.trim()] || CHORD_VOICINGS[clean] || CHORD_VOICINGS.Am;
}

class SoundtrackSynth {
  private ctx: AudioContext | null = null;
  private stopTimer: number | null = null;
  private activeNodes: AudioNode[] = [];

  stop() {
    if (this.stopTimer !== null) {
      window.clearTimeout(this.stopTimer);
      this.stopTimer = null;
    }
    for (const node of this.activeNodes) {
      try {
        if ('stop' in node && typeof (node as OscillatorNode).stop === 'function') {
          (node as OscillatorNode).stop();
        }
        node.disconnect();
      } catch {
        // Ignore already stopped oscillators
      }
    }
    this.activeNodes = [];
  }

  play(track: Soundtrack, onEnded?: () => void): number {
    this.stop();
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    const ctx = this.ctx;
    const now = ctx.currentTime + 0.06;
    const stepSec = 60 / Math.max(55, Math.min(180, track.tempo)) / 2;
    const totalNotes = Math.max(16, track.melody.length);
    const totalDuration = totalNotes * stepSec + 1.2;

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.28, now);
    master.connect(ctx.destination);
    this.activeNodes.push(master);

    // Warm cinematic pad chords
    const chordDuration = totalDuration / Math.max(1, track.chords.length);
    track.chords.forEach((chordName, i) => {
      const start = now + i * chordDuration;
      const freqs = chordToFreqs(chordName);
      freqs.forEach((freq) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, start);

        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.08, start + 0.25);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + chordDuration);

        osc.connect(gain);
        gain.connect(master);
        osc.start(start);
        osc.stop(start + chordDuration + 0.05);
        this.activeNodes.push(osc, gain);
      });
    });

    // Expressive electric-piano bell melody
    track.melody.forEach((note, idx) => {
      if (note === 'REST') return;
      const freq = NOTE_FREQUENCIES[note];
      if (!freq) return;
      const start = now + idx * stepSec;

      const osc = ctx.createOscillator();
      const overtone = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      overtone.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      overtone.frequency.setValueAtTime(freq * 2, start);

      const overtoneGain = ctx.createGain();
      overtoneGain.gain.setValueAtTime(0.15, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.22, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + stepSec * 1.85);

      osc.connect(gain);
      overtone.connect(overtoneGain);
      overtoneGain.connect(gain);
      gain.connect(master);

      osc.start(start);
      overtone.start(start);
      osc.stop(start + stepSec * 1.9);
      overtone.stop(start + stepSec * 1.9);
      this.activeNodes.push(osc, overtone, overtoneGain, gain);
    });

    this.stopTimer = window.setTimeout(() => {
      this.stop();
      onEnded?.();
    }, totalDuration * 1000);

    return totalDuration;
  }

  async renderToWavUrl(track: Soundtrack): Promise<string> {
    const sampleRate = 22050;
    const stepSec = 60 / Math.max(55, Math.min(180, track.tempo)) / 2;
    const totalDuration = Math.max(16, track.melody.length) * stepSec + 1.0;
    const frameCount = Math.ceil(totalDuration * sampleRate);
    const offline = new OfflineAudioContext(1, frameCount, sampleRate);

    const master = offline.createGain();
    master.gain.setValueAtTime(0.32, 0);
    master.connect(offline.destination);

    const chordDuration = totalDuration / Math.max(1, track.chords.length);
    track.chords.forEach((chordName, i) => {
      const start = i * chordDuration;
      chordToFreqs(chordName).forEach((freq) => {
        const osc = offline.createOscillator();
        const gain = offline.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.09, start + 0.2);
        gain.gain.linearRampToValueAtTime(0.001, start + chordDuration);
        osc.connect(gain);
        gain.connect(master);
        osc.start(start);
        osc.stop(start + chordDuration);
      });
    });

    track.melody.forEach((note, idx) => {
      if (note === 'REST') return;
      const freq = NOTE_FREQUENCIES[note];
      if (!freq) return;
      const start = idx * stepSec;
      const osc = offline.createOscillator();
      const gain = offline.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.24, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + stepSec * 1.8);
      osc.connect(gain);
      gain.connect(master);
      osc.start(start);
      osc.stop(start + stepSec * 1.85);
    });

    const buffer = await offline.startRendering();
    const wavBlob = audioBufferToWavBlob(buffer);
    return URL.createObjectURL(wavBlob);
  }
}

function audioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = 1;
  const sampleRate = buffer.sampleRate;
  const samples = buffer.getChannelData(0);
  const dataLength = samples.length * 2;
  const arrayBuffer = new ArrayBuffer(44 + dataLength);
  const view = new DataView(arrayBuffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i += 1) {
      view.setUint8(offset + i, s.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataLength, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataLength, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i += 1) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

export const soundtrackSynth = new SoundtrackSynth();
