<script lang="ts">
  import { Check } from "@lucide/svelte";
  import IepDocSection from "#lib/components/iep/IepDocSection.svelte";
  import { ClassNarrativeText, NARRATIVE_PART_LABEL, SUMMARY_PARTS } from "#lib/constants/class-narrative.ts";
  import NarrativeLockNote from "#lib/components/class-report/NarrativeLockNote.svelte";
  import { Table } from "#lib/components/ui/index.ts";
  import { ClassReportText, ReportReviewText } from "#lib/constants/class-report.ts";
  import type { TableColumn } from "#lib/constants/ui.ts";
  import type { ReportDocumentState } from "#lib/stores/class-report-document.svelte.ts";
  import { REPORT_FOCUS_ID, REPORT_PHOTOS_ID, REPORT_SUMMARY_ID, REPORT_TRAIL_ID, levelColumns, reportSectionId } from "#lib/utils/class-report.ts";
  import type { ReportObjective } from "#lib/validation/class-report.ts";
  import type { ClassReportReviewState } from "#lib/stores/class-report-review.svelte.ts";
  import ReviewTrail from "#lib/components/review/ReviewTrail.svelte";
  import { reportTrail } from "#lib/utils/class-report-review.ts";
  import ClassReportPhotos from "./ClassReportPhotos.svelte";
  import { ClassReportPhotosState } from "#lib/stores/class-report-photos.svelte.ts";
  import { classReportPhotoPath } from "#lib/constants/api.ts";

  // One student for one month as a document of numbered sections, the same card as the month of the IEP: a section for each subject, read as it was
  // saved and written in place with the pencil, then the parts the homeroom teacher writes.
  let { document, review, active }: { document: ReportDocumentState; review: ClassReportReviewState; active: string } = $props();

  // The photos are added by the homeroom teacher who may write the student, and are done as they are asked, with no Save.
  // svelte-ignore state_referenced_locally
  const photoState = new ClassReportPhotosState(document.classId, document.month, document.studentId, () => document.student?.photos ?? [], () => document.canEditHomeroom, (student) => document.applyStudent(student));

  const reviews = $derived(review.report?.reviews ?? []);

  const student = $derived(document.student!);
  const subjects = $derived([...student.subjects].sort((a, b) => a.subject.name.localeCompare(b.subject.name)));
  const hasLevel = $derived(student.summary_level !== null);
  const subjectOffset = $derived(hasLevel ? 3 : 2);
  const reportOffset = $derived(subjects.length + subjectOffset);
  const summaryValues = $derived<Record<string, string>>({
    highlights: student.highlights,
    areas_of_growth: student.areas_of_growth,
    goals_next_month: student.goals_next_month,
    classroom_support: student.classroom_support,
    parental_support: student.parental_support,
    closing: student.closing,
  });
</script>

<section class="document" aria-label={student.student.full_name}>
  {#if active === REPORT_FOCUS_ID}
    <IepDocSection plain id={REPORT_FOCUS_ID} number={1} title={ClassReportText.LEARNING_FOCUS}>
      {#if student.focus_general.trim() !== ""}<p class="text">{student.focus_general}</p>{:else}<p class="muted">{ClassNarrativeText.WAITING}</p>{/if}
    </IepDocSection>
  {:else if active === REPORT_SUMMARY_ID && student.summary_level !== null}
    <IepDocSection plain id={REPORT_SUMMARY_ID} number={2} title="{ClassNarrativeText.LEVEL} {student.summary_level}">
      <dl class="read">
        {#each SUMMARY_PARTS as field (field)}
          <div>
            <dt>{NARRATIVE_PART_LABEL[field]}</dt>
            <dd>{summaryValues[field]?.trim() !== "" ? summaryValues[field] : ClassNarrativeText.WAITING}</dd>
          </div>
        {/each}
      </dl>
      {#if document.narrativeApproved}<NarrativeLockNote classId={document.classId} view={{ month: document.month }} />{/if}
    </IepDocSection>
  {/if}

  {#each subjects as entry, index (entry.subject.id)}
    {#if active === reportSectionId(entry.subject.id)}
    <IepDocSection
      plain
      id={reportSectionId(entry.subject.id)}
      number={index + subjectOffset}
      title={entry.subject.name}
    >
      {#if entry.objectives.length === 0}
        <p class="muted">{document.narrativeApproved ? ClassReportText.NO_OBJECTIVES : ClassNarrativeText.WAITING}</p>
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
        {#if document.narrativeApproved}<NarrativeLockNote classId={document.classId} view={{ month: document.month }} />{/if}
      {/if}
    </IepDocSection>
    {/if}
  {/each}

  {#if active === REPORT_PHOTOS_ID}
  <IepDocSection plain id={REPORT_PHOTOS_ID} number={reportOffset} title={ClassReportText.PHOTOS}>
    <ClassReportPhotos photos={student.photos} {photoState} editable={document.canEditHomeroom} src={(photo) => classReportPhotoPath(document.classId, document.month, document.studentId, photo.id)} />
  </IepDocSection>
  {/if}

  {#if active === REPORT_TRAIL_ID}
  <IepDocSection plain id={REPORT_TRAIL_ID} number={reportOffset + 1} title={ReportReviewText.TRAIL}>
    <ReviewTrail steps={reportTrail(reviews)} empty={ReportReviewText.TRAIL_NONE} />
  </IepDocSection>
  {/if}

</section>

<style lang="scss">
  .document {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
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
