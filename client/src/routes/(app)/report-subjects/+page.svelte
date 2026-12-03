<script lang="ts">
  import { Merge } from "@lucide/svelte";
  import { onMount } from "svelte";
  import IepDocSection from "#lib/components/iep/IepDocSection.svelte";
  import { ActionBar, Button, Checkbox, Dialog, EmptyState, ErrorState, IconButton, InlineLoader, PageHeader, Select } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { REVIEW_STAGE_LABEL, REVIEW_STAGE_ORDER, ReviewChainText, ReviewStage } from "#lib/constants/class-narrative.ts";
  import { ReportScale, ReportSubjectsText, SCALE_LABEL } from "#lib/constants/class-report.ts";
  import { ClassText } from "#lib/constants/copy.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { ReportSubjectsAdminState } from "#lib/stores/report-subjects-admin.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";

  const allowed = session.user?.permissions.includes(Permission.REPORT_MANAGE) ?? false;
  const admin = new ReportSubjectsAdminState();
  const scaleOptions = Object.values(ReportScale).map((value) => ({ value, label: SCALE_LABEL[value] }));

  onMount(() => {
    if (allowed) void admin.load();
  });
</script>

<section class="page">
  <PageHeader title={ReportSubjectsText.TITLE} />

  {#if !allowed || admin.status === LoadStatus.FORBIDDEN}
    <EmptyState title={ClassText.FORBIDDEN_TITLE} message={ClassText.FORBIDDEN_MESSAGE} />
  {:else if admin.status === LoadStatus.OK && admin.setup}
    {#if admin.setup.grades.length === 0}
      <EmptyState title={ReportSubjectsText.NO_GRADES} />
    {:else}
      <IepDocSection plain id="report-grade-section" number={1} title={ReportSubjectsText.GRADE}>
        <p class="muted">{ReportSubjectsText.HINT}</p>
        <div class="grade">
          <Select
            id="report-grade"
            label={ReportSubjectsText.GRADE}
            options={admin.setup.grades.map((row) => ({ value: row.id, label: row.unit ? `${row.unit.name}: ${row.name}` : row.name }))}
            value={admin.gradeId}
            onchange={(value) => admin.pick(value)}
          />
        </div>
      </IepDocSection>
      <IepDocSection plain id="report-subjects-section" number={2} title={ReportSubjectsText.SUBJECTS_TITLE} refusal={admin.refusal}>
        {#if admin.fromCentral}<p class="muted">{ReportSubjectsText.FROM_CENTRAL}</p>{/if}
        {#if admin.shown.length === 0}
          <p class="muted">{ReportSubjectsText.NO_SUBJECTS}</p>
        {:else}
          <dl class="read">
            {#each admin.shown as subject (subject.id)}
              <div>
                <dt>{subject.name}</dt>
                <dd class="subject">
                  {#if !admin.fromCentral}<Checkbox id="report-in-{subject.id}" label="{ReportSubjectsText.IN_REPORT}: {subject.name}" checked={subject.id in admin.chosen} onchange={(on) => admin.toggle(subject.id, on)} />{/if}
                  {#if subject.id in admin.chosen}
                    <Select id="report-scale-{subject.id}" label="{ReportSubjectsText.SCALE}: {subject.name}" hideLabel options={scaleOptions} value={admin.chosen[subject.id]} onchange={(value) => admin.setScale(subject.id, value)} />
                  {/if}
                  {#if admin.setup.subjects.length > 1}
                    <IconButton label="{ReportSubjectsText.MERGE}: {subject.name}" icon={Merge} variant={ButtonVariant.GHOST} onclick={() => admin.startMerge(subject)} />
                  {/if}
                </dd>
              </div>
            {/each}
          </dl>
        {/if}
      </IepDocSection>
      {#if admin.unit}
        <IepDocSection plain id="review-chain-section" number={3} title="{ReviewChainText.TITLE}: {admin.unit.name}">
          <p class="muted">{ReviewChainText.HINT}</p>
          <div class="chain">
            {#each REVIEW_STAGE_ORDER as stage, index (stage)}
              <Checkbox id="review-stage-{stage}" label="{index + 1}. {REVIEW_STAGE_LABEL[stage]}" checked={admin.stages.includes(stage)} disabled={stage === ReviewStage.COORDINATOR} onchange={(on) => admin.toggleStage(stage, on)} />
            {/each}
          </div>
          <div class="row"><Button label={ReviewChainText.SAVE} disabled={!admin.chainDirty || admin.savingChain} loading={admin.savingChain} onclick={() => void admin.saveChain()} /></div>
        </IepDocSection>
      {/if}
    {/if}
    {#if admin.dirty}
      <ActionBar label={ReportSubjectsText.EDITING} cancelLabel={ReportSubjectsText.CANCEL} saveLabel={ReportSubjectsText.SAVE} form="report-subjects-form" saving={admin.saving} disabled={!admin.canSave} oncancel={() => admin.pick(admin.gradeId)} onsave={() => admin.save()}>
        {admin.grade?.name}
      </ActionBar>
    {/if}
    <Dialog id="merge-subject" title={ReportSubjectsText.MERGE_TITLE} open={admin.mergeFrom !== null} onclose={() => admin.cancelMerge()}>
      <div class="merge">
        <Select id="merge-into" label={ReportSubjectsText.MERGE_INTO} options={admin.mergeTargets.map((row) => ({ value: row.id, label: row.name }))} value={admin.mergeInto} onchange={(value) => (admin.mergeInto = value)} />
        <p class="muted" aria-live="polite">{admin.mergeSentence}</p>
        {#if admin.mergeRefusal}<p class="refusal" role="alert">{admin.mergeRefusal}</p>{/if}
      </div>
      {#snippet footer()}
        <Button label={ReportSubjectsText.CANCEL} variant={ButtonVariant.GHOST} onclick={() => admin.cancelMerge()} />
        <Button label={ReportSubjectsText.MERGE_CONFIRM} loading={admin.merging} disabled={!admin.canMerge} onclick={() => admin.merge()} />
      {/snippet}
    </Dialog>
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

  .chain {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .row {
    display: flex;
    justify-content: flex-end;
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

  .grade {
    max-width: 20rem;
  }

  .subject {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-4);
    align-items: center;
  }
</style>
