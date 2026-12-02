import type { Page } from 'playwright';

/**
 * What the browser tests need to read from a drawn song, in one form that every place that draws a song can be compared by
 * (the editor's preview, the song page, singing, the page of a shared link, the paper): not the markup, which differs where it
 * has to (the preview cuts every line at its syllables), but what a person gets from it: the sections, the lines, the words, which
 * chord is over which character, and which verse number each stanza carries.
 *
 * Not a test: `consistency.ts`, `escaping.ts` and the others use it. It is pure browser code, so it travels to the page whole
 * (`page.evaluate(probe, selector)`) and must not use anything outside itself.
 */

/** A line as a person reads it */
export interface ProbeLine {
    /** `note` (an indication on a line of its own), `chords` (an intro: chords and no words), `plain` (words, no chord) or `sung` */
    type: 'note' | 'chords' | 'plain' | 'sung';
    /** The words (or the note) as written: the text of every piece of the line put together */
    text: string;
    /** Each chord, as shown, and the character of `text` it stands over */
    chords: [number, string][];
    /** The note at the end of the line ("bis"), if it has one */
    note: string | null;
    /** On a line of chords only: is the row of words under the chords drawn? (it must not be) */
    wordsRowShown: boolean | null;
}

/** A stanza or section */
export interface ProbeSection {
    kind: 'verse' | 'chorus' | 'other';
    /** The label, only when it is drawn on screen or paper (a "Verso 1" is replaced by its number) */
    label: string | null;
    /** The verse number this stanza carries (1, 2…), or null when it has none */
    number: number | null;
    lines: ProbeLine[];
}

/** Reads the song drawn inside the first element that `selector` finds */
export function probe(selector: string): ProbeSection[] | null {
    const root = document.querySelector(selector);
    if (root === null) {
        return null;
    }
    const shown = (element: Element, pseudo?: string): boolean => {
        const style = getComputedStyle(element, pseudo);
        return style.display !== 'none' && style.visibility !== 'hidden';
    };
    let counter = 0;

    return Array.from(root.querySelectorAll('.song-section')).map((section): ProbeSection => {
        const kind = section.classList.contains('song-section--chorus') ? 'chorus' : section.classList.contains('song-section--other') ? 'other' : 'verse';
        const labelElement = section.querySelector('.song-section__label');
        const label = labelElement !== null && shown(labelElement) ? (labelElement.textContent ?? '').trim() : null;

        const lines = Array.from(section.querySelectorAll('.line')).map((line): ProbeLine => {
            if (line.classList.contains('line--note')) {
                return { type: 'note', text: (line.textContent ?? '').trim(), chords: [], note: null, wordsRowShown: null };
            }
            let text = '';
            const chords: [number, string][] = [];
            const pieces = line.querySelectorAll('.seg');
            if (pieces.length === 0) {
                text = (line.textContent ?? '').replace(/\s+$/, '');
            }
            pieces.forEach((piece) => {
                const chord = (piece.querySelector('.ch')?.textContent ?? '').trim();
                if (chord !== '') {
                    chords.push([text.length, chord]);
                }
                text += piece.querySelector('.lyr')?.textContent ?? '';
            });
            const noteElement = line.querySelector('.line__note');
            const onlyChords = line.classList.contains('line--chords');
            const type = onlyChords ? 'chords' : chords.length === 0 ? 'plain' : 'sung';

            return {
                type,
                text: text.replace(/\s+$/, ''),
                chords,
                note: noteElement === null ? null : (noteElement.textContent ?? '').trim(),
                wordsRowShown: onlyChords ? Array.from(line.querySelectorAll('.lyr')).some((lyr) => shown(lyr)) : null,
            };
        });

        // The number: a stanza is numbered when its first line increments the counter and has something to carry it. The counter
        // itself is read from the style (a pseudo-element's text is not in the page), and counted the way the CSS counts it.
        let number: number | null = null;
        const first = section.querySelector('.line--first');
        if (kind === 'verse' && first !== null && getComputedStyle(first).counterIncrement !== 'none') {
            counter++;
            const carrier = first.classList.contains('line--plain') ? first : first.querySelector('.lyr');
            if (carrier !== null && getComputedStyle(carrier, '::before').content !== 'none' && getComputedStyle(carrier, '::before').content !== 'normal') {
                number = counter;
            }
        }

        return { kind, label, number, lines };
    });
}

/** Paper (`'print'`) or the screen (`null`): the repository's typings of Playwright do not list `emulateMedia`, so it is called through its shape */
export function emulateMedia(page: Page, media: 'print' | null): Promise<void> {
    return (page as unknown as { emulateMedia(options: { media: 'print' | null }): Promise<void> }).emulateMedia({ media });
}

/** What a dialog is (`alert`, `confirm`, `prompt`, `beforeunload`): the typings do not list it either */
export function dialogType(dialog: unknown): string {
    return (dialog as { type(): string }).type();
}
