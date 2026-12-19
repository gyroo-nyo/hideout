import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {weather, sessions, exportsIn} from './daily.mjs';
import {layouts, preset, nextBill, review} from './public/daily.js';
import {WIDGETS} from './public/board.js';

test('Each workspace fits twelve columns with no missing or overlapping widgets',()=>{
  for(const ids of Object.values(layouts)){
    const tiles=preset(ids,WIDGETS);
    assert.deepEqual(tiles.map(x=>x.id),ids.split(' '));
    for(const a of tiles){
      assert.ok(a.x>=0&&a.x+a.w<=12&&a.y>=0);
      for(const b of tiles)if(b!==a)assert.ok(a.x+a.w<=b.x||b.x+b.w<=a.x||a.y+a.h<=b.y||b.y+b.h<=a.y);
    }
  }
});

test('Renewal clamps at February and retains the original monthly day',()=>{
  const due=d=>nextBill('2027-01-31',d);
  assert.equal(due('2026-12-31'),'2027-01-31');
  assert.equal(due('2027-02-28'),'2027-02-28');
  assert.equal(due('2027-03-01'),'2027-03-31');
  assert.equal(due('2028-02-01'),'2028-02-29');
  assert.equal(nextBill('2027-01-10','2027-12-12'),'2028-01-10');
});

test('Weekly review excludes rest and older activity',()=>{
  const a='2027-01-01',b='2027-01-07',old='2026-12-31';
  const s={log:{[old]:{focus:99},[a]:{focus:25},[b]:{dsa:2}},gym:[{date:a,type:'rest'},{date:b,type:'run'}],habits:[{days:[old,b]}]};
  assert.deepEqual(review(s,a,b,{[old]:{done:4},[b]:{done:3}}),{focus:25,dsa:2,habits:1,training:1,targets:3});
});

test('Weather skips blank input, handles offline and caches a valid forecast',async()=>{
  const offline=async()=>{throw Error()};
  assert.match((await weather('',offline)).error,/city/);
  assert.match((await weather('Test',offline)).error,/offline/);
  let calls=0;
  const fake=async()=>({ok:true,json:async()=>++calls===1?{results:[{name:'Test',country_code:'IN',latitude:12,longitude:78}]}:{current:{temperature_2m:24,weather_code:1,is_day:1},daily:{temperature_2m_max:[28],temperature_2m_min:[18]}}});
  assert.equal((await weather('Test',fake)).high,28);
  assert.equal((await weather('Test',fake)).temp,24);
  assert.equal(calls,2);
});

test('Media ignores linked folders and empty files. Sessions expose only resume metadata',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'hideout-day-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const file=n=>path.join(root,n);
  fs.mkdirSync(file('film'));
  fs.writeFileSync(file('film/edit.mp4'),'clip');
  fs.writeFileSync(file('empty.mov'),'');
  fs.symlinkSync(file('film'),file('other'),'junction');
  assert.deepEqual(exportsIn(root).map(x=>x.name),[path.join('film','edit.mp4')]);
  const id='12345678-1234-1234-1234-123456789abc';
  fs.writeFileSync(file('history.jsonl'),JSON.stringify({sessionId:id,project:'/private/demo',timestamp:42,display:'private prompt'}));
  fs.writeFileSync(file('session_index.jsonl'),'broken\n'+JSON.stringify({id:'not a uuid',thread_name:'private',updated_at:55}));
  assert.deepEqual(sessions(root,root),[{tool:'Claude',name:'demo',id,time:42}]);
});
