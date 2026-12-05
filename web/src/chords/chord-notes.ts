/**
 * What a chord name is made of: the notes it stands for. Pure. The diagrams are built from this, never looked up in a list,
 * so any chord the chord builder can write (and the common ways of typing the same thing by hand) has one. A name that is not
 * a chord, or has a piece this does not know, gives `null`: better no diagram than a false one.
 */

export interface ChordNote {
    /** 0 = C … 11 = B */
    pc: number;
    /** The degree it plays in the chord: "1", "3", "b3", "5", "b7", "9"… ("5" only when it is the natural fifth) */
    degree: string;
}

export interface ParsedChord {
    root: number;
    /** The note of the slash ("C/E"), or null */
    bass: number | null;
    /** The root first, then the rest in order of degree. No two have the same `pc` */
    notes: ChordNote[];
}

const LETTER: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const mod12 = (n: number): number => ((n % 12) + 12) % 12;

function readNote(text: string): { pc: number; rest: string } | null {
    const letter = LETTER[text.charAt(0)];
    if (letter === undefined) {
        return null;
    }
    let pc = letter;
    let used = 1;
    for (let c = text.charAt(used); c === '#' || c === 'b'; c = text.charAt(used)) {
        pc += c === '#' ? 1 : -1;
        used += 1;
    }
    return { pc: mod12(pc), rest: text.slice(used) };
}

/** One piece of a suffix: the longest first, so "maj7" is not "m" + "aj7" */
const PIECES: [RegExp, string][] = [
    [/^(maj|M(?!in))/, 'maj'], [/^(min|m|-)/, 'min'], [/^(dim|°|o)/, 'dim'], [/^(aug|\+)/, 'aug'],
    [/^sus2/, 'sus2'], [/^sus4?/, 'sus4'], [/^add(9|11|13)/, 'add'], [/^add2/, 'add2'], [/^add4/, 'add4'],
    [/^(13|11|9|7|6|5)/, 'number'], [/^(b5|#5|b9|#9|#11|b13)/, 'alt'],
];

/**
 * "Am7" → A, C, E, G. English notation only (the editor and the importer store chords that way).
 * Null for anything that is not a chord ("N.C.", "x2", "Hm") or has a suffix this does not understand.
 */
export function parseChord(name: string): ParsedChord | null {
    const text = name.trim().replace(/[()]/g, '');
    const slash = text.search(/\/(?![69]$)/);
    const main = slash === -1 ? text : text.slice(0, slash);
    const root = readNote(main);
    if (root === null) {
        return null;
    }
    let bass: number | null = null;
    if (slash !== -1) {
        const read = readNote(text.slice(slash + 1));
        if (read === null || read.rest !== '') {
            return null;
        }
        bass = read.pc;
    }

    let minor = false;
    let dim = false;
    let aug = false;
    let sus: 'sus2' | 'sus4' | null = null;
    let major7 = false;
    let top = 0;
    let six = false;
    let sixNine = false;
    let power = false;
    const adds: number[] = [];
    const alterations: string[] = [];
    // "6/9" and "69" are the same chord; the slash was already told apart from a bass above
    let rest = root.rest.replace('6/9', '69');
    if (rest.includes('69')) {
        sixNine = true;
        six = true;
        rest = rest.replace('69', '');
    }
    while (rest !== '') {
        const piece = PIECES.map(([pattern, kind]) => ({ found: pattern.exec(rest), kind })).find((p) => p.found !== null);
        if (piece === undefined || piece.found === null) {
            return null;
        }
        const token = piece.found[0];
        rest = rest.slice(token.length);
        if (piece.kind === 'maj') {
            major7 = true;
        } else if (piece.kind === 'min') {
            minor = true;
        } else if (piece.kind === 'dim') {
            dim = true;
        } else if (piece.kind === 'aug') {
            aug = true;
        } else if (piece.kind === 'sus2' || piece.kind === 'sus4') {
            sus = piece.kind;
        } else if (piece.kind === 'add') {
            adds.push({ 9: 2, 11: 5, 13: 9 }[Number(piece.found[1])] ?? 2);
        } else if (piece.kind === 'add2') {
            adds.push(2);
        } else if (piece.kind === 'add4') {
            adds.push(5);
        } else if (piece.kind === 'alt') {
            alterations.push(token);
        } else if (token === '6') {
            six = true;
        } else if (token === '5') {
            power = true;
        } else {
            top = Math.max(top, Number(token));
        }
    }

    const notes: ChordNote[] = [{ pc: root.pc, degree: '1' }];
    const add = (interval: number, degree: string): void => {
        const pc = mod12(root.pc + interval);
        if (!notes.some((note) => note.pc === pc)) {
            notes.push({ pc, degree });
        }
    };
    const flat5 = alterations.includes('b5') || dim;
    const sharp5 = alterations.includes('#5') || aug;
    if (power) {
        add(7, '5');
        return { root: root.pc, bass, notes };
    }
    if (sus === 'sus2') {
        add(2, '2');
    } else if (sus === 'sus4') {
        add(5, '4');
    } else {
        add(minor || dim ? 3 : 4, minor || dim ? 'b3' : '3');
    }
    if (flat5) {
        add(6, 'b5');
    } else if (sharp5) {
        add(8, '#5');
    } else {
        add(7, '5');
    }
    if (six) {
        add(9, '6');
    }
    if (top >= 7) {
        // A diminished seventh is the one that is a sixth in disguise; "maj" makes the seventh major
        add(dim && !major7 ? 9 : major7 ? 11 : 10, dim && !major7 ? 'bb7' : major7 ? '7' : 'b7');
    }
    if (top >= 9) {
        add(2, '9');
    }
    if (top === 11) {
        add(5, '11');
    }
    if (top >= 13) {
        add(9, '13');
    }
    if (sixNine) {
        add(2, '9');
    }
    for (const interval of adds) {
        add(interval, interval === 2 ? '9' : interval === 5 ? '11' : '13');
    }
    if (alterations.includes('b9')) {
        add(1, 'b9');
    }
    if (alterations.includes('#9')) {
        add(3, '#9');
    }
    if (alterations.includes('#11')) {
        add(6, '#11');
    }
    if (alterations.includes('b13')) {
        add(8, 'b13');
    }
    return { root: root.pc, bass, notes };
}
