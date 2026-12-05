import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { ValidationError } from '../../src/data/library.ts';
import { MemoryStore } from '../../src/data/memory-store.ts';
import { pagesOf } from '../../src/data/pages.ts';
import {
    copyTitle, defaultTitle, inListOrder, itemsOfPart, moveOptions, movedToPart, partIndex, partName, partsOf, positionInList, recentFirst, reordered, Setlists,
    splitStarred, strayItems, visibleParts,
} from '../../src/data/setlists.ts';
import { LIMITS, type PartDef, type Setlist, type SetlistItem } from '../../src/data/types.ts';
import { MASS_PARTS, massSections } from '../../src/mass.ts';
import { setlist, song } from './store.contract.ts';

const NOV_1 = new Date(2026, 10, 1, 9, 0).getTime();

describe('Setlists', () => {
    let store: MemoryStore;
    let now: number;
    let ids: number;
    let writes: number;
    let lists: Setlists;
    beforeEach(async () => {
        store = new MemoryStore();
        now = NOV_1;
        ids = 0;
        writes = 0;
        lists = new Setlists(store, () => writes++, () => now, () => `id-${ids++}`);
        await store.save('songs', song('s1', 1));
        await store.save('songs', song('s2', 1));
    });

    const itemsOf = async (id: string): Promise<SetlistItem[]> => [...((await lists.get(id))?.items ?? [])];
    const transposeOf = async (id: string, itemId: string): Promise<number | undefined> =>
        (await itemsOf(id)).find((item) => item.id === itemId)?.transpose;

    describe('dividing a page', () => {
        const withSongs = async (): Promise<{ list: Setlist; ids: string[] }> => {
            const list = await lists.create({ title: 'Misa', eventDate: null });
            await lists.addItem(list.id, 'entrada', 's1');
            await lists.addItem(list.id, 'salmo', 's2');
            await lists.addItem(list.id, 'gloria', 's1');
            await lists.addItem(list.id, 'comunion', 's2');

            return { list, ids: (await itemsOf(list.id)).map((item) => item.id) };
        };
        const orderIds = async (id: string): Promise<string[]> => inListOrder((await lists.get(id)) as Setlist).map((item) => item.id);

        it('shares the page of a song with the one that follows it in the order of the list', async () => {
            const { list } = await withSongs();
            const order = await orderIds(list.id);

            await lists.joinWithNext(list.id, order[1] as string);

            const after = (await lists.get(list.id)) as Setlist;
            assert.equal(after.items.find((item) => item.id === order[1])?.withNext, order[2]);
            assert.deepEqual(pagesOf(inListOrder(after)).map((page) => page.length), [1, 2, 1]);
        });

        it('says why it cannot: the last song, and a next one that is already divided with another', async () => {
            const { list } = await withSongs();
            const order = await orderIds(list.id);
            await assert.rejects(lists.joinWithNext(list.id, order[3] as string), /último canto/);

            await lists.joinWithNext(list.id, order[2] as string);
            await assert.rejects(lists.joinWithNext(list.id, order[1] as string), /ya está unido con otro/);
            await assert.rejects(lists.joinWithNext(list.id, order[2] as string), /ya están unidos/);
        });

        it('separates a pair from either of its songs, and leaves a page that is not divided as it is', async () => {
            const { list } = await withSongs();
            const order = await orderIds(list.id);
            await lists.joinWithNext(list.id, order[1] as string);

            await lists.separate(list.id, order[2] as string);
            assert.equal(((await lists.get(list.id)) as Setlist).items.some((item) => item.withNext !== undefined), false);

            await lists.separate(list.id, order[0] as string);
            assert.equal(((await lists.get(list.id)) as Setlist).items.some((item) => item.withNext !== undefined), false);
        });

        it('a copy of the list keeps its divided pages, pointing at the copy\'s own songs', async () => {
            const { list } = await withSongs();
            const order = await orderIds(list.id);
            await lists.joinWithNext(list.id, order[0] as string);

            const copy = await lists.duplicate(list.id);

            const copyOrder = inListOrder(copy);
            assert.deepEqual(pagesOf(copyOrder).map((page) => page.length), [2, 1, 1]);
            assert.notEqual(copyOrder[0]?.withNext, order[1], 'it points at the copy\'s item, not the original\'s');
            assert.equal(copyOrder[0]?.withNext, copyOrder[1]?.id);
        });
    });

    describe('following "mi tono"', () => {
        const only = async (id: string, itemId: string): Promise<SetlistItem | undefined> => (await itemsOf(id)).find((item) => item.id === itemId);

        it('a use added in "mi tono" follows it; one put in another key is fixed there', async () => {
            await store.save('songs', { ...song('s3', 1), myShift: 2 });
            const list = await lists.create({ title: 'Misa', eventDate: null });
            await lists.addItem(list.id, 'entrada', 's3');
            await lists.addItem(list.id, 'salmo', 's3', 5);
            await lists.addItem(list.id, 'gloria', 's3', 2);
            const [follows, fixed, sameAsMine] = await itemsOf(list.id);

            assert.equal(follows?.fixed, undefined);
            assert.equal(fixed?.fixed, true);
            assert.equal(sameAsMine?.fixed, undefined, 'the key on screen was already "mi tono": nothing to fix');
        });

        it('a new "mi tono" moves the uses that follow it, in every list, and leaves a fixed one where it is', async () => {
            const one = await lists.create({ title: 'Uno', eventDate: null });
            const two = await lists.create({ title: 'Dos', eventDate: null });
            await lists.addItem(one.id, 'entrada', 's1');
            await lists.addItem(two.id, 'entrada', 's1');
            await lists.addItem(two.id, 'salida', 's1');
            const fixedId = (await itemsOf(two.id))[1]?.id ?? '';
            await lists.setTranspose(two.id, fixedId, 3);

            const moved = await lists.followMyShift('s1', 0, 4);

            assert.equal(moved, 2);
            assert.deepEqual((await itemsOf(one.id)).map((item) => item.transpose), [4]);
            assert.deepEqual((await itemsOf(two.id)).map((item) => item.transpose), [4, 3]);
        });

        it('saving a key for the list fixes it, so "mi tono" no longer moves it', async () => {
            const list = await lists.create({ title: 'Misa', eventDate: null });
            await lists.addItem(list.id, 'entrada', 's1');
            const itemId = (await itemsOf(list.id))[0]?.id ?? '';
            assert.equal((await only(list.id, itemId))?.fixed, undefined);

            await lists.setTranspose(list.id, itemId, 0);
            await lists.followMyShift('s1', 0, 5);

            assert.equal((await only(list.id, itemId))?.fixed, true);
            assert.equal(await transposeOf(list.id, itemId), 0, 'its own key, even when it is the same as the song\'s');
        });

        it('a use with no mark that is not in the old "mi tono" was set before the mark existed: it is its own and stays', async () => {
            const list = await lists.create({ title: 'Misa', eventDate: null });
            await lists.addItem(list.id, 'entrada', 's1');
            const itemId = (await itemsOf(list.id))[0]?.id ?? '';
            const saved = await store.get('setlists', list.id);
            await store.save('setlists', { ...(saved as Setlist), items: [{ ...(saved?.items[0] as SetlistItem), transpose: 7 }] });

            const moved = await lists.followMyShift('s1', 0, 4);

            assert.equal(moved, 0);
            assert.equal(await transposeOf(list.id, itemId), 7);
            assert.equal((await only(list.id, itemId))?.fixed, true, 'marked, so it is not guessed again');
        });

        it('a copy of a list keeps what is fixed', async () => {
            const list = await lists.create({ title: 'Misa', eventDate: null });
            await lists.addItem(list.id, 'entrada', 's1', 3);
            await lists.addItem(list.id, 'salida', 's1');

            const copy = await lists.duplicate(list.id);

            assert.deepEqual((await itemsOf(copy.id)).map((item) => item.fixed), [true, undefined]);
        });
    });

    describe('moving an item to another section', () => {
        it('moves it in the list, which refuses a section it does not have', async () => {
            const list = await lists.create({ title: 'Misa' });
            await lists.addItem(list.id, 'entrada', 's1');
            const itemId = (await itemsOf(list.id))[0]?.id ?? '';

            await lists.moveItemToPart(list.id, itemId, 'comunion');
            assert.equal((await itemsOf(list.id))[0]?.part, 'comunion');
            await assert.rejects(lists.moveItemToPart(list.id, itemId, 'nope'), /no existe/);
        });
    });

    describe('creating with songs', () => {
        it('makes the list and its items in one write, each song in "mi tono"', async () => {
            await store.save('songs', { ...song('s3', 1), myShift: 2 });

            const list = await lists.createWithSongs({ title: 'Misa' }, massSections(), [
                { part: 'entrada', songId: 's1' }, { part: 'comunion', songId: 's3' }, { part: 'entrada', songId: 's2' },
            ]);

            assert.deepEqual(list.items.map((item) => [item.part, item.songId, item.transpose]), [['entrada', 's1', 0], ['comunion', 's3', 2], ['entrada', 's2', 0]]);
            assert.deepEqual(await store.pending('setlists'), [list]);
            assert.equal(writes, 1, 'one change to send, not one per song');
        });

        it('leaves out a song the library no longer has', async () => {
            await store.save('songs', { ...song('s2', 2), deletedAt: 2 });

            const list = await lists.createWithSongs({}, massSections(), [{ part: 'entrada', songId: 's1' }, { part: 'entrada', songId: 's2' }, { part: 'entrada', songId: 'nope' }]);

            assert.deepEqual(list.items.map((item) => item.songId), ['s1']);
        });

        it('refuses a section the list does not show, and too many songs, and stores nothing', async () => {
            const off = massSections().map((part) => (part.id === 'gloria' ? { ...part, off: true as const } : part));

            await assert.rejects(lists.createWithSongs({}, off, [{ part: 'gloria', songId: 's1' }]), ValidationError);
            await assert.rejects(lists.createWithSongs({}, massSections(), [{ part: 'nope', songId: 's1' }]), ValidationError);
            const many = Array.from({ length: LIMITS.items + 1 }, () => ({ part: 'entrada', songId: 's1' }));
            await assert.rejects(lists.createWithSongs({}, massSections(), many), /hasta 80 cantos/);
            assert.deepEqual(await store.pending('setlists'), []);
            assert.equal(writes, 0);
        });

        it('makes a list from items already worked out, keeping their keys and divided pages, in one write', async () => {
            const items: SetlistItem[] = [
                { id: 'a', part: 'entrada', songId: 's1', transpose: 2, fixed: true, withNext: 'b', note: '' },
                { id: 'b', part: 'entrada', songId: 's2', transpose: 0, note: '' },
            ];
            const list = await lists.createFromItems({ title: 'Misa de Pascua', eventDate: null }, massSections(), items);

            assert.equal(list.title, 'Misa de Pascua');
            assert.equal(list.eventDate, null);
            assert.deepEqual(list.items, items);
            assert.equal(writes, 1);
            assert.deepEqual((await store.pending('setlists')).map((record) => record.id), [list.id]);
        });

        it('refuses too many items or one in a section the list lacks, and stores nothing', async () => {
            const item = (part: string): SetlistItem => ({ id: 'x', part, songId: 's1', transpose: 0, note: '' });

            await assert.rejects(lists.createFromItems({}, massSections(), [item('nope')]), ValidationError);
            await assert.rejects(lists.createFromItems({}, massSections(), Array.from({ length: LIMITS.items + 1 }, () => item('entrada'))), /hasta 80 cantos/);
            assert.deepEqual(await store.pending('setlists'), []);
            assert.equal(writes, 0);
        });

        it('is the same as create when there are no songs', async () => {
            const list = await lists.createWithSongs({}, massSections(), []);

            assert.deepEqual(list.items, []);
            assert.equal(list.title, 'Misa del 1 de noviembre');
        });
    });

    describe('creating', () => {
        it('starts for today, with a title made of the day, and queues it', async () => {
            const list = await lists.create();

            assert.deepEqual(list, {
                id: 'id-0', title: 'Misa del 1 de noviembre', eventDate: '2026-11-01', notes: '', parts: massSections(), starred: false, items: [],
                updatedAt: NOV_1, deletedAt: null,
            });
            assert.deepEqual(await store.pending('setlists'), [list]);
            assert.equal(writes, 1);
        });

        it('takes what the person gives, trimmed, and allows no date', async () => {
            const list = await lists.create({ title: '  Bodas  ', eventDate: null, notes: ' coro ' });

            assert.equal(list.title, 'Bodas');
            assert.equal(list.eventDate, null);
            assert.equal(list.notes, 'coro');
        });

        it('calls an undated list "Misa"', async () => {
            assert.equal((await lists.create({ eventDate: null })).title, 'Misa');
        });
    });

    describe('listing', () => {
        it('shows the most recently edited first, with or without a day, and hides the deleted', async () => {
            const first = await lists.create({ title: 'Primera', eventDate: '2026-12-25' });
            now += 1_000;
            const undated = await lists.create({ title: 'Sin fecha', eventDate: null });
            now += 1_000;
            const gone = await lists.create({ title: 'Borrada' });
            await lists.remove(gone.id);
            now += 1_000;
            await lists.update(first.id, { title: 'Primera, editada', eventDate: '2026-12-25', notes: '' });

            assert.deepEqual((await lists.list()).map((l) => l.id), [first.id, undated.id]);
        });

        it('breaks a tie of edits by id, so the order never flips', () => {
            const a = setlist('a', 10);
            const b = setlist('b', 10);

            assert.deepEqual([b, a].sort(recentFirst).map((l) => l.id), ['a', 'b']);
        });

        it('splits the starred (by title) from the rest (most recent first)', () => {
            const rosario = setlist('r', 5, { title: 'Rosario', starred: true });
            const avivamiento = setlist('v', 9, { title: 'Avivamiento', starred: true });
            const old = setlist('o', 1, { title: 'Misa vieja' });
            const recent = setlist('n', 7, { title: 'Misa nueva' });

            const { starred, others } = splitStarred([rosario, old, avivamiento, recent]);

            assert.deepEqual(starred.map((l) => l.id), ['v', 'r']);
            assert.deepEqual(others.map((l) => l.id), ['n', 'o']);
        });

        it('sorts starred titles the Spanish way (an accent is not after z)', () => {
            const { starred } = splitStarred([
                setlist('z', 1, { title: 'Zacarías', starred: true }),
                setlist('a', 1, { title: 'Ángeles', starred: true }),
                setlist('b', 1, { title: 'Bodas', starred: true }),
            ]);

            assert.deepEqual(starred.map((l) => l.id), ['a', 'b', 'z']);
        });
    });

    describe('starring', () => {
        it('stars and unstars with a newer stamp, and queues the change', async () => {
            const list = await lists.create({ title: 'Rosario', eventDate: null });
            now += 5_000;

            const starred = await lists.setStarred(list.id, true);

            assert.equal(starred.starred, true);
            assert.equal(starred.updatedAt, NOV_1 + 5_000);
            assert.equal((await lists.get(list.id))?.starred, true);
            assert.equal((await store.pending('setlists'))[0]?.starred, true);

            now += 1_000;
            assert.equal((await lists.setStarred(list.id, false)).starred, false);
        });

        it('keeps the star through other edits of the list', async () => {
            const list = await lists.create({ title: 'Rosario', eventDate: null });
            await lists.setStarred(list.id, true);
            now += 1_000;

            await lists.update(list.id, { title: 'Rosario en familia', eventDate: null, notes: '' });
            await lists.addItem(list.id, 'entrada', 's1');

            assert.equal((await lists.get(list.id))?.starred, true);
        });

        it('adds a song in the key given, or in "mi tono" when none is given', async () => {
            const list = await lists.create({ title: 'Misa', eventDate: null });
            await lists.addItem(list.id, 'entrada', 's1');
            await lists.addItem(list.id, 'salmo', 's1', 2);
            await lists.addItem(list.id, 'gloria', 's1', -14);
            const [own, given, wrapped] = (await lists.get(list.id))?.items ?? [];

            assert.equal(own?.transpose, 0);
            assert.equal(given?.transpose, 2);
            assert.equal(wrapped?.transpose, -2, 'kept within an octave, like everywhere else');
        });

        it('says so for a list that no longer exists', async () => {
            await assert.rejects(lists.setStarred('nope', true), /ya no existe/);
        });

        it('takes the star off a deleted list', async () => {
            const list = await lists.create();
            await lists.setStarred(list.id, true);
            now += 1_000;

            await lists.remove(list.id);

            assert.equal((await store.get('setlists', list.id))?.starred, false);
        });
    });

    describe('duplicating', () => {
        it('copies the songs in their parts and order, with the keys of the list, as "Copia de …" with no day, starred no more', async () => {
            const source = await lists.create({ title: 'Misa del domingo', eventDate: '2026-10-25', notes: 'algo' });
            await lists.addItem(source.id, 'comunion', 's2');
            await lists.addItem(source.id, 'entrada', 's1');
            await lists.addItem(source.id, 'comunion', 's1');
            const [first] = await itemsOf(source.id);
            await lists.setTranspose(source.id, first?.id ?? '', 3);
            await lists.setStarred(source.id, true);

            const copy = await lists.duplicate(source.id);

            assert.notEqual(copy.id, source.id);
            assert.equal(copy.title, 'Copia de Misa del domingo');
            assert.equal(copy.eventDate, null);
            assert.equal(copy.starred, false);
            assert.equal(copy.notes, '');
            assert.deepEqual(copy.items.map((item) => [item.part, item.songId, item.transpose, item.note]), [
                ['comunion', 's2', 3, ''], ['entrada', 's1', 0, ''], ['comunion', 's1', 0, ''],
            ]);
            const sourceIds = new Set((await itemsOf(source.id)).map((item) => item.id));
            assert.ok(copy.items.every((item) => !sourceIds.has(item.id)), 'its songs have ids of their own');
            assert.equal((await lists.get(source.id))?.starred, true, 'the original is left as it was');
            assert.deepEqual((await store.pending('setlists')).map((queued) => queued.id).includes(copy.id), true, 'it is queued to sync');
        });

        it('names a copy "Copia de" once, and cuts a long name to the limit', () => {
            assert.equal(copyTitle('Misa de octubre'), 'Copia de Misa de octubre');
            assert.equal(copyTitle('Copia de Misa de octubre'), 'Copia de Misa de octubre');
            const long = copyTitle('ñ'.repeat(LIMITS.title));
            assert.equal(Array.from(long).length, LIMITS.title);
            assert.ok(long.startsWith('Copia de ñ'));
        });

        it('leaves out a song that was deleted since', async () => {
            const source = await lists.create();
            await lists.addItem(source.id, 'entrada', 's1');
            await lists.addItem(source.id, 'salida', 's2');
            await store.save('songs', { ...song('s2', 5), deletedAt: 5 });

            const copy = await lists.duplicate(source.id);

            assert.deepEqual(copy.items.map((item) => item.songId), ['s1']);
        });

        it('says so for a list that no longer exists', async () => {
            await assert.rejects(lists.duplicate('nope'), /ya no existe/);
            const gone = await lists.create();
            await lists.remove(gone.id);
            await assert.rejects(lists.duplicate(gone.id), /ya no existe/);
        });
    });

    describe('editing the header', () => {
        it('updates title, day and notes with a newer stamp', async () => {
            const list = await lists.create();
            now += 5_000;

            const edited = await lists.update(list.id, { title: ' Misa de difuntos ', eventDate: '2026-11-02', notes: 'Todos los santos' });

            assert.equal(edited.title, 'Misa de difuntos');
            assert.equal(edited.eventDate, '2026-11-02');
            assert.equal(edited.updatedAt, NOV_1 + 5_000);
            assert.equal((await lists.get(list.id))?.notes, 'Todos los santos');
        });

        it('keeps the items when only the header changes', async () => {
            const list = await lists.create();
            await lists.addItem(list.id, 'entrada', 's1');

            await lists.update(list.id, { title: 'Otro', eventDate: null, notes: '' });

            assert.equal((await itemsOf(list.id)).length, 1);
        });

        it('stamps strictly later even when the clock is behind', async () => {
            const list = await lists.create();
            now = 10;

            const edited = await lists.update(list.id, { title: 'Otro', eventDate: null, notes: '' });

            assert.equal(edited.updatedAt, list.updatedAt + 1);
        });

        const invalid: [string, { title: string; eventDate: string | null; notes: string }, RegExp][] = [
            ['an empty title', { title: '  ', eventDate: null, notes: '' }, /título/],
            ['a long title', { title: 'a'.repeat(LIMITS.title + 1), eventDate: null, notes: '' }, /título.*largo/],
            ['a day that does not exist', { title: 'x', eventDate: '2026-02-30', notes: '' }, /fecha/],
            ['long notes', { title: 'x', eventDate: null, notes: 'a'.repeat(LIMITS.notes + 1) }, /notas.*largas/],
        ];
        for (const [name, draft, message] of invalid) {
            it(`refuses ${name}, in Spanish, and changes nothing`, async () => {
                const list = await lists.create();
                const before = writes;

                // A rejected promise, never a throw: the screen handles it with .catch
                await assert.rejects(
                    lists.update(list.id, draft),
                    (e: unknown) => e instanceof ValidationError && message.test(e.message),
                );

                assert.deepEqual(await lists.get(list.id), list);
                assert.equal(writes, before);
            });
        }

        it('reports a refusal as a rejected promise, not as an exception thrown at the caller', () => {
            const outcome = lists.update('nope', { title: '', eventDate: null, notes: '' });

            assert.ok(outcome instanceof Promise);
            return assert.rejects(outcome, /título/);
        });

        it('refuses to edit a list that no longer exists', async () => {
            await assert.rejects(lists.update('nope', { title: 'x', eventDate: null, notes: '' }), /ya no existe/);
        });
    });

    describe('deleting', () => {
        it('leaves a tombstone without items or notes, and is idempotent', async () => {
            const list = await lists.create({ notes: 'secreto' });
            await lists.addItem(list.id, 'entrada', 's1');
            now += 1_000;

            await lists.remove(list.id);
            const tombstone = await store.get('setlists', list.id);
            now += 1_000;
            await lists.remove(list.id);
            await lists.remove('nope');

            assert.equal(await lists.get(list.id), undefined);
            assert.equal(tombstone?.deletedAt, NOV_1 + 1_000);
            assert.deepEqual(tombstone?.items, []);
            assert.equal(tombstone?.notes, '');
            assert.equal((await store.get('setlists', list.id))?.deletedAt, NOV_1 + 1_000, 'deleting twice changes nothing');
            assert.equal((await store.pending('setlists'))[0]?.deletedAt, NOV_1 + 1_000);
        });
    });

    describe('putting a removed song back', () => {
        it('puts it where it was among the items, so "Deshacer" leaves the list as it was', async () => {
            const list = await lists.create();
            await lists.addItem(list.id, 'entrada', 's1');
            await lists.addItem(list.id, 'comunion', 's2');
            await lists.addItem(list.id, 'comunion', 's1');
            const before = await itemsOf(list.id);
            const removed = before[1] as SetlistItem;

            await lists.removeItem(list.id, removed.id);
            assert.equal((await itemsOf(list.id)).length, 2);
            await lists.restoreItem(list.id, removed, 1);

            assert.deepEqual(await itemsOf(list.id), before);
        });

        it('does nothing when it is already there, so a second "Deshacer" cannot double it', async () => {
            const list = await lists.create();
            await lists.addItem(list.id, 'entrada', 's1');
            const [only] = await itemsOf(list.id);

            await lists.restoreItem(list.id, only as SetlistItem, 0);

            assert.equal((await itemsOf(list.id)).length, 1);
        });

        it('keeps the key of the song it puts back', async () => {
            const list = await lists.create();
            await lists.addItem(list.id, 'entrada', 's1');
            const [added] = await itemsOf(list.id);
            await lists.shiftItem(list.id, (added as SetlistItem).id, 3);
            const [shifted] = await itemsOf(list.id);
            await lists.removeItem(list.id, (shifted as SetlistItem).id);

            await lists.restoreItem(list.id, shifted as SetlistItem, 0);

            assert.equal((await itemsOf(list.id))[0]?.transpose, 3);
        });

        it('refuses to go past the most songs a list takes', async () => {
            const list = await lists.create();
            for (let n = 0; n < LIMITS.items; n++) {
                await lists.addItem(list.id, 'comunion', 's1');
            }

            await assert.rejects(
                lists.restoreItem(list.id, { id: 'extra', part: 'entrada', songId: 's1', transpose: 0, note: '' }, 0),
                ValidationError,
            );
        });
    });

    describe('a song whose written key moved', () => {
        it('moves every use of it the other way, so each sounds as it did, and leaves the other songs alone', async () => {
            const first = await lists.create();
            const second = await lists.create();
            await lists.addItem(first.id, 'entrada', 's1');
            await lists.addItem(first.id, 'salida', 's2');
            await lists.addItem(second.id, 'comunion', 's1');
            const [one, two] = await itemsOf(first.id);
            await lists.setTranspose(first.id, one?.id ?? '', 5);
            await lists.setTranspose(first.id, two?.id ?? '', 3);

            const touched = await lists.retuneSong('s1', 2);

            assert.equal(touched.length, 2);
            assert.deepEqual((await itemsOf(first.id)).map((item) => item.transpose), [3, 3]);
            assert.deepEqual((await itemsOf(second.id)).map((item) => item.transpose), [-2]);
        });

        it('keeps the shift the shortest way round', async () => {
            const list = await lists.create();
            await lists.addItem(list.id, 'entrada', 's1');
            const [only] = await itemsOf(list.id);
            await lists.setTranspose(list.id, only?.id ?? '', -5);

            await lists.retuneSong('s1', 3);

            assert.deepEqual((await itemsOf(list.id)).map((item) => item.transpose), [4]);
        });

        it('writes nothing for a song that is in no list', async () => {
            const before = writes;

            assert.deepEqual(await lists.retuneSong('s1', 2), []);
            assert.equal(writes, before);
        });
    });

    describe('sections', () => {
        const own: PartDef[] = [{ id: 'p-uno', name: 'Primer misterio' }, { id: 'p-dos', name: 'Segundo misterio', optional: true }];

        it('gives a new list the sections of the Mass, a copy of its own', async () => {
            const a = await lists.create();
            const b = await lists.create();

            assert.deepEqual(a.parts, massSections());
            assert.notEqual(a.parts, b.parts, 'not shared between lists');
        });

        it('makes a list with the sections it is given, trimmed', async () => {
            const list = await lists.create({}, [{ id: 'p-uno', name: '  Cantos  ' }]);

            assert.deepEqual(list.parts, [{ id: 'p-uno', name: 'Cantos' }]);
        });

        it('refuses to make a list with no sections, with an empty name, or with the same id twice', async () => {
            await assert.rejects(lists.create({}, []), /al menos una sección/);
            await assert.rejects(lists.create({}, [{ id: 'a', name: ' ' }]), /necesita un nombre/);
            await assert.rejects(lists.create({}, [{ id: 'a', name: 'A' }, { id: 'a', name: 'B' }]), /mismo identificador/);
            assert.equal((await lists.list()).length, 0, 'nothing was saved');
        });

        it('keeps the sections in a copy of the list', async () => {
            const source = await lists.create({}, own);
            await lists.addItem(source.id, 'p-dos', 's1');

            const copy = await lists.duplicate(source.id);

            assert.deepEqual(copy.parts, own);
            assert.deepEqual(copy.items.map((item) => item.part), ['p-dos']);
        });

        it('adds songs only to a section the list shows', async () => {
            const list = await lists.create({}, own);
            await lists.setPartOff(list.id, 'p-dos', true);

            await lists.addItem(list.id, 'p-uno', 's1');
            await assert.rejects(lists.addItem(list.id, 'p-dos', 's1'), /sección no existe/, 'switched off');
            await assert.rejects(lists.addItem(list.id, 'entrada', 's1'), /sección no existe/, 'not in this list');
        });

        it('switches a section off and on again where it was, and queues the change', async () => {
            const list = await lists.create();
            const before = writes;

            const off = await lists.setPartOff(list.id, 'gloria', true);
            assert.equal(off.parts.find((part) => part.id === 'gloria')?.off, true);
            assert.deepEqual(visibleParts(off).map((part) => part.id).includes('gloria'), false);

            const on = await lists.setPartOff(list.id, 'gloria', false);
            assert.deepEqual(on.parts, massSections(), 'the same sections in the same order');
            assert.equal(writes, before + 2);
        });

        it('keeps what a section says about itself when it is switched off', async () => {
            const list = await lists.create();

            const off = await lists.setPartOff(list.id, 'memorial', true);

            const memorial = off.parts.find((part) => part.id === 'memorial');
            assert.equal(memorial?.optional, true);
            assert.match(memorial?.note ?? '', /consagración/);
        });

        it('does not switch off a section that holds songs, and says which', async () => {
            const list = await lists.create();
            await lists.addItem(list.id, 'entrada', 's1');

            await assert.rejects(lists.setPartOff(list.id, 'entrada', true), /«Canto de entrada» tiene cantos/);
            assert.equal((await lists.get(list.id))?.parts.find((part) => part.id === 'entrada')?.off, undefined);
        });

        it('does not switch off the last section that is on', async () => {
            const list = await lists.create({}, own);
            await lists.setPartOff(list.id, 'p-dos', true);

            await assert.rejects(lists.setPartOff(list.id, 'p-uno', true), /al menos una sección encendida/);
        });

        it('refuses to switch off a section the list does not have as if it were nothing', async () => {
            const list = await lists.create({}, own);

            const same = await lists.setPartOff(list.id, 'inventada', true);

            assert.deepEqual(same.parts, own);
        });

        it('adds a section of the person\'s own at the end, with an id made on the device, and one of the Mass with its own id', async () => {
            const list = await lists.create({}, own);

            const withOwn = await lists.addPart(list.id, '  Tercer misterio ');
            const added = withOwn.parts.at(-1);
            assert.equal(added?.name, 'Tercer misterio');
            assert.match(added?.id ?? '', /^p-[a-z0-9]{1,8}$/, 'the id is not made of the name');

            const withMass = await lists.addPart(list.id, 'Canto de salida', massSections().find((part) => part.id === 'salida'));
            assert.deepEqual(withMass.parts.at(-1), { id: 'salida', name: 'Canto de salida' });
            await assert.rejects(lists.addPart(list.id, 'Salida', massSections().find((part) => part.id === 'salida')), /mismo identificador/);
            await assert.rejects(lists.addPart(list.id, '   '), /necesita un nombre/);
        });

        it('stops at the limit of sections', async () => {
            const list = await lists.create({}, Array.from({ length: LIMITS.parts }, (_, i) => ({ id: `p-${i}`, name: `S${i}` })));

            await assert.rejects(lists.addPart(list.id, 'Una más'), /hasta 30 secciones/);
        });

        it('renames a section and its songs stay in it', async () => {
            const list = await lists.create({}, own);
            await lists.addItem(list.id, 'p-uno', 's1');

            const renamed = await lists.renamePart(list.id, 'p-uno', ' Misterio primero ');

            assert.equal(renamed.parts[0]?.name, 'Misterio primero');
            assert.equal(renamed.parts[0]?.id, 'p-uno');
            assert.deepEqual(renamed.items.map((item) => item.part), ['p-uno']);
            await assert.rejects(lists.renamePart(list.id, 'p-uno', ''), /necesita un nombre/);
        });

        it('moves a section up and down, and one at an end stays where it is', async () => {
            const list = await lists.create({}, [...own, { id: 'p-tres', name: 'Tercero' }]);
            const order = async (direction: -1 | 1, part: string): Promise<string[]> =>
                (await lists.movePart(list.id, part, direction)).parts.map((candidate) => candidate.id);

            assert.deepEqual(await order(-1, 'p-tres'), ['p-uno', 'p-tres', 'p-dos']);
            assert.deepEqual(await order(1, 'p-uno'), ['p-tres', 'p-uno', 'p-dos']);
            assert.deepEqual(await order(-1, 'p-tres'), ['p-tres', 'p-uno', 'p-dos'], 'the first cannot go up');
            assert.deepEqual(await order(1, 'p-dos'), ['p-tres', 'p-uno', 'p-dos'], 'the last cannot go down');
        });

        it('deletes an empty section, but not one that holds songs or the last one', async () => {
            const list = await lists.create({}, own);
            await lists.addItem(list.id, 'p-uno', 's1');

            await assert.rejects(lists.removePart(list.id, 'p-uno'), /«Primer misterio» tiene cantos/);
            const next = await lists.removePart(list.id, 'p-dos');
            assert.deepEqual(next.parts.map((part) => part.id), ['p-uno']);
            const alone = await lists.create({}, [{ id: 'solo', name: 'Solo' }]);
            await assert.rejects(lists.removePart(alone.id, 'solo'), /al menos una sección/);
        });

        it('replaces the sections, limits them and refuses a list over the limit of bytes', async () => {
            const list = await lists.create({}, own);

            await assert.rejects(lists.setParts(list.id, Array.from({ length: LIMITS.parts + 1 }, (_, i) => ({ id: `p-${i}`, name: 'S' }))), /hasta 30 secciones/);
            await assert.rejects(lists.setParts(list.id, [{ id: 'a', name: 'x'.repeat(LIMITS.partName + 1) }]), /demasiado largo/);
            await assert.rejects(
                lists.setParts(list.id, Array.from({ length: 30 }, (_, i) => ({ id: `p-${i}`, name: 'S', note: 'n'.repeat(300) }))),
                /demasiado grandes/,
            );
            assert.deepEqual((await lists.get(list.id))?.parts, own, 'the list is as it was');

            const next = await lists.setParts(list.id, [{ id: 'p-dos', name: 'Dos' }, { id: 'p-uno', name: 'Uno' }]);
            assert.deepEqual(next.parts.map((part) => part.id), ['p-dos', 'p-uno']);
        });
    });

    describe('adding songs', () => {
        it('starts a song in the key its owner sings it in, and keeps it when "mi tono" changes later', async () => {
            await store.save('songs', song('s3', 1, { myShift: 2 }));
            const list = await lists.create();

            await lists.addItem(list.id, 'entrada', 's3');
            await store.save('songs', song('s3', 2, { myShift: -4 }));
            await lists.addItem(list.id, 'salida', 's1');

            assert.deepEqual((await itemsOf(list.id)).map((item) => item.transpose), [2, 0]);
        });

        it('adds at the end of the part with no change of key, and one song can be there twice', async () => {
            const list = await lists.create();

            await lists.addItem(list.id, 'comunion', 's1');
            await lists.addItem(list.id, 'comunion', 's2');
            await lists.addItem(list.id, 'comunion', 's1');

            const items = await itemsOf(list.id);
            assert.deepEqual(items.map((i) => i.songId), ['s1', 's2', 's1']);
            assert.equal(new Set(items.map((i) => i.id)).size, 3);
            assert.ok(items.every((i) => i.part === 'comunion' && i.transpose === 0 && i.note === ''));
        });

        it('refuses a part that is not in the Mass, a song that does not exist and a deleted one', async () => {
            const list = await lists.create();
            await store.save('songs', song('dead', 5, { deletedAt: 5 }));

            await assert.rejects(lists.addItem(list.id, 'inventada', 's1'), /sección no existe/);
            await assert.rejects(lists.addItem(list.id, 'entrada', 'nope'), /ya no existe/);
            await assert.rejects(lists.addItem(list.id, 'entrada', 'dead'), /ya no existe/);

            assert.deepEqual(await itemsOf(list.id), []);
        });

        it('refuses the 81st song', async () => {
            const list = await lists.create();
            for (let i = 0; i < LIMITS.items; i++) {
                await lists.addItem(list.id, MASS_PARTS[i % MASS_PARTS.length]?.id ?? 'entrada', 's1');
            }

            await assert.rejects(lists.addItem(list.id, 'entrada', 's1'), /hasta 80/);
            assert.equal((await itemsOf(list.id)).length, LIMITS.items);
        });

        it('does not touch the song itself', async () => {
            const before = await store.get('songs', 's1');
            const queued = await store.pending('songs');
            const list = await lists.create();
            const item = (await lists.addItem(list.id, 'entrada', 's1')).items[0];

            await lists.setTranspose(list.id, item?.id ?? '', 5);

            assert.deepEqual(await store.get('songs', 's1'), before);
            assert.deepEqual(await store.pending('songs'), queued, 'and it is not queued to be sent again');
        });
    });

    describe('changing an item', () => {
        let list: Setlist;
        let first: string;
        let second: string;
        let other: string;
        beforeEach(async () => {
            list = await lists.create();
            await lists.addItem(list.id, 'comunion', 's1');
            await lists.addItem(list.id, 'entrada', 's2');
            await lists.addItem(list.id, 'comunion', 's2');
            const items = await itemsOf(list.id);
            [first, other, second] = [items[0]?.id ?? '', items[1]?.id ?? '', items[2]?.id ?? ''];
        });

        it('removes an item', async () => {
            await lists.removeItem(list.id, first);

            assert.deepEqual((await itemsOf(list.id)).map((i) => i.id), [other, second]);
        });

        it('moves an item among those of its own part only', async () => {
            await lists.moveItem(list.id, second, -1);

            const items = await itemsOf(list.id);
            assert.deepEqual(itemsOfPart(items, 'comunion').map((i) => i.id), [second, first]);
            assert.deepEqual(itemsOfPart(items, 'entrada').map((i) => i.id), [other]);

            await lists.moveItem(list.id, second, 1);

            assert.deepEqual(itemsOfPart(await itemsOf(list.id), 'comunion').map((i) => i.id), [first, second]);
        });

        it('does nothing at the ends of a part or for an item that is not there', async () => {
            const before = await lists.get(list.id);

            await lists.moveItem(list.id, first, -1);
            await lists.moveItem(list.id, second, 1);
            await lists.moveItem(list.id, other, 1);
            await lists.moveItem(list.id, 'nope', 1);

            assert.deepEqual((await lists.get(list.id))?.items, before?.items);
        });

        it('shifts the key up and down, around the octave', async () => {
            await lists.shiftItem(list.id, first, 1);
            await lists.shiftItem(list.id, first, 1);
            assert.equal(await transposeOf(list.id, first), 2);

            await lists.shiftItem(list.id, first, -3);
            assert.equal(await transposeOf(list.id, first), -1);

            await lists.setTranspose(list.id, first, 11);
            await lists.shiftItem(list.id, first, 1);
            assert.equal(await transposeOf(list.id, first), 0, '11 + 1 comes round to the original key');

            await lists.setTranspose(list.id, first, -11);
            await lists.shiftItem(list.id, first, -1);
            assert.equal(await transposeOf(list.id, first), 0);
        });

        it('sets a key directly, kept within −11…11 and without "-0"', async () => {
            await lists.setTranspose(list.id, first, 14);
            assert.equal(await transposeOf(list.id, first), 2);
            await lists.setTranspose(list.id, first, -12);
            assert.ok(Object.is(await transposeOf(list.id, first), 0), 'plain zero');
            await lists.setTranspose(list.id, first, 0);
            assert.equal(await transposeOf(list.id, other), 0, 'other items are left alone');
        });

        it('counts two quick taps on "+" as two', async () => {
            await Promise.all([lists.shiftItem(list.id, first, 1), lists.shiftItem(list.id, first, 1), lists.shiftItem(list.id, first, 1)]);

            assert.equal(await transposeOf(list.id, first), 3);
            assert.equal((await lists.get(list.id))?.updatedAt, NOV_1 + 3 + 3, 'each one is a newer version');
        });

        it('keeps working after a change that failed', async () => {
            const failed = lists.addItem(list.id, 'no-existe', 's1');
            const fine = lists.shiftItem(list.id, first, 1);

            await assert.rejects(failed, /no existe/);
            await fine;

            assert.equal(await transposeOf(list.id, first), 1);
        });
    });

    describe('using a song', () => {
        it('finds the lists that have it, ignoring deleted lists', async () => {
            const a = await lists.create({ title: 'A' });
            const b = await lists.create({ title: 'B' });
            const c = await lists.create({ title: 'C' });
            await lists.addItem(a.id, 'entrada', 's1');
            await lists.addItem(b.id, 'entrada', 's2');
            await lists.addItem(c.id, 'salida', 's1');
            await lists.remove(c.id);

            assert.deepEqual((await lists.using('s1')).map((l) => l.title), ['A']);
            assert.deepEqual((await lists.using('nobody')), []);
        });
    });
});

