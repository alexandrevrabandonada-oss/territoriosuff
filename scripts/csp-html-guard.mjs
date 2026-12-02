import fs from 'node:fs';import path from 'node:path';
const root=path.resolve(process.argv[2]||'dist'),problems=[];let count=0;
function scan(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){const f=path.join(dir,e.name);if(e.isDirectory())scan(f);else if(e.isFile()&&f.endsWith('.html')){count++;const s=fs.readFileSync(f,'utf8');if(/<script\b(?![^>]*\bsrc\s*=)[^>]*>\s*\S/i.test(s))problems.push(`${f}: inline script`);if(/<[^>]+\son[a-z]+\s*=/i.test(s))problems.push(`${f}: inline event handler`)}}}
scan(root);if(!count||problems.length){console.error(problems.join('\n')||'No HTML found');process.exitCode=1}else console.log(`CSP HTML guard: ${count} HTMLs sem scripts inline ou handlers inline.`);
