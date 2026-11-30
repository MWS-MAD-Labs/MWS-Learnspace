<script lang="ts">
  import IepDocSection from "#lib/components/iep/IepDocSection.svelte";
  import { EmptyState, Table } from "#lib/components/ui/index.ts";
  import { MidMtssText } from "#lib/constants/class-report.ts";
  import { classInterventionsRoute } from "#lib/constants/routes.ts";
  import type { TableColumn } from "#lib/constants/ui.ts";
  import { longDateLabel } from "#lib/utils/school-date.ts";
  import type { MidStudentReport } from "#lib/validation/mid-report.ts";

  // The MTSS of the student as the report carries it, to look at. It is made in the Interventions of the class, which the link goes to.
  let { mtss, classId, number }: { mtss: MidStudentReport["mtss"]; classId: string; number: number } = $props();

  type Base = MidStudentReport["mtss"]["foundational"][number];
  type Plan = MidStudentReport["mtss"]["plan"][number];
  const baseColumns: TableColumn[] = [
    { key: "area", label: MidMtssText.AREA },
    { key: "band", label: MidMtssText.BAND },
    { key: "tier", label: MidMtssText.TIER },
    { key: "focus_skill", label: MidMtssText.FOCUS },
    { key: "progress_check", label: MidMtssText.CHECK },
  ];
  const planColumns: TableColumn[] = [
    { key: "area", label: MidMtssText.AREA },
    { key: "tier", label: MidMtssText.TIER },
    { key: "strategies", label: MidMtssText.STRATEGIES },
    { key: "short_term_goal", label: MidMtssText.GOAL },
  ];
</script>

<IepDocSection plain id="mid-mtss" {number} title={MidMtssText.TITLE}>
  <p class="muted">{MidMtssText.MADE_IN} <a href={classInterventionsRoute(classId)}>{MidMtssText.OPEN}</a></p>
  <p class="sub">{MidMtssText.BASELINE}</p>
  {#if mtss.foundational.length === 0}
    <EmptyState title={MidMtssText.NO_PLAN} />
  {:else}
    <Table columns={baseColumns} rows={mtss.foundational} rowKey={(row: Base) => row.area} caption={MidMtssText.BASELINE} stackOnMobile={false}>
      {#snippet cell(row: Base, column: TableColumn)}{row[column.key as keyof Base]}{/snippet}
    </Table>
  {/if}
  <p class="sub">{MidMtssText.PLAN}</p>
  {#if mtss.plan.length === 0}
    <p class="muted">{MidMtssText.NO_PLAN}</p>
  {:else}
    <Table columns={planColumns} rows={mtss.plan} rowKey={(row: Plan) => row.area} caption={MidMtssText.PLAN} stackOnMobile={false}>
      {#snippet cell(row: Plan, column: TableColumn)}{row[column.key as keyof Plan]}{/snippet}
    </Table>
  {/if}
  <p class="muted">{MidMtssText.NEXT_CHECK_IN}: {mtss.next_check_in ? longDateLabel(mtss.next_check_in) : MidMtssText.NOT_SET}</p>
</IepDocSection>

<style lang="scss">
  .sub {
    margin: 0;
    font-size: var(--text-sm);
    font-weight: 700;
  }

  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  a {
    color: var(--color-primary);
    font-weight: 500;
  }
</style>
