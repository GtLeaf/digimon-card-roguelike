// 途中的事件：一句话、两个选择。代价写在按钮上，选了会怎样要试过才知道。
// says 是选完以后的一句话；没有写的，选了就继续上路。
import { t } from '../lang';
export interface EventOption {
  label: string;
  /** 生命的增减。 */
  hp?: number;
  /** 最大生命增加，按钮上不写。 */
  maxHp?: number;
  /** 挑一张牌升级、拿掉、喂给它，或者换成对方拿出来的那张。 */
  pick?: 'train' | 'trade' | 'remove' | 'feed';
  /** 对方拿出来的那张直接加进牌组。 */
  join?: boolean;
  /** 之后抽几次奖励，按钮上不写。 */
  picks?: number;
  /** 打起来：对手是精英，打赢多抽一次奖励。 */
  fight?: boolean;
  /** 赶着救人：对手是平常的一只，奖励也照平常，要在几回合之内打赢才有下文。 */
  rush?: boolean;
  /** 之后还有下文：再打赢几场就遇到哪件事。 */
  later?: { id: string; wins: number };
  /** 帮了库拉蒙。 */
  help?: boolean;
  says?: string;
}
export interface EventDef {
  id: string;
  /** 站在对面的数码兽，或者一件东西。 */
  figure: string;
  /** 有对手正追着它，两边都画出来。 */
  chased?: boolean;
  /** 第几章为止才会遇到：下文要再打几场的，太晚就来不及了。 */
  until?: number;
  text: string;
  options: [EventOption, EventOption];
}

const LEAVE: EventOption = { label: t('走开', 'Leave') };

/** 每章都帮了它，它就一路跟着长大。没帮过，之后就不会再遇到。 */
export const NEST: EventDef[] = [
  {
    id: 'kuramon',
    figure: 'kuramon',
    text: t('一只库拉蒙倒在路边，还在动。', 'A Kuramon lies by the road, still moving.'),
    options: [
      {
        label: t('帮它', 'Help it'),
        hp: -8,
        help: true,
        says: t(
          '它看了你很久，钻进了墙缝。',
          'It looks at you for a long time, then slips into a crack.',
        ),
      },
      LEAVE,
    ],
  },
  {
    id: 'keramon',
    figure: 'keramon',
    text: t('它长大了，盯着你手里的牌。', 'It has grown. It is staring at your cards.'),
    options: [
      {
        label: t('喂一张', 'Feed a card'),
        pick: 'feed',
        maxHp: 8,
        help: true,
        says: t('它笑了。你觉得身体结实了一些。', 'It smiles. You feel a little tougher.'),
      },
      { label: t('赶走它', 'Chase it off') },
    ],
  },
  {
    id: 'chrysalimon',
    figure: 'chrysalimon',
    text: t('它结成了蛹。有东西朝这边来了。', 'It is now a cocoon. Something is coming this way.'),
    options: [
      { label: t('守着它', 'Guard it'), fight: true, help: true, later: { id: 'hatch', wins: 1 } },
      LEAVE,
    ],
  },
];

export const EVENTS: EventDef[] = [
  {
    id: 'terminal',
    figure: 'computer',
    text: t('一台旧电脑，屏幕还亮着。', 'An old computer. Its screen is still on.'),
    options: [{ label: t('接上去', 'Plug in'), hp: -6, pick: 'train' }, LEAVE],
  },
  {
    id: 'bin',
    figure: 'bin',
    text: t('一个回收站，里面嗡嗡作响。', 'A recycle bin. Something hums inside.'),
    options: [{ label: t('丢一张', 'Toss a card'), hp: -6, pick: 'remove' }, LEAVE],
  },
  {
    id: 'spring',
    figure: 'spring',
    text: t('草丛里有一眼泉水，微微发光。', 'A spring in the grass, glowing softly.'),
    options: [
      { label: t('喝一口', 'Drink'), hp: 20 },
      { label: t('泡一张牌', 'Dip a card'), pick: 'train' },
    ],
  },
  {
    id: 'trader',
    figure: 'picodevimon',
    text: t('「换一张？不骗你。」', '"Want to trade? No tricks."'),
    options: [{ label: t('交换', 'Trade'), pick: 'trade' }, LEAVE],
  },
  {
    id: 'nap',
    figure: '',
    text: t('前面有家伙抱着一堆牌，睡得正香。', 'Someone is fast asleep, hugging a pile of cards.'),
    options: [{ label: t('叫醒', 'Wake it'), fight: true }, { label: t('绕过去', 'Go around') }],
  },
  {
    id: 'gears',
    figure: 'hagurumon',
    chased: true,
    text: t('有家伙追着齿轮兽不放。', 'Someone is chasing a Hagurumon.'),
    options: [
      { label: t('拦住它', 'Step in'), fight: true, rush: true, later: { id: 'saved', wins: 1 } },
      { label: t('绕过去', 'Go around') },
    ],
  },
  {
    id: 'lost',
    figure: 'terriermon',
    until: 1,
    text: t('大耳兽迷路了，快哭出来了。', 'A Terriermon is lost and close to tears.'),
    options: [
      {
        label: t('带上它', 'Take it along'),
        join: true,
        later: { id: 'home', wins: 2 },
        says: t('「好耶！」它蹦蹦跳跳地跟了上来。', '"Yay!" It hops along behind you.'),
      },
      { label: t('指个方向', 'Point the way') },
    ],
  },
];

/** 帮过的数码兽回来道谢。不会自己遇到，只接在上面那些的后面。 */
export const THANKS: EventDef[] = [
  {
    id: 'home',
    figure: 'terriermon',
    text: t('大耳兽到家了，非要谢谢你。', 'Terriermon is home and wants to thank you.'),
    options: [
      { label: t('收下', 'Accept'), join: true },
      { label: t('吃顿饭', 'Have a meal'), hp: 20 },
    ],
  },
  {
    id: 'saved',
    figure: 'hagurumon',
    text: t('齿轮兽追上来，高兴得直转。', 'Hagurumon catches up, spinning with joy.'),
    options: [
      { label: t('收下', 'Accept'), join: true },
      { label: t('打磨一张', 'Polish a card'), pick: 'train' },
    ],
  },
  {
    id: 'hatch',
    figure: 'chrysalimon',
    text: t('蛹裂开一条缝，吐出一张牌。', 'The cocoon cracks and a card drops out.'),
    options: [
      { label: t('拿回来', 'Take it'), join: true },
      { label: t('再翻翻', 'Keep looking'), picks: 1 },
    ],
  },
];

const all = Object.fromEntries([...NEST, ...EVENTS, ...THANKS].map((event) => [event.id, event]));
export const eventOf = (id: string): EventDef => all[id];
export const isEvent = (id: unknown) => typeof id === 'string' && Object.hasOwn(all, id);
