<script lang="ts">
  import { Download, FileText, Trash2, Upload, X } from "@lucide/svelte";
  import { onDestroy } from "svelte";
  import { Badge, Button, Dialog, IconButton } from "#lib/components/ui/index.ts";
  import IepPhotoCropper from "./IepPhotoCropper.svelte";
  import RevisionMark from "./RevisionMark.svelte";
  import { iepAttachmentPath } from "#lib/constants/api.ts";
  import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
  import { IepEvidenceText, IepRevisionText } from "#lib/constants/copy.ts";
  import { IepRevisionTarget } from "#lib/constants/iep.ts";
  import { BadgeTone, ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import type { IepEvidenceWeekState } from "#lib/stores/iep-evidence.svelte.ts";
    import { ATTACHMENT_ACCEPT, formatFileSize, remainingSlots, slotsLabel } from "#lib/utils/iep-attachments.ts";
  import { shortDateLabel, todayIn } from "#lib/utils/school-date.ts";

  let { state: week }: { state: IepEvidenceWeekState } = $props();

  // Only the look of the box while a file is dragged over it; what was chosen lives in the state.
  let over = $state(false);

  // The small pictures of the photos added are read as the files come, and let go of when the page is left.
  $effect(() => {
    for (const file of week.attachments) void week.loadPreview(file);
  });
  onDestroy(() => week.releasePreviews());

  const full = $derived(remainingSlots(week.attachments.length) === 0);

  function drop(event: DragEvent) {
    event.preventDefault();
    over = false;
    if (week.canAttach && !full) week.choose(event.dataTransfer?.files?.[0] ?? null);
  }
</script>

<div class="files">
    <header class="head">
      <div class="title">
        <Badge label={slotsLabel(week.attachments.length)} tone={full ? BadgeTone.WARNING : BadgeTone.NEUTRAL} dot={false} />
      </div>
    </header>

    {#if week.attachments.length === 0}
      <p class="muted">{IepEvidenceText.ATTACHMENTS_NONE}</p>
    {:else}
      <ul class="list" aria-label={IepEvidenceText.ATTACHMENTS_LIST}>
        {#each week.attachments as file (file.id)}
          <li class="file">
            <div class="thumb" aria-hidden="true">
              {#if week.previews[file.id]}
                <img src={week.previews[file.id]} alt="" />
              {:else}
                <FileText size={22} />
              {/if}
            </div>
            <div class="info">
              <div class="what">
                <span class="name" title={file.name}>{file.name}</span>
                <span class="muted">{formatFileSize(file.size_bytes)}, {shortDateLabel(todayIn(SCHOOL_TIME_ZONE, new Date(file.created_at)))}, {file.uploaded_by.split("@")[0]}</span>
              </div>
              <a class="download" href={iepAttachmentPath(file.id)} download={file.name} aria-label="{IepEvidenceText.ATTACH_DOWNLOAD}: {file.name}" title={IepEvidenceText.ATTACH_DOWNLOAD}><Download size={16} aria-hidden="true" /></a>
              {#if file.can_delete}
                <IconButton label="{IepEvidenceText.ATTACH_REMOVE}: {file.name}" icon={Trash2} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} disabled={week.uploading || week.saving} onclick={() => week.removeAttachment(file)} />
              {/if}
            </div>
            <div class="revision"><RevisionMark target={IepRevisionTarget.PHOTO} refId={file.id} label="{IepRevisionText.FIELD_PHOTO}: {file.name}" /></div>
          </li>
        {/each}
      </ul>
    {/if}

    {#if week.canAttach}
      {#if full}
        <p class="full" role="status">{IepEvidenceText.ATTACH_FULL}</p>
      {:else}
        <div class="add">
          {#if week.chosen === null}
            {#key week.pickerKey}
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
                <span class="drop-text">{over ? IepEvidenceText.ATTACH_DROP_ACTIVE : IepEvidenceText.ATTACH_DROP}</span>
                <span class="pick">{IepEvidenceText.ATTACH_CHOOSE}</span>
                <input class="input" type="file" accept={ATTACHMENT_ACCEPT} aria-label={IepEvidenceText.ATTACH_CHOOSE} onchange={(event) => week.choose(event.currentTarget.files?.[0] ?? null)} />
                <span class="muted">{IepEvidenceText.ATTACH_RULES}</span>
                <span class="muted">{IepEvidenceText.ATTACH_SAVED_AS}</span>
              </label>
            {/key}
          {:else}
            <div class="chosen" aria-label={IepEvidenceText.ATTACH_CHOSEN}>
              <div class="tools">
                <IconButton label={IepEvidenceText.ATTACH_CANCEL} icon={X} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} disabled={week.uploading} onclick={() => week.choose(null)} />
              </div>
              <div class="thumb" aria-hidden={week.chosenPreview ? undefined : "true"}>
                {#if week.chosenPreview}
                  <img src={week.chosenPreview} alt={IepEvidenceText.ATTACH_PREVIEW} />
                {:else}
                  <FileText size={22} />
                {/if}
              </div>
              <div class="what">
                <span class="name" title={week.chosen.name}>{week.chosen.name}</span>
                <span class="muted">{formatFileSize(week.chosen.size)}</span>
              </div>
            </div>
          {/if}
          {#if week.attachError && !week.cropping}<p class="error" role="alert">{week.attachError}</p>{/if}
          {#if week.chosen !== null}
            <div class="confirm">
              <Button label={IepEvidenceText.ATTACH_ADD} loading={week.uploading} disabled={!week.canUpload} onclick={() => week.addAttachment()} />
            </div>
          {/if}
        </div>
      {/if}
    {/if}
</div>

<Dialog id="iep-photo-crop" title={IepEvidenceText.CROP_TITLE} open={week.cropping} onclose={() => week.cancelCrop()}>
  <IepPhotoCropper state={week} />
  {#snippet footer()}
    <div class="pair">
      <Button label={IepEvidenceText.ATTACH_CANCEL} variant={ButtonVariant.OUTLINE} disabled={week.cropBusy || week.uploading} onclick={() => week.cancelCrop()} />
      <Button label={IepEvidenceText.CROP_USE} loading={week.cropBusy || week.uploading} disabled={week.attachError === IepEvidenceText.ATTACH_SMALL_ERROR} onclick={() => week.applyCrop()} />
    </div>
  {/snippet}
</Dialog>

<style lang="scss">
  // Cancel on the left and Save on the right, the same size.
  .pair {
    display: grid;
    grid-template-columns: repeat(2, 7rem);
    gap: var(--space-2);

    :global(.button) {
      width: 100%;
      justify-content: center;
    }
  }

  .files {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  p {
    margin: 0;
  }

  .head {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  .title {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
  }

  .muted {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .error {
    color: var(--color-danger);
    font-size: var(--text-sm);
  }

  .full {
    padding: var(--space-3) var(--space-4);
    border-radius: var(--radius-md);
    background: var(--color-surface-sunken);
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .list {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  // One photo to a row: a small picture, the name and what is known of it, and the way to take it away.
  .file {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-3);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
  }

  .chosen {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-3);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
  }

  // What is said about the photo in a revision takes the row under it.
  .revision {
    flex: 1 1 100%;
    min-width: 0;

    &:empty {
      display: none;
    }
  }

  .info {
    display: flex;
    flex: 1 1 auto;
    align-items: center;
    gap: var(--space-2);
    min-width: 0;
  }

  // Every photo is kept 4:3, so they sit alike.
  .thumb {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: center;
    aspect-ratio: 4 / 3;
    overflow: hidden;
    border-radius: var(--radius-md);
    background: var(--color-surface-sunken);
    color: var(--color-text-muted);

    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
  }

  // What was chosen sits in the middle in the shape it is saved at, small, with the pencil and the cross in its corner.
  .chosen {
    position: relative;
    flex-direction: column;
    align-items: center;
    max-width: 20rem;
    margin-inline: auto;
    text-align: center;

    .thumb {
      width: 100%;
      max-width: 16rem;
    }

    .what {
      align-items: center;
      max-width: 100%;
    }

    .tools {
      position: absolute;
      top: var(--space-2);
      right: var(--space-2);
      z-index: 1;
      display: flex;
      gap: var(--space-1);
      border-radius: var(--radius-md);
      background: var(--color-surface-card);
    }
  }

  .file .thumb {
    width: 7rem;
  }

  .what {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    gap: var(--space-1);
    min-width: 0;
  }

  .name {
    overflow: hidden;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .download {
    display: inline-flex;
    padding: var(--space-2);
    color: var(--color-text);

    &:focus-visible {
      @include focus-ring;
    }
  }

  .add {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .drop {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-5, var(--space-4));
    border: 2px dashed var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
    color: var(--color-text);
    text-align: center;
    cursor: pointer;
    @include transition(border-color, background-color);

    &:hover,
    &.over,
    &:focus-within {
      border-color: var(--color-primary);
      background: var(--color-primary-soft);
    }

    .input {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      opacity: 0;
      cursor: pointer;
    }
  }

  .drop-text {
    font-size: var(--text-sm);
  }

  .pick {
    padding: var(--space-1) var(--space-4);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .confirm {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: var(--space-3);
  }
</style>
