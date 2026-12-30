// The tracker's terminal browser (tracker/ui/tui.py in its repository): the same keys, words and colours, on eight sample projects.
const ROOT = '~/projects';
// id, folder, name, status, last touched, days, note, then what t check answers: size, files, language, version, commits, last commit, working tree
const SAMPLES = `
8|python|weather-api|active|7m ago|0||10.7 KiB|3|Python|1.2.0|34|adf48da Answer with the next 48 hours|clean
6|rust|pixel-editor|active|40m ago|0||21.2 KiB|3|Rust|0.3.1|27|add5ed9 Fill by scanline|1 modified
4|web|dev-blog|review|2h ago|0||8.1 KiB|3|JavaScript|2.4.0|48|0550a86 Post about the flood fill|clean
2|cpp|sudoku-solver|todo|16h ago|0||7.7 KiB|3|C/C++|0.2.0|9|842b380 Fill the cells with one candidate|clean
7|python|lsystem-plants|planned|2d ago|2||3.9 KiB|2|Python|-|4|f2fbd03 Grow the first fern|clean
5|rust|chess-engine|paused|4d ago|4|stuck on en passant|13.4 KiB|3|Rust|0.1.0|12|92be781 Castle on both sides|clean
3|web|markdown-slides|done|1w ago|8||7.0 KiB|3|JavaScript|1.0.0|16|69b2240 Turn the page with the arrow keys|clean
1|go|budget-cli|blocked|2w ago|15|waiting for the bank's new format|10.2 KiB|3|Go|-|21|802b902 Read the new bank export|clean`;
const TODOS = [
    ['write the changelog', 'todo', 'for @weather-api'],
    ['profile the flood fill', 'todo', '@pixel-editor, 4k canvas'],
    ['renew the domain', 'todo', ''],
    ['back up the blog', 'doing', '@dev-blog']
];
// display.status_colours, as the program ships them
export const COLOURS = {
    green: 'current active',
    yellow: 'todo planned',
    magenta: 'review-needed',
    red: 'blocked',
    blue: 'shelf paused',
    cyan: 'done completed final maintenance',
    dim: 'archived deleted unknown'
};
export const colourOf = (status) =>
    Object.entries(COLOURS).find(([, names]) => names.split(' ').includes(status))?.[0] ?? '';
export const ageColour = ({ days = 0 }) => (days < 1 ? 'fresh' : days < 7 ? 'green' : 'yellow');

/** Each status with how many have it, the most used first. */
export function counts(items) {
    const n = new Map();
    for (const { status } of items) n.set(status, (n.get(status) ?? 0) + 1);
    return [...n].sort((a, b) => b[1] - a[1]);
}

export class Browser {
    projects = SAMPLES.trim()
        .split('\n')
        .map((sample) => {
            const [id, dir, name, status, ago, days, note, ...facts] = sample.split('|');
            return { id: +id, dir, name, status, ago, days: +days, note, facts };
        });
    todos = TODOS.map(([name, status, note], i) => ({ id: i + 1, name, status, note, ago: 'now' }));
    /** the list on the screen */
    file = 'projects';
    flat = false;
    status = '';
    query = '';
    folded = new Set();
    cursor = 9;
    message = '';
    prompt = null;
    searching = false;
    reading = '';
    /** the .undo file beside each database: the state before the last change */
    kept = {};

