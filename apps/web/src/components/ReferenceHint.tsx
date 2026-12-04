import type { ReactNode } from 'react';
import { RotateCcw } from 'lucide-react';

/** Aviso junto a un campo cuyo valor difiere de la referencia, con opción de volver a ella. */
export function ReferenceHint({ label, onRestore }: { label: ReactNode; onRestore?: () => void }) {
  return (
    <span className="flex items-center gap-1.5">
      <span>referencia actual: {label}</span>
      {onRestore && (
        <button
          type="button"
          // Está dentro de un <label>: se frena para que el click no vaya al campo.
          onClick={(e) => {
            e.preventDefault();
            onRestore();
          }}
          aria-label="Restaurar valor de referencia"
          title="Restaurar valor de referencia"
          className="rounded p-0.5 text-brand-700 hover:bg-raised"
        >
          <RotateCcw className="size-3.5" />
        </button>
      )}
    </span>
  );
}
