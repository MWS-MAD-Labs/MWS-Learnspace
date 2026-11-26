<script lang="ts">
  import { Trash2 } from "@lucide/svelte";
  import { tick } from "svelte";
  import AddRow from "#lib/components/iep-program/AddRow.svelte";
  import { IconButton } from "#lib/components/ui/index.ts";
  import { IepGoalPageText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import { pointsLength } from "#lib/utils/iep.ts";
  import { canAddPoint, withPointAdded, withPointChanged, withPointRemoved } from "#lib/utils/points.ts";

  // The points of a goal or its strategy, each a sentence or a short paragraph: a box that grows with what is written, its own count,
  // and under all of them how much of the column they use together.
  // Each can have its own most letters in a point, and a goal also shows how much of its column the points use together.
  // `plain` makes the label and the boxes look like the other fields of a form (a small label, boxes as big as a text area), for points that sit
  // among them.
  type Props = { id: string; label: string; points: readonly string[]; error?: string; pointMax?: number; showTotal?: boolean; plain?: boolean; onchange: (points: string[]) => void };

  let { id, label, points, error, pointMax = LIMITS.IEP_GOAL_POINT_MAX, showTotal = true, plain = false, onchange }: Props = $props();

  const grow = (element: HTMLTextAreaElement) => {
    element.style.height = "auto";
    element.style.height = `${element.scrollHeight}px`;
  };
  // Each box fits its text when it is drawn, as it is typed in, and when the text is put in from outside (a short term goal chosen).
  const fit = (element: HTMLTextAreaElement, _text: string) => {
    grow(element);
    return { update: () => grow(element) };
  };

  async function add() {
    if (!canAddPoint(points)) return;
    onchange(withPointAdded(points));
    await tick();
    document.getElementById(`${id}-${points.length}`)?.focus();
  }
</script>

<fieldset class="points" class:plain aria-describedby={error ? `${id}-error` : undefined}>
  <legend>{label} <span class="limit">{points.length}/{LIMITS.IEP_POINTS_MAX} {IepGoalPageText.POINTS}</span></legend>
  {#each points as point, index (index)}
    <div class="point-row">
      <div class="box">
        <textarea
          id="{id}-{index}"
          rows="2"
          aria-label="{label} {IepGoalPageText.POINT} {index + 1}"
          aria-invalid={error ? "true" : undefined}
          maxlength={pointMax}
          value={point}
          use:fit={point}
          oninput={(event) => {
            grow(event.currentTarget);
            onchange(withPointChanged(points, index, event.currentTarget.value, pointMax));
          }}
        ></textarea>
        <span class="count">{point.length}/{pointMax}</span>
      </div>
      {#if points.length > 1}
        <IconButton label="{IepGoalPageText.REMOVE_POINT} {index + 1}" icon={Trash2} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => onchange(withPointRemoved(points, index))} />
      {/if}
    </div>
  {/each}
  {#if canAddPoint(points)}
    <AddRow label={IepGoalPageText.ADD_POINT} onclick={add} />
  {/if}
  {#if showTotal}
    <p class="total" class:over={pointsLength(points) > LIMITS.IEP_TEXT_MAX}>{pointsLength(points)}/{LIMITS.IEP_TEXT_MAX}</p>
  {/if}
  {#if error}<p class="error" id="{id}-error" role="alert">{error}</p>{/if}
</fieldset>

<style lang="scss">
  .points {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }

  legend {
    padding: 0;
    margin-bottom: var(--space-2);
    font-size: var(--text-base);
    font-weight: 600;
  }

  .limit {
    margin-inline-start: var(--space-2);
    color: var(--color-text-muted);
    font-weight: 400;
  }

  // The label and the boxes of a text area, so the points read as one of the fields around them.
  .plain {
    legend {
      font-size: var(--text-sm);
      font-weight: 500;
      line-height: 1.3;
    }

    .limit {
      font-size: var(--text-xs);
    }

    textarea {
      min-height: 7.7rem;
      padding: var(--space-2) var(--space-3);
      line-height: normal;
    }
  }

  // Not named `row`: the sections of the weekly page style a `.row` of their own below them.
  .point-row {
    display: flex;
    align-items: flex-start;
    gap: var(--space-2);
  }

  .box {
    flex: 1 1 auto;
    min-width: 0;
  }

  textarea {
    box-sizing: border-box;
    display: block;
    width: 100%;
    min-height: 4.5rem;
    padding: var(--space-3);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
    box-shadow: var(--shadow-xs);
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-sm);
    line-height: 1.6;
    resize: none;
    overflow: hidden;
    @include transition(border-color, box-shadow);

    // The same border and focus as every other field.
    &:focus-visible {
      @include field-focus;
    }

    &[aria-invalid="true"] {
      border-color: var(--color-danger);
    }
  }

  .count {
    display: block;
    margin-top: var(--space-1);
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    text-align: right;
  }

  .total {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    text-align: right;

    &.over {
      color: var(--color-danger);
      font-weight: 600;
    }
  }

  .error {
    margin: 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }
</style>
