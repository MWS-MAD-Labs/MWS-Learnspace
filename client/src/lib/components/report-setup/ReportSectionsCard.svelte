<script lang="ts">
  import { ArrowDown, ArrowUp, Pencil, Trash2 } from "@lucide/svelte";
  import { AddButton, Button, Checkbox, Dialog, IconButton, ListPopover, Pagination, SearchInput, Select, Table, TextInput } from "#lib/components/ui/index.ts";
  import { ReportScale, ReportSectionsText, SCALE_LABEL } from "#lib/constants/class-report.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonType, ButtonVariant, IconButtonSize, PageSize } from "#lib/constants/ui.ts";
  import type { ReportSectionsState } from "#lib/stores/report-sections.svelte.ts";
  import { CoverColumn, SectionColumn, coverColumns, coversGroups, coversLabel, sectionColumns, type CoverRow } from "#lib/utils/report-sections.ts";
  import type { GradeSection } from "#lib/validation/class-report.ts";

  // The parts of the Monthly report of the grade, when it has its own: a TK area, subjects together, or a subject under another name.
  let { sections, scaleOptions }: { sections: ReportSectionsState; scaleOptions: { value: ReportScale; label: string; detail?: string }[] } = $props();

  const form = $derived(sections.form);
  const view = $derived(sections.coverView);
  // Search and paging only matter when the subjects do not fit one page.
  const paged = $derived(view.total > Number(PageSize.SMALL));
  const last = $derived(sections.sections.length - 1);
</script>

<section class="sections" aria-labelledby="report-sections-title">
  <div class="head">
    <h3 id="report-sections-title">{ReportSectionsText.TITLE}</h3>
    <AddButton label={ReportSectionsText.ADD} disabled={!sections.canAdd} onclick={() => sections.openAdd()} />
  </div>
  <p class="muted">{sections.sections.length === 0 ? ReportSectionsText.NONE : ReportSectionsText.SOME}</p>
  {#if sections.sections.length > 0}
    <Table columns={sectionColumns} rows={sections.sections} rowKey={(row: GradeSection) => row.id} caption={ReportSectionsText.CAPTION}>
      {#snippet cell(row: GradeSection, column)}
        {#if column.key === SectionColumn.SECTION}
          {row.name}
        {:else if column.key === SectionColumn.COVERS}
          {#if row.subjects.length === 0}
            <span class="muted-name">{coversLabel(row)}</span>
          {:else}
            <ListPopover id="section-covers-{row.id}" label={coversLabel(row)} dialogLabel="{ReportSectionsText.COVERS_TITLE}: {row.name}" groups={coversGroups(row)} />
          {/if}
        {:else if column.key === SectionColumn.SCALE}
          {SCALE_LABEL[row.scale]}
        {:else if column.key === SectionColumn.BY_RELIGION}
          {row.by_religion ? ReportSectionsText.YES : ReportSectionsText.NO}
        {:else}
          {@const index = sections.sections.indexOf(row)}
          <div class="actions">
            <IconButton label="{ReportSectionsText.EDIT}: {row.name}" icon={Pencil} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} disabled={sections.busy} onclick={() => sections.openEdit(row)} />
            <IconButton label="{ReportSectionsText.MOVE_UP}: {row.name}" icon={ArrowUp} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} disabled={sections.busy || index === 0} onclick={() => void sections.move(row, -1)} />
            <IconButton label="{ReportSectionsText.MOVE_DOWN}: {row.name}" icon={ArrowDown} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} disabled={sections.busy || index === last} onclick={() => void sections.move(row, 1)} />
            <IconButton label="{ReportSectionsText.REMOVE}: {row.name}" icon={Trash2} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} disabled={sections.busy} onclick={() => void sections.remove(row)} />
          </div>
        {/if}
      {/snippet}
    </Table>
  {/if}
</section>

