import { useState, type DragEvent, type ReactNode } from 'react';

interface FileDropZoneProps {
  onFiles: (files: File[]) => void;
  hint: string;
  disabled?: boolean;
  className?: string;
  children?: ReactNode;
}

/** Shared drag-and-drop container used across all file upload panels. */
export function FileDropZone({
  onFiles,
  hint,
  disabled = false,
  className = '',
  children,
}: FileDropZoneProps) {
  const [dragging, setDragging] = useState(false);

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    if (disabled) return;
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    if (!dragging) setDragging(true);
  }

  function handleDragLeave(event: DragEvent<HTMLDivElement>) {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    setDragging(false);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    setDragging(false);
    if (disabled) return;
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    const dropped = Array.from(event.dataTransfer.files ?? []);
    if (dropped.length > 0) {
      onFiles(dropped);
    }
  }

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`rounded-md border border-dashed transition-colors ${
        dragging
          ? 'border-sky-500 bg-sky-500/10'
          : 'border-slate-300 bg-slate-50/50 dark:border-slate-700 dark:bg-slate-950/30'
      } ${className}`}
    >
      {children}
      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{hint}</p>
    </div>
  );
}
