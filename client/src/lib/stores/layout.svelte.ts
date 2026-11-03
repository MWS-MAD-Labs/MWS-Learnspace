import type { NavSectionId } from "#lib/constants/navigation.ts";
import { KeyboardKey } from "#lib/constants/ui.ts";

// The navigation drawer on small screens and the collapsed sidebar sections.
class LayoutStore {
  menuOpen = $state(false);
  collapsed = $state<NavSectionId[]>([]);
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

  isCollapsed(id: NavSectionId) {
    return this.collapsed.includes(id);
  }

  toggleSection(id: NavSectionId) {
    this.collapsed = this.isCollapsed(id) ? this.collapsed.filter((item) => item !== id) : [...this.collapsed, id];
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
