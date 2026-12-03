import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { renderWithProviders } from '@/test/render';
import { Breadcrumbs, visibleCrumbs } from '../navigation/Breadcrumbs';
import { PageHeader } from '../navigation/PageHeader';
import { Tabs } from '../navigation/Tabs';
import { ConfirmDialog } from './Dialog';
import { Drawer } from './Drawer';
import { Menu, MenuContent, MenuItem, MenuTrigger } from './Menu';

describe('ConfirmDialog', () => {
  function Harness({ pending = false, onConfirm = () => {} }: { pending?: boolean; onConfirm?: () => void }) {
    const [open, setOpen] = useState(true);
    return (
      <>
        <p>{open ? 'open' : 'closed'}</p>
        <ConfirmDialog
          open={open}
          onOpenChange={setOpen}
          title="Deactivate Arben Krasniqi?"
          subtitle="FG-2041 · Crew 4"
          confirmLabel="Deactivate employee"
          confirmVariant="danger"
          onConfirm={onConfirm}
          pending={pending}
        >
          He can no longer sign in to the mobile app.
        </ConfirmDialog>
      </>
    );
  }

  it('confirms and cancels', async () => {
    const onConfirm = vi.fn();
    renderWithProviders(<Harness onConfirm={onConfirm} />);
    const dialog = screen.getByRole('dialog', { name: 'Deactivate Arben Krasniqi?' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Deactivate employee' }));
    expect(onConfirm).toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.getByText('closed')).toBeInTheDocument();
  });

  it('stays open on Escape while the action runs', async () => {
    renderWithProviders(<Harness pending />);
    await userEvent.keyboard('{Escape}');
    expect(screen.getByText('open')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Deactivate employee' })).toHaveAttribute('aria-busy', 'true');
  });
});

describe('Drawer', () => {
  it('is a labelled dialog that closes', async () => {
    const onOpenChange = vi.fn();
    renderWithProviders(
      <Drawer
        open
        onOpenChange={onOpenChange}
        title="Working session"
        footer={<button type="button">Open full entry</button>}
      >
        Session details
      </Drawer>,
    );
    const drawer = screen.getByRole('dialog', { name: 'Working session' });
    await userEvent.click(within(drawer).getByRole('button', { name: 'Close' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});

describe('Menu', () => {
  it('runs the chosen item', async () => {
    const onSelect = vi.fn();
    renderWithProviders(
      <Menu>
        <MenuTrigger asChild>
          <button type="button">Row actions</button>
        </MenuTrigger>
        <MenuContent>
          <MenuItem shortcut="E">Edit</MenuItem>
          <MenuItem onSelect={onSelect}>Reset password</MenuItem>
        </MenuContent>
      </Menu>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Row actions' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Reset password' }));
    expect(onSelect).toHaveBeenCalled();
  });
});

describe('Tabs', () => {
  it('switches tabs and shows counts', async () => {
    const onValueChange = vi.fn();
    renderWithProviders(
      <Tabs
        aria-label="Employee status"
        value="active"
        onValueChange={onValueChange}
        items={[
          { value: 'all', label: 'All', count: 55 },
          { value: 'active', label: 'Active', count: 48 },
        ]}
      />,
    );
    expect(screen.getByRole('tab', { name: 'Active 48' })).toHaveAttribute('aria-selected', 'true');
    await userEvent.click(screen.getByRole('tab', { name: 'All 55' }));
    expect(onValueChange).toHaveBeenCalledWith('all');
  });
});

describe('Breadcrumbs', () => {
  it('keeps at most three levels', () => {
    const crumbs = [{ label: 'A' }, { label: 'B' }, { label: 'C' }, { label: 'D' }];
    expect(visibleCrumbs(crumbs).map((c) => c.label)).toEqual(['A', 'C', 'D']);
  });

  it('marks the current page', () => {
    renderWithProviders(
      <Breadcrumbs
        crumbs={[
          { label: 'Workforce' },
          { label: 'Employees', href: '/employees' },
          { label: 'Arben Krasniqi' },
        ]}
      />,
    );
    expect(screen.getByRole('link', { name: 'Employees' })).toHaveAttribute('href', '/employees');
    expect(screen.getByText('Arben Krasniqi')).toHaveAttribute('aria-current', 'page');
  });
});

describe('PageHeader', () => {
  it('renders the page title as the heading', () => {
    renderWithProviders(<PageHeader title="Employees" description="48 active · 2 invited · 5 inactive" />);
    expect(screen.getByRole('heading', { level: 1, name: 'Employees' })).toBeInTheDocument();
  });
});
