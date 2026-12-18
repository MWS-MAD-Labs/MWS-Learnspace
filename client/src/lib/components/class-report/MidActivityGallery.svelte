<script lang="ts">
  import MidGallery from "#lib/components/class-report/MidGallery.svelte";
  import { midReportPhotoPath } from "#lib/constants/api.ts";
  import { photosElsewhereNote } from "#lib/utils/class-report.ts";
  import { MidGalleryState } from "#lib/stores/mid-gallery.svelte.ts";
  import type { MidDocumentState } from "#lib/stores/mid-document.svelte.ts";

  // The Gallery of one activity of the student in the document, with the state that adds and removes its photos as they are asked, with no Save.
  // photosEditable: false on the report page, where the photos are only shown.
  let { document, subjectId, photosEditable = true }: { document: MidDocumentState; subjectId: string; photosEditable?: boolean } = $props();

  // svelte-ignore state_referenced_locally
  const state = new MidGalleryState(document.classId, document.semesterId, document.studentId, { subjectId }, () => document.entry(subjectId)?.photos ?? [], () => document.canEdit(subjectId), (student) => document.applyStudent(student), document.kind, undefined, () => document.galleryCount());
  const photos = $derived(document.entry(subjectId)?.photos ?? []);
</script>

<MidGallery {photos} photoState={state} editable={photosEditable && document.canEdit(subjectId)} note={photosEditable ? null : photosElsewhereNote(document.canEdit(subjectId))} src={(photo) => midReportPhotoPath(document.classId, document.semesterId, document.studentId, subjectId, photo.id, document.kind)} />
