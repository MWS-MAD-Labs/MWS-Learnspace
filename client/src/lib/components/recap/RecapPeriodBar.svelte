<script lang="ts">
  import { ChevronLeft, ChevronRight } from "@lucide/svelte";
  import { IconButton, SegmentedControl, Select, TextInput } from "#lib/components/ui/index.ts";
  import { RecapText } from "#lib/constants/copy.ts";
  import { InputType } from "#lib/constants/ui.ts";
  import type { RecapPeriodState } from "#lib/stores/recap-period.svelte.ts";
  import { RecapTab } from "#lib/utils/recap-period.ts";

  let { period, hideLabels = false }: { period: RecapPeriodState; hideLabels?: boolean } = $props();
</script>

<div class="bar">
  <SegmentedControl id="recap-period" legend={RecapText.PERIOD_LABEL} options={period.tabs} value={period.tab} hideLegend={hideLabels} onchange={(tab) => period.setTab(tab)} />

  {#if period.anchored}
    <div class="steps">
      <IconButton label={RecapText.PREVIOUS} icon={ChevronLeft} disabled={!period.canGoBack} onclick={() => period.shift(-1)} />
      <span class="label" title={period.periodTitle} aria-live="polite">{period.periodLabel}</span>
      <IconButton label={RecapText.NEXT} icon={ChevronRight} disabled={!period.canGoForward} onclick={() => period.shift(1)} />
    </div>
  {:else if period.tab === RecapTab.SEMESTER}
    <div class="semester">
      <Select id="recap-semester" label={RecapText.SEMESTER_PICK} hideLabel={hideLabels} options={period.semesterOptions} value={period.choice} onchange={(value) => period.setChoice(value)} />
    </div>
  {:else if period.tab === RecapTab.CUSTOM}
    <div class="range">
      <TextInput
        id="recap-from"
        label={RecapText.FROM_LABEL}
        hideLabel={hideLabels}
        type={InputType.DATE}
        min={period.year?.start_date}
        max={period.bounds?.today}
        value={period.customFrom}
        oninput={(value) => period.setFrom(value)}
      />
      <TextInput
        id="recap-to"
        label={RecapText.TO_LABEL}
        hideLabel={hideLabels}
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

  .semester {
    min-width: 14rem;
  }

  .steps,
  .range {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: var(--space-2);
  }

  .steps {
    align-items: center;
  }

  .label {
    min-width: 6rem;
    font-size: var(--text-sm);
    font-weight: 600;
    text-align: center;
  }
</style>
