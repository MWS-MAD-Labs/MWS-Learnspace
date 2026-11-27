<script lang="ts">
  import { Button, Dialog, EmptyState, ErrorState, InlineLoader, RadioGroup, Textarea } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ClassReportText, REPORT_LEVELS, SCALE_LEVEL_NAMES } from "#lib/constants/class-report.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { StudentHomeroomEditorState, StudentReportLoader, StudentSubjectEditorState } from "#lib/stores/class-report-editors.svelte.ts";
  import { HOMEROOM_PART } from "#lib/stores/class-report.svelte.ts";
  import type { StudentReport } from "#lib/validation/class-report.ts";

  type Props = { classId: string; month: string; studentId: string; part: string; onsaved: () => void; onclose: () => void };
  let { classId, month, studentId, part, onsaved, onclose }: Props = $props();

  // svelte-ignore state_referenced_locally
  const loader = new StudentReportLoader(classId, month, studentId);
  $effect(() => void loader.load());

  const entry = $derived(loader.data?.subjects.find((row) => row.subject.id === part));
  const title = $derived(loader.data ? `${loader.data.student.full_name}: ${part === HOMEROOM_PART ? ClassReportText.HOMEROOM : (entry?.subject.name ?? "")}` : ClassReportText.STUDENT);

  const saved = (data: StudentReport) => {
    loader.data = data;
    onsaved();
  };
</script>

<Dialog id="report-student" {title} open={true} {onclose} wide>
  {#if loader.status === LoadStatus.OK && loader.data}
    {#key loader.data.version + (entry?.version ?? 0)}
      {#if part === HOMEROOM_PART}
        {@const editor = new StudentHomeroomEditorState(classId, month, loader.data, saved)}
        <Textarea id="report-growth" label={ClassReportText.AREAS_OF_GROWTH} bind:value={editor.form.areas_of_growth} maxlength={LIMITS.REPORT_TEXT_MAX} disabled={!loader.data.can_write} />
        <Textarea id="report-goals" label={ClassReportText.GOALS_NEXT_MONTH} bind:value={editor.form.goals_next_month} maxlength={LIMITS.REPORT_TEXT_MAX} disabled={!loader.data.can_write} />
        <Textarea id="report-classroom" label={ClassReportText.CLASSROOM_SUPPORT} bind:value={editor.form.classroom_support} maxlength={LIMITS.REPORT_TEXT_MAX} disabled={!loader.data.can_write} />
        <Textarea id="report-parental" label={ClassReportText.PARENTAL_SUPPORT} bind:value={editor.form.parental_support} maxlength={LIMITS.REPORT_TEXT_MAX} disabled={!loader.data.can_write} />
        <Textarea id="report-closing" label={ClassReportText.CLOSING} bind:value={editor.form.closing} maxlength={LIMITS.REPORT_CLOSING_MAX} rows={2} disabled={!loader.data.can_write} />
        {#if editor.refusal}<p class="refusal" role="alert">{editor.refusal}</p>{/if}
        <div class="actions">
          <Button label={ClassReportText.CLOSE} variant={ButtonVariant.OUTLINE} onclick={onclose} />
          {#if loader.data.can_write}
            <Button label={ClassReportText.SAVE} loading={editor.saving} disabled={!editor.canSave} onclick={async () => (await editor.save()) && onclose()} />
          {/if}
        </div>
      {:else if entry}
        {@const editor = new StudentSubjectEditorState(classId, month, studentId, entry, saved)}
        <Textarea id="report-highlight" label={ClassReportText.HIGHLIGHT} bind:value={editor.highlight} maxlength={LIMITS.REPORT_TEXT_MAX} rows={5} disabled={!entry.can_write} />
        {#if entry.objectives.length === 0}
          <EmptyState title={ClassReportText.NO_OBJECTIVES} />
        {/if}
        {#each entry.objectives as objective (objective.id)}
          <RadioGroup
            id="report-level-{objective.id}"
            legend={objective.text}
            showLegend
            options={REPORT_LEVELS.map((level) => ({ value: String(level), label: SCALE_LEVEL_NAMES[entry.scale][level - 1]! }))}
            value={editor.levels[objective.id] === undefined ? undefined : String(editor.levels[objective.id])}
            disabled={!entry.can_write}
            onchange={(value) => editor.setLevel(objective.id, Number(value))}
          />
        {/each}
        {#if editor.refusal}<p class="refusal" role="alert">{editor.refusal}</p>{/if}
        <div class="actions">
          <Button label={ClassReportText.CLOSE} variant={ButtonVariant.OUTLINE} onclick={onclose} />
          {#if entry.can_write}
            <Button label={ClassReportText.SAVE} loading={editor.saving} disabled={!editor.canSave} onclick={async () => (await editor.save()) && onclose()} />
          {/if}
        </div>
      {/if}
    {/key}
  {:else if loader.status === LoadStatus.LOADING}
    <InlineLoader label={ClassReportText.LOADING} />
  {:else}
    <ErrorState title={ClassReportText.FAILED} onretry={() => loader.load()} />
  {/if}
</Dialog>

<style lang="scss">
  .actions {
    display: flex;
    gap: var(--space-2);
    justify-content: flex-end;
    margin-block-start: var(--space-4);
  }

  .refusal {
    color: var(--color-danger);
  }
</style>
