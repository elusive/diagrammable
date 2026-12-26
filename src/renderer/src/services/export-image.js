// Turns the rendered diagram into files and clipboard content.

import { DEFINITION_KEYWORD, embedPngText } from '../../../shared/png-text';

export const SVG_NS = 'http://www.w3.org/2000/svg';
export const DEFINITION_NS = 'https://diagrammable.app/ns/definition';
export const SCALES = Object.freeze([1, 2, 3, 4]);
export const BACKGROUNDS = Object.freeze({ transparent: null, white: '#ffffff', dark: '#1e1e1e' });
export const DEFAULT_OPTIONS = Object.freeze({ scale: 2, background: 'white' });

// Browsers refuse canvases past roughly these limits.
const MAX_SIDE = 16384;
const MAX_PIXELS = 100_000_000;

export class ExportError extends Error {}

const OPTIONS_KEY = 'exportOptions';

export function sanitizeOptions(value) {
    const scale = SCALES.includes(value?.scale) ? value.scale : DEFAULT_OPTIONS.scale;
    const background = Object.hasOwn(BACKGROUNDS, value?.background)
        ? value.background
        : DEFAULT_OPTIONS.background;
    return { scale, background };
}

export function loadOptions(storage = globalThis.localStorage) {
    try {
        return sanitizeOptions(JSON.parse(storage.getItem(OPTIONS_KEY)));
    } catch {
        return { ...DEFAULT_OPTIONS };
    }
}

export function saveOptions(options, storage = globalThis.localStorage) {
    try {
        storage.setItem(OPTIONS_KEY, JSON.stringify(sanitizeOptions(options)));
    } catch {
        // not remembered; the options still apply to this export
    }
}

// XML 1.0 cannot carry most control characters, even escaped.
const xmlSafe = (text) =>
    Array.from(String(text))
        .filter((ch) => {
            const code = ch.codePointAt(0);
            return code >= 0x20 || code === 0x09 || code === 0x0a || code === 0x0d;
        })
        .join('');

/** Natural size of the diagram in CSS pixels, from its viewBox. */
export function diagramSize(svg) {
    const box = svg.viewBox?.baseVal;
    if (box && box.width > 0 && box.height > 0) return { width: box.width, height: box.height };
    const attr = (name) => Number.parseFloat(svg.getAttribute(name));
    const width = attr('width');
    const height = attr('height');
    if (width > 0 && height > 0) return { width, height };
    throw new ExportError('The diagram has no size yet.');
}

/**
 * Serialises a copy of the live <svg> as a standalone file: pan/zoom removed, natural size,
 * optional background, and the Mermaid definition embedded as `<desc>` (read aloud as the
 * description) and as a namespaced `<metadata>` element (what the app reads back).
 */
export function buildSvg(svg, { definition: rawDefinition, background }) {
    const definition = xmlSafe(rawDefinition);
    const { width, height } = diagramSize(svg);
    const clone = svg.cloneNode(true);
    clone.removeAttribute('style');
    clone.setAttribute('xmlns', SVG_NS);
    clone.setAttribute('width', String(width));
    clone.setAttribute('height', String(height));
    const doc = clone.ownerDocument;

    const first = clone.firstChild;
    const add = (node) => clone.insertBefore(node, first);

    const desc = doc.createElementNS(SVG_NS, 'desc');
    desc.textContent = definition;
    const metadata = doc.createElementNS(SVG_NS, 'metadata');
    const carrier = doc.createElementNS(DEFINITION_NS, 'definition');
    carrier.textContent = definition;
    metadata.appendChild(carrier);
    add(desc);
    add(metadata);

    const fill = BACKGROUNDS[background];
    if (fill) {
        const rect = doc.createElementNS(SVG_NS, 'rect');
        const raw = svg.viewBox?.baseVal;
        const box = raw && raw.width > 0 && raw.height > 0 ? raw : { x: 0, y: 0, width, height };
        rect.setAttribute('x', String(box.x));
        rect.setAttribute('y', String(box.y));
        rect.setAttribute('width', String(box.width));
        rect.setAttribute('height', String(box.height));
        rect.setAttribute('fill', fill);
        add(rect);
    }
    return new XMLSerializer().serializeToString(clone);
}

/** Reads the definition back out of an SVG file produced by `buildSvg`, or null. */
export function readSvgDefinition(markup) {
    const doc = new DOMParser().parseFromString(markup, 'image/svg+xml');
    if (doc.querySelector('parsererror')) return null;
    return doc.getElementsByTagNameNS(DEFINITION_NS, 'definition')[0]?.textContent ?? null;
}

export const toBytes = (text) => new TextEncoder().encode(text);

/** PNG bytes for an SVG file's text, `scale` times its natural size, definition embedded. */
export async function svgToPng(svgText, { width, height, scale, definition }) {
    const w = Math.round(width * scale);
    const h = Math.round(height * scale);
    if (w > MAX_SIDE || h > MAX_SIDE || w * h > MAX_PIXELS) {
        throw new ExportError(
            `At ${scale}x this diagram would be ${w} by ${h} pixels, which is too large. Choose a smaller scale.`
        );
    }
    const image = new Image();
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgText)}`;
    try {
        await image.decode();
    } catch {
        throw new ExportError('The diagram could not be turned into an image.');
    }
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvas.getContext('2d').drawImage(image, 0, 0, w, h);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new ExportError('The image could not be created.');
    const png = new Uint8Array(await blob.arrayBuffer());
    return embedPngText(png, { [DEFINITION_KEYWORD]: definition, Description: definition });
}

/** Everything the toolbar needs: builds the SVG and PNG for the diagram currently on screen. */
export async function exportFromPage(svg, { definition, options, format }) {
    const { scale, background } = sanitizeOptions(options);
    const svgText = buildSvg(svg, { definition, background });
    if (format === 'svg') return { kind: 'svg', data: toBytes(svgText) };
    const { width, height } = diagramSize(svg);
    return { kind: 'png', data: await svgToPng(svgText, { width, height, scale, definition }) };
}
