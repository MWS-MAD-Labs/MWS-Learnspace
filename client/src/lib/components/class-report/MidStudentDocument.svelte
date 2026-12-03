<script lang="ts">
  import IepDocSection from "#lib/components/iep/IepDocSection.svelte";
  import { ClassNarrativeText } from "#lib/constants/class-narrative.ts";
  import NarrativeLockNote from "#lib/components/class-report/NarrativeLockNote.svelte";
  import MidHealthSection from "#lib/components/class-report/MidHealthSection.svelte";
  import MidMtssSection from "#lib/components/class-report/MidMtssSection.svelte";
  import MidActivityGallery from "#lib/components/class-report/MidActivityGallery.svelte";
  import DeliveryPanel from "#lib/components/review/DeliveryPanel.svelte";
  import ReviewTrail from "#lib/components/review/ReviewTrail.svelte";
  import { ActionBar, ClearTextButton, Textarea } from "#lib/components/ui/index.ts";
  import { MidReportText, MidTextField, ReportReviewText } from "#lib/constants/class-report.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import type { ClassReportReviewState } from "#lib/stores/class-report-review.svelte.ts";
  import type { MidDocumentState } from "#lib/stores/mid-document.svelte.ts";
  import { midActivityItems, midActivityNeeds, midSectionId } from "#lib/utils/mid-report.ts";
  import { classDeliveryBadge, classDeliveryTrack, reportTrail } from "#lib/utils/class-report-review.ts";
  import { focusNotice, REPORT_DELIVERY_ID, REPORT_TRAIL_ID, reportGroups, studentTextNotice } from "#lib/utils/class-report.ts";

  // One student for the Mid Semester report as a document of numbered sections, the same card as the month of the IEP: a section for each activity, grouped under
  // the pillar of the philosophy of the school, read as it was saved and written in place with the pencil, then the gallery of the activity.
  let { document, review }: { document: MidDocumentState; review: ClassReportReviewState } = $props();

  const student = $derived(document.student!);
  // The activities as a teacher wants them: the ones they write first, then the homeroom ones, then the pillars.
  const activities = $derived(reportGroups(midActivityItems(student.pillars), (item) => document.canEdit(item.subject.id), (item) => item.pillar).flatMap((group) => group.items.map((activity) => ({ pillar: group.key, label: group.label, activity }))));
  const FIELDS: { field: MidTextField; label: MidReportText; required: boolean }[] = [
    { field: MidTextField.ACCOMPLISHMENTS, label: MidReportText.ACCOMPLISHMENTS, required: true },
    { field: MidTextField.AREAS_OF_GROWTH, label: MidReportText.AREAS_OF_GROWTH, required: true },
    { field: MidTextField.CLASSROOM_SUPPORT, label: MidReportText.CLASSROOM_SUPPORT, required: true },
    { field: MidTextField.PARENTAL_SUPPORT, label: MidReportText.PARENTAL_SUPPORT, required: true },
    { field: MidTextField.CLOSING, label: MidReportText.CLOSING, required: false },
  ];
  const reviews = $derived(review.report?.reviews ?? []);
  const delivery = $derived(review.report?.delivery ?? null);
  // The guardians of this student, with what became of the notice to each, from the copy they have now.
  const guardians = $derived(document.publications.find((item) => item.status === "PUBLISHED")?.guardians ?? []);
  const editingName = $derived(document.editing ? (document.activity(document.editing)?.subject.name ?? "") : "");
  const showPillar = (index: number) => index === 0 || activities[index - 1]!.pillar !== activities[index]!.pillar;
</script>

