// Optional dashboard services. Only weather uses the network.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash } from 'node:crypto';
const exec = promisify(execFile);
const cpu = () => os.cpus().reduce(([total, idle], { times }) => [total + Object.values(times).reduce((a,b)=>a+b,0), idle + times.idle], [0,0]);
export async function metrics() {
  const [total,idle] = cpu();
  const battery = process.platform === 'darwin' ? exec('/usr/bin/pmset',['-g','batt'],{timeout:2500}).then(({stdout})=>{
    const match = stdout.match(/(\d+)%\s*;\s*([^;\n]+)/);
    return match && { pct: Number(match[1]), state: match[2].trim() };
  }).catch(()=>null) : null;
  const disk = await fs.promises.statfs(os.homedir()).catch(()=>null);
  await new Promise(ok=>setTimeout(ok,300));
  const [t,i] = cpu();
  return { cpu: t>total ? Math.round(100*(1-(i-idle)/(t-total))) : null,
    ram: Math.round(100*(1-os.freemem()/os.totalmem())), disk: disk && Math.round(100*(1-disk.bavail/disk.blocks)),
    battery: await battery };
}

let cached;
export async function weather(city, request=fetch) {
  if (typeof city !== 'string' || !city.trim() || city.length>80) return {error:'Enter a city.'};
  if (cached?.city===city && cached.until>Date.now()) return cached.data;
  const get = async url => {
    const r=await request(url,{signal:AbortSignal.timeout(7000),redirect:'error'});
    if (!r.ok) throw Error();
    return r.json();
  };
  try {
    const place=(await get('https://geocoding-api.open-meteo.com/v1/search?count=1&name='+encodeURIComponent(city.trim()))).results?.[0];
    if (!place) return {error:'City not found. Try another spelling.'};
    const params=new URLSearchParams({latitude:place.latitude,longitude:place.longitude,current:'temperature_2m,weather_code,is_day',daily:'temperature_2m_max,temperature_2m_min',timezone:'auto',forecast_days:1});
    const {current,daily}=await get('https://api.open-meteo.com/v1/forecast?'+params);
    const data={city:[place.name,place.country_code].filter(Boolean).join(', '),temp:current.temperature_2m,code:current.weather_code,day:current.is_day,
      high:daily.temperature_2m_max[0],low:daily.temperature_2m_min[0]};
    if (![data.temp,data.high,data.low,data.code].every(Number.isFinite)) throw Error();
    cached={city,until:Date.now()+900000,data}; return data;
  } catch { return {error:'Weather is offline. Try again later.'}; }
}

// Only index media in the configured project folders. Never follow links or launch a file.
export function exportsIn(root) {
  const out=[];
  function visit(dir,depth) {
    let entries;
    try { entries=fs.readdirSync(dir,{withFileTypes:true}); } catch {return;}
    for (const e of entries) {
      if (e.name.startsWith('.') || /^(node_modules|vendor|venv|__pycache__|Pods|target|assets)$|\.app$|backup/i.test(e.name)) continue;
      const full=path.join(dir,e.name);
      if (depth<3 && e.isDirectory()) visit(full,depth+1);
      if (!e.isFile() || !/\.(mp4|mov|webm|gif|m4v)$/i.test(e.name)) continue;
      let s;
      try { s=fs.statSync(full); } catch { continue; }
      if (!s?.size) continue;
      const name=path.relative(root,full);
      out.push({name,mtime:s.mtimeMs,size:s.size,id:createHash('sha256').update(name).digest('hex').slice(0,24)});
    }
  }
  visit(root,0);
  return out.sort((a,b)=>b.mtime-a.mtime).slice(0,30);
}

// Only identifiers and labels for resuming sessions. No conversation contents.
export function sessions(claude,codex) {
  const list=new Map();
  for(const [tool,file] of [['Claude',path.join(claude,'history.jsonl')],['Codex',path.join(codex,'session_index.jsonl')]]) {
    let lines;
    let fd;
    try {
      fd=fs.openSync(file,'r');
      const size=fs.fstatSync(fd).size, buf=Buffer.alloc(Math.min(size,1024*1024));
      const bytes=fs.readSync(fd,buf,0,buf.length,size-buf.length);
      lines=buf.toString('utf8',0,bytes).split('\n').slice(-500);
    } catch {continue;} finally {if(fd!==undefined)fs.closeSync(fd);}
    for(const line of lines) {
      try {
        const r=JSON.parse(line),id=tool==='Claude'?r.sessionId:r.id;
        if(!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id)) continue;
        const time=+new Date(r.timestamp??r.updated_at);
        if(!Number.isFinite(time))continue;
        list.set(id,{tool,id,time,name:tool==='Claude'?path.basename(r.project||''):(r.thread_name||'Chat').slice(0,120)});
      }catch{}
    }
  }
  return [...list.values()].sort((a,b)=>b.time-a.time).slice(0,20);
}
