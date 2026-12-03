const assert = require("assert");
const { parseCommand } = require("../extension/commands.js");
const P = { hasPending: true }, N = { hasPending: false };
const eq = (txt, ctx, exp) => assert.deepStrictEqual(parseCommand(txt, ctx), exp, `${txt} ${JSON.stringify(ctx)}`);

// yes-style answers
eq("yes", P, { action: "reply", text: "Yes, proceed." });
eq("Yes.", P, { action: "reply", text: "Yes, proceed." });
eq("Jarvis, proceed", P, { action: "reply", text: "Yes, proceed." });
// numbered options
eq("2", P, { action: "reply", text: "2" });
eq("option three", P, { action: "reply", text: "3" });
eq("Number one.", P, { action: "reply", text: "1" });
// free answers are typed as spoken (the "both, auto-deploy first" case)
eq("Both, auto-deploy first.", P, { action: "reply", text: "Both, auto-deploy first" });
eq("no", P, { action: "reply", text: "No" });
eq("Jarvis, say run the tests", P, { action: "reply", text: "Run the tests" });
// control words
eq("skip", P, { action: "dismiss" });
eq("later", P, { action: "dismiss" });
eq("repeat", P, { action: "repeat" });
eq("say that again", P, { action: "repeat" });
eq("status", N, { action: "status" });
eq("status", P, { action: "status" });
// safety: nothing typed without a waiting chat, noise ignored, long speech ignored
eq("yes", N, { action: "none" });
eq("both, auto-deploy first", N, { action: "none" });
eq("Thank you.", P, { action: "none" });
eq("you", P, { action: "none" });
eq("", P, { action: "none" });
eq(Array(30).fill("word").join(" "), P, { action: "none" });
console.log("all command tests passed");
