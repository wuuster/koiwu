// Reads the code in an answer with a real parser, to tell what it says Hooklink has from what the example defines itself.
import { parse, parseExpression, type ParserOptions } from '@babel/parser';

export interface CodeNames {
  /** Names the code takes to exist without defining them: hooks, components and what it imports from Hooklink. */
  api: Set<string>;
  /** Options, props and results of Hooklink's own hooks and components. */
  options: Set<string>;
  /** Everything the example names itself, such as a variable for the visitor's own text. */
  own: Set<string>;
}

interface Node {
  type: string;
  [key: string]: unknown;
}
const OPTIONS: ParserOptions = { sourceType: 'module', plugins: ['jsx', 'typescript'], allowReturnOutsideFunction: true, allowAwaitOutsideFunction: true, errorRecovery: true };
const isNode = (value: unknown): value is Node => typeof value === 'object' && value !== null && typeof (value as Node).type === 'string';
const isApiName = (name: string) => /^use[A-Z]/.test(name);
const isComponent = (name: string) => /^[A-Z]/.test(name);
const PACKAGE = /koiwu|hooklink/i;

/** What any element can have. `on…` is limited to the browser's events, because a made-up callback is a made-up prop. */
const COMMON = /^(?:key|ref|id|className|style|children|title|role|tabIndex|hidden|disabled|htmlFor|href|src|alt|type|name|value|checked|placeholder|autoComplete|autoFocus|required|readOnly|min|max|step|rows|cols|(?:aria|data)-[\w-]+|on(?:Change|Input|Click|DoubleClick|Submit|Reset|Blur|Focus|KeyDown|KeyUp|Scroll|Paste|Copy|Pointer\w+|Mouse\w+|Touch\w+))$/;

/** The code as a tree, or null when it is not JavaScript even as a fragment. */
function tree(source: string): Node | null {
  for (const attempt of [() => parse(source, OPTIONS), () => parseExpression(source, OPTIONS), () => parse(`<>${source}</>`, OPTIONS)]) {
    try {
      return attempt() as unknown as Node;
    } catch {
      // The next way may fit.
    }
  }
  return null;
}

/** The names a pattern gives to what it takes apart, and the keys it takes. */
function bind(pattern: unknown, own: Set<string>, keys?: Set<string>): void {
  if (!isNode(pattern)) return;
  if (pattern.type === 'Identifier') own.add(pattern['name'] as string);
  else if (pattern.type === 'ObjectPattern') {
    for (const one of pattern['properties'] as Node[]) {
      if (one.type === 'RestElement') bind(one['argument'], own);
      else {
        const key = one['key'] as Node;
        if (!one['computed'] && key.type === 'Identifier') keys?.add(key['name'] as string);
        bind(one['value'], own);
      }
    }
  } else if (pattern.type === 'ArrayPattern') for (const one of pattern['elements'] as unknown[]) bind(one, own);
  else if (pattern.type === 'AssignmentPattern') bind(pattern['left'], own);
  else if (pattern.type === 'RestElement') bind(pattern['argument'], own);
}

/**
 * The names in a piece of code, or null when it can't be read. `takesOptions` says whether a Hooklink function's first
 * argument is its options. Where it is not, such as the values in useObjectState, the keys are the visitor's own.
 */
