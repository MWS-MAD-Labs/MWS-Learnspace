<script lang="ts">
  import { Plus, X } from "@lucide/svelte";
  import { tick, type Snippet } from "svelte";
  import { PointsText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import { canAddPoint, canRemovePoint, enterAddsPoint, withPointAdded, withPointChanged, withPointRemoved } from "#lib/utils/points.ts";
    import IconButton from "./IconButton.svelte";
  import TextInput from "./TextInput.svelte";

  // The most points and the most letters in one point: those of an IEP, unless a list has its own.
  type Props = { id: string; label: string; points: readonly string[]; error?: string; max?: number; pointMax?: number; onchange: (points: string[]) => void; action?: Snippet };

  let { id, label, points, error, max = LIMITS.IEP_POINTS_MAX, pointMax = LIMITS.IEP_POINT_MAX, onchange, action }: Props = $props();

  async function add() {
    if (!canAddPoint(points, max)) return;
    onchange(withPointAdded(points, max));
    await tick();
    document.getElementById(`${id}-${points.length}`)?.focus();
  }
</script>

<!-- Enter in a row makes the next one; the form is saved with its button. -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<fieldset
  class="points"
  onkeydown={(event) => {
    if (enterAddsPoint(event.key, points, max) && event.target instanceof HTMLInputElement) {
      event.preventDefault();
      void add();
    }
  }}
>
  <legend>
    <span class="title">{label} <span class="limit">{points.length}/{max}</span></span>
    <span class="tools">
    {@render action?.()}
    <IconButton label="{PointsText.REMOVE} {label}" icon={X} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} disabled={!canRemovePoint(points)} onclick={() => onchange(withPointRemoved(points, points.length - 1))} />
    <IconButton label="{PointsText.ADD} {label}" icon={Plus} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} disabled={!canAddPoint(points, max)} onclick={add} />
    </span>
  </legend>
  {#each points as point, index (index)}
    <div class="row">
      <div class="input">
        <TextInput
          id="{id}-{index}"
          label="{label} {PointsText.POINT} {index + 1}"
          hideLabel
          value={point}
          maxlength={pointMax}
          showCount
          error={index === 0 ? error : undefined}
          oninput={(value) => onchange(withPointChanged(points, index, value, pointMax))}
        />
      </div>
    </div>
  {/each}
</fieldset>

<style lang="scss">
  .points {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }

  legend {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    width: 100%;
    padding: 0;
    margin-bottom: var(--space-2);
  }

  .title {
    font-size: var(--text-sm);
    font-weight: 500;
    line-height: 1;
  }

  .row {
    display: flex;
    align-items: flex-start;
    gap: var(--space-2);
  }

  .input {
    flex: 1 1 auto;
    min-width: 0;
  }

  .tools {
    display: flex;
    flex: none;
    gap: var(--space-1);
  }

  .limit {
    margin-left: var(--space-2);
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-weight: 400;
  }

</style>
