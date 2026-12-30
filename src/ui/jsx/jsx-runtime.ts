// JSX của React, thêm một bước: chữ nằm trong thẻ HTML có emoji quen thuộc thì đổi thành hình vẽ của game.
import { Fragment, jsx as one, jsxs as many } from 'react/jsx-runtime';
import type { ElementType, Key, ReactNode } from 'react';
import { iconize } from '../icons';

type Props = { children?: ReactNode };
const PLAIN = new Set(['option', 'title', 'textarea', 'text', 'style']);
const draw = (type: ElementType, props: Props): Props => {
  const c = props.children;
  if (typeof type !== 'string' || PLAIN.has(type) || !c) return props;
  if (typeof c === 'string') { const x = iconize(c); return x === c ? props : { ...props, children: x }; }
  return Array.isArray(c) && c.some((x) => typeof x === 'string') ? { ...props, children: c.map(iconize) } : props;
};
export const jsx = (type: ElementType, props: Props, key?: Key) => one(type, draw(type, props), key);
export const jsxs = (type: ElementType, props: Props, key?: Key) => many(type, draw(type, props), key);
export { Fragment };
