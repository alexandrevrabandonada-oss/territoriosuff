const fs=require('fs'),path=require('path'),crypto=require('crypto');
const [candidate,prerender,previous]=process.argv.slice(2).map(p=>p&&path.resolve(p));
if(!candidate||!prerender||!previous)throw Error('usage: node semear-release-guard.cjs CANDIDATE PRERENDER_DIST PREVIOUS_CANDIDATE');
const python=process.env.SEMEAR_PYTHON||'python';
const documentary=require('child_process').spawnSync(python,[path.join(__dirname,'semear_reports_gate.py'),'verify',candidate,path.join(__dirname,'semear-public-reports-allowlist.json')],{stdio:'inherit'});
if(documentary.error||documentary.status!==0)throw Error('RELEASE_GUARD: documentary guard failed or Python unavailable');
const hash=(b,alg='sha256')=>crypto.createHash(alg).update(b).digest('hex');
const read=(root,p)=>fs.readFileSync(path.join(root,p));
function snapshot(root){const entries=[];function walk(d){for(const item of fs.readdirSync(d,{withFileTypes:true})){const file=path.join(d,item.name);if(item.isDirectory())walk(file);else if(item.isFile())entries.push([path.relative(root,file),hash(fs.readFileSync(file))]);else throw Error('unexpected non-file '+file)}}walk(root);return JSON.stringify(entries.sort((a,b)=>a[0].localeCompare(b[0])))}
const before=snapshot(candidate);
const html=read(candidate,'index.html'),expected=read(prerender,'index.html'),shell=read(candidate,'app-shell.html');
function fail(msg){throw Error('RELEASE_GUARD: '+msg)}
if(!html.equals(expected))fail('home differs from post-prerender output');
if(html.equals(shell))fail('home equals empty app shell');
const h=html.toString('utf8');if(!/<div id="root"[^>]*data-prerendered="true"[^>]*data-prerendered-path="\/"[^>]*>\s*<[^/]/.test(h))fail('home missing prerendered React content');
for(const route of ['dados','relatorios','transparencia','mapa']){const file=route+'/index.html',content=read(candidate,file),text=content.toString('utf8');if(!content.equals(read(prerender,file)))fail('route differs from prerender '+route);if(!text.includes(`data-prerendered-path="/${route}"`)||!text.includes('data-prerendered="true"'))fail('missing route prerender '+route)}
function revision(root,url){const sw=read(root,'sw.js').toString('utf8'), entries=[...sw.matchAll(/\{"revision":"([^"]+)","url":"([^"]+)"\}/g)].filter(m=>m[2]===url);if(entries.length!==1)fail('expected one precache entry '+url);return entries[0][1]}
if(revision(candidate,'index.html')!==hash(html,'md5'))fail('index precache revision mismatch');
const rootRevision=revision(candidate,'/');
if(!html.equals(read(previous,'index.html'))&&rootRevision===revision(previous,'/'))fail('home changed without changing slash precache revision');
for(const route of ['/dados','/relatorios','/transparencia','/mapa'])for(const url of [route,route+'/'])if(!revision(candidate,url))fail('missing precache '+url);
if(hash(read(candidate,'index.html'))!==hash(html)||hash(read(prerender,'index.html'))!==hash(expected)||snapshot(candidate)!==before)fail('files changed during verification');
console.log(JSON.stringify({result:'PASS',homeSha256:hash(html),indexRevision:revision(candidate,'index.html'),rootRevision}));
