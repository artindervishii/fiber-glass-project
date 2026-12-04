import { screen, within } from '@testing-library/react-native';
import { Megaphone, Siren } from 'lucide-react-native';
import type { ReactTestRendererJSON } from 'react-test-renderer';

import { ListGroup } from '../ListGroup';
import { NotificationRow, type NotificationRowProps } from '../Rows';
import { StatusChip } from '../StatusChip';
import { renderWithProviders } from './renderWithProviders';

const ROW: NotificationRowProps = {
  icon: Megaphone,
  title: 'Gas leak at Lot 4',
  body: 'Announcement · Stay away from the north trench',
  time: '09:30',
  unread: true,
  testID: 'row',
};

/** The column holding the title line and the body: what the chip is added to. */
function textColumn(): ReactTestRendererJSON {
  const find = (node: ReactTestRendererJSON): ReactTestRendererJSON | undefined => {
    const children = (node.children ?? []).filter((child) => typeof child !== 'string');
    const holdsBody = children.some((child) => child.type === 'Text' && child.children?.[0] === ROW.body);
    return holdsBody ? node : children.map(find).find(Boolean);
  };
  const column = find(screen.toJSON() as ReactTestRendererJSON);
  if (!column) throw new Error('no text column');
  return column;
}

describe('NotificationRow', () => {
  it('shows a chip under the body', async () => {
    await renderWithProviders(
      <ListGroup>
        <NotificationRow
          {...ROW}
          chip={<StatusChip label="Urgent" tone="danger" icon={Siren} testID="row-chip" />}
        />
      </ListGroup>,
    );

    const row = screen.getByTestId('row');
    expect(within(row).getByTestId('row-chip')).toBeTruthy();
    expect(
      within(row)
        .getAllByText(/.+/)
        .map((text) => text.props.children),
    ).toEqual([ROW.title, ROW.time, ROW.body, 'Urgent']);
    expect(textColumn().children).toHaveLength(3);
  });

  it('adds nothing without a chip', async () => {
    await renderWithProviders(
      <ListGroup>
        <NotificationRow {...ROW} />
      </ListGroup>,
    );

    expect(
      within(screen.getByTestId('row'))
        .getAllByText(/.+/)
        .map((text) => text.props.children),
    ).toEqual([ROW.title, ROW.time, ROW.body]);
    expect(textColumn().children).toHaveLength(2);
  });

  it('lets a long title break with a hyphen, not mid-word without one', async () => {
    await renderWithProviders(
      <ListGroup>
        <NotificationRow {...ROW} title="Synchronisierungsproblem" />
      </ListGroup>,
    );

    const title = screen.getByText('Synchronisierungsproblem');
    expect(title.props.android_hyphenationFrequency).toBe('normal');
    expect(title.props.numberOfLines).toBe(2);
  });
});
