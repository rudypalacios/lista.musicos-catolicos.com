import { transpose, type Notation } from 'mc-chordpro/chordpro/chord';
import { parse } from 'mc-chordpro/chordpro/parser';
import { sheetHtml } from 'mc-chordpro/chordpro/sheet';
import { h, link, setSheet } from '../dom.ts';
import type { ColumnMode } from '../fit.ts';
import { icon, type IconName } from '../icons.ts';
import type { Instrument } from '../chords/fingering.ts';
import { INSTRUMENTS } from '../chords/instruments.ts';
import {
    readColumns, readDiagrams, readFit, readInstruments, readKeepAwake, readNotation, saveColumns, saveDiagrams, saveFit, saveInstruments,
    saveKeepAwake, saveLyricColor, saveNotation,
} from '../prefs.ts';
import { paths } from '../router.ts';
import { SECTION_INFO, type SettingsSection } from '../settings-index.ts';
import { applyReadingColors, chosenReadingColors, paintReadingColors, READING_COLORS } from '../settings.ts';
import { showToast } from '../toast.ts';

/** Invented lyrics: enough to see the colour and the notation */
const SAMPLE = '[C]Abrimos la [G]puerta de [Am]casa\n[F]Entra, her[G]mano, ven';

const INSTRUMENT_GLYPHS: Record<Instrument, IconName> = { guitar: 'guitar', ukulele: 'ukulele', piano: 'piano', mandolin: 'mandolin', banjo: 'banjo' };

/** What a category screen needs from the page around it */
export interface SectionContext {
    /** Whether there is an account: what follows it says so, and a guest's says it is only this device */
    forAccount: boolean;
    /** Called after any setting changes, so the summaries of the index follow */
    changed: () => void;
}

/**
 * The line over a block of settings that says where it lives (the owner asked for it in the mockup, 2026-12-05): with the account it is
 * the same on every device; the rest stays on this one. A guest has no account, so all of it is this device's.
 */
function group(kind: 'account' | 'device', context: SectionContext, ...children: (HTMLElement | null)[]): HTMLElement {
    const [name, where] = kind === 'device'
        ? ['Solo este dispositivo', 'no se sincroniza']
        : context.forAccount
            ? ['En tu cuenta', 'se sincroniza con todos tus dispositivos']
            : ['En este dispositivo', 'con una cuenta valdría en todos tus dispositivos'];

    return h('section', { class: 'sgroup' },
        h('h4', { class: 'sgroup__head' }, name, h('span', {}, ` · ${where}`)),
        ...children.filter((child): child is HTMLElement => child !== null));
}

/** What the toast says after a change: where it was kept */
const saved = (context: SectionContext, follows: boolean): void => {
    void showToast(follows && context.forAccount ? 'Ajuste guardado en tu cuenta' : 'Ajuste guardado en este dispositivo');
    context.changed();
};

/** A row with a switch at its right: the whole row is the label, so the target is big */
function switchRow(id: string, label: string, note: string | null, checked: boolean, onChange: (on: boolean) => void, leading?: SVGSVGElement): { row: HTMLElement; input: HTMLInputElement } {
    const input = h('input', { type: 'checkbox', role: 'switch', class: 'switch', id: `setting-${id}` });
    input.checked = checked;
    input.addEventListener('change', () => onChange(input.checked));
    const text = h('span', { class: 'srow__text' }, h('span', { class: 'srow__label' }, label), ...(note === null ? [] : [h('small', { class: 'muted' }, note)]));
    const row = h('label', { class: 'srow', 'data-setting': id, for: `setting-${id}` }, ...(leading === undefined ? [] : [h('span', { class: 'srow__icon' }, leading)]), text, input);

    return { row, input };
}

/** A segmented control: radios that look like a row of buttons (a few short options) and save as soon as one is chosen */
function segmented<T extends string>(id: string, label: string, current: T, options: readonly { value: T; label: string }[], save: (value: T) => void): HTMLElement {
    // A radiogroup, not a fieldset: a legend cannot sit on the same row as the control
    const set = h('div', { class: 'srow srow--seg', role: 'radiogroup', 'aria-labelledby': `label-${id}`, 'data-setting': id }, h('span', { id: `label-${id}`, class: 'srow__label' }, label));
    const control = h('div', { class: 'segctl' });
    for (const option of options) {
        const input = h('input', { type: 'radio', name: id, value: option.value });
        input.checked = option.value === current;
        input.addEventListener('change', () => save(option.value));
        control.append(h('label', { class: 'segctl__option' }, input, h('span', {}, option.label)));
    }
    set.append(control);

    return set;
}

