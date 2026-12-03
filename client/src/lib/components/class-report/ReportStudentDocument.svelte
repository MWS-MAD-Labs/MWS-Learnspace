<script lang="ts">
  import { Check, Plus, Trash2 } from "@lucide/svelte";
  import IepDocSection from "#lib/components/iep/IepDocSection.svelte";
  import { ClassNarrativeText } from "#lib/constants/class-narrative.ts";
  import NarrativeLockNote from "#lib/components/class-report/NarrativeLockNote.svelte";
  import { ActionBar, ClearTextButton, IconButton, RadioGroup, Table, Textarea } from "#lib/components/ui/index.ts";
  import { ClassReportText, REPORT_LEVELS, ReportHomeroomField, ReportReviewText, SCALE_LEVEL_NAMES } from "#lib/constants/class-report.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonVariant, type TableColumn } from "#lib/constants/ui.ts";
  import type { ReportDocumentState } from "#lib/stores/class-report-document.svelte.ts";
  import { HOMEROOM_LABEL, HOMEROOM_MAX, homeroomSectionId, levelColumns, reportGroups, reportSectionId, subjectNeeds } from "#lib/utils/class-report.ts";
  import type { ReportObjective } from "#lib/validation/class-report.ts";
  import DeliveryPanel from "#lib/components/review/DeliveryPanel.svelte";
  import type { ClassReportReviewState } from "#lib/stores/class-report-review.svelte.ts";
  import { classDeliveryBadge, classDeliveryTrack } from "#lib/utils/class-report-review.ts";
  import ReviewTrail from "#lib/components/review/ReviewTrail.svelte";
  import { reportTrail } from "#lib/utils/class-report-review.ts";
  import { REPORT_DELIVERY_ID, REPORT_PHOTOS_ID, REPORT_TRAIL_ID } from "#lib/utils/class-report.ts";
  import ClassReportPhotos from "./ClassReportPhotos.svelte";
  import { ClassReportPhotosState } from "#lib/stores/class-report-photos.svelte.ts";
  import { classReportPhotoPath } from "#lib/constants/api.ts";

  // One student for one month as a document of numbered sections, the same card as the month of the IEP: a section for each subject, read as it was
  // saved and written in place with the pencil, then the parts the homeroom teacher writes.
  let { document, review }: { document: ReportDocumentState; review: ClassReportReviewState } = $props();

  // The photos are added by the homeroom teacher who may write the student, and are done as they are asked, with no Save.
  // svelte-ignore state_referenced_locally
  const photoState = new ClassReportPhotosState(document.classId, document.month, document.studentId, () => document.student?.photos ?? [], () => document.canEditHomeroom, (student) => document.applyStudent(student));

  const reviews = $derived(review.report?.reviews ?? []);
  const delivery = $derived(review.report?.delivery ?? null);
  // The guardians of this student, with what became of the notice to each, from the copy they have now.
  const guardians = $derived(document.publications.find((item) => item.status === "PUBLISHED")?.guardians ?? []);

  const student = $derived(document.student!);
  // The subjects as a teacher wants them: the ones they write first, then the homeroom ones, then the pillars.
  const ordered = $derived(reportGroups(student.subjects, (item) => document.canEditSubject(item.subject.id), (item) => item.subject.pillar).flatMap((group) => group.items.map((entry) => ({ key: group.key, label: group.label, entry }))));
  const showGroup = (index: number) => index === 0 || ordered[index - 1]!.key !== ordered[index]!.key;
  const fields = Object.values(ReportHomeroomField);
  const numberOf = (index: number) => student.subjects.length + index + 1;
  const editingName = $derived(
    document.editing === null ? "" : document.editing.kind === "subject" ? (document.section(document.editing.subjectId)?.subject.name ?? "") : HOMEROOM_LABEL[document.editing.field],
  );
</script>

