const fs=require('fs'),path=require('path'),assert=require('assert'); const root=path.join(__dirname,'..');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8'),css=fs.readFileSync(path.join(root,'css/style.css'),'utf8'),main=fs.readFileSync(path.join(root,'js/main.js'),'utf8');
for(const id of ['utility-history','utility-relationships','utility-settings']){assert(html.includes(`id="${id}"`),`${id} button missing`);assert(new RegExp(`<button[^>]*id="${id}"`).test(html),`${id} must be a real button`);}
for(const mode of ["'history'","'relationships'","'settings'"])assert(main.includes(mode),`drawer must support ${mode}`);
for(const domain of ['triangle-count','square-count','circle-count','stroke-count','stroke-distance','corners','direction','triangle-variation','square-variation','circle-variation','history','relationships','all-telemetry'])assert(main.includes(`'${domain}'`),`reset domain ${domain} missing`);
assert(!main.includes("appendResetRow(section,'Coverage"),'coverage must not have an independent reset');
assert(main.includes('Drawing preserved.'),'master reset must explicitly preserve drawing');
assert(main.includes("shapeRelationshipStats.clearCanvas()"),'Clear Canvas should clear only the current relationship registry');
assert(!/performResetDomain[\s\S]{0,4000}strokePersistence\.clear\(/.test(main),'telemetry reset must never clear drawing persistence');
assert(main.includes('freshHistoryDisplayDay'),'fixed recent history ranges should synthesize inactive calendar days');
assert(main.includes('aggregateHistoryChartRows'),'All-history chart must aggregate for bounded DOM output');
assert(css.includes('.settings-reset-row')); assert(css.includes('.relationship-pair-row')); assert(css.includes('.history-chart'));
const phase8Drawer=main.slice(main.indexOf('function renderHistorySubviewNavigation'),main.indexOf('function renderShapeSubviewNavigation'));
assert(!phase8Drawer.includes('setInterval(')); assert(!phase8Drawer.includes('requestAnimationFrame('));
console.log('phase8-ui: PASS');
