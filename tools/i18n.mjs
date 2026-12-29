// Dịch giao diện lúc build. Code viết tiếng Việt như thường; plugin này bọc mọi câu tiếng Việt vào tr("câu {0}", [...]),
// và src/i18n/en.json giữ bản tiếng Anh với chính câu tiếng Việt làm khóa. Bản dịch thiếu câu nào thì src/i18n/i18n.test.mjs báo.
import { parseSync } from 'rolldown/utils';

const VI = /[À-ÖØ-öø-ỹ]/;
/** Chữ lưu trong vườn (server so sánh nguyên văn) nên giữ tiếng Việt, chỉ dịch lúc hiện ra bằng tr(). */
const RAW = new Set(['SIGNS', 'HELLOS', 'FIRST_TITLE', 'STREET_TITLE']);
const isNode = (v) => v && typeof v === 'object' && typeof v.type === 'string';
/** Khoảng trắng trong JSX: xuống dòng thì bỏ, giống cách React làm. */
const jsxText = (raw) => {
  const lines = raw.split(/\r?\n/);
  return lines.map((l, i) => { l = l.replace(/\t/g, ' '); if (i) l = l.trimStart(); if (i < lines.length - 1) l = l.trimEnd(); return l; }).filter(Boolean).join(' ');
};

