<script lang="ts">
  import { Pencil } from "@lucide/svelte";
  import { goto } from "$app/navigation";
  import { untrack } from "svelte";
  import { Button, EmptyState, ErrorState, IconButton, InlineLoader, SegmentedControl, Select, Switch, Table } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepScoringText } from "#lib/constants/copy.ts";
  import { IepBoardMode } from "#lib/constants/iep.ts";
  import { ButtonVariant, IconButtonSize, SwitchSize } from "#lib/constants/ui.ts";
  import { IepScoringState } from "#lib/stores/iep-scoring.svelte.ts";
  import { MIXED, NO_SCORE, SCORE_COLUMNS, canMark, canMarkEveryone, everyoneMarked, everyoneFloor, everyoneKept, everyoneOptions, everyoneScore, floorOf, hasOpenScores, isMarked, scoreOptions, scoreRows } from "#lib/utils/iep-scoring.ts";
  import ClampedText from "./ClampedText.svelte";

  // The goals of the week: one score for everyone who follows a goal, or the students put in the box of the score they earned.
  // Read on the Plan tab, where an icon opens the page that writes them (href).
  let { week, onsaved, href = null, heading = true }: { week: string; onsaved?: () => void; href?: string | null; heading?: boolean } = $props();
  const reading = $derived(href !== null);
  const scoring = new IepScoringState();
  scoring.onsaved = () => onsaved?.();
  const modes = [
    { value: IepBoardMode.EVERYONE, label: IepScoringText.MODE_EVERYONE },
    { value: IepBoardMode.GROUPS, label: IepScoringText.MODE_GROUPS },
  ];
  $effect(() => {
    const current = week;
    untrack(() => void scoring.load(current));
  });
</script>

<section class="scoring" aria-label={IepScoringText.TITLE}>
  <div class="head" class:bare={!heading}>
    {#if heading}<h2>{IepScoringText.TITLE}</h2>{/if}
    {#if reading}
      {#if scoring.status === LoadStatus.OK && scoring.groups.some(hasOpenScores)}
        <IconButton label={IepScoringText.EDIT} icon={Pencil} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => void goto(href!)} />
      {/if}
    {:else if scoring.status === LoadStatus.OK && scoring.groups.length > 0}
      <SegmentedControl id="iep-scoring-mode" legend={IepScoringText.MODE_LEGEND} options={modes} value={scoring.mode} onchange={(value) => (scoring.mode = value)} />
    {/if}
  </div>
  {#if scoring.status === LoadStatus.LOADING}
    <InlineLoader label={IepScoringText.LOADING} />
  {:else if scoring.status !== LoadStatus.OK}
    <ErrorState title={IepScoringText.FAILED} onretry={() => void scoring.load(week)} />
  {:else if scoring.groups.length === 0}
    <EmptyState title={IepScoringText.NONE} />
  {:else}
    <Table columns={SCORE_COLUMNS} rows={scoreRows(scoring.groups, reading ? IepBoardMode.GROUPS : scoring.mode)} rowKey={(row) => row.key} caption={IepScoringText.TITLE} rowClass={(row) => (row.item ? "student" : undefined)}>
      {#snippet cell(row, column)}
        {#if column.key === "number"}
          {row.item ? "" : row.number}
        {:else if column.key === "goal"}
          {#if row.item}
            <span class="student-name">{row.item.student.full_name}</span>
          {:else}
            <ClampedText text={row.group.goal_text} lines={2} />
          {/if}
        {:else if column.key === "achieved"}
          {#if row.item}
            {@const item = row.item}
            {#if reading}
              {isMarked(scoring.draft, scoring.marks, item.goal_id) ? IepScoringText.YES : IepScoringText.NO}
            {:else}
              <Switch id="achieved-{item.goal_id}" size={SwitchSize.COMPACT} label={IepScoringText.COL_ACHIEVED} checked={isMarked(scoring.draft, scoring.marks, item.goal_id)} disabled={item.locked || !canMark(scoring.draft[item.goal_id])} onchange={(value) => scoring.setMark(item.goal_id, value)} />
            {/if}
          {:else if !reading && scoring.mode === IepBoardMode.EVERYONE}
            <Switch id="achieved-{row.group.items[0]!.goal_id}-everyone" size={SwitchSize.COMPACT} label={IepScoringText.COL_ACHIEVED} checked={everyoneMarked(row.group, scoring.draft, scoring.marks)} disabled={!canMarkEveryone(row.group, scoring.draft)} onchange={(value) => scoring.setEveryoneMark(row.group, value)} />
          {/if}
        {:else if row.item}
          {@const item = row.item}
          {#if reading}
            {item.score ?? IepScoringText.NO_SCORE}
          {:else}
          <Select
            id="score-{item.goal_id}"
            label="{IepScoringText.SCORE} {item.student.full_name}"
            hideLabel
            options={scoreOptions(floorOf(item), scoring.draft[item.goal_id] ?? null)}
            value={scoring.draft[item.goal_id] === null || scoring.draft[item.goal_id] === undefined ? NO_SCORE : String(scoring.draft[item.goal_id])}
            disabled={item.locked}
            onchange={(value) => scoring.setStudent(item.goal_id, value === NO_SCORE ? null : Number(value))}
          />
          {/if}
          {#if item.previous_score !== null}
            <span class="trend">{IepScoringText.LAST_SCORE} {item.previous_score}</span>
          {/if}
        {:else if !reading && scoring.mode === IepBoardMode.EVERYONE}
          {@const current = everyoneScore(row.group, scoring.draft)}
          <Select
            id="score-{row.group.items[0]!.goal_id}-everyone"
            label="{IepScoringText.SCORE} {row.number}"
            hideLabel
            options={everyoneOptions(current === MIXED, everyoneFloor(row.group))}
            value={current}
            disabled={!hasOpenScores(row.group)}
            onchange={(value) => value !== MIXED && scoring.setEveryone(row.group, value === NO_SCORE ? null : Number(value))}
          />
          {#if everyoneKept(row.group) > 0}<span class="trend">{everyoneKept(row.group)} {IepScoringText.KEPT}</span>{/if}
        {/if}
      {/snippet}
    </Table>
    {#if !reading}
    {#if scoring.lowered !== ""}<p class="problem" role="alert">{IepScoringText.LOWERED} {scoring.lowered}</p>{/if}
    {#if scoring.refusal}<p class="problem" role="alert">{scoring.refusal}</p>{/if}
    {#if scoring.saved}<p class="saved" role="status">{IepScoringText.SAVED}</p>{/if}
    <div class="save"><Button label={IepScoringText.SAVE} disabled={!scoring.canSave} loading={scoring.saving} onclick={() => void scoring.save()} /></div>
    {/if}
  {/if}
</section>

<style lang="scss">
  .scoring {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    padding-top: var(--space-4);
    border-top: 1px solid var(--color-border-subtle);
  }

  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);

    // Without the heading, what is left stays at the right; the heading alone stays at the left.
    &.bare > :global(:only-child) {
      margin-inline-start: auto;
    }

    h2 {
      margin: 0;
      font-family: var(--font-heading);
      font-size: var(--text-lg);
    }
  }

  .trend {
    display: block;
    margin-top: var(--space-1);
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }

  .student-name {
    padding-left: var(--space-4);
    color: var(--color-text-muted);
  }

  .problem {
    margin: 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }

  .saved {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .save {
    display: flex;
    justify-content: flex-end;
  }
</style>
