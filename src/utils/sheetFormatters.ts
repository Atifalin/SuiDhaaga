import { SheetCreditCard, SheetCycle, SheetAnalyticsSummary } from '../types/sheet';

/**
 * Converts column index (1 = B, 2 = C, ...) to Excel Column Letter
 */
export function getColumnLetter(colIndex: number): string {
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  if (colIndex < letters.length) {
    return letters[colIndex];
  }
  const first = Math.floor(colIndex / 26) - 1;
  const second = colIndex % 26;
  return `${letters[first]}${letters[second]}`;
}

/**
 * Formats a date string or object to "18-Aug-26"
 */
export function formatSheetDate(d: Date): string {
  const day = String(d.getDate()).padStart(2, '0');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const month = months[d.getMonth()];
  const year = String(d.getFullYear()).slice(-2);
  return `${day}-${month}-${year}`;
}

/**
 * Generates an array of date strings between startDate and endDate (e.g. "2026-08-18" to "2026-09-10")
 */
export function generateCycleDates(startIso: string, endIso: string): string[] {
  const dates: string[] = [];
  const curr = new Date(startIso);
  const end = new Date(endIso);

  while (curr <= end) {
    dates.push(formatSheetDate(curr));
    curr.setDate(curr.getDate() + 1);
  }
  return dates;
}

/**
 * Formats a number into Indian Rupee format e.g. ₹1,23,456.00 or ₹0.00
 */
export function formatRupee(amount: number | undefined | null, showDecimals = true, currencySymbol = '₹'): string {
  if (amount === undefined || amount === null || isNaN(amount)) {
    return showDecimals ? `${currencySymbol}0.00` : `${currencySymbol}0`;
  }
  
  const isNegative = amount < 0;
  const absAmount = Math.abs(amount);
  
  const parts = absAmount.toFixed(showDecimals ? 2 : 0).split('.');
  let integerPart = parts[0];
  const decimalPart = parts[1] ? `.${parts[1]}` : '';
  
  // Indian numbering format
  if (integerPart.length > 3) {
    const lastThree = integerPart.substring(integerPart.length - 3);
    const otherNumbers = integerPart.substring(0, integerPart.length - 3);
    integerPart = otherNumbers.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + lastThree;
  }
  
  return `${isNegative ? '-' : ''}${currencySymbol}${integerPart}${decimalPart}`;
}

/**
 * Formatted cell number or blank if 0
 */
export function formatCellDisplay(amount: number | undefined | null, currencySymbol = '₹'): string {
  if (!amount || amount === 0) return '';
  return formatRupee(amount, true, currencySymbol);
}

/**
 * Compute analytics for the active cycle
 */
export function computeSheetAnalytics(cycle: SheetCycle | null | undefined, cards: SheetCreditCard[] = []): SheetAnalyticsSummary {
  let grandTotal = 0;
  
  const bankMap: Record<string, { total: number; count: number }> = {};
  const holderMap: Record<string, { total: number; count: number }> = {};
  const cardMap: Record<string, { total: number; count: number }> = {};
  const variantMap: Record<string, { bank: string; total: number }> = {};
  const dailyMap: Record<string, number> = {};

  (cards || []).forEach((c) => {
    if (!c) return;
    const b = c.bank || 'Other';
    const h = c.holder || 'User';
    const v = c.variant || 'Card';
    bankMap[b] = bankMap[b] || { total: 0, count: 0 };
    holderMap[h] = holderMap[h] || { total: 0, count: 0 };
    cardMap[c.id] = { total: 0, count: 0 };
    variantMap[v] = variantMap[v] || { bank: b, total: 0 };
  });

  const dates = (cycle && Array.isArray(cycle.dates)) ? cycle.dates : [];
  const data = (cycle && cycle.data && typeof cycle.data === 'object') ? cycle.data : {};

  dates.forEach((date) => {
    dailyMap[date] = 0;
    const rowData = data[date] || {};
    
    (cards || []).forEach((card) => {
      if (!card) return;
      const cell = rowData[card.id];
      const amount = cell?.amount || 0;
      if (amount > 0) {
        grandTotal += amount;
        const b = card.bank || 'Other';
        const h = card.holder || 'User';
        const v = card.variant || 'Card';

        bankMap[b] = bankMap[b] || { total: 0, count: 0 };
        bankMap[b].total += amount;
        bankMap[b].count += 1;
        
        holderMap[h] = holderMap[h] || { total: 0, count: 0 };
        holderMap[h].total += amount;
        holderMap[h].count += 1;
        
        cardMap[card.id] = cardMap[card.id] || { total: 0, count: 0 };
        cardMap[card.id].total += amount;
        cardMap[card.id].count += 1;
        
        variantMap[v] = variantMap[v] || { bank: b, total: 0 };
        variantMap[v].total += amount;
        
        dailyMap[date] += amount;
      }
    });
  });

  const bankBreakdown = Object.entries(bankMap).map(([bank, data]) => ({
    bank,
    total: data.total,
    count: data.count,
    percentage: grandTotal > 0 ? (data.total / grandTotal) * 100 : 0,
  })).sort((a, b) => b.total - a.total);

  const holderBreakdown = Object.entries(holderMap).map(([holder, data]) => ({
    holder,
    total: data.total,
    count: data.count,
    percentage: grandTotal > 0 ? (data.total / grandTotal) * 100 : 0,
  })).sort((a, b) => b.total - a.total);

  const cardBreakdown = cards.map((card) => {
    const data = cardMap[card.id] || { total: 0, count: 0 };
    return {
      card,
      total: data.total,
      count: data.count,
      percentage: grandTotal > 0 ? (data.total / grandTotal) * 100 : 0,
    };
  }).sort((a, b) => b.total - a.total);

  const variantBreakdown = Object.entries(variantMap).map(([variant, data]) => ({
    variant,
    bank: data.bank,
    total: data.total,
    percentage: grandTotal > 0 ? (data.total / grandTotal) * 100 : 0,
  })).sort((a, b) => b.total - a.total);

  const dailySpending = Object.entries(dailyMap).map(([date, total]) => ({
    date,
    total,
  }));

  const topDayEntry = Object.entries(dailyMap).sort((a, b) => b[1] - a[1])[0];
  const topDay = topDayEntry && topDayEntry[1] > 0 ? { date: topDayEntry[0], total: topDayEntry[1] } : null;

  const topSpender = holderBreakdown.length > 0 && holderBreakdown[0].total > 0 ? {
    holder: holderBreakdown[0].holder,
    total: holderBreakdown[0].total,
  } : null;

  return {
    grandTotal,
    bankBreakdown,
    holderBreakdown,
    cardBreakdown,
    variantBreakdown,
    dailySpending,
    topDay,
    topSpender,
  };
}
