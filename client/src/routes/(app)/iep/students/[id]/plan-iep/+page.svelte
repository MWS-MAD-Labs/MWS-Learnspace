<script lang="ts">
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import ConsentSection from "#lib/components/iep-program/ConsentSection.svelte";
  import GoalsSection from "#lib/components/iep-program/GoalsSection.svelte";
  import HomeSection from "#lib/components/iep-program/HomeSection.svelte";
  import IdentitySection from "#lib/components/iep-program/IdentitySection.svelte";
  import MeasuresSection from "#lib/components/iep-program/MeasuresSection.svelte";
  import PerformanceSection from "#lib/components/iep-program/PerformanceSection.svelte";
  import ProgramPointDialog from "#lib/components/iep-program/ProgramPointDialog.svelte";
  import ProgramReasonDialog from "#lib/components/iep-program/ProgramReasonDialog.svelte";
  import ProgramRevisionDialog from "#lib/components/iep-program/ProgramRevisionDialog.svelte";
  import ScheduleSection from "#lib/components/iep-program/ScheduleSection.svelte";
  import ServicesSection from "#lib/components/iep-program/ServicesSection.svelte";
  import TeamSection from "#lib/components/iep-program/TeamSection.svelte";
  import { Badge, Button, EmptyState, ErrorState, InlineLoader, Select } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepProgramText } from "#lib/constants/copy.ts";
  import { IepProgramCommand, IepProgramSection } from "#lib/constants/iep-program.ts";
  import { ButtonSize, ButtonVariant } from "#lib/constants/ui.ts";
  import { IepProgramState } from "#lib/stores/iep-program.svelte.ts";
  import { emptyTitle, headerCommands, isReviewing, openNotes, openNotesLabel, programBlockNote, programWaitsFor, showsProgress, progressLabel, programStatus, reviewCommands, revisionNotice, semesterDates, semesterOptions, semesterStatus, startLabel, type ProgramCommandOffer } from "#lib/utils/iep-program.ts";
  import { shortDateLabel } from "#lib/utils/school-date.ts";

  const state = new IepProgramState(page.params.id!);
  const program = $derived(state.program);
  const semester = $derived(state.semester);
  const status = $derived(program ? programStatus(program) : semester ? semesterStatus(semester) : null);
  const COMMAND_LABEL: Record<IepProgramCommand, IepProgramText> = {
    [IepProgramCommand.SUBMIT]: IepProgramText.SUBMIT,
    [IepProgramCommand.APPROVE]: IepProgramText.APPROVE,
    [IepProgramCommand.REQUEST_REVISION]: IepProgramText.REQUEST_REVISION,
    [IepProgramCommand.PULL_BACK]: IepProgramText.PULL_BACK,
    [IepProgramCommand.REOPEN]: IepProgramText.REOPEN,
    [IepProgramCommand.MARK_DONE]: IepProgramText.DONE,
    [IepProgramCommand.REOPEN_SECTION]: IepProgramText.REOPEN_SECTION,
  };
  // The coordinator has the IEP to review: what waits and the two decisions are in a bar of their own.
  const reviewing = $derived(program !== null && isReviewing(program));
  const open = $derived(program ? openNotes(program).length : 0);
  const notice = $derived(program ? (revisionNotice(program) ?? programBlockNote(program)) : null);
  const waits = $derived(program ? programWaitsFor(program) : null);
  // The one that can be used now stands out: Approve, or Request Revision once there is something to revise.
  const LEADING: IepProgramCommand[] = [IepProgramCommand.APPROVE, IepProgramCommand.SUBMIT, IepProgramCommand.REQUEST_REVISION];

  // A list may name the IEP to open, of a semester other than the current one.
  onMount(() => state.load(page.url.searchParams.get("program") ?? undefined));
</script>

