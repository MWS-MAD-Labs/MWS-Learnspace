<script lang="ts">
  import { SwitchSize } from "#lib/constants/ui.ts";

  // An on and off switch for a setting that takes effect at once. The text beside it says what it is, and the one next to
  // that says which way it is set.
  // `stateFirst` is for a switch on a card that names the setting itself: only the state is said, before the switch, green when on.
  type Props = { id: string; label: string; checked: boolean; stateLabel?: string; stateFirst?: boolean; disabled?: boolean; size?: SwitchSize; onchange?: (checked: boolean) => void };

  let { id, label, checked, stateLabel, stateFirst = false, disabled = false, size = SwitchSize.DEFAULT, onchange }: Props = $props();
</script>

<div class="switch {size}">
  {#if stateFirst && stateLabel}<span class="state-first" class:on={checked}>{stateLabel}</span>{/if}
  <button {id} type="button" role="switch" aria-checked={checked} aria-label={label} {disabled} class:on={checked} onclick={() => onchange?.(!checked)}>
    <span class="thumb" aria-hidden="true"></span>
  </button>
  {#if !stateFirst}
    <span class="text">
      <span class="label">{label}</span>
      {#if stateLabel}<span class="state">{stateLabel}</span>{/if}
    </span>
  {/if}
</div>

<style lang="scss">
  .switch {
    display: inline-flex;
    align-items: center;
    gap: var(--space-3);
  }

  // A smaller switch for a choice under a field: the text is not bold.
  .compact {
    gap: var(--space-2);

    button {
      width: 2.1rem;
      height: 1.2rem;
    }

    .thumb {
      left: 0.15rem;
      width: 0.8rem;
      height: 0.8rem;
    }

    button.on .thumb {
      left: 1.05rem;
    }

    .label {
      font-size: var(--text-sm);
      font-weight: 400;
    }
  }

  button {
    position: relative;
    flex: none;
    width: 2.75rem;
    height: 1.5rem;
    padding: 0;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-full);
    background: var(--color-surface-sunken);
    cursor: pointer;
    @include transition(background-color, border-color);

    &.on {
      border-color: var(--color-primary);
      background: var(--color-primary);
    }

    &:focus-visible {
      @include field-focus;
    }

    &:disabled {
      cursor: not-allowed;
      opacity: 0.5;
    }
  }

  .thumb {
    position: absolute;
    top: 50%;
    left: 0.1875rem;
    width: 1.0625rem;
    height: 1.0625rem;
    border-radius: var(--radius-full);
    background: var(--color-surface-card);
    box-shadow: var(--shadow-xs);
    transform: translateY(-50%);
    @include transition(left);
  }

  button.on .thumb {
    left: 1.5rem;
  }

  .text {
    display: flex;
    flex-direction: column;
  }

  .label {
    font-weight: 600;
  }

  .state {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .state-first {
    color: var(--color-text-muted);
    font-weight: 500;

    &.on {
      color: var(--color-success);
    }
  }
</style>
