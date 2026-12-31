import { Notice } from './ui';

/** En el teléfono nativo todavía no se pueden subir fotos. */
export default function PhotoPicker(_: { disabled?: boolean; onPick: (photos: Blob[]) => void; title?: string; single?: boolean }) {
  return <Notice tone="muted" text="Por ahora las fotos se suben desde la versión web." />;
}
