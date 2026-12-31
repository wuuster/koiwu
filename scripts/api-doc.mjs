// Writes a package's docs/api.md: every export on a line or two, with every prop it takes (inherited ones too),
// so a reader can retrieve one signature and its named types. spec.mjs calls it with the
// type checker it already has.

/** Props that a whole family of components shares, said once at the top instead of on every line. */
const SHARED = [
  { tag: 'field', title: 'Every [field] takes', of: ['FieldChrome', 'Binding'], note: 'With `form: Form<T>`, supply `name: Path<T>`. Otherwise use the component’s own value and change props.' },
  { tag: 'chart', title: 'Every [chart] takes', of: ['ChartBaseProps', 'LinkedProps'], note: '`state` links it to the other charts and the table.' },
];
const EVERYWHERE = new Set(['key', 'ref']);
const LIBRARY = /node_modules\/(@types\/react|typescript\/lib)\//;
const MAX_MEMBERS = 45;
/** Type machinery and the worker's own messages: nothing an app writes. */
const UNLISTED = new Set(['Path', 'PathValue', 'Down', 'Leaf', 'Step', 'ItemOf', 'EventName', 'ToWorker', 'FromWorker', 'CallMethod', 'Transport']);

export function apiDoc({ ts, checker, program, dist, pkg, items }) {
  const FLAGS = ts.TypeFormatFlags.NoTruncation | ts.TypeFormatFlags.UseAliasDefinedOutsideCurrentScope | ts.TypeFormatFlags.WriteArrowStyleSignature;
  // Every type this package declares, exported or not: a prop may name one that is neither.
  const declared = new Map();
  const inside = dist.replaceAll('\\', '/'); // the compiler's file names use forward slashes, on Windows too
  for (const source of program.getSourceFiles()) {
    if (!source.fileName.startsWith(inside)) continue;
    ts.forEachChild(source, (node) => {
      if ((ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) && !declared.has(node.name.text)) declared.set(node.name.text, node);
    });
  }

  const wanted = [];
  const want = (name) => {
    if (declared.has(name) && !wanted.includes(name)) wanted.push(name);
  };
  const clean = (text) =>
    text
      .replace(/import\("[^"]*"\)\./g, '')
      .replace(/\breact\.(?:JSX\.)?/g, '')
      .replace(/;( ?\})/g, '$1')
      .replace(/;/g, ',');
  const note = (text) => {
    for (const [word] of text.matchAll(/\b[A-Z][A-Za-z0-9]*\b/g)) want(word);
    return text;
  };
  // What the author wrote, where there is something written: the checker spells a name such as `Path<T>` out in full.
  const written = (node) => clean(node.getText().replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '').replace(/\s+/g, ' ')).replace(/^\| /, '').replace(/\( /g, '(').replace(/ \)/g, ')');
  const write = (type, at, node) => note(node ? written(node) : clean(checker.typeToString(type, at, FLAGS)));
  const fromLibrary = (symbol) => (symbol.getDeclarations() ?? []).every((d) => LIBRARY.test(d.getSourceFile().fileName));
  /** The interface or alias a member is written in. */
  const owner = (symbol) => {
    let node = symbol.getDeclarations()?.[0]?.parent;
    while (node && !ts.isInterfaceDeclaration(node) && !ts.isTypeAliasDeclaration(node)) node = node.parent;
    return node?.name.text;
  };
  const optional = (symbol) => Boolean(symbol.flags & ts.SymbolFlags.Optional) || Boolean((symbol.getDeclarations() ?? []).some((d) => d.questionToken));
  const member = (symbol, at) => {
    const type = checker.getTypeOfSymbolAtLocation(symbol, at);
    const declarations = symbol.getDeclarations() ?? [];
    // declared twice (a union of ways to use it, such as bound to a form or not), the first way that gives it a type
    const decl = declarations.find((d) => d.type && d.type.kind !== ts.SyntaxKind.UndefinedKeyword);
    const may = optional(symbol) ? '?' : '';
    if (decl && ts.isMethodSignature(decl)) {
      const params = decl.parameters.map((p) => written(p)).join(', ');
      return note(`${symbol.getName()}${may}${generics(decl)}(${params}): ${decl.type ? written(decl.type) : 'void'}`);
    }
    const key = decl?.name && ts.isStringLiteral(decl.name) ? decl.name.getText() : symbol.getName();
    return `${key}${may}: ${write(type, at, decl?.type)}`;
  };

  const generics = (node) => node?.typeParameters?.length ? `<${node.typeParameters.map((t) => note(written(t))).join(', ')}>` : '';
  const shared = SHARED.map(() => new Map());
  // the names a family's interfaces declare: only a component that takes every one of them is tagged with the family
  const familyNames = SHARED.map((family) =>
    family.of.flatMap((name) => {
      const node = declared.get(name);
      return node ? checker.getPropertiesOfType(checker.getTypeAtLocation(node)).filter((p) => !fromLibrary(p) && !EVERYWHERE.has(p.getName())).map((p) => p.getName()) : [];
    }),
  );
  const component = (item, decl) => {
    const signature = checker.getTypeOfSymbolAtLocation(item.symbol, decl).getCallSignatures()[0];
    const param = signature?.getParameters()[0];
    if (!param) return `<${item.name} />`;
    const props = checker.getTypeOfSymbolAtLocation(param, decl);
    const own = [];
    const tags = new Set();
    let native = false;
    const takes = new Set(checker.getPropertiesOfType(props).map((p) => p.getName()));
    for (const prop of checker.getPropertiesOfType(props)) {
      const name = prop.getName();
      if (EVERYWHERE.has(name) || name.startsWith('aria-') || name.startsWith('data-')) continue;
      if (fromLibrary(prop) && name !== 'className') {
        native = true;
        continue;
      }
      const from = owner(prop);
      const family = SHARED.findIndex((s) => s.of.includes(from));
      // a field may say more about a shared prop than the family does; then it is listed with the field, as are all
      // of them for a component that leaves one out
      if (family >= 0 && familyNames[family].every((n) => takes.has(n))) {
        tags.add(SHARED[family].tag);
        if (!shared[family].has(name)) shared[family].set(name, member(prop, decl));
        continue;
      }
      own.push({ text: member(prop, decl), required: !optional(prop) });
    }
    own.sort((a, b) => Number(b.required) - Number(a.required));
    const list = own.map((p) => p.text);
    if (native) list.push('…native attributes');
    // Older readers expand shared props only when [field] follows the component name.
    const params = generics(signature.getDeclaration());
    return `<${item.name}${tags.size ? ` [${[...tags].join(' ')}]` : ''}${list.length ? ` ${list.join('; ')}` : ''} />${params ? ` // ${params}` : ''}`;
  };

  const callable = (item, decl) => {
    const signatures = checker.getTypeOfSymbolAtLocation(item.symbol, decl).getCallSignatures();
    return signatures
      .map((signature) => {
        const params = signature.getParameters().map((p) => {
          const node = p.getDeclarations()?.[0];
          const rest = node?.dotDotDotToken ? '...' : '';
          const may = node?.questionToken || node?.initializer ? '?' : '';
          const name = p.getName().startsWith('__') ? 'options' : p.getName();
          return `${rest}${name}${may}: ${write(checker.getTypeOfSymbolAtLocation(p, decl), decl, node?.type)}`;
        });
        return `${item.name}${generics(signature.getDeclaration())}(${params.join(', ')}) => ${write(signature.getReturnType(), decl, signature.getDeclaration()?.type)}`;
      })
      .join('\n');
  };

  const byImport = new Map();
  for (const item of items) {
    if (item.kind === 'type') continue;
    const decl = item.symbol.getDeclarations()[0];
    const code =
      item.kind === 'component' ? component(item, decl)
      : item.kind === 'class' ? `class ${item.name} { … }`
      : checker.getTypeOfSymbolAtLocation(item.symbol, decl).getCallSignatures().length ? callable(item, decl)
      : `${item.name}: ${write(checker.getTypeOfSymbolAtLocation(item.symbol, decl), decl)}`;
    const group = byImport.get(item.import) ?? [];
    group.push({ name: item.name, code });
    byImport.set(item.import, group);
  }

  const body = [];
  for (const [path, group] of [...byImport].sort((a, b) => a[0].localeCompare(b[0]))) {
    body.push(`## ${path}`, '', '```ts');
    for (const entry of group.sort((a, b) => a.name.localeCompare(b.name))) {
      body.push(entry.code);
    }
    body.push('```', '');
  }

  const head = [];
  for (const [i, family] of SHARED.entries()) {
    if (shared[i].size) head.push(`- ${family.title}: \`${[...shared[i].values()].join('; ')}\`. ${family.note}`);
  }

  // The types named above, then the types those name, each written once.
  const types = [];
  const shown = new Set();
  for (let i = 0; i < wanted.length; i++) {
    const name = wanted[i];
    const node = declared.get(name);
    // a component's own props are on its line; other types ending in Props, such as FieldProps, are written out
    const componentProps = name.endsWith('Props') && items.some((item) => item.kind === 'component' && `${item.name}Props` === name);
    if (shown.has(name) || UNLISTED.has(name) || componentProps || /(Part|Labels)$/.test(name) || SHARED.some((s) => s.of.includes(name))) continue;
    shown.add(name);
    const label = name + generics(node);
    const type = checker.getTypeAtLocation(node);
    if (ts.isTypeAliasDeclaration(node) && !ts.isTypeLiteralNode(node.type) && !ts.isIntersectionTypeNode(node.type)) {
      const text = clean(node.type.getText().replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ')).replace(/^\| /, '');
      for (const [word] of text.matchAll(/\b[A-Z][A-Za-z0-9]*\b/g)) want(word);
      types.push(`${label} = ${text}`);
      continue;
    }
    const members = checker.getPropertiesOfType(type).filter((p) => !fromLibrary(p) && !p.getName().startsWith('~') && !p.getName().startsWith('__'));
    if (!members.length || members.length > MAX_MEMBERS) continue;
    const list = members.filter((p) => !(p.getDeclarations() ?? []).some((d) => ts.getJSDocTags(d).some((t) => t.tagName.text === 'internal') || /@internal/.test(d.getFullText().slice(0, d.getLeadingTriviaWidth()))));
    types.push(`${label} = { ${list.map((p) => member(p, node)).join('; ')} }`);
  }

  const notes = ['Search for the export name, then its named types. `?` marks optional parameters and props.'];
  if (items.some((item) => item.kind === 'class')) notes.push("A class's members are in `docs/spec.json`, and in the MCP server's `get_signature`.");
  if (body.join('\n').includes('Path<')) notes.push("`Path<T>` is a dotted field path, such as `'lines.0.amount'`, checked against `T`.");
  if (pkg.name !== '@koiwu/react-hooklink') notes.push("A type from another Hooklink package is in that package's `docs/api.md`.");
  const out = [
    '<!-- Generated by scripts/api-doc.mjs when the package is built. Do not edit. -->',
    '',
    `# ${pkg.name} API`,
    '',
    notes.join(' '),
    '',
    ...(head.length ? [...head, ''] : []),
    ...body,
  ];
  if (types.length) out.push('## Types named above', '', '```ts', ...types, '```', '');
  return out.join('\n');
}
