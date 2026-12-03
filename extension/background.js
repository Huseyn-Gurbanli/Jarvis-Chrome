importScripts("commands.js");

const PENDING_TTL_MS = 180000;   // an unanswered chat expires after 3 minutes
const SUMMARY_MODEL = "llama-3.1-8b-instant";
const SYSTEM_PROMPT =
  "You turn the end of an AI chat reply into ONE short spoken line (max 35 words) for a voice assistant. " +
  "Say what just happened, or what the assistant is asking the user to decide. " +
  "If it offers numbered options, name them briefly and end with 'Say one, two or three.' (match the real count). " +
  "If it asks a yes/no question, state the question. If it simply finished with no question, say what was completed in a few words. " +
  "Plain spoken English, no markdown, no emojis, do not mention the chat title. " +
  'Reply only with JSON: {"spoken": "..."}';

let pending = [];   // FIFO of {tabId, title, line, at}; tabId null = test item

const getKey = async () => (await chrome.storage.local.get("groqKey")).groqKey || "";

async function summarize(title, tail) {
  const key = await getKey();
  if (!key || !tail) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 7000);
  try {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST", signal: ctrl.signal,
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: SUMMARY_MODEL, temperature: 0.2, max_tokens: 140,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: `Chat title: ${title}\n\nEnd of the assistant's last reply:\n${tail}` }
        ]
      })
    });
    if (!res.ok) return null;
    const out = JSON.parse((await res.json()).choices[0].message.content);
    const spoken = String(out.spoken || "").trim().slice(0, 300);
    return spoken || null;
  } catch (e) { return null; } finally { clearTimeout(timer); }
}

// ---- speaking: Groq voice via the listener page, chrome.tts as fallback ----
async function say(text) {
  try {
    const r = await chrome.runtime.sendMessage({ type: "speak", text });
    if (r && r.ok) return;
  } catch (e) { /* listener window not open */ }
  fallbackTts(text);
}
function fallbackTts(text) {
  let n = 0;
  chrome.runtime.sendMessage({ type: "mute" }).catch(() => {});
  const done = () => { if (++n === 1) setTimeout(() => chrome.runtime.sendMessage({ type: "unmute" }).catch(() => {}), 800); };
  const onEvent = (e) => { if (["end", "interrupted", "error", "cancelled"].includes(e.type)) done(); };
  chrome.tts.speak(text, { enqueue: true, voiceName: "Daniel", onEvent }, () => {
    if (chrome.runtime.lastError) chrome.tts.speak(text, { enqueue: true, onEvent });
  });
}

function prune() { const now = Date.now(); pending = pending.filter(p => now - p.at < PENDING_TTL_MS); }

async function announce(tabId, title, tail) {
  title = (title || "A chat").slice(0, 60);
  const spoken = (await summarize(title, tail)) || "It's done.";
  prune();
  if (tabId !== null) pending = pending.filter(p => p.tabId !== tabId);
  const line = `${title}. ${spoken}`;
  pending.push({ tabId, title, line, at: Date.now() });
  say(line);
}

const shorten = (s) => s.split(/\s+/).slice(0, 10).join(" ");

async function handleHeard(text) {
  prune();
  const cmd = parseCommand(text, { hasPending: pending.length > 0 });
  const top = pending[0];

  if (cmd.action === "status") {
    const n = pending.length;
    say(n ? `${n} chat${n > 1 ? "s" : ""} waiting. First is ${top.title}.` : "Nothing is waiting.");
    return { handled: true, note: `status: ${n} waiting` };
  }
  if (cmd.action === "repeat") { say(top.line); return { handled: true, note: `repeat ${top.title}` }; }
  if (cmd.action === "dismiss") {
    pending.shift();
    say(pending.length ? `Skipped. Next, ${pending[0].line}` : "Okay.");
    return { handled: true, note: `skipped ${top.title}` };
  }
  if (cmd.action === "reply") {
    pending.shift();
    const next = pending.length ? ` Next, ${pending[0].line}` : "";
    if (top.tabId === null) {
      say(`Test heard: ${shorten(cmd.text)}. In a real chat I would type that.`);
      return { handled: true, note: `TEST: would type "${cmd.text}"` };
    }
    try {
      const res = await chrome.tabs.sendMessage(top.tabId, { type: "type", text: cmd.text });
      if (res && res.ok) {
        say(`Sent to ${top.title}: ${shorten(cmd.text)}.${next}`);
        return { handled: true, note: `typed "${cmd.text}" into ${top.title}` };
      }
      const why = (res && res.reason) || "unknown";
      say(why === "draft" ? `You have a draft in ${top.title}. I did not touch it.` : `I could not type into ${top.title}.`);
      return { handled: true, note: `failed: ${why}` };
    } catch (e) {
      say(`I could not reach ${top.title}.`);
      return { handled: true, note: "failed: tab unreachable" };
    }
  }
  return { handled: false };
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg) return;
  if (msg.type === "jarvis" && sender.tab) {
    announce(sender.tab.id, msg.title, msg.tail);
  } else if (msg.type === "busy" && sender.tab) {
    pending = pending.filter(p => p.tabId !== sender.tab.id);   // you answered it yourself
  } else if (msg.type === "heard") {
    handleHeard(msg.text).then(sendResponse);
    return true;
  } else if (msg.type === "test") {
    const line = "Landing page SEO update. It's asking what to do first: set up auto-deploy, start directory listings, or both. Say one, two or three.";
    prune(); pending.push({ tabId: null, title: "Landing page SEO update", line, at: Date.now() });
    say(line);
  } else if (msg.type === "say") {
    say(msg.text);
  }
});

chrome.tabs.onRemoved.addListener((id) => { pending = pending.filter(p => p.tabId !== id); });

// ---- one-click window handling ----
async function openListener(focused = false) {
  const url = chrome.runtime.getURL("listener.html");
  const tabs = await chrome.tabs.query({ url });
  if (tabs.length) { if (focused) chrome.windows.update(tabs[0].windowId, { focused: true }); return; }
  chrome.windows.create({ url, type: "popup", width: 380, height: 430, focused });
}
chrome.action.onClicked.addListener(() => openListener(true));
chrome.runtime.onInstalled.addListener(() => openListener(true));
chrome.runtime.onStartup.addListener(() => openListener(false));
