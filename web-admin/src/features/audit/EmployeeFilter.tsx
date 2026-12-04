'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Spinner } from '@/components/button/Spinner';
import { Avatar } from '@/components/data/Avatar';
import { FilterChip, FilterChipClear } from '@/components/form/FilterChip';
import { SearchInput } from '@/components/form/Input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/overlay/Popover';
import { useDebounced } from '@/features/search/api';
import { useErrorMessage } from '@/lib/api/messages';
import { useEmployeeSearch } from './api';

export interface PickedEmployee {
  id: string;
  name: string;
}

/** A filter chip that searches employees by name or employee ID, including those who have left. */
export function EmployeeFilter({
  label,
  value,
  onChange,
}: {
  label: string;
  value: PickedEmployee | undefined;
  onChange: (value: PickedEmployee | undefined) => void;
}) {
  const t = useTranslations('audit.filters');
  const errorMessage = useErrorMessage();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const search = useDebounced(text.trim(), 200);
  const query = useEmployeeSearch(search);

  return (
    <span className="inline-flex">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <FilterChip label={label} value={value?.name} />
        </PopoverTrigger>
        <PopoverContent label={label} className="flex w-menu flex-col gap-8 p-8">
          <SearchInput value={text} onValueChange={setText} placeholder={t('searchEmployee')} autoFocus />
          {search.length < 2 ? (
            <p className="px-4 fga-caption text-admin-text-tertiary">{t('typeToSearch')}</p>
          ) : query.isPending ? (
            <p
              role="status"
              className="flex items-center gap-8 px-4 fga-body-default text-admin-text-tertiary"
            >
              <Spinner />
              {t('searching')}
            </p>
          ) : query.isError ? (
            <p role="alert" className="px-4 fga-body-default text-status-danger-text">
              {t('searchFailed', { reason: errorMessage(query.error) })}
            </p>
          ) : query.data.items.length === 0 ? (
            <p className="px-4 fga-body-default text-admin-text-tertiary">{t('noMatches')}</p>
          ) : (
            <ul className="flex flex-col">
              {query.data.items.map((employee) => (
                <li key={employee.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onChange({ id: employee.id, name: employee.displayName });
                      setOpen(false);
                      setText('');
                    }}
                    className="flex w-full items-center gap-10 rounded-cell px-6 py-6 text-left outline-none hover:bg-surface-sunken focus-visible:shadow-focus-ring"
                  >
                    <Avatar name={employee.displayName} size="small" />
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate fga-body-default text-text-primary">
                        {employee.displayName}
                      </span>
                      <span className="truncate fga-caption text-admin-text-tertiary">
                        {employee.employeeNumber}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </PopoverContent>
      </Popover>
      {value ? <FilterChipClear label={label} onClear={() => onChange(undefined)} /> : null}
    </span>
  );
}
