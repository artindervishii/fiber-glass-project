'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { type ReactNode } from 'react';
import { TabLinks } from '@/components/navigation/Tabs';
import { PageBody, PageHeader } from '@/components/navigation/PageHeader';
import { PageCrumbs } from '@/features/shell/PageMeta';
import { PermissionDenied } from '@/features/shell/PermissionDenied';
import { useAccess } from '@/lib/auth/AccessProvider';
import { cn } from '@/lib/cn';
import { SETTINGS_SECTIONS, type SettingsSlug, visibleSections } from './sections';

/** Settings (15 Settings): the page title, the list of sections the account may open, and the open section. */
export function SettingsLayout({ children }: { children: ReactNode }) {
  const t = useTranslations('settings');
  const tNav = useTranslations('shell.nav');
  const access = useAccess();
  const pathname = usePathname();
  const sections = visibleSections(access);

  if (sections.length === 0) {
    return (
      <PageBody>
        <PermissionDenied area={tNav('settings')} />
      </PageBody>
    );
  }

  const items = sections.map((section) => ({
    ...section,
    label: t(`sections.${section.slug}.nav`),
    active: pathname === section.href,
  }));

  return (
    <PageBody>
      <PageHeader title={t('title')} description={t('description')} />
      <div className="flex flex-col gap-20 desktop:flex-row desktop:items-start desktop:gap-24">
        <TabLinks
          aria-label={t('sectionsLabel')}
          className="desktop:hidden"
          items={items.map(({ href, label, active }) => ({ href, label, active }))}
        />
        <nav aria-label={t('sectionsLabel')} className="hidden w-settings-nav shrink-0 desktop:block">
          <ul className="flex flex-col gap-2">
            {items.map(({ slug, href, label, active, icon: Icon }) => (
              <li key={slug}>
                <Link
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex h-34 items-center gap-10 rounded-control border px-10 fga-body-default outline-none',
                    'focus-visible:shadow-focus-ring',
                    active
                      ? 'border-admin-border-default bg-surface-default font-semibold text-text-primary shadow-card'
                      : 'border-transparent text-admin-text-secondary hover:bg-surface-sunken hover:text-text-primary',
                  )}
                >
                  <Icon aria-hidden className="size-16 shrink-0" strokeWidth={1.75} />
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex min-w-0 flex-1 flex-col gap-16">{children}</div>
      </div>
    </PageBody>
  );
}

/**
 * Wraps one section: names it in the breadcrumbs and shows the permission state when the account's role does
 * not include it (the backend refuses its data either way).
 */
export function SettingsSectionGuard({ slug, children }: { slug: SettingsSlug; children: ReactNode }) {
  const t = useTranslations('settings');
  const access = useAccess();
  const section = SETTINGS_SECTIONS.find((s) => s.slug === slug);
  const title = t(`sections.${slug}.title`);
  return (
    <>
      <PageCrumbs crumbs={[{ label: title }]} title={title} />
      {section?.visible(access) ? children : <PermissionDenied area={title} headingLevel="h2" />}
    </>
  );
}
