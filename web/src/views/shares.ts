import { ApiError, opened, readShares } from '../api.ts';
import { h } from '../dom.ts';
import { icon } from '../icons.ts';
import { paths } from '../router.ts';
import { openedRow, shareFailure, sharedByMe, type OpenedLink, type SharedByMe } from '../share.ts';
import { showToast } from '../toast.ts';
import { createShareSheet } from './share-sheet.ts';
import { createSheet, sheetAction, sheetHead, sheetList } from './sheet.ts';
import type { Account, Navigate, View } from './types.ts';

/** The tab the person was on, so coming back to Compartidos finds it as it was left */
let lastTab: 'conmigo' | 'por-mi' = 'conmigo';

/**
 * "Compartidos": **Conmigo** (the links of others the person opened with their account, kept by the server as codes and read every
 * time; a stopped one stays as "Ya no está disponible" until they remove it) and **Por mí** (every link the person has on, lists and
 * songs, newest first). Touching a row opens what it shows; its "⋯" opens what is done to it: for Conmigo, import it or remove it, for
 * Por mí the same sheet as "Compartir". It is a thing the server knows, so it needs a connection and an account.
 */
export function sharesView(navigate: Navigate, account: Account): View {
    const element = h('div', { class: 'page' }, h('h2', { class: 'sr-only' }, 'Compartidos'));
    const tabs = h('div', { class: 'shares__tabs', role: 'tablist', 'aria-label': 'Compartidos' });
    const body = h('div', { class: 'shares', role: 'tabpanel' });
    element.append(tabs, body);
    let alive = true;

    const shareSheet = createShareSheet(() => void load());
    const optionsSheet = createSheet('Opciones del enlace', undefined, { anchored: true });
    optionsSheet.element.classList.add('sheet-layer--window');
    element.append(shareSheet.element, optionsSheet.element);

    const say = (...content: Array<Node | string>): void => body.replaceChildren(h('p', { class: 'empty', role: 'status' }, ...content));
    const waiting = (): void => say(h('span', { class: 'spinner', 'aria-hidden': 'true' }), ' Cargando…');

    const fail = (failure: unknown): void => {
        const retry = h('button', { type: 'button', class: 'button' }, 'Reintentar');
        retry.addEventListener('click', () => {
            waiting();
            void load();
        });
        body.replaceChildren(
            h('p', { class: 'error', role: 'alert' }, failure instanceof ApiError ? shareFailure(failure) : 'No se pudieron cargar tus enlaces.'),
            h('div', { class: 'actions' }, retry));
    };

    const moreButton = (title: string): HTMLButtonElement =>
        h('button', { type: 'button', class: 'lrow__more', 'aria-label': `Más opciones: ${title}` }, icon('more', 22));

    // --- Por mí ---
    const mineRow = (item: SharedByMe): HTMLElement => {
        const more = moreButton(item.title);
        more.addEventListener('click', () => shareSheet.open({ id: item.id, title: item.title, kind: item.kind }));

        return h('li', { class: 'lrow' },
            h('a', { class: 'lrow__link', href: item.kind === 'list' ? paths.setlist(item.id) : paths.view(item.id), 'data-link': true },
                h('span', { class: 'lrow__title' }, item.title), h('span', { class: 'lrow__detail' }, item.detail)),
            more);
    };

    // --- Conmigo ---
    const withMeRow = (link: OpenedLink): HTMLElement => {
        const row = openedRow(link);
        const more = moreButton(row.title);
        more.addEventListener('click', () => {
            optionsSheet.body.replaceChildren(sheetHead(row.title, row.detail), sheetList(
                ...(row.available ? [sheetAction('download', 'Importar a mis listados', () => optionsSheet.close(() => navigate(paths.importShared(link.code))), { hint: 'Una copia tuya, sin cambiar el original' })] : []),
                sheetAction('trash', 'Quitar de la lista', () => {
                    optionsSheet.close(() => {
                        opened.forget(link.code)
                            .then(() => {
                                showToast('Quitado de Compartidos', 3000, true);

                                return load();
                            })
                            .catch(fail);
                    });
                }, { danger: true, hint: 'Solo la quita de aquí; el enlace sigue funcionando para quien lo tenga' })));
            optionsSheet.open(more);
        });
        const lines = [h('span', { class: 'lrow__title' }, row.title), h('span', { class: 'lrow__detail' }, row.detail)];

        return h('li', { class: 'lrow' },
            row.available
                // No `data-link`: the page of a shared link is drawn by the page load (`main.ts`), not by the app's router, so it is a real navigation
                ? h('a', { class: 'lrow__link', href: paths.shared(link.code) }, ...lines)
                : h('div', { class: 'lrow__link' }, ...lines),
            more);
    };

    const drawTabs = (): void => {
        tabs.replaceChildren(...([['conmigo', 'Conmigo'], ['por-mi', 'Por mí']] as const).map(([id, label]) => {
            const tab = h('button', { type: 'button', class: 'shares__tab', role: 'tab', 'aria-selected': String(lastTab === id) }, label);
            tab.addEventListener('click', () => {
                if (lastTab !== id) {
                    lastTab = id;
                    drawTabs();
                    waiting();
                    void load();
                }
            });

            return tab;
        }));
    };

    const load = async (): Promise<void> => {
        if (account.email === null) {
            say('Para ver lo que te comparten y lo que compartes necesitas iniciar sesión con tu cuenta.');

            return;
        }
        const tab = lastTab;
        try {
            const mine = tab === 'por-mi';
            const rows = mine ? sharedByMe(await readShares()).map(mineRow) : (await opened.list()).map(withMeRow);
            // The person may have changed tab while it was loading
            if (!alive || tab !== lastTab) {
                return;
            }
            if (rows.length === 0) {
                say(mine
                    ? 'Todavía no compartes nada. Comparte un listado o un canto desde su menú ⋯ y aparecerá aquí.'
                    : 'Aquí aparecen los listados y cantos que te comparten, cuando abres su enlace con tu cuenta iniciada.');

                return;
            }
            body.replaceChildren(h('ul', { class: 'lrows' }, ...rows));
        } catch (failure) {
            if (alive && tab === lastTab) {
                fail(failure);
            }
        }
    };

    drawTabs();
    waiting();
    void load();

    return {
        element,
        dispose: () => {
            alive = false;
            shareSheet.release();
            optionsSheet.release();
        },
    };
}
