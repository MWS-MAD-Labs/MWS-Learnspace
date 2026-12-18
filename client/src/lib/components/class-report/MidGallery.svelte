<script lang="ts">
  import { Trash2, Upload } from "@lucide/svelte";
  import IepPhotoCropper from "#lib/components/iep/IepPhotoCropper.svelte";
  import { Badge, Button, Dialog, IconButton } from "#lib/components/ui/index.ts";
  import { MidReportText } from "#lib/constants/class-report.ts";
  import { IepEvidenceText } from "#lib/constants/copy.ts";
  import { BadgeTone, ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import type { MidGalleryState } from "#lib/stores/mid-gallery.svelte.ts";
  import { ATTACHMENT_ACCEPT } from "#lib/utils/iep-attachments.ts";
  import { midSlotsLabel } from "#lib/utils/mid-report.ts";

  type Photo = { id: string; name: string };

  // The Gallery of an activity for a student: the photos added, and room for another while there is room. Others see the photos and nothing to change.
  // note: said when the photos are only shown here, such as where they are added.
  let { photos, photoState, src, editable, note = null }: { photos: readonly Photo[]; photoState: MidGalleryState; src: (photo: Photo) => string; editable: boolean; note?: string | null } = $props();

  const shown = $derived(photos);
  // The main photo holds one and is replaced by the next, so it is never full.
  const full = $derived(photoState.full);
  let over = $state(false);

  function drop(event: DragEvent) {
    event.preventDefault();
    over = false;
    if (photoState.canAdd && !full) photoState.choose(event.dataTransfer?.files?.[0] ?? null);
  }
</script>

<div class="photos">
  <header class="head">
    {#if !photoState.replacing}<Badge label={midSlotsLabel(photoState.total)} tone={full ? BadgeTone.WARNING : BadgeTone.NEUTRAL} dot={false} />{/if}
    {#if !editable && note}<span class="muted" role="note">{note}</span>{/if}
  </header>

  {#if shown.length === 0}
    <p class="muted">{MidReportText.PHOTO_NONE}</p>
  {:else}
    <ul class="grid" aria-label={MidReportText.GALLERY}>
      {#each shown as photo (photo.id)}
        <li class="photo">
          <img src={src(photo)} alt={photo.name} />
          <div class="bar">
            {#if editable}
              <IconButton label="{MidReportText.PHOTO_REMOVE}: {photo.name}" icon={Trash2} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} disabled={photoState.busy} onclick={() => photoState.remove(photo)} />
            {/if}
          </div>
        </li>
      {/each}
    </ul>
  {/if}

  {#if editable}
    {#if full}
      <p class="muted" role="status">{MidReportText.PHOTO_FULL}</p>
    {:else}
      {#key photoState.pickerKey}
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
          <input class="input" type="file" accept={ATTACHMENT_ACCEPT} aria-label={IepEvidenceText.ATTACH_CHOOSE} disabled={!photoState.canAdd} onchange={(event) => photoState.choose(event.currentTarget.files?.[0] ?? null)} />
          <span class="muted">{IepEvidenceText.ATTACH_RULES}</span>
          <span class="muted">{IepEvidenceText.ATTACH_SAVED_AS}</span>
        </label>
      {/key}
    {/if}
    {#if photoState.error && !photoState.crop.cropping}<p class="error" role="alert">{photoState.error}</p>{/if}
  {/if}
</div>

<Dialog id="mid-photo-crop-{photoState.key}" title={IepEvidenceText.CROP_TITLE} open={photoState.crop.cropping} onclose={() => photoState.cancelCrop()}>
  <IepPhotoCropper state={photoState.crop} />
  {#snippet footer()}
    <div class="pair">
      <Button label={IepEvidenceText.ATTACH_CANCEL} variant={ButtonVariant.OUTLINE} disabled={photoState.crop.busy || photoState.busy} onclick={() => photoState.cancelCrop()} />
      <Button label={IepEvidenceText.CROP_USE} loading={photoState.crop.busy || photoState.busy} disabled={photoState.error === IepEvidenceText.ATTACH_SMALL_ERROR} onclick={() => photoState.applyCrop()} />
    </div>
  {/snippet}
</Dialog>

<style lang="scss">
  .photos {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
  }

  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  // Small pictures to look at and handle, as many to a row as fit; the sheet shows them large. The main one is told by its mark and a border.
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(8.5rem, 1fr));
    gap: var(--space-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .photo {
    position: relative;
    overflow: hidden;
    border: 2px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-sunken);


    img {
      display: block;
      width: 100%;
      aspect-ratio: 4 / 3;
      object-fit: cover;
    }
  }

  .bar {
    position: absolute;
    inset: var(--space-2) var(--space-2) auto auto;
    display: flex;
    align-items: center;
    gap: var(--space-1);
    padding: var(--space-1);
    border-radius: var(--radius-md);
    background: color-mix(in srgb, var(--color-surface-card) 88%, transparent);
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
