export function syncDialog(dialog: HTMLDialogElement | undefined, open: boolean) {
  if (!dialog) return;
  if (open && !dialog.open) dialog.showModal();
  if (!open && dialog.open) dialog.close();
}

// A click on the dialog element itself is either the backdrop or the padding around the content.
// Only a point outside the box is the backdrop; the padding must not close the dialog.
export function isBackdropClick(event: MouseEvent) {
  if (event.target !== event.currentTarget) return false;
  const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
  return event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom;
}
