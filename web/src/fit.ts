/**
 * "Ajustar a la pantalla": the biggest lyric size at which a whole song fits the screen, so it
 * can be read from the first line to the last without scrolling or zooming. Many songs are
 * short, so they come out big; a long one shrinks, down to a readable minimum, then goes into
 * two columns (wide screens) and only then scrolls.
 */

export interface FitLimits {
    /** px: never smaller than this (readable at arm's length on a stand) */
    min: number;
    /** px: never bigger than this (a four-line song must not look absurd) */
    max: number;
    /** px: the resolution of the search */
    step: number;
}

export interface FitResult {
    size: number;
    /** Whether the song fits at `size`. False only when even `min` is too big. */
    fits: boolean;
}

/**
 * The largest size in [min, max] (a multiple of `step` from min) for which `fits` is true,
 * assuming that if a size fits, every smaller one does too. Binary search: a dozen
 * measurements, not hundreds.
 */
export function bestSize(limits: FitLimits, fits: (size: number) => boolean): FitResult {
    const { min, max, step } = limits;
    if (!fits(min)) {
        return { size: min, fits: false };
    }
    if (fits(max)) {
        return { size: max, fits: true };
    }
    let low = 0; // steps above `min` known to fit
    let high = Math.floor((max - min) / step); // steps above `min` known not to fit (or the cap)
    while (high - low > 1) {
        const middle = Math.floor((low + high) / 2);
        if (fits(min + middle * step)) {
            low = middle;
        } else {
            high = middle;
        }
    }

    return { size: min + low * step, fits: true };
}

export type FitLayout = 'one-column' | 'two-columns' | 'scroll';

/** How many columns the person wants on a wide screen: as many as the song needs, or always one / two */
export type ColumnMode = 'auto' | 'one' | 'two';

export const DEFAULT_LIMITS: FitLimits = { min: 13, max: 34, step: 0.5 };

/** In "auto", a single column that fits at this size or bigger is read comfortably: two columns are not tried */
export const COMFORTABLE_SIZE = 20;

/** In "auto", two columns replace a single one only if the letters get this many times bigger (a column break has a cost) */
export const TWO_COLUMNS_GAIN = 1.2;

/**
 * Whether "auto" should use two columns over the single one that already fits: when the single
 * column is small and two columns would make the letters clearly bigger. A song that only fits
 * in two columns never gets here (the single column did not fit).
 */
export function preferTwoColumns(single: FitResult, double: FitResult): boolean {
    return double.fits && single.size < COMFORTABLE_SIZE && double.size >= single.size * TWO_COLUMNS_GAIN;
}

/** Below this width two columns are not worth it: phones scroll instead */
export const TWO_COLUMNS_MIN_WIDTH = 720;

/**
 * The height (px) the song really has: the stage's, less the room its padding keeps free (for the
 * bar that floats over the top of the lyrics and for the floating pill at the bottom)
 */
function usableHeight(stage: HTMLElement): number {
    const style = getComputedStyle(stage);

    return stage.clientHeight - (Number.parseFloat(style.paddingTop) || 0) - (Number.parseFloat(style.paddingBottom) || 0);
}

/** Whether the stage is wide enough for two columns */
export function isWide(stage: HTMLElement): boolean {
    return stage.clientWidth >= TWO_COLUMNS_MIN_WIDTH;
}

/**
 * Fits `content` (the song, in a stage with a fixed size) by setting `--lyric-size` on it.
 *
 * What each mode of `columns` means (the owner, 2026-12-07), on any device:
 * - "one": a single column; if the minimum size does not fit, it scrolls.
 * - "two": always two columns, phone included; the letters are fitted to them, and only if the minimum size does
 *   not fit does it scroll (still in two columns).
 * - "auto": the screen decides. A narrow stage (a phone) gets one column. A wide one tries one column first; if it
 *   fits but only small (see `preferTwoColumns`) or does not fit, two columns; and if two do not fit either, it
 *   scrolls in two. Making the letters bigger afterwards (A+) never changes this choice: it only scrolls.
 *
 * @returns the layout it settled on and the size it chose. `scroll` keeps `is-columns` when two columns were the choice.
 */
export function fitToStage(
    stage: HTMLElement,
    content: HTMLElement,
    limits: FitLimits = DEFAULT_LIMITS,
    columns: ColumnMode = 'auto',
): { layout: FitLayout; size: number } {
    const apply = (size: number): void => content.style.setProperty('--lyric-size', `${size}px`);
    // The room at the end of a scrolling song is not part of what has to fit
    content.classList.remove('is-scroll');
    const overflows = (inColumns: boolean): boolean => {
        const room = usableHeight(stage);

        return inColumns
            ? content.scrollWidth > stage.clientWidth + 1 || content.scrollHeight > room + 1
            : content.scrollHeight > room + 1 || content.scrollWidth > stage.clientWidth + 1;
    };
    const attempt = (inColumns: boolean): FitResult => {
        content.classList.toggle('is-columns', inColumns);

        return bestSize(limits, (size) => {
            apply(size);

            return !overflows(inColumns);
        });
    };
    const wide = isWide(stage);
    // "two" is two on a phone too; "auto" only has room for them on a wide stage
    const twoAllowed = columns === 'two' || (columns === 'auto' && wide);

    if (columns !== 'two') {
        const single = attempt(false);
        if (single.fits) {
            if (twoAllowed && single.size < COMFORTABLE_SIZE) {
                const double = attempt(true);
                if (preferTwoColumns(single, double)) {
                    apply(double.size);
                    content.classList.remove('is-scroll');

                    return { layout: 'two-columns', size: double.size };
                }
                content.classList.toggle('is-columns', false);
            }
            apply(single.size);
            content.classList.remove('is-scroll');

            return { layout: 'one-column', size: single.size };
        }
    }
    if (twoAllowed) {
        const double = attempt(true);
        if (double.fits) {
            apply(double.size);
            content.classList.remove('is-scroll');

            return { layout: 'two-columns', size: double.size };
        }
        // Not even the minimum fits two columns: they stay two and scroll (the columns are balanced, see styles.css)
        content.classList.add('is-columns', 'is-scroll');
        apply(limits.min);

        return { layout: 'scroll', size: limits.min };
    }

    content.classList.remove('is-columns');
    content.classList.add('is-scroll');
    apply(limits.min);

    return { layout: 'scroll', size: limits.min };
}

/** Leaves fit mode: the manual size (A− / A+) takes over again */
export function clearFit(content: HTMLElement): void {
    content.classList.remove('is-columns', 'is-scroll');
    content.style.removeProperty('--lyric-size');
}
