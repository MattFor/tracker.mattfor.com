"""python3 share/build.py: runs the commands of site/index.html in the sandbox and writes what the program answers into the page.

Does the same with test/session.txt: test/answers.json has what the shell of the page must answer."""

import html
import json
import re
import subprocess
import tempfile
from pathlib import Path

from record import runs
from sandbox import sample, statuses

ROOT = Path(__file__).parents[1]
PAGE = ROOT / "site/index.html"


def marked(ansi: str) -> str:
	out = []
	for text, classes in (run for line in ansi.splitlines(keepends=True) for run in runs(line)):
		out.append(
			f'<span class="{classes}">{html.escape(text, False)}</span>'
			if classes and text.strip()
			else html.escape(text, False)
		)
	return re.sub(r"[ \t]+(?=\n)", "", "".join(out)).strip("\n")


def session() -> None:
	answers: list[dict[str, str | int]] = []
	with tempfile.TemporaryDirectory() as folder:
		shell = sample(Path(folder))
		shell.run("t init ~/projects")
		statuses(shell)
		for line in (ROOT / "test/session.txt").read_text().splitlines():
			columns, command = line.split(" ", 1)
			out, code = shell.run(f"{command}; echo =$?", int(columns)).rstrip().rsplit("=", 1)
			answers.append({"columns": int(columns), "command": command, "out": marked(out), "code": int(code)})
	(ROOT / "test/answers.json").write_text(json.dumps(answers, indent=4, ensure_ascii=False) + "\n")


def main() -> None:
	page = PAGE.read_text()
	assert page.count("data-run=") == page.count('data-run="'), "a data-run without double quotes"
	with tempfile.TemporaryDirectory() as folder:
		shell = sample(Path(folder))

		def answer(match: re.Match[str]) -> str:
			start, commands = match[1], html.unescape(match[2]).split("\n")
			parts = []
			for command in commands:
				typed = f'<span class="dim">~ $</span> <span class="bold">{html.escape(command, False)}</span>'
				parts.append(f"{typed}\n{marked(shell.run(command))}\n")
				if command.startswith("t init"):
					statuses(shell)
			# the shell of the first screen goes on after its last line
			text = "".join(parts) if 'class="log"' in start else "\n".join(parts).rstrip("\n")
			return f"{start}{text}</pre>"

		page = re.sub(r'(<pre\b[^>]*\bdata-run="([^"]*)"[^>]*>).*?</pre>', answer, page, flags=re.DOTALL)
	script = "import { head, pane, tree } from './site/browser.js'; import { started } from './site/shell.js'; const { b } = started(); console.log(JSON.stringify({ head: head(b), tree: tree(b), pane: pane(b) }));"
	screen = subprocess.run(
		["node", "--input-type=module", "-e", script], cwd=ROOT, check=True, capture_output=True, text=True
	)
	for name, content in json.loads(screen.stdout).items():
		page = re.sub(
			rf"(<!-- {name} -->).*?(<!-- /{name} -->)",
			lambda match, content=content: match[1] + content + match[2],
			page,
			flags=re.DOTALL,
		)
	PAGE.write_text(page)


if __name__ == "__main__":
	session()
	main()
