import React, { useState } from 'react';
import { SECTION_TITLE, SECTION_EXPLANATION, SECTION_EXPLANATION_LABEL } from './styles';

export default function ImageSection({ section, imageUrlWithBust, onLightbox }) {
  const [activeIdx, setActiveIdx] = useState(section.defaultTab ?? 0);
  const active = section.items[activeIdx];

  return (
    <div className="rounded-md border border-zinc-200 bg-white dark:border-white/[0.06] dark:bg-[#050505] overflow-hidden">
      <div className="px-4 pt-4 pb-3 border-b border-zinc-100 dark:border-white/[0.04]">
        <h3 className={`${SECTION_TITLE} mb-2`}>{section.title}</h3>
        <div className="flex flex-wrap gap-1">
          {section.items.map((item, idx) => (
            <button
              key={item.label}
              type="button"
              onClick={() => setActiveIdx(idx)}
              className={`px-2 py-0.5 rounded text-[10px] font-medium uppercase tracking-wider transition-colors ${
                idx === activeIdx
                  ? 'bg-cyan-600 text-white dark:bg-accent'
                  : 'text-zinc-500 border border-zinc-200 hover:text-zinc-900 hover:border-zinc-400 dark:border-white/[0.06] dark:text-zinc-400 dark:hover:text-white dark:hover:border-white/[0.15]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <button
        type="button"
        onClick={() => onLightbox({ label: `${section.title} — ${active.label}`, src: active.src })}
        className="bg-zinc-100 dark:bg-black w-full flex items-center justify-center cursor-zoom-in group focus:outline-none focus-visible:ring-1 focus-visible:ring-cyan-500 dark:focus-visible:ring-accent"
        style={{ aspectRatio: '16/9' }}
        aria-label={`Open ${active.label} full screen`}
      >
        <img
          key={active.src}
          src={imageUrlWithBust(active.src)}
          alt=""
          className="max-h-full max-w-full object-contain pointer-events-none group-hover:opacity-90 transition-opacity"
          loading="lazy"
        />
      </button>

      {active.explanation && (
        <div className="px-4 py-3 border-t border-zinc-100 dark:border-white/[0.04]">
          <p className={SECTION_EXPLANATION}>
            <span className={SECTION_EXPLANATION_LABEL}>What does this mean?</span>{' '}
            {active.explanation}
          </p>
        </div>
      )}
    </div>
  );
}