/**
 * Browser test of what is written in a song staying text wherever it is drawn: lyrics, a bracket that is not a chord, a section
 * label, an indication, the title and the author with tags, entities, quotes and an `onerror` in them. Nothing may become an
 * element or run, and every character must be seen as it was written ("&amp;" is shown as "&amp;", not as "&"). The places are the
 * editor's preview, the song page, singing, the page of a shared link and the paper.
 *
 *     npm run build && node tests/e2e/escaping.ts
 */
import assert from 'node:assert/strict';
import { chromium, openSongMenu, reporter, signIn, startServer, synced } from './lib.ts';
import { dialogType } from './sheet-probe.ts';
import type { Page } from 'playwright';

const TITLE = '<b>T</b> & "título"';
const AUTHOR = '<img src=x onerror=window.__pwned=4>';
const BODY = [
    '[C]<b>negrita</b> & "comillas" \'simples\' <img src=x onerror="window.__pwned=1">',
    '[<img src=x onerror=window.__pwned=2>]Texto con un corchete raro',
    '',
    '{c: <i>Sección</i> & más}',
    '[Am]fin <u>x</u> </div></div><script>window.__pwned=3</script>',
    '{ci: <b>nota</b> &amp; más}',
].join('\n');

/** What must be read, character by character, on the sheet */
const LITERAL = [
    '<b>negrita</b> & "comillas" \'simples\' <img src=x onerror="window.__pwned=1">',
    '<img src=x onerror=window.__pwned=2>',
    '<i>Sección</i> & más',
    'fin <u>x</u> </div></div><script>window.__pwned=3</script>',
    '<b>nota</b> &amp; más',
];

