<script lang="ts">
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import AddRow from "#lib/components/iep-program/AddRow.svelte";
  import GoalDraftCard from "#lib/components/iep/GoalDraftCard.svelte";
  import ShortGoalPicker from "#lib/components/iep/ShortGoalPicker.svelte";
  import { ActionBar, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepFormText, IepGoalPageText, IepText } from "#lib/constants/copy.ts";
  import { IepGoalDraftsState } from "#lib/stores/iep-goal-drafts.svelte.ts";
  import { ShortGoalPickerState } from "#lib/stores/iep-short-goals.svelte.ts";
  import { useIepStudent } from "#lib/stores/iep-student-context.ts";
  import { IEP_GOAL_PARAM, iepPlanRoute, withWeek } from "#lib/utils/iep.ts";

  // The page where goals are written, or a new version of one: each goal a card with boxes that grow, and the cards can be made from the
  // short term goals of the IEP of the semester, as many as are ticked.
  const student = useIepStudent();
  const goalId = $derived(page.url.searchParams.get(IEP_GOAL_PARAM));
  const picker = new ShortGoalPickerState(student.studentId, () => student.design?.plan?.period_start ?? student.today());
  const writing = new IepGoalDraftsState(student);
  const design = $derived(student.design);
  const supports = $derived(design?.supports ?? []);
  const planAddress = $derived(withWeek(iepPlanRoute(student.studentId), student.addressWeek));
  // The short term goals that goals of this plan already follow, other than the one being revised.
  const used = $derived(new Set((design?.goals ?? []).filter((goal) => goal.id !== writing.revising?.id).flatMap((goal) => (goal.current.short_goal ? [goal.current.short_goal.id] : []))));
  const count = $derived(writing.drafts.length);
  const saveLabel = $derived(writing.revising ? IepGoalPageText.SAVE_VERSION : count === 1 ? IepGoalPageText.SAVE : `${IepGoalPageText.SAVE_WORD} ${count} ${IepGoalPageText.GOALS_WORD}`);
  let started = false;

  // The cards are made once the plan is read: from the goal the address names, or one empty card. Someone who may not write goes back.
  $effect(() => {
    if (started || student.status !== LoadStatus.OK || !design || student.switching) return;
    started = true;
    const goal = goalId ? design.goals.find((item) => item.id === goalId) : null;
    if (!design.can_write || (goalId && !goal)) {
      void goto(planAddress, { replaceState: true });
      return;
    }
    writing.start(goal ?? null);
    void picker.load();
  });

  async function save() {
    if (await writing.save()) await goto(planAddress);
  }

  function leave() {
    writing.stop();
    void goto(planAddress);
  }

  // Leaving by a tab leaves nothing half written behind.
  onMount(() => () => writing.stop());
</script>

<section class="page">
  {#if writing.drafts.length > 0}
    <header class="bar">
      <h1>{writing.revising ? IepGoalPageText.VERSION : IepGoalPageText.ADD}</h1>
      <a class="back" href={planAddress}>{IepGoalPageText.BACK}</a>
    </header>
    <ShortGoalPicker {picker} {used} ticked={writing.followed} ontoggle={(short) => writing.toggleShortGoal(short)} />
    <form
      id="iep-goal-fields"
      class="cards"
      onsubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      {#each writing.drafts as draft, index (draft.key)}
        <GoalDraftCard
          {draft}
          number={index + 1}
          from={draft.form.short_goal_id ? (picker.numbers.get(draft.form.short_goal_id) ?? null) : null}
          errors={writing.visibleErrors(index)}
          removable={writing.revising === null}
          onpoints={(field, points) => writing.setPoints(draft.key, field, points)}
          onremove={() => writing.remove(draft.key)}
          onbaseline={(change) => writing.setBaseline(draft.key, change)}
        />
      {/each}
      {#if writing.canAddMore}
        <AddRow label={IepGoalPageText.ADD_ANOTHER} onclick={() => writing.addBlank()} />
      {/if}
      <p class="owner">
        <span class="owner-label">{IepFormText.OWNERS_LEGEND}</span>
        {#if supports.length > 0}
          {supports.map((person) => person.name).join(", ")}
        {:else}
          <span class="hint">{IepFormText.NO_SUPPORTS}</span>
        {/if}
      </p>
      {#if writing.refusal}<p class="refusal" role="alert">{writing.refusal}</p>{/if}
    </form>
    <ActionBar label={IepGoalPageText.EDITING} cancelLabel={IepGoalPageText.CANCEL} {saveLabel} form="iep-goal-fields" saving={writing.saving} disabled={!writing.canSave} oncancel={leave}>
      {IepGoalPageText.EDITING} <strong>{writing.revising ? IepGoalPageText.VERSION : IepGoalPageText.ADD}</strong>
    </ActionBar>
  {:else}
    <InlineLoader label={IepText.LOADING} />
  {/if}
</section>

<style lang="scss">
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-3);
  }

  h1 {
    margin: 0;
    font-size: var(--text-lg);
  }

  .back {
    color: var(--color-primary);
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .cards {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .owner {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin: 0;
    font-size: var(--text-sm);
  }

  .owner-label {
    color: var(--color-text-muted);
  }

  .hint {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .refusal {
    margin: 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }
</style>
