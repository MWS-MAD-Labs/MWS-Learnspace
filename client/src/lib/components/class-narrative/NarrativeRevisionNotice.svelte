<script lang="ts">
  import { NarrativeRevisionStatus, NarrativeStatus, type NarrativeRevisionTarget } from "#lib/constants/class-narrative.ts";
  import { Trash2 } from "@lucide/svelte";
  import { Button, Dialog, IconButton, Textarea } from "#lib/components/ui/index.ts";
  import { ButtonSize, ButtonType, ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
  import { toast } from "#lib/stores/toast.svelte.ts";
  import { ClassNarrativeText } from "#lib/constants/class-narrative.ts";

  let { narrativeState, level = null, part = null, subjectId = null, text = "", textAreaId = "", canResolve = false }: { narrativeState: ClassNarrativeState; level?: number | null; part?: NarrativeRevisionTarget["part"] | null; subjectId?: string | null; text?: string; textAreaId?: string; canResolve?: boolean } = $props();
  let expanded = $state(true);
  let unclearId = $state<string | null>(null);
  let unclearNote = $state("");
  const notices = $derived.by(() => {
    if (narrativeState.narrative?.status === undefined || narrativeState.narrative?.status === null || narrativeState.narrative.status === NarrativeStatus.APPROVED) return [];
    const review = narrativeState.reviews.find((entry) => entry.decision === "REVISION_REQUESTED");
    const items = !review ? [] : review.items?.map((item, index) => ({ ...item, reviewId: review.id, draft: false, index })) ?? (review.targets ?? (review.target ? [review.target] : [])).map((target, index) => ({ id: `${review.id}:${index}`, target, comment: review.comment, status: NarrativeRevisionStatus.OPEN, question: undefined, reviewId: review.id, draft: false, index: -1 }));
    const drafts = narrativeState.narrative?.can_decide === true
      ? narrativeState.revisionItems.map((item, index) => ({ id: `draft:${index}`, target: item.target, comment: item.comment, status: NarrativeRevisionStatus.OPEN, question: undefined, reviewId: "", draft: true, index }))
      : [];
    return [...items, ...drafts].filter(({ target, status }) => (narrativeState.narrative?.can_decide === true || status !== NarrativeRevisionStatus.RESOLVED) && (target.scope === "GENERAL" || target.scope === "SUMMARY" ? level === null && subjectId === null : target.scope === "SUMMARY_PART" ? subjectId === null && target.level === level && (part === null || target.part === part) : (target.scope === "SUBJECT" || target.scope === "SUBJECT_PART") && target.subject_id === subjectId && (target.scope !== "SUBJECT_PART" || part === null || target.part === part)));
  });
  const locate = (quote: string) => {
    if (!textAreaId) {
      toast.error(ClassNarrativeText.REVISION_TEXT_NOT_FOUND);
      return;
    }
    const field = document.getElementById(textAreaId);
    if (!(field instanceof HTMLTextAreaElement)) {
      toast.error(ClassNarrativeText.REVISION_TEXT_NOT_FOUND);
      return;
    }
    const position = field.value.indexOf(quote);
    const fallbackPosition = position < 0 ? field.value.toLocaleLowerCase().indexOf(quote.toLocaleLowerCase()) : position;
    if (fallbackPosition < 0) {
      toast.error(ClassNarrativeText.REVISION_TEXT_NOT_FOUND);
      return;
    }
    field.focus();
    field.setSelectionRange(fallbackPosition, fallbackPosition + quote.length);
  };
  const openUnclear = (id: string) => {
    unclearId = id;
    unclearNote = "";
  };
  const closeUnclear = () => {
    unclearId = null;
    unclearNote = "";
  };
</script>

{#if notices.length > 0}
  <aside class="notices" aria-label="Revision requested">
    <details bind:open={expanded}>
      <summary><strong>Revision requested</strong><span>{notices.length} {notices.length === 1 ? "item" : "items"}</span></summary>
      <div class="details">
        {#each notices as notice (notice.id || notice.target.selected_text + notice.comment)}
          <div class="notice">
            {#if notice.target.selected_text}<button type="button" class="revision-block quote" aria-label="Locate this text in the textarea" onclick={() => locate(notice.target.selected_text!)}><span class="quote-header"><span class="block-label">Text to review</span>{#if notice.draft}<span class="new-label">New</span>{/if}</span><span>{notice.target.selected_text}</span></button>{/if}
            <div class="revision-block feedback-block">
              <span class="feedback-header"><span class="block-label">{ClassNarrativeText.EDITOR_ASKED} · {ClassNarrativeText.REVISION_COMMENT}</span>{#if notice.draft}<IconButton label={ClassNarrativeText.REMOVE_REVISION_POINT} icon={Trash2} size={IconButtonSize.COMPACT} onclick={() => narrativeState.removeRevision(notice.index)} />{/if}</span>
              <p>{notice.comment}</p>
            </div>
            {#if narrativeState.narrative?.can_decide && !notice.draft && text.trim()}
              <div class="comparison">
                {#if notice.target.source_text || notice.target.selected_text}<div class="comparison-block original"><span class="block-label">Revisi untuk Editor</span><p>{notice.target.source_text ?? notice.target.selected_text}</p></div>{/if}
                <div class="comparison-block" class:changed={!(notice.target.source_text ?? notice.target.selected_text) || text !== (notice.target.source_text ?? notice.target.selected_text)} class:unchanged={!!(notice.target.source_text ?? notice.target.selected_text) && text === (notice.target.source_text ?? notice.target.selected_text)}><span class="block-label">{!!(notice.target.source_text ?? notice.target.selected_text) && text === (notice.target.source_text ?? notice.target.selected_text) ? "Perbaikan belum terlihat" : "Perbaikan dari guru"}</span><p>{text}</p></div>
              </div>
            {/if}
            {#if notice.status === NarrativeRevisionStatus.UNCLEAR}
              <div class="revision-block question-block">
                <span class="block-label">{ClassNarrativeText.WRITER_ASKED}{notice.question?.by ? ` · ${notice.question.by}` : ""}</span>
                <p>{notice.question?.text ?? ""}</p>
                <!-- The editor answers the question where it is asked. -->
                {#if narrativeState.narrative?.can_decide && !notice.draft}
                  {#if narrativeState.repliedTo(notice.reviewId, notice.index)}
                    <span class="block-label answer">{ClassNarrativeText.REPLY_SAVED}</span>
                  {:else}
                    <div class="answer">
                      <Button label={ClassNarrativeText.CLOSE_POINT} title={ClassNarrativeText.CLOSE_POINT_TITLE} variant={ButtonVariant.GHOST} size={ButtonSize.COMPACT} disabled={narrativeState.working} onclick={() => void narrativeState.closeUnclear(notice.reviewId, notice.index)} />
                      <Button label={ClassNarrativeText.REPLY} title={ClassNarrativeText.REPLY} variant={ButtonVariant.OUTLINE} size={ButtonSize.COMPACT} onclick={() => narrativeState.replyToUnclear(notice.target, notice.reviewId, notice.index)} />
                    </div>
                  {/if}
                {/if}
              </div>
            {/if}
            {#if canResolve && notice.id && !notice.draft && notice.status === NarrativeRevisionStatus.OPEN}
              <div class="actions">
                <button type="button" class="action" onclick={() => narrativeState.resolveRevision(notice.id, NarrativeRevisionStatus.RESOLVED)}>Mark addressed</button>
                <button type="button" class="action secondary" onclick={() => openUnclear(notice.id)}>Mark unclear</button>
              </div>
            {/if}
          </div>
        {/each}
      </div>
    </details>
  </aside>
{/if}

<Dialog id="narrative-unclear-revision" title="Why is this revision unclear?" open={unclearId !== null} onclose={closeUnclear}>
  <form id="narrative-unclear-revision-fields" class="unclear-form" onsubmit={(event) => { event.preventDefault(); if (unclearId) { void narrativeState.resolveRevision(unclearId, NarrativeRevisionStatus.UNCLEAR, unclearNote); closeUnclear(); } }}>
    <Textarea id="narrative-unclear-revision-note" label="Explain what needs clarification" rows={4} maxlength={2000} value={unclearNote} oninput={(value) => (unclearNote = value)} />
  </form>
  {#snippet footer()}
    <Button label="Cancel" variant={ButtonVariant.GHOST} onclick={closeUnclear} />
    <Button label="Mark unclear" type={ButtonType.SUBMIT} form="narrative-unclear-revision-fields" disabled={!unclearNote.trim()} />
  {/snippet}
</Dialog>

<style lang="scss">
  .notices { width: 100%; box-sizing: border-box; margin: 0 0 var(--space-3); padding: var(--space-2) var(--space-3); border: 1px solid var(--color-danger); border-radius: var(--radius-md); background: var(--color-danger-soft); color: var(--color-text); font-size: var(--text-sm); }
  summary { display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); cursor: pointer; list-style: none; }
  summary::-webkit-details-marker { display: none; }
  summary span { color: var(--color-danger); font-size: var(--text-xs); }
  .details { display: flex; flex-direction: column; gap: var(--space-2); margin-top: var(--space-3); }
  .notice { display: flex; flex-direction: column; gap: var(--space-2); }
  .answer { display: flex; align-self: flex-end; gap: var(--space-2); }
  .revision-block { display: flex; flex-direction: column; gap: var(--space-1); padding: var(--space-2) var(--space-3); border-left: 3px solid var(--color-border-subtle); border-radius: var(--radius-sm); text-align: left; }
  .block-label { color: var(--color-text-muted); font-size: var(--text-xs); font-weight: 700; }
  .quote { width: 100%; border: 0; border-left: 3px solid var(--color-danger); background: var(--color-danger-soft); color: var(--color-text); font: inherit; cursor: pointer; }
  .quote:hover { background: color-mix(in srgb, var(--color-danger) 16%, transparent); }
  .quote .block-label { color: var(--color-danger); }
  .quote-header { display: flex; align-items: center; justify-content: space-between; gap: var(--space-2); }
  .new-label { color: var(--color-danger); font-size: var(--text-xs); font-weight: 800; text-transform: uppercase; }
  .quote span:last-child { color: var(--color-danger); font-weight: 600; }
  .feedback-block { border-left-color: var(--color-warning); background: var(--color-warning-soft); }
  .feedback-block p { margin: 0; }
  .feedback-header { display: flex; align-items: center; justify-content: space-between; gap: var(--space-2); }
  .question-block { border-left-color: var(--color-info); background: var(--color-info-soft); }
  .question-block p { margin: 0; }
  .badge { align-self: flex-start; display: inline-flex; align-items: center; border-radius: 999px; padding: 2px var(--space-2); font-size: var(--text-xs); font-weight: 700; line-height: 1.4; }
  .actions { display: flex; flex-wrap: wrap; gap: var(--space-2); }
  .action { border: 0; border-radius: var(--radius-sm); padding: var(--space-1) var(--space-2); background: var(--color-danger); color: white; font: inherit; font-size: var(--text-xs); cursor: pointer; }
  .action.secondary { background: transparent; color: var(--color-danger); border: 1px solid var(--color-danger); }
  .unclear-form { display: flex; flex-direction: column; gap: var(--space-4); }
  .comparison { display: flex; flex-direction: column; gap: var(--space-2); }
  .comparison-block { display: flex; flex-direction: column; gap: var(--space-1); padding: var(--space-2) var(--space-3); border-left: 3px solid var(--color-border-subtle); border-radius: var(--radius-sm); background: var(--color-surface-subtle); }
  .comparison-block.original { border-left-color: var(--color-danger); background: var(--color-danger-soft); }
  .comparison-block.changed { border-left-color: var(--color-success); background: var(--color-success-soft); }
  .comparison-block.unchanged { border-left-color: var(--color-danger); background: var(--color-danger-soft); }
  .comparison p { margin: 0; white-space: pre-wrap; }
</style>
