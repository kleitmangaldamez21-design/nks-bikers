export function downloadText(name: string, type: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/** Abre el informe en una ventana y el diálogo de impresión, donde se elige "Guardar como PDF". */
export function printHtml(html: string) {
  const page = window.open('', '_blank');
  if (!page) throw new Error('El navegador bloqueó la ventana. Permite ventanas emergentes e inténtalo de nuevo.');
  page.document.write(html);
  page.document.close();
  page.focus();
  setTimeout(() => page.print(), 300);
}
