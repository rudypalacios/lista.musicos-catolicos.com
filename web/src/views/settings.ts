import { transpose, type Notation } from 'mc-chordpro/chordpro/chord';
import { parse } from 'mc-chordpro/chordpro/parser';
import { sheetHtml } from 'mc-chordpro/chordpro/sheet';
import type { App } from '../app.ts';
import { h, link, setSheet } from '../dom.ts';
import type { ColumnMode } from '../fit.ts';
import type { Instrument } from '../chords/fingering.ts';
import { INSTRUMENTS } from '../chords/instruments.ts';
import { readColumns, readFit, readInstruments, readKeepAwake, readNotation, saveColumns, saveFit, saveInstruments, saveKeepAwake, saveLyricColor, saveNotation } from '../prefs.ts';
import { applyReadingColors, chosenReadingColors, paintReadingColors, READING_COLORS } from '../settings.ts';
import { paths } from '../router.ts';
import { showToast } from '../toast.ts';
import { accountCard, deleteZone } from './account-card.ts';
import type { Account, Navigate, View } from './types.ts';

/** Invented lyrics: enough to see the colour and the notation */
const SAMPLE = '[C]Abrimos la [G]puerta de [Am]casa\n[F]Entra, her[G]mano, ven';

/**
 * The settings: how chords are named, the colours of the lyrics and chords, the instruments whose chord diagrams are shown and whether
 * the screen stays on follow the account to every device (`account-settings.ts`); whether the song fits the screen and how many columns
 * stay on each device (a tablet on a stand wants other things than a phone). They apply at once.
 */
