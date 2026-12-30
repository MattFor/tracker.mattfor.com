// The command line of the page: a part of the program's commands, on the projects and todos of the browser.
// share/build.py asks the real program the same questions, and test/shell.test.mjs compares the answers.
import { Browser, COLOURS, colourOf, counts, esc, span } from './browser.js';

const FOLDER = '/home/me/projects';
const MANIFESTS = {
    Python: 'pyproject.toml',
    Rust: 'Cargo.toml',
    JavaScript: 'package.json',
    'C/C++': 'CMakeLists.txt',
    Go: 'go.mod'
};
const UNITS = { m: 'minute', h: 'hour', d: 'day', w: 'week' };
const LENGTHS = { m: 6e4, h: 36e5, d: 864e5, w: 6048e5 };
const NAMES = {
    list: 'list l ls',
    check: 'check c cc info',
    remove: 'remove rm r del',
    note: 'note n sn',
    status: 'status st ss',
    todo: 'todo td todos',
    path: 'path p where',
    undo: 'undo u revert',
    stats: 'stats summary',
    help: 'help h -h --help',
    // the program has these, the page does not
    other: 'add a init i scan forget ignore edit e es move mv settings s sset config doctor hc health fix repair migrate completion daemon d bg version v --version'
};
const TODO_NAMES = {
    list: 'list l ls',
    add: 'add a',
    remove: 'remove rm r del',
    note: 'note n',
    status: 'status st',
    done: 'done',
    reopen: 'reopen',
    undo: 'undo u revert'
};
const HELP = `t                      the browser
t ls [WORD|s:STATUS]   the list, a search, one status
t NAME                 everything about a project
t NAME st STATUS       set the status
t NAME sn NOTE         set the note
t td                   the todos
t td add TODO n @NAME  add a todo about a project
t td TODO done         finish it
t undo, t td undo      take the last change back
t path NAME, t rm NAME, t status, t stats
clear, echo $?, | grep WORD, man tracker`;

const bold = (text) => span('bold', text);
const dim = (text) => span('dim', text);
const cell = (text, colour) => (colour && text.trim() ? span(colour, text) : esc(text));
const date = (time) => new Date(time).toLocaleString('sv-SE');
const since = (time) => {
    const minutes = Math.floor((Date.now() - time) / 6e4);
    return minutes ? `${minutes}m ago` : 'now';
};
const command = (names, word) => Object.keys(names).find((name) => names[name].split(' ').includes(word));
const pathOf = (project) => `${FOLDER}/${project.dir}/${project.name}`;
const shorten = (text, width) => (text.length > width ? `${text.slice(0, width - 3)}...` : text.padEnd(width));

/** An answer with exit code 1. */
class Refusal extends Error {}
const refuse = (...lines) => {
    throw new Refusal(lines.join('\n'));
};

/** The commands of the agent on the first screen: the shell starts after them. */
export const AGENT = [
    'tracker todo flood done',
    'tracker pixel-editor status review',
    'tracker todo add write the release notes n @pixel-editor'
];

export class Shell {
    code = 0;
    start = Date.now();

    constructor(browser = new Browser()) {
        this.b = browser;
        /** the rows of the last listing: they give the TIDs */
        this.view = { projects: browser.projects.map((p) => p.id), todos: browser.todos.map((t) => t.id) };
        for (const project of browser.projects) project.uses = project.note ? 2 : 1;
    }

    /** One line that was typed. The answer is HTML with the classes of the program's colours. */
    run(line, columns = 100) {
        const [first, ...pipe] = line.trim().split(/\s*\|\s*/);
        if (first === 'echo $?') return String(this.code);
        const words = (first.match(/"[^"]*"|'[^']*'|\S+/g) ?? []).map((word) => word.replace(/^(["'])(.*)\1$/, '$2'));
        this.code = 0;
        let out;
        try {
            out = this.#start(words, columns);
        } catch (error) {
            if (!(error instanceof Refusal)) throw error;
            this.code = 1;
            out = error.message;
        }
        for (const next of pipe) out = this.#pipe(next.split(/\s+/), out);
        return out;
    }

    // (in a pipe the program has no colours and no blanks at the end of a line)
    #pipe([name, ...words], out) {
        const lines = out
            .replace(/<[^>]*>/g, '')
            .split('\n')
            .map((line) => line.trimEnd());
        if (name === 'cat') return lines.join('\n');
        if (name !== 'grep') return this.#unknown(name);
        const word = esc(words.filter((w) => !w.startsWith('-')).join(' ')).toLowerCase();
        const found = lines.filter((line) => line.toLowerCase().includes(word));
        this.code = found.length ? 0 : 1;
        return found.join('\n');
    }