export function namesInCode(source: string, takesOptions: (name: string) => boolean): CodeNames | null {
  const root = tree(source);
  if (!root) return null;
  const nodes: Node[] = [];
  const visit = (value: unknown): void => {
    if (Array.isArray(value)) value.forEach(visit);
    else if (isNode(value)) {
      nodes.push(value);
      // Comments are not code: nothing in one defines or uses a name.
      for (const [key, child] of Object.entries(value)) if (!/comments$/i.test(key) && key !== 'loc' && key !== 'tokens' && key !== 'errors') visit(child);
    }
  };
  visit(root);

  const api = new Set<string>();
  const options = new Set<string>();
  const own = new Set<string>();
  /** Local names for what comes from Hooklink, with the name it has there. */
  const imported = new Map<string, string>();
  const spaces = new Set<string>();

  for (const node of nodes) {
    if (node.type === 'ImportDeclaration') {
      const from = (node['source'] as Node)['value'] as string;
      const ours = PACKAGE.test(from);
      if (ours) api.add(from);
      for (const one of node['specifiers'] as Node[]) {
        const local = (one['local'] as Node)['name'] as string;
        if (!ours) own.add(local);
        else if (one.type === 'ImportSpecifier') {
          const there = one['imported'] as Node;
          const name = (there['name'] ?? there['value']) as string;
          api.add(name);
          imported.set(local, name);
        } else spaces.add(local);
      }
    } else if (node.type === 'VariableDeclarator') bind(node['id'], own);
    else if (/^(?:FunctionDeclaration|FunctionExpression|ArrowFunctionExpression|ObjectMethod|ClassMethod)$/.test(node.type)) {
      bind(node['id'], own);
      for (const one of node['params'] as unknown[]) bind(one, own);
    } else if (/^(?:ClassDeclaration|TSTypeAliasDeclaration|TSInterfaceDeclaration|TSEnumDeclaration)$/.test(node.type)) bind(node['id'], own);
    else if (node.type === 'CatchClause') bind(node['param'], own);
  }

  /** The name Hooklink has for something the code uses, or null when it is the example's own or another package's. */
  const ours = (callee: unknown): string | null => {
    if (!isNode(callee)) return null;
    if (callee.type === 'Identifier' || callee.type === 'JSXIdentifier') {
      const name = callee['name'] as string;
      if (imported.has(name)) return imported.get(name)!;
      return own.has(name) ? null : isApiName(name) || (callee.type === 'JSXIdentifier' && isComponent(name)) ? name : null;
    }
    if (callee.type === 'MemberExpression' || callee.type === 'JSXMemberExpression') {
      const object = callee['object'] as Node;
      const property = callee['property'] as Node;
      if (spaces.has(object['name'] as string)) return property['name'] as string;
    }
    return null;
  };
  const keysOf = (value: unknown) => {
    if (isNode(value) && value.type === 'ObjectExpression') for (const one of value['properties'] as Node[]) {
      const key = one['key'] as Node | undefined;
      if (key && !one['computed'] && (key.type === 'Identifier' || key.type === 'StringLiteral')) options.add((key['name'] ?? key['value']) as string);
    }
  };

  for (const node of nodes) {
    if (node.type === 'CallExpression' || node.type === 'NewExpression') {
      const name = ours(node['callee']);
      if (name) {
        api.add(name);
        (node['arguments'] as unknown[]).forEach((one, i) => { if (i > 0 || takesOptions(name)) keysOf(one); });
      }
    } else if (node.type === 'VariableDeclarator') {
      const init = node['init'];
      if (isNode(init) && init.type === 'CallExpression' && ours(init['callee'])) bind(node['id'], new Set(), options);
    } else if (node.type === 'JSXOpeningElement') {
      const name = ours(node['name']);
      if (name) {
        api.add(name);
        for (const one of node['attributes'] as Node[]) {
          const key = one.type === 'JSXAttribute' ? ((one['name'] as Node)['name'] as unknown) : null;
          if (typeof key === 'string' && !COMMON.test(key)) options.add(key);
        }
      }
    } else if (node.type === 'Identifier') {
      const name = node['name'] as string;
      if (isApiName(name) && !own.has(name) && !imported.has(name)) api.add(name);
    }
  }
  // What the example uses without defining, such as the visitor's own fetch function, is the example's too.
  for (const node of nodes) if (node.type === 'Identifier' && !api.has(node['name'] as string) && !options.has(node['name'] as string)) own.add(node['name'] as string);
  return { api, options, own };
}
