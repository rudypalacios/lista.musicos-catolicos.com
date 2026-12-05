import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import type { Chosen } from '../src/account-settings.ts';

/** A localStorage the prefs can use (the node test has none) */
const store = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
    value: { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => void store.set(key, value) },
    configurable: true,
});
// settings.ts paints the colours on the page when the account brings them
Object.defineProperty(globalThis, 'document', { value: { documentElement: { style: { setProperty: () => undefined, removeProperty: () => undefined } } }, configurable: true });

const { syncAccountSettings } = await import('../src/settings-sync.ts');
const prefs = await import('../src/prefs.ts');

/** A server that holds settings and answers the way the API does */
function fakeServer(held: Record<string, Chosen> = {}) {
    const sent: Record<string, Chosen>[] = [];

    return {
        held,
        sent,
        read: () => Promise.resolve({ ...held }),
        change: (changes: Record<string, Chosen>) => {
            sent.push(changes);
            for (const [key, change] of Object.entries(changes)) {
                if ((held[key]?.updatedAt ?? 0) < change.updatedAt) {
                    held[key] = change;
                }
            }

            return Promise.resolve({ ...held });
        },
    };
}

describe('syncing the settings with the account', () => {
    beforeEach(() => store.clear());

    it('brings what another device chose, and keeps its moment', async () => {
        const server = fakeServer({ notation: { value: 'english', updatedAt: 500 }, instruments: { value: ['piano', 'ukulele'], updatedAt: 600 } });
        const adopted = await syncAccountSettings(server);
        assert.deepEqual(adopted.sort(), ['instruments', 'notation']);
        assert.equal(prefs.readNotation(), 'english');
        assert.deepEqual(prefs.readInstruments(), ['ukulele', 'piano']);
        assert.deepEqual(server.sent, [], 'nothing to send');
    });

    it('sends what the person chose here, and a later sync has nothing left to say', async () => {
        const server = fakeServer();
        prefs.saveInstruments(['guitar', 'banjo']);
        await syncAccountSettings(server, 5_000);
        assert.deepEqual(server.held['instruments']?.value, ['guitar', 'banjo']);
        const again = fakeServer(server.held);
        assert.deepEqual(await syncAccountSettings(again, 6_000), []);
        assert.deepEqual(again.sent, []);
    });

    it('lets the later choice win between two devices, setting by setting', async () => {
        const server = fakeServer();
        prefs.saveNotation('english');
        await syncAccountSettings(server, 10_000);
        // The other device chose the same setting later, and the keep-awake one that this device never touched
        server.held['notation'] = { value: 'latin', updatedAt: Date.now() + 1000 };
        server.held['keepAwake'] = { value: false, updatedAt: 42 };
        await syncAccountSettings(server, 11_000);
        assert.equal(prefs.readNotation(), 'latin');
        assert.equal(prefs.readKeepAwake(), false);
    });

    it('does not leave a choice behind when the server cannot be reached', async () => {
        prefs.saveNotation('english');
        const failing = { read: () => Promise.reject(new Error('offline')), change: () => Promise.reject(new Error('offline')) };
        await assert.rejects(syncAccountSettings(failing), /offline/);
        assert.equal(prefs.readNotation(), 'english', 'the choice is still here, and will go with the next sync');
        const server = fakeServer();
        await syncAccountSettings(server);
        assert.equal(server.held['notation']?.value, 'english');
    });

    it('brings the master switch of the chord diagrams, on until someone turns it off', async () => {
        assert.equal(prefs.readDiagrams(), true);
        const server = fakeServer({ chordDiagrams: { value: false, updatedAt: 700 } });
        assert.deepEqual(await syncAccountSettings(server), ['chordDiagrams']);
        assert.equal(prefs.readDiagrams(), false);
        prefs.saveDiagrams(true);
        await syncAccountSettings(server, Date.now() + 5_000);
        assert.equal(server.held['chordDiagrams']?.value, true, 'a later choice here goes to the account');
    });

    it('tells the app when a setting is chosen here', () => {
        const heard: string[] = [];
        prefs.onAccountSettingChosen((key) => heard.push(key));
        prefs.saveKeepAwake(true);
        prefs.saveInstruments(['piano']);
        prefs.saveColumns('two');
        assert.deepEqual(heard, ['keepAwake', 'instruments'], 'the columns are the device\'s, not the account\'s');
    });
});
