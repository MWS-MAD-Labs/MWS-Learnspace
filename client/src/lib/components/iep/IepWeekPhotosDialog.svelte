<script lang="ts">
  import { onDestroy } from "svelte";
  import { Button, Dialog, ErrorState, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepWeekSendText } from "#lib/constants/copy.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { IepEvidenceWeekState } from "#lib/stores/iep-evidence.svelte.ts";
  import type { IepWeekSendRow } from "#lib/validation/iep.ts";
  import IepEvidenceAttachments from "./IepEvidenceAttachments.svelte";

  // The photos of the week of one student, added here before the week is sent; the coordinator sees them before deciding. Photos can be
  // added while the week is open for writing, as on the page of the student.
  let { row, week, onclose }: { row: IepWeekSendRow | null; week: string; onclose: () => void } = $props();

  let photos = $state<IepEvidenceWeekState | null>(null);
  $effect(() => {
    const current = row;
    const found = current ? new IepEvidenceWeekState(current.plan_id, schoolToday) : null;
    photos = found;
    if (found) void found.load(week);
    return () => found?.releasePreviews();
  });
  onDestroy(() => photos?.releasePreviews());
</script>

<Dialog id="iep-week-photos" title={row ? `${IepWeekSendText.PHOTOS_OF}: ${row.student.full_name}` : IepWeekSendText.PHOTOS_OF} open={row !== null} onclose={onclose}>
  {#if photos}
    {#if photos.status === LoadStatus.LOADING}
      <InlineLoader label={IepWeekSendText.PHOTOS_LOADING} />
    {:else if photos.status !== LoadStatus.OK}
      <ErrorState title={IepWeekSendText.PHOTOS_FAILED} onretry={() => void photos?.load(week)} />
    {:else}
      <IepEvidenceAttachments state={photos} readonly />
    {/if}
  {/if}
  {#snippet footer()}
    <Button label={IepWeekSendText.CLOSE} variant={ButtonVariant.OUTLINE} onclick={onclose} />
  {/snippet}
</Dialog>
