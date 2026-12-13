<script lang="ts">
  import { Button, Dialog, Select, Textarea } from "#lib/components/ui/index.ts";
  import { ButtonSize, ButtonType, ButtonVariant } from "#lib/constants/ui.ts";
  import type { NarrativeRevisionTarget } from "#lib/constants/class-narrative.ts";

  type Option = { value: string; label: string; target: NarrativeRevisionTarget };
  type Props = { id: string; open: boolean; options: readonly Option[]; target: NarrativeRevisionTarget; comment: string; selectedText: string; items: readonly { label: string; comment: string }[]; maxLength: number; refusal?: string | null; saving: boolean; canSubmit: boolean; canSend: boolean; onTarget: (value: NarrativeRevisionTarget) => void; onSelectedText: (value: string) => void; onComment: (value: string) => void; onAdd: () => void; onSubmit: () => void; onClose: () => void };
  let { id, open, options, target, comment, selectedText, items, maxLength, refusal = null, saving, canSubmit, canSend, onTarget, onSelectedText, onComment, onAdd, onSubmit, onClose }: Props = $props();
  const selectedOption = $derived(options.find((option) => JSON.stringify(option.target) === JSON.stringify(target)) ?? options[0]);
</script>

<Dialog {id} title="Request a targeted revision" {open} onclose={onClose}>
  <form id="{id}-fields" class="fields" onsubmit={(event) => { event.preventDefault(); onSubmit(); }}>
    <Select id="{id}-target" label="What needs revision?" options={options.map(({ value, label }) => ({ value, label }))} value={selectedOption?.value ?? ""} onchange={(value) => { const option = options.find((item) => item.value === value); if (option) onTarget(option.target); }} />
    <Textarea id="{id}-selected" label="Sentence or text to review (optional)" rows={4} maxlength={800} value={selectedText} oninput={onSelectedText} />
    <Textarea id="{id}-comment" label="What should be changed?" maxlength={maxLength} value={comment} oninput={onComment} />
    {#if items.length > 0}<div class="saved"><strong>Revisions to send</strong>{#each items as item (item.label + item.comment)}<div><span>{item.label}</span><small>{item.comment}</small></div>{/each}</div>{/if}
    <div class="add-row"><Button label="Add another" variant={ButtonVariant.LINK} size={ButtonSize.COMPACT} onclick={onAdd} disabled={!canSubmit || saving} /></div>
    {#if refusal}<p class="refusal" role="alert">{refusal}</p>{/if}
  </form>
  {#snippet footer()}
    <Button label="Cancel" variant={ButtonVariant.GHOST} onclick={onClose} />
    <Button label="Save revisions" type={ButtonType.SUBMIT} form="{id}-fields" loading={saving} disabled={!canSend} />
  {/snippet}
</Dialog>

<style lang="scss">
  .fields { display: flex; flex-direction: column; gap: var(--space-4); }
  .refusal { margin: 0; color: var(--color-danger); font-size: var(--text-sm); }
  .saved { display: flex; flex-direction: column; gap: var(--space-2); padding: var(--space-3); border-radius: var(--radius-md); background: var(--color-surface-subtle); }
  .saved div { display: flex; flex-direction: column; gap: 2px; }
  .saved span { font-size: var(--text-sm); font-weight: 600; }
  .saved small { color: var(--color-text-muted); }
  .add-row { display: flex; justify-content: flex-start; }
</style>