/** Trả về code đã bọc và danh sách câu. `plain` là các câu không dấu cần dịch, lấy từ từ điển. */
export function wrap(code, file, plain = new Set()) {
  const keys = new Set(), maybe = new Set(), needs = (s) => VI.test(s) || plain.has(s.trim());
  const call = (fn, key, args) => { keys.add(key); return `${fn}(${JSON.stringify(key)}${args.length ? `, [${args.join(', ')}]` : ''})`; };
  let used = false;

  /** Code của một đoạn nguồn sau khi thay các câu bên trong. */
  function render(node, start = node.start, end = node.end) {
    const cuts = [];
    visit(node, null, cuts);
    return splice(cuts, start, end);
  }
  function splice(cuts, start, end) {
    let out = '', at = start;
    for (const [a, b, text] of cuts.sort((x, y) => x[0] - y[0])) { out += code.slice(at, a) + text; at = b; }
    return out + code.slice(at, end);
  }
  function template(n) {
    const key = n.quasis.map((q, i) => q.value.cooked + (i < n.expressions.length ? `{${i}}` : '')).join('');
    return n.quasis.some((q) => VI.test(q.value.cooked)) || plain.has(key) ? key : null;
  }
  function visit(n, parent, cuts) {
    if (Array.isArray(n)) { for (const x of n) visit(x, parent, cuts); return; }
    if (!isNode(n)) return;
    if (n.type.startsWith('TS') && !['TSAsExpression', 'TSNonNullExpression', 'TSSatisfiesExpression'].includes(n.type)) return;
    switch (n.type) {
      case 'ImportDeclaration': case 'ExportAllDeclaration': case 'TaggedTemplateExpression': return;
      case 'VariableDeclarator':
        if (n.id.type === 'Identifier' && RAW.has(n.id.name)) return raw(n.init);
        return visit(n.init, n, cuts);
      case 'Property':
        if (n.computed) visit(n.key, n, cuts);
        if (n.key.name === 'title' && file.endsWith('config.ts') && n.value.type === 'Literal') return raw(n.value);
        return visit(n.value, n, cuts);
      case 'Literal':
        if (typeof n.value !== 'string' || !needs(n.value)) return;
        used = true;
        cuts.push([n.start, n.end, parent?.type === 'JSXAttribute' ? `{${call('__tr', n.value, [])}}` : call('__tr', n.value, [])]);
        return;
      case 'TemplateLiteral': {
        const key = template(n);
        if (key === null) { const k = n.quasis.map((q, i) => q.value.cooked + (i < n.expressions.length ? `{${i}}` : '')).join(''); if (/(^|[ }])[A-Za-z]+( |$)/.test(k)) maybe.add(k); return visit(n.expressions, n, cuts); }
        used = true;
        cuts.push([n.start, n.end, call('__tr', key, n.expressions.map((e) => render(e)))]);
        return;
      }
      case 'JSXAttribute': return visit(n.value, n, cuts);
      case 'JSXElement': case 'JSXFragment':
        if (n.openingElement) visit(n.openingElement.attributes, n, cuts);
        return children(n.children, cuts);
      default:
        for (const k in n) if (k !== 'type' && k !== 'typeAnnotation' && k !== 'typeArguments' && k !== 'returnType' && k !== 'typeParameters') { const v = n[k]; if (v && typeof v === 'object') visit(v, n, cuts); }
    }
  }
  function raw(n) {
    if (n.type === 'Literal') keys.add(n.value); else if (n.type === 'ArrayExpression') n.elements.forEach(raw);
  }
  /** Một câu trong JSX gồm chữ, {biểu thức} và <b>; thẻ khác thì ngắt câu. */
  function children(list, cuts) {
    let run = [];
    const flush = () => {
      const items = run; run = [];
      const loose = (x) => x.text === undefined && (x.node.type === 'JSXElement' || ['LogicalExpression', 'ConditionalExpression'].includes(x.node.expression.type));
      const spill = (x) => { if (x.text === undefined) visit(x.node.type === 'JSXElement' ? x.node : x.node.expression, x.node, cuts); };
      while (items.length && loose(items[0])) spill(items.shift());
      const tail = [];
      while (items.length && loose(items.at(-1))) tail.push(items.pop());
      let n = 0;
      const args = [], key = items.map((x) => { if (x.text !== undefined) return x.text; args.push(x.node); return `{${n++}}`; }).join('');
      if (items.some((x) => x.text !== undefined && VI.test(x.text)) || plain.has(key.trim())) {
        used = true;
        const trimmed = key.trim(), lead = key.length - key.trimStart().length ? '{" "}' : '', end = key.length - key.trimEnd().length ? '{" "}' : '';
        cuts.push([items[0].node.start, items.at(-1).node.end, `${lead}{${call(args.length ? '__trx' : '__tr', trimmed, args.map((a) => (a.type === 'JSXElement' ? render(a) : render(a.expression))))}}${end}`]);
      } else { if (/[a-z]{2}/i.test(key.replace(/\{\d+\}/g, ''))) maybe.add(key.trim()); items.forEach(spill); }
      tail.forEach(spill);
    };
    for (const c of list) {
      if (c.type === 'JSXText') { const text = jsxText(c.value); if (text) run.push({ node: c, text }); }
      else if (c.type === 'JSXExpressionContainer') { if (c.expression.type === 'JSXEmptyExpression') continue; const e = c.expression; run.push(e.type === 'Literal' && typeof e.value === 'string' && !e.value.trim() ? { node: c, text: e.value } : { node: c }); }
      else if (c.type === 'JSXElement' && c.openingElement.name.name === 'b' && !c.openingElement.attributes.length) run.push({ node: c });
      else { flush(); visit(c, null, cuts); }
    }
    flush();
  }

  const { program, errors } = parseSync(file, code);
  if (errors.length) throw new Error(`${file}: ${errors[0].message}`);
  const out = render(program, 0, code.length);
  return { keys, maybe, code: used ? `import { tr as __tr } from 'virtual:tr';import { trx as __trx } from 'virtual:trx';${out}` : null };
}

/** Các file có chữ hiện ra cho người chơi. */
export const wanted = (id) => /\/src\/(core|ui|game)\/[^/]+\.tsx?$|\/src\/(app\.tsx|store\.ts|remote\.ts|sound\.ts|prefs\.ts)$/.test(id) && !/\.test\.ts$|\/sim\.ts$/.test(id);
export function i18n(root, en) {
  const plain = new Set(Object.keys(en.text).filter((k) => !VI.test(k)));
  return {
    name: 'dich-giao-dien', enforce: 'pre',
    resolveId: (id) => (id === 'virtual:tr' ? `${root}/src/i18n/index.ts` : id === 'virtual:trx' ? `${root}/src/i18n/jsx.ts` : undefined),
    transform(code, id) {
      const file = id.replaceAll('\\', '/').split('?')[0];
      if (!wanted(file)) return;
      const r = wrap(code, file, plain);
      return r.code ? { code: r.code, map: null } : undefined;
    },
  };
}
