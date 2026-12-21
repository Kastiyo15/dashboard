((app) => {
'use strict';

/* ================= clock + greeting ================= */
const clockEl = app.helpers.$('#clock');
const fmtLong = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
function tick() {
  const d = new Date();
  const hm = app.helpers.pad(d.getHours()) + ':' + app.helpers.pad(d.getMinutes());
  if (clockEl.textContent !== hm) clockEl.textContent = hm;
  const day = fmtLong.format(d);
  if (app.helpers.$('#dayLong').textContent !== day) app.helpers.$('#dayLong').textContent = day;
  const h = d.getHours();
  const g = 'Good ' + (h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening') + ', ' + app.store.state.name + '.';
  if (app.helpers.$('#greeting').textContent !== g) app.helpers.$('#greeting').textContent = g;
}

// Module API: shared functions and state only.
app.clock = {
  tick
};
})(globalThis.__myspaceModules);
