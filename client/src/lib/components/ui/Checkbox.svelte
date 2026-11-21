<script lang="ts">
  type Props = {
    id: string;
    label: string;
    checked?: boolean;
    indeterminate?: boolean;
    disabled?: boolean;
    // The label stays for screen readers when the checkbox sits in a table column with its own heading.
    hideLabel?: boolean;
    // A round box instead of a square one.
    round?: boolean;
    onchange?: (checked: boolean) => void;
  };

  let { id, label, checked = false, indeterminate = false, disabled = false, hideLabel = false, round = false, onchange }: Props = $props();
</script>

<label class="checkbox" for={id}>
  <input
    {id}
    type="checkbox"
    {checked}
    {disabled}
    aria-checked={indeterminate ? "mixed" : checked}
    onchange={(event) => onchange?.(event.currentTarget.checked)}
  />
  <span class="box" class:mixed={indeterminate} class:round aria-hidden="true"></span>
  <span class="label" class:hidden={hideLabel}>{label}</span>
</label>

<style lang="scss">
  .checkbox {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    cursor: pointer;
  }

  .label.hidden {
    @include visually-hidden;
  }

  input {
    position: absolute;
    width: 1px;
    height: 1px;
    opacity: 0;
  }

  .box {
    display: grid;
    width: 1rem;
    height: 1rem;
    place-items: center;
    border: 1px solid var(--color-border-strong);
    border-radius: var(--radius-sm);
    background: var(--color-surface-card);
  }

  .box.round {
    border-radius: var(--radius-full);
  }

  input:checked + .box,
  .box.mixed {
    border-color: var(--color-primary);
    background: var(--color-primary);
  }

  input:checked + .box::after {
    width: 0.25rem;
    height: 0.5rem;
    border: solid var(--color-text-inverse);
    border-width: 0 2px 2px 0;
    content: "";
    transform: rotate(45deg);
  }

  .box.mixed::after {
    width: 0.5rem;
    height: 2px;
    background: var(--color-text-inverse);
    content: "";
  }

  input:focus-visible + .box {
    @include focus-ring;
  }

  input:disabled + .box {
    border-color: var(--color-border-subtle);
    background: var(--color-disabled);
  }

  .label {
    @include visually-hidden;
  }
</style>
