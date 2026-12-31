import { useRef } from 'react';
import { Button } from './ui';

const MAX_SIDE = 1600;

/** Reduce la foto y la vuelve a codificar, lo que además elimina los metadatos (incluida la ubicación). */
async function shrink(file: File): Promise<Blob> {
  const image = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('No se pudo leer la foto.'))), 'image/jpeg', 0.82));
}

export default function PhotoPicker({ disabled, onPick, title = 'Agregar fotos', single }: {
  disabled?: boolean; onPick: (photos: Blob[]) => void; title?: string; single?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input ref={input} type="file" accept="image/*" multiple={!single} hidden onChange={async (e) => {
        const files = Array.from(e.target.files ?? []).slice(0, 10);
        e.target.value = '';
        // Las que el navegador no pueda abrir se omiten.
        const results = await Promise.allSettled(files.map(shrink));
        onPick(results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : [])));
      }} />
      <Button variant="ghost" title={title} disabled={disabled} onPress={() => input.current?.click()} />
    </>
  );
}
