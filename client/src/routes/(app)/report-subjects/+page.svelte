<script lang="ts">
  import { Merge } from "@lucide/svelte";
  import { onMount } from "svelte";
  import { Button, Checkbox, Dialog, EmptyState, ErrorState, IconButton, InlineLoader, ListPopover, NavList, Pagination, SearchInput, Section, Select, Table } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ReportScale, ReportSubjectsText } from "#lib/constants/class-report.ts";
  import { ClassText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import ReportSectionsCard from "#lib/components/report-setup/ReportSectionsCard.svelte";
  import { ReportSectionsState } from "#lib/stores/report-sections.svelte.ts";
  import { ReportSubjectsAdminState } from "#lib/stores/report-subjects-admin.svelte.ts";
  import { SubjectColumn, UnitSubjectColumn, gradeGroups, paged, subjectColumns, unitSubjectColumns } from "#lib/utils/report-subjects.ts";

  const admin = new ReportSubjectsAdminState();
  const sections = new ReportSectionsState(
    () => admin.grade,
    (gradeId, list) => admin.setSections(gradeId, list),
  );

  onMount(() => void admin.load());
</script>

{#snippet gradePages()}
  <Pagination id="grade-subjects-pages" slice={admin.gradeView.slice} pageSize={admin.gradeView.pageSize} onpage={(page) => admin.gradeView.goTo(page)} onpagesize={(size) => admin.gradeView.setPageSize(size)} />
{/snippet}
{#snippet unitPages()}
  <Pagination id="unit-subjects-pages" slice={admin.unitView.slice} pageSize={admin.unitView.pageSize} onpage={(page) => admin.unitView.goTo(page)} onpagesize={(size) => admin.unitView.setPageSize(size)} />
{/snippet}

{#if admin.status === LoadStatus.FORBIDDEN}
  <EmptyState title={ClassText.FORBIDDEN_TITLE} message={ClassText.FORBIDDEN_MESSAGE} />
{:else if admin.status === LoadStatus.OK && admin.setup}
  {#if admin.setup.grades.length === 0}
    <EmptyState title={ReportSubjectsText.NO_GRADES} />
  {:else}
    <Section title={admin.unitId && admin.unit ? `${ReportSubjectsText.SUBJECTS_TITLE} · ${admin.unit.name} · ${ReportSubjectsText.ALL_GRADES}` : `${ReportSubjectsText.SUBJECTS_TITLE} · ${admin.grade?.name ?? ""}`}>
      {#snippet actions()}
        {#if admin.unitId && admin.unit}
          <Button label={ReportSubjectsText.CANCEL} ariaLabel={ReportSubjectsText.CANCEL_SUBJECTS} title={ReportSubjectsText.CANCEL_SUBJECTS} variant={ButtonVariant.OUTLINE} disabled={!admin.unitDirty || admin.savingUnit} onclick={() => admin.pick(admin.selected)} />
          <Button label={ReportSubjectsText.SAVE} ariaLabel={ReportSubjectsText.SAVE_UNIT_SCALES} title={ReportSubjectsText.SAVE_UNIT_SCALES} loading={admin.savingUnit} disabled={!admin.canSaveUnit} onclick={() => void admin.saveUnit()} />
        {:else}
          <Button label={ReportSubjectsText.CANCEL} ariaLabel={ReportSubjectsText.CANCEL_SUBJECTS} title={ReportSubjectsText.CANCEL_SUBJECTS} variant={ButtonVariant.OUTLINE} disabled={!admin.dirty || admin.saving} onclick={() => admin.pick(admin.gradeId)} />
          <Button label={ReportSubjectsText.SAVE} ariaLabel={ReportSubjectsText.SAVE_SUBJECTS} title={ReportSubjectsText.SAVE_SUBJECTS} loading={admin.saving} disabled={!admin.canSave} onclick={() => void admin.save()} />
        {/if}
      {/snippet}
      <div class="layout">
        <NavList label={ReportSubjectsText.GRADES} groups={gradeGroups(admin.setup.grades)} selected={admin.selected} onselect={(value) => admin.pick(value)} />
        <div class="content">
          {#if admin.refusal}<p class="refusal" role="alert">{admin.refusal}</p>{/if}
          {#if admin.unitId && admin.unit}
            {#if admin.unitRows.length === 0}
              <p class="muted">{ReportSubjectsText.NO_SUBJECTS}</p>
            {:else}
              {#if paged(admin.unitView)}
                <SearchInput id="unit-subjects-search" label={ReportSubjectsText.SEARCH} placeholder={ReportSubjectsText.SEARCH_PLACEHOLDER} maxlength={LIMITS.SEARCH_MAX} clearLabel="Clear search" value={admin.unitView.search} oninput={(value) => admin.unitView.setSearch(value)} />
              {/if}
              <Table footer={paged(admin.unitView) ? unitPages : undefined} columns={unitSubjectColumns} rows={admin.unitView.slice.rows} rowKey={(subject) => subject.id} caption={ReportSubjectsText.UNIT_CAPTION}>
                {#snippet cell(subject, column)}
                  {#if column.key === UnitSubjectColumn.SUBJECT}
                    {subject.name}
                  {:else if column.key === UnitSubjectColumn.GRADES}
                    <ListPopover id="unit-grades-{subject.id}" label={String(subject.grades.length)} dialogLabel="{ReportSubjectsText.UNIT_GRADES}: {subject.name}" groups={[{ items: subject.grades.map((label) => ({ label })) }]} />
                  {:else if column.key === UnitSubjectColumn.BY_RELIGION}
                    <Checkbox id="unit-religion-{subject.id}" label="{ReportSubjectsText.BY_RELIGION}: {subject.name}" hideLabel checked={admin.unitReligion[subject.id] ?? false} onchange={(on) => admin.setUnitReligion(subject.id, on)} />
                  {:else}
                    <div class="scale"><Select id="unit-scale-{subject.id}" label="{ReportSubjectsText.SCALE}: {subject.name}" hideLabel placeholder={ReportSubjectsText.VARIES} options={admin.scaleOptions} value={admin.unitChosen[subject.id] ?? ""} onchange={(value) => admin.setUnitScale(subject.id, value as ReportScale)} /></div>
                  {/if}
                {/snippet}
              </Table>
            {/if}
          {:else if admin.shown.length === 0}
            <p class="muted">{ReportSubjectsText.NO_SUBJECTS}</p>
          {:else}
            {#if paged(admin.gradeView)}
              <SearchInput id="grade-subjects-search" label={ReportSubjectsText.SEARCH} placeholder={ReportSubjectsText.SEARCH_PLACEHOLDER} maxlength={LIMITS.SEARCH_MAX} clearLabel="Clear search" value={admin.gradeView.search} oninput={(value) => admin.gradeView.setSearch(value)} />
            {/if}
            <Table footer={paged(admin.gradeView) ? gradePages : undefined} columns={subjectColumns(admin.fromCentral)} rows={admin.gradeView.slice.rows} rowKey={(subject) => subject.id} caption={ReportSubjectsText.CAPTION}>
              {#snippet cell(subject, column)}
                {#if column.key === SubjectColumn.SUBJECT}
                  <span class:muted-name={!(subject.id in admin.chosen)}>{subject.name}</span>
                {:else if column.key === SubjectColumn.IN_REPORT}
                  <Checkbox id="report-in-{subject.id}" label="{ReportSubjectsText.IN_REPORT}: {subject.name}" hideLabel checked={subject.id in admin.chosen} onchange={(on) => admin.toggle(subject.id, on)} />
                {:else if column.key === SubjectColumn.SCALE}
                  {#if subject.id in admin.chosen}
                    <div class="scale"><Select id="report-scale-{subject.id}" label="{ReportSubjectsText.SCALE}: {subject.name}" hideLabel options={admin.scaleOptions} value={admin.chosen[subject.id]} onchange={(value) => admin.setScale(subject.id, value)} /></div>
                  {:else}
                    <span class="muted-name">{ClassText.EMPTY_VALUE}</span>
                  {/if}
                {:else if (admin.setup?.subjects.length ?? 0) > 1}
                  <IconButton label="{ReportSubjectsText.MERGE}: {subject.name}" icon={Merge} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => admin.startMerge(subject)} />
                {/if}
              {/snippet}
            </Table>
          {/if}
          {#if !admin.unitId && admin.grade}
            <ReportSectionsCard {sections} scaleOptions={admin.scaleOptions} />
          {/if}
        </div>
      </div>
    </Section>
  {/if}
  <Dialog id="merge-subject" title={ReportSubjectsText.MERGE_TITLE} open={admin.mergeFrom !== null} onclose={() => admin.cancelMerge()}>
    <div class="merge">
      <Select id="merge-into" label={ReportSubjectsText.MERGE_INTO} options={admin.mergeTargets.map((row) => ({ value: row.id, label: row.name }))} value={admin.mergeInto} onchange={(value) => (admin.mergeInto = value)} />
      <p class="muted" aria-live="polite">{admin.mergeSentence}</p>
      {#if admin.mergeRefusal}<p class="refusal" role="alert">{admin.mergeRefusal}</p>{/if}
    </div>
    {#snippet footer()}
      <Button label={ReportSubjectsText.CANCEL} variant={ButtonVariant.OUTLINE} onclick={() => admin.cancelMerge()} />
      <Button label={ReportSubjectsText.MERGE_CONFIRM} loading={admin.merging} disabled={!admin.canMerge} onclick={() => admin.merge()} />
    {/snippet}
  </Dialog>
{:else if admin.status === LoadStatus.UNAVAILABLE || admin.status === LoadStatus.NOT_FOUND}
  <ErrorState title={ReportSubjectsText.FAILED} onretry={() => admin.load()} />
{:else}
  <InlineLoader label={ReportSubjectsText.LOADING} />
{/if}

<style lang="scss">
  // The list and the content start on one line, under the head of the section.
  .layout {
    display: flex;
    gap: var(--space-6);
    align-items: flex-start;

    @include below-desktop {
      flex-direction: column;
      align-items: stretch;
    }
  }

  .content {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: var(--space-4);
    min-width: 0;
  }

  .scale {
    min-width: 11.25rem;
    max-width: 15rem;
  }

  .muted-name {
    color: var(--color-text-muted);
  }










  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .merge {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .refusal {
    margin: 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }
</style>
