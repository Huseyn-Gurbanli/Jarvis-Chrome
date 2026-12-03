// Always-on speech recognition (Chrome's built-in recognizer; audio goes to Google, free).
const $ = (id) => document.getElementById(id);
const log = (s) => { $("log").textContent = `${new Date().toLocaleTimeString()}  ${s}\n` + $("log").textContent; };
const status = (s) => { $("st").textContent = s; };

let rec = null, want = false, muted = false;

function start() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { status("Speech recognition not available in this browser."); return; }
  want = true;
  rec = new SR();
  rec.continuous = true;
  rec.interimResults = false;
  rec.lang = "en-US";
  rec.onstart = () => status("🎙 listening…");
  rec.onerror = (e) => {
    log(`error: ${e.error}`);
    if (e.error === "not-allowed" || e.error === "service-not-allowed") {
      want = false; status("Microphone blocked. Allow it for this page, then press Start.");
    }
  };
  rec.onend = () => { if (want) setTimeout(() => { try { rec.start(); } catch (e) {} }, 300); else status("stopped"); };
  rec.onresult = (ev) => {
    for (let i = ev.resultIndex; i < ev.results.length; i++) {
      if (!ev.results[i].isFinal) continue;
      const text = ev.results[i][0].transcript.trim();
      if (muted) { log(`(ignored while speaking) ${text}`); continue; }
      log(`heard: ${text}`);
      chrome.runtime.sendMessage({ type: "heard", text }, (res) => {
        if (res && res.handled) log(`→ ${res.note}`);
      });
    }
  };
  try { rec.start(); } catch (e) {}
}

chrome.runtime.onMessage.addListener((m) => {
  if (m.type === "mute") muted = true;
  if (m.type === "unmute") muted = false;
});

$("start").onclick = start;
$("test").onclick = () => chrome.runtime.sendMessage({ type: "test" });
$("voice").onclick = () => chrome.runtime.sendMessage({ type: "say", text: "Mr. Huseyn, Jarvis is online." });
start();
