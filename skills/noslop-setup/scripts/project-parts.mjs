const WEB = /\.([cm]?[jt]sx?|css|html|vue|svelte)$/;
const TYPESCRIPT = /(?<!\.d)\.([cm]?ts|tsx)$/;
const PYTHON = /\.py$/;
const ANY = /./;
const WORKFLOWS = /^(\.github\/workflows\/|\.gitlab-ci\.yml$)/;

const PARTS = [
  { name: 'Lint for JavaScript, CSS and HTML', for: WEB, files: /(^|\/)(\.eslintrc[^/]*|eslint\.config\.[cm]?[jt]s|biome\.jsonc?|\.stylelintrc[^/]*|stylelint\.config\.[cm]?js)$/, inside: ['eslintConfig', 'stylelint'], why: 'finds mistakes while the code is written', tool: 'NoSlop adds Biome' },
  { name: 'Lint for Python', for: PYTHON, files: /(^|\/)(\.?ruff\.toml|\.flake8|\.pylintrc)$/, inside: ['ruff', 'pylint', 'flake8'], why: 'finds mistakes while the code is written', tool: 'NoSlop adds Ruff' },
  { name: 'Type check for TypeScript', for: TYPESCRIPT, files: /(^|\/)tsconfig[^/]*\.json$/, why: 'finds values of the wrong kind', tool: 'NoSlop adds TypeScript' },
  { name: 'Type check for Python', for: PYTHON, files: /(^|\/)(pyrightconfig\.json|mypy\.ini)$/, inside: ['pyright', 'basedpyright', 'mypy'], why: 'finds values of the wrong kind', tool: 'NoSlop adds Pyright' },
  { name: 'Lint rules of its own', for: ANY, files: /(^|\/)(lint|linting|eslint-rules|lint-rules)\/(?!test_)[^/]+(?<!\.test)\.(py|[cm]?[jt]s)$/, isOnlyShownWhenFound: true },
  { name: 'Packages', for: ANY, files: /(^|\/)(package\.json|requirements[^/]*\.txt|pyproject\.toml)$/, isOnlyShownWhenFound: true },
  { name: 'Search for passwords and keys', for: ANY, files: /(^|\/)\.?gitleaks\.toml$/, why: 'stops secrets before they are saved in git', tool: 'NoSlop adds gitleaks' },
  { name: 'Stop for comments in code', for: ANY, files: /(^|\/)sgconfig\.yml$/, why: 'keeps the code readable without comments', tool: 'NoSlop adds ast-grep' },
  { name: 'Tests', for: ANY, files: /(^|\/)(test_[^/]+\.(py|[cm]?js)|[^/]+_test\.py|[^/]+\.(test|spec)\.[cm]?[jt]sx?|test(-[^/]+)?\.[cm]?js|(tests?|__tests__)\/(.+\/)?[^/]+\.(py|[cm]?[jt]sx?))$/, why: 'show that the code works', tool: 'the first test is written together with the user' },
  { name: 'Checks before every push', for: ANY, files: /^checks\/check\.mjs$/, why: 'run everything above, stop only new errors and show the result in a dashboard', tool: 'NoSlop adds them in checks/' },
  { name: 'Automatic jobs on GitHub or GitLab', for: ANY, files: WORKFLOWS, isOnlyShownWhenFound: true },
  { name: 'Checks of every pull request on GitHub', for: ANY, files: /^\.github\/workflows\//, contains: /\bpull_request\b/, why: 'run the checks where nobody can skip them', tool: 'NoSlop adds them if the user says yes' },
  { name: 'Tools that run git hooks', for: ANY, files: /^(\.pre-commit-config\.ya?ml$|\.husky\/|lefthook\.ya?ml$)/, isOnlyShownWhenFound: true },
  { name: 'Lock file for packages', for: ANY, files: /(^|\/)(pnpm-lock\.yaml|package-lock\.json|yarn\.lock|bun\.lockb?|uv\.lock|poetry\.lock|Pipfile\.lock)$/, why: 'gives everyone the same versions', tool: 'the package manager writes it' },
  { name: 'Instructions for agents', for: ANY, files: /(^|\/)(AGENTS|CLAUDE|GEMINI)\.md$/, why: 'tell an agent how the project works', tool: 'NoSlop adds its rules to AGENTS.md' },
  { name: 'Formatter', for: ANY, files: /(^|\/)(\.prettierrc[^/]*|prettier\.config\.[^/]+)$/, inside: ['prettier', 'black'], why: 'gives all code the same look', tool: 'NoSlop does not add one' },
];

const PACKAGE_SETTINGS = ['eslintConfig', 'prettier', 'stylelint'];

function settingsNamesIn(file, text) {
  if (file.endsWith('pyproject.toml')) {
    return [...new Set([...text.matchAll(/^\[tool\.([\w-]+)/gm)].map(([, name]) => name))];
  }
  try {
    return PACKAGE_SETTINGS.filter((name) => name in JSON.parse(text));
  } catch {
    return [];
  }
}

export const settingsInside = (files, read) => files.filter((file) => /(^|\/)(package\.json|pyproject\.toml)$/.test(file)).flatMap((file) => settingsNamesIn(file, read(file)).map((name) => ({ name, place: `${file} (${name})` })));

export function partsOf(files, read) {
  const inside = settingsInside(files, read);
  return PARTS.filter((part) => files.some((file) => part.for.test(file))).map((part) => ({
    ...part,
    found: [
      ...files.filter((file) => part.files.test(file) && (!part.contains || part.contains.test(read(file)))),
      ...inside.filter(({ name }) => part.inside?.includes(name)).map(({ place }) => place),
    ],
  }));
}
