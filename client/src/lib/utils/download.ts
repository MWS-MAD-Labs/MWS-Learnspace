import { appPath } from "#lib/utils/app-path.ts";

// Saves a file the server gives at an address, as a download, in the page that is open.
export function downloadFromUrl(url: string) {
  const link = document.createElement("a");
  link.href = appPath(url);
  link.download = "";
  document.body.append(link);
  link.click();
  link.remove();
}

// Saves text as a file through the browser, without a request to the server.
export function downloadTextFile(name: string, content: string, type = "text/csv;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
