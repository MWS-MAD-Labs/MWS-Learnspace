<script lang="ts">
  import IepDocSection from "#lib/components/iep/IepDocSection.svelte";
  import { ClassNarrativeText } from "#lib/constants/class-narrative.ts";
  import MidHealthSection from "#lib/components/class-report/MidHealthSection.svelte";
  import MidMtssSection from "#lib/components/class-report/MidMtssSection.svelte";
  import MidActivityGallery from "#lib/components/class-report/MidActivityGallery.svelte";
  import MidEventGallery from "#lib/components/class-report/MidEventGallery.svelte";
  import ReviewTrail from "#lib/components/review/ReviewTrail.svelte";
  import { TabList } from "#lib/components/ui/index.ts";
  import { MidReportText, MidTextField, PeriodKind, ReportReviewText } from "#lib/constants/class-report.ts";
  import type { ClassReportReviewState } from "#lib/stores/class-report-review.svelte.ts";
  import type { MidDocumentState } from "#lib/stores/mid-document.svelte.ts";
  import { midActivityItems, midEventSectionId, midSectionId } from "#lib/utils/mid-report.ts";
  import { reportTrail } from "#lib/utils/class-report-review.ts";
  import { REPORT_TRAIL_ID, reportGroups } from "#lib/utils/class-report.ts";

  // One numbered section per activity, grouped by the pillars of the school.
  let { document, review, active = null }: { document: MidDocumentState; review: ClassReportReviewState; active?: string | null } = $props();
  const show = (id: string) => active === null || active === id;

  const student = $derived(document.student!);
  // The activities as a teacher wants them: the ones they write first, then the homeroom ones, then the pillars.
  const activities = $derived(reportGroups(midActivityItems(student.pillars), (item) => document.canEdit(item.subject.id), (item) => item.pillar).flatMap((group) => group.items.map((activity) => ({ pillar: group.key, label: group.label, activity }))));
  type ActivityPart = "learning_focus" | MidTextField | "gallery";
  const ACTIVITY_PARTS = [
    { value: "learning_focus", label: MidReportText.LEARNING_FOCUS },
    { value: MidTextField.ACCOMPLISHMENTS, label: MidReportText.ACCOMPLISHMENTS },
    { value: MidTextField.AREAS_OF_GROWTH, label: MidReportText.AREAS_OF_GROWTH },
    { value: MidTextField.CLASSROOM_SUPPORT, label: MidReportText.CLASSROOM_SUPPORT },
    { value: MidTextField.PARENTAL_SUPPORT, label: MidReportText.PARENTAL_SUPPORT },
    { value: MidTextField.CLOSING, label: MidReportText.CLOSING },
    { value: "gallery", label: MidReportText.GALLERY },
  ] as const satisfies readonly { value: ActivityPart; label: MidReportText }[];
  let picked = $state<{ document: MidDocumentState; subjectId: string; part: ActivityPart } | null>(null);
  const reviews = $derived(review.report?.reviews ?? []);
  // Excellence: the events of the narrative, after the activities.
  const events = $derived(student.events);
  const showPillar = (index: number) => index === 0 || activities[index - 1]!.pillar !== activities[index]!.pillar;
</script>

<section class="document" aria-label={student.student.full_name}>
  {#if show("mid-formal-photo") || show("mid-signature-photo") || show("mid-health")}<MidHealthSection {document} {active} photosEditable={false} />{/if}
  {#if show("mid-mtss")}<MidMtssSection mtss={student.mtss} classId={document.classId} number={4} />{/if}
  {#each activities as { pillar: _key, label, activity: entry }, index (entry.subject.id)}
    {@const subjectId = entry.subject.id}
    {@const sectionId = midSectionId(subjectId)}
    {#if show(sectionId)}
      {@const parts = ACTIVITY_PARTS.filter((part) => part.value !== MidTextField.CLOSING || entry.closing.trim() !== "")}
      {#snippet content(part: ActivityPart)}
        {#if part === "gallery"}
          <MidActivityGallery {document} {subjectId} photosEditable={false} />
        {:else if entry[part].trim() !== ""}
          <p class="text">{entry[part]}</p>
        {:else}
          <p class="muted">{ClassNarrativeText.WAITING}</p>
        {/if}
      {/snippet}
      {#if showPillar(index)}<h2 class="pillar">{label}</h2>{/if}
      <IepDocSection plain id={sectionId} number={index + 5} title={entry.subject.name}>
        {#if document.kind === PeriodKind.MID_SEMESTER}
          {@const tabs = parts.map((part) => ({ ...part, panelId: `${sectionId}-panel-${part.value}` }))}
          {@const selected = picked?.document === document && picked.subjectId === subjectId && tabs.some((tab) => tab.value === picked?.part) ? picked.part : "learning_focus"}
          <div class="activity-tabs">
            <TabList id={sectionId} label={entry.subject.name} {tabs} value={selected} onchange={(part) => (picked = { document, subjectId, part })} />
          </div>
          {#each tabs as tab (tab.value)}
            <div id={tab.panelId} role="tabpanel" aria-labelledby="{sectionId}-{tab.value}" hidden={tab.value !== selected} tabindex="0">
              {@render content(tab.value)}
            </div>
          {/each}
        {:else}
          {#each parts as part (part.value)}
            <p class="sub">{part.label}</p>
            {@render content(part.value)}
          {/each}
        {/if}
      </IepDocSection>
    {/if}
  {/each}

  {#each events as event, index (event.id)}
    {#if index === 0}<h2 class="pillar">{MidReportText.EXCELLENCE}</h2>{/if}
    {#if show(midEventSectionId(event.id))}<IepDocSection plain id={midEventSectionId(event.id)} number={activities.length + index + 5} title={event.title}>
      {#if event.text.trim() !== ""}<p class="text">{event.text}</p>{:else}<p class="muted">{ClassNarrativeText.WAITING}</p>{/if}
      <p class="sub">{MidReportText.GALLERY}</p>
      <MidEventGallery {document} eventId={event.id} photosEditable={false} />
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

  .activity-tabs :global([role="tablist"]) {
    flex-wrap: wrap;
    row-gap: 0;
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
