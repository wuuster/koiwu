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
