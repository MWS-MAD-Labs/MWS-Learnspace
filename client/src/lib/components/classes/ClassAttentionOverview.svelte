<script lang="ts">
  import { untrack } from "svelte";
  import { page } from "$app/state";
  import { AttentionList, EmptyState, ErrorState, InlineLoader, Panel } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { AttentionKind, AttentionText } from "#lib/constants/class-report.ts";
  import { ClassText } from "#lib/constants/copy.ts";
  import { classAttendanceRoute, classInterventionsRoute, classMonthlyReportStudentRoute } from "#lib/constants/routes.ts";
  import { BadgeTone, PanelHeading } from "#lib/constants/ui.ts";
  import { ClassAttentionState } from "#lib/stores/class-attention.svelte.ts";
  import { readMonth } from "#lib/utils/class-report.ts";
  import type { ClassAttention } from "#lib/validation/roster.ts";

  // The students of the class who need a look now, each with why: the first level in several subjects, several unexcused absences lately, or an intervention going.
  // Each reason is told by the server only to someone who may read that part.
  const classId = $derived(page.params.id ?? "");
  const attention = $derived(new ClassAttentionState(classId));

  $effect(() => {
    const current = attention;
    untrack(() => void current.load());
  });

  type Student = ClassAttention[number];
  const LABEL: Record<AttentionKind, AttentionText> = { [AttentionKind.LOW_LEVEL]: AttentionText.LOW_LEVEL, [AttentionKind.ABSENCE]: AttentionText.ABSENCE, [AttentionKind.MTSS]: AttentionText.MTSS };
  const TONE: Record<AttentionKind, BadgeTone> = { [AttentionKind.LOW_LEVEL]: BadgeTone.WARNING, [AttentionKind.ABSENCE]: BadgeTone.DANGER, [AttentionKind.MTSS]: BadgeTone.INFO };
  // Where a name leads: the report of the student for the levels, else the attendance, else the interventions.
  const meta = $derived(attention.status === LoadStatus.OK && attention.students.length > 0 ? `${attention.students.length} ${attention.students.length === 1 ? AttentionText.STUDENT_ONE : AttentionText.STUDENT_MANY}` : undefined);
  const hrefOf = (student: Student) =>
    student.reasons.some((reason) => reason.kind === AttentionKind.LOW_LEVEL)
      ? classMonthlyReportStudentRoute(classId, student.id, readMonth(null))
      : student.reasons.some((reason) => reason.kind === AttentionKind.ABSENCE)
        ? classAttendanceRoute(classId)
        : classInterventionsRoute(classId);
</script>

<Panel title={AttentionText.TITLE} heading={PanelHeading.SECTION} {meta}>
  {#if attention.status === LoadStatus.OK}
    {#if attention.students.length === 0}
      <EmptyState title={AttentionText.NONE} />
    {:else}
      <p class="muted">{AttentionText.HINT}</p>
      <AttentionList
        items={attention.students.map((student) => ({
          id: student.id,
          name: student.full_name,
          href: hrefOf(student),
          reasons: student.reasons.map((reason) => ({ key: reason.kind, label: LABEL[reason.kind], tone: TONE[reason.kind], detail: reason.kind === AttentionKind.LOW_LEVEL ? reason.detail : reason.count })),
        }))}
      />
    {/if}
  {:else if attention.status === LoadStatus.FORBIDDEN || attention.status === LoadStatus.NOT_FOUND}
    <EmptyState title={ClassText.FORBIDDEN_TITLE} message={ClassText.FORBIDDEN_MESSAGE} />
  {:else if attention.status === LoadStatus.UNAVAILABLE}
    <ErrorState title={AttentionText.FAILED} onretry={() => attention.load()} />
  {:else}
    <InlineLoader label={AttentionText.LOADING} />
  {/if}
</Panel>

<style lang="scss">
  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }
</style>
