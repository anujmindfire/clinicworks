import { hba1cClassificationDisclaimer } from '@clinicworks/shared';
import type { HbA1cClassification } from '../types';

interface ClassificationBadgeProps {
  classification: HbA1cClassification | null;
}

const classificationStyles: Record<HbA1cClassification, string> = {
  Diabetes: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  Prediabetes: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  Normal: 'bg-teal-50 text-teal-700 ring-teal-600/20',
};

export const ClassificationBadge = ({ classification }: ClassificationBadgeProps) => {
  if (!classification) {
    return <span className="text-xs text-slate-400">Unclassified</span>;
  }

  return (
    <span
      title={hba1cClassificationDisclaimer}
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${classificationStyles[classification]}`}
    >
      {classification}
    </span>
  );
};
