import { h } from '../dom.ts';
import { barFoldPoint, nextFold, type FoldState } from '../fold.ts';
import { icon } from '../icons.ts';
import { squaresLayout } from '../data/pages.ts';
import { dragOffset, isSwipe, swipeAxis, type Axis } from '../swipe.ts';
import { createListenSheet, listenableOf, listenButton, type ListenSheet } from './listen.ts';
import type { Reader } from './reader.ts';
import { createSheet, type Sheet } from './sheet.ts';

/**
 * The screen of a song being sung, one for both places that have it (the owner asked on 2027-01-01): singing a list of one's own
 * (`perform.ts`) and reading a shared list (`shared.ts`). Both draw the same bar, folded strip, bands of a divided page, key with the
 * song's own in parentheses, ♪, list of songs and moving between pages; what differs is passed in: the way back, the tools of "⋯", the
 * − key + of the bar, the row at the foot while a key is only for today, and where the songs and the pages come from.
 */

/** One song on the page: its square, with its band (shown only on a divided page) and the stage its reader draws in */
export interface SingingSquare {
    /** The section of the list, or for a single shared song its author */
    part: string;
    title: string;
    /** What follows the key in the bar, the strip and the band ("Borrador") */
    marks: () => Node[];
    /** The song, for its link to hear the original; undefined when it is no longer in the library */
    song: { readonly title: string; readonly author: string; readonly listenUrl: string } | undefined;
    /** Undefined when the song is gone: then `stage` says so */
    reader: Reader | undefined;
    stage: HTMLElement;
}

/** A row of the list of songs behind the position button */
export interface SingingChoice {
    n: number;
    part: string;
    title: string;
    marks: Node[];
    /** On the page on screen: it is marked, and choosing it selects its square instead of leaving */
    onPage: number | null;
}

export interface SingingOptions {
    /** `perform` is always there; the visitor's page adds its own */
    className: string;
    squares: SingingSquare[];
    /** The square selected at the start (a divided page) */
    focus: number;
    /** The way back (to the list), or null (a single shared song) */
    back: HTMLElement | null;
    /** "2/12" or "2–3/12"; null hides the position button (a single shared song) */
    position: string | null;
    /** The line over the title is an author (a single shared song), not a section: it is not written in capitals */
    partIsAuthor?: boolean;
    /** The name of "⋯" */
    toolsLabel: string;
    /** The title of the tools sheet, and what it holds for the selected square (filled each time it opens) */
    toolsTitle: string;
    fillTools: (sheet: Sheet, square: number, listen: ListenSheet) => void;
    /** The songs of the list for the position button, drawn each time it opens */
    choices: () => SingingChoice[] | Promise<SingingChoice[]>;
    /** What the list of songs says over them */
    choicesHeading: string;
    /** Whether a page is there before (-1) or after (1) this one, and going there */
    hasPage: (by: -1 | 1) => boolean;
    goPage: (by: -1 | 1) => void;
    goTo: (n: number) => void;
    /** A square was selected: the address names it, the tools speak of it */
    onSelect: (square: number) => void;
    /** Whether the chords, and so the key, are shown */
    keyShown: () => boolean;
    /** The key of the square is not the one saved (only for today): amber in the strip as well, and the dock shows */
    today: (square: number) => boolean;
    /** The − key + of the bar, for the selected square (from 900px) */
    tone: (square: number) => HTMLElement | null;
    /** The row at the foot while the key of the square is only for today (singing one's own list) */
    dock?: (square: number) => HTMLElement;
    /** Which side the page came from, for it to slide in */
    slideFrom: 'next' | 'previous' | null;
    /** How long (ms) the page takes to leave on a swipe, and how far (a share of the width) */
    exitTime: number;
    exitDistance: number;
    /** Something to keep under the bar (an error) */
    below?: HTMLElement;
}

export interface Singing {
    element: HTMLElement;
    /** Draws the bar, the strip, the bands and the dock again from the readers */
    paint: () => void;
    focus: () => number;
    select: (square: number) => void;
    /** Whether a sheet of the screen is open (the arrow keys leave the page alone then) */
    sheetOpen: () => boolean;
    tools: Sheet;
    listen: ListenSheet;
    dispose: () => void;
}

