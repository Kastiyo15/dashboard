// Execute the actual HTML script sequence. Test-only accessors are injected
// inside the owning closure; production code has no test hooks or dependencies.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const modules = JSON.parse(fs.readFileSync(path.join(__dirname, 'test-exports.json'), 'utf8'));
function loadDashboard(sandbox, expose) {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const sources = [...html.matchAll(/<script src="([^"]+)"[^>]*><\/script>/g)].map(m => m[1]);
  if (!sources.length) throw new Error('Dashboard scripts missing');
  vm.runInContext('globalThis.__test = Object.create(null)', sandbox);
  for (const file of sources) {
    const code = fs.readFileSync(path.join(root, file), 'utf8');
    const name = path.basename(file, '.js');
    if (name === 'bootstrap') sandbox.__app = sandbox.__myspaceModules;
    const hooks = (modules[name] || []).map(([key, mutable]) =>
      'Object.defineProperty(__test, ' + JSON.stringify(key) + ', {get: () => ' + key + (mutable ? ', set: v => {' + key + ' = v}' : '') + '});'
    ).join('\n');
    const instrumented = code.replace('// Module API:', hooks + '\n// Module API:');
    vm.runInContext(instrumented, sandbox, {filename:file});
  }
  if (sandbox.__myspaceModules !== undefined) throw new Error('Module registry was not cleaned up');
  vm.runInContext(expose, sandbox);
}
module.exports = { loadDashboard };
