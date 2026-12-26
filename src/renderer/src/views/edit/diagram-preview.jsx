import { useContext, useEffect, useRef } from 'react';
import PropTypes from 'prop-types';
import Constants from '../../constants';
import { GlobalContext } from '../../context/GlobalContext';
import {
    applyTransform,
    fit,
    forgetViewsExcept,
    hasView,
    panBy,
    reset,
    showView,
    zoomAboutCenter,
    zoomBy,
} from '../../components/pan-zoom';
import { renderDiagram } from '../../services/mermaid';
import { describeSyntaxError } from '../../services/syntax-error';

const DiagramPreview = (props) => {
    const { code, config, onStatus } = props;
    const containerRef = useRef(null);
    const { document: doc } = useContext(GlobalContext);
    const activeId = doc?.activeId;
    const activeIdRef = useRef(activeId);
    activeIdRef.current = activeId;
    // which tab the picture on screen belongs to
    const renderedFor = useRef(null);
    const onStatusRef = useRef(onStatus);
    onStatusRef.current = onStatus;
    const hasRender = useRef(false);

    useEffect(() => {
        let cancelled = false;
        renderDiagram(Constants.SvgId, code, config)
            .then((fragment) => {
                // a newer edit has superseded this render
                if (cancelled || !containerRef.current) return;
                containerRef.current.replaceChildren(fragment);
                // what this picture was drawn from, for exports
                containerRef.current.dataset.definition = code;
                renderedFor.current = activeIdRef.current;
                // A tab's first render fills the view; after that its pan/zoom is kept.
                if (hasView(activeIdRef.current)) applyTransform();
                else fit();
                hasRender.current = true;
                onStatusRef.current?.({ error: null, hasRender: true });
            })
            .catch((error) => {
                // Invalid syntax: leave the last good render on screen and report what is wrong,
                // but only this tab's: another tab's picture must not be shown or exported here.
                if (cancelled) return;
                if (hasRender.current && renderedFor.current !== activeIdRef.current) {
                    containerRef.current?.replaceChildren();
                    if (containerRef.current) delete containerRef.current.dataset.definition;
                    hasRender.current = false;
                }
                onStatusRef.current?.({
                    error: describeSyntaxError(error, code),
                    hasRender: hasRender.current,
                });
            });
        return () => {
            cancelled = true;
        };
    }, [code, config, activeId]);

    // each tab remembers its own zoom and position
    useEffect(() => {
        showView(activeId);
    }, [activeId]);
    const tabIds = doc?.tabs?.map((t) => t.id).join(',');
    useEffect(() => {
        forgetViewsExcept((tabIds ?? '').split(',').filter(Boolean).map(Number));
    }, [tabIds]);

    // drag to pan, wheel to zoom about the pointer, double-click to fit, keys to zoom and pan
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

        const onKeyDown = (e) => {
            if (e.ctrlKey || e.metaKey || e.altKey) return;
            const step = 40;
            const action = {
                '+': () => zoomAboutCenter(1.2),
                '=': () => zoomAboutCenter(1.2),
                '-': () => zoomAboutCenter(1 / 1.2),
                _: () => zoomAboutCenter(1 / 1.2),
                0: () => reset(),
                f: () => fit(),
                F: () => fit(),
                ArrowLeft: () => panBy(step, 0),
                ArrowRight: () => panBy(-step, 0),
                ArrowUp: () => panBy(0, step),
                ArrowDown: () => panBy(0, -step),
            }[e.key];
            if (!action) return;
            e.preventDefault();
            action();
        };

        el.addEventListener('pointerdown', onPointerDown);
        el.addEventListener('dblclick', fit);
        el.addEventListener('keydown', onKeyDown);
        el.addEventListener('pointermove', onPointerMove);
        el.addEventListener('pointerup', onPointerUp);
        el.addEventListener('pointercancel', onPointerUp);
        // non-passive so preventDefault stops the page from scrolling
        el.addEventListener('wheel', onWheel, { passive: false });
        return () => {
            el.removeEventListener('pointerdown', onPointerDown);
            el.removeEventListener('dblclick', fit);
            el.removeEventListener('keydown', onKeyDown);
            el.removeEventListener('pointermove', onPointerMove);
            el.removeEventListener('pointerup', onPointerUp);
            el.removeEventListener('pointercancel', onPointerUp);
            el.removeEventListener('wheel', onWheel);
        };
    }, []);

    return (
        <div
            id="preview-container"
            className="preview-container"
            ref={containerRef}
            tabIndex={0}
            role="group"
            aria-label="Diagram preview. Plus and minus zoom, arrow keys move, 0 shows 100 percent, F fits the diagram."
        ></div>
    );
};

DiagramPreview.propTypes = {
    code: PropTypes.string,
    config: PropTypes.object,
    onStatus: PropTypes.func,
};

export default DiagramPreview;
