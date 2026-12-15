<script lang="ts">
  import type { Snippet } from "svelte";
  import NarrativeObjectiveSheet from "./NarrativeObjectiveSheet.svelte";
  import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
  import type { NarrativeSubject } from "#lib/validation/class-narrative.ts";

  // One subject of a monthly narrative: the grid of its objectives, with the level of each student. A Mid Semester or Semester subject is
  // NarrativeSubjectSheet.
  let { state, subject, nav }: { state: ClassNarrativeState; subject: NarrativeSubject; nav?: Snippet } = $props();
</script>

<NarrativeObjectiveSheet {state} {subject} {nav} />
