/**
 * The map of Ajustes (the owner approved it from a mockup on 2026-12-05): a few categories, each its own screen, and every setting a
 * line in one of them. The index, the summaries and the search all read this list, so a new setting is one line here and a
 * new category is one entry of SECTIONS (and its builder in `views/settings-sections.ts`). Pure.
 */
import type { IconName } from './icons.ts';

export const SETTINGS_SECTIONS = ['lectura', 'instrumentos', 'pantalla', 'ayuda'] as const;
export type SettingsSection = (typeof SETTINGS_SECTIONS)[number];

export function isSettingsSection(value: unknown): value is SettingsSection {
    return SETTINGS_SECTIONS.some((section) => section === value);
}

export const SECTION_INFO: Record<SettingsSection, { title: string; glyph: IconName }> = {
    lectura: { title: 'Lectura', glyph: 'text' },
    instrumentos: { title: 'Instrumentos', glyph: 'music' },
    pantalla: { title: 'Pantalla', glyph: 'sun' },
    ayuda: { title: 'Ayuda y privacidad', glyph: 'help' },
};

/** A thing the search can find: where it lives and the words a person might use for it (the label counts too) */
export interface SettingEntry {
    /** Stable: the search sends the person to `/ajustes/<section>?ver=<id>` and the screen highlights it */
    id: string;
    section: SettingsSection;
    label: string;
    keywords: string;
}

export const SETTING_ENTRIES: readonly SettingEntry[] = [
    { id: 'notacion', section: 'lectura', label: 'Nombre de los acordes', keywords: 'notacion do re mi c d e latino americano cifrado ingles' },
    { id: 'colores', section: 'lectura', label: 'Colores de lectura', keywords: 'color tema letra acordes contraste oscuro papel' },
    { id: 'diagramas', section: 'instrumentos', label: 'Mostrar diagramas', keywords: 'diagrama acorde tocar dedos apagar encender' },
    { id: 'instrumentos', section: 'instrumentos', label: 'Diagramas en estos instrumentos', keywords: 'guitarra ukelele piano mandolina banjo instrumento' },
    { id: 'encendida', section: 'pantalla', label: 'Mantener la pantalla encendida', keywords: 'apagar dormir bloqueo cantar leer' },
    { id: 'ajustar', section: 'pantalla', label: 'Ajustar la letra a la pantalla', keywords: 'tamano zoom ajuste caber' },
    { id: 'columnas', section: 'pantalla', label: 'Columnas en pantallas anchas', keywords: 'columna una dos tableta ancha automatico' },
    { id: 'instalar', section: 'ayuda', label: 'Cómo instalar la app', keywords: 'ipad telefono celular inicio pantalla de inicio sin conexion' },
    { id: 'privacidad', section: 'ayuda', label: 'Cómo se usan tus datos', keywords: 'privacidad datos correo cuenta' },
];

/** Lower case with no accents, so "pantalla" finds "Pantalla" and "acordes" finds "Cómo" by its words */
export function plain(text: string): string {
    return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** The entries every word of `query` is part of (label, keywords or the name of its category); nothing for an empty query */
export function searchSettings(query: string): SettingEntry[] {
    const words = plain(query).split(/\s+/).filter((word) => word !== '');
    if (words.length === 0) {
        return [];
    }

    return SETTING_ENTRIES.filter((entry) => {
        const haystack = plain(`${entry.label} ${entry.keywords} ${SECTION_INFO[entry.section].title}`);

        return words.every((word) => haystack.includes(word));
    });
}

/** What the index says under each category, from what is chosen now (so nobody has to open it to know) */
export interface SummaryInput {
    notation: 'latin' | 'english';
    colorsLabel: string;
    diagrams: boolean;
    instrumentLabels: readonly string[];
    keepAwake: boolean;
    columns: 'auto' | 'one' | 'two';
}

export function summaryOf(section: SettingsSection, input: SummaryInput): string {
    switch (section) {
        case 'lectura':
            return `${input.notation === 'english' ? 'C, D, E' : 'Do, Re, Mi'} · ${input.colorsLabel}`;
        case 'instrumentos':
            return input.diagrams ? `Diagramas: ${input.instrumentLabels.join(', ')}` : 'Diagramas apagados';
        case 'pantalla':
            return `${input.keepAwake ? 'Pantalla encendida' : 'Se apaga sola'} · ${input.columns === 'one' ? '1 columna' : input.columns === 'two' ? '2 columnas' : 'columnas auto'}`;
        case 'ayuda':
            return 'Instalar la app · tus datos';
    }
}
