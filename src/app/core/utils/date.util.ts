/**
 * Local-timezone date helpers so late-night shifts (12:00 AM - 5:29 AM IST)
 * are never shifted to yesterday by UTC toISOString().
 */
export function getLocalDateString(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getLocalMonthString(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function toLocalDateString(isoOrDate?: string | Date): string {
  if (!isoOrDate) return '';
  if (typeof isoOrDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(isoOrDate.trim())) {
    return isoOrDate.trim();
  }
  const parsed = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (isNaN(parsed.getTime())) return '';
  return getLocalDateString(parsed);
}
