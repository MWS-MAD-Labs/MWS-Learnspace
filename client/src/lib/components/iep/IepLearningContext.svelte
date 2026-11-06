<script lang="ts">
  import { ListPopover, LongText } from "#lib/components/ui/index.ts";
  import { IepText } from "#lib/constants/copy.ts";
  import type { IepDesign } from "#lib/validation/iep.ts";
  import { SPECIAL_NEED_LABEL } from "#lib/utils/iep.ts";

  let { student, hasSupportTeacher }: { student: IepDesign["student"]; hasSupportTeacher: boolean } = $props();
  const needItems = $derived(student.special_need_types.map((type) => ({ label: SPECIAL_NEED_LABEL[type] })));
</script>

<section class="context" aria-labelledby="learning-context-title">
  <h2 id="learning-context-title">{IepText.LEARNING_CONTEXT}</h2>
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
  <div class="field block">
    <span class="label">{IepText.SUPPORT_SUMMARY}</span>
    {#if student.learning_support_summary}
      <LongText text={student.learning_support_summary} />
    {:else}
      <span class="muted">{IepText.NOT_RECORDED}</span>
    {/if}
  </div>
  <div class="field block">
    <span class="label">{IepText.ACCOMMODATIONS}</span>
    {#if student.classroom_accommodations}
      <LongText text={student.classroom_accommodations} />
    {:else}
      <span class="muted">{IepText.NOT_RECORDED}</span>
    {/if}
  </div>
</section>

<style lang="scss">
  .context {
    display: grid;
    gap: var(--space-4);
    padding-block: var(--space-4);
    border-block: 1px solid var(--color-border);
  }
  h2 { margin: 0; font-size: var(--text-base); }
  .field { display: flex; align-items: center; gap: var(--space-3); }
  .block { align-items: flex-start; flex-direction: column; }
  .label { color: var(--color-text-muted); font-size: var(--text-sm); font-weight: 600; }
  .muted { color: var(--color-text-muted); }
  .notice { margin: 0; color: var(--color-text-muted); font-size: var(--text-sm); }
</style>
