/**
 * Importing what a link shows into the person's own account: which songs of the link they already have, and the items of the
 * new list once every song has a place on this device. Pure, so it is tested without a screen.
 *
 * It copies only what the link carries (title, author, the lyrics when the owner included them, the key of each song in the list,
 * the sections, the order and the divided pages): the tags, notes and "mi tono" of the owner were never shared. A song is
 * "Ya lo tienes" when the title and the author are the same and, if the link carries the lyrics, so are the lyrics: the same title
 * with other lyrics is another song. With no lyrics in the link only the title and the author can be compared.
 */
import { LIMITS, type PartDef, type SetlistItem, type Song } from './data/types.ts';
import type { SongDraft } from './data/library.ts';
import type { SharedList, SharedSong } from './shared-model.ts';

/** One song of the link in the preview */
export interface SharedRow {
    song: SharedSong;
    /** The id of the song the person already has that this is ("Ya lo tienes"), or null */
    heldId: string | null;
    /** Marked: a new song is made. A song the person has starts unmarked, and the list then uses theirs */
    included: boolean;
}

/** Where a song of the link ended up on this device: the song and the key the person sings it in */
export interface Landing {
    id: string;
    myShift: number;
}

const same = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The song the person already has that is this very one, or undefined */
export function heldShared(song: SharedSong, saved: readonly Song[]): Song | undefined {
    if (song.title.trim() === '') {
        return undefined;
    }

    return saved.find((other) => other.deletedAt === null
        && same(other.title, song.title)
        && same(other.author, song.author)
        && (song.body === undefined || other.body.trim() === song.body.trim()));
}

/** The songs of the link once each, in the order the list reads them (by section, then as added) */
export function planRows(list: SharedList, saved: readonly Song[]): SharedRow[] {
    const byId = new Map(list.songs.map((song) => [song.id, song]));
    const seen = new Set<string>();
    const rows: SharedRow[] = [];
    for (const part of list.parts) {
        for (const item of list.items) {
            const song = byId.get(item.songId);
            if (item.part !== part.id || song === undefined || seen.has(song.id)) {
                continue;
            }
            seen.add(song.id);
            const held = heldShared(song, saved);
            rows.push({ song, heldId: held?.id ?? null, included: held === undefined });
        }
    }

    return rows;
}

/** A song of the link as the library makes it: no tags and the state a new song has (a draft, as every import) */
export function draftOf(song: SharedSong): SongDraft {
    return { title: song.title, author: song.author, body: song.body ?? '', listenUrl: song.listenUrl ?? '' };
}

/** The sections of the new list: the ones the link shows, with the ids they have (the Mass's keep theirs) */
export function partsOf(list: SharedList): PartDef[] {
    return list.parts.map((part) => ({ id: part.id, name: part.name }));
}

/**
 * The items of the new list, in the order of the link. A song with no place on this device (the person unmarked it on purpose, or
 * it was never saved) is left out, and a divided page follows only while both songs are in. Every id is new. A key that is not the
 * one the song has for the person ("mi tono") is saved as this list's own, so it does not move when "mi tono" changes.
 */
export function itemsFor(list: SharedList, landed: ReadonlyMap<string, Landing>, newId: () => string): SetlistItem[] {
    const shown = new Set(list.parts.map((part) => part.id));
    const kept = list.items.filter((item) => shown.has(item.part) && landed.has(item.songId));
    const ids = new Map(kept.map((item) => [item.id, newId()]));

    return kept.map((item) => {
        const landing = landed.get(item.songId) as Landing;
        const next = item.withNext === undefined ? undefined : ids.get(item.withNext);

        return {
            id: ids.get(item.id) as string,
            part: item.part,
            songId: landing.id,
            transpose: item.transpose,
            note: '',
            ...(item.transpose === landing.myShift ? {} : { fixed: true as const }),
            ...(next === undefined ? {} : { withNext: next }),
        };
    });
}

/** What the foot of the preview says and whether it lets the person import */
export function footOf(rows: readonly SharedRow[], kind: 'list' | 'song'): { message: string; canImport: boolean; importing: number } {
    const importing = rows.filter((row) => row.included).length;
    const goes = rows.filter((row) => row.included || row.heldId !== null).length;
    if (kind === 'list' && goes > LIMITS.items) {
        return { message: `Un listado admite hasta ${LIMITS.items} cantos.`, canImport: false, importing };
    }
    if (kind === 'song' ? importing === 0 : goes === 0) {
        return { message: 'Marca al menos un canto', canImport: false, importing };
    }

    return { message: '', canImport: true, importing };
}

/** "Importar 3 cantos" */
export function buttonLabel(importing: number, kind: 'list' | 'song'): string {
    if (importing === 0) {
        return kind === 'list' ? 'Importar el listado' : 'Importar';
    }

    return importing === 1 ? 'Importar 1 canto' : `Importar ${importing} cantos`;
}
