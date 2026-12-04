import { expect, test } from '@playwright/test';
import { signIn } from './session';

/**
 * A table wider than its frame scrolls inside the frame, and nothing in it may widen the page. Absolutely placed
 * parts of cells (screen-reader text such as "No value" or "Row actions") once escaped the scroll area and gave
 * the whole page a sideways scrollbar. jsdom has no layout, so this is measured in the browser.
 */
test('the audit log table never scrolls the page sideways', async ({ page }) => {
  await signIn(page);
  for (const width of [390, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/audit-log');
    await expect(page.getByRole('table').getByRole('row').nth(1)).toBeVisible();
    const layout = await page.evaluate(() => {
      const table = document.querySelector('table');
      const area = table?.parentElement;
      if (!table || !area) throw new Error('No table on the page');
      return {
        pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        cutOff: table.getBoundingClientRect().right - area.getBoundingClientRect().right,
        areaScrolls: getComputedStyle(area).overflowX === 'auto' && area.scrollWidth > area.clientWidth,
      };
    });
    expect(layout.pageOverflow, `page overflow at ${width} px`).toBe(0);
    // Columns past the frame's edge must be reachable by scrolling the table, not clipped away.
    if (layout.cutOff > 1) expect(layout.areaScrolls, `table scrolls at ${width} px`).toBe(true);
  }
});
