import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {terminals} from './terminal.mjs';
import os from 'node:os';
import {EventEmitter} from 'node:events';
const refuse=(status,message)=>{throw Object.assign(Error(message),{status})};
const options={refuse,directory:()=>os.tmpdir(),confirm:async()=>true};
test('No terminal starts without approval or with an arbitrary executable',async()=>{
  let called=false;
  const api=terminals({...options,confirm:async()=>false,driver:()=>{called=true}});
  await assert.rejects(api({op:'start',agent:'shell'}),{status:403});
  await assert.rejects(api({op:'start',agent:'/bin/sh'}),{status:400});
  await assert.rejects(api({op:'write',id:'bad',input:'abc'}),{status:404});
  assert.equal(called,false);
});
test('Each terminal has its own session and rejects invalid sizes',async()=>{
  const api=terminals({...options,driver:()=>({spawn(){
    const e=new EventEmitter();
    return {onData:f=>e.on('chunk',f),onExit:f=>e.on('end',f),write:x=>e.emit('chunk',x),kill:()=>e.emit('end',{exitCode:0})};
  }})});
  const a=await api({op:'start',agent:'shell'}),b=await api({op:'start',agent:'shell'});
  assert.notEqual(a.id,b.id);
  await assert.rejects(api({...a,op:'resize',cols:0,rows:30}),{status:400});
  await api({...a,op:'write',input:'first'});await api({...b,op:'write',input:'second'});
  assert.equal((await api({...b,op:'read'})).output,'second');
  assert.equal((await api({...a,op:'read'})).output,'first');
  for(const session of [a,b])await api({...session,op:'close'});
});
test('Local Mac shell reads interactive input, resizes and exits',{skip:process.platform!=='darwin'||process.arch!=='arm64',timeout:7000},async()=>{
  const pty=createRequire(import.meta.url)('./native/mac-pty');
  const api=terminals({...options,driver:()=>({spawn:(_file,_args,opts)=>pty.spawn('/bin/sh',['-i'],{...opts,env:{PATH:'/usr/bin:/bin',TERM:opts.env.TERM}})})});
  const session=await api({op:'start',agent:'shell'});
  try{
    await api({...session,op:'resize',rows:31,cols:91});
    await api({...session,op:'write',input:'stty size; echo PTY$((3+4)); exit 0\r'});
    let out='',r;
    do {r=await api({...session,op:'read'});out+=r.output} while(!r.done);
    assert.match(out,/31 91/);assert.match(out,/PTY7/);assert.equal(r.code,0);
  }finally{await api({...session,op:'close'}).catch(()=>{})}
});
