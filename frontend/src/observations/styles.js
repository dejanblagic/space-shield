export const SECTION_TITLE = 'mb-1 text-sm font-bold uppercase tracking-wider text-zinc-900 dark:text-white';
export const SECTION_EXPLANATION = 'text-xs text-zinc-500 dark:text-zinc-500';
export const SECTION_EXPLANATION_LABEL = 'font-medium text-zinc-700 dark:text-zinc-300';

export function sortByTimeMs(rows) {
  return [...rows].sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime(),
  );
}