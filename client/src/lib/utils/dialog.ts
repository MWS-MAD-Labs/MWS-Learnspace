export function syncDialog(dialog: HTMLDialogElement | undefined, open: boolean) {
  if (!dialog) return;
  if (open && !dialog.open) dialog.showModal();
  if (!open && dialog.open) dialog.close();
}

// A click on the dialog element itself lands on the backdrop, not the content.
export const isBackdropClick = (event: MouseEvent) => event.target === event.currentTarget;
