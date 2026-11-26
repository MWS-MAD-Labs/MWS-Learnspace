<script lang="ts">
  import { ZoomIn, ZoomOut } from "@lucide/svelte";
  import { IconButton } from "#lib/components/ui/index.ts";
  import { IepEvidenceText } from "#lib/constants/copy.ts";
  import { ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import type { IepEvidenceWeekState } from "#lib/stores/iep-evidence.svelte.ts";
  import { cutLabel, frameStyle, outputLabel, ZOOM_STEP } from "#lib/utils/iep-photo-crop.ts";

  // The photo under a frame of the shape it is saved at: dragged to choose what stays, zoomed to come closer, never past what keeps it sharp.
  let { state: week }: { state: IepEvidenceWeekState } = $props();

  let frame = $state<HTMLDivElement>();
  let last: { x: number; y: number } | null = null;

  const style = $derived(week.cropNatural && week.cropView ? frameStyle(week.cropNatural, week.cropView) : null);
  const rect = $derived(week.cropRect);

  function down(event: PointerEvent) {
    last = { x: event.clientX, y: event.clientY };
    frame?.setPointerCapture(event.pointerId);
  }

  function move(event: PointerEvent) {
    if (!last || !frame) return;
    week.pan({ dx: event.clientX - last.x, dy: event.clientY - last.y }, frame.clientWidth);
    last = { x: event.clientX, y: event.clientY };
  }

  function up() {
    last = null;
  }

  function wheel(event: WheelEvent) {
    event.preventDefault();
    if (week.cropView) week.setZoom(week.cropView.zoom + (event.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP) / 2);
  }

  // The arrows move the photo by a small part of the frame.
  function key(event: KeyboardEvent) {
    const width = frame?.clientWidth ?? 0;
    const step = width / 20;
    const moves: Record<string, { dx: number; dy: number }> = { ArrowLeft: { dx: step, dy: 0 }, ArrowRight: { dx: -step, dy: 0 }, ArrowUp: { dx: 0, dy: step }, ArrowDown: { dx: 0, dy: -step } };
    const change = moves[event.key];
    if (!change) return;
    event.preventDefault();
    week.pan(change, width);
  }
</script>

{#if style && week.cropUrl && week.cropView}
  <div class="cropper">
    <p class="hint">{IepEvidenceText.CROP_HINT}</p>
    <!-- The photo is moved with the arrows too, so the frame takes the focus. -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
    <div
      bind:this={frame}
      class="frame"
      role="application"
      tabindex="0"
      aria-label={IepEvidenceText.CROP_FRAME}
      onpointerdown={down}
      onpointermove={move}
      onpointerup={up}
      onpointercancel={up}
      onwheel={wheel}
      onkeydown={key}
    >
      <img src={week.cropUrl} alt="" draggable="false" style:left="{style.left}%" style:top="{style.top}%" style:width="{style.width}%" style:height="{style.height}%" />
    </div>
    <div class="zoom">
      <IconButton label={IepEvidenceText.CROP_ZOOM_OUT} icon={ZoomOut} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} disabled={!week.canZoomOut} onclick={() => week.zoomOut()} />
      <input
        class="slider"
        type="range"
        aria-label={IepEvidenceText.CROP_ZOOM}
        min="1"
        max={week.cropMaxZoom}
        step="0.01"
        disabled={week.cropMaxZoom <= 1}
        value={week.cropView.zoom}
        oninput={(event) => week.setZoom(Number(event.currentTarget.value))}
      />
      <IconButton label={IepEvidenceText.CROP_ZOOM_IN} icon={ZoomIn} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} disabled={!week.canZoomIn} onclick={() => week.zoomIn()} />
    </div>
    <p class="result">
      {IepEvidenceText.CROP_SAVED_AT}
      {outputLabel()}
      {#if rect}<span class="cut">{IepEvidenceText.CROP_CUT_FROM} {cutLabel(rect)}</span>{/if}
      {#if !week.canZoomIn && week.cropView.zoom > 1}<span class="limit">{IepEvidenceText.CROP_LIMIT}</span>{/if}
    </p>
    {#if week.attachError}<p class="error" role="alert">{week.attachError}</p>{/if}
  </div>
{/if}

<style lang="scss">
  .cropper {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  p {
    margin: 0;
  }

  .hint,
  .result {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .error {
    color: var(--color-danger);
    font-size: var(--text-sm);
  }

  .limit,
  .cut {
    display: block;
    color: var(--color-text-muted);
  }

  // The frame is the shape every photo is saved at, so what is seen in it is what stays.
  .frame {
    position: relative;
    width: 100%;
    aspect-ratio: 4 / 3;
    overflow: hidden;
    border-radius: var(--radius-md);
    background: var(--color-surface-sunken);
    cursor: grab;
    touch-action: none;
    user-select: none;

    &:active {
      cursor: grabbing;
    }

    &:focus-visible {
      @include focus-ring;
    }

    img {
      position: absolute;
      max-width: none;
      pointer-events: none;
    }
  }

  .zoom {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }

  .slider {
    flex: 1;
    accent-color: var(--color-primary);
  }
</style>
