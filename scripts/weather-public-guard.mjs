import fs from 'node:fs';
import path from 'node:path';
const roots = ['public', ...(fs.existsSync('dist') ? ['dist'] : [])];
const blocked = /weather-vr-2013-2026\.csv|weather-dictionary\.csv|weather-analytics-summary|washReductionPct|calmDaysEquivalent|SO2_WIND_SECTOR_ROSE|RAIN_WASHING_STATS|WIND_ROSE_DATA/;
const failures = [];
function visit(dir) { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const f = path.join(dir,e.name); if(e.isDirectory()) visit(f); else { if(blocked.test(f)) failures.push(f); if(/\.(?:html|js|json|css)$/.test(f) && blocked.test(fs.readFileSync(f,'utf8'))) failures.push(f); } } }
for(const root of roots) visit(root);
if(failures.length){console.error('Conteúdo meteorológico sintético público:', [...new Set(failures)].join(', '));process.exit(1)}
console.log('Guard meteorológico: sem referências ou arquivos sintéticos públicos.');
