import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buttonLabel, draftOf, footOf, heldShared, itemsFor, partsOf, planRows, type Landing, type SharedRow } from '../src/import-shared.ts';
import type { SharedList, SharedSong } from '../src/shared-model.ts';
import type { Song } from '../src/data/types.ts';

const song = (id: string, title: string, over: Partial<SharedSong> = {}): SharedSong => ({ id, title, author: 'Gen', ...over });
const mine = (id: string, title: string, over: Partial<Song> = {}): Song => ({
    id, title, author: 'Gen', body: '', tags: [], myShift: 0, status: 'published', listenUrl: '', updatedAt: 1, deletedAt: null, ...over,
});
const link = (over: Partial<SharedList> = {}): SharedList => ({
    title: 'Misa de Pascua', withLyrics: true, updatedAt: 1,
    parts: [{ id: 'entrada', name: 'Entrada' }, { id: 'comunion', name: 'Comunión' }],
    items: [
        { id: 'i1', part: 'entrada', songId: 's1', transpose: 0 },
        { id: 'i2', part: 'comunion', songId: 's2', transpose: 2, withNext: 'i3' },
        { id: 'i3', part: 'comunion', songId: 's3', transpose: -1 },
        { id: 'i4', part: 'comunion', songId: 's1', transpose: 0 },
    ],
    songs: [song('s1', 'Cristo ha resucitado', { body: '[D]Uno' }), song('s2', 'Pan de vida', { body: '[G]Dos' }), song('s3', 'Vamos a la mesa', { body: '[C]Tres' })],
    ...over,
});

describe('heldShared', () => {
    it('is a song with the same title, author and lyrics, whatever the capitals and the spaces', () => {
        const held = heldShared(song('s1', ' Pan de Vida ', { body: '[G]Dos\n' }), [mine('m1', 'pan de vida', { body: '[G]Dos' })]);

        assert.equal(held?.id, 'm1');
    });

    it('is not the same song when the lyrics are other, even with the same title and author', () => {
        assert.equal(heldShared(song('s1', 'Pan de vida', { body: '[G]Dos' }), [mine('m1', 'Pan de vida', { body: '[A]Otro' })]), undefined);
    });

    it('is not the same song when the author is other', () => {
        assert.equal(heldShared(song('s1', 'Pan de vida', { body: 'x', author: 'Ana' }), [mine('m1', 'Pan de vida', { body: 'x' })]), undefined);
    });

    it('compares only the title and the author when the link carries no lyrics', () => {
        assert.equal(heldShared(song('s1', 'Pan de vida'), [mine('m1', 'Pan de vida', { body: '[G]Lo que sea' })])?.id, 'm1');
    });

    it('ignores a deleted song', () => {
        assert.equal(heldShared(song('s1', 'Pan de vida'), [mine('m1', 'Pan de vida', { deletedAt: 5 })]), undefined);
    });
});

describe('planRows', () => {
    it('has each song once, in the order the list reads them', () => {
        assert.deepEqual(planRows(link(), []).map((row) => row.song.id), ['s1', 's2', 's3']);
    });

    it('starts a song the person has unmarked and tells which one it is, and the rest marked', () => {
        const rows = planRows(link(), [mine('m2', 'Pan de vida', { body: '[G]Dos' })]);

        assert.deepEqual(rows.map((row) => [row.song.id, row.heldId, row.included]), [['s1', null, true], ['s2', 'm2', false], ['s3', null, true]]);
    });
});

describe('draftOf', () => {
    it('keeps what the link carries and takes the lyrics as empty when it carries none', () => {
        assert.deepEqual(draftOf(song('s1', 'A', { listenUrl: 'https://youtu.be/x' })), { title: 'A', author: 'Gen', body: '', listenUrl: 'https://youtu.be/x' });
    });
});

describe('partsOf', () => {
    it('keeps the ids of the sections, so the Mass keeps the ones it has', () => {
        assert.deepEqual(partsOf(link()), [{ id: 'entrada', name: 'Entrada' }, { id: 'comunion', name: 'Comunión' }]);
    });
});

describe('itemsFor', () => {
    const landed = (...ids: [string, number?][]): Map<string, Landing> => new Map(ids.map(([id, shift]) => [id, { id: `L-${id}`, myShift: shift ?? 0 }]));
    const counter = (): (() => string) => {
        let n = 0;

        return () => `new-${++n}`;
    };

    it('makes every item new, on the songs as they landed, in the order of the link', () => {
        const items = itemsFor(link(), landed(['s1'], ['s2', 2], ['s3']), counter());

        assert.deepEqual(items.map((item) => [item.id, item.part, item.songId, item.transpose]), [
            ['new-1', 'entrada', 'L-s1', 0], ['new-2', 'comunion', 'L-s2', 2], ['new-3', 'comunion', 'L-s3', -1], ['new-4', 'comunion', 'L-s1', 0],
        ]);
    });

    it('keeps a divided page, pointing at the new id of the next item', () => {
        const items = itemsFor(link(), landed(['s1'], ['s2'], ['s3']), counter());

        assert.equal(items[1]?.withNext, 'new-3');
    });

    it('drops a divided page when the other song is not coming', () => {
        const items = itemsFor(link(), landed(['s1'], ['s2']), counter());

        assert.equal(items.find((item) => item.songId === 'L-s2')?.withNext, undefined);
    });

    it('leaves out a song with no place on this device', () => {
        assert.deepEqual(itemsFor(link(), landed(['s2']), counter()).map((item) => item.songId), ['L-s2']);
    });

    it('saves a key that is not the song\'s own for the person as this list\'s own, and leaves the others to follow "mi tono"', () => {
        const items = itemsFor(link(), landed(['s1'], ['s2', 2], ['s3', 0]), counter());

        assert.deepEqual(items.map((item) => item.fixed === true), [false, false, true, false]);
    });

    it('leaves out an item of a section the link does not show', () => {
        const odd = link({ items: [{ id: 'i1', part: 'otra', songId: 's1', transpose: 0 }] });

        assert.deepEqual(itemsFor(odd, landed(['s1']), counter()), []);
    });
});

describe('footOf and buttonLabel', () => {
    const row = (included: boolean, heldId: string | null = null): SharedRow => ({ song: song('s', 'T'), heldId, included });

    it('asks to mark a song when nothing goes', () => {
        assert.equal(footOf([row(false)], 'list').canImport, false);
        assert.equal(footOf([row(false)], 'song').message, 'Marca al menos un canto');
    });

    it('lets a list of songs the person already has be made, with nothing new to save', () => {
        assert.deepEqual(footOf([row(false, 'm1'), row(false, 'm2')], 'list'), { message: '', canImport: true, importing: 0 });
    });

    it('does not let a single song be "imported" when the person has it and left it unmarked', () => {
        assert.equal(footOf([row(false, 'm1')], 'song').canImport, false);
    });

    it('refuses more songs than a list holds', () => {
        const many = Array.from({ length: 81 }, () => row(true));

        assert.equal(footOf(many, 'list').canImport, false);
    });

    it('says how many songs are saved', () => {
        assert.equal(buttonLabel(0, 'list'), 'Importar el listado');
        assert.equal(buttonLabel(1, 'list'), 'Importar 1 canto');
        assert.equal(buttonLabel(3, 'list'), 'Importar 3 cantos');
    });
});
