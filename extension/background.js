importScripts("commands.js");

const NAME = "Mr. Huseyn";
const VOICE = "Daniel";          // macOS British male; falls back to default voice
const RATE = 1.0;
const PENDING_TTL_MS = 120000;   // an unanswered "proceed?" expires after 2 minutes

let pending = [];                // FIFO of {tabId, title, at}; tabId null = test item
let speaking = 0;

function say(text) {
  speaking++;
  chrome.runtime.sendMessage({ type: "mute" }).catch(() => {});
  const done = () => {
    speaking = Math.max(0, speaking - 1);
    if (speaking === 0) {
      setTimeout(() => chrome.runtime.sendMessage({ type: "unmute" }).catch(() => {}), 800);
    }
  };
  const opts = {
    enqueue: true, rate: RATE, voiceName: VOICE,
    onEvent: (e) => { if (["end", "interrupted", "error", "cancelled"].includes(e.type)) done(); }
  };
  chrome.tts.speak(text, opts, () => {
    if (chrome.runtime.lastError) {
      // voice not installed: retry with the default voice
      chrome.tts.speak(text, { enqueue: true, rate: RATE,
        onEvent: (e) => { if (["end", "interrupted", "error", "cancelled"].includes(e.type)) done(); } });
    }
  });
}

function prune() {
  const now = Date.now();
  pending = pending.filter(p => now - p.at < PENDING_TTL_MS);
}

function announce(tabId, title) {
  title = (title || "a chat").slice(0, 60);
  prune();
  pending = pending.filter(p => p.tabId !== tabId || tabId === null);
  pending.push({ tabId, title, at: Date.now() });
  say(`${NAME}, ${title} is done. Proceed?`);
}

async function handleHeard(text) {
  prune();
  const cmd = parseCommand(text, { hasPending: pending.length > 0 });
  const top = pending[0];

  if (cmd.action === "status") {
    const n = pending.length;
    say(n ? `${n} chat${n > 1 ? "s" : ""} waiting. First is ${top.title}.` : "Nothing is waiting.");
    return { handled: true, note: `status: ${n} waiting` };
  }
  if (cmd.action === "dismiss") {
    pending.shift();
    say(pending.length ? `Skipped. Next is ${pending[0].title}.` : "Okay.");
    return { handled: true, note: `dismissed ${top.title}` };
  }
  if (cmd.action === "reply") {
    pending.shift();
    if (top.tabId === null) {
      say(`Heard. In a real chat I would send: ${cmd.text}`);
      return { handled: true, note: `TEST: would send "${cmd.text}"` };
    }
    try {
      const res = await chrome.tabs.sendMessage(top.tabId, { type: "type", text: cmd.text });
      if (res && res.ok) {
        say(`Sent to ${top.title}.`);
        return { handled: true, note: `sent "${cmd.text}" to ${top.title}` };
      }
      const why = (res && res.reason) || "unknown";
      say(why === "draft" ? `You have a draft in ${top.title}. I did not touch it.`
                          : `I could not type into ${top.title}.`);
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
    announce(sender.tab.id, msg.title);
  } else if (msg.type === "busy" && sender.tab) {
    // Chat started replying again: you already answered it yourself.
    pending = pending.filter(p => p.tabId !== sender.tab.id);
  } else if (msg.type === "heard") {
    handleHeard(msg.text).then(sendResponse);
    return true; // async response
  } else if (msg.type === "test") {
    announce(null, "Test chat");
  } else if (msg.type === "say") {
    say(msg.text);
  }
});

chrome.tabs.onRemoved.addListener((id) => { pending = pending.filter(p => p.tabId !== id); });

chrome.action.onClicked.addListener(() => {
  chrome.windows.create({ url: "listener.html", type: "popup", width: 420, height: 480 });
});
