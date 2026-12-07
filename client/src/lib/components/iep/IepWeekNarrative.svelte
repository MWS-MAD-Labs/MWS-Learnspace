<script lang="ts">
  import { Plus } from "@lucide/svelte";
  import { untrack } from "svelte";
  import { Button, EmptyState, ErrorState, IconButton, InlineLoader, MultiSelect, PointsInput, Textarea } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepWeekNarrativeText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonSize, ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import { IepWeekNarrativeState } from "#lib/stores/iep-week-narrative.svelte.ts";
  import { canAddNarrativeGroup } from "#lib/utils/iep-week-narrative.ts";

  // The response, strengths, challenges, note and home-school points of the week, written once for a group of students; #N is each nickname.
  let { week }: { week: string } = $props();
  const narrative = new IepWeekNarrativeState();
  $effect(() => {
    const current = week;
    untrack(() => void narrative.load(current));
  });
</script>

<section class="narrative" aria-label={IepWeekNarrativeText.TITLE}>
  <div class="intro">
    <div class="head">
      <h2>{IepWeekNarrativeText.TITLE}</h2>
      {#if narrative.status === LoadStatus.OK && narrative.data && narrative.data.students.length > 0 && canAddNarrativeGroup(narrative.groups)}
        <IconButton label={IepWeekNarrativeText.ADD_GROUP} icon={Plus} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => narrative.addGroup()} />
      {/if}
    </div>
    <p>{IepWeekNarrativeText.HINT}</p>
  </div>
  {#if narrative.status === LoadStatus.LOADING}
    <InlineLoader label={IepWeekNarrativeText.LOADING} />
  {:else if narrative.status !== LoadStatus.OK}
    <ErrorState title={IepWeekNarrativeText.FAILED} onretry={() => void narrative.load(week)} />
  {:else if !narrative.data || narrative.data.students.length === 0}
    <EmptyState title={IepWeekNarrativeText.NONE} />
  {:else}
    {#each narrative.groups as group, index (group.key)}
      {@const title = group.is_rest ? IepWeekNarrativeText.REST_NAME : `${IepWeekNarrativeText.GROUP_NAME} ${index}`}
      <article class="group" aria-label={title}>
        <header class="gh">
          <h3>{title}</h3>
          {#if !group.is_rest}<Button label={IepWeekNarrativeText.REMOVE_GROUP} size={ButtonSize.COMPACT} onclick={() => narrative.removeGroup(group.key)} />{/if}
        </header>
        {#if group.is_rest}
          <p class="note">{narrative.restCount()} {IepWeekNarrativeText.STUDENTS}</p>
        {:else}
          <MultiSelect id="week-narrative-{group.key}-students" label={IepWeekNarrativeText.STUDENTS} placeholder={IepWeekNarrativeText.PICK} manyLabel={IepWeekNarrativeText.STUDENTS} options={narrative.options(group.key)} values={group.student_ids} onchange={(values) => narrative.setStudents(group.key, values)} />
        {/if}
        <Textarea id="week-narrative-{group.key}-outcome" label={IepWeekNarrativeText.OUTCOME} value={group.response_outcome} maxlength={LIMITS.IEP_EVIDENCE_OUTCOME_MAX} oninput={(value) => narrative.set(group.key, "response_outcome", value)} />
        <Textarea id="week-narrative-{group.key}-strengths" label={IepWeekNarrativeText.STRENGTHS} value={group.strengths} maxlength={LIMITS.IEP_EVIDENCE_TEXT_MAX} oninput={(value) => narrative.set(group.key, "strengths", value)} />
        <Textarea id="week-narrative-{group.key}-challenges" label={IepWeekNarrativeText.CHALLENGES} value={group.challenges} maxlength={LIMITS.IEP_EVIDENCE_TEXT_MAX} oninput={(value) => narrative.set(group.key, "challenges", value)} />
        <Textarea id="week-narrative-{group.key}-note" label={IepWeekNarrativeText.SPECIAL_NOTE} value={group.special_note ?? ""} maxlength={LIMITS.IEP_EVIDENCE_TEXT_MAX} oninput={(value) => narrative.set(group.key, "special_note", value)} />
        <PointsInput id="week-narrative-{group.key}-home" label={IepWeekNarrativeText.HOME_POINTS} points={group.home_school_points} pointMax={LIMITS.IEP_HOME_POINT_MAX} onchange={(points) => narrative.setPoints(group.key, points)} />
      </article>
    {/each}
    {#each narrative.problems as problem (problem)}<p class="problem" role="alert">{problem}</p>{/each}
    {#if narrative.refusal}<p class="problem" role="alert">{narrative.refusal}</p>{/if}
    {#if narrative.saved}<p class="saved" role="status">{IepWeekNarrativeText.SAVED}</p>{/if}
    <div class="save"><Button label={IepWeekNarrativeText.SAVE} disabled={!narrative.canSave} loading={narrative.saving} onclick={() => void narrative.save()} /></div>
  {/if}
</section>

<style lang="scss">
  .narrative {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    padding-top: var(--space-4);
    border-top: 1px solid var(--color-border-subtle);
  }

  .head,
  .gh {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  h2 {
    margin: 0;
    font-family: var(--font-heading);
    font-size: var(--text-lg);
  }

  h3 {
    margin: 0;
    font-size: var(--text-base);
  }

  .intro p,
  .note,
  .saved {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .group {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
  }

  .problem {
    margin: 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }

  .save {
    display: flex;
    justify-content: flex-end;
  }
</style>
