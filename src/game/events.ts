// 途中的事件：一句话、两个选择。代价写在按钮上，选了会怎样要试过才知道。
// says 是选完以后的一句话；没有写的，选了就继续上路。
export interface EventOption {
  label: string;
  /** 生命的增减。 */
  hp?: number;
  /** 最大生命增加，按钮上不写。 */
  maxHp?: number;
  /** 挑一张牌升级、拿掉，或者换成对方拿出来的那张。 */
  pick?: 'train' | 'trade' | 'remove';
  /** 之后抽几次奖励，按钮上不写。 */
  picks?: number;
  /** 打起来：打赢多抽一次奖励。 */
  fight?: boolean;
  /** 帮了库拉蒙。 */
  help?: boolean;
  says?: string;
}
export interface EventDef {
  id: string;
  /** 站在对面的数码兽，或者一件东西。 */
  figure: string;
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
    text: '有东西一直跟着你。它长大了。',
    options: [
      { label: '喂它', hp: -8, maxHp: 8, help: true, says: '它笑了。你觉得身体结实了一些。' },
      { label: '赶走它' },
    ],
  },
  {
    id: 'chrysalimon',
    figure: 'chrysalimon',
    text: '它结成了蛹，里面有心跳声。',
    options: [
      { label: '守着它', hp: -10, picks: 2, help: true, says: '蛹裂开一条缝，掉出了几张牌。' },
      LEAVE,
    ],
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
    text: '齿轮兽在修一座断桥。',
    options: [{ label: '搭把手', hp: -10, maxHp: 10, says: '桥修好了，你也练结实了。' }, LEAVE],
  },
  {
    id: 'lost',
    figure: 'terriermon',
    text: '大耳兽迷路了，快哭出来了。',
    options: [
      { label: '送它回家', hp: -6, picks: 1, says: '「谢谢！这个给你！」' },
      { label: '指个方向' },
    ],
  },
];

const all = Object.fromEntries([...NEST, ...EVENTS].map((event) => [event.id, event]));
export const eventOf = (id: string): EventDef => all[id];
export const isEvent = (id: unknown) => typeof id === 'string' && Object.hasOwn(all, id);
