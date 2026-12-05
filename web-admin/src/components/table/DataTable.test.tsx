import type { RowSelectionState } from '@tanstack/react-table';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { ApiError } from '@/lib/api/errors';
import type { SortState } from '@/lib/api/pagination';
import { renderWithProviders } from '@/test/render';
import { EmptyState } from '../feedback/States';
import { MenuItem } from '../overlay/Menu';
import { DataTable, dataTableColumns } from './DataTable';

interface Person {
  id: string;
  name: string;
  team: string;
  hours: string;
}

const people: Person[] = [
  { id: 'a', name: 'Arben Krasniqi', team: 'Crew 4', hours: '37:30' },
  { id: 'b', name: 'Besnik Hoxha', team: 'Crew 4', hours: '35:40' },
];
const noRows: Person[] = [];

const helper = dataTableColumns<Person>();
const columns = helper.columns([
  helper.accessor('name', { header: 'Employee' }),
  helper.accessor('team', { header: 'Team', enableSorting: false }),
  helper.accessor('hours', { header: 'Week 48', meta: { align: 'right' } }),
]);

const page = { page: 0, size: 2, totalItems: 5, totalPages: 3 };

describe('DataTable', () => {
  it('renders rows and right-aligns numbers', () => {
    renderWithProviders(
      <DataTable
        label="Employees"
        columns={columns}
        data={people}
        getRowId={(p) => p.id}
        status="success"
        empty={null}
      />,
    );
    const table = screen.getByRole('table', { name: 'Employees' });
    expect(within(table).getAllByRole('row')).toHaveLength(3);
    expect(screen.getByRole('cell', { name: '37:30' })).toHaveClass('text-right');
  });

  it('sorts on the server through onSortChange', async () => {
    const onSortChange = vi.fn();
    function Harness() {
      const [sort, setSort] = useState<SortState | undefined>(undefined);
      return (
        <DataTable
          label="Employees"
          columns={columns}
          data={people}
          getRowId={(p) => p.id}
          status="success"
          empty={null}
          sort={sort}
          onSortChange={(next) => {
            onSortChange(next);
            setSort(next);
          }}
        />
      );
    }
    renderWithProviders(<Harness />);
    expect(screen.queryByRole('button', { name: 'Team' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Employee' }));
    expect(onSortChange).toHaveBeenLastCalledWith({ field: 'name', direction: 'asc' });
    expect(screen.getByRole('columnheader', { name: 'Employee' })).toHaveAttribute('aria-sort', 'ascending');
    await userEvent.click(screen.getByRole('button', { name: 'Employee' }));
    expect(onSortChange).toHaveBeenLastCalledWith({ field: 'name', direction: 'desc' });
  });

  it('selects rows on the page', async () => {
    let selection: RowSelectionState = {};
    function Harness() {
      const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
      selection = rowSelection;
      return (
        <DataTable
          label="Employees"
          columns={columns}
          data={people}
          getRowId={(p) => p.id}
          status="success"
          empty={null}
          rowSelection={rowSelection}
          onRowSelectionChange={setRowSelection}
        />
      );
    }
    renderWithProviders(<Harness />);
    await userEvent.click(screen.getAllByRole('checkbox', { name: 'Select row' })[1]!);
    expect(selection).toEqual({ b: true });
    expect(screen.getByRole('checkbox', { name: 'Select all rows on this page' })).toHaveAttribute(
      'aria-checked',
      'mixed',
    );
    await userEvent.click(screen.getByRole('checkbox', { name: 'Select all rows on this page' }));
    expect(selection).toEqual({ a: true, b: true });
  });

  it('opens a record by click or keyboard, but not from the row menu', async () => {
    const onRowClick = vi.fn();
    const onReset = vi.fn();
    renderWithProviders(
      <DataTable
        label="Employees"
        columns={columns}
        data={people}
        getRowId={(p) => p.id}
        status="success"
        empty={null}
        onRowClick={onRowClick}
        rowActions={() => <MenuItem onSelect={onReset}>Reset password</MenuItem>}
      />,
    );
    await userEvent.click(screen.getByRole('cell', { name: 'Arben Krasniqi' }));
    expect(onRowClick).toHaveBeenCalledWith(people[0]);
    const secondRow = screen.getByRole('cell', { name: 'Besnik Hoxha' }).closest('tr')!;
    secondRow.focus();
    await userEvent.keyboard('{Enter}');
    expect(onRowClick).toHaveBeenLastCalledWith(people[1]);
    onRowClick.mockClear();
    await userEvent.click(screen.getAllByRole('button', { name: 'Row actions' })[0]!);
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Reset password' }));
    expect(onReset).toHaveBeenCalled();
    expect(onRowClick).not.toHaveBeenCalled();
  });

  it('pages through the server results', async () => {
    const onPageChange = vi.fn();
    renderWithProviders(
      <DataTable
        label="Employees"
        columns={columns}
        data={people}
        getRowId={(p) => p.id}
        status="success"
        empty={null}
        page={page}
        onPageChange={onPageChange}
        itemsLabel={() => 'employees'}
      />,
    );
    expect(screen.getByText('1–2 of 5 employees')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Page 1 of 3' })).toHaveAttribute('aria-current', 'page');
    await userEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(onPageChange).toHaveBeenCalledWith(1);
    await userEvent.click(screen.getByRole('button', { name: 'Page 3 of 3' }));
    expect(onPageChange).toHaveBeenCalledWith(2);
  });

  it('keeps the frame for loading, empty and error', async () => {
    const onRetry = vi.fn();
    const { rerender } = renderWithProviders(
      <DataTable
        label="Employees"
        columns={columns}
        data={noRows}
        getRowId={(p) => p.id}
        status="pending"
        empty={null}
      />,
    );
    expect(screen.getByRole('table')).toHaveAttribute('aria-busy', 'true');
    expect(screen.getAllByRole('row')).toHaveLength(6);

    rerender(
      <DataTable
        label="Employees"
        columns={columns}
        data={noRows}
        getRowId={(p) => p.id}
        status="success"
        empty={<EmptyState title="No employees match the filters" />}
      />,
    );
    expect(screen.getByText('No employees match the filters')).toBeInTheDocument();

    rerender(
      <DataTable
        label="Employees"
        columns={columns}
        data={noRows}
        getRowId={(p) => p.id}
        status="error"
        error={new ApiError({ kind: 'timeout' })}
        onRetry={onRetry}
        empty={null}
      />,
    );
    expect(screen.getByText('The list could not be loaded')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalled();
  });

  it('gives loading cells the column classes, so a column hidden on phones stays hidden while loading', () => {
    const responsive = helper.columns([
      helper.accessor('name', { header: 'Employee' }),
      helper.accessor('team', { header: 'Team', meta: { className: 'hidden tablet:table-cell' } }),
      helper.accessor('hours', { header: 'Week 48', meta: { align: 'right' } }),
    ]);
    renderWithProviders(
      <DataTable
        label="Employees"
        columns={responsive}
        data={noRows}
        getRowId={(p) => p.id}
        status="pending"
        empty={null}
      />,
    );
    expect(screen.getByRole('columnheader', { name: 'Team' })).toHaveClass('hidden', 'tablet:table-cell');
    const [, ...loading] = screen.getAllByRole('row');
    expect(loading).toHaveLength(5);
    for (const row of loading) {
      const [name, team, hours] = within(row).getAllByRole('cell');
      expect(team).toHaveClass('hidden', 'tablet:table-cell');
      expect(name).not.toHaveClass('hidden');
      expect(hours).not.toHaveClass('hidden');
    }
  });

  it('says what is loading beside the filters, also while another page loads', () => {
    const table = (status: 'pending' | 'success', fetching = false) => (
      <DataTable
        label="Employees"
        columns={columns}
        data={status === 'pending' ? noRows : people}
        getRowId={(p) => p.id}
        status={status}
        empty={null}
        toolbar={<input aria-label="Search" />}
        loadingLabel="Loading employees…"
        fetching={fetching}
      />
    );
    const { rerender } = renderWithProviders(table('pending'));
    expect(screen.getByRole('status')).toHaveTextContent('Loading employees…');

    rerender(table('success'));
    expect(screen.getByRole('status')).toBeEmptyDOMElement();

    rerender(table('success', true));
    expect(screen.getByRole('status')).toHaveTextContent('Loading employees…');
    expect(screen.getByRole('cell', { name: 'Arben Krasniqi' })).toBeInTheDocument();
  });
});
