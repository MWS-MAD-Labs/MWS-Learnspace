<script lang="ts">
  import type { Snippet } from "svelte";

  // What the sheets of the narrative share: the kicker and the title with the month, a bar with the tools on the left and the actions on the right,
  // then the work and a panel beside it (under it on a narrow screen).
  let { id, kicker, title, month, tools, actions, main, panel }: { id: string; kicker: string; title: string; month: string; tools?: Snippet; actions?: Snippet; main: Snippet; panel?: Snippet } = $props();
</script>

<section class="sheet" aria-labelledby={id}>
  <header class="head">
    <p class="kicker">{kicker}</p>
    <h2 {id}>{title} <span class="month">{month}</span></h2>
  </header>
  <div class="bar">
    <div class="tools">{@render tools?.()}</div>
    <div class="actions">{@render actions?.()}</div>
  </div>
  <div class="body" class:single={!panel}>
    <div class="main">{@render main()}</div>
    {#if panel}<div class="panel">{@render panel()}</div>{/if}
  </div>
</section>

<style lang="scss">
  .sheet {
    display: flex;
    flex-direction: column;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-lg);
    background: var(--color-surface);
  }

  .head {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    padding: var(--space-6) var(--space-6) var(--space-4);
  }

  .kicker {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  h2 {
    margin: 0;
    font-size: var(--text-2xl);
    font-weight: 600;
  }

  .month {
    color: var(--color-text-placeholder);
    font-weight: 400;
  }

  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    padding: var(--space-3) var(--space-6);
    border-top: 1px solid var(--color-border-subtle);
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
  }

  .body {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 20rem;
    border-top: 1px solid var(--color-border-subtle);

    &.single {
      grid-template-columns: minmax(0, 1fr);
    }

    @include below-desktop {
      grid-template-columns: minmax(0, 1fr);
    }
  }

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
