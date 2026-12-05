import { Settings } from 'lucide-react';
import type { Access } from '@/lib/auth/access';
import { can } from '@/lib/auth/access';
import { primaryRole } from './account';
import { dayPart, isoWeek } from './greeting';
import { activeNavItem, NAV_GROUPS, visibleNavigation } from './navigation';
import { QUICK_ACTIONS, quickActionForKey, visibleQuickActions } from './quickActions';
import { filterSearchItems, normalizeQuery, type SearchItem } from './searchItems';
import { nextSidebarPreference } from './Sidebar';

function access(permissions: Access['permissions'], canUseDashboard = true): Access {
  return { userId: 'u', roles: [], permissions, canUseDashboard };
}

const supervisor = access([
  { code: 'attendance.read', scope: 'TEAM' },
  { code: 'corrections.approve', scope: 'TEAM' },
  { code: 'corrections.read', scope: 'TEAM' },
  { code: 'employees.read', scope: 'TEAM' },
  { code: 'leave.approve', scope: 'TEAM' },
  { code: 'leave.read', scope: 'TEAM' },
  { code: 'leave.request', scope: 'SELF' },
  { code: 'timesheets.read', scope: 'TEAM' },
]);

const keys = (a: Access) => visibleNavigation(a).map((g) => [g.key, g.items.map((i) => i.key)]);

describe('can', () => {
  it('treats ALL as wider than TEAM and SELF as narrower', () => {
    const a = access([
      { code: 'leave.read', scope: 'ALL' },
      { code: 'timesheets.read', scope: 'SELF' },
      { code: 'employees.manage' },
    ]);
    expect(can(a, 'leave.read', 'TEAM')).toBe(true);
    expect(can(a, 'timesheets.read', 'TEAM')).toBe(false);
    expect(can(a, 'timesheets.read')).toBe(true);
    expect(can(a, 'employees.manage')).toBe(true);
    expect(can(a, 'employees.manage', 'TEAM')).toBe(false);
    expect(can(a, 'audit.read')).toBe(false);
  });
});

describe('visibleNavigation', () => {
  it('shows a supervisor their team sections and drops empty groups', () => {
    expect(keys(supervisor)).toEqual([
      ['overview', ['dashboard', 'attendance']],
      ['workforce', ['employees', 'teams', 'workingHours', 'corrections', 'leave', 'leaveCalendar']],
      ['administration', ['reports']],
    ]);
  });

  it('shows an administrator every section', () => {
    const codes = [
      'attendance.read',
      'employees.read',
      'timesheets.read',
      'corrections.read',
      'leave.read',
      'projects.manage',
      'announcements.publish',
      'audit.read',
      'settings.manage',
      'teams.manage',
      'qualifications.read',
      'briefings.read',
      'sitereports.read',
    ];
    const admin = access(codes.map((code) => ({ code, scope: 'ALL' as const })));
    expect(visibleNavigation(admin).flatMap((g) => g.items)).toHaveLength(16);
  });

  it('shows qualifications and safety briefings for team reads or managing, never for self only', () => {
    const lead = access(
      [
        { code: 'qualifications.read', scope: 'TEAM' },
        { code: 'briefings.read', scope: 'TEAM' },
      ],
      false,
    );
    expect(keys(lead)).toEqual([['workforce', ['qualifications', 'safetyBriefings']]]);
    const office = access([{ code: 'qualifications.manage' }, { code: 'briefings.manage' }], false);
    expect(keys(office)).toEqual([['workforce', ['qualifications', 'safetyBriefings']]]);
    expect(keys(access([{ code: 'qualifications.read', scope: 'SELF' }], false))).toEqual([]);
  });

  it('shows site reports in operations to accounts that read them', () => {
    const writer = access([
      ...supervisor.permissions,
      { code: 'sitereports.read' },
      { code: 'sitereports.write' },
    ]);
    expect(keys(writer)).toContainEqual(['operations', ['siteReports']]);
    const onlyWrites = access([...supervisor.permissions, { code: 'sitereports.write' }]);
    expect(keys(onlyWrites).map(([group]) => group)).not.toContain('operations');
  });

  it('never shows self-only permissions as dashboard sections', () => {
    const employee = access(
      [
        { code: 'leave.read', scope: 'SELF' },
        { code: 'timesheets.read', scope: 'SELF' },
        { code: 'attendance.read', scope: 'SELF' },
      ],
      false,
    );
    expect(keys(employee)).toEqual([]);
  });
});

