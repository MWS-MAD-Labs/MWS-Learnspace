<script lang="ts">
  import { ArrowDown, ArrowUp, Merge, Trash2 } from "@lucide/svelte";
  import { onMount } from "svelte";
  import { AddButton, Button, Checkbox, Dialog, EmptyState, ErrorState, IconButton, InlineLoader, ListPopover, MultiSelect, NavList, Page, PageHeader, Section, Select, Table, TextInput } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { NARRATIVE_KIND_LABEL, NarrativeKind, REVIEW_KIND_LABEL, ReportScaleText, ReviewChainText, ReviewKind } from "#lib/constants/class-narrative.ts";
  import { ReportScale, ReportSubjectsText, SCALE_LABEL, SubjectScaleText } from "#lib/constants/class-report.ts";
  import { ClassText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { ReportSubjectsAdminState } from "#lib/stores/report-subjects-admin.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { SubjectColumn, UnitSubjectColumn, gradeGroups, scaleNameError, subjectColumns, unitSubjectColumns } from "#lib/utils/report-subjects.ts";

  const allowed = session.user?.permissions.includes(Permission.REPORT_MANAGE) ?? false;
  const admin = new ReportSubjectsAdminState();
  const kindOptions = Object.values(ReviewKind).map((value) => ({ value, label: REVIEW_KIND_LABEL[value] }));
  const scaleKindOptions = Object.values(NarrativeKind).map((value) => ({ value, label: NARRATIVE_KIND_LABEL[value] }));
  const subjectScaleKinds = Object.values(ReportScale).map((value) => ({ value, label: SCALE_LABEL[value] }));

  onMount(() => {
    if (allowed) void admin.load();
  });
</script>

<Page>
  <PageHeader title={ReportSubjectsText.TITLE} />

  {#if !allowed || admin.status === LoadStatus.FORBIDDEN}
    <EmptyState title={ClassText.FORBIDDEN_TITLE} message={ClassText.FORBIDDEN_MESSAGE} />
  {:else if admin.status === LoadStatus.OK && admin.setup}
    {#if admin.setup.grades.length === 0}
      <EmptyState title={ReportSubjectsText.NO_GRADES} />
    {:else}
      <div class="layout">
        <NavList label={ReportSubjectsText.GRADES} groups={gradeGroups(admin.setup.grades)} selected={admin.selected} onselect={(value) => admin.pick(value)} />
        <div class="sections">
          {#if admin.unitId && admin.unit}
          <Section title="{ReportSubjectsText.SUBJECTS_TITLE} · {admin.unit.name} · {ReportSubjectsText.ALL_GRADES}">
            {#snippet actions()}
              <Button label={ReportSubjectsText.CANCEL} ariaLabel={ReportSubjectsText.CANCEL_SUBJECTS} title={ReportSubjectsText.CANCEL_SUBJECTS} variant={ButtonVariant.OUTLINE} disabled={!admin.unitDirty || admin.savingUnit} onclick={() => admin.pick(admin.selected)} />
              <Button label={ReportSubjectsText.SAVE} ariaLabel={ReportSubjectsText.SAVE_UNIT_SCALES} title={ReportSubjectsText.SAVE_UNIT_SCALES} loading={admin.savingUnit} disabled={!admin.canSaveUnit} onclick={() => void admin.saveUnit()} />
            {/snippet}
            {#if admin.refusal}<p class="refusal" role="alert">{admin.refusal}</p>{/if}
            {#if admin.unitRows.length === 0}
              <p class="muted">{ReportSubjectsText.NO_SUBJECTS}</p>
            {:else}
              <Table columns={unitSubjectColumns} rows={admin.unitRows} rowKey={(subject) => subject.id} caption={ReportSubjectsText.UNIT_CAPTION}>
                {#snippet cell(subject, column)}
                  {#if column.key === UnitSubjectColumn.SUBJECT}
                    {subject.name}
                  {:else if column.key === UnitSubjectColumn.GRADES}
                    <ListPopover id="unit-grades-{subject.id}" label={String(subject.grades.length)} dialogLabel="{ReportSubjectsText.UNIT_GRADES}: {subject.name}" groups={[{ items: subject.grades.map((label) => ({ label })) }]} />
                  {:else}
                    <div class="scale"><Select id="unit-scale-{subject.id}" label="{ReportSubjectsText.SCALE}: {subject.name}" hideLabel placeholder={ReportSubjectsText.VARIES} options={admin.scaleOptions} value={admin.unitChosen[subject.id] ?? ""} onchange={(value) => admin.setUnitScale(subject.id, value as ReportScale)} /></div>
                  {/if}
                {/snippet}
              </Table>
            {/if}
          </Section>
          {:else}
          <Section title="{ReportSubjectsText.SUBJECTS_TITLE} · {admin.grade?.name ?? ''}">
            {#snippet actions()}
              <Button label={ReportSubjectsText.CANCEL} ariaLabel={ReportSubjectsText.CANCEL_SUBJECTS} title={ReportSubjectsText.CANCEL_SUBJECTS} variant={ButtonVariant.OUTLINE} disabled={!admin.dirty || admin.saving} onclick={() => admin.pick(admin.gradeId)} />
              <Button label={ReportSubjectsText.SAVE} ariaLabel={ReportSubjectsText.SAVE_SUBJECTS} title={ReportSubjectsText.SAVE_SUBJECTS} loading={admin.saving} disabled={!admin.canSave} onclick={() => void admin.save()} />
            {/snippet}
            {#if admin.refusal}<p class="refusal" role="alert">{admin.refusal}</p>{/if}
            {#if admin.shown.length === 0}
              <p class="muted">{ReportSubjectsText.NO_SUBJECTS}</p>
            {:else}
              <Table columns={subjectColumns(admin.fromCentral)} rows={admin.shown} rowKey={(subject) => subject.id} caption={ReportSubjectsText.CAPTION}>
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
          </Section>
          {/if}
          {#if admin.unit}
            <Section title="{ReviewChainText.TITLE} · {admin.unit.name}">
              {#snippet actions()}
                <AddButton label={ReviewChainText.ADD_PHASE} disabled={!admin.canAddPhase} onclick={() => admin.addPhase()} />
                <Button label={ReportSubjectsText.SAVE} ariaLabel={ReviewChainText.SAVE} title={ReviewChainText.SAVE} disabled={!admin.canSaveChain} loading={admin.savingChain} onclick={() => void admin.saveChain()} />
              {/snippet}
              <div class="kind">
                <Select id="review-kind" label={ReviewChainText.KIND} hideLabel prefix={ReviewChainText.KIND} options={kindOptions} value={admin.kind} disabled={admin.chainDirty} onchange={(value) => admin.showKind(value)} />
              </div>
              <ol class="phases">
                {#each admin.phases as ids, index (index)}
                  <li class="phase">
                    <div class="phase-title">
                      <TextInput
                        id="review-phase-name-{index}"
                        label="{ReviewChainText.NAME}: {ReviewChainText.PHASE} {index + 1}"
                        hideLabel
                        placeholder="{ReviewChainText.PHASE} {index + 1}"
                        value={admin.names[index] ?? ""}
                        maxlength={LIMITS.REVIEW_PHASE_NAME_MAX}
                        showCount
                        oninput={(value) => admin.setName(index, value)}
                      />
                    </div>
                    <div class="reviewers">
                      <span class="muted" aria-hidden="true">{ReviewChainText.REVIEWERS}</span>
                      <MultiSelect
                        id="review-phase-{index}"
                        label="{ReviewChainText.REVIEWERS}: {ReviewChainText.PHASE} {index + 1}"
                        hideLabel
                        options={admin.optionsFor(index)}
                        values={ids}
                        placeholder={ReviewChainText.PLACEHOLDER}
                        manyLabel={ReviewChainText.MANY}
                        max={LIMITS.REVIEWERS_PER_PHASE_MAX}
                        error={admin.isEmpty(index) ? ReviewChainText.NO_REVIEWERS : undefined}
                        onchange={(values) => admin.setReviewers(index, values)}
                      />
                    </div>
                    <div class="phase-actions">
                      <IconButton label="{ReviewChainText.MOVE_UP}: {index + 1}" icon={ArrowUp} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} disabled={index === 0} onclick={() => admin.movePhase(index, -1)} />
                      <IconButton label="{ReviewChainText.MOVE_DOWN}: {index + 1}" icon={ArrowDown} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} disabled={index === admin.phases.length - 1} onclick={() => admin.movePhase(index, 1)} />
                      <IconButton label="{ReviewChainText.REMOVE_PHASE}: {index + 1}" icon={Trash2} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => admin.removePhase(index)} />
                    </div>
                  </li>
                {/each}
              </ol>
            </Section>
            <Section title="{ReportScaleText.TITLE} · {admin.unit.name}">
              {#snippet actions()}
                <AddButton label={admin.canAddLevel ? ReportScaleText.ADD : `${ReportScaleText.MAX_REACHED} ${LIMITS.SCALE_LEVELS_MAX}`} disabled={!admin.canAddLevel} onclick={() => admin.addLevel()} />
                <Button label={ReportSubjectsText.SAVE} ariaLabel={ReportScaleText.SAVE} title={ReportScaleText.SAVE} disabled={!admin.canSaveScale} loading={admin.savingScale} onclick={() => void admin.saveScale()} />
              {/snippet}
              <div class="kind">
                <Select id="scale-kind" label={ReportScaleText.KIND_LABEL} hideLabel prefix={ReportScaleText.KIND} options={scaleKindOptions} value={admin.scaleKind} disabled={admin.scaleDirty} onchange={(value) => admin.showScale(value)} />
              </div>
              <ol class="levels">
                {#each admin.levels as name, index (index)}
                  <li class="level">
                    <div class="level-head">
                      <span class="phase-name">{ReportScaleText.LEVEL} {index + 1}</span>
                      <IconButton label="{ReportScaleText.REMOVE}: {index + 1}" icon={Trash2} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} disabled={!admin.canRemoveLevel} onclick={() => admin.removeLevel(index)} />
                    </div>
                    <TextInput id="scale-level-{index}" label="{ReportScaleText.LEVEL} {index + 1}" hideLabel value={name} maxlength={LIMITS.SCALE_LEVEL_NAME_MAX} error={scaleNameError(admin.levels, index)} oninput={(value) => admin.setLevelName(index, value)} />
                  </li>
                {/each}
              </ol>
            </Section>
            <Section title="{SubjectScaleText.TITLE} · {admin.unit.name}">
              {#snippet actions()}
                <AddButton label={admin.canAddSubjectLevel ? SubjectScaleText.ADD : `${ReportScaleText.MAX_REACHED} ${LIMITS.SCALE_LEVELS_MAX}`} disabled={!admin.canAddSubjectLevel} onclick={() => admin.addSubjectLevel()} />
                <Button label={ReportSubjectsText.SAVE} ariaLabel={SubjectScaleText.SAVE} title={SubjectScaleText.SAVE} disabled={!admin.canSaveSubjectScale} loading={admin.savingSubjectScale} onclick={() => void admin.saveSubjectScale()} />
              {/snippet}
              <div class="kind">
                <Select id="subject-scale" label={SubjectScaleText.SCALE_LABEL} hideLabel prefix={SubjectScaleText.SCALE} options={subjectScaleKinds} value={admin.subjectScale} disabled={admin.subjectScaleDirty} onchange={(value) => admin.showSubjectScale(value as ReportScale)} />
              </div>
              <ol class="levels">
                {#each admin.subjectLevels as name, index (index)}
                  <li class="level">
                    <div class="level-head">
                      <span class="phase-name">{ReportScaleText.LEVEL} {index + 1}</span>
                      <IconButton label="{SubjectScaleText.REMOVE}: {index + 1}" icon={Trash2} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} disabled={!admin.canRemoveSubjectLevel} onclick={() => admin.removeSubjectLevel(index)} />
                    </div>
                    <TextInput id="subject-level-{index}" label="{SCALE_LABEL[admin.subjectScale]}: {ReportScaleText.LEVEL} {index + 1}" hideLabel value={name} maxlength={LIMITS.SCALE_LEVEL_NAME_MAX} error={scaleNameError(admin.subjectLevels, index)} oninput={(value) => admin.setSubjectLevelName(index, value)} />
                  </li>
                {/each}
              </ol>
            </Section>
          {/if}
        </div>
      </div>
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
</Page>

<style lang="scss">
  .layout {
    display: flex;
    gap: var(--space-6);
    align-items: flex-start;

    @include below-desktop {
      flex-direction: column;
      align-items: stretch;
    }
  }

  .sections {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: var(--space-8);
    min-width: 0;
  }

  .scale {
    min-width: 11.25rem;
    max-width: 15rem;
  }

  .muted-name {
    color: var(--color-text-muted);
  }

  .kind {
    align-self: flex-start;
  }

  .phases {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  // The name and the actions stand beside the input itself, not beside the input and the count under it.
  .phase {
    display: flex;
    align-items: flex-start;
    gap: var(--space-4);
    padding: var(--space-3) var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
  }

  // The levels side by side, lowest first, each its name over its input; as many a row as fit, three to six in all.
  .levels {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr));
    gap: var(--space-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .level {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    min-width: 0;
    padding: var(--space-2) var(--space-3) var(--space-3);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
  }

  .level-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    margin-right: calc(var(--space-2) * -1);

    .phase-name {
      width: auto;
      min-height: 0;
    }
  }

  .phase-title {
    flex: none;
    width: 14rem;
  }

  .phase-name {
    display: flex;
    flex: none;
    align-items: center;
    min-height: var(--control-height);
    width: 4rem;
    font-variant-numeric: tabular-nums;
    font-weight: 600;
  }

  .reviewers {
    display: flex;
    flex: 1;
    align-items: flex-start;
    gap: var(--space-3);
    min-width: 0;

    > .muted {
      display: flex;
      align-items: center;
      min-height: var(--control-height);
    }

    > :global(:last-child) {
      flex: 1;
      min-width: 0;
    }
  }

  .phase-actions {
    display: flex;
    align-items: center;
    min-height: var(--control-height);
    gap: var(--space-1);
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
