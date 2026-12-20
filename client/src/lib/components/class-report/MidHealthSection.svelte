<script lang="ts">
  import IepDocSection from "#lib/components/iep/IepDocSection.svelte";
  import MidGallery from "#lib/components/class-report/MidGallery.svelte";
  import { MidPhotoSlot, midReportMainPhotoPath } from "#lib/constants/api.ts";
  import { MidHealthText, MidReportText, VACCINE_LABEL } from "#lib/constants/class-report.ts";
  import { Button, Table } from "#lib/components/ui/index.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { MidHealthState } from "#lib/stores/mid-health.svelte.ts";
  import { healthColumns, healthRows } from "#lib/utils/mid-health.ts";
  import { MidGalleryState } from "#lib/stores/mid-gallery.svelte.ts";
  import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
  import { formatSchoolDateTime } from "#lib/utils/school-date.ts";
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
  <MidGallery photos={formal} photoState={formalState} editable={photosEditable && document.student!.can_write_main_photo} src={(photo) => midReportMainPhotoPath(document.classId, document.semesterId, document.studentId, MidPhotoSlot.FORMAL, document.kind) + `?v=${photo.id}`} />
</IepDocSection>{/if}

{#if show("mid-signature-photo")}<IepDocSection plain id="mid-signature-photo" number={2} title={MidHealthText.SIGNATURE_PHOTO}>
  <MidGallery photos={signature} photoState={signatureState} editable={photosEditable && document.student!.can_write_main_photo} src={(photo) => midReportMainPhotoPath(document.classId, document.semesterId, document.studentId, MidPhotoSlot.SIGNATURE, document.kind) + `?v=${photo.id}`} />
</IepDocSection>{/if}

{#if show("mid-health")}<IepDocSection plain id="mid-health" number={3} title={MidHealthText.TITLE}>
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
  {#if data.central_updated_at}<p class="muted">{MidHealthText.CENTRAL_UPDATED}: {formatSchoolDateTime(data.central_updated_at, SCHOOL_TIME_ZONE)}</p>{/if}
  {#if health.canRefresh}
    <div class="refresh"><Button label={MidHealthText.REFRESH} variant={ButtonVariant.OUTLINE} loading={health.busy} disabled={health.busy} onclick={() => void health.refresh()} /></div>
  {/if}
</IepDocSection>{/if}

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
