<script lang="ts">
  import type { Snippet } from "svelte";
  import { ChevronDown, ChevronRight } from "@lucide/svelte";
  import { IconButton } from "#lib/components/ui/index.ts";
  import { ClassNarrativeText } from "#lib/constants/class-narrative.ts";
  import { ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import { sectionStatus, type NarrativeSection } from "#lib/utils/class-narrative-sections.ts";

  // Every section of the narrative with where it stands (the dot) and who writes it: the way to open one.
  // `plain` is the list of a reader: the names alone, without the dot and the writer, which a reviewer does not act on; only a section still missing
  // what it needs keeps its red dot.
  // `expanded` and `ontoggle`: the levels of a subject are opened and closed from its Subject Summary. `extra`: a group kept in the list while it is empty
  // (with `empty` said under it, placed before the group `before`), with its action at the right of its name.
  type Extra = { group: string; empty: string; before?: string; action?: Snippet };
  type Props = { sections: readonly NarrativeSection[]; active: string; onpick: (key: string) => void; plain?: boolean; expanded?: ReadonlySet<string>; ontoggle?: (key: string) => void; extra?: Extra; defaultGroup?: string; defaultAction?: Snippet };
  let { sections, active, onpick, plain = false, expanded, ontoggle, extra, defaultGroup = ClassNarrativeText.SUBJECTS, defaultAction }: Props = $props();
  const extraEmpty = $derived(extra !== undefined && !sections.some((row) => row.group === extra.group));
  const extraAt = $derived(extra && extraEmpty ? sections.findIndex((row) => row.group === extra.before) : -1);
</script>

{#snippet extraHead(group: Extra)}
  <li class="group with-action"><span>{group.group}</span>{#if group.action}{@render group.action()}{/if}</li>
{/snippet}

{#snippet extraEmptyRows(group: Extra)}
  {@render extraHead(group)}
  <li class="empty">{group.empty}</li>
{/snippet}

<nav aria-label={ClassNarrativeText.SECTIONS} class:plain>
  <ul>
    {#each sections as row, index (row.key)}
      {@const status = sectionStatus(row)}
      {#if extra && index === extraAt}{@render extraEmptyRows(extra)}{/if}
      {#if row.group && row.group !== sections[index - 1]?.group}
        {#if extra && row.group === extra.group}{@render extraHead(extra)}{:else}<li class="group">{row.group}</li>{/if}
      {/if}
      {#if !row.group && sections[index - 1]?.group}<li class="group with-action"><span>{defaultGroup}</span>{#if defaultAction}{@render defaultAction()}{/if}</li>{/if}
      {@const open = row.children !== undefined && (expanded?.has(row.key) || sections[index + 1]?.parent === row.key)}
      <li class:toggles={row.children !== undefined && ontoggle} class:child={row.parent !== undefined}>
        <button type="button" class:active={row.key === active} aria-current={row.key === active ? "true" : undefined} title={row.hint} onclick={() => onpick(row.key)}>
          <span class="line">
            {#if (!plain || row.missing) && status.label}<span class="dot {status.tone}" role="img" title={status.label} aria-label={status.label}></span>{:else if !plain}<span class="dot {status.tone}" aria-hidden="true"></span>{/if}
            <span class="name">{row.label}</span>
            {#if row.count !== undefined}<span class="count">{row.count}</span>{/if}
          </span>
          {#if row.writer && !plain}<span class="writer">{row.writer}</span>{/if}
        </button>
        {#if row.children !== undefined && ontoggle}
          <span class="toggle"><IconButton label={open ? ClassNarrativeText.HIDE_LEVELS : ClassNarrativeText.SHOW_LEVELS} icon={open ? ChevronDown : ChevronRight} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} expanded={open} onclick={() => ontoggle(row.key)} /></span>
        {/if}
      </li>
    {/each}
    {#if defaultAction && !sections.some((row) => !row.group)}
      <li class="group with-action"><span>{defaultGroup}</span>{@render defaultAction()}</li>
    {/if}
    {#if extra && extraEmpty && extraAt === -1}{@render extraEmptyRows(extra)}{/if}
  </ul>
</nav>

<style lang="scss">
  ul {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  button {
    display: flex;
    flex-direction: column;
    gap: 2px;
    width: 100%;
    padding: var(--space-2) var(--space-3);
    border: 0;
    border-radius: var(--radius-md);
    background: none;
    color: var(--color-text);
    font: inherit;
    text-align: left;
    cursor: pointer;
    @include transition(background-color);

    &:hover,
    &.active {
      background: var(--color-accent);
    }

    &:focus-visible {
      @include focus-ring;
    }
  }

  .line {
    display: flex;
    align-items: center;
    gap: var(--space-3);
  }

  .group {
    padding: var(--space-4) var(--space-3) var(--space-1);
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-weight: 600;

    &:first-child {
      padding-top: 0;
    }
  }

  .toggles {
    position: relative;

    button {
      padding-right: calc(var(--space-3) + 2rem);
    }
  }

  .toggle {
    position: absolute;
    top: var(--space-1);
    right: var(--space-1);
  }

  .child button {
    padding-left: var(--space-6);
  }

  // The action sits in the right corner of the name of the group, in line with the toggles of the rows.
  .with-action {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    padding-right: var(--space-1);
    padding-bottom: 0;
  }

  .empty {
    padding: var(--space-1) var(--space-3);
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .count {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-variant-numeric: tabular-nums;
  }

  .name {
    flex: 1;
    min-width: 0;
    font-size: var(--text-sm);
    font-weight: 500;
  }

  .dot {
    flex: none;
    width: 0.5rem;
    height: 0.5rem;
    border-radius: 50%;
    background: var(--color-border-strong);

    &.success {
      background: var(--color-success);
    }

    &.warning {
      background: var(--color-warning);
    }

    &.danger {
      background: var(--color-danger);
    }
  }

  .plain {
    ul {
      gap: 2px;
    }

    button {
      justify-content: center;
      min-height: 2rem;
      padding: 0 var(--space-2);
    }

    .name {
      font-weight: 400;
    }

    .active .name {
      font-weight: 600;
    }

    .group {
      padding: var(--space-4) var(--space-2) var(--space-2);
    }
  }

  .writer {
    padding-left: calc(0.5rem + var(--space-3));
    overflow: hidden;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
