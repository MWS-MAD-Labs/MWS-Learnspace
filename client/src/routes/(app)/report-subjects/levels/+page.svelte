<script lang="ts">
  import { onMount } from "svelte";
  import { Trash2 } from "@lucide/svelte";
  import { AddButton, Button, EmptyState, ErrorState, IconButton, InlineLoader, NavList, Panel, Section, Select, TextInput } from "#lib/components/ui/index.ts";
  import { NARRATIVE_KIND_LABEL, NarrativeKind, ReportScaleText } from "#lib/constants/class-narrative.ts";
  import { ReportScale, SCALE_LABEL, SubjectScaleText } from "#lib/constants/class-report.ts";
  import { scaleNameError, unitGroups } from "#lib/utils/report-subjects.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ReportSubjectsText } from "#lib/constants/class-report.ts";
  import { ClassText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import { ReportSubjectsAdminState } from "#lib/stores/report-subjects-admin.svelte.ts";

  const admin = new ReportSubjectsAdminState(true);
  const scaleKindOptions = Object.values(NarrativeKind).map((value) => ({ value, label: NARRATIVE_KIND_LABEL[value] }));
  const subjectScaleKinds = Object.values(ReportScale).map((value) => ({ value, label: SCALE_LABEL[value] }));

  onMount(() => void admin.load());
</script>

{#if admin.status === LoadStatus.FORBIDDEN}
  <EmptyState title={ClassText.FORBIDDEN_TITLE} message={ClassText.FORBIDDEN_MESSAGE} />
{:else if admin.status === LoadStatus.OK && admin.setup}
  {#if admin.setup.units.length === 0}
    <EmptyState title={ReportSubjectsText.NO_UNITS} />
  {:else}
    <Section title={admin.unit ? `${ReportScaleText.TITLE} · ${admin.unit.name}` : ReportScaleText.TITLE}>
      <div class="layout">
        <NavList label={ReportSubjectsText.UNITS} groups={unitGroups(admin.setup)} selected={admin.unitId} onselect={(value) => admin.pickUnit(value)} />
        {#if admin.unit}
          <div class="content">
            <Panel title={ReportScaleText.SUB_TITLE}>
              {#snippet aside()}
                <div class="panel-actions">
                  <AddButton label={admin.canAddLevel ? ReportScaleText.ADD : `${ReportScaleText.MAX_REACHED} ${LIMITS.SCALE_LEVELS_MAX}`} disabled={!admin.canAddLevel} onclick={() => admin.addLevel()} />
                  <Button label={ReportSubjectsText.SAVE} ariaLabel={ReportScaleText.SAVE} title={ReportScaleText.SAVE} disabled={!admin.canSaveScale} loading={admin.savingScale} onclick={() => void admin.saveScale()} />
                </div>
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
            </Panel>
            <Panel title={SubjectScaleText.TITLE}>
              {#snippet aside()}
                <div class="panel-actions">
                  <AddButton label={admin.canAddSubjectLevel ? SubjectScaleText.ADD : `${ReportScaleText.MAX_REACHED} ${LIMITS.SCALE_LEVELS_MAX}`} disabled={!admin.canAddSubjectLevel} onclick={() => admin.addSubjectLevel()} />
                  <Button label={ReportSubjectsText.SAVE} ariaLabel={SubjectScaleText.SAVE} title={SubjectScaleText.SAVE} disabled={!admin.canSaveSubjectScale} loading={admin.savingSubjectScale} onclick={() => void admin.saveSubjectScale()} />
                </div>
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
            </Panel>
          </div>
        {/if}
      </div>
    </Section>
  {/if}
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
    gap: var(--space-8);
    min-width: 0;
  }



  .kind {
    align-self: flex-start;
  }



  .panel-actions {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    margin-left: auto;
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

  .phase-name {
    display: flex;
    flex: none;
    align-items: center;
    min-height: var(--control-height);
    width: 4rem;
    font-variant-numeric: tabular-nums;
    font-weight: 600;
  }





</style>
