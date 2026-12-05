export const ROLL_NUMBER_REGEX = /\b\d{4}[A-Z]{2,5}\d{3,4}\b/i;

export function extractRollNumber(scannedText) {
  if (typeof scannedText !== 'string') return null;
  const trimmed = scannedText.trim();
  if (!trimmed) return null;

  let candidate = trimmed;
  try {
    candidate = decodeURIComponent(trimmed);
  } catch {
    // keep raw string
  }

  const match = candidate.match(ROLL_NUMBER_REGEX);
  return match ? match[0].toUpperCase() : null;
}

export function getLocalDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function shiftDateString(dateStr, deltaDays) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + deltaDays);
  return getLocalDateString(dt);
}

export function formatCheckInTime(isoTimestamp) {
  if (!isoTimestamp) return '—';
  const parsed = new Date(isoTimestamp);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
}
