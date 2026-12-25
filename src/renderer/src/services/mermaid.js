import mermaid from 'mermaid';
import DOMPurify from 'dompurify';

// Settings the user's Mermaid config may not change. `secure` also stops a diagram from
// overriding them with an in-diagram `%%{init: ...}%%` directive.
const ENFORCED = Object.freeze({
    securityLevel: 'strict',
    suppressErrorRendering: true,
    startOnLoad: false,
});
const SECURE_KEYS = ['securityLevel', 'startOnLoad', 'secure', 'suppressErrorRendering'];

export const buildMermaidConfig = (config = {}) => ({
    ...config,
    ...ENFORCED,
    secure: SECURE_KEYS,
});

/**
 * Cleans SVG markup before it goes into the page. Mermaid's strict mode already sanitises
 * labels; this is a second, independent pass over the finished markup. `foreignObject` and
 * HTML are kept because flowchart HTML labels live in them, but scripts, event handler
 * attributes and `javascript:` URLs are removed.
 */
export const sanitizeSvg = (markup) =>
    DOMPurify.sanitize(markup, {
        USE_PROFILES: { svg: true, svgFilters: true, html: true },
        ADD_TAGS: ['foreignObject'],
        HTML_INTEGRATION_POINTS: { foreignobject: true },
        RETURN_DOM_FRAGMENT: true,
    });

let renderQueue = Promise.resolve();

/**
 * Renders Mermaid text and returns a sanitised DocumentFragment holding the <svg>.
 * Rejects with the Mermaid parse error when the text is not valid. Calls are serialised
 * because Mermaid renders through shared global state.
 */
export function renderDiagram(id, text, config) {
    const run = async () => {
        mermaid.initialize(buildMermaidConfig(config));
        const { svg } = await mermaid.render(id, text);
        return sanitizeSvg(svg);
    };
    const result = renderQueue.then(run, run);
    renderQueue = result.catch(() => {});
    return result;
}

/** Checks syntax only; resolves to true when valid, throws the Mermaid error otherwise. */
export async function validateDiagram(text, config) {
    mermaid.initialize(buildMermaidConfig(config));
    await mermaid.parse(text);
    return true;
}
