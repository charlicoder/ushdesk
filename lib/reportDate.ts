const KUWAIT_TZ = 'Asia/Kuwait';

/**
 * Formats any ISO date/datetime string or Date into MM/DD/YYYY (Kuwait wall-clock).
 */
export function formatReportDate(
  raw: string | Date | null | undefined,
  fallback = '—',
): string {
  if (raw === null || raw === undefined) return fallback;
  if (raw instanceof Date) {
    if (isNaN(raw.getTime())) return fallback;
    const iso = raw.toLocaleDateString('en-CA', { timeZone: KUWAIT_TZ });
    const [y, m, d] = iso.split('-');
    return `${m}/${d}/${y}`;
  }
  const s = String(raw).trim();
  if (!s) return fallback;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const [y, m, d] = s.split('-');
    return `${m}/${d}/${y}`;
  }
  const dObj = new Date(s.includes('T') ? s : s.replace(' ', 'T'));
  if (isNaN(dObj.getTime())) {
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
      const [y, m, d] = s.slice(0, 10).split('-');
      return `${m}/${d}/${y}`;
    }
    return s;
  }
  const iso = dObj.toLocaleDateString('en-CA', { timeZone: KUWAIT_TZ });
  const [y, m, d] = iso.split('-');
  return `${m}/${d}/${y}`;
}
