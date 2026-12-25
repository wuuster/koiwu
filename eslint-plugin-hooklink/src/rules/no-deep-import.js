import { isHooklink, specsFor } from '../spec.js';

// Only the paths in a package's export map are public. Files inside dist/ or src/ change between versions, and a
// bundler that follows the export map may refuse them. The spec's entries list the public paths.
const INTERNAL = /\/(?:dist|src|lib|build|internal)(?:\/|$)|\.[cm]?js$|\.d\.ts$/;

/** The entry points to suggest: the package's own, and one example of the paths that load a single export. */
function describe(entries, spec, pkg) {
  const single = new Set((spec.specs.find((s) => s.package === pkg)?.exports ?? []).map((e) => e.entry).filter(Boolean));
  const main = [...entries].filter((e) => !single.has(e));
  if (!single.size) return main.join(', ');
  return `${main.join(', ')}, or a path that loads one export, such as ${[...single].sort()[0]}`;
}

export default {
  meta: {
    type: 'problem',
    docs: { description: 'Import Hooklink only from its public entry points', url: 'https://github.com/wuuster/koiwu/blob/master/eslint-plugin-hooklink/README.md#no-deep-import' },
    schema: [],
    messages: {
      deep: "'{{source}}' is not a public entry point of {{pkg}}, so it can break in any release. Import from {{entries}}.",
      internal: "'{{source}}' reaches into {{pkg}}'s own files, which change between releases. Import from the package's entry points.",
    },
  },
  create(context) {
    const check = (node, raw) => {
      // A bundler query such as Vite's ?raw or ?url is not part of the path.
      const cut = typeof raw === 'string' ? raw.search(/[?#]/) : -1;
      const source = cut >= 0 ? raw.slice(0, cut) : raw;
      if (!isHooklink(source) || source.endsWith('/package.json')) return;
      const spec = specsFor(context);
      const found = spec.entriesOf(source);
      if (!found) return;
      if (found.entries) {
        if (!found.entries.has(source)) context.report({ node, messageId: 'deep', data: { source, pkg: found.pkg, entries: describe(found.entries, spec, found.pkg) } });
      } else if (INTERNAL.test(source.slice(found.pkg.length))) {
        context.report({ node, messageId: 'internal', data: { source, pkg: found.pkg } });
      }
    };
    const fromSource = (node) => node.source && typeof node.source.value === 'string' && check(node.source, node.source.value);
    return {
      ImportDeclaration: fromSource,
      ExportNamedDeclaration: fromSource,
      ExportAllDeclaration: fromSource,
      ImportExpression(node) {
        if (node.source.type === 'Literal') check(node.source, node.source.value);
      },
    };
  },
};
