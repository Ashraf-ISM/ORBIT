import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { MoneyText } from '@/components/shared/money-text';
import { PasswordInput } from '@/components/shared/password-input';
import { UsageMeter } from '@/components/shared/usage-meter';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';

describe('Core UI Components & Accessibility', () => {
  it('renders MoneyText with tabular formatting and no axe violations', async () => {
    const { container } = render(<MoneyText amount="45000.50" currency="INR" />);
    expect(screen.getByText(/45,000\.50/)).toBeInTheDocument();
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('toggles password visibility accessibly via aria-pressed', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <div>
        <label htmlFor="pw">Password</label>
        <PasswordInput id="pw" autoComplete="new-password" />
      </div>,
    );
    const input = screen.getByLabelText('Password') as HTMLInputElement;
    const toggle = screen.getByRole('button', { name: 'Show password' });

    expect(input.type).toBe('password');
    expect(toggle).toHaveAttribute('aria-pressed', 'false');

    await user.click(toggle);
    expect(input.type).toBe('text');
    expect(screen.getByRole('button', { name: 'Hide password' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('requires exact DELETE confirmation in destructive ConfirmDialog', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    render(
      <ConfirmDialog
        open
        onOpenChange={() => {}}
        title="Delete account?"
        description="This action cannot be undone."
        confirmLabel="Delete now"
        destructive
        confirmTextRequired="DELETE"
        onConfirm={onConfirm}
      />,
    );

    const confirmBtn = screen.getByRole('button', { name: 'Delete now' });
    expect(confirmBtn).toBeDisabled();

    const input = screen.getByPlaceholderText('DELETE');
    await user.type(input, 'DELETE');
    expect(confirmBtn).toBeEnabled();

    await user.click(confirmBtn);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('renders UsageMeter with accessible progressbar', async () => {
    const { container } = render(<UsageMeter label="AI Messages" used={12} limit={30} />);
    expect(screen.getByText('12 / 30')).toBeInTheDocument();
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });
});
