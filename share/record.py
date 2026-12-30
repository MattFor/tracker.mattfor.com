"""python3 share/record.py COLUMNS ROWS OUT.json: plays the tracker's browser on the sample projects and saves each screen. Needs tmux."""

import json
import os
import re
import shlex
import subprocess
import sys
import tempfile
import time
from pathlib import Path

from sandbox import sample, statuses

# key, what the bar at the bottom shows for it, seconds on the screen
STEPS = [
	("", "t", "", 1.6),
	("p", "p", "set a status", 0.5),
	*[("BSpace", "p", "set a status", 0.04)] * 6,
	*[(letter, "p", "set a status", 0.09) for letter in "review"],
	("Enter", "Enter", "", 1.0),
	*[("Up", "↑", "", 0.22)] * 3,
	("n", "n", "new todo", 0.5),
	*[(letter, "n", "new todo", 0.07) for letter in "cache the forecast"],
	("Enter", "Enter", "", 1.0),
	("Enter", "Enter", "details", 2.2),
	("q", "q", "back", 0.5),
	("/", "/", "search", 0.4),
	*[(letter, "/", "search", 0.16) for letter in "web"],
	("Enter", "Enter", "", 1.2),
	("Escape", "Esc", "", 0.7),
	("Tab", "Tab", "todos", 1.1),
	*[("Down", "↓", "", 0.18)] * 4,
	("x", "x", "done", 2.0),
]


def runs(line: str) -> list[list[str]]:
	"""A line with ANSI colours as runs of [text, classes]."""
	names = ["black", "red", "green", "yellow", "blue", "magenta", "cyan", "white"]
	out: list[list[str]] = []
	on: dict[str, str] = {}
	for codes, text in re.findall(r"\x1b\[([\d;]*)m|([^\x1b]+)", line):
		if text:
			out.append([text, " ".join(on.values())])
			continue
		for code in map(int, (codes or "0").split(";")):
			if code == 0:
				on = {}
			elif code in (1, 2, 7):
				on[str(code)] = {1: "bold", 2: "dim", 7: "reverse"}[code]
			elif code == 22:
				on.pop("1", None), on.pop("2", None)
			elif code == 27:
				on.pop("7", None)
			elif code == 39:
				on.pop("colour", None)
			elif 30 <= code <= 37:
				on["colour"] = names[code - 30]
			elif 90 <= code <= 97:
				on["colour"] = "dim" if code == 90 else names[code - 90]
			elif code != 49:
				raise ValueError(f"no name for colour {code}")
	return out


def tmux(*args: str) -> str:
	return subprocess.run(
		["tmux", "-L", f"tracker-share-{os.getpid()}", "-f", "/dev/null", *args],
		check=True,
		capture_output=True,
		text=True,
	).stdout


def record(shell, columns: str, rows: str) -> list[dict]:
	tmux("new-session", "-d", "-x", columns, "-y", rows, shlex.join(shell.argv("t")))
	try:
		tmux("set", "-g", "status", "off")
		tmux("set", "-g", "escape-time", "0")
		time.sleep(1)
		tmux("send-keys", *["Down"] * 9)
		screens = []
		for key, shown, what, seconds in STEPS:
			if key:
				tmux("send-keys", "Space" if key == " " else key)
			# the details of a row come a moment later, and a lone Escape waits for the rest of a key
			time.sleep(1.2 if key in ("", "Escape") else 0.2)
			text = tmux("capture-pane", "-p", "-e", "-N")
			screens.append(
				{
					"key": shown,
					"what": what,
					"seconds": seconds,
					"rows": [runs(line) for line in text.split("\n")[: int(rows)]],
				}
			)
		return screens
	finally:
		tmux("kill-session")


if __name__ == "__main__":
	columns, rows, out = sys.argv[1:]
	with tempfile.TemporaryDirectory() as folder:
		shell = sample(Path(folder))
		shell.run("t init ~/projects; t sset output.browser true")
		statuses(shell)
		screens = record(shell, columns, rows)
	Path(out).write_text(json.dumps(screens, ensure_ascii=False, separators=(",", ":")) + "\n")
