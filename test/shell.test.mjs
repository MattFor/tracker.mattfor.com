// node --test test/shell.test.mjs   Compares the command line of the page with the answers of the real program in answers.json.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { Shell } from '../site/shell.js';

const answers = JSON.parse(readFileSync(join(import.meta.dirname, 'answers.json'), 'utf8'));

/** One spelling for the signs of HTML. Dates and commit names differ from run to run. */
const plain = (html) =>
    html
        .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(code))
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&amp;/g, '&')
        .replace(/\d{4}-\d\d-\d\d \d\d:\d\d:\d\d/g, 'DATE')
        .replace(/(Last commit +<\/span>)[0-9a-f]{7}/g, '$1COMMIT');

test('the shell of the page answers like the program', () => {
    const shell = new Shell();
    for (const { command, columns, out, code } of answers) {
        assert.equal(plain(shell.run(command, columns)), plain(out), command);
        assert.equal(shell.code, code, `exit code of ${command}`);
    }
});
