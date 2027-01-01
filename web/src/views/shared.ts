import { api, ApiError, opened, readShared } from '../api.ts';
import { initialOf } from '../account.ts';
import { h, setSheet } from '../dom.ts';
import { icon } from '../icons.ts';
import { readChords, readNotation, saveChords } from '../prefs.ts';
import { planSheet } from '../print/plan.ts';
import type { PrintVersion } from 'mc-chordpro/print/layout';
import { printPlans } from '../print/print.ts';
import { matchRoute, paths } from '../router.ts';
import { asSong, bySection, copyNote, countLabel, keyOf, readingOrder, updatedLabel, type Row, type SharedList } from '../shared-model.ts';
import { openCopies } from '../shared-store.ts';
import type { Song } from '../data/types.ts';
import { pageIndexOf, pagesOf, positionText } from '../data/pages.ts';
import { createReader, type Reader } from './reader.ts';
import { createSheet, dismissSheetOnBack, sheetAction, sheetHead, sheetList, spaced } from './sheet.ts';
import { MENU_ENTRIES } from './header.ts';
import { createListenSheet, listenableOf, listenAction, listenButton } from './listen.ts';
import { createSinging, type Singing, type SingingSquare } from './singing.ts';

/**
 * A list (or one song) somebody shared, as a visitor reads it: no account, no menu, nothing to edit or save. It is the same app (the same
 * service worker, the same lyrics reader) dressed like the public pages of Músicos Católicos, which it shares its colours and
 * typefaces with, but built to read the words: the header is one thin row, the footer is folded away, and a song is shown as
 * when singing a list (the lyrics fitted to the screen, the tools folded under the bar, a swipe to change song).
 *
 * The visitor's list is kept on their device, in a store of its own (shared-store.ts), so it opens with no connection. The
 * page loads nothing from another domain and sets no cookie; there is no analytics and no ads (the privacy text says so).
 */

const SITE = 'https://www.musicos-catolicos.com';
const LEGAL: readonly (readonly [string, string])[] = [
    ['Acerca de', '/acerca/'],
    ['Contacto', '/contacto/'],
    ['Privacidad', '/privacidad/'],
    ['Aviso legal', '/legal/'],
    ['Derechos de autor', '/derechos-de-autor/'],
];
/** What a visitor is told about the words */
const RIGHTS = 'Para uso personal. Las letras y los acordes pertenecen a sus autores.';
/** How long a song takes to leave the screen on a swipe (ms) and how far it goes, as a share of the stage's width */
const EXIT_TIME = 180;
const EXIT_DISTANCE = 0.45;

/** The public site's mark: a circle with a cross, drawn (not typed) so it is the same on every device */
const MARK = '<svg width="22" height="22" viewBox="0 0 28 28" fill="none" stroke-width="2" aria-hidden="true" focusable="false">'
    + '<circle cx="14" cy="14" r="12"/><path d="M14 6.5v15M9.5 11h9"/></svg>';

/** The ♪ of the bar is the way in at every width, as when singing: the sheet does not repeat the option (CSS `.listen-in-bar`) */
function inBar(option: HTMLElement): HTMLElement {
    option.classList.add('listen-in-bar');

    return option;
}

function external(href: string, ...children: (Node | string)[]): HTMLAnchorElement {
    return h('a', { href, target: '_blank', rel: 'noopener' }, ...children);
}

/** The thin bar of the list: the mark of the site and, at the right, the way in for who has no account */
function header(): HTMLElement {
    const brand = h('a', { class: 'pub-brand', href: `${SITE}/`, target: '_blank', rel: 'noopener' });
    setSheet(brand, MARK);
    brand.append('Músicos Católicos');
    // A plain link (no data-link): it leaves this page for the app, which opens on its welcome when nobody is in
    const signIn = h('a', { class: 'pub-signin', href: paths.list() }, 'Accede a tu cuenta');

    return h('header', { class: 'pub-head' }, h('div', { class: 'pub-wrap pub-head__inner' }, brand, signIn));
}

/**
 * For a person who is signed in the page is dressed as the app: its own bar (the way back to Listados) and its menu, with Listados
 * marked. Both are links that leave for the app (it loads on its own); there is no sync dot here because this page holds no data of the
 * device to sync.
 */
function memberBar(): HTMLElement {
    return h('header', { class: 'bar bar--shell' },
        h('a', { class: 'bar__back', href: paths.lists(), 'aria-label': 'Volver a Listados' }, icon('arrow-left', 18), 'Listados'));
}

