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

// "Fit" will enlarge a small diagram, but not beyond this.
export const FIT_MAX_ZOOM = 2;

/**
 * The viewport that shows all of `content` inside `container` (both `{ width, height }` in
 * pixels), centred, with `padding` around it. `origin` is where the content's untransformed
 * top-left corner sits inside the container.
 */
export const fitViewport = (content, container, padding = 16, origin = { x: 0, y: 0 }) => {
    if (!(content.width > 0 && content.height > 0 && container.width > 0 && container.height > 0)) {
        return initialViewport;
    }
    const room = {
        width: Math.max(container.width - 2 * padding, 1),
        height: Math.max(container.height - 2 * padding, 1),
    };
    const zoom = Math.min(
        Math.max(ZOOM_MIN, Math.min(room.width / content.width, room.height / content.height)),
        FIT_MAX_ZOOM
    );
    return {
        zoom,
        x: (container.width - content.width * zoom) / 2 - origin.x,
        y: (container.height - content.height * zoom) / 2 - origin.y,
    };
};

export const zoomLabel = (viewport) => `${Math.round(viewport.zoom * 100)}%`;
