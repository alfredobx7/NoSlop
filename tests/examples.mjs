const FAKE_TOKEN = ['ghp', 'x7Kq2mZ9vT4bN8cR1wL5sD3fG6hJ0pYaUeQi'].join('_');
const FAKE_PASSWORD = ['hunter2', 'hunter2'].join('');
const COMMENT_HELP = /rename|clear/i;
const TIMER_HELP = /instead/i;

const comment = (name, file, code) => ({ name, file, code, tool: 'ast-grep', rule: 'no-comments', says: COMMENT_HELP });
const timer = (name, file, code) => ({ name, file, code, tool: 'biome', rule: 'plugin', says: TIMER_HELP });
const effect = (name, file, code) => ({ name, file, code, tool: 'biome', rule: 'plugin', says: /useEffect/ });
const python = (name, file, rule, code, says) => ({ name, file, code, tool: 'ruff', rule, says });
const web = (name, file, rule, code) => ({ name, file, code, tool: 'biome', rule });

export const STOPPED = [
  comment('a line comment in JavaScript', 'comments/line.js', '// adds one\nexport const a = 1;\n'),
  comment('a comment in a module file', 'comments/module.mjs', 'export const a = 1; // trailing\n'),
  comment('a block comment in TypeScript', 'comments/block.ts', '/* adds one */\nexport const a: number = 1;\n'),
  comment('a doc comment in TypeScript', 'comments/doc.ts', '/** Adds one. */\nexport const b: number = 1;\n'),
  comment('a comment inside JSX', 'comments/view.jsx', 'export const View = () => <p>{/* title */}Hi</p>;\n'),
  comment('a comment in TSX', 'comments/view.tsx', '// view\nexport const size: number = 1;\n'),
  comment('a comment in Python', 'comments/plain.py', '# adds one\nA = 1\n'),
  comment('a comment in CSS', 'comments/plain.css', '/* blue */\na { color: blue; }\n'),
  comment(
    'a comment in HTML',
    'comments/plain.html',
    '<!doctype html>\n<html lang="en"><head><title>Hi</title></head><body><!-- header --><p>Hi</p></body></html>\n',
  ),
  comment(
    'a comment in a script inside HTML',
    'comments/script.html',
    '<!doctype html>\n<html lang="en"><head><title>Hi</title></head><body><script>\n// start\nconsole.log(1);\n</script></body></html>\n',
  ),
  comment(
    'a shortcut note',
    'comments/shortcut.js',
    '// shortcut: one user only, replace when there are more\nexport const a = 1;\n',
  ),
  comment('WHY without a link', 'comments/why.js', '// WHY: it felt right\nexport const a = 1;\n'),
  comment(
    'WHY with only a link',
    'comments/why-link.js',
    '// WHY: https://example.com/issues/1\nexport const a = 1;\n',
  ),
  comment(
    'a note that starts with Copyright',
    'comments/copyright.js',
    '// Copyright check happens later\nexport const a = 1;\n',
  ),
  comment('a link without WHY', 'comments/link.py', '# see https://example.com/issues/1\nA = 1\n'),
  comment(
    'a biome suppression',
    'comments/biome-ignore.js',
    '// biome-ignore lint/security/noGlobalEval: WHY: needed https://example.com\neval("1");\n',
  ),
  comment('an ast-grep suppression', 'comments/ast-grep-ignore.js', '// ast-grep-ignore\nexport const a = 1;\n'),
  comment(
    'an ast-grep suppression above a comment',
    'comments/ast-grep-ignore.py',
    '# ast-grep-ignore\n# adds one\nA = 1\n',
  ),
  comment('a TypeScript suppression', 'comments/ts-ignore.ts', '// @ts-ignore\nexport const c: number = "1";\n'),
  comment('a noqa suppression', 'comments/noqa.py', 'A = eval("1")  # noqa: S307\n'),
  comment('a docstring on a module', 'comments/module_doc.py', '"""Adds one."""\nA = 1\n'),
  comment(
    'a docstring on a function',
    'comments/function_doc.py',
    'def add(a):\n    """Adds one."""\n    return a + 1\n',
  ),
  comment('a docstring on a class', 'comments/class_doc.py', 'class A:\n    """Holds one."""\n\n    one = 1\n'),
  { ...timer('setTimeout', 'timers/timeout.js', 'setTimeout(() => start(), 500);\n'), rule: 'plugin' },
  timer('setInterval through window', 'timers/interval.js', 'window.setInterval(start, 500);\n'),
  timer(
    'setTimeout through globalThis inside a promise',
    'timers/sleep.ts',
    'export const sleep = (ms: number) => new Promise((done) => globalThis.setTimeout(done, ms));\n',
  ),
  {
    ...timer(
      'the timers module',
      'timers/module.mjs',
      'import { setTimeout as wait } from "node:timers/promises";\nawait wait(1);\n',
    ),
    rule: 'noRestrictedImports',
  },
  python('time.sleep', 'timers/sleep.py', 'TID251', 'import time\n\ntime.sleep(1)\n', TIMER_HELP),
  python(
    'sleep imported by name',
    'timers/sleep_name.py',
    'TID251',
    'from time import sleep\n\nsleep(1)\n',
    TIMER_HELP,
  ),
  python(
    'asyncio.sleep',
    'timers/sleep_async.py',
    'TID251',
    'import asyncio\n\n\nasync def wait():\n    await asyncio.sleep(1)\n',
    TIMER_HELP,
  ),
  {
    ...effect(
      'useEffect from react',
      'effects/named.jsx',
      'import { useEffect } from "react";\nexport const View = () => { useEffect(() => {}, []); return null; };\n',
    ),
    rule: 'noRestrictedImports',
  },
  {
    ...effect(
      'useEffect under another name',
      'effects/alias.jsx',
      'import { useEffect as run } from "react";\nexport const View = () => { run(() => {}, []); return null; };\n',
    ),
    rule: 'noRestrictedImports',
  },
  effect(
    'React.useEffect',
    'effects/member.jsx',
    'import * as React from "react";\nexport const View = () => { React.useEffect(() => {}, []); return null; };\n',
  ),
  web('eval in JavaScript', 'security/eval.js', 'noGlobalEval', 'eval("1");\n'),
  web(
    'an unused variable in a module',
    'bugs/unused.ts',
    'noUnusedVariables',
    'const left = 1;\nexport const right = 2;\n',
  ),
  web('an undefined variable', 'bugs/undefined.js', 'noUndeclaredVariables', 'console.log(missing);\n'),
  web('a misspelled CSS property', 'bugs/typo.css', 'noUnknownProperty', 'a { colr: red; }\n'),
  web(
    'an image without alt text',
    'accessibility/image.html',
    'useAltText',
    '<!doctype html>\n<html lang="en"><head><title>Hi</title></head><body><img src="a.png"></body></html>\n',
  ),
  python('eval in Python', 'security/evaluate.py', 'S307', 'def run(text):\n    return eval(text)\n'),
  python(
    'a shell command built from text',
    'security/shell.py',
    'S602',
    'import subprocess\n\n\ndef run(text):\n    return subprocess.run("ls " + text, shell=True, check=True)\n',
  ),
  python(
    'SQL built from text',
    'security/sql.py',
    'S608',
    'def find(db, name):\n    return db.execute(f"SELECT * FROM users WHERE name = \'{name}\'")\n',
  ),
  python('an undefined name', 'bugs/undefined.py', 'F821', 'print(missing)\n'),
  python(
    'a mutable default value',
    'bugs/default.py',
    'B006',
    'def add(item, items=[]):\n    items.append(item)\n    return items\n',
  ),
  python(
    'an error that is swallowed',
    'bugs/swallow.py',
    'S110',
    'def run(job):\n    try:\n        job()\n    except Exception:\n        pass\n',
  ),
  {
    name: 'the wrong type in TypeScript',
    file: 'types/wrong.ts',
    tool: 'typescript',
    rule: 'TS2322',
    code: 'export const price: number = "100";\n',
  },
  {
    name: 'a list item that may be missing in TypeScript',
    file: 'types/missing.ts',
    tool: 'typescript',
    rule: 'TS2322',
    code: 'export const first = (list: string[]): string => list[0];\n',
  },
  {
    name: 'the wrong type in Python',
    file: 'types/wrong.py',
    tool: 'pyright',
    rule: 'reportArgumentType',
    code: 'def total(price: int) -> int:\n    return price * 3\n\n\ntotal("100")\n',
  },
  {
    name: 'a variable that may not exist in Python',
    file: 'types/unbound.py',
    tool: 'pyright',
    rule: 'reportPossiblyUnbound',
    code: 'def last(items: list[int]) -> int:\n    for item in items:\n        result = item\n    return result\n',
  },
  {
    name: 'a type error hidden with type: ignore',
    file: 'types/ignored.py',
    tool: 'pyright',
    rule: 'reportAssignmentType',
    code: 'price: int = "100"  # type: ignore\n',
  },
  {
    name: 'a token in a settings file',
    file: 'secrets/settings.json',
    tool: 'gitleaks',
    rule: 'github',
    code: `{ "token": "${FAKE_TOKEN}" }\n`,
  },
  {
    name: 'a password in Python',
    file: 'secrets/login.py',
    tool: 'gitleaks',
    rule: 'password-in-code',
    says: /environment/,
    code: `password = "${FAKE_PASSWORD}"\n`,
  },
  {
    name: 'a password in JavaScript',
    file: 'secrets/login.js',
    tool: 'gitleaks',
    rule: 'password-in-code',
    code: `export const login = { dbPassword: '${FAKE_PASSWORD}' };\n`,
  },
  {
    name: 'a token in code',
    file: 'secrets/client.ts',
    tool: 'gitleaks',
    rule: 'github',
    code: `export const token = "${FAKE_TOKEN}";\n`,
  },
];