function memberMenu(email: string): HTMLElement {
    return h('nav', { class: 'menu', 'aria-label': 'Menú' },
        h('span', { class: 'menu__brand' }, 'Lista'),
        ...MENU_ENTRIES.map((entry) => {
            const link = h('a', { href: entry.path, class: 'menu__entry' }, icon(entry.glyph, 22), h('span', {}, entry.label));
            if (entry.section === 'lists') {
                link.setAttribute('aria-current', 'page');
            }

            return link;
        }),
        h('a', { class: 'menu__foot menu__foot--account', href: paths.settings(), 'aria-label': `Tu cuenta: ${email}` },
            h('span', { class: 'menu__avatar menu__avatar--ok', 'aria-hidden': 'true' }, initialOf(email)),
            h('span', { class: 'menu__email', title: email }, email)));
}

/**
 * The foot of the site, folded away: only a small tab at the bottom edge shows. It opens over the page (it takes no room
 * while closed and moves nothing when it opens) and closes with its own tab or Escape.
 */
function createFold(): HTMLElement {
    const open = h('button', { type: 'button', class: 'pub-fold__tab', 'aria-expanded': 'false', 'aria-controls': 'pub-fold', 'aria-label': 'Mostrar el pie' },
        h('span', { class: 'pub-fold__grip' }, icon('chevron-up', 16)));
    const close = h('button', { type: 'button', class: 'pub-fold__close', 'aria-label': 'Ocultar el pie' }, h('span', { class: 'pub-fold__grip' }, icon('chevron-down', 16)));
    const panel = h('div', { class: 'pub-fold__panel', id: 'pub-fold' },
        close,
        h('nav', { 'aria-label': 'Pie de página' }, h('ul', { class: 'pub-fold__links' },
            ...LEGAL.map(([name, path]) => h('li', {}, external(`${SITE}${path}`, name))))),
        h('p', { class: 'pub-fold__copy' }, `© ${new Date().getFullYear()} Músicos-Católicos.com · ${RIGHTS}`));
    panel.inert = true;
    const set = (shown: boolean): void => {
        panel.classList.toggle('is-open', shown);
        panel.inert = !shown;
        open.hidden = shown;
        open.setAttribute('aria-expanded', String(shown));
        (shown ? close : open).focus({ preventScroll: true });
    };
    open.addEventListener('click', () => set(true));
    close.addEventListener('click', () => set(false));
    panel.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
            set(false);
        }
    });

    return h('div', { class: 'pub-fold' }, open, panel);
}

/** "Imprimir ▾": the two sheets the public site offers, for the musicians (with chords) and to hand out; it opens downwards. From 600px only: a phone has them in the "⋯" sheet */
function printMenu(print: (version: PrintVersion) => void): HTMLElement {
    const button = h('button', { type: 'button', class: 'button pub-print__button', 'aria-haspopup': 'true', 'aria-expanded': 'false' }, icon('printer', 16), 'Imprimir', icon('chevron-down', 16));
    const option = (label: string, hint: string, version: PrintVersion): HTMLElement => {
        const entry = h('button', { type: 'button', class: 'pub-print__option' }, label, h('small', {}, hint));
        entry.addEventListener('click', () => {
            menu.hidden = true;
            button.setAttribute('aria-expanded', 'false');
            print(version);
        });

        return entry;
    };
    const menu = h('span', { class: 'pub-print__menu', hidden: true },
        option('Con acordes', 'para los músicos', 'chords'), option('Solo letra', 'para repartir', 'lyrics'));
    const wrapper = h('span', { class: 'pub-print pub-print--wide' }, button, menu);
    const fold = (): void => {
        menu.hidden = true;
        button.setAttribute('aria-expanded', 'false');
    };
    button.addEventListener('click', () => {
        menu.hidden = !menu.hidden;
        button.setAttribute('aria-expanded', String(!menu.hidden));
    });
    // A touch anywhere else, or Escape, puts the menu away (and once its page is gone the listeners go too)
    const away = (event: Event): void => {
        if (!wrapper.isConnected) {
            document.removeEventListener('click', away);
            document.removeEventListener('keydown', escape);
        } else if (!wrapper.contains(event.target as Node)) {
            fold();
        }
    };
    const escape = (event: KeyboardEvent): void => {
        if (event.key === 'Escape') {
            fold();
        }
    };
    document.addEventListener('click', away);
    document.addEventListener('keydown', escape);

    return wrapper;
}