export function settingsView(data: App, account: Account, navigate: Navigate): View {
    const forAccount = account.email !== null;
    /** A setting that follows the account says so; a guest has no account, and the two device ones never leave it */
    const saved = (follows = false): void => void showToast(follows && forAccount ? 'Ajuste guardado en tu cuenta' : 'Ajuste guardado en este dispositivo');

    /** A group of radio buttons that saves the chosen value as soon as it changes */
    const choice = <T extends string>(
        name: string,
        legend: string,
        current: T,
        options: readonly { value: T; label: string }[],
        save: (value: T) => void,
        follows = false,
    ): HTMLElement => {
        const set = h('fieldset', { class: 'choice' }, h('legend', {}, legend));
        for (const option of options) {
            const input = h('input', { type: 'radio', name, value: option.value });
            input.checked = option.value === current;
            input.addEventListener('change', () => {
                save(option.value);
                saved(follows);
            });
            const label = h('label', { class: 'choice__option' }, input);
            label.append(option.label);
            set.append(label);
        }

        return set;
    };

    const sample = h('div', { class: 'song-sheet settings__sample', 'aria-label': 'Ejemplo' });
    const chords: HTMLElement[] = [];
    const drawSample = (notation: Notation): void => {
        for (const chord of chords) {
            chord.textContent = transpose(chord.dataset['chord'] ?? '', 0, notation);
        }
    };
    setSheet(sample, sheetHtml(parse(SAMPLE)));
    chords.push(...Array.from(sample.querySelectorAll<HTMLElement>('.ch[data-chord]')));

    /**
     * The colours: one card per pair, each with a sample drawn in its own colours (a circle of one colour would say
     * nothing about how the chords read against the lyrics), and it saves as soon as it is touched.
     */
    const readingChoice = (): HTMLElement => {
        const set = h('fieldset', { class: 'choice' }, h('legend', {}, 'Colores de lectura'),
            h('p', { class: 'muted' }, 'La letra y los acordes, ya combinados para que se lean bien. En papel siempre salen en negro y rojo.'));
        for (const colors of READING_COLORS) {
            const input = h('input', { type: 'radio', name: 'reading', value: colors.id });
            input.checked = colors.id === chosenReadingColors().id;
            input.addEventListener('change', () => {
                saveLyricColor(colors.id);
                applyReadingColors();
                saved(true);
            });
            const demo = h('span', { class: 'pair__sample', 'aria-hidden': 'true' },
                h('span', { class: 'pair__chords' }, ...['C', 'G', 'Am'].map((name) => {
                    const chord = h('span', { 'data-chord': name }, name);
                    chords.push(chord);

                    return chord;
                })),
                h('span', { class: 'pair__lyrics' }, 'Abrimos la puerta de casa'));
            paintReadingColors(demo, colors, true);
            set.append(h('label', { class: 'pair' }, input, h('span', { class: 'pair__body' }, h('span', { class: 'pair__name' }, colors.label), demo)));
        }

        return set;
    };
    const readingColors = readingChoice();
    drawSample(readNotation());

    const fit = h('input', { type: 'checkbox', id: 'setting-fit' });
    fit.checked = readFit();
    fit.addEventListener('change', () => {
        saveFit(fit.checked);
        saved();
    });

    const awake = h('input', { type: 'checkbox', id: 'setting-awake' });
    awake.checked = readKeepAwake();
    awake.addEventListener('change', () => {
        saveKeepAwake(awake.checked);
        saved(true);
    });

    /** The instruments whose chord diagrams are shown: at least one stays on, or touching a chord would show nothing */
    const instruments = h('fieldset', { class: 'choice' }, h('legend', {}, 'Instrumentos'),
        h('p', { class: 'muted' }, 'Al tocar un acorde de la letra se ve cómo se toca en los instrumentos que actives aquí.'));
    const boxes: { id: Instrument; box: HTMLInputElement }[] = [];
    for (const instrument of INSTRUMENTS) {
        const box = h('input', { type: 'checkbox', value: instrument.id });
        box.checked = readInstruments().includes(instrument.id);
        box.addEventListener('change', () => {
            const on = boxes.filter((other) => other.box.checked).map((other) => other.id);
            if (on.length === 0) {
                box.checked = true;
                void showToast('Deja al menos un instrumento activo');

                return;
            }
            saveInstruments(on);
            saved(true);
        });
        boxes.push({ id: instrument.id, box });
        const label = h('label', { class: 'choice__option' }, box);
        label.append(instrument.label);
        instruments.append(label);
    }

    const element = h(
        'div',
        { class: 'page settings' },
        h('h2', { class: 'sr-only' }, 'Ajustes'),
        accountCard(data, account),
        h('p', { class: 'muted' }, forAccount
            ? 'Se guardan en tu cuenta y valen en todos tus dispositivos, menos los dos últimos, que son de cada dispositivo. Se aplican al momento.'
            : 'Se guardan en este dispositivo y se aplican al momento. Si creas una cuenta, valdrán en todos tus dispositivos.'),
        sample,
        choice<Notation>('notation', 'Nombre de los acordes', readNotation(), [
            { value: 'latin', label: 'Do, Re, Mi' },
            { value: 'english', label: 'C, D, E' },
        ], (value) => {
            saveNotation(value);
            drawSample(value);
        }, true),
        readingColors,
        instruments,
        h('div', { class: 'choice' }, h('label', { class: 'choice__option', for: 'setting-awake' }, awake, 'Mantener la pantalla encendida al leer o cantar un canto')),
        h('div', { class: 'choice' }, h('label', { class: 'choice__option', for: 'setting-fit' }, fit, 'Ajustar la letra a la pantalla (solo en este dispositivo)')),
        choice<ColumnMode>('columns', 'Columnas en pantallas anchas (solo en este dispositivo)', readColumns(), [
            { value: 'auto', label: 'Automático (las que necesite el canto)' },
            { value: 'one', label: 'Siempre una' },
            { value: 'two', label: 'Siempre dos' },
        ], saveColumns),
        h('p', { class: 'muted help-link' }, link(paths.install(), 'Cómo instalar la app en el iPad o el teléfono')),
        h('p', { class: 'muted help-link' }, h('a', { href: paths.privacy(), target: '_blank', rel: 'noopener' }, 'Cómo se usan tus datos')),
        ...(account.email === null ? [] : [deleteZone(navigate)]),
    );

    return { element };
}
