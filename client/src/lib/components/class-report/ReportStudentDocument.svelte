<script lang="ts">
  import { ChevronLeft, ChevronRight } from "@lucide/svelte";
  import { ClassNarrativeText, NARRATIVE_PART_LABEL, SUMMARY_PARTS } from "#lib/constants/class-narrative.ts";
  import NarrativeLockNote from "#lib/components/class-report/NarrativeLockNote.svelte";
  import NarrativeTokenText from "#lib/components/class-narrative/NarrativeTokenText.svelte";
  import { Badge, IconButton } from "#lib/components/ui/index.ts";
  import { ClassReportText, SCALE_LABEL, StudentReportText } from "#lib/constants/class-report.ts";
  import { levelNamesOf } from "#lib/utils/scale-levels.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import type { ReportDocumentState } from "#lib/stores/class-report-document.svelte.ts";
  import { REPORT_FOCUS_ID, REPORT_PHOTOS_ID, REPORT_SUMMARY_ID, monthLabel, objectiveRows, reportSectionId, scaleLegend, photosElsewhereNote } from "#lib/utils/class-report.ts";
  import { neighbours, type NarrativeSection } from "#lib/utils/class-narrative-sections.ts";
  import ClassReportPhotos from "./ClassReportPhotos.svelte";
  import { ClassReportPhotosState } from "#lib/stores/class-report-photos.svelte.ts";
  import { classReportPhotoPath } from "#lib/constants/api.ts";

  // One section of the report of a student for one month at a time: where it belongs and its name with the arrows to the sections around it, then
  // what it says, read as the narrative was approved. The photos are only shown: they are added in the Narrative view.
  let { document, active, sections, onpick }: { document: ReportDocumentState; active: string; sections: readonly NarrativeSection[]; onpick: (key: string) => void } = $props();

  // The photos are added by the homeroom teacher who may write the student, and are done as they are asked, with no Save.
  // svelte-ignore state_referenced_locally
  const photoState = new ClassReportPhotosState(document.classId, document.month, document.studentId, () => document.student?.photos ?? [], () => document.canEditPhotos, (student) => document.applyStudent(student));

  const student = $derived(document.student!);
  const subject = $derived(student.subjects.find((entry) => reportSectionId(entry.subject.id) === active) ?? null);
  const section = $derived(sections.find((row) => row.key === active));
  const around = $derived(neighbours(sections, active));
  const labelOf = (key: string | null) => sections.find((row) => row.key === key)?.label ?? "";
  const kicker = $derived(subject ? `${ClassNarrativeText.SUBJECTS} · ${SCALE_LABEL[subject.scale]}` : (section?.group ?? ""));
  const rows = $derived(subject ? objectiveRows(subject) : []);
  const summaryPart = $derived(active.startsWith(`${REPORT_SUMMARY_ID}:`) ? active.slice(REPORT_SUMMARY_ID.length + 1) : SUMMARY_PARTS[0]!);
  const summaryField = $derived(({ highlights: "highlights", accomplishments: "highlights", areas_of_growth: "areas_of_growth", goals_next_month: "goals_next_month", classroom_support: "classroom_support", parental_support: "parental_support", closing: "closing" } as const)[summaryPart as keyof typeof NARRATIVE_PART_LABEL] ?? "highlights");
  const summaryText = $derived(student[summaryField]);
</script>

