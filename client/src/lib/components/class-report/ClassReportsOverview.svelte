<script lang="ts">
  import { untrack } from "svelte";
  import { page } from "$app/state";
  import { EmptyState, Panel, SegmentedControl } from "#lib/components/ui/index.ts";
  import { ReportsOverviewText } from "#lib/constants/class-report.ts";
  import { ClassOverviewText } from "#lib/constants/copy.ts";
  import { PanelHeading } from "#lib/constants/ui.ts";
  import { ClassReportsCardState } from "#lib/stores/class-reports-card.svelte.ts";

  // The reports running for the class now: the monthly one, and a Mid Semester or Semester report in its season, one at a time behind a switch. Each with how many
  // students are done, when it goes to the guardians, and what is still to write.
  const classId = $derived(page.params.id ?? "");
  const card = $derived(new ClassReportsCardState(classId));

  $effect(() => {
    const current = card;
    untrack(() => void current.load());
  });

  const share = (count: number, total: number) => (total === 0 ? 0 : Math.round((count / total) * 100));
  const dateText = (date: string) => new Date(`${date}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
</script>

<Panel title={ClassOverviewText.REPORTS} heading={PanelHeading.SECTION}>
  {#if !card.selected && !card.loading}
    <EmptyState title={ReportsOverviewText.NONE} />
  {:else if card.selected}
    {@const row = card.selected.row}
    {#if card.choices.length > 1}
      <SegmentedControl id="reports-choice" legend={ReportsOverviewText.CHOICE_LEGEND} options={card.choices} value={card.selected.choice} onchange={(choice) => (card.picked = choice)} />
    {/if}
    <div class="report">
      <div class="head">
        <a class="title" href={row.href}>{row.title} · {row.period}</a>
        {#if row.delivery}<span class="muted">{row.delivery.label}{row.delivery.date ? ` ${dateText(row.delivery.date)}` : ""}</span>{/if}
      </div>
      <span class="count"><strong>{row.done}</strong> {ReportsOverviewText.OF} {row.total} {ReportsOverviewText.STUDENTS_DONE}</span>
      <span class="bar" role="img" aria-label="{row.done} {ReportsOverviewText.OF} {row.total} {ReportsOverviewText.STUDENTS_DONE}"><span class="fill" style:width="{share(row.done, row.total)}%"></span></span>
      {#if row.notDone.length === 0}
        <p class="muted done">{ReportsOverviewText.ALL_DONE}</p>
      {:else}
        <div class="todo">
          <span class="label">{ReportsOverviewText.STILL_TO_WRITE}</span>
          <ul class="parts">
            {#each row.parts as part (part.name)}
              <li><a class="part" href={part.href} title="{ReportsOverviewText.OPENS_FIRST} {part.name}">{part.name}</a><span class="n">{part.count}</span></li>
            {/each}
          </ul>
        </div>
      {/if}
    </div>
  {/if}
</Panel>

<style lang="scss">
  .report {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .head {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    align-items: baseline;
    justify-content: space-between;
  }

  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }

  .count {
    color: var(--color-text-muted);
    font-variant-numeric: tabular-nums;

    strong {
      color: var(--color-text);
      font-size: 1.75rem;
      font-weight: 500;
      line-height: 1.1;
    }
  }

  .bar {
    display: block;
    height: 0.375rem;
    overflow: hidden;
    border-radius: var(--radius-sm);
    background: var(--color-level-low);
  }

  .fill {
    display: block;
    height: 100%;
    background: var(--color-primary);
  }

  .todo {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  .label {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }

  .parts {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    list-style: none;

    li {
      display: flex;
      justify-content: space-between;
      gap: var(--space-3);
      padding: var(--space-2) 0;
      border-bottom: 1px solid var(--color-border-subtle);

      &:last-child {
        border-bottom: 0;
      }
    }
  }

  .n {
    color: var(--color-text-muted);
    font-variant-numeric: tabular-nums;
  }

  a {
    color: var(--color-primary);
    font-weight: 600;
    text-decoration: none;

    &:hover {
      text-decoration: underline;
    }
  }

  .done {
    color: var(--color-success);
  }
</style>
