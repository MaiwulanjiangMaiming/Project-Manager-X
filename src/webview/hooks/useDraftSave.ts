import { useState } from 'react';
import { useT } from './useT';

/** A form may discard its draft only after the extension confirms the write. */
export function useDraftSave() {
  const t = useT();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const clearError = () => setError('');

  const save = async (write: () => Promise<void>, validationError?: string | null) => {
    if (saving) return false;
    if (validationError) {
      setError(validationError);
      return false;
    }
    clearError();
    setSaving(true);
    try {
      await write();
      return true;
    } catch (reason) {
      setError(t('webview.saveError', reason instanceof Error ? reason.message : String(reason)));
      return false;
    } finally {
      setSaving(false);
    }
  };

  return { save, error, saving, clearError };
}
