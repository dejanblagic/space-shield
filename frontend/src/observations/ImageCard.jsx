import React from 'react';
import { SECTION_TITLE, SECTION_EXPLANATION, SECTION_EXPLANATION_LABEL } from './styles';

export default function ImageCard({ section, imageUrlWithBust, onLightbox }) {
  return (
    <div className="rounded-md border border-zinc-200 bg-white dark:border-white/[0.06] dark:bg-[#050505] overflow-hidden">
      <div className="px-4 pt-4 pb-3 border-b border-zinc-100 dark:border-white/[0.04]">
        <h3 className={SECTION_TITLE}>{section.title}</h3>
        {section.subtitle && (
          <p className="text-[10px] uppercase tracking-wider text-zinc-400 dark:text-zinc-500 mt-0.5">{section.subtitle}</p>
        )}
      </div>
      <button
        type="button"
        onClick={() => onLightbox({ label: section.title, src: section.src })}
        className="bg-zinc-100 dark:bg-black w-full flex items-center justify-center cursor-zoom-in group focus:outline-none focus-visible:ring-1 focus-visible:ring-cyan-500 dark:focus-visible:ring-accent"
        style={{ aspectRatio: '1/1' }}
        aria-label={`Open ${section.title} full screen`}
      >
        <img
          src={imageUrlWithBust(section.src)}
          alt=""
          className="max-h-full max-w-full object-contain pointer-events-none group-hover:opacity-90 transition-opacity"
          loading="lazy"
        />
      </button>
      <div className="px-4 py-3 border-t border-zinc-100 dark:border-white/[0.04]">
        <p className={SECTION_EXPLANATION}>
          <span className={SECTION_EXPLANATION_LABEL}>What does this mean?</span>{' '}
          {section.explanation}
        </p>
      </div>
    </div>
  );
}