import PropTypes from 'prop-types';
import Button from '@mui/material/Button';
import { formatLocation } from '../services/syntax-error';

/**
 * Sits above the preview. It never replaces the diagram: when an earlier render exists it
 * stays visible underneath and the panel says so.
 */
const SyntaxErrorPanel = ({ error, hasRender, onGoToLine }) => {
    if (!error) return null;
    const isEmpty = error.kind === 'empty';
    const location = formatLocation(error);
    return (
        <div
            className={`syntax-error ${isEmpty ? 'syntax-error-info' : ''}`}
            role={isEmpty ? 'status' : 'alert'}
        >
            <div className="syntax-error-title">
                {isEmpty ? 'Nothing to draw' : 'Syntax error'}
                {location && !isEmpty ? ` at ${location}` : ''}
            </div>
            <div className="syntax-error-message">{error.message}</div>
            {error.expected.length > 0 && (
                <div className="syntax-error-expected">Expected: {error.expected.join(', ')}</div>
            )}
            {error.hint && <div className="syntax-error-hint">{error.hint}</div>}
            <div className="syntax-error-actions">
                {error.line && (
                    <Button size="small" onClick={() => onGoToLine(error.line, error.column)}>
                        Go to line {error.line}
                    </Button>
                )}
                {hasRender && !isEmpty && (
                    <span className="syntax-error-note">Showing the last diagram that worked.</span>
                )}
            </div>
        </div>
    );
};

SyntaxErrorPanel.propTypes = {
    error: PropTypes.shape({
        kind: PropTypes.string,
        message: PropTypes.string,
        line: PropTypes.number,
        column: PropTypes.number,
        expected: PropTypes.arrayOf(PropTypes.string),
        hint: PropTypes.string,
    }),
    hasRender: PropTypes.bool,
    onGoToLine: PropTypes.func.isRequired,
};

export default SyntaxErrorPanel;
