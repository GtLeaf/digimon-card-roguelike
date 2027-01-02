// 设置里的语言选择。文字在加载时定下来，换了就重新打开页面，进度每一步都已存好。
import { lang, LANGS, saveLang, t } from '../lang';
import type { Lang } from '../lang';
import { Icon } from './icons';

/** 记着刚换过语言：重新打开后回到设置，不用再点一遍。 */
const RETURN_KEY = 'digimon-journey-settings';

/** 是不是刚换完语言回来。只问不清，开发模式下会问两次。 */
export const backToSettings = () => {
  try {
    return sessionStorage.getItem(RETURN_KEY) === lang;
  } catch {
    return false;
  }
};
export const clearReturn = () => {
  try {
    sessionStorage.removeItem(RETURN_KEY);
  } catch {
    // 本来就没有记上。
  }
};

function choose(next: Lang) {
  if (next === lang || !saveLang(next)) return;
  sessionStorage.setItem(RETURN_KEY, next);
  location.reload();
}

export function LanguageSwitch() {
  return (
    <div className="tl-langs" role="group" aria-label={t('语言', 'Language')}>
      <Icon name="globe" size={18} /> {t('语言', 'Language')}
      <span>
        {LANGS.map(([id, name]) => (
          <button
            key={id}
            type="button"
            lang={id}
            className={`tl-button${id === lang ? ' is-main' : ''}`}
            aria-pressed={id === lang}
            onClick={() => choose(id)}
          >
            {name}
          </button>
        ))}
      </span>
    </div>
  );
}
