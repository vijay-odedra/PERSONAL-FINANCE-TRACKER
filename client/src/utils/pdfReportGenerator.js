import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { formatCurrency, formatDate } from './formatters';

const PAGE_MARGIN = 36;
const BRAND_NAVY = [15, 44, 89];
const BRAND_BLUE = [29, 111, 235];
const EMERALD = [16, 185, 129];
const ROSE = [225, 29, 72];
const AMBER = [245, 158, 11];
const PURPLE = [124, 58, 237];
const SLATE_900 = [15, 23, 42];
const SLATE_600 = [71, 85, 105];
const SLATE_400 = [148, 163, 184];
const SLATE_100 = [241, 245, 249];

const CHART_PALETTE = [
  '#10b981',
  '#1d6feb',
  '#f59e0b',
  '#ef4444',
  '#7c3aed',
  '#0d9488',
  '#ec4899',
  '#6366f1',
];

const rupeeSpriteCache = new Map();

/**
 * Renders a crisp high-DPI '₹' PNG sprite using canvas (since jsPDF's built-in Helvetica lacks U+20B9).
 */
function getRupeeSprite(rgb = SLATE_900) {
  const key = rgb.join(',');
  if (rupeeSpriteCache.has(key)) return rupeeSpriteCache.get(key);

  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 48;
  canvas.height = 56;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
  ctx.font = '700 42px Inter, Arial, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillText('₹', 24, 30);

  const dataUrl = canvas.toDataURL('image/png');
  rupeeSpriteCache.set(key, dataUrl);
  return dataUrl;
}

/**
 * Formats an amount cleanly for PDF cells: replaces '₹' with placeholder spaces so
 * didDrawCell or drawPdfText can stamp the crisp Rupee sprite without overlapping text.
 */
function toPdfAmountParts(amount, currency = 'INR', prefix = '') {
  const formatted = formatCurrency(amount, currency);
  const full = `${prefix}${formatted}`;
  if (currency !== 'INR' || !full.includes('₹')) {
    return { text: full, hasRupee: false, signPrefix: prefix };
  }
  const withoutRupee = full.replace('₹', '   ');
  return {
    text: withoutRupee,
    hasRupee: true,
    signPrefix: prefix,
  };
}

/**
 * Draws text containing '₹' at (x, y) in jsPDF, stamping the crisp Rupee sprite inline.
 */
function drawPdfCurrencyText(doc, amount, currency, x, y, fontSize = 11, rgb = SLATE_900, prefix = '') {
  doc.setFontSize(fontSize);
  doc.setTextColor(...rgb);

  const formatted = `${prefix}${formatCurrency(amount, currency)}`;
  if (currency !== 'INR' || !formatted.includes('₹')) {
    doc.text(formatted, x, y);
    return;
  }

  const [before, after] = formatted.split('₹');
  let cursorX = x;
  if (before) {
    doc.text(before, cursorX, y);
    cursorX += doc.getTextWidth(before);
  }
  const sprite = getRupeeSprite(rgb);
  const glyphW = fontSize * 0.56;
  const glyphH = fontSize * 0.72;
  if (sprite) {
    doc.addImage(sprite, 'PNG', cursorX, y - glyphH * 0.78, glyphW, glyphH);
    cursorX += glyphW + 1;
  } else {
    doc.text('Rs.', cursorX, y);
    cursorX += doc.getTextWidth('Rs.');
  }
  doc.text(after || '', cursorX, y);
}

/**
 * Generates a high-DPI Category Expense Donut Chart PNG via offscreen canvas.
 */
