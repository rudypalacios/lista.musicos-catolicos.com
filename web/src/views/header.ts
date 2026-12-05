import type { Status } from '../app.ts';
import { draftTag, h, link } from '../dom.ts';
import { initialOf } from '../account.ts';
import { icon, type IconName } from '../icons.ts';
import { parentOf, paths, sectionOf, titleOf, type Route } from '../router.ts';
import { songHeading, type SongHeading } from '../song-heading.ts';
import { describeSync, showsLine } from '../sync-line.ts';

export interface Header {
    /** The bar and, under it, the line that speaks only when the sync needs attention */
    top: HTMLElement[];
    /** The menu: at the bottom of a phone, at the left of a wide screen */
    menu: HTMLElement;
    /** Shows the name or the way back that suits the screen; away entirely while singing */
    setRoute: (route: Route) => void;
    paint: (status: Status) => void;
}

export interface HeaderOptions {
    /** Who is signed in; null for a person trying the app with no account */
    email: string | null;
    /** Syncs now; the dot in the bar does this when touched */
    onSync: () => void;
    /** The session ended, or there is no account: lets the person sign in */
    onNeedsSignIn: () => void;
    /** Opens the sign-up form (for a person with no account) */
    onSignUp: () => void;
}

/** The four entries of the menu (the page of a shared list draws the same ones for who is signed in) */
export const MENU_ENTRIES: ReadonlyArray<{ section: 'songs' | 'lists' | 'shares' | 'settings'; label: string; path: string; glyph: IconName }> = [
    { section: 'songs', label: 'Cantos', path: paths.list(), glyph: 'music' },
    { section: 'lists', label: 'Listados', path: paths.lists(), glyph: 'list' },
    { section: 'shares', label: 'Compartidos', path: paths.shares(), glyph: 'share' },
    { section: 'settings', label: 'Ajustes', path: paths.settings(), glyph: 'settings' },
];

/**
 * The frame's menu and bar. The menu has four entries (Cantos, Listados, Compartidos, Ajustes): at the bottom of
 * a phone, where the thumb is, and only on the screens of the menu itself (a song or a list takes the
 * whole height and has its way back); at the left of a wide screen, always there. The bar says the
 * name of the screen, or on a screen that hangs from another, the way back to it, and holds a dot
 * for the sync: it says nothing while all is sent, a line under the bar speaks when something is
 * wrong, and touching it syncs now. The account (email, "Cerrar sesión") lives in Ajustes, and its
 * letter and address are at the foot of the menu on a wide screen, which leads there.
 */
