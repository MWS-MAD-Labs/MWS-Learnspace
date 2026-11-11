<script lang="ts">
  import { ArrowLeft } from "@lucide/svelte";
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import FedcForm from "#lib/components/observations/FedcForm.svelte";
  import { Badge, EmptyState, ErrorState, IconLink, InlineLoader, PageHeader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { FedcFormText, ObservationText } from "#lib/constants/copy.ts";
  import { BadgeTone } from "#lib/constants/ui.ts";
  import { Route } from "#lib/constants/routes.ts";
  import { FedcFormState } from "#lib/stores/fedc-form.svelte.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { shortDateLabel } from "#lib/utils/school-date.ts";
  import { dueTone, STATUS_LABEL, STATUS_TONE } from "#lib/utils/observation.ts";

  const form = new FedcFormState(page.params.id ?? "");

  const detail = $derived(form.detail!);
  const late = $derived(dueTone(detail.due_date, detail.status, schoolToday()) === BadgeTone.DANGER);

  onMount(() => {
    form.load();
  });
</script>

<section class="page">
  {#if form.status === LoadStatus.OK && form.detail}
    <PageHeader title={form.detail.student.full_name} subtitle="{form.detail.definition.title} v{form.detail.definition.version}">
      {#snippet eyebrow()}
        <IconLink href={Route.OBSERVATIONS} label={ObservationText.BACK} icon={ArrowLeft} />
      {/snippet}
      {#snippet action()}
        <Badge label={STATUS_LABEL[form.detail!.status]} tone={STATUS_TONE[form.detail!.status]} />
      {/snippet}
    </PageHeader>
    <div class="facts">
      <Badge label={detail.assigned_to.name} tone={BadgeTone.PRIMARY} dot={false} />
      <Badge
        label="{late ? FedcFormText.OVERDUE_SINCE : FedcFormText.DUE} {shortDateLabel(detail.due_date)}"
        tone={dueTone(detail.due_date, detail.status, schoolToday())}
      />
    </div>
    {#if form.locked}
      <p class="note">{FedcFormText.LOCKED}</p>
    {:else if form.cancelled}
      <p class="note">{FedcFormText.CANCELLED}</p>
    {:else if !form.editable}
      <p class="note">{FedcFormText.VIEW_ONLY}</p>
    {/if}
    <FedcForm {form} />
  {:else if form.status === LoadStatus.NOT_FOUND || form.status === LoadStatus.FORBIDDEN}
    <EmptyState title={ObservationText.NOT_FOUND_TITLE} message={ObservationText.NOT_FOUND_MESSAGE} />
  {:else if form.status === LoadStatus.UNAVAILABLE}
    <ErrorState onretry={() => form.load()} />
  {:else}
    <InlineLoader label={FedcFormText.LOADING} />
  {/if}
</section>

<style lang="scss">
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .facts {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-4);
  }

  .note {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
