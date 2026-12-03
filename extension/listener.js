// Mic capture + voice-activity detection here; only spoken segments go to Groq Whisper.
const $ = (id) => document.getElementById(id);
const log = (s) => { $("log").textContent = `${new Date().toLocaleTimeString()}  ${s}\n` + $("log").textContent; };
const status = (s) => { $("st").textContent = s; };

const MODEL = "whisper-large-v3-turbo";
const GROQ_URL = "https://api.groq.com/openai/v1/audio/transcriptions";
const PROMPT = "Jarvis. yes, no, proceed, continue, skip, status, option one, two, three, say run the tests.";

let ctx = null, stream = null, muted = false, key = "", queue = Promise.resolve();

async function transcribe(samples, sr) {
  const wav = new Blob([encodeWav(samples, sr)], { type: "audio/wav" });
  const fd = new FormData();
  fd.append("file", wav, "speech.wav");
  fd.append("model", MODEL);
  fd.append("language", "en");
  fd.append("temperature", "0");
  fd.append("prompt", PROMPT);
  const res = await fetch(GROQ_URL, { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: fd });
  if (res.status === 401) { status("Groq key rejected. Paste a valid key and press Save."); throw new Error("401"); }
  if (res.status === 429) { log("Groq rate limit hit, skipped one phrase."); throw new Error("429"); }
  if (!res.ok) { log(`Groq error ${res.status}`); throw new Error(String(res.status)); }
  return ((await res.json()).text || "").trim();
}

function onSegment(samples, sr) {
  if (muted) { log("(ignored: Jarvis was speaking)"); return; }
  if (!key) { status("Paste your Groq API key and press Save."); return; }
  queue = queue.then(async () => {
    try {
      const text = await transcribe(samples, sr);
      if (!text) return;
      log(`heard: ${text}`);
      chrome.runtime.sendMessage({ type: "heard", text }, (res) => {
        if (res && res.handled) log(`→ ${res.note}`);
      });
    } catch (e) { /* already logged */ }
  });
}

async function start() {
  if (ctx) return;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 }
    });
  } catch (e) { status("Microphone blocked. Allow it for this page, then reload."); return; }
  ctx = new AudioContext();
  const src = ctx.createMediaStreamSource(stream);
  const proc = ctx.createScriptProcessor(4096, 1, 1);
  const seg = new Segmenter(ctx.sampleRate);
  proc.onaudioprocess = (e) => {
    if (muted) { seg.reset(); return; }
    const out = seg.feed(e.inputBuffer.getChannelData(0));
    if (out) onSegment(out, ctx.sampleRate);
  };
  const silent = ctx.createGain(); silent.gain.value = 0;
  src.connect(proc); proc.connect(silent); silent.connect(ctx.destination);
  status(key ? "🎙 listening (Groq Whisper)…" : "Mic on. Paste your Groq API key and press Save.");
}

chrome.runtime.onMessage.addListener((m) => {
  if (m.type === "mute") muted = true;
  if (m.type === "unmute") muted = false;
});

$("save").onclick = async () => {
  key = $("key").value.trim();
  await chrome.storage.local.set({ groqKey: key });
  $("key").value = ""; $("key").placeholder = key ? "key saved (hidden)" : "gsk_...";
  status(key ? "🎙 listening (Groq Whisper)…" : "No key saved.");
  start();
};
$("test").onclick = () => chrome.runtime.sendMessage({ type: "test" });
$("voice").onclick = () => chrome.runtime.sendMessage({ type: "say", text: "Mr. Huseyn, Jarvis is online." });

chrome.storage.local.get("groqKey").then((r) => {
  key = r.groqKey || "";
  if (key) $("key").placeholder = "key saved (hidden)";
  start();
});
