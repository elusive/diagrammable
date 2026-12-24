import { describe, expect, it } from 'vitest';
import { installNetworkGuard, isRequestAllowed } from './network-guard';

describe('isRequestAllowed', () => {
    it.each([
        'file:///app/out/renderer/index.html',
        'data:image/png;base64,AAAA',
        'blob:file:///1234',
        'devtools://devtools/bundled/inspector.html',
    ])('allows local %s', (url) => {
        expect(isRequestAllowed(url)).toBe(true);
    });

    it.each([
        'https://mermaid.ink/img/abc',
        'http://example.com/',
        'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/4.7.0/css/font-awesome.min.css',
        'https://fonts.googleapis.com/css2?family=Overpass',
        'wss://example.com/socket',
        'ftp://example.com/file',
        'not a url',
        '',
    ])('blocks %s', (url) => {
        expect(isRequestAllowed(url)).toBe(false);
    });

    it('allows only the dev server when one is given', () => {
        const options = { devServerUrl: 'http://localhost:5173/' };
        expect(isRequestAllowed('http://localhost:5173/src/index.jsx', options)).toBe(true);
        expect(isRequestAllowed('ws://localhost:5173/', options)).toBe(true);
        expect(isRequestAllowed('http://localhost:9999/', options)).toBe(false);
        expect(isRequestAllowed('https://example.com/', options)).toBe(false);
    });

    it('allows an explicitly listed host and nothing else', () => {
        const options = { allowedHosts: ['localhost:11434'] };
        expect(isRequestAllowed('http://localhost:11434/api', options)).toBe(true);
        expect(isRequestAllowed('http://localhost:11435/api', options)).toBe(false);
    });
});

describe('installNetworkGuard', () => {
    const fakeSession = () => {
        const session = {
            handler: undefined,
            webRequest: { onBeforeRequest: (fn) => (session.handler = fn) },
            setPermissionRequestHandler: (fn) => (session.permissionRequest = fn),
            setPermissionCheckHandler: (fn) => (session.permissionCheck = fn),
        };
        return session;
    };
    const request = (session, url) => {
        let result;
        session.handler({ url }, (r) => (result = r));
        return result;
    };

    it('cancels and counts blocked requests, lets local ones through', () => {
        const session = fakeSession();
        const guard = installNetworkGuard(session);
        expect(request(session, 'file:///index.html')).toEqual({});
        expect(guard.getBlockedCount()).toBe(0);
        expect(request(session, 'https://example.com/')).toEqual({ cancel: true });
        expect(request(session, 'http://example.com/')).toEqual({ cancel: true });
        expect(guard.getBlockedCount()).toBe(2);
    });

    it('denies every permission request', () => {
        const session = fakeSession();
        installNetworkGuard(session);
        let granted;
        session.permissionRequest({}, 'media', (g) => (granted = g));
        expect(granted).toBe(false);
        expect(session.permissionCheck()).toBe(false);
    });
});
