import { cn } from './cn';

describe('cn', () => {
  it('keeps the last colour of a kind, design tokens and keywords alike', () => {
    expect(cn('border-transparent', 'border-brand-fiber-cyan')).toBe('border-brand-fiber-cyan');
    expect(cn('bg-surface-default', 'bg-transparent')).toBe('bg-transparent');
    expect(cn('text-text-primary', 'text-current')).toBe('text-current');
  });

  it('keeps a width and a colour of the same border', () => {
    expect(cn('border-b-2', 'border-brand-fiber-cyan')).toBe('border-b-2 border-brand-fiber-cyan');
  });
});
