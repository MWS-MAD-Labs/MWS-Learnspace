<script lang="ts">
  import { FileText } from "@lucide/svelte";
  import { Button, Dialog, RadioGroup, Select, Textarea, TextInput } from "#lib/components/ui/index.ts";
  import { IepNarrativeText } from "#lib/constants/copy.ts";
  import { ButtonSize, ButtonType, ButtonVariant } from "#lib/constants/ui.ts";
  import { IepNarrativeTemplateState, NARRATIVE_SCORES } from "#lib/stores/iep-narrative-templates.svelte.ts";
  import { scoreChoiceLabel } from "#lib/utils/iep-evidence.ts";
  import { suggestedScores } from "#lib/utils/iep-narrative.ts";
  import type { IepReportSnapshot } from "#lib/validation/iep-report.ts";

  // The words of the teacher for each score, put into the narrative of this student: chosen by score, copied below what is written, and changed
  // in the narrative before it is saved. The teacher also writes, changes and puts away their own words here. The score the goals ended on is named as suggested.
  let { snapshot, oninsert }: { snapshot?: Pick<IepReportSnapshot, "goals">; oninsert: (words: string) => void } = $props();

  const library = new IepNarrativeTemplateState();
  let open = $state(false);
  let score = $state<string>("");
  let chosen = $state<string>("");

  const suggested = $derived(suggestedScores(snapshot));
  const scores = $derived(NARRATIVE_SCORES.map((value) => ({ value: String(value), label: `${scoreChoiceLabel(String(value))}${suggested.includes(value) ? ` (${IepNarrativeText.SUGGESTED})` : ""}` })));
  const options = $derived(library.of(Number(score)).map((item) => ({ value: item.id, label: item.is_active ? item.title : `${item.title} (${IepNarrativeText.OFF})`, detail: item.text })));
  const picked = $derived(library.items.find((item) => item.id === chosen) ?? null);
  const writing = $derived(library.adding !== null || library.editing !== null);

  async function show() {
    open = true;
    chosen = "";
    library.cancel();
    score = score || String(suggested[0] ?? NARRATIVE_SCORES[0]);
    await library.load();
  }

  function insert() {
    if (!picked?.is_active) return;
    oninsert(picked.text);
    open = false;
  }

  function close() {
    library.cancel();
    open = false;
  }
</script>

<Button label={IepNarrativeText.INSERT} icon={FileText} size={ButtonSize.COMPACT} onclick={() => void show()} />

<Dialog id="iep-narrative-insert" title={IepNarrativeText.INSERT_TITLE} {open} onclose={close}>
  <div class="body">
    {#if writing}
      <form
        class="edit"
        id="iep-narrative-form"
        onsubmit={(event) => {
          event.preventDefault();
          void library.save();
        }}
      >
        <TextInput id="narrative-title" label={IepNarrativeText.TITLE_LABEL} maxlength={library.maxTitle} showCount bind:value={library.title} />
        <Textarea id="narrative-text" label={IepNarrativeText.TEXT_LABEL} rows={6} maxlength={library.maxText} bind:value={library.text} />
      </form>
    {:else}
      <p class="hint">{IepNarrativeText.INSERT_HINT}</p>
      <Select id="iep-narrative-score" label="Score" options={scores} value={score} onchange={(value) => { score = value; chosen = ""; }} />
      {#if options.length === 0}
        <p class="hint">{IepNarrativeText.NO_TEXT}</p>
      {:else}
        <RadioGroup id="iep-narrative-choice" legend={IepNarrativeText.TEXT_LABEL} {options} value={chosen} stacked onchange={(value) => (chosen = value)} />
      {/if}
      <div class="tools">
        <Button label={IepNarrativeText.ADD} variant={ButtonVariant.OUTLINE} size={ButtonSize.COMPACT} onclick={() => library.startAdd(Number(score))} />
        {#if picked}
          <Button label={IepNarrativeText.EDIT} variant={ButtonVariant.OUTLINE} size={ButtonSize.COMPACT} onclick={() => library.startEdit(picked)} />
          <Button label={picked.is_active ? IepNarrativeText.TURN_OFF : IepNarrativeText.TURN_ON} variant={ButtonVariant.OUTLINE} size={ButtonSize.COMPACT} disabled={library.saving} onclick={() => library.toggle(picked)} />
        {/if}
      </div>
    {/if}
  </div>
  {#snippet footer()}
    {#if writing}
      <Button label={IepNarrativeText.CANCEL} variant={ButtonVariant.GHOST} onclick={() => library.cancel()} />
      <Button label={IepNarrativeText.SAVE} type={ButtonType.SUBMIT} form="iep-narrative-form" loading={library.saving} disabled={!library.canSave} />
    {:else}
      <Button label={IepNarrativeText.CLOSE} variant={ButtonVariant.GHOST} onclick={close} />
      <Button label={IepNarrativeText.INSERT_CONFIRM} disabled={!picked?.is_active} onclick={insert} />
    {/if}
  {/snippet}
</Dialog>

<style lang="scss">
  .body,
  .edit {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .tools {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }

  .hint {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
