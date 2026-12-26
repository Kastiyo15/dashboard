// Deterministic bridge for MySpace's classic script sequence; no bundler or dependency install.
const fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..');
const files=['platform/contracts.js','widgets/widgets.js','sync/network.js'];
const code=files.map(file=>fs.readFileSync(path.join(root,'vendor/dashboard-core-1.0.0/js',file),'utf8').replace(/^import .*;\s*$/gm,'').replace(/^export /gm,'')).join('\n');
const out='// Generated from pinned dashboard-core 1.0.0. Run node tools/build-core-adapter.cjs.\n((app)=>{\n"use strict";\n'+code+'\napp.core=Object.freeze({VERSION,isId,validateManifest,resolveEntry,checkViewerEvent,validateViewerMessage,readWidget,widgetKey,fetchJson,parseBounded,dateUtc});\n})(globalThis.__myspaceModules);\n';
const target=path.join(root,'js/core-adapter.js');
if(process.argv.includes('--check')){if(fs.readFileSync(target,'utf8')!==out)throw Error('Core adapter is stale');}
else fs.writeFileSync(target,out);
