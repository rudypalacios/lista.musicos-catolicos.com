/**
 * Browser test of pasting a sheet into the editor (mc-chordpro, docs/chordpro-contract.md, I3): a sheet written the usual way, with the chords on a
 * line of their own above the words, becomes ChordPro as it is pasted. What is checked is what a person is given: where each chord lands,
 * the verse numbers and the labels it becomes, the chords written in the standard form (Latin in capitals, "A-" for minor), the header that
 * gives the title, what happens to the text around a selection, line endings of other systems, a text that is already ChordPro, and
 * the way back ("Deshacer") that goes away once the person edits.
 *
 *     npm run build && node tests/e2e/paste.ts
 */
import assert from 'node:assert/strict';
import { chromium, reporter, signIn, startServer } from './lib.ts';
import type { Page } from 'playwright';

const server = await startServer(18423);
const { pass, count } = reporter();
const browser = await chromium.launch();
const problems: string[] = [];

/** A new song on a device of its own: the app keeps the draft of a new song, so each case starts clean */
async function newSong(): Promise<Page> {
    const page = await (await browser.newContext({ viewport: { width: 1100, height: 900 }, serviceWorkers: 'block' })).newPage();
    page.on('pageerror', (error) => problems.push(error.message));
    await signIn(page, server.base);
    await page.goto(server.base + '/cantos/nuevo');
    await page.getByRole('heading', { name: 'Nuevo canto' }).waitFor();

    return page;
}

/** Pastes `text` where the cursor or the selection of the lyrics is: the paste event, with the text on the clipboard */
function paste(page: Page, text: string): Promise<void> {
    return page.evaluate((sheet) => {
        const area = document.getElementById('body') as HTMLTextAreaElement;
        area.focus();
        const data = new DataTransfer();
        data.setData('text/plain', sheet);
        area.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
    }, text);
}

const lyrics = (page: Page): Promise<string> => page.getByLabel('Letra con acordes').inputValue();
const title = (page: Page): Promise<string> => page.getByLabel('Título').inputValue();
const offer = (page: Page) => page.locator('.note-bar--ok');

