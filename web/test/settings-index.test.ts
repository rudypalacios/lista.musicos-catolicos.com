import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isSettingsSection, SETTING_ENTRIES, SETTINGS_SECTIONS, searchSettings, summaryOf, type SummaryInput } from '../src/settings-index.ts';

const INPUT: SummaryInput = { notation: 'latin', colorsLabel: 'Clásico', diagrams: true, instrumentLabels: ['Guitarra', 'Piano'], keepAwake: true, columns: 'auto' };

describe('the map of Ajustes', () => {
    it('puts every setting in a category that exists, once', () => {
        const ids = SETTING_ENTRIES.map((entry) => entry.id);
        assert.equal(new Set(ids).size, ids.length, 'ids are what the search points at: they cannot repeat');
        for (const entry of SETTING_ENTRIES) {
            assert.ok(isSettingsSection(entry.section), entry.id);
            assert.match(entry.id, /^[a-z]{1,20}$/, 'the route only keeps a word');
        }
        for (const section of SETTINGS_SECTIONS) {
            assert.ok(SETTING_ENTRIES.some((entry) => entry.section === section), `${section} has something in it`);
        }
    });

    it('finds a setting by its label, its words or its category, with no accents and whatever the case', () => {
        assert.deepEqual(searchSettings('colores').map((entry) => entry.id), ['colores']);
        assert.deepEqual(searchSettings('COLUM').map((entry) => entry.id), ['columnas']);
        assert.ok(searchSettings('guitarra').some((entry) => entry.id === 'instrumentos'));
        assert.ok(searchSettings('privacidad').some((entry) => entry.id === 'privacidad'));
        assert.ok(searchSettings('como instalar').some((entry) => entry.id === 'instalar'), 'accents are not needed');
        assert.ok(searchSettings('apagar').some((entry) => entry.id === 'diagramas' || entry.id === 'encendida'));
        assert.ok(searchSettings('lectura').every((entry) => entry.section === 'lectura'), 'the name of a category finds what is in it');
    });

    it('needs every word, and says nothing for an empty or unknown query', () => {
        assert.deepEqual(searchSettings(''), []);
        assert.deepEqual(searchSettings('   '), []);
        assert.deepEqual(searchSettings('columnas universo'), []);
        assert.deepEqual(searchSettings('pantalla ajustar').map((entry) => entry.id), ['ajustar']);
    });

    it('says under each category how it is set', () => {
        assert.equal(summaryOf('lectura', INPUT), 'Do, Re, Mi · Clásico');
        assert.equal(summaryOf('lectura', { ...INPUT, notation: 'english', colorsLabel: 'Ámbar y celeste' }), 'C, D, E · Ámbar y celeste');
        assert.equal(summaryOf('instrumentos', INPUT), 'Diagramas: Guitarra, Piano');
        assert.equal(summaryOf('instrumentos', { ...INPUT, diagrams: false }), 'Diagramas apagados');
        assert.equal(summaryOf('pantalla', INPUT), 'Pantalla encendida · columnas auto');
        assert.equal(summaryOf('pantalla', { ...INPUT, keepAwake: false, columns: 'two' }), 'Se apaga sola · 2 columnas');
        assert.ok(summaryOf('ayuda', INPUT).length > 0);
    });
});