const suppression = (name, file, code) => ({
  name,
  file,
  code,
  tool: 'gitleaks',
  rule: 'check-suppression',
  says: /fix the code/i,
});
const secret = (name, file, code) => ({ name, file, code, tool: 'gitleaks', rule: 'password-in-code' });

STOPPED.push(
  suppression(
    'an ast-grep suppression for a whole file',
    'comments/whole-file.js',
    '// ast-grep-ignore\n\n// adds one\nexport const a = 1;\n',
  ),
  suppression(
    'an ast-grep suppression at the end of a line',
    'comments/trailing.py',
    'A = 1  # ast-grep-ignore adds one\n',
  ),
  comment('a suppression dressed as a license', 'comments/license.py', '# Copyright 2026 # pyright: ignore\nA = 1\n'),
  comment(
    'a suppression dressed as WHY',
    'comments/why-noqa.py',
    '# WHY: needed, see https://example.com/issues/1 # type: ignore\nA = 1\n',
  ),
  comment(
    'WHY with one word and a link',
    'comments/why-see.js',
    '// WHY: see https://example.com/issues/1\nexport const a = 1;\n',
  ),
  comment('WHY without a real link', 'comments/why-empty.py', '# WHY: it was needed https://\nA = 1\n'),
  comment(
    'WHY with more lines below',
    'comments/why-long.css',
    '/* WHY: Safari needs this, see https://example.com/issues/1\n   and here is a long story */\na { color: red; }\n',
  ),
  comment(
    'a prettier suppression dressed as WHY',
    'comments/why-prettier.ts',
    '// WHY: it is needed, see https://example.com prettier-ignore\nexport const f: number = 1;\n',
  ),
  comment('a docstring in two parts', 'comments/joined_doc.py', 'def add(a):\n    "Adds " "one."\n    return a + 1\n'),
  {
    ...timer('a timer under another name', 'timers/alias.js', 'const later = setTimeout;\nlater(start, 1);\n'),
    rule: 'plugin',
  },
  { ...timer('setImmediate', 'timers/immediate.js', 'setImmediate(() => 1);\n'), rule: 'plugin' },
  ...['timers', 'node:timers', 'timers/promises'].map((name, index) => ({
    ...timer(
      `the module ${name}`,
      `timers/module-${index}.mjs`,
      `import * as clock from "${name}";\nconsole.log(clock);\n`,
    ),
    rule: 'noRestrictedImports',
  })),
  ...[
    ['threading.Timer', 'import threading\n\nthreading.Timer(1, print).start()\n'],
    ['anyio.sleep', 'import anyio\n\n\nasync def wait():\n    await anyio.sleep(1)\n'],
    ['trio.sleep', 'import trio\n\n\nasync def wait():\n    await trio.sleep(1)\n'],
  ].map(([name, code], index) => python(name, `timers/other_${index}.py`, 'TID251', code, TIMER_HELP)),
  effect(
    'useEffect through a default import with another name',
    'effects/default.jsx',
    'import R from "react";\nexport const View = () => { R.useEffect(() => {}, []); return null; };\n',
  ),
  effect(
    'useEffect taken out of React',
    'effects/taken.jsx',
    'import React from "react";\nconst { useEffect } = React;\nexport const View = () => { useEffect(() => {}, []); return null; };\n',
  ),
  effect(
    'useLayoutEffect',
    'effects/layout.jsx',
    'import React from "react";\nexport const View = () => { React.useLayoutEffect(() => {}, []); return null; };\n',
  ),
  effect(
    'useEffect under a new name',
    'effects/renamed.jsx',
    'import React from "react";\nconst run = React.useEffect;\nexport const View = () => { run(() => {}, []); return null; };\n',
  ),
  timer('setTimeout through self', 'timers/self.js', 'self.setTimeout(() => 1, 5);\n'),
  timer('setTimeout through global', 'timers/global.js', 'global.setTimeout(() => 1, 5);\n'),
  python('os.system', 'security/system.py', 'S605', 'import os\n\n\ndef run(text):\n    os.system("ls " + text)\n'),
  python(
    'an error that is skipped in a loop',
    'bugs/skip.py',
    'S112',
    'def run(jobs):\n    for job in jobs:\n        try:\n            job()\n        except Exception:\n            continue\n',
  ),
  python('exec', 'security/execute.py', 'S102', 'def run(text):\n    exec(text)\n'),
  python(
    'a request without certificate check',
    'security/request.py',
    'S501',
    'import requests\n\n\ndef read(url):\n    return requests.get(url, verify=False, timeout=5)\n',
  ),
  python(
    'unsafe YAML',
    'security/settings_file.py',
    'S506',
    'import yaml\n\n\ndef read(text):\n    return yaml.load(text, Loader=yaml.Loader)\n',
  ),
  python(
    'an except that catches everything',
    'bugs/bare.py',
    'E722',
    'def run(job):\n    try:\n        job()\n    except:\n        raise ValueError from None\n',
  ),
  python('a type compared with ==', 'bugs/kind.py', 'E721', 'def same(a, b):\n    return type(a) == type(b)\n'),
  python('return in __init__', 'bugs/init.py', 'PLE0101', 'class A:\n    def __init__(self):\n        return 1\n'),
  {
    name: 'an override that is not marked',
    file: 'types/override.ts',
    tool: 'typescript',
    rule: 'TS4114',
    code: 'class A { run() { return 1; } }\nexport class B extends A { run() { return 2; } }\n',
  },
  secret('a password with a type', 'secrets/typed.ts', `export const password: string = "${FAKE_PASSWORD}";\n`),
  secret('a password in backticks', 'secrets/backtick.js', `export const password = \`${FAKE_PASSWORD}\`;\n`),
  secret('a password set by key', 'secrets/key.py', `config = {}\nconfig["password"] = "${FAKE_PASSWORD}"\n`),
  secret('a password with a number in its name', 'secrets/second.py', `password2 = "${FAKE_PASSWORD}"\n`),
  secret('a password for production', 'secrets/production.py', `DB_PASSWORD_PROD = "${FAKE_PASSWORD}"\n`),
  {
    ...secret(
      'a password in an address without a user',
      'secrets/redis.py',
      `URL = "redis://:${FAKE_PASSWORD}@cache.company.se"\n`,
    ),
    rule: 'password-in-address',
  },
  {
    ...secret(
      'a password in a database address',
      'secrets/database.py',
      `URL = "postgres://admin:${FAKE_PASSWORD}@db.company.se/app"\n`,
    ),
    rule: 'password-in-address',
  },
);

