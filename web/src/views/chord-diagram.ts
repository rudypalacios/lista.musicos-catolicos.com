import { transpose, type Notation } from 'mc-chordpro/chordpro/chord';
import { INSTRUMENTS } from '../chords/instruments.ts';
import { diagramsOf, type Diagram, type FrettedDiagram, type Fingering, type Instrument, type PianoDiagram } from '../chords/fingering.ts';
import { h } from '../dom.ts';
import { icon } from '../icons.ts';
import { readInstrumentTab, readInstruments, saveInstrumentTab } from '../prefs.ts';
import { createSheet, sheetHead } from './sheet.ts';

const SVG = 'http://www.w3.org/2000/svg';

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attributes: Record<string, string | number>, ...children: SVGElement[]): SVGElementTagNameMap[K] {
    const element = document.createElementNS(SVG, tag);
    for (const [name, value] of Object.entries(attributes)) {
        element.setAttribute(name, String(value));
    }
    element.append(...children);

    return element;
}

const FRETS = 4;
const GRID_X = 14;
const GRID_Y = 18;
const TOP = 26;

/** One fingering of a fretted instrument, drawn with the colour of the chords of the lyrics (so it follows the reading colours) */
export function drawFingering(fingering: Fingering, strings: number): SVGElement {
    const left = 26;
    const width = left + (strings - 1) * GRID_X + 16;
    const height = TOP + FRETS * GRID_Y + 12;
    const root = svg('svg', { viewBox: `0 0 ${width} ${height}`, class: 'chord-dia__fretboard', 'aria-hidden': 'true' });
    const x = (string: number): number => left + string * GRID_X;
    for (let line = 0; line <= FRETS; line += 1) {
        const nut = line === 0 && fingering.base === 1;
        root.append(svg('line', { x1: x(0), x2: x(strings - 1), y1: TOP + line * GRID_Y, y2: TOP + line * GRID_Y, class: nut ? 'chord-dia__nut' : 'chord-dia__line' }));
    }
    for (let string = 0; string < strings; string += 1) {
        root.append(svg('line', { x1: x(string), x2: x(string), y1: TOP, y2: TOP + FRETS * GRID_Y, class: 'chord-dia__line' }));
    }
    if (fingering.base > 1) {
        const label = svg('text', { x: left - 9, y: TOP + GRID_Y * 0.7, class: 'chord-dia__base', 'text-anchor': 'end' });
        label.textContent = String(fingering.base);
        root.append(label);
    }
    const centre = (fret: number): number => TOP + (fret - fingering.base + 0.5) * GRID_Y;
    if (fingering.barre !== null) {
        const { fret, from, to } = fingering.barre;
        root.append(svg('rect', { x: x(from) - 6, y: centre(fret) - 6, width: x(to) - x(from) + 12, height: 12, rx: 6, class: 'chord-dia__dot' }));
    }
    fingering.frets.forEach((fret, string) => {
        if (fret < 0) {
            const cx = x(string);
            const cy = TOP - 11;
            root.append(svg('path', { d: `M${cx - 3.5} ${cy - 3.5}l7 7M${cx + 3.5} ${cy - 3.5}l-7 7`, class: 'chord-dia__mute' }));
        } else if (fret === 0) {
            root.append(svg('circle', { cx: x(string), cy: TOP - 11, r: 4, class: 'chord-dia__open' }));
        } else if (fingering.barre === null || fret !== fingering.barre.fret || string < fingering.barre.from || string > fingering.barre.to) {
            root.append(svg('circle', { cx: x(string), cy: centre(fret), r: 6, class: 'chord-dia__dot' }));
        }
    });

    return root;
}

const WHITE = [0, 2, 4, 5, 7, 9, 11];
const BLACK_AFTER = [0, 2, 5, 7, 9];
const OCTAVES = 2;

/** The keys of two octaves from C, the ones of the chord filled; the slash bass is ringed in the first octave */
export function drawPiano(piano: PianoDiagram): SVGElement {
    const keyWidth = 16;
    const whites = OCTAVES * 7;
    const root = svg('svg', { viewBox: `0 0 ${whites * keyWidth} 84`, class: 'chord-dia__keys', 'aria-hidden': 'true' });
    const pressed = new Set(piano.keys);
    const whiteX = (note: number): number => (Math.floor(note / 12) * 7 + WHITE.indexOf(note % 12)) * keyWidth;
    for (let octave = 0; octave < OCTAVES; octave += 1) {
        for (const pc of WHITE) {
            root.append(svg('rect', { x: whiteX(octave * 12 + pc), y: 1, width: keyWidth, height: 80, class: pressed.has(octave * 12 + pc) ? 'chord-dia__key is-on' : 'chord-dia__key' }));
        }
    }
    for (let octave = 0; octave < OCTAVES; octave += 1) {
        for (const pc of BLACK_AFTER) {
            const note = octave * 12 + pc + 1;
            root.append(svg('rect', { x: whiteX(octave * 12 + pc) + keyWidth * 0.68, y: 1, width: keyWidth * 0.64, height: 48, class: pressed.has(note) ? 'chord-dia__key chord-dia__key--black is-on' : 'chord-dia__key chord-dia__key--black' }));
        }
    }
    if (piano.bass !== null) {
        const black = !WHITE.includes(piano.bass);
        const cx = black ? whiteX(piano.bass - 1) + keyWidth : whiteX(piano.bass) + keyWidth / 2;
        root.append(svg('circle', { cx, cy: black ? 40 : 72, r: 4, class: 'chord-dia__bass' }));
    }

    return root;
}

