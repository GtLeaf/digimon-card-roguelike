import { CircleHelp } from 'lucide-react';
import vaccineIcon from '../assets/attributes/vaccine.svg';
import virusIcon from '../assets/attributes/virus.svg';
import dataIcon from '../assets/attributes/data.svg';
import type { Attribute } from '../game/types';
import './AttributeLabel.css';

// 《网络侦探》属性符号矢量重绘，素材来源见 docs/assets/素材说明.md。
const attributeIcons = { Va: vaccineIcon, Vi: virusIcon, Da: dataIcon };

export const ATTRIBUTE_NAMES: Record<Attribute, string> = {
  Va: '疫苗',
  Vi: '病毒',
  Da: '数据',
  Un: '未知',
};

/** 属性图标。属性直接取规则层的数据，界面显示与克制结算不会各说各话。 */
export function AttributeLabel({ attribute }: { attribute: Attribute }) {
  const label = `属性：${ATTRIBUTE_NAMES[attribute]}`;
  if (attribute === 'Un')
    return (
      <CircleHelp className="attribute-icon attribute-icon-Un" role="img" aria-label={label}>
        <title>{label}（不参与克制）</title>
      </CircleHelp>
    );
  const url = `url("${attributeIcons[attribute]}")`;
  return (
    <span
      className={`attribute-icon attribute-icon-symbol attribute-icon-${attribute}`}
      role="img"
      aria-label={label}
      title={label}
      style={{ maskImage: url, WebkitMaskImage: url }}
    />
  );
}
