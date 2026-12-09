<script lang="ts">
  import type { Snippet } from "svelte";
  import NarrativeEditorFrame from "./NarrativeEditorFrame.svelte";
  import NarrativeLevels from "./NarrativeLevels.svelte";
  import { Textarea } from "#lib/components/ui/index.ts";
  import { ClassNarrativeText, SUMMARY_KEY, SUMMARY_PARTS } from "#lib/constants/class-narrative.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
  import type { NarrativeSummary } from "#lib/validation/class-narrative.ts";

  // The homeroom summary of a monthly narrative: the general learning focus of the month, the highlights across the subjects and the parts about the whole
  // student, written by the homeroom teacher for each group of students.
  let { state, summary, nav, aside }: { state: ClassNarrativeState; summary: NarrativeSummary; nav?: Snippet; aside?: Snippet } = $props();

  const draft = $derived(state.draft(SUMMARY_KEY));
  const disabled = $derived(!summary.can_write || summary.done);
</script>

<NarrativeEditorFrame id="narrative-summary" title={ClassNarrativeText.SUMMARY_TITLE} {state} unitKey={SUMMARY_KEY} unit={summary} {nav} {aside}>
  <Textarea id="narrative-focus-general" label={ClassNarrativeText.FOCUS_GENERAL} {disabled} rows={6} maxlength={LIMITS.REPORT_FOCUS_GENERAL_MAX} value={draft.focus} oninput={(value) => state.setFocus(SUMMARY_KEY, value)} />
  <NarrativeLevels {state} subjectId={SUMMARY_KEY} parts={SUMMARY_PARTS} {disabled} />
</NarrativeEditorFrame>
