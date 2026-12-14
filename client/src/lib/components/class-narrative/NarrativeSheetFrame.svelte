<script lang="ts">
  import type { Snippet } from "svelte";
  import { Badge } from "#lib/components/ui/index.ts";
  import type { BadgeTone } from "#lib/constants/ui.ts";

  // One section of the narrative inside the workspace card: the kicker and the title with the month, what may be done with it at the right, a row of
  // tools when there are any, then the body and an optional panel beside it.
  // `tabRow` sits under the title inside the head, for sub tabs of the section.
  let { id, kicker, title, month, status, tools, tabRow, actions, main, panel }: { id: string; kicker: string; title: string; month: string; status?: { label: string; tone: BadgeTone }; tools?: Snippet; tabRow?: Snippet; actions?: Snippet; main: Snippet; panel?: Snippet } = $props();
</script>

<section class="sheet" aria-labelledby={id}>
  <header class="head">
    <div class="titles">
      <p class="kicker">{kicker}</p>
      <h2 {id}>{title} <span class="month">{month}</span>{#if status}<span class="status"><Badge label={status.label} tone={status.tone} /></span>{/if}</h2>
    </div>
    {#if actions}<div class="actions">{@render actions()}</div>{/if}
    {#if tabRow}<div class="tab-row">{@render tabRow()}</div>{/if}
  </header>
  {#if tools}<div class="tools">{@render tools()}</div>{/if}
  <div class="body" class:single={!panel}>
    <div class="main">{@render main()}</div>
    {#if panel}<div class="panel">{@render panel()}</div>{/if}
  </div>
</section>

<style lang="scss">
  .sheet {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: var(--space-3) var(--space-4);
    min-width: 0;
    padding: var(--space-5) var(--space-6) var(--space-4);
    border-bottom: 1px solid var(--color-border-subtle);
  }

  .tab-row {
    flex: 1 1 100%;
    min-width: 0;
    margin-bottom: calc(-1 * var(--space-4) - 1px);

    :global([role="tablist"]) {
      border-bottom: 0;
    }
  }

  .titles {
    flex: 1 1 18rem;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  .kicker {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }

  h2 {
    margin: 0;
    font-size: var(--text-xl);
    font-weight: 600;
  }

  .month {
    color: var(--color-text-placeholder);
    font-weight: 400;
  }

  .status {
    display: inline-flex;
    margin-left: var(--space-2);
    font-family: var(--font-body);
    vertical-align: 0.1875rem;
  }

  .actions {
    flex: none;
  }

  .tools,
  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
  }

  .tools {
    gap: var(--space-4);
    padding: var(--space-3) var(--space-6);
    border-bottom: 1px solid var(--color-border-subtle);
  }

  .body {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(16rem, 20rem);
    min-width: 0;

    &.single {
      grid-template-columns: minmax(0, 1fr);
    }

    @include below-desktop {
      grid-template-columns: minmax(0, 1fr);
    }

    @container (max-width: 52rem) {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  .sheet { container-type: inline-size; }

  .main {
    min-width: 0;
  }

  .panel {
    min-width: 0;
    border-left: 1px solid var(--color-border-subtle);

    @include below-desktop {
      border-top: 1px solid var(--color-border-subtle);
      border-left: 0;
    }
  }
</style>
