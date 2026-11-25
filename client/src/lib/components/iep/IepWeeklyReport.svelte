<script lang="ts">
  import { Button } from "#lib/components/ui/index.ts";
  import { Badge } from "#lib/components/ui/index.ts";
  import { fetchReport, submitReport } from "#lib/api/iep-report-api.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepRunningText, IepWeeklyText, ToastMessage } from "#lib/constants/copy.ts";
  import { iepReportRoute } from "#lib/constants/routes.ts";
  import { BadgeTone, ButtonSize } from "#lib/constants/ui.ts";
  import IepReportTimeline from "./IepReportTimeline.svelte";
  import IepWeeklyReview from "./IepWeeklyReview.svelte";
  import { IepReportStatus } from "#lib/constants/iep.ts";
  import { useIepStudent } from "#lib/stores/iep-student-context.ts";
  import { toast } from "#lib/stores/toast.svelte.ts";
  import { REPORT_STATUS_LABEL, REPORT_STATUS_TONE } from "#lib/utils/iep-report.ts";
  import type { IepReport } from "#lib/validation/iep-report.ts";

  // The weekly report of the week looked at: its state, the way to it, and the SE teacher sends it to the coordinator from
  // here once the week is submitted. A week with no report says why.
  // `given` is the report of another period, such as the month; left out, it is the report of the week looked at. `empty` is what a period with
  // no report says.
  let { studentId, report: given, empty, onsent }: { studentId: string; report?: { id: string; status: string } | null; empty?: string; onsent?: () => void } = $props();

  const student = useIepStudent();
  const plan = $derived(student.plans.find((item) => item.id === student.design?.plan?.id) ?? null);
  const report = $derived(given !== undefined ? given : (plan?.units.find((unit) => unit.week_starting === student.weekLooked)?.report ?? null));
  let detail = $state<IepReport | null>(null);
  let sending = $state(false);

  // What the report allows (send, with which versions) is read from the report itself.
  async function read(id: string) {
    const result = await fetchReport(id);
    detail = result.status === LoadStatus.OK ? result.data : null;
  }

  $effect(() => {
    const id = report?.id;
    detail = null;
    if (id) void read(id);
  });

  // After the coordinator decided here: the card reads the report again and the page of the student its weeks.
  async function reloadAfterDecision(id: string) {
    await read(id);
    student.markStale();
    void student.refreshIfStale();
    onsent?.();
  }

  async function send() {
    if (!detail || !detail.can_submit || sending) return;
    sending = true;
    const result = await submitReport(detail.id, { expected_version: detail.version, expected_report_version_id: detail.current.id });
    sending = false;
    if (result.status === LoadStatus.OK) toast.success(IepRunningText.SENT);
    else if (result.status === LoadStatus.INVALID || result.status === LoadStatus.CONFLICT) toast.error(result.message);
    else if (result.status !== LoadStatus.REDIRECTING) toast.error(ToastMessage.FAILED);
    await read(detail.id);
    student.markStale();
    void student.refreshIfStale();
    onsent?.();
  }
</script>

{#if report}
  <div class="stack">
  <div class="line">
    <a class="link" href={iepReportRoute(studentId, report.id)}>{IepWeeklyText.OPEN}</a>
    <Badge label={REPORT_STATUS_LABEL[report.status as keyof typeof REPORT_STATUS_LABEL] ?? report.status} tone={REPORT_STATUS_TONE[report.status as keyof typeof REPORT_STATUS_TONE] ?? BadgeTone.NEUTRAL} />
    <!-- Sent with the week; this is only the way out when it could not be sent then. -->
    {#if detail?.can_submit}
      <Button label={IepWeeklyText.SEND} size={ButtonSize.COMPACT} loading={sending} onclick={send} />
    {/if}
  </div>
  {#if detail && detail.status === IepReportStatus.COORDINATOR_REVIEW && !detail.can_review}
    <p class="muted" role="status">{IepWeeklyText.WAITING}</p>
  {/if}
  {#if detail?.can_review}
    {@const decided = detail}
    {#key `${decided.id}-${decided.version}`}
      <IepWeeklyReview report={decided} onchanged={() => reloadAfterDecision(decided.id)} />
    {/key}
  {/if}
  {#if detail}<IepReportTimeline report={detail} />{/if}
  </div>
{:else}
  <p class="line"><Badge label={IepRunningText.NO_REPORT} tone={BadgeTone.NEUTRAL} /> <span class="muted">{empty ?? IepWeeklyText.NO_REPORT}</span></p>
{/if}

<style lang="scss">
  .stack {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
    margin: 0;
    font-size: var(--text-sm);
  }

  .muted {
    color: var(--color-text-muted);
  }

  .link {
    color: var(--color-primary);
    font-weight: 600;
  }
</style>
