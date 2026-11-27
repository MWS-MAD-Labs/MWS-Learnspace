<script lang="ts">
  import { Circle, CircleAlert, CircleCheck, Clock, TriangleAlert } from "@lucide/svelte";
  import type { Component } from "svelte";
  import { Badge, Button } from "#lib/components/ui/index.ts";
  import { BadgeTone, ButtonSize, ButtonVariant } from "#lib/constants/ui.ts";
  import type { TrackStep } from "#lib/utils/delivery-track.ts";

  // The stops of a report on its way to the guardians, each with one word of where it stands; the same for every report that goes to them.
  // `onresend` is the way to mail again the guardians who did not get the email; it is on the stop of the email.
  let { steps, caption, resendLabel, onresend, resending = false }: { steps: TrackStep[]; caption: string; resendLabel: string; onresend?: () => void; resending?: boolean } = $props();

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

<ol class="track" aria-label={caption}>
  {#each steps as step (step.key)}
    {@const Icon = ICON[step.tone]}
    <li class="step {step.tone}">
      <div class="marker">
        <span class="icon"><Icon size={18} aria-hidden="true" /></span>
        <span class="line" aria-hidden="true"></span>
      </div>
      <div class="head">
        <p class="title">{step.title}</p>
        <!-- The way to put right a stop is in its own corner, and is there only when that stop is the one that went wrong. -->
        {#if step.key === "email" && onresend}
          <Button label={resendLabel} variant={ButtonVariant.LINK} size={ButtonSize.COMPACT} loading={resending} onclick={onresend} />
        {/if}
      </div>
      <Badge label={step.status} tone={step.tone} />
      {#if step.details.length > 0}
        <ul class="details">
          {#each step.details as line, index (index)}<li>{line}</li>{/each}
        </ul>
      {/if}
    </li>
  {/each}
</ol>

<style lang="scss">
  // A line of stops, each joined to the next, so it reads as a way with a place reached.
  .track {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr));
    gap: var(--space-4) var(--space-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .step {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-1);
    min-width: 0;
  }

  .marker {
    display: flex;
    align-items: center;
    align-self: stretch;
    gap: var(--space-2);
    margin-bottom: var(--space-1);
  }

  .icon {
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 2rem;
    height: 2rem;
    border-radius: 50%;
    background: var(--color-surface-sunken);
    color: var(--color-text-muted);
  }

  .line {
    flex: 1;
    height: 2px;
    border-radius: 1px;
    background: var(--color-border-subtle);
  }

  .step:last-child .line {
    visibility: hidden;
  }

  .success .icon {
    background: var(--color-success-soft);
    color: var(--color-success);
  }

  .danger .icon {
    background: var(--color-danger-soft);
    color: var(--color-danger);
  }

  .warning .icon {
    background: var(--color-warning-soft);
    color: var(--color-warning);
  }

  .info .icon {
    background: var(--color-info-soft);
    color: var(--color-info);
  }

  p {
    margin: 0;
  }

  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    align-self: stretch;
  }

  .title {
    font-weight: 600;
    font-size: var(--text-sm);
  }

  .details {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    margin: 0;
    padding-inline-start: var(--space-4);
    color: var(--color-text-muted);
    font-size: var(--text-sm);
    overflow-wrap: anywhere;
  }
</style>
