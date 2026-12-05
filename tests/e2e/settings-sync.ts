/**
 * Browser test of the settings that follow the account: what is chosen in Ajustes on one device is there on another one signed in to the
 * same account, while the ones that belong to each device (fitting the song, columns) stay where they were chosen.
 *
 *     npm run build && node tests/e2e/settings-sync.ts
 */
import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import { chromium, openSection, reporter, signIn, startServer, synced } from './lib.ts';

const server = await startServer(18133);
const { pass, count } = reporter();

/** Waits until the account holds `value` for a setting (a sync goes a moment after the choice) */
async function accountHolds(page: Page, key: string, value: unknown): Promise<void> {
    for (let attempt = 0; attempt < 60; attempt++) {
        const held = await page.evaluate(async (name) => {
            const answer = await fetch('/api/settings');
            const settings = ((await answer.json()) as { settings: Record<string, { value: unknown }> }).settings;

            return JSON.stringify(settings[name]?.value ?? null);
        }, key);
        if (held === JSON.stringify(value)) {
            return;
        }
        await page.waitForTimeout(250);
    }
    throw new Error(`The account never held ${JSON.stringify(value)} for ${key}`);
}

const browser = await chromium.launch();
try {
    const one = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
    const two = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
    const problems: string[] = [];
    one.on('pageerror', (error) => problems.push(error.message));
    two.on('pageerror', (error) => problems.push(error.message));
    await signIn(one, server.base);
    await signIn(two, server.base);
    await synced(two);

    // Device one: piano on, English notation, and a device setting
    await openSection(one, 'Ajustes');
    const instruments = one.getByRole('group', { name: 'Instrumentos' });
    await instruments.getByLabel('Piano').check();
    await one.locator('.toast', { hasText: 'Ajuste guardado en tu cuenta' }).waitFor();
    await one.getByLabel('C, D, E').check();
    await one.getByLabel('Siempre dos').check();
    await synced(one);
    pass('a setting chosen in Ajustes says it is saved in the account');

    // The last instrument cannot be turned off: touching a chord would show nothing
    await instruments.getByLabel('Guitarra').uncheck();
    await instruments.getByLabel('Piano').click(); // refused, so not `uncheck` (which insists the state changed)
    assert.equal(await instruments.getByLabel('Piano').isChecked(), true, 'the last one stays on');
    await one.locator('.toast', { hasText: 'al menos un instrumento' }).waitFor();
    await instruments.getByLabel('Guitarra').check();
    await instruments.getByLabel('Guitarra').uncheck();
    await accountHolds(one, 'instruments', ['piano']);
    await accountHolds(one, 'notation', 'english');
    pass('at least one instrument stays on');

    // Device two, signed in to the same account: it has them after it syncs, and keeps its own columns
    await two.reload();
    await synced(two);
    // The settings come with the sync that follows the start, a moment after the songs' state says "Sincronizado"
    await two.waitForFunction(() => localStorage.getItem('lista:instrumentos')?.includes('piano') === true, undefined, { timeout: 15000 });
    await openSection(two, 'Ajustes');
    await two.getByRole('group', { name: 'Instrumentos' }).getByLabel('Piano').waitFor();
    assert.equal(await two.getByRole('group', { name: 'Instrumentos' }).getByLabel('Piano').isChecked(), true);
    assert.equal(await two.getByRole('group', { name: 'Instrumentos' }).getByLabel('Guitarra').isChecked(), false);
    assert.equal(await two.getByLabel('C, D, E').isChecked(), true);
    assert.equal(await two.getByLabel('Siempre dos').isChecked(), false, 'the columns are the device\'s');
    pass('another device gets the instruments and the notation, and keeps its own columns');

    // The other way: a later choice on device two wins on device one
    await two.getByLabel('Do, Re, Mi').check();
    await accountHolds(two, 'notation', 'latin');
    await one.reload();
    await synced(one);
    await one.waitForFunction(() => localStorage.getItem('mc-notacion') === 'lat', undefined, { timeout: 15000 });
    await openSection(one, 'Ajustes');
    await one.getByLabel('Do, Re, Mi').waitFor();
    assert.equal(await one.getByLabel('Do, Re, Mi').isChecked(), true);
    pass('the later choice wins on the other device');

    assert.deepEqual(problems, [], 'no errors in the page');
    console.log(`${count()} checks passed`);
} finally {
    await browser.close();
    server.stop();
}