/** A key is the same key twelve semitones away */
const sameKey = (a: number, b: number): boolean => ((a % 12) + 12) % 12 === ((b % 12) + 12) % 12;

/** "(Re)" after a key that is not the song's own: empty and hidden otherwise */
function showOriginal(element: HTMLElement, own: string | null): void {
    element.replaceChildren(...(own === null ? [] : [h('span', { class: 'sr-only' }, 'Tono original '), `(${own})`]));
    element.hidden = own === null;
}

export function createSinging(options: SingingOptions): Singing {
    const { squares } = options;
    const divided = squares.length === 2;
    let focus = divided ? Math.min(Math.max(options.focus, 0), 1) : 0;
    const listen = createListenSheet();

    // --- the bar: the way back, the section and "Song • Key (own)", the − key +, the ♪, the position and "⋯" ---
    const barPart = h('small', { class: options.partIsAuthor === true ? 'perform__part is-author' : 'perform__part' });
    const barName = h('span', { class: 'perform__song-name' });
    const barKey = h('span', { class: 'perform__song-key', hidden: true });
    const barOriginal = h('span', { class: 'perform__original', hidden: true });
    const barMarks = h('span', { class: 'perform__tag' });
    const heading = h('span', { class: 'perform__title' }, barPart, h('strong', { class: 'perform__song' }, barName, barKey, barOriginal, barMarks));
    const countText = h('span', { class: 'perform__count' });
    const jumpButton = h('button', { type: 'button', class: 'perform__jump' }, countText, icon('chevron-down', 16));
    const moreButton = h('button', { type: 'button', class: 'perform__more', 'aria-label': options.toolsLabel, 'aria-haspopup': 'dialog' }, icon('more', 22));
    const toneSlot = h('div', { class: 'perform__tone' });
    const listenSlot = h('div', { class: 'perform__listen-slot' });
    const full = h('div', { class: 'perform__full' },
        ...(options.back === null ? [] : [options.back]), heading, toneSlot, listenSlot, ...(options.position === null ? [] : [jumpButton]), moreButton);
    // The strip the bar folds to while the lyrics scroll down
    const stripName = h('strong', {});
    const stripKey = h('span', { class: 'perform__strip-key' });
    const stripOriginal = h('span', { class: 'perform__original', hidden: true });
    const stripMarks = h('span', { class: 'perform__tag' });
    const stripCount = h('span', { class: 'perform__strip-count' });
    const strip = h('button', { type: 'button', class: 'perform__strip', 'aria-label': 'Mostrar la barra' },
        stripName, stripKey, stripOriginal, stripMarks, ...(options.position === null ? [] : [stripCount]));
    strip.inert = true;
    const progress = h('div', { class: 'perform__progress', 'aria-hidden': 'true' });
    const chrome = h('div', { class: 'perform__chrome' }, progress, full, strip, ...(options.below === undefined ? [] : [options.below]));
    const dock = h('div', { class: 'perform__dock', role: 'status', hidden: true });

    // --- the squares: a band each (only a divided page shows it) over the stage ---
    const bands = squares.map((square) => {
        const key = h('span', { class: 'perform__band-key', hidden: true });
        const original = h('span', { class: 'perform__original', hidden: true });
        const element = h('div', { class: 'perform__pane' },
            h('div', { class: 'perform__band' }, h('small', {}, square.part), h('strong', {}, square.title), key, original, ...square.marks()),
            square.stage);

        return { element, key, original };
    });

    /** The key on screen, the song's own when it is another, and whether it moved, for a square (nulls when no key is shown) */
    const keyOf = (index: number): { name: string | null; own: string | null; moved: boolean } => {
        const reader = squares[index]?.reader;
        if (reader === undefined || !options.keyShown()) {
            return { name: null, own: null, moved: false };
        }
        const name = reader.keyName(reader.shift());
        // Amber is a change of key, saved in the list or only for today (the owner, 2027-01-01)
        const moved = name !== null && !sameKey(reader.shift(), 0);

        return { name, own: moved ? reader.keyName(0) : null, moved };
    };

    const paint = (): void => {
        const square = squares[focus] as SingingSquare;
        const key = keyOf(focus);
        const today = options.today(focus);
        barPart.textContent = square.part;
        barName.textContent = square.title;
        barKey.textContent = key.name ?? '';
        barKey.hidden = key.name === null;
        barKey.classList.toggle('is-moved', key.moved);
        barKey.classList.toggle('is-today', today);
        showOriginal(barOriginal, key.own);
        barMarks.replaceChildren(...square.marks());
        stripName.textContent = square.title;
        stripKey.textContent = key.name ?? '';
        stripKey.classList.toggle('is-moved', key.moved);
        stripKey.classList.toggle('is-today', today);
        showOriginal(stripOriginal, key.own);
        stripMarks.replaceChildren(...square.marks());
        countText.textContent = options.position ?? '';
        stripCount.textContent = options.position ?? '';
        jumpButton.setAttribute('aria-label', `Ir a otro canto. ${divided ? 'Cantos' : 'Canto'} ${(options.position ?? '').replace('/', ' de ')}`);
        toneSlot.replaceChildren(...[options.tone(focus)].filter((element): element is HTMLElement => element !== null));
        // The ♪ of the selected song: beside its key from 600px, and on a phone in the place of the dot and the key (CSS `.has-listen`)
        const heard = square.song === undefined ? null : listenableOf(square.song);
        const song = square.song;
        listenSlot.replaceChildren(...(song === undefined || heard === null ? [] : [listenButton(heard, '', () => listen.open(song), 'perform__more perform__listen')]));
        barKey.classList.toggle('has-listen', heard !== null);
        barOriginal.classList.toggle('has-listen', heard !== null);
        if (options.dock !== undefined) {
            dock.replaceChildren(options.dock(focus));
            dock.hidden = !today;
        }
        for (const [index, band] of bands.entries()) {
            const bandKey = keyOf(index);
            band.key.textContent = bandKey.name ?? '';
            band.key.hidden = bandKey.name === null;
            band.key.classList.toggle('is-moved', bandKey.moved);
            band.key.classList.toggle('is-today', options.today(index));
            showOriginal(band.original, bandKey.own);
            band.element.classList.toggle('is-focus', divided && index === focus);
        }
    };

    const panesEl = h('div', { class: `perform__panes${divided ? ' is-split' : ''}`, 'data-layout': 'column' }, ...bands.map((band) => band.element));
    // Side by side on a screen wider than tall, one over the other otherwise (the device's, never saved)
    const layoutObserver = new ResizeObserver(() => {
        panesEl.dataset['layout'] = squaresLayout(panesEl.clientWidth, panesEl.clientHeight);
    });
    layoutObserver.observe(panesEl);
    const select = (index: number): void => {
        if (!divided || index === focus || squares[index] === undefined) {
            return;
        }
        focus = index;
        options.onSelect(index);
        paint();
    };
    for (const [index, band] of bands.entries()) {
        band.element.addEventListener('click', () => select(index));
    }

    // --- "⋯" ---
    const tools = createSheet(options.toolsTitle, () => options.fillTools(tools, focus, listen), { anchored: true });
    moreButton.addEventListener('click', () => tools.open(moreButton));

    // --- the position button: the songs of the list, to jump to one ---
    const songList = h('ul', { class: 'perform__songs' });
    const jumpSheet = createSheet('Cantos del listado', async () => {
        let current: HTMLElement | null = null;
        songList.replaceChildren(...(await options.choices()).map((entry) => {
            const choice = h('button', { type: 'button', class: 'perform__song-choice' },
                h('span', { class: 'perform__song-number' }, String(entry.n)),
                h('span', {}, h('small', {}, entry.part), entry.title, ...entry.marks));
            if (entry.onPage !== null) {
                choice.setAttribute('aria-current', 'true');
                current = choice;
            }
            choice.addEventListener('click', () => jumpSheet.close(() => {
                if (entry.onPage === null) {
                    options.goTo(entry.n);
                } else {
                    select(entry.onPage);
                }
            }));

            return h('li', {}, choice);
        }));
        if (current !== null) {
            jumpSheet.reveal(current);
        }
    }, { anchored: true });
    jumpSheet.body.append(h('h3', {}, options.choicesHeading), songList);
    jumpButton.addEventListener('click', jumpSheet.open);

    // --- the page follows the finger from the first sideways move; letting go past the swipe carries it off, otherwise it springs back ---
    /** What moves with the finger: the lone stage or both squares */
    const slideEl = (): HTMLElement => (divided ? panesEl : (squares[0] as SingingSquare).stage);
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let start: { x: number; y: number } | null = null;
    let axis: Axis | null = null;
    const hasPageOn = (dx: number): boolean => options.hasPage(dx < 0 ? 1 : -1);
    const place = (offset: number): void => {
        const moving = slideEl();
        moving.style.transition = 'none';
        moving.style.transform = `translateX(${offset}px)`;
        moving.style.opacity = String(1 - Math.min(Math.abs(offset) / moving.clientWidth, 1) * 0.6);
    };
    const settle = (offset: number, opacity: number, then?: () => void): void => {
        const moving = slideEl();
        moving.style.transition = reduceMotion ? 'none' : `transform ${options.exitTime}ms ease-out, opacity ${options.exitTime}ms ease-out`;
        moving.style.transform = offset === 0 ? '' : `translateX(${offset}px)`;
        moving.style.opacity = opacity === 1 ? '' : String(opacity);
        if (then !== undefined) {
            setTimeout(then, reduceMotion ? 0 : options.exitTime);
        }
    };
    panesEl.addEventListener('touchstart', (event) => {
        const touch = event.touches[0];
        start = event.touches.length === 1 && touch !== undefined ? { x: touch.clientX, y: touch.clientY } : null;
        axis = null;
    }, { passive: true });
    panesEl.addEventListener('touchmove', (event) => {
        const touch = event.touches[0];
        if (start === null || touch === undefined) {
            return;
        }
        const dx = touch.clientX - start.x;
        axis ??= swipeAxis(dx, touch.clientY - start.y);
        if (axis === 'x') {
            slideEl().classList.remove('slide-in-next', 'slide-in-previous');
            place(dragOffset(dx, hasPageOn(dx)));
        }
    }, { passive: true });
    panesEl.addEventListener('touchcancel', () => {
        start = null;
        if (axis === 'x') {
            settle(0, 1);
        }
        axis = null;
    }, { passive: true });
    panesEl.addEventListener('touchend', (event) => {
        const touch = event.changedTouches[0];
        if (start === null || touch === undefined) {
            return;
        }
        const dx = touch.clientX - start.x;
        const dy = touch.clientY - start.y;
        start = null;
        axis = null;
        if (isSwipe(dx, dy) && hasPageOn(dx)) {
            settle(Math.sign(dx) * panesEl.clientWidth * options.exitDistance, 0, () => options.goPage(dx < 0 ? 1 : -1));
        } else {
            settle(0, 1);
        }
    }, { passive: true });
    if (options.slideFrom !== null) {
        slideEl().classList.add(`slide-in-${options.slideFrom}`);
    }

    // --- folding the bar to the strip while the lyrics scroll down (a divided page keeps it open: its bands sit under it) ---
    let fold: FoldState = { folded: false, anchor: 0 };
    const setFolded = (folded: boolean): void => {
        chrome.classList.toggle('is-folded', folded);
        full.inert = folded;
        strip.inert = !folded;
        if (folded && tools.isOpen()) {
            tools.close();
        }
    };
    const lone = (squares[0] as SingingSquare).stage;
    if (!divided) {
        lone.addEventListener('scroll', () => {
            const top = lone.scrollTop;
            const room = lone.scrollHeight - lone.clientHeight;
            progress.style.transform = `scaleX(${room > 0 ? Math.min(top / room, 1) : 0})`;
            const next = nextFold(fold, top, barFoldPoint());
            if (next.folded !== fold.folded) {
                setFolded(next.folded);
            }
            fold = next;
        }, { passive: true });
        strip.addEventListener('click', () => {
            setFolded(false);
            fold = { folded: false, anchor: lone.scrollTop };
        });
    }
    paint();

    return {
        element: h('div', { class: `perform ${options.className}${divided ? ' is-divided' : ''}`.trim() },
            panesEl, ...(options.dock === undefined ? [] : [dock]), chrome, jumpSheet.element, tools.element, listen.element),
        paint,
        focus: () => focus,
        select,
        sheetOpen: () => tools.isOpen() || jumpSheet.isOpen(),
        tools,
        listen,
        dispose: () => {
            layoutObserver.disconnect();
            tools.release();
            jumpSheet.release();
            listen.release();
            for (const square of squares) {
                square.reader?.dispose();
            }
        },
    };
}
