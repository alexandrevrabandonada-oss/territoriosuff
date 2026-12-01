import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, mkdirSync, writeFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import test from 'node:test';
const guard=path.resolve('scripts/weather-public-guard.mjs');
test('weather guard rejects synthetic file and bundled statistics',()=>{const temp=mkdtempSync(path.join(tmpdir(),'semear-guard-'));try{mkdirSync(path.join(temp,'public'));mkdirSync(path.join(temp,'dist'));const run=()=>spawnSync(process.execPath,[guard],{cwd:temp,encoding:'utf8'}).status;assert.equal(run(),0);writeFileSync(path.join(temp,'public','weather-dictionary.csv'),'synthetic');assert.equal(run(),1);rmSync(path.join(temp,'public','weather-dictionary.csv'));writeFileSync(path.join(temp,'dist','bundle.js'),'const washReductionPct=1');assert.equal(run(),1)}finally{rmSync(temp,{recursive:true,force:true})}});
