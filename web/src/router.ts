/**
 * Paths of the app. The server answers any path that is not /api with the app shell, and the
 * service worker does the same offline, so these are real URLs that survive a reload.
 */
import { isSettingsSection, type SettingsSection } from './settings-index.ts';

/** Where a song being written from the picker of a part goes once it is saved */
export interface Placement {
    setlist: string;
    part: string;
}

export type Route =
    | { name: 'list' }
    | { name: 'new'; into?: Placement; title?: string }
    | { name: 'import' }
    /** Importing what a link shows (`/importar/:code`): the preview, then the songs and the list are the person's own */
    | { name: 'import-shared'; code: string }
    | { name: 'view'; id: string }
    | { name: 'edit'; id: string; back?: string }
    | { name: 'lists' }
    /** What the person shares and what was shared with them (`/compartidos`): the fourth entry of the menu */
    | { name: 'shares' }
    | { name: 'setlist'; id: string }
    | { name: 'templates' }
    | { name: 'template'; id: string }
    | { name: 'sections'; id: string }
    | { name: 'add'; id: string; part: string }
    | { name: 'perform'; id: string; n: number }
    | { name: 'install' }
    | { name: 'settings' }
    /** One category of Ajustes (`/ajustes/lectura`…); `focus` is the setting the search sent the person to (`?ver=`) */
    | { name: 'settings-section'; section: SettingsSection; focus?: string }
    /** A list somebody shared, read with no account (`/c/:code`), or one of its songs (`/c/:code/:n`, from 1) */
    | { name: 'shared'; code: string; n?: number }
    /** The link in the email that confirms an address (`/verificar/:token`): a page of its own, no app around it */
    | { name: 'verify'; token: string }
    /** The link in the email to choose a new password (`/restablecer/:token`): a page of its own, no app around it */
    | { name: 'reset'; token: string }
    /** How the app uses a person's data (`/privacidad`): a page of its own, no session needed, so the sign-up form can link to it */
    | { name: 'privacy' }
    /** Right after creating an account: the confirmation link was sent (`sent`) or could not be. Hangs from Ajustes */
    | { name: 'check-mail'; sent: boolean }
    /** Ajustes → "Eliminar mi cuenta…": what is deleted, a copy to take, and the link by email that starts it. Hangs from Ajustes */
    | { name: 'delete-account' }
    /** The link in the email that confirms deleting the account (`/eliminar/:token`): a page of its own, no app around it */
    | { name: 'delete-link'; token: string }
    | { name: 'not-found' };

const ID = '([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[\\w-]{1,64})';
/** The id of a section of a list: lower case, digits and hyphens (the Mass's, and the ones made on a device) */
const PART = '([a-z0-9-]{1,40})';

