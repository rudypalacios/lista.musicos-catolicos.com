/**
 * Browser test of "Compartidos → Conmigo": a second person (signed in with the stand-in for Google) opens the owner's links with
 * their account, finds them kept, imports one from the "⋯", sees one the owner stopped as "Ya no está disponible" and removes it.
 * The owner opening their own link keeps nothing: it is in "Por mí".
 *
 *     npm run build && node tests/e2e/opened.ts
 */
import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import { chromium, openSection, reporter, signIn, startServer } from './lib.ts';
import { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, startFakeGoogle } from './fake-google.ts';

const TITLE = 'Misa de Pascua';
const SONG_ONE = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const LIST = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

const payload = {
    songs: [{ id: SONG_ONE, title: 'Pan de vida', author: 'Ana Pérez', body: '[G]Pan de [C]vida', updatedAt: 1_700_000_000_000, deleted: false }],
    setlists: [{
        id: LIST, title: TITLE, eventDate: null, notes: '',
        items: [{ id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1', part: 'entrada', songId: SONG_ONE, transpose: 0, note: '' }],
        parts: [{ id: 'entrada', name: 'Canto de entrada' }],
        updatedAt: 1_700_000_002_000, deleted: false,
    }],
};

const { pass, count } = reporter();
const google = await startFakeGoogle(18322);
const server = await startServer(18320, {
    google: { authUrl: google.authUrl, tokenUrl: google.tokenUrl, clientId: GOOGLE_CLIENT_ID, clientSecret: GOOGLE_CLIENT_SECRET },
});
const browser = await chromium.launch();

/** The owner's own calls from the page that holds the session */
const call = (page: Page, method: string, path: string, body?: unknown): Promise<{ code?: string }> => page.evaluate(
    async ([verb, url, json]) => {
        const answer = await fetch(url as string, { method: verb as string, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(json ?? {}) });

        return (await answer.json()) as { code?: string };
    },
    [method, path, body] as const,
);

try {
    const owner = await (await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })).newPage();
    await signIn(owner, server.base);
    await call(owner, 'POST', '/api/sync', payload);
    const listCode = (await call(owner, 'PUT', `/api/lists/${LIST}/share`, { withLyrics: true })).code ?? '';
    const songCode = (await call(owner, 'PUT', `/api/songs/${SONG_ONE}/share`)).code ?? '';
    assert.match(listCode, /^[0-9a-f]{32}$/);

    // ----- the owner opens their own link: nothing is kept -----
    await owner.goto(`${server.base}/c/${listCode}`);
    await owner.getByRole('heading', { name: TITLE }).waitFor();
    await openSection(owner, 'Compartidos');
    await owner.getByText('Aquí aparecen los listados y cantos que te comparten').waitFor();
    pass('Conmigo: the owner opening their own link keeps nothing there');

    // ----- a second person, signed in, opens both links -----
    google.next = { sub: 'g-beto', email: 'beto@gmail.com' };
    const beto = await (await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })).newPage();
    await beto.goto(server.base + '/');
    await beto.getByRole('link', { name: 'Continuar con Google' }).click();
    await beto.getByRole('heading', { name: 'Cantos' }).waitFor();
    // The page asks who is signed in and, once it knows, keeps the link: waiting for that answer is waiting for it to be kept
    const open = async (code: string): Promise<void> => {
        const kept = beto.waitForResponse((answer) => answer.url().endsWith(`/api/opened/${code}`) && answer.request().method() === 'PUT');
        await beto.goto(`${server.base}/c/${code}`);
        assert.equal((await kept).status(), 200);
    };
    await open(songCode);
    await open(listCode);
    await beto.getByRole('heading', { name: TITLE }).waitFor();
    await beto.getByRole('navigation', { name: 'Menú' }).getByRole('link', { name: 'Compartidos' }).click();
    await beto.getByRole('tab', { name: 'Conmigo' }).waitFor();
    await beto.getByText('Listado · con letra y acordes').waitFor();
    await beto.getByText('Canto · Ana Pérez').waitFor();
    const titles = await beto.locator('.lrow__title').allTextContents();
    assert.deepEqual(titles, [TITLE, 'Pan de vida'], 'the one opened last comes first');
    assert.ok(!((await beto.locator('.shares').textContent()) ?? '').includes('owner@example.com'), 'who shared is not named');
    pass('Conmigo: a signed-in person opening a link keeps it, a list and a song, the latest first, with nothing about who shared it');

    // ----- touching a row opens what it shows (the page of the link, not "Esta página no existe"); "⋯" imports it -----
    await beto.locator('.lrow__link', { hasText: TITLE }).click();
    await beto.getByRole('heading', { name: TITLE }).waitFor();
    await beto.getByRole('link', { name: 'Cantar' }).waitFor();
    await beto.getByRole('navigation', { name: 'Menú' }).getByRole('link', { name: 'Compartidos' }).click();
    await beto.getByRole('tab', { name: 'Conmigo' }).waitFor();
    await beto.getByRole('button', { name: `Más opciones: ${TITLE}` }).click();
    await beto.getByRole('button', { name: /Importar a mis listados/ }).click();
    await beto.getByRole('heading', { name: 'Importar a mis listados' }).waitFor();
    pass('Conmigo: the "⋯" of a row offers "Importar a mis listados", which opens the preview');

    // ----- the owner stops the song: it stays as "Ya no está disponible" until it is removed -----
    await call(owner, 'DELETE', `/api/songs/${SONG_ONE}/share`);
    await beto.goto(`${server.base}/compartidos`);
    await beto.getByText('Ya no está disponible').waitFor();
    assert.equal(await beto.locator('.lrow__link[href]').count(), 1, 'only the list that still works is a link');
    await beto.getByRole('button', { name: 'Más opciones: Enlace que ya no funciona' }).click();
    assert.equal(await beto.getByRole('button', { name: /Importar a mis listados/ }).count(), 0, 'a stopped link cannot be imported');
    await beto.getByRole('button', { name: /Quitar de la lista/ }).click();
    await beto.locator('.toast', { hasText: 'Quitado de Compartidos' }).waitFor();
    await beto.locator('.lrows').getByText('Ya no está disponible').waitFor({ state: 'detached' });
    assert.deepEqual(await beto.locator('.lrow__title').allTextContents(), [TITLE]);
    pass('Conmigo: a stopped link stays as "Ya no está disponible" with no way to import it, and "Quitar de la lista" takes it away');

    // ----- "Por mí" is the other tab, and each person has their own -----
    await beto.getByRole('tab', { name: 'Por mí' }).click();
    await beto.getByText('Todavía no compartes nada').waitFor();
    pass('Compartidos: "Por mí" is a tab of its own, and what Beto opened is not what Beto shares');
} finally {
    await browser.close();
    server.stop();
    google.stop();
}

console.log(`\n${count()} checks passed`);
