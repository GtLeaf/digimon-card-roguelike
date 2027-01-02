// 语言：中文和英文。每处文字都用 t(中文, 英文) 两种一起写，少写一种过不了类型检查。
// 文字在加载时就定下来，所以换语言要重新打开页面；进度每一步都已存好，不会丢。
export type Lang = 'zh' | 'en';
/** 每种语言用它自己的写法。 */
export const LANGS: [id: Lang, name: string][] = [
  ['zh', '中文'],
  ['en', 'English'],
];

const LANG_KEY = 'digimon-journey-lang';

/** 选过的照选过的来；没选过时，手机是中文就用中文，别的都用英文。没有页面的地方（测试、模拟器）用中文。 */
function pickLang(): Lang {
  if (typeof document === 'undefined') return 'zh';
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === 'zh' || saved === 'en') return saved;
  } catch {
    // 读不到就当没选过。
  }
  return /^zh\b/i.test(navigator.language) ? 'zh' : 'en';
}

export const lang: Lang = pickLang();

export const t = <T>(zh: T, en: T): T => (lang === 'zh' ? zh : en);

/** 一句说明里几项之间的分隔；英文每项都是短短一句，用句号隔开。每一项里面不能再有它。 */
export const CLAUSE = t('，', '. ');
export const COMMA = t('，', ', ');
/** 并列的几个名字之间的分隔。 */
export const AND = t('、', ', ');

/** 记下选的语言，成功才值得重新打开页面。 */
export function saveLang(next: Lang) {
  try {
    localStorage.setItem(LANG_KEY, next);
    return true;
  } catch {
    return false;
  }
}
