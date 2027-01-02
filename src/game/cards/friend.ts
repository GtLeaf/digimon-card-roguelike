// 同伴：路上带着走的数码兽，占牌组里的一张。到家就走，不能升级，也不会被移除、换掉或喂掉。
import type { CardDef } from '../types';
import { t } from '../../lang';

export const friend: CardDef[] = [
  {
    id: 'terrier',
    name: t('大耳兽', 'Terriermon'),
    pool: 'friend',
    guest: 'terriermon',
    time: 1,
    kind: 'guard',
    shield: 3,
    evo: { shield: 5 },
  },
];
