export interface WorkbookSheet {
  name: string;
  columns: string[];
  rows: Array<Array<string | number>>;
}

export async function downloadWorkbook(filename: string, sheets: WorkbookSheet[]): Promise<void> {
  const ExcelJS = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  for (const sheet of sheets) {
    const worksheet = workbook.addWorksheet(sheet.name);
    worksheet.addRow(sheet.columns).font = { bold: true };
    sheet.rows.forEach((row) => worksheet.addRow(row));
  }
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
