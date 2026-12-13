import { formatCurrency, formatDate } from './formatters';
import {
  buildReportFilename,
  downloadReportPDF,
  generateReportPDFData,
  printReportPDF,
  shareReportPDF,
} from './pdfReportGenerator';

const escapeCsv = (value) => {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

/**
 * Generates and downloads a structured CSV report with transactions and summary totals.
 */
export const exportTransactionsToCSV = ({
  transactions = [],
  reportTitle = 'Financial Report',
  periodLabel = '',
  currency = 'INR',
  totals = {},
}) => {
  const lines = [];
  lines.push([escapeCsv(reportTitle), escapeCsv(periodLabel)].join(','));
  lines.push([escapeCsv('Generated On'), escapeCsv(new Date().toLocaleString())].join(','));
  lines.push('');

  const headers = [
    'Date',
    'Title',
    'Type',
    'Category',
    'Payment Method',
    `Amount (${currency})`,
    'Description',
    'Notes',
  ];
  lines.push(headers.map(escapeCsv).join(','));

  transactions.forEach((tx) => {
    lines.push(
      [
        formatDate(tx.date),
        tx.title,
        (tx.type || '').toUpperCase(),
        tx.category,
        tx.paymentMethod,
        Number(tx.amount).toFixed(2),
        tx.description || '',
        tx.notes || '',
      ]
        .map(escapeCsv)
        .join(',')
    );
  });

  lines.push('');
  lines.push(
    ['Total Income', '', '', '', '', Number(totals.totalIncome || 0).toFixed(2)]
      .map(escapeCsv)
      .join(',')
  );
  lines.push(
    ['Total Expenses', '', '', '', '', Number(totals.totalExpenses || 0).toFixed(2)]
      .map(escapeCsv)
      .join(',')
  );
  lines.push(
    ['Net Savings / Balance', '', '', '', '', Number(totals.netBalance || 0).toFixed(2)]
      .map(escapeCsv)
      .join(',')
  );

  // Add UTF-8 BOM so Excel opens INR/currency symbols cleanly
  const blob = new Blob([`\uFEFF${lines.join('\n')}`], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  const baseName = buildReportFilename(reportTitle, periodLabel).replace(/\.pdf$/i, '.csv');
  anchor.href = url;
  anchor.download = baseName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
  return { filename: baseName };
};

export const exportReportToPDF = (options) => downloadReportPDF(options);

export {
  buildReportFilename,
  downloadReportPDF,
  formatCurrency,
  generateReportPDFData,
  printReportPDF,
  shareReportPDF,
};
