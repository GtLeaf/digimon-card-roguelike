import { emptySave } from './engine';
import { migrateSave } from './saveMigrations';
import { saveSchema, saveVersionSchema } from './saveSchema';
import type { Save } from './types';

export const SAVE_KEY = 'digimon-journey-v1';
export { saveSchema };

export function parseSave(raw: string): Save {
  return migrateSave(saveSchema.parse(JSON.parse(raw)));
}

export function loadSave(): { save: Save; error: string } {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return { save: emptySave(), error: '' };
    const save = parseSave(raw);
    const version = saveVersionSchema.parse(JSON.parse(raw)).version;
    if (version === 1 && !localStorage.getItem(`${SAVE_KEY}-before-v2`))
      localStorage.setItem(`${SAVE_KEY}-before-v2`, raw);
    if (version < 3 && !localStorage.getItem(`${SAVE_KEY}-before-v3`))
      localStorage.setItem(`${SAVE_KEY}-before-v3`, raw);
    return { save, error: '' };
  } catch (error) {
    return {
      save: emptySave(),
      error: `无法读取上次存档，已保留原记录。${error instanceof Error ? error.message.slice(0, 80) : '请检查浏览器存储。'}`,
    };
  }
}

export function writeSave(save: Save): string {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    return '';
  } catch {
    return '浏览器未能保存进度，请勿关闭此页；可以在设置中下载存档备份。';
  }
}
