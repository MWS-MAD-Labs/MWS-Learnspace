<script lang="ts">
  import { ClassNarrativeText } from "#lib/constants/class-narrative.ts";
  import { classNarrativeRoute, type NarrativeView } from "#lib/constants/routes.ts";

  // Says that these words come from the narrative of the class, and where to change them: there, or for this student with a reason.
  let { classId, view }: { classId: string; view: NarrativeView } = $props();
</script>

<p class="muted">{ClassNarrativeText.FROM_NARRATIVE} <a href={classNarrativeRoute(classId, view)}>{ClassNarrativeText.EDIT_ONE}</a></p>

<style lang="scss">
  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
