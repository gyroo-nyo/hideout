// Native approval can optionally cover this window for 30 minutes.
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { WIN, find, POWERSHELL, TOOL_PATH } from './system.mjs';
import path from 'node:path';
const require=createRequire(import.meta.url);
const exec=promisify(execFile);
const names={shell:'Shell',claude:'Claude',codex:'Codex',gemini:'Gemini',ollama:'Ollama',agy:'Antigravity'};
export const installed=()=>Object.keys(names).filter(k=>k==='shell'||find(k));
const size=(n,max)=>Number.isInteger(n)&&n>=2&&n<=max;
async function approve(label) {
  const msg='Start '+label+' inside Hideout? This grants the dashboard terminal access as your user. Allow only if you just requested it.';
  try {
    if(WIN){
      const {stdout}=await exec(POWERSHELL,['-NoProfile','-NonInteractive','-Command',`Add-Type -AssemblyName PresentationFramework; [System.Windows.MessageBox]::Show('${msg}','Hideout','YesNo','Question','No')`],{timeout:60000});
      return stdout.trim()==='Yes';
    }
    const {stdout}=await exec('/usr/bin/osascript',['-e',`button returned of (display dialog "Start ${label}? Allow once, or allow all terminal launches in this Hideout window for 30 minutes. Commands run as you." buttons {"Cancel","Allow once","Allow 30 min"} default button "Allow once" cancel button "Cancel" with title "Hideout · Work")`],{timeout:60000});
    return stdout.trim()==='Allow 30 min'?'window':stdout.trim()==='Allow once';
  } catch {return false}
}
export function terminals({refuse,directory,confirm=approve,driver=()=>require(WIN?'node-pty':'./native/mac-pty')}){
  const live=new Map();
  let asking=false,pass,expires=0;
  function close(id){
    const s=live.get(id);
    if(!s)return;
    live.delete(id);
    s.wake?.();
    if(!s.done)try{s.term.kill()}catch{}
  }
  const sweep=setInterval(()=>{for(const [id,s] of live)if(Date.now()-s.last>300000)close(id)},30000);
  sweep.unref();
  process.once('exit',()=>{for(const id of live.keys())close(id)});
  return async ({op,id,agent,project,cols,rows,input,grant})=>{
    if(op==='start'){
      if(asking||live.size>=6)refuse(409,'Finish the pending request or close a terminal.');
      if(!Object.hasOwn(names,agent))refuse(400,'Unknown terminal.');
      const cwd=directory(project);
      const cmd=agent==='shell'?(WIN?[POWERSHELL,'-NoLogo']:['/bin/zsh','-l']):find(agent);
      if(!cmd)refuse(404,'Install the '+names[agent]+' CLI or start it from Shell.');
      asking=true;
      try{
        let remember=!!pass&&pass===grant&&Date.now()<expires;
        if(!remember){
          const choice=await confirm(names[agent]);
          if(!choice)refuse(403,'Terminal request cancelled.');
          if(choice==='window'){pass=randomUUID();expires=Date.now()+1800000;remember=true}
        }
        const env={...process.env,PATH:[path.dirname(process.execPath),path.dirname(cmd[0]),process.env.PATH,TOOL_PATH].filter(Boolean).join(path.delimiter),TERM:'xterm-256color',COLORTERM:'truecolor'};
        delete env.CLAUDECODE;
        let term;
        try{term=driver().spawn(cmd[0],cmd.slice(1),{cwd,env,name:env.TERM,cols:90,rows:26})}
        catch{refuse(503,'The terminal runtime is unavailable. Check your Hideout installation.')}
        const key=randomUUID(),s={term,output:'',last:Date.now()};
        live.set(key,s);
        term.onData(chunk=>{s.output=(s.output+chunk).slice(-1048576);s.wake?.()});
        term.onExit(({exitCode})=>{s.done=true;s.code=exitCode;s.wake?.()});
        return {id:key,grant:remember?pass:undefined};
      }finally{asking=false}
    }
    const s=live.get(id);
    if(!s)refuse(404,'Terminal closed. Start a new session.');
    s.last=Date.now();
    if(op==='close'){close(id);return {}}
    if(op==='read'){
      if(s.wake)refuse(409,'Already reading.');
      if(!s.output&&!s.done)await new Promise(resolve=>{
        const t=setTimeout(()=>s.wake?.(),12000);
        s.wake=()=>{clearTimeout(t);delete s.wake;resolve()};
      });
      const result={output:s.output,done:s.done,code:s.code};
      s.output='';
      if(s.done)close(id);
      return result;
    }
    if(s.done)refuse(409,'Terminal finished.');
    if(op==='write'&&typeof input==='string'&&input.length<=12000)s.term.write(input);
    else if(op==='resize'&&size(cols,500)&&size(rows,200))s.term.resize(cols,rows);
    else refuse(400,'Invalid terminal request.');
    return {};
  };
}
