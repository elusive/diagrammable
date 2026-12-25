import { describe, expect, it } from 'vitest';
import mermaid from 'mermaid';
import { buildMermaidConfig } from './mermaid';
import { describeSyntaxError, formatLocation } from './syntax-error';

const parseError = async (text) => {
    mermaid.initialize(buildMermaidConfig());
    try {
        await mermaid.parse(text);
    } catch (error) {
        return error;
    }
    throw new Error('expected a parse error');
};

describe('describeSyntaxError', () => {
    it('reports the line, column and expectation of a real Mermaid error', async () => {
        const text = 'graph LR\nStart -->';
        const info = describeSyntaxError(await parseError(text), text);
        expect(info).toMatchObject({ kind: 'syntax', line: 2, column: 10 });
        expect(info.message).toMatch(/node id/);
        expect(info.expected).toEqual(['a node id']);
        expect(formatLocation(info)).toBe('line 2, column 10');
    });

    it('explains an unknown diagram type', async () => {
        const text = 'foo bar';
        const info = describeSyntaxError(await parseError(text), text);
        expect(info).toMatchObject({ kind: 'unknown-type', line: 1 });
        expect(info.hint).toMatch(/sequenceDiagram/);
    });

    it('treats empty text as "nothing to draw", not as an error', async () => {
        const info = describeSyntaxError(await parseError(''), '  \n');
        expect(info.kind).toBe('empty');
        expect(info.line).toBeNull();
    });

    it('copes with errors that are not Mermaid errors', () => {
        expect(describeSyntaxError(new Error('boom\nmore'), 'graph TD')).toMatchObject({
            kind: 'syntax',
            message: 'boom',
            line: null,
        });
        expect(describeSyntaxError('weird', 'graph TD').message).toBe('weird');
        expect(describeSyntaxError(undefined, 'graph TD').message).toBe(
            'The diagram could not be read.'
        );
        expect(formatLocation({ line: null, column: null })).toBe('');
        expect(formatLocation({ line: 4, column: null })).toBe('line 4');
    });
});
