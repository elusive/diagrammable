import { describe, expect, it } from 'vitest';
import {
    DEFAULT_OPTIONS,
    ExportError,
    buildSvg,
    diagramSize,
    loadOptions,
    readSvgDefinition,
    sanitizeOptions,
    saveOptions,
} from './export-image';

const makeSvg = (attrs = 'width="100%" viewBox="0 0 200 100"') => {
    const host = document.createElement('div');
    host.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" id="graph-div" ${attrs}
        style="transform: translate(5px, 5px) scale(2)"><g><text>Hi &amp; bye</text></g></svg>`;
    return host.firstElementChild;
};
const parse = (markup) => new DOMParser().parseFromString(markup, 'image/svg+xml');

describe('diagramSize', () => {
    it('falls back to width and height, and fails when there is no size', () => {
        expect(diagramSize(makeSvg('width="30" height="20"'))).toEqual({ width: 30, height: 20 });
        expect(() => diagramSize(makeSvg('width="100%"'))).toThrow(ExportError);
    });
});

describe('buildSvg', () => {
    const definition = 'graph TD\n  A["Café <b> & ☕"] --> B';

    it('is standalone, unzoomed, natural size, with the definition embedded', () => {
        const markup = buildSvg(makeSvg('width="40" height="20"'), {
            definition,
            background: 'transparent',
        });
        const doc = parse(markup);
        expect(doc.querySelector('parsererror')).toBeNull();
        const root = doc.documentElement;
        expect(root.getAttribute('xmlns')).toBe('http://www.w3.org/2000/svg');
        expect(root.getAttribute('width')).toBe('40');
        expect(root.getAttribute('height')).toBe('20');
        expect(root.hasAttribute('style')).toBe(false);
        expect(root.getElementsByTagName('desc')[0].textContent).toBe(definition);
        expect(readSvgDefinition(markup)).toBe(definition);
        expect(root.querySelector('rect')).toBeNull();
    });

    it('adds a background rectangle behind the drawing when asked', () => {
        const root = parse(
            buildSvg(makeSvg('width="40" height="20"'), { definition: 'x', background: 'white' })
        ).documentElement;
        const rect = root.querySelector('rect');
        expect(rect.getAttribute('fill')).toBe('#ffffff');
        expect(rect.getAttribute('width')).toBe('40');
        expect(Array.from(root.children).indexOf(rect)).toBeLessThan(
            Array.from(root.children).indexOf(root.querySelector('g'))
        );
    });

    it('drops control characters XML cannot hold', () => {
        const markup = buildSvg(makeSvg('width="4" height="4"'), {
            definition: 'a\u0001b\tc',
            background: 'transparent',
        });
        expect(parse(markup).querySelector('parsererror')).toBeNull();
        expect(readSvgDefinition(markup)).toBe('ab\tc');
    });

    it('does not change the live diagram', () => {
        const svg = makeSvg('width="4" height="4"');
        buildSvg(svg, { definition: 'x', background: 'white' });
        expect(svg.getAttribute('style')).toContain('scale(2)');
        expect(svg.querySelector('rect')).toBeNull();
    });
});

describe('readSvgDefinition', () => {
    it('returns null for plain or broken SVG', () => {
        expect(readSvgDefinition('<svg xmlns="http://www.w3.org/2000/svg"/>')).toBeNull();
        expect(readSvgDefinition('<svg')).toBeNull();
    });
});

describe('export options', () => {
    it('accepts known values and falls back for anything else', () => {
        expect(sanitizeOptions({ scale: 3, background: 'transparent' })).toEqual({
            scale: 3,
            background: 'transparent',
        });
        expect(sanitizeOptions({ scale: 7, background: 'toString' })).toEqual(DEFAULT_OPTIONS);
        expect(sanitizeOptions(null)).toEqual(DEFAULT_OPTIONS);
    });

    it('remembers the choice between sessions', () => {
        expect(loadOptions()).toEqual(DEFAULT_OPTIONS);
        saveOptions({ scale: 4, background: 'dark' });
        expect(loadOptions()).toEqual({ scale: 4, background: 'dark' });
        localStorage.setItem('exportOptions', '{broken');
        expect(loadOptions()).toEqual(DEFAULT_OPTIONS);
    });
});
