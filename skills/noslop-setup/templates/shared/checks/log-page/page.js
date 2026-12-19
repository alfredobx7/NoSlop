const root = document.documentElement;
const steps = [...document.querySelectorAll('main details')];
const search = document.querySelector('#search');
const onlyStops = document.querySelector('#only-stops');
const openAll = document.querySelector('#open-all');
const nothing = document.querySelector('#nothing');
const theme = document.querySelector('#theme');
const darkByDefault = matchMedia('(prefers-color-scheme: dark)').matches;

function read(name) {
  try {
    return localStorage.getItem(name);
  } catch {
    return null;
  }
}

function save(name, value) {
  try {
    localStorage.setItem(name, value);
  } catch {
    root.dataset.unsaved = name;
  }
}

function showTheme(name) {
  root.dataset.theme = name;
  theme.textContent = name === 'dark' ? 'Light mode' : 'Dark mode';
}

function filter() {
  const words = search.value.trim().toLowerCase();
  for (const step of steps) {
    const matches = step.textContent.toLowerCase().includes(words);
    step.hidden = !matches || (onlyStops.checked && step.dataset.state !== 'failed');
    if (words && matches) {
      step.open = true;
    }
  }
  nothing.hidden = steps.some((step) => !step.hidden);
}

showTheme(read('noslop-theme') ?? (darkByDefault ? 'dark' : 'light'));
theme.addEventListener('click', () => {
  showTheme(root.dataset.theme === 'dark' ? 'light' : 'dark');
  save('noslop-theme', root.dataset.theme);
});
search.addEventListener('input', filter);
onlyStops.addEventListener('change', filter);
openAll.addEventListener('click', () => {
  const open = steps.some((step) => !step.open);
  steps.forEach((step) => {
    step.open = open;
  });
  openAll.textContent = open ? 'Close all' : 'Open all';
});
root.dataset.scripts = 'on';
