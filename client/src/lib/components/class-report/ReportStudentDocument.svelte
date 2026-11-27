<script lang="ts">
  import { Plus, Trash2 } from "@lucide/svelte";
  import ClampedText from "#lib/components/iep/ClampedText.svelte";
  import IepDocSection from "#lib/components/iep/IepDocSection.svelte";
  import { ActionBar, Button, IconButton, RadioGroup, Textarea } from "#lib/components/ui/index.ts";
  import { ClassReportText, REPORT_LEVELS, ReportHomeroomField, SCALE_LEVEL_NAMES } from "#lib/constants/class-report.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import type { ReportDocumentState } from "#lib/stores/class-report-document.svelte.ts";
  import { HOMEROOM_LABEL, HOMEROOM_MAX, homeroomSectionId, levelName, reportSectionId } from "#lib/utils/class-report.ts";

  // One student for one month as a document of numbered sections, the same card as the month of the IEP: a section for each subject, read as it was
  // saved and written in place with the pencil, then the parts the homeroom teacher writes.
  let { document }: { document: ReportDocumentState } = $props();

  const student = $derived(document.student!);
  const fields = Object.values(ReportHomeroomField);
  const numberOf = (index: number) => student.subjects.length + index + 1;
  const editingName = $derived(
    document.editing === null ? "" : document.editing.kind === "subject" ? (document.section(document.editing.subjectId)?.subject.name ?? "") : HOMEROOM_LABEL[document.editing.field],
  );
</script>

<section class="document" aria-label={student.student.full_name}>
  {#each student.subjects as entry, index (entry.subject.id)}
    {@const part = { kind: "subject", subjectId: entry.subject.id } as const}
    {@const section = document.section(entry.subject.id)}
    {@const editing = document.isEditing(part)}
    <IepDocSection
      plain
      id={reportSectionId(entry.subject.id)}
      number={index + 1}
      title={entry.subject.name}
      needed={document.canEditSubject(entry.subject.id) && entry.highlight.trim() === ""}
      {editing}
      canEdit={document.canEditSubject(entry.subject.id) && document.editing === null}
      formId="report-form"
      refusal={editing ? document.refusal : null}
      onedit={() => document.edit(part)}
      onsubmit={() => document.save()}
    >
      {#if editing}
        <Textarea id="report-focus" label={ClassReportText.LEARNING_FOCUS} rows={5} maxlength={LIMITS.REPORT_FOCUS_MAX} bind:value={document.focus} />
        <p class="muted">{ClassReportText.EDITING_NOTE}</p>
        {#each document.objectives as row, position (row.key)}
          <div class="objective">
            <Textarea id="report-objective-{row.key}" label="{ClassReportText.OBJECTIVE} {position + 1}" rows={2} maxlength={LIMITS.REPORT_OBJECTIVE_MAX} bind:value={row.text} />
            <IconButton label="{ClassReportText.REMOVE_OBJECTIVE} {position + 1}" icon={Trash2} variant={ButtonVariant.GHOST} onclick={() => document.removeObjective(row.key)} />
            {#if row.id}
              <RadioGroup
                id="report-level-{row.id}"
                legend="{ClassReportText.LEVEL}: {row.text}"
                options={REPORT_LEVELS.map((level) => ({ value: String(level), label: SCALE_LEVEL_NAMES[entry.scale][level - 1]! }))}
                value={document.levels[row.id] === undefined ? undefined : String(document.levels[row.id])}
                onchange={(value) => document.setLevel(row.id!, Number(value))}
              />
            {/if}
          </div>
        {/each}
        {#if document.canAdd}
          <div><Button label={ClassReportText.ADD_OBJECTIVE} icon={Plus} variant={ButtonVariant.OUTLINE} onclick={() => document.addObjective()} /></div>
        {/if}
        <Textarea id="report-highlight" label={ClassReportText.HIGHLIGHT} rows={6} maxlength={LIMITS.REPORT_TEXT_MAX} bind:value={document.highlight} />
      {:else}
        <dl class="read">
          <div><dt>{ClassReportText.LEARNING_FOCUS}</dt><dd>{#if section && section.focus.trim() !== ""}<ClampedText text={section.focus} />{:else}<span class="muted">{ClassReportText.NOT_WRITTEN}</span>{/if}</dd></div>
          {#each entry.objectives as objective, position (objective.id)}
            <div>
              <dt>{ClassReportText.OBJECTIVE} {position + 1}</dt>
              <dd>
                <ClampedText text={objective.text} />
                <span class="level">{entry.levels[objective.id] ? levelName(entry.scale, entry.levels[objective.id]!) : ClassReportText.NOT_MARKED}</span>
              </dd>
            </div>
          {/each}
          <div><dt>{ClassReportText.HIGHLIGHT}</dt><dd>{#if entry.highlight.trim() !== ""}<ClampedText text={entry.highlight} />{:else}<span class="muted">{ClassReportText.NOT_WRITTEN}</span>{/if}</dd></div>
        </dl>
      {/if}
    </IepDocSection>
  {/each}

  {#each fields as field, index (field)}
    {@const part = { kind: "homeroom", field } as const}
    {@const editing = document.isEditing(part)}
    <IepDocSection
      plain
      id={homeroomSectionId(field)}
      number={numberOf(index)}
      title={HOMEROOM_LABEL[field]}
      needed={document.canEditHomeroom && student[field].trim() === ""}
      {editing}
      canEdit={document.canEditHomeroom && document.editing === null}
      formId="report-form"
      refusal={editing ? document.refusal : null}
      onedit={() => document.edit(part)}
      onsubmit={() => document.save()}
    >
      {#if editing}
        <Textarea id="report-text-{field}" label={HOMEROOM_LABEL[field]} rows={field === ReportHomeroomField.CLOSING ? 2 : 6} maxlength={HOMEROOM_MAX[field]} bind:value={document.home[field]} />
      {:else if student[field].trim() !== ""}
        <p class="text">{student[field]}</p>
      {:else}
        <p class="muted">{ClassReportText.NOT_WRITTEN}</p>
      {/if}
    </IepDocSection>
  {/each}

  {#if document.editing}
    <ActionBar label={ClassReportText.EDITING} cancelLabel={ClassReportText.CANCEL} saveLabel={ClassReportText.SAVE} form="report-form" saving={document.saving} disabled={!document.canSave} oncancel={() => document.cancel()}>
      {editingName}
    </ActionBar>
  {/if}
</section>

<style lang="scss">
  .document {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .objective {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: var(--space-2);
    align-items: start;
    padding-block-end: var(--space-3);
    border-bottom: 1px solid var(--color-border-subtle);

    :global(fieldset) {
      grid-column: 1 / -1;
    }
  }

  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .text {
    margin: 0;
    font-size: var(--text-sm);
    white-space: pre-line;
    overflow-wrap: anywhere;
  }

  .level {
    display: block;
    margin-block-start: var(--space-1);
    color: var(--color-primary);
    font-size: var(--text-sm);
    font-weight: 600;
  }
</style>
