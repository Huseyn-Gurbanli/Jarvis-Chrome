const assert = require("assert");
const { encodeWav, Segmenter, splitForTts } = require("../extension/audio.js");
const SR = 48000, FRAME = 4096;
const tone = (n, amp) => Float32Array.from({ length: n }, (_, i) => amp * Math.sin(i * 0.2));
const quiet = () => tone(FRAME, 0.002);
const loud = () => tone(FRAME, 0.3);

// WAV encoder: valid header, 16 kHz, right length
const wav = encodeWav(tone(SR, 0.5), SR);
const v = new DataView(wav);
const s = (o, n) => String.fromCharCode(...new Uint8Array(wav, o, n));
assert.strictEqual(s(0, 4), "RIFF"); assert.strictEqual(s(8, 4), "WAVE"); assert.strictEqual(s(36, 4), "data");
assert.strictEqual(v.getUint32(24, true), 16000);
assert.strictEqual(v.getUint32(40, true), 16000 * 2);            // 1 second at 16 kHz, 16-bit
assert.strictEqual(wav.byteLength, 44 + 32000);
// clipping safety
encodeWav(Float32Array.from([2, -2, 0.5]), 16000);

// Segmenter: silence yields nothing
let seg = new Segmenter(SR), out = [];
for (let i = 0; i < 50; i++) { const r = seg.feed(quiet()); if (r) out.push(r); }
assert.strictEqual(out.length, 0);

// Speech then silence yields exactly one utterance, including pre-roll
seg = new Segmenter(SR); out = [];
for (let i = 0; i < 10; i++) seg.feed(quiet());
for (let i = 0; i < 8; i++) { const r = seg.feed(loud()); if (r) out.push(r); }
for (let i = 0; i < 20; i++) { const r = seg.feed(quiet()); if (r) out.push(r); }
assert.strictEqual(out.length, 1);
assert.ok(out[0].length >= 8 * FRAME, "utterance should contain all voiced frames");
assert.ok(out[0].length >= 12 * FRAME, "should include pre-roll frames");

// A tiny blip (click) is dropped, nothing uploaded
seg = new Segmenter(SR); out = [];
for (let i = 0; i < 10; i++) seg.feed(quiet());
const r1 = seg.feed(loud()); if (r1) out.push(r1);
for (let i = 0; i < 20; i++) { const r = seg.feed(quiet()); if (r) out.push(r); }
assert.strictEqual(out.length, 0);

// Long continuous speech is force-cut at the max length
seg = new Segmenter(SR, { maxMs: 2000 }); out = [];
for (let i = 0; i < 60; i++) { const r = seg.feed(loud()); if (r) out.push(r); }
assert.ok(out.length >= 1);
// TTS splitter: short text stays whole, long text splits into <=200-char pieces, nothing lost
assert.deepStrictEqual(splitForTts("Hello there."), ["Hello there."]);
const longText = "Landing page SEO update. It is asking what to do first: set up auto-deploy, start directory listings, or both. Say one, two or three. " + "More words here. ".repeat(30);
const parts = splitForTts(longText);
assert.ok(parts.every(p => p.length <= 200), "all chunks within limit");
assert.strictEqual(parts.join(" ").replace(/\s+/g, " "), longText.trim().replace(/\s+/g, " "));
assert.ok(splitForTts("x".repeat(500)).every(p => p.length <= 200));
console.log("all audio tests passed");
