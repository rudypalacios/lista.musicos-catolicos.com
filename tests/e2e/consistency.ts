/**
 * Browser test of the one thing the contract (mc-chordpro, docs/chordpro-contract.md) promises: the same song reads the same wherever it is
 * drawn. One song with every feature (an intro of chords, a note at the end of a line, a plain line, a chord in parentheses, a
 * chord with a bass, a chorus, a bridge, a stanza with a label of its own ("Solista"), chords the app spells another way) is drawn by the
 * editor's preview, the song page (on a phone, a tablet and a wide screen), singing, the page of a shared link and the paper, and
 * what a person gets from each (sections, words, which chord is over which character, verse numbers) must be the same, and the
 * expected one, written here by hand from the rules.
 *
 *     npm run build && node tests/e2e/consistency.ts
 */
import assert from 'node:assert/strict';
import { chromium, openSongMenu, reporter, signIn, startServer, synced } from './lib.ts';
import { emulateMedia, probe, type ProbeLine, type ProbeSection } from './sheet-probe.ts';
import type { Page } from 'playwright';

const BODY = [
    '{key: Db}',
    '{tempo: 72}',
    '',
    '{ci: Intro}',
    '[Db] [Gb] [Ab]',
    '',
    '{c: Verso 1}',
    '[Db]Caminamos con a[Ab]legría, [Bbm]Señor {ci: bis}',
    'Sin acordes en esta línea',
    '',
    '{c: Coro}',
    '[Gb]Aleluya, [(Ab)]aleluya',
    '{ci: x2}',
    '',
    '{c: Puente}',
    '[Db/F]Un puente [Eb]hacia el [E#]cielo',
    '',
    '{c: Verso 2}',
    '[Fb]La última [B#]estrofa',
    '',
    '{c: Solista}',
    '[Cb]Amén',
].join('\n');

