# Simple Project Tracker Website

[![CI](https://github.com/MattFor/tracker.mattfor.com/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/MattFor/tracker.mattfor.com/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-ff5c93.svg)](LICENSE)
![|](https://img.shields.io/badge/-6e7681?style=flat)
[![Discord](https://img.shields.io/badge/Discord-5865F2?logo=discord&logoColor=white)](https://discord.gg/T2yNra8A9x)
[![Ko-fi](https://img.shields.io/badge/Ko--fi-FF5E5B?logo=kofi&logoColor=white)](https://ko-fi.com/mattfor)

The website of [Simple Project Tracker](https://github.com/MattFor/simple-project-tracker), a terminal program that keeps the status, notes and todos of every project in a folder: [tracker.mattfor.com](https://tracker.mattfor.com).

![The page in use: a shell and an agent beside each other, commands with their answers, the browser of the program, and the parts for agents and the manual page](docs/images/showcase.gif)

## Features

- A shell that works: the commands of the program answer on eight sample projects, with Tab completion and history
- The browser of the program on the same list, with the same keys
- An agent beside the shell, and a part with all that an agent needs: skill, exit codes, plain output, undo
- Real output only: a test compares the shell with recorded answers of the program
- One font in one size, as in a terminal. The program fits its tables to the width of the pane, on a phone too
- No cookie, no tracker, no request to another host. Plain HTML, CSS and one script
- Open to every search engine, AI crawler and archive: `robots.txt`, `sitemap.xml`, `llms.txt` and JSON-LD

## Requirements

- Node.js for the tests
- Python, or any other static web server, to view the site
- For new output or pictures: Linux, `bwrap`, `tmux`, `git` and a checkout of the program, named in `TRACKER`

## Building

The files in `site/` are served as they are.

```sh
git clone https://github.com/MattFor/tracker.mattfor.com
cd tracker.mattfor.com
python3 -m http.server 8000 --bind 127.0.0.1 -d site   # view at http://127.0.0.1:8000
node --test test/*.test.mjs                            # check the shell, browser, links, metadata and pictures
TRACKER=~/simple-project-tracker python3 share/build.py   # run the commands of the page and of the tests again
```

`site/shell.js` is the part of the command line that the page has. `test/session.txt` lists the commands that it must answer like the program, and `test/answers.json` has the real answers.

`share/sandbox.py` makes the sample projects in a throwaway home folder and runs the program there.

`share/record.py` plays its browser and saves each screen. `share/index.html` shows them for the link preview `site/share.gif` and for the picture in the README of the program. `share/film.html` films the page.

## License

MIT, see [LICENSE](LICENSE). By [MattFor](https://github.com/MattFor).

The typeface is [Iosevka](https://github.com/be5invis/Iosevka) by [Belleve Invis](https://github.com/be5invis), under the [SIL Open Font License](site/font/LICENSE.txt).
