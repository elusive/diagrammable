import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import Guide from './guide';

describe('Guide view', () => {
    afterEach(() => {
        delete window.api;
    });

    it('is local content, with no embedded remote page', () => {
        const { container } = render(<Guide />);
        expect(container.querySelector('iframe')).toBeNull();
        expect(screen.getByText('User Guide')).toBeInTheDocument();
    });

    it('opens the Mermaid docs through the preload API, not by navigating', () => {
        window.api = { openExternal: vi.fn() };
        render(<Guide />);
        fireEvent.click(screen.getByRole('button', { name: /Mermaid documentation/ }));
        expect(window.api.openExternal).toHaveBeenCalledWith('https://mermaid.js.org/intro/');
    });
});
