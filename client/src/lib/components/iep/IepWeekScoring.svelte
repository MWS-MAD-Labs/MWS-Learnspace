<script lang="ts">
  import { untrack } from "svelte";
  import { Button, EmptyState, ErrorState, InlineLoader, MultiSelect, SegmentedControl, Select, Table } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepScoringText } from "#lib/constants/copy.ts";
  import { IepBoardMode } from "#lib/constants/iep.ts";
  import { IepScoringState } from "#lib/stores/iep-scoring.svelte.ts";
  import { MIXED, NO_SCORE, everyoneOptions, everyoneScore, hasOpenScores, offeredIn, scoreColumns, studentsIn } from "#lib/utils/iep-scoring.ts";
  import ClampedText from "./ClampedText.svelte";

  // The goals of the week: one score for everyone who follows a goal, or the students put in the box of the score they earned.
  let { week }: { week: string } = $props();
  const scoring = new IepScoringState();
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
  <div class="head">
    <h2>{IepScoringText.TITLE}</h2>
    {#if scoring.status === LoadStatus.OK && scoring.groups.length > 0}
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
    <Table columns={scoreColumns(scoring.mode)} rows={scoring.groups} rowKey={(group) => group.key} caption={IepScoringText.TITLE}>
      {#snippet cell(group, column, index)}
        {#if column.key === "number"}
          {index + 1}
        {:else if column.key === "goal"}
          <ClampedText text={group.goal_text} lines={2} />
        {:else if column.key === "score"}
          {@const current = everyoneScore(group, scoring.draft)}
          <Select
            id="score-{group.items[0]!.goal_id}-everyone"
            label="{IepScoringText.SCORE} {index + 1}"
            hideLabel
            options={everyoneOptions(current === MIXED)}
            value={current}
            disabled={!hasOpenScores(group)}
            onchange={(value) => value !== MIXED && scoring.setEveryone(group, value === NO_SCORE ? null : Number(value))}
          />
        {:else}
          {@const score = Number(column.key.replace("score-", ""))}
          <MultiSelect
            id="score-{group.items[0]!.goal_id}-{score}"
            label="{IepScoringText.SCORE} {score}"
            hideLabel
            placeholder={IepScoringText.PICK}
            manyLabel={IepScoringText.STUDENTS}
            options={offeredIn(group)}
            values={studentsIn(group, scoring.draft, score)}
            onchange={(values) => scoring.setBucket(group, score, values)}
          />
        {/if}
      {/snippet}
    </Table>
    {#if scoring.refusal}<p class="problem" role="alert">{scoring.refusal}</p>{/if}
    {#if scoring.saved}<p class="saved" role="status">{IepScoringText.SAVED}</p>{/if}
    <div class="save"><Button label={IepScoringText.SAVE} disabled={!scoring.canSave} loading={scoring.saving} onclick={() => void scoring.save()} /></div>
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

    h2 {
      margin: 0;
      font-family: var(--font-heading);
      font-size: var(--text-lg);
    }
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
