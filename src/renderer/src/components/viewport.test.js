import { describe, expect, it } from 'vitest';
import {
    FIT_MAX_ZOOM,
    ZOOM_MAX,
    ZOOM_MIN,
    fitViewport,
    initialViewport,
    panViewport,
    viewportTransform,
    zoomLabel,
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

describe('fitViewport', () => {
    it('shrinks a large diagram to fit and centres it', () => {
        const v = fitViewport({ width: 2000, height: 500 }, { width: 1000, height: 600 }, 0);
        expect(v.zoom).toBeCloseTo(0.5);
        expect(v.x).toBeCloseTo(0);
        expect(v.y).toBeCloseTo((600 - 250) / 2);
    });

    it('leaves room for the padding', () => {
        const v = fitViewport({ width: 100, height: 100 }, { width: 200, height: 200 }, 50);
        expect(v.zoom).toBeCloseTo(1);
        expect(v.x).toBeCloseTo(50);
    });

    it('enlarges a small diagram, but not past the fit limit', () => {
        const v = fitViewport({ width: 10, height: 10 }, { width: 1000, height: 1000 }, 0);
        expect(v.zoom).toBe(FIT_MAX_ZOOM);
        expect(v.x).toBeCloseTo((1000 - 10 * FIT_MAX_ZOOM) / 2);
    });

    it('allows for where the diagram naturally starts', () => {
        const v = fitViewport({ width: 100, height: 100 }, { width: 300, height: 300 }, 0, {
            x: 8,
            y: 4,
        });
        // centre of the content lands at the centre of the container
        expect(8 + v.x + (100 * v.zoom) / 2).toBeCloseTo(150);
        expect(4 + v.y + (100 * v.zoom) / 2).toBeCloseTo(150);
    });

    it('falls back to the default view when there is nothing to measure', () => {
        expect(fitViewport({ width: 0, height: 0 }, { width: 100, height: 100 })).toBe(
            initialViewport
        );
        expect(fitViewport({ width: 10, height: 10 }, { width: 0, height: 0 })).toBe(
            initialViewport
        );
    });
});

describe('zoomLabel', () => {
    it('shows a rounded percentage', () => {
        expect(zoomLabel({ zoom: 1.256, x: 0, y: 0 })).toBe('126%');
    });
});
