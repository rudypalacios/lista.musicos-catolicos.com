/**
 * Browser test of Ajustes as an index (the owner's mockup, 2026-12-05): a row per category with a summary, a screen per category,
 * a search that opens the right one, the two sides at once from 900px, and "Mostrar diagramas" turning chords into plain text.
 *
 *     npm run build && node tests/e2e/settings-index.ts
 */
import assert from 'node:assert/strict';
import { chromium, openSection, openSetting, reporter, signIn, startServer } from './lib.ts';

const server = await startServer(18134);
const { pass, count } = reporter();
const browser = await chromium.launch();
const problems: string[] = [];

try {
    // ----- a phone: the index and the category take turns -----
    const phone = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
    phone.on('pageerror', (error) => problems.push(error.message));
    await signIn(phone, server.base);
    await openSection(phone, 'Ajustes');
    const rows = phone.locator('.settings__sections .srow--section');
    assert.equal(await rows.count(), 4, 'four categories');
    assert.match((await rows.nth(0).innerText()).replace(/\s+/g, ' '), /^Lectura Do, Re, Mi · Clásico/);
    assert.match(await rows.nth(1).innerText(), /Diagramas: Guitarra/);
    assert.equal(await phone.locator('.settings__detail').isVisible(), false, 'on a phone the category is not beside the index');
    await rows.nth(2).click();
    await phone.locator('.settings__title', { hasText: 'Pantalla' }).waitFor();
    assert.equal(new URL(phone.url()).pathname, '/ajustes/pantalla');
    assert.equal(await phone.locator('.settings__index').isVisible(), false, 'the index gives way to the category');
    assert.match(await phone.locator('.bar__back').innerText(), /Ajustes/, 'the bar says the way back');
    await phone.locator('.bar__back').click();
    await phone.locator('.settings__sections').waitFor();
    pass('the index has a row per category with how it is set; a category is its own screen with "← Ajustes"');

    // The summary follows what was chosen
    await openSetting(phone, 'Lectura');
    await phone.getByLabel('C, D, E').check();
    await phone.locator('.bar__back').click();
    assert.match(await phone.locator('.srow--section').first().innerText(), /C, D, E · Clásico/);
    pass('the summary under a category follows the setting');

    // ----- the search -----
    await phone.getByLabel('Buscar un ajuste').fill('colum');
    await phone.locator('.srow--hit').first().waitFor();
    assert.equal(await phone.locator('.settings__sections').isVisible(), false, 'the results take the place of the categories');
    assert.equal(await phone.locator('.srow--hit').count(), 1);
    await phone.locator('.srow--hit').first().click();
    await phone.locator('.settings__title', { hasText: 'Pantalla' }).waitFor();
    await phone.locator('[data-setting="columnas"].is-found').waitFor();
    assert.equal(new URL(phone.url()).search, '?ver=columnas');
    await openSection(phone, 'Ajustes');
    await phone.getByLabel('Buscar un ajuste').fill('tamaño del universo');
    await phone.getByText('No encuentro ese ajuste').waitFor();
    pass('the search finds a setting by its words (no accents needed), opens its screen and marks it; a miss says so');

    // ----- "Mostrar diagramas": off, a chord is only text -----
    await openSection(phone, 'Cantos');
    await phone.getByRole('link', { name: 'Nuevo canto' }).click();
    await phone.getByLabel('Título').fill('Canto con acordes');
    await phone.getByLabel('Letra con acordes').fill('[C]Abrimos la [G]puerta');
    await phone.getByRole('button', { name: 'Guardar' }).click();
    await phone.locator('#song-sheet .ch').first().waitFor();
    assert.equal(await phone.locator('#song-sheet .ch').first().getAttribute('role'), 'button', 'on by default, a chord can be touched');
    await phone.locator('#song-sheet .ch').first().click();
    await phone.locator('.sheet-layer.is-open').waitFor();
    await phone.keyboard.press('Escape');
    await openSetting(phone, 'Instrumentos');
    await phone.getByLabel('Mostrar diagramas').uncheck();
    await openSection(phone, 'Cantos');
    await phone.getByRole('link', { name: 'Canto con acordes' }).click();
    await phone.locator('#song-sheet .ch').first().waitFor();
    assert.equal(await phone.locator('#song-sheet .ch').first().getAttribute('role'), null, 'off, a chord is not a button');
    await phone.locator('#song-sheet .ch').first().click();
    assert.equal(await phone.locator('.sheet-layer.is-open').count(), 0, 'and touching it opens nothing');
    pass('"Mostrar diagramas" off: a chord is only text and nothing opens');

    // ----- a wide screen: both sides at once -----
    const wide = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
    wide.on('pageerror', (error) => problems.push(error.message));
    await signIn(wide, server.base);
    await openSection(wide, 'Ajustes');
    await wide.locator('.settings__title', { hasText: 'Lectura' }).waitFor();
    assert.equal(await wide.locator('.settings__sections').isVisible(), true);
    await wide.locator('.settings__sections').getByRole('link', { name: /^Instrumentos/ }).click();
    await wide.locator('.settings__title', { hasText: 'Instrumentos' }).waitFor();
    assert.equal(await wide.locator('.settings__sections').isVisible(), true, 'the index stays beside the category');
    assert.equal(await wide.locator('.srow--section[aria-current="page"]').count(), 1);
    assert.equal(await wide.locator('.bar__back').isVisible(), false, 'beside the index there is no way back to draw');
    assert.equal((await wide.locator('.bar__title').innerText()).trim(), 'Ajustes');
    pass('from 900px the index and the category are side by side, and the bar says Ajustes');

    assert.deepEqual(problems, [], 'no errors in the page');
    console.log(`${count()} checks passed`);
} finally {
    await browser.close();
    server.stop();
}
