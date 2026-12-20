<script lang="ts">
  import { LevelDistribution, Select } from "#lib/components/ui/index.ts";
  import { ClassNarrativeText, NarrativeReaderText } from "#lib/constants/class-narrative.ts";
  import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
  import { objectiveCode, objectiveLevels, subjectMeta } from "#lib/utils/narrative-reader.ts";
  import type { NarrativeSubject } from "#lib/validation/class-narrative.ts";

  // A subject of a month as the reviewer reads it: each objective on a wide row with its text in full and how the class stands at it, the students of a level behind its count.
  // `bare` drops the card and the heading, for a subject already inside a sheet with its own title.
  let { subject, students, bare = false, state }: { subject: NarrativeSubject; students: readonly { id: string; full_name: string }[]; bare?: boolean; state?: ClassNarrativeState } = $props();

  const legend = $derived(subject.objectives.length > 0 ? objectiveLevels(subject, subject.objectives[0]!.id, []) : []);
</script>

<article class="subject" class:bare aria-labelledby={bare ? undefined : `reader-${subject.subject_id}`} aria-label={bare ? subject.subject_name : undefined}>
  {#if !bare}
    <div class="head">
      <h2 id="reader-{subject.subject_id}">{subject.subject_name}</h2>
      {#if state && state.narrative && state.narrative.grades.length > 1}<Select id="reader-{subject.subject_id}-grade" label={ClassNarrativeText.GRADE_SCOPE} hideLabel options={state.gradeOptions} value={state.gradeScopeId ?? ""} onchange={(value) => void state?.selectGrade(value)} />{/if}
      <span class="meta">{subjectMeta(subject, students.length)}</span>
    </div>
  {/if}
  {#if subject.objectives.length === 0}
    <p class="muted">{NarrativeReaderText.NO_OBJECTIVES}</p>
  {:else}
    <ul class="legend">
      {#each legend as level (level.key)}<li><span class="key {level.tone}" aria-hidden="true"></span>{level.label}</li>{/each}
    </ul>
    <ol class="objectives">
      {#each subject.objectives as objective, index (objective.id)}
        <li class="objective">
          <span class="code">{objectiveCode(index)}</span>
          <span class="text">{objective.text}</span>
          <LevelDistribution id="reader-{subject.subject_id}-{objective.id}" levels={objectiveLevels(subject, objective.id, students)} />
        </li>
      {/each}
    </ol>
  {/if}
</article>

<style lang="scss">
  .subject {
    display: flex;
    flex-direction: column;
    gap: var(--space-5);
    padding: var(--space-6);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);

    &.bare {
      padding: 0;
      border: 0;
    }
  }

  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-3);
  }

  h2 {
    margin: 0;
    font-size: var(--text-lg);
  }

  .meta,
  .legend {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }

  .muted {
    margin: 0;
    color: var(--color-text-muted);
  }

  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-4);
    margin: 0;
    padding: 0;
    list-style: none;

    li {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
    }
  }

  .key {
    width: 0.5rem;
    height: 0.5rem;
    border-radius: 2px;
    box-sizing: border-box;

    &.low {
      background: var(--color-level-low);
    }

    &.mid {
      background: var(--color-border-strong);
    }

    &.high {
      background: var(--color-primary);
    }
  }

  .objectives {
    container-type: inline-size;
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .objective {
    display: grid;
    grid-template-columns: 2rem minmax(0, 1fr) 17.5rem;
    align-items: start;
    gap: var(--space-2) var(--space-5);
    padding: var(--space-4) 0;
    border-top: 1px solid var(--color-border-subtle);

  }

  // When the column is narrow the bar goes under the text, so the text keeps a width to be read at.
  @container (max-width: 44rem) {
    .objective {
      grid-template-columns: 2rem minmax(0, 1fr);

      > :global(:last-child) {
        grid-column: 2;
      }
    }
  }

  .code {
    color: var(--color-primary);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .text {
    min-width: 0;
    max-width: 40rem;
    line-height: 1.55;
    overflow-wrap: anywhere;
  }
</style>
