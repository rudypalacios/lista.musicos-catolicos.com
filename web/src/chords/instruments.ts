import type { Instrument } from './fingering.ts';

/** The instruments a person can turn on, in the order Ajustes and the chord sheet list them */
export const INSTRUMENTS: readonly { id: Instrument; label: string }[] = [
    { id: 'guitar', label: 'Guitarra' },
    { id: 'ukulele', label: 'Ukelele' },
    { id: 'piano', label: 'Piano' },
    { id: 'mandolin', label: 'Mandolina' },
    { id: 'banjo', label: 'Banjo' },
];

export const DEFAULT_INSTRUMENTS: readonly Instrument[] = ['guitar'];

export function isInstrument(value: unknown): value is Instrument {
    return INSTRUMENTS.some((instrument) => instrument.id === value);
}

/** What was stored (JSON, or anything a damaged store holds) as the instruments turned on, in the list's order; the default when none is valid */
export function parseInstruments(raw: string | null): Instrument[] {
    let parsed: unknown = null;
    try {
        parsed = raw === null ? null : JSON.parse(raw);
    } catch {
        parsed = null;
    }
    const chosen = Array.isArray(parsed) ? parsed.filter(isInstrument) : [];
    const ordered = INSTRUMENTS.map((instrument) => instrument.id).filter((id) => chosen.includes(id));

    return ordered.length > 0 ? ordered : [...DEFAULT_INSTRUMENTS];
}
