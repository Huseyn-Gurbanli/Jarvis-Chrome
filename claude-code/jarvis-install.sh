#!/bin/bash
# Jarvis voice notifier for Claude Code (macOS). Phase 1: spoken alerts.
# Run once:  bash jarvis-install.sh
set -e

DIR="$HOME/.claude/jarvis"
SETTINGS="$HOME/.claude/settings.json"
mkdir -p "$DIR"

cat > "$DIR/notify.sh" <<'EOF'
#!/bin/bash
# Called by Claude Code hooks. Reads hook JSON on stdin, speaks a short alert.
# Config: ~/.claude/jarvis/config  (VOICE=..., RATE=..., NAME=...)
VOICE="Daniel"; RATE=175; NAME="Mr. Huseyn"
[ -f "$HOME/.claude/jarvis/config" ] && . "$HOME/.claude/jarvis/config"

INPUT="$(cat)"
read -r EVENT CWD MSG <<<"$(printf '%s' "$INPUT" | python3 -c '
import sys, json, os
try: d = json.load(sys.stdin)
except Exception: d = {}
cwd = os.path.basename(d.get("cwd", "") or "") or "a project"
msg = (d.get("message", "") or "").replace("\n", " ")
print(d.get("hook_event_name", "Stop"), cwd.replace(" ", "_"), msg)
')"
PROJECT="${CWD//_/ }"

case "$EVENT" in
  Notification) TEXT="$NAME, $PROJECT needs your attention." ;;
  *)            TEXT="$NAME, $PROJECT is done." ;;
esac

# Queue speech so several agents finishing at once don't talk over each other
LOCK="/tmp/jarvis.lock"
for _ in $(seq 1 60); do mkdir "$LOCK" 2>/dev/null && break; sleep 0.5; done
trap 'rmdir "$LOCK" 2>/dev/null' EXIT

afplay /System/Library/Sounds/Glass.aiff 2>/dev/null
say -v "$VOICE" -r "$RATE" "$TEXT"
exit 0
EOF
chmod +x "$DIR/notify.sh"

[ -f "$DIR/config" ] || cat > "$DIR/config" <<'EOF'
VOICE="Daniel"      # British male. Try: Oliver, Arthur, Samantha, Alex
RATE=175
NAME="Mr. Huseyn"
EOF

# Merge hooks into ~/.claude/settings.json (backup first, no duplicates)
python3 - "$SETTINGS" "$DIR/notify.sh" <<'EOF'
import json, sys, os, shutil
path, script = sys.argv[1], sys.argv[2]
data = {}
if os.path.exists(path):
    shutil.copy(path, path + ".bak")
    with open(path) as f:
        txt = f.read().strip()
        data = json.loads(txt) if txt else {}
hooks = data.setdefault("hooks", {})
for event in ("Stop", "Notification"):
    entries = hooks.setdefault(event, [])
    already = any(h.get("command") == script
                  for e in entries for h in e.get("hooks", []))
    if not already:
        entries.append({"hooks": [{"type": "command", "command": script}]})
os.makedirs(os.path.dirname(path), exist_ok=True)
with open(path, "w") as f:
    json.dump(data, f, indent=2)
print("hooks installed in", path)
EOF

echo '{"hook_event_name":"Stop","cwd":"'"$PWD"'"}' | "$DIR/notify.sh"
echo "Done. Restart any open Claude Code sessions (or run /hooks) to load it."
