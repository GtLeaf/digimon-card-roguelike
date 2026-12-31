// 一位搭档写在一个文件里：开局、进化路线、每个形态的名字。加新搭档照着填，漏了什么测试会指出来。
import type { PartnerDef, RouteDef } from '../types';

export interface PartnerFile {
  partner: PartnerDef;
  routes: RouteDef[];
  names: Record<string, string>;
}
export const repeat = (id: string, count: number) => Array.from({ length: count }, () => id);
