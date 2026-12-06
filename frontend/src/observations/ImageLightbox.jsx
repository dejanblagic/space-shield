import React from 'react';

export default function ImageLightbox({ lightbox, imageUrlWithBust, onClose }) {
  if (!lightbox) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lightbox-title"
      onClick={onClose}
    >
      <div
        className="relative flex flex-col bg-white dark:bg-black rounded-md overflow-hidden border border-zinc-200 dark:border-white/[0.08]"
        style={{ width: '95vw', height: '95vh' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-zinc-200 dark:border-white/[0.06] shrink-0">
          <h3
            id="lightbox-title"
            className="text-xs font-medium uppercase tracking-wider text-zinc-700 dark:text-zinc-300 truncate pr-2"
          >
            {lightbox.label}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded p-2 text-zinc-400 hover:text-zinc-900 dark:text-zinc-500 dark:hover:text-white transition-colors focus:outline-none"
            aria-label="Close"
          >
            <span className="text-xl leading-none" aria-hidden>&times;</span>
          </button>
        </div>
        <div className="flex-1 min-h-0 flex items-center justify-center p-4 bg-zinc-50 dark:bg-black">
          <img
            src={imageUrlWithBust(lightbox.src)}
            alt={lightbox.label}
            className="max-w-full max-h-full object-contain"
          />
        </div>
        <p className="text-[10px] text-zinc-400 dark:text-zinc-600 px-4 py-2 border-t border-zinc-200 dark:border-white/[0.06] shrink-0 uppercase tracking-wider">
          Esc to close
        </p>
      </div>
    </div>
  );
}