function renderCategoryChartImage(categoryBreakdown = [], currency = 'INR') {
  if (typeof document === 'undefined' || !categoryBreakdown.length) return null;

  const canvas = document.createElement('canvas');
  canvas.width = 760;
  canvas.height = 300;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Border card
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, canvas.width - 2, canvas.height - 2);

  // Title
  ctx.fillStyle = '#0f172a';
  ctx.font = '700 20px Inter, Arial, sans-serif';
  ctx.fillText('Category Expense Distribution', 24, 34);

  const items = categoryBreakdown.slice(0, 6);
  const total = items.reduce((s, item) => s + (Number(item.amount) || 0), 0) || 1;

  const cx = 148;
  const cy = 172;
  const outerR = 92;
  const innerR = 54;
  let startAngle = -Math.PI / 2;

  items.forEach((item, idx) => {
    const slice = ((Number(item.amount) || 0) / total) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, outerR, startAngle, startAngle + slice);
    ctx.closePath();
    ctx.fillStyle = CHART_PALETTE[idx % CHART_PALETTE.length];
    ctx.fill();
    startAngle += slice;
  });

  // Inner cutout
  ctx.beginPath();
  ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  // Center Total
  ctx.fillStyle = '#64748b';
  ctx.font = '600 13px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('TOTAL', cx, cy - 10);
  ctx.fillStyle = '#0f172a';
  ctx.font = '700 17px Inter, Arial, sans-serif';
  ctx.fillText(formatCurrency(total, currency), cx, cy + 14);

  // Legend on right
  ctx.textAlign = 'left';
  items.forEach((item, idx) => {
    const ly = 72 + idx * 36;
    const lx = 285;
    ctx.fillStyle = CHART_PALETTE[idx % CHART_PALETTE.length];
    ctx.beginPath();
    ctx.arc(lx, ly, 7, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#1e293b';
    ctx.font = '600 15px Inter, Arial, sans-serif';
    ctx.fillText(String(item.category), lx + 18, ly + 5);

    ctx.fillStyle = '#475569';
    ctx.font = '600 15px Inter, Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(
      `${formatCurrency(item.amount, currency)} (${item.percentage ?? 0}%)`,
      canvas.width - 26,
      ly + 5
    );
    ctx.textAlign = 'left';
  });

  return canvas.toDataURL('image/png');
}

/**
 * Generates a high-DPI Monthly Cashflow Bar Chart PNG via offscreen canvas.
 */
function renderCashflowBarChartImage(monthlySeries = [], currency = 'INR') {
  if (typeof document === 'undefined' || !monthlySeries.length) return null;
  const hasData = monthlySeries.some((m) => (m.income || 0) > 0 || (m.expense || 0) > 0);
  if (!hasData) return null;

  const canvas = document.createElement('canvas');
  canvas.width = 760;
  canvas.height = 300;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, canvas.width - 2, canvas.height - 2);

  ctx.fillStyle = '#0f172a';
  ctx.font = '700 20px Inter, Arial, sans-serif';
  ctx.fillText('Income vs Expenses Trend', 24, 34);

  // Legend
  ctx.fillStyle = '#1d6feb';
  ctx.fillRect(500, 22, 14, 14);
  ctx.fillStyle = '#334155';
  ctx.font = '600 14px Inter, Arial, sans-serif';
  ctx.fillText('Income', 522, 34);

  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(600, 22, 14, 14);
  ctx.fillStyle = '#334155';
  ctx.fillText('Expenses', 622, 34);

  const series = monthlySeries.slice(-12);
  const maxVal = Math.max(
    1,
    ...series.map((m) => Math.max(Number(m.income) || 0, Number(m.expense) || 0))
  );

  const chartLeft = 72;
  const chartRight = canvas.width - 28;
  const chartTop = 64;
  const chartBottom = 252;
  const chartH = chartBottom - chartTop;
  const chartW = chartRight - chartLeft;

  // Gridlines
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1;
  ctx.fillStyle = '#64748b';
  ctx.font = '500 12px Inter, Arial, sans-serif';
  ctx.textAlign = 'right';
  for (let i = 0; i <= 4; i += 1) {
    const y = chartBottom - (i / 4) * chartH;
    ctx.beginPath();
    ctx.moveTo(chartLeft, y);
    ctx.lineTo(chartRight, y);
    ctx.stroke();

    const val = (maxVal * i) / 4;
    const label = val >= 1000 ? `${Math.round(val / 1000)}K` : String(Math.round(val));
    ctx.fillText(label, chartLeft - 10, y + 4);
  }

  const groupW = chartW / series.length;
  const barW = Math.min(20, Math.max(8, groupW * 0.28));

  ctx.textAlign = 'center';
  series.forEach((m, idx) => {
    const centerX = chartLeft + groupW * (idx + 0.5);
    const incH = ((Number(m.income) || 0) / maxVal) * chartH;
    const expH = ((Number(m.expense) || 0) / maxVal) * chartH;

    ctx.fillStyle = '#1d6feb';
    ctx.fillRect(centerX - barW - 2, chartBottom - incH, barW, incH);

    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(centerX + 2, chartBottom - expH, barW, expH);

    ctx.fillStyle = '#64748b';
    ctx.font = '600 12px Inter, Arial, sans-serif';
    ctx.fillText(String(m.label || ''), centerX, chartBottom + 22);
  });

  // Suppress unused warning for currency if compact labels are used
  void currency;
  return canvas.toDataURL('image/png');
}

