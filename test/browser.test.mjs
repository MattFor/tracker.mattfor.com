// node --test test/browser.test.mjs   Checks the browser of the page: its keys, and its copy in index.html.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { Browser, counts, head, pane, tree } from '../site/browser.js';
import { AGENT, started } from '../site/shell.js';

const page = readFileSync(join(import.meta.dirname, '../site/index.html'), 'utf8');

/** Presses keys; a word in angle brackets answers the prompt that the key before it opened. */
function press(b, keys) {
    for (const key of keys.match(/<[^>]*>|\S+/g) ?? []) {
        if (!key.startsWith('<')) b.press(key);
        else {
            const { then } = b.prompt;
            b.prompt = null;
            then(key.slice(1, -1));
        }
    }
}
const names = (b) => b.rows().map((row) => row.key);

test('the page has the first screen without a script', () => {
    const { b } = started();
    for (const [name, text] of Object.entries({ head: head(b), tree: tree(b), pane: pane(b) }))
        assert.ok(page.includes(`<!-- ${name} -->${text}<!-- /${name} -->`), `run python3 share/build.py: ${name}`);
});

test('each command of the page has an answer, and an error only where the page shows one', () => {
    const answers = [...page.matchAll(/(data-error\s+)?data-run="([^"]*)"[^>]*>(.*?)<\/pre>/gs)];
    assert.equal(answers.length, page.split('data-run=').length - 1);
    for (const [, error, command, answer] of answers) {
        assert.ok(answer.length > 40, command);
        assert.equal(/\[(ERROR|WARNING)\]|Traceback/.test(answer), Boolean(error), command);
    }
});

test('the agent of the page and the agent of the shell do the same', () => {
    assert.ok(page.includes(`data-run="${AGENT.join('&#10;')}"`));
});

test('the tree folds, and the cursor goes to the folder', () => {
    const b = new Browser();
    assert.equal(names(b).length, 14);
    press(b, 'End ArrowLeft');
    assert.equal(b.row().key, 'web');
    press(b, 'ArrowLeft');
    assert.equal(names(b).length, 12);
    press(b, 'c');
    assert.deepEqual(names(b), ['~/projects', 'cpp', 'go', 'python', 'rust', 'web']);
});

test('a status is set, undone, and undone again', () => {
    const b = new Browser();
    press(b, 'p <review>');
    assert.equal(b.message, 'status of pixel-editor set');
    assert.deepEqual(counts(b.projects)[0], ['review', 2]);
    press(b, 'u');
    assert.equal(b.projects[1].status, 'active');
    press(b, 'u');
    assert.equal(b.projects[1].status, 'review');
});

test('a new todo on a project is about it, and what is typed stays text', () => {
    const b = new Browser();
    press(b, 'n');
    b.prompt.then('<img src=x onerror=alert(1)>');
    b.prompt = null;
    assert.equal(b.about(b.todos[4])[0].name, 'pixel-editor');
    press(b, 'Tab End');
    assert.doesNotMatch(tree(b) + pane(b), /<img/);
});

test('a search looks at names, paths and notes', () => {
    const b = new Browser();
    b.query = 'passant';
    assert.deepEqual(names(b), ['~/projects', 'rust', 'chess-engine']);
    b.query = 'nothing like it';
    assert.match(tree(b), /nothing matches/);
    press(b, 'ArrowDown p Enter Escape');
    assert.equal(names(b).length, 14);
});
