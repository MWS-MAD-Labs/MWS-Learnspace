<script lang="ts">
  import { iepProgramViewRoute } from "#lib/constants/routes.ts";
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import IepSemesterReports from "#lib/components/iep/IepSemesterReports.svelte";
  import ConsentSection from "#lib/components/iep-program/ConsentSection.svelte";
  import GoalsSection from "#lib/components/iep-program/GoalsSection.svelte";
  import HomeSection from "#lib/components/iep-program/HomeSection.svelte";
  import IdentitySection from "#lib/components/iep-program/IdentitySection.svelte";
  import MeasuresSection from "#lib/components/iep-program/MeasuresSection.svelte";
  import PerformanceSection from "#lib/components/iep-program/PerformanceSection.svelte";
  import ProgramIndex from "#lib/components/iep-program/ProgramIndex.svelte";
  import ProgramSaveBar from "#lib/components/iep-program/ProgramSaveBar.svelte";
  import ProgramReasonDialog from "#lib/components/iep-program/ProgramReasonDialog.svelte";
  import ScheduleSection from "#lib/components/iep-program/ScheduleSection.svelte";
  import ServicesSection from "#lib/components/iep-program/ServicesSection.svelte";
  import TeamSection from "#lib/components/iep-program/TeamSection.svelte";
  import { Badge, Button, EmptyState, ErrorState, InlineLoader, Select } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepProgramText } from "#lib/constants/copy.ts";
  import { IepProgramCommand, IepProgramStatus } from "#lib/constants/iep-program.ts";
  import { ButtonSize, ButtonVariant } from "#lib/constants/ui.ts";
  import { useIepStudent } from "#lib/stores/iep-student-context.ts";
  import { IepProgramState } from "#lib/stores/iep-program.svelte.ts";
  import { PROGRAM_STATUS_LABEL, PROGRAM_STATUS_TONE, missingSections } from "#lib/utils/iep-program.ts";

  // The IEP of the student for a semester: the program the weekly plans follow, written section by section.
  const state = new IepProgramState(page.params.id!);
  const program = $derived(state.program);
  const COMMAND_LABEL: Record<IepProgramCommand, IepProgramText> = {
    [IepProgramCommand.SUBMIT]: IepProgramText.SUBMIT,
    [IepProgramCommand.APPROVE]: IepProgramText.APPROVE,
    [IepProgramCommand.RETURN]: IepProgramText.RETURN,
    [IepProgramCommand.REOPEN]: IepProgramText.REOPEN,
  };
  const semesters = $derived((state.list?.items ?? []).map((item) => ({ value: item.id, label: item.semester.name })));
  const missing = $derived(program ? missingSections(program) : []);
  const complete = $derived(program !== null && missing.length === 0);
  // A command that does nothing is off: the draft is sent only once it holds what the coordinator needs.
  const offered = (command: IepProgramCommand) => command !== IepProgramCommand.SUBMIT || complete;
  const hint = $derived(
    !program
      ? ""
      : program.status === IepProgramStatus.DRAFT && program.can_write && !complete
        ? IepProgramText.INCOMPLETE_HINT
        : program.status === IepProgramStatus.IN_REVIEW
          ? IepProgramText.WAITING_HINT
          : program.status === IepProgramStatus.APPROVED
            ? IepProgramText.APPROVED_HINT
            : "",
  );

  // Send to Coordinator of the IEP is at the right of the row of tabs; the other commands stay in the header.
  // Shown on its own, without the layout of the student, the commands stay in the header.
  const student = useIepStudent() as ReturnType<typeof useIepStudent> | undefined;
  const headerCommands = $derived(state.commands.filter((offer) => !(student?.holdsActions("program") && offer.command === IepProgramCommand.SUBMIT)));
  $effect(() => {
    const items = state.commands.filter((offer) => offer.command === IepProgramCommand.SUBMIT).map((offer) => ({
      key: offer.command,
      label: COMMAND_LABEL[offer.command],
      primary: offer.command === IepProgramCommand.APPROVE || offer.command === IepProgramCommand.SUBMIT,
      loading: state.saving && state.asking === null,
      disabled: !offered(offer.command) || state.editing !== null,
      run: () => void state.run(offer.command),
    }));
    if (!student?.barHosted || items.length === 0) return;
    student.claimActions("program", items);
    return () => student.releaseActions("program");
  });

  onMount(() => {
    state.load();
  });