export function createHeader(options: HeaderOptions): Header {
    const title = h('b', { class: 'bar__title' });
    const back = link(paths.list(), '', 'bar__back');
    back.hidden = true;
    const dot = h('button', { type: 'button', class: 'sync-dot' }, h('span', { class: 'sync-dot__mark', 'aria-hidden': 'true' }));
    dot.addEventListener('click', options.onSync);
    const bar = h('header', { class: 'bar bar--shell' }, title, back, dot);

    /**
     * The page of a song names itself in the bar, as singing does: the way back's name small above ("CANTOS"), and under it
     * "Canción • Tono  Borrador". Any other screen is a single "← parent".
     */
    let parent: { path: string; label: string } | null = null;
    let onSong = false;
    const drawBack = (): void => {
        if (parent === null) {
            return;
        }
        back.href = parent.path;
        const heading: SongHeading | null = onSong ? songHeading.get() : null;
        // The arrow is drawn; the name says where it goes ("Volver a Listados")
        if (heading === null) {
            back.replaceChildren(icon('arrow-left', 18), parent.label);
            back.classList.remove('bar__back--song');
        } else {
            back.replaceChildren(
                icon('arrow-left', 18),
                h('span', { class: 'bar__stack' },
                    h('small', {}, parent.label),
                    h('strong', { class: 'bar__song' },
                        h('span', { class: 'bar__song-name' }, heading.title),
                        ...(heading.key === null ? [] : [h('span', { class: 'bar__song-key' }, h('span', { class: 'sr-only' }, 'Tono '), heading.key)]),
                        ...draftTag({ status: heading.draft ? 'draft' : 'published' }))));
            back.classList.add('bar__back--song');
        }
        back.setAttribute('aria-label', parent.label.startsWith('Volver') ? parent.label : `Volver a ${parent.label}`);
    };
    songHeading.subscribe(drawBack);

    const text = h('span', { class: 'sync' });
    const renew = h('button', { type: 'button', class: 'link', hidden: true }, 'Iniciar sesión');
    /** With no account the line's button creates one (signing in is in Ajustes and at the foot of the menu); once the session ended it signs in */
    let isGuest = false;
    renew.addEventListener('click', () => (isGuest ? options.onSignUp() : options.onNeedsSignIn()));
    const line = h('div', { class: 'sync-line', role: 'status', 'aria-live': 'polite', hidden: true }, text, renew);
    /** The line shows when the sync has something to say, and never while singing (the song has the room) */
    let speaks = false;
    let away = false;
    const drawLine = (): void => {
        line.hidden = away || !speaks;
    };

    const entries = MENU_ENTRIES.map((entry) => ({
        entry,
        element: h('a', { href: entry.path, class: 'menu__entry', 'data-link': true, 'data-section': entry.section },
            icon(entry.glyph, 22), h('span', {}, entry.label)),
    }));
    // With no account there is nothing to sign out of: the foot offers to sign in instead. With one, the foot is the person: their
    // letter (its ring is the colour of the sync dot, `paint`), their address cut to fit, and a button to leave. It says nothing
    // about the sync: the dot says it (the owner, 2026-11-28).
    const avatar = h('span', { class: 'menu__avatar menu__avatar--ok', 'aria-hidden': 'true' }, initialOf(options.email));
    const foot = options.email === null
        ? (() => {
            const signIn = h('button', { type: 'button', class: 'link' }, 'Iniciar sesión');
            signIn.addEventListener('click', options.onNeedsSignIn);

            return h('div', { class: 'menu__foot' }, h('span', { class: 'menu__email' }, 'Sin cuenta'), signIn);
        })()
        // The foot takes the person to their account (Ajustes), where "Cerrar sesión" is: it has no button of its own, so the address
        // gets the room
        : h('a', { class: 'menu__foot menu__foot--account', href: paths.settings(), 'data-link': true, 'aria-label': `Tu cuenta: ${options.email}` },
            avatar, h('span', { class: 'menu__email', title: options.email }, options.email));
    const menu = h('nav', { class: 'menu', 'aria-label': 'Menú' },
        h('span', { class: 'menu__brand' }, 'Lista'),
        ...entries.map(({ element }) => element),
        foot);

    return {
        top: [bar, line],
        menu,
        setRoute: (route) => {
            const singing = route.name === 'perform';
            parent = parentOf(route);
            onSong = route.name === 'view';
            bar.hidden = singing;
            menu.hidden = singing;
            away = singing;
            drawLine();
            title.hidden = parent !== null;
            title.textContent = titleOf(route);
            back.hidden = parent === null;
            drawBack();
            const section = sectionOf(route);
            for (const { entry, element } of entries) {
                if (entry.section === section) {
                    element.setAttribute('aria-current', 'page');
                } else {
                    element.removeAttribute('aria-current');
                }
            }
        },
        paint: (status) => {
            const { text: said, tone } = describeSync(status);
            text.textContent = said;
            dot.className = `sync-dot sync-dot--${tone}`;
            avatar.className = `menu__avatar menu__avatar--${tone}`;
            dot.setAttribute('aria-label', `${said}. Toca para sincronizar ahora`);
            dot.title = said;
            line.className = `sync-line sync-line--${tone}`;
            speaks = showsLine(tone);
            drawLine();
            renew.hidden = status.state !== 'signed-out' && !status.guest;
            isGuest = status.guest;
            renew.textContent = isGuest ? 'Crear cuenta' : 'Iniciar sesión';
        },
    };
}
