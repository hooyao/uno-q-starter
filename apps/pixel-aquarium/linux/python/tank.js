const tank = document.querySelector('#tank');
const aim = document.querySelector('#aim');
const count = document.querySelector('#count');
const statusLine = document.querySelector('#status');
let col = 6, row = 3, pending = false;

function point(x, y) {
  col = Math.max(0, Math.min(12, x));
  row = Math.max(0, Math.min(7, y));
  tank.style.setProperty('--x', `${100 * (col + .5) / 13}%`);
  tank.style.setProperty('--y', `${100 * (row + .5) / 8}%`);
  aim.textContent = `Column ${col} · Row ${row}`;
}

async function command(path, body, confirmed) {
  if (pending) return;
  pending = true;
  statusLine.textContent = 'Waiting for the board…';
  try {
    const response = await fetch(path, body && {
      method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    statusLine.textContent = confirmed(data);
  } catch (error) {
    statusLine.textContent = `Not confirmed. ${error.message}`;
  } finally {
    pending = false;
  }
}

tank.addEventListener('keydown', event => {
  const delta = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]}[event.key];
  if (delta) {
    event.preventDefault();
    point(col + delta[0], row + delta[1]);
  }
});
tank.addEventListener('click', event => {
  if (pending) return;
  if (event.detail) {
    const box = tank.getBoundingClientRect();
    point(Math.floor(13 * (event.clientX - box.left) / box.width), Math.floor(8 * (event.clientY - box.top) / box.height));
  }
  const location = `column ${col}, row ${row}`;
  command('/api/feed', {col, row}, () => `Food dropped at ${location}.`);
});
document.querySelector('form').addEventListener('submit', event => {
  event.preventDefault();
  const value = count.valueAsNumber;
  command('/api/count', {count: value}, () => `Board confirmed ${value} fish.`);
});
command('/api/count', undefined, data => {
  count.value = data.count;
  return `Board reports ${data.count} fish.`;
});
