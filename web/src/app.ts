import { markFullPull, needsFullPull } from './data/pull-shape.ts';
import { nearestShift } from './keys.ts';
import { accountSettings, api, errorKinds, remote } from './api.ts';
import { IdbStore } from './data/idb-store.ts';
import { Library, type SongDraft } from './data/library.ts';
import { MemoryStore } from './data/memory-store.ts';
import { Setlists } from './data/setlists.ts';
import { MISA_ID, Templates } from './data/templates.ts';
import type { LocalStore } from './data/store.ts';
import { SyncEngine, SyncStopped } from './data/sync.ts';
import { COLLECTIONS, type Song } from './data/types.ts';
import { GUEST_OWNER, type GuestWork } from './guest.ts';
import { forgetAccountSettingDates, onAccountSettingChosen } from './prefs.ts';
import { syncAccountSettings } from './settings-sync.ts';
import { newSongDraft } from './song-draft.ts';

/** `local`: no account, so nothing is synced (see guest.ts) */
export type SyncState = 'idle' | 'syncing' | 'offline' | 'signed-out' | 'error' | 'local';

export interface Status {
    state: SyncState;
    /** Songs and lists written on this device that the server does not have yet */
    pending: number;
    /** Of those, the ones the server refused */
    rejected: number;
    /** False when the browser cannot keep data (no IndexedDB): nothing survives a reload */
    durable: boolean;
    /** The person has no account: what they write stays on this device */
    guest: boolean;
}

/**
 * The app's one set of things that live as long as the page: where the songs and lists are
 * kept, the library, the setlists, and the sync with the server. Views ask it for songs and
 * lists and tell it what the person wrote; it saves locally first and syncs when it can.
 */
export class App {
    private readonly store: LocalStore;
    private readonly library: Library;
    /** The person's setlists: every change made through it is saved here and synced */
    readonly setlists: Setlists;
    /** The sections a new list starts with ("Misa", "Rosario"…), synced like the rest */
    readonly templates: Templates;
    private readonly engine: SyncEngine;
    private readonly durable: boolean;
    private running: Promise<void> | null = null;
    private timer: ReturnType<typeof setTimeout> | null = null;
    private rejected = new Set<string>();
    private state: SyncState = 'idle';
    private pendingCount = 0;
    /** No account: nothing is sent or brought (see `startGuest`) */
    private guest = false;
    /** The settings that follow the account are synced with the next sync: at the start, and after the person chose one (see `account-settings.ts`) */
    private settingsDue = true;
    private readonly statusListeners = new Set<(status: Status) => void>();
    private readonly dataListeners = new Set<() => void>();
    private readonly savedListeners = new Set<() => void>();

    private constructor(store: LocalStore, durable: boolean) {
        this.store = store;
        this.durable = durable;
        this.library = new Library(store);
        this.setlists = new Setlists(store, () => void this.afterWrite(undefined));
        this.templates = new Templates(store, () => void this.afterWrite(undefined));
        this.engine = new SyncEngine(store, remote, errorKinds);
        onAccountSettingChosen(() => {
            this.settingsDue = true;
            this.requestSync();
        });
    }

    /**
     * Opens the device's store; without IndexedDB the app still works, but only until a reload.
     *
     * @param onBlocked the store is waiting for another window of an older version to close
     */
    static async create(onBlocked?: () => void): Promise<App> {
        try {
            const app = new App(await IdbStore.open(indexedDB, 'lista', onBlocked), true);
            await app.refreshPending();

            return app;
        } catch {
            return new App(new MemoryStore(), false);
        }
    }

    // --- whose songs these are ------------------------------------------------------------

    /** The email whose songs this device holds, or null */
    owner(): Promise<string | null> {
        return this.store.owner();
    }

    /** Whether this device is being used with no account */
    isGuest(): boolean {
        return this.guest;
    }

    /**
     * Starts (or goes on) using the device with no account. The device's songs, if it holds someone's, are not touched:
     * this is only called for a device with nothing on it or one that is already the guest's. Nothing is sent; the
     * Mass is made at once (there is no server to hear from first, see `ensureMisa`).
     */
    async startGuest(): Promise<void> {
        const owner = await this.store.owner();
        if (owner === null) {
            await this.store.setOwner(GUEST_OWNER);
        }
        this.guest = true;
        this.state = 'local';
        await this.templates.ensureMisa();
        await this.refreshPending();
        this.emitData();
    }

    /** What the guest wrote, to ask what to do with it when they sign in */
    async guestWork(): Promise<GuestWork> {
        const templates = await this.templates.list();

        return {
            songs: (await this.library.list()).length,
            lists: (await this.setlists.list()).length,
            templates: templates.filter((template) => template.id !== MISA_ID).length,
        };
    }

