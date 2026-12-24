import assert from 'node:assert/strict';
import { test } from 'node:test';
import { importsOf, isAllowed, problemsInPackage } from './check-core-deps.mjs';

const { default: ts } = await import('typescript');

test('only real imports count, not code in a doc comment or a type-only import', () => {
  const text = "/**\n * import { x } from 'left-pad';\n */\nimport { useState } from 'react';\nimport type { Foo } from 'some-types';\nexport { y } from './y';\nconst z = await import('lodash');\n";
  assert.deepEqual(importsOf(ts, 'a.ts', text), ['react', './y', 'lodash']);
});

test('React and the package\'s own files are allowed, nothing else', () => {
  assert.ok(isAllowed('react') && isAllowed('react/jsx-runtime') && isAllowed('./useBoolean'));
  assert.ok(!isAllowed('react-dom') && !isAllowed('lodash') && !isAllowed('@koiwu/react-hooklink-data'));
});

test('package.json may list React as a peer and nothing else', () => {
  assert.deepEqual(problemsInPackage({ peerDependencies: { react: '^19.0.0' }, devDependencies: { vitest: '*' } }), []);
  assert.equal(problemsInPackage({ dependencies: { 'left-pad': '1.0.0' }, peerDependencies: { react: '*', 'react-dom': '*' } }).length, 2);
});
