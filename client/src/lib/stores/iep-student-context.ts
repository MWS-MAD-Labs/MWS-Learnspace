import { getContext, setContext } from "svelte";
import type { IepDesignState } from "./iep-design.svelte.ts";

const KEY = Symbol("iep-student");

// The layout of /iep/students/[id] loads the student once; its tabs read the same state.
export const provideIepStudent = (state: IepDesignState) => setContext(KEY, state);
export const useIepStudent = () => getContext<IepDesignState>(KEY);
