<script lang="ts">
  import { onMount, untrack } from "svelte";
  import { page } from "$app/state";
  import ConsentSection from "#lib/components/iep-program/ConsentSection.svelte";
  import GoalsSection from "#lib/components/iep-program/GoalsSection.svelte";
  import HomeSection from "#lib/components/iep-program/HomeSection.svelte";
  import IdentitySection from "#lib/components/iep-program/IdentitySection.svelte";
  import MeasuresSection from "#lib/components/iep-program/MeasuresSection.svelte";
  import PerformanceSection from "#lib/components/iep-program/PerformanceSection.svelte";
  import ProgramSemesterPanel from "#lib/components/iep-program/ProgramSemesterPanel.svelte";
  import ProgramIndex from "#lib/components/iep-program/ProgramIndex.svelte";
  import ProgramSaveBar from "#lib/components/iep-program/ProgramSaveBar.svelte";
  import ProgramReasonDialog from "#lib/components/iep-program/ProgramReasonDialog.svelte";
  import ScheduleSection from "#lib/components/iep-program/ScheduleSection.svelte";
  import ServicesSection from "#lib/components/iep-program/ServicesSection.svelte";
  import TeamSection from "#lib/components/iep-program/TeamSection.svelte";
  import IepReportPanel from "#lib/components/iep/IepReportPanel.svelte";
  import IepWeekReviewBar from "#lib/components/iep/IepWeekReviewBar.svelte";
  import { Badge, Button, Card, EmptyState, ErrorState, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepProgramText, IepTimelineText, IepWeeklyText } from "#lib/constants/copy.ts";
  import { IepReportType } from "#lib/constants/iep.ts";
  import { iepProgramViewRoute } from "#lib/constants/routes.ts";
  import { IepProgramCommand, IepProgramStatus } from "#lib/constants/iep-program.ts";
  import { ButtonSize, ButtonVariant } from "#lib/constants/ui.ts";
  import { useIepStudent } from "#lib/stores/iep-student-context.ts";
  import { IepProgramState } from "#lib/stores/iep-program.svelte.ts";
  import { IepReportState } from "#lib/stores/iep-report.svelte.ts";
  import { IepSemesterReportsState } from "#lib/stores/iep-semester-reports.svelte.ts";
  import { REPORT_TYPE_LABEL } from "#lib/utils/iep-report.ts";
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

  // The semester report is part of the IEP of the semester: its status and the way to look at it are at the top, its words, delivery and trail at the end.
  const studentId = page.params.id ?? "";
  const reports = new IepSemesterReportsState(studentId);
  const semesterItem = $derived(reports.items.find((item) => item.report_type === IepReportType.SEMESTER) ?? null);
  const reportState = $derived(semesterItem ? new IepReportState(semesterItem.id) : null);
  $effect(() => {
    const current = reportState;
    if (current) untrack(() => void current.load());
  });
  $effect(() => {
    const current = reportState;
    if (!student?.barHosted || !current?.report?.can_submit) return;
    student.claimActions("semester-report", [{ key: "send-report", label: `${IepWeeklyText.SEND}: ${REPORT_TYPE_LABEL[IepReportType.SEMESTER]}`, primary: true, loading: current.saving, disabled: false, run: () => void current.submit() }]);
    return () => student.releaseActions("semester-report");
  });

  onMount(() => {
    state.load();
    void reports.load();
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
    <div class="layout">
      <div class="sections">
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
        <div class="report-bar">
          <IepWeekReviewBar state={reportState} {studentId} sheet={{ href: `${iepProgramViewRoute(studentId)}?program=${program.id}` }} onrevise={() => reportState?.openRevision()} sendHosted={student?.holdsActions("semester-report") ?? false} />
        </div>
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
        <IdentitySection {state} />
        <TeamSection {state} />
        <PerformanceSection {state} />
        <ServicesSection {state} />
        <GoalsSection {state} />
        <ScheduleSection {state} />
        <MeasuresSection {state} />
        <HomeSection {state} />
        <ConsentSection {state} />
        <!-- The semester report is the last of the IEP of the semester: its words, the delivery to the guardians, and the review trail. -->
        <Card>
          <section class="report" id={semesterItem ? `report-${semesterItem.id}` : "semester-report"} aria-label={IepProgramText.SEMESTER_REPORT}>
            <h2>{IepProgramText.SEMESTER_REPORT}</h2>
            <IepReportPanel {studentId} state={reportState} withNarrative empty={IepTimelineText.NO_SEMESTER_REPORTS} />
          </section>
        </Card>
        <ProgramSaveBar {state} />
      </div>
      <div class="side">
        <ProgramSemesterPanel items={state.list?.items ?? []} selected={program.id} onselect={(id) => state.load(id)} />
        <ProgramIndex {state} />
      </div>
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

  .report-bar {
    margin-inline-start: auto;
  }

  .report {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    scroll-margin-top: var(--space-4);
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
  .side {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .layout {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);

    @include desktop-up {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 12rem;
      align-items: start;

      > .side {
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
