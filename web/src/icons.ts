/**
 * The icons of the app: a few shapes drawn here on the same grid as the public site's own (24×24,
 * 2px stroke, round ends, `currentColor`), so a button takes its colour from its text and nothing
 * is loaded from another domain. Simple Icons is only for brand logos and has none of these.
 */
const NS = 'http://www.w3.org/2000/svg';

type Shape = readonly [tag: 'path' | 'circle' | 'rect', attributes: Readonly<Record<string, string>>];

interface Drawing {
    /** Filled shapes (the star that is on, a play triangle, dots) instead of a line drawing */
    readonly filled?: true;
    readonly shapes: readonly Shape[];
}

const STAR = 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z';

const DRAWINGS = {
    /** "More options": three dots one above the other, the same on every screen (the owner's choice) */
    more: { filled: true, shapes: [['circle', { cx: '12', cy: '5', r: '1.8' }], ['circle', { cx: '12', cy: '12', r: '1.8' }], ['circle', { cx: '12', cy: '19', r: '1.8' }]] },
    play: { filled: true, shapes: [['path', { d: 'M7 4l14 8-14 8z' }]] },
    pencil: { shapes: [['path', { d: 'M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z' }], ['path', { d: 'M14 6l4 4' }]] },
    upload: { shapes: [['path', { d: 'M12 16V4M7 9l5-5 5 5M5 20h14' }]] },
    /** Taking a copy of what is in the app (Ajustes → "Descargar mis cantos") */
    download: { shapes: [['path', { d: 'M12 4v11M7 11l5 5 5-5M5 20h14' }]] },
    /** "Revisa tu correo" */
    mail: { shapes: [['rect', { x: '3', y: '5', width: '18', height: '14', rx: '2' }], ['path', { d: 'M3 7l9 6 9-6' }]] },
    /** Leaving the account ("Cerrar sesión") */
    logout: { shapes: [['path', { d: 'M9 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h4M16 8l4 4-4 4M20 12H9' }]] },
    file: { shapes: [['path', { d: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z' }], ['path', { d: 'M14 3v5h5M9 13h6M9 17h6' }]] },
    plus: { shapes: [['path', { d: 'M12 5v14M5 12h14' }]] },
    minus: { shapes: [['path', { d: 'M5 12h14' }]] },
    check: { shapes: [['path', { d: 'M5 12l5 5 9-10' }]] },
    'arrow-left': { shapes: [['path', { d: 'M19 12H5M12 19l-7-7 7-7' }]] },
    'arrow-right': { shapes: [['path', { d: 'M5 12h14M12 5l7 7-7 7' }]] },
    'chevron-right': { shapes: [['path', { d: 'M9 6l6 6-6 6' }]] },
    'list-plus': { shapes: [['path', { d: 'M4 6h11M4 12h8M4 18h8M17 14v6M14 17h6' }]] },
    'chevron-up': { shapes: [['path', { d: 'M6 15l6-6 6 6' }]] },
    'chevron-left': { shapes: [['path', { d: 'M15 6l-6 6 6 6' }]] },
    /** The tools of the lyrics (key, size, notation, print): two sliders */
    tools: { shapes: [['path', { d: 'M4 7h9M17 7h3M4 17h3M11 17h9' }], ['circle', { cx: '15', cy: '7', r: '2' }], ['circle', { cx: '9', cy: '17', r: '2' }]] },
    'chevron-down': { shapes: [['path', { d: 'M6 9l6 6 6-6' }]] },
    /** A screen divided in two: dividing the page of a song with the next one */
    split: { shapes: [['rect', { x: '3.5', y: '4.5', width: '17', height: '15', rx: '2.5' }], ['path', { d: 'M12 4.5v15' }]] },
    move: { shapes: [['path', { d: 'M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4' }]] },
    'to-top': { shapes: [['path', { d: 'M5 4h14M12 20V8M6 13l6-6 6 6' }]] },
    'to-bottom': { shapes: [['path', { d: 'M5 20h14M12 4v12M6 11l6 6 6-6' }]] },
    'arrow-up': { shapes: [['path', { d: 'M12 19V5M5 12l7-7 7 7' }]] },
    'arrow-down': { shapes: [['path', { d: 'M12 5v14M5 12l7 7 7-7' }]] },
    x: { shapes: [['path', { d: 'M6 6l12 12M18 6L6 18' }]] },
    trash: { shapes: [['path', { d: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3' }]] },
    printer: { shapes: [['path', { d: 'M6 9V3h12v6M6 18H4v-7h16v7h-2' }], ['rect', { x: '6', y: '14', width: '12', height: '7' }]] },
    info: { shapes: [['circle', { cx: '12', cy: '12', r: '9' }], ['path', { d: 'M12 11v5M12 8h.01' }]] },
    music: { shapes: [['path', { d: 'M9 18V5l11-2v13' }], ['circle', { cx: '6', cy: '18', r: '3' }], ['circle', { cx: '17', cy: '16', r: '3' }]] },
    /** The sections of a list: three lines, each with its own switch */
    tag: { shapes: [['path', { d: 'M4 12V5a1 1 0 0 1 1-1h7l8 8-8 8z' }], ['circle', { cx: '8.5', cy: '8.5', r: '1.2' }]] },
    sections: { shapes: [['path', { d: 'M4 6h2M10 6h10M4 12h8M16 12h4M4 18h4M12 18h8' }], ['circle', { cx: '8', cy: '6', r: '2' }], ['circle', { cx: '14', cy: '12', r: '2' }], ['circle', { cx: '10', cy: '18', r: '2' }]] },
    list: { shapes: [['path', { d: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01' }]] },
    settings: { shapes: [['circle', { cx: '12', cy: '12', r: '3' }], ['path', { d: 'M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1' }]] },
    /** Giving a list out by a link */
    share: { shapes: [['circle', { cx: '6', cy: '12', r: '2.6' }], ['circle', { cx: '18', cy: '6', r: '2.6' }], ['circle', { cx: '18', cy: '18', r: '2.6' }], ['path', { d: 'M8.3 10.8l7.4-3.6M8.3 13.2l7.4 3.6' }]] },
    /** A link: where a shared list is, and what stops it */
    link: { shapes: [['path', { d: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1' }]] },
    /** Taking a photo of a sheet (Importar) */
    camera: { shapes: [['path', { d: 'M4 8h3l1.6-2.2h6.8L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z' }], ['circle', { cx: '12', cy: '13.2', r: '3.6' }]] },
    /** Choosing a picture from the gallery (Importar) */
    image: { shapes: [['rect', { x: '3', y: '4.5', width: '18', height: '15', rx: '2' }], ['circle', { cx: '8.6', cy: '9.6', r: '1.7' }], ['path', { d: 'M4 18l5.2-5.2 3.6 3.6 2.6-2.6L20 17.6' }]] },
    eye: { shapes: [['path', { d: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z' }], ['circle', { cx: '12', cy: '12', r: '3' }]] },
    external: { shapes: [['path', { d: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5' }]] },
    copy: { shapes: [['rect', { x: '9', y: '9', width: '11', height: '11', rx: '2' }], ['path', { d: 'M5 15V6a2 2 0 0 1 2-2h9' }]] },
    /** The categories of Ajustes: Lectura, Pantalla, Ayuda, and the search field */
    text: { shapes: [['path', { d: 'M4 7h16M4 12h10M4 17h13' }]] },
    sun: { shapes: [['circle', { cx: '12', cy: '12', r: '4' }], ['path', { d: 'M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5' }]] },
    help: { shapes: [['circle', { cx: '12', cy: '12', r: '9' }], ['path', { d: 'M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01' }]] },
    search: { shapes: [['circle', { cx: '11', cy: '11', r: '6' }], ['path', { d: 'M20 20l-4-4' }]] },
    /** The instruments of Ajustes → Instrumentos, drawn with the same stroke as the rest */
    guitar: { shapes: [['path', { d: 'M14 10l6-6M17 4l3 3' }], ['circle', { cx: '9', cy: '15', r: '5' }], ['path', { d: 'M9 13v4' }]] },
    ukulele: { shapes: [['path', { d: 'M15 9l5-5M17 4l3 3' }], ['circle', { cx: '9.5', cy: '14.5', r: '4.5' }], ['path', { d: 'M9.5 13v3' }]] },
    piano: { shapes: [['rect', { x: '3', y: '5', width: '18', height: '14', rx: '2' }], ['path', { d: 'M9 5v14M15 5v14' }]] },
    mandolin: { shapes: [['path', { d: 'M15 9l5-5M17 4l3 3' }], ['path', { d: 'M5 14a4.5 4.5 0 0 1 8-2.5 4.5 4.5 0 0 1-2.5 8A4.5 4.5 0 0 1 5 14z' }], ['path', { d: 'M9 13l2 2' }]] },
    banjo: { shapes: [['path', { d: 'M13 11l8-8M18 3l3 3' }], ['circle', { cx: '8.5', cy: '15.5', r: '5.5' }], ['circle', { cx: '8.5', cy: '15.5', r: '2' }]] },
    star: { shapes: [['path', { d: STAR }]] },
    'star-filled': { filled: true, shapes: [['path', { d: STAR }]] },
} as const satisfies Record<string, Drawing>;

export type IconName = keyof typeof DRAWINGS;

/** An icon for a button that has its own text or `aria-label`: it is hidden from screen readers */
export function icon(name: IconName, size = 20): SVGSVGElement {
    const drawing: Drawing = DRAWINGS[name];
    const svg = document.createElementNS(NS, 'svg');
    const attributes: Record<string, string> = {
        width: String(size), height: String(size), viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false',
        class: 'icon',
        ...(drawing.filled === true
            ? { fill: 'currentColor', stroke: 'currentColor', 'stroke-width': '1', 'stroke-linejoin': 'round' }
            : { fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
    };
    for (const [key, value] of Object.entries(attributes)) {
        svg.setAttribute(key, value);
    }
    for (const [tag, shape] of drawing.shapes) {
        const element = document.createElementNS(NS, tag);
        for (const [key, value] of Object.entries(shape)) {
            element.setAttribute(key, value);
        }
        svg.append(element);
    }

    return svg;
}