const SONG = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const LIST = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const payload = {
    songs: [{ id: SONG, title: 'Canto de prueba', author: 'Ana Pérez', body: BODY, updatedAt: 1_700_000_000_000, deleted: false }],
    setlists: [{
        id: LIST, title: 'Misa de prueba', eventDate: null, notes: '',
        items: [{ id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1', part: 'entrada', songId: SONG, transpose: 0, note: '' }],
        parts: [{ id: 'entrada', name: 'Canto de entrada' }],
        updatedAt: 1_700_000_002_000, deleted: false,
    }],
};

/** A line: the words, and each chord with the words that come before it (its place is where they end) */
function sung(text: string, ...chords: [string, string][]): ProbeLine {
    return { type: 'sung', text, chords: chords.map(([before, chord]) => [before.length, chord]), note: null, wordsRowShown: null };
}

/**
 * What every place must show, in Latin notation. The spelling is the contract's O3: Db is Do#, Ab is Sol#, Gb is Fa#, Eb is Re#,
 * Fb is Mi, E# is Fa, B# is Do, Cb is Si; Bbm stays Sibm. The intro is a stanza of only chords and a note: no number, and no
 * row of words under its chords (O9). A label that only says "a verse" ("Verso 1", "Estrofa 2": its first word, see `isVerseLabel`) is replaced by the number; one that says
 * something else ("Solista", "Todos") is kept and the stanza is numbered all the same.
 */
const EXPECTED: ProbeSection[] = [
    {
        kind: 'verse', label: null, number: null,
        lines: [
            { type: 'note', text: 'Intro', chords: [], note: null, wordsRowShown: null },
            { type: 'chords', text: '', chords: [[0, 'Do#'], [1, 'Fa#'], [2, 'Sol#']], note: null, wordsRowShown: false },
        ],
    },
    {
        kind: 'verse', label: null, number: 1,
        lines: [
            { ...sung('Caminamos con alegría, Señor', ['', 'Do#'], ['Caminamos con a', 'Sol#'], ['Caminamos con alegría, ', 'Sibm']), note: 'bis' },
            { type: 'plain', text: 'Sin acordes en esta línea', chords: [], note: null, wordsRowShown: null },
        ],
    },
    {
        kind: 'chorus', label: 'Coro', number: null,
        lines: [
            sung('Aleluya, aleluya', ['', 'Fa#'], ['Aleluya, ', '(Sol#)']),
            { type: 'note', text: 'x2', chords: [], note: null, wordsRowShown: null },
        ],
    },
    {
        kind: 'other', label: 'Puente', number: null,
        lines: [sung('Un puente hacia el cielo', ['', 'Do#/Fa'], ['Un puente ', 'Re#'], ['Un puente hacia el ', 'Fa'])],
    },
    { kind: 'verse', label: null, number: 2, lines: [sung('La última estrofa', ['', 'Mi'], ['La última ', 'Do'])] },
    { kind: 'verse', label: 'Solista', number: 3, lines: [sung('Amén', ['', 'Si'])] },
];

const server = await startServer(18420);
const { pass, count } = reporter();
const browser = await chromium.launch();
const problems: string[] = [];

/** What `probe` reads in a page, or the reason it could not */
async function read(page: Page, selector: string): Promise<ProbeSection[]> {
    const found = await page.evaluate(probe, selector);
    assert.ok(found, `${selector} is on the page`);

    return found;
}

try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
    // window.print() opens a dialog: the paper is read from the page that holds it
    await context.addInitScript(() => {
        window.print = () => undefined;
    });
    const page = await context.newPage();
    page.on('pageerror', (error) => problems.push(error.message));
    await signIn(page, server.base);
    await page.evaluate(async (data) => {
        await fetch('/api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
    }, payload);
    await page.reload();
    await synced(page);

    // ----- the song page: on a phone, a tablet and a wide screen -----
    for (const [name, width, height] of [['phone', 390, 844], ['tablet', 820, 1180], ['wide screen', 1280, 900]] as const) {
        await page.setViewportSize({ width, height });
        await page.goto(`${server.base}/cantos/${SONG}`);
        await page.locator('#song-sheet .ch').first().waitFor();
        assert.deepEqual(await read(page, '#song-sheet'), EXPECTED, `the song page on a ${name}`);
    }
    pass('the song page reads as the rules say on a phone, a tablet and a wide screen: spelling, numbers, labels, notes, the intro');

    // ----- the editor's preview -----
    await page.goto(`${server.base}/cantos/${SONG}`);
    await page.locator('#song-sheet .ch').first().waitFor();
    await openSongMenu(page);
    await page.getByRole('button', { name: 'Editar letra y acordes' }).click();
    await page.locator('.song-sheet--edit .song-section').first().waitFor({ state: 'attached' });
    assert.deepEqual(await read(page, '.song-sheet--edit'), EXPECTED);
    pass('the preview of the editor, though it cuts every line at its syllables, reads exactly as the song page does');

    // ----- singing -----
    await page.goto(`${server.base}/listados/${LIST}`);
    await page.getByRole('link', { name: 'Cantar' }).first().click();
    await page.locator('.song-sheet .ch').first().waitFor();
    assert.deepEqual(await read(page, '.song-sheet'), EXPECTED);
    pass('singing reads as the song page does');

    // ----- the paper: with chords, and lyrics only -----
    await page.goto(`${server.base}/cantos/${SONG}`);
    await page.locator('#song-sheet .ch').first().waitFor();
    await openSongMenu(page);
    await page.getByRole('button', { name: 'Imprimir con acordes' }).click();
    await page.locator('#print-root .song-sheet .ch').first().waitFor({ state: 'attached' });
    await emulateMedia(page, 'print');
    assert.deepEqual(await read(page, '#print-root .song-sheet'), EXPECTED);
    await emulateMedia(page, null);
    pass('the paper with chords reads as the song page does: same numbers, same labels, no row of words under the intro');

    await openSongMenu(page);
    await page.getByRole('button', { name: 'Imprimir solo la letra' }).click();
    await page.locator('#print-root .song-sheet .lyr').first().waitFor({ state: 'attached' });
    await emulateMedia(page, 'print');
    const lyricsOnly = await read(page, '#print-root .song-sheet');
    const shownChords = await page.evaluate(() => Array.from(document.querySelectorAll('#print-root .song-sheet .ch')).filter((chord) => getComputedStyle(chord).display !== 'none' && (chord.textContent ?? '') !== '').length);
    await emulateMedia(page, null);
    assert.equal(shownChords, 0, 'no chord is on the lyrics-only sheet');
    assert.deepEqual(lyricsOnly.map((section) => section.number), EXPECTED.map((section) => section.number), 'the stanzas are numbered the same');
    assert.deepEqual(lyricsOnly.map((section) => section.label), EXPECTED.map((section) => section.label));
    pass('the lyrics-only sheet has no chord and numbers the stanzas as the others do');

    // ----- the page of a shared link -----
    await page.goto(`${server.base}/cantos/${SONG}`);
    await page.locator('#song-sheet .ch').first().waitFor();
    await openSongMenu(page);
    await page.getByRole('button', { name: 'Compartir canto' }).click();
    await page.getByRole('button', { name: 'Crear enlace' }).click();
    await page.locator('.share__url').waitFor();
    const url = (await page.locator('.share__url').textContent()) ?? '';
    const visitor = await (await browser.newContext({ viewport: { width: 820, height: 1180 } })).newPage();
    visitor.on('pageerror', (error) => problems.push(error.message));
    await visitor.goto(url);
    await visitor.locator('.song-sheet .ch').first().waitFor();
    assert.deepEqual(await read(visitor, '.song-sheet'), EXPECTED);
    pass('the page a visitor opens from a shared link reads as the song page does');

    assert.deepEqual(problems, [], 'no uncaught errors');
    pass('no uncaught errors in any of the pages');
} finally {
    await browser.close();
    server.stop();
}
console.log(`\n${count()} checks passed`);
