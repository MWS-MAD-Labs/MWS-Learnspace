<script lang="ts">
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import LongPointsInput from "#lib/components/iep/LongPointsInput.svelte";
  import ShortGoalPicker from "#lib/components/iep/ShortGoalPicker.svelte";
  import { ActionBar, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepFormText, IepGoalPageText, IepText } from "#lib/constants/copy.ts";
  import { ShortGoalPickerState } from "#lib/stores/iep-short-goals.svelte.ts";
  import { useIepStudent } from "#lib/stores/iep-student-context.ts";
  import { IEP_GOAL_PARAM, iepPlanRoute, withWeek } from "#lib/utils/iep.ts";

  // The page where a goal is written or a new version of one: a long text is written in boxes that grow, and the words can start from a
  // short term goal of the IEP of the semester.
  const student = useIepStudent();
  const goalId = $derived(page.url.searchParams.get(IEP_GOAL_PARAM));
  const picker = new ShortGoalPickerState(student.studentId, () => student.design?.plan?.period_start ?? student.today());
  const design = $derived(student.design);
  const errors = $derived(student.visibleErrors);
  const supports = $derived(design?.supports ?? []);
  const revising = $derived(student.revising !== null);
  const planAddress = $derived(withWeek(iepPlanRoute(student.studentId), student.addressWeek));
  // The short term goals that goals of this plan follow, other than the one being revised.
  const used = $derived(new Set((design?.goals ?? []).filter((goal) => goal.id !== student.revising?.id).flatMap((goal) => (goal.current.short_goal ? [goal.current.short_goal.id] : []))));
  let started = false;

  // The form is made once the plan is read: from the goal the address names, or empty. Someone who may not write goes back to the plan.
  $effect(() => {
    if (started || student.status !== LoadStatus.OK || !design || student.switching) return;
    started = true;
    const goal = goalId ? design.goals.find((item) => item.id === goalId) : null;
    if (!design.can_write || (goalId && !goal)) {
      void goto(planAddress, { replaceState: true });
      return;
    }
    if (goal) student.openRevise(goal);
    else student.openAdd();
    void picker.load();
  });

  async function save() {
    if (await student.saveGoal()) await goto(planAddress);
  }

  function leave() {
    student.closeForm();
    void goto(planAddress);
  }

  onMount(() => () => {
    // Leaving the page by a tab leaves nothing half written behind.
    student.closeForm();
  });
</script>

<section class="page">
  {#if student.form}
    <header class="bar">
      <h1>{revising ? IepGoalPageText.VERSION : IepGoalPageText.ADD}</h1>
      <a class="back" href={planAddress}>{IepGoalPageText.BACK}</a>
    </header>
    <ShortGoalPicker {picker} {used} selected={student.form.short_goal_id} onpick={(short) => student.useShortGoal(short)} onwrite={() => student.writeOwn()} />
    <form
      id="iep-goal-fields"
      class="fields"
      onsubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <LongPointsInput id="iep-goal-points" label={IepFormText.GOAL_LABEL} points={student.form.goal_points} error={errors.goal_points} onchange={(points) => student.setPoints("goal_points", points)} />
      <LongPointsInput id="iep-strategy-points" label={IepFormText.STRATEGY_LABEL} points={student.form.strategy_points} error={errors.strategy_points} onchange={(points) => student.setPoints("strategy_points", points)} />
      <p class="owner">
        <span class="owner-label">{IepFormText.OWNERS_LEGEND}</span>
        {#if supports.length > 0}
          {supports.map((person) => person.name).join(", ")}
        {:else}
          <span class="hint">{IepFormText.NO_SUPPORTS}</span>
        {/if}
      </p>
      {#if student.refusal}<p class="refusal" role="alert">{student.refusal}</p>{/if}
    </form>
    <ActionBar label={IepGoalPageText.EDITING} cancelLabel={IepGoalPageText.CANCEL} saveLabel={revising ? IepGoalPageText.SAVE_VERSION : IepGoalPageText.SAVE} form="iep-goal-fields" saving={student.saving} disabled={!student.canSave} oncancel={leave}>
      {IepGoalPageText.EDITING} <strong>{revising ? IepGoalPageText.VERSION : IepGoalPageText.ADD}</strong>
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

  .fields {
    display: flex;
    flex-direction: column;
    gap: var(--space-5, var(--space-4));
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