describe('reading a list', () => {
    const item = (id: string, part: string): SetlistItem => ({ id, part, songId: 's', transpose: 0, note: '' });

    it('says which moves a song can make inside its own part', () => {
        const items = [item('a', 'comunion'), item('b', 'entrada'), item('c', 'comunion'), item('d', 'comunion')];

        const none = { up: false, down: false, toStart: false, toEnd: false };
        assert.deepEqual(moveOptions(items, 'b'), none, 'alone in its part: no move at all');
        assert.deepEqual(moveOptions(items, 'a'), { up: false, down: true, toStart: false, toEnd: true });
        assert.deepEqual(moveOptions(items, 'c'), { up: true, down: true, toStart: true, toEnd: true });
        assert.deepEqual(moveOptions(items, 'd'), { up: true, down: false, toStart: true, toEnd: false });
        assert.deepEqual(moveOptions(items, 'zzz'), none, 'an item that is gone has none');
    });

    it('offers "al inicio" and "al final" only when they say more than up and down (more than two songs)', () => {
        const two = [item('a', 'comunion'), item('b', 'comunion')];

        assert.deepEqual(moveOptions(two, 'b'), { up: true, down: false, toStart: false, toEnd: false });
        assert.deepEqual(moveOptions(two, 'a'), { up: false, down: true, toStart: false, toEnd: false });
    });

    describe('moving an item to another section', () => {
        const items = [item('a', 'comunion'), item('x', 'entrada'), item('b', 'comunion'), item('y', 'salida')];
        const ids = (list: SetlistItem[]): string[] => list.map((i) => i.id);

        it('puts it at the end of that section, keeping its key and note, and leaves the others in order', () => {
            const moved = movedToPart([{ ...items[0] as SetlistItem, transpose: 3, note: 'lento' }, ...items.slice(1)], 'a', 'entrada');

            assert.deepEqual(moved.filter((i) => i.part === 'entrada').map((i) => i.id), ['x', 'a']);
            assert.deepEqual(moved.filter((i) => i.part === 'comunion').map((i) => i.id), ['b']);
            assert.deepEqual(moved.find((i) => i.id === 'a'), { ...items[0], transpose: 3, note: 'lento', part: 'entrada' });
        });

        it('goes anywhere in the list when the section is empty, and changes nothing for the same section or a missing item', () => {
            assert.equal(movedToPart(items, 'a', 'ofertorio').find((i) => i.id === 'a')?.part, 'ofertorio');
            assert.deepEqual(ids(movedToPart(items, 'a', 'comunion')), ids(items));
            assert.deepEqual(ids(movedToPart(items, 'zzz', 'entrada')), ids(items));
        });
    });

    describe('putting an item at a place among those of its section', () => {
        const items = [item('a', 'comunion'), item('x', 'entrada'), item('b', 'comunion'), item('c', 'comunion'), item('y', 'salida'), item('d', 'comunion')];
        const ids = (list: SetlistItem[]): string[] => list.map((i) => i.id);

        it('moves to the start, the middle and the end of its own section, the others keeping their order', () => {
            assert.deepEqual(ids(reordered(items, 'd', 0)), ['d', 'a', 'x', 'b', 'c', 'y'], 'start');
            assert.deepEqual(ids(reordered(items, 'a', 2)), ['x', 'b', 'c', 'y', 'a', 'd'], 'middle');
            assert.deepEqual(ids(reordered(items, 'a', 3)), ['x', 'b', 'c', 'y', 'd', 'a'], 'end');
            assert.deepEqual(ids(reordered(items, 'c', 1)), ['a', 'x', 'c', 'b', 'y', 'd'], 'one place up');
        });

        it('never touches the items of another section', () => {
            const moved = reordered(items, 'b', 3);

            assert.deepEqual(ids(moved.filter((i) => i.part === 'entrada')), ['x']);
            assert.deepEqual(ids(moved.filter((i) => i.part === 'salida')), ['y']);
            assert.deepEqual(ids(moved.filter((i) => i.part === 'comunion')), ['a', 'c', 'd', 'b']);
        });

        it('brings a place out of range into range, and changes nothing for an item that is gone or alone', () => {
            assert.deepEqual(ids(reordered(items, 'a', 99)), ids(reordered(items, 'a', 3)));
            assert.deepEqual(ids(reordered(items, 'a', -5).filter((i) => i.part === 'comunion')), ['a', 'b', 'c', 'd'], 'the first place');
            assert.deepEqual(ids(reordered(items, 'zzz', 0)), ids(items));
            assert.deepEqual(ids(reordered(items, 'x', 0)), ids(items), 'alone in its section');
        });

        it('does not change the list it is given', () => {
            const before = ids(items);

            reordered(items, 'd', 0);

            assert.deepEqual(ids(items), before);
        });
    });

    const list = (parts: PartDef[], items: SetlistItem[]): Pick<Setlist, 'parts' | 'items'> => ({ parts, items });
    const mass = massSections();

    it('numbers a song by its place in the order of the list, which is how singing names it', () => {
        const items = [item('1', 'salida'), item('2', 'comunion'), item('3', 'entrada')];

        assert.equal(positionInList(list(mass, items), '3'), 1);
        assert.equal(positionInList(list(mass, items), '2'), 2);
        assert.equal(positionInList(list(mass, items), '1'), 3);
        assert.equal(positionInList(list(mass, items), 'zzz'), 0);
    });

    it('puts the items in the order of the sections, and keeps the order inside a section', () => {
        const items = [item('1', 'salida'), item('2', 'comunion'), item('3', 'entrada'), item('4', 'comunion'), item('5', 'gloria')];

        assert.deepEqual(inListOrder(list(mass, items)).map((i) => i.id), ['3', '5', '2', '4', '1']);
    });

    it('follows the order of the list\'s own sections, not the Mass\'s', () => {
        const parts: PartDef[] = [{ id: 'p-b', name: 'Segundo' }, { id: 'p-a', name: 'Primero' }];
        const items = [item('1', 'p-a'), item('2', 'p-b'), item('3', 'p-a')];

        assert.deepEqual(inListOrder(list(parts, items)).map((i) => i.id), ['2', '1', '3']);
    });

    it('sends a section the list does not show to the end instead of dropping it, and says which items they are', () => {
        const items = [item('1', 'futura'), item('2', 'entrada'), item('3', 'gloria')];
        const parts = mass.map((part) => (part.id === 'gloria' ? { ...part, off: true as const } : part));

        assert.deepEqual(inListOrder(list(parts, items)).map((i) => i.id), ['2', '1', '3']);
        assert.deepEqual(strayItems(list(parts, items)).map((i) => i.id), ['1', '3'], 'an unknown and a switched-off section');
        assert.equal(partIndex(visibleParts({ parts }), 'futura'), visibleParts({ parts }).length);
        assert.equal(partIndex(mass, 'entrada'), 0);
    });

    it('reads a list with no sections as the Mass instead of an empty screen', () => {
        assert.equal(partsOf({ parts: [] }).length, mass.length);
        assert.equal(partsOf({} as Pick<Setlist, 'parts'>).length, mass.length);
        assert.equal(partName({ parts: [] }, 'entrada'), 'Canto de entrada');
        assert.equal(partName({ parts: mass }, 'inventada'), undefined);
    });

    it('does not change the list it is given', () => {
        const items = [item('1', 'salida'), item('2', 'entrada')];

        inListOrder(list(mass, items));

        assert.deepEqual(items.map((i) => i.id), ['1', '2']);
    });

    it('names a new list after its day', () => {
        assert.equal(defaultTitle('2026-12-25'), 'Misa del 25 de diciembre');
    });
});