try {
    // ----- a sheet with a header, verse numbers and chords above the words -----
    {
        const page = await newSong();
        const SHEET = 'ENTRADA: Camino nuevo\n\nC            G\n1. Caminamos con alegría,\nAm           F\nSeñor de la vida\n\n2. Segunda estrofa aquí\n';
        await paste(page, SHEET);
        await page.getByText('4 acordes convertidos').waitFor();
        assert.equal(await lyrics(page), '{c: Verso 1}\n[C]Caminamos [G]con alegría,\n[Am]Señor de la v[F]ida\n\n{c: Verso 2}\nSegunda estrofa aquí');
        assert.equal(await title(page), 'Camino nuevo', 'the header gives the title');
        pass('the numbers 1. and 2. become {c: Verso 1} and {c: Verso 2}, every chord goes over the syllable it was over, and the header gives the title');

        // The way back gives what was pasted, and takes the title it filled
        await offer(page).getByRole('button', { name: 'Deshacer' }).click();
        assert.equal(await lyrics(page), SHEET);
        assert.equal(await title(page), '');
        pass('"Deshacer" gives back what was pasted and takes off the title the paste filled');
    }

    // ----- the title the person already wrote is kept -----
    {
        const page = await newSong();
        await page.getByLabel('Título').fill('Mi título');
        await paste(page, 'ENTRADA: Otro título\n\nC            G\nCaminamos con alegría, Señor,\n');
        await page.getByText('2 acordes convertidos').waitFor();
        assert.equal(await title(page), 'Mi título', 'a header never takes the place of a title that is written');
        pass('a header does not replace the title the person had already written');
    }

    // ----- a label on its own line -----
    {
        const page = await newSong();
        await paste(page, 'CORO\nC        G\nAleluya, aleluya\n');
        await page.getByText('2 acordes convertidos').waitFor();
        assert.equal(await lyrics(page), '{c: Coro}\n[C]Aleluya, [G]aleluya');
        pass('a label on a line of its own (CORO) becomes {c: Coro}');
    }

    // ----- chords written in capitals, in Latin or with a dash are written in the standard form -----
    {
        const page = await newSong();
        await paste(page, 'SOL      MIm      Sib     A-\nHola amigos de la fe hoy\n');
        await page.getByText('4 acordes convertidos').waitFor();
        assert.equal(await lyrics(page), '[G]Hola amig[Em]os de la [Bb]fe hoy[Am]');
        pass('SOL, MIm, Sib and A- are written as G, Em, Bb and Am');

        const other = await newSong();
        await paste(other, 'FA#   LA-7   DO/MI\nAquí va la letra de prueba hoy\n');
        await other.getByText('3 acordes convertidos').waitFor();
        assert.equal(await lyrics(other), '[F#]Aquí v[Am7]a la le[C/E]tra de prueba hoy');
        pass('FA#, LA-7 and DO/MI are written as F#, Am7 and C/E: a sharp, a number and a bass note are kept');
    }

    // ----- an intro of chords with no words under them -----
    {
        const page = await newSong();
        await paste(page, 'C   G   Am\n\nC            G\nCaminamos con alegría, Señor,\n');
        await page.getByText('5 acordes convertidos').waitFor();
        assert.equal(await lyrics(page), '[C] [G] [Am]\n\n[C]Caminamos con [G]alegría, Señor,');
        pass('a line of chords with no words under it stays a line of chords, apart from the stanza that follows');
    }

    // ----- line endings of another system -----
    {
        const page = await newSong();
        await paste(page, 'C            G\r\nCaminamos con alegría, Señor,\r\n');
        await page.getByText('2 acordes convertidos').waitFor();
        const written = await lyrics(page);
        assert.equal(written, '[C]Caminamos con [G]alegría, Señor,');
        assert.ok(!written.includes('\r'), 'no carriage return is kept');
        pass('a sheet with Windows line endings is converted the same, with none of them left');
    }

    // ----- what is already ChordPro, or plain, is not touched -----
    {
        const page = await newSong();
        await paste(page, '[C]Hola [G]mundo\nSigue la letra\n');
        await page.waitForTimeout(300);
        assert.equal(await offer(page).isVisible(), false, 'a text that is already ChordPro is not converted');
        assert.equal(await page.getByText(/acordes? convertidos?/).count(), 0);
        pass('a text that already has its chords in brackets is left to the browser: nothing is converted and nothing is offered');
    }

    // ----- around a selection, and in the middle of a text -----
    {
        const page = await newSong();
        await page.getByLabel('Letra con acordes').fill('Antes\nXXXX\nDespués');
        await page.getByLabel('Letra con acordes').evaluate((element) => {
            const area = element as HTMLTextAreaElement;
            const at = area.value.indexOf('XXXX');
            area.setSelectionRange(at, at + 4);
        });
        const SHEET = 'C            G\nCaminamos con alegría, Señor,\n';
        await paste(page, SHEET);
        await page.getByText('2 acordes convertidos').waitFor();
        assert.equal(await lyrics(page), 'Antes\n[C]Caminamos con [G]alegría, Señor,\nDespués', 'the selection is replaced, the lines around it are kept');
        await offer(page).getByRole('button', { name: 'Deshacer' }).click();
        assert.equal(await lyrics(page), 'Antes\n' + SHEET + '\nDespués', 'the way back puts what was pasted where the selection was, as a plain paste would');
        pass('pasting over a selection replaces only the selection, and "Deshacer" leaves what was pasted in its place');

        const middle = await newSong();
        await middle.getByLabel('Letra con acordes').fill('Primera línea\n\nÚltima línea');
        await middle.getByLabel('Letra con acordes').evaluate((element) => {
            const area = element as HTMLTextAreaElement;
            const at = area.value.indexOf('\n\n') + 1;
            area.setSelectionRange(at, at);
        });
        await paste(middle, SHEET);
        await middle.getByText('2 acordes convertidos').waitFor();
        assert.equal(await lyrics(middle), 'Primera línea\n[C]Caminamos con [G]alegría, Señor,\nÚltima línea');
        pass('pasting on the empty line between two lines puts the converted lines there, and the lines around are kept');
    }

    // ----- once the person edits, the way back is gone -----
    {
        const page = await newSong();
        await paste(page, 'C            G\nCaminamos con alegría, Señor,\n');
        await page.getByText('2 acordes convertidos').waitFor();
        await page.getByLabel('Letra con acordes').press('End');
        for (const key of [' ', 'a', 'm']) {
            await page.keyboard.press(key);
        }
        await offer(page).waitFor({ state: 'hidden' });
        assert.match(await lyrics(page), /\[C\]Caminamos con \[G\]alegría, Señor, am$/);
        pass('the offer to go back is for the paste just made: after the person types, it is gone and the text stays as typed');
    }

    assert.deepEqual(problems, [], 'no uncaught errors');
    pass('no uncaught errors');
} finally {
    await browser.close();
    server.stop();
}
console.log(`\n${count()} checks passed`);
