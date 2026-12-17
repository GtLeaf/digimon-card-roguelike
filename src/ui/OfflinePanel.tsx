// 设置里的「离线与安装」，以及新版本就绪时的更新入口。
import { useState } from 'react';
import { Download, RefreshCw, Shield, WifiOff } from 'lucide-react';
import {
  activateUpdate,
  checkOffline,
  dismissUpdate,
  installOffline,
  protectStorage,
  useOffline,
} from '../pwa/offline';
import { APP_VERSION } from '../version';

export function offlineLabel(status: ReturnType<typeof useOffline>['status']) {
  return {
    preparing: '正在准备离线资源',
    ready: '可离线游玩',
    error: '离线资源未就绪',
    unavailable: '此入口不支持离线',
  }[status];
}

/** 标题页底部的一行离线状态；开发预览等不支持离线的入口不显示。 */
export function OfflineStatus() {
  const offline = useOffline();
  if (offline.status === 'unavailable') return null;
  return (
    <p className="tl-muted tl-offline-status" role="status">
      {offlineLabel(offline.status)}
      {offline.message && ` · ${offline.message}`}
    </p>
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
      setError(reason instanceof Error ? reason.message : '更新失败，请稍后重试。');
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
      <p>有新版本{error && `：${error}`}</p>
      <div>
        <button type="button" className="tl-button" onClick={dismissUpdate}>
          稍后
        </button>
        <button
          type="button"
          className="tl-button tl-button-primary"
          disabled={updating}
          onClick={() => void update()}
        >
          {updating ? '更新中' : '更新'}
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
    <section className="tl-settings" aria-label="离线与安装">
      <p role="status">
        <strong>{offlineLabel(offline.status)}</strong>
        {!offline.online && ' · 未联网'}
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
          className="tl-button tl-button-primary"
          disabled={updating}
          onClick={() => void update()}
        >
          <RefreshCw size={16} /> {updating ? '更新中' : '更新到新版本'}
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
        <WifiOff size={16} />{' '}
        {offline.checking ? '检查中' : offline.status === 'error' ? '重试离线准备' : '检查更新'}
      </button>
      {offline.canInstall && !offline.installed && (
        <button
          type="button"
          className="tl-button"
          disabled={offline.installing || offline.status !== 'ready'}
          onClick={() => void installOffline()}
        >
          <Download size={16} /> 安装到主屏幕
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
        <Shield size={16} /> 保护本地进度
      </button>
      {storageMessage && <p role="status">{storageMessage}</p>}
      <p className="tl-muted">
        {ios && !offline.installed && (
          <>
            Safari「分享」→「添加到主屏幕」可安装
            <br />
          </>
        )}
        版本 {APP_VERSION}
      </p>
    </section>
  );
}
