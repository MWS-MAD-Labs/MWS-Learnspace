// The tab a page belongs to: the one whose address is the page's address or the start of it, and the longest such one, so
// a page inside a tab keeps that tab active and the first tab does not claim every page below it.
export function activeTabHref(tabs: readonly { href: string }[], current: string): string | undefined {
  const matches = tabs.filter((tab) => current === tab.href || current.startsWith(`${tab.href}/`));
  return matches.reduce<string | undefined>((best, tab) => (best === undefined || tab.href.length > best.length ? tab.href : best), undefined);
}
