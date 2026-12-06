import { getStrings, type AppLanguage } from './i18n';
import type { ColumnId } from '../types';
export function getDropToastLabel(colId: ColumnId, language: AppLanguage = 'vi'): string {
  return getStrings(language).board.dropToast(colId);
}
