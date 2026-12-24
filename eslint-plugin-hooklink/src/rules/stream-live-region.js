import { importsOf, localName } from '../imports.js';

// StreamingText and useStreamAnnouncer speak streamed text in sentences. Inside aria-live or role="alert" (or
// "status" or "log", which are live regions too) it is read again, token by token. Spec trap "stream-live-region".
const AI = ['@koiwu/react-hooklink-ai'];
const LIVE_ROLES = new Set(['alert', 'status', 'log']);

const attr = (node, key) => node.attributes.find((a) => a.type === 'JSXAttribute' && a.name.name === key);
const text = (a) => (a?.value?.type === 'Literal' ? a.value.value : a?.value?.type === 'JSXExpressionContainer' && a.value.expression.type === 'Literal' ? a.value.expression.value : undefined);

/** Whether an element makes a live region: aria-live other than "off", or a live role. */
function isLive(opening) {
  const live = attr(opening, 'aria-live');
  if (live && text(live) !== 'off') return true;
  return LIVE_ROLES.has(text(attr(opening, 'role')));
}

/** The identifiers an expression reads directly: `text`, `answer.text`, `parts.join('')`'s `parts`. */
function namesIn(node, out = new Set()) {
  if (!node) return out;
  if (node.type === 'Identifier') out.add(node.name);
  else if (node.type === 'MemberExpression') namesIn(node.object, out);
  else if (node.type === 'CallExpression') namesIn(node.callee, out);
  else if (node.type === 'ChainExpression') namesIn(node.expression, out);
  return out;
}

export default {
  meta: {
    type: 'problem',
    docs: { description: 'Keep streamed text that Hooklink speaks out of live regions', url: 'https://github.com/wuuster/koiwu/blob/master/eslint-plugin-hooklink/README.md#stream-live-region' },
    schema: [],
    messages: {
      component: 'StreamingText speaks its text in sentences. Inside a live region it is read again, token by token: remove the live region, or set announce="off" if this one should speak it.',
      announced: '{{name}} is spoken by useStreamAnnouncer. Shown inside a live region it is read again, token by token: show it in an element without aria-live or a live role.',
    },
  },
  create(context) {
    let streaming;
    let announcer;
    // Names passed to useStreamAnnouncer in this file, such as `text` in useStreamAnnouncer(text, { status }).
    const announced = new Set();
    // Expressions shown inside a live region, checked once the whole file is read.
    const shown = [];
    const liveAncestor = (node) => {
      for (let p = node.parent; p; p = p.parent) if (p.type === 'JSXElement' && isLive(p.openingElement)) return true;
      return false;
    };
    return {
      Program(program) {
        const imports = importsOf(program);
        streaming = localName(imports, AI, 'StreamingText');
        announcer = localName(imports, AI, 'useStreamAnnouncer');
      },
      CallExpression(node) {
        if (announcer && node.callee.type === 'Identifier' && node.callee.name === announcer) for (const n of namesIn(node.arguments[0])) announced.add(n);
      },
      JSXOpeningElement(node) {
        if (!streaming || node.name.type !== 'JSXIdentifier' || node.name.name !== streaming) return;
        const announce = text(attr(node, 'announce'));
        if (announce !== 'off' && liveAncestor(node.parent)) context.report({ node, messageId: 'component' });
      },
      JSXExpressionContainer(node) {
        if (announcer && node.parent?.type !== 'JSXAttribute' && liveAncestor(node)) shown.push(node);
      },
      // At the end, since the hook can be called below the markup that shows its text.
      'Program:exit'() {
        for (const node of shown) {
          const name = [...namesIn(node.expression)].find((n) => announced.has(n));
          if (name) context.report({ node, messageId: 'announced', data: { name } });
        }
      },
    };
  },
};
