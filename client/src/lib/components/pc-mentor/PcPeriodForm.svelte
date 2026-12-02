<script lang="ts">
  import PcActivityGallery from "./PcActivityGallery.svelte";
  import { Button, Card, Textarea } from "#lib/components/ui/index.ts";
  import { PcMentorText } from "#lib/constants/copy.ts";
  import { ButtonType } from "#lib/constants/ui.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { PERIOD_TEXT_FIELDS, type PcReportState, type PeriodTextField } from "#lib/stores/pc-mentor.svelte.ts";

  // The Passion activities of a Mid Semester or Semester report of one student: the five texts of each, saved an activity at a time.
  let { report }: { report: PcReportState } = $props();
  const activities = $derived(report.period?.activities ?? []);
  const LABEL: Record<PeriodTextField, string> = {
    accomplishments: PcMentorText.ACCOMPLISHMENTS,
    areas_of_growth: PcMentorText.AREAS_OF_GROWTH,
    classroom_support: PcMentorText.CLASSROOM_SUPPORT,
    parental_support: PcMentorText.PARENTAL_SUPPORT,
    closing: PcMentorText.CLOSING,
  };
</script>

{#each activities as item (item.subject.id)}
  <Card>
    <form class="subject" onsubmit={(event) => { event.preventDefault(); void report.save(item.subject.id); }}>
      <h2>{item.subject.name}</h2>
      <p class="focus"><strong>{PcMentorText.LEARNING_FOCUS}</strong> {item.learning_focus}</p>
      {#each PERIOD_TEXT_FIELDS as field (field)}
        <Textarea id="pc-{field}-{item.subject.id}" label={LABEL[field]} rows={field === "closing" ? 2 : 5} maxlength={LIMITS.REPORT_TEXT_MAX} disabled={!report.canWrite} bind:value={report.texts[item.subject.id]![field]} />
      {/each}
      <PcActivityGallery {report} subjectId={item.subject.id} />
      {#if report.canWrite}
        <div class="actions"><Button type={ButtonType.SUBMIT} label={PcMentorText.SAVE} loading={report.savingId === item.subject.id} disabled={!report.changed(item.subject.id)} /></div>
      {/if}
    </form>
  </Card>
{/each}

<style lang="scss">
  .subject {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    padding: var(--space-4);

    h2 {
      margin: 0;
      font-size: var(--text-lg);
    }
  }

  .focus {
    margin: 0;
    color: var(--color-text-muted);
    white-space: pre-line;
  }

  .actions {
    display: flex;
    justify-content: flex-end;
  }
</style>
