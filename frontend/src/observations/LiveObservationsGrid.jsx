import React from 'react';
import SectionLeadIn from './SectionLeadIn';
import { OBS_CARD_SHELL } from './styles';

export default function LiveObservationsGrid({ sections, imageUrlWithBust, onLightbox }) {
  return (
    <div>
      {sections.map((section) => (
        <div key={section.id} className="mb-10 last:mb-0">
          <SectionLeadIn title={section.title} blurb={section.blurb} />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {section.items.map((item) => (
              <div
                key={`${section.id}-${item.label}`}
                className={OBS_CARD_SHELL}
              >
                <div className="px-3 py-2 text-[10px] font-medium uppercase tracking-wider text-zinc-400 border-b border-zinc-100 dark:text-zinc-400 dark:border-white/[0.05]">
                  {item.label}
                </div>
                <button
                  type="button"
                  onClick={() => onLightbox({ label: item.label, src: item.src })}
                  className="aspect-video w-full flex items-center justify-center bg-black cursor-zoom-in group focus:outline-none focus-visible:ring-1 focus-visible:ring-cyan-500 dark:focus-visible:ring-accent"
                  aria-label={`Open ${item.label} full screen`}
                >
                  <img
                    src={imageUrlWithBust(item.src)}
                    alt=""
                    className="max-h-full max-w-full object-contain pointer-events-none group-hover:opacity-90 transition-opacity"
                    loading="lazy"
                  />
                </button>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}