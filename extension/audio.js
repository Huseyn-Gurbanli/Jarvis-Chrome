// Pure audio helpers (no browser APIs) so they can be unit-tested in node.

// Linear-interpolation resample to 16 kHz, 16-bit mono WAV.
function encodeWav(samples, sampleRate, targetRate = 16000) {
  const ratio = sampleRate / targetRate;
  const outLen = Math.max(1, Math.floor(samples.length / ratio));
  const buf = new ArrayBuffer(44 + outLen * 2);
  const v = new DataView(buf);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, "RIFF"); v.setUint32(4, 36 + outLen * 2, true); str(8, "WAVE");
  str(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, targetRate, true); v.setUint32(28, targetRate * 2, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, "data"); v.setUint32(40, outLen * 2, true);
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio, i0 = Math.floor(pos), i1 = Math.min(i0 + 1, samples.length - 1);
    const s = samples[i0] + (samples[i1] - samples[i0]) * (pos - i0);
    const c = Math.max(-1, Math.min(1, s));
    v.setInt16(44 + i * 2, c < 0 ? c * 0x8000 : c * 0x7fff, true);
  }
  return buf;
}

// Voice-activity segmenter: feed it audio frames, it returns a finished utterance
// (Float32Array) when you stop talking, otherwise null. Only speech is ever uploaded.
class Segmenter {
  constructor(sampleRate, opts = {}) {
    this.sr = sampleRate;
    this.minThreshold = opts.minThreshold ?? 0.012;
    this.silenceEndMs = opts.silenceEndMs ?? 800;
    this.minVoicedMs = opts.minVoicedMs ?? 350;
    this.maxMs = opts.maxMs ?? 15000;
    this.preRollFrames = opts.preRollFrames ?? 4;
    this.noise = 0.004;
    this.reset();
  }
  reset() { this.pre = []; this.buf = []; this.speaking = false; this.silenceMs = 0; this.voicedMs = 0; this.totalMs = 0; }
  feed(frame) {
    const frameMs = (frame.length / this.sr) * 1000;
    let sum = 0; for (let i = 0; i < frame.length; i++) sum += frame[i] * frame[i];
    const rms = Math.sqrt(sum / frame.length);
    const threshold = Math.max(this.minThreshold, this.noise * 3.5);
    const loud = rms > threshold;
    const copy = Float32Array.from(frame);

    if (!this.speaking) {
      if (loud) {
        this.speaking = true; this.buf = [...this.pre, copy]; this.pre = [];
        this.silenceMs = 0; this.voicedMs = frameMs; this.totalMs = frameMs * this.buf.length;
      } else {
        this.noise = this.noise * 0.95 + rms * 0.05;
        this.pre.push(copy); if (this.pre.length > this.preRollFrames) this.pre.shift();
      }
      return null;
    }
    this.buf.push(copy); this.totalMs += frameMs;
    if (loud) { this.silenceMs = 0; this.voicedMs += frameMs; } else { this.silenceMs += frameMs; }
    if (this.silenceMs >= this.silenceEndMs || this.totalMs >= this.maxMs) {
      const ok = this.voicedMs >= this.minVoicedMs;
      const out = ok ? concat(this.buf) : null;
      this.reset();
      return out;
    }
    return null;
  }
}
function concat(frames) {
  const n = frames.reduce((a, f) => a + f.length, 0), out = new Float32Array(n);
  let o = 0; for (const f of frames) { out.set(f, o); o += f.length; }
  return out;
}

// Split text into short chunks (<= max chars) on sentence boundaries for TTS.
function splitForTts(text, max = 180) {
  const sentences = (text || "").match(/[^.!?]+[.!?]*\s*/g) || [text || ""];
  const out = []; let cur = "";
  for (const s of sentences) {
    if (cur && (cur + s).length > max) { out.push(cur.trim()); cur = s; } else { cur += s; }
  }
  if (cur.trim()) out.push(cur.trim());
  const final = [];
  for (const c of out) {
    if (c.length <= max + 20) { final.push(c); continue; }
    let rest = c;
    while (rest.length > max) {
      let cut = rest.lastIndexOf(" ", max); if (cut < 40) cut = max;
      final.push(rest.slice(0, cut).trim()); rest = rest.slice(cut).trim();
    }
    if (rest) final.push(rest);
  }
  return final.filter(Boolean);
}

if (typeof module !== "undefined") module.exports = { encodeWav, Segmenter, splitForTts };
