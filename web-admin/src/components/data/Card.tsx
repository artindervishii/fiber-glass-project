import { type ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface CardProps {
  /** FGA/Heading/Card title in a 48 px header row. Without a title the card has no header. */
  title?: ReactNode;
  /** Meta or actions on the right of the header ("Live · updated 10:42", "Open attendance"). */
  actions?: ReactNode;
  children: ReactNode;
  /** Remove the body padding (tables that run edge to edge). */
  flush?: boolean;
  className?: string;
  bodyClassName?: string;
  as?: 'section' | 'div' | 'article';
  'aria-label'?: string;
}

/** The white card used on dashboards and record pages: radius 8, border, optional header with a divider. */
export function Card({
  title,
  actions,
  children,
  flush = false,
  className,
  bodyClassName,
  as: Tag = 'section',
  'aria-label': ariaLabel,
}: CardProps) {
  return (
    <Tag
      aria-label={ariaLabel}
      className={cn(
        'flex min-w-0 flex-col overflow-hidden rounded-card border border-admin-border-default bg-surface-default shadow-card',
        className,
      )}
    >
      {title || actions ? (
        <header className="flex min-h-48 items-center gap-12 border-b border-admin-border-default px-16 py-8">
          {title ? (
            <h2 className="min-w-0 flex-1 truncate fga-heading-card text-text-primary">{title}</h2>
          ) : null}
          {actions ? <div className="ml-auto flex shrink-0 items-center gap-8">{actions}</div> : null}
        </header>
      ) : null}
      <div className={cn('min-w-0 flex-1', !flush && 'p-16', bodyClassName)}>{children}</div>
    </Tag>
  );
}
