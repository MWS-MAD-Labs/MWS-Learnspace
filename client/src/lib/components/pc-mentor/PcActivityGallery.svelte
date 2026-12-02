<script lang="ts">
  import MidGallery from "#lib/components/class-report/MidGallery.svelte";
  import { addPcPhoto, removePcPhoto } from "#lib/api/pc-mentor-api.ts";
  import { pcMentorPhotoPath } from "#lib/constants/api.ts";
  import { PERIOD_KIND_CONFIG, type PeriodKind } from "#lib/constants/class-report.ts";
  import { MidGalleryState } from "#lib/stores/mid-gallery.svelte.ts";
  import type { PcReportState } from "#lib/stores/pc-mentor.svelte.ts";
  import type { PcPeriod } from "#lib/validation/pc-mentor.ts";

  // The Gallery of one Passion activity of the student, added by the mentor of the room as the teacher of an activity adds to theirs: each photo at once, with no Save.
  let { report, subjectId }: { report: PcReportState; subjectId: string } = $props();

  // The report of a page is chosen once: another one is another page state.
  // svelte-ignore state_referenced_locally
  const kind = report.kind as PeriodKind;
  // svelte-ignore state_referenced_locally
  const semesterId = report.key;
  const segment = PERIOD_KIND_CONFIG[kind].routeSegment;
  const photos = $derived(report.period?.activities.find((item) => item.subject.id === subjectId)?.photos ?? []);

  // svelte-ignore state_referenced_locally
  const state = new MidGalleryState(
    "",
    semesterId,
    report.studentId,
    { subjectId },
    () => photos,
    () => report.canWrite,
    (data) => report.applyPhotos(data as unknown as PcPeriod),
    kind,
    { add: (file) => addPcPhoto(report.studentId, kind, semesterId, subjectId, file), remove: (photoId) => removePcPhoto(report.studentId, kind, semesterId, subjectId, photoId) },
  );
</script>

<MidGallery {photos} photoState={state} editable={report.canWrite} src={(photo) => pcMentorPhotoPath(report.studentId, segment, semesterId, subjectId, photo.id)} />
