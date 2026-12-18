<script lang="ts">
  import { photosElsewhereNote } from "#lib/utils/class-report.ts";
  import IepDocSection from "#lib/components/iep/IepDocSection.svelte";
  import MidGallery from "#lib/components/class-report/MidGallery.svelte";
  import { MidPhotoSlot, midReportMainPhotoPath } from "#lib/constants/api.ts";
  import { MidHealthText, MidReportText, VACCINE_LABEL } from "#lib/constants/class-report.ts";
  import { Button, Checkbox, Dialog, Table, Textarea, TextInput } from "#lib/components/ui/index.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonVariant, InputType } from "#lib/constants/ui.ts";
  import { MidHealthState } from "#lib/stores/mid-health.svelte.ts";
  import { healthColumns, healthRows, measureError } from "#lib/utils/mid-health.ts";
  import { MidGalleryState } from "#lib/stores/mid-gallery.svelte.ts";
  import type { MidDocumentState } from "#lib/stores/mid-document.svelte.ts";

  // The two parts of a student that are not an activity: the formal photo of the cover, the signature photo of the Life @ Millennia WS page, and the health with its measures, days away and vaccines.
  // photosEditable: false on the report page, where the photos are only shown.
  let { document, active = null, photosEditable = true }: { document: MidDocumentState; active?: string | null; photosEditable?: boolean } = $props();
  const show = (id: string) => active === null || active === id;

  // A photo that is not in a gallery: one of its slot, added and taken away by the homeroom teacher while the report is a draft.
  const photoState = (slot: MidPhotoSlot) =>
    new MidGalleryState(document.classId, document.semesterId, document.studentId, { slot }, () => { const photo = slot === MidPhotoSlot.FORMAL ? document.student?.formal_photo : document.student?.main_photo; return photo ? [photo] : []; }, () => document.student?.can_write_main_photo ?? false, (student) => document.applyStudent(student), document.kind);
  // svelte-ignore state_referenced_locally
  const formalState = photoState(MidPhotoSlot.FORMAL);
  // svelte-ignore state_referenced_locally
  const signatureState = photoState(MidPhotoSlot.SIGNATURE);
  const data = $derived(document.student!.health);
  const formal = $derived(document.student!.formal_photo ? [document.student!.formal_photo] : []);
  const signature = $derived(document.student!.main_photo ? [document.student!.main_photo] : []);
  const measure = (value: number | null, unit: string) => (value === null ? (data.measures_known ? MidHealthText.NOT_MEASURED : "-") : `${value} ${unit}`);
  // svelte-ignore state_referenced_locally
  const health = new MidHealthState(document);
  // The table of the year when the report has one; a report kept before it shows its own measures only.
  const history = $derived(data.history ?? []);
</script>

