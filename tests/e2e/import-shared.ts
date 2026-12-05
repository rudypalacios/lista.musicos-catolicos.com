/**
 * Browser test of importing what a link shows: somebody trying the app with no account opens a shared list, touches "Importar" and
 * gets a list of their own with its songs (nothing is synced); then the owner, who already has the songs, imports the same link and
 * sees "Ya lo tienes". The link carrying no lyrics imports songs with no lyrics.
 *
 *     npm run build && node tests/e2e/import-shared.ts
 */
import assert from 'node:assert/strict';
import { chromium, openSection, reporter, signIn, startServer } from './lib.ts';

const TITLE = 'Misa de Pascua';
const SONG_ONE = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const SONG_TWO = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const LIST = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

const payload = {
    songs: [
        { id: SONG_ONE, title: 'Caminamos con alegría', author: 'Ana Pérez', body: '{key: C}\n[C]Caminamos con [G]alegría\n[Am]por el [F]camino', updatedAt: 1_700_000_000_000, deleted: false },
        { id: SONG_TWO, title: 'Pan de vida', author: '', body: '[G]Pan de [C]vida', updatedAt: 1_700_000_001_000, deleted: false },
    ],
    setlists: [{
        id: LIST, title: TITLE, eventDate: null, notes: 'nota privada',
        items: [
            { id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1', part: 'entrada', songId: SONG_ONE, transpose: 2, note: '' },
            { id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2', part: 'comunion', songId: SONG_TWO, transpose: 0, note: '' },
        ],
        parts: [{ id: 'entrada', name: 'Canto de entrada' }, { id: 'comunion', name: 'Canto de comunión' }],
        updatedAt: 1_700_000_002_000, deleted: false,
    }],
};

const server = await startServer(18130);
const { pass, count } = reporter();
const browser = await chromium.launch();

try {
    const owner = await (await browser.newContext({ viewport: { width: 820, height: 1180 }, serviceWorkers: 'block' })).newPage();
    const problems: string[] = [];
    owner.on('pageerror', (error) => problems.push(error.message));
    await signIn(owner, server.base);
    const share = async (withLyrics: boolean): Promise<string> => owner.evaluate(async (lyrics) => {
        const answer = await fetch(`/api/lists/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/share`, {
            method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ withLyrics: lyrics }),
        });

        return ((await answer.json()) as { code: string }).code;
    }, withLyrics);
    await owner.evaluate(async (data) => {
        await fetch('/api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
    }, payload);
    const code = await share(true);

    // ----- somebody with no account: the link, "Importar", the welcome, "Probar sin cuenta", the preview, the list -----
    const guest = await (await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })).newPage();
    const guestProblems: string[] = [];
    guest.on('pageerror', (error) => guestProblems.push(error.message));
    await guest.goto(`${server.base}/c/${code}`);
    await guest.getByRole('heading', { name: TITLE }).waitFor();
    await guest.getByRole('link', { name: 'Importar' }).click();
    await guest.getByRole('button', { name: 'Probar sin cuenta' }).click();
    await guest.getByRole('heading', { name: 'Importar a mis listados' }).waitFor();
    assert.equal(await guest.locator('.import-card').count(), 2);
    assert.equal(await guest.locator('.import-card input[type=checkbox]:checked').count(), 2, 'a guest has nothing, so every song is marked');
    assert.equal(await guest.getByText('Ya lo tienes').count(), 0);
    await guest.getByRole('button', { name: 'Importar 2 cantos' }).click();
    await guest.waitForURL((url) => /^\/listados\/[0-9a-f-]{36}$/.test(url.pathname));
    assert.equal(await guest.getByLabel('Título').inputValue(), TITLE);
    assert.equal(await guest.getByText('Caminamos con alegría').count() > 0, true);
    assert.equal(await guest.getByText('nota privada').count(), 0, 'the owner\'s notes never travel');
    pass('import: a person with no account opens a link, touches Importar, tries the app and lands on a list of their own with its songs and keys');

    // ----- the owner already has the songs: they start unmarked, "Ya lo tienes" -----
    // The songs were written to the server behind the device's back: it pulls them before the link is opened
    await owner.reload();
    await owner.getByText('Pan de vida').first().waitFor();
    await owner.goto(`${server.base}/importar/${code}`);
    await owner.getByRole('heading', { name: 'Importar a mis listados' }).waitFor();
    assert.equal(await owner.getByText('Ya lo tienes').count(), 2);
    assert.equal(await owner.locator('.import-card input[type=checkbox]:checked').count(), 0);
    await owner.getByRole('button', { name: 'Importar el listado' }).waitFor();
    await owner.getByLabel('Importar Pan de vida').check();
    await owner.getByRole('button', { name: 'Importar 1 canto' }).click();
    await owner.waitForURL((url) => /^\/listados\/[0-9a-f-]{36}$/.test(url.pathname));
    await openSection(owner, 'Cantos');
    await owner.getByText('Caminamos con alegría').first().waitFor();
    assert.equal(await owner.getByText('Pan de vida').count(), 2, 'the one marked is a second copy; the other stays the one they had');
    assert.equal(await owner.getByText('Caminamos con alegría').count(), 1);
    pass('import: songs the person has start unmarked as "Ya lo tienes", the list uses theirs, and marking one makes another copy');

    // ----- a link with no lyrics: the songs come with title and author only -----
    const noLyrics = await share(false);
    assert.equal(noLyrics, code, 'the link stays the same when what it carries changes');
    const fresh = await (await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })).newPage();
    await fresh.goto(`${server.base}/c/${code}`);
    await fresh.getByRole('link', { name: 'Importar' }).click();
    await fresh.getByRole('button', { name: 'Probar sin cuenta' }).click();
    await fresh.getByText('no incluyó la letra').waitFor();
    await fresh.getByRole('button', { name: 'Importar 2 cantos' }).click();
    await fresh.waitForURL((url) => /^\/listados\/[0-9a-f-]{36}$/.test(url.pathname));
    await fresh.getByText('Pan de vida').first().waitFor();
    pass('import: a link with no lyrics says so and imports the songs with title and author only');

    // ----- a stopped link says so, and never a blank screen -----
    const stopped = await owner.evaluate(async () => (await fetch('/api/lists/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/share', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: '{}' })).status);
    assert.ok(stopped < 300, `stopping the link answered ${stopped}`);
    assert.equal((await fetch(`${server.base}/api/shared/${code}`)).status, 404, 'the server no longer shows it');
    // A fresh browser: the answer of a link is kept by the browser for a few seconds (SharedViewAction)
    const later = await (await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })).newPage();
    await later.goto(`${server.base}/importar/${code}`);
    await later.getByRole('button', { name: 'Probar sin cuenta' }).click();
    await later.getByText('Este enlace ya no funciona').waitFor();
    pass('import: a stopped link says it no longer works');

    assert.deepEqual([...problems, ...guestProblems], [], 'no uncaught errors');
    console.log(`${count()} checks passed`);
} finally {
    await browser.close();
    server.stop();
}