describe('activeNavItem', () => {
  const groups = visibleNavigation(supervisor);
  it.each([
    ['/', 'dashboard'],
    ['/leave', 'leave'],
    ['/leave/3f1c', 'leave'],
    ['/leave-calendar', 'leaveCalendar'],
    ['/employees/abc/hours', 'employees'],
  ])('maps %s to %s', (path, key) => {
    expect(activeNavItem(path, groups)?.item.key).toBe(key);
  });

  it('maps the compliance pages to their sections', () => {
    const all = visibleNavigation(
      access([
        { code: 'qualifications.manage' },
        { code: 'briefings.manage' },
        { code: 'employees.read', scope: 'ALL' },
      ]),
    );
    expect(activeNavItem('/qualifications/matrix', all)?.item.key).toBe('qualifications');
    expect(activeNavItem('/safety-briefings/3f1c/edit', all)?.item.key).toBe('safetyBriefings');
    expect(activeNavItem('/employees/abc/qualifications', all)?.item.key).toBe('employees');
  });

  it('maps a site report page to its section', () => {
    const withReports = visibleNavigation(access([...supervisor.permissions, { code: 'sitereports.read' }]));
    expect(activeNavItem('/site-reports/r-1', withReports)?.item.key).toBe('siteReports');
  });

  it('matches nothing outside the sections', () => {
    expect(activeNavItem('/leaves', groups)).toBeUndefined();
    expect(activeNavItem('/settings', groups)).toBeUndefined();
  });

  it('has unique routes', () => {
    const hrefs = NAV_GROUPS.flatMap((g) => g.items.map((i) => i.href));
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });
});

describe('nextSidebarPreference', () => {
  it('toggles what is shown and returns to auto when the choice equals the drawn default', () => {
    expect(nextSidebarPreference('auto', 'expanded')).toBe('collapsed');
    expect(nextSidebarPreference('collapsed', 'expanded')).toBe('auto');
    expect(nextSidebarPreference('auto', 'collapsed')).toBe('expanded');
    expect(nextSidebarPreference('expanded', 'collapsed')).toBe('auto');
    expect(nextSidebarPreference('expanded', 'expanded')).toBe('collapsed');
  });
});

describe('quick actions', () => {
  it('offers only what the account may do', () => {
    expect(visibleQuickActions(supervisor).map((a) => a.key)).toEqual(['exportTimesheets']);
  });

  it('finds an action by its key hint, ignoring case but not shortcuts with modifiers', () => {
    const event = { key: 'e', ctrlKey: false, metaKey: false, altKey: false };
    expect(quickActionForKey(QUICK_ACTIONS, event)?.key).toBe('addEmployee');
    expect(quickActionForKey(QUICK_ACTIONS, { ...event, key: 'X' })?.key).toBe('exportTimesheets');
    expect(quickActionForKey(QUICK_ACTIONS, { ...event, ctrlKey: true })).toBeUndefined();
    expect(quickActionForKey(QUICK_ACTIONS, { ...event, key: 'Enter' })).toBeUndefined();
  });

  it('has a distinct key per action', () => {
    const shortcuts = QUICK_ACTIONS.map((a) => a.shortcut);
    expect(new Set(shortcuts).size).toBe(shortcuts.length);
  });
});

describe('filterSearchItems', () => {
  const item = (label: string, hint: string): SearchItem => ({
    id: label,
    section: 'pages',
    label,
    hint,
    href: '/' as SearchItem['href'],
    icon: Settings,
  });
  const items = [
    item('Cilësimet', 'Administrimi'),
    item('Urlaubskalender', 'Belegschaft'),
    item('Teams', 'Belegschaft'),
  ];

  it('ignores accents and case and needs every word', () => {
    expect(normalizeQuery('  CILËSIMET ')).toBe('cilesimet');
    expect(filterSearchItems(items, 'cilesi').map((i) => i.label)).toEqual(['Cilësimet']);
    expect(filterSearchItems(items, 'beleg team').map((i) => i.label)).toEqual(['Teams']);
    expect(filterSearchItems(items, '')).toHaveLength(3);
    expect(filterSearchItems(items, 'zzz')).toEqual([]);
  });
});

describe('primaryRole', () => {
  it('picks the most privileged built-in role, else the first custom one', () => {
    expect(primaryRole(['EMPLOYEE', 'SUPERVISOR'])).toBe('SUPERVISOR');
    expect(primaryRole(['EMPLOYEE', 'SUPER_ADMIN', 'ADMIN'])).toBe('SUPER_ADMIN');
    expect(primaryRole(['SITE_LEAD'])).toBe('SITE_LEAD');
    expect(primaryRole([])).toBeUndefined();
  });
});

describe('greeting', () => {
  it('uses the wall clock of the user time zone', () => {
    const lateUtc = new Date('2026-11-27T17:30:00Z');
    expect(dayPart(lateUtc, 'Europe/Berlin')).toBe('evening');
    expect(dayPart(lateUtc, 'UTC')).toBe('afternoon');
    expect(dayPart(new Date('2026-11-27T06:30:00Z'), 'Europe/Berlin')).toBe('morning');
  });

  it('counts ISO weeks from the local calendar day', () => {
    expect(isoWeek(new Date('2026-11-27T09:00:00Z'), 'Europe/Berlin')).toBe(48);
    // 23:30 UTC on Sunday 29 Nov is already Monday 30 Nov in Berlin: the next week.
    expect(isoWeek(new Date('2026-11-29T23:30:00Z'), 'UTC')).toBe(48);
    expect(isoWeek(new Date('2026-11-29T23:30:00Z'), 'Europe/Berlin')).toBe(49);
    expect(isoWeek(new Date('2027-01-01T09:00:00Z'), 'Europe/Berlin')).toBe(53);
  });
});
