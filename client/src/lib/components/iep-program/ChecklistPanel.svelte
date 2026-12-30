<script lang="ts">
  import type { Snippet } from "svelte";
  import { IepProgramFieldText, IepProgramText } from "#lib/constants/copy.ts";

  // A framed panel with its name, how many are chosen, and the options of the school. What belongs with them is under them, as `children`.
  type Option = { value: string; label: string; retired: boolean };
  type Props = { id: string; legend: string; options: Option[]; values: readonly string[]; onchange: (values: string[]) => void; children?: Snippet };

  let { id, legend, options, values, onchange, children }: Props = $props();

  const chosen = $derived(values.length);
  const total = $derived(Math.max(options.length, values.length));
  // The order of the list, so the choices never depend on the order of the clicks.
  const toggle = (value: string, checked: boolean) => {
    const custom = values.filter((item) => !options.some((option) => option.value === item));
    onchange([...custom, ...options.map((option) => option.value).filter((item) => (item === value ? checked : values.includes(item)))]);
  };
</script>

<fieldset class="panel">
  <legend class="head"><span>{legend}</span><span class="count">{chosen} {IepProgramFieldText.SELECTED} {total}</span></legend>
  {#if options.length > 0}
    <ul>
      {#each options as option, index (option.value)}
        <li>
          <label class="choice" for="{id}-{index}">
            <input id="{id}-{index}" type="checkbox" checked={values.includes(option.value)} onchange={(event) => toggle(option.value, event.currentTarget.checked)} />
            <span class="text">{option.retired ? `${option.label} (${IepProgramText.RETIRED})` : option.label}</span>
          </label>
        </li>
      {/each}
    </ul>
  {:else}
    <p class="empty">{IepProgramText.EMPTY_CHOICES}</p>
  {/if}
  {#if children}<div class="more">{@render children()}</div>{/if}
</fieldset>

<style lang="scss">
  .panel {
    display: flex;
    flex-direction: column;
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
    overflow: hidden;
  }

  .head {
    display: flex;
    float: left;
    width: 100%;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-3);
    box-sizing: border-box;
    padding: var(--space-3) var(--space-4);
    border-bottom: 1px solid var(--color-border-subtle);
    background: var(--color-surface-sunken);
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .count {
    color: var(--color-text-muted);
    font-weight: 400;
  }

  ul {
    clear: both;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    border-top: 1px solid var(--color-border-subtle);
    font-size: var(--text-sm);

    &:first-child {
      border-top: 0;
    }
  }

  .choice {
    display: flex;
    flex-direction: row;
    align-items: flex-start;
    gap: var(--space-3);
    padding: var(--space-3) var(--space-4);
    line-height: 1.5;
    cursor: pointer;

    &:hover {
      background: var(--color-surface-sunken);
    }

    input {
      flex: none;
      width: 1.05rem;
      height: 1.05rem;
      margin-top: 0.15rem;
      accent-color: var(--color-primary);
      cursor: pointer;
    }
  }

  .empty {
    clear: both;
    margin: 0;
    padding: var(--space-3) var(--space-4);
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .more {
    clear: both;
    padding: var(--space-3) var(--space-4) var(--space-4);
    border-top: 1px solid var(--color-border-subtle);
  }

  .text {
    overflow-wrap: anywhere;
  }
</style>
