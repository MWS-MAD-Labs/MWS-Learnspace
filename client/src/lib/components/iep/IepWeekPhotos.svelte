<script lang="ts">
  import { Trash2, Upload } from "@lucide/svelte";
  import { untrack } from "svelte";
  import IepPhotoCropper from "./IepPhotoCropper.svelte";
  import { Button, Dialog, ErrorState, IconButton, InlineLoader, ListPopover, MultiSelect } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepEvidenceText, IepWeekPhotosText } from "#lib/constants/copy.ts";
  import { ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import { IepWeekPhotosState } from "#lib/stores/iep-week-photos.svelte.ts";
  import { ATTACHMENT_ACCEPT } from "#lib/utils/iep-attachments.ts";
  import { studentIdsOf } from "#lib/utils/iep-week-photos.ts";

  // The photos of the week, added once for the students they are about: all of them by default, or the ones picked. A photo can be given to more
  // students or taken from some. Every student needs one before the week is sent.
  let { week, students, onchange }: { week: string; students: { id: string; full_name: string; locked: boolean }[]; onchange?: () => void } = $props();

  const photos = new IepWeekPhotosState(() => students);
  $effect(() => {
    const current = week;
    untrack(() => void photos.load(current));
  });
  $effect(() => () => photos.release());

  const options = $derived(photos.open.map((student) => ({ value: student.id, label: student.full_name })));
  let over = $state(false);

  function drop(event: DragEvent) {
    event.preventDefault();
    over = false;
    if (photos.canChoose) photos.choose(event.dataTransfer?.files?.[0] ?? null);
  }

  // The table of the week counts the photos, so it is told when they changed.
  let seen = $state(0);
  $effect(() => {
    const now = photos.photos.reduce((sum, photo) => sum + photo.students.length, 0);
    untrack(() => {
      if (seen !== now) {
        seen = now;
        onchange?.();
      }
    });
  });
</script>

<section class="photos" aria-label={IepWeekPhotosText.TITLE}>
  <h2>{IepWeekPhotosText.TITLE}</h2>
  {#if photos.status === LoadStatus.LOADING}
    <InlineLoader label={IepWeekPhotosText.LOADING} />
  {:else if photos.status !== LoadStatus.OK}
    <ErrorState title={IepWeekPhotosText.FAILED} onretry={() => void photos.load(week)} />
  {:else}
    {#if photos.photos.length > 0}
      <ul class="grid" aria-label={IepWeekPhotosText.LIST}>
        {#each photos.photos as photo (photo.key)}
          <li class="photo">
            <div class="frame">
              {#if photos.previews[photo.key]}<img src={photos.previews[photo.key]} alt={photo.name} />{/if}
              {#if !photos.closed}<div class="bar">
                <IconButton label="{IepWeekPhotosText.REMOVE}: {photo.name}" icon={Trash2} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} disabled={photos.busy} onclick={() => void photos.remove(photo)} />
              </div>{/if}
            </div>
            {#if photos.closed}
              {@const named = students.filter((student) => studentIdsOf(photo).includes(student.id))}
              {#if named.length <= 1}
                <p class="muted">{named[0]?.full_name ?? ""}</p>
              {:else}
                <ListPopover id="week-photo-{photo.key}-students" label="{named.length} {IepWeekPhotosText.STUDENTS}" dialogLabel="{IepWeekPhotosText.STUDENTS}: {photo.name}" groups={[{ items: named.map((student) => ({ label: student.full_name })) }]} />
              {/if}
            {:else}
            <MultiSelect id="week-photo-{photo.key}" label="{IepWeekPhotosText.STUDENTS}: {photo.name}" hideLabel options={options} values={studentIdsOf(photo)} placeholder={IepWeekPhotosText.PICK} manyLabel={IepWeekPhotosText.STUDENTS} disabled={photos.busy} onchange={(ids) => void photos.retag(photo, ids)} />
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
    {#if photos.open.length > 0}
      {#if photos.full.length > 0}<p class="muted" role="status">{IepWeekPhotosText.FULL}</p>{/if}
      {#if photos.staged}
        <div class="staged" aria-label={IepWeekPhotosText.STAGED}>
          <div class="frame">{#if photos.staged.url}<img src={photos.staged.url} alt={IepWeekPhotosText.STAGED} />{/if}</div>
          <MultiSelect id="week-photo-staged" label={IepWeekPhotosText.STUDENTS} options={options} values={photos.stagedIds} placeholder={IepWeekPhotosText.PICK} manyLabel={IepWeekPhotosText.STUDENTS} disabled={photos.busy} onchange={(ids) => photos.stageStudents(ids)} />
          <div class="pair">
            <Button label={IepWeekPhotosText.DISCARD} variant={ButtonVariant.OUTLINE} disabled={photos.busy} onclick={() => photos.discardStaged()} />
            <Button label={IepWeekPhotosText.ADD} loading={photos.busy} disabled={!photos.canAddStaged} onclick={() => void photos.add()} />
          </div>
        </div>
      {:else}
      {#key photos.pickerKey}
        <label
          class="drop"
          class:over
          ondragover={(event) => {
            event.preventDefault();
            over = true;
          }}
          ondragleave={() => (over = false)}
          ondrop={drop}
        >
          <Upload size={22} aria-hidden="true" />
          <span>{over ? IepEvidenceText.ATTACH_DROP_ACTIVE : IepEvidenceText.ATTACH_DROP}</span>
          <span class="pick">{IepEvidenceText.ATTACH_CHOOSE}</span>
          <input class="input" type="file" accept={ATTACHMENT_ACCEPT} aria-label={IepEvidenceText.ATTACH_CHOOSE} disabled={!photos.canChoose} onchange={(event) => photos.choose(event.currentTarget.files?.[0] ?? null)} />
          <span class="muted">{IepEvidenceText.ATTACH_RULES}</span>
          <span class="muted">{IepEvidenceText.ATTACH_SAVED_AS}</span>
        </label>
      {/key}
      {/if}
      {#if photos.error && !photos.crop.cropping}<p class="error" role="alert">{photos.error}</p>{/if}
    {/if}
  {/if}
</section>

<Dialog id="week-photo-crop" title={IepEvidenceText.CROP_TITLE} open={photos.crop.cropping} onclose={() => photos.cancelCrop()}>
  <IepPhotoCropper state={photos.crop} />
  {#snippet footer()}
    <div class="pair">
      <Button label={IepEvidenceText.ATTACH_CANCEL} variant={ButtonVariant.OUTLINE} disabled={photos.crop.busy || photos.busy} onclick={() => photos.cancelCrop()} />
      <Button label={IepEvidenceText.CROP_USE} loading={photos.crop.busy} disabled={photos.error === IepEvidenceText.ATTACH_SMALL_ERROR} onclick={() => photos.applyCrop()} />
    </div>
  {/snippet}
</Dialog>

<style lang="scss">
  .photos {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding-top: var(--space-4);
    border-top: 1px solid var(--color-border-subtle);
  }

  h2 {
    margin: 0;
    font-family: var(--font-heading);
    font-size: var(--text-lg);
  }

  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }


  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr));
    gap: var(--space-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .photo {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .frame {
    position: relative;
    overflow: hidden;
    border: 2px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-sunken);
    aspect-ratio: 4 / 3;

    img {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
  }

  .bar {
    position: absolute;
    inset: var(--space-2) var(--space-2) auto auto;
    padding: var(--space-1);
    border-radius: var(--radius-md);
    background: color-mix(in srgb, var(--color-surface-card) 88%, transparent);
  }

  .staged {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    max-width: 14rem;
  }

  .drop {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-1);
    padding: var(--space-4);
    border: 1px dashed var(--color-border-strong);
    border-radius: var(--radius-md);
    text-align: center;
    cursor: pointer;

    &.over {
      border-color: var(--color-primary);
      background: var(--color-primary-soft);
    }
  }

  .pick {
    color: var(--color-primary);
    font-weight: 600;
  }

  .input {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    opacity: 0;
    cursor: pointer;
  }

  .error {
    margin: 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }

  .pair {
    display: grid;
    grid-template-columns: repeat(2, 7rem);
    gap: var(--space-2);
  }
</style>
