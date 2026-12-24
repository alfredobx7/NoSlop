import assert from 'node:assert/strict';
import { SampleProject } from './sample-project.mjs';

export const OLD_CODE = '// an old comment\nexport const add = (a, b) => a + b;\n';
export const ADD_TEST =
  'import assert from "node:assert/strict";\nimport { test } from "node:test";\nimport { add } from "../src/add.js";\n\ntest("adds", () => assert.equal(add(1, 2), 3));\n';
export const DOUBLE = 'export const double = (a) => a * 2;\n';
export const DOUBLE_TEST =
  'import assert from "node:assert/strict";\nimport { test } from "node:test";\nimport { double } from "../src/double.js";\n\ntest("doubles", () => assert.equal(double(2), 4));\n';
export const HOLLOW_TEST =
  'import assert from "node:assert/strict";\nimport { test } from "node:test";\n\ntest("doubles", () => assert.ok(true));\n';
export const GOOD_CHANGE = { 'src/double.js': DOUBLE, 'test/double.test.js': DOUBLE_TEST };

export const FAKE_TOKEN = ['ghp', 'x7Kq2mZ9vT4bN8cR1wL5sD3fG6hJ0pYaUeQi'].join('_');
export const SECRET_FILE = { 'src/key.js': `export const token = "${FAKE_TOKEN}";\n` };

export const sampleProject = () => new SampleProject({ 'src/add.js': OLD_CODE, 'test/add.test.js': ADD_TEST });

export const assertGreen = ({ status, output }) => assert.equal(status, 0, output);

export const assertRed = ({ status, output }, reason) => {
  assert.equal(status, 1, output);
  assert.match(output, reason);
};
