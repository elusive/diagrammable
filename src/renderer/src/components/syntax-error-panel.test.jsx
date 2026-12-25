import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SyntaxErrorPanel from './syntax-error-panel';

const error = {
    kind: 'syntax',
    message: 'Expected a node id, got the end of the text.',
    line: 2,
    column: 10,
    expected: ['a node id'],
    hint: null,
};

describe('SyntaxErrorPanel', () => {
    it('renders nothing without an error', () => {
        const { container } = render(<SyntaxErrorPanel error={null} onGoToLine={vi.fn()} />);
        expect(container).toBeEmptyDOMElement();
    });

    it('shows where, what and what was expected, and jumps to the line', async () => {
        const onGoToLine = vi.fn();
        render(<SyntaxErrorPanel error={error} hasRender onGoToLine={onGoToLine} />);
        expect(screen.getByRole('alert')).toHaveTextContent('Syntax error at line 2, column 10');
        expect(screen.getByText(/Expected a node id/)).toBeInTheDocument();
        expect(screen.getByText('Expected: a node id')).toBeInTheDocument();
        expect(screen.getByText('Showing the last diagram that worked.')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Go to line 2' }));
        expect(onGoToLine).toHaveBeenCalledWith(2, 10);
    });

    it('does not claim a last diagram when none was drawn', () => {
        render(<SyntaxErrorPanel error={error} hasRender={false} onGoToLine={vi.fn()} />);
        expect(screen.queryByText(/last diagram/)).toBeNull();
    });

    it('treats empty text as a status, not an alert', () => {
        render(
            <SyntaxErrorPanel
                error={{ ...error, kind: 'empty', line: null, column: null, expected: [] }}
                hasRender
                onGoToLine={vi.fn()}
            />
        );
        expect(screen.getByRole('status')).toHaveTextContent('Nothing to draw');
        expect(screen.queryByRole('button')).toBeNull();
    });
});