export function matchRoute(path: string, search = ''): Route {
    const clean = path.length > 1 ? path.replace(/\/+$/, '') : path;
    if (clean === '/' || clean === '/cantos' || clean === '') {
        return { name: 'list' };
    }
    if (clean === '/cantos/nuevo') {
        return newSongRoute(search);
    }
    if (clean === '/cantos/importar') {
        return { name: 'import' };
    }
    const importShared = /^\/importar\/([0-9a-f]{32})$/.exec(clean);
    if (importShared?.[1] !== undefined) {
        return { name: 'import-shared', code: importShared[1] };
    }
    const view = new RegExp(`^/cantos/${ID}$`).exec(clean);
    if (view?.[1] !== undefined) {
        return { name: 'view', id: view[1] };
    }
    const edit = new RegExp(`^/cantos/${ID}/editar$`).exec(clean);
    if (edit?.[1] !== undefined) {
        const back = new URLSearchParams(search).get('volver') ?? '';

        // Only a place of the app to come back to (a song being sung, or the list it is in): nothing else is followed
        return new RegExp(`^/listados/${ID}(/cantar/\\d{1,3})?$`).test(back)
            ? { name: 'edit', id: edit[1], back }
            : { name: 'edit', id: edit[1] };
    }

    if (clean === '/compartidos') {
        return { name: 'shares' };
    }
    if (clean === '/listados') {
        return { name: 'lists' };
    }
    if (clean === '/plantillas') {
        return { name: 'templates' };
    }
    const template = new RegExp(`^/plantillas/${ID}$`).exec(clean);
    if (template?.[1] !== undefined) {
        return { name: 'template', id: template[1] };
    }
    const setlist = new RegExp(`^/listados/${ID}$`).exec(clean);
    if (setlist?.[1] !== undefined) {
        return { name: 'setlist', id: setlist[1] };
    }
    const sections = new RegExp(`^/listados/${ID}/secciones$`).exec(clean);
    if (sections?.[1] !== undefined) {
        return { name: 'sections', id: sections[1] };
    }
    const add = new RegExp(`^/listados/${ID}/agregar/${PART}$`).exec(clean);
    if (add?.[1] !== undefined && add[2] !== undefined) {
        return { name: 'add', id: add[1], part: add[2] };
    }
    const perform = new RegExp(`^/listados/${ID}/cantar/(\\d{1,3})$`).exec(clean);
    if (perform?.[1] !== undefined && perform[2] !== undefined) {
        return { name: 'perform', id: perform[1], n: Number(perform[2]) };
    }

    if (clean === '/ayuda/instalar') {
        return { name: 'install' };
    }

    if (clean === '/ajustes') {
        return { name: 'settings' };
    }
    const section = /^\/ajustes\/([a-z]+)$/.exec(clean)?.[1];
    if (isSettingsSection(section)) {
        const focus = new URLSearchParams(search).get('ver');

        return focus !== null && /^[a-z]{1,20}$/.test(focus) ? { name: 'settings-section', section, focus } : { name: 'settings-section', section };
    }

    // The codes of the links in the emails: 256 bits as 64 hex characters (src/Auth/EmailTokens.php)
    const verify = /^\/verificar\/([0-9a-f]{64})$/.exec(clean);
    if (verify?.[1] !== undefined) {
        return { name: 'verify', token: verify[1] };
    }
    const reset = /^\/restablecer\/([0-9a-f]{64})$/.exec(clean);
    if (reset?.[1] !== undefined) {
        return { name: 'reset', token: reset[1] };
    }
    const deleteLink = /^\/eliminar\/([0-9a-f]{64})$/.exec(clean);
    if (deleteLink?.[1] !== undefined) {
        return { name: 'delete-link', token: deleteLink[1] };
    }
    if (clean === '/privacidad') {
        return { name: 'privacy' };
    }
    if (clean === '/ajustes/eliminar') {
        return { name: 'delete-account' };
    }
    if (clean === '/ajustes/correo') {
        return { name: 'check-mail', sent: new URLSearchParams(search).get('enviado') !== '0' };
    }

    const shared = /^\/c\/([0-9a-f]{32})(?:\/(\d{1,3}))?$/.exec(clean);
    if (shared?.[1] !== undefined) {
        return shared[2] === undefined ? { name: 'shared', code: shared[1] } : { name: 'shared', code: shared[1], n: Number(shared[2]) };
    }

    return { name: 'not-found' };
}

/** `/cantos/nuevo`, with the part it was opened from (`listado`, `parte`) and the title searched (`titulo`) */
function newSongRoute(search: string): Route {
    const query = new URLSearchParams(search);
    const setlist = query.get('listado') ?? '';
    const part = query.get('parte') ?? '';
    const title = query.get('titulo')?.trim() ?? '';
    const route: Route = { name: 'new' };
    if (new RegExp(`^${ID}$`).test(setlist) && new RegExp(`^${PART}$`).test(part)) {
        route.into = { setlist, part };
    }
    if (title !== '') {
        route.title = title;
    }

    return route;
}

