import { describe, expect, it } from 'vitest';
import { definitionFromPng, definitionFromSvg, definitionFromText } from './definition';
import { DEFINITION_KEYWORD, embedPngText } from './png-text';

describe('definitionFromText', () => {
    it('takes plain Mermaid as is, with one trailing newline and normal line endings', () => {
        expect(definitionFromText('graph TD\r\n  A --> B  \r\n\r\n')).toBe('graph TD\n  A --> B\n');
    });

    it('takes only the mermaid block out of Markdown', () => {
        const text = 'Here is the flow:\n\n```mermaid\ngraph LR\n  A --> B\n```\n\nThanks';
        expect(definitionFromText(text)).toBe('graph LR\n  A --> B\n');
    });

    it('treats an empty mermaid block as nothing, and does not run into a later block', () => {
        expect(definitionFromText('```mermaid\n```')).toBeNull();
        expect(definitionFromText('```mermaid\n```\nsome prose\n```js\ncode\n```')).toBeNull();
        expect(definitionFromText('```mermaid\npie\n"a": 1\n```\ntext\n```mermaid\nfoo\n```')).toBe(
            'pie\n"a": 1\n'
        );
    });

    it('returns null for blank or non-text input', () => {
        expect(definitionFromText('  \n ')).toBeNull();
        expect(definitionFromText(undefined)).toBeNull();
    });
});

describe('definitionFromSvg', () => {
    const NS = 'https://diagrammable.app/ns/definition';

    it('reads the metadata carrier and decodes entities', () => {
        const svg = `<svg xmlns="http://www.w3.org/2000/svg"><desc>ignored</desc><metadata><definition xmlns="${NS}">graph TD\n A[&quot;Caf&#233; &amp; co&quot;] --&gt; B</definition></metadata></svg>`;
        expect(definitionFromSvg(svg)).toBe('graph TD\n A["Café & co"] --> B\n');
    });

    it('does not take an ordinary description for a diagram', () => {
        expect(definitionFromSvg('<svg><desc>A red circle</desc></svg>')).toBeNull();
        expect(definitionFromSvg('<svg><desc>pie\n"a": 1</desc></svg>')).toBeNull();
        expect(definitionFromSvg('<svg><g/></svg>')).toBeNull();
    });
});

describe('definitionFromPng', () => {
    const PNG = Uint8Array.from(
        atob(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
        ),
        (c) => c.charCodeAt(0)
    );

    it('reads what the export embedded, and null for a plain image', () => {
        const out = embedPngText(PNG, { [DEFINITION_KEYWORD]: 'graph TD\n  A[日本] --> B' });
        expect(definitionFromPng(out)).toBe('graph TD\n  A[日本] --> B\n');
        expect(definitionFromPng(PNG)).toBeNull();
    });

    it('ignores a text chunk that is cut off', () => {
        const out = embedPngText(PNG, { [DEFINITION_KEYWORD]: 'graph TD\n  A --> B' });
        const iend = out.length - 12;
        expect(definitionFromPng(out.subarray(0, iend - 5))).toBeNull();
    });
});
