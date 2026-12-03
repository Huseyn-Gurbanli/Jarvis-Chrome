// Runs in every claude.ai tab.
// 1) Detects "Claude finished replying" (Stop button appears, then disappears).
// 2) Types a reply into the composer when Jarvis asks it to.
const SKIP_IF_LOOKING = true;   // don't speak if you're already looking at this tab
const MIN_STREAM_MS = 3000;
const SETTLE_MS = 1500;

let streaming = false, startedAt = 0, goneSince = 0;

function isStreaming() {
  return !!document.querySelector('button[aria-label*="Stop" i], button[data-testid*="stop" i]');
}
function chatTitle() {
  return (document.title || "").replace(/\s*[-–|]\s*Claude\s*$/i, "")
    .replace(/^[^\p{L}\p{N}]+/u, "").trim() || "a chat";
}
function lastReplyTail() {
  const sels = ['[data-testid="assistant-message"]', '.font-claude-response', '.font-claude-message', '[data-is-streaming]'];
  for (const s of sels) {
    const n = document.querySelectorAll(s);
    if (n.length) {
      const txt = (n[n.length - 1].innerText || "").trim();
      if (txt) return txt.slice(-1500);
    }
  }
  const m = document.querySelector("main");
  return m ? (m.innerText || "").trim().slice(-1500) : "";
}
function send(msg) { try { chrome.runtime.sendMessage(msg); } catch (e) {} }

setInterval(() => {
  const now = Date.now(), s = isStreaming();
  if (s) {
    if (!streaming) { streaming = true; startedAt = now; send({ type: "busy" }); }
    goneSince = 0;
  } else if (streaming) {
    if (!goneSince) goneSince = now;
    if (now - goneSince >= SETTLE_MS) {
      const long = (goneSince - startedAt) >= MIN_STREAM_MS;
      streaming = false; goneSince = 0;
      const looking = document.hasFocus() && !document.hidden;
      if (long && !(SKIP_IF_LOOKING && looking)) send({ type: "jarvis", title: chatTitle(), tail: lastReplyTail() });
    }
  }
}, 700);

function findComposer() {
  const all = [...document.querySelectorAll('div[contenteditable="true"]')];
  return all.filter(e => e.offsetParent !== null).pop() || null;
}

async function typeIntoComposer(text) {
  const el = findComposer();
  if (!el) return { ok: false, reason: "no-composer" };
  if ((el.innerText || "").trim().length > 0) return { ok: false, reason: "draft" };
  el.focus();
  document.execCommand("insertText", false, text);
  await new Promise(r => setTimeout(r, 300));
  const btn = document.querySelector('button[aria-label*="Send" i]:not([disabled])');
  if (btn) { btn.click(); return { ok: true }; }
  el.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true }));
  return { ok: true };
}

chrome.runtime.onMessage.addListener((msg, _s, sendResponse) => {
  if (msg && msg.type === "type") {
    typeIntoComposer(msg.text).then(sendResponse);
    return true;
  }
});
