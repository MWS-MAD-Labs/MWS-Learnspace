<script lang="ts">
  import type { Snippet } from "svelte";
  import { Braces, Trash2 } from "@lucide/svelte";
  import NarrativeSheetFrame from "./NarrativeSheetFrame.svelte";
  import NarrativeRevisionNotice from "./NarrativeRevisionNotice.svelte";
  import NarrativeTokenText from "./NarrativeTokenText.svelte";
  import NarrativeStudentGallery from "./NarrativeStudentGallery.svelte";
  import { ActionsMenu, Button, IconButton, Textarea, TextInput } from "#lib/components/ui/index.ts";
  import { ClassNarrativeText, eventKey } from "#lib/constants/class-narrative.ts";
  import { MidPhotoPart } from "#lib/constants/class-report.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
  import { unitStatus } from "#lib/utils/class-narrative-sections.ts";
  import { CLASS_TOKEN_GROUPS } from "#lib/utils/class-report-texts.ts";
  import type { NarrativeEvent } from "#lib/validation/class-narrative.ts";

  // An event of a Mid Semester or Semester narrative (Independence Day): its name and one text for every student, written by the homeroom teacher.
  let { state: narrativeState, event, period, nav, onremoved }: { state: ClassNarrativeState; event: NarrativeEvent; period: string; nav?: Snippet; onremoved?: () => void } = $props();

  const draft = $derived(narrativeState.eventDraft(event.id));
  const disabled = $derived(!event.can_write || event.done);
  const missing = $derived(event.can_write && !event.done && event.text.trim() === "");
  const unknown = $derived(event.can_write && !event.done ? narrativeState.unknownWords(draft.text) : []);
  const textId = $derived(`narrative-event-${event.id}`);
  const tokens = CLASS_TOKEN_GROUPS.flatMap((tokenGroup) => tokenGroup.tokens);
  let selection = $state<{ start: number; end: number } | null>(null);
  const rememberSelection = (focus: FocusEvent) => {
    const target = focus.currentTarget as HTMLTextAreaElement;
    selection = { start: target.selectionStart, end: target.selectionEnd };
  };
  const insert = (token: string) => {
    const range = selection ?? { start: draft.text.length, end: draft.text.length };
    narrativeState.setEvent(event.id, { text: `${draft.text.slice(0, range.start)}${token}${draft.text.slice(range.end)}` });
    const caret = range.start + token.length;
    selection = { start: caret, end: caret };
    requestAnimationFrame(() => {
      const textarea = document.getElementById(textId) as HTMLTextAreaElement | null;
      textarea?.focus();
      textarea?.setSelectionRange(caret, caret);
    });
  };
  const remove = async () => {
    if (await narrativeState.removeEvent(event.id)) onremoved?.();
  };
</script>

<NarrativeSheetFrame id="narrative-event-{event.id}-title" kicker={ClassNarrativeText.EVENT_KICKER} title={event.title} month={period} status={unitStatus(event)}>
  {#snippet actions()}
    {@render nav?.()}
    {#if event.can_write && !event.done}
      <IconButton label={ClassNarrativeText.EVENT_REMOVE} icon={Trash2} variant={ButtonVariant.OUTLINE} disabled={narrativeState.working} onclick={() => void remove()} />
    {/if}
    {#if event.done && event.can_reopen}
      <Button label={ClassNarrativeText.REOPEN} variant={ButtonVariant.OUTLINE} disabled={narrativeState.working} onclick={() => void narrativeState.reopenEvent(event.id)} />
    {:else if event.can_write && !event.done}
      <Button label={ClassNarrativeText.SAVE} variant={ButtonVariant.OUTLINE} loading={narrativeState.saving === eventKey(event.id)} disabled={!narrativeState.canSaveEvent(event.id)} onclick={() => void narrativeState.saveEvent(event.id)} />
      <Button label={ClassNarrativeText.DONE} disabled={!narrativeState.canMarkEventDone(event.id)} onclick={() => void narrativeState.markEventDone(event.id)} />
    {/if}
  {/snippet}
  {#snippet main()}
    <div class="main">
      <NarrativeRevisionNotice {narrativeState} eventId={event.id} canResolve={event.can_write} text={draft.text} textAreaId={textId} />
      {#if disabled}
        {#if draft.text.trim() === ""}
          <p class="muted">{ClassNarrativeText.EVENT_TEXT_NONE}</p>
        {:else}
          <NarrativeTokenText text={draft.text} />
        {/if}
      {:else}
        <TextInput id="{textId}-name" label={ClassNarrativeText.EVENT_NAME} value={draft.title} maxlength={LIMITS.EVENT_TITLE_MAX} showCount oninput={(value) => narrativeState.setEvent(event.id, { title: value })} />
        <Textarea id={textId} label={ClassNarrativeText.EVENT_TEXT} autoGrow normalizeParagraphPaste rows={5} maxlength={LIMITS.EVENT_TEXT_MAX} value={draft.text} onblur={rememberSelection} oninput={(value) => narrativeState.setEvent(event.id, { text: value })}>
          {#snippet action()}
            <ActionsMenu id="{textId}-words" label="{ClassNarrativeText.INSERT_WORD} {event.title}" text={ClassNarrativeText.INSERT_WORD} icon={Braces} items={tokens.map((item) => ({ label: item.label, action: () => insert(item.token) }))} />
          {/snippet}
        </Textarea>
      {/if}
      {#if missing || unknown.length > 0}
        <div class="before" role="status">
          <p class="title">{ClassNarrativeText.BEFORE_DONE}</p>
          <ul>
            {#if missing}<li>{ClassNarrativeText.EVENT_TEXT_MISSING}</li>{/if}
            {#if unknown.length > 0}<li>{ClassNarrativeText.UNKNOWN_WORDS} {unknown.join(", ")}</li>{/if}
          </ul>
        </div>
      {/if}
      <NarrativeStudentGallery state={narrativeState} part={MidPhotoPart.EVENT} targetId={event.id} need={1} />
    </div>
  {/snippet}
</NarrativeSheetFrame>

<style lang="scss">
  .main {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    width: 100%;
    padding: var(--space-5) var(--space-6) var(--space-6);
  }

  .before {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    font-size: var(--text-sm);

    ul {
      margin: 0;
      padding-left: var(--space-4);
      color: var(--color-warning);
    }
  }

  p {
    margin: 0;
  }

  .title {
    font-weight: 600;
  }

  .muted {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
