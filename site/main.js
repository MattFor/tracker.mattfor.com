import { Browser, head, pane, tree } from './browser.js';

const [term, top, list, side, foot] = ['.term', '.head', '.tree', '.pane', '.foot'].map((at) =>
    document.querySelector(at)
);
const hints = foot.innerHTML;
const b = new Browser();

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
    else if (!press(event.key)) return;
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
    press(key);
    if (event.detail && !b.prompt && !b.searching) focus();
});
draw();

for (const button of document.querySelectorAll('[data-copy]'))
    button.addEventListener('click', async () => {
        await navigator.clipboard.writeText(button.dataset.copy);
        button.textContent = 'Copied';
        setTimeout(() => (button.textContent = 'Copy'), 1500);
    });
