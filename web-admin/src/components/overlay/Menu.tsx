'use client';

import { Check, ChevronRight } from 'lucide-react';
import { DropdownMenu as MenuPrimitive } from 'radix-ui';
import { type KeyboardEvent, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Kbd } from '../data/Kbd';

/*
 * Menus: a raised surface (radius 8, floating shadow) with 4 px padding, 32 px rows with a 16 px tertiary icon,
 * an optional key hint, and dividers between groups. Content renders in a portal, so it is never clipped by a
 * scrolling table.
 */

export const Menu = MenuPrimitive.Root;
export const MenuTrigger = MenuPrimitive.Trigger;
export const MenuGroup = MenuPrimitive.Group;
export const MenuRadioGroup = MenuPrimitive.RadioGroup;
export const MenuSub = MenuPrimitive.Sub;

export function MenuContent({
  children,
  align = 'end',
  side = 'bottom',
  className,
  label,
  onKeyDown,
}: {
  children: ReactNode;
  align?: 'start' | 'center' | 'end';
  side?: 'top' | 'right' | 'bottom' | 'left';
  className?: string;
  /** Accessible name of the menu when the trigger's name is not enough. */
  label?: string;
  /** For menus whose items have key hints that should work while the menu is open. */
  onKeyDown?: (event: KeyboardEvent<HTMLDivElement>) => void;
}) {
  return (
    <MenuPrimitive.Portal>
      <MenuPrimitive.Content
        align={align}
        side={side}
        sideOffset={4}
        collisionPadding={8}
        aria-label={label}
        onKeyDown={onKeyDown}
        className={cn(
          'z-50 min-w-menu rounded-menu border border-admin-border-default bg-surface-raised p-4 shadow-overlay outline-none motion-safe:animate-fade-in',
          className,
        )}
      >
        {children}
      </MenuPrimitive.Content>
    </MenuPrimitive.Portal>
  );
}

const itemClasses = cn(
  'flex h-control-default cursor-default items-center gap-8 rounded-control px-8 fga-body-default text-text-primary outline-none select-none',
  'data-[disabled]:pointer-events-none data-[disabled]:text-text-disabled data-[highlighted]:bg-status-neutral-subtle',
  '[&>svg]:size-16 [&>svg]:shrink-0 [&>svg]:text-admin-text-tertiary',
);

export interface MenuItemProps {
  children: ReactNode;
  icon?: ReactNode;
  /** Key hint shown on the right, e.g. "E". */
  shortcut?: string;
  onSelect?: (event: Event) => void;
  disabled?: boolean;
  danger?: boolean;
  /** Render the child (e.g. a Link) as the item. */
  asChild?: boolean;
  className?: string;
}

export function MenuItem({
  children,
  icon,
  shortcut,
  onSelect,
  disabled,
  danger,
  asChild,
  className,
}: MenuItemProps) {
  if (asChild) {
    return (
      <MenuPrimitive.Item
        asChild
        onSelect={onSelect}
        disabled={disabled}
        className={cn(itemClasses, className)}
      >
        {children}
      </MenuPrimitive.Item>
    );
  }
  return (
    <MenuPrimitive.Item
      onSelect={onSelect}
      disabled={disabled}
      className={cn(
        itemClasses,
        danger &&
          'text-status-danger-text data-[highlighted]:bg-status-danger-subtle [&>svg]:text-status-danger-text',
        className,
      )}
    >
      {icon}
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {shortcut ? <MenuShortcut>{shortcut}</MenuShortcut> : null}
    </MenuPrimitive.Item>
  );
}

export function MenuRadioItem({
  value,
  children,
  icon,
}: {
  value: string;
  children: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <MenuPrimitive.RadioItem value={value} className={itemClasses}>
      {icon}
      <span className="min-w-0 flex-1 truncate">{children}</span>
      <MenuPrimitive.ItemIndicator className="flex">
        <Check aria-hidden className="size-16 text-text-primary" strokeWidth={2} />
      </MenuPrimitive.ItemIndicator>
    </MenuPrimitive.RadioItem>
  );
}

export function MenuCheckboxItem({
  checked,
  onCheckedChange,
  children,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  children: ReactNode;
}) {
  return (
    <MenuPrimitive.CheckboxItem
      checked={checked}
      onCheckedChange={onCheckedChange}
      onSelect={(event) => event.preventDefault()}
      className={itemClasses}
    >
      <span
        aria-hidden
        className={cn(
          'flex size-16 shrink-0 items-center justify-center rounded-cell border',
          checked
            ? 'border-action-primary bg-action-primary text-action-on-primary'
            : 'border-admin-border-input bg-surface-default',
        )}
      >
        {checked ? <Check className="size-12" strokeWidth={2.5} /> : null}
      </span>
      <span className="min-w-0 flex-1 truncate">{children}</span>
    </MenuPrimitive.CheckboxItem>
  );
}

export function MenuLabel({ children }: { children: ReactNode }) {
  return (
    <MenuPrimitive.Label className="px-8 pt-8 pb-4 fga-overline text-admin-text-tertiary">
      {children}
    </MenuPrimitive.Label>
  );
}

export function MenuSeparator() {
  return <MenuPrimitive.Separator className="-mx-4 my-4 h-px bg-admin-border-default" />;
}

export function MenuShortcut({ children }: { children: ReactNode }) {
  return <Kbd className="ml-auto">{children}</Kbd>;
}

/** A row that opens a submenu, with the current value on the right ("Language   English ›"). */
export function MenuSubTrigger({
  children,
  icon,
  value,
}: {
  children: ReactNode;
  icon?: ReactNode;
  value?: ReactNode;
}) {
  return (
    <MenuPrimitive.SubTrigger className={cn(itemClasses, 'data-[state=open]:bg-status-neutral-subtle')}>
      {icon}
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {value ? <span className="fga-body-default text-admin-text-tertiary">{value}</span> : null}
      <ChevronRight aria-hidden className="size-16 text-admin-text-tertiary" strokeWidth={1.75} />
    </MenuPrimitive.SubTrigger>
  );
}

export function MenuSubContent({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <MenuPrimitive.Portal>
      <MenuPrimitive.SubContent
        sideOffset={6}
        collisionPadding={8}
        className={cn(
          'z-50 min-w-menu rounded-menu border border-admin-border-default bg-surface-raised p-4 shadow-overlay outline-none motion-safe:animate-fade-in',
          className,
        )}
      >
        {children}
      </MenuPrimitive.SubContent>
    </MenuPrimitive.Portal>
  );
}
