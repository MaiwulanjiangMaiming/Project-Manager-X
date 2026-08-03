/**
 * Format a timestamp into a human-readable relative time string.
 *
 * Accepts an optional translator `t` so the webview can pass its i18n
 * function and get localized output. When `t` is omitted (e.g. when called
 * from non-React contexts), English fallback strings are used.
 */
type Translator = (key: string, ...args: (string | number)[]) => string;

export function formatLastOpened(timestamp?: number, t?: Translator): string | undefined {
  if (!timestamp) return undefined;
  const now = Date.now();
  const diff = now - timestamp;
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);
  if (minutes < 1) return t ? t('webview.time.justNow') : 'Just now';
  if (minutes < 60) return t ? t('webview.time.minutesAgo', minutes) : `${minutes}m ago`;
  if (hours < 24) return t ? t('webview.time.hoursAgo', hours) : `${hours}h ago`;
  if (days === 1) return t ? t('webview.time.yesterday') : 'Yesterday';
  if (days < 7) return t ? t('webview.time.daysAgoFull', days) : `${days} days ago`;
  if (days < 30) {
    const weeks = Math.floor(days / 7);
    return t ? t('webview.time.weeksAgo', weeks) : `${weeks} weeks ago`;
  }
  const months = Math.floor(days / 30);
  return t ? t('webview.time.monthsAgoFull', months) : `${months} months ago`;
}
