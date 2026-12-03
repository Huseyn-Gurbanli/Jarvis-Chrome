// Pure voice-command parser (no browser APIs) so it can be unit-tested in node.
// While a chat is waiting for you, whatever you say is typed into it, except control words.
// Returns {action:'reply',text} | {action:'dismiss'} | {action:'repeat'} | {action:'status'} | {action:'none'}
const YES = /^(yes|yeah|yep|yup|proceed|continue|go ahead|go on|do it|sure|ok|okay|approved?)( please)?$/i;
const DISMISS = /^(skip|later|next|ignore|dismiss|never ?mind|cancel|not now)$/i;
const REPEAT = /^(repeat|again|say again|say that again|what was that|what did it say)$/i;
const STATUS = /^(status|what'?s waiting|what is waiting|what'?s pending)$/i;
const HALLUCINATION = /^(thank you|thanks|thanks for watching|you|bye|\.+)$/i;
const NUM_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };
const NUM = /^(?:option |number |choice |pick |choose |go with )?(\d|one|two|three|four|five|six|seven|eight|nine)$/i;
const MAX_WORDS = 25; // long speech is probably not meant for a chat

function parseCommand(raw, { hasPending }) {
  let t = (raw || "").trim().replace(/[.!?,]+$/g, "").trim();
  t = t.replace(/^(?:hey |ok |okay )?jarvis[,:]?\s*/i, "").trim();
  if (!t) return { action: "none" };

  // control words first, before any "say ..." prefix is stripped ("say that again" = repeat)
  if (STATUS.test(t)) return { action: "status" };
  if (!hasPending) return { action: "none" };
  if (REPEAT.test(t)) return { action: "repeat" };
  if (HALLUCINATION.test(t)) return { action: "none" };
  if (DISMISS.test(t)) return { action: "dismiss" };
  t = t.replace(/^(?:say|tell it|type|reply)\s+/i, "").trim();
  if (!t) return { action: "none" };
  if (YES.test(t)) return { action: "reply", text: "Yes, proceed." };
  const n = t.match(NUM);
  if (n) { const v = n[1].toLowerCase(); return { action: "reply", text: String(NUM_WORDS[v] || v) }; }
  if (t.split(/\s+/).length > MAX_WORDS) return { action: "none" };
  return { action: "reply", text: t.charAt(0).toUpperCase() + t.slice(1) };
}

if (typeof module !== "undefined") module.exports = { parseCommand };
