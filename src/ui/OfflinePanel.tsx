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
    ready: '已可离线游玩',
    error: '离线资源尚未准备完成',
    unavailable: '此入口暂不支持离线安装',
  }[status];
}

/** 标题页底部的一行离线状态；开发预览等不支持离线的入口不显示。 */
export function OfflineStatus() {
  const offline = useOffline();
  if (offline.status === 'unavailable') return null;
  return (
    <p className="tl-muted tl-offline-status" role="status">
      {offlineLabel(offline.status)}
      {offline.status === 'ready' ? ' · 断网后也能重新打开' : ' · 请保持联网'}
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
      <p>新版本已准备好，更新后进度保留。{error}</p>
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
          {updating ? '正在更新' : '更新'}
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
        <br />
        {offline.status === 'ready'
          ? '现在可以断网、关闭页面再打开，继续这一局或开始新局。'
          : offline.status === 'unavailable'
            ? '请使用正式 HTTPS 游戏地址；开发预览与普通局域网 HTTP 不提供离线安装。'
            : '首次需要联网下载完整游戏，请等待准备完成后再离线。'}
        {!offline.online && (
          <>
            <br />
            当前连接已断开。
          </>
        )}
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
          className="tl-option"
          disabled={updating}
          onClick={() => void update()}
        >
          <RefreshCw size={20} />
          <span>
            <strong>{updating ? '正在更新' : '更新到新版本'}</strong>
            <small>新版本已准备好，进度保留</small>
          </span>
        </button>
      )}
      {error && (
        <p className="tl-warning" role="alert">
          {error}
        </p>
      )}
      <button
        type="button"
        className="tl-option"
        disabled={
          offline.status === 'unavailable' || offline.checking || !offline.online || updating
        }
        onClick={() => void checkOffline()}
      >
        <WifiOff size={20} />
        <span>
          <strong>
            {offline.checking
              ? '正在检查'
              : offline.status === 'error'
                ? '重试离线准备'
                : '检查离线资源与更新'}
          </strong>
          <small>联网时检查完整资源和新版本</small>
        </span>
      </button>
      {offline.canInstall && !offline.installed && (
        <button
          type="button"
          className="tl-option"
          disabled={offline.installing || offline.status !== 'ready'}
          onClick={() => void installOffline()}
        >
          <Download size={20} />
          <span>
            <strong>安装数码旅途</strong>
            <small>
              {offline.status === 'ready'
                ? '添加到主屏幕，以独立窗口打开'
                : '离线资源准备好后可安装'}
            </small>
          </span>
        </button>
      )}
      <button
        type="button"
        className="tl-option"
        disabled={protecting}
        onClick={async () => {
          setProtecting(true);
          setStorageMessage(await protectStorage());
          setProtecting(false);
        }}
      >
        <Shield size={20} />
        <span>
          <strong>保护本地进度</strong>
          <small>申请减少浏览器自动清理</small>
        </span>
      </button>
      {storageMessage && <p role="status">{storageMessage}</p>}
      <p className="tl-muted">
        {offline.installed
          ? '已在独立应用窗口中打开。'
          : ios
            ? 'iPhone／iPad：在 Safari 中打开，点「分享」，选择「添加到主屏幕」。'
            : '也可以通过浏览器菜单选择「安装应用」或「添加到主屏幕」。'}
        <br />
        进度只保存在这台设备的浏览器里，清除站点数据会一并删除。
        <br />
        版本 {APP_VERSION}
      </p>
    </section>
  );
}
