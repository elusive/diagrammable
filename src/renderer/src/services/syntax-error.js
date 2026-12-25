// Turns the error Mermaid throws for bad text into something the UI can show: a short
// message, where it is, and what would have been accepted.

const DIAGRAM_START_HINT =
    'Start with a diagram type, for example `graph TD`, `sequenceDiagram`, `classDiagram`, ' +
    '`stateDiagram-v2`, `erDiagram`, `gantt`, `pie` or `journey`.';

const isPositiveInt = (n) => Number.isInteger(n) && n > 0;

/**
 * @param {unknown} error  whatever `mermaid.parse` / `mermaid.render` rejected with
 * @param {string} text    the source that was being rendered
 * @returns {{
 *   kind: 'empty' | 'unknown-type' | 'syntax',
 *   message: string,
 *   line: number | null,
 *   column: number | null,
 *   expected: string[],
 *   hint: string | null,
 * }}
 */
export function describeSyntaxError(error, text = '') {
    if (String(text).trim() === '') {
        return {
            kind: 'empty',
            message: 'There is nothing to draw yet.',
            line: null,
            column: null,
            expected: [],
            hint: DIAGRAM_START_HINT,
        };
    }

    const raw = error instanceof Error || typeof error === 'object' ? (error ?? {}) : {};
    const line = isPositiveInt(raw.line) ? raw.line : null;
    const column = isPositiveInt(raw.column) ? raw.column : null;

    if (raw.code === 'UNSUPPORTED_DIAGRAM') {
        // Mermaid reports line 1 for this; the first line is where the type belongs.
        return {
            kind: 'unknown-type',
            message: 'Mermaid does not recognise the diagram type on the first line.',
            line: 1,
            column: null,
            expected: [],
            hint: DIAGRAM_START_HINT,
        };
    }

    const message =
        typeof raw.shortMessage === 'string' && raw.shortMessage
            ? raw.shortMessage
            : firstLine(typeof raw.message === 'string' ? raw.message : stringOrEmpty(error));
    return {
        kind: 'syntax',
        message: message || 'The diagram could not be read.',
        line,
        column,
        expected: Array.isArray(raw.expected)
            ? raw.expected.filter((e) => typeof e === 'string')
            : [],
        hint: null,
    };
}

const stringOrEmpty = (value) => (typeof value === 'string' ? value : '');
const firstLine = (s) => s.split('\n', 1)[0].trim();

/** "line 3, column 2" / "line 3" / "" */
export function formatLocation({ line, column }) {
    if (!line) return '';
    return column ? `line ${line}, column ${column}` : `line ${line}`;
}
