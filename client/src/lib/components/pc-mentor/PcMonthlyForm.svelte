<script lang="ts">
  import { Button, Card, RadioGroup, Textarea } from "#lib/components/ui/index.ts";
  import { PcMentorText } from "#lib/constants/copy.ts";
  import { ButtonType } from "#lib/constants/ui.ts";
  import { REPORT_LEVELS, SCALE_LEVEL_NAMES } from "#lib/constants/class-report.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import type { PcReportState } from "#lib/stores/pc-mentor.svelte.ts";

  // The Passion subjects of the monthly report of one student: the highlight and the level of each objective, saved a subject at a time.
  let { report }: { report: PcReportState } = $props();
  const subjects = $derived(report.monthly?.subjects ?? []);
</script>

{#each subjects as item (item.subject.id)}
  <Card>
    <form class="subject" onsubmit={(event) => { event.preventDefault(); void report.save(item.subject.id); }}>
      <h2>{item.subject.name}</h2>
      {#each item.objectives as objective, position (objective.id)}
        <RadioGroup
          id="pc-level-{objective.id}"
          legend="{PcMentorText.LEVEL} {position + 1}: {objective.text}"
          disabled={!report.canWrite}
          options={REPORT_LEVELS.map((level) => ({ value: String(level), label: SCALE_LEVEL_NAMES[item.scale][level - 1]! }))}
          value={report.levels[item.subject.id]?.[objective.id] === undefined ? undefined : String(report.levels[item.subject.id]![objective.id])}
          onchange={(value) => report.setLevel(item.subject.id, objective.id, Number(value))}
        />
      {/each}
      <Textarea id="pc-highlight-{item.subject.id}" label={PcMentorText.HIGHLIGHT} rows={6} maxlength={LIMITS.REPORT_TEXT_MAX} disabled={!report.canWrite} bind:value={report.highlights[item.subject.id]} />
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

  .actions {
    display: flex;
    justify-content: flex-end;
  }
</style>
