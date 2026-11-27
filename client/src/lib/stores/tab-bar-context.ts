import { getContext, setContext } from "svelte";
import type { TabBarState } from "./tab-bar.svelte.ts";

const KEY = Symbol("tab-bar");

// The layout that has the row of tabs gives its bar to the pages below it.
export const provideTabBar = (bar: TabBarState) => setContext(KEY, bar);
export const useTabBar = () => getContext<TabBarState | undefined>(KEY);
