// 途中的事件：一句话、两个选择。代价写在按钮上，选了会怎样要试过才知道。
// says 是选完以后的一句话；没有写的，选了就继续上路。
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

const LEAVE: EventOption = { label: '走开' };

/** 每章都帮了它，它就一路跟着长大。没帮过，之后就不会再遇到。 */
export const NEST: EventDef[] = [
  {
    id: 'kuramon',
    figure: 'kuramon',
    text: '一只库拉蒙倒在路边，还在动。',
    options: [{ label: '帮它', hp: -8, help: true, says: '它看了你很久，钻进了墙缝。' }, LEAVE],
  },
  {
    id: 'keramon',
    figure: 'keramon',
    text: '它长大了，盯着你手里的牌。',
    options: [
      {
        label: '喂一张',
        pick: 'feed',
        maxHp: 8,
        help: true,
        says: '它笑了。你觉得身体结实了一些。',
      },
      { label: '赶走它' },
    ],
  },
  {
    id: 'chrysalimon',
    figure: 'chrysalimon',
    text: '它结成了蛹。有东西朝这边来了。',
    options: [{ label: '守着它', fight: true, help: true, later: { id: 'hatch', wins: 1 } }, LEAVE],
  },
];

export const EVENTS: EventDef[] = [
  {
    id: 'terminal',
    figure: 'computer',
    text: '一台旧电脑，屏幕还亮着。',
    options: [{ label: '接上去', hp: -6, pick: 'train' }, LEAVE],
  },
  {
    id: 'bin',
    figure: 'bin',
    text: '一个回收站，里面嗡嗡作响。',
    options: [{ label: '丢一张', hp: -6, pick: 'remove' }, LEAVE],
  },
  {
    id: 'spring',
    figure: 'spring',
    text: '草丛里有一眼泉水，微微发光。',
    options: [
      { label: '喝一口', hp: 20 },
      { label: '泡一张牌', pick: 'train' },
    ],
  },
  {
    id: 'trader',
    figure: 'picodevimon',
    text: '「换一张？不骗你。」',
    options: [{ label: '交换', pick: 'trade' }, LEAVE],
  },
  {
    id: 'nap',
    figure: '',
    text: '前面有家伙抱着一堆牌，睡得正香。',
    options: [{ label: '叫醒', fight: true }, { label: '绕过去' }],
  },
  {
    id: 'gears',
    figure: 'hagurumon',
    chased: true,
    text: '有家伙追着齿轮兽不放。',
    options: [
      { label: '拦住它', fight: true, rush: true, later: { id: 'saved', wins: 1 } },
      { label: '绕过去' },
    ],
  },
  {
    id: 'lost',
    figure: 'terriermon',
    until: 1,
    text: '大耳兽迷路了，快哭出来了。',
    options: [
      {
        label: '带上它',
        join: true,
        later: { id: 'home', wins: 2 },
        says: '「好耶！」它蹦蹦跳跳地跟了上来。',
      },
      { label: '指个方向' },
    ],
  },
];

/** 帮过的数码兽回来道谢。不会自己遇到，只接在上面那些的后面。 */
export const THANKS: EventDef[] = [
  {
    id: 'home',
    figure: 'terriermon',
    text: '大耳兽到家了，非要谢谢你。',
    options: [
      { label: '收下', join: true },
      { label: '吃顿饭', hp: 20 },
    ],
  },
  {
    id: 'saved',
    figure: 'hagurumon',
    text: '齿轮兽追上来，高兴得直转。',
    options: [
      { label: '收下', join: true },
      { label: '打磨一张', pick: 'train' },
    ],
  },
  {
    id: 'hatch',
    figure: 'chrysalimon',
    text: '蛹裂开一条缝，吐出一张牌。',
    options: [
      { label: '拿回来', join: true },
      { label: '再翻翻', picks: 1 },
    ],
  },
];

const all = Object.fromEntries([...NEST, ...EVENTS, ...THANKS].map((event) => [event.id, event]));
export const eventOf = (id: string): EventDef => all[id];
export const isEvent = (id: unknown) => typeof id === 'string' && Object.hasOwn(all, id);
