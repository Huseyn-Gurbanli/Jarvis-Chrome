# Jarvis for Claude

Spoken alerts and voice replies for Claude, so you stop checking chats.

- `extension/`: Chrome extension for claude.ai tabs. Speaks when a chat finishes, listens for your answer, replies in that chat.
- `claude-code/`: spoken alerts for Claude Code terminal sessions (macOS hooks).
- `tests/`: unit tests for the voice command parser (`node tests/commands.test.js`).

Free: uses your Mac's voices (Daniel by default) and Chrome's built-in speech recognition. Chrome's recognizer sends audio to Google.

## Install the extension
1. Open `chrome://extensions`, turn on Developer mode.
2. Load unpacked, choose the `extension/` folder.
3. Click the Jarvis toolbar icon. A small listener window opens. Allow the microphone. Keep it open (minimised is fine).
4. Reload your open claude.ai tabs.

## Voice commands
Jarvis announces "Mr. Huseyn, Landing page SEO is done. Proceed?" Then say:

| You say | What happens |
|---|---|
| "yes" / "proceed" / "go ahead" | types "Yes, proceed." into that chat and sends |
| "2" / "option two" | types the number (for numbered options) |
| "no" / "skip" | dismisses it, types nothing |
| "status" | tells you how many chats are waiting |
| "Jarvis, say run the tests" | types that text (needs the word "Jarvis") |

Safety rules: nothing is typed unless a chat just finished and is waiting, free text needs the wake word, and a chat with your unsent draft is never touched. Answers apply to the oldest waiting chat first. A pending question expires after 2 minutes.

## Test it (5 minutes)
1. **Voice:** in the listener window press **Test voice**. You should hear "Jarvis is online."
2. **Fake alert:** press **Test alert**. Jarvis says "Test chat is done. Proceed?" Say "yes". The log should show `TEST: would send "Yes, proceed."` and Jarvis confirms. Nothing is typed anywhere. Try "2", "no" and "status" too.
3. **Real alert:** open a claude.ai chat, send a prompt that takes a few seconds, then switch to another tab or app (Jarvis stays silent for the tab you are looking at). When Claude finishes you hear the announcement.
4. **Real reply:** say "yes". Jarvis types "Yes, proceed." into that chat and sends it.

If something fails:
- No sound: `chrome://extensions` → Jarvis → "service worker" → Console. Run `chrome.tts.speak("test")`. Check macOS sound output.
- Daniel voice missing: System Settings → Accessibility → Spoken Content → System Voice → Manage Voices. Without it Jarvis falls back to the default voice.
- Never announces: claude.ai may have changed its Stop button. Edit `isStreaming()` in `extension/content.js`.
- Announces but does not type: claude.ai may have changed its input box or Send button. Edit `findComposer()` or the send selector in `typeIntoComposer()`.
- Listener hears nothing: check the mic permission, and keep the window open.

## Claude Code (terminal) alerts
Run `bash claude-code/jarvis-install.sh` on the Mac. It adds Stop and Notification hooks to `~/.claude/settings.json` (backup saved as `settings.json.bak`). Voice and name live in `~/.claude/jarvis/config`.

## Not verified yet
The web selectors (Stop button, composer, Send button) are written from how claude.ai is built, not tested against the live site. The command parser is unit-tested.
