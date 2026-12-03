import { footerFits } from '../useFooterFit';

const chrome = { scrollTop: 4, columnGap: 16, inlineTop: 16, bottom: 16 };

describe('footerFits', () => {
  it('fits when content, buttons and Screen spacing add up to the scroll height or less', () => {
    expect(footerFits({ body: 568, content: 380, footer: 136 }, chrome)).toBe(true);
    expect(footerFits({ body: 568, content: 380 + 0.4, footer: 136 }, chrome)).toBe(true);
  });

  it('does not fit once anything more would push the buttons below the fold', () => {
    expect(footerFits({ body: 568, content: 381, footer: 136 }, chrome)).toBe(false);
  });
});