    shown() {
        const q = this.query.toLowerCase();
        return this[this.file].filter(
            (i) =>
                (!this.status || i.status === this.status) &&
                `${i.dir ? `${ROOT}/${i.dir}/` : ''}${i.name}\n${i.note}`.toLowerCase().includes(q)
        );
    }
    rows() {
        const items = this.shown();
        const leaves = (list, depth) => list.map((item) => ({ depth, key: item.name, item }));
        if (this.file === 'todos' || this.flat || !items.length) return leaves(items, 0);
        const out = [{ depth: 0, key: ROOT, count: items.length }];
        if (this.folded.has(ROOT)) return out;
        for (const key of [...new Set(items.map((p) => p.dir))].sort()) {
            const inside = items.filter((p) => p.dir === key);
            out.push({ depth: 1, key, count: inside.length }, ...(this.folded.has(key) ? [] : leaves(inside, 2)));
        }
        return out;
    }
    row() {
        const rows = this.rows();
        return rows[(this.cursor = Math.max(0, Math.min(this.cursor, rows.length - 1)))];
    }
    /** the projects a todo is about: the ones its note mentions, or the one it's named after */
    about(todo) {
        return this.projects.filter(
            (p) => p.name === todo.name || todo.note.match(/@[\w-]+/g)?.some((m) => m === `@${p.name}`)
        );
    }
    details({ key, item }) {
        const list = (title, items) =>
            items.length ? [[title], ...items.map((i) => [`#${i.id}`, i.name, colourOf(i.status)])] : [];
        if (!item) {
            const inside = this.shown().filter((p) => key === ROOT || p.dir === key);
            return [
                [key],
                [`${inside.length} project${inside.length === 1 ? '' : 's'}`],
                ...counts(inside).map(([s, n]) => [s, String(n), colourOf(s)])
            ];
        }
        const status = ['Status', item.status, colourOf(item.status)];
        const [size, files, language, version, commits, last, tree] = item.facts ?? [];
        return [
            [`${item.name} #${item.id}`],
            ...(item.dir
                ? [
                      ['Tracking'],
                      status,
                      ['Last touched', item.ago],
                      ['Location'],
                      ['Path', `${ROOT}/${item.dir}/${item.name}`],
                      ['Size', size],
                      ['Files', files],
                      ['Project'],
                      ['Language', language],
                      ['Version', version],
                      ['Git'],
                      ['Commits', commits],
                      ['Last commit', last],
                      ['Working tree', tree, tree === 'clean' ? 'green' : 'yellow']
                  ]
                : [status, ['Created', item.ago]]),
            ...(item.dir
                ? list(
                      'Todos',
                      this.todos.filter((t) => this.about(t).includes(item))
                  )
                : list('Projects', this.about(item))),
            ...(item.note ? [['Note'], ['', item.note, 'dim']] : [])
        ];
    }

    #to(key) {
        const at = this.rows().findIndex((r) => r.key === key);
        if (at >= 0) this.cursor = at;
    }
    #save(file, done, change) {
        const keep = this.row()?.key;
        this.kept[file] = structuredClone(this[file]);
        change();
        this.message = done;
        this.#to(keep);
    }
    #edit(item, label, hint = []) {
        if (!item) return false;
        const then = (typed) => {
            const value = typed.trim();
            if (label === 'status' && !value) this.message = 'the status cannot be empty';
            else if (item[label] === value) this.message = 'nothing changed';
            else
                this.#save(
                    item.dir ? 'projects' : 'todos',
                    `${label} of ${item.name} set`,
                    () => (item[label] = value)
                );
        };
        this.prompt = { label, text: item[label], then, hint };
        return true;
    }

    /** One key of the program's; false if it has nothing to do here (the page may have it). */
    press(key) {
        this.message = '';
        const row = this.row();
        const item = row?.item;
        const statuses = counts(this[this.file])
            .map(([s]) => s)
            .sort();
        const open = !!row?.count && !this.folded.has(row.key);
        const to = (at) => {
            const was = this.cursor;
            this.cursor = at;
            this.row();
            return this.cursor !== was;
        };
        const fold = () => {
            if (row?.count) open ? this.folded.add(row.key) : this.folded.delete(row.key);
            return !!row?.count;
        };
        if (this.reading) {
            if (!['q', '?', 'h', 'Escape', 'ArrowLeft'].includes(key)) return false;
            this.reading = '';
            return true;
        }
        switch (key) {
            case 'ArrowUp':
            case 'k':
                return to(this.cursor - 1);
            case 'ArrowDown':
            case 'j':
                return to(this.cursor + 1);
            case 'Home':
            case 'g':
                return to(0);
            case 'End':
            case 'G':
                return to(1e3);
            case 'ArrowLeft':
            case 'h':
                return open ? fold() : to(this.rows().findLastIndex((r, i) => i < this.cursor && r.depth < row.depth));
            case 'ArrowRight':
            case 'l':
            case 'Enter':
                if (item) this.reading = 'details';
                return !!item || ((key === 'Enter' || !open) && fold());
            case ' ':
                return fold();
            case 'e':
            case 'c':
                this.folded = new Set(key === 'c' ? this.projects.map((p) => p.dir) : []);
                return true;
            case 't':
                this.flat = !this.flat;
                return true;
            case 'f':
                this.status = ['', ...statuses][(statuses.indexOf(this.status) + 2) % (statuses.length + 1)];
                return true;
            case 'Tab':
                this.file = this.file === 'todos' ? 'projects' : 'todos';
                this.status = '';
                this.cursor = 0;
                return true;
            case '/':
                this.searching = true;
                return true;
            case '?':
                this.reading = 'help';
                return true;
            case 'Escape':
            case 'q':
                if (!this.query && !this.status) return false;
                this.query = this.status = '';
                return true;
            case 'p':
                return this.#edit(item, 'status', statuses);
            case 'i':
                return this.#edit(item, 'note');
            case 'x':
                if (!item || item.dir) return false;
                this.#save(
                    'todos',
                    `status of ${item.name} set`,
                    () => (item.status = item.status === 'done' ? 'todo' : 'done')
                );
                return true;
            case 'n': {
                const about = item?.dir ? item.name : '';
                const then = (typed) => {
                    const todo = {
                        id: Math.max(0, ...this.todos.map((t) => t.id)) + 1,
                        name: typed.trim(),
                        status: 'todo',
                        note: about && `@${about}`,
                        ago: 'now'
                    };
                    if (todo.name) this.#save('todos', `added #${todo.id} ${todo.name}`, () => this.todos.push(todo));
                    if (this.file === 'todos') this.#to(todo.name);
                };
                this.prompt = { label: 'new todo', text: '', then, hint: about ? [`linked to ${about}`] : [] };
                return true;
            }
            case 'u': {
                const kept = this.kept[this.file];
                this.message = kept ? 'undone' : 'nothing to undo';
                if (kept) [this.kept[this.file], this[this.file]] = [this[this.file], kept];
                return true;
            }
        }
        return false;
    }
}

