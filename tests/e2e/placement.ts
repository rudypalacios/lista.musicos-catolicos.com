/**
 * Browser test of where a chord lands when it is put on a syllable of the editor's preview (mc-chordpro, docs/chordpro-contract.md, I1 and I2),
 * and of the text coming back whole after it is saved: a chord at the start and at the end of a line, on a word with accents and
 * "ñ", two on one line, on a line that has chords already; taking one out; and the text saved, reloaded and read again byte for
 * byte (blank lines, directives, a chord with a bass, lines of every kind).
 *
 *     npm run build && node tests/e2e/placement.ts
 */
import assert from 'node:assert/strict';
import { chromium, reporter, signIn, startServer } from './lib.ts';
import type { Locator, Page } from 'playwright';

const server = await startServer(18424);
const { pass, count } = reporter();
const browser = await chromium.launch();
const problems: string[] = [];

const text = (page: Page): Promise<string> => page.locator('#body').inputValue();
/** The place whose words are exactly this syllable */
const syllable = (page: Page, word: string): Locator =>
    page.locator('.song-sheet--edit .seg[data-place]').filter({ has: page.locator('.lyr', { hasText: new RegExp(`^\\s*${word}\\s*$`) }) }).first();
const chip = (page: Page, act: string, value: string): Locator => page.locator(`.chord-chip[data-act="${act}"][data-v="${value}"]`);

/** A touch of a syllable followed by a note: the chord is written at once */
async function put(page: Page, word: string, note: string): Promise<void> {
    await syllable(page, word).click();
    await chip(page, 'root', note).click();
    await page.waitForTimeout(150);
}

try {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' })).newPage();
    page.on('pageerror', (error) => problems.push(error.message));
    await signIn(page, server.base);
    await page.goto(`${server.base}/cantos/nuevo`);
    await page.getByLabel('Título').fill('Colocación');

    await page.locator('#body').fill('Quédate conmigo, Señor,\nque ya cae la tarde.');
    await page.getByRole('tab', { name: 'Ver' }).click().catch(() => undefined);
    await syllable(page, 'Qué').waitFor();

    // the first syllable of the first line, and the last of the second
    await put(page, 'Qué', 'C');
    assert.equal(await text(page), '[C]Quédate conmigo, Señor,\nque ya cae la tarde.');
    await put(page, 'tar', 'G');
    assert.equal((await text(page)).split('\n')[1], 'que ya cae la [G]tarde.', 'the last word of the song');
    pass('a chord goes before the syllable touched, at the start of a line and on its last word');

    // a word with an accent and an ñ: the place is the syllable, not a byte
    await page.locator('#body').fill('Mañana será día de alegría');
    await syllable(page, 'ña').waitFor();
    await put(page, 'ña', 'A');
    assert.equal(await text(page), 'Ma[A]ñana será día de alegría', 'placed inside the word');
    pass('a syllable with ñ or an accent is a place like any other and the chord lands at its start');

    // two on one line, and one taken out
    await page.locator('#body').fill('Hoy canto con alegría');
    await syllable(page, 'Hoy').waitFor();
    await put(page, 'Hoy', 'D');
    await put(page, 'con', 'E');
    assert.equal(await text(page), '[D]Hoy canto [E]con alegría');
    await syllable(page, 'con').click();
    await chip(page, 'root', 'E').click();
    await page.waitForTimeout(150);
    assert.equal(await text(page), '[D]Hoy canto con alegría');
    pass('two chords on one line, and a marked note touched again takes only that chord out');

    // the text comes back as it was written
    const BODY = ['{key: C}', '{tempo: 72}', '', '{ci: Intro}', '[C] [G/B] [Am7]', '', '{c: Verso 1}', '[C]Caminamos con a[G/B]legría {ci: bis}', 'Sin acordes', '', '{c: Coro}', '[(F)]Aleluya, [bis] aleluya', '', '', '{c: Fin}', '[Am]Amén'].join('\n');
    await page.locator('#body').fill(BODY);
    await page.getByLabel('Título').fill('Ida y vuelta');
    await page.getByRole('button', { name: 'Guardar', exact: true }).click();
    await page.waitForURL((address) => /\/cantos\/[0-9a-f-]{36}$/.test(address.pathname));
    const url = page.url();
    await page.reload();
    await page.goto(`${url}/editar`);
    await page.locator('#body').waitFor();
    assert.equal(await text(page), BODY, 'the text the editor holds after a reload is the text that was written, blank lines included');
    pass('the text saved and opened again in the editor is the same, byte for byte');

    assert.deepEqual(problems, [], 'no uncaught errors');
    pass('no uncaught errors');
} finally {
    await browser.close();
    server.stop();
}
console.log(`\n${count()} checks passed`);
