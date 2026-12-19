export const SETTINGS_FILE = 'checks/settings.json';
export const TOOL_NAMES = ['biome', 'ast-grep', 'typescript', 'pyright', 'ruff', 'gitleaks'];

const DEFAULTS = {
  base: 'origin/main',
  testFiles: '(^|/)(test_[^/]+|[^/]+_test)\\.py$|\\.(test|spec)\\.[cm]?[jt]sx?$',
  codeFiles: '\\.([cm]?[jt]sx?|py|vue|svelte)$',
  settingsFiles: '(^|/)(biome\\.jsonc?|ruff\\.toml|\\.ruff\\.toml|pyproject\\.toml|pyrightconfig\\.json|tsconfig[^/]*\\.json|sgconfig\\.yml|\\.?gitleaks\\.toml|\\.gitleaksignore|eslint\\.config\\.[^/]+)$|^(\\.githooks|\\.github/workflows)/',
  build: null,
  alsoCopy: [],
  openLog: true,
};

const ALWAYS_SETTINGS = new RegExp('(^|/)(\\.gitignore|\\.ignore|\\.gitattributes|pytest\\.ini|tox\\.ini|setup\\.cfg|conftest\\.py|(vitest|jest|vite|playwright)\\.config\\.[^/]+)$|^checks/(?!.*\\.test\\.mjs$)');

export class SettingsError extends Error {}

export function readSettings(text) {
  if (text === null) {
    throw new SettingsError(`${SETTINGS_FILE} does not exist in the commit. Create it, or run noslop-setup.`);
  }
  let given;
  try {
    given = JSON.parse(text);
  } catch (error) {
    throw new SettingsError(`${SETTINGS_FILE} could not be read: ${error.message}`);
  }
  const unknown = (given?.tools ?? []).filter((name) => !TOOL_NAMES.includes(name));
  if (!Array.isArray(given?.tools) || given.tools.length === 0 || unknown.length > 0) {
    throw new SettingsError(`${SETTINGS_FILE} needs "tools", a list with one or more of: ${TOOL_NAMES.join(', ')}.${unknown.length > 0 ? ` Unknown: ${unknown.join(', ')}.` : ''}`);
  }
  if (typeof given.tests?.all !== 'string' || given.tests.all.trim() === '' || !Array.isArray(given.tests?.file) || given.tests.file.length === 0) {
    throw new SettingsError(`${SETTINGS_FILE} needs "tests" with "all", the command that runs every test, and "file", the program and arguments that run one test file, such as ["node", "--test"].`);
  }
  const settings = { ...DEFAULTS, ...given };
  const matcher = (name) => {
    const pattern = new RegExp(settings[name]);
    return (file) => pattern.test(file);
  };
  const isTest = matcher('testFiles');
  const isNamedSettings = matcher('settingsFiles');
  const isSettings = (file) => ALWAYS_SETTINGS.test(file) || isNamedSettings(file);
  const isCode = matcher('codeFiles');
  return { ...settings, isTest, isSettings, isCode: (file) => isCode(file) && !isTest(file) && !isSettings(file) && !/\.d\.ts$/.test(file) };
}
