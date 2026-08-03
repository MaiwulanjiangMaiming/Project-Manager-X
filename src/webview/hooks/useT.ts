/**
 * Webview i18n hook — provides a `t()` function that looks up translations
 * from the i18n map passed by the extension host via the store.
 *
 * Usage:
 *   const t = useT();
 *   <button>{t('webview.delete')}</button>
 *   <span>{t('webview.pendingTasks', count)}</span>
 */
import { useProjectStore } from '../store/useProjectStore';

export function useT() {
  const i18n = useProjectStore((s) => s.i18n);

  return function t(key: string, ...args: (string | number)[]): string {
    let template = i18n[key] ?? key;
    for (let i = 0; i < args.length; i++) {
      template = template.replace(`{${i}}`, String(args[i]));
    }
    return template;
  };
}
