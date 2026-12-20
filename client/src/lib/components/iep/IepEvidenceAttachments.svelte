<script lang="ts">
  import { Download, FileText } from "@lucide/svelte";
  import { onDestroy } from "svelte";
  import { Badge } from "#lib/components/ui/index.ts";
  import { iepAttachmentPath } from "#lib/constants/api.ts";
  import { appPath } from "#lib/utils/app-path.ts";
  import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
  import { IepEvidenceText } from "#lib/constants/copy.ts";
  import { BadgeTone } from "#lib/constants/ui.ts";
  import type { IepEvidenceWeekState } from "#lib/stores/iep-evidence.svelte.ts";
  import { formatFileSize, remainingSlots, slotsLabel } from "#lib/utils/iep-attachments.ts";
  import { shortDateLabel, todayIn } from "#lib/utils/school-date.ts";

  // The photos of a week, to look at and download. They are added in the Documentation of the week in the Plan tab.
  let { state: week }: { state: IepEvidenceWeekState } = $props();

  // The small pictures of the photos are read as the files come, and let go of when the page is left.
  $effect(() => {
    for (const file of week.attachments) void week.loadPreview(file);
  });
  onDestroy(() => week.releasePreviews());

  const full = $derived(remainingSlots(week.attachments.length) === 0);
</script>

<div class="files">
  <header class="head">
    <Badge label={slotsLabel(week.attachments.length)} tone={full ? BadgeTone.WARNING : BadgeTone.NEUTRAL} dot={false} />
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
            <a class="download" href={appPath(iepAttachmentPath(file.id))} download={file.name} aria-label="{IepEvidenceText.ATTACH_DOWNLOAD}: {file.name}" title={IepEvidenceText.ATTACH_DOWNLOAD}><Download size={16} aria-hidden="true" /></a>
          </div>
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style lang="scss">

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

  .muted {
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
</style>
