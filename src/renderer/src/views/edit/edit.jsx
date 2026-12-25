import React, { useCallback, useContext, useRef, useState } from 'react';
import DiagramEditor from './diagram-editor';
import DiagramPreview from './diagram-preview';
import { GridLayout } from '../../components/index';
import { GlobalContext } from '../../context/GlobalContext';
import SyntaxErrorPanel from '../../components/syntax-error-panel';
import ExportsContainer from '../../components/export-actions';
import { EditingCard, EditCardTitle, PreviewCard, PreviewCardTitle } from './styled';

const Edit = () => {
    const { code, type, config, document: doc, setCode } = useContext(GlobalContext);
    const [status, setStatus] = useState({ error: null, hasRender: false });
    const editorRef = useRef(null);
    const goToLine = useCallback((line, column) => {
        const editor = editorRef.current;
        if (!editor) return;
        editor.focus();
        editor.setCursor({ line: line - 1, ch: Math.max(0, (column ?? 1) - 1) });
    }, []);
    const formatCode = (text) => {
        var lines = text.split('\n');
        setCode(lines);
    };
    return (
        <React.Fragment>
            <GridLayout className="grid-container" colums="1fr 2fr" gap={6}>
                <EditingCard>
                    <EditCardTitle>
                        Edit Diagram — {doc.name}
                        {doc.dirty ? ' • unsaved' : ''}
                        <button
                            type="button"
                            className="btn button paste-definition"
                            title="Paste a diagram definition from the clipboard (Ctrl+Shift+V)"
                            onClick={() => window.api?.document?.pasteDefinition()}
                        >
                            Paste definition
                        </button>
                    </EditCardTitle>
                    <DiagramEditor
                        language="mermaid"
                        value={code.join('\n')}
                        type={type}
                        displayName={'display name'}
                        onChange={formatCode}
                        onEditorReady={(editor) => (editorRef.current = editor)}
                        errorLine={status.error?.kind === 'empty' ? undefined : status.error?.line}
                    />
                </EditingCard>
                <PreviewCard>
                    <PreviewCardTitle>Preview Diagram</PreviewCardTitle>
                    <ExportsContainer />
                    <SyntaxErrorPanel
                        error={status.error}
                        hasRender={status.hasRender}
                        onGoToLine={goToLine}
                    />
                    <DiagramPreview
                        code={code.join('\n')}
                        type={type}
                        config={config}
                        onStatus={setStatus}
                        displayName={type.toString()}
                    />
                </PreviewCard>
            </GridLayout>
        </React.Fragment>
    );
};

export default Edit;