/**
 * Generates meaningful filename like FinPulse_Monthly_Expense_Report_December_2026.pdf
 */
export function buildReportFilename(reportTitle = 'Financial Report', periodLabel = '') {
  const cleanTitle = reportTitle
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  const cleanPeriod = periodLabel
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '');

  const stamp = cleanPeriod || new Date().toISOString().slice(0, 10);
  return `FinPulse_${cleanTitle}_${stamp}.pdf`;
}

/**
 * Builds auto-generated executive financial insights from real data.
 */
function computeInsights({
  transactions = [],
  categoryBreakdown = [],
  budgets = [],
  totals = {},
  currency = 'INR',
}) {
  const insights = [];
  const income = Number(totals.totalIncome || 0);
  const expenses = Number(totals.totalExpenses || 0);
  const savings = Number(totals.netBalance ?? income - expenses);

  if (income > 0) {
    const rate = ((savings / income) * 100).toFixed(1);
    insights.push(
      `Savings Rate: ${rate}% of total income (${formatCurrency(savings, currency)} net ${
        savings >= 0 ? 'surplus' : 'deficit'
      }).`
    );
  } else if (expenses > 0) {
    insights.push(
      `Total Period Outflow: ${formatCurrency(expenses, currency)} across ${transactions.length} recorded entries.`
    );
  }

  if (categoryBreakdown.length > 0) {
    const top = categoryBreakdown[0];
    insights.push(
      `Top Category: ${top.category} accounts for ${top.percentage}% (${formatCurrency(
        top.amount,
        currency
      )}) across ${top.count} transactions.`
    );
  }

  if (budgets.length > 0) {
    const exceeded = budgets.filter((b) => b.isExceeded);
    if (exceeded.length > 0) {
      insights.push(
        `Budget Alert: ${exceeded.length} budget cap(s) exceeded (${exceeded
          .map((b) => b.category)
          .join(', ')}).`
      );
    } else {
      insights.push(`Budget Status: All ${budgets.length} configured budget limits are on track.`);
    }
  } else if (totals.monthlyBudget > 0) {
    const rem = Number(totals.remainingBudget ?? totals.monthlyBudget - expenses);
    insights.push(
      `Monthly Budget Status: ${
        rem >= 0
          ? `${formatCurrency(rem, currency)} remaining of ${formatCurrency(
              totals.monthlyBudget,
              currency
            )}.`
          : `Exceeded budget by ${formatCurrency(Math.abs(rem), currency)}.`
      }`
    );
  }

  if (insights.length === 0) {
    insights.push('No financial activity recorded for the selected reporting criteria.');
  }
  return insights;
}

/**
 * Generates a full multi-page A4 professional PDF financial report and returns { doc, blob, blobUrl, filename }.
 */