<section class="document" aria-label={student.student.full_name}>
  <MidHealthSection {document} />
  <MidMtssSection mtss={student.mtss} classId={document.classId} number={4} />
  {#each activities as { pillar: _key, label, activity: entry }, index (entry.subject.id)}
    {@const editing = document.isEditing(entry.subject.id)}
    {#if showPillar(index)}<h2 class="pillar">{label}</h2>{/if}
    <div class="wrap" class:dim={document.dimmed(entry.subject.id)}>
      <IepDocSection
        plain
        id={midSectionId(entry.subject.id)}
        number={index + 5}
        title={entry.subject.name}
        needed={document.canEdit(entry.subject.id) && midActivityNeeds(entry)}
        {editing}
        canEdit={document.canEdit(entry.subject.id) && document.editing === null}
        formId="mid-form"
        refusal={editing ? document.refusal : null}
        onedit={() => document.edit(entry.subject.id)}
        onsubmit={() => document.save()}
      >
        {#if editing}
          {#if document.locks.subjects.has(entry.subject.id)}
            <p class="sub">{MidReportText.LEARNING_FOCUS}</p>
            {#if document.focus.trim() !== ""}<p class="text">{document.focus}</p>{:else}<p class="muted">{ClassNarrativeText.WAITING}</p>{/if}
          {:else}
          <Textarea id="mid-focus" label={MidReportText.LEARNING_FOCUS} required rows={5} maxlength={LIMITS.REPORT_TEXT_MAX} bind:value={document.focus} />
          <div class="insert"><ClearTextButton current={document.focus} onclear={() => (document.focus = "")} /></div>
          {/if}
          <p class="muted">{focusNotice(entry.subject.name)}</p>
          {#if document.locks.subjects.has(entry.subject.id)}<NarrativeLockNote classId={document.classId} view={{ kind: document.kind, semester: document.semesterId }} />{:else}<p class="muted">{studentTextNotice(entry.subject.name, student.student.nick_name || student.student.full_name)}</p>{/if}
          {#each FIELDS as item (item.field)}
            {#if document.locks.subjects.has(entry.subject.id)}
              <p class="sub">{item.label}</p>
              {#if document.texts[item.field].trim() !== ""}<p class="text">{document.texts[item.field]}</p>{:else}<p class="muted">{ClassNarrativeText.WAITING}</p>{/if}
            {:else}
            <Textarea id="mid-{item.field}" label={item.label} required={item.required} rows={item.field === MidTextField.CLOSING ? 2 : 5} maxlength={item.field === MidTextField.CLOSING ? LIMITS.REPORT_CLOSING_MAX : LIMITS.REPORT_TEXT_MAX} bind:value={document.texts[item.field]} />
            <div class="insert"><ClearTextButton current={document.texts[item.field]} onclear={() => (document.texts[item.field] = "")} /></div>
            {/if}
          {/each}
        {:else}
          <p class="sub">{MidReportText.LEARNING_FOCUS}</p>
          {#if entry.learning_focus.trim() !== ""}<p class="text">{entry.learning_focus}</p>{:else}<p class="muted">{document.locks.subjects.has(entry.subject.id) ? ClassNarrativeText.WAITING : MidReportText.NOT_WRITTEN}</p>{/if}
          {#each FIELDS as item (item.field)}
            {#if item.required || entry[item.field].trim() !== ""}
              <p class="sub">{item.label}</p>
              {#if entry[item.field].trim() !== ""}<p class="text">{entry[item.field]}</p>{:else}<p class="muted">{document.locks.subjects.has(entry.subject.id) ? ClassNarrativeText.WAITING : MidReportText.NOT_WRITTEN}</p>{/if}
            {/if}
          {/each}
        {/if}
        <p class="sub">{MidReportText.GALLERY}</p>
        <MidActivityGallery {document} subjectId={entry.subject.id} />
        {#if document.dimmed(entry.subject.id) && document.activity(entry.subject.id)}
          <p class="muted by">{MidReportText.WRITTEN_BY}</p>
          <ul class="lines">{#each document.activity(entry.subject.id)!.writers as writer (writer.person_id)}<li>{writer.name}</li>{/each}</ul>
        {/if}
      </IepDocSection>
    </div>
  {/each}

  {#if review.report}
    <IepDocSection plain id={REPORT_DELIVERY_ID} number={activities.length + 5} title={ReportReviewText.DELIVERY}>
      <DeliveryPanel
        bare
        id="mid-delivery"
        title={ReportReviewText.DELIVERY}
        badge={classDeliveryBadge(delivery)}
        action={delivery?.can_send ? { label: ReportReviewText.SEND_NOW, run: () => void review.sendNow() } : undefined}
        steps={classDeliveryTrack(review.report, guardians)}
        trackCaption={ReportReviewText.TRACK_CAPTION}
        resendLabel={ReportReviewText.RESEND}
        onresend={review.report.can_resend ? () => void review.resend() : undefined}
        saving={review.saving}
        note={ReportReviewText.RECEIVE_NOTE}
      />
    </IepDocSection>
  {/if}

  <IepDocSection plain id={REPORT_TRAIL_ID} number={activities.length + 6} title={ReportReviewText.TRAIL}>
    <ReviewTrail steps={reportTrail(reviews)} empty={ReportReviewText.TRAIL_NONE} />
  </IepDocSection>

  {#if document.editing}
    <ActionBar label={MidReportText.EDITING} cancelLabel={MidReportText.CANCEL} saveLabel={MidReportText.SAVE} form="mid-form" saving={document.saving} disabled={!document.canSave} oncancel={() => document.cancel()}>
      {editingName}
    </ActionBar>
  {/if}
</section>

<style lang="scss">
  .insert {
    display: flex;
    justify-content: flex-end;
  }

  .document {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  // The pillar is told once above its first activity.
  .pillar {
    margin: var(--space-2) 0 0;
    padding-bottom: var(--space-1);
    border-bottom: 2px solid var(--color-primary);
    color: var(--color-primary);
    font-size: var(--text-md);
    font-weight: 700;
  }

  // An activity that is not the reader's to write, while the report is a draft.
  .dim {
    opacity: 0.55;
  }

  .sub {
    margin: 0;
    font-size: var(--text-sm);
    font-weight: 700;
  }

  .text {
    margin: 0;
    white-space: pre-line;
    overflow-wrap: anywhere;
  }

  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .by {
    font-style: italic;
  }

  .lines {
    margin: 0;
    padding-left: var(--space-5);
  }
</style>
