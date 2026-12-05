import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { plan, validValue, type Held } from '../src/account-settings.ts';

const NOW = 1_000_000;

describe('what the account and a device each keep of the settings', () => {
    it('takes what the account holds when the device never chose it', () => {
        const result = plan({}, { notation: { value: 'english', updatedAt: 500 } }, NOW);
        assert.deepEqual(result.adopt, { notation: { value: 'english', updatedAt: 500 } });
        assert.deepEqual(result.send, {});
    });

    it('sends what the account does not hold, stamping a choice that never had a moment', () => {
        const local: Held = { keepAwake: { value: false, updatedAt: 0 }, notation: { value: 'latin', updatedAt: 700 } };
        const result = plan(local, {}, NOW);
        assert.deepEqual(result.send, { keepAwake: { value: false, updatedAt: NOW }, notation: { value: 'latin', updatedAt: 700 } });
        assert.deepEqual(result.adopt, {});
    });

    it('the later choice of each setting wins, each on its own', () => {
        const local: Held = { notation: { value: 'latin', updatedAt: 900 }, colors: { value: 'ambar', updatedAt: 100 } };
        const remote = { notation: { value: 'english', updatedAt: 800 }, colors: { value: 'verde', updatedAt: 200 } };
        const result = plan(local, remote, NOW);
        assert.deepEqual(result.send, { notation: { value: 'latin', updatedAt: 900 } });
        assert.deepEqual(result.adopt, { colors: { value: 'verde', updatedAt: 200 } });
    });

    it('does nothing when both agree, and the account wins over a value never stamped', () => {
        assert.deepEqual(plan({ notation: { value: 'latin', updatedAt: 5 } }, { notation: { value: 'latin', updatedAt: 5 } }, NOW), { adopt: {}, send: {} });
        const result = plan({ notation: { value: 'latin', updatedAt: 0 } }, { notation: { value: 'english', updatedAt: 1 } }, NOW);
        assert.deepEqual(result.adopt, { notation: { value: 'english', updatedAt: 1 } });
        assert.deepEqual(result.send, {});
    });

    it('ignores what it does not know or cannot have, and sends its own value instead', () => {
        const remote = { notation: { value: 'klingon', updatedAt: 99 }, lyricSize: { value: 3, updatedAt: 99 }, instruments: { value: [], updatedAt: 99 } };
        const local: Held = { notation: { value: 'latin', updatedAt: 10 } };
        const result = plan(local, remote, NOW);
        assert.deepEqual(result.adopt, {});
        assert.deepEqual(result.send, { notation: { value: 'latin', updatedAt: 10 } });
    });

    it('knows which values each setting can take', () => {
        assert.ok(validValue('notation', 'english') && !validValue('notation', 'en'));
        assert.ok(validValue('colors', 'ambar') && !validValue('colors', 'Rojo <b>') && !validValue('colors', 3));
        assert.ok(validValue('keepAwake', false) && !validValue('keepAwake', 'no'));
        assert.ok(validValue('chordDiagrams', false) && !validValue('chordDiagrams', 'no') && !validValue('chordDiagrams', 0));
        assert.ok(validValue('instruments', ['guitar', 'piano']));
        assert.ok(!validValue('instruments', []) && !validValue('instruments', ['lute']) && !validValue('instruments', ['guitar', 'guitar']));
    });
});
