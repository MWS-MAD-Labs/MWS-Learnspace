<script lang="ts">
  import { onMount } from "svelte";
  import { ArrowDown, ArrowUp, CalendarX2, ClipboardPaste, Copy, Trash2 } from "@lucide/svelte";
  import { AddButton, Button, EmptyState, ErrorState, IconButton, InlineLoader, MultiSelect, NavList, Section, Select } from "#lib/components/ui/index.ts";
  import { REVIEW_KIND_LABEL, ReviewChainText, ReviewKind, ReviewScope } from "#lib/constants/class-narrative.ts";
  import { unitGroups } from "#lib/utils/report-subjects.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ReportSubjectsText } from "#lib/constants/class-report.ts";
  import { ClassText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import { ReportSubjectsAdminState } from "#lib/stores/report-subjects-admin.svelte.ts";

  const admin = new ReportSubjectsAdminState(true);
  const kindOptions = Object.values(ReviewKind).map((value) => ({ value, label: REVIEW_KIND_LABEL[value] }));

  onMount(() => void Promise.all([admin.load(), admin.loadPeriods()]));
</script>

{#if admin.status === LoadStatus.FORBIDDEN}
  <EmptyState title={ClassText.FORBIDDEN_TITLE} message={ClassText.FORBIDDEN_MESSAGE} />
{:else if admin.status === LoadStatus.OK && admin.setup}
  {#if admin.setup.units.length === 0}
    <EmptyState title={ReportSubjectsText.NO_UNITS} />
  {:else}
    <Section title={admin.unit ? `${ReviewChainText.TITLE} · ${admin.unit.name}` : ReviewChainText.TITLE}>
      {#snippet actions()}
        {#if admin.unit}
          <IconButton label={ReviewChainText.COPY} icon={Copy} variant={ButtonVariant.GHOST} disabled={!admin.canCopy} onclick={() => admin.copyPhases()} />
          <IconButton label={ReviewChainText.PASTE} icon={ClipboardPaste} variant={ButtonVariant.GHOST} disabled={!admin.canPaste} onclick={() => admin.pastePhases()} />
          <AddButton label={ReviewChainText.ADD_PHASE} disabled={!admin.canAddPhase} onclick={() => admin.addPhase()} />
          <Button label={ReportSubjectsText.SAVE} ariaLabel={ReviewChainText.SAVE} title={ReviewChainText.SAVE} disabled={!admin.canSaveChain} loading={admin.savingChain} onclick={() => void admin.saveChain()} />
        {/if}
      {/snippet}
      <div class="layout">
        <NavList label={ReportSubjectsText.UNITS} groups={unitGroups(admin.setup)} selected={admin.unitId} onselect={(value) => admin.pickUnit(value)} />
        {#if admin.unit}
          <div class="content">
            <div class="kind">
              <Select id="review-scope" label={ReviewChainText.SCOPE} hideLabel prefix={ReviewChainText.SCOPE} options={[{ value: ReviewScope.UNIT, label: ReviewChainText.UNIT_SCOPE }, { value: ReviewScope.CLASS, label: ReviewChainText.CLASS_SCOPE }]} value={admin.classScope} disabled={admin.chainDirty} onchange={(value) => void admin.setReviewScope(value as ReviewScope)} />
              {#if admin.classScope === ReviewScope.CLASS}
                <Select id="review-class" label={ReviewChainText.CLASS} hideLabel prefix={ReviewChainText.CLASS} options={admin.classes.map((klass) => ({ value: klass.id, label: `${klass.gradeName} · ${klass.name}` }))} value={admin.classId} disabled={admin.chainDirty} onchange={(value) => void admin.pickClass(value)} />
              {/if}
              <Select id="review-kind" label={ReviewChainText.KIND} hideLabel prefix={ReviewChainText.KIND} options={kindOptions} value={admin.kind} disabled={admin.chainDirty} onchange={(value) => admin.showKind(value)} />
              {#if admin.hasPeriods}
                <Select id="review-period" label={ReviewChainText.EFFECTIVE_FROM} hideLabel prefix={ReviewChainText.EFFECTIVE_FROM} options={admin.periodOptions} value={admin.period} disabled={admin.chainDirty} onchange={(value) => admin.pickPeriod(value)} />
                {#if admin.isLaterVersion}
                  <IconButton label={ReviewChainText.REMOVE_VERSION} icon={CalendarX2} variant={ButtonVariant.GHOST} disabled={!admin.canRemoveVersion} onclick={() => void admin.removeVersion()} />
                {/if}
              {/if}
            </div>
            {#if admin.classScope === ReviewScope.CLASS && admin.classChain?.inherited}<p class="muted" role="note">{ReviewChainText.INHERITED}</p>{/if}
            {#if admin.periodNote}<p class="muted" role="note">{admin.periodNote}</p>{/if}
            <ol class="phases">
              {#each admin.phases as ids, index (index)}
                <li class="phase">
                  <span class="phase-name">{admin.phaseNameOf(index)}</span>
                  <div class="reviewers">
                    <span class="muted" aria-hidden="true">{ReviewChainText.REVIEWERS}</span>
                    <MultiSelect
                      id="review-phase-{index}"
                      label="{ReviewChainText.REVIEWERS}: {admin.phaseNameOf(index)}"
                      hideLabel
                      options={admin.optionsFor(index)}
                      values={ids}
                      placeholder={ReviewChainText.PLACEHOLDER}
                      manyLabel={ReviewChainText.MANY}
                      max={LIMITS.REVIEWERS_PER_PHASE_MAX}
                      error={admin.isEmpty(index) ? ReviewChainText.NO_REVIEWERS : (admin.roleProblem(index) ?? undefined)}
                      onchange={(values) => admin.setReviewers(index, values)}
                    />
                  </div>
                  <div class="phase-actions">
                    <IconButton label="{ReviewChainText.MOVE_UP}: {admin.phaseNameOf(index)}" icon={ArrowUp} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} disabled={index === 0} onclick={() => admin.movePhase(index, -1)} />
                    <IconButton label="{ReviewChainText.MOVE_DOWN}: {admin.phaseNameOf(index)}" icon={ArrowDown} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} disabled={index === admin.phases.length - 1} onclick={() => admin.movePhase(index, 1)} />
                    <IconButton label="{ReviewChainText.REMOVE_PHASE}: {admin.phaseNameOf(index)}" icon={Trash2} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => admin.removePhase(index)} />
                  </div>
                </li>
              {/each}
            </ol>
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
    gap: var(--space-4);
    min-width: 0;
  }



  .kind {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
  }

  .phases {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  // Every part of a row is as tall as a control, its text centred on it, so the name, the label and the box sit on one line; an error goes under the box.
  .phase {
    display: flex;
    align-items: flex-start;
    gap: var(--space-4);
    padding: var(--space-3) var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);

    > .phase-name {
      width: 9.5rem;
      white-space: nowrap;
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


</style>
