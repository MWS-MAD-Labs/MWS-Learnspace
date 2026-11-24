// What a page of the printed sheet sets in the head of the document: A4, and only the sheet is printed, not the menus around it. It is put in
// the head, so it lasts only while the sheet is open.
export const PRINT_SHEET_STYLE =
  "<style>@page { size: A4; margin: 16mm; } @media print { body * { visibility: hidden; } .print-sheet, .print-sheet * { visibility: visible; } .print-sheet { position: absolute; left: 0; top: 0; width: 100% !important; max-width: none !important; margin: 0 !important; padding: 0 !important; border: 0 !important; box-shadow: none !important; } }</style>";
