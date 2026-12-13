import { useEffect } from 'react';
import { Download, Printer, Share2, X } from 'lucide-react';
import { formatCurrency } from '../utils/formatters';

export default function ReportPreviewModal({
  isOpen,
  previewData,
  currency = 'INR',
  onClose,
  onDownload,
  onPrint,
  onShare,
}) {
  useEffect(() => {
    return () => {
      if (previewData?.blobUrl) {
        URL.revokeObjectURL(previewData.blobUrl);
      }
    };
  }, [previewData]);

  if (!isOpen || !previewData) return null;

  const { blobUrl, filename, reportTitle, periodLabel, totals = {} } = previewData;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-sm sm:p-5">
      <div className="flex h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Report Preview — {reportTitle}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {periodLabel} • {filename}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={onPrint} className="btn-secondary px-3 py-1.5 text-xs">
              <Printer className="h-3.5 w-3.5" />
              Print
            </button>
            <button type="button" onClick={onShare} className="btn-secondary px-3 py-1.5 text-xs">
              <Share2 className="h-3.5 w-3.5" />
              Share
            </button>
            <button type="button" onClick={onDownload} className="btn-primary px-3 py-1.5 text-xs">
              <Download className="h-3.5 w-3.5" />
              Download PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
              aria-label="Close preview"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Summary Strip */}
        <div className="grid grid-cols-3 gap-3 border-b border-slate-200 bg-slate-50 px-5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-800/60">
          <div>
            <span className="text-slate-500 dark:text-slate-400">Total Income: </span>
            <strong className="text-emerald-600 dark:text-emerald-400">
              {formatCurrency(totals.totalIncome || 0, currency)}
            </strong>
          </div>
          <div>
            <span className="text-slate-500 dark:text-slate-400">Total Expenses: </span>
            <strong className="text-rose-600 dark:text-rose-400">
              {formatCurrency(totals.totalExpenses || 0, currency)}
            </strong>
          </div>
          <div>
            <span className="text-slate-500 dark:text-slate-400">Net Balance: </span>
            <strong className="text-slate-900 dark:text-white">
              {formatCurrency(totals.netBalance || 0, currency)}
            </strong>
          </div>
        </div>

        {/* Embedded PDF Viewer */}
        <div className="flex-1 bg-slate-100 p-2 dark:bg-slate-950">
          <iframe
            title="Generated PDF Report Preview"
            src={blobUrl}
            className="h-full w-full rounded-lg border border-slate-200 bg-white dark:border-slate-800"
          />
        </div>
      </div>
    </div>
  );
}
