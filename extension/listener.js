// Mic capture + voice-activity detection; only spoken phrases go to Groq Whisper.
// Also plays Jarvis's voice (Groq Orpheus), and falls back to the system voice if that fails.
const $ = (id) => document.getElementById(id);
const log = (s) => { $("log").textContent = `${new Date().toLocaleTimeString()}  ${s}\n` + $("log").textContent; };
const status = (s, bad = false) => { $("st").textContent = s; $("st").className = bad ? "bad" : ""; };

const STT_URL = "https://api.groq.com/openai/v1/audio/transcriptions";
const TTS_URL = "https://api.groq.com/openai/v1/audio/speech";
const STT_MODEL = "whisper-large-v3-turbo";
const TTS_MODEL = "canopylabs/orpheus-v1-english";
const STT_PROMPT = "Jarvis. yes, no, proceed, skip, repeat, status, option one, two, three, both, auto-deploy, directory listings.";

let ctx = null, key = "", voice = "austin", queue = Promise.resolve();
let speaking = 0, mutedUntil = 0, bgMuted = false;
const isMuted = () => speaking > 0 || bgMuted || Date.now() < mutedUntil;

// ---------- listening ----------
async function transcribe(samples, sr) {
  const fd = new FormData();
  fd.append("file", new Blob([encodeWav(samples, sr)], { type: "audio/wav" }), "speech.wav");
  fd.append("model", STT_MODEL); fd.append("language", "en"); fd.append("temperature", "0"); fd.append("prompt", STT_PROMPT);
  const res = await fetch(STT_URL, { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: fd });
  if (res.status === 401) { status("Groq key rejected. Paste a valid key and press Save.", true); throw new Error("401"); }
  if (res.status === 429) { log("Groq rate limit hit, skipped one phrase."); throw new Error("429"); }
  if (!res.ok) { log(`Groq STT error ${res.status}`); throw new Error(String(res.status)); }
  return ((await res.json()).text || "").trim();
}

function onSegment(samples, sr) {
  if (isMuted()) return;
  if (!key) { status("Paste your Groq API key and press Save.", true); return; }
  queue = queue.then(async () => {
    try {
      const text = await transcribe(samples, sr);
      if (!text) return;
      log(`heard: ${text}`);
      chrome.runtime.sendMessage({ type: "heard", text }, (res) => { if (res && res.handled) log(`→ ${res.note}`); });
    } catch (e) { /* logged */ }
  });
}

async function startMic() {
  if (ctx) return true;
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
  } catch (e) { status("Microphone blocked. Allow it for this page, then reload the window.", true); return false; }
  ctx = new AudioContext();
  const src = ctx.createMediaStreamSource(stream);
  const proc = ctx.createScriptProcessor(4096, 1, 1);
  const seg = new Segmenter(ctx.sampleRate);
  proc.onaudioprocess = (e) => {
    if (isMuted()) { seg.reset(); return; }
    const out = seg.feed(e.inputBuffer.getChannelData(0));
    if (out) onSegment(out, ctx.sampleRate);
  };
  const silent = ctx.createGain(); silent.gain.value = 0;
  src.connect(proc); proc.connect(silent); silent.connect(ctx.destination);
  return true;
}

// ---------- speaking ----------
async function synth(text) {
  const res = await fetch(TTS_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: TTS_MODEL, input: text, voice, response_format: "wav" })
  });
  if (!res.ok) throw new Error(`voice ${res.status}: ${(await res.text().catch(() => "")).slice(0, 160)}`);
  return URL.createObjectURL(await res.blob());
}
function play(url) {
  return new Promise((resolve, reject) => {
    const a = new Audio(url);
    a.onended = () => { URL.revokeObjectURL(url); resolve(); };
    a.onerror = () => reject(new Error("playback failed"));
    a.play().catch(reject);
  });
}
let speakChain = Promise.resolve();
function speak(text) {
  const job = speakChain.then(async () => {
    if (!key) return false;
    speaking++;
    try {
      const urls = splitForTts(text).map(synth);
      urls.forEach(p => p.catch(() => {}));
      for (const u of urls) await play(await u);
      return true;
    } catch (e) {
      log(`voice error: ${e.message}`);
      if (/NotAllowed/i.test(String(e.name))) $("enable").style.display = "block";
      return false;
    } finally { speaking--; mutedUntil = Date.now() + 700; }
  });
  speakChain = job.catch(() => {});
  return job;
}

chrome.runtime.onMessage.addListener((m, _s, sendResponse) => {
  if (m.type === "speak") { speak(m.text).then((ok) => sendResponse({ ok })); return true; }
  if (m.type === "mute") bgMuted = true;
  if (m.type === "unmute") bgMuted = false;
});

// ---------- UI ----------
function ready() { status("🎙 Jarvis is listening. Leave this window open."); }
$("save").onclick = async () => {
  key = $("key").value.trim();
  await chrome.storage.local.set({ groqKey: key });
  $("key").value = ""; $("key").placeholder = key ? "key saved (hidden)" : "Groq API key (gsk_...)";
  if (await startMic()) key ? ready() : status("No key saved.", true);
};
$("voice").onchange = () => { voice = $("voice").value; chrome.storage.local.set({ voice }); speak("This is how I sound now."); };
$("test").onclick = () => chrome.runtime.sendMessage({ type: "test" });
$("hello").onclick = () => chrome.runtime.sendMessage({ type: "say", text: "Jarvis is online. I will tell you when your chats finish." });
$("enable").onclick = async () => { $("enable").style.display = "none"; if (ctx) await ctx.resume(); await startMic(); speak("Sound is on."); };

chrome.storage.local.get(["groqKey", "voice"]).then(async (r) => {
  key = r.groqKey || ""; voice = r.voice || "austin"; $("voice").value = voice;
  if (key) $("key").placeholder = "key saved (hidden)";
  const ok = await startMic();
  if (ok) key ? ready() : status("Paste your Groq API key and press Save.", true);
});
