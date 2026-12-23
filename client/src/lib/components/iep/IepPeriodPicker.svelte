<script lang="ts">
  import type { Snippet } from "svelte";
  import { ActionsMenu, PeriodStepper } from "#lib/components/ui/index.ts";
  import { IepPeriodPickerText } from "#lib/constants/copy.ts";
  import { stepFrom, type PeriodRow } from "#lib/utils/iep-period-picker.ts";

  // The period a page is on, with arrows to the one before and after and the list of all behind its name, and where it stands beside it.
  // `steps` are the periods the arrows go through when they are more than the ones in the list, as the weeks of the year are.
  type Props = {
    id: string;
    label: string;
    rows: readonly PeriodRow[];
    steps?: readonly PeriodRow[];
    selected: string;
    previousLabel: string;
    nextLabel: string;
    onselect: (key: string) => void;
    before?: Snippet;
    after?: Snippet;
  };
  let { id, label, rows, steps = rows, selected, previousLabel, nextLabel, onselect, before, after }: Props = $props();

  const current = $derived(steps.find((row) => row.key === selected) ?? null);
  const previous = $derived(stepFrom(steps, selected, -1));
  const next = $derived(stepFrom(steps, selected, 1));
  const items = $derived(rows.map((row) => ({ label: row.label, hint: row.hint, title: row.title, disabled: row.disabled, current: row.key === selected, action: () => onselect(row.key) })));
</script>

{#if rows.length > 0}
  <div class="picker" role="group" aria-label={label}>
    {@render before?.()}
    <PeriodStepper {previousLabel} {nextLabel} canPrevious={previous !== null} canNext={next !== null} onprevious={() => previous !== null && onselect(previous)} onnext={() => next !== null && onselect(next)}>
      <ActionsMenu {id} label="{current?.label ?? label}. {IepPeriodPickerText.CHOOSE}" text={current?.label ?? label} {items} />
    </PeriodStepper>
    {#if current}<span class="status">{current.status}</span>{/if}
    {@render after?.()}
  </div>
{/if}

<style lang="scss">
  .picker {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);

    :global(.text-trigger) {
      min-height: 0;
      height: 100%;
      color: var(--color-text);
    }
  }

  .status {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
