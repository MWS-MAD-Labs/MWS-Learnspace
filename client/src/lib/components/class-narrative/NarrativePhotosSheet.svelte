<script lang="ts">
  import type { Snippet } from "svelte";
  import { ChevronLeft, ChevronRight } from "@lucide/svelte";
  import NarrativeSheetFrame from "./NarrativeSheetFrame.svelte";
  import NarrativeStudentPhotos from "./NarrativeStudentPhotos.svelte";
  import { Button, IconButton, Select, TabList } from "#lib/components/ui/index.ts";
  import { ClassNarrativeText, NarrativeKind, NarrativeStatus } from "#lib/constants/class-narrative.ts";
  import { MidPhotoPart, PhotosTodoText } from "#lib/constants/class-report.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
  import { monthLabel } from "#lib/utils/class-report.ts";
  import { photoStudentNeighbours, photoStudentOptions, type PhotoStudent } from "#lib/utils/narrative-photos.ts";

  // The Photos section of the narrative: one student at a time, with how many of the photos the report needs each has, so they are added and reviewed with
  // the words. Locked with the narrative once it is approved.
  type Props = { state: ClassNarrativeState; classId: string; kind: NarrativeKind; key: string; periodLabel?: string; students: readonly PhotoStudent[]; studentId: string; onstudent: (id: string) => void; nav?: Snippet };
  let { state: narrativeState, classId, kind, key, periodLabel = "", students, studentId, onstudent, nav }: Props = $props();
  let photoPart = $state<MidPhotoPart>(MidPhotoPart.FORMAL);

  const around = $derived(photoStudentNeighbours(students, studentId));
  const complete = $derived(students.filter((row) => row.have >= row.need).length);
  const locked = $derived(narrativeState.narrative?.status === NarrativeStatus.APPROVED);
</script>

<NarrativeSheetFrame id="narrative-photos" kicker="{complete} {ClassNarrativeText.PHOTOS_OF} {students.length} {ClassNarrativeText.PHOTOS_COMPLETE}" title={kind === NarrativeKind.MONTHLY ? ClassNarrativeText.MONTHLY_PHOTOS_TITLE : ClassNarrativeText.PHOTOS_TITLE} month={kind === NarrativeKind.MONTHLY ? monthLabel(key) : periodLabel}>
  {#snippet actions()}
    {@render nav?.()}
    {#if narrativeState.canEditPhotos || narrativeState.canReopenPhotos}
      {#if narrativeState.canReopenPhotos}
        <Button label={ClassNarrativeText.REOPEN} variant={ButtonVariant.OUTLINE} loading={narrativeState.working} onclick={() => void narrativeState.reopenPhotos()} />
      {:else}
        <Button label={ClassNarrativeText.DONE} disabled={!narrativeState.canMarkPhotosDone} loading={narrativeState.working} onclick={() => void narrativeState.markPhotosDone()} />
      {/if}
    {/if}
  {/snippet}
  {#snippet tools()}
    <div class="student">
      <IconButton label={ClassNarrativeText.PREVIOUS_STUDENT} icon={ChevronLeft} variant={ButtonVariant.OUTLINE} disabled={around.previous === null} onclick={() => around.previous && onstudent(around.previous)} />
      <Select id="narrative-photo-student" label={ClassNarrativeText.PHOTOS_STUDENT} hideLabel options={photoStudentOptions(students)} value={studentId} onchange={onstudent} />
      <IconButton label={ClassNarrativeText.NEXT_STUDENT} icon={ChevronRight} variant={ButtonVariant.OUTLINE} disabled={around.next === null} onclick={() => around.next && onstudent(around.next)} />
    </div>
  {/snippet}
  {#snippet main()}
    <div class="body">
      {#if locked}<p class="muted">{ClassNarrativeText.PHOTOS_LOCKED}</p>{/if}
      {#if kind !== NarrativeKind.MONTHLY}
        <TabList id="narrative-photo-part" label={ClassNarrativeText.PHOTOS_TITLE} tabs={[{ value: MidPhotoPart.FORMAL, label: PhotosTodoText.FORMAL }, { value: MidPhotoPart.SIGNATURE, label: PhotosTodoText.SIGNATURE }]} value={photoPart} onchange={(value) => (photoPart = value)} />
      {/if}
      {#if studentId === ""}
        <p class="muted">{ClassNarrativeText.PHOTOS_NO_STUDENTS}</p>
      {:else}
        {#key `${key}:${studentId}:${photoPart}`}<NarrativeStudentPhotos state={narrativeState} {classId} {kind} {key} {studentId} part={kind === NarrativeKind.MONTHLY ? undefined : photoPart} />{/key}
      {/if}
    </div>
  {/snippet}
</NarrativeSheetFrame>

<style lang="scss">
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

  .body {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    padding: var(--space-5) var(--space-6) var(--space-6);
  }

  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
