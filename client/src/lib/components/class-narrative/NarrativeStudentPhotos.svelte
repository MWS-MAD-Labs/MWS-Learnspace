<script lang="ts">
  import { untrack } from "svelte";
  import ClassReportPhotos from "#lib/components/class-report/ClassReportPhotos.svelte";
  import MidStudentPhotos from "#lib/components/class-report/MidStudentPhotos.svelte";
  import { ErrorState, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { classReportPhotoPath } from "#lib/constants/api.ts";
  import { ClassNarrativeText, isPeriodKind, type NarrativeKind } from "#lib/constants/class-narrative.ts";
  import { MidPhotoPart, type PeriodKind } from "#lib/constants/class-report.ts";
  import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
  import { ReportDocumentState } from "#lib/stores/class-report-document.svelte.ts";
  import { ClassReportPhotosState } from "#lib/stores/class-report-photos.svelte.ts";
  import { MidDocumentState } from "#lib/stores/mid-document.svelte.ts";
  import { midPhotoKeyOf, photoKeyOf } from "#lib/utils/narrative-photos.ts";

  // The photos of one student in the Photos section of the narrative, with the same parts as the page of the student. When one is added or taken away the
  // narrative reads the photos of the class again, so the list and the Final Check follow.
  // part, targetId: which photos of a Mid Semester or Semester student (MidStudentPhotos).
  let { state, classId, kind, key, studentId, part = MidPhotoPart.MAIN, targetId = "" }: { state: ClassNarrativeState; classId: string; kind: NarrativeKind; key: string; studentId: string; part?: MidPhotoPart; targetId?: string } = $props();

  // svelte-ignore state_referenced_locally
  const monthly = isPeriodKind(kind) ? null : new ReportDocumentState(classId, key, studentId);
  // svelte-ignore state_referenced_locally
  const mid = isPeriodKind(kind) ? new MidDocumentState(classId, key, studentId, kind as unknown as PeriodKind) : null;
  const document = monthly ?? mid!;
  // svelte-ignore state_referenced_locally
  const photoState = monthly ? new ClassReportPhotosState(classId, key, studentId, () => monthly.student?.photos ?? [], () => monthly.canEditPhotos, (student) => monthly.applyStudent(student)) : null;
  const photoKey = $derived(monthly?.student ? photoKeyOf([monthly.student.photos]) : mid?.student ? midPhotoKeyOf(mid.student) : null);
  let seen: string | null = null;

  $effect(() => {
    void document.load();
  });
  $effect(() => {
    const current = photoKey;
    if (current === null) return;
    untrack(() => {
      if (seen !== null && seen !== current) void state.refreshPhotos();
      seen = current;
    });
  });
</script>

{#if document.status === LoadStatus.LOADING && !document.student}
  <InlineLoader label={ClassNarrativeText.LOADING} />
{:else if !document.student}
  <ErrorState title={ClassNarrativeText.FAILED} onretry={() => void document.load()} />
{:else if monthly && photoState}
  <ClassReportPhotos photos={monthly.student!.photos} {photoState} editable={monthly.canEditPhotos && state.canEditPhotos} src={(photo) => classReportPhotoPath(classId, key, studentId, photo.id)} />
{:else if mid}
  <MidStudentPhotos document={mid} {part} {targetId} photosEditable={state.canEditPhotos} />
{/if}
