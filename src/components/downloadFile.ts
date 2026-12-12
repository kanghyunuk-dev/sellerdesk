export function downloadFile(fileName: string, content: BlobPart, type: string): void {
  const link = document.createElement('a');
  link.download = fileName;
  link.hidden = true;
  const url = URL.createObjectURL(new Blob([content], { type }));

  try {
    link.href = url;
    document.body.append(link);
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
}
