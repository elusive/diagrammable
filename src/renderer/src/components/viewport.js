// Pure pan/zoom maths for the diagram preview. No DOM and no React in here, so it can be
// tested directly; `pan-zoom.js` holds the one live viewport and applies it to the page.

export const ZOOM_MIN = 0.1;
export const ZOOM_MAX = 8;

export const initialViewport = Object.freeze({ zoom: 1, x: 0, y: 0 });

export const clampZoom = (zoom) => Math.min(Math.max(ZOOM_MIN, zoom), ZOOM_MAX);

export const panViewport = (viewport, dx, dy) => ({
    ...viewport,
    x: viewport.x + dx,
    y: viewport.y + dy,
});

// Zooms by a factor, keeping the point (cx, cy) fixed on screen. The point is in pixels
// relative to the SVG's untransformed top-left corner.
export const zoomViewport = (viewport, factor, cx = 0, cy = 0) => {
    const zoom = clampZoom(viewport.zoom * factor);
    const ratio = zoom / viewport.zoom;
    return {
        zoom,
        x: cx - (cx - viewport.x) * ratio,
        y: cy - (cy - viewport.y) * ratio,
    };
};

export const viewportTransform = ({ x, y, zoom }) => `translate(${x}px, ${y}px) scale(${zoom})`;
