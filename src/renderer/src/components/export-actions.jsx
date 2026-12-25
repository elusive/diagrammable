import React, { useContext, useEffect, useRef, useState } from 'react';
import Constants from '../constants';
import { GlobalContext } from '../context/GlobalContext';
import { ExportCard } from './styled';
import { fit, onViewportChange, panBy, reset, getViewport, zoomAboutCenter } from './pan-zoom';
import { zoomLabel } from './viewport';
import { CopyIcon, FileMediaIcon, ImageIcon, FileCodeIcon } from '@primer/octicons-react';
import {
    ChevronLeftIcon,
    ChevronRightIcon,
    ChevronDownIcon,
    ChevronUpIcon,
} from '@primer/octicons-react';
import { ZoomInIcon, ZoomOutIcon, ScreenFullIcon } from '@primer/octicons-react';
import {
    BACKGROUNDS,
    ExportError,
    SCALES,
    exportFromPage,
    loadOptions,
    saveOptions,
} from '../services/export-image';

const ExportsContainer = () => {
    const { code, document: doc } = useContext(GlobalContext);
    const [options, setOptions] = useState(loadOptions);
    const [message, setMessage] = useState('');
    const busy = useRef(false);
    const [zoom, setZoom] = useState(() => zoomLabel(getViewport()));
    useEffect(() => onViewportChange((v) => setZoom(zoomLabel(v))), []);

    const changeOption = (key, value) => {
        const next = { ...options, [key]: key === 'scale' ? Number(value) : value };
        setOptions(next);
        saveOptions(next);
    };

    // Runs one export action, reporting the outcome (or the reason it failed) next to the buttons.
    const run = async (action) => {
        if (busy.current) return;
        busy.current = true;
        setMessage('');
        try {
            setMessage(await action());
        } catch (error) {
            setMessage(error instanceof ExportError ? error.message : 'The export failed.');
        } finally {
            busy.current = false;
        }
    };

    // The picture on screen and the text it was drawn from. While the editor holds text that
    // does not draw (or a render is pending) the picture is the last good one, so the
    // definition embedded in the export must be that render's text, not the editor's.
    const currentRender = () => {
        const svg = document.getElementById(Constants.SvgId);
        const definition = document.getElementById('preview-container')?.dataset.definition;
        if (!svg || definition === undefined) {
            throw new ExportError('There is no diagram to export yet.');
        }
        return { svg, definition };
    };

    const saveAs = (format) =>
        run(async () => {
            const { svg, definition } = currentRender();
            const { kind, data } = await exportFromPage(svg, { definition, options, format });
            const result = await window.api.exportImage.save(kind, data, doc.name);
            if (result?.ok) return `Saved ${result.name}`;
            return result?.canceled ? '' : 'The file was not saved.';
        });

    const copyImage = () =>
        run(async () => {
            const { svg, definition } = currentRender();
            const { data } = await exportFromPage(svg, { definition, options, format: 'png' });
            const result = await window.api.clipboard.writeImage(data);
            return result?.ok ? 'Image copied' : 'The image could not be copied.';
        });

    const copySource = () =>
        run(async () => {
            const result = await window.api.clipboard.writeText(code.join('\n'));
            return result?.ok ? 'Source copied' : 'The source could not be copied.';
        });

    // zoom & pan state is shared with the preview, see pan-zoom.js
    const doMove = (vertical, horizontal) => panBy(horizontal, vertical);
    const doZoom = (value) => zoomAboutCenter(1 + value);

    return (
        <React.Fragment>
            <div id="exportActions">
                <ExportCard>
                    <div className="control-panel">
                        <button
                            className="btn button zoom-in"
                            aria-label="Zoom In"
                            onClick={() => doZoom(0.1)}
                        >
                            <ZoomInIcon />
                        </button>
                        <button
                            className="btn button zoom-out"
                            aria-label="Zoom Out"
                            onClick={() => doZoom(-0.1)}
                        >
                            <ZoomOutIcon />
                        </button>
                        <button
                            className="btn button fit"
                            aria-label="Fit diagram to view"
                            title="Fit to view (F)"
                            onClick={() => fit()}
                        >
                            <ScreenFullIcon />
                        </button>
                        <button
                            className="btn button up"
                            aria-label="Pan Up"
                            onClick={() => doMove(-10, 0)}
                        >
                            <ChevronUpIcon />
                        </button>
                        <button
                            className="btn button down"
                            aria-label="Pan Down"
                            onClick={() => doMove(10, 0)}
                        >
                            <ChevronDownIcon />
                        </button>
                        <button
                            className="btn button left"
                            aria-label="Pan Left"
                            onClick={() => doMove(0, -10)}
                        >
                            <ChevronLeftIcon />
                        </button>
                        <button
                            className="btn button right"
                            aria-label="Pan Right"
                            onClick={() => doMove(0, 10)}
                        >
                            <ChevronRightIcon />
                        </button>
                    </div>

                    <div className="zoom-status">
                        <button
                            className="btn button reset"
                            aria-label="Reset zoom to 100%"
                            title="Reset zoom to 100% (0)"
                            onClick={() => reset()}
                        >
                            {zoom}
                        </button>
                    </div>

                    <div className="export-buttons">
                        <label>
                            Scale{' '}
                            <select
                                aria-label="Image scale"
                                value={options.scale}
                                onChange={(e) => changeOption('scale', e.target.value)}
                            >
                                {SCALES.map((n) => (
                                    <option key={n} value={n}>
                                        {n}x
                                    </option>
                                ))}
                            </select>
                        </label>
                        <label>
                            Background{' '}
                            <select
                                aria-label="Image background"
                                value={options.background}
                                onChange={(e) => changeOption('background', e.target.value)}
                            >
                                {Object.keys(BACKGROUNDS).map((name) => (
                                    <option key={name} value={name}>
                                        {name[0].toUpperCase() + name.slice(1)}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <button
                            className="btn button save"
                            id="export-png-button"
                            title="Export PNG"
                            aria-label="Export PNG"
                            onClick={() => saveAs('png')}
                        >
                            <ImageIcon />
                        </button>
                        <button
                            className="btn button save-svg"
                            id="export-svg-button"
                            title="Export SVG"
                            aria-label="Export SVG"
                            onClick={() => saveAs('svg')}
                        >
                            <FileMediaIcon />
                        </button>
                        <button
                            className="btn button copy"
                            id="copy-image-button"
                            title="Copy image"
                            aria-label="Copy image"
                            onClick={copyImage}
                        >
                            <CopyIcon />
                        </button>
                        <button
                            className="btn button copy-source"
                            id="copy-source-button"
                            title="Copy source"
                            aria-label="Copy source"
                            onClick={copySource}
                        >
                            <FileCodeIcon />
                        </button>
                        <span className="export-message" role="status" aria-live="polite">
                            {message}
                        </span>
                    </div>
                </ExportCard>
            </div>
        </React.Fragment>
    );
};

export default ExportsContainer;
