import { Breakpoint, KeyboardKey, StorageKey } from "#lib/constants/ui.ts";

// The navigation drawer on small screens and the sidebar folded to its icons on desktop.
class LayoutStore {
  menuOpen = $state(false);
  sidebarCollapsed = $state(false);
  // The fold is for desktop only; the drawer below it always shows the full menu.
  desktop = $state(true);
  #path: string | null = null;

  openMenu() {
    this.menuOpen = true;
  }

  closeMenu() {
    this.menuOpen = false;
  }

  toggleMenu() {
    this.menuOpen = !this.menuOpen;
  }

  // The fold is the person's choice, so it is remembered by the browser.
  restoreSidebar() {
    this.sidebarCollapsed = globalThis.localStorage?.getItem(StorageKey.SIDEBAR_COLLAPSED) === "true";
  }

  // Follows the width of the window. Returns the stop, for an $effect.
  watchViewport(): () => void {
    const query = globalThis.matchMedia?.(`(min-width: ${Breakpoint.DESKTOP}px)`);
    if (!query) return () => {};
    const update = () => (this.desktop = query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }

  get railShown() {
    return this.desktop && this.sidebarCollapsed;
  }

  toggleSidebar() {
    this.sidebarCollapsed = !this.sidebarCollapsed;
    globalThis.localStorage?.setItem(StorageKey.SIDEBAR_COLLAPSED, String(this.sidebarCollapsed));
  }

  onKeydown(event: KeyboardEvent) {
    if (this.menuOpen && event.key === KeyboardKey.ESCAPE) this.closeMenu();
  }

  // Closes the drawer after moving to another page.
  onNavigate(path: string) {
    if (this.#path !== null && this.#path !== path) this.closeMenu();
    this.#path = path;
  }
}

export const layout = new LayoutStore();
