import { useEffect, useRef } from 'react';
import PropTypes from 'prop-types';
import Constants from '../../constants';
import { applyTransform, panBy, zoomBy } from '../../components/pan-zoom';
import { renderDiagram } from '../../services/mermaid';

const DiagramPreview = (props) => {
    const { code, config } = props;
    const containerRef = useRef(null);

    useEffect(() => {
        let cancelled = false;
        renderDiagram(Constants.SvgId, code, config)
            .then((fragment) => {
                // a newer edit has superseded this render
                if (cancelled || !containerRef.current) return;
                containerRef.current.replaceChildren(fragment);
                // keep the current pan/zoom when the diagram is re-rendered
                applyTransform();
            })
            .catch(() => {
                // Invalid syntax: leave the last good render on screen (error display: item 12).
            });
        return () => {
            cancelled = true;
        };
    }, [code, config]);

    // drag to pan, mouse wheel to zoom
    useEffect(() => {
        const el = containerRef.current;
        let dragging = false;
        let last = { x: 0, y: 0 };

        const onPointerDown = (e) => {
            if (e.button !== 0) return;
            dragging = true;
            last = { x: e.clientX, y: e.clientY };
            el.setPointerCapture(e.pointerId);
            el.classList.add('grabbing');
        };
        const onPointerMove = (e) => {
            if (!dragging) return;
            panBy(e.clientX - last.x, e.clientY - last.y);
            last = { x: e.clientX, y: e.clientY };
        };
        const onPointerUp = (e) => {
            dragging = false;
            el.classList.remove('grabbing');
            if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
        };
        const onWheel = (e) => {
            e.preventDefault();
            const svg = document.getElementById(Constants.SvgId);
            if (!svg) return;
            const rect = el.getBoundingClientRect();
            const cx = e.clientX - rect.left - svg.offsetLeft;
            const cy = e.clientY - rect.top - svg.offsetTop;
            zoomBy(Math.exp(-e.deltaY * 0.0015), cx, cy);
        };

        el.addEventListener('pointerdown', onPointerDown);
        el.addEventListener('pointermove', onPointerMove);
        el.addEventListener('pointerup', onPointerUp);
        el.addEventListener('pointercancel', onPointerUp);
        // non-passive so preventDefault stops the page from scrolling
        el.addEventListener('wheel', onWheel, { passive: false });
        return () => {
            el.removeEventListener('pointerdown', onPointerDown);
            el.removeEventListener('pointermove', onPointerMove);
            el.removeEventListener('pointerup', onPointerUp);
            el.removeEventListener('pointercancel', onPointerUp);
            el.removeEventListener('wheel', onWheel);
        };
    }, []);

    return <div id="preview-container" className="preview-container" ref={containerRef}></div>;
};

DiagramPreview.propTypes = {
    code: PropTypes.string,
    config: PropTypes.object,
};

export default DiagramPreview;
