import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { describeEnvironment } from '../skills/noslop-setup/scripts/environment.mjs';
import { findTools } from '../skills/noslop-setup/templates/shared/checks/environment/tools/find-tools.mjs';

function look(files) {
  const [here, missing] = describeEnvironment(Object.keys(files), (file) => files[file])
    .join('\n')
    .split('\n\n');
  return { here, missing };
}

const packageWith = (content) => ({ 'package.json': JSON.stringify(content), 'src/a.ts': '' });

describe('what the project already has', () => {
  test('is found in settings files, package.json and commands', () => {
    const { here, missing } = look({
      ...packageWith({
        prettier: {},
        devDependencies: { eslint: '9', typescript: '5' },
        scripts: { test: 'vitest run' },
      }),
      '.github/workflows/ci.yml': 'run: gitleaks dir .\n',
      '.husky/pre-commit': 'npm test\n',
    });
    assert.match(here, /Lint, JavaScript and TypeScript: ESLint \(package\.json\)/);
    assert.match(here, /Formatting, [^:]*: Prettier \(package\.json\)/);
    assert.match(here, /Types, TypeScript: TypeScript/);
    assert.match(here, /Tests, [^:]*: Vitest/);
    assert.match(here, /secrets: gitleaks \(\.github\/workflows\/ci\.yml\)/);
    assert.match(here, /Git hooks: Husky/);
    assert.match(here, /Checks on a server: GitHub Actions/);
    assert.match(missing, /Rule against comments: ast-grep/);
    assert.doesNotMatch(missing, /Lint|Formatting|Types|Tests|secrets/);
  });

  test('is found in Python projects', () => {
    const { here, missing } = look({
      'a.py': '',
      'pyproject.toml':
        '[project]\ndependencies = ["flask"]\n[dependency-groups]\ndev = ["pytest>=8", "mypy"]\n[tool.black]\nline-length = 90\n',
      'requirements-dev.txt': 'flake8==7.0\n',
    });
    assert.match(here, /Lint, Python: Flake8/);
    assert.match(here, /Formatting, Python: Black/);
    assert.match(here, /Types, Python: mypy/);
    assert.match(here, /Tests, Python: pytest/);
    assert.doesNotMatch(`${here}${missing}`, /TypeScript|JavaScript/);
  });

  test('does not include a formatter that is only installed for linting', () => {
    const { here, missing } = look({ ...packageWith({ scripts: { lint: 'biome lint .' } }), 'biome.json': '{}' });
    assert.match(here, /Lint, [^:]*: Biome/);
    assert.match(missing, /Formatting, [^:]*: Biome/);
  });

  test('is found in setup.cfg, in a requirements folder and in pre-commit', () => {
    const { here } = look({
      'a.py': '',
      'setup.cfg': '[flake8]\nmax = 1\n[tool:pytest]\nx = 1\n',
      'requirements/dev.txt': 'mypy==1\n',
      '.pre-commit-config.yaml': '  - id: ruff\n  - id: ruff-format\n',
    });
    assert.match(here, /Lint, Python: Ruff \([^)]*\), Flake8 \(setup\.cfg\)/);
    assert.match(here, /Formatting, Python: Ruff/);
    assert.match(here, /Types, Python: mypy/);
    assert.match(here, /Tests, Python: pytest/);
  });

  test('does not include a formatter that is turned off or is only a value', () => {
    assert.match(
      look({
        ...packageWith({ scripts: { lint: 'biome check .' } }),
        'biome.json': '{ "formatter": { "enabled": false } }',
      }).missing,
      /Formatting, [^:]*: Biome/,
    );
    assert.doesNotMatch(look({ 'a.py': '', 'pyproject.toml': '[tool.isort]\nprofile = "black"\n' }).here, /Black/);
    assert.match(
      look({ 'a.py': '', 'pyproject.toml': '[tool.poetry.group.dev.dependencies]\nblack = "^24"\n' }).here,
      /Black/,
    );
  });

  test('has a lint area for a project with only HTML', () => {
    assert.match(look({ 'index.html': '' }).missing, /Lint, HTML: Biome/);
  });

  test('does not include what is only named in a comment or in a longer name', () => {
    const { here } = look({
      'a.py': '',
      'requirements.txt': '# pytest\npytest-cov==5\nblack-box==1\n',
      '.github/workflows/ci.yml': '# gitleaks is not used\nrun: true\n',
    });
    assert.doesNotMatch(here, /pytest|Black|gitleaks/);
  });
});

test('a package.json that cannot be read or has an odd shape does not stop the list', () => {
  for (const text of ['{ broken', '[]', 'null', '{ "scripts": null, "devDependencies": [] }']) {
    assert.match(look({ 'package.json': text, 'a.js': '' }).missing, /Lint, JavaScript and TypeScript: Biome/);
  }
});

test('a tool that only the settings of the checks start is found there', () => {
  const lintToolsWith = (commands) =>
    findTools(['src/a.mjs'], () => '', commands).find(({ name }) => name === 'Lint, JavaScript and TypeScript').found;
  const inSettings = lintToolsWith([{ file: 'checks/settings.json', text: 'npx eslint .' }]);
  assert.deepEqual(
    inSettings.map(({ name, places }) => [name, places]),
    [['ESLint', ['checks/settings.json']]],
  );
  assert.deepEqual(lintToolsWith([]), []);
});
