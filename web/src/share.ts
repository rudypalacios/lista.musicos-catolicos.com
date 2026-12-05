/**
 * Sharing a list by a link, from the person's side: what the link looks like and what the sheet says about it.
 * Pure, so it is tested without a screen. The server makes the code (src/Share): 128 random bits as 32 hex characters.
 */

/** A share's code, as the address carries it */
export const CODE_PATTERN = /^[0-9a-f]{32}$/;

/** What the server says about a list's link */
export interface ShareState {
    shared: boolean;
    code?: string;
    withLyrics?: boolean;
}

/** The address a person gives out: this site's own, so it works wherever the app is installed */
export function shareUrl(origin: string, code: string): string {
    return `${origin}/c/${code}`;
}

/** The line at the top of the sheet once the list is shared */
export function shareSummary(withLyrics: boolean): string {
    return withLyrics ? 'Compartido · con letra y acordes' : 'Compartido · solo el orden, los títulos y los autores';
}

/** A sentence for a failure of the share calls: offline is not the server's refusal, and neither is the list not being synced yet */
export function shareFailure(failure: { status: number; message: string } | null): string {
    if (failure === null) {
        return 'No se pudo compartir el listado.';
    }
    if (failure.status === 0) {
        return 'Compartir necesita conexión. Inténtalo cuando la tengas.';
    }
    // No session: the person is trying the app with no account, or the session ended
    if (failure.status === 401) {
        return 'Para compartir necesitas iniciar sesión con tu cuenta.';
    }

    return failure.message;
}

/** What `GET /api/shares` says: every link the person has on, newest first (a list carries `withLyrics`; a song's words always go) */
export interface SharesIndex {
    lists: Array<{ id: string; title: string; code: string; withLyrics: boolean; createdAt: number }>;
    songs: Array<{ id: string; title: string; author: string; code: string; createdAt: number }>;
}

/** One row of "Compartidos → Por mí": a list or a song, with what its link carries */
export interface SharedByMe {
    kind: 'list' | 'song';
    id: string;
    title: string;
    code: string;
    /** The second line of the row */
    detail: string;
    createdAt: number;
}

/** The two kinds of link in one list, the latest given first */
export function sharedByMe(index: SharesIndex): SharedByMe[] {
    const lists = index.lists.map((list): SharedByMe => ({
        kind: 'list', id: list.id, title: list.title, code: list.code, createdAt: list.createdAt,
        detail: list.withLyrics ? 'Listado · con letra y acordes' : 'Listado · solo el orden',
    }));
    const songs = index.songs.map((song): SharedByMe => ({
        kind: 'song', id: song.id, title: song.title, code: song.code, createdAt: song.createdAt,
        detail: song.author === '' ? 'Canto' : `Canto · ${song.author}`,
    }));

    return [...lists, ...songs].sort((a, b) => b.createdAt - a.createdAt);
}

/** What `GET /api/opened` says of a link the person opened: what it is now, or only its code once it leads nowhere */
export type OpenedLink =
    | { code: string; openedAt: number; available: false }
    | { code: string; openedAt: number; available: true; kind: 'list'; title: string; withLyrics: boolean }
    | { code: string; openedAt: number; available: true; kind: 'song'; title: string; author: string };

/** The row of "Compartidos → Conmigo": title and second line; a stopped link says so, in place of its title */
export function openedRow(link: OpenedLink): { title: string; detail: string; available: boolean } {
    if (!link.available) {
        return { title: 'Enlace que ya no funciona', detail: 'Ya no está disponible', available: false };
    }
    if (link.kind === 'song') {
        return { title: link.title, detail: link.author === '' ? 'Canto' : `Canto · ${link.author}`, available: true };
    }

    return { title: link.title, detail: link.withLyrics ? 'Listado · con letra y acordes' : 'Listado · solo el orden', available: true };
}