function lectura(context: SectionContext): HTMLElement[] {
    const sample = h('div', { class: 'song-sheet settings__sample', 'aria-label': 'Ejemplo' });
    const chords: HTMLElement[] = [];
    const drawSample = (notation: Notation): void => {
        for (const chord of chords) {
            chord.textContent = transpose(chord.dataset['chord'] ?? '', 0, notation);
        }
    };
    setSheet(sample, sheetHtml(parse(SAMPLE)));
    chords.push(...Array.from(sample.querySelectorAll<HTMLElement>('.ch[data-chord]')));

    // One card per pair, each with a sample drawn in its own colours (a circle of one colour would say nothing about how the
    // chords read against the lyrics); it saves as soon as it is touched.
    const colors = h('fieldset', { class: 'choice', 'data-setting': 'colores' }, h('legend', {}, 'Colores de lectura'),
        h('p', { class: 'muted' }, 'La letra y los acordes, ya combinados para que se lean bien. En papel siempre salen en negro y rojo.'));
    const pairs = h('div', { class: 'pairs' });
    for (const pair of READING_COLORS) {
        const input = h('input', { type: 'radio', name: 'reading', value: pair.id });
        input.checked = pair.id === chosenReadingColors().id;
        input.addEventListener('change', () => {
            saveLyricColor(pair.id);
            applyReadingColors();
            saved(context, true);
        });
        const demo = h('span', { class: 'pair__sample', 'aria-hidden': 'true' },
            h('span', { class: 'pair__chords' }, ...['C', 'G', 'Am'].map((name) => {
                const chord = h('span', { 'data-chord': name }, name);
                chords.push(chord);

                return chord;
            })),
            h('span', { class: 'pair__lyrics' }, 'Abrimos la puerta de casa'));
        paintReadingColors(demo, pair, true);
        pairs.append(h('label', { class: 'pair' }, input, h('span', { class: 'pair__body' }, h('span', { class: 'pair__name' }, pair.label), demo)));
    }
    colors.append(pairs);
    drawSample(readNotation());

    const notation = segmented<Notation>('notacion', 'Nombre de los acordes', readNotation(), [
        { value: 'latin', label: 'Do, Re, Mi' },
        { value: 'english', label: 'C, D, E' },
    ], (value) => {
        saveNotation(value);
        drawSample(value);
        saved(context, true);
    });

    return [group('account', context, sample, notation, colors)];
}

function instrumentos(context: SectionContext): HTMLElement[] {
    const rows: { id: Instrument; input: HTMLInputElement }[] = [];
    const list = h('div', { class: 'srows', 'data-setting': 'instrumentos' });
    const setDimmed = (on: boolean): void => {
        list.classList.toggle('is-off', !on);
        for (const row of rows) {
            row.input.disabled = !on;
        }
    };
    const master = switchRow('diagramas', 'Mostrar diagramas',
        'Al tocar un acorde de la letra se abre su diagrama. Apagado, no aparece en ninguna parte de la app.', readDiagrams(), (on) => {
            saveDiagrams(on);
            setDimmed(on);
            saved(context, true);
        });
    master.row.classList.add('srow--master');

    // At least one stays on, or touching a chord would show nothing
    for (const instrument of INSTRUMENTS) {
        const { row, input } = switchRow(`instrumento-${instrument.id}`, instrument.label, null, readInstruments().includes(instrument.id), () => {
            const on = rows.filter((other) => other.input.checked).map((other) => other.id);
            if (on.length === 0) {
                input.checked = true;
                void showToast('Deja al menos un instrumento activo');

                return;
            }
            saveInstruments(on);
            saved(context, true);
        }, icon(INSTRUMENT_GLYPHS[instrument.id], 22));
        rows.push({ id: instrument.id, input });
        list.append(row);
    }
    setDimmed(readDiagrams());

    return [group('account', context,
        master.row,
        h('h4', { class: 'sgroup__sub' }, 'Diagramas en estos instrumentos'),
        list,
        h('p', { class: 'muted' }, 'Con los diagramas apagados, los instrumentos quedan atenuados y se conservan para cuando los enciendas.'))];
}

function pantalla(context: SectionContext): HTMLElement[] {
    const awake = switchRow('encendida', 'Mantener la pantalla encendida', 'Al leer o cantar un canto', readKeepAwake(), (on) => {
        saveKeepAwake(on);
        saved(context, true);
    });
    const fit = switchRow('ajustar', 'Ajustar la letra a la pantalla', null, readFit(), (on) => {
        saveFit(on);
        saved(context, false);
    });
    const columns = segmented<ColumnMode>('columnas', 'Columnas', readColumns(), [
        { value: 'auto', label: 'Auto' },
        { value: 'one', label: 'Una' },
        { value: 'two', label: 'Dos' },
    ], (value) => {
        saveColumns(value);
        saved(context, false);
    });

    return [
        group('account', context, awake.row),
        group('device', context, fit.row, columns, h('p', { class: 'muted' }, 'Automático: una columna en el teléfono y dos en una pantalla ancha, según lo que el canto necesite. Dos o Una las fuerzan en cualquier dispositivo.')),
    ];
}

function ayuda(): HTMLElement[] {
    const row = (id: string, label: string, anchor: HTMLAnchorElement): HTMLElement => {
        anchor.className = 'srow srow--link';
        anchor.replaceChildren(h('span', { class: 'srow__label' }, label), icon('chevron-right', 20));
        anchor.dataset['setting'] = id;

        return anchor;
    };
    const privacy = h('a', { href: paths.privacy(), target: '_blank', rel: 'noopener' });

    return [h('section', { class: 'sgroup' },
        row('instalar', 'Cómo instalar la app en el iPad o el teléfono', link(paths.install(), '')),
        row('privacidad', 'Cómo se usan tus datos', privacy))];
}

/** The screen of one category: its title and what is in it */
export function sectionBody(section: SettingsSection, context: SectionContext): HTMLElement {
    const parts = section === 'lectura' ? lectura(context) : section === 'instrumentos' ? instrumentos(context) : section === 'pantalla' ? pantalla(context) : ayuda();

    return h('section', { class: 'settings__detail', 'aria-labelledby': 'settings-title' }, h('h3', { id: 'settings-title', class: 'settings__title' }, SECTION_INFO[section].title), ...parts);
}
