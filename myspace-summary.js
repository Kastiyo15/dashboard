/*
 * MySpace summary publisher.
 * Add this to any of your own apps that is hosted on the same github.io account as the dashboard:
 *
 *   <script src="https://YOURNAME.github.io/dashboard/myspace-summary.js"></script>
 *
 * Then, whenever the app's numbers change:
 *
 *   MySpaceSummary.publish('finance', {
 *     headline: { label: 'Available this month', value: '£720.00' },
 *     progress: { label: 'Monthly budget used', percent: 64 },
 *     trend: [10, 14, 12, 22, 19, 31, 27, 41, 46]
 *   });
 *
 * and set that tile's "Live data" field in the dashboard to:  gist:summary-finance.json
 *
 * Every part of a summary is optional:
 *   headline  { label, value }          one big number
 *   progress  { label, percent }        a bar, 0 to 100
 *   stats     [{ label, value }, ...]   up to 3 small counts
 *   trend     [numbers]                 a mini line chart
 *   recent    { label, title, rating }  latest item, e.g. { label:'Recent review', title:'Severance', rating:'9.0' }
 *   note      "short text"              one line of detail
 *   updated   ISO date                  optional; defaults to now
 *
 * It reuses the GitHub token the dashboard saved in this browser, so the dashboard must be connected to
 * sync on this device first. That only works because both pages share one origin (YOURNAME.github.io).
 * To use it elsewhere, pass { token, gistId } as the third argument.
 */
(function () {
  'use strict';
  // When an app is shown inside the dashboard's viewer, mark <html class="myspace-embedded"> so the app can drop
  // any extra top/bottom padding it adds for standalone mode or phone notches, e.g.
  //   html.myspace-embedded .app-header { padding-top: 0; }
  try {
    if (window.parent !== window && window.parent.document.title === 'MySpace' && window.parent.document.getElementById('viewer')) {
      document.documentElement.classList.add('myspace-embedded');
    }
  } catch (e) { /* not embedded, or a different address */ }
  async function publish(name, summary, opts) {
    opts = opts || {};
    if (!/^[a-z0-9-]{1,40}$/i.test(String(name))) return { ok: false, reason: 'bad-name' };
    var token = opts.token, gistId = opts.gistId;
    if (!token || !gistId) {
      try { var s = JSON.parse(localStorage.getItem('myspace.sync.v1')); token = token || s.token; gistId = gistId || s.gistId; } catch (e) {}
    }
    if (!token || !gistId) return { ok: false, reason: 'dashboard-not-connected' };
    var body = Object.assign({}, summary, { updated: (summary && summary.updated) || new Date().toISOString() });
    var files = {}; files['summary-' + name + '.json'] = { content: JSON.stringify(body) };
    try {
      var r = await fetch('https://api.github.com/gists/' + gistId, {
        method: 'PATCH',
        headers: { 'Accept': 'application/vnd.github+json', 'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ files: files })
      });
      return { ok: r.ok, status: r.status };
    } catch (e) { return { ok: false, reason: 'network' }; }
  }
  window.MySpaceSummary = { publish: publish };
})();