<section class="document" aria-label={student.student.full_name}>
  {#each ordered as { label, entry }, index (entry.subject.id)}
    {@const part = { kind: "subject", subjectId: entry.subject.id } as const}
    {@const section = document.section(entry.subject.id)}
    {@const editing = document.isEditing(part)}
    {#if showGroup(index)}<h2 class="group">{label}</h2>{/if}
    <div class="wrap" class:dim={document.dimmed(part)}>
    <IepDocSection
      plain
      id={reportSectionId(entry.subject.id)}
      number={index + 1}
      title={entry.subject.name}
      needed={document.canEditSubject(entry.subject.id) && subjectNeeds(entry)}
      {editing}
      canEdit={document.canEditSubject(entry.subject.id) && document.editing === null}
      formId="report-form"
      refusal={editing ? document.refusal : null}
      onedit={() => document.edit(part)}
      onsubmit={() => document.save()}
    >
      {#if editing}
        {#if document.locks.subjects.has(entry.subject.id)}
          <p class="sub">{ClassReportText.LEARNING_FOCUS}</p>
          {#if document.focus.trim() !== ""}<p class="text">{document.focus}</p>{:else}<p class="muted">{ClassNarrativeText.WAITING}</p>{/if}
        {:else}
        <Textarea id="report-focus" label={ClassReportText.LEARNING_FOCUS} rows={5} maxlength={LIMITS.REPORT_FOCUS_MAX} bind:value={document.focus} />
        <div class="insert"><ClearTextButton current={document.focus} onclear={() => (document.focus = "")} /></div>
        {/if}
        {#each document.objectives as row, position (row.key)}
          <div class="objective">
            {#if document.locks.subjects.has(entry.subject.id)}
              <p class="text">{position + 1}. {row.text}</p>
            {:else}
              <Textarea id="report-objective-{row.key}" label="{ClassReportText.OBJECTIVE} {position + 1}" rows={2} maxlength={LIMITS.REPORT_OBJECTIVE_MAX} bind:value={row.text} />
              <IconButton label="{ClassReportText.REMOVE_OBJECTIVE} {position + 1}" icon={Trash2} variant={ButtonVariant.GHOST} onclick={() => document.removeObjective(row.key)} />
            {/if}
            <RadioGroup
              id="report-level-{row.id}"
              legend="{ClassReportText.LEVEL}: {row.text}"
              required
              options={REPORT_LEVELS.map((level) => ({ value: String(level), label: SCALE_LEVEL_NAMES[entry.scale][level - 1]! }))}
              value={document.levels[row.id] === undefined ? undefined : String(document.levels[row.id])}
              onchange={(value) => document.setLevel(row.id, Number(value))}
            />
          </div>
        {/each}
        {#if document.canAdd && !document.locks.subjects.has(entry.subject.id)}
          <div class="insert"><IconButton label={ClassReportText.ADD_OBJECTIVE} icon={Plus} variant={ButtonVariant.GHOST} onclick={() => document.addObjective()} /></div>
        {/if}
        {#if document.locks.subjects.has(entry.subject.id)}
          <p class="sub">{ClassReportText.HIGHLIGHT}</p>
          {#if document.highlight.trim() !== ""}<p class="text">{document.highlight}</p>{:else}<p class="muted">{ClassNarrativeText.WAITING}</p>{/if}
          <NarrativeLockNote classId={document.classId} view={{ month: document.month }} />
        {:else}
          <Textarea id="report-highlight" label={ClassReportText.HIGHLIGHT} required rows={6} maxlength={LIMITS.REPORT_TEXT_MAX} bind:value={document.highlight} />
          <div class="insert"><ClearTextButton current={document.highlight} onclear={() => (document.highlight = "")} /></div>
        {/if}
      {:else}
        <p class="sub">{ClassReportText.LEARNING_FOCUS}</p>
        {#if section && section.focus.trim() !== ""}<p class="text">{section.focus}</p>{:else}<p class="muted">{document.locks.subjects.has(entry.subject.id) ? ClassNarrativeText.WAITING : ClassReportText.NOT_WRITTEN}</p>{/if}
        <p class="sub">{ClassReportText.OBJECTIVES}</p>
        {#if entry.objectives.length === 0}
          <p class="muted">{document.locks.subjects.has(entry.subject.id) ? ClassNarrativeText.WAITING : ClassReportText.NO_OBJECTIVES}</p>
        {:else}
          <Table columns={levelColumns(entry.scale)} rows={entry.objectives} rowKey={(row: ReportObjective) => row.id} caption="{entry.subject.name}: {ClassReportText.OBJECTIVES}" stackOnMobile={false}>
            {#snippet cell(row: ReportObjective, column: TableColumn)}
              {#if column.key === "objective"}
                {row.text}
              {:else if entry.levels[row.id] === Number(column.key)}
                <Check size={16} aria-label={column.label} />
              {/if}
            {/snippet}
          </Table>
        {/if}
        {#if document.locks.subjects.has(entry.subject.id) && !document.narrativeApproved}<p class="muted">{ClassNarrativeText.NOT_APPROVED}</p>{/if}
        <p class="sub">{ClassReportText.HIGHLIGHT}</p>
        {#if entry.highlight.trim() !== ""}<p class="text">{entry.highlight}</p>{:else}<p class="muted">{document.locks.subjects.has(entry.subject.id) ? ClassNarrativeText.WAITING : ClassReportText.NOT_WRITTEN}</p>{/if}
      {/if}
      {#if document.dimmed(part) && section}
        <p class="muted by">{ClassReportText.WRITTEN_BY}</p>
        <ul class="lines">{#each section.writers as writer (writer.person_id)}<li>{writer.name}</li>{/each}</ul>
      {/if}
    </IepDocSection>
    </div>
  {/each}

  {#each fields as field, index (field)}
    {@const part = { kind: "homeroom", field } as const}
    {@const editing = document.isEditing(part)}
    <div class="wrap" class:dim={document.dimmed(part)}>
    <IepDocSection
      plain
      id={homeroomSectionId(field)}
      number={numberOf(index)}
      title={HOMEROOM_LABEL[field]}
      needed={document.canEditHomeroom && !document.locks.homeroom && student[field].trim() === ""}
      {editing}
      canEdit={document.canEditHomeroom && !document.locks.homeroom && document.editing === null}
      formId="report-form"
      refusal={editing ? document.refusal : null}
      onedit={() => document.edit(part)}
      onsubmit={() => document.save()}
    >
      {#if editing}
        <Textarea id="report-text-{field}" label={HOMEROOM_LABEL[field]} required rows={field === ReportHomeroomField.CLOSING ? 2 : 6} maxlength={HOMEROOM_MAX[field]} bind:value={document.home[field]} />
        <div class="insert"><ClearTextButton current={document.home[field]} onclear={() => (document.home[field] = "")} /></div>
      {:else if student[field].trim() !== ""}
        <p class="text">{student[field]}</p>
      {:else}
        <p class="muted">{document.locks.homeroom ? ClassNarrativeText.WAITING : ClassReportText.NOT_WRITTEN}</p>
      {/if}
      {#if document.locks.homeroom}<NarrativeLockNote classId={document.classId} view={{ month: document.month }} />{/if}
      {#if document.dimmed(part)}<p class="muted by">{ClassReportText.WRITTEN_BY_HOMEROOM}</p>{/if}
    </IepDocSection>
    </div>
  {/each}

  <IepDocSection plain id={REPORT_PHOTOS_ID} number={numberOf(fields.length)} title={ClassReportText.PHOTOS}>
    <ClassReportPhotos photos={student.photos} {photoState} editable={document.canEditHomeroom} src={(photo) => classReportPhotoPath(document.classId, document.month, document.studentId, photo.id)} />
  </IepDocSection>

  {#if review.report}
    <IepDocSection plain id={REPORT_DELIVERY_ID} number={numberOf(fields.length + 1)} title={ReportReviewText.DELIVERY}>
      <DeliveryPanel
        bare
        id="report-delivery"
        title={ReportReviewText.DELIVERY}
        badge={classDeliveryBadge(delivery)}
        action={delivery?.can_send ? { label: ReportReviewText.SEND_NOW, run: () => void review.sendNow() } : undefined}
        steps={classDeliveryTrack(review.report, guardians)}
        trackCaption={ReportReviewText.TRACK_CAPTION}
        resendLabel={ReportReviewText.RESEND}
        onresend={review.report.can_resend ? () => void review.resend() : undefined}
        saving={review.saving}
        note={ReportReviewText.RECEIVE_NOTE}
      />
    </IepDocSection>
  {/if}

  <IepDocSection plain id={REPORT_TRAIL_ID} number={numberOf(fields.length + 2)} title={ReportReviewText.TRAIL}>
    <ReviewTrail steps={reportTrail(reviews)} empty={ReportReviewText.TRAIL_NONE} />
  </IepDocSection>

  {#if document.editing}
    <ActionBar label={ClassReportText.EDITING} cancelLabel={ClassReportText.CANCEL} saveLabel={ClassReportText.SAVE} form="report-form" saving={document.saving} disabled={!document.canSave} oncancel={() => document.cancel()}>
      {editingName}
    </ActionBar>
  {/if}
</section>

<style lang="scss">
  // A group is told once above its first subject: the ones the person writes, the homeroom ones, then the pillars.
  .group {
    margin: var(--space-3) 0 var(--space-1);
    padding-bottom: var(--space-1);
    border-bottom: 2px solid var(--color-primary);
    color: var(--color-primary);
    font-size: var(--text-md);
    font-weight: 700;
  }

  .insert {
    display: flex;
    justify-content: flex-end;
  }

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

  // A section that is not the reader's to write, while the report is a draft.
  .dim {
    opacity: 0.55;
  }

  .sub {
    margin: 0;
    font-size: var(--text-sm);
    font-weight: 700;
  }

  .by {
    font-style: italic;
  }

  .lines {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: var(--text-sm);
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

</style>
