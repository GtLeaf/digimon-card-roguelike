import { useState } from 'react';
import { X } from 'lucide-react';
import { offlineLabel } from '../components/menu/OfflineSettings';
import { dismissUpdate, useOffline } from '../pwa/offline';

/** 顶部提示条：存档／更新错误、离线准备状态与新版本更新提示。 */
export function AppNotices({
  saveError,
  updateError,
  showOffline,
  transferLocked,
  updating,
  onUpdate,
}: {
  saveError: string;
  updateError: string;
  /** 离线准备状态只在首页显示。 */
  showOffline: boolean;
  transferLocked: boolean;
  updating: boolean;
  onUpdate: () => void;
}) {
  const offline = useOffline();
  const [offlineNoticeDismissed, setOfflineNoticeDismissed] = useState(false);
  return (
    <>
      {saveError && (
        <div className="save-warning" role="alert">
          {saveError}
        </div>
      )}
      {updateError && (
        <div className="save-warning" role="alert">
          {updateError}
        </div>
      )}
      {showOffline &&
        offline.status !== 'unavailable' &&
        !(offline.status === 'ready' && offlineNoticeDismissed) && (
          <div className="save-warning offline-notice" role="status">
            <span>
              {offlineLabel(offline.status)}
              {offline.status === 'ready' ? ' · 断网后也能重新打开' : ' · 请保持联网'}
              {offline.message && ` · ${offline.message}`}
            </span>
            {offline.status === 'ready' && (
              <button
                type="button"
                className="icon-btn"
                aria-label="隐藏离线提示"
                onClick={() => setOfflineNoticeDismissed(true)}
              >
                <X size={16} aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      {offline.needRefresh && !offline.dismissed && (
        <div className="save-warning" role="status">
          <p>
            新版本已准备好。{transferLocked ? '战斗结束后可保存并更新。' : '可保存进度后更新。'}
          </p>
          <div className="modal-actions">
            <button className="secondary" onClick={dismissUpdate}>
              稍后
            </button>
            <button className="primary" disabled={transferLocked || updating} onClick={onUpdate}>
              {updating ? '正在保存并更新' : '保存并更新'}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
