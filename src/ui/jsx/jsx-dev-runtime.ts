import type { ElementType, Key } from 'react';
import { Fragment, jsx, jsxs } from './jsx-runtime';
export const jsxDEV = (type: ElementType, props: object, key: Key | undefined, fixed: boolean) => (fixed ? jsxs : jsx)(type, props, key);
export { Fragment };
