import Constants from '../constants';
import {
    fitViewport,
    initialViewport,
    panViewport,
    viewportTransform,
    zoomViewport,
    ZOOM_MAX,
    ZOOM_MIN,
} from './viewport';

export { ZOOM_MAX, ZOOM_MIN };

// Each open diagram (tab) has its own viewport, so switching tabs brings back the zoom and
// position you left. They live outside React on purpose: the toolbar buttons, the mouse
// handlers and the re-rendered SVG all read and write them without re-rendering the tree on
// every wheel tick. A viewport is only ever replaced, never mutated, by the pure functions in
// viewport.js. They last for the session; they are not saved to disk.
const views = new Map();
let activeId = null;
let viewport = initialViewport;
const listeners = new Set();

const notify = () => listeners.forEach((listener) => listener(viewport));

/** Calls `listener` with the active viewport whenever it changes. Returns the unsubscribe function. */
export const onViewportChange = (listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
};

export const getViewport = () => viewport;

const getSvg = () => document.getElementById(Constants.SvgId);

// Applies the current transform; call again after the SVG is re-rendered.
export const applyTransform = () => {
    const svg = getSvg();
    if (!svg) return;
    svg.style.transformOrigin = '0 0';
    svg.style.transform = viewportTransform(viewport);
};

const setViewport = (next) => {
    viewport = next;
    if (activeId !== null) views.set(activeId, next);
    applyTransform();
    notify();
};

/** Switches to a tab's viewport (or the default one if it has none yet). */
export const showView = (id) => {
    activeId = id;
    viewport = views.get(id) ?? initialViewport;
    applyTransform();
    notify();
};

/** True once the tab has been fitted, panned or zoomed. */
export const hasView = (id) => views.has(id);

/** Drops the viewports of tabs that no longer exist. */
export const forgetViewsExcept = (liveIds) => {
    for (const id of [...views.keys()]) if (!liveIds.includes(id)) views.delete(id);
};

// Size of the diagram as laid out (unaffected by the zoom transform) and of its container.
const measure = () => {
    const svg = getSvg();
    const container = svg?.parentElement;
    if (!svg || !container) return null;
    return {
        svg,
        content: { width: svg.offsetWidth, height: svg.offsetHeight },
        container: { width: container.clientWidth, height: container.clientHeight },
        origin: { x: svg.offsetLeft, y: svg.offsetTop },
    };
};

/** Zooms and centres so the whole diagram is visible. */
export const fit = () => {
    const m = measure();
    if (m) setViewport(fitViewport(m.content, m.container, 16, m.origin));
};

/** 100% zoom, with the diagram's top-left corner where it naturally sits. */
export const reset = () => setViewport(initialViewport);

export const panBy = (dx, dy) => setViewport(panViewport(viewport, dx, dy));

// A point inside the container, as the zoom maths wants it: relative to the SVG's untransformed corner.
export const zoomBy = (factor, cx = 0, cy = 0) =>
    setViewport(zoomViewport(viewport, factor, cx, cy));

/** Zooms about the middle of the visible area (for the buttons and keyboard). */
export const zoomAboutCenter = (factor) => {
    const m = measure();
    if (!m) return zoomBy(factor);
    return zoomBy(factor, m.container.width / 2 - m.origin.x, m.container.height / 2 - m.origin.y);
};
