import React from 'react';
import PropTypes from 'prop-types';
import 'codemirror/lib/codemirror.css';
import 'codemirror/theme/material.css';
import 'codemirror/mode/xml/xml';
import 'codemirror/mode/javascript/javascript';
import 'codemirror/mode/css/css';
import { Controlled as ControlledEditor } from 'react-codemirror2-react-17';
import CollapseIcon from '@mui/icons-material/CloseFullscreen';
import ExpandIcon from '@mui/icons-material/OpenInFull';
import { EditorContainer, EditCardDisplayName } from './styled';

const DiagramEditor = (props) => {
    const { language, value, displayName, onChange, onEditorReady, errorLine } = props;
    const [open, setOpen] = React.useState(true);
    const editorRef = React.useRef(null);

    // Mark the line Mermaid complained about.
    React.useEffect(() => {
        const editor = editorRef.current;
        if (!editor || !errorLine || errorLine > editor.lineCount()) return undefined;
        const handle = editor.addLineClass(errorLine - 1, 'background', 'cm-error-line');
        return () => editor.removeLineClass(handle, 'background', 'cm-error-line');
    }, [errorLine, value]);

    const handleChange = (_editor, _data, value) => {
        onChange(value);
    };

    return (
        <EditorContainer className={`editor-container ${open ? '' : 'collapsed'}`}>
            <EditCardDisplayName>
                {displayName}
                <button
                    type="button"
                    className="expand-collapse-btn"
                    onClick={() => setOpen((prevOpen) => !prevOpen)}
                >
                    {open ? <CollapseIcon fontSize="small" /> : <ExpandIcon fontSize="small" />}
                </button>
            </EditCardDisplayName>
            <ControlledEditor
                editorDidMount={(editor) => {
                    editorRef.current = editor;
                    onEditorReady?.(editor);
                }}
                onBeforeChange={handleChange}
                value={value}
                className="code-mirror-wrapper"
                options={{
                    lineWrapping: true,
                    lint: true,
                    mode: language,
                    theme: 'material',
                    lineNumbers: true,
                }}
            />
        </EditorContainer>
    );
};

DiagramEditor.propTypes = {
    language: PropTypes.string,
    value: PropTypes.string,
    displayName: PropTypes.string,
    onChange: PropTypes.func,
    onEditorReady: PropTypes.func,
    errorLine: PropTypes.number,
};

export default DiagramEditor;
