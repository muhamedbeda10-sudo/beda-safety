/**
 * The app now ships in English. This module re-exports the English strings so
 * existing `../i18n/ar` imports keep working; to bring Arabic back, restore an
 * Arabic `t` here (git history has the full translation).
 */
export { t, dbErrorMessage } from './en'
