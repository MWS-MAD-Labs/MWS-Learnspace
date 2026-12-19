<script lang="ts">
  import { Button, Dialog, SegmentedControl, Select, TextInput } from "#lib/components/ui/index.ts";
  import { ClassNarrativeText } from "#lib/constants/class-narrative.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";

  let { state: narrativeState, open = $bindable(false), onadded }: { state: ClassNarrativeState; open?: boolean; onadded: (id: string) => void } = $props();
  let mode = $state<"CUSTOM" | "SUBJECT">("CUSTOM");
  let title = $state("");
  let subjectId = $state("");
  const modeOptions = $derived([
    { value: "CUSTOM" as const, label: ClassNarrativeText.LEARNING_OBJECTIVE_CUSTOM, disabled: !narrativeState.canAddCustomLearningObjective },
    { value: "SUBJECT" as const, label: ClassNarrativeText.LEARNING_OBJECTIVE_SUBJECT },
  ]);
  const subjectOptions = $derived(narrativeState.learningObjectiveOptions.map((row) => ({ value: row.id, label: row.name })));

  $effect(() => {
    if (!narrativeState.canAddCustomLearningObjective && mode === "CUSTOM") mode = "SUBJECT";
  });

  const add = async () => {
    const id = await narrativeState.addLearningObjective(mode, title, subjectId);
    if (!id) return;
    open = false;
    title = "";
    subjectId = "";
    onadded(id);
  };
</script>

<Dialog id="narrative-learning-objective-add" title={ClassNarrativeText.LEARNING_OBJECTIVE_ADD_TITLE} {open} onclose={() => (open = false)}>
  <SegmentedControl id="learning-objective-mode" legend="Mode" options={modeOptions} value={mode} onchange={(value) => (mode = value)} />
  {#if mode === "CUSTOM"}
    <TextInput id="learning-objective-name" label={ClassNarrativeText.LEARNING_OBJECTIVE_TITLE} maxlength={LIMITS.LEARNING_OBJECTIVE_TITLE_MAX} showCount required value={title} oninput={(value) => (title = value)} />
  {:else}
    <Select id="learning-objective-subject" label={ClassNarrativeText.LEARNING_OBJECTIVE_SELECT_SUBJECT} options={subjectOptions} value={subjectId} required onchange={(value) => (subjectId = value)} />
  {/if}
  {#snippet footer()}
    <Button label={ClassNarrativeText.LEARNING_OBJECTIVE_CANCEL} variant={ButtonVariant.OUTLINE} onclick={() => (open = false)} />
    <Button label={ClassNarrativeText.LEARNING_OBJECTIVE_CREATE} loading={narrativeState.working} disabled={narrativeState.working || (mode === "CUSTOM" ? title.trim() === "" : subjectId === "")} onclick={() => void add()} />
  {/snippet}
</Dialog>
