"""Eight sample projects in a throwaway home folder, and the real tracker in it. Needs bwrap, git and a checkout of the tracker."""

import os
import pty
import select
import subprocess
import time
from pathlib import Path

TRACKER = Path(
	os.environ.get("TRACKER", Path(__file__).parents[3] / "projects/python/simple-project-tracker")
).resolve()
MINUTE, HOUR, DAY = 60, 3600, 86400

# folder, status, last touched, note, commits, last commit, uncommitted, files with their size in lines
PROJECTS = [
	(
		"python/weather-api",
		"active",
		7 * MINUTE,
		"",
		34,
		"Answer with the next 48 hours",
		False,
		{"pyproject.toml": ("1.2.0", 12), "weather.py": ("", 240), "README.md": ("", 60)},
	),
	(
		"rust/pixel-editor",
		"active",
		40 * MINUTE,
		"",
		27,
		"Fill by scanline",
		True,
		{"Cargo.toml": ("0.3.1", 14), "src/main.rs": ("", 520), "README.md": ("", 40)},
	),
	(
		"web/dev-blog",
		"review",
		2 * HOUR,
		"",
		48,
		"Post about the flood fill",
		False,
		{"package.json": ("2.4.0", 18), "build.js": ("", 210), "README.md": ("", 30)},
	),
	(
		"cpp/sudoku-solver",
		"todo",
		16 * HOUR,
		"",
		9,
		"Fill the cells with one candidate",
		False,
		{"CMakeLists.txt": ("0.2.0", 10), "solver.cpp": ("", 180), "README.md": ("", 20)},
	),
	(
		"python/lsystem-plants",
		"planned",
		2 * DAY + HOUR,
		"",
		4,
		"Grow the first fern",
		False,
		{"plants.py": ("", 90), "README.md": ("", 12)},
	),
	(
		"rust/chess-engine",
		"paused",
		4 * DAY + HOUR,
		"stuck on en passant",
		12,
		"Castle on both sides",
		False,
		{"Cargo.toml": ("0.1.0", 12), "src/main.rs": ("", 330), "README.md": ("", 25)},
	),
	(
		"web/markdown-slides",
		"done",
		8 * DAY,
		"",
		16,
		"Turn the page with the arrow keys",
		False,
		{"package.json": ("1.0.0", 16), "slides.js": ("", 130), "README.md": ("", 45)},
	),
	(
		"go/budget-cli",
		"blocked",
		15 * DAY,
		"waiting for the bank's new format",
		21,
		"Read the new bank export",
		False,
		{"go.mod": ("", 5), "main.go": ("", 260), "README.md": ("", 25)},
	),
]
TODOS = [
	"write the changelog n for @weather-api",
	"profile the flood fill n @pixel-editor, 4k canvas",
	"renew the domain",
	"back up the blog s doing n @dev-blog",
]


def text(name: str, project: str, version: str, lines: int) -> str:
	head = {
		"pyproject.toml": f'[project]\nname = "{project}"\nversion = "{version}"\n',
		"Cargo.toml": f'[package]\nname = "{project}"\nversion = "{version}"\nedition = "2024"\n',
		"package.json": f'{{\n  "name": "{project}",\n  "version": "{version}"\n}}\n',
		"CMakeLists.txt": f"cmake_minimum_required(VERSION 3.28)\nproject({project} VERSION {version} LANGUAGES CXX)\n",
		"go.mod": f"module example.com/{project}\n\ngo 1.25\n",
	}
	mark = "//" if name.endswith((".rs", ".js", ".cpp", ".go")) else "#"
	return head.get(name) or "".join(f"{mark} line {n} of the sample {project}\n" for n in range(lines))


