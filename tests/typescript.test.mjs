import { afterEach, beforeEach, describe, test } from 'node:test';
import { assertGreen, assertRed, sampleProject } from './sample-change.mjs';

const STRICT = { strict: true, composite: true, module: 'esnext', moduleResolution: 'bundler' };
const NO_TEST = ['--no-new-test', 'only types'];
const SPLIT = {
  'tsconfig.json': '{ "files": [], "references": [ /* parts */ { "path": "./lib" }, { "path": "./app" }] }\n',
  'lib/tsconfig.json': JSON.stringify({ compilerOptions: { ...STRICT, outDir: '../dist' }, include: ['.'] }),
  'lib/one.ts': 'export const one = 1;\n',
  'app/tsconfig.json': JSON.stringify({
    compilerOptions: { ...STRICT, outDir: '../dist-app' },
    include: ['.'],
    references: [{ path: '../lib' }],
  }),
  'app/two.ts': 'import { one } from "../lib/one";\n\nexport const two = one + 1;\n',
};

let project;

function startWith(files, tests = { all: 'node --version', file: ['node', '--test'] }) {
  project.git('switch', '--quiet', 'main');
  project.changeSettings({ tools: ['typescript'], tests });
  project.commit('Types', files);
  project.git('switch', '--quiet', '--create', 'types');
}

beforeEach(() => {
  project = sampleProject();
});

afterEach(() => project.remove());

test('a new error behind an old syntax error is not hidden', () => {
  startWith({ 'src/old.ts': 'export const broken = ;\n' });
  project.commit('Wrong type', { 'src/new.ts': 'export const price: number = "100";\n' });
  assertRed(project.check(...NO_TEST), /src\/old\.ts[\s\S]*fix this first/);
});

for (const [name, code] of [
  ['two elements side by side', '<a></a><b></b>'],
  ['an element closed with the wrong name', '<a></b>'],
]) {
  test(`a new error behind ${name} is not hidden`, () => {
    startWith({ 'src/old.tsx': `export const view = ${code};\n` });
    project.commit('Wrong type', { 'src/new.ts': 'export const price: number = "100";\n' });
    assertRed(project.check(...NO_TEST), /src\/old\.tsx[\s\S]*fix this first/);
  });
}

test('an old type error with a number like a syntax error blocks nothing', () => {
  startWith({
    'tsconfig.json':
      '{ "compilerOptions": { "strict": true, "noEmit": true, "module": "esnext", "moduleResolution": "bundler", "verbatimModuleSyntax": true }, "include": ["src"] }\n',
    'src/kind.ts': 'export type Kind = string;\n',
    'src/old.ts': 'import { Kind } from "./kind";\n\nexport const kind: Kind = "a";\n',
  });
  project.commit('Healthy', { 'src/new.ts': 'export const price: number = 100;\n' });
  assertGreen(project.check(...NO_TEST));
  project.commit('Wrong', { 'src/wrong.ts': 'export const wrong: number = "1";\n' });
  assertRed(project.check(...NO_TEST), /src\/wrong\.ts:1\s+TS2322/);
});

describe('a project split in parts', () => {
  test('is really checked, also with comments in tsconfig.json', () => {
    startWith(SPLIT);
    project.commit('Three', { 'app/three.ts': 'export const three: number = 3;\n' });
    assertGreen(project.check(...NO_TEST));
    project.commit('Wrong', { 'app/four.ts': 'export const four: number = "4";\n' });
    assertRed(project.check(...NO_TEST), /app\/four\.ts:1\s+TS2322/);
  });

  test('an old syntax error in one part hides nothing', () => {
    startWith({
      ...SPLIT,
      'lib/broken.ts': 'export const broken = ;\n',
      'app/old.ts': 'export const old: number = "1";\n',
    });
    project.commit('Wrong', { 'lib/wrong.ts': 'export const wrong: number = "2";\n' });
    assertRed(project.check(...NO_TEST), /lib\/broken\.ts[\s\S]*fix this first/);
  });

  test('the build for the check does not change what the tests see', () => {
    const readsOldBuild =
      'import assert from "node:assert/strict";\nimport { test } from "node:test";\nimport { one } from "../dist/one.js";\n\ntest("is one", () => assert.equal(one, 1));\n';
    startWith(
      { ...SPLIT, 'dist/one.js': 'export const one = 0;\n', 'test/one.test.js': readsOldBuild },
      { all: 'node --test test/one.test.js', file: ['node', '--test'] },
    );
    project.commit('Read me', { 'README.md': '# Hi\n' });
    assertRed(project.check(), /is one/);
  });
});
