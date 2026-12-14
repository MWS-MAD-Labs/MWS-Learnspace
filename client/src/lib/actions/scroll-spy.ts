import type { GuardianReadingSection } from "#lib/constants/guardian.ts";
import { activeSection } from "#lib/utils/guardian-monthly.ts";

// How far under the top of the window a part counts as being read.
const READING_LINE = 120;

// Follows the part of the page being read as the window scrolls, and says it with `onchange`. Returns the way to stop.
export function followSections(ids: readonly GuardianReadingSection[], onchange: (id: GuardianReadingSection | null) => void): () => void {
  const update = () => {
    const tops = ids.flatMap((id) => {
      const element = document.getElementById(id);
      return element ? [{ id, top: element.getBoundingClientRect().top }] : [];
    });
    const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
    onchange(activeSection(tops, READING_LINE, atEnd && window.scrollY > 0));
  };
  let frame = 0;
  const onScroll = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(update);
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);
  return () => {
    cancelAnimationFrame(frame);
    window.removeEventListener("scroll", onScroll);
    window.removeEventListener("resize", onScroll);
  };
}