def build(home: Path) -> None:
	now = time.time()
	for folder, _, ago, _, commits, last, dirty, files in PROJECTS:
		root = home / "projects" / folder
		touched = now - ago

		def git(*args: str, at: float = touched, root: Path = root) -> None:
			env = {
				**os.environ,
				"GIT_AUTHOR_DATE": f"{at:.0f} +0000",
				"GIT_COMMITTER_DATE": f"{at:.0f} +0000",
				"GIT_CONFIG_GLOBAL": "/dev/null",
			}
			subprocess.run(
				[
					"git",
					"-c",
					"user.name=me",
					"-c",
					"user.email=me@example.com",
					"-c",
					"init.defaultBranch=master",
					"-c",
					"maintenance.auto=false",
					*args,
				],
				cwd=root,
				env=env,
				check=True,
				capture_output=True,
			)

		root.mkdir(parents=True)
		git("init")
		for n in range(commits - 1):
			git("commit", "--allow-empty", "-m", f"Step {n + 1}", at=touched - (commits - n) * DAY)
		for name, (version, lines) in files.items():
			(root / name).parent.mkdir(exist_ok=True)
			(root / name).write_text(text(name, root.name, version, lines))
		git("add", ".")
		git("commit", "-m", last)
		if dirty:
			with (root / "README.md").open("a") as readme:
				readme.write("# not committed yet\n")
		for path in [*root.rglob("*"), root]:
			os.utime(path, (touched, touched))


class Shell:
	def __init__(self, home: Path):
		self.home = home
		(home / ".local/bin").mkdir(parents=True)
		for name in "t", "tracker":
			launcher = home / ".local/bin" / name
			launcher.write_text("#!/bin/sh\nexec python3 /opt/tracker/main.py \"$@\"\n")
			launcher.chmod(0o755)

	def argv(self, command: str) -> list[str]:
		inside = {
			"HOME": "/home/me",
			"PATH": "/home/me/.local/bin:/usr/bin",
			"TERM": "xterm-256color",
			"LANG": "C.UTF-8",
			"TRACKER_SETTINGS": "/home/me/.config/tracker/settings.toml",
			"TRACKER_TODOS": "/home/me/.local/share/tracker/todos.json",
			"TRACKER_VIEW": "/home/me/.local/share/tracker/view.json",
			"PYTHONDONTWRITEBYTECODE": "1",
		}
		sets = [part for name, value in inside.items() for part in ("--setenv", name, value)]
		return [
			"bwrap",
			"--ro-bind",
			"/",
			"/",
			"--dev",
			"/dev",
			"--proc",
			"/proc",
			"--tmpfs",
			"/tmp",
			"--tmpfs",
			"/home",
			"--tmpfs",
			"/opt",
			"--ro-bind",
			str(TRACKER),
			"/opt/tracker",
			"--bind",
			str(self.home),
			"/home/me",
			"--unshare-net",
			"--unshare-pid",
			"--clearenv",
			*sets,
			"--chdir",
			"/home/me",
			"bash",
			"-c",
			command,
		]

	def start(self, command: str, columns: int, rows: int) -> tuple[int, int]:
		pid, fd = pty.fork()
		if pid == 0:
			argv = self.argv(f"stty cols {columns} rows {rows}; {command}")
			os.execvp(argv[0], argv)
		return pid, fd

	def run(self, command: str, columns: int = 100) -> str:
		pid, fd = self.start(command, columns, 50)
		out = read(fd, 20)
		os.waitpid(pid, 0)
		return out.replace("\r\n", "\n")


def read(fd: int, patience: float) -> str:
	"""What the program writes until it is silent for `patience` seconds or ends."""
	out = b""
	while select.select([fd], [], [], patience)[0]:
		try:
			part = os.read(fd, 65536)
		except OSError:
			break
		if not part:
			break
		out += part
	return out.decode()


def sample(home: Path) -> Shell:
	build(home)
	shell = Shell(home)
	shell.run(
		"mkdir -p .config/tracker .local/share/tracker; cp /opt/tracker/tracker/share/settings.toml .config/tracker/;"
		"t sset daemon.paths '[\"~/projects\"]'; t sset database.file ~/.local/share/tracker/data.json;"
		"t sset relative_times true; t sset relative_style short"
	)
	return shell


def statuses(shell: Shell) -> None:
	names = [(folder.split("/")[1], status, note) for folder, status, _, note, *_ in PROJECTS]
	shell.run(
		"; ".join(
			f"t {name} st {status}" + (f'; t note {name} "{note}"' if note else "") for name, status, note in names
		)
	)
	shell.run("; ".join(f"t td add {todo}" for todo in TODOS))


if __name__ == "__main__":
	import sys
	import tempfile

	with tempfile.TemporaryDirectory() as folder:
		shell = sample(Path(folder))
		if "--empty" not in sys.argv:
			shell.run("t init ~/projects")
			statuses(shell)
		for command in [arg for arg in sys.argv[1:] if arg != "--empty"]:
			print(f"$ {command}\n{shell.run(command)}")
