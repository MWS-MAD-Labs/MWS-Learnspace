<script lang="ts">
  import { Circle, CircleAlert, CircleCheck, Clock, TriangleAlert } from "@lucide/svelte";
  import type { Component } from "svelte";
  import { Badge } from "#lib/components/ui/index.ts";
  import { IepDeliveryText } from "#lib/constants/copy.ts";
  import { BadgeTone } from "#lib/constants/ui.ts";
  import type { TrackStep } from "#lib/utils/iep-report-timeline.ts";

  // The stops of the report on its way to the guardians, each with one word of where it stands.
  let { steps }: { steps: TrackStep[] } = $props();

  const ICON: Record<BadgeTone, Component> = {
    [BadgeTone.SUCCESS]: CircleCheck,
    [BadgeTone.DANGER]: CircleAlert,
    [BadgeTone.WARNING]: TriangleAlert,
    [BadgeTone.INFO]: Clock,
    [BadgeTone.NEUTRAL]: Circle,
    [BadgeTone.PRIMARY]: Circle,
    [BadgeTone.ACCENT]: CircleCheck,
  };
</script>

<ol class="track" aria-label={IepDeliveryText.TRACK_CAPTION}>
  {#each steps as step (step.key)}
    {@const Icon = ICON[step.tone]}
    <li class="step {step.tone}">
      <span class="icon"><Icon size={18} aria-hidden="true" /></span>
      <div class="body">
        <p class="title">{step.title}</p>
        <Badge label={step.status} tone={step.tone} />
        {#if step.detail}<p class="detail">{step.detail}</p>{/if}
      </div>
    </li>
  {/each}
</ol>

<style lang="scss">
  .track {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr));
    gap: var(--space-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .step {
    display: flex;
    gap: var(--space-2);
    padding: var(--space-3);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-sunken);
  }

  .icon {
    display: inline-flex;
    padding-top: 2px;
    color: var(--color-text-muted);
  }

  .success .icon {
    color: var(--color-success);
  }

  .danger .icon {
    color: var(--color-danger);
  }

  .warning .icon {
    color: var(--color-warning);
  }

  .info .icon {
    color: var(--color-info);
  }

  .body {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-1);
    min-width: 0;
  }

  p {
    margin: 0;
  }

  .title {
    font-weight: 600;
    font-size: var(--text-sm);
  }

  .detail {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
    overflow-wrap: anywhere;
  }
</style>