export function generateReportPDFData({
  transactions = [],
  categoryBreakdown = [],
  budgets = [],
  monthlySeries = [],
  reportTitle = 'Financial Report',
  periodLabel = '',
  userName = 'FinPulse User',
  userEmail = '',
  currency = 'INR',
  totals = {},
}) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const contentWidth = pageWidth - PAGE_MARGIN * 2;
  const generatedAt = new Date().toLocaleString();

  const totalIncome = Number(totals.totalIncome || 0);
  const totalExpenses = Number(totals.totalExpenses || 0);
  const totalSavings = Number(totals.netBalance ?? totalIncome - totalExpenses);
  const hasBudget = Number(totals.monthlyBudget || 0) > 0;
  const remainingBudget = hasBudget
    ? Number(totals.remainingBudget ?? totals.monthlyBudget - totalExpenses)
    : totalSavings;

  // --- Page 1 Top Branded Banner ---
  doc.setFillColor(...BRAND_NAVY);
  doc.rect(0, 0, pageWidth, 96, 'F');
  doc.setFillColor(...BRAND_BLUE);
  doc.rect(0, 92, pageWidth, 4, 'F');

  // Vector Logo Mark inside white rounded square
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(PAGE_MARGIN, 22, 34, 34, 6, 6, 'F');
  doc.setDrawColor(...BRAND_BLUE);
  doc.setLineWidth(2.4);
  doc.line(PAGE_MARGIN + 7, 46, PAGE_MARGIN + 7, 32);
  doc.line(PAGE_MARGIN + 7, 32, PAGE_MARGIN + 15, 40);
  doc.line(PAGE_MARGIN + 15, 40, PAGE_MARGIN + 21, 34);
  doc.line(PAGE_MARGIN + 21, 34, PAGE_MARGIN + 27, 44);

  // Brand + Title
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text('FINPULSE', PAGE_MARGIN + 44, 36);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(191, 219, 254);
  doc.text('PERSONAL FINANCE MANAGEMENT SUITE', PAGE_MARGIN + 44, 49);

  // Right-side Report Title & Timestamp
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(reportTitle, pageWidth - PAGE_MARGIN, 35, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(226, 232, 240);
  if (periodLabel) {
    doc.text(`Period: ${periodLabel}`, pageWidth - PAGE_MARGIN, 50, { align: 'right' });
  }
  doc.text(`Generated: ${generatedAt}`, pageWidth - PAGE_MARGIN, 65, { align: 'right' });
  doc.text(
    `Account: ${userName}${userEmail ? ` (${userEmail})` : ''}  |  Currency: ${currency}`,
    PAGE_MARGIN,
    78
  );

  let cursorY = 114;

  // --- 4 KPI Summary Cards ---
  const kpiGap = 10;
  const kpiWidth = (contentWidth - kpiGap * 3) / 4;
  const kpiHeight = 56;
  const kpis = [
    { label: 'Total Income', amount: totalIncome, color: BRAND_BLUE },
    { label: 'Total Expenses', amount: totalExpenses, color: AMBER },
    {
      label: 'Total Savings',
      amount: totalSavings,
      color: totalSavings >= 0 ? EMERALD : ROSE,
    },
    {
      label: hasBudget ? 'Remaining Budget' : 'Net Balance',
      amount: remainingBudget,
      color: remainingBudget >= 0 ? PURPLE : ROSE,
    },
  ];

  kpis.forEach((kpi, idx) => {
    const x = PAGE_MARGIN + idx * (kpiWidth + kpiGap);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.8);
    doc.roundedRect(x, cursorY, kpiWidth, kpiHeight, 5, 5, 'FD');

    // Top accent bar
    doc.setFillColor(...kpi.color);
    doc.rect(x, cursorY, kpiWidth, 3, 'F');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...SLATE_600);
    doc.text(kpi.label, x + 10, cursorY + 20);

    doc.setFont('helvetica', 'bold');
    drawPdfCurrencyText(doc, kpi.amount, currency, x + 10, cursorY + 41, 11.5, SLATE_900);
  });

  cursorY += kpiHeight + 16;

  // --- Executive Financial Insights Box ---
  const insights = computeInsights({
    transactions,
    categoryBreakdown,
    budgets,
    totals,
    currency,
  });
  const insightBoxHeight = 24 + insights.length * 14;
  doc.setFillColor(...SLATE_100);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(PAGE_MARGIN, cursorY, contentWidth, insightBoxHeight, 5, 5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...BRAND_NAVY);
  doc.text('Financial Summary & Key Insights', PAGE_MARGIN + 12, cursorY + 16);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...SLATE_600);
  insights.forEach((line, idx) => {
    const safeLine = line.replace(/₹/g, 'INR ');
    doc.text(`• ${safeLine}`, PAGE_MARGIN + 12, cursorY + 31 + idx * 13, {
      maxWidth: contentWidth - 24,
    });
  });

  cursorY += insightBoxHeight + 18;

  // --- Helper for ensuring vertical space before section ---
  const ensureSpace = (neededHeight) => {
    if (cursorY + neededHeight > pageHeight - 54) {
      doc.addPage();
      cursorY = 58;
    }
  };

  // --- Embedded Visual Charts ---
  const catImg = renderCategoryChartImage(categoryBreakdown, currency);
  const barImg = renderCashflowBarChartImage(monthlySeries, currency);

  if (catImg || barImg) {
    const chartHeight = 148;
    if (catImg && barImg) {
      ensureSpace(chartHeight + 24);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(...SLATE_900);
      doc.text('Visual Analytics', PAGE_MARGIN, cursorY);
      cursorY += 10;

      const halfW = (contentWidth - 10) / 2;
      doc.addImage(barImg, 'PNG', PAGE_MARGIN, cursorY, halfW, chartHeight * 0.72);
      doc.addImage(catImg, 'PNG', PAGE_MARGIN + halfW + 10, cursorY, halfW, chartHeight * 0.72);
      cursorY += chartHeight * 0.72 + 18;
    } else {
      const singleImg = catImg || barImg;
      ensureSpace(chartHeight + 24);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(...SLATE_900);
      doc.text('Visual Analytics', PAGE_MARGIN, cursorY);
      cursorY += 10;

      const imgW = contentWidth;
      const imgH = (imgW * 300) / 760;
      doc.addImage(singleImg, 'PNG', PAGE_MARGIN, cursorY, imgW, imgH);
      cursorY += imgH + 18;
    }
  }

  // Helper hook for autoTable to draw crisp ₹ sprite inside cells
  const rupeeCellHook = (data) => {
    if (data.section !== 'body') return;
    const raw = data.cell.raw;
    if (!raw || typeof raw !== 'object' || !raw._hasRupee) return;

    const fs = data.cell.styles.fontSize || 8.5;
    const rgb = raw._rgb || SLATE_900;
    const sprite = getRupeeSprite(rgb);
    if (!sprite) return;

    const lineText = Array.isArray(data.cell.text) ? data.cell.text[0] : String(data.cell.text || '');
    const glyphW = fs * 0.56;
    const glyphH = fs * 0.72;
    const textW = doc.getTextWidth(lineText);

    let textStartX = data.cell.x + data.cell.padding('left');
    if (data.cell.styles.halign === 'right') {
      textStartX = data.cell.x + data.cell.width - data.cell.padding('right') - textW;
    }
    const signWidth = raw._signPrefix ? doc.getTextWidth(raw._signPrefix) : 0;
    const glyphX = textStartX + signWidth;
    const baselineY =
      data.cell.textPos?.y || data.cell.y + data.cell.height / 2 + fs * 0.32;

    doc.addImage(sprite, 'PNG', glyphX, baselineY - glyphH * 0.78, glyphW, glyphH);
  };

  const makeAmountCell = (amount, prefix = '', rgb = SLATE_900) => {
    const parts = toPdfAmountParts(amount, currency, prefix);
    return {
      content: parts.text,
      _hasRupee: parts.hasRupee,
      _signPrefix: parts.signPrefix,
      _rgb: rgb,
      styles: { halign: 'right', textColor: rgb, fontStyle: 'bold' },
    };
  };

  // --- Category Breakdown Table ---
  if (categoryBreakdown.length > 0) {
    ensureSpace(90);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(...SLATE_900);
    doc.text('Category-wise Breakdown', PAGE_MARGIN, cursorY);

    autoTable(doc, {
      startY: cursorY + 8,
      head: [['Category', 'Transactions', 'Share (%)', `Total Amount (${currency})`]],
      body: categoryBreakdown.map((item) => [
        item.category,
        { content: String(item.count || 0), styles: { halign: 'center' } },
        { content: `${item.percentage ?? 0}%`, styles: { halign: 'right' } },
        makeAmountCell(item.amount || 0),
      ]),
      theme: 'striped',
      showHead: 'everyPage',
      headStyles: { fillColor: BRAND_NAVY, textColor: 255, fontSize: 8.5, fontStyle: 'bold' },
      styles: { fontSize: 8.5, cellPadding: 5, textColor: SLATE_900 },
      margin: { left: PAGE_MARGIN, right: PAGE_MARGIN, top: 52, bottom: 44 },
      didDrawCell: rupeeCellHook,
    });

    cursorY = doc.lastAutoTable.finalY + 18;
  }

  // --- Budget Management Table (if budgets exist) ---
  if (budgets.length > 0) {
    ensureSpace(90);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(...SLATE_900);
    doc.text('Budget Utilization Summary', PAGE_MARGIN, cursorY);

    autoTable(doc, {
      startY: cursorY + 8,
      head: [['Scope / Category', `Limit (${currency})`, `Spent (${currency})`, `Remaining (${currency})`, 'Used %', 'Status']],
      body: budgets.map((b) => {
        const pct = Math.round(b.percentageUsed || 0);
        const status = b.isExceeded ? 'Exceeded' : pct >= 80 ? 'Warning (80%+)' : 'Healthy';
        const statusColor = b.isExceeded ? ROSE : pct >= 80 ? AMBER : EMERALD;
        return [
          b.category,
          makeAmountCell(b.amount || 0),
          makeAmountCell(b.spent || 0),
          makeAmountCell(b.remaining || 0, '', b.remaining < 0 ? ROSE : EMERALD),
          { content: `${pct}%`, styles: { halign: 'right' } },
          { content: status, styles: { textColor: statusColor, fontStyle: 'bold' } },
        ];
      }),
      theme: 'striped',
      showHead: 'everyPage',
      headStyles: { fillColor: BRAND_BLUE, textColor: 255, fontSize: 8.5, fontStyle: 'bold' },
      styles: { fontSize: 8.5, cellPadding: 5, textColor: SLATE_900 },
      margin: { left: PAGE_MARGIN, right: PAGE_MARGIN, top: 52, bottom: 44 },
      didDrawCell: rupeeCellHook,
    });

    cursorY = doc.lastAutoTable.finalY + 18;
  }

  // --- Transactions Table ---
  ensureSpace(90);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...SLATE_900);
  doc.text(`Transaction Details (${transactions.length} records)`, PAGE_MARGIN, cursorY);

  autoTable(doc, {
    startY: cursorY + 8,
    head: [['Date', 'Title', 'Type', 'Category', 'Method', `Amount (${currency})`]],
    body:
      transactions.length > 0
        ? transactions.map((tx) => {
            const isIncome = tx.type === 'income';
            const color = isIncome ? EMERALD : ROSE;
            return [
              formatDate(tx.date),
              tx.title,
              {
                content: isIncome ? 'Income' : 'Expense',
                styles: { textColor: color, fontStyle: 'bold' },
              },
              tx.category,
              tx.paymentMethod,
              makeAmountCell(tx.amount, isIncome ? '+' : '-', color),
            ];
          })
        : [['—', 'No transactions recorded for this period', '—', '—', '—', '—']],
    theme: 'striped',
    showHead: 'everyPage',
    headStyles: { fillColor: BRAND_BLUE, textColor: 255, fontSize: 8.5, fontStyle: 'bold' },
    styles: { fontSize: 8, cellPadding: 4.5, textColor: SLATE_900, overflow: 'linebreak' },
    columnStyles: {
      0: { cellWidth: 66 },
      1: { cellWidth: 'auto' },
      2: { cellWidth: 50 },
      3: { cellWidth: 74 },
      4: { cellWidth: 70 },
      5: { cellWidth: 82 },
    },
    margin: { left: PAGE_MARGIN, right: PAGE_MARGIN, top: 52, bottom: 44 },
    didDrawCell: rupeeCellHook,
  });

  // --- Repeating Header (Pages 2+) & Footer + Page Numbers (All Pages) ---
  const totalPages = doc.getNumberOfPages();
  for (let pageNum = 1; pageNum <= totalPages; pageNum += 1) {
    doc.setPage(pageNum);

    if (pageNum > 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(0, 0, pageWidth, 38, 'F');
      doc.setDrawColor(226, 232, 240);
      doc.line(PAGE_MARGIN, 38, pageWidth - PAGE_MARGIN, 38);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(...BRAND_NAVY);
      doc.text('FINPULSE', PAGE_MARGIN, 24);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(...SLATE_600);
      doc.text(
        `${reportTitle}${periodLabel ? ` — ${periodLabel}` : ''}`,
        pageWidth - PAGE_MARGIN,
        24,
        { align: 'right' }
      );
    }

    // Footer on every page
    doc.setDrawColor(226, 232, 240);
    doc.line(PAGE_MARGIN, pageHeight - 32, pageWidth - PAGE_MARGIN, pageHeight - 32);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...SLATE_400);
    doc.text(
      `FinPulse Personal Finance Report  •  Generated ${generatedAt}`,
      PAGE_MARGIN,
      pageHeight - 18
    );
    doc.text(
      `Page ${pageNum} of ${totalPages}`,
      pageWidth - PAGE_MARGIN,
      pageHeight - 18,
      { align: 'right' }
    );
  }

  const filename = buildReportFilename(reportTitle, periodLabel);
  const blob = doc.output('blob');
  const blobUrl = URL.createObjectURL(blob);

  return { doc, blob, blobUrl, filename };
}

