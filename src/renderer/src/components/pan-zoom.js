import Constants from '../constants';
import {
    initialViewport,
    panViewport,
    viewportTransform,
    zoomViewport,
    ZOOM_MAX,
    ZOOM_MIN,
} from './viewport';

export { ZOOM_MAX, ZOOM_MIN };

// The single live viewport. It sits outside React on purpose: the toolbar buttons, the mouse
// handlers and the re-rendered SVG all read and write it without re-rendering the tree on
// every wheel tick. It is only ever replaced, never mutated, by the pure functions in
// viewport.js.
let viewport = initialViewport;

export const getViewport = () => viewport;

// Applies the current transform; call again after the SVG is re-rendered.
export const applyTransform = () => {
    const svg = document.getElementById(Constants.SvgId);
    if (!svg) return;
    svg.style.transformOrigin = '0 0';
    svg.style.transform = viewportTransform(viewport);
};

export const reset = () => {
    viewport = initialViewport;
    applyTransform();
};

export const panBy = (dx, dy) => {
    viewport = panViewport(viewport, dx, dy);
    applyTransform();
};

export const zoomBy = (factor, cx = 0, cy = 0) => {
    viewport = zoomViewport(viewport, factor, cx, cy);
    applyTransform();
};
