/**
 * Browser test of how a key is moved and how the black keys are written (mc-chordpro, docs/chordpro-contract.md, O3 to O5): on the song page, by
 * the address (`?t=`, up, down and round the octave) and in both notations, and in the editor, where − / + write the new chords into
 * the text. One song with a flat root, a bass, a seventh, a minor, a chord in parentheses and a chord the app spells another way;
 * what every shift must show is written here by hand, not worked out by the code under test.
 *
 *     npm run build && node tests/e2e/transposition.ts
 */
import assert from 'node:assert/strict';
import { chromium, openSongMenu, reporter, signIn, startServer, synced } from './lib.ts';
import type { Page } from 'playwright';

const BODY = '{key: Db}\n[Db]Una [Gb/Bb]línea [Ab7]con [Bbm]acordes\n[(Eb)]Entre paréntesis [F#m7]aquí [C]y [Cb]allá';
const SONG = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

/** What each shift shows, in English notation, written by hand: the black keys are C# D# F# G# Bb, and nothing else is spelled with a flat */
const ENGLISH: Readonly<Record<number, string[]>> = {
    0: ['C#', 'F#/Bb', 'G#7', 'Bbm', '(D#)', 'F#m7', 'C', 'B'],
    2: ['D#', 'G#/C', 'Bb7', 'Cm', '(F)', 'G#m7', 'D', 'C#'],
    1: ['D', 'G/B', 'A7', 'Bm', '(E)', 'Gm7', 'C#', 'C'],
    '-1': ['C', 'F/A', 'G7', 'Am', '(D)', 'Fm7', 'B', 'Bb'],
    11: ['C', 'F/A', 'G7', 'Am', '(D)', 'Fm7', 'B', 'Bb'],
    '-11': ['D', 'G/B', 'A7', 'Bm', '(E)', 'Gm7', 'C#', 'C'],
    12: ['C#', 'F#/Bb', 'G#7', 'Bbm', '(D#)', 'F#m7', 'C', 'B'],
};