export const WARNED = [
  {
    name: 'a reusable label',
    file: 'style/reusable.jsx',
    rule: 'noLabelWithoutControl',
    code: 'export const Label = ({ children }) => <label>{children}</label>;\n',
  },
  {
    name: 'a label without a form field',
    file: 'style/label.jsx',
    rule: 'noLabelWithoutControl',
    code: 'export const Field = () => <label>Name</label>;\n',
  },
  {
    name: 'a name from another script in HTML',
    file: 'style/script.html',
    rule: 'noUndeclaredVariables',
    code: '<!doctype html>\n<html lang="en"><head><title>Hi</title></head><body><script>chart();</script></body></html>\n',
  },
  {
    name: 'an assignment inside a condition',
    file: 'style/assign.js',
    rule: 'noAssignInExpressions',
    code: 'export const read = (next) => {\n  let item;\n  while ((item = next())) console.log(item);\n};\n',
  },
  {
    name: 'text joined with plus',
    file: 'style/template.js',
    rule: 'useTemplate',
    code: 'export const greet = (name) => "Hi " + name + "!";\n',
  },
  {
    name: 'a function that only another script uses',
    file: 'scripts/chart.js',
    rule: 'noUnusedVariables',
    code: 'function chart() {\n  return 1;\n}\n',
  },
  {
    name: 'a forEach that returns a value',
    file: 'style/each.js',
    rule: 'useIterableCallbackReturn',
    code: 'export const draw = (pen, dots) => dots.forEach((dot) => pen.lineTo(dot));\n',
  },
  {
    name: 'a button without a type',
    file: 'style/button.html',
    rule: 'useButtonType',
    code: '<!doctype html>\n<html lang="en"><head><title>Hi</title></head><body><button>Go</button></body></html>\n',
  },
];