    /**
     * The guest signs in and keeps what they wrote: it joins the account's. Every record is already queued to be sent
     * (a guest's writes never were), so signing in only has to change whose they are and sync. The records carry their
     * own ids, so nothing is converted. The Mass is the one record both sides have: the account's wins, so a default
     * Mass made here never replaces one the person set up before (made with the oldest stamp, so any other version beats it).
     */
    async adoptKeepingGuestWork(email: string): Promise<void> {
        if (!this.guest) {
            throw new Error('Only a device used with no account can keep what it holds');
        }
        await this.templates.yieldMisa();
        await this.store.setOwner(email);
        this.guest = false;
        this.settingsDue = true;
        this.state = 'idle';
        await this.refreshPending();
        this.emitData();
        this.requestSync(0);
    }

    /**
     * Claims the device's songs for `email`. If they were another person's they are removed
     * first: a shared tablet must never show one account's songs to another.
     */
    async adopt(email: string): Promise<void> {
        const owner = await this.store.owner();
        if (owner !== null && owner !== email) {
            await this.store.clear();
            this.rejected.clear();
            // The other person's choices are not this account's: whatever it holds wins
            forgetAccountSettingDates();
        }
        await this.store.setOwner(email);
        this.settingsDue = true;
        // A guest who signs in and does not keep what they wrote has just had it cleared above
        this.guest = false;
        if (this.state === 'local') {
            this.state = 'idle';
        }
        await this.refreshPending();
        this.emitData();
    }

    /** How many songs and lists would be lost by clearing this device (written here, never sent) */
    unsent(): Promise<number> {
        return this.countPending();
    }

    /** Forgets everything on this device (sign out) */
    async wipe(): Promise<void> {
        await this.store.clear();
        forgetAccountSettingDates();
        this.guest = false;
        this.state = 'idle';
        this.rejected.clear();
        this.pendingCount = 0;
        this.emitData();
        this.emitStatus();
    }

    // --- songs ---------------------------------------------------------------------------

    list(): Promise<Song[]> {
        return this.library.list();
    }

    get(id: string): Promise<Song | undefined> {
        return this.library.get(id);
    }

    async create(draft: SongDraft): Promise<Song> {
        return this.afterWrite(await this.library.create(draft));
    }

    /** A copy of a song, as "Copia de …" (see `Library.duplicate`) */
    async duplicate(id: string): Promise<Song> {
        return this.afterWrite(await this.library.duplicate(id));
    }

    /** Replaces the tags of a song (what it is for: "Entrada", "Cuaresma"…) */
    async setTags(id: string, tags: readonly string[]): Promise<Song> {
        return this.afterWrite(await this.library.setTags(id, tags));
    }

    /** Adds a tag to the songs that lack it; returns the ones it changed */
    async addTag(ids: readonly string[], tag: string): Promise<Song[]> {
        const changed = await this.library.addTag(ids, tag);
        await this.afterWrite(changed);

        return changed;
    }

    /** Takes a tag off the songs that carry it (the undo of `addTag`) */
    async removeTag(ids: readonly string[], tag: string): Promise<Song[]> {
        const changed = await this.library.removeTag(ids, tag);
        await this.afterWrite(changed);

        return changed;
    }

    async update(id: string, draft: SongDraft): Promise<Song> {
        return this.afterWrite(await this.library.update(id, draft));
    }

    /**
     * Saves an edit of a song whose written key moved by `moved` semitones (0 when it did not), and moves the
     * keys people sing it in the other way ("mi tono" and every use of it in a list), so each sounds as it did.
     * Returns the uses in lists it touched.
     */
    async updateKeepingKeys(id: string, draft: SongDraft, moved: number): Promise<{ song: Song; touched: { setlistId: string; itemId: string }[] }> {
        let song = await this.library.update(id, draft);
        let touched: { setlistId: string; itemId: string }[] = [];
        if (moved !== 0) {
            if (song.myShift !== 0) {
                song = await this.library.setMyShift(id, nearestShift(song.myShift - moved));
            }
            touched = await this.setlists.retuneSong(id, moved);
        }

        return this.afterWrite({ song, touched });
    }

    /** Sets "mi tono" of a song (see `Library.setMyShift`) */
    async setMyShift(id: string, shift: number): Promise<Song> {
        const before = await this.library.get(id);
        const song = await this.library.setMyShift(id, shift);
        // The lists that follow "mi tono" follow it here too; the ones with a key of their own stay (`Setlists.followMyShift`)
        if (before !== undefined && before.myShift !== song.myShift) {
            await this.setlists.followMyShift(id, before.myShift, song.myShift);
        }

        return this.afterWrite(song);
    }

    async remove(id: string): Promise<void> {
        await this.library.remove(id);
        await this.afterWrite(undefined);
    }

    private async afterWrite<T>(result: T): Promise<T> {
        await this.refreshPending();
        this.emitData();
        this.savedListeners.forEach((listener) => listener());
        this.requestSync();

        return result;
    }

    // --- sync ----------------------------------------------------------------------------

