/** Syncs the settings that follow the account (account-settings.ts): reads what the account holds, takes what is newer, sends what this device chose later */
import { plan, type AccountSetting, type Chosen } from './account-settings.ts';
import { heldAccountSettings, keepAccountSetting } from './prefs.ts';
import { applyReadingColors } from './settings.ts';

export interface SettingsRemote {
    read: () => Promise<Record<string, Chosen>>;
    change: (changes: Record<string, Chosen>) => Promise<Record<string, Chosen>>;
}

/** Returns the settings the account changed on this device (so the caller can redraw what shows them). Rejects when the server cannot be reached or refuses. */
export async function syncAccountSettings(remote: SettingsRemote, now: number = Date.now()): Promise<AccountSetting[]> {
    const theirs = await remote.read();
    const { adopt, send } = plan(heldAccountSettings(), theirs, now);
    const adopted = Object.keys(adopt) as AccountSetting[];
    for (const key of adopted) {
        keepAccountSetting(key, adopt[key] as Chosen);
    }
    const sending = Object.keys(send) as AccountSetting[];
    if (sending.length > 0) {
        const after = await remote.change(send);
        // A setting chosen before it was stamped now has the moment the account gave it
        for (const key of sending) {
            const kept = after[key];
            if (kept !== undefined) {
                keepAccountSetting(key, kept);
            }
        }
    }
    if (adopted.includes('colors')) {
        applyReadingColors();
    }

    return adopted;
}
