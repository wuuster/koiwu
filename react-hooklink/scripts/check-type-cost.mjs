// The typed paths of the form hooks must stay cheap for TypeScript. This compiles three large
// forms against the built package and fails if they stop compiling or the compiler does much more
// work than measured (the budgets are about twice the measured counts, which do not vary between
// runs the way times do). Run `npm run build` first.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const ts = createRequire(import.meta.url)('typescript');
const head = `import { useForm, useField, useFieldArray, useWatch } from '@koiwu/react-hooklink';\n`;

const keys = (count, prefix, type) => Array.from({ length: count }, (_, i) => `${prefix}${i}: ${type}`).join('; ');

const cases = [
  {
    name: '1,000 flat fields',
    budget: 17_000, // measured 8,548
    code: `type T = { ${keys(1000, 'f', 'string')} };
export function A() {
  const f = useForm<T>({ initialValues: {} as T });
  f.field('f0'); f.field('f999'); f.getValue('f500'); f.setValue('f1', 'x');
  useField(f, 'f999'); useWatch(f, 'f500');
}`,
  },
  {
    name: '20 sections with lists, 4 levels deep',
    budget: 130_000, // measured 63,894
    code: `type T = { ${Array.from({ length: 20 }, (_, i) => `s${i}: { ${keys(10, 'a', 'string')}; rows: { ${keys(5, 'r', 'number')}; meta: { x: string; y: string } }[] }`).join('; ')} };
export function A() {
  const f = useForm<T>({ initialValues: {} as T });
  f.field('s7.a3'); f.field('s19.rows.0.r4'); f.field('s3.rows.12.meta.x'); f.getValue('s10.rows.2.meta.y');
  useField(f, 's5.rows.1.r2'); useFieldArray(f, 's9.rows'); useWatch(f, 's2');
}`,
  },
  {
    name: '5,000 fields in 100 sections',
    budget: 80_000, // measured 39,630
    code: `type T = { ${Array.from({ length: 100 }, (_, i) => `s${i}: { ${keys(50, 'a', 'string')} }`).join('; ')} };
export function A() {
  const f = useForm<T>({ initialValues: {} as T });
  f.field('s7.a3'); f.field('s99.a49'); f.getValue('s50.a25'); useField(f, 's5.a1'); useWatch(f, 's2');
}`,
  },
  {
    name: 'a recursive type',
    budget: 9_000, // measured 4,124
    code: `type N = { title: string; tags: string[]; children: N[] };
export function A() {
  const f = useForm<N>({ initialValues: {} as N });
  f.field('children.0.children.1.title'); f.getValue('children.0.tags.2'); useFieldArray(f, 'children.0.children');
}`,
  },
];

const options = {
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  jsx: ts.JsxEmit.ReactJSX,
  strict: true,
  noUncheckedIndexedAccess: true,
  skipLibCheck: true,
  noEmit: true,
  types: [],
};

const problems = [];
for (const { name, budget, code } of cases) {
  const file = `${root}.type-cost/case.tsx`;
  const host = ts.createCompilerHost(options);
  const read = host.getSourceFile.bind(host);
  host.getSourceFile = (path, ...rest) => (path === file ? ts.createSourceFile(path, head + code, options.target, true, ts.ScriptKind.TSX) : read(path, ...rest));
  const fileExists = host.fileExists.bind(host);
  host.fileExists = (path) => path === file || fileExists(path);
  const program = ts.createProgram([file], options, host);
  const errors = ts.getPreEmitDiagnostics(program).filter((d) => d.category === ts.DiagnosticCategory.Error);
  const used = program.getTypeChecker().getInstantiationCount();
  const flag = errors.length > 0 ? 'DOES NOT COMPILE' : used > budget ? 'OVER BUDGET' : 'ok';
  console.log(`${name.padEnd(40)} ${String(used).padStart(8)} instantiations (budget ${budget}) ${flag}`);
  for (const error of errors.slice(0, 3)) console.error(ts.flattenDiagnosticMessageText(error.messageText, '\n'));
  if (flag !== 'ok') problems.push(`${name}: ${flag}`);
}
if (problems.length > 0) {
  console.error(`\n${problems.join('\n')}`);
  process.exitCode = 1;
}