    /** Syncs soon (a burst of edits becomes one sync) */
    requestSync(delay = 800): void {
        // Nobody to sync with: what a guest writes waits in the queue for the day they sign in
        if (this.guest) {
            return;
        }
        if (this.timer !== null) {
            clearTimeout(this.timer);
        }
        this.timer = setTimeout(() => {
            this.timer = null;
            void this.syncNow();
        }, delay);
    }

    /** Runs a sync now, or joins the one that is running. Never throws: the outcome is the status. */
    syncNow(options: { full?: boolean } = {}): Promise<void> {
        if (this.guest) {
            return Promise.resolve();
        }
        const full = options.full === true;
        if (this.running === null) {
            this.running = this.run(full).finally(() => {
                this.running = null;
            });
        } else if (full) {
            // One is under way (and may be an ordinary one): the full one follows it
            const after = this.running.then(() => this.run(true)).finally(() => {
                if (this.running === after) {
                    this.running = null;
                }
            });
            this.running = after;
        }

        return this.running;
    }

    /**
     * `full` is what a person asking to sync gets (the dot, pulling down): the device reads everything again, so nothing it holds
     * can stay out of date for good. A sync by itself is incremental, except the first one for a new shape of record (`pull-shape.ts`).
     */
    private async run(full: boolean): Promise<void> {
        this.state = 'syncing';
        this.emitStatus();
        const everything = full || needsFullPull();
        try {
            const result = await this.engine.sync({ full: everything });
            if (everything) {
                markFullPull();
            }
            this.rejected = new Set(result.rejected);
            this.state = 'idle';
            await this.syncSettings(everything);
            // After hearing from the server: only now is a missing Misa really missing (see `ensureMisa`)
            await this.templates.ensureMisa();
            if (result.pulled > 0) {
                this.emitData();
            }
        } catch (error) {
            this.state = error instanceof SyncStopped ? (error.reason === 'offline' ? 'offline' : 'signed-out') : 'error';
        }
        await this.refreshPending();
    }

    /**
     * The settings that follow the account go with a sync when one was chosen here (or at the start, or when the person asks for a full
     * one). Their failure does not make the sync of songs fail: it is told in the console, and they are tried again with the next sync.
     */
    private async syncSettings(full: boolean): Promise<void> {
        if (!full && !this.settingsDue) {
            return;
        }
        this.settingsDue = false;
        try {
            await syncAccountSettings(accountSettings);
        } catch (error) {
            this.settingsDue = true;
            console.error('The settings could not be synced with the account; they will be tried again with the next sync', error);
        }
    }

    status(): Status {
        return { state: this.state, pending: this.pendingCount, rejected: this.rejected.size, durable: this.durable, guest: this.guest };
    }

    onStatus(listener: (status: Status) => void): () => void {
        this.statusListeners.add(listener);

        return () => this.statusListeners.delete(listener);
    }

    /** Called when the songs or lists change (a write here, or records that arrived) */
    onData(listener: () => void): () => void {
        this.dataListeners.add(listener);

        return () => this.dataListeners.delete(listener);
    }

    /** Called after something the person wrote here is saved on the device (not for records that arrived) */
    onSaved(listener: () => void): () => void {
        this.savedListeners.add(listener);

        return () => this.savedListeners.delete(listener);
    }

    /** After the session ended and the person signed in again */
    resumed(): void {
        this.state = 'idle';
        this.requestSync(0);
    }

    /** Sync whenever there is a reason to think it can now succeed or has something new */
    watchConnection(): void {
        window.addEventListener('online', () => this.requestSync(0));
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') {
                this.requestSync(0);
            }
        });
        // An open tab on a stand all Sunday morning still picks up what was edited elsewhere
        setInterval(() => {
            if (document.visibilityState === 'visible' && navigator.onLine) {
                this.requestSync(0);
            }
        }, 5 * 60 * 1000);
    }

    private async refreshPending(): Promise<void> {
        this.pendingCount = await this.countPending();
        this.emitStatus();
    }

    private async countPending(): Promise<number> {
        const queues = await Promise.all(COLLECTIONS.map((collection) => this.store.pending(collection)));

        return queues.reduce((total, queue) => total + queue.length, 0);
    }

    private emitStatus(): void {
        const status = this.status();
        this.statusListeners.forEach((listener) => listener(status));
    }

    private emitData(): void {
        this.dataListeners.forEach((listener) => listener());
    }
}

/**
 * Whether signing out is safe, or songs and lists written here and never sent would be lost.
 * `confirmLoss` asks the person (a dialog takes time, so it may answer later) and says whether to go on.
 */
export async function signOut(app: App, confirmLoss: (unsent: number) => boolean | Promise<boolean>): Promise<boolean> {
    // Try to send what is waiting first
    await app.syncNow();
    const unsent = await app.unsent();
    if (unsent > 0 && !(await confirmLoss(unsent))) {
        return false;
    }
    try {
        await api.logout();
    } catch {
        // Offline: the cookie stays until it can be cleared, but this device forgets the songs
    }
    await app.wipe();
    // What was written for a new song and not saved is this person's too: it does not wait for the next one
    newSongDraft.clear();

    return true;
}