const SONG = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const LIST = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const payload = {
    songs: [{ id: SONG, title: TITLE, author: AUTHOR, body: BODY, updatedAt: 1_700_000_000_000, deleted: false }],
    setlists: [{
        id: LIST, title: 'Misa de prueba', eventDate: null, notes: '',
        items: [{ id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1', part: 'entrada', songId: SONG, transpose: 0, note: '' }],
        parts: [{ id: 'entrada', name: 'Canto de entrada' }],
        updatedAt: 1_700_000_002_000, deleted: false,
    }],
};

const server = await startServer(18422);
const { pass, count } = reporter();
const browser = await chromium.launch();
const problems: string[] = [];
const dialogs: string[] = [];

/**
 * Looks at the page for what an injection would leave: an element the text made (a `b`, `i`, `u`, `img` or `script` that holds what
 * was written in the tags), and a script that ran (`window.__pwned`). Returns the text of the sheet to read it character by character.
 */
async function look(page: Page, sheet: string): Promise<string> {
    await page.waitForTimeout(400); // an `onerror` runs when the broken image fails, a moment after it is drawn
    const found = await page.evaluate((selector) => {
        const made = Array.from(document.querySelectorAll('b, i, u, img, script')).filter((element) => {
            const text = element.textContent ?? '';
            return ['negrita', 'Sección', 'x', 'nota', 'T'].includes(text) || element.getAttribute('src') === 'x' || text.includes('__pwned');
        }).map((element) => element.outerHTML.slice(0, 80));
        const root = document.querySelector(selector);

        return { made, ran: (window as unknown as { __pwned?: unknown }).__pwned ?? null, text: root?.textContent ?? null };
    }, sheet);
    assert.deepEqual(found.made, [], `nothing the song says became an element (${sheet})`);
    assert.equal(found.ran, null, `nothing the song says ran (${sheet})`);
    assert.ok(found.text !== null, `${sheet} is on the page`);

    return found.text ?? '';
}

function literal(text: string, where: string): void {
    for (const piece of LITERAL) {
        assert.ok(text.replace(/\s+/g, ' ').includes(piece.replace(/\s+/g, ' ')), `${where} shows ${JSON.stringify(piece)} as written`);
    }
}

try {
    const context = await browser.newContext({ viewport: { width: 1100, height: 900 }, serviceWorkers: 'block' });
    await context.addInitScript(() => {
        window.print = () => undefined;
    });
    const page = await context.newPage();
    page.on('pageerror', (error) => problems.push(error.message));
    page.on('dialog', (dialog) => {
        // Leaving the editor with unsaved text asks the browser's own question: it is answered, and is not what is looked for
        if (dialogType(dialog) === 'beforeunload') {
            void dialog.accept();
            return;
        }
        dialogs.push(dialog.message());
        void dialog.dismiss();
    });
    await signIn(page, server.base);
    await page.evaluate(async (data) => {
        await fetch('/api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
    }, payload);
    await page.reload();
    await synced(page);

    // ----- the song page -----
    await page.goto(`${server.base}/cantos/${SONG}`);
    await page.locator('#song-sheet .ch').first().waitFor();
    literal(await look(page, '#song-sheet'), 'the song page');
    assert.ok((await page.locator('h1, h2').first().textContent())?.includes(TITLE) ?? false, 'the title is shown as written');
    pass('the song page shows lyrics, a bracket that is not a chord, a label and an indication as written, and makes no element from them');

    // ----- the editor's preview, while a person types it -----
    await openSongMenu(page);
    await page.getByRole('button', { name: 'Editar letra y acordes' }).click();
    await page.locator('.song-sheet--edit .song-section').first().waitFor({ state: 'attached' });
    literal(await look(page, '.song-sheet--edit'), 'the preview');
    await page.getByLabel('Letra con acordes').fill(BODY + '\n[G]otra línea <b>más</b>');
    await page.locator('.song-sheet--edit').getByText('otra línea').first().waitFor({ state: 'attached' });
    literal(await look(page, '.song-sheet--edit'), 'the preview after typing');
    assert.equal(await page.getByLabel('Letra con acordes').inputValue(), BODY + '\n[G]otra línea <b>más</b>', 'what is typed is kept as typed');
    pass('the preview shows it as written, also while it is typed, and the text is not changed');

    // ----- singing -----
    await page.goto(`${server.base}/listados/${LIST}`);
    await page.getByRole('link', { name: 'Cantar' }).first().click();
    await page.locator('.song-sheet .ch').first().waitFor();
    literal(await look(page, '.song-sheet'), 'singing');
    pass('singing shows it as written');

    // ----- the paper -----
    await page.goto(`${server.base}/cantos/${SONG}`);
    await page.locator('#song-sheet .ch').first().waitFor();
    await openSongMenu(page);
    await page.getByRole('button', { name: 'Imprimir con acordes' }).click();
    await page.locator('#print-root .song-sheet .ch').first().waitFor({ state: 'attached' });
    literal(await look(page, '#print-root .song-sheet'), 'the paper');
    const printed = await page.locator('#print-root').textContent();
    assert.ok(printed?.includes(TITLE) ?? false, 'the title is printed as written');
    pass('the paper shows it as written, the title too');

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
    visitor.on('dialog', (dialog) => {
        dialogs.push(dialog.message());
        void dialog.dismiss();
    });
    await visitor.goto(url);
    await visitor.locator('.song-sheet .ch').first().waitFor();
    literal(await look(visitor, '.song-sheet'), 'the shared page');
    assert.equal(await visitor.locator('.perform__song-name').textContent(), TITLE, 'the title of the link is shown as written');
    const preview = await (await fetch(url)).text();
    assert.ok(!preview.includes('<b>T</b>') && !preview.includes('onerror=window'), 'the preview a chat app reads has no tag in it');
    pass('the page of a shared link shows it as written, and the preview a chat app reads is escaped');

    assert.deepEqual(dialogs, [], 'no alert, confirm or prompt opened');
    assert.deepEqual(problems, [], 'no uncaught errors');
    pass('no script ran and no error was thrown in any page');
} finally {
    await browser.close();
    server.stop();
}
console.log(`\n${count()} checks passed`);
