import { Browser, esc, head, pane, tree } from './browser.js';
import { AGENT, Shell } from './shell.js';

const [term, top, list, side, foot] = ['.term', '.head', '.tree', '.side', '.foot'].map((at) =>
    document.querySelector(at)
);
const hints = foot.innerHTML;
const b = new Browser();
const shell = new Shell(b);

const el = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls, textContent: text });

function draw() {
    top.innerHTML = head(b);
    list.innerHTML = tree(b);
    side.innerHTML = pane(b);
    list.setAttribute('aria-activedescendant', b.row() ? `row-${b.cursor}` : '');
    term.classList.toggle('reading', Boolean(b.reading));
    side.tabIndex = b.reading ? 0 : -1;
    if (b.prompt || b.searching) return;
    if (b.message) foot.replaceChildren(el('span', 'cyan', b.message));
    else foot.innerHTML = b.reading ? '<b>q</b> back' : hints;
}
const focus = () => (b.reading ? side : list).focus({ preventScroll: true });

/** The bottom line takes what is typed, as the program's does. `end` gets it, or nothing after Escape. */
function ask(name, text, more, end) {
    const form = el('form', 'ask', '');
    const label = el('label', '', name);
    const input = el('input', '', '');
    const done = (value) => {
        end(value);
        draw();
        focus();
    };
    Object.assign(input, { value: text, autocapitalize: 'off', autocomplete: 'off', spellcheck: false });
    label.append(input);
    form.append(label, ...more);
    foot.replaceChildren(form);
    input.focus({ preventScroll: true });
    input.select();
    form.onsubmit = (event) => {
        event.preventDefault();
        done(input.value);
    };
    input.onkeydown = (event) => event.key === 'Escape' && done();
    return { input, done };
}

function press(key) {
    const did = b.press(key);
    draw();
    if (b.searching) {
        const { input } = ask('/', b.query, [el('span', 'dim', 'enter keep  esc drop')], (value = '') => {
            b.searching = false;
            b.query = value;
        });
        input.oninput = () => {
            b.query = input.value;
            draw();
        };
    }
    if (b.prompt) {
        const { label, text, hint, then } = b.prompt;
        // The terminal only shows the statuses in use. Here a finger can take one
        const words = hint.map((word) => el(label === 'status' ? 'button' : 'span', 'dim', word));
        const { done } = ask(`${label}: `, text, words, (value) => {
            b.prompt = null;
            if (value !== undefined) then(value);
        });
        for (const word of words) {
            word.type = 'button';
            if (label === 'status') word.onclick = () => done(word.textContent);
        }
    }
    return did;
}

term.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.key === 'Tab') return;
    // The buttons keep Enter and Space, the bottom line keeps everything
    if (event.target.closest('.foot, .keys')) return;
    const was = b.reading;
    if (was && /^(Arrow(Up|Down)|[jk])$/.test(event.key)) side.scrollBy(0, /Up|k/.test(event.key) ? -32 : 32);
    else if (!press(event.key)) {
        // The program ends here, and the shell is behind it
        if (event.key !== 'q') return;
        toShell();
    }
    event.preventDefault();
    if (b.reading !== was) focus();
});
list.addEventListener('click', (event) => {
    const row = event.target.closest('.row');
    if (!row) return;
    const at = [...list.children].indexOf(row);
    // A second tap opens the row, as Enter does
    const again = at === b.cursor;
    b.cursor = at;
    b.message = '';
    if (again) press('Enter');
    else draw();
    focus();
});
document.querySelector('.keys').addEventListener('click', (event) => {
    const key = event.target.closest('button')?.dataset.key;
    if (!key) return;
    if (!press(key) && key === 'q') return toShell();
    if (event.detail && !b.prompt && !b.searching) focus();
});

const [log, prompt, tries] = ['.log', '.prompt', '.try'].map((at) => document.querySelector(at));
const input = prompt.querySelector('input');
const room = log.closest('.scroll');
const past = [];
let at = 0;

