import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CODE_PATTERN, shareFailure, openedRow, sharedByMe, shareSummary, shareUrl } from '../src/share.ts';

describe('shareUrl', () => {
    it('is the address of this site and the code', () => {
        assert.equal(shareUrl('https://lista.musicos-catolicos.com', 'a'.repeat(32)), `https://lista.musicos-catolicos.com/c/${'a'.repeat(32)}`);
    });
});

describe('CODE_PATTERN', () => {
    it('is 32 lower-case hex characters and nothing else', () => {
        assert.ok(CODE_PATTERN.test('0123456789abcdef0123456789abcdef'));
        for (const bad of ['', 'abc', 'A'.repeat(32), 'g'.repeat(32), `${'a'.repeat(32)}0`, `${'a'.repeat(31)}/`]) {
            assert.equal(CODE_PATTERN.test(bad), false, bad);
        }
    });
});

describe('shareSummary', () => {
    it('says what the link carries', () => {
        assert.match(shareSummary(true), /letra y acordes/);
        assert.match(shareSummary(false), /solo el orden/);
    });
});

describe('shareFailure', () => {
    it('says offline in its own words and passes the server\'s message on', () => {
        assert.match(shareFailure({ status: 0, message: 'Sin conexión.' }), /necesita conexión/);
        assert.equal(shareFailure({ status: 404, message: 'Este listado todavía no está en el servidor.' }), 'Este listado todavía no está en el servidor.');
        assert.match(shareFailure({ status: 401, message: 'Inicia sesión para continuar.' }), /iniciar sesión con tu cuenta/);
        assert.match(shareFailure(null), /No se pudo compartir/);
    });
});

describe('sharedByMe', () => {
    it('puts lists and songs in one row list, the latest link first, saying what each carries', () => {
        const rows = sharedByMe({
            lists: [
                { id: 'l1', title: 'Misa', code: 'a', withLyrics: true, createdAt: 10 },
                { id: 'l2', title: 'Rosario', code: 'b', withLyrics: false, createdAt: 30 },
            ],
            songs: [
                { id: 's1', title: 'Pan de vida', author: '', code: 'c', createdAt: 20 },
                { id: 's2', title: 'Ven', author: 'Ana', code: 'd', createdAt: 5 },
            ],
        });
        assert.deepEqual(rows.map((row) => row.title), ['Rosario', 'Pan de vida', 'Misa', 'Ven']);
        assert.deepEqual(rows.map((row) => row.detail), ['Listado · solo el orden', 'Canto', 'Listado · con letra y acordes', 'Canto · Ana']);
        assert.deepEqual(sharedByMe({ lists: [], songs: [] }), []);
    });
});

describe('openedRow', () => {
    it('says what a link is, and that a stopped one is no longer available', () => {
        const base = { code: 'a', openedAt: 1 };
        assert.deepEqual(openedRow({ ...base, available: true, kind: 'list', title: 'Misa', withLyrics: true }),
            { title: 'Misa', detail: 'Listado · con letra y acordes', available: true });
        assert.deepEqual(openedRow({ ...base, available: true, kind: 'list', title: 'Misa', withLyrics: false }).detail, 'Listado · solo el orden');
        assert.deepEqual(openedRow({ ...base, available: true, kind: 'song', title: 'Ven', author: 'Ana' }).detail, 'Canto · Ana');
        assert.deepEqual(openedRow({ ...base, available: true, kind: 'song', title: 'Ven', author: '' }).detail, 'Canto');
        assert.deepEqual(openedRow({ ...base, available: false }), { title: 'Enlace que ya no funciona', detail: 'Ya no está disponible', available: false });
    });
});
