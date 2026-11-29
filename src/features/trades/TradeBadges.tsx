import { RESULTS, type Grade, type Result } from '../../domain/trade';
import { cn } from '../../ui/cn';
import { GRADE_CLASS, RESULT_TONE, TONE_TEXT } from './tradeStyle';

export function GradeBadge({ grade, className }: { grade: Grade | null; className?: string }) {
  if (!grade) return <span className="text-muted">—</span>;
  return (
    <span
      className={cn(
        'inline-flex h-6 min-w-8 items-center justify-center rounded-md px-1.5 text-xs font-semibold',
        GRADE_CLASS[grade],
        className,
      )}
      title={`Setup rating ${grade}`}
    >
      {grade}
    </span>
  );
}

export function ResultLabel({ result }: { result: Result | null }) {
  if (!result) return <span className="text-xs text-muted">Open</span>;
  return (
    <span className={cn('text-xs font-medium', TONE_TEXT[RESULT_TONE[result]])}>
      {RESULTS[result]}
    </span>
  );
}
