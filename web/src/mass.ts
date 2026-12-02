import { MASS_PART_NAMES, plain, type MassPartNames } from 'mc-chordpro/mass-parts';
import type { PartDef } from './data/types.ts';

/**
 * The parts of the Mass that are sung, in the order of the Roman Missal (Misal Romano). The
 * names are the standard ones; `aliases` are the other names people write on their sheets
 * ("Ofrendas" for the Ofertorio, "Piedad" or "Kyrie" for Señor, ten piedad), used to
 * recognise a part when importing. Compared without accents or case.
 *
 * A setlist carries its own sections (`Setlist.parts`), so the Mass is only what a new list starts from today
 * (`massSections`) and what the importer reads names against. These ids are stored inside the songs of the lists
 * that exist: never rename or remove one.
 */
export interface MassPart extends MassPartNames {
    /** The tag a song carries to be offered first for this part (the picker filters by it) */
    tag: string;
    /** The Mass can be celebrated without a song here (the template shows the slot as optional) */
    optional?: true;
    /** A tooltip explaining the slot, when the person might wonder why it is there */
    note?: string;
}

/** What Lista adds to a part of the Mass, by its id: the tag a song carries for it, whether the Mass can do without it, a tooltip */
const EXTRAS: Readonly<Record<string, Pick<MassPart, 'tag' | 'optional' | 'note'>>> = {
    'entrada': { tag: 'Entrada' },
    'senor-ten-piedad': { tag: 'Señor ten piedad' },
    'gloria': { tag: 'Gloria' },
    'salmo': { tag: 'Salmo', optional: true },
    'aclamacion': { tag: 'Aclamación' },
    'ofertorio': { tag: 'Ofertorio' },
    'santo': { tag: 'Santo' },
    'memorial': {
        tag: 'Memorial',
        optional: true,
        note: 'La canta la asamblea justo después de la consagración, cuando el sacerdote dice «Este es el Misterio de la fe». Por ejemplo: «Anunciamos tu muerte, proclamamos tu resurrección, ¡ven, Señor Jesús!».',
    },
    'amen': { tag: 'Amén', optional: true },
    'padre-nuestro': { tag: 'Padre nuestro' },
    'paz': {
        tag: 'Paz',
        optional: true,
        note: 'No es parte de la misa: el Misal no prescribe un canto para el saludo de la paz, aunque en algunas parroquias se incluye.',
    },
    'cordero': { tag: 'Cordero de Dios' },
    'comunion': { tag: 'Comunión' },
    'accion-de-gracias': { tag: 'Acción de gracias', optional: true },
    'salida': { tag: 'Salida' },
};

/** The names (id, name, aliases, fixedText) are the shared package's, which reads sheet headers against them; the rest is Lista's */
export const MASS_PARTS: readonly MassPart[] = MASS_PART_NAMES.map((part) => {
    const extra = EXTRAS[part.id];
    if (extra === undefined) {
        throw new Error(`The Mass part "${part.id}" has no entry in EXTRAS`);
    }

    return { ...part, ...extra };
});

/** The tag of a section of the Mass, by its id ("entrada" → "Entrada"); undefined for any other */
export function massTag(id: string): string | undefined {
    return MASS_PARTS.find((part) => part.id === id)?.tag;
}

/** The Mass as the sections a new list starts with: a copy for each list, never shared between them */
export function massSections(): PartDef[] {
    return MASS_PARTS.map((part) => ({
        id: part.id,
        name: part.name,
        ...(part.optional === true ? { optional: true as const } : {}),
        ...(part.note !== undefined ? { note: part.note } : {}),
    }));
}

export { plain };
