import type { App } from '../app.ts';
import { canJoin, pageIndexOf, pagesOf, positionText } from '../data/pages.ts';
import { inListOrder, partName } from '../data/setlists.ts';
import type { Setlist, SetlistItem, Song } from '../data/types.ts';
import { draftTag, h, link } from '../dom.ts';
import { icon } from '../icons.ts';
import { printSong } from '../print/jobs.ts';
import type { PrintVersion } from 'mc-chordpro/print/layout';
import { readKeepAwake } from '../prefs.ts';
import { todayKeys } from '../today-keys.ts';
import { showToast } from '../toast.ts';
import { paths } from '../router.ts';
import { describeAwake, screenKeeper } from '../wakelock.ts';
import { createReader, type Reader } from './reader.ts';
import { listenAction, listenableOf, type ListenSheet } from './listen.ts';
import { redrawOnChange } from './redraw.ts';
import { sheetAction, sheetList, spaced, type Sheet } from './sheet.ts';
import { createSinging, type Singing, type SingingSquare } from './singing.ts';
import { createToneControl, type ToneControl, type ToneControlOptions } from './tone-control.ts';
import type { Navigate, View } from './types.ts';

/** How long (ms) the song takes to leave the screen once the finger lets go */
const EXIT_TIME = 140;

/** How far, as a share of the stage's width, the song travels as it leaves */
const EXIT_DISTANCE = 0.35;

/**
 * Which way the last move went, so the next song slides in from that side. The view is made
 * anew for every page, so this has to outlive it; it is read once, by the view that follows.
 */
let slideFrom: 'next' | 'previous' | null = null;

/**
 * While singing, the ♪ of the bar is the way in at every width: the option of the "⋯" sheet is not repeated (CSS `.listen-in-bar`, which
 * only singing uses: the song's page and the rows of a list still have it on a phone).
 */
function markListenInBar(option: HTMLElement): HTMLElement {
    option.classList.add('listen-in-bar');

    return option;
}

/** The section of the list an item belongs to, by name */
function sectionName(setlist: Setlist, item: SetlistItem): string {
    return partName(setlist, item.part) ?? 'Otra sección';
}

/** One song on the screen and everything of it that is the owner's: its key controls, where the key is saved, the dock */
interface Pane {
    item: SetlistItem;
    song: Song | undefined;
    /** Where the song stands in the order of the list, from 1 */
    position: number;
    /** Where the lyrics are drawn (or what says the song is gone) */
    stage: HTMLElement;
    reader?: Reader;
    /** The key control of the "⋯" sheet */
    tone?: ToneControl;
    /** Its − key + goes in the bar and its Guardar in the dock */
    barTone?: ToneControl;
    /** What the dock says while this song's key is only for today */
    dock: HTMLElement;
    /** The key is not the one saved in the list */
    changed: () => boolean;
    /** The key on screen now, in semitones from the song's own (today's included) */
    shiftNow: () => number;
}

/**
 * Singing a setlist: the songs in the order of the Mass, a page at a time, big. A page is one song, or two when the
 * person divided it (`Setlist` item `withNext`): then each is in a square of its own, side by side on a screen wider than
 * tall and one over the other otherwise. Between pages by a swipe (the page follows the finger), the arrow keys, or
 * the position button, which lists the songs. The bar speaks of the selected song (the one touched; the first at
 * the start) and so do the key controls: − and + only change its key for today (kept on this device, expiring the next
 * morning), and while it is not the one saved a row at the foot says so, with "Deshacer" and "Guardar"; Guardar
 * leaves it in the item ("for this list") or as "mi tono". Everything comes from the device, so it works with no connection.
 *
 * The bar floats over the lyrics (so folding it never moves them): one row with the way back, the
 * song, its position and "⋯" for every other tool; it folds to a thin strip with the song and its key
 * while the lyrics scroll down, and unfolds on scroll up or a tap. A divided page keeps the bar open.
 *
 * @param n 1-based position in the order of the Mass of the song to start on; out of range is brought into range
 */
