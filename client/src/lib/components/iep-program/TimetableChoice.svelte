<script lang="ts">
  import { IepProgramFieldText } from "#lib/constants/copy.ts";

  // The choice under a duration or a frequency that leaves it to the timetable of the school; one look for both.
  type Props = { id: string; checked: boolean; onchange: (checked: boolean) => void };

  let { id, checked, onchange }: Props = $props();
</script>

<div class="choice">
  <input {id} type="checkbox" {checked} onchange={(event) => onchange(event.currentTarget.checked)} />
  <label for={id}>{IepProgramFieldText.AS_TIMETABLE}</label>
</div>

<style lang="scss">
  .choice {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }

  input {
    flex: none;
    width: 1.05rem;
    height: 1.05rem;
    margin: 0;
    accent-color: var(--color-primary);
    cursor: pointer;
  }

  label {
    color: var(--color-text);
    font-size: var(--text-sm);
    font-weight: 400;
    cursor: pointer;
  }
</style>
