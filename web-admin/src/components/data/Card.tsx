import { type ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface CardProps {
  /** FGA/Heading/Card title in a 48 px header row. Without a title or actions the card has no header. */
  title?: ReactNode;
  /** One quiet line under the title. */
  description?: ReactNode;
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

/**
 * A card: surface, 1 px border, radius 12, no shadow, and an optional header with a divider. Never put a card
 * inside a card; group rows inside one card with dividers instead. It clips its content to the rounded corners
 * without becoming a scroll container (overflow: clip), so a table's sticky header inside it sticks under the top
 * bar instead of covering the first row.
 */
export function Card({
  title,
  description,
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
        'flex min-w-0 flex-col overflow-clip rounded-card border border-admin-border-default bg-surface-default',
        className,
      )}
    >
      {title || actions ? (
        // The title keeps its natural width; actions that do not fit beside it move to a second line.
        <header className="flex min-h-48 flex-wrap items-center gap-x-12 gap-y-8 border-b border-admin-border-default px-16 py-8">
          {title ? (
            <div className="flex min-w-0 flex-auto flex-col">
              <h2 className="truncate fga-heading-card text-text-primary">{title}</h2>
              {description ? <p className="fga-caption text-admin-text-tertiary">{description}</p> : null}
            </div>
          ) : null}
          {actions ? <div className="ml-auto flex shrink-0 items-center gap-8">{actions}</div> : null}
        </header>
      ) : null}
      <div className={cn('min-w-0 flex-1', !flush && 'p-16', bodyClassName)}>{children}</div>
    </Tag>
  );
}
