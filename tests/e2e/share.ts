/**
 * Browser test of sharing a list by a link: the owner shares it from the app, somebody with no session opens the link and
 * reads it (as a page of the public site looks), changes the key for themselves, and the owner switches the lyrics off and
 * then stops sharing. The visitor's pages run under the production Content-Security-Policy and must ask for nothing from
 * another origin.
 *
 *     npm run build && node tests/e2e/share.ts
 */
import assert from 'node:assert/strict';
import { chromium, enforcePolicy, openSection, openSongMenu, reporter, signIn, startServer } from './lib.ts';

const TITLE = 'Misa del 1 de noviembre';
const SONG_ONE = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const SONG_TWO = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const LIST = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

const payload = {
    songs: [
        { id: SONG_ONE, title: 'Caminamos con alegría', author: 'Ana Pérez', body: '{key: C}\n[C]Caminamos con [G]alegría\n[Am]por el [F]camino', updatedAt: 1_700_000_000_000, deleted: false, listenUrl: 'https://music.youtube.com/watch?v=Zk3mPq8vLw4&t=75s' },
        { id: SONG_TWO, title: 'Pan de vida', author: '', body: '[G]Pan de [C]vida', updatedAt: 1_700_000_001_000, deleted: false },
    ],
    setlists: [{
        id: LIST, title: TITLE, eventDate: null, notes: 'nota privada',
        items: [
            { id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1', part: 'entrada', songId: SONG_ONE, transpose: 2, note: 'privado' },
            { id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2', part: 'comunion', songId: SONG_TWO, transpose: 0, note: '' },
        ],
        parts: [{ id: 'entrada', name: 'Canto de entrada' }, { id: 'comunion', name: 'Canto de comunión' }],
        updatedAt: 1_700_000_002_000, deleted: false,
    }],
};

const server = await startServer(18100);
const { pass, count } = reporter();
const browser = await chromium.launch();

try {
    // ----- the owner shares the list -----
    const owner = await (await browser.newContext({ viewport: { width: 820, height: 1180 }, serviceWorkers: 'block' })).newPage();
    const problems: string[] = [];
    owner.on('pageerror', (error) => problems.push(error.message));
    await signIn(owner, server.base);
    await owner.evaluate(async (data) => {
        await fetch('/api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
    }, payload);
    await owner.reload();
    await openSection(owner, 'Listados');
    await owner.getByText(TITLE).first().waitFor();
    await owner.getByRole('button', { name: `Más opciones: ${TITLE}` }).click();
    await owner.getByRole('button', { name: 'Compartir listado' }).click();
    await owner.getByText('Cualquiera con el enlace podrá ver este listado').waitFor();
    assert.equal(await owner.getByRole('switch').first().getAttribute('aria-checked'), 'true', 'the lyrics go with it unless the person says no');
    await owner.getByText('Las letras y los acordes pertenecen a sus autores').waitFor();
    pass('sharing: the "Compartir" button at the right of the row menu\'s title opens a sheet that asks about the lyrics and says the words belong to their authors');

    await owner.getByRole('button', { name: 'Crear enlace' }).click();
    await owner.getByText('Compartido · con letra y acordes').waitFor();
    const url = (await owner.locator('.share__url').textContent()) ?? '';
    assert.match(url, new RegExp(`^${server.base}/c/[0-9a-f]{32}$`));
    await owner.getByRole('button', { name: 'Copiar' }).click();
    await owner.locator('.toast').waitFor();
    pass('sharing: the link is made, shown, and copying says it did (or how to copy by hand)');

    // A chat app reads only the HTML the server sends: the link already carries the name of the list
    const preview = await (await fetch(url)).text();
    assert.match(preview, new RegExp(`<title>${TITLE} · Músicos Católicos</title>`));
    assert.match(preview, new RegExp(`<meta property="og:title" content="${TITLE}">`));
    assert.match(preview, /<meta property="og:description" content="Listado compartido">/);
    assert.doesNotMatch(preview, /nota privada/);
    pass('preview: the link\'s page carries the name of the list in its title and its preview tags, and nothing else of it');

    // ----- a visitor with no session reads it -----
    const visitorContext = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    const visitor = await visitorContext.newPage();
    const violations = await enforcePolicy(visitorContext, visitor);
    const hosts = new Set<string>();
    visitor.on('request', (request) => hosts.add(new URL(request.url()).host));
    const visitorProblems: string[] = [];
    visitor.on('pageerror', (error) => visitorProblems.push(error.message));
    await visitor.goto(url);
    await visitor.getByRole('heading', { name: TITLE }).waitFor();
    await visitor.getByText('Músicos Católicos').first().waitFor();
    assert.equal(await visitor.locator('.bar, .menu, nav[aria-label="Menú"]').count(), 0, 'no bar or menu of the app');
    // The foot of the site is folded away: only its tab shows, and the links are not reachable until it is opened
    assert.equal(await visitor.getByText('Derechos de autor').first().isVisible(), false, 'the foot is folded');
    await visitor.getByRole('button', { name: 'Mostrar el pie' }).click();
    await visitor.getByText('Derechos de autor').first().waitFor();
    assert.equal(await visitor.getByText('Para uso personal. Las letras y los acordes pertenecen a sus autores.').first().isVisible(), true);
    await visitor.getByRole('button', { name: 'Ocultar el pie' }).click();
    await visitor.getByText('Derechos de autor').first().waitFor({ state: 'hidden' });
    const rows = await visitor.locator('.pub-page .item').allTextContents();
    assert.equal(rows.length, 2);
    assert.match(rows[0] ?? '', /Caminamos con alegría/);
    assert.match(rows[0] ?? '', /Re/, 'the key the list has it in');
    for (const private_ of ['nota privada', 'privado', 'owner@example.com']) {
        assert.equal(await visitor.getByText(private_).count(), 0, private_);
    }
    pass('visitor: the list opens with no session, thin, with the foot folded away that opens and closes, the keys of the list and nothing personal');

    // The bar: the mark at the left, the way in at the right. A song reads as in the app: title, then "author · key" on the next line, one height for every row
    const barBoxes = await visitor.evaluate(() => {
        const box = (selector: string): DOMRect => (document.querySelector(selector) as HTMLElement).getBoundingClientRect();

        return { brand: box('.pub-brand').left, signIn: box('.pub-signin').left };
    });
    assert.ok(barBoxes.brand < barBoxes.signIn, '"Accede a tu cuenta" is at the right of the bar');
    assert.equal(await visitor.locator('.pub-signin').getAttribute('href'), '/');
    // On a wide window the column of the list sits in the middle, between the mark and the way in
    await visitor.setViewportSize({ width: 1400, height: 800 });
    const column = await visitor.evaluate(() => {
        const box = document.querySelector('.pub-page')?.getBoundingClientRect() as DOMRect;

        return { left: Math.round(box.left), right: Math.round(window.innerWidth - box.right) };
    });
    assert.ok(Math.abs(column.left - column.right) <= 2, `the list is centred: ${column.left} left, ${column.right} right`);
    await visitor.setViewportSize({ width: 390, height: 844 });
    const subLine = await visitor.locator('.pub-page .item').first().locator('.item__sub').textContent();
    assert.match(subLine ?? '', /Ana Pérez · .*Re/, 'the author and the key share a line, as in the app');
    // A key that is not the song's own: amber, and the song's own after it in parentheses, as inside a list in the app
    const moved = visitor.locator('.pub-page .item').first();
    assert.equal(await moved.locator('.item__key.is-changed').count(), 1, 'the moved key is amber');
    assert.match(await moved.locator('.item__original').textContent() ?? '', /\(Do\)$/, 'the song\'s own key in parentheses');
    const own = visitor.locator('.pub-page .item').nth(1);
    assert.equal(await own.locator('.item__key.is-changed, .item__original').count(), 0, 'the song\'s own key stays blue, with nothing after it');
    const heights = await visitor.evaluate(() => Array.from(document.querySelectorAll('.pub-page .item')).map((item) => Math.round(item.getBoundingClientRect().height)));
    assert.ok(heights.every((height) => height >= 72), `rows are at least 4.5rem high: ${heights.join(', ')}`);
    assert.equal(await visitor.locator('.pub-page .button--primary').textContent(), 'Cantar', '"Cantar" is in the row of the count');
    // The actions: the same size on every button; a phone has the "⋯", from 600px "Imprimir ▾" takes its place
    const actions = async (): Promise<{ sizes: string[]; names: string[]; more: boolean; print: boolean }> => visitor.evaluate(() => {
        const shown = (element: Element): boolean => (element as HTMLElement).offsetParent !== null;
        const buttons = Array.from(document.querySelectorAll('.pub-actions .button')).filter(shown);

        return {
            sizes: buttons.map((button) => `${getComputedStyle(button).fontSize}/${Math.round(button.getBoundingClientRect().height)}`),
            names: buttons.map((button) => (button.textContent ?? '').trim() || (button.getAttribute('aria-label') ?? '')),
            more: buttons.some((button) => button.classList.contains('pub-print__more')),
            print: buttons.some((button) => button.classList.contains('pub-print__button')),
        };
    });
    const onPhone = await actions();
    assert.deepEqual(onPhone.names, ['Cantar', 'Importar', 'Más opciones'], 'a phone: Cantar, Importar and the "⋯"');
    assert.equal(new Set(onPhone.sizes).size, 1, `the buttons are of one size: ${onPhone.sizes.join(', ')}`);
    await visitor.setViewportSize({ width: 900, height: 800 });
    const wide = await actions();
    assert.deepEqual(wide.names, ['Cantar', 'Importar', 'Imprimir'], 'a wide window: Cantar, Importar, Imprimir and no "⋯"');
    assert.equal(new Set(wide.sizes).size, 1, `the buttons are of one size: ${wide.sizes.join(', ')}`);
    await visitor.setViewportSize({ width: 390, height: 844 });
    pass('visitor: "Accede a tu cuenta" at the right of the bar, author and key on one line, every row at least 4.5rem, "Cantar" beside the count, the actions of one size');

    // Signed in on this browser (the owner's context holds the session): the page is dressed as the app, Listados marked, with its way back
    const member = await owner.context().newPage();
    await member.goto(url);
    await member.getByRole('heading', { name: TITLE }).waitFor();
    await member.locator('nav.menu').waitFor();
    assert.equal(await member.locator('.menu__entry[aria-current="page"]').textContent(), 'Listados');
    assert.equal(await member.locator('.bar__back').getAttribute('href'), '/listados');
    assert.equal(await member.locator('.pub-signin').count(), 0, 'no way in for who is already in');
    await member.close();
    pass('signed in: the same page wears the app\'s bar and menu, Listados marked, and "←" goes back to Listados');

    await visitor.getByText('Caminamos con alegría').first().click();
    await visitor.locator('.song-sheet').waitFor();
    assert.equal(await visitor.locator('.perform__song-name').textContent(), 'Caminamos con alegría');
    assert.match(visitor.url(), /\/c\/[0-9a-f]{32}\/1$/);
    assert.equal(await visitor.locator('.pub-head').count(), 0, 'a song has no header of the site: the screen is the lyrics');
    const chord = visitor.locator('.song-sheet .ch').first();
    assert.equal(await chord.textContent(), 'Re');
    // The tools are folded under the bar: only their button shows
    assert.equal(await visitor.getByRole('button', { name: 'Subir medio tono' }).isVisible(), false, 'the tools are folded');
    await visitor.getByRole('button', { name: 'Herramientas' }).click();
    await visitor.getByRole('button', { name: 'Subir medio tono' }).click();
    assert.equal(await chord.textContent(), 'Re#');
    await visitor.getByRole('button', { name: /Volver al tono del listado/ }).click();
    assert.equal(await chord.textContent(), 'Re');
    await visitor.getByRole('button', { name: 'Letra más grande' }).click();
    await visitor.getByRole('button', { name: 'Imprimir con acordes' }).waitFor();
    await visitor.getByRole('button', { name: 'Imprimir solo la letra' }).waitFor();
    // The tools are a sheet like the app's: they close with Escape (and with the handle pulled down, covered by tests/e2e/sheets.ts)
    assert.equal(await visitor.locator('.sheet-layer .sheet__grab').count() > 0, true, 'the sheet has its handle');
    await visitor.keyboard.press('Escape');
    await visitor.getByRole('button', { name: 'Subir medio tono' }).waitFor({ state: 'hidden' });
    pass('visitor: a song opens in the list\'s key with the tools in a sheet; the key moves and comes back, the lyrics grow, printing offers its two sheets');

    // The bar folds to a strip (title, key, position) while the lyrics scroll down and comes back on scroll up or a tap, as when singing a list
    await visitor.evaluate(() => {
        (document.querySelector('.viewer-content') as HTMLElement).style.minHeight = '3000px';
    });
    const chrome = visitor.locator('.perform__chrome');
    const heightOf = async (): Promise<number> => (await chrome.boundingBox())?.height ?? 0;
    const scrollStage = async (top: number): Promise<void> => {
        await visitor.evaluate((value) => {
            (document.querySelector('.pub-song .stage') as HTMLElement).scrollTop = value;
        }, top);
        await visitor.waitForTimeout(450);
    };
    const unfolded = await heightOf();
    await scrollStage(400);
    assert.ok((await chrome.getAttribute('class'))?.includes('is-folded'), 'scrolling down folds the bar');
    assert.ok(await heightOf() < unfolded, 'the folded bar is thinner');
    assert.match((await visitor.locator('.perform__strip').textContent()) ?? '', /Caminamos con alegría.*Re.*1\/2/, 'the strip says the song, its key and the position');
    await scrollStage(100);
    assert.equal((await chrome.getAttribute('class'))?.includes('is-folded'), false, 'scrolling up brings the bar back');
    await scrollStage(400);
    await visitor.locator('.perform__strip').click();
    assert.equal((await chrome.getAttribute('class'))?.includes('is-folded'), false, 'a tap on the strip brings the bar back');
    await scrollStage(0);
    pass('visitor: the bar folds to a strip while the lyrics scroll down and unfolds on scroll up or a tap');

    // "Acordes": the last row of the tools; off leaves the lyrics alone, on this device, and it survives a reload
    await visitor.getByRole('button', { name: 'Herramientas' }).click();
    const chordsSwitch = visitor.getByRole('switch', { name: 'Acordes' });
    assert.equal(await chordsSwitch.getAttribute('aria-checked'), 'true', 'the chords are shown unless the visitor says no');
    assert.equal(await visitor.locator('.sheet-list > li:last-child [role="switch"]').count(), 1, 'the switch is the last row of the tools');
    await chordsSwitch.click();
    assert.equal(await chordsSwitch.getAttribute('aria-checked'), 'false');
    assert.equal(await visitor.locator('.song-sheet .ch').first().isVisible(), false, 'no chord is drawn');
    assert.equal(await visitor.locator('.song-sheet').getByText('Caminamos con').first().isVisible(), true, 'the lyrics stay');
    assert.equal(await visitor.getByRole('button', { name: 'Subir medio tono' }).isVisible(), false, 'no chords, no key to move');
    await visitor.reload();
    await visitor.locator('.song-sheet').waitFor();
    assert.equal(await visitor.locator('.song-sheet .ch').first().isVisible(), false, 'the choice is remembered on this device');
    await visitor.getByRole('button', { name: 'Herramientas' }).click();
    await visitor.getByRole('switch', { name: 'Acordes' }).click();
    assert.equal(await visitor.locator('.song-sheet .ch').first().textContent(), 'Re', 'on again: the chords are back in the list\'s key');
    await visitor.keyboard.press('Escape');
    pass('visitor: the "Acordes" switch at the end of the tools hides and shows the chords, it is remembered on the device, and the key control goes with them');

    await visitor.reload();
    await visitor.locator('.song-sheet').waitFor();
    assert.equal(await visitor.locator('.song-sheet .ch').first().textContent(), 'Re', 'what the visitor changed was only theirs, for now');
    // The bar is the singing one: the section above "Song", the position that opens the songs of the list, and "⋯" for the tools
    assert.equal(await visitor.locator('.perform__part').textContent(), 'Canto de entrada');
    assert.equal(await visitor.locator('.perform__full').getByRole('button', { name: 'Herramientas' }).count(), 1, '"⋯" is the tools');
    await visitor.getByRole('button', { name: /Ir a otro canto/ }).click();
    await visitor.getByRole('dialog', { name: 'Cantos del listado' }).getByText('Pan de vida').waitFor();
    assert.equal(await visitor.locator('.perform__song-choice[aria-current="true"]').count(), 1, 'the song being read is marked');
    await visitor.getByRole('dialog', { name: 'Cantos del listado' }).getByText('Pan de vida').click();
    await visitor.locator('.perform__song-name', { hasText: 'Pan de vida' }).waitFor();
    assert.equal(await visitor.locator('.perform__song-name').textContent(), 'Pan de vida');
    await visitor.keyboard.press('ArrowLeft');
    await visitor.locator('.perform__song-name', { hasText: 'Caminamos con alegría' }).waitFor();
    await visitor.goBack();
    await visitor.locator('.perform__song-name', { hasText: 'Pan de vida' }).waitFor();
    pass('visitor: the addresses are real: reload and back work, ‹ › and the arrow keys change the song');

    assert.deepEqual([...hosts], [new URL(server.base).host], 'the page asked for nothing from another origin');
    assert.deepEqual(violations, [], 'the production security policy is respected');
    assert.deepEqual(visitorProblems, []);
    pass('visitor: no request to another origin, no policy violation, no uncaught error');

    // ----- the link to hear the original travels with the song (no switch), and YouTube loads only on the touch -----
    const heardContext = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    const heardPage = await heardContext.newPage();
    const heardViolations = await enforcePolicy(heardContext, heardPage);
    const asked: string[] = [];
    heardPage.on('request', (request) => {
        if (/youtube/.test(request.url())) {
            asked.push(request.url());
        }
    });
    await heardContext.route(/youtube-nocookie\.com/, async (route) => {
        await route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>player</title><p>stand-in</p>' });
    });
    await heardPage.goto(url);
    await heardPage.getByRole('heading', { name: TITLE }).waitFor();
    assert.equal(await heardPage.locator('.item__listen').count(), 1, 'a ♪ only in the song that has a link');
    assert.equal(await heardPage.locator('.item', { hasText: 'Caminamos con alegría' }).locator('.item__listen').count(), 1);
    assert.deepEqual(asked, [], 'nothing of YouTube before the touch');
    // On a phone the ♪ is not drawn: the "⋯" of the row is the way in, and only the song that has a link has one
    assert.equal(await heardPage.locator('.item__more--listen').count(), 1);
    await heardPage.getByRole('button', { name: 'Más opciones: Caminamos con alegría' }).click();
    await heardPage.getByRole('button', { name: /Escuchar el original/ }).waitFor();
    await heardPage.keyboard.press('Escape');
    // From 600px the ♪ is drawn instead and the "⋯" goes
    await heardPage.setViewportSize({ width: 820, height: 1180 });
    assert.equal(await heardPage.locator('.item__more--listen').isVisible(), false);
    await heardPage.getByRole('button', { name: 'Escuchar el original: Caminamos con alegría' }).click();
    await heardPage.locator('.song-player iframe').waitFor();
    assert.equal(await heardPage.locator('.song-player iframe').getAttribute('src'), 'https://www.youtube-nocookie.com/embed/Zk3mPq8vLw4?autoplay=1&playsinline=1&rel=0&start=75');
    await heardPage.getByRole('button', { name: 'Cerrar el reproductor' }).click();
    await heardPage.locator('.song-player iframe').waitFor({ state: 'detached' });
    // On the page of the song, as in singing a list: from 600px a ♪ in the bar (this window is 820px), under it a row of the tools sheet; the other song has neither
    await heardPage.getByText('Caminamos con alegría').first().click();
    await heardPage.locator('.song-sheet').waitFor();
    await heardPage.getByRole('button', { name: 'Escuchar el original' }).click();
    await heardPage.locator('.song-player iframe').waitFor();
    await heardPage.getByRole('button', { name: 'Cerrar el reproductor' }).click();
    await heardPage.locator('.song-player iframe').waitFor({ state: 'detached' });
    await heardPage.getByRole('button', { name: 'Herramientas' }).click();
    assert.equal(await heardPage.getByRole('button', { name: /Escuchar el original/ }).count(), 1, 'from 600px the option is not repeated in the sheet: the ♪ is the way in');
    await heardPage.keyboard.press('Escape');
    await heardPage.setViewportSize({ width: 390, height: 844 });
    assert.equal(await heardPage.locator('.perform__listen').isVisible(), true, 'as when singing, the ♪ is in the bar on a phone too');
    await heardPage.getByRole('button', { name: 'Herramientas' }).click();
    assert.equal(await heardPage.locator('.sheet-list').getByRole('button', { name: /Escuchar el original/ }).isVisible(), false, 'and the sheet does not repeat it');
    await heardPage.keyboard.press('Escape');
    await heardPage.locator('.perform__listen').click();
    await heardPage.locator('.song-player iframe').waitFor();
    await heardPage.getByRole('button', { name: 'Cerrar el reproductor' }).click();
    await heardPage.locator('.song-player iframe').waitFor({ state: 'detached' });
    await heardPage.goto(`${url}/2`);
    await heardPage.locator('.song-sheet').waitFor();
    assert.equal(await heardPage.locator('.perform__listen').count(), 0, 'a song with no link has no ♪');
    await heardPage.getByRole('button', { name: 'Herramientas' }).click();
    assert.equal(await heardPage.getByRole('button', { name: /Escuchar el original/ }).count(), 0, 'a song with no link has no option');
    assert.deepEqual(heardViolations, [], 'the player breaks no rule of the policy');
    pass('visitor: a song with a link carries it with no switch: a ♪ in the list and an option in the tools, YouTube loads only on the touch, a song with none has nothing');

    // ----- the same app: a swipe changes the song, and the list opens with no connection -----
    const touch = await browser.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, serviceWorkers: 'block' });
    const phone = await touch.newPage();
    await phone.goto(`${url}/1`);
    await phone.locator('.song-sheet').waitFor();
    const cdp = await touch.newCDPSession(phone);
    const finger = (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number, y: number): Promise<unknown> =>
        cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    await finger('touchStart', 320, 400);
    for (const x of [280, 240, 200, 160, 120]) {
        await finger('touchMove', x, 404);
    }
    await finger('touchEnd', 0, 0);
    await phone.locator('.perform__song-name', { hasText: 'Pan de vida' }).waitFor();
    assert.match(phone.url(), /\/2$/);
    await finger('touchStart', 80, 400);
    for (const x of [120, 160, 200, 240, 280]) {
        await finger('touchMove', x, 396);
    }
    await finger('touchEnd', 0, 0);
    await phone.locator('.perform__song-name', { hasText: 'Caminamos con alegría' }).waitFor();
    pass('visitor: swiping the song to the left brings the next one and to the right the one before, as when singing a list');

    const installed = await browser.newContext({ viewport: { width: 390, height: 800 } });
    const reading = await installed.newPage();
    await reading.goto(url);
    await reading.getByRole('heading', { name: TITLE }).waitFor();
    await reading.getByText('Disponible sin conexión').waitFor();
    await reading.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    await reading.reload();
    assert.equal(await reading.evaluate(() => navigator.serviceWorker.controller !== null), true, 'the app\'s worker keeps the page for a visitor too');
    // The answer may be kept a minute by the browser itself: it is cleared so the page really finds no connection
    await (await installed.newCDPSession(reading)).send('Network.clearBrowserCache');
    await installed.setOffline(true);
    await reading.reload();
    await reading.getByRole('heading', { name: TITLE }).waitFor();
    await reading.getByText('Sin conexión.').waitFor();
    await reading.getByText(/Estás leyendo la copia guardada el/).waitFor();
    await reading.getByText('Caminamos con alegría').first().click();
    await reading.locator('.song-sheet').waitFor();
    assert.equal(await reading.locator('.song-sheet .ch').first().textContent(), 'Re');
    pass('offline: a list opened once is read again with no connection, a song included, and the page says it is a copy and from when');

    // ----- the owner switches the lyrics off -----
    await owner.getByRole('switch').first().click();
    await owner.getByText('Compartido · solo el orden').waitFor();
    assert.equal(await owner.locator('.share__url').textContent(), url, 'the link does not change');
    await visitor.goto(url);
    await visitor.getByText('Quien lo compartió eligió mostrar solo el orden').waitFor();
    assert.equal(await visitor.locator('a.item__open').count(), 0, 'the rows are not links');
    await visitor.goto(`${url}/1`);
    await visitor.getByText('Quien lo compartió eligió mostrar solo el orden').waitFor();
    assert.equal(await visitor.locator('.song-sheet').count(), 0, 'the lyrics are not there even when the address of a song is asked');
    pass('switching the lyrics off changes what the same link shows, even for the address of a song');

    // ----- "Compartidos → Por mí" lists the link, and its "⋯" is the same sheet -----
    await owner.keyboard.press('Escape');
    await openSection(owner, 'Compartidos');
    await owner.getByRole('heading', { name: 'Compartidos' }).waitFor();
    await owner.getByRole('tab', { name: 'Por mí' }).click();
    await owner.getByText('Listado · solo el orden').waitFor();
    assert.equal(await owner.locator('.lrow__title', { hasText: TITLE }).count(), 1, 'the shared list is a row');
    await owner.getByRole('button', { name: `Más opciones: ${TITLE}` }).click();
    await owner.getByText('Compartido · solo el orden').waitFor();
    pass('Compartidos: the link the person has on is a row that says what it carries, and its "⋯" opens the share sheet');

    // ----- the owner stops sharing -----
    await owner.getByRole('button', { name: 'Dejar de compartir' }).click();
    await owner.getByRole('alertdialog').waitFor();
    await owner.locator('.confirm__buttons .button--danger-solid').click();
    await owner.getByText('Ya no se comparte').waitFor();
    await owner.getByText('Todavía no compartes nada').waitFor();
    pass('Compartidos: stopping the link takes its row away');
    await visitor.goto(url);
    await visitor.getByText('Este enlace ya no existe').waitFor();
    const stopped = await visitor.locator('.pub-gone').textContent();
    await visitor.goto(`${server.base}/c/${'0'.repeat(32)}`);
    await visitor.getByText('Este enlace ya no existe').waitFor();
    assert.equal(await visitor.locator('.pub-gone').textContent(), stopped, 'a stopped and an invented link look the same');
    const afterStopping = await (await fetch(url)).text();
    assert.match(afterStopping, /<title>Listas · Músicos Católicos<\/title>/, 'a stopped link has no preview of its own');
    assert.doesNotMatch(afterStopping, new RegExp(TITLE));
    pass('stopping: the link stops working at once, says the same as one that never existed and its preview is the plain one');

    // ----- one song by a link -----
    await owner.goto(`${server.base}/`);
    await openSection(owner, 'Cantos');
    await owner.getByText('Caminamos con alegría').first().click();
    await openSongMenu(owner);
    await owner.getByRole('button', { name: 'Compartir canto' }).click();
    await owner.getByText('Cualquiera con el enlace podrá ver este canto').waitFor();
    assert.equal(await owner.getByRole('switch').count(), 0, 'a song has no lyrics switch: its words always go');
    await owner.getByText('Las letras y los acordes pertenecen a sus autores').waitFor();
    await owner.getByRole('button', { name: 'Crear enlace' }).click();
    await owner.getByText('Compartido · con letra y acordes').waitFor();
    const songUrl = (await owner.locator('.share__url').textContent()) ?? '';
    assert.match(songUrl, new RegExp(`^${server.base}/c/[0-9a-f]{32}$`));
    const songPreview = await (await fetch(songUrl)).text();
    assert.match(songPreview, /<title>Caminamos con alegría · Músicos Católicos<\/title>/);
    assert.match(songPreview, /<meta property="og:description" content="Canto compartido">/);
    pass('song: "Compartir canto" is the button at the right of the song menu\'s title, has no lyrics switch, says the words belong to their authors and makes a link whose preview names the song');

    await visitor.goto(songUrl);
    await visitor.locator('.song-sheet').waitFor();
    assert.equal(await visitor.locator('.perform__song-name').textContent(), 'Caminamos con alegría');
    assert.equal(await visitor.locator('.perform__part').textContent(), 'Ana Pérez');
    assert.equal(await visitor.getByRole('button', { name: /Ir a otro canto/ }).count(), 0, 'one song has no other songs to go to');
    assert.equal(await visitor.locator('a[aria-label^="Volver al listado"]').count(), 0, 'and no list to go back to');
    assert.equal(await visitor.locator('.song-sheet .ch').first().textContent(), 'Do', 'in the song\'s own key');
    assert.equal(await visitor.getByText('Pan de vida').count(), 0, 'no other song comes with it');
    await visitor.goto(`${songUrl}/1`);
    await visitor.locator('.song-sheet').waitFor();
    assert.deepEqual(visitorProblems, []);
    pass('song: the visitor opens straight on the song, in its own key, with no list around it');

    await owner.getByRole('button', { name: 'Dejar de compartir' }).click();
    await owner.getByRole('alertdialog').waitFor();
    await owner.locator('.confirm__buttons .button--danger-solid').click();
    await owner.getByText('Ya no se comparte').waitFor();
    await visitor.goto(songUrl);
    await visitor.getByText('Este enlace ya no existe').waitFor();
    pass('song: stopping its link kills it for good');

    // The copy the visitor kept goes when the link is found stopped; with no connection there is then nothing to read
    await installed.setOffline(false);
    await reading.goto(url);
    await reading.getByText('Este enlace ya no existe').waitFor();
    await installed.setOffline(true);
    await reading.reload();
    await reading.getByText('Sin conexión').first().waitFor();
    await reading.getByText('todavía no está guardado en este dispositivo').waitFor();
    pass('offline: when the link was stopped the kept copy is forgotten, and a list never opened says it needs a connection');

    assert.deepEqual(problems, []);
    pass('no uncaught errors for the owner');
    console.log(`\n${count()} checks passed`);
} catch (error) {
    console.error('\nFAILED:', error);
    process.exitCode = 1;
} finally {
    await browser.close();
    server.stop();
}
