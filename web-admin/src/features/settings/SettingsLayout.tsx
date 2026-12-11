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
import { canOpenSettings, SETTINGS_SECTIONS, type SettingsSlug, visibleSections } from './sections';

/**
 * Settings (15 Settings): the page title, the list of sections the account may open, and the open section. Every
 * account has at least Security, for its own password, two-step sign-in and sessions.
 */
export function SettingsLayout({ children }: { children: ReactNode }) {
  const t = useTranslations('settings');
  const access = useAccess();
  const pathname = usePathname();
  // Security is open to every account; without company policies the page is just their own account.
  const sections = visibleSections(access);

  const items = sections.map((section) => ({
    ...section,
    label: t(`sections.${section.slug}.nav`),
    active: pathname === section.href,
  }));

  return (
    <PageBody>
      <PageHeader
        title={t('title')}
        description={canOpenSettings(access) ? t('description') : t('descriptionOwn')}
      />
      <div className="flex flex-col gap-16 laptop:flex-row laptop:items-start laptop:gap-32">
        <TabLinks
          aria-label={t('sectionsLabel')}
          className="laptop:hidden"
          items={items.map(({ href, label, active }) => ({ href, label, active }))}
        />
        <nav
          aria-label={t('sectionsLabel')}
          className="sticky top-[calc(var(--spacing-top-bar)+var(--spacing-24))] hidden w-settings-nav shrink-0 laptop:block"
        >
          <ul className="flex flex-col gap-2">
            {items.map(({ slug, href, label, active, icon: Icon }) => (
              <li key={slug}>
                <Link
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex min-h-32 items-center gap-8 rounded-control px-12 py-6 transition-colors duration-150 outline-none',
                    'focus-visible:shadow-focus-ring',
                    active
                      ? 'bg-accent-subtle fga-body-strong text-text-primary'
                      : 'fga-body-default text-admin-text-secondary hover:bg-status-neutral-subtle hover:text-text-primary',
                  )}
                >
                  <Icon
                    aria-hidden
                    className={cn(
                      'size-16 shrink-0',
                      active ? 'text-text-primary' : 'text-admin-text-tertiary',
                    )}
                    strokeWidth={active ? 2 : 1.75}
                  />
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex max-w-readable min-w-0 flex-1 flex-col gap-16">{children}</div>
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
