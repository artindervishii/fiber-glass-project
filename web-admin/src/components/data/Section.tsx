import { type ReactNode, useId } from 'react';
import { cn } from '@/lib/cn';

export interface SectionProps {
  /** FGA/Heading/Section title. */
  title: ReactNode;
  /** One quiet line under the title. */
  description?: ReactNode;
  /** Buttons or links on the right of the title. */
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  id?: string;
}

/**
 * A titled group on a page, without a frame: put Cards, a table or a form inside. Sections stack 32 px apart
 * (`gap-section-gap` on the parent); the title sits 12 px above the content.
 */
export function Section({ title, description, actions, children, className, id }: SectionProps) {
  const headingId = useId();
  return (
    <section id={id} aria-labelledby={headingId} className={cn('flex min-w-0 flex-col gap-12', className)}>
      <header className="flex flex-wrap items-end justify-between gap-x-16 gap-y-8">
        <div className="flex min-w-0 flex-col gap-2">
          <h2 id={headingId} className="fga-heading-section text-text-primary">
            {title}
          </h2>
          {description ? <p className="fga-body-default text-admin-text-tertiary">{description}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-8">{actions}</div> : null}
      </header>
      {children}
    </section>
  );
}