/** How many letters fit beside each other: the program fits its tables to it. */
function columns() {
    const ruler = el('span', '', '0'.repeat(50));
    log.append(ruler);
    const width = ruler.getBoundingClientRect().width / 50;
    ruler.remove();
    return Math.floor(log.clientWidth / width);
}
const typed = (line) => `<span class="dim">~ $</span> <span class="bold">${esc(line)}</span>\n`;
function print(html) {
    log.insertAdjacentHTML('beforeend', html);
    room.scrollTop = room.scrollHeight;
}
function toShell() {
    document.querySelector('#shell').scrollIntoView();
    input.focus({ preventScroll: true });
}

function enter(line) {
    const command = line.trim().replace(/\s+/g, ' ');
    if (command && command !== past.at(-1)) past.push(command);
    at = past.length;
    if (command === 'clear') return log.replaceChildren();
    print(typed(line));
    if (/^(t|tracker)$/.test(command)) {
        term.scrollIntoView();
        return list.focus({ preventScroll: true });
    }
    if (/^man( t| tracker)?$/.test(command)) return void (location.hash = 'man');
    const answer = shell.run(line, columns());
    if (answer) print(`${answer}\n`);
    draw();
}

/** Tab, as in bash: the rest of the word, or the words that fit. */
function complete() {
    const words = shell.complete(input.value);
    if (!words.length) return false;
    const start = input.value.slice(0, input.value.search(/\S*$/));
    let same = words[0];
    while (!words.every((word) => word.startsWith(same))) same = same.slice(0, -1);
    if (words.length > 1 && input.value === start + same) print(`${typed(input.value)}${esc(words.join('  '))}\n`);
    input.value = start + same + (words.length === 1 ? ' ' : '');
    return true;
}

prompt.addEventListener('submit', (event) => {
    event.preventDefault();
    const line = input.value;
    input.value = '';
    enter(line);
});
input.addEventListener('keydown', (event) => {
    const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    if (step) {
        at = Math.max(0, Math.min(past.length, at + step));
        input.value = past[at] ?? '';
    } else if (event.key !== 'Tab' || event.shiftKey || !input.value || !complete()) return;
    event.preventDefault();
});
tries.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (button) enter(button.textContent);
});
// A click in the pane is for the prompt, but not on a touch screen: it would open the keyboard
if (matchMedia('(hover: hover)').matches)
    room.addEventListener('click', (event) => {
        if (!event.target.closest('a, button') && getSelection().isCollapsed) input.focus({ preventScroll: true });
    });
// What is typed on the first screen goes to the prompt
document.addEventListener('keydown', (event) => {
    if (event.target !== document.body || event.ctrlKey || event.metaKey || event.altKey) return;
    if (/^[a-z]$/i.test(event.key) && room.getBoundingClientRect().bottom > innerHeight / 2)
        input.focus({ preventScroll: true });
});

// The first answers again, in the width of this pane. Then the agent works on the list
await document.fonts.ready;
const [first] = log.innerHTML.split(typed('t ls'));
log.innerHTML = `${first}${typed('t ls')}${shell.run('t ls', columns())}\n`;
for (const line of AGENT) shell.run(line);
prompt.hidden = tries.hidden = false;
draw();

const windows = [...document.querySelectorAll('.bar a[href^="#"]')];
const seen = new IntersectionObserver(
    (entries) => {
        for (const { isIntersecting, target } of entries)
            if (isIntersecting)
                for (const link of windows) link.ariaCurrent = String(link.getAttribute('href') === `#${target.id}`);
    },
    { rootMargin: '-40% 0px -59%' }
);
for (const link of windows) seen.observe(document.querySelector(link.getAttribute('href')));

for (const button of document.querySelectorAll('[data-copy]'))
    button.addEventListener('click', async () => {
        const { copy } = button.dataset;
        await navigator.clipboard.writeText(copy.startsWith('#') ? document.querySelector(copy).textContent : copy);
        button.textContent = 'copied';
        setTimeout(() => (button.textContent = 'copy'), 1500);
    });
