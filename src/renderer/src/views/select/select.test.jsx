import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route } from 'react-router-dom';
import { useContext } from 'react';
import Select from './select';
import { GlobalContext, GlobalContextProvider } from '../../context/GlobalContext';
import diagrams from '../../context/diagrams';

// Mermaid needs a real layout engine to draw; these tests are about the view, not the drawing.
vi.mock('../../services/mermaid', () => ({
    renderDiagram: vi.fn(() => new Promise(() => {})),
}));

const Probe = () => {
    const { type, code } = useContext(GlobalContext);
    return <output data-testid="state">{`${type}|${code[0]}`}</output>;
};

const setup = () =>
    render(
        <MemoryRouter initialEntries={['/select']}>
            <GlobalContextProvider>
                <Route path="/select" component={Select} />
                <Route path="/edit">
                    <p>editor page</p>
                </Route>
                <Probe />
            </GlobalContextProvider>
        </MemoryRouter>
    );

describe('Select view', () => {
    it('offers a tab for every sample diagram', () => {
        setup();
        for (const diagram of diagrams) {
            expect(screen.getByRole('tab', { name: diagram.name })).toBeInTheDocument();
        }
    });

    it('loads the chosen sample, with its type, and opens the editor', () => {
        setup();
        fireEvent.click(screen.getByRole('tab', { name: 'Pie Chart' }));
        fireEvent.click(screen.getByRole('button', { name: 'Use Selected' }));
        expect(screen.getByText('editor page')).toBeInTheDocument();
        expect(screen.getByTestId('state')).toHaveTextContent(/^pie_chart\|pie title/);
    });
});
