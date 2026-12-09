import { AlertTriangle, CheckCircle2, Circle, Loader2, XCircle } from 'lucide-react';
import { FinalPlanStatus } from '../shared/types.ts';

export type BadgeStatus =
  | FinalPlanStatus
  | 'approved'
  | 'needs_revision'
  | 'rejected'
  | 'valid'
  | 'invalid'
  | 'running'
  | 'completed'
  | 'idle';

interface StatusBadgeProps {
  status: BadgeStatus;
  label?: string;
}

export function StatusBadge({ status, label }: StatusBadgeProps) {
  switch (status) {
    case 'approved':
    case 'valid':
    case 'completed':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-md border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
          <CheckCircle2 className="w-3 h-3 shrink-0" strokeWidth={2} aria-hidden="true" />
          <span>{label ?? (status === 'valid' ? 'Validated' : status === 'completed' ? 'Done' : 'Approved')}</span>
        </span>
      );

    case 'needs_attention':
    case 'needs_revision':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-md border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 whitespace-nowrap">
          <AlertTriangle className="w-3 h-3 shrink-0" strokeWidth={2} aria-hidden="true" />
          <span>{label ?? (status === 'needs_revision' ? 'Needs Revision' : 'Needs Attention')}</span>
        </span>
      );

    case 'unresolved':
    case 'rejected':
    case 'invalid':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-md border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 whitespace-nowrap">
          <XCircle className="w-3 h-3 shrink-0" strokeWidth={2} aria-hidden="true" />
          <span>{label ?? (status === 'rejected' ? 'Rejected' : status === 'invalid' ? 'Invalid' : 'Unresolved')}</span>
        </span>
      );

    case 'running':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-md border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 whitespace-nowrap">
          <Loader2 className="w-3 h-3 shrink-0 animate-spin" strokeWidth={2} aria-hidden="true" />
          <span>{label ?? 'Running'}</span>
        </span>
      );

    default:
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-md border border-[#E5E7EB] dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 whitespace-nowrap">
          <Circle className="w-2.5 h-2.5 shrink-0" strokeWidth={2} aria-hidden="true" />
          <span>{label ?? 'Pending'}</span>
        </span>
      );
  }
}