const LATIN_NAME: Readonly<Record<string, string>> = { C: 'Do', D: 'Re', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' };
/** The same chords in Latin: only the note names change, at the root and at the bass */
const latin = (name: string): string => name.replace(/(^|[/(])([A-G])/g, (_all, lead: string, note: string) => lead + (LATIN_NAME[note] ?? note));

const server = await startServer(18421);
const { pass, count } = reporter();
const browser = await chromium.launch();
const problems: string[] = [];

async function chordNames(page: Page): Promise<string[]> {
    await page.locator('#song-sheet .ch').first().waitFor();

    return page.locator('#song-sheet .ch').allTextContents();
}

try {
    const page = await (await browser.newContext({ viewport: { width: 1100, height: 900 }, serviceWorkers: 'block' })).newPage();
    page.on('pageerror', (error) => problems.push(error.message));
    await signIn(page, server.base);
    await page.evaluate(async (data) => {
        await fetch('/api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
    }, { songs: [{ id: SONG, title: 'Canto de prueba', author: '', body: BODY, updatedAt: 1_700_000_000_000, deleted: false }] });
    await page.reload();
    await synced(page);

    // ----- the song page, in Latin (the default): the black keys are written as the rules say, at every shift -----
    for (const shift of [0, 2, 1, -1, 11, -11, 12]) {
        await page.goto(`${server.base}/cantos/${SONG}${shift === 0 ? '' : `?t=${shift}`}`);
        const expected = (ENGLISH[shift] ?? []).map(latin);
        assert.deepEqual(await chordNames(page), expected, `shift ${shift}, in Latin`);
    }
    pass('on the song page every shift (0, +1, +2, -1, +11, -11, +12) shows the chords written by the rules, in Latin: Db is Do#, Eb is Re#, the bass moves too');

    // ----- the same in English, which is remembered -----
    await page.goto(`${server.base}/cantos/${SONG}`);
    await chordNames(page);
    await openSongMenu(page);
    await page.getByRole('button', { name: 'Cambiar la notación de Do a C' }).click();
    for (const shift of [0, 2, -1, 12]) {
        await page.goto(`${server.base}/cantos/${SONG}${shift === 0 ? '' : `?t=${shift}`}`);
        assert.deepEqual(await chordNames(page), ENGLISH[shift], `shift ${shift}, in English`);
    }
    pass('in English notation the same shifts show the same chords, with the same spelling');

    // ----- the key in the address, and the buttons that move it -----
    await page.goto(`${server.base}/cantos/${SONG}`);
    await chordNames(page);
    await page.getByRole('button', { name: 'Subir un semitono' }).click();
    await page.getByRole('button', { name: 'Subir un semitono' }).click();
    assert.deepEqual(await chordNames(page), ENGLISH[2]);
    assert.match(page.url(), /\?t=2$/);
    await page.getByRole('button', { name: 'Bajar un semitono' }).click();
    await page.getByRole('button', { name: 'Bajar un semitono' }).click();
    await page.getByRole('button', { name: 'Bajar un semitono' }).click();
    assert.deepEqual(await chordNames(page), ENGLISH['-1']);
    pass('the buttons move the chords the same way the address does, down through the original key included');
    await openSongMenu(page);
    await page.getByRole('button', { name: 'Cambiar la notación de C a Do' }).click();

    // ----- the editor: − / + write the moved chords, the spelling and the {key} into the text -----
    await page.goto(`${server.base}/cantos`);
    await page.getByRole('link', { name: 'Nuevo canto' }).click();
    await page.getByLabel('Título').fill('Editor');
    const body = page.getByLabel('Letra con acordes');
    const written = (): Promise<string> => body.inputValue();
    await body.fill(BODY);
    assert.deepEqual(await page.locator('.preview .ch:not([data-chord=""])').allTextContents(), ENGLISH[0]?.map(latin), 'the preview shows the same spelling');
    assert.equal(await page.locator('.lyrics-toolbar .lyrics-toolbar__key').innerText(), 'Do#', 'the key of {key: Db}, as spelled');
    pass('the preview of the editor spells the black keys as the song page does, and the key control says the key');

    await page.getByRole('button', { name: 'Subir el tono un semitono' }).click();
    await page.getByRole('button', { name: 'Subir el tono un semitono' }).click();
    assert.equal(await written(), '{key: D#}\n[D#]Una [G#/C]línea [Bb7]con [Cm]acordes\n[(F)]Entre paréntesis [G#m7]aquí [D]y [C#]allá');
    assert.deepEqual(await page.locator('.preview .ch:not([data-chord=""])').allTextContents(), ENGLISH[2]?.map(latin));
    assert.equal(await page.locator('.lyrics-toolbar .lyrics-toolbar__key').innerText(), 'Re#');
    pass('+2 in the editor writes the moved chords (bass, seventh, minor, parentheses) and the {key} into the text, and the preview follows');

    await page.getByRole('button', { name: 'Bajar el tono un semitono' }).click();
    await page.getByRole('button', { name: 'Bajar el tono un semitono' }).click();
    assert.equal(await written(), '{key: C#}\n[C#]Una [F#/Bb]línea [G#7]con [Bbm]acordes\n[(D#)]Entre paréntesis [F#m7]aquí [C]y [B]allá');
    pass('going back writes the original key, with the flats spelled as sharps (what is moved is written in the preferred spelling)');

    // chords written in Latin move too, and the key is written in English
    await body.fill('{key: Sol}\n[Sol]Hola [Re/Fa#]mundo');
    await page.getByRole('button', { name: 'Subir el tono un semitono' }).click();
    assert.equal(await written(), '{key: G#}\n[G#]Hola [D#/G]mundo');
    pass('chords written in Latin are moved too, and written back in English');

    // a bracket that is not a chord is left alone
    await body.fill('{c: Coro}\n[C]Aleluya [bis] [x2]\nSin acordes');
    await page.getByRole('button', { name: 'Subir el tono un semitono' }).click();
    assert.equal(await written(), '{c: Coro}\n[C#]Aleluya [bis] [x2]\nSin acordes');
    pass('a bracket that is not a chord ([bis], [x2]) and the words around it are left byte for byte');

    // a text with no chord has nothing to move: the control says so and nothing is written
    await body.fill('{c: Coro}\n[bis]Aleluya [x2]\nSin acordes');
    assert.equal(await page.getByRole('button', { name: 'Subir el tono un semitono' }).isDisabled(), true);
    assert.equal(await page.getByRole('button', { name: 'Bajar el tono un semitono' }).isDisabled(), true);
    assert.equal(await written(), '{c: Coro}\n[bis]Aleluya [x2]\nSin acordes');
    pass('a text with no chord has no key to move: − and + are off and the text is untouched');

    assert.deepEqual(problems, [], 'no uncaught errors');
    pass('no uncaught errors');
} finally {
    await browser.close();
    server.stop();
}
console.log(`\n${count()} checks passed`);