export async function performView(app: App, navigate: Navigate, setlist: Setlist, n: number): Promise<View> {
    const order = inListOrder(setlist);
    if (order.length === 0) {
        const back = link(paths.setlist(setlist.id), '', 'button back');
        back.replaceChildren(icon('arrow-left', 18), 'Listado');
        const empty = h('div', { class: 'page' }, h('p', { class: 'card' }, 'Este listado no tiene cantos todavía.'), h('div', { class: 'actions' }, back));

        return { element: empty };
    }

    const position = Math.min(Math.max(n, 1), order.length);
    if (position !== n) {
        // The address named a song that is not there (the list shrank): show the nearest one
        history.replaceState(history.state, '', paths.perform(setlist.id, position));
    }
    const pages = pagesOf(order);
    const pageIndex = pageIndexOf(pages, (order[position - 1] as SetlistItem).id);
    const page = pages[pageIndex] as SetlistItem[];
    const divided = page.length === 2;
    // Another device changed what is sung (the order, a section, the words of a song): the page shows it after a sync. The key the
    // person saves here is not part of it, so saving it does not draw the page again.
    const redraw = redrawOnChange(app, navigate, async () => {
        const [latest, all] = await Promise.all([app.setlists.get(setlist.id), app.list()]);
        if (latest === undefined) {
            return null;
        }
        const byId = new Map(all.map((song) => [song.id, song]));

        return JSON.stringify([
            latest.parts,
            latest.items.map((item) => {
                const song = byId.get(item.songId);

                return [item.id, item.part, item.songId, item.withNext ?? null, song === undefined ? null : [song.title, song.author, song.body, song.listenUrl, song.status]];
            }),
        ]);
    });
    const songs = await Promise.all(page.map((entry) => app.get(entry.songId)));
    const positionOf = (item: SetlistItem): number => order.findIndex((candidate) => candidate.id === item.id) + 1;

    const goTo = (to: number, direction: 'next' | 'previous' | null): void => {
        slideFrom = direction;
        navigate(paths.perform(setlist.id, to), { replace: true });
    };
    /** To the page before or after this one, on its first song */
    const goPage = (by: -1 | 1): void => {
        const target = pages[pageIndex + by];
        if (target !== undefined) {
            goTo(positionOf(target[0] as SetlistItem), by > 0 ? 'next' : 'previous');
        }
    };

    const back = link(paths.setlist(setlist.id), '', 'perform__back');
    back.append(icon('arrow-left', 22));
    back.setAttribute('aria-label', 'Volver al listado');
    const error = h('p', { class: 'error', role: 'alert' });
    /** The screen, once it exists: the readers call back while they are being made */
    let screen: Singing | undefined;
    const paint = (): void => screen?.paint();

    const makePane = (index: number): Pane => {
        const item = page[index] as SetlistItem;
        const song = songs[index];
        const dockBody = h('div', { class: 'perform__dock-body' });
        const gone = h('div', { class: 'stage is-scroll-stage' },
            h('div', { class: 'viewer-content' }, h('h2', {}, 'Canto eliminado'), h('p', {}, 'Este canto ya no está en la biblioteca. Quítalo del listado o sigue con el siguiente.')));
        const pane: Pane = { item, song, position: positionOf(item), stage: gone, dock: dockBody, changed: () => false, shiftNow: () => item.transpose };
        if (song === undefined) {
            return pane;
        }

        /** The key saved in the list for this song (it changes when the person saves) */
        let saved = item.transpose;
        let today = todayKeys.get(setlist.id, item.id);
        if (today === saved) {
            // The list was changed to the key of today (on another device, say): nothing is left to remember
            todayKeys.clear(setlist.id, item.id);
            today = null;
        }
        const dockKey = h('span', { class: 'perform__dock-key' });
        const reader: Reader = createReader(song, {
            songHead: false,
            keyPill: false,
            shift: today ?? saved,
            second: index > 0,
            onShift: (shift) => {
                error.textContent = '';
                if (shift === saved) {
                    todayKeys.clear(setlist.id, item.id);
                } else {
                    todayKeys.set(setlist.id, item.id, shift);
                }
                mark();
            },
            onKey: (key) => {
                dockKey.textContent = key ?? '';
                pane.tone?.refresh();
                pane.barTone?.refresh();
                mark();
            },
        });
        pane.reader = reader;
        pane.stage = reader.stage;
        pane.changed = () => reader.shift() !== saved;
        pane.shiftNow = () => reader.shift();
        /** Draws what shows the key again: the dock's, and the bar and the bands */
        const mark = (): void => {
            dockKey.classList.toggle('is-today', pane.changed());
            paint();
        };
        /** The person's own key for this song ("mi tono"); the list's is `saved` */
        let mine = song.myShift;
        const fail = (failure: unknown, fallback: string): false => {
            error.textContent = failure instanceof Error ? failure.message : fallback;

            return false;
        };
        const writeList = async (shift: number): Promise<boolean> => {
            try {
                await app.setlists.setTranspose(setlist.id, item.id, shift);
            } catch (failure) {
                return fail(failure, 'No se pudo guardar el tono.');
            }
            saved = shift;
            todayKeys.clear(setlist.id, item.id);
            mark();

            return true;
        };
        const writeMine = async (shift: number): Promise<boolean> => {
            try {
                await app.setMyShift(song.id, shift);
            } catch (failure) {
                return fail(failure, 'No se pudo guardar tu tono.');
            }
            mine = shift;
            // This use of the song follows "mi tono" unless the list fixed its own key: it may have moved with it
            const fresh = (await app.setlists.get(setlist.id))?.items.find((candidate) => candidate.id === item.id);
            if (fresh !== undefined && fresh.transpose !== saved) {
                saved = fresh.transpose;
                todayKeys.clear(setlist.id, item.id);
                mark();
            }

            return true;
        };
        /** Saves where `where` says and tells the person where it went */
        const saveTo = (where: { list: boolean; mine: boolean }, said: string) => async (shift: number): Promise<void> => {
            error.textContent = '';
            if ((where.list && !(await writeList(shift))) || (where.mine && !(await writeMine(shift)))) {
                return;
            }
            showToast(said, 3500, true);
            // What was saved is the new "saved" key: both controls (the sheet's and the bar's) say so
            pane.tone?.refresh();
            pane.barTone?.refresh();
        };
        const toneOptions: ToneControlOptions = {
            reader,
            saved: () => saved,
            savedName: 'Listado',
            mine: () => mine,
            hint: 'Solo hoy',
            primaryLabel: 'Guardar',
            destinations: [
                { label: 'En este listado', save: saveTo({ list: true, mine: false }, 'Tono guardado en este listado') },
                { label: 'Como mi tono', save: saveTo({ list: false, mine: true }, 'Tono guardado como tu tono') },
                { label: 'En el listado y como mi tono', save: saveTo({ list: true, mine: true }, 'Tono guardado en este listado y como tu tono') },
            ],
        };
        pane.tone = createToneControl(toneOptions);
        pane.barTone = createToneControl({ ...toneOptions, compact: true, separateStep: true });

        const undo = h('button', { type: 'button', class: 'perform__dock-undo' }, 'Deshacer');
        undo.addEventListener('click', () => reader.setShift(saved));
        dockBody.append(
            dockKey, h('span', { class: 'perform__dock-hoy' }, 'hoy'),
            ...(divided ? [h('span', { class: 'perform__dock-who' }, sectionName(setlist, item))] : []),
            h('span', { class: 'perform__dock-gap' }), undo, pane.barTone.element,
        );
        return pane;
    };
    const panes = page.map((_, index) => makePane(index));
    /** The selected song's pane: the bar and the key controls speak of it */
    const focused = (): Pane => panes[screen?.focus() ?? 0] as Pane;

    // --- "⋯": the key and the lyrics tools of the selected song, and dividing the page ---
    const fillTools = (toolsSheet: Sheet, index: number, listenSheet: ListenSheet): void => {
        const pane = panes[index] as Pane;
        const { song, reader, tone } = pane;
        /** Divides or separates the page, then draws it again from the list (the selected song stays selected) */
        const changePage = (change: () => Promise<unknown>): void => {
            toolsSheet.close(() => {
                change()
                    .then(() => navigate(paths.perform(setlist.id, focused().position), { replace: true }))
                    .catch((failure: unknown) => showToast(failure instanceof Error ? failure.message : 'No se pudo cambiar la página.', 4000, true));
            });
        };
        const divide = divided
            ? sheetAction('split', 'Separar los dos cantos', () => changePage(() => app.setlists.separate(setlist.id, pane.item.id)), { hint: 'Cada uno vuelve a su página' })
            : (() => {
                const check = canJoin(order, pane.item.id);

                return sheetAction('split', 'Dividir con el canto siguiente', () => changePage(() => app.setlists.joinWithNext(setlist.id, pane.item.id)), {
                    hint: check.ok ? 'Los dos se ven juntos, en una sola página' : check.reason,
                    disabled: !check.ok,
                });
            })();
        if (song === undefined || reader === undefined || tone === undefined) {
            toolsSheet.body.replaceChildren(spaced(sheetList(divide)));

            return;
        }
        // The lyrics and chords belong to the song, so the edit is the song's (it comes back here when it ends)
        const edit = h('button', { type: 'button', class: 'sheet-action' }, icon('pencil', 20),
            h('span', { class: 'sheet-action__text' }, 'Editar letra y acordes', h('small', {}, 'Se cambia en todos los listados donde está')));
        edit.addEventListener('click', () => toolsSheet.close(() => navigate(paths.edit(song.id, paths.perform(setlist.id, pane.position)))));
        // The key on screen, today's included; straight from the tap (a browser may refuse to print from anything later), then the sheet goes
        const print = (version: PrintVersion): void => {
            printSong(song, version, pane.shiftNow(), partName(setlist, pane.item.part))
                .catch(() => showToast('No se pudo preparar la impresión.', 4000, true));
            toolsSheet.close();
        };
        // Notation, fit and columns are the device's: the other square follows a change made here
        reader.toolbar.onclick = () => {
            for (const other of panes) {
                if (other !== pane) {
                    other.reader?.syncPrefs();
                }
            }
            paint();
        };
        const heard = listenableOf(song);
        toolsSheet.body.replaceChildren(h('h3', {}, 'Tono'), tone.element, h('h3', {}, 'Letra'), reader.toolbar, spaced(sheetList(
            ...(heard === null ? [] : [markListenInBar(listenAction(heard, () => toolsSheet.close(() => listenSheet.open(song))))]),
            divide,
            edit,
            sheetAction('printer', 'Imprimir con acordes', () => print('chords')),
            sheetAction('printer', 'Imprimir solo la letra', () => print('lyrics')),
        )));
    };

    screen = createSinging({
        className: 'viewer',
        squares: panes.map((pane): SingingSquare => ({
            part: sectionName(setlist, pane.item),
            title: pane.song?.title ?? 'Canto eliminado',
            marks: () => (pane.song === undefined ? [] : draftTag(pane.song)),
            song: pane.song,
            reader: pane.reader,
            stage: pane.stage,
        })),
        focus: Math.max(0, page.findIndex((entry) => entry.id === (order[position - 1] as SetlistItem).id)),
        back,
        position: positionText(order, page),
        toolsLabel: 'Más herramientas',
        toolsTitle: 'Tono y letra',
        fillTools,
        choicesHeading: 'Cantos del listado, en el orden de la misa',
        choices: async () => {
            const known = new Map((await app.list()).map((candidate) => [candidate.id, candidate]));

            return order.map((entry, index) => {
                const song = known.get(entry.songId);
                const onPage = page.findIndex((candidate) => candidate.id === entry.id);

                return {
                    n: index + 1, part: sectionName(setlist, entry), title: song?.title ?? 'Canto eliminado',
                    marks: song === undefined ? [] : draftTag(song), onPage: onPage >= 0 ? onPage : null,
                };
            });
        },
        hasPage: (by) => pages[pageIndex + by] !== undefined,
        goPage,
        goTo: (to) => goTo(to, to > position ? 'next' : 'previous'),
        // The address names the selected song, so a reload or the way back from editing it returns to the same one
        onSelect: (index) => history.replaceState(history.state, '', paths.perform(setlist.id, (panes[index] as Pane).position)),
        keyShown: () => true,
        today: (index) => (panes[index] as Pane).changed(),
        tone: (index) => (panes[index] as Pane).barTone?.step ?? null,
        dock: (index) => (panes[index] as Pane).dock,
        slideFrom,
        exitTime: EXIT_TIME,
        exitDistance: EXIT_DISTANCE,
        below: error,
    });
    slideFrom = null;
    const singing = screen;

    // The screen stays on while a song is on screen, unless the person turned that off in Ajustes. Nothing
    // on screen says so any more: only a failure is worth a word.
    const keepAwake = readKeepAwake();
    const releaseScreen = keepAwake ? screenKeeper.hold() : (): void => undefined;
    const stopAwake = screenKeeper.onChange((state) => {
        if (keepAwake && state === 'blocked') {
            showToast(describeAwake(true, 'blocked'), 6000, true);
        }
    });

    // --- moving between pages without leaving the screen ---
    const onKey = (key: KeyboardEvent): void => {
        const target = key.target as HTMLElement;
        if (key.altKey || key.ctrlKey || key.metaKey || key.shiftKey || /^(input|textarea|select)$/i.test(target.tagName) || singing.sheetOpen()) {
            return;
        }
        if (key.key === 'ArrowLeft') {
            goPage(-1);
        } else if (key.key === 'ArrowRight') {
            goPage(1);
        }
    };
    document.addEventListener('keydown', onKey);

    return {
        element: singing.element,
        dispose: () => {
            redraw.stop();
            document.removeEventListener('keydown', onKey);
            stopAwake();
            releaseScreen();
            singing.dispose();
        },
    };
}
