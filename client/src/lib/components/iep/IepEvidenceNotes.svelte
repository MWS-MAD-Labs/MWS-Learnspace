<script lang="ts">
  import { Textarea } from "#lib/components/ui/index.ts";
  import { IepEvidenceFormText, IepEvidenceText, IepRevisionText } from "#lib/constants/copy.ts";
  import { IepRevisionTarget } from "#lib/constants/iep.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import type { IepEvidenceWeekState } from "#lib/stores/iep-evidence.svelte.ts";
  import { EvidenceSection, WEEK_NOTES_LIMIT, WeeklySection, sectionTitle } from "#lib/utils/iep-evidence.ts";

  import LongPointsInput from "./LongPointsInput.svelte";
  import RevisionMark from "./RevisionMark.svelte";

  let { state }: { state: IepEvidenceWeekState } = $props();

  // The notes are written while their section is open with the pencil.
  const open = $derived(state.isEditingSection(WeeklySection.NOTES));
  // What a week asks for shows only once the caller tried to save or submit.
  const errors = $derived(state.touched ? state.notesErrors : {});
  const evidence = $derived(state.evidence);
  // "Strengths", with no letter: the numbered section holds them.
  const partTitle = (section: EvidenceSection) => sectionTitle(section).replace(/^[A-Z]\. /, "");
  const written = (text: string | null | undefined) => (text && text.trim() !== "" ? text : null);
</script>

<section class="part" aria-labelledby="evidence-strengths-title">
  <h3 id="evidence-strengths-title">{partTitle(EvidenceSection.STRENGTHS)}</h3>
  {#if open}
    <Textarea id="evidence-strengths" label={IepEvidenceFormText.STRENGTHS_LABEL} required rows={5} maxlength={WEEK_NOTES_LIMIT.strengths} value={state.notes.strengths} error={errors.strengths} oninput={(value) => state.setNote("strengths", value)} />
  {:else}
    <p class="text">{written(evidence?.strengths) ?? IepEvidenceText.NOT_WRITTEN}</p>
  {/if}
  <RevisionMark target={IepRevisionTarget.STRENGTHS} label={IepRevisionText.FIELD_STRENGTHS} />
</section>

<section class="part" aria-labelledby="evidence-challenges-title">
  <h3 id="evidence-challenges-title">{partTitle(EvidenceSection.CHALLENGES)}</h3>
  {#if open}
    <Textarea id="evidence-challenges" label={IepEvidenceFormText.CHALLENGES_LABEL} required rows={5} maxlength={WEEK_NOTES_LIMIT.challenges} value={state.notes.challenges} error={errors.challenges} oninput={(value) => state.setNote("challenges", value)} />
    <RevisionMark target={IepRevisionTarget.CHALLENGES} label={IepRevisionText.FIELD_CHALLENGES} />
    <Textarea id="evidence-special-note" label={IepEvidenceFormText.SPECIAL_NOTE_LABEL} rows={4} maxlength={WEEK_NOTES_LIMIT.special_note} value={state.notes.special_note} oninput={(value) => state.setNote("special_note", value)} />
    <RevisionMark target={IepRevisionTarget.SPECIAL_NOTE} label={IepRevisionText.FIELD_SPECIAL_NOTE} />
  {:else}
    <p class="text">{written(evidence?.challenges) ?? IepEvidenceText.NOT_WRITTEN}</p>
    <RevisionMark target={IepRevisionTarget.CHALLENGES} label={IepRevisionText.FIELD_CHALLENGES} />
    {#if written(evidence?.special_note)}
      <dl>
        <div>
          <dt>{IepEvidenceFormText.SPECIAL_NOTE_LABEL}</dt>
          <dd>{evidence?.special_note}</dd>
        </div>
      </dl>
      <RevisionMark target={IepRevisionTarget.SPECIAL_NOTE} label={IepRevisionText.FIELD_SPECIAL_NOTE} />
    {/if}
  {/if}
</section>

<section class="part" aria-labelledby="evidence-home-title">
  <h3 id="evidence-home-title">{partTitle(EvidenceSection.HOME_SCHOOL)}</h3>
  {#if open}
    <LongPointsInput id="evidence-home" label={IepEvidenceFormText.HOME_SCHOOL_LABEL} points={state.notes.home_school_points} error={errors.home_school_points} pointMax={LIMITS.IEP_HOME_POINT_MAX} showTotal={false} plain onchange={(points) => state.setHomePoints(points)} />
    {#each (evidence?.revision?.items ?? []).filter((item) => item.target === IepRevisionTarget.HOME_POINT) as item (item.id)}
      <RevisionMark target={IepRevisionTarget.HOME_POINT} refId={item.ref} label="{IepRevisionText.FIELD_HOME_POINT} {Number(item.ref) + 1}" />
    {/each}
  {:else if (evidence?.home_school_points.length ?? 0) > 0}
    <ul class="points">
      {#each evidence?.home_school_points ?? [] as point, index (index)}
        <li>
          {point}
          <RevisionMark target={IepRevisionTarget.HOME_POINT} refId={String(index)} label="{IepRevisionText.FIELD_HOME_POINT} {index + 1}" />
        </li>
      {/each}
    </ul>
  {:else}
    <p class="text">{IepEvidenceText.NOT_WRITTEN}</p>
  {/if}
</section>

<style lang="scss">
  .part {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding-top: var(--space-5, var(--space-4));
    border-top: 1px solid var(--color-border-subtle);
    font-size: var(--text-sm);
  }

  h3 {
    margin: 0;
    font-size: var(--text-base);
  }

  .part :global(ul),
  .part :global(li) {
    color: var(--color-primary);
  }

  .points {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin: 0;
    padding-inline-start: var(--space-5, var(--space-4));
  }

  .text {
    margin: 0;
    color: var(--color-primary);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  dl {
    @include iep-detail-list;

    dd {
      color: var(--color-primary);
      white-space: pre-wrap;
    }
  }
</style>
