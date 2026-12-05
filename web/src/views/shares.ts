import { ApiError, readShares } from '../api.ts';
import { h } from '../dom.ts';
import { paths } from '../router.ts';
import { shareFailure, sharedByMe, type SharedByMe } from '../share.ts';
import { icon } from '../icons.ts';
import { createShareSheet } from './share-sheet.ts';
import type { Account, View } from './types.ts';

/**
 * "Compartidos → Por mí": every link the person has on, lists and songs, newest first. Touching a row opens what it shows;
 * its "⋯" opens the same sheet as "Compartir" (copy the link, the lyrics switch, stop sharing), and stopping redraws the list.
 * It is a thing the server knows, so it needs a connection and an account.
 */
export function sharesView(account: Account): View {
    const element = h('div', { class: 'page' }, h('h2', {}, 'Compartidos'),
        h('p', { class: 'muted' }, 'Los enlaces que tienes activos. Cualquiera con el enlace puede leer lo que compartes.'));
    const body = h('div', { class: 'shares' });
    element.append(body);
    let alive = true;

    const shareSheet = createShareSheet(() => void load());
    element.append(shareSheet.element);

    const say = (...content: Array<Node | string>): void => body.replaceChildren(h('p', { class: 'empty', role: 'status' }, ...content));

    const row = (item: SharedByMe): HTMLElement => {
        const more = h('button', { type: 'button', class: 'lrow__more', 'aria-label': `Más opciones: ${item.title}` }, icon('more', 22));
        more.addEventListener('click', () => shareSheet.open({ id: item.id, title: item.title, kind: item.kind }));

        return h('li', { class: 'lrow' },
            h('a', { class: 'lrow__link', href: item.kind === 'list' ? paths.setlist(item.id) : paths.view(item.id), 'data-link': true },
                h('span', { class: 'lrow__title' }, item.title), h('span', { class: 'lrow__detail' }, item.detail)),
            more);
    };

    const load = async (): Promise<void> => {
        if (account.email === null) {
            say('Para compartir necesitas iniciar sesión con tu cuenta.');

            return;
        }
        try {
            const rows = sharedByMe(await readShares());
            if (!alive) {
                return;
            }
            if (rows.length === 0) {
                say('Todavía no compartes nada. Comparte un listado o un canto desde su menú ⋯ y aparecerá aquí.');

                return;
            }
            body.replaceChildren(h('ul', { class: 'lrows' }, ...rows.map(row)));
        } catch (failure) {
            if (!alive) {
                return;
            }
            const retry = h('button', { type: 'button', class: 'button' }, 'Reintentar');
            retry.addEventListener('click', () => {
                say(h('span', { class: 'spinner', 'aria-hidden': 'true' }), ' Cargando…');
                void load();
            });
            body.replaceChildren(h('p', { class: 'error', role: 'alert' }, failure instanceof ApiError ? shareFailure(failure) : 'No se pudieron cargar tus enlaces.'), h('div', { class: 'actions' }, retry));
        }
    };

    say(h('span', { class: 'spinner', 'aria-hidden': 'true' }), ' Cargando…');
    void load();

    return {
        element,
        dispose: () => {
            alive = false;
            shareSheet.release();
        },
    };
}
