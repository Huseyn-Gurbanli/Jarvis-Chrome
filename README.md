# Jarvis for Claude

Spoken alerts and voice answers for your claude.ai chats, so you stop checking tabs.

- `extension/`: Chrome extension. Announces what each finished chat is asking, and types your spoken answer into that chat.
- `claude-code/`: spoken alerts for Claude Code terminal sessions (macOS hooks).
- `tests/`: `node tests/commands.test.js`, `node tests/audio.test.js`, `node tests/background.test.js`.

## How it works
1. A chat finishes. The extension reads the end of Claude's last reply.
2. Groq (`llama-3.1-8b-instant`) turns it into one spoken line. Example: "Landing page SEO update. It's asking what to do first: set up auto-deploy, start directory listings, or both. Say one, two or three."
3. Jarvis says it out loud (Groq Orpheus voice, `canopylabs/orpheus-v1-english`; falls back to the system voice).
4. You answer in your own words: "3", "both, auto-deploy first", "yes". The extension types it into that chat and sends it. Chats are asked in the order they finished, and Jarvis says which one is next.

Voice control words: "skip" / "later" (dismiss), "repeat", "status".

Safety: speech is typed only into a chat that just finished and is waiting (3 minute window). A chat where you've started typing a draft is never touched. Very long speech and Whisper noise like "thank you" are ignored. You are not asked to confirm each answer, so keep the window open only when you want Jarvis active.

## Privacy
Speech detection runs locally. Only spoken phrases are uploaded to Groq for transcription, and the end of each finished reply is sent to Groq to be summarised. Your Groq API key is stored in your browser only (`chrome.storage.local`). It is never in this repo. Don't commit it. A key looks like `gsk_xxxxxxxxxxxxxxxxxxxxxxxx` (placeholder).

## Install
1. `chrome://extensions` → Developer mode → Load unpacked → choose `extension/`.
2. A small Jarvis window opens (it reopens when Chrome starts). Allow the microphone.
3. Paste your Groq key (console.groq.com/keys) and press Save.
4. Reload your open claude.ai tabs. Leave the Jarvis window open (minimised is fine).

If it asks "Click once to turn on sound and mic", click it. Chrome blocks sound until you click something once.

## Test (3 minutes)
1. Press **Test voice**. You should hear Jarvis speak.
2. Press **Test chat**. Jarvis reads a sample question. Say "3", "both, auto-deploy first" or "skip". The log (open "Log") shows what would be typed. Nothing is typed anywhere.
3. Real chat: send a prompt that takes a few seconds, switch to another tab. Jarvis announces the question. Answer by voice and watch it appear in the chat.

## Troubleshooting
- Robotic voice or `voice error` in the log: Groq's voice call failed and Jarvis used the system voice. The error text in the log says why (for example a model-access message).
- Silent when a chat finishes: it only speaks for tabs you are not looking at. If still silent, claude.ai may have changed its Stop button (`isStreaming()` in `extension/content.js`).
- Wrong or generic summary ("It's done."): the reply text wasn't found. Adjust `lastReplyTail()` in `extension/content.js`.
- Announces but doesn't type: claude.ai may have changed its input box or Send button (`findComposer()`, `typeIntoComposer()`).
- Misses your voice: lower `minThreshold` in `extension/audio.js`. "rate limit hit" means Groq's free limit, wait a minute.
- "Groq key rejected": paste the key again and press Save.

## Claude Code (terminal) alerts
`bash claude-code/jarvis-install.sh` on the Mac adds Stop and Notification hooks to `~/.claude/settings.json` (backup: `settings.json.bak`). Voice and name: `~/.claude/jarvis/config`.

## Status
Confirmed working live: alert detection. Not yet verified live: reading the reply text, the Groq voice, Groq transcription, and typing the answer into the chat box. Unit tests cover the parser, WAV encoder, speech segmenter, voice splitter and the announce/answer routing.
