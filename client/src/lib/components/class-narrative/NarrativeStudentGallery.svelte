<script lang="ts">
  import { ChevronLeft, ChevronRight } from "@lucide/svelte";
  import NarrativeStudentPhotos from "./NarrativeStudentPhotos.svelte";
  import { IconButton, Select } from "#lib/components/ui/index.ts";
  import { ClassNarrativeText } from "#lib/constants/class-narrative.ts";
  import type { MidPhotoPart } from "#lib/constants/class-report.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
  import { galleryProgress, galleryStudentOptions, galleryStudentsOf, photoStudentNeighbours, pickPhotoStudent } from "#lib/utils/narrative-photos.ts";

  // The photos of one gallery of a Mid Semester or Semester narrative, in the card it belongs to (an activity in its subject, an event in its Excellence
  // card): one student at a time, as in the Photos section. `need`: the photos each student needs there (an event one, an activity none).
  type Props = { state: ClassNarrativeState; part: MidPhotoPart; targetId: string; need: number };
  let { state: narrativeState, part, targetId, need }: Props = $props();

  const headingId = $props.id();
  let wanted = $state<string | null>(null);
  const students = $derived(galleryStudentsOf(narrativeState.overview, targetId, need));
  const studentId = $derived(pickPhotoStudent(students, wanted));
  const around = $derived(photoStudentNeighbours(students, studentId));
  const progress = $derived(galleryProgress(students));
  // The student first shown stays when their photos change.
  $effect(() => {
    if (wanted === null && studentId !== "") wanted = studentId;
  });
</script>

<section class="gallery" aria-labelledby={headingId}>
  <div class="head">
    <h3 id={headingId}>{ClassNarrativeText.GALLERY_TITLE}</h3>
    {#if progress}<span class="muted">{progress}</span>{/if}
  </div>
  {#if studentId === ""}
    <p class="muted">{ClassNarrativeText.PHOTOS_NO_STUDENTS}</p>
  {:else}
    <div class="student">
      <IconButton label={ClassNarrativeText.PREVIOUS_STUDENT} icon={ChevronLeft} variant={ButtonVariant.OUTLINE} disabled={around.previous === null} onclick={() => around.previous && (wanted = around.previous)} />
      <Select id="gallery-student-{targetId}" label={ClassNarrativeText.PHOTOS_STUDENT} hideLabel options={galleryStudentOptions(students)} value={studentId} onchange={(value) => (wanted = value)} />
      <IconButton label={ClassNarrativeText.NEXT_STUDENT} icon={ChevronRight} variant={ButtonVariant.OUTLINE} disabled={around.next === null} onclick={() => around.next && (wanted = around.next)} />
    </div>
    {#key studentId}<NarrativeStudentPhotos state={narrativeState} classId={narrativeState.classId} kind={narrativeState.kind} key={narrativeState.month} {studentId} {part} {targetId} />{/key}
  {/if}
</section>

<style lang="scss">
  .gallery {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding-top: var(--space-4);
    border-top: 1px solid var(--color-border-subtle);
  }

  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--space-3);
  }

  h3 {
    font-size: var(--text-base);
  }

  .student {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    max-width: 28rem;

    > :global(:nth-child(2)) {
      flex: 1;
      min-width: 0;
    }
  }

  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
