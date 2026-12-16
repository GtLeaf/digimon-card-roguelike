import { useState } from 'react';
import { ArrowRight, Box, Check, Heart, Layers, Package, ShoppingBag } from 'lucide-react';
import { RELICS } from '../game/data';
import type { Action, Card, Run } from '../game/types';
import { GameCard } from '../components/common/GameCard';
import {
  CardChoicePanel,
  JourneyHeader,
  JourneyPanel,
  JourneyResources,
} from '../components/journey/JourneyPanel';
import { relicIdFromPurchase, relicPurchaseId, shopPrice } from '../game/shop';
import { relicIcons } from '../components/common/relicIcons';

type NodeProps = { run: Run; onAction: (action: Action) => void };
const sample = (id: string): Card => ({ uid: id, id, upgraded: false });

export function ShopScreen({ run, onAction }: NodeProps) {
  const [removing, setRemoving] = useState(false),
    [deviceId, setDeviceId] = useState<string | null>(null);
  function block(id: string) {
    if (run.shopBought.includes(id)) return '已售出';
    const relicId = relicIdFromPurchase(id);
    if (relicId && run.relics.includes(relicId)) return '本局已拥有';
    if (id === 'remove' && run.shopRemoved) return '本次已精简';
    if (id === 'remove' && run.deck.length <= 5) return '至少保留 5 张牌';
    if (id === 'potion' && run.potions >= 2) return '磁盘已满 2/2';
    if (id === 'relic' && Object.keys(RELICS).every((key) => run.relics.includes(key)))
      return '已拥有全部装置';
    const cost = shopPrice(id);
    return run.gold < cost ? `还差 ${cost - run.gold} 金币` : '';
  }
  function purchase(id: string) {
    if (block(id)) return;
    onAction({ type: 'buy', id });
  }
  const devices = [
    ...run.shopRelicStock
      .filter((id) => RELICS[id])
      .map((id) => ({
        id: relicPurchaseId(id),
        name: RELICS[id].name,
        Icon: relicIcons[id] ?? Box,
        random: false,
        owned: run.relics.includes(id),
      })),
    { id: 'relic', name: '装置盲盒', Icon: Package, random: true, owned: false },
  ];
  const device = devices.find(({ id }) => id === deviceId),
    selectedRelicId = deviceId ? relicIdFromPurchase(deviceId) : null,
    selectedRelic = selectedRelicId ? RELICS[selectedRelicId] : null;
  return (
    <div className="journey-screen shop-screen">
      <JourneyHeader icon={<ShoppingBag />} title="旅途中的补给。" eyebrow="THE WANDERING TRADER">
        点击装置查看效果，卡牌与恢复磁盘点击购买，准备好后离开。
      </JourneyHeader>
      <JourneyResources run={run} />
      {run.message && (
        <p className="journey-receipt" role="status">
          <Check size={17} />
          {run.message}
        </p>
      )}
      <section className="journey-device-stock" aria-label="装置货架">
        <div className="journey-section-title">
          <h2>装置货架</h2>
          <span>点击查看效果</span>
        </div>
        <div className="journey-device-grid">
          {devices.map(({ id, name, Icon, random, owned }) => {
            const sold = run.shopBought.includes(id),
              status = sold
                ? '已售出'
                : owned
                  ? '本局已拥有'
                  : random && block(id) === '已拥有全部装置'
                    ? '已拥有全部装置'
                    : '';
            return (
              <button
                key={id}
                className={`journey-device-product ${sold || owned ? 'journey-device-owned' : ''}`}
                aria-haspopup="dialog"
                onClick={() => setDeviceId(id)}
              >
                <Icon size={34} aria-hidden="true" />
                <strong>{name}</strong>
                {random && <span className="journey-device-random">随机装置</span>}
                <span className="journey-device-price">{shopPrice(id)} 金币</span>
                {status && <small className="journey-device-status">{status}</small>}
              </button>
            );
          })}
        </div>
      </section>
      <section className="journey-stock">
        <div className="journey-section-title">
          <h2>卡牌补给</h2>
          <span>每张 45 金币</span>
        </div>
        <div className="journey-stock-cards">
          {run.shopStock.map((id) => (
            <div key={id} className={run.shopBought.includes(id) ? 'journey-purchased' : ''}>
              <GameCard
                run={run}
                card={sample(id)}
                disabled={!!block(id)}
                onClick={() => purchase(id)}
              />
              <span className="journey-price">{block(id) || '45 金币 · 点击购买'}</span>
            </div>
          ))}
        </div>
      </section>
      <section className="journey-services">
        <h2>旅途服务</h2>
        <div className="shop-tools">
          <button
            className="option"
            disabled={!!block('potion')}
            onClick={() => purchase('potion')}
          >
            <Heart />
            <span>
              <strong>
                恢复磁盘 <b>30 金币</b>
              </strong>
              <small>获得 1 个 · 战斗中使用回复 18 生命</small>
              {block('potion') && <small className="journey-blocked">{block('potion')}</small>}
            </span>
            <ArrowRight />
          </button>
          <button className="option" disabled={!!block('remove')} onClick={() => setRemoving(true)}>
            <Layers />
            <span>
              <strong>
                精简牌组 <b>45 金币</b>
              </strong>
              <small>选择移除一张牌 · 每次到访限一次</small>
              {block('remove') && <small className="journey-blocked">{block('remove')}</small>}
            </span>
            <ArrowRight />
          </button>
        </div>
      </section>
      <footer className="journey-bottom-bar">
        <span>
          金币 {run.gold} · 磁盘 {run.potions}/2
        </span>
        <button className="secondary" onClick={() => onAction({ type: 'continue' })}>
          离开商店
          <ArrowRight size={16} />
        </button>
      </footer>
      {device && (
        <JourneyPanel
          title={device.name}
          onClose={() => setDeviceId(null)}
          footer={
            <>
              {block(device.id) && <p className="journey-action-note">{block(device.id)}</p>}
              <div>
                <button className="secondary" onClick={() => setDeviceId(null)}>
                  返回商店
                </button>
                <button
                  className="primary"
                  disabled={!!block(device.id)}
                  onClick={() => {
                    purchase(device.id);
                    setDeviceId(null);
                  }}
                >
                  {device.random ? '购买并开启' : '购买装置'} · {shopPrice(device.id)} 金币
                </button>
              </div>
            </>
          }
        >
          <JourneyResources run={run} />
          <div className="journey-item-detail">
            <device.Icon size={34} />
            <h3>{device.name}</h3>
            <p>
              {selectedRelic?.text ??
                '随机获得1件未拥有的装置，优先抽取当前牌组可用的装置。购买后立即揭晓，本次到访限购1次。'}
            </p>
            {selectedRelic && <small className="journey-hint">获得后自动生效</small>}
          </div>
        </JourneyPanel>
      )}
      {removing && (
        <CardChoicePanel
          run={run}
          cards={run.deck}
          mode="remove"
          title="精简牌组"
          cost={45}
          blocked={block('remove')}
          onClose={() => setRemoving(false)}
          onConfirm={(uid) => {
            onAction({ type: 'remove', uid });
            setRemoving(false);
          }}
        />
      )}
    </div>
  );
}
