'use client';

import { ChevronDown, Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Fragment, useState } from 'react';
import { Button } from '@/components/button/Button';
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuLabel,
  MenuSeparator,
  MenuShortcut,
  MenuTrigger,
} from '@/components/overlay/Menu';
import { useAccess } from '@/lib/auth/AccessProvider';
import { quickActionForKey, visibleQuickActions } from './quickActions';

/**
 * "New ▾" in the top bar (outline, so the page keeps its one primary action): Create and Export actions, each with
 * a key that works while the menu is open.
 */
export function QuickActionsMenu() {
  const t = useTranslations('shell');
  const access = useAccess();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const actions = visibleQuickActions(access);
  if (actions.length === 0) return null;
  const groups = (['create', 'export'] as const)
    .map((group) => ({ group, items: actions.filter((action) => action.group === group) }))
    .filter((group) => group.items.length > 0);

  return (
    <Menu open={open} onOpenChange={setOpen}>
      <MenuTrigger asChild>
        <Button icon={<Plus />} trailingIcon={<ChevronDown />}>
          {t('quickActions.label')}
        </Button>
      </MenuTrigger>
      <MenuContent
        align="center"
        className="w-quick-actions max-w-(--radix-dropdown-menu-content-available-width)"
        onKeyDown={(event) => {
          const action = quickActionForKey(actions, event);
          if (!action) return;
          event.preventDefault();
          setOpen(false);
          router.push(action.href);
        }}
      >
        {groups.map(({ group, items }, index) => (
          <Fragment key={group}>
            {index > 0 ? <MenuSeparator /> : null}
            <MenuLabel>{t(`quickActions.${group}`)}</MenuLabel>
            {items.map((action) => {
              const Icon = action.icon;
              return (
                <MenuItem key={action.key} asChild>
                  <Link href={action.href}>
                    <Icon aria-hidden strokeWidth={1.75} />
                    <span className="min-w-0 flex-1 truncate">{t(`quickActions.${action.key}`)}</span>
                    <MenuShortcut>{action.shortcut}</MenuShortcut>
                  </Link>
                </MenuItem>
              );
            })}
          </Fragment>
        ))}
      </MenuContent>
    </Menu>
  );
}