    #unknown(name) {
        this.code = 127;
        return `bash: ${esc(name)}: command not found\n${dim('help lists what this shell has')}`;
    }

    #start([name, ...words], columns) {
        if (!name) return '';
        if (name === 'help') return esc(HELP);
        if (name !== 't' && name !== 'tracker') return this.#unknown(name);
        this.columns = columns;
        // The command stands first or behind the project
        const at = command(NAMES, words[0]) ? 0 : command(NAMES, words[1]) ? 1 : -1;
        const verb = command(NAMES, words[at]);
        const rest = words.filter((_, i) => i !== at);
        const [first, ...value] = rest;
        switch (verb) {
            case 'list':
                return this.#list('projects', rest);
            case 'todo':
                return this.#todo(rest);
            case 'help':
                return `${esc(HELP)}\n${dim('This is the part that the page has. The t help of the program prints all of it.')}`;
            case 'undo':
                return this.#undo('projects');
            case 'stats':
                return this.#stats();
            case 'other':
                return refuse(dim(`${words[at]} is a command of the program that this page does not have`));
            case 'path':
                if (!first)
                    refuse(
                        '[ERROR] path requires a project',
                        dim("        a bare #5 is a comment to the shell; please write id:5 or quote it as '#5'")
                    );
                return this.#each('projects', rest, (items) => items.map(pathOf).join('\n'));
            case 'remove':
                return this.#remove('projects', first);
            case 'status':
                return first ? this.#status('projects', rest) : this.#statuses();
            case 'note':
                return this.#edit('projects', this.#one('projects', first, 'note'), 'note', value.join(' '));
        }
        return this.#show('projects', verb ? rest : words);
    }

    #todo(words) {
        const at = command(TODO_NAMES, words[0]) ? 0 : command(TODO_NAMES, words[1]) ? 1 : -1;
        const verb = command(TODO_NAMES, words[at]);
        const rest = words.filter((_, i) => i !== at);
        const [first, ...value] = rest;
        if (!words.length || verb === 'list') return this.#list('todos', rest);
        if (verb === 'add') return this.#add(rest.join(' '));
        if (verb === 'undo') return this.#undo('todos');
        if (!verb) return this.#show('todos', rest);
        if (!first) refuse(`[ERROR] ${verb} requires a todo`, dim('        t td list shows what there is'));
        if (verb === 'remove') return this.#remove('todos', first);
        if (verb === 'status') return this.#status('todos', rest);
        if (verb === 'note') return this.#edit('todos', this.#one('todos', first, 'note'), 'note', value.join(' '));
        return this.#edit('todos', this.#one('todos', first, 'status'), 'status', verb === 'done' ? 'done' : 'todo');
    }

    //
    // Which project or todo
    //

    #tid(file, item) {
        return this.view[file].indexOf(item.id) + 1 || '-';
    }

    #find(file, word = '') {
        const items = this.b[file];
        const kind = file.slice(0, -1);
        const value = word.replace(/^[^:#@]*[:#@]/, '');
        const one = (item, name) => (item ? [item] : refuse(`[ERROR] no ${kind} matches ${name} '${value}'`));
        const byTid = (n) => items.find((item) => this.#tid(file, item) === +n);
        if (/^(id?:|#)\d+$/.test(word))
            return one(
                items.find((item) => item.id === +value),
                'ID'
            );
        if (/^(t:|tid:|@|:)\d+$/.test(word)) return one(byTid(value), 'TID');
        if (/^(s|st|status):/.test(word)) {
            const found = this.#sorted(file).filter((item) => item.status === value);
            if (found.length) return found;
            const known = [...new Set(items.map((item) => item.status))].sort().join(', ');
            refuse(`[ERROR] no ${kind} has the status '${esc(value)}'`, `        known statuses: ${esc(known)}`);
        }
        if (/^\d+$/.test(word)) {
            const found = [...new Set([items.find((item) => item.id === +word), byTid(word)])].filter(Boolean);
            if (found.length === 1) return found;
            if (!found.length) refuse(`[ERROR] '${word}' is not a known ID, TID or ${kind}`);
            refuse(
                `[ERROR] '${word}' is both an ID and a TID:`,
                this.#table(file, found, { pre: '  ', matches: true }),
                `        use i:${word} for the ID or t:${word} for the TID`
            );
        }
        const text = word.toLowerCase();
        const near = items.filter((item) => (item.dir ? pathOf(item) : item.name).toLowerCase().includes(text));
        const starts = near.filter((item) => item.name.toLowerCase().startsWith(text));
        const found = starts.length ? starts : near;
        const same = found.find((item) => item.name.toLowerCase() === text);
        if (same || found.length === 1) return [same ?? found[0]];
        if (!found.length) {
            const having = this.#sorted(file).filter((item) => item.status === text);
            return having.length ? having : refuse(`[ERROR] ${kind} '${esc(word)}' was not found`);
        }
        found.sort((a, b) => a.id - b.id);
        this.view[file] = found.map((item) => item.id);
        const picks = found.slice(0, 3).map((_, i) => `:${i + 1}`);
        return refuse(
            `[ERROR] multiple ${file} match '${esc(word)}':`,
            this.#table(file, found, { pre: '  ', matches: true }),
            `        pick a row with ${picks.join(', ')}, or an ID with i:&#60;id&#62;`
        );
    }

    #used(items) {
        for (const item of items) if (item.dir) [item.uses, this.last] = [item.uses + 1, item.name];
        return items;
    }

    /** What a change is for. */
    #one(file, word, verb) {
        try {
            return this.#used(this.#find(file, word));
        } catch (error) {
            if (error instanceof Refusal) error.message += `\n${dim(`        ${verb} did nothing`)}`;
            throw error;
        }
    }

    /** Shows what the words find. A word that finds nothing does not stop the others. */
    #each(file, words, show) {
        const found = new Set();
        const faults = [];
        for (const word of words)
            try {
                for (const item of this.#find(file, word)) found.add(item);
            } catch (error) {
                if (!(error instanceof Refusal)) throw error;
                faults.push(error.message);
            }
        if (!found.size) refuse(...faults);
        return [...faults, show(this.#used(this.#sorted(file).filter((item) => found.has(item))))].join('\n');
    }

    /** The newest work first. The todos keep their order. */
    #sorted(file) {
        const age = ({ ago }) => parseInt(ago, 10) * LENGTHS[ago.match(/[a-z]/)[0]];
        return file === 'todos' ? this.b.todos : [...this.b.projects].sort((a, b) => age(a) - age(b));
    }

    //
    // Changes
    //

    #save(file, change) {
        this.b.kept[file] = structuredClone(this.b[file]);
        change();
    }

    #edit(file, items, field, value) {
        const changed = items.filter((item) => item[field] !== value);
        if (!changed.length) return 'nothing changed';
        const was = changed[0][field];
        this.#save(file, () => {
            for (const item of changed) Object.assign(item, { [field]: value, changed: Date.now() });
        });
        if (changed.length > 1) return `edited ${changed.length} ${file}\n${this.#rows(file, changed, { pre: '  ' })}`;
        const shown = (text, base) => (text ? this.#noted(text, base) : cell('""', base));
        return `edited ${this.#rows(file, changed, { note: false })}\n  ${field}: ${shown(was, 'dim')} -&#62; ${shown(value, '')}`;
    }

    #status(file, [word, ...value]) {
        if (!value.length) refuse('[ERROR] status requires a value');
        return this.#edit(file, this.#one(file, word, 'status'), 'status', value.join(' '));
    }

    #add(text) {
        const [, name, status = 'todo', note = ''] = text.match(/^(.*?)(?:\s+s\s+(\S+))?(?:\s+n\s+(.*))?$/);
        if (!name)
            refuse('[ERROR] add requires something to do', dim('        t td add read the manual n before friday'));
        const { todos } = this.b;
        const todo = { id: Math.max(0, ...todos.map((t) => t.id)) + 1, name, status, note, ago: 'now' };
        this.#save('todos', () => todos.push(todo));
        this.view.todos = todos.map((t) => t.id);
        return `added ${this.#rows('todos', [todo], { note: false })}`;
    }

    #remove(file, word) {
        const items = this.#one(file, word, 'remove');
        if (items.length > 1) refuse('[ERROR] refusing to run without confirmation; pass --yes', 'cancelled');
        const text = `removed ${this.#rows(file, items)}`;
        this.#save(file, () => (this.b[file] = this.b[file].filter((item) => item !== items[0])));
        return text;
    }

    #undo(file) {
        const [now, kept] = [this.b[file], this.b.kept[file]];
        if (!kept) refuse('nothing to undo');
        [this.b[file], this.b.kept[file]] = [kept, now];
        const twin = (list, item) => list.find(({ id }) => id === item.id);
        const missing = (list, from) => list.filter((item) => !twin(from, item)).length;
        const changed = kept.filter((item) => {
            const other = twin(now, item);
            return other && JSON.stringify(item) !== JSON.stringify(other);
        });
        const parts = Object.entries({
            added: missing(kept, now),
            removed: missing(now, kept),
            changed: changed.length
        });
        const back = parts.filter(([, n]) => n).map(([name, n]) => `${n} ${name}`);
        return [
            `undone, ${kept.length} ${file} tracked`,
            `  ${dim(`${back.join(', ')} back`)}`,
            `  ${dim(`${file === 'todos' ? 't td ' : ''}undo again to put it back`)}`
        ].join('\n');
    }

    //
    // Answers
    //

    /** A note, with each @name as name#ID:TID in the colour of the project. */
    #noted(note, base = 'dim') {
        const parts = [];
        for (const part of note.split(/(@[\w-]+)/)) {
            const project = this.b.projects.find((p) => part === `@${p.name}`);
            const text = project ? `${project.name}#${project.id}:${this.#tid('projects', project)}` : part;
            const colour = (project && colourOf(project.status)) || base;
            if (parts.at(-1)?.[1] === colour) parts.at(-1)[0] += text;
            else if (text) parts.push([text, colour]);
        }
        return parts.map(([text, colour]) => cell(text, colour)).join('');
    }

    #cells(file, items) {
        const todo = file === 'todos';
        const cells = [
            ['TID', (item) => String(this.#tid(file, item)), () => 'dim'],
            ['ID', (item) => String(item.id), () => 'dim'],
            ['NAME', (item) => item.name, (item) => (todo && item.status === 'done' ? 'dim' : 'bold')],
            ['STATUS', ({ status }) => (todo && status === 'todo' ? '' : status), ({ status }) => colourOf(status)],
            [todo ? 'CREATED' : 'LAST TOUCHED', (item) => item.ago, () => 'dim']
        ];
        // (the status is not there when every todo is open)
        return cells.filter(([title, text]) => title !== 'STATUS' || items.some(text));
    }

    /** Rows without a heading. */
    #rows(file, items, { pre = '', note = true } = {}) {
        const cells = this.#cells(file, items);
        const widths = cells.map(([, text]) => Math.max(...items.map((item) => text(item).length)));
        return items
            .map((item) => {
                const row = cells.map(([, text, colour], i) => cell(text(item).padEnd(widths[i]), colour(item)));
                return pre + [...row, ...(note && item.note ? [this.#noted(item.note)] : [])].join(' | ');
            })
            .join('\n');
    }

    /** The table: a long name gets shorter, and a note without room beside its row goes under it. */
    #table(file, items, { pre = '', matches = false } = {}) {
        const cells = this.#cells(file, items);
        if (matches) cells.unshift(...cells.splice(1, 1));
        const widths = cells.map(([title, text]) => Math.max(title.length, ...items.map((item) => text(item).length)));
        const left = () => this.columns - pre.length - widths.reduce((sum, width) => sum + width + 3, 0);
        const name = cells.findIndex(([title]) => title === 'NAME');
        widths[name] = Math.min(widths[name], Math.max(8, widths[name] + left() + 3));
        const room = left();
        const notes = items.map(({ note }) => (matches && file === 'todos' ? '' : this.#noted(note)));
        const lengths = notes.map((note) => note.replace(/<[^>]*>/g, '').replace(/&#\d+;/g, '.').length);
        const beside = lengths.map((length) => length > 0 && room >= 24 && length <= room);
        const wide = Math.max(0, ...lengths.filter((_, i) => beside[i]));
        const line = (make, note) => pre + [...widths.map((n, i) => make(n, i)), ...(note ? [note] : [])].join(' | ');
        const head = line((n, i) => cells[i][0].padEnd(n), wide && 'NOTE'.padEnd(wide));
        return [
            pre + bold(head.trim()),
            pre + dim(line((n) => '-'.repeat(n), '-'.repeat(wide)).trim()),
            ...items.map((item, at) => {
                const row = line(
                    (n, i) => cell(shorten(cells[i][1](item), n), cells[i][2](item)),
                    beside[at] && notes[at]
                );
                return lengths[at] && !beside[at] ? `${row}\n${pre}    ${notes[at]}` : row;
            })
        ].join('\n');
    }

    #list(file, words) {
        const word = words.join(' ').toLowerCase();
        const [, not, status] = word.match(/^(!?)s:(.*)$/) ?? [];
        const items = this.#sorted(file).filter((item) =>
            status === undefined
                ? word === 'all' ||
                  (item.dir ? pathOf(item) : `${item.name}\n${item.note}`).toLowerCase().includes(word)
                : status.split(',').includes(item.status) !== Boolean(not)
        );
        if (!items.length) return `no ${file} found`;
        this.view[file] = items.map((item) => item.id);
        return this.#table(file, items);
    }

    #show(file, words) {
        return this.#each(file, words, (items) => {
            this.view[file] = items.map((item) => item.id);
            return items.length > 1 ? this.#rows(file, items) : this.#details(items[0]);
        });
    }

    #details(item) {
        const title = [
            `${bold(item.name)} ${dim(`#${item.id}`)}`,
            // (the program counts its colour codes into the length of this line)
            dim('-'.repeat(`${item.name} #${item.id}`.length + 17))
        ];
        const lines = item.dir ? this.#project(item) : this.#task(item);
        const note = item.note ? ['', bold('Note'), `  ${this.#noted(item.note)}`] : [];
        return [...title, ...lines(note)].join('\n');
    }

    #task(item) {
        const line = (name, value) => `  ${dim(name.padEnd(14))}${value}`;
        const when = (time) => `${date(time)}  ${dim(`(${since(time)})`)}`;
        const about = this.b.about(item).map((p) => line(`#${p.id}`, cell(p.name, colourOf(p.status))));
        return (note) => [
            line('ID', item.id),
            line('TID', 1),
            line('Status', cell(item.status, colourOf(item.status))),
            line('Created', when(this.start)),
            line('Updated', when(item.changed ?? this.start)),
            ...(item.status === 'done' ? [line('Done at', when(item.changed ?? this.start))] : []),
            ...(about.length ? ['', bold('Projects'), ...about] : []),
            ...note
        ];
    }

    #project(item) {
        const line = (name, value) => `  ${dim(name.padEnd(16))}${value}`;
        const when = (time, ago) => `${date(time)}  ${dim(`(${ago})`)}`;
        const [size, files, language, version, commits, last, tree] = item.facts;
        const [, n, unit] = item.ago.match(/(\d+)(\w)/);
        // (lsystem-plants has no manifest, and CMake names no package)
        const manifest = language === 'Python' && version === '-' ? '' : MANIFESTS[language];
        const named = language === 'Go' ? `example.com/${item.name}` : item.name;
        const open = this.b.todos.filter((todo) => this.b.about(todo).includes(item) && todo.status !== 'done');
        const parts = [
            ['Tracking'],
            ['ID', item.id],
            ['TID', 1],
            ['Status', cell(item.status, colourOf(item.status))],
            ['Last touched', when(Date.now() - n * LENGTHS[unit], item.ago)],
            ['Last used', when(Date.now(), 'now')],
            ['Uses', item.uses],
            ['First seen', when(this.start, since(this.start))],
            ['Location'],
            ['Path', pathOf(item)],
            ['Exists', span('green', 'yes')],
            ['Size', size],
            ['Files', files],
            ['Directories', language === 'Rust' ? 2 : 1],
            ['Project'],
            ['Language', language],
            manifest && ['Version', version],
            manifest && language !== 'C/C++' && ['Package', named],
            manifest && ['Manifest', manifest],
            ['Git'],
            ['Branch', 'master'],
            ['Remote', 'none'],
            ['Commits', commits],
            ['Last commit', `${esc(last)}  ${dim(`(${n} ${UNITS[unit]}${n === '1' ? '' : 's'} ago)`)}`],
            ['Working tree', span(tree === 'clean' ? 'green' : 'yellow', tree)]
        ].filter(Boolean);
        const lines = parts.flatMap(([name, value]) => (value === undefined ? ['', bold(name)] : [line(name, value)]));
        const todos = open.map((todo) => line(`#${todo.id}`, cell(todo.name, colourOf(todo.status))));
        return (note) => [...lines, ...(todos.length ? ['', bold('Todos'), ...todos] : []), ...note];
    }

    #counted(width) {
        return counts(this.b.projects)
            .sort(([a, n], [b, m]) => m - n || (a < b ? -1 : 1))
            .map(([status, n]) => `  ${cell(status.padEnd(width), colourOf(status))}${n}`);
    }

    #statuses() {
        const used = this.b.projects.map((p) => p.status);
        const unused = Object.values(COLOURS).join(' ').split(' ');
        return [
            bold('Statuses in use'),
            ...this.#counted(16),
            '',
            bold('Configured but unused'),
            `  ${dim(
                unused
                    .filter((name) => !used.includes(name))
                    .sort()
                    .join(', ')
            )}`,
            '',
            dim('t list s:<status>        only those projects'),
            dim('t list !s:<status>       everything else'),
            dim('t status s:<old> <new>   move every project from one to another')
        ].join('\n');
    }

    #stats() {
        const items = this.#sorted('projects');
        const { todos } = this.b;
        const line = (name, value) => `  ${name.padEnd(14)}${value}`;
        const named = (item) => `${item.name} (${item.ago})`;
        return [
            bold('Tracked projects'),
            line('total', items.length),
            '',
            bold('By status'),
            ...this.#counted(14),
            '',
            bold('Activity'),
            line('newest', named(items[0])),
            line('oldest', named(items.at(-1))),
            '',
            bold('Used with tracker'),
            line('last', `${this.last ?? items[0].name} (now)`),
            line('tracked', `${items.length} of ${items.length}`),
            '',
            bold('Todos'),
            line('total', todos.length),
            line('left', todos.filter((todo) => todo.status !== 'done').length),
            '',
            dim('database: /home/me/.local/share/tracker/data.json')
        ].join('\n');
    }

    /** Tab: the words that can stand where the last one is. */
    complete(line) {
        const words = line.trimStart().split(/\s+/);
        const last = words.at(-1);
        const [name, one, two] = words;
        const projects = this.b.projects.map((p) => p.name);
        const todo = command(NAMES, one) === 'todo';
        const words3 = () => {
            if (todo) return words.length === 3 ? ['add', 'ls', 'undo'] : ['done', 'note', 'reopen', 'status'];
            if (words.length === 3) return command(NAMES, one) ? projects : ['note', 'path', 'status'];
            const status = [one, two].some((word) => command(NAMES, word) === 'status');
            return status ? Object.values(COLOURS).join(' ').split(' ') : [];
        };
        let pool = [];
        if (words.length === 1) pool = ['clear', 'help', 't', 'tracker'];
        else if (!/^(t|tracker)$/.test(name)) pool = [];
        else if (last.startsWith('@')) pool = projects.map((project) => `@${project}`);
        else if (words.length === 2) pool = [...projects, 'help', 'ls', 'path', 'stats', 'status', 'td', 'undo'];
        else pool = words3();
        return pool.filter((word) => word.startsWith(last)).sort();
    }
}

/** The shell of the first screen: the agent was there before. */
export function started(browser) {
    const shell = new Shell(browser);
    for (const line of AGENT) shell.run(line);
    return shell;
}
