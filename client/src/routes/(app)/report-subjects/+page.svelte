<script lang="ts">
  import { onMount } from "svelte";
  import { Button, Checkbox, EmptyState, ErrorState, InlineLoader, PageHeader, Select, Table } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ReportScale, ReportSubjectsText, SCALE_LABEL } from "#lib/constants/class-report.ts";
  import { ClassText } from "#lib/constants/copy.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { ReportSubjectsAdminState } from "#lib/stores/report-subjects-admin.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";

  const allowed = session.user?.permissions.includes(Permission.REPORT_MANAGE) ?? false;
  const admin = new ReportSubjectsAdminState();
  const columns = [
    { key: "subject", label: ReportSubjectsText.SUBJECT },
    { key: "in", label: ReportSubjectsText.IN_REPORT },
    { key: "scale", label: ReportSubjectsText.SCALE },
  ];
  const scaleOptions = Object.values(ReportScale).map((value) => ({ value, label: SCALE_LABEL[value] }));

  onMount(() => {
    if (allowed) void admin.load();
  });
</script>

<section class="page">
  <PageHeader title={ReportSubjectsText.TITLE}>
    {#snippet action()}
      {#if allowed && admin.status === LoadStatus.OK && admin.grade}
        <Button label={ReportSubjectsText.SAVE} loading={admin.saving} disabled={!admin.canSave} onclick={() => admin.save()} />
      {/if}
    {/snippet}
  </PageHeader>

  {#if !allowed || admin.status === LoadStatus.FORBIDDEN}
    <EmptyState title={ClassText.FORBIDDEN_TITLE} message={ClassText.FORBIDDEN_MESSAGE} />
  {:else if admin.status === LoadStatus.OK && admin.setup}
    {#if admin.setup.grades.length === 0}
      <EmptyState title={ReportSubjectsText.NO_GRADES} />
    {:else}
      <p class="hint">{ReportSubjectsText.HINT}</p>
      <div class="grade">
        <Select
          id="report-grade"
          label={ReportSubjectsText.GRADE}
          options={admin.setup.grades.map((row) => ({ value: row.id, label: row.unit ? `${row.unit.name}: ${row.name}` : row.name }))}
          value={admin.gradeId}
          onchange={(value) => admin.pick(value)}
        />
      </div>
      {#if admin.setup.subjects.length === 0}
        <EmptyState title={ReportSubjectsText.NO_SUBJECTS} />
      {:else}
        <Table {columns} rows={admin.setup.subjects} rowKey={(row) => row.id} caption={ReportSubjectsText.CAPTION}>
          {#snippet cell(row, column)}
            {#if column.key === "subject"}
              {row.name}
            {:else if column.key === "in"}
              <Checkbox id="report-in-{row.id}" label="{ReportSubjectsText.IN_REPORT}: {row.name}" hideLabel checked={row.id in admin.chosen} onchange={(on) => admin.toggle(row.id, on)} />
            {:else if row.id in admin.chosen}
              <Select id="report-scale-{row.id}" label="{ReportSubjectsText.SCALE}: {row.name}" hideLabel options={scaleOptions} value={admin.chosen[row.id]} onchange={(value) => admin.setScale(row.id, value)} />
            {/if}
          {/snippet}
        </Table>
      {/if}
      {#if admin.refusal}<p class="refusal" role="alert">{admin.refusal}</p>{/if}
    {/if}
  {:else if admin.status === LoadStatus.UNAVAILABLE || admin.status === LoadStatus.NOT_FOUND}
    <ErrorState title={ReportSubjectsText.FAILED} onretry={() => admin.load()} />
  {:else}
    <InlineLoader label={ReportSubjectsText.LOADING} />
  {/if}
</section>

<style lang="scss">
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .hint {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .grade {
    max-width: 20rem;
  }

  .refusal {
    color: var(--color-danger);
  }
</style>