// (from the program's own help, the keys that the page has)
const HELP = [
    ['Keys'],
    ['↑ ↓  j k', 'move'],
    ['g G Home End', 'first / last row'],
    ['← →  h l', 'fold / unfold; → on a project opens it'],
    ['space', 'fold or unfold the folder'],
    ['enter', "the project's details, full screen"],
    ['e c', 'expand the full tree / collapse to the top folders'],
    ['t', 'tree / flat list'],
    ['tab', 'projects / todos and the projects they mention'],
    ['/', 'search names, paths and notes; enter keeps it, esc drops it'],
    ['f', 'show one status at a time'],
    ['n', 'new todo; on a project, one linked to it'],
    ['x', 'mark the todo done / open it again'],
    ['p i', 'set the status / the note'],
    ['u', 'undo the last change to the projects or the todos'],
    ['esc', 'drop the search and status'],
    ['?', 'this help'],
    ['q', 'back']
];

export const esc = (text) => String(text).replace(/[&<>"]/g, (sign) => `&#${sign.charCodeAt()};`);
export const span = (cls, text) => `<span${cls && ` class="${cls}"`}>${esc(text)}</span>`;

/** The line at the top: how many projects or todos, and each status with its number. */
export function head(b) {
    const all = b[b.file];
    const shown = b.shown().length;
    const flags = [
        b.flat && b.file === 'projects' && 'flat',
        b.status && `status ${b.status}`,
        b.query && `/${b.query}`
    ];
    return [
        span('badge', 'tracker'),
        `<span><b>${shown === all.length ? '' : `${shown} of `}${all.length}</b> ${b.file}</span>`,
        ...counts(all).map(([status, n]) => span(colourOf(status), `${status} ${n}`)),
        ...flags.filter(Boolean).map((flag) => span('cyan', `[${flag}]`))
    ].join('');
}

function row(b, { depth, key, item, count }, i) {
    const open = !b.folded.has(key);
    const about = item && !item.dir ? b.about(item).map((p) => span(`at ${colourOf(p.status)}`, `@${p.name}`)) : [];
    const more = item?.dir ? (b.flat ? `${ROOT}/${item.dir}` : '') : item?.note;
    // (a todo that is done is dim; a todo and a name without its folder are bold)
    const name = !item || depth ? '' : !item.dir && item.status === 'done' ? ' dim' : ' bold';
    const cells = item
        ? `<span class="name${name}">${esc(key)}${about.join('')}${more ? span('at dim', more) : ''}</span>` +
          span(`status ${colourOf(item.status)}`, item.status) +
          span(`age ${ageColour(item)}`, item.ago)
        : span('mark dim', open ? '▾' : '▸') + span('folder', key) + span('dim', count);
    return (
        `<div class="row d${depth}" id="row-${i}" role="treeitem" aria-level="${depth + 1}" aria-selected="${i === b.cursor}"` +
        `${item ? '' : ` aria-expanded="${open}"`}>${cells}</div>`
    );
}

export function tree(b) {
    b.row();
    return (
        b
            .rows()
            .map((r, i) => row(b, r, i))
            .join('') || '<p class="dim">nothing matches</p>'
    );
}

const line = ([field, value, colour]) =>
    value === undefined ? `<h3>${esc(field)}</h3>` : `<p>${span('dim', field)}${span(colour ?? '', value)}</p>`;

/** The pane beside the list: the details of the row, or the help. */
export function pane(b) {
    const at = b.row();
    return (b.reading === 'help' ? HELP : at ? b.details(at) : []).map(line).join('');
}