export const CLEAN_FILES = {
  'clean/browser.spec.js': 'import { test } from "@playwright/test";\n\ntest.setTimeout(60000);\n',
  'clean/socket.mjs': 'import { connect } from "node:net";\n\nconnect(80).setTimeout(3000);\n',
  'clean/sum.test.js': 'describe("sum", () => {\n  it("adds", () => expect(1 + 1).toBe(2));\n});\n',
  'clean/login.test.js': `export const login = { password: "${FAKE_PASSWORD}" };\n`,
  'clean/api.py':
    'from fastapi import Depends, FastAPI, File, Query\n\napp = FastAPI()\n\n\ndef database():\n    return 1\n\n\n@app.get("/")\ndef index(db=Depends(database), page=Query(1), upload=File(None)):\n    return db, page, upload\n',
  'fastapi/__init__.py':
    'from typing import Any\n\nDepends: Any = None\nFile: Any = None\nQuery: Any = None\nFastAPI: Any = None\n',
  'clean/package/__init__.py': 'from .core import run\n',
  'clean/package/core.py': 'def run() -> int:\n    return 1\n',
  'clean/routes.js': 'export const routes = { resetPassword: "/api/v1/reset-password" };\n',
  'clean/local.py': 'URL = "postgres://postgres:postgres123@localhost:5432/app"\nprint(URL)\n',
  'clean/theme.css': '@import "tailwindcss";\n\n@theme {\n  --color-brand: #fff;\n}\n\n.card {\n  @apply p-4;\n}\n',
  'clean/form.jsx':
    'import { Input } from "./input";\n\nexport const Form = () => (\n  <label>\n    Name <Input />\n  </label>\n);\n',
  'clean/input.jsx': 'export const Input = () => <input name="name" />;\n',
  'clean/styled.ts': 'import "./theme.css";\n\nexport const styled = true;\n',
  'clean/card.module.css': ':global(.dark) .card {\n  color: red;\n}\n',
  'clean/tailwind.css': '@tailwind base;\n\n.card {\n  color: theme("colors.red.500");\n}\n',
  'README.md': 'Use `postgres://user:pass@host/app`. Never write `ast-grep-ignore`.\n',
  'compose.yml': 'services:\n  app:\n    environment:\n      URL: postgres://postgres:postgres@database/app\n',
  'clean/env.d.ts': '/// <reference types="vite/client" />\ndeclare const Bun: { version: string };\n',
  'clean/header.js': '/*\n * Copyright 2026 Example\n */\nexport const a = 1;\n',
  'dist/bundle.js': '// bundled\nvar x = eval("1");\n',
  '.next/server.js': '// generated\nvar x = eval("1");\n',
  '.venv/lib/tool.py': '# generated\nprint(missing)\n',
  'clean/math.js':
    '#!/usr/bin/env node\n// WHY: the browser drops this event, see https://example.com/issues/1\nexport const add = (a, b) => a + b;\nconsole.log(add(1, 2));\n',
  'clean/url.ts': 'export const address: string = "https://example.com/#top";\n',
  'clean/view.jsx':
    'import { useState } from "react";\n\nexport function Counter() {\n  const [count, setCount] = useState(0);\n  return (\n    <button type="button" onClick={() => setCount(count + 1)}>\n      {count}\n    </button>\n  );\n}\n',
  'clean/license.css': '/*! SPDX-License-Identifier: MIT */\n.card {\n  color: #fff;\n}\n',
  'clean/licensed.mjs': '/** @license MIT */\nexport const a = 1;\n',
  'clean/owner.py': '# Copyright Example AB 2026\nA = 1\n',
  'clean/license.js': '// Copyright 2026 Example\nexport const a = 1;\n',
  'clean/page.html':
    '<!doctype html>\n<!-- WHY: an old browser needs this, see https://example.com/issues/1 -->\n<html lang="en">\n  <head>\n    <title>Hi</title>\n  </head>\n  <body>\n    <img src="a.png" alt="A cat">\n  </body>\n</html>\n',
  'clean/tool.py':
    '#!/usr/bin/env python3\n# WHY: the API answers 200 on errors, see https://example.com/issues/1\nimport os\n\nTEXT = """a # b"""\n\n\ndef add(a: int, b: int) -> int:\n    return a + b\n\n\nprint(add(1, 2), os.name, TEXT)\n',
  'clean/names.py':
    'TOKEN_SCHEMA = "tokens-v2.json"\nSECRET_NAME = "KEY"\nPASSWORD_FIELD = "password"\nprint(TOKEN_SCHEMA, SECRET_NAME, PASSWORD_FIELD)\n',
  'clean/login.js':
    'export const password = process.env.DB_PASSWORD2;\nexport const example = { password: "changeme123456" };\n',
  'clean/runtime.ts': 'export const version: string = Bun.version;\n',
  'clean/test_tool.py': 'def test_add():\n    assert 1 + 1 == 2\n',
};
