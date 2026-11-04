<script lang="ts">
  import { Button, TextInput, Textarea } from "#lib/components/ui/index.ts";
  import { InstrumentText } from "#lib/constants/copy.ts";
  import { FEDC_RATINGS, FEDC_RATING_POINTS } from "#lib/constants/observation.ts";
  import { RATING_LABEL } from "#lib/utils/observation.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import type { InstrumentsState } from "#lib/stores/instruments.svelte.ts";

  let { instruments }: { instruments: InstrumentsState } = $props();

  const form = $derived(instruments.form);
  const errors = $derived(instruments.visibleErrors);
</script>

{#if form}
  <section class="answers" aria-labelledby="instrument-answers-title">
    <h3 id="instrument-answers-title">{InstrumentText.ANSWERS_TITLE}</h3>
    <ul>
      {#each FEDC_RATINGS as rating (rating)}
        <li>{RATING_LABEL[rating]} <span class="points">({FEDC_RATING_POINTS[rating]})</span></li>
      {/each}
    </ul>
    <p class="hint">{InstrumentText.ANSWERS_HINT}</p>
  </section>

  {#if errors.structure}
    <p class="refusal" role="alert">{errors.structure}</p>
  {/if}

  <ol class="milestones">
    {#each form.milestones as milestone, index (milestone.uid)}
      <li class="milestone">
        <div class="head">
          <h3>{InstrumentText.MILESTONE_LABEL} {index + 1}</h3>
          <div class="tools">
            <Button label={InstrumentText.MOVE_UP} variant={ButtonVariant.GHOST} disabled={index === 0} onclick={() => instruments.moveMilestone(milestone.uid, -1)} />
            <Button label={InstrumentText.MOVE_DOWN} variant={ButtonVariant.GHOST} disabled={index === form.milestones.length - 1} onclick={() => instruments.moveMilestone(milestone.uid, 1)} />
            <Button label={InstrumentText.REMOVE} variant={ButtonVariant.GHOST} disabled={form.milestones.length === 1} onclick={() => instruments.removeMilestone(milestone.uid)} />
          </div>
        </div>
        <TextInput
          id="milestone-title-{milestone.uid}"
          label="{InstrumentText.MILESTONE_TITLE_LABEL} {index + 1}"
          maxlength={instruments.maxMilestoneTitle}
          showCount
          value={milestone.title}
          error={errors.milestones[milestone.uid]}
          oninput={(value) => instruments.setMilestoneTitle(milestone.uid, value)}
        />
        <ol class="questions">
          {#each milestone.questions as question, position (question.uid)}
            <li class="question">
              <Textarea
                id="question-{question.uid}"
                label="{InstrumentText.QUESTION_LABEL} {index + 1}.{position + 1}"
                maxlength={instruments.maxQuestion}
                rows={2}
                value={question.text}
                error={errors.questions[question.uid]}
                oninput={(value) => instruments.setQuestion(milestone.uid, question.uid, value)}
              />
              <div class="tools">
                <Button
                  label={InstrumentText.MOVE_UP}
                  ariaLabel="{InstrumentText.MOVE_UP}: {InstrumentText.QUESTION_LABEL} {index + 1}.{position + 1}"
                  variant={ButtonVariant.GHOST}
                  disabled={position === 0}
                  onclick={() => instruments.moveQuestion(milestone.uid, question.uid, -1)}
                />
                <Button
                  label={InstrumentText.MOVE_DOWN}
                  ariaLabel="{InstrumentText.MOVE_DOWN}: {InstrumentText.QUESTION_LABEL} {index + 1}.{position + 1}"
                  variant={ButtonVariant.GHOST}
                  disabled={position === milestone.questions.length - 1}
                  onclick={() => instruments.moveQuestion(milestone.uid, question.uid, 1)}
                />
                <Button
                  label={InstrumentText.REMOVE}
                  ariaLabel="{InstrumentText.REMOVE}: {InstrumentText.QUESTION_LABEL} {index + 1}.{position + 1}"
                  variant={ButtonVariant.GHOST}
                  disabled={milestone.questions.length === 1}
                  onclick={() => instruments.removeQuestion(milestone.uid, question.uid)}
                />
              </div>
            </li>
          {/each}
        </ol>
        <div>
          <Button
            label={InstrumentText.ADD_QUESTION}
            ariaLabel="{InstrumentText.ADD_QUESTION}: {InstrumentText.MILESTONE_LABEL} {index + 1}"
            variant={ButtonVariant.OUTLINE}
            disabled={milestone.questions.length >= instruments.maxQuestions}
            onclick={() => instruments.addQuestion(milestone.uid)}
          />
        </div>
      </li>
    {/each}
  </ol>
  <div>
    <Button label={InstrumentText.ADD_MILESTONE} variant={ButtonVariant.OUTLINE} disabled={form.milestones.length >= instruments.maxMilestones} onclick={() => instruments.addMilestone()} />
  </div>
{/if}

<style lang="scss">
  .answers {
    padding: var(--space-3) var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-sunken);
  }

  h3 {
    margin: 0;
    font-size: var(--text-md);
  }

  .answers ul {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-4);
    margin: var(--space-2) 0;
    padding: 0;
    list-style: none;
  }

  .points,
  .hint {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .hint {
    margin: 0;
  }

  .milestones,
  .questions {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .milestone {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
  }

  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
  }

  .question {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .tools {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-1);
  }

  .refusal {
    margin: 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }
</style>