export const paths = {
    list: (): string => '/',
    /** A new song; from the picker of a part, it is added to that part once saved */
    new: (into?: Placement, title = ''): string => {
        const query = new URLSearchParams();
        if (into !== undefined) {
            query.set('listado', into.setlist);
            query.set('parte', into.part);
        }
        if (title !== '') {
            query.set('titulo', title);
        }
        const text = query.toString();

        return text === '' ? '/cantos/nuevo' : `/cantos/nuevo?${text}`;
    },
    import: (): string => '/cantos/importar',
    view: (id: string): string => `/cantos/${id}`,
    /** `back` is where to return to afterwards: a song being sung (`paths.perform`) or its list (`paths.setlist`) */
    edit: (id: string, back?: string): string => (back === undefined ? `/cantos/${id}/editar` : `/cantos/${id}/editar?volver=${encodeURIComponent(back)}`),
    lists: (): string => '/listados',
    shares: (): string => '/compartidos',
    setlist: (id: string): string => `/listados/${id}`,
    /** The templates: the sections a new list starts with */
    templates: (): string => '/plantillas',
    template: (id: string): string => `/plantillas/${id}`,
    /** Which sections the list has: turn them on and off */
    sections: (id: string): string => `/listados/${id}/secciones`,
    addToSetlist: (id: string, part: string): string => `/listados/${id}/agregar/${part}`,
    /** `n` counts from 1: the first song of the list in the order of the Mass */
    perform: (id: string, n: number): string => `/listados/${id}/cantar/${n}`,
    install: (): string => '/ayuda/instalar',
    settings: (): string => '/ajustes',
    settingsSection: (section: SettingsSection, focus?: string): string => (focus === undefined ? `/ajustes/${section}` : `/ajustes/${section}?ver=${focus}`),
    /** How the app uses a person's data */
    privacy: (): string => '/privacidad',
    /** Deleting the account (from Ajustes) */
    deleteAccount: (): string => '/ajustes/eliminar',
    /** Where a new account lands: was the confirmation link sent? */
    checkMail: (sent: boolean): string => (sent ? '/ajustes/correo' : '/ajustes/correo?enviado=0'),
    /** What a visitor opens: a list somebody shared, or its `n`-th song (from 1) */
    /** Importing what a link shows into the account */
    importShared: (code: string): string => `/importar/${code}`,
    shared: (code: string, n?: number): string => (n === undefined ? `/c/${code}` : `/c/${code}/${n}`),
};

/** The entry of the menu a route belongs to (the screens that hang from one share its entry) */
export function sectionOf(route: Route): 'songs' | 'lists' | 'shares' | 'settings' {
    switch (route.name) {
        case 'shares':
            return 'shares';
        case 'lists':
        case 'templates':
        case 'template':
        case 'setlist':
        case 'sections':
        case 'add':
        case 'perform':
        case 'import-shared':
            return 'lists';
        case 'settings':
        case 'settings-section':
        case 'install':
        case 'check-mail':
        case 'delete-account':
            return 'settings';
        default:
            return 'songs';
    }
}

/** What the bar says on a screen of the menu; the screens that hang from another say it with their way back */
export function titleOf(route: Route): string {
    switch (route.name) {
        case 'list':
            return 'Cantos';
        case 'lists':
            return 'Listados';
        case 'shares':
            return 'Compartidos';
        case 'settings':
        case 'settings-section':
            return 'Ajustes';
        default:
            return 'Lista';
    }
}

/**
 * Where "back" goes from a screen that hangs from another one, and what the header calls it. The
 * screens of the menu (the two lists, Ajustes) have no parent: the bar shows their name there.
 * Singing has its own bar and no header, so it has no parent either.
 */
export function parentOf(route: Route): { path: string; label: string } | null {
    switch (route.name) {
        case 'new':
            if (route.into !== undefined) {
                return { path: paths.addToSetlist(route.into.setlist, route.into.part), label: 'Volver a agregar' };
            }

            return { path: paths.list(), label: 'Cantos' };
        case 'view':
        case 'import':
            return { path: paths.list(), label: 'Cantos' };
        case 'edit':
            return route.back === undefined
                ? { path: paths.view(route.id), label: 'Canto' }
                : { path: route.back, label: route.back.includes('/cantar/') ? 'Volver a cantar' : 'Volver al listado' };
        case 'setlist':
            return { path: paths.lists(), label: 'Listados' };
        case 'add':
            return { path: paths.setlist(route.id), label: 'Volver al listado' };
        case 'sections':
            return { path: paths.setlist(route.id), label: 'Listado' };
        case 'templates':
        case 'import-shared':
            return { path: paths.lists(), label: 'Listados' };
        case 'template':
            return { path: paths.templates(), label: 'Plantillas' };
        case 'settings-section':
        case 'install':
        case 'check-mail':
        case 'delete-account':
            return { path: paths.settings(), label: 'Ajustes' };
        default:
            return null;
    }
}