<section class="document" aria-labelledby="report-section-title">
  <header class="head">
    <div class="title">
      {#if kicker}<span class="kicker">{kicker}</span>{/if}
      <h3 id="report-section-title">{section?.label ?? ""} <span class="month">{monthLabel(document.month)}</span></h3>
    </div>
    <div class="steps">
      <IconButton label={around.previous ? `${StudentReportText.PREVIOUS_SECTION}, ${labelOf(around.previous)}` : StudentReportText.PREVIOUS_SECTION} icon={ChevronLeft} variant={ButtonVariant.OUTLINE} disabled={!around.previous} onclick={() => around.previous && onpick(around.previous)} />
      <IconButton label={around.next ? `${StudentReportText.NEXT_SECTION}, ${labelOf(around.next)}` : StudentReportText.NEXT_SECTION} icon={ChevronRight} variant={ButtonVariant.OUTLINE} disabled={!around.next} onclick={() => around.next && onpick(around.next)} />
    </div>
  </header>

  <div class="body">
    {#if active === REPORT_FOCUS_ID}
      {#if student.focus_general.trim() !== ""}<NarrativeTokenText text={student.focus_general} />{:else}<p class="muted">{ClassNarrativeText.WAITING}</p>{/if}
    {:else if active === REPORT_SUMMARY_ID && student.summary_level !== null}
      <p class="muted">{ClassNarrativeText.LEVEL} {student.summary_level}</p>
    {:else if active.startsWith(`${REPORT_SUMMARY_ID}:`) && student.summary_level !== null}
      <div class="summary-panel">
        <h4>{NARRATIVE_PART_LABEL[summaryPart as keyof typeof NARRATIVE_PART_LABEL]}</h4>
        {#if summaryText?.trim() !== ""}<NarrativeTokenText text={summaryText} />{:else}<p class="muted">{ClassNarrativeText.WAITING}</p>{/if}
      </div>
      {#if document.narrativeApproved}<NarrativeLockNote classId={document.classId} view={{ month: document.month }} />{/if}
    {:else if subject}
      {#if rows.length === 0}
        <p class="muted">{document.narrativeApproved ? ClassReportText.NO_OBJECTIVES : ClassNarrativeText.WAITING}</p>
      {:else}
        <div class="legend">
          <span>{scaleLegend(levelNamesOf(subject))}</span>
          <span class="count">{rows.length} {rows.length === 1 ? StudentReportText.OBJECTIVE : StudentReportText.OBJECTIVES}</span>
        </div>
        <ol class="objectives" aria-label="{subject.subject.name}: {StudentReportText.OBJECTIVES_LABEL}">
          {#each rows as row (row.id)}
            <li>
              <span class="code">{row.code}</span>
              <span class="objective">{row.text}</span>
              {#if row.level}<Badge label={row.level.label} tone={row.level.tone} />{/if}
            </li>
          {/each}
        </ol>
        {#if document.narrativeApproved}<NarrativeLockNote classId={document.classId} view={{ month: document.month }} />{/if}
      {/if}
    {:else if active === REPORT_PHOTOS_ID}
      <ClassReportPhotos photos={student.photos} {photoState} editable={false} note={photosElsewhereNote(document.canEditPhotos)} src={(photo) => classReportPhotoPath(document.classId, document.month, document.studentId, photo.id)} />
    {/if}
  </div>
</section>

<style lang="scss">
  .document {
    display: flex;
    flex-direction: column;
    width: 100%;
    min-width: 0;
    container-type: inline-size;
  }

  // Where the section belongs, its name and the month, and the arrows to the sections around it.
  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: var(--space-3) var(--space-4);
    min-width: 0;
    padding: var(--space-5) var(--space-6) var(--space-4);
    border-bottom: 1px solid var(--color-border-subtle);
  }

  .title {
    flex: 1 1 16rem;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  .kicker,
  .legend {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }

  h3 {
    margin: 0;
    font-size: var(--text-lg);
    font-weight: 600;
  }

  .month {
    color: var(--color-text-muted);
    font-weight: 400;
  }

  .steps {
    display: flex;
    flex: none;
    gap: var(--space-2);
  }

  .body {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    width: 100%;
    padding: var(--space-4) var(--space-6) var(--space-6);
    min-width: 0;
    align-items: stretch;
  }

  .legend {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: var(--space-3);
    font-size: var(--text-sm);
  }

  @container (max-width: 44rem) {
    .head {
      align-items: flex-start;
    }

    .legend {
      align-items: flex-start;
    }
  }

  .count {
    font-variant-numeric: tabular-nums;
  }

  // The objectives, numbered, each with the level reached at its end.
  .objectives {
    margin: 0;
    padding: 0;
    list-style: none;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);

    li {
      display: flex;
      align-items: flex-start;
      gap: var(--space-4);
      padding: var(--space-3) var(--space-4);

      & + li {
        border-top: 1px solid var(--color-border-subtle);
      }
    }
  }

  .code {
    flex: none;
    width: 1.75rem;
    color: var(--color-primary);
    font-size: var(--text-sm);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .objective {
    flex: 1;
    max-width: 42.5rem;
    font-size: var(--text-sm);
    line-height: 1.6;
  }

  .summary-panel {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    width: 100%;
    padding: var(--space-3) 0;

    h4 {
      margin: 0;
      font-size: var(--text-base);
      font-weight: 600;
    }
  }

  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

</style>
