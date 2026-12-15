<script lang="ts">
  import { AddButton, Button, Dialog, TextInput } from "#lib/components/ui/index.ts";
  import { ClassNarrativeText } from "#lib/constants/class-narrative.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";

  // Add, for the homeroom teacher: the name of the event, then its page opens.
  let { state: narrativeState, onadded }: { state: ClassNarrativeState; onadded: (eventId: string) => void } = $props();

  let open = $state(false);
  let name = $state("");
  const add = async () => {
    const id = await narrativeState.addEvent(name);
    if (id === null) return;
    open = false;
    name = "";
    onadded(id);
  };
</script>

<AddButton label={ClassNarrativeText.EVENT_ADD} disabled={!narrativeState.canAddEvent} onclick={() => (open = true)} />
<Dialog id="narrative-event-add" title={ClassNarrativeText.EVENT_ADD_TITLE} {open} onclose={() => (open = false)}>
  <TextInput id="narrative-event-add-name" label={ClassNarrativeText.EVENT_NAME} placeholder={ClassNarrativeText.EVENT_NAME_HINT} value={name} maxlength={LIMITS.EVENT_TITLE_MAX} showCount oninput={(value) => (name = value)} />
  {#snippet footer()}
    <Button label={ClassNarrativeText.EVENT_CANCEL} variant={ButtonVariant.OUTLINE} onclick={() => (open = false)} />
    <Button label={ClassNarrativeText.EVENT_CREATE} loading={narrativeState.working} disabled={name.trim() === "" || narrativeState.working} onclick={() => void add()} />
  {/snippet}
</Dialog>
