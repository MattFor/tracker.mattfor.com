# Simple Project Tracker Website

[![CI](https://github.com/MattFor/tracker.mattfor.com/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/MattFor/tracker.mattfor.com/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-ff5c93.svg)](LICENSE)

The website of [Simple Project Tracker](https://github.com/MattFor/simple-project-tracker), a terminal program that keeps the status, notes and todos of every project in a folder: [tracker.mattfor.com](https://tracker.mattfor.com).

![The page in use: a project gets the status review, a new todo is linked to another project, the todo list opens, and the page scrolls through commands with their output](docs/images/showcase.gif)

## Features

- The browser of the program runs in the page, on eight sample projects, with the same keys
- Every command on the page shows what the program really printed
- Headings look like the selected row of the program, with the command in the colour of a status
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
node --test test/*.test.mjs                            # check the browser, links, metadata and pictures
TRACKER=~/simple-project-tracker python3 share/build.py   # run the commands of the page again
```

`share/sandbox.py` makes the sample projects in a throwaway home folder and runs the program there.

`share/record.py` plays its browser and saves each screen. `share/index.html` shows them for the link preview `site/share.gif` and for the picture in the README of the program. `share/film.html` films the page.

## License

MIT, see [LICENSE](LICENSE). By [MattFor](https://github.com/MattFor).

The typeface is [Iosevka](https://github.com/be5invis/Iosevka) by Belleve Invis, under the [SIL Open Font License](site/font/LICENSE.txt).
