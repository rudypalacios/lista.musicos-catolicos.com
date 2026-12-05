import type { App } from '../app.ts';
import { ApiError, readShared } from '../api.ts';
import { ValidationError } from '../data/library.ts';
import type { Song } from '../data/types.ts';
import { h } from '../dom.ts';
import { buttonLabel, draftOf, footOf, itemsFor, partsOf, planRows, type Landing, type SharedRow } from '../import-shared.ts';
import { paths } from '../router.ts';
import { openCopies } from '../shared-store.ts';
import type { SharedList } from '../shared-model.ts';
import { splash } from '../shell/screen.ts';
import { showToast } from '../toast.ts';
import type { Navigate, View } from './types.ts';

/** What the person is told when the link cannot be read: offline and stopped are different things, and neither is a blank screen */
function failureText(failure: unknown): string {
    if (failure instanceof ApiError && failure.status === 404) {
        return 'Este enlace ya no funciona: se detuvo o nunca existió.';
    }
    if (failure instanceof ApiError && failure.isOffline) {
        return 'No hay conexión y este dispositivo no guarda una copia de ese enlace. Ábrelo con conexión para importarlo.';
    }

    return failure instanceof Error ? failure.message : 'No se pudo leer el enlace.';
}

/** The link as the server has it now, or the copy this device kept when the server cannot be reached (a visitor's reading copy) */
async function readLink(code: string): Promise<SharedList> {
    try {
        return await readShared(code);
    } catch (failure) {
        if (failure instanceof ApiError && failure.isOffline) {
            const copy = await openCopies().load(code);
            if (copy !== undefined) {
                return copy.list;
            }
        }
        throw failure;
    }
}

/**
 * "Importar a mis listados": what a link shows (a list, or one song) becomes the person's own, as if they had written it. The preview has a
 * mark per song; one they already have starts unmarked ("Ya lo tienes") and the new list uses theirs, unless they mark it to get another.
 * It works the same signed in or trying the app with no account: it only writes to this device, like any song.
 */
export function importSharedView(app: App, navigate: Navigate, code: string): View {
    const element = h('div', { class: 'page' }, splash('Leyendo el enlace…'));
    let gone = false;

    const showFailure = (failure: unknown): void => {
        element.replaceChildren(h('h2', {}, 'No se puede importar'), h('p', { class: 'error', role: 'alert' }, failureText(failure)),
            h('div', { class: 'actions' }, h('a', { class: 'button', href: paths.lists(), 'data-link': true }, 'Ir a Listados')));
    };

    const show = (data: SharedList, saved: Song[]): void => {
        const kind = data.kind === 'song' ? 'song' : 'list';
        const rows: SharedRow[] = planRows(data, saved);
        const heading = h('h2', {}, kind === 'song' ? 'Importar a mis cantos' : 'Importar a mis listados');
        const hint = h('p', { class: 'help' }, kind === 'song'
            ? 'Se guarda una copia tuya del canto: lo que cambies no afecta al original.'
            : 'Se crea un listado tuyo con estos cantos: lo que cambies no afecta al original. Los que ya tienes se usan tal cual, a menos que los marques para guardar otra copia.');
        const lyricsNote = data.withLyrics ? null : h('p', { class: 'import-note', role: 'note' }, h('span', {}, 'Quien compartió no incluyó la letra: los cantos se guardan solo con título y autor.'));
        const error = h('p', { class: 'error', role: 'alert' });
        const footMessage = h('p', { class: 'import-foot__msg', role: 'status' });
        const submit = h('button', { type: 'submit', class: 'button button--primary' }, 'Importar');
        const checks: HTMLInputElement[] = [];

        const cards = h('div', { class: 'cards' }, ...rows.map((row, index) => {
            const have = row.heldId !== null;
            const include = h('input', { type: 'checkbox', id: `shared-${index}`, checked: row.included, 'aria-label': `Importar ${row.song.title}` });
            checks.push(include);
            const meta = row.song.author === '' ? [] : [h('span', { class: 'import-card__meta' }, row.song.author)];
            const pill = have ? [h('span', {}, h('span', { class: 'pill pill--have' }, 'Ya lo tienes'))] : [];

            return h('section', { class: 'import-card' }, h('div', { class: 'import-card__head' },
                h('label', { class: 'import-card__check' }, include),
                h('label', { class: 'import-card__name', for: `shared-${index}` }, h('span', { class: 'import-card__title' }, row.song.title), ...pill, ...meta)));
        }));

        const refresh = (): void => {
            checks.forEach((box, index) => {
                (rows[index] as SharedRow).included = box.checked;
            });
            const foot = footOf(rows, kind);
            footMessage.textContent = foot.message;
            footMessage.hidden = foot.message === '';
            submit.disabled = !foot.canImport;
            submit.textContent = buttonLabel(foot.importing, kind);
        };
        checks.forEach((box) => box.addEventListener('change', refresh));
        refresh();

        const form = h('form', { class: 'form', novalidate: true }, heading, hint, ...(lyricsNote === null ? [] : [lyricsNote]), cards, error,
            h('div', { class: 'actions edit-foot import-foot' }, footMessage, submit, h('a', { class: 'button', href: paths.lists(), 'data-link': true }, 'Cancelar')));
        form.addEventListener('submit', (event) => {
            event.preventDefault();
            if (!footOf(rows, kind).canImport) {
                return;
            }
            submit.disabled = true;
            error.textContent = '';
            void run(data, rows, kind, checks).catch((failure: unknown) => {
                // Songs made before the failure stay (they are the person's now); marking them again would make a second copy
                error.textContent = failure instanceof ValidationError || failure instanceof Error ? failure.message : 'No se pudo importar.';
                refresh();
            });
        });
        element.replaceChildren(form);
    };

    /** Makes the marked songs, then the list; the person lands on what they got */
    const run = async (data: SharedList, rows: SharedRow[], kind: 'list' | 'song', checks: HTMLInputElement[]): Promise<void> => {
        const landed = new Map<string, Landing>();
        const mine = new Map((await app.list()).map((song) => [song.id, song]));
        let first: Song | undefined;
        for (const [index, row] of rows.entries()) {
            if (row.included) {
                const song = await app.create(draftOf(row.song));
                landed.set(row.song.id, { id: song.id, myShift: song.myShift });
                first ??= song;
                // Saved: if the list fails below, a second try must not make this song again
                row.included = false;
                row.heldId = song.id;
                const box = checks[index];
                if (box !== undefined) {
                    box.checked = false;
                    box.disabled = true;
                }
            } else if (row.heldId !== null) {
                const held = mine.get(row.heldId);
                landed.set(row.song.id, { id: row.heldId, myShift: held?.myShift ?? 0 });
            }
        }
        if (gone) {
            return;
        }
        if (kind === 'song') {
            showToast('Canto importado.');
            navigate(first === undefined ? paths.list() : paths.view(first.id));

            return;
        }
        const list = await app.setlists.createFromItems({ title: data.title, eventDate: null, notes: '' }, partsOf(data), itemsFor(data, landed, () => crypto.randomUUID()));
        showToast('Listado importado.');
        navigate(paths.setlist(list.id));
    };

    void (async () => {
        try {
            const [data, saved] = await Promise.all([readLink(code), app.list()]);
            if (!gone) {
                show(data, saved);
            }
        } catch (failure) {
            if (!gone) {
                showFailure(failure);
            }
        }
    })();

    return { element, dispose: () => { gone = true; } };
}
