<script lang="ts">
  import IepDocSection from "#lib/components/iep/IepDocSection.svelte";
  import MidHealthSection from "#lib/components/class-report/MidHealthSection.svelte";
  import MidActivityGallery from "#lib/components/class-report/MidActivityGallery.svelte";
  import MidEventGallery from "#lib/components/class-report/MidEventGallery.svelte";
  import { MidPhotoSection } from "#lib/constants/class-report.ts";
  import type { MidDocumentState } from "#lib/stores/mid-document.svelte.ts";
  import { midActivityItems } from "#lib/utils/mid-report.ts";

  // Every photo of one student for a Mid Semester or Semester report, as the Photos section of the narrative shows them: the formal and the signature photo,
  // the gallery of each activity, and the photo of each event of Excellence. The same parts as the document of the student, without its words.
  let { document }: { document: MidDocumentState } = $props();

  const student = $derived(document.student!);
  const activities = $derived(midActivityItems(student.pillars));
</script>

<div class="photos">
  <MidHealthSection {document} active={MidPhotoSection.FORMAL} />
  <MidHealthSection {document} active={MidPhotoSection.SIGNATURE} />
  {#each activities as activity, index (activity.subject.id)}
    <IepDocSection plain id="photos-activity-{activity.subject.id}" number={index + 3} title={activity.subject.name}>
      <MidActivityGallery {document} subjectId={activity.subject.id} />
    </IepDocSection>
  {/each}
  {#each student.events as event, index (event.id)}
    <IepDocSection plain id="photos-event-{event.id}" number={activities.length + index + 3} title={event.title}>
      <MidEventGallery {document} eventId={event.id} />
    </IepDocSection>
  {/each}
</div>

<style lang="scss">
  .photos {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
</style>
