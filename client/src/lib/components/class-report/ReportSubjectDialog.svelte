<script lang="ts">
  import { Plus, Trash2 } from "@lucide/svelte";
  import { Button, Dialog, IconButton, Textarea } from "#lib/components/ui/index.ts";
  import { ClassReportText } from "#lib/constants/class-report.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import type { ReportSection } from "#lib/validation/class-report.ts";
  import type { ClassReport } from "#lib/validation/class-report.ts";
  import { SubjectEditorState } from "#lib/stores/class-report-editors.svelte.ts";

  type Props = { classId: string; month: string; section: ReportSection; onsaved: (report: ClassReport) => void; onclose: () => void };
  let { classId, month, section, onsaved, onclose }: Props = $props();

  // svelte-ignore state_referenced_locally
  const editor = new SubjectEditorState(classId, month, section, onsaved);
  const writers = $derived(section.writers.map((writer) => writer.name).join(", "));
</script>

<Dialog id="report-subject" title={section.subject.name} open={true} {onclose} wide>
  {#if writers}<p class="by">{ClassReportText.WRITTEN_BY} {writers}</p>{/if}
  <Textarea id="report-focus" label={ClassReportText.LEARNING_FOCUS} bind:value={editor.focus} maxlength={LIMITS.REPORT_FOCUS_MAX} rows={6} disabled={!section.can_write} />
  <fieldset class="objectives">
    <legend>{ClassReportText.OBJECTIVES}</legend>
    {#each editor.objectives as row, index (row.key)}
      <div class="objective">
        <Textarea id="report-objective-{row.key}" label="{ClassReportText.OBJECTIVE} {index + 1}" bind:value={row.text} maxlength={LIMITS.REPORT_OBJECTIVE_MAX} rows={2} disabled={!section.can_write} />
        {#if section.can_write}
          <IconButton label="{ClassReportText.REMOVE_OBJECTIVE} {index + 1}" icon={Trash2} onclick={() => editor.remove(row.key)} />
        {/if}
      </div>
    {/each}
    {#if editor.canAdd}
      <Button label={ClassReportText.ADD_OBJECTIVE} icon={Plus} variant={ButtonVariant.OUTLINE} onclick={() => editor.add()} />
    {/if}
  </fieldset>
  {#if editor.refusal}<p class="refusal" role="alert">{editor.refusal}</p>{/if}
  {#snippet footer()}
    <Button label={ClassReportText.CLOSE} variant={ButtonVariant.OUTLINE} onclick={onclose} />
    {#if section.can_write}
      <Button label={ClassReportText.SAVE} loading={editor.saving} disabled={!editor.canSave} onclick={async () => (await editor.save()) && onclose()} />
    {/if}
  {/snippet}
</Dialog>

<style lang="scss">
  .by {
    margin: 0 0 var(--space-3);
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .objectives {
    display: grid;
    gap: var(--space-3);
    margin: var(--space-4) 0 0;
    padding: 0;
    border: 0;
  }

  legend {
    padding: 0;
    font-weight: 600;
  }

  .objective {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: var(--space-2);
    align-items: start;
  }

  .refusal {
    color: var(--color-danger);
  }
</style>