/** What the page says when it cannot show the list: never a blank screen */
function message(text: string, ...extra: HTMLElement[]): HTMLElement {
    return h('div', { class: 'pub-gone' }, icon('link', 48), h('h1', {}, text), ...extra);
}

/** The semitones of a key as 0 to 11, so a key the list has as −2 and one the reader holds as 10 are the same */
const same = (a: number, b: number): boolean => ((a % 12) + 12) % 12 === ((b % 12) + 12) % 12;

/**
 * Shows the shared list at `code` in `root` and keeps it while the visitor moves between the list and its songs
 * (`/c/:code` and `/c/:code/:n`: the addresses are real, so back and reload work).
 */
export function startShared(root: HTMLElement, code: string): void {
    // The app's frame is a screen of fixed height with a rail at the left; a visitor's page is a page that scrolls
    root.classList.add('is-public');
    const copies = openCopies();
    let list: SharedList | null = null;
    /** Set while what is shown is the copy kept on the device: why, and when it was made */
    let fromCopy: { offline: boolean; savedAt: number } | null = null;
    /** The screen on show: what to undo when it is replaced */
    let dispose: () => void = () => undefined;
    /** Where a song came from as it slides in, and what the keys ← → do on the song shown */
    let slideFrom: 'next' | 'previous' | null = null;
    let navigate: { previous: () => void; next: () => void } | null = null;

    /** Who is signed in, once the server says so; null for a visitor (also while it has not answered, or when it cannot be asked) */
    let member: string | null = null;

    const show = (...content: (Node | string)[]): void => {
        showWith(null, ...content);
    };
    /** `menu` is the app's menu, for a signed-in person on the page of the list (it goes beside the page, as in the app) */
    const showWith = (menu: HTMLElement | null, ...content: (Node | string)[]): void => {
        dispose();
        dispose = () => undefined;
        navigate = null;
        root.classList.toggle('is-member', menu !== null);
        root.replaceChildren(h('div', { class: 'pub' }, ...content, ...(menu === null ? [createFold()] : [])), ...(menu === null ? [] : [menu]));
        window.scrollTo(0, 0);
    };

    const listPage = (data: SharedList): void => {
        const rows = readingOrder(data);
        const notation = readNotation();
        const print = (version: PrintVersion): void => {
            printPlans(rows.map((row) => planSheet(asSong(row.song, data.updatedAt), {
                version, shift: row.item.transpose, notation, part: row.part.name,
            })), data.title).catch(() => undefined);
        };
        const body = h('div', { class: 'pub-list' });
        // The ♪ of a song that has a link: the same button as in the app, YouTube's player in a window
        const listenSheet = createListenSheet();
        // Under 600px the ♪ is not drawn: the "⋯" of the row is the way in, as in the app. It only exists for a song that has a link
        const menuSheet = createSheet('Opciones del canto', undefined, { anchored: true });
        for (const group of bySection(rows)) {
            const list = h('ul', { class: 'items' });
            for (const row of group.rows) {
                const key = data.withLyrics ? keyOf(row.song, row.item.transpose, notation) : null;
                // As inside a list in the app (the owner asked on 2027-01-01): a key that is not the song's own in amber, the song's own
                // after it in grey in parentheses. The song's own key is read from the lyrics the visitor already has, so nothing new is shared
                const own = key === null || same(row.item.transpose, 0) ? null : keyOf(row.song, 0, notation);
                const keyLabel = key === null ? [] : [
                    h('span', { class: own === null ? 'item__key' : 'item__key is-changed' }, h('span', { class: 'sr-only' }, 'Tono '), key),
                    ...(own === null ? [] : [' ', h('span', { class: 'item__original' }, h('span', { class: 'sr-only' }, 'Tono original '), `(${own})`)]),
                ];
                const sub = [
                    ...(row.song.author === '' ? [] : [row.song.author]),
                    ...(keyLabel.length === 0 ? [] : [keyLabel]),
                ].flatMap((part, index) => (index === 0 ? [part] : [' · ', part])).flat();
                const lines = [h('span', { class: 'item__title' }, row.song.title), ...(sub.length === 0 ? [] : [h('span', { class: 'item__sub' }, ...sub)])];
                // Touching a song opens it when its lyrics are shared; otherwise the row only says what is in the list
                const open = data.withLyrics
                    ? h('a', { class: 'item__open', href: paths.shared(code, row.n), 'data-link': true }, ...lines)
                    : h('div', { class: 'item__open' }, ...lines);
                const li = h('li', { class: 'item item--numbered' }, h('span', { class: 'item__n' }, String(row.n)), open);
                const read = listenableOf({ listenUrl: row.song.listenUrl ?? '' });
                if (read !== null) {
                    const song = { title: row.song.title, author: row.song.author, listenUrl: row.song.listenUrl ?? '' };
                    li.append(listenButton(read, row.song.title, () => listenSheet.open(song)));
                    const more = h('button', { type: 'button', class: 'item__more item__more--listen', 'aria-label': `Más opciones: ${row.song.title}` }, icon('more', 22));
                    more.addEventListener('click', () => {
                        menuSheet.body.replaceChildren(sheetHead(row.song.title, row.song.author), sheetList(listenAction(read, () => menuSheet.close(() => listenSheet.open(song)))));
                        menuSheet.open(more);
                    });
                    li.append(more);
                }
                list.append(li);
            }
            body.append(h('div', { class: 'slot' }, h('div', { class: 'slot__head' }, h('h3', {}, group.part.name)), list));
        }
        // Where the list comes from: the server, or the copy kept here; and that it can be read with no connection
        const note = fromCopy === null ? null : copyNote(fromCopy.offline, fromCopy.savedAt);
        const sub = `${countLabel(rows.length)} · Actualizado el ${updatedLabel(data.updatedAt)}`;
        // The actions stack under the data line: "Cantar", "Importar" and the print choices ("Imprimir ▾" from 600px, "⋯" on a phone)
        const sing = data.withLyrics && rows.length > 0
            ? [h('a', { class: 'button button--primary', 'data-link': true, href: paths.shared(code, 1) }, icon('play', 16), 'Cantar')]
            : [];
        // "Importar" takes the list into the person's own account (or this device): it leaves for the app, which loads on its own like the member's menu
        const importIn = rows.length > 0
            ? [h('a', { class: 'button', href: paths.importShared(code) }, icon('download', 16), 'Importar')]
            : [];

        const printSheet = createSheet('Imprimir el listado');
        const printTools: HTMLElement[] = [];
        if (data.withLyrics && rows.length > 0) {
            const pick = (version: PrintVersion): void => printSheet.close(() => print(version));
            const more = h('button', { type: 'button', class: 'button pub-print__more', 'aria-label': 'Más opciones' }, icon('more', 22));
            more.addEventListener('click', () => {
                printSheet.body.replaceChildren(sheetHead(data.title), sheetList(
                    sheetAction('printer', 'Imprimir con acordes', () => pick('chords'), { hint: 'para los músicos' }),
                    sheetAction('printer', 'Imprimir solo la letra', () => pick('lyrics'), { hint: 'para repartir' })));
                printSheet.open(more);
            });
            printTools.push(more, printMenu(print));
        }

        showWith(
            member === null ? null : memberMenu(member),
            member === null ? header() : memberBar(),
            h('main', { class: 'pub-main', id: 'main' }, h('div', { class: 'pub-wrap' }, h('div', { class: 'pub-page' },
                h('div', { class: 'pub-kick' }, h('span', {}, 'Listado compartido')),
                h('h1', { class: 'pub-title' }, data.title),
                h('div', { class: 'setlist-head__meta pub-meta' },
                    h('p', { class: 'pub-sub' }, sub, ...(note === null ? [' · ', h('b', { class: 'pub-ok' }, 'Disponible sin conexión')] : []))),
                ...(sing.length + importIn.length + printTools.length === 0 ? [] : [h('div', { class: 'pub-actions' }, ...sing, ...importIn, ...printTools)]),
                ...(note === null ? [] : [h('p', { class: 'pub-offline', role: 'status' }, icon('info', 16), h('span', {}, h('b', {}, note.lead), note.rest))]),
                ...(data.withLyrics ? [] : [h('p', { class: 'pub-banner' }, icon('info', 20),
                    h('span', {}, 'Quien lo compartió eligió mostrar solo el orden, sin letras ni acordes.'))]),
                ...(rows.length === 0 ? [h('p', { class: 'pub-sub' }, 'Este listado todavía no tiene cantos.')] : [body]),
                // A signed-in page has no folded foot (the menu is at the bottom): the notice about the words stays in sight
                ...(member === null ? [] : [h('p', { class: 'pub-rights' }, RIGHTS)])))),
            listenSheet.element,
            menuSheet.element,
            printSheet.element,
        );
        dispose = () => {
            listenSheet.release();
            menuSheet.release();
            printSheet.release();
        };
    };

    const songPage = (data: SharedList, row: Row, rows: readonly Row[]): void => {
        // A page is one song, or two the owner divided: each in its square, and the tools speak of the selected one. The screen is the
        // one of singing a list (`singing.ts`): only its tools, its − key + and where the songs come from are the visitor's
        const items = rows.map((entry) => entry.item);
        const pages = pagesOf(items);
        const pageIndex = Math.max(0, pageIndexOf(pages, row.item.id));
        const pageItems = pages[pageIndex] ?? [row.item];
        const pageRows = pageItems.map((item) => rows.find((entry) => entry.item.id === item.id) as Row);
        // "Acordes": the visitor's own choice, kept on this device like the size and the notation. With no chords there is no key to move.
        let chordsShown = readChords();
        const chordsSwitch = h('button', { type: 'button', class: 'pub-tools__switch', role: 'switch', 'aria-checked': String(chordsShown) },
            h('span', {}, 'Acordes'), h('span', { class: chordsShown ? 'switch is-on' : 'switch', 'aria-hidden': 'true' }));
        // "− key +" as the app draws it. Two of them: one in the bar (from 900px) and one in the tools sheet (always); both do the same
        const steps = [0, 1].map(() => {
            const down = h('button', { type: 'button', 'aria-label': 'Bajar medio tono' }, icon('minus', 20));
            const key = h('button', { type: 'button', class: 'tone-control__key' });
            const up = h('button', { type: 'button', 'aria-label': 'Subir medio tono' }, icon('plus', 20));

            return { element: h('div', { class: 'tone-control__step' }, down, key, up), down, key, up };
        });
        const [barStep, sheetStep] = steps as [typeof steps[number], typeof steps[number]];
        // A link to one song has no list to go back to and no neighbours: just the song, its author and the tools
        const single = data.kind === 'song';

        /** One song on the screen: its reader and the key the list has it in */
        interface Square { row: Row; song: Song; listKey: number; reader: Reader }
        /** The screen, once it exists: the readers call back while they are being made */
        let screen: Singing | undefined;
        const squares: Square[] = [];
        const selected = (): Square => squares[screen?.focus() ?? 0] as Square;
        /** The − key + of the visitor: amber, and a way back (touching the key), once moved off the list's key */
        const paintSteps = (): void => {
            if (squares.length < pageRows.length) {
                return;
            }
            const { reader, listKey } = selected();
            const name = reader.keyName(reader.shift());
            const changed = !same(reader.shift(), listKey);
            for (const step of steps) {
                step.element.hidden = name === null || !chordsShown;
                step.element.classList.toggle('is-changed', changed);
                step.key.textContent = name ?? '';
                step.key.setAttribute('aria-label', changed ? `Tono ${name ?? ''}. Volver al tono del listado` : `Tono ${name ?? ''}`);
            }
        };
        const paint = (): void => {
            screen?.paint();
            paintSteps();
        };
        for (const [index, entry] of pageRows.entries()) {
            const song = asSong(entry.song, data.updatedAt);
            const listKey = entry.item.transpose;
            const reader = createReader(song, {
                shift: listKey, keyPill: false, chords: chordsShown, second: index > 0,
                onShift: () => paint(),
                onKey: () => paint(),
            });
            squares.push({ row: entry, song, listKey, reader });
        }
        // The tools of the lyrics are the selected song's: its size and display go in these slots
        const sizeSlot = h('div', { class: 'toolbar' });
        const displaySlot = h('div', { class: 'toolbar pub-tools__notation' });
        const bindTools = (): void => {
            sizeSlot.replaceChildren(selected().reader.size);
            displaySlot.replaceChildren(selected().reader.display);
        };
        // Notation, fit and columns are the visitor's own: the other square follows a change
        displaySlot.addEventListener('click', () => {
            for (const square of squares) {
                if (square !== selected()) {
                    square.reader.syncPrefs();
                }
            }
            paint();
        });
        for (const step of steps) {
            step.down.addEventListener('click', () => selected().reader.setShift(selected().reader.shift() - 1));
            step.up.addEventListener('click', () => selected().reader.setShift(selected().reader.shift() + 1));
            step.key.addEventListener('click', () => selected().reader.setShift(selected().listKey));
        }
        chordsSwitch.addEventListener('click', () => {
            chordsShown = !chordsShown;
            saveChords(chordsShown);
            for (const square of squares) {
                square.reader.setChords(chordsShown);
            }
            chordsSwitch.setAttribute('aria-checked', String(chordsShown));
            chordsSwitch.querySelector('.switch')?.classList.toggle('is-on', chordsShown);
            paint();
        });

        const print = (version: PrintVersion): void => {
            const { song, reader, row: current } = selected();
            printPlans([planSheet(song, { version, shift: reader.shift(), notation: readNotation(), part: current.part.name })], song.title).catch(() => undefined);
        };
        const go = (n: number): void => {
            if (n < 1 || n > rows.length) {
                return;
            }
            slideFrom = n > row.n ? 'next' : 'previous';
            history.pushState(null, '', paths.shared(code, n));
            render();
        };
        /** To the page before or after this one, on its first song */
        const goPage = (by: -1 | 1): void => {
            const target = pages[pageIndex + by]?.[0];
            const to = target === undefined ? undefined : rows.find((entry) => entry.item.id === target.id);
            if (to !== undefined) {
                go(to.n);
            }
        };
        const back = single ? null : h('a', { class: 'perform__back', href: paths.shared(code), 'data-link': true, 'aria-label': `Volver al listado: ${data.title}` }, icon('arrow-left', 22));

        screen = createSinging({
            className: 'pub-song',
            squares: squares.map((square): SingingSquare => ({
                part: single ? (square.row.song.author === '' ? 'Canto compartido' : square.row.song.author) : square.row.part.name,
                title: square.row.song.title,
                marks: () => [],
                song: square.song,
                reader: square.reader,
                stage: square.reader.stage,
            })),
            focus: Math.max(0, pageRows.findIndex((entry) => entry.n === row.n)),
            back,
            partIsAuthor: single,
            position: single ? null : positionText(items, pageItems),
            toolsLabel: 'Herramientas',
            toolsTitle: 'Herramientas',
            // The tools are a sheet like every other of the app: from the bottom with its handle on a phone, a floating menu from 900px
            fillTools: (toolsSheet, _index, listenSheet) => {
                const song = selected().song;
                const heard = listenableOf(song);
                toolsSheet.body.replaceChildren(
                    h('h3', {}, 'Tono'), sheetStep.element,
                    h('h3', {}, 'Letra'), h('div', { class: 'pub-tools__lyrics' }, sizeSlot, displaySlot),
                    spaced(sheetList(
                        ...(heard === null ? [] : [inBar(listenAction(heard, () => toolsSheet.close(() => listenSheet.open(song))))]),
                        sheetAction('printer', 'Imprimir con acordes', () => {
                            print('chords');
                            toolsSheet.close();
                        }),
                        sheetAction('printer', 'Imprimir solo la letra', () => {
                            print('lyrics');
                            toolsSheet.close();
                        }),
                        chordsSwitch,
                    )),
                );
            },
            choicesHeading: 'Cantos del listado',
            choices: () => rows.map((entry) => {
                const onPage = pageRows.findIndex((candidate) => candidate.n === entry.n);

                return { n: entry.n, part: entry.part.name, title: entry.song.title, marks: [], onPage: onPage >= 0 ? onPage : null };
            }),
            hasPage: (by) => pages[pageIndex + by] !== undefined,
            goPage,
            goTo: go,
            onSelect: () => {
                // The address names the selected song, so a reload returns to the same one
                history.replaceState(null, '', paths.shared(code, selected().row.n));
                bindTools();
                paintSteps();
            },
            keyShown: () => chordsShown,
            today: () => false,
            tone: () => barStep.element,
            slideFrom,
            exitTime: EXIT_TIME,
            exitDistance: EXIT_DISTANCE,
        });
        slideFrom = null;
        const singing = screen;
        bindTools();
        paint();

        show(singing.element);
        // After `show`, which clears what belonged to the screen before
        // The arrow keys leave the song alone while a sheet of the screen is open
        navigate = {
            previous: () => !singing.sheetOpen() && goPage(-1),
            next: () => !singing.sheetOpen() && goPage(1),
        };
        dispose = () => singing.dispose();
    };

    /** The page the address asks for: the list, or one of its songs when the lyrics are shared */
    const render = (): void => {
        if (list === null) {
            return;
        }
        document.title = `${list.title} · Músicos Católicos`;
        const route = matchRoute(location.pathname);
        const rows = readingOrder(list);
        // A shared song is its one page, whatever number the address carries
        const row = list.kind === 'song'
            ? rows[0]
            : route.name === 'shared' && route.n !== undefined && list.withLyrics ? rows.find((candidate) => candidate.n === route.n) : undefined;
        if (row === undefined) {
            listPage(list);
        } else {
            songPage(list, row, rows);
        }
    };

    /**
     * A person signed in on this browser keeps the link in "Compartidos → Conmigo" (the server keeps only its code). Once per page, and
     * only for a link the server just answered: a failure (no connection, a locked account) loses nothing but the shortcut, so it is
     * not shown, and opening the link again keeps it.
     */
    let remembered = false;
    const remember = (): void => {
        if (remembered || member === null || list === null || fromCopy !== null) {
            return;
        }
        remembered = true;
        opened.remember(code).catch(() => undefined);
    };

    const load = (): void => {
        document.title = 'Enlace compartido · Músicos Católicos';
        show(h('p', { class: 'pub-wait', role: 'status' }, h('span', { class: 'spinner spinner--big', 'aria-hidden': 'true' }), 'Abriendo el enlace…'));
        readShared(code)
            .then(async (data) => {
                list = data;
                fromCopy = null;
                render();
                remember();
                // Kept on this device so it opens with no connection; nobody waits for it
                await copies.save(code, data);
            })
            .catch(async (failure: unknown) => {
                const retry = h('button', { type: 'button', class: 'button' }, 'Reintentar');
                retry.addEventListener('click', load);
                if (failure instanceof ApiError && failure.status === 404) {
                    // The link was stopped: what was kept of it goes too
                    await copies.remove(code);
                    list = null;
                    show(header(), h('main', { class: 'pub-main' }, h('div', { class: 'pub-wrap' },
                        message('Este enlace ya no existe', h('p', {}, 'Quien lo compartió pudo haberlo apagado. Pídele uno nuevo.')))));

                    return;
                }
                const offline = failure instanceof ApiError && failure.isOffline;
                const kept = await copies.load(code);
                if (kept !== undefined) {
                    list = kept.list;
                    fromCopy = { offline, savedAt: kept.savedAt };
                    render();

                    return;
                }
                show(header(), h('main', { class: 'pub-main' }, h('div', { class: 'pub-wrap' }, offline
                    ? message('Sin conexión', h('p', {}, 'Este enlace todavía no está guardado en este dispositivo. Conéctate para abrirlo; después se podrá leer sin conexión.'), retry)
                    : message('No se pudo abrir el enlace', h('p', {}, failure instanceof Error ? failure.message : 'Inténtalo de nuevo.'), retry))));
            });
    };

    // The addresses of the list and of its songs are real: a link moves inside the page, back and reload work
    root.addEventListener('click', (event) => {
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
            return;
        }
        const anchor = (event.target as HTMLElement).closest<HTMLAnchorElement>('a[data-link]');
        if (anchor !== null && anchor.origin === location.origin) {
            event.preventDefault();
            history.pushState(null, '', anchor.pathname);
            render();
        }
    });
    window.addEventListener('popstate', () => {
        // The back button first closes a sheet that is open (and runs what its choice asked for), as everywhere in the app
        if (!dismissSheetOnBack()) {
            render();
        }
    });
    // On a computer the arrow keys change the song, as they do when singing
    document.addEventListener('keydown', (event) => {
        if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.altKey || event.ctrlKey || event.metaKey) {
            return;
        }
        if (event.key === 'ArrowLeft') {
            navigate?.previous();
        } else if (event.key === 'ArrowRight') {
            navigate?.next();
        }
    });
    // Somebody already signed in on this browser is dressed as the app (its bar and menu). It asks what the app asks on every start, nothing
    // new; a visitor, no connection or a locked account all answer with an error, and the page stays the visitor's
    api.me().then((me) => {
        member = me.email;
        remember();
        if (list !== null && matchRoute(location.pathname).name === 'shared' && document.querySelector('.pub-page') !== null) {
            render();
        }
    }).catch(() => undefined);
    load();
}
