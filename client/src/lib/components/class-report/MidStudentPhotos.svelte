<script lang="ts">
  import MidHealthSection from "#lib/components/class-report/MidHealthSection.svelte";
  import MidActivityGallery from "#lib/components/class-report/MidActivityGallery.svelte";
  import MidEventGallery from "#lib/components/class-report/MidEventGallery.svelte";
  import { MidPhotoPart, MidPhotoSection } from "#lib/constants/class-report.ts";
  import type { MidDocumentState } from "#lib/stores/mid-document.svelte.ts";

  // Photos of one student for a Mid Semester or Semester report, as the narrative shows them where they belong: the formal and the signature photo in
  // its Photos section, the gallery of an activity in the card of its subject, the photo of an event in its Excellence card.
  let { document, part = MidPhotoPart.MAIN, targetId = "", photosEditable = true }: { document: MidDocumentState; part?: MidPhotoPart; targetId?: string; photosEditable?: boolean } = $props();
</script>

<div class="photos">
  {#if part === MidPhotoPart.MAIN}
    <MidHealthSection {document} active={MidPhotoSection.FORMAL} {photosEditable} />
    <MidHealthSection {document} active={MidPhotoSection.SIGNATURE} {photosEditable} />
  {:else if part === MidPhotoPart.FORMAL}
    <MidHealthSection {document} active={MidPhotoSection.FORMAL} {photosEditable} />
  {:else if part === MidPhotoPart.SIGNATURE}
    <MidHealthSection {document} active={MidPhotoSection.SIGNATURE} {photosEditable} />
  {:else if part === MidPhotoPart.ACTIVITY}
    <MidActivityGallery {document} subjectId={targetId} {photosEditable} />
  {:else}
    <MidEventGallery {document} eventId={targetId} {photosEditable} />
  {/if}
</div>

<style lang="scss">
  .photos {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
</style>
