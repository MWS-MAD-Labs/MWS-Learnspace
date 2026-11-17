<script lang="ts">
  import { Badge, Button, Card, Checkbox, InlineLoader, MultiSelect, SearchInput, Select, Textarea, TextInput } from "#lib/components/ui/index.ts";
  import { ButtonLabel, MtssSafetyText, MtssText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { MtssSafetyFact } from "#lib/constants/mtss.ts";
  import { ButtonType, ButtonVariant } from "#lib/constants/ui.ts";
  import type { MtssCaseFormState } from "#lib/stores/mtss-case-form.svelte.ts";
  import { OUTCOME_LABEL, OUTCOME_MEANING, OUTCOME_TONE, SAFETY_FACTS, areaOptions } from "#lib/utils/mtss.ts";

  let { intake, oncancel, onsubmit }: { intake: MtssCaseFormState; oncancel: () => void; onsubmit: () => void } = $props();

  const FACT_TEXT: Record<MtssSafetyFact, MtssSafetyText> = {
    [MtssSafetyFact.IMMEDIATE_DANGER]: MtssSafetyText.IMMEDIATE_DANGER,
    [MtssSafetyFact.SAFEGUARDING]: MtssSafetyText.SAFEGUARDING,
    [MtssSafetyFact.SELF_HARM_OR_THREAT]: MtssSafetyText.SELF_HARM_OR_THREAT,
    [MtssSafetyFact.MEDICAL_CONCERN]: MtssSafetyText.MEDICAL_CONCERN,
    [MtssSafetyFact.DEVELOPMENTAL_NEED]: MtssSafetyText.DEVELOPMENTAL_NEED,
    [MtssSafetyFact.FORMAL_REQUEST]: MtssSafetyText.FORMAL_REQUEST,
  };

  const errors = $derived(intake.touched ? intake.errors : {});
  const studentOptions = $derived(
    intake.students.map((student) => ({
      value: student.id,
      label: student.class ? `${student.full_name} (${student.class.name})` : student.full_name,
    })),
  );
</script>

<form
  id="mtss-case-form"
  class="form"
  onsubmit={(event) => {
    event.preventDefault();
    onsubmit();
  }}
>
  <Card>
    <div class="fields">
      <SearchInput
        id="mtss-student-search"
        label={MtssText.STUDENT_SEARCH}
        placeholder={MtssText.STUDENT_SEARCH_PLACEHOLDER}
        value={intake.query}
        maxlength={LIMITS.MTSS_SEARCH_MAX}
        clearLabel={MtssText.STUDENT_SEARCH_CLEAR}
        oninput={(value) => (intake.query = value)}
        onsubmit={() => intake.searchStudents()}
        onclear={() => intake.clearSearch()}
      />
      {#if intake.studentStatus === LoadStatus.LOADING}
        <InlineLoader label={MtssText.LOADING} />
      {:else if studentOptions.length === 0}
        <p class="note">{MtssText.NO_STUDENT_FOUND}</p>
      {:else}
        <Select id="mtss-student" label={MtssText.STUDENT_LABEL} placeholder={MtssText.STUDENT_PLACEHOLDER} options={studentOptions} value={intake.form.student_id} error={errors.student_id} onchange={(value) => intake.chooseStudent(value)} />
      {/if}
      {#if intake.chosen && intake.chosen.open_cases.length > 0}
        <p class="note">{MtssText.OPEN_CASES_OF_STUDENT}: {intake.chosen.open_cases.map((item) => item.case_number).join(" ")}</p>
      {/if}
      <MultiSelect id="mtss-areas" label={MtssText.AREAS_LABEL} options={areaOptions} values={intake.form.areas} max={LIMITS.MTSS_CASE_AREAS_MAX} error={errors.areas} onchange={(values) => intake.setAreas(values)} />
      <Textarea id="mtss-concern" label={MtssText.CONCERN_LABEL} value={intake.form.concern} maxlength={LIMITS.MTSS_CASE_TEXT_MAX} error={errors.concern} oninput={(value) => intake.set("concern", value)} />
      <Textarea id="mtss-strengths" label={MtssText.STRENGTHS_LABEL} value={intake.form.strengths} maxlength={LIMITS.MTSS_CASE_TEXT_MAX} error={errors.strengths} oninput={(value) => intake.set("strengths", value)} />
      <Textarea id="mtss-voice" label={MtssText.VOICE_LABEL} value={intake.form.student_voice} maxlength={LIMITS.MTSS_CASE_TEXT_MAX} oninput={(value) => intake.set("student_voice", value)} />
      <Textarea id="mtss-family" label={MtssText.FAMILY_LABEL} value={intake.form.family_input} maxlength={LIMITS.MTSS_CASE_TEXT_MAX} oninput={(value) => intake.set("family_input", value)} />
    </div>
  </Card>

  <Card>
    {#snippet header()}
      <h2>{MtssText.SAFETY_TITLE}</h2>
    {/snippet}
    <div class="fields">
      <p class="note">{MtssText.SAFETY_HINT}</p>
      {#each SAFETY_FACTS as fact (fact)}
        <Checkbox id="mtss-fact-{fact}" label={FACT_TEXT[fact]} checked={intake.form.safety[fact]} onchange={(checked) => intake.setFact(fact, checked)} />
      {/each}
      {#if intake.showPathway}
        <TextInput
          id="mtss-pathway"
          label="{MtssText.PATHWAY_LABEL} ({MtssText.PATHWAY_HINT})"
          value={intake.form.pathway_reference}
          maxlength={LIMITS.MTSS_PATHWAY_REFERENCE_MAX}
          showCount
          error={errors.pathway_reference}
          oninput={(value) => intake.set("pathway_reference", value)}
        />
      {/if}
      <div class="outcome" role="status">
        <span class="outcome-label">{MtssText.OUTCOME_LABEL}</span>
        <Badge label={OUTCOME_LABEL[intake.outcome]} tone={OUTCOME_TONE[intake.outcome]} />
        <span>{OUTCOME_MEANING[intake.outcome]}</span>
      </div>
    </div>
  </Card>

  {#if intake.refusal}
    <p class="refusal" role="alert">{intake.refusal}</p>
  {/if}
  <div class="buttons">
    <Button label={ButtonLabel.CANCEL} variant={ButtonVariant.GHOST} onclick={oncancel} />
    <Button label={MtssText.SAVE_CASE} type={ButtonType.SUBMIT} loading={intake.saving} disabled={!intake.canSubmit} />
  </div>
</form>

<style lang="scss">
  .form {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    max-width: 48rem;
  }

  .fields {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  h2 {
    margin: 0;
    font-size: var(--text-base);
  }

  .note {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .outcome {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
    font-size: var(--text-sm);
  }

  .outcome-label {
    color: var(--color-text-muted);
  }

  .refusal {
    margin: 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }

  .buttons {
    display: flex;
    justify-content: flex-end;
    gap: var(--space-2);
  }
</style>
