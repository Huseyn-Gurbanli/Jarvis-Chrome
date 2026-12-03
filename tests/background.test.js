// Smoke test of announce -> speak -> voice answer -> typed into the right tab, with mocked Chrome + Groq.
const assert = require("assert"), fs = require("fs"), vm = require("vm");
const spoken = [], typed = [], listeners = [];
const sandbox = {
  console, setTimeout, clearTimeout, AbortController,
  importScripts: () => {},
  fetch: async (url, opts) => {
    const body = JSON.parse(opts.body);
    const tailMsg = body.messages[1].content;
    const spokenLine = tailMsg.includes("deploy") ? "It asks what to do first: auto-deploy, directory listings, or both. Say one, two or three."
                                                  : "Finished the report.";
    return { ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify({ spoken: spokenLine }) } }] }) };
  },
  chrome: {
    storage: { local: { get: async () => ({ groqKey: "gsk_test" }) } },
    runtime: {
      sendMessage: async (m) => { if (m.type === "speak") { spoken.push(m.text); return { ok: true }; } },
      getURL: (p) => p, onMessage: { addListener: (f) => listeners.push(f) },
      onInstalled: { addListener() {} }, onStartup: { addListener() {} }
    },
    tabs: {
      sendMessage: async (id, m) => { typed.push([id, m.text]); return { ok: true }; },
      query: async () => [], onRemoved: { addListener() {} }
    },
    windows: { create() {}, update() {} },
    action: { onClicked: { addListener() {} } },
    tts: { speak() {} }
  }
};
sandbox.parseCommand = require("../extension/commands.js").parseCommand;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(__dirname + "/../extension/background.js", "utf8").replace('importScripts("commands.js");', ""), sandbox);
const send = (msg, sender = {}) => new Promise((res) => { const r = listeners[0](msg, sender, res); if (!r) setTimeout(res, 20); });
const tick = () => new Promise(r => setTimeout(r, 30));

(async () => {
  await send({ type: "jarvis", title: "Landing page SEO update", tail: "Which first? 1 auto-deploy 2 directory listings 3 both deploy" }, { tab: { id: 7 } });
  await send({ type: "jarvis", title: "Report chat", tail: "Done." }, { tab: { id: 9 } });
  await tick();
  assert.strictEqual(spoken[0], "Landing page SEO update. It asks what to do first: auto-deploy, directory listings, or both. Say one, two or three.");
  assert.strictEqual(spoken[1], "Report chat. Finished the report.");

  // answer goes to the FIRST announced chat
  let r = await send({ type: "heard", text: "Both, auto-deploy first." });
  assert.deepStrictEqual(typed[0], [7, "Both, auto-deploy first"]);
  assert.ok(/Sent to Landing page SEO update/.test(spoken[2]) && /Next, Report chat/.test(spoken[2]));

  // next answer goes to the second chat; "one" becomes "1"
  await send({ type: "heard", text: "yes" });
  assert.deepStrictEqual(typed[1], [9, "Yes, proceed."]);

  // nothing waiting: speech is ignored
  r = await send({ type: "heard", text: "both" });
  assert.strictEqual(typed.length, 2);

  // skip + repeat + user answering in the tab removes the pending item
  await send({ type: "jarvis", title: "A", tail: "x" }, { tab: { id: 1 } });
  await send({ type: "busy" }, { tab: { id: 1 } });
  await send({ type: "heard", text: "yes" });
  assert.strictEqual(typed.length, 2, "answered-in-tab chat no longer waits");
  console.log("all background tests passed");
})().catch(e => { console.error(e); process.exit(1); });
