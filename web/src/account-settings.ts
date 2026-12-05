/**
 * The settings of Ajustes that follow the person to every device (the owner asked on 2026-12-05): the rules for merging what a
 * device holds with what the account holds. Pure. The lyrics size, fitting the song to the screen and the columns are the
 * device's and are not here.
 */
import { isInstrument } from './chords/instruments.ts';

export const ACCOUNT_SETTINGS = ['notation', 'colors', 'keepAwake', 'instruments', 'chordDiagrams'] as const;
export type AccountSetting = (typeof ACCOUNT_SETTINGS)[number];

/** A value and when it was chosen (epoch ms) */
export interface Chosen {
    value: unknown;
    updatedAt: number;
}

export type Held = Partial<Record<AccountSetting, Chosen>>;

/** Whether `value` is one this app can have for the setting (the server checks the same, and refuses a request with a bad one) */
export function validValue(key: AccountSetting, value: unknown): boolean {
    switch (key) {
        case 'notation':
            return value === 'latin' || value === 'english';
        case 'colors':
            return typeof value === 'string' && /^[a-z0-9-]{1,40}$/.test(value);
        case 'keepAwake':
        case 'chordDiagrams':
            return typeof value === 'boolean';
        case 'instruments':
            return Array.isArray(value) && value.length > 0 && value.length === new Set(value).size && value.every(isInstrument);
    }
}

export interface Plan {
    /** What the account has that wins over this device: take it */
    adopt: Held;
    /** What this device has that the account does not or that is newer: send it */
    send: Held;
}

/**
 * Per setting, the later choice wins. A value this device holds that was never stamped (chosen before settings followed the
 * account) counts as the oldest, so the account's wins; if the account has none, it is sent as chosen `now`.
 */
export function plan(local: Held, remote: Readonly<Record<string, Chosen>>, now: number): Plan {
    const adopt: Held = {};
    const send: Held = {};
    for (const key of ACCOUNT_SETTINGS) {
        const theirs = remote[key];
        const ours = local[key];
        const theirsOk = theirs !== undefined && validValue(key, theirs.value) && Number.isInteger(theirs.updatedAt);
        if (theirsOk && (ours === undefined || theirs.updatedAt > ours.updatedAt)) {
            adopt[key] = theirs;
        } else if (ours !== undefined && (!theirsOk || ours.updatedAt > theirs.updatedAt)) {
            send[key] = { value: ours.value, updatedAt: ours.updatedAt > 0 ? ours.updatedAt : now };
        }
    }

    return { adopt, send };
}
