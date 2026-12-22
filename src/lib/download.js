export const downloadText = (text, filename) => {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8;' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};

/** sheets: [{ name, rows }] */
export const downloadExcel = async (sheets, filename) => {
  const XLSX = await import('xlsx');
  const book = XLSX.utils.book_new();
  sheets.filter(({ rows }) => rows.length).forEach(({ name, rows }) => XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(rows), name));
  XLSX.writeFile(book, filename);
};