export function downloadReportPDF(options) {
  const { doc, blobUrl, filename } = generateReportPDFData(options);
  doc.save(filename);
  URL.revokeObjectURL(blobUrl);
  return { filename };
}

export function printReportPDF(options) {
  const { blobUrl, filename } = generateReportPDFData(options);
  const printWin = window.open(blobUrl, '_blank', 'noopener,noreferrer');
  if (printWin) {
    printWin.addEventListener('load', () => {
      try {
        printWin.focus();
        printWin.print();
      } catch {
        // Browser PDF viewer handles print dialog natively
      }
    });
    return { filename, opened: true };
  }

  // Fallback hidden iframe print when popups are blocked
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.src = blobUrl;
  iframe.onload = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } catch {
      // ignore
    }
    setTimeout(() => {
      document.body.removeChild(iframe);
      URL.revokeObjectURL(blobUrl);
    }, 60_000);
  };
  document.body.appendChild(iframe);
  return { filename, opened: true };
}

export async function shareReportPDF(options) {
  const { doc, blob, blobUrl, filename } = generateReportPDFData(options);
  const totals = options.totals || {};
  const summaryText = `${options.reportTitle || 'Financial Report'} (${
    options.periodLabel || 'Current'
  })\nIncome: ${formatCurrency(totals.totalIncome || 0, options.currency)}\nExpenses: ${formatCurrency(
    totals.totalExpenses || 0,
    options.currency
  )}\nNet Balance: ${formatCurrency(totals.netBalance || 0, options.currency)}`;

  try {
    const file = new File([blob], filename, { type: 'application/pdf' });
    if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({
        title: options.reportTitle || 'FinPulse Financial Report',
        text: summaryText,
        files: [file],
      });
      URL.revokeObjectURL(blobUrl);
      return { method: 'web_share', filename };
    }
  } catch (err) {
    if (err?.name === 'AbortError') {
      URL.revokeObjectURL(blobUrl);
      return { method: 'cancelled', filename };
    }
  }

  // Fallback: download the PDF file + copy summary to clipboard
  doc.save(filename);
  URL.revokeObjectURL(blobUrl);
  try {
    await navigator.clipboard?.writeText(summaryText);
    return { method: 'download_and_copy', filename };
  } catch {
    return { method: 'download_only', filename };
  }
}
