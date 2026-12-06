import Icon from './Icon';
import { SECTION_EXPLANATION, SECTION_EXPLANATION_LABEL } from './styles';

export default function InfoCaption({ children }) {
  return (
    <div className="mt-3 flex gap-1.5">
      <span className="mt-0.5 shrink-0 text-zinc-400 dark:text-zinc-600">
        <Icon name="info" className="h-3.5 w-3.5" />
      </span>
      <p className={SECTION_EXPLANATION}>
        <span className={SECTION_EXPLANATION_LABEL}>What does this mean?</span>{' '}
        {children}
      </p>
    </div>
  );
}