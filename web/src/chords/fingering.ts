/**
 * The diagram of a chord on an instrument, worked out from the notes of the chord (`chord-notes.ts`): no list of shapes, so every chord
 * that can be written has one. Pure. A fretted instrument gets up to three fingerings, the easiest first; the piano gets its keys.
 */
import { parseChord, type ChordNote, type ParsedChord } from './chord-notes.ts';

export type Instrument = 'guitar' | 'ukulele' | 'piano' | 'mandolin' | 'banjo';
export type FrettedInstrument = Exclude<Instrument, 'piano'>;

/** The open strings as MIDI notes, from the lowest-sounding string to the highest (the ukulele's G is the high one, as it is played) */
const TUNING: Record<FrettedInstrument, readonly number[]> = {
    guitar: [40, 45, 50, 55, 59, 64],
    ukulele: [67, 60, 64, 69],
    mandolin: [55, 62, 69, 76],
    // The four long strings of the open-G banjo; the short drone string has no frets under the fifth and is not drawn
    banjo: [50, 55, 59, 62],
};

const FRETS_SHOWN = 4;
const LAST_WINDOW = 9;
const MAX_FINGERS = 4;
const MAX_VARIANTS = 3;

export interface Fingering {
    /** Per string, left to right as drawn: -1 not played, 0 open, else the fret */
    frets: number[];
    /** The fret the diagram starts at (1 = the nut is drawn) */
    base: number;
    /** A finger laid across strings `from..to` (indexes) at `fret` */
    barre: { fret: number; from: number; to: number } | null;
}

export interface FrettedDiagram {
    kind: 'fretted';
    instrument: FrettedInstrument;
    variants: Fingering[];
    /** Degrees of the chord this shape leaves out ("5", "9"): few strings or no way to reach them */
    omitted: string[];
}

export interface PianoDiagram {
    kind: 'piano';
    /** Keys to press, as semitones above the C below the root's octave start: 0 = C … 22; the chord in close position from its root */
    keys: number[];
    /** The key of the slash bass, played an octave under, or null */
    bass: number | null;
}

export type Diagram = FrettedDiagram | PianoDiagram;

export interface ChordDiagram {
    /** The notes of the chord, root first, for a caption that never fails */
    notes: ChordNote[];
    /** One per instrument asked for that could be drawn; an instrument with no fingering is missing */
    diagrams: Diagram[];
}

const mod12 = (n: number): number => ((n % 12) + 12) % 12;

/** Levels of leaving notes out: nothing, then the natural fifth, then the extensions too */
const OMIT_LEVELS: string[][] = [[], ['5'], ['5', '9', '11']];

function solve(chord: ParsedChord, tuning: readonly number[], omit: string[], bassMatters: boolean): Fingering[] {
    const wanted = chord.notes.filter((note) => !omit.includes(note.degree));
    const wantedPcs = new Set(wanted.map((note) => note.pc));
    const allowed = new Set(chord.notes.map((note) => note.pc));
    // The ukulele's strings are not in order of pitch, so its lowest note is not its bass; the others (guitar above all) are
    const bassPc = bassMatters ? (chord.bass ?? chord.root) : null;
    const found: { fingering: Fingering; score: number }[] = [];

    for (let window = 1; window <= LAST_WINDOW; window += 1) {
        // Per string, what it can do in this window: not play, ring open (near the nut only) or a fret inside the window
        const options = tuning.map((open) => {
            const choices: number[] = [-1];
            if (window <= FRETS_SHOWN && allowed.has(mod12(open))) {
                choices.push(0);
            }
            for (let fret = window; fret < window + FRETS_SHOWN; fret += 1) {
                if (allowed.has(mod12(open + fret))) {
                    choices.push(fret);
                }
            }
            return choices;
        });
        const frets: number[] = [];
        const visit = (string: number): void => {
            if (string === tuning.length) {
                const result = judge(frets, tuning, wantedPcs, bassPc, window);
                if (result !== null) {
                    found.push(result);
                }
                return;
            }
            for (const choice of options[string] ?? []) {
                frets.push(choice);
                visit(string + 1);
                frets.pop();
            }
        };
        visit(0);
    }

    found.sort((a, b) => a.score - b.score);
    // The variants are different places on the neck, not the same shape with a string less: one per position, and no thin ones
    const picked: Fingering[] = [];
    const positions = new Set<number>();
    for (const { fingering } of found) {
        const position = Math.min(...fingering.frets.filter((fret) => fret > 0));
        const strings = fingering.frets.filter((fret) => fret >= 0).length;
        if (positions.has(position) || strings < tuning.length - 2) {
            continue;
        }
        positions.add(position);
        picked.push(fingering);
        if (picked.length === MAX_VARIANTS) {
            break;
        }
    }
    return picked;
}

function judge(
    frets: number[],
    tuning: readonly number[],
    wantedPcs: Set<number>,
    bassPc: number | null,
    window: number,
): { fingering: Fingering; score: number } | null {
    const played = frets.map((fret, string) => ({ fret, string, pitch: (tuning[string] ?? 0) + fret })).filter((p) => p.fret >= 0);
    if (played.length < Math.min(3, tuning.length)) {
        return null;
    }
    const sounding = new Set(played.map((p) => mod12(p.pitch)));
    for (const pc of wantedPcs) {
        if (!sounding.has(pc)) {
            return null;
        }
    }
    const lowest = played.reduce((a, b) => (b.pitch < a.pitch ? b : a));
    if (bassPc !== null && mod12(lowest.pitch) !== bassPc) {
        return null;
    }
    const pressed = played.filter((p) => p.fret > 0);
    if (pressed.length === 0) {
        return null;
    }
    // An open string only rings beside frets near the nut: further up the neck it is not in the shape
    if (played.some((p) => p.fret === 0) && Math.max(...pressed.map((p) => p.fret)) > FRETS_SHOWN) {
        return null;
    }
    // A window is only itself when a finger is on its first fret: otherwise it is the same shape as a later one
    const first = Math.min(...pressed.map((p) => p.fret));
    if (first !== window) {
        return null;
    }
    const atFirst = pressed.filter((p) => p.fret === first);
    let barre: Fingering['barre'] = null;
    if (atFirst.length >= 2) {
        const from = Math.min(...atFirst.map((p) => p.string));
        const to = Math.max(...atFirst.map((p) => p.string));
        const between = frets.slice(from, to + 1);
        // A finger lies flat only over strings that are pressed at its fret or higher
        if (between.every((fret) => fret >= first)) {
            barre = { fret: first, from, to };
        } else {
            // Two strings at the first fret with something looser between them cannot be one finger
            return null;
        }
    }
    const fingers = barre !== null ? pressed.length - atFirst.length + 1 : pressed.length;
    if (fingers > MAX_FINGERS) {
        return null;
    }
    const mutes = frets.filter((fret) => fret < 0).length;
    const firstPlayed = frets.findIndex((fret) => fret >= 0);
    const lastPlayed = frets.length - 1 - [...frets].reverse().findIndex((fret) => fret >= 0);
    // A string not played in the middle of the chord is awkward to strum around: only the ends may be left out cheaply
    const holes = frets.slice(firstPlayed, lastPlayed + 1).filter((fret) => fret < 0).length;
    const span = Math.max(...pressed.map((p) => p.fret)) - first;
    const opens = frets.filter((fret) => fret === 0).length;
    const score = fingers + mutes * 1.5 + holes * 6 + span * 0.5 + window * 0.4 + (barre !== null ? 1.5 : 0) - opens * 0.3;

    const base = Math.max(...pressed.map((p) => p.fret)) <= FRETS_SHOWN ? 1 : first;
    return { fingering: { frets: [...frets], base, barre }, score };
}

function fretted(chord: ParsedChord, instrument: FrettedInstrument): FrettedDiagram | null {
    const tuning = TUNING[instrument];
    for (const omit of OMIT_LEVELS) {
        const variants = solve(chord, tuning, omit, instrument === 'guitar');
        if (variants.length > 0) {
            const present = new Set(chord.notes.map((note) => note.degree));
            return { kind: 'fretted', instrument, variants, omitted: omit.filter((degree) => present.has(degree)) };
        }
    }
    return null;
}

function piano(chord: ParsedChord): PianoDiagram {
    // Close position from the root: every note folded to within an octave above it
    const keys = chord.notes.map((note) => mod12(note.pc - chord.root) + chord.root).sort((a, b) => a - b);
    return { kind: 'piano', keys, bass: chord.bass === null ? null : chord.bass };
}

/**
 * The diagrams of `name` (a chord in English notation) for `instruments`, or null when the name is not a chord this understands.
 */
export function diagramsOf(name: string, instruments: readonly Instrument[]): ChordDiagram | null {
    const chord = parseChord(name);
    if (chord === null) {
        return null;
    }
    const diagrams: Diagram[] = [];
    for (const instrument of instruments) {
        const diagram = instrument === 'piano' ? piano(chord) : fretted(chord, instrument);
        if (diagram !== null) {
            diagrams.push(diagram);
        }
    }
    return { notes: chord.notes, diagrams };
}
