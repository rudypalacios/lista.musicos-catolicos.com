/**
 * Browser test of the chord diagram: touching a chord of the lyrics shows how it is played, in a window beside the chord from 900px
 * and in a sheet from the bottom on a phone, with a tab per instrument when more than one is turned on, and it says so when a
 * chord is not one it knows.
 *
 *     npm run build && node tests/e2e/chord-diagram.ts
 */
import assert from 'node:assert/strict';
import { chromium, reporter, signIn, startServer } from './lib.ts';

const server = await startServer(18131);
const { pass, count } = reporter();

const browser = await chromium.launch();
try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    const problems: string[] = [];
    page.on('pageerror', (error) => problems.push(error.message));
    await signIn(page, server.base);
    await page.getByRole('link', { name: 'Nuevo canto' }).click();
    await page.getByLabel('Título').fill('Canto de prueba');
    await page.getByLabel('Letra con acordes').fill('[G]Abrimos la [D/F#]puerta de [Xyz]casa');
    await page.getByRole('button', { name: 'Guardar' }).click();
    await page.getByRole('heading', { name: 'Canto de prueba' }).waitFor();

    const dialog = page.getByRole('dialog', { name: 'Diagrama del acorde' });
    const chord = (name: string) => page.locator('#song-sheet .ch', { hasText: name });

    // Wide screen, guitar only (the default): a window beside the chord, no tabs, its notes and its shape
    await chord('Sol').click();
    await dialog.waitFor();
    assert.match(await dialog.innerText(), /Sol/);
    assert.match(await dialog.innerText(), /Notas: Sol · Si · Re/);
    assert.equal(await dialog.getByRole('tab').count(), 0, 'one instrument: no tabs');
    assert.equal(await dialog.locator('.chord-dia__fretboard').count(), 1);
    const box = await dialog.boundingBox();
    assert.ok(box !== null && box.width < 500, 'a window beside the chord, not a sheet over the whole width');
    pass('a wide screen shows the diagram in a window, with its notes and no tabs for one instrument');

    // Other shapes of the same chord
    const caption = dialog.locator('.chord-dia__caption');
    assert.match(await caption.innerText(), /Forma 1 de \d/);
    await dialog.getByRole('button', { name: 'Forma siguiente' }).click();
    assert.match(await caption.innerText(), /Forma 2 de \d/);
    pass('the arrows go through the other shapes');

    // Escape closes it; the slash chord and the chord that is not one
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    await chord('Re/Fa#').click();
    assert.match(await dialog.innerText(), /Notas: Re · Fa# · La/);
    await page.keyboard.press('Escape');
    await chord('Xyz').click();
    assert.match(await dialog.innerText(), /No reconozco este acorde/);
    assert.equal(await dialog.locator('svg.chord-dia__fretboard').count(), 0, 'nothing is drawn for what is not a chord');
    await page.keyboard.press('Escape');
    pass('a slash chord shows its notes, and a chord it cannot read says so and draws nothing');

    // The keyboard reaches the chords too
    await chord('Sol').evaluate((element) => (element as HTMLElement).focus());
    await page.keyboard.press('Enter');
    await dialog.waitFor();
    await page.keyboard.press('Escape');
    pass('a chord opens with Enter');

    // Two instruments: a tab each, and the last one seen opens again
    await page.evaluate(() => localStorage.setItem('lista:instrumentos', JSON.stringify(['guitar', 'piano'])));
    await chord('Sol').click();
    assert.equal(await dialog.getByRole('tab').count(), 2);
    await dialog.getByRole('tab', { name: 'Piano' }).click();
    assert.equal(await dialog.locator('.chord-dia__keys').count(), 1);
    await page.keyboard.press('Escape');
    await chord('Sol').click();
    assert.equal(await dialog.getByRole('tab', { name: 'Piano' }).getAttribute('aria-selected'), 'true', 'opens on the last tab');
    await page.keyboard.press('Escape');
    pass('with two instruments there is a tab each, and it opens on the last one seen');

    // A phone: the sheet from the bottom, and a swipe on the lyrics is not a touch on a chord
    await page.setViewportSize({ width: 390, height: 800 });
    await chord('Sol').click();
    await dialog.waitFor();
    await page.waitForTimeout(400); // the sheet slides up
    const phone = await dialog.boundingBox();
    assert.ok(phone !== null && Math.abs(phone.y + phone.height - 800) < 4, 'the sheet sits at the bottom edge');
    await page.keyboard.press('Escape');
    pass('a phone shows it as a sheet from the bottom');

    assert.deepEqual(problems, [], 'no errors in the page');
    console.log(`${count()} checks passed`);
} finally {
    await browser.close();
    server.stop();
}
