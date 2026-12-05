import type { App } from '../app.ts';
import { h } from '../dom.ts';
import { icon } from '../icons.ts';
import { INSTRUMENTS } from '../chords/instruments.ts';
import { readColumns, readDiagrams, readInstruments, readKeepAwake, readNotation } from '../prefs.ts';
import { paths } from '../router.ts';
import { SECTION_INFO, SETTINGS_SECTIONS, searchSettings, summaryOf, type SettingsSection } from '../settings-index.ts';
import { chosenReadingColors } from '../settings.ts';
import { accountCard, deleteZone } from './account-card.ts';
import { sectionBody } from './settings-sections.ts';
import type { Account, Navigate, View } from './types.ts';

/** Which screen of Ajustes: the index (`section: null`, on a wide screen with Lectura beside it) or one category, with the setting to point at */
export interface SettingsTarget {
    section: SettingsSection | null;
    focus?: string | undefined;
}

/**
 * Ajustes (redrawn on 2026-12-05 from the owner's mockup): the account card, a search and one row per category, each saying how it is
 * set; a category is its own screen that hangs from Ajustes. From 900px the index stays at the left and the category is drawn
 * beside it. Which settings follow the account and which stay on the device is said over each block (`settings-sections.ts`);
 * what each category holds, and its words for the search, is `settings-index.ts`.
 */
export function settingsView(data: App, account: Account, navigate: Navigate, target: SettingsTarget): View {
    const forAccount = account.email !== null;
    const shown: SettingsSection = target.section ?? 'lectura';

    const summaries = new Map<SettingsSection, HTMLElement>();
    const refresh = (): void => {
        const input = {
            notation: readNotation(),
            colorsLabel: chosenReadingColors().label,
            diagrams: readDiagrams(),
            instrumentLabels: INSTRUMENTS.filter((instrument) => readInstruments().includes(instrument.id)).map((instrument) => instrument.label),
            keepAwake: readKeepAwake(),
            columns: readColumns(),
        };
        for (const [section, element] of summaries) {
            element.textContent = summaryOf(section, input);
        }
    };

    const rows = h('nav', { class: 'settings__sections', 'aria-label': 'Categorías de Ajustes' });
    for (const section of SETTINGS_SECTIONS) {
        const summary = h('small', { class: 'muted' });
        summaries.set(section, summary);
        const row = h('a', { href: paths.settingsSection(section), 'data-link': true, class: 'srow srow--section', 'data-section': section },
            h('span', { class: 'srow__icon' }, icon(SECTION_INFO[section].glyph, 22)),
            h('span', { class: 'srow__text' }, h('span', { class: 'srow__label' }, SECTION_INFO[section].title), summary),
            icon('chevron-right', 20));
        if (section === shown && target.section !== null) {
            row.setAttribute('aria-current', 'page');
        }
        rows.append(row);
    }
    refresh();

    // The search looks in every setting of every category and opens the screen where it lives
    const found = h('div', { class: 'settings__found', role: 'region', 'aria-label': 'Coincidencias', 'aria-live': 'polite', hidden: true });
    const field = h('input', { type: 'search', class: 'settings__search-input', placeholder: 'Buscar un ajuste…', 'aria-label': 'Buscar un ajuste', autocomplete: 'off', enterkeyhint: 'search' });
    field.addEventListener('input', () => {
        const query = field.value.trim();
        const hits = searchSettings(query);
        found.hidden = query === '';
        rows.hidden = query !== '';
        found.replaceChildren(...(hits.length === 0
            ? [h('p', { class: 'muted' }, 'No encuentro ese ajuste. Prueba con otra palabra, por ejemplo "color" o "columnas".')]
            : hits.map((hit) => h('a', { href: paths.settingsSection(hit.section, hit.id), 'data-link': true, class: 'srow srow--hit' },
                h('span', { class: 'srow__text' }, h('span', { class: 'srow__label' }, hit.label), h('small', { class: 'muted' }, SECTION_INFO[hit.section].title)),
                icon('chevron-right', 20)))));
    });
    const search = h('div', { class: 'settings__search' }, icon('search', 18), field);

    const index = h('div', { class: 'settings__index' },
        accountCard(data, account),
        search,
        found,
        rows,
        ...(forAccount ? [deleteZone(navigate)] : []));

    const detail = sectionBody(shown, { forAccount, changed: refresh });

    const element = h(
        'div',
        { class: `page settings ${target.section === null ? 'settings--index' : 'settings--section'}` },
        h('h2', { class: 'sr-only' }, 'Ajustes'),
        index,
        detail,
    );

    // Coming from the search: show the setting and mark it for a moment
    if (target.focus !== undefined) {
        const focus = target.focus;
        requestAnimationFrame(() => {
            const match = element.querySelector<HTMLElement>(`[data-setting="${focus}"]`);
            match?.scrollIntoView({ block: 'center' });
            match?.classList.add('is-found');
        });
    }

    return { element };
}
