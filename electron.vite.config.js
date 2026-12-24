import { resolve } from 'path';
import { defineConfig, externalizeDepsPlugin } from 'electron-vite';
import react from '@vitejs/plugin-react';

// The production page may load nothing from the network, and may run only bundled scripts.
// Inline styles are allowed because Mermaid, MUI and styled-components inject <style> elements.
const productionCsp = [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'none'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-src 'none'",
].join('; ');

// The dev server needs an inline preamble for fast refresh and a websocket back to itself.
const developmentCsp = [
    "default-src 'none'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    'connect-src ws://localhost:* http://localhost:*',
    "object-src 'none'",
    "base-uri 'none'",
].join('; ');

const contentSecurityPolicy = () => ({
    name: 'diagrammable-csp',
    transformIndexHtml: {
        order: 'pre',
        handler(html, ctx) {
            const csp = ctx.server ? developmentCsp : productionCsp;
            return html.replace('__CSP__', csp);
        },
    },
});

export default defineConfig({
    main: {
        plugins: [externalizeDepsPlugin()],
    },
    preload: {
        plugins: [externalizeDepsPlugin()],
    },
    renderer: {
        resolve: {
            alias: {
                '@renderer': resolve('src/renderer/src'),
            },
        },
        // Some older dependencies (CodeMirror 5 wrappers, react-swipeable-views) read `global`.
        define: { global: 'globalThis' },
        plugins: [react(), contentSecurityPolicy()],
    },
});
