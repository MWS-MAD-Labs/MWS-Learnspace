<script lang="ts">
  import IepDocSection from "#lib/components/iep/IepDocSection.svelte";
  import MidGallery from "#lib/components/class-report/MidGallery.svelte";
  import { midReportMainPhotoPath } from "#lib/constants/api.ts";
  import { MidHealthText, MidReportText, VACCINE_LABEL } from "#lib/constants/class-report.ts";
  import { MidGalleryState } from "#lib/stores/mid-gallery.svelte.ts";
  import type { MidDocumentState } from "#lib/stores/mid-document.svelte.ts";

  // The two parts of a student that are not an activity: the main photo of the cover, and the health with its measures, days away and vaccines.
  let { document }: { document: MidDocumentState } = $props();

  // svelte-ignore state_referenced_locally
  const photoState = new MidGalleryState(document.classId, document.semesterId, document.studentId, null, () => (document.student?.main_photo ? [document.student.main_photo] : []), () => (document.student?.can_write_main_photo ?? false) && document.editing === null, (student) => document.applyStudent(student));
  const data = $derived(document.student!.health);
  const main = $derived(document.student!.main_photo ? [document.student!.main_photo] : []);
  const measure = (value: number | null, unit: string) => (value === null ? (data.measures_known ? MidHealthText.NOT_MEASURED : "-") : `${value} ${unit}`);
</script>

<IepDocSection plain id="mid-main-photo" number={1} title={MidHealthText.MAIN_PHOTO}>
  <p class="muted">{MidHealthText.MAIN_NOTE}</p>
  <MidGallery photos={main} {photoState} editable={document.student!.can_write_main_photo} src={(photo) => midReportMainPhotoPath(document.classId, document.semesterId, document.studentId) + `?v=${photo.id}`} />
</IepDocSection>

<IepDocSection plain id="mid-health" number={2} title={MidHealthText.TITLE}>
  <p class="sub">{MidHealthText.INFO}</p>
  {#if data.health_info.trim() !== ""}<p class="text">{data.health_info}</p>{:else}<p class="muted">{MidReportText.NOT_WRITTEN}</p>{/if}
  <p class="sub">{MidHealthText.DIET}</p>
  {#if data.dietary_habits.trim() !== ""}<p class="text">{data.dietary_habits}</p>{:else}<p class="muted">{MidReportText.NOT_WRITTEN}</p>{/if}
  <dl class="facts">
    <div><dt>{MidHealthText.HEIGHT}</dt><dd>{measure(data.height_cm, "cm")}</dd></div>
    <div><dt>{MidHealthText.WEIGHT}</dt><dd>{measure(data.weight_kg, "kg")}</dd></div>
    <div><dt>{MidHealthText.BMI}</dt><dd>{data.bmi ?? "-"}</dd></div>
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
  <p class="muted">{MidHealthText.MEASURES_NOTE}</p>
</IepDocSection>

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
