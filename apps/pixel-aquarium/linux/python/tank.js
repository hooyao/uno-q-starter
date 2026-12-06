const tank = document.querySelector('#tank');
const aim = document.querySelector('#aim');
const count = document.querySelector('#count');
const statusLine = document.querySelector('#status');
let col = 6, row = 3, pending = 0;
let queue = Promise.resolve();

function point(x, y) {
  col = Math.max(0, Math.min(12, x));
  row = Math.max(0, Math.min(7, y));
  tank.style.setProperty('--x', `${100 * (col + .5) / 13}%`);
  tank.style.setProperty('--y', `${100 * (row + .5) / 8}%`);
  aim.textContent = `Column ${col} · Row ${row}`;
}

function command(path, body, confirmed, feedback = statusLine) {
  if (pending >= 5) {
    feedback.textContent = 'Too many commands waiting. Try again in a moment.';
    return Promise.resolve(false);
  }
  pending++;
  queue = queue.then(async () => {
    feedback.textContent = 'Waiting for the board…';
    try {
      const response = await fetch(path, body && {
        method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      feedback.textContent = confirmed(data);
      return true;
    } catch (error) {
      feedback.textContent = `Not confirmed. ${error.message}`;
      return false;
    } finally {
      pending--;
    }
  });
  return queue;
}

tank.addEventListener('keydown', event => {
  const delta = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]}[event.key];
  if (delta) {
    event.preventDefault();
    point(col + delta[0], row + delta[1]);
  }
});
tank.addEventListener('click', event => {
  let x = (col + .5) / 13, y = (row + .5) / 8;
  if (event.detail) {
    const box = tank.getBoundingClientRect();
    x = (event.clientX - box.left) / box.width;
    y = (event.clientY - box.top) / box.height;
    point(Math.floor(13 * x), Math.floor(8 * y));
  }
  const drop = document.createElement('span');
  drop.className = 'food-drop';
  drop.setAttribute('aria-hidden', 'true');
  drop.style.left = `${100 * x}%`;
  drop.style.top = `${100 * y}%`;
  drop.style.setProperty('--sink', `${Math.min(9, (1 - y) * 100 * 8 / 13)}cqw`);
  drop.addEventListener('animationend', () => drop.remove(), {once: true});
  tank.append(drop);
  command('/api/feed', {col, row}, () => 'Food dropped.').then(accepted => {
    if (!accepted) drop.remove();
  });
});
count.form.addEventListener('submit', event => {
  event.preventDefault();
  const value = count.valueAsNumber;
  command('/api/count', {count: value}, () => `Board confirmed ${value} fish.`);
});
command('/api/count', undefined, data => {
  count.value = data.count;
  return `Board reports ${data.count} fish.`;
});

const tuning = document.querySelector('#tuning');
const tuningStatus = document.querySelector('#tuning-status');
const fields = tuning.querySelector('fieldset');
const sliders = [...fields.querySelectorAll('input')];

function showValue(input) {
  const value = input.id === 'maxSpeedTenths' ? `${(input.valueAsNumber / 10).toFixed(1)} cells/s` :
    input.id === 'blinkHz' ? `${input.value} Hz` : input.value;
  tuning.querySelector(`output[for="${input.id}"]`).value = value;
  input.setAttribute('aria-valuetext', value);
}

tuning.addEventListener('input', event => {
  showValue(event.target);
  tuningStatus.textContent = 'Changes not applied.';
});
tuning.addEventListener('submit', async event => {
  event.preventDefault();
  const values = Object.fromEntries(sliders.map(input => [input.id, input.valueAsNumber]));
  fields.disabled = true;
  await command('/api/tuning', values, () => 'Board confirmed these settings.', tuningStatus);
  fields.disabled = false;
});
command('/api/tuning', undefined, data => {
  for (const input of sliders) {
    input.value = data[input.id];
    showValue(input);
  }
  fields.disabled = false;
  return 'Current settings confirmed by the board.';
}, tuningStatus).then(loaded => {
  if (!loaded) tuningStatus.textContent += ' Reload to read current settings before editing.';
});
