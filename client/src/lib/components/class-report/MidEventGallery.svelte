<script lang="ts">
  import MidGallery from "#lib/components/class-report/MidGallery.svelte";
  import { deleteMidEventPhoto, uploadMidEventPhoto } from "#lib/api/class-report-api.ts";
  import { midReportEventPhotoPath } from "#lib/constants/api.ts";
  import { photosElsewhereNote } from "#lib/utils/class-report.ts";
  import { MidGalleryState } from "#lib/stores/mid-gallery.svelte.ts";
  import type { MidDocumentState } from "#lib/stores/mid-document.svelte.ts";

  // The Gallery of the student in an event of the narrative (Excellence), added by the homeroom teacher by the door of the event.
  // photosEditable: false on the report page, where the photos are only shown.
  let { document, eventId, photosEditable = true }: { document: MidDocumentState; eventId: string; photosEditable?: boolean } = $props();

  const event = () => document.student?.events.find((row) => row.id === eventId);
  // svelte-ignore state_referenced_locally
  const state = new MidGalleryState(document.classId, document.semesterId, document.studentId, { subjectId: eventId }, () => event()?.photos ?? [], () => event()?.can_write ?? false, (student) => document.applyStudent(student), document.kind, {
    add: (file) => uploadMidEventPhoto(document.classId, document.semesterId, document.studentId, eventId, file, document.kind),
    remove: (photoId) => deleteMidEventPhoto(document.classId, document.semesterId, document.studentId, eventId, photoId, document.kind),
  }, () => document.galleryCount());
  const photos = $derived(event()?.photos ?? []);
</script>

<MidGallery {photos} photoState={state} editable={photosEditable && (event()?.can_write ?? false)} note={photosEditable ? null : photosElsewhereNote(event()?.can_write ?? false)} src={(photo) => midReportEventPhotoPath(document.classId, document.semesterId, document.studentId, eventId, photo.id, document.kind)} />
