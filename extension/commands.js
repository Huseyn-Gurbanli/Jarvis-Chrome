// Pure voice-command parser (no browser APIs) so it can be unit-tested in node.
// Returns {action: 'reply', text} | {action: 'dismiss'} | {action: 'status'} | {action: 'none'}
const YES = /^(yes|yeah|yep|yup|proceed|continue|go ahead|go on|do it|sure|ok|okay|approved?)( please)?$/i;
const NO = /^(no|nope|stop|cancel|skip|later|next|not now|don't|dont)$/i;
const STATUS = /^(status|what'?s waiting|what is waiting|what'?s pending)$/i;
const NUM_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };
const NUM = /^(?:option |number |choice |pick |choose )?(\d|one|two|three|four|five|six|seven|eight|nine)$/i;
const SAY = /^(?:say|tell it|type|reply)\s+(.+)$/i;

function parseCommand(raw, { hasPending }) {
  let t = (raw || "").trim().replace(/[.!?,]+$/g, "").trim();
  const wake = /^(?:hey |ok |okay )?jarvis[,:]?\s*/i;
  const hadWake = wake.test(t);
  t = t.replace(wake, "").trim();
  if (!t) return { action: "none" };

  if (STATUS.test(t)) return { action: "status" };

  // Free text is only typed into a chat when you say the wake word. Safety first.
  const say = t.match(SAY);
  if (say && hadWake && hasPending) return { action: "reply", text: say[1].trim() };

  if (!hasPending) return { action: "none" };
  if (YES.test(t)) return { action: "reply", text: "Yes, proceed." };
  const n = t.match(NUM);
  if (n) {
    const v = n[1].toLowerCase();
    return { action: "reply", text: String(NUM_WORDS[v] || v) };
  }
  if (NO.test(t)) return { action: "dismiss" };
  return { action: "none" };
}

if (typeof module !== "undefined") module.exports = { parseCommand };
