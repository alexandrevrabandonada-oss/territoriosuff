const fs=require('fs'),path=require('path'),crypto=require('crypto');
const root=path.resolve(process.argv[2]), previous=path.resolve(process.argv[3]), out=path.resolve(process.argv[4]);
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
function files(dir){let all=[];for(const ent of fs.readdirSync(dir,{withFileTypes:true})){const p=path.join(dir,ent.name);if(ent.isDirectory())all.push(...files(p));else if(ent.isFile())all.push(p);else throw Error('unexpected non-file '+p)}return all}
function inventory(dir){return files(dir).map(p=>({path:path.relative(dir,p).split(path.sep).join('/'),bytes:fs.statSync(p).size,sha256:sha(fs.readFileSync(p))})).sort((a,b)=>a.path.localeCompare(b.path,'en'))}
const current=inventory(root),old=inventory(previous),oldMap=new Map(old.map(f=>[f.path,f]));
const changed=current.filter(f=>oldMap.get(f.path)?.sha256!==f.sha256).map(f=>f.path),removed=old.filter(f=>!current.some(n=>n.path===f.path)).map(f=>f.path);
if(current.length!==239||removed.length||JSON.stringify(changed.sort())!==JSON.stringify(['index.html','sw.js']))throw Error('unexpected candidate delta: '+JSON.stringify({count:current.length,changed,removed}));
const checks=current.map(f=>`${f.sha256}  ${f.path}\n`).join('');fs.writeFileSync(out+'.sha256',checks);
const manifest={sourceCommit:'c3cb74d080716635e826033ec21590cbe803189f',sourceOverlaySha256:'6d2564e9607ebf8025bec63204a79cd06a49c156ca86f7bb99300773fa295c42',previous:'official-candidate-semear22-c3cb74d',changed,removed,fileCount:current.length,totalBytes:current.reduce((a,b)=>a+b.bytes,0),perFileManifestSha256:sha(Buffer.from(checks)),files:current};
fs.writeFileSync(out+'.manifest.json',JSON.stringify(manifest,null,2)+'\n');console.log(JSON.stringify({fileCount:manifest.fileCount,totalBytes:manifest.totalBytes,changed,checksumSha256:manifest.perFileManifestSha256,jsonSha256:sha(fs.readFileSync(out+'.manifest.json'))}));
