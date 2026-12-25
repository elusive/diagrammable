import { describe, expect, it } from 'vitest';
import mermaid from 'mermaid';
import diagrams from '../context/diagrams';
import { buildMermaidConfig, sanitizeSvg, validateDiagram } from './mermaid';

const toHtml = (fragment) => {
    const host = document.createElement('div');
    host.appendChild(fragment);
    return host.innerHTML;
};

describe('buildMermaidConfig', () => {
    it('forces strict security whatever the user config says', () => {
        const config = buildMermaidConfig({ securityLevel: 'loose', theme: 'dark' });
        expect(config.securityLevel).toBe('strict');
        expect(config.theme).toBe('dark');
    });

    it('locks the enforced settings against in-diagram directives', () => {
        expect(buildMermaidConfig().secure).toContain('securityLevel');
    });
});

describe('sanitizeSvg', () => {
    it('removes scripts, event handlers and javascript: links', () => {
        const dirty =
            '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)">' +
            '<script>alert(2)</script>' +
            '<a href="javascript:alert(3)"><text onclick="alert(4)">x</text></a>' +
            '<foreignObject><div><img src="x" onerror="alert(5)"></div></foreignObject>' +
            '</svg>';
        const html = toHtml(sanitizeSvg(dirty));
        expect(html).toContain('<svg');
        expect(html).not.toMatch(/<script/i);
        expect(html).not.toMatch(/onload|onclick|onerror/i);
        expect(html).not.toMatch(/javascript:/i);
    });

    it('keeps the markup Mermaid produces', () => {
        const clean =
            '<svg xmlns="http://www.w3.org/2000/svg" id="g"><g class="node"><rect width="10" height="10"/>' +
            '<foreignObject width="10" height="10"><div xmlns="http://www.w3.org/1999/xhtml"><span class="nodeLabel">Hello</span></div></foreignObject></g></svg>';
        const html = toHtml(sanitizeSvg(clean));
        expect(html).toContain('id="g"');
        expect(html).toContain('<rect');
        expect(html).toContain('Hello');
    });
});

describe('sample diagrams', () => {
    it('are all valid Mermaid for the installed version', async () => {
        mermaid.initialize(buildMermaidConfig());
        for (const diagram of diagrams) {
            await expect(validateDiagram(diagram.code.join('\n')), diagram.name).resolves.toBe(
                true
            );
        }
    });

    it('reports a syntax error for invalid text', async () => {
        await expect(validateDiagram('graph TD\nA -->')).rejects.toBeDefined();
    });
});
