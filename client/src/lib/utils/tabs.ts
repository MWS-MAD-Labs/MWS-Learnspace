// The tab a page belongs to: the one whose address is the page's address or the start of it, and the longest such one, so
// a page inside a tab keeps that tab active and the first tab does not claim every page below it.
export function activeTabHref(tabs: readonly { href: string }[], current: string): string | undefined {
  const matches = tabs.filter((tab) => current === tab.href || current.startsWith(`${tab.href}/`));
  return matches.reduce<string | undefined>((best, tab) => (best === undefined || tab.href.length > best.length ? tab.href : best), undefined);
}

// The space between two tabs, in pixels: var(--space-5) in Tabs.svelte.
export const TAB_GAP_PX = 20;

// Which tabs stay in the row, by index, when the rest go into More. Tabs are never scrolled: the row keeps the first ones that
// fit with the More button after them, and the active tab always stays in the row. With room for all of them, More is not shown.
// Before the row is measured (no width yet) every tab shows.
export function fitTabs(widths: readonly number[], activeIndex: number, available: number, moreWidth: number, gap = TAB_GAP_PX): number[] {
  const all = widths.map((_, index) => index);
  const total = widths.reduce((sum, width) => sum + width, 0) + gap * Math.max(0, widths.length - 1);
  if (available <= 0 || total <= available) return all;

  const shown = activeIndex >= 0 ? [activeIndex] : [];
  let used = moreWidth + (activeIndex >= 0 ? widths[activeIndex]! + gap : 0);
  for (const index of all) {
    if (index === activeIndex) continue;
    if (used + widths[index]! + gap > available) break;
    shown.push(index);
    used += widths[index]! + gap;
  }
  return shown.sort((left, right) => left - right);
}
