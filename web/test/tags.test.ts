import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { tagsFirst } from '../src/data/tags.ts';

describe('tagsFirst', () => {
    it('puts the section\'s tag first and keeps the order of the rest', () => {
        assert.deepEqual(tagsFirst(['Adviento', 'Entrada', 'Cuaresma'], 'Entrada'), ['Entrada', 'Adviento', 'Cuaresma']);
    });

    it('finds the tag without accents or capitals, and keeps how the song spells it', () => {
        assert.deepEqual(tagsFirst(['Cuaresma', 'comunion'], 'Comunión'), ['comunion', 'Cuaresma']);
    });

    it('leaves the tags as they are when the song lacks the section\'s tag', () => {
        assert.deepEqual(tagsFirst(['Adviento', 'Cuaresma'], 'Entrada'), ['Adviento', 'Cuaresma']);
        assert.deepEqual(tagsFirst([], 'Entrada'), []);
    });
});