{#if show("mid-formal-photo")}<IepDocSection plain id="mid-formal-photo" number={1} title={MidHealthText.FORMAL_PHOTO}>
  <MidGallery photos={formal} photoState={formalState} editable={photosEditable && document.student!.can_write_main_photo} note={photosEditable ? null : photosElsewhereNote(document.student!.can_write_main_photo)} src={(photo) => midReportMainPhotoPath(document.classId, document.semesterId, document.studentId, MidPhotoSlot.FORMAL, document.kind) + `?v=${photo.id}`} />
</IepDocSection>{/if}

{#if show("mid-signature-photo")}<IepDocSection plain id="mid-signature-photo" number={2} title={MidHealthText.SIGNATURE_PHOTO}>
  <MidGallery photos={signature} photoState={signatureState} editable={photosEditable && document.student!.can_write_main_photo} note={photosEditable ? null : photosElsewhereNote(document.student!.can_write_main_photo)} src={(photo) => midReportMainPhotoPath(document.classId, document.semesterId, document.studentId, MidPhotoSlot.SIGNATURE, document.kind) + `?v=${photo.id}`} />
</IepDocSection>{/if}

{#if show("mid-health")}<IepDocSection plain id="mid-health" number={3} title={MidHealthText.TITLE} canEdit={health.canWrite} onedit={() => health.edit()}>
  {#if history.length > 0}
    <Table columns={healthColumns(history)} rows={healthRows(history)} rowKey={(row) => row.key} caption={MidHealthText.TABLE_CAPTION} stackOnMobile={false} stickyFirst>
      {#snippet cell(row, column)}{row.cells[column.key] ?? "-"}{/snippet}
    </Table>
  {/if}
  <p class="sub">{MidHealthText.INFO}</p>
  {#if data.health_info.trim() !== ""}<p class="text">{data.health_info}</p>{:else}<p class="muted">{MidReportText.NOT_WRITTEN}</p>{/if}
  <p class="sub">{MidHealthText.DIET}</p>
  {#if data.dietary_habits.trim() !== ""}<p class="text">{data.dietary_habits}</p>{:else}<p class="muted">{MidReportText.NOT_WRITTEN}</p>{/if}
  <dl class="facts">
    {#if history.length === 0}
      <div><dt>{MidHealthText.HEIGHT}</dt><dd>{measure(data.height_cm, "cm")}</dd></div>
      <div><dt>{MidHealthText.WEIGHT}</dt><dd>{measure(data.weight_kg, "kg")}</dd></div>
      <div><dt>{MidHealthText.BMI}</dt><dd>{data.bmi ?? "-"}</dd></div>
    {/if}
    <div><dt>{MidHealthText.WITH_PERMISSION}</dt><dd>{data.attendance.with_permission}</dd></div>
    <div><dt>{MidHealthText.WITHOUT_PERMISSION}</dt><dd>{data.attendance.without_permission}</dd></div>
    <div><dt>{MidHealthText.SICK}</dt><dd>{data.attendance.sick}</dd></div>
  </dl>
  {#if !data.measures_known}<p class="muted">{MidHealthText.NOT_KNOWN}</p>{/if}
  <p class="sub">{MidHealthText.VACCINES}</p>
  <ul class="vaccines">
    {#each data.vaccines as vaccine (vaccine.vaccine_type)}
      <li><span>{VACCINE_LABEL[vaccine.vaccine_type]}</span><strong>{vaccine.received ? MidHealthText.HAD : MidHealthText.NOT_HAD}</strong></li>
    {/each}
  </ul>
  <p class="muted">{MidHealthText.KEPT_NOTE} {MidHealthText.MEASURES_NOTE}</p>
  {#if health.canWrite}
    <div class="refresh"><Button label={MidHealthText.REFRESH} variant={ButtonVariant.OUTLINE} loading={health.busy && !health.open} disabled={health.busy} onclick={() => void health.refresh()} /></div>
  {/if}
</IepDocSection>{/if}

<Dialog id="mid-health-edit" title={MidHealthText.EDIT} open={health.open} onclose={() => health.close()}>
  <div class="form">
    <div class="measures">
      <TextInput id="mid-health-height" label={MidHealthText.HEIGHT_LABEL} type={InputType.NUMBER} min={0} max={LIMITS.HEALTH_HEIGHT_CM_MAX} value={health.draft.height} error={measureError(health.draft.height, LIMITS.HEALTH_HEIGHT_CM_MAX)} oninput={(value) => (health.draft.height = value)} />
      <TextInput id="mid-health-weight" label={MidHealthText.WEIGHT_LABEL} type={InputType.NUMBER} min={0} max={LIMITS.HEALTH_WEIGHT_KG_MAX} value={health.draft.weight} error={measureError(health.draft.weight, LIMITS.HEALTH_WEIGHT_KG_MAX)} oninput={(value) => (health.draft.weight = value)} />
    </div>
    <Textarea id="mid-health-info" label={MidHealthText.INFO} rows={3} maxlength={LIMITS.REPORT_TEXT_MAX} value={health.draft.health_info} oninput={(value) => (health.draft.health_info = value)} />
    <Textarea id="mid-health-diet" label={MidHealthText.DIET} rows={3} maxlength={LIMITS.REPORT_TEXT_MAX} value={health.draft.dietary_habits} oninput={(value) => (health.draft.dietary_habits = value)} />
    <fieldset class="checks">
      <legend>{MidHealthText.VACCINES}</legend>
      {#each health.draft.vaccines as vaccine (vaccine.vaccine_type)}
        <Checkbox id="mid-health-vaccine-{vaccine.vaccine_type}" label={VACCINE_LABEL[vaccine.vaccine_type as keyof typeof VACCINE_LABEL].replace(/:$/, "")} checked={vaccine.received} onchange={(checked) => health.setVaccine(vaccine.vaccine_type, checked)} />
      {/each}
    </fieldset>
  </div>
  {#snippet footer()}
    <Button label={MidHealthText.CANCEL} variant={ButtonVariant.OUTLINE} onclick={() => health.close()} />
    <Button label={MidHealthText.SAVE} loading={health.busy} disabled={!health.canSave} onclick={() => void health.save()} />
  {/snippet}
</Dialog>

<style lang="scss">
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
  .facts {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
    gap: var(--space-3);
    margin: 0;
    div {
      display: flex;
      flex-direction: column;
    }
    dt {
      color: var(--color-text-muted);
      font-size: var(--text-sm);
    }
    dd {
      margin: 0;
      font-weight: 700;
    }
  }
  .refresh {
    display: flex;
    justify-content: flex-end;
  }
  .form {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
  .measures {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
    gap: var(--space-3);
  }
  .checks {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
    gap: var(--space-2) var(--space-4);
    margin: 0;
    padding: 0;
    border: 0;
    legend {
      margin-bottom: var(--space-2);
      font-size: var(--text-sm);
      font-weight: 700;
    }
  }
  .vaccines {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
    gap: var(--space-1) var(--space-4);
    margin: 0;
    padding: 0;
    list-style: none;
    li {
      display: flex;
      justify-content: space-between;
    }
  }
</style>
