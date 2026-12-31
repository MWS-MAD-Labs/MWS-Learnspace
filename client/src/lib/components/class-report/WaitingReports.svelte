<script lang="ts">
  import { goto } from "$app/navigation";
  import { Badge, Button, Panel } from "#lib/components/ui/index.ts";
  import { WaitingReportsText } from "#lib/constants/class-report.ts";
  import { ButtonSize, PanelHeading } from "#lib/constants/ui.ts";
  import type { WaitingReportsState } from "#lib/stores/waiting-reports.svelte.ts";

  let { waiting }: { waiting: WaitingReportsState } = $props();
</script>

{#if waiting.rows.length > 0}
  <Panel title={WaitingReportsText.TITLE} heading={PanelHeading.SECTION} meta={String(waiting.rows.length)} flush>
    <ul class="list" aria-label={WaitingReportsText.TITLE}>
      {#each waiting.rows as row (row.key)}
        <li class="row">
          <div class="what">
            <span class="name">{row.title}</span>
            <span class="detail">{row.detail}</span>
          </div>
          <div class="act">
            <Badge label={row.badge} tone={row.tone} />
            <Button label={row.action} ariaLabel="{row.action} {row.title}, {row.detail}" size={ButtonSize.COMPACT} variant={row.variant} onclick={() => void goto(row.href)} />
          </div>
        </li>
      {/each}
    </ul>
  </Panel>
{/if}

<style lang="scss">
  .list {
    max-height: 25rem;
    margin: 0;
    padding: 0;
    overflow-y: auto;
    list-style: none;
  }

  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2) var(--space-3);
    padding: var(--space-3) var(--space-5);
    border-top: 1px solid var(--color-border-subtle);
  }

  .what {
    display: flex;
    flex-direction: column;
    min-width: 0;
    line-height: 1.35;
  }

  .name {
    font-weight: 600;
  }

  .detail {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }

  .act {
    display: flex;
    align-items: center;
    gap: var(--space-3);

    @include mobile {
      flex-basis: 100%;
      justify-content: space-between;
    }
  }
</style>