{#snippet commands(offers: ProgramCommandOffer[])}
  {#if offers.length > 0}
    <div class="actions">
      {#each offers as offer (offer.command)}
        <Button
          label={COMMAND_LABEL[offer.command]}
          size={ButtonSize.COMPACT}
          variant={LEADING.includes(offer.command) && !offer.waits ? ButtonVariant.DEFAULT : ButtonVariant.OUTLINE}
          loading={state.saving && state.asking === null}
          disabled={state.editing !== null || offer.waits !== undefined}
          title={offer.waits}
          onclick={() => state.run(offer.command)}
        />
      {/each}
    </div>
  {/if}
{/snippet}

<section class="page">
  {#if semester}
    <header class="bar">
      <div class="title">
        <div class="heading">
          <h1>{IepProgramText.TITLE}</h1>
          {#if state.semesters.length > 1}
            <Select id="plan-iep-semester" label={IepProgramText.SEMESTER} hideLabel options={semesterOptions(state.semesters)} value={semester.id} disabled={!state.canPickSemester} onchange={(id) => void state.pickSemester(id)} />
          {/if}
        </div>
        <p class="meta">
          {#if status}<Badge label={status.label} tone={status.tone} />{/if}
          {#if state.semesters.length === 1}<span class="item">{semester.name}</span>{/if}
          {#if program?.profile.unit}<span class="item">{program.profile.unit}</span>{/if}
          <span class="item">{semesterDates(semester)}</span>
          {#if program}
            {#if showsProgress(program)}<span class="item">{progressLabel(program)}</span>{/if}
            {#if waits}<span class="item">{waits}</span>{/if}
            {#if open > 0 && !reviewing && !notice}<span class="item">{openNotesLabel(open)}</span>{/if}
            {#if program.approved_by}<span class="item">{IepProgramText.APPROVED_BY} {program.approved_by}</span>{/if}
          {/if}
        </p>
      </div>
      {#if program}{@render commands(headerCommands(program))}{/if}
    </header>
  {/if}
  {#if state.status === LoadStatus.LOADING}
    <InlineLoader label={IepProgramText.LOADING} />
  {:else if state.status !== LoadStatus.OK}
    <ErrorState title={IepProgramText.FAILED} onretry={() => state.load()} />
  {:else if !semester}
    <EmptyState title={IepProgramText.EMPTY_TITLE} message={IepProgramText.NO_SEMESTER} />
  {:else if !program}
    <EmptyState title={emptyTitle(semester)} message={state.list?.can_create ? IepProgramText.EMPTY_MESSAGE : IepProgramText.EMPTY_READER}>
      {#snippet action()}
        {#if state.list?.can_create}<Button label={startLabel(semester)} loading={state.saving} onclick={() => state.start()} />{/if}
      {/snippet}
    </EmptyState>
  {:else}
    {#if notice}<p class="notice" role="status">{notice}</p>{/if}
    {#if reviewing}
      <section class="review" aria-label={IepProgramText.REVIEW}>
        <div class="told">
          <p class="lead">{#if program.submitted_at}<span class="item">{IepProgramText.SENT_ON} {shortDateLabel(program.submitted_at.slice(0, 10))}</span>{/if}{#if open > 0}<span class="item">{openNotesLabel(open)}</span>{/if}</p>
          <p class="hint">{IepProgramText.REVIEW_HINT}</p>
        </div>
        {@render commands(reviewCommands(program))}
      </section>
    {/if}
    {#if state.active === IepProgramSection.IDENTITY}<IdentitySection {state} />
    {:else if state.active === IepProgramSection.TEAM}<TeamSection {state} />
    {:else if state.active === IepProgramSection.PERFORMANCE}<PerformanceSection {state} />
    {:else if state.active === IepProgramSection.SERVICES}<ServicesSection {state} />
    {:else if state.active === IepProgramSection.GOALS}<GoalsSection {state} />
    {:else if state.active === IepProgramSection.SCHEDULE}<ScheduleSection {state} />
    {:else if state.active === IepProgramSection.MEASURES}<MeasuresSection {state} />
    {:else if state.active === IepProgramSection.HOME}<HomeSection {state} />
    {:else}<ConsentSection {state} />
    {/if}
    <ProgramReasonDialog {state} />
    <ProgramRevisionDialog {state} />
    <ProgramPointDialog {state} />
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
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--space-4);
  }

  .review {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    padding: var(--space-3) var(--space-4);
    border-radius: var(--radius-md);
    background: var(--color-warning-soft);
  }

  .notice {
    margin: 0;
    padding: var(--space-3) var(--space-4);
    border-radius: var(--radius-md);
    background: var(--color-warning-soft);
    color: var(--color-warning);
    font-size: var(--text-sm);
  }

  .told {
    display: flex;
    flex: 1 1 20rem;
    flex-direction: column;
    gap: var(--space-1);
    min-width: 0;
  }

  .lead {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
    margin: 0;
    color: var(--color-warning);
    font-weight: 600;
  }

  .title {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .heading {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
  }

  h1 {
    margin: 0;
    font-size: var(--text-lg);
  }

  .meta,
  .hint {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .actions {
    display: flex;
    gap: var(--space-2);
  }

  // A dot between the parts of the line, not a comma.
  .item + .item::before {
    content: "";
    display: inline-block;
    width: 3px;
    height: 3px;
    margin-inline-end: var(--space-3);
    vertical-align: middle;
    background: var(--color-border-strong);
    border-radius: 50%;
  }
</style>
