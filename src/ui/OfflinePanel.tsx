// 设置里的「离线与安装」，以及新版本就绪时的更新入口。
import { useState } from 'react';
import {
  activateUpdate,
  checkOffline,
  dismissUpdate,
  installOffline,
  protectStorage,
  useOffline,
} from '../pwa/offline';
import { APP_VERSION } from '../version';
import { t } from '../lang';

export function offlineLabel(status: ReturnType<typeof useOffline>['status']) {
  return {
    preparing: t('正在准备离线资源', 'Getting ready for offline play'),
    ready: t('可离线游玩', 'Ready to play offline'),
    error: t('离线资源未就绪', "Offline play isn't ready"),
    unavailable: t('此入口不支持离线', 'No offline play here'),
  }[status];
}

/** 标题页底部的一行离线状态；开发预览等不支持离线的入口不显示。 */
export function OfflineStatus() {
  const offline = useOffline();
  if (offline.status === 'unavailable') return null;
  return (
    <span role="status">
      {offlineLabel(offline.status)}
      {offline.message && ` · ${offline.message}`}
    </span>
  );
}

/** 进度每一步都已写入本地，更新只需要切换到新版本并重新打开。 */
export function useUpdate() {
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState('');
  const update = async () => {
    if (updating) return;
    setUpdating(true);
    setError('');
    try {
      await activateUpdate();
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : t('更新失败，请稍后重试。', 'The update failed. Try again later.'),
      );
      setUpdating(false);
    }
  };
  return { updating, error, update };
}

/** 新版本下载完成后出现在标题页与结算页顶部；战斗中不打扰，可从菜单里的设置更新。 */
export function UpdateNotice() {
  const offline = useOffline();
  const { updating, error, update } = useUpdate();
  if (!offline.needRefresh || offline.dismissed) return null;
  return (
    <div className="tl-notice" role="status">
      <p>
        {t('有新版本', 'New version ready')}
        {error && `${t('：', ': ')}${error}`}
      </p>
      <div>
        <button type="button" className="tl-button" onClick={dismissUpdate}>
          {t('稍后', 'Later')}
        </button>
        <button
          type="button"
          className="tl-button is-main"
          disabled={updating}
          onClick={() => void update()}
        >
          {updating ? t('更新中', 'Updating') : t('更新', 'Update')}
        </button>
      </div>
    </div>
  );
}

export function OfflinePanel() {
  const offline = useOffline();
  const { updating, error, update } = useUpdate();
  const [storageMessage, setStorageMessage] = useState('');
  const [protecting, setProtecting] = useState(false);
  const ios =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return (
    <section className="tl-settings" aria-label={t('离线与安装', 'Offline and install')}>
      <p role="status">
        <strong>{offlineLabel(offline.status)}</strong>
        {!offline.online && t(' · 未联网', ' · No internet')}
        {offline.message && (
          <>
            <br />
            {offline.message}
          </>
        )}
      </p>
      {offline.needRefresh && (
        <button
          type="button"
          className="tl-button is-main"
          disabled={updating}
          onClick={() => void update()}
        >
          {updating ? t('更新中', 'Updating') : t('更新到新版本', 'Update now')}
        </button>
      )}
      {error && (
        <p className="tl-warning" role="alert">
          {error}
        </p>
      )}
      <button
        type="button"
        className="tl-button"
        disabled={
          offline.status === 'unavailable' || offline.checking || !offline.online || updating
        }
        onClick={() => void checkOffline()}
      >
        {offline.checking
          ? t('检查中', 'Checking')
          : offline.status === 'error'
            ? t('重试离线准备', 'Try again')
            : t('检查更新', 'Check for updates')}
      </button>
      {offline.canInstall && !offline.installed && (
        <button
          type="button"
          className="tl-button"
          disabled={offline.installing || offline.status !== 'ready'}
          onClick={() => void installOffline()}
        >
          {t('安装到主屏幕', 'Add to home screen')}
        </button>
      )}
      <button
        type="button"
        className="tl-button"
        disabled={protecting}
        onClick={async () => {
          setProtecting(true);
          setStorageMessage(await protectStorage());
          setProtecting(false);
        }}
      >
        {t('保护本地进度', 'Protect progress')}
      </button>
      {storageMessage && <p role="status">{storageMessage}</p>}
      <p className="tl-muted">
        {ios && !offline.installed && (
          <>
            {t(
              'Safari「分享」→「添加到主屏幕」可安装',
              'To install: Safari Share → Add to Home Screen',
            )}
            <br />
          </>
        )}
        {t('版本', 'Version')} {APP_VERSION}
      </p>
    </section>
  );
}
