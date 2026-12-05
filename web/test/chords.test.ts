import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseChord } from '../src/chords/chord-notes.ts';
import { diagramsOf, type FrettedDiagram, type Instrument } from '../src/chords/fingering.ts';

const pcs = (name: string): number[] | null => parseChord(name)?.notes.map((note) => note.pc).sort((a, b) => a - b) ?? null;
const C = 0;
const E = 4;
const G = 7;

describe('the notes of a chord', () => {
    it('reads the triads and the sevenths', () => {
        assert.deepEqual(pcs('C'), [0, 4, 7]);
        assert.deepEqual(pcs('Am'), [0, 4, 9]);
        assert.deepEqual(pcs('G7'), [2, 5, 7, 11]);
        assert.deepEqual(pcs('Cmaj7'), [0, 4, 7, 11]);
        assert.deepEqual(pcs('Dm7'), [0, 2, 5, 9]);
        assert.deepEqual(pcs('Bdim'), [2, 5, 11]);
        assert.deepEqual(pcs('Caug'), [0, 4, 8]);
        assert.deepEqual(pcs('Csus4'), [0, 5, 7]);
        assert.deepEqual(pcs('Csus2'), [0, 2, 7]);
        assert.deepEqual(pcs('Cadd9'), [0, 2, 4, 7]);
        assert.deepEqual(pcs('C6'), [0, 4, 7, 9]);
        assert.deepEqual(pcs('C5'), [0, 7]);
    });

    it('reads the bigger ones the builder can make', () => {
        assert.deepEqual(pcs('C9'), [0, 2, 4, 7, 10]);
        assert.deepEqual(pcs('Cmaj9'), [0, 2, 4, 7, 11]);
        assert.deepEqual(pcs('C13'), [0, 2, 4, 7, 9, 10]);
        assert.deepEqual(pcs('C7sus4'), [0, 5, 7, 10]);
        assert.deepEqual(pcs('Cm7b5'), [0, 3, 6, 10]);
        assert.deepEqual(pcs('C6/9'), [0, 2, 4, 7, 9]);
        assert.deepEqual(pcs('C7(b9)'), [0, 1, 4, 7, 10]);
        assert.deepEqual(pcs('F#m'), [1, 6, 9]);
        assert.deepEqual(pcs('Bbmaj7'), [2, 5, 9, 10]);
    });

    it('keeps the bass of a slash chord', () => {
        assert.equal(parseChord('C/E')?.bass, E);
        assert.equal(parseChord('C')?.bass, null);
        assert.equal(parseChord('D/F#')?.bass, 6);
    });

    it('says null for what it cannot read, instead of guessing', () => {
        for (const text of ['', 'N.C.', 'x2', 'Hm', 'Cxyz', 'C/', 'C/H', 'Cm7zz', '|']) {
            assert.equal(parseChord(text), null, text);
        }
    });
});

function fretted(name: string, instrument: Exclude<Instrument, 'piano'>): FrettedDiagram {
    const diagram = diagramsOf(name, [instrument])?.diagrams[0];
    assert.ok(diagram?.kind === 'fretted', `${name} on ${instrument} has a diagram`);

    return diagram;
}

describe('the fingerings', () => {
    it('gives the shapes a guitarist knows first', () => {
        assert.deepEqual(fretted('C', 'guitar').variants[0]?.frets, [-1, 3, 2, 0, 1, 0]);
        assert.deepEqual(fretted('Am', 'guitar').variants[0]?.frets, [-1, 0, 2, 2, 1, 0]);
        assert.deepEqual(fretted('E', 'guitar').variants[0]?.frets, [0, 2, 2, 1, 0, 0]);
        assert.deepEqual(fretted('C', 'ukulele').variants[0]?.frets, [0, 0, 0, 3]);
    });

    it('uses a barre where the chord has no open shape', () => {
        const f = fretted('F', 'guitar').variants[0];
        assert.ok(f !== undefined && f.barre !== null, 'F is a barre');
        assert.equal(f.barre?.fret, 1);
    });

    it('plays every note of every chord on every instrument it draws, with the right bass', () => {
        const names = ['C', 'Dm', 'E7', 'F#m7', 'Bbmaj7', 'G/B', 'A7sus4', 'Cm7b5', 'Dsus2', 'Ebadd9', 'Gdim', 'C/E'];
        const tuning = { guitar: [40, 45, 50, 55, 59, 64], ukulele: [67, 60, 64, 69], mandolin: [55, 62, 69, 76], banjo: [50, 55, 59, 62] };
        for (const name of names) {
            const chord = parseChord(name);
            assert.ok(chord !== null);
            for (const instrument of ['guitar', 'ukulele', 'mandolin', 'banjo'] as const) {
                const diagram = fretted(name, instrument);
                for (const variant of diagram.variants) {
                    const played = variant.frets
                        .map((fret, string) => (fret < 0 ? null : (tuning[instrument][string] ?? 0) + fret))
                        .filter((pitch): pitch is number => pitch !== null);
                    const sounding = new Set(played.map((pitch) => pitch % 12));
                    for (const pc of sounding) {
                        assert.ok(chord.notes.some((note) => note.pc === pc), `${name} ${instrument}: ${pc} is not in the chord`);
                    }
                    if (instrument === 'guitar') {
                        assert.equal(Math.min(...played) % 12, chord.bass ?? chord.root, `${name} ${instrument}: bass`);
                    }
                    for (const note of chord.notes) {
                        if (!diagram.omitted.includes(note.degree)) {
                            assert.ok(sounding.has(note.pc), `${name} ${instrument}: missing ${note.degree}`);
                        }
                    }
                }
            }
        }
    });

    it('draws the chords the builder can make even on four strings, saying what it leaves out', () => {
        const big = fretted('C13', 'ukulele');
        assert.ok(big.omitted.length > 0);
        assert.ok(fretted('Gmaj9', 'guitar').variants.length > 0);
    });

    it('offers several shapes where there are several', () => {
        assert.ok(fretted('G', 'guitar').variants.length >= 2);
    });

    it('draws the piano from the root up, and the slash bass apart', () => {
        const diagram = diagramsOf('C/E', ['piano'])?.diagrams[0];
        assert.ok(diagram?.kind === 'piano');
        assert.deepEqual(diagram.keys, [C, E, G]);
        assert.equal(diagram.bass, E);
        const g = diagramsOf('G', ['piano'])?.diagrams[0];
        assert.ok(g?.kind === 'piano');
        assert.deepEqual(g.keys, [7, 11, 14]);
    });

    it('has no diagram at all for a name that is not a chord', () => {
        assert.equal(diagramsOf('Cxyz', ['guitar', 'piano']), null);
    });
});

describe('the instruments a person turns on', () => {
    it('keeps the valid ones in the order of the list, and falls back to the guitar', async () => {
        const { parseInstruments } = await import('../src/chords/instruments.ts');
        assert.deepEqual(parseInstruments(null), ['guitar']);
        assert.deepEqual(parseInstruments('not json'), ['guitar']);
        assert.deepEqual(parseInstruments('[]'), ['guitar']);
        assert.deepEqual(parseInstruments('["banjo","piano","lute","piano"]'), ['piano', 'banjo']);
        assert.deepEqual(parseInstruments('{"a":1}'), ['guitar']);
    });
});
