<script lang="ts">
  import { ListPopover } from "#lib/components/ui/index.ts";
  import { IepText } from "#lib/constants/copy.ts";
  import type { IepDesign } from "#lib/validation/iep.ts";
  import { SPECIAL_NEED_LABEL } from "#lib/utils/iep.ts";

  // `titled` is off inside a section that already names it.
  let { student, hasSupportTeacher, titled = true }: { student: IepDesign["student"]; hasSupportTeacher: boolean; titled?: boolean } = $props();
  const needItems = $derived(student.special_need_types.map((type) => ({ label: SPECIAL_NEED_LABEL[type] })));
</script>

<section class="context" aria-labelledby={titled ? "learning-context-title" : undefined} aria-label={titled ? undefined : IepText.LEARNING_CONTEXT}>
  {#if titled}<h2 id="learning-context-title">{IepText.LEARNING_CONTEXT}</h2>{/if}
  {#if !hasSupportTeacher}<p class="notice">{IepText.ASSIGNMENT_REQUIRED}</p>{/if}
  <div class="field">
    <span class="label">{IepText.NEED_TYPES}</span>
    {#if needItems.length === 1}
      <span>{needItems[0]?.label}</span>
    {:else if needItems.length > 1}
      <ListPopover
        id="iep-needs-{student.id}"
        label="{needItems.length} {IepText.NEED_MANY}"
        dialogLabel="{IepText.NEED_TYPES_LIST}: {student.full_name}"
        groups={[{ items: needItems }]}
      />
    {:else}
      <span class="muted">{IepText.NOT_RECORDED}</span>
    {/if}
  </div>
  <div class="field">
    <span class="label">{IepText.SUPPORT_SUMMARY}</span>
    {#if student.learning_support_summary}
      <span class="text">{student.learning_support_summary}</span>
    {:else}
      <span class="muted">{IepText.NOT_RECORDED}</span>
    {/if}
  </div>
  <div class="field">
    <span class="label">{IepText.ACCOMMODATIONS}</span>
    {#if student.classroom_accommodations}
      <span class="text">{student.classroom_accommodations}</span>
    {:else}
      <span class="muted">{IepText.NOT_RECORDED}</span>
    {/if}
  </div>
</section>

<style lang="scss">
  .context {
    display: grid;
    gap: var(--space-3);
    font-size: var(--text-sm);
  }

  h2 {
    margin: 0;
    font-size: var(--text-base);
  }

  .field {
    display: grid;
    grid-template-columns: 12rem minmax(0, 1fr);
    align-items: start;
    gap: var(--space-3);

    @include mobile {
      grid-template-columns: minmax(0, 1fr);
      gap: var(--space-1);
    }
  }

  .label {
    color: var(--color-text-muted);
    font-weight: 600;
    line-height: 1.5;
  }

  .field > :not(.label) {
    color: var(--color-primary);
    line-height: 1.5;
  }

  .text {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .muted {
    color: var(--color-text-muted);
  }

  .notice {
    margin: 0;
    color: var(--color-text-muted);
  }
</style>
