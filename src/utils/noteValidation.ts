export const MAX_TITLE_LENGTH = 500;
const MAX_NOTE_CONTENT_LENGTH = 10000;

export function validateNote(
  title: string,
  content: string,
  translate: (key: string, ...args: number[]) => string
): string | null {
  if (!title.trim()) return translate('validation.titleEmpty');
  if (title.length > MAX_TITLE_LENGTH)
    return translate('validation.titleTooLong', MAX_TITLE_LENGTH);
  if (content.length > MAX_NOTE_CONTENT_LENGTH) {
    return translate('validation.noteTooLong', MAX_NOTE_CONTENT_LENGTH);
  }
  return null;
}
