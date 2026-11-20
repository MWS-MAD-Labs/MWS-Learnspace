<script lang="ts">
  import { Trash2 } from "@lucide/svelte";
  import { Button, Dialog, IconButton, Select, Switch, TextInput } from "#lib/components/ui/index.ts";
  import { TEACHER_ROLE_LABEL, TeacherRole } from "#lib/constants/academic.ts";
  import { ButtonLabel, FocusAreaText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonType, ButtonVariant } from "#lib/constants/ui.ts";
  import type { MtssFocusAreasState } from "#lib/stores/mtss-focus-areas.svelte.ts";

  let { areas }: { areas: MtssFocusAreasState } = $props();

  const form = $derived(areas.form);
  const ANY = "";
  const subjects = $derived([{ value: ANY, label: FocusAreaText.ANY }, ...(areas.options?.subjects ?? []).map((subject) => ({ value: subject.key, label: subject.name }))]);
  const positions = $derived([{ value: ANY, label: FocusAreaText.ANY }, ...(areas.options?.job_positions ?? []).map((position) => ({ value: position, label: position }))]);
  const roles = [{ value: ANY, label: FocusAreaText.ANY }, ...Object.values(TeacherRole).map((role) => ({ value: role as string, label: TEACHER_ROLE_LABEL[role] }))];
</script>

<Dialog id="focus-area" title={areas.editing ? FocusAreaText.TITLE_EDIT : FocusAreaText.TITLE_ADD} open={form !== null} onclose={() => areas.close()} wide>
  {#if form}
    <form
      id="focus-area-fields"
      class="fields"
      onsubmit={(event) => {
        event.preventDefault();
        void areas.save();
      }}
    >
      <TextInput id="focus-area-name" label={FocusAreaText.NAME} maxlength={LIMITS.MTSS_FOCUS_AREA_NAME_MAX} showCount required value={form.name} oninput={(value) => areas.setName(value)} />
      <Switch id="focus-area-universal" label={FocusAreaText.UNIVERSAL} checked={form.is_universal} stateLabel={form.is_universal ? FocusAreaText.UNIVERSAL_STATE_ON : FocusAreaText.UNIVERSAL_STATE_OFF} onchange={(checked) => areas.setUniversal(checked)} />

      <section class="rules" aria-labelledby="focus-area-rules-title">
        <h3 id="focus-area-rules-title">{FocusAreaText.RULES}</h3>
        <p class="muted">{FocusAreaText.RULES_NOTE}</p>
        {#each form.rules as rule, index (index)}
          <div class="rule" role="group" aria-label="{FocusAreaText.RULE} {index + 1}">
            <Select id="focus-area-rule-{index}-subject" label={FocusAreaText.SUBJECT} options={subjects} value={rule.subject_key} onchange={(value) => areas.setRule(index, { subject_key: value })} />
            <Select id="focus-area-rule-{index}-position" label={FocusAreaText.JOB_POSITION} options={positions} value={rule.job_position} onchange={(value) => areas.setRule(index, { job_position: value })} />
            <Select id="focus-area-rule-{index}-role" label={FocusAreaText.ROLE} options={roles} value={rule.role} onchange={(value) => areas.setRole(index, value as TeacherRole | "")} />
            <div class="remove"><IconButton label="{FocusAreaText.REMOVE_RULE} {index + 1}" icon={Trash2} onclick={() => areas.removeRule(index)} /></div>
            {#if areas.errors.rules[index]}
              <p class="error" role="alert">{areas.errors.rules[index]}</p>
            {/if}
          </div>
        {/each}
        <div><Button label={FocusAreaText.ADD_RULE} variant={ButtonVariant.OUTLINE} disabled={!areas.canAddRule} onclick={() => areas.addRule()} /></div>
      </section>

      {#if areas.refusal}
        <p class="error" role="alert">{areas.refusal}</p>
      {/if}
    </form>
  {/if}
  {#snippet footer()}
    <Button label={ButtonLabel.CANCEL} variant={ButtonVariant.GHOST} onclick={() => areas.close()} />
    <Button label={FocusAreaText.SAVE} type={ButtonType.SUBMIT} form="focus-area-fields" loading={areas.saving} disabled={!areas.canSave} />
  {/snippet}
</Dialog>

<style lang="scss">
  .fields {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .rules {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  h3 {
    margin: 0;
    font-size: var(--text-md);
  }

  .rule {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr)) auto;
    gap: var(--space-3);
    align-items: end;
    padding: var(--space-3);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-lg);

    @include mobile {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  .rule .error {
    grid-column: 1 / -1;
  }

  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .error {
    margin: 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }
</style>
