// Finding a Mermaid definition in the places an exported diagram leaves one: the clipboard
// (alt text copied from a document), an exported PNG, an exported SVG.
import { DEFINITION_KEYWORD, readPngText } from './png-text';

const DEFINITION_NS = 'https://diagrammable.app/ns/definition';

const normalize = (text) => text.replace(/\r\n?/g, '\n').replace(/^\ufeff/, '');

/**
 * Definition from pasted text. Accepts plain Mermaid, or Markdown with a fenced code block
 * (```mermaid ... ```), in which case only the block is used. Returns null for blank text.
 */
export function definitionFromText(text) {
    if (typeof text !== 'string') return null;
    const clean = normalize(text);
    // The closing fence is a line of its own, so an empty block is empty rather than unmatched.
    const fenced = /^[ \t]*```[ \t]*mermaid[^\n]*\n([\s\S]*?)^[ \t]*```[ \t]*$/im.exec(clean);
    const body = (fenced ? fenced[1] : clean).replace(/\s+$/, '');
    return body.trim() === '' ? null : `${body}\n`;
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unescapeXml = (s) =>
    s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, name) => {
        if (name[0] === '#') {
            const code =
                name[1].toLowerCase() === 'x' ? parseInt(name.slice(2), 16) : +name.slice(1);
            return Number.isInteger(code) && code > 0 && code <= 0x10ffff
                ? String.fromCodePoint(code)
                : match;
        }
        return ENTITIES[name] ?? match;
    });

/**
 * Definition embedded by the SVG export (the `<metadata>` carrier). An ordinary `<desc>` is not
 * enough: any SVG may describe itself in words, and that must not be loaded as a diagram.
 */
export function definitionFromSvg(markup) {
    if (typeof markup !== 'string') return null;
    const carrier = new RegExp(
        `<definition[^>]*xmlns="${DEFINITION_NS.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}"[^>]*>([\\s\\S]*?)</definition>`
    ).exec(markup);
    return carrier ? definitionFromText(unescapeXml(carrier[1])) : null;
}

/** Definition embedded by the PNG export. */
export function definitionFromPng(bytes) {
    const text = readPngText(bytes, DEFINITION_KEYWORD);
    return text === null ? null : definitionFromText(text);
}
