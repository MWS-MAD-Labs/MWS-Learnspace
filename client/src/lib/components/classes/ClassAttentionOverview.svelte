<script lang="ts">
  import { untrack } from "svelte";
  import { page } from "$app/state";
  import { Badge, EmptyState, ErrorState, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { AttentionKind, AttentionText } from "#lib/constants/class-report.ts";
  import { ClassText } from "#lib/constants/copy.ts";
  import { classAttendanceRoute, classInterventionsRoute, classMonthlyReportStudentRoute } from "#lib/constants/routes.ts";
  import { BadgeTone } from "#lib/constants/ui.ts";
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
  const hrefOf = (student: Student) =>
    student.reasons.some((reason) => reason.kind === AttentionKind.LOW_LEVEL)
      ? classMonthlyReportStudentRoute(classId, student.id, readMonth(null))
      : student.reasons.some((reason) => reason.kind === AttentionKind.ABSENCE)
        ? classAttendanceRoute(classId)
        : classInterventionsRoute(classId);
</script>

{#if attention.status === LoadStatus.OK}
  {#if attention.students.length === 0}
    <EmptyState title={AttentionText.NONE} />
  {:else}
    <p class="muted">{AttentionText.HINT}</p>
    <ul class="students">
      {#each attention.students as student (student.id)}
        <li class="student">
          <a href={hrefOf(student)}>{student.full_name}</a>
          <span class="reasons">
            {#each student.reasons as reason (reason.kind)}
              <span class="reason"><Badge label={LABEL[reason.kind]} tone={TONE[reason.kind]} /><span class="detail">{reason.kind === AttentionKind.LOW_LEVEL ? reason.detail : reason.count}</span></span>
            {/each}
          </span>
        </li>
      {/each}
    </ul>
  {/if}
{:else if attention.status === LoadStatus.FORBIDDEN || attention.status === LoadStatus.NOT_FOUND}
  <EmptyState title={ClassText.FORBIDDEN_TITLE} message={ClassText.FORBIDDEN_MESSAGE} />
{:else if attention.status === LoadStatus.UNAVAILABLE}
  <ErrorState title={AttentionText.FAILED} onretry={() => attention.load()} />
{:else}
  <InlineLoader label={AttentionText.LOADING} />
{/if}

<style lang="scss">
  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .students {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .student {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-3);
    align-items: center;
    justify-content: space-between;
    padding: var(--space-3) var(--space-4);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface);
  }

  a {
    color: var(--color-primary);
    font-weight: 600;
    text-decoration: none;

    &:hover {
      text-decoration: underline;
    }
  }

  .reasons {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-3);
  }

  .reason {
    display: inline-flex;
    gap: var(--space-2);
    align-items: center;
  }

  .detail {
    font-size: var(--text-sm);
  }
</style>
