import { getContext, setContext } from "svelte";
import type { ClassReportReviewState } from "./class-report-review.svelte.ts";

const KEY = Symbol("class-report-review");

// The layout of the monthly report loads the report of the month once; its pages read the same state.
export const provideReportReview = (state: ClassReportReviewState) => setContext(KEY, state);
export const useReportReview = () => getContext<ClassReportReviewState | undefined>(KEY);
