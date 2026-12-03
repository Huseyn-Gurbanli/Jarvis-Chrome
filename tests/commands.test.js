const assert = require("assert");
const { parseCommand } = require("../extension/commands.js");
const P = { hasPending: true }, N = { hasPending: false };
const eq = (txt, ctx, exp) => assert.deepStrictEqual(parseCommand(txt, ctx), exp, `${txt} ${JSON.stringify(ctx)}`);

eq("yes", P, { action: "reply", text: "Yes, proceed." });
eq("Yes.", P, { action: "reply", text: "Yes, proceed." });
eq("Jarvis, proceed", P, { action: "reply", text: "Yes, proceed." });
eq("go ahead", P, { action: "reply", text: "Yes, proceed." });
eq("2", P, { action: "reply", text: "2" });
eq("option three", P, { action: "reply", text: "3" });
eq("no", P, { action: "dismiss" });
eq("skip", P, { action: "dismiss" });
eq("status", N, { action: "status" });
eq("Jarvis, say run the tests", P, { action: "reply", text: "run the tests" });
// safety: nothing is typed without a pending question, or free text without the wake word
eq("yes", N, { action: "none" });
eq("2", N, { action: "none" });
eq("say delete everything", P, { action: "none" });
eq("I think yes maybe tomorrow", P, { action: "none" });
eq("Jarvis, say hello", N, { action: "none" });
eq("", P, { action: "none" });
console.log("all command tests passed");
