// What a file imports, by module: the local names it binds and whether it imports the module at all.

/** Every `import ... from '<source>'` in the file, keyed by source, with the local names bound. */
export function importsOf(program) {
  const found = new Map();
  for (const node of program.body) {
    if (node.type !== 'ImportDeclaration' || typeof node.source.value !== 'string') continue;
    const entry = found.get(node.source.value) ?? { locals: new Map(), values: new Map(), node };
    for (const spec of node.specifiers) {
      const imported = spec.type === 'ImportSpecifier' ? (spec.imported.name ?? spec.imported.value) : spec.type === 'ImportDefaultSpecifier' ? 'default' : '*';
      entry.locals.set(spec.local.name, imported);
      // `import type { X }` and `import { type X }` bring in no value.
      if (node.importKind !== 'type' && spec.importKind !== 'type') entry.values.set(spec.local.name, imported);
    }
    found.set(node.source.value, entry);
  }
  return found;
}

/** Whether the file imports the data engine, types included. */
export const usesData = (program) => [...importsOf(program).keys()].some((source) => /^@koiwu\/react-hooklink-(?:data|ai)(?:\/|$)/.test(source));

/** The local name bound to `name` from any of `sources`, if the file imports it. */
export function localName(imports, sources, name) {
  for (const source of sources) {
    const entry = imports.get(source);
    if (!entry) continue;
    for (const [local, imported] of entry.locals) if (imported === name) return local;
  }
  return undefined;
}

/** The name of a property key, whether written `scale`, `'scale'` or `["scale"]`. */
export function keyName(property) {
  if (property.type !== 'Property') return undefined;
  const key = property.key;
  if (key.type === 'Identifier' && !property.computed) return key.name;
  if (key.type === 'Literal' && typeof key.value === 'string') return key.value;
  return undefined;
}

/** The variable `name` refers to from where `node` is. */
export function findVariable(context, node, name) {
  for (let scope = context.sourceCode.getScope(node); scope; scope = scope.upper) {
    const variable = scope.set.get(name);
    if (variable) return variable;
  }
  return undefined;
}

const member = (base, key) => (base && typeof key === 'string' ? { source: base.source, name: base.name === '*' ? key : `${base.name}.${key}` } : undefined);

/**
 * What an expression or a JSX name stands for, followed back to its import: `useForm`, `hl.useForm` after
 * `import * as hl`, and a variable or a destructured name set from either. Returns { source, name }, where name is
 * the imported one (`inspector.enable` for a member, `*` for a whole module), or undefined.
 */
export function imported(context, node, seen = new Set()) {
  if (!node) return undefined;
  if (node.type === 'ChainExpression' || node.type === 'TSNonNullExpression' || node.type === 'TSAsExpression' || node.type === 'TSSatisfiesExpression') return imported(context, node.expression, seen);
  if (node.type === 'MemberExpression') return member(imported(context, node.object, seen), node.computed ? node.property.value : node.property.name);
  if (node.type === 'JSXMemberExpression') return member(imported(context, node.object, seen), node.property.name);
  if (node.type !== 'Identifier' && node.type !== 'JSXIdentifier') return undefined;
  const variable = findVariable(context, node, node.name);
  const def = variable?.defs[0];
  if (!def || seen.has(variable)) return undefined;
  seen.add(variable);
  if (def.type === 'ImportBinding') {
    if (def.parent.importKind === 'type' || def.node.importKind === 'type') return undefined;
    const kind = def.node.type;
    const name = kind === 'ImportSpecifier' ? (def.node.imported.name ?? def.node.imported.value) : kind === 'ImportNamespaceSpecifier' ? '*' : 'default';
    return { source: def.parent.source.value, name };
  }
  if (def.type !== 'Variable' || !def.node.init) return undefined;
  if (def.node.id.type === 'Identifier') return imported(context, def.node.init, seen);
  // const { enable } = inspector;
  const property = def.name.parent;
  if (def.node.id.type !== 'ObjectPattern' || property?.type !== 'Property' || property.parent !== def.node.id) return undefined;
  return member(imported(context, def.node.init, seen), keyName(property));
}
