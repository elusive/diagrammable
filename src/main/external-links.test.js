import { describe, expect, it } from 'vitest';
import { toSafeExternalUrl } from './external-links';

describe('toSafeExternalUrl', () => {
    it('accepts http and https', () => {
        expect(toSafeExternalUrl('https://mermaid.js.org/intro/')).toBe(
            'https://mermaid.js.org/intro/'
        );
        expect(toSafeExternalUrl('http://example.com')).toBe('http://example.com/');
    });

    it.each([
        'file:///C:/Windows/System32/calc.exe',
        'javascript:alert(1)',
        'ms-msdt:/id PCWDiagnostic',
        'vscode://anything',
        'smb://host/share',
        'data:text/html,<script>1</script>',
        '//example.com',
        'example.com',
        '',
    ])('refuses %s', (url) => {
        expect(toSafeExternalUrl(url)).toBeNull();
    });

    it.each([undefined, null, 42, {}, ['https://example.com']])('refuses non-string %s', (v) => {
        expect(toSafeExternalUrl(v)).toBeNull();
    });
});
