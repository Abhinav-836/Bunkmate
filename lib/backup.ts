import { Share } from 'react-native';
import { exportJson } from './storage';
import type { AppData } from './types';

/**
 * Open the phone's share sheet with the full backup text, so it can be saved
 * to Drive, sent to yourself on WhatsApp or Telegram, or emailed.
 * Returns true when the person picked somewhere to send it (Android always
 * reports that), false when they closed the sheet.
 * Throws if the share sheet can't open (callers then show the text to copy).
 */
export async function shareBackup(data: AppData): Promise<boolean> {
  const result = await Share.share({ title: 'Bunkmate backup', message: exportJson(data) });
  return result.action !== Share.dismissedAction;
}
