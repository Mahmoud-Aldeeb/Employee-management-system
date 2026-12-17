import type { Locale } from '../locale';
import { ar } from './ar';
import { en, type MessageKey } from './en';

export type { MessageKey };

export const MESSAGES: Record<Locale, Record<MessageKey, string>> = { en, ar };
