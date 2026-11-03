<script lang="ts">
  import { Button, Dialog, Select, Textarea, TextInput } from "#lib/components/ui/index.ts";
  import { ButtonLabel, ObservationText } from "#lib/constants/copy.ts";
  import { ButtonType, ButtonVariant, InputType } from "#lib/constants/ui.ts";
  import type { ObservationAssignState } from "#lib/stores/observation-assign.svelte.ts";

  let { assign }: { assign: ObservationAssignState } = $props();

  const form = $derived(assign.form);
  const classOptions = $derived(assign.classes.map((klass) => ({ value: klass.id, label: klass.name })));
  const studentOptions = $derived(assign.students.map((student) => ({ value: student.id, label: student.full_name })));
  const teacherOptions = $derived(assign.teachers.map((teacher) => ({ value: teacher.person_id, label: teacher.name })));
  const instrumentOptions = $derived(assign.instruments.map((item) => ({ value: item.id, label: `${item.title} v${item.version}` })));
</script>

<Dialog id="observation-assign" title={ObservationText.ASSIGN_TITLE} open={form !== null} onclose={() => assign.close()}>
  {#if form}
    <form
      id="observation-assign-fields"
      class="fields"
      onsubmit={(event) => {
        event.preventDefault();
        assign.save();
      }}
    >
      <Select
        id="assign-class"
        label={ObservationText.CLASS_LABEL}
        placeholder={ObservationText.PICK_CLASS}
        options={classOptions}
        value={form.classId || undefined}
        onchange={(value) => assign.setClass(value)}
      />
      <Select
        id="assign-student"
        label={ObservationText.STUDENT_LABEL}
        placeholder={ObservationText.PICK_STUDENT}
        options={studentOptions}
        value={form.studentId || undefined}
        disabled={form.classId === ""}
        onchange={(value) => assign.setStudent(value)}
      />
      <Select
        id="assign-teacher"
        label={ObservationText.TEACHER_LABEL}
        placeholder={ObservationText.PICK_TEACHER}
        options={teacherOptions}
        value={form.teacherId || undefined}
        disabled={form.studentId === ""}
        onchange={(value) => assign.setTeacher(value)}
      />
      {#if form.studentId !== "" && assign.teachers.length === 0}
        <p class="hint">{ObservationText.NO_TEACHERS}</p>
      {/if}
      <Select
        id="assign-instrument"
        label={ObservationText.INSTRUMENT_LABEL}
        placeholder={ObservationText.PICK_INSTRUMENT}
        options={instrumentOptions}
        value={form.instrumentId || undefined}
        onchange={(value) => assign.setInstrument(value)}
      />
      {#if !assign.loading && assign.instruments.length === 0}
        <p class="hint">{ObservationText.NO_INSTRUMENTS}</p>
      {/if}
      <TextInput
        id="assign-due"
        label={ObservationText.DUE_LABEL}
        type={InputType.DATE}
        min={assign.today}
        value={form.due}
        oninput={(value) => assign.setDue(value)}
      />
      <Textarea
        id="assign-notes"
        label={ObservationText.NOTES_LABEL}
        maxlength={assign.maxNotes}
        value={form.notes}
        oninput={(value) => assign.setNotes(value)}
      />
      {#if assign.visibleProblem}
        <p class="refusal" role="alert">{assign.visibleProblem}</p>
      {/if}
      {#if assign.refusal}
        <p class="refusal" role="alert">{assign.refusal}</p>
      {/if}
    </form>
  {/if}
  {#snippet footer()}
    <Button label={ButtonLabel.CANCEL} variant={ButtonVariant.GHOST} onclick={() => assign.close()} />
    <Button label={ObservationText.ASSIGN_SAVE} type={ButtonType.SUBMIT} form="observation-assign-fields" loading={assign.saving} disabled={!assign.canSave} />
  {/snippet}
</Dialog>

<style lang="scss">
  .fields {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .hint {
    margin: calc(var(--space-2) * -1) 0 0;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }

  .refusal {
    margin: 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }
</style>