/** The names of the notes of a chord in the notation the person reads: "Sol · Si · Re" */
export function noteNames(pcs: readonly number[], notation: Notation): string {
    const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];

    return pcs.map((pc) => transpose(names[pc] ?? 'C', 0, notation)).join(' · ');
}

const DEGREE_NAMES: Record<string, string> = { '5': 'la quinta', '9': 'la novena', '11': 'la oncena' };

/** Says what a fingering leaves out, for the caption: "Sin la quinta" */
export function omittedText(omitted: readonly string[]): string {
    return omitted.length === 0 ? '' : `Sin ${omitted.map((degree) => DEGREE_NAMES[degree] ?? degree).join(' ni ')}`;
}

export interface ChordSheet {
    /** The layer to put in the page (it covers the window) */
    element: HTMLElement;
    /** Shows the chord (`stored`, in English notation: already in the key on screen) in the notation shown, beside the chord that was touched */
    show: (stored: string, notation: Notation, trigger: Element) => void;
    dispose: () => void;
}

/**
 * What a chord looks like on the instruments the person turned on: a sheet from the bottom on a phone, a window beside the chord from
 * 900px (`createSheet` anchored), with a tab per instrument when there is more than one. Built from the chord's notes, so a chord
 * with no known diagram says so instead of drawing something false.
 */
export function createChordSheet(): ChordSheet {
    const sheet = createSheet('Diagrama del acorde', undefined, { anchored: true });
    sheet.element.classList.add('sheet-layer--window');
    let current = { stored: '', notation: 'latin' as Notation };
    let tab: Instrument | null = null;
    let variant = 0;

    const fill = (): void => {
        const instruments = readInstruments();
        const title = transpose(current.stored, 0, current.notation);
        const found = diagramsOf(current.stored, instruments);
        if (found === null) {
            sheet.body.replaceChildren(
                sheetHead(title),
                h('p', { class: 'chord-dia__none' }, 'No reconozco este acorde, así que no hay diagrama. Revisa cómo está escrito.'),
            );

            return;
        }
        const names = noteNames(found.notes.map((note) => note.pc), current.notation);
        const available = found.diagrams.map((diagram) => (diagram.kind === 'piano' ? 'piano' : diagram.instrument));
        if (tab === null || !available.includes(tab)) {
            const last = readInstrumentTab();
            tab = last !== null && available.includes(last) ? last : (available[0] ?? null);
        }
        const body: HTMLElement[] = [sheetHead(title, `Notas: ${names}`)];
        if (instruments.length > 1) {
            const tabs = h('div', { class: 'chord-dia__tabs', role: 'tablist', 'aria-label': 'Instrumento' });
            for (const instrument of INSTRUMENTS.filter((option) => instruments.includes(option.id))) {
                const selected = instrument.id === tab;
                const button = h('button', { type: 'button', role: 'tab', 'aria-selected': String(selected) }, instrument.label);
                button.addEventListener('click', () => {
                    tab = instrument.id;
                    variant = 0;
                    saveInstrumentTab(instrument.id);
                    fill();
                });
                tabs.append(button);
            }
            body.push(tabs);
        }
        const shown = found.diagrams.find((diagram: Diagram) => (diagram.kind === 'piano' ? 'piano' : diagram.instrument) === tab);
        if (shown === undefined) {
            body.push(h('p', { class: 'chord-dia__none' }, 'Este acorde no se puede tocar en este instrumento con una forma sencilla.'));
        } else if (shown.kind === 'piano') {
            body.push(h('div', { class: 'chord-dia__figure' }, drawPiano(shown)));
        } else {
            body.push(fretted(shown));
        }
        sheet.body.replaceChildren(...body);
    };

    const fretted = (diagram: FrettedDiagram): HTMLElement => {
        const count = diagram.variants.length;
        variant = Math.min(variant, count - 1);
        const fingering = diagram.variants[variant];
        const strings = fingering?.frets.length ?? 0;
        const step = (by: number): void => {
            variant = (variant + by + count) % count;
            fill();
        };
        const previous = h('button', { type: 'button', class: 'chord-dia__step', 'aria-label': 'Forma anterior' }, icon('chevron-left', 22));
        const next = h('button', { type: 'button', class: 'chord-dia__step', 'aria-label': 'Forma siguiente' }, icon('chevron-right', 22));
        previous.addEventListener('click', () => step(-1));
        next.addEventListener('click', () => step(1));
        const note = omittedText(diagram.omitted);
        const caption = h('div', { class: 'chord-dia__caption' }, count > 1 ? `Forma ${variant + 1} de ${count}` : 'Forma 1 de 1');
        if (note !== '') {
            caption.append(h('span', {}, note));
        }

        return h(
            'div',
            { class: 'chord-dia__fretted' },
            h('div', { class: 'chord-dia__figure' }, ...(fingering === undefined ? [] : [drawFingering(fingering, strings)])),
            h('div', { class: 'chord-dia__nav' }, ...(count > 1 ? [previous] : []), caption, ...(count > 1 ? [next] : [])),
        );
    };

    return {
        element: sheet.element,
        show: (stored, notation, trigger) => {
            current = { stored, notation };
            variant = 0;
            fill();
            sheet.open(trigger);
        },
        dispose: () => {
            sheet.release();
            sheet.element.remove();
        },
    };
}
