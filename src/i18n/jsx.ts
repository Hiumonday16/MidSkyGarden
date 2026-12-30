import { Fragment, createElement, type ReactNode } from 'react';
import { iconize } from '../ui/icons';
import { find, parts } from './index';

/** Như tr() cho câu nằm trong JSX: chỗ điền có thể là thẻ. Toàn chữ thì trả về một chuỗi. */
export function trx(key: string, args: readonly ReactNode[]): ReactNode {
  const all = parts(find(key), args).filter((x) => x !== null && x !== undefined && typeof x !== 'boolean');
  return all.every((x) => typeof x !== 'object') ? all.join('') : createElement(Fragment, null, ...all.map(iconize));
}
