"""python3 share/build.py: runs the commands of site/index.html in the sandbox and writes what the program answers into the page."""

import html
import json
import re
import subprocess
import tempfile
from pathlib import Path

from record import runs
from sandbox import sample, statuses

PAGE = Path(__file__).parents[1] / "site/index.html"


def marked(ansi: str) -> str:
	out = []
	for text, classes in (run for line in ansi.splitlines(keepends=True) for run in runs(line)):
		out.append(
			f'<span class="{classes}">{html.escape(text, False)}</span>'
			if classes and text.strip()
			else html.escape(text, False)
		)
	return re.sub(r"[ \t]+(?=\n)", "", "".join(out)).strip("\n")


def main() -> None:
	page = PAGE.read_text()
	assert page.count("data-run=") == page.count('data-run="'), "a data-run without double quotes"
	with tempfile.TemporaryDirectory() as folder:
		shell = sample(Path(folder))

		def answer(match: re.Match[str]) -> str:
			start, commands = match[1], html.unescape(match[2]).split("\n")
			parts = []
			for n, command in enumerate(commands):
				# the bar over the block has the first command
				if n:
					parts.append(
						f'\n<span class="dim">~ $</span> <span class="bold">{html.escape(command, False)}</span>'
					)
				parts.append(marked(shell.run(command)))
				if command == "t init ~/projects":
					statuses(shell)
					shell.run("t weather-api st unknown")
			return f"{start}{chr(10).join(parts)}</pre>"

		page = re.sub(r'(<pre\b[^>]*\bdata-run="([^"]*)"[^>]*>).*?</pre>', answer, page, flags=re.DOTALL)
	script = "import { Browser, head, pane, tree } from './site/browser.js'; const b = new Browser(); console.log(JSON.stringify({ head: head(b), tree: tree(b), pane: pane(b) }));"
	screen = subprocess.run(
		["node", "--input-type=module", "-e", script], cwd=PAGE.parents[1], check=True, capture_output=True, text=True
	)
	for name, content in json.loads(screen.stdout).items():
		page = re.sub(
			rf"(<!-- {name} -->).*?(<!-- /{name} -->)",
			lambda match, content=content: match[1] + content + match[2],
			page,
			flags=re.DOTALL,
		)
	PAGE.write_text(page)


main()
