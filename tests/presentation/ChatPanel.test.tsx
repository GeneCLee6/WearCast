import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ChatPanel } from '../../src/presentation/components/ChatPanel';
import { useChatStore } from '../../src/application/stores/useChatStore';
import { strings } from '../../src/presentation/strings';

/**
 * The assistant's two shapes (DESIGN.md 3.5): docked and always visible on wide screens, a launcher
 * plus full-screen modal sheet on phones. jsdom has no media queries, so matchMedia is stubbed to
 * pick the viewport.
 */
function stubWideScreen(matches: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockImplementation((query: string) => ({
      matches,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
      onchange: null,
    })),
  );
}

describe('ChatPanel', () => {
  beforeEach(() => {
    useChatStore.setState({ messages: [], status: 'idle', error: null, isOpen: false });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('is docked on wide screens: input visible with no launcher, no close button and no dialog', () => {
    stubWideScreen(true);
    render(<ChatPanel activeCityId={null} />);

    expect(screen.getByRole('textbox', { name: strings.chat.placeholder })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings.chat.open })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings.chat.close })).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows a configuration error inside the docked panel', () => {
    stubWideScreen(true);
    useChatStore.setState({ status: 'error', error: 'The assistant is not configured.' });
    render(<ChatPanel activeCityId={null} />);

    expect(screen.getByRole('alert')).toHaveTextContent('The assistant is not configured.');
    expect(screen.getByRole('textbox', { name: strings.chat.placeholder })).toBeInTheDocument();
  });

  it('on phones opens a modal sheet with the input focused, and Escape returns focus to the launcher', async () => {
    stubWideScreen(false);
    const user = userEvent.setup();
    render(<ChatPanel activeCityId={null} />);

    await user.click(screen.getByRole('button', { name: strings.chat.open }));

    const dialog = screen.getByRole('dialog', { name: strings.chat.title });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByRole('textbox', { name: strings.chat.placeholder })).toHaveFocus();

    await user.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings.chat.open })).toHaveFocus();
  });

  it('the close button closes the phone sheet', async () => {
    stubWideScreen(false);
    const user = userEvent.setup();
    render(<ChatPanel activeCityId={null} />);

    await user.click(screen.getByRole('button', { name: strings.chat.open }));
    await user.click(screen.getByRole('button', { name: strings.chat.close }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings.chat.open })).toHaveFocus();
  });

  it('keeps Tab inside the phone sheet', async () => {
    stubWideScreen(false);
    const user = userEvent.setup();
    render(<ChatPanel activeCityId={null} />);

    await user.click(screen.getByRole('button', { name: strings.chat.open }));
    // The send button is disabled while the draft is empty, so the input is the last focusable
    await user.tab();
    expect(screen.getByRole('button', { name: strings.chat.close })).toHaveFocus();
    await user.tab({ shift: true });
    expect(screen.getByRole('textbox', { name: strings.chat.placeholder })).toHaveFocus();
  });
});
