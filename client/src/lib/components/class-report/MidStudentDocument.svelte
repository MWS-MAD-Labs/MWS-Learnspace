<script lang="ts">
  import IepDocSection from "#lib/components/iep/IepDocSection.svelte";
  import { ClassNarrativeText } from "#lib/constants/class-narrative.ts";
  import MidHealthSection from "#lib/components/class-report/MidHealthSection.svelte";
  import MidMtssSection from "#lib/components/class-report/MidMtssSection.svelte";
  import MidActivityGallery from "#lib/components/class-report/MidActivityGallery.svelte";
  import MidEventGallery from "#lib/components/class-report/MidEventGallery.svelte";
  import ReviewTrail from "#lib/components/review/ReviewTrail.svelte";
  import { MidReportText, MidTextField, ReportReviewText } from "#lib/constants/class-report.ts";
  import type { ClassReportReviewState } from "#lib/stores/class-report-review.svelte.ts";
  import type { MidDocumentState } from "#lib/stores/mid-document.svelte.ts";
  import { midActivityItems, midEventSectionId, midSectionId } from "#lib/utils/mid-report.ts";
  import { reportTrail } from "#lib/utils/class-report-review.ts";
  import { REPORT_TRAIL_ID, reportGroups } from "#lib/utils/class-report.ts";

  // One student for the Mid Semester report as a document of numbered sections, the same card as the month of the IEP: a section for each activity, grouped under
  // the pillar of the philosophy of the school, read as it was saved and written in place with the pencil, then the gallery of the activity.
  let { document, review, active = null }: { document: MidDocumentState; review: ClassReportReviewState; active?: string | null } = $props();
  const show = (id: string) => active === null || active === id;

  const student = $derived(document.student!);
  // The activities as a teacher wants them: the ones they write first, then the homeroom ones, then the pillars.
  const activities = $derived(reportGroups(midActivityItems(student.pillars), (item) => document.canEdit(item.subject.id), (item) => item.pillar).flatMap((group) => group.items.map((activity) => ({ pillar: group.key, label: group.label, activity }))));
  const FIELDS: { field: MidTextField; label: MidReportText; required: boolean }[] = [
    { field: MidTextField.ACCOMPLISHMENTS, label: MidReportText.ACCOMPLISHMENTS, required: true },
    { field: MidTextField.AREAS_OF_GROWTH, label: MidReportText.AREAS_OF_GROWTH, required: true },
    { field: MidTextField.CLASSROOM_SUPPORT, label: MidReportText.CLASSROOM_SUPPORT, required: true },
    { field: MidTextField.PARENTAL_SUPPORT, label: MidReportText.PARENTAL_SUPPORT, required: true },
    { field: MidTextField.CLOSING, label: MidReportText.CLOSING, required: false },
  ];
  const reviews = $derived(review.report?.reviews ?? []);
  // Excellence: the events of the narrative, after the activities.
  const events = $derived(student.events);
  const showPillar = (index: number) => index === 0 || activities[index - 1]!.pillar !== activities[index]!.pillar;
</script>

<section class="document" aria-label={student.student.full_name}>
  {#if show("mid-formal-photo") || show("mid-signature-photo") || show("mid-health")}<MidHealthSection {document} {active} />{/if}
  {#if show("mid-mtss")}<MidMtssSection mtss={student.mtss} classId={document.classId} number={4} />{/if}
  {#each activities as { pillar: _key, label, activity: entry }, index (entry.subject.id)}
    {#if show(midSectionId(entry.subject.id))}{#if showPillar(index)}<h2 class="pillar">{label}</h2>{/if}
      <IepDocSection
        plain
        id={midSectionId(entry.subject.id)}
        number={index + 5}
        title={entry.subject.name}
      >
        <p class="sub">{MidReportText.LEARNING_FOCUS}</p>
        {#if entry.learning_focus.trim() !== ""}<p class="text">{entry.learning_focus}</p>{:else}<p class="muted">{ClassNarrativeText.WAITING}</p>{/if}
        {#each FIELDS as item (item.field)}
          {#if item.required || entry[item.field].trim() !== ""}
            <p class="sub">{item.label}</p>
            {#if entry[item.field].trim() !== ""}<p class="text">{entry[item.field]}</p>{:else}<p class="muted">{ClassNarrativeText.WAITING}</p>{/if}
          {/if}
        {/each}
        <p class="sub">{MidReportText.GALLERY}</p>
        <MidActivityGallery {document} subjectId={entry.subject.id} />
      </IepDocSection>
    {/if}
  {/each}

  {#each events as event, index (event.id)}
    {#if index === 0}<h2 class="pillar">{MidReportText.EXCELLENCE}</h2>{/if}
    {#if show(midEventSectionId(event.id))}<IepDocSection plain id={midEventSectionId(event.id)} number={activities.length + index + 5} title={event.title}>
      {#if event.text.trim() !== ""}<p class="text">{event.text}</p>{:else}<p class="muted">{ClassNarrativeText.WAITING}</p>{/if}
      <p class="sub">{MidReportText.GALLERY}</p>
      <MidEventGallery {document} eventId={event.id} />
    </IepDocSection>{/if}
  {/each}

  {#if show(REPORT_TRAIL_ID)}<IepDocSection plain id={REPORT_TRAIL_ID} number={activities.length + events.length + 5} title={ReportReviewText.TRAIL}>
    <ReviewTrail steps={reportTrail(reviews)} empty={ReportReviewText.TRAIL_NONE} />
  </IepDocSection>{/if}

</section>

<style lang="scss">
  .document {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  // The pillar is told once above its first activity.
  .pillar {
    margin: var(--space-2) 0 0;
    padding-bottom: var(--space-1);
    border-bottom: 2px solid var(--color-primary);
    color: var(--color-primary);
    font-size: var(--text-md);
    font-weight: 700;
  }

  .sub {
    margin: 0;
    font-size: var(--text-sm);
    font-weight: 700;
  }

  .text {
    margin: 0;
    white-space: pre-line;
    overflow-wrap: anywhere;
  }

  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

</style>
