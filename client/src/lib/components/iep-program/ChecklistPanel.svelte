<script lang="ts">
  import { Plus, Trash2 } from "@lucide/svelte";
  import { Button, IconButton, TextInput } from "#lib/components/ui/index.ts";
  import { ButtonSize, ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import { IepProgramFieldText, IepProgramText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";

  // A framed panel with its name, how many are chosen, and either school options or teacher-written items.
  type Option = { value: string; label: string; retired: boolean };
  type Props = { id: string; legend: string; options: Option[]; values: readonly string[]; onchange: (values: string[]) => void; allowCustom?: boolean; addLabel?: string; placeholder?: string; removeLabel?: string };

  let { id, legend, options, values, onchange, allowCustom = false, addLabel = IepProgramText.ADD, placeholder = "", removeLabel = IepProgramText.REMOVE }: Props = $props();
  let newValue = $state("");

  const chosen = $derived(values.length);
  const total = $derived(options.length > 0 ? Math.max(options.length, values.length) : values.length);
  // The order of the list, so the choices never depend on the order of the clicks.
  const toggle = (value: string, checked: boolean) => {
    const custom = values.filter((item) => !options.some((option) => option.value === item));
    onchange([...custom, ...options.map((option) => option.value).filter((item) => (item === value ? checked : values.includes(item)))]);
  };
  const addCustom = () => {
    const value = newValue.trim();
    if (!allowCustom || value === "" || values.length >= LIMITS.IEP_PROGRAM_ITEMS_MAX || values.some((item) => item.toLowerCase() === value.toLowerCase())) return;
    onchange([...values, value]);
    newValue = "";
  };
  const removeCustom = (value: string) => onchange(values.filter((item) => item !== value));
</script>

<fieldset class="panel">
  <legend class="head"><span>{legend}</span><span class="count">{#if options.length > 0}{chosen} {IepProgramFieldText.SELECTED} {total}{:else}{chosen} {IepProgramText.SELECTED_COUNT}{/if}</span></legend>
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
  {/if}
  {#if allowCustom}
    <ul class="custom-list">
      {#each values as value, index (value)}
        <li>
          <div class="custom-choice">
            <span class="text">{value}</span>
            <IconButton label="{removeLabel} {index + 1}" icon={Trash2} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => removeCustom(value)} />
          </div>
        </li>
      {/each}
    </ul>
    <div class="add-custom">
      <TextInput id="{id}-new" label={addLabel} placeholder={placeholder} maxlength={LIMITS.IEP_PROGRAM_LABEL_MAX} bind:value={newValue} />
      <Button label={IepProgramText.ADD} size={ButtonSize.COMPACT} variant={ButtonVariant.OUTLINE} leading={Plus} disabled={!newValue.trim() || values.length >= LIMITS.IEP_PROGRAM_ITEMS_MAX} onclick={addCustom} />
    </div>
  {/if}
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

  .text {
    overflow-wrap: anywhere;
  }

  .custom-list {
    border-top: 1px solid var(--color-border-subtle);
  }

  .custom-choice {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    padding: var(--space-3) var(--space-4);
  }

  .add-custom {
    display: flex;
    align-items: end;
    gap: var(--space-3);
    padding: var(--space-3) var(--space-4);
    border-top: 1px solid var(--color-border-subtle);
  }

  .add-custom :global(.field) {
    flex: 1;
  }

  @media (max-width: 40rem) {
    .add-custom {
      flex-direction: column;
      align-items: stretch;
    }
  }
</style>