{#snippet pages()}
  <Pagination id="report-section-pages" slice={view.slice} pageSize={view.pageSize} onpage={(page) => view.goTo(page)} onpagesize={(size) => view.setPageSize(size)} />
{/snippet}

<Dialog id="report-section" title={sections.editing ? ReportSectionsText.EDIT_TITLE : ReportSectionsText.ADD_TITLE} open={form !== null} onclose={() => sections.close()} wide>
  {#if form}
    <form
      id="report-section-fields"
      class="fields"
      onsubmit={(event) => {
        event.preventDefault();
        void sections.save();
      }}
    >
      <TextInput
        id="report-section-name"
        label={ReportSectionsText.NAME}
        required
        maxlength={LIMITS.REPORT_SECTION_NAME_MAX}
        showCount
        value={form.name}
        error={sections.nameTaken ? ReportSectionsText.NAME_TAKEN : undefined}
        oninput={(value) => sections.setName(value)}
      />
      <div class="pair">
        <Select id="report-section-scale" label={ReportSectionsText.SCALE} required options={scaleOptions} value={form.scale} onchange={(value) => sections.setScale(value)} />
        <div class="religion">
          <Checkbox id="report-section-religion" label={ReportSectionsText.BY_RELIGION} checked={form.by_religion} onchange={(on) => sections.setByReligion(on)} />
          <p class="muted">{ReportSectionsText.BY_RELIGION_HINT}</p>
        </div>
      </div>
      <div class="subjects">
        <div class="subjects-head">
          <p class="label">{ReportSectionsText.SUBJECTS} <span class="count">· {sections.coveredCount} {ReportSectionsText.COVERED_COUNT}</span></p>
          <p class="muted">{ReportSectionsText.SUBJECTS_HINT}</p>
        </div>
        {#if paged}
          <SearchInput id="report-section-search" label={ReportSectionsText.SEARCH} placeholder={ReportSectionsText.SEARCH_PLACEHOLDER} maxlength={LIMITS.SEARCH_MAX} clearLabel="Clear search" value={view.search} oninput={(value) => view.setSearch(value)} />
        {/if}
        {#if view.slice.total === 0}
          <p class="muted">{ReportSectionsText.NO_MATCH}</p>
        {:else}
          <Table footer={paged ? pages : undefined} columns={coverColumns} rows={view.slice.rows} rowKey={(row: CoverRow) => row.id} caption={ReportSectionsText.SUBJECTS}>
            {#snippet cell(row: CoverRow, column)}
              {#if column.key === CoverColumn.COVERED}
                <Checkbox id="report-section-cover-{row.id}" label="{ReportSectionsText.COVERED}: {row.name}" hideLabel checked={form.subject_ids.includes(row.id)} onchange={(on) => sections.toggleSubject(row.id, on)} />
              {:else if column.key === CoverColumn.SUBJECT}
                {row.name}
              {:else}
                <span class:muted-name={row.pillar === null}>{row.pillarLabel}</span>
              {/if}
            {/snippet}
          </Table>
        {/if}
      </div>
      {#if sections.refusal}<p class="refusal" role="alert">{sections.refusal}</p>{/if}
    </form>
  {/if}
  {#snippet footer()}
    <Button label={ReportSectionsText.CANCEL} variant={ButtonVariant.GHOST} onclick={() => sections.close()} />
    <Button label={ReportSectionsText.SAVE} type={ButtonType.SUBMIT} form="report-section-fields" loading={sections.saving} disabled={!sections.canSave} />
  {/snippet}
</Dialog>

<style lang="scss">
  .sections {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .head {
    display: flex;
    gap: var(--space-3);
    align-items: center;
    justify-content: space-between;

    h3 {
      margin: 0;
      font-size: var(--text-md);
      font-weight: 600;
    }
  }

  .actions {
    display: flex;
    gap: var(--space-1);
    justify-content: flex-end;
  }

  .fields {
    display: flex;
    flex-direction: column;
    gap: var(--space-5);
  }

  // Scale and By Religion share a row; the checkbox sits level with the select box.
  .pair {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: var(--space-4);
    align-items: start;

    @include below-desktop {
      grid-template-columns: 1fr;
    }
  }

  .religion {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    padding-top: var(--space-6);

    @include below-desktop {
      padding-top: 0;
    }
  }

  .subjects {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .subjects-head {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  .count {
    color: var(--color-text-muted);
    font-weight: 400;
  }

  .label {
    margin: 0;
    font-size: var(--text-sm);
    font-weight: 500;
  }

  .muted,
  .muted-name {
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