</script>

<section class="page">
  {#if state.status === LoadStatus.LOADING}
    <InlineLoader label={IepProgramText.LOADING} />
  {:else if state.status !== LoadStatus.OK}
    <ErrorState title={IepProgramText.FAILED} onretry={() => state.load()} />
  {:else if !program}
    <EmptyState title={IepProgramText.EMPTY_TITLE} message={state.list?.can_create ? IepProgramText.EMPTY_MESSAGE : IepProgramText.EMPTY_READER}>
      {#snippet action()}
        {#if state.list?.can_create}<Button label={IepProgramText.START} loading={state.saving} onclick={() => state.start()} />{/if}
      {/snippet}
    </EmptyState>
  {:else}
    <header class="bar">
      <div class="title">
        <div class="heading">
          <h1>{IepProgramText.TITLE}</h1>
        </div>
        <p class="meta">
          <Badge label={PROGRAM_STATUS_LABEL[program.status]} tone={PROGRAM_STATUS_TONE[program.status]} />
          <span class="item">{program.semester.name}</span>
          <span class="item">{program.semester.start_date} {IepProgramText.DATE_TO} {program.semester.end_date}</span>
          {#if program.approved_by}<span class="item">{IepProgramText.APPROVED_BY} {program.approved_by}</span>{/if}
        </p>
        {#if hint}<p class="hint">{hint}</p>{/if}
      </div>
      {#if semesters.length > 1}
        <div class="semester"><Select id="program-semester" label={IepProgramText.SEMESTER} options={semesters} value={program.id} onchange={(value) => state.load(value)} /></div>
      {/if}
      {#if headerCommands.length > 0}
        <div class="actions" style="--n: {headerCommands.length}">
          {#each headerCommands as offer (offer.command)}
            <Button
              label={COMMAND_LABEL[offer.command]}
              size={ButtonSize.COMPACT}
              variant={offer.command === IepProgramCommand.APPROVE || offer.command === IepProgramCommand.SUBMIT ? ButtonVariant.DEFAULT : ButtonVariant.OUTLINE}
              loading={state.saving && state.asking === null}
              disabled={!offered(offer.command) || state.editing !== null}
              onclick={() => state.run(offer.command)}
            />
          {/each}
        </div>
      {/if}
    </header>
    <div class="layout">
      <div class="sections">
        <IdentitySection {state} />
        <TeamSection {state} />
        <PerformanceSection {state} />
        <ServicesSection {state} />
        <GoalsSection {state} />
        <ScheduleSection {state} />
        <MeasuresSection {state} />
        <HomeSection {state} />
        <ConsentSection {state} />
        <!-- The reports of the semester come after the IEP, as the report of a week comes after its week. -->
        <IepSemesterReports studentId={page.params.id!} sheetHref="{iepProgramViewRoute(page.params.id!)}?program={program.id}" />
        <ProgramSaveBar {state} />
      </div>
      <ProgramIndex {state} />
    </div>
    <ProgramReasonDialog {state} />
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

  .heading {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }

  .title {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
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

  // The sections, and beside them the index; above them on a narrow screen.
  .layout {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);

    @include desktop-up {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 12rem;
      align-items: start;

      > :global(.index) {
        position: sticky;
        top: var(--space-4);
      }
    }

    @include mobile {
      > :global(.index) {
        order: -1;
      }
    }
  }

  .sections {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    min-width: 0;
  }

  // The buttons as wide as the Sections card below the header, so the two columns line up: one by itself the whole width, two sharing it.
  .actions {
    display: grid;
    grid-template-columns: repeat(var(--n), minmax(0, 1fr));
    gap: var(--space-2);
    width: 12rem;
    flex: none;
  }

  @include below-desktop {
    .actions {
      width: 100%;
    }
  }

  .actions :global(button) {
    width: 100%;
  }

  .semester {
    min-width: 12rem;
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
