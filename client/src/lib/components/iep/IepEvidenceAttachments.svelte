<script lang="ts">
  import { Download, Trash2 } from "@lucide/svelte";
  import { Button, Card, Checkbox, IconButton } from "#lib/components/ui/index.ts";
  import { IepEvidenceText } from "#lib/constants/copy.ts";
  import { iepAttachmentPath } from "#lib/constants/api.ts";
  import { ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import type { IepEvidenceWeekState } from "#lib/stores/iep-evidence.svelte.ts";
  import { ATTACHMENT_ACCEPT, ATTACHMENT_TYPE_LABEL, formatFileSize } from "#lib/utils/iep-attachments.ts";
  import { shortDateLabel, todayIn } from "#lib/utils/school-date.ts";
  import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";

  let { state: week }: { state: IepEvidenceWeekState } = $props();

</script>

<Card>
  <section class="files" aria-labelledby="iep-attachments-title">
    <header class="head">
      <h2 id="iep-attachments-title">{IepEvidenceText.ATTACHMENTS}</h2>
      <p class="muted">{IepEvidenceText.ATTACHMENTS_INTRO}</p>
    </header>

    {#if week.attachments.length === 0}
      <p class="muted">{IepEvidenceText.ATTACHMENTS_NONE}</p>
    {:else}
      <ul class="list" aria-label={IepEvidenceText.ATTACHMENTS_LIST}>
        {#each week.attachments as file (file.id)}
          <li class="file">
            <div class="what">
              <span class="name">{file.name}</span>
              <span class="muted">{ATTACHMENT_TYPE_LABEL[file.content_type]}, {formatFileSize(file.size_bytes)}, {shortDateLabel(todayIn(SCHOOL_TIME_ZONE, new Date(file.created_at)))}, {file.uploaded_by}</span>
            </div>
            <a class="download" href={iepAttachmentPath(file.id)} download={file.name} aria-label="{IepEvidenceText.ATTACH_DOWNLOAD}: {file.name}"><Download size={16} aria-hidden="true" /></a>
            {#if file.can_delete}
              <IconButton label="{IepEvidenceText.ATTACH_REMOVE}: {file.name}" icon={Trash2} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} disabled={week.uploading || week.saving} onclick={() => week.removeAttachment(file)} />
            {/if}
          </li>
        {/each}
      </ul>
    {/if}

    {#if week.canAttach}
      <div class="add">
        {#key week.pickerKey}
          <label class="pick">
            <span class="pick-label">{IepEvidenceText.ATTACH_CHOOSE}</span>
            <input type="file" accept={ATTACHMENT_ACCEPT} aria-label={IepEvidenceText.ATTACH_CHOOSE} onchange={(event) => week.choose(event.currentTarget.files?.[0] ?? null)} />
          </label>
        {/key}
        {#if week.chosen}<p class="muted" aria-label={IepEvidenceText.ATTACH_CHOSEN}>{week.chosen.name}, {formatFileSize(week.chosen.size)}</p>{/if}
        <p class="muted">{IepEvidenceText.ATTACH_RULES}</p>
        {#if week.attachError}<p class="error" role="alert">{week.attachError}</p>{/if}
        <Checkbox id="iep-attachment-consent" label={IepEvidenceText.ATTACH_CONSENT} checked={week.consent} onchange={(checked) => week.setConsent(checked)} />
        <div><Button label={IepEvidenceText.ATTACH_ADD} loading={week.uploading} disabled={!week.canUpload} onclick={() => week.addAttachment()} /></div>
      </div>
    {/if}
  </section>
</Card>

<style lang="scss">
  .files {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  h2,
  p {
    margin: 0;
  }

  h2 {
    font-size: var(--text-lg);
  }

  .head {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  .muted {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .error {
    color: var(--color-danger);
    font-size: var(--text-sm);
  }

  .list {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .file {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
  }

  .what {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    gap: var(--space-1);
    min-width: 0;
  }

  .name {
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  .download {
    display: inline-flex;
    padding: var(--space-2);
    color: var(--color-text);

    &:focus-visible {
      @include focus-ring;
    }
  }

  .add {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-3);
  }

  .pick {
    display: inline-flex;
    flex-direction: column;
    gap: var(--space-1);
    font-size: var(--text-sm);
    font-weight: 600;

    input {
      font: inherit;
      font-weight: 400;
    }
  }

  .pick-label {
    color: var(--color-text);
  }
</style>
