<script lang="ts">
  import MidHealthSection from "#lib/components/class-report/MidHealthSection.svelte";
  import MidActivityGallery from "#lib/components/class-report/MidActivityGallery.svelte";
  import MidEventGallery from "#lib/components/class-report/MidEventGallery.svelte";
  import { MidPhotoPart, MidPhotoSection } from "#lib/constants/class-report.ts";
  import type { MidDocumentState } from "#lib/stores/mid-document.svelte.ts";

  // Photos of one student for a Mid Semester or Semester report, as the narrative shows them where they belong: the formal and the signature photo in
  // its Photos section, the gallery of an activity in the card of its subject, the photo of an event in its Excellence card.
  let { document, part = MidPhotoPart.MAIN, targetId = "" }: { document: MidDocumentState; part?: MidPhotoPart; targetId?: string } = $props();
</script>

<div class="photos">
  {#if part === MidPhotoPart.MAIN}
    <MidHealthSection {document} active={MidPhotoSection.FORMAL} />
    <MidHealthSection {document} active={MidPhotoSection.SIGNATURE} />
  {:else if part === MidPhotoPart.ACTIVITY}
    <MidActivityGallery {document} subjectId={targetId} />
  {:else}
    <MidEventGallery {document} eventId={targetId} />
  {/if}
</div>

<style lang="scss">
  .photos {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
</style>
