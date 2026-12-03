<script lang="ts">
  import { Avatar, Badge, ListPopover } from "#lib/components/ui/index.ts";
  import { ClassReportText, HOMEROOM_BADGE, YOURS_LABEL } from "#lib/constants/class-report.ts";
  import { BadgeTone } from "#lib/constants/ui.ts";
  import { visibleWriters, writtenSentence, writerInitials } from "#lib/utils/class-report.ts";
  import type { SubjectCardData } from "#lib/utils/subject-cards.ts";

  // The card of a subject (or an activity) of a class report: its badges, its scale when the report has one, who writes it, how far the class is, and the way to
  // where it is written. Every kind of report draws its subjects with this card.
  let { card, writtenBy, idPrefix }: { card: SubjectCardData; writtenBy: string; idPrefix: string } = $props();

  const names = $derived(visibleWriters(card.writers));
  const share = (count: number) => (card.progress.total === 0 ? 0 : Math.round((count / card.progress.total) * 100));
  // Only who writes the subject is led to where it is written.
  const href = $derived(card.can_write && card.progress.openStudentId ? card.hrefOf(card.progress.openStudentId) : null);
</script>

<li class="card" class:mine={card.can_write}>
  <div class="top">
    <h4>{card.name}</h4>
    <span class="badges">
      {#if card.can_write}<Badge label={YOURS_LABEL} tone={BadgeTone.INFO} />{/if}
      {#if card.homeroom_held}<Badge label={HOMEROOM_BADGE} tone={BadgeTone.NEUTRAL} />{/if}
      <Badge label={card.ready.label} tone={card.ready.ok ? BadgeTone.SUCCESS : BadgeTone.NEUTRAL} />
    </span>
  </div>
  {#if card.scale}
    <div class="scale">
      <span class="sub">{card.scale.label}</span>
      <ul class="levels">
        {#each card.scale.levels as level (level)}<li class="level">{level}</li>{/each}
      </ul>
    </div>
  {/if}
  <div class="writers">
    <span class="sub">{writtenBy}</span>
    <ul class="chips">
      {#each names.shown as writer (writer.person_id)}
        <li class="chip"><Avatar text={writerInitials(writer.name)} />{writer.name}</li>
      {:else}
        <li class="sub">-</li>
      {/each}
      {#if names.rest.length > 0}
        <li><ListPopover id="{idPrefix}-writers-{card.id}" label="+{names.rest.length}" dialogLabel="{writtenBy}: {card.name}" groups={[{ items: card.writers.map((writer) => ({ label: writer.name })) }]} /></li>
      {/if}
    </ul>
  </div>
  <div class="progress">
    <span class="sub">{writtenSentence(card.progress.done, card.progress.total)}</span>
    <span class="bar" aria-hidden="true">
      <span class="done" style:width="{share(card.progress.done)}%"></span>
      <span class="partial" style:width="{share(card.progress.partial)}%"></span>
    </span>
  </div>
  {#if card.can_write && card.narrativeHref}
    <a class="go" href={card.narrativeHref} title="{ClassReportText.WRITE_IN_NARRATIVE}: {card.name}">{ClassReportText.WRITE_IN_NARRATIVE}</a>
  {:else if href}
    <a class="go" {href} title="{ClassReportText.LINK_TITLE} {card.progress.openStudentName}: {card.name}">{card.progress.done === card.progress.total ? card.linkLabels.open : card.linkLabels.write} {card.progress.openStudentName}</a>
  {/if}
</li>

<style lang="scss">
  .sub {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .card {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-3) var(--space-4);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface);

    h4 {
      margin: 0;
      font-size: var(--text-md);
      font-weight: 700;
    }
  }

  // A subject the person writes stands out: an accent on its edge and a soft ground.
  .mine {
    border-inline-start: 4px solid var(--color-primary);
    background: var(--color-primary-soft);
  }

  .top {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    align-items: flex-start;
  }

  .top {
    flex-direction: column;
    gap: var(--space-1);
  }

  .badges {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-1);
  }

  .scale,
  .writers,
  .progress {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .levels,
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .level {
    padding: 2px var(--space-3);
    border-radius: var(--radius-sm);
    background: var(--color-accent);
    font-size: var(--text-sm);
  }

  .chip {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-1) var(--space-3) var(--space-1) var(--space-1);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-sm);
    font-size: var(--text-sm);
  }

  .chip :global(.avatar) {
    width: 1.5rem;
    height: 1.5rem;
  }

  .bar {
    display: flex;
    height: 0.375rem;
    overflow: hidden;
    border-radius: var(--radius-sm);
    background: var(--color-accent);
  }

  .done {
    background: var(--color-success);
  }

  .partial {
    background: var(--color-warning);
  }

  .go {
    margin-top: auto;
    color: var(--color-primary);
    font-size: var(--text-sm);
    font-weight: 600;
    text-decoration: none;

    &:hover {
      text-decoration: underline;
    }
  }
</style>
