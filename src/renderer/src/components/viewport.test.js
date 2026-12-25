import { describe, expect, it } from 'vitest';
import {
    ZOOM_MAX,
    ZOOM_MIN,
    initialViewport,
    panViewport,
    viewportTransform,
    zoomViewport,
} from './viewport';

describe('viewport', () => {
    it('pans by an offset without touching zoom', () => {
        expect(panViewport({ zoom: 2, x: 5, y: 5 }, 10, -3)).toEqual({ zoom: 2, x: 15, y: 2 });
    });

    it('does not mutate its input', () => {
        const before = { zoom: 1, x: 0, y: 0 };
        panViewport(before, 1, 1);
        zoomViewport(before, 2);
        expect(before).toEqual({ zoom: 1, x: 0, y: 0 });
        expect(Object.isFrozen(initialViewport)).toBe(true);
    });

    it('zooms about the origin by default', () => {
        expect(zoomViewport(initialViewport, 2)).toEqual({ zoom: 2, x: 0, y: 0 });
    });

    it('keeps the zoom point fixed on screen', () => {
        const next = zoomViewport(initialViewport, 2, 100, 50);
        // the content point under the cursor stays under the cursor
        expect(100 * next.zoom + next.x).toBeCloseTo(100);
        expect(50 * next.zoom + next.y).toBeCloseTo(50);
        expect(next).toEqual({ zoom: 2, x: -100, y: -50 });
    });

    it('clamps zoom to its limits', () => {
        expect(zoomViewport(initialViewport, 1000).zoom).toBe(ZOOM_MAX);
        expect(zoomViewport(initialViewport, 0.00001).zoom).toBe(ZOOM_MIN);
    });

    it('does not drift when already at a limit', () => {
        const atMax = { zoom: ZOOM_MAX, x: 10, y: 20 };
        expect(zoomViewport(atMax, 2, 40, 40)).toEqual(atMax);
    });

    it('formats a CSS transform', () => {
        expect(viewportTransform({ zoom: 2, x: 3, y: 4 })).toBe('translate(3px, 4px) scale(2)');
    });
});
