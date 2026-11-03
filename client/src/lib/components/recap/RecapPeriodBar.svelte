<script lang="ts">
  import { ChevronLeft, ChevronRight } from "@lucide/svelte";
  import { IconButton, Select, TextInput } from "#lib/components/ui/index.ts";
  import { RecapText } from "#lib/constants/copy.ts";
  import { InputType } from "#lib/constants/ui.ts";
  import type { RecapPeriodState } from "#lib/stores/recap-period.svelte.ts";
  import { RecapChoice } from "#lib/utils/recap-period.ts";

  let { period, hideLabel = false }: { period: RecapPeriodState; hideLabel?: boolean } = $props();
</script>

<div class="bar">
  <div class="select">
    <Select
      id="recap-period"
      label={RecapText.PERIOD_LABEL}
      {hideLabel}
      options={period.options}
      value={period.choice}
      onchange={(value) => period.setChoice(value)}
    />
  </div>

  {#if period.anchored}
    <div class="steps">
      <IconButton label={RecapText.PREVIOUS} icon={ChevronLeft} disabled={!period.canGoBack} onclick={() => period.shift(-1)} />
      <span class="label" aria-live="polite">{period.periodLabel}</span>
      <IconButton label={RecapText.NEXT} icon={ChevronRight} disabled={!period.canGoForward} onclick={() => period.shift(1)} />
    </div>
  {:else if period.choice === RecapChoice.CUSTOM}
    <div class="range">
      <TextInput
        id="recap-from"
        label={RecapText.FROM_LABEL}
        type={InputType.DATE}
        min={period.year?.start_date}
        max={period.bounds?.today}
        value={period.customFrom}
        oninput={(value) => period.setFrom(value)}
      />
      <TextInput
        id="recap-to"
        label={RecapText.TO_LABEL}
        type={InputType.DATE}
        min={period.year?.start_date}
        max={period.bounds?.today}
        value={period.customTo}
        oninput={(value) => period.setTo(value)}
      />
    </div>
  {/if}
</div>

<style lang="scss">
  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: var(--space-4);
  }

  .select {
    min-width: 14rem;
  }

  .steps,
  .range {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: var(--space-2);
  }

  .label {
    align-self: center;
    font-size: var(--text-sm);
    font-weight: 600;
  }
</style>
