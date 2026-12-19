import { settle } from './layout.js';
import { subjects, whatNow } from './now.js';
export const extras = {
  briefing:['Morning brief',6,8,4,6], flip:['Flip clock',3,5,3,5], forecast:['Weather',3,6,3,6],
  room:['Pixel room',4,7,3,6], garden:['GitHub garden',3,6,3,6], vinyl:['Record player',4,6,3,6],
  device:['System & battery',3,6,3,6], resume:['Continue working',6,8,4,6], studio:['Studio exports',6,8,4,6],
  agents:['Agent handoff',5,8,4,6], recap:['Work journal',4,7,3,6], pixels:['Year in pixels',6,7,4,7],
  trail:['Goal trail',4,7,3,6], money:['Money & renewals',4,7,3,6], agenda:['Live timeline',4,8,3,6],
  stack:['Widget stack',4,7,3,6], sketch:['Sketch pad',4,7,3,6], campus:['Attendance gauges',5,7,4,6]
};
export const layouts={
  Morning:'now flip forecast rings day briefing campus agenda habits room',
  Build:'now resume agents device garden focus projects sketch recap',
  College:'now day campus agenda due napkins focus dsa month sketch',
  Studio:'now studio resume vinyl agents sketch projects focus note',
  Evening:'now recap trail money gym habits sleep pixels room',
  Focus:'now focus flip vinyl note day'
};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const dateKey=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const day=d=>new Date(d+'T12:00:00');
const shift=(s,n)=>{const d=day(s);d.setDate(d.getDate()+n);return dateKey(d)};
const read=(k,def)=>{try{return JSON.parse(localStorage.getItem('daily.'+k))??def}catch{return def}};
const save=(k,v)=>localStorage.setItem('daily.'+k, JSON.stringify(v));
const button=(name,op,arg='',cls='goal')=>`<button type="button" class="${cls}" data-os="${op}" data-arg="${esc(arg)}">${esc(name)}</button>`;
const row=(name,sub,action='')=>`<div class="os-row"><div><b>${esc(name)}</b><small>${esc(sub)}</small></div>${action}</div>`;
const meter=(name,v,label=v+'%')=>`<div class="os-meter"><small>${esc(name)} <b>${esc(label)}</b></small><progress max="100" value="${Math.max(0,Math.min(100,v))}"></progress></div>`;
const empty=s=>`<p class="empty">${esc(s)}</p>`;
const money=n=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2}).format(n);
const stamp=v=>new Date(v).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
const sum=(a,f)=>a.reduce((s,x)=>s+f(x),0);
export function nextBill(date,today) {
  const anchor=day(date), now=day(today);
  if(date>=today)return date;
  const bill=m=>new Date(now.getFullYear(),m,Math.min(anchor.getDate(),new Date(now.getFullYear(),m+1,0).getDate()),12);
  const m=now.getMonth(); return dateKey(bill(m)<now?bill(m+1):bill(m));
}
export function preset(ids, widgets) {
  const all=[];
  for(const id of ids.split(' ')) {
    if(!widgets[id] || all.some(x=>x.id===id))continue;
    const [,w,h]=widgets[id];
    outer:for(let y=0;y<=2000;y++)for(let x=0;x<=12-w;x++){
      if(!all.some(t=>x<t.x+t.w&&t.x<x+w&&y<t.y+t.h&&t.y<y+h)){all.push({id,x,y,w,h});break outer}
    }
  }
  return all;
}
export function review(s, start, end, history) {
  const logs=Object.entries(s.log).filter(([k])=>k>=start&&k<=end);
  const inRange=d=>d>=start&&d<=end;
  return {
    focus:sum(logs,([,l])=>l.focus||0), dsa:sum(logs,([,l])=>l.dsa||0),
    training:s.gym.filter(g=>inRange(g.date)&&g.type!=='rest').length,
    habits:sum(s.habits,h=>h.days.filter(inRange).length),
    targets:sum(Object.entries(history),([d,r])=>inRange(d)?r.done:0)
  };
}

function pixelRoom(mode, level) {
  const night=mode==='Sleeping',gym=mode==='Training',x=gym?54:38;
  return `<svg class="os-room" viewBox="0 0 144 70" shape-rendering="crispEdges" aria-hidden="true">
  <rect width="144" height="70" fill="${night?'#292648':'#665488'}"/><path fill="#393450" d="M0 56h144v14H0z"/><path stroke="#8b7089" d="M0 58h144M0 64h144M14 58v6m68-6v6M36 64v6m84-6v6"/>
  <rect x="92" y="6" width="38" height="33" fill="#372f50"/><rect x="95" y="9" width="32" height="27" fill="${night?'#354578':'#f0a084'}"/><circle cx="118" cy="17" r="5" fill="#fff0bd"/>
  <path fill="#806493" d="M95 31l11-12 13 13 8-9v13H95z"/><path stroke="#372f50" stroke-width="2" d="M111 8v29M94 23h35"/>
  <path fill="#322841" d="M6 40h51v4H6zM9 44h4v13H9zM50 44h4v13h-4zM14 21h21v15H14zM23 36h4v4h-4z"/>
  <path class="os-screen" fill="${night?'#554c74':'#8be1dc'}" d="M16 23h17v11H16z"/><path stroke="#365875" d="M18 26h9m-8 2h12m-11 2h6"/>
  <path fill="#f5bf83" d="M6 40h51v2H6zM84 48h47v9H84zM5 13h45v2H5z"/>
  ${Array.from({length:level},(_,i)=>`<path fill="${['#87e1be','#ffcc7c','#ef98ad'][i%3]}" d="M${9+i*5} 6h4v7h-4z"/>`).join('')}
  <path fill="#dabcd5" d="M84 44h47v8H84z"/><path fill="#7597cd" d="M97 43h34v10H97z"/>
  <path fill="#79bd8e" d="M69 50V32h3v6h5v5h-5v7zM63 35h5v7h-5z"/><path fill="#df916b" d="M65 48h11v9H65z"/>
  ${night?'<path fill="#ffe0b0" d="M87 40h10v7H87z"/><path class="os-bob" d="M84 30h5l-5 5h5" stroke="white" fill="none"/>':`<g transform="translate(${x} 29)"><g class="os-bob"><path fill="#f1b781" d="M0 3h11v10H0z"/><path fill="#261f3b" d="M-2 1h3v-3h11v3h2v10H9V5H-2zM2 7h2v2H2z"/><path fill="#80b1ff" d="M1 13h11v10H1zM-5 15h6v3h-6z"/>${gym?'<path fill="#1d1d38" d="M-10 10h3v10h-3zM-7 14h9v2h-9zM-1 10h3v10h-3z"/>':''}</g><path fill="#242139" d="M0 22h5v6H0zM8 22h5v6H8z"/></g>`}
  </svg>`;
}
function plant(n) {
  const leaves=Math.min(10,Math.ceil(Math.sqrt(n)*1.6));
  return `<svg viewBox="0 0 120 89" class="os-plant" aria-hidden="true">
    <ellipse cx="60" cy="84" rx="32" ry="3" fill="currentColor" opacity=".12"/>
    <path stroke="#46aa73" stroke-width="3" fill="none" d="M60 65Q55 48 60 ${57-leaves*4.4}"/>
    ${Array.from({length:leaves},(_,i)=>`<path transform="translate(59 ${58-4.3*i}) scale(${i%2?1:-1} 1)" fill="${i%3?'#52b888':'#9bc855'}" d="M0 0Q5-16 24-13Q20 2 0 0"/>`).join('')}
    <path d="M41 64h38l-5 19H46z" fill="#ce755b"/><rect x="38" y="60" width="44" height="7" rx="2" fill="#ffab75"/>
    <path d="M55 73v2m10-2v2m-8 2q3 3 6 0" stroke="#502f28" stroke-width="1.8" fill="none"/></svg>`;
}

export function dailyTools(api) {
  const {state,post,redraw,go,act,widgets,tiles,apply,notify,refresh}=api;
  const root=document.createElement('dialog');root.id='daily-tools';root.setAttribute('aria-labelledby','os-heading');document.body.append(root);
  const data={}; let tab='', weatherCity='', sequence=0, stack=0, undoEntry;
  const launchers=()=>state().system==='mac'?['Visual Studio Code','Claude','Codex','Obsidian','DaVinci Resolve','Calendar','Music','Mail','Reminders','WhatsApp','Telegram']:['Mail','WhatsApp','Telegram','Outlook'];
  const track=()=>read('entries',[]);
  const items=kind=>track().filter(x=>x.kind===kind);
  const search=(q='')=>{
    const s=state(),needle=q.toLowerCase().trim();
    const list=[
      ...Object.keys(layouts).map(n=>['Workspace · '+n,'layout',n]),
      ['Work · Terminal and agents','go','Work'],['Assignments and exams','panel','College'],
      ...['Today','Calendar','College','Training','Confidants','Notes','Napkin'].map(n=>[n,'go',n]),
      ...['Review','Memory','Goals','Money','Agents','Gallery','Workspace','Weather','Studio'].map(n=>[n,'panel',n]),
      ...Object.keys(widgets).filter(id=>!tiles().some(t=>t.id===id)).map(id=>['Add '+widgets[id][0],'add',id]),
      ...launchers().map(n=>['Open · '+n,'launch',n]),
      ...s.projects.map(p=>['Project · '+p.name,'project',p.path]),
      ...s.tasks.today.filter(t=>!t.done).map(t=>['Focus · '+t.text,'focus',t.text]),
      ...track().map(x=>[x.kind+' · '+x.name,'panel',category[x.kind]]),
      ...Object.entries(read('journal',{})).reverse().filter(([,v])=>needle&&[...v.commits,...v.exports,...v.completed].some(t=>t.toLowerCase().includes(needle))).map(([date])=>['Review · '+date+' · '+needle,'panel','Review']),
      ...s.notes.map(n=>['Note · '+n.title,'note',n.path]),
      ...(data.sessions||[]).map(t=>[t.tool+' · '+t.name,'session',t.id])
    ];
    const hits=list.filter(([n])=>n.toLowerCase().includes(needle)).slice(0,35);
    if(needle)hits.unshift(['New task · '+q,'task',q],['Save note · '+q,'capture',q]);
    return hits.map(([n,cmd,arg])=>button(n,cmd,arg,'os-result')).join('');
  };
  const category={goal:'Goals',bill:'Money',expense:'Money',memory:'Memory',handoff:'Memory',reset:'Agents',idea:'Studio',release:'Studio',exam:'College'};
  function journal(s) {
    const history=read('journal',{});
    const snapshot={ done:s.tasks.today.filter(t=>t.done).length, completed:s.tasks.today.filter(t=>t.done).map(t=>t.text).slice(0,20),
      commits:s.projects.filter(p=>p.todayCommits).map(p=>p.name+' · '+p.todayCommits+' · '+p.lastCommit),
      exports:(data.exports||[]).filter(f=>dateKey(new Date(f.mtime))===s.today).map(f=>f.name) };
    const old=history[s.today];
    if(!data.exports && old) snapshot.exports=old.exports;
    if(JSON.stringify(old)!==JSON.stringify(snapshot)){
      history[s.today]=snapshot;
      try{save('journal',Object.fromEntries(Object.entries(history).slice(-400)))}catch{/* Never block the dashboard on a full storage quota. */}
    }
    return history;
  }
  function weatherHtml() {
    const w=data.weather;
    if(!read('city','')) return empty('Choose a city to see local conditions.')+button('Set city','panel','Weather','pill');
    if(!w||w.error)return empty(w?.error||'Checking the forecast…')+button('Weather settings','panel','Weather');
    const type=w.code>=95?'Thunderstorms':w.code>=71&&w.code<=77||w.code>=85?'Snow':w.code>=51?'Rain':w.code>=45?'Fog':w.code>1?'Cloudy':'Clear';
    return `<div class="os-weather"><svg viewBox="0 0 90 70" aria-hidden="true"><circle cx="47" cy="27" r="19" fill="${w.day?'#ffbd49':'#9aaaff'}"/>${type==='Clear'?'':'<path class="os-bob" d="M17 50a12 12 0 0 1 2-24 20 20 0 0 1 38 4 10 10 0 1 1 1 20Z" stroke="currentColor" fill="#94bde6" stroke-width="2"/>'}${['Rain','Snow','Thunderstorms'].includes(type)?'<path class="os-rain" d="M18 55l-4 8m21-8-4 8m21-8-4 8" stroke="#66b7ff" stroke-width="4"/>':''}</svg><strong>${Math.round(w.temp)}°</strong></div><b>${esc(w.city)} · ${type}</b><small>High ${Math.round(w.high)}° / Low ${Math.round(w.low)}°C</small><a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a>`;
  }
  function content(id,s,t,hist) {
    const now=new Date(),today=s.today,log=s.log[today]||{},n=whatNow(s,now);
    const list=(a,f,label)=>a.length?a.map(f).join(''):empty(label);
    switch(id) {
      case 'flip':return `<div class="os-flip">${[now.getHours(),now.getMinutes()].map(x=>`<b>${String(x).padStart(2,'0')}</b>`).join('<i>:</i>')}</div><center>${now.toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'})}</center>`;
      case 'forecast':return weatherHtml();
      case 'briefing':return row(n.free,n.next?'Next · '+n.next.at+' '+n.next.title:'Your schedule is clear',button('Calendar','go','Calendar'))+
        s.tasks.today.filter(x=>!x.done).slice(0,3).map(x=>row(x.text,'Today',button('Focus','focus',x.text))).join('')+
        n.watch.slice(0,3).map(x=>empty(x.text)).join('')+(!s.tasks.today.some(x=>!x.done)?button('Add a priority','panel','Search','pill'):'');
      case 'room':{
        const mode=t?'Focusing':now.getHours()<6||now.getHours()>=23?'Sleeping':s.agents.live.some(a=>a.status==='busy')?'Building':s.gym.some(g=>g.date===today&&g.type!=='rest')?'Training':log.dsa?'Studying':'At the desk';
        const books=Math.min(8,items('goal').filter(x=>x.done).length+s.habits.filter(h=>h.days.includes(today)).length+Math.floor((log.focus||0)/25));
        return pixelRoom(mode,books)+row(mode,books+' books earned',button('Goals','panel','Goals'));
      }
      case 'garden':{
        const gh=s.apps.github.days, total=gh?sum(gh,d=>d[1]):sum(s.projects,p=>p.commits30);
        return plant(total)+row(total+(gh?' contributions':' commits'),gh?'GitHub · last 28 days':'Recent local projects · 30 days',button('View','go','Confidants'));
      }
      case 'vinyl':{
        const m=s.apps.music;
        return `<div class="os-song"><span class="os-vinyl ${m.playing?'spinning':''}"></span><div><b>${esc(m.title||'Now playing')}</b><small>${esc(m.artist||'Music')}</small></div></div>`+
        (m.on&&m.status==='ok'?`<div class="os-buttons">${[['back','Previous'],['toggle',m.playing?'Pause':'Play'],['next','Next']].map(([k,v])=>button(v,'music',k,'pill')).join('')}</div>`:button('Connect music in Calendar','go','Calendar'));
      }
      case 'device':{
        const d=data.device;if(!d)return empty('Reading this device…');
        return meter('CPU',d.cpu??0,d.cpu==null?'—':d.cpu+'%')+meter('Memory in use',d.ram)+(d.disk!=null?meter('Storage',d.disk):'')+(d.battery?meter('Battery',d.battery.pct,d.battery.pct+'% · '+d.battery.state):'');
      }
      case 'resume':return items('handoff').slice(0,1).map(x=>row(x.name,'Next step',button('Copy','copy',x.name))).join('')+
        list([...s.projects].sort((a,b)=>Number(b.path===read('pin',''))-Number(a.path===read('pin',''))).slice(0,6),p=>row(p.name,[p.branch,p.dirty+' changed',p.lastCommit].filter(Boolean).join(' · '),button('Open','project',p.path)),'Connect a project folder in Calendar.');
      case 'studio':return list(data.exports||[],x=>row(x.name,stamp(x.mtime)+' · '+(x.size/1048576).toFixed(1)+' MB',(s.system==='mac'?button('Preview','media',x.id):'')+button('Reveal','reveal',x.id)),'No recent exports found in Projects.');
      case 'agents':return s.agents.live.map(x=>row(x.name,x.project+' · '+x.status)).join('')+
        items('reset').map(x=>row(x.name,'Reset · '+stamp(x.date))).join('')+
        list(data.sessions||[],x=>row(x.name||x.tool,x.tool+' · '+stamp(x.time),button('Copy resume command','session',x.id)),'No indexed sessions yet.');
      case 'recap':{
        const r=review(s,shift(today,-6),today,hist);
        return row('Today',hist[today].done+' targets · '+(log.focus||0)+' min focused')+row('Last 7 days',r.focus+' min · '+r.dsa+' problems · '+r.training+' workouts')+
        `<div class="os-week">${Array.from({length:7},(_,i)=>{const k=shift(today,i-6),v=s.log[k]?.focus||0;return `<i title="${k} · ${v} min" style="height:${Math.min(100,4+v/1.8)}%"></i>`}).join('')}</div>`;
      }
      case 'pixels':{
        const year=today.slice(0,4),first=year+'-01-01',len=day(year+'-02-29').getMonth()===1?366:365;
        const active=new Set([...s.habits.flatMap(x=>x.days),...s.gym.filter(g=>g.type!=='rest').map(g=>g.date)]);
        let count=0;
        const grid=Array.from({length:len},(_,i)=>{const k=shift(first,i),l=s.log[k]||{},v=Number(active.has(k))+Number(!!l.focus)+Number(!!l.dsa)+Number(!!hist[k]?.done);if(v)count++;return `<i title="${k} · ${l.focus||0} min focus" class="p${v} ${k===today?'today':''}"></i>`}).join('');
        return `<div class="os-pixels">${grid}</div><small>${year} · ${count} active days · Focus, DSA, habits or training, targets</small>`;
      }
      case 'trail':{
        const goals=items('goal'),done=goals.filter(x=>x.done).length,progress=done/(goals.length||1);
        return `<svg viewBox="0 0 260 78" class="os-trail" aria-hidden="true"><path fill="#689bc2" d="M0 76L62 20l43 38L171 3l89 73z"/><path fill="#bce5fa" d="M144 26l27-23 28 23-24-6-8 9-8-9z"/><path stroke="white" fill="none" stroke-dasharray="3 4" stroke-width="2" d="M15 73L170 12"/><circle cx="${15+155*progress}" cy="${73-61*progress}" r="6" fill="#ffb342" stroke="#282248" stroke-width="2"/></svg>`+row(done+' / '+goals.length+' milestones',goals.find(x=>!x.done)?.name||'Plan your next goal',button('Edit','panel','Goals'));
      }
      case 'money':{
        const spent=sum(items('expense').filter(x=>x.date.startsWith(today.slice(0,7))),x=>x.amount),b=read('budget',0);
        return row(money(spent),'Spent this month',button('Add','panel','Money'))+(b?meter('Budget',spent*100/b,money(b)):'')+
          items('bill').map(x=>({...x,next:nextBill(x.date,today)})).sort((a,b)=>a.next.localeCompare(b.next)).map(x=>row(x.name,x.next,money(x.amount))).join('');
      }
      case 'agenda':return list(api.plan(today),x=>{
        const start=Date.parse(x.start),end=Date.parse(x.end),clock=now.getTime();
        return row(x.title,x.allDay?'All day':stamp(start)+(clock>=end?' · Done':''))+(start<=clock&&clock<end&&!x.allDay?meter('Now',(clock-start)*100/(end-start),Math.ceil((end-clock)/60000)+' min left'):'');
      },'No classes or events today.');
      case 'campus':return items('exam').filter(x=>!x.done&&x.date>=today).sort((a,b)=>a.date.localeCompare(b.date)).map(x=>row(x.name,x.date)).join('')+
        list(subjects(s),x=>meter(x.name,x.pct??0,x.held?x.pct+'% · '+(x.ok?Math.max(0,x.leave??x.left)+' safe to miss':Math.abs(x.left)+' to recover'):'No marks'),'Connect your timetable in College.');
      case 'sketch':return '<canvas width="640" height="340" aria-label="Freehand scratch pad"></canvas>'+button('Clear','erase')+' '+button('Undo','restore');
    }
  }
  const deck=['flip','garden','room','vinyl','recap'];
  const detail={resume:'Memory',agents:'Agents',recap:'Review',studio:'Studio',forecast:'Weather',money:'Money',campus:'College',trail:'Goals',agenda:'Calendar'};
  function cards(s,t,ids) {
    const hist=journal(s);
    const one=id=>{
      const k=id==='stack'?deck[stack]:id;
      const link=id==='stack'?button('Next →','cycle'): detail[id]?button('Open',id==='agenda'?'go':'panel',detail[id]):'';
      return [id,`<section class="card os-card w-${id}" data-w="${id}"><h2><span>${extras[k][0]}</span><small>${link}</small></h2><div class="os-body">${content(k,s,t,hist)}</div></section>`];
    };
    return Object.keys(extras).filter(id=>ids.has(id)).map(one);
  }
  const field=(label,name,type='text',more='')=>`<label>${label}<input type="${type}" name="${name}" required maxlength="240" ${more}></label>`;
  const price=field('Amount (₹)','amount','number','min="0.01" step="0.01" max="999999999"');
  function form(kind,title,s) {
    const dated=['exam','bill','expense','reset'].includes(kind);
    return `<form data-entry="${kind}">${kind==='budget'?'':field(title,'name')}${['budget','expense','bill'].includes(kind)?price:''}${dated?field(kind==='reset'?'Reset time':kind==='bill'?'First renewal':'Date','date',kind==='reset'?'datetime-local':'date',kind==='expense'?'value="'+s.today+'"':''):''}<button class="pill solid">${kind==='budget'?'Set budget':kind==='city'?'Get weather':'Add'}</button></form>`;
  }
  function records(kinds) {
    return track().filter(x=>kinds.includes(x.kind)).map(x=>row((x.done?'✓ ':'')+x.name,[x.kind,x.date,x.amount?money(x.amount):''].filter(Boolean).join(' · '),
      (['goal','exam','idea','release'].includes(x.kind)?button(x.done?'Reopen':'Done','done',x.id):button('Copy','copy',x.name))+button('Remove','remove',x.id))).join('')+(undoEntry?button('Undo removal','undo'):'');
  }
  function deadlines(){
    return items('exam').sort((a,b)=>Number(a.done)-Number(b.done)||a.date.localeCompare(b.date)).map(x=>
      row((x.done?'✓ ':'')+x.name,[x.type||'Coursework',x.date,!x.done&&x.date<state().today?'Overdue':''].filter(Boolean).join(' · '),
        button(x.done?'Reopen':'Done','done',x.id)+button('Edit','edit-exam',x.id)+button('Remove','remove',x.id))).join('')+
      (undoEntry?.kind==='exam'?button('Undo removal','undo'):'');
  }
  function coursework(){
    return '<div class="course-head"><h2>Assignments &amp; exams</h2>'+button('+ Add','panel','College','pill solid')+'</div>'+
      (deadlines()||empty('Add an assignment or exam and its due date.'));
  }
  function examForm(x){
    return '<form data-entry="exam" data-id="'+esc(x?.id)+'"><label>Type<select name="type"><option>Assignment</option><option '+(x?.type==='Exam'?'selected':'')+'>Exam</option></select></label>'+
      field('Title','name','text','value="'+esc(x?.name)+'"')+field('Due date','date','date','value="'+esc(x?.date)+'"')+
      '<button class="pill solid">'+(x?'Save changes':'Add')+'</button></form>';
  }
  const nav=['Search','Workspace','Gallery','Review','Memory','Goals','Money','Agents','Studio','College','Weather'];
  function page(name) {
    const s=state(),h=journal(s);
    switch(name){
      case 'Search':return '<input id="os-q" autocomplete="off" type="search" aria-label="Search or capture" placeholder="Find a project, note or action, or type a new task"><div id="os-results">'+search()+'</div>';
      case 'Workspace':return '<p>Switch layouts. Your current board is saved as you switch. Personal tiles follow you.</p><div class="os-layouts">'+['My board',...Object.keys(layouts)].map(k=>button(k,'layout',k,k===read('workspace','My board')?'pill solid':'pill')).join('')+'</div>'+
        '<h3>Also open with '+esc(read('workspace','My board'))+'</h3><p>Choose installed apps to launch next time you enter this layout.</p><div class="os-layouts">'+launchers().map(n=>button(n,'bind',n,read('apps.'+read('workspace','My board'),[]).includes(n)?'pill solid':'pill')).join('')+'</div><h3>Pin a project</h3>'+s.projects.map(p=>row(p.name,p.branch||'Project',button(read('pin','')===p.path?'Unpin':'Pin','pin',p.path)+button('Open','project',p.path))).join('');
      case 'Gallery':return '<p>Choose a widget to add it. Pin a widget to carry it into other layouts. Edit board lets you move, resize or remove it.</p><div class="os-gallery">'+Object.entries(widgets).map(([k,[label,w,height]])=>{
        const has=tiles().find(t=>t.id===k);
        return `<section><b>${esc(label)}</b><small>${has?has.w:w} × ${has?has.h:height}</small>${has?button('Find','find',k)+button(read('pins',[]).includes(k)?'Unpin':'Pin','carry',k):`<select data-size="${k}" aria-label="${esc(label)} size"><option value="m">Default</option><option value="s">Compact</option><option value="l">Large</option></select> `+button('+ Add','add',k)}${extras[k]&&k!=='sketch'?button('Preview','preview',k):''}</section>`;
      }).join('')+'</div>';
      case 'Review':return content('recap',s,null,h)+row('Weekly review',review(s,shift(s.today,-6),s.today,h).habits+' habit check-ins · '+review(s,shift(s.today,-6),s.today,h).targets+' completed targets on recorded days')+
        Object.entries(h).reverse().slice(0,21).map(([d,r])=>row(d,[...r.completed,...r.commits,...r.exports].join(' • ')||'No recorded completions')).join('');
      case 'Memory':return form('handoff','Where to resume',s)+form('memory','Decision, idea or reminder',s)+records(['handoff','memory']);
      case 'Goals':return content('trail',s,null,h)+form('goal','Milestone',s)+records(['goal']);
      case 'Money':return row('Monthly budget',money(read('budget',0)))+form('budget','',s)+form('expense','Expense',s)+form('bill','Monthly subscription',s)+records(['expense','bill']);
      case 'Agents':return '<p>Copy a resume command and paste it in Work → Shell inside the original project. Reset times are entered manually.</p>'+form('reset','Plan or tool',s)+records(['reset'])+content('agents',s,null,h);
      case 'Studio':return form('idea','Content idea',s)+form('release','Release or deployment',s)+records(['idea','release'])+'<h3>Recent exports</h3>'+content('studio',s,null,h);
      case 'College':return '<h3>Assignments &amp; exams</h3>'+examForm()+deadlines()+button('Open timetable and attendance','go','College','pill');
      case 'Weather':return '<p>Choosing a city sends its name and coordinates to Open-Meteo. No device location is requested.</p>'+form('city','City',s)+(read('city','')?button('Disconnect weather','forget')+weatherHtml():'');
    }
  }
  function show(name) {
    tab=name;
    root.innerHTML=`<div class="os-top"><h2 id="os-heading">${esc(name)}</h2>${button('Close','close','','pill')}</div><nav>${nav.map(n=>button(n,'panel',n,n===name?'pill solid':'pill')).join('')}</nav><div class="os-content">${page(name)}</div><p role="status"></p>`;
    if(!root.open)root.showModal();
    if(name==='Search')root.querySelector('input')?.focus();
    if(['Search','Agents','Studio','Weather','Review'].includes(name))poll();
  }
  const status=msg=>{if(root.open)root.querySelector('[role=status]').textContent=msg;else notify(msg)};
  const close=()=>{if(root.open)root.close();tab=''};
  root.addEventListener('close',()=>{if(!root.open)tab=''});
  const copy=async text=>{
    try { await navigator.clipboard.writeText(text);status('Copied.'); }
    catch { if(!root.open)show('Memory'); const i=document.createElement('textarea');i.value=text;i.readOnly=true;root.querySelector('[role=status]').replaceChildren(i);i.select(); }
  };
  async function execute(cmd,arg) {
    const s=state();
    switch(cmd) {
      case 'close':return close();
      case 'panel':return show(arg);
      case 'cycle':stack=(stack+1)%deck.length;redraw();if(root.open&&tab==='Gallery')return execute('preview','stack');return;
      case 'copy':return copy(arg);
      case 'edit-exam':{
        const x=items('exam').find(v=>v.id===arg);if(!x)return;
        show('College');root.querySelector('[data-entry=exam]').outerHTML=examForm(x);
        root.querySelector('[name=name]').focus();return;
      }
      case 'session':{
        const x=data.sessions?.find(t=>t.id===arg);
        if(x)return copy((x.tool==='Claude'?'claude --resume ':'codex resume ')+x.id);
        return;
      }
      case 'task':case 'capture':await post('/api/'+cmd,{text:arg});close();await refresh();return notify(cmd==='task'?'Target saved.':'Note captured.');
      case 'go':close();return go(arg);
      case 'note':close();if(!arg.startsWith('🧻 Napkins/'))go('Notes');return act('note',{path:arg});
      case 'music':return act('music',{t:arg});
      case 'launch':close();return act('launch',{n:arg});
      case 'media':return post('/api/reveal',{id:arg,preview:true});
      case 'project':close();return act('open',{path:arg});
      case 'focus':if(api.timer())return status('A focus session is already running.');close();return act('begin',{n:25,t:arg});
      case 'reveal':return post('/api/reveal',{id:arg});
      case 'bind':{
        const key='apps.'+read('workspace','My board'),names=read(key,[]);
        save(key,names.includes(arg)?names.filter(n=>n!==arg):[...names,arg]);break;
      }
      case 'carry':{
        const pins=read('pins',[]);
        save('pins',pins.includes(arg)?pins.filter(k=>k!==arg):[...pins,arg]);break;
      }
      case 'pin':save('pin',read('pin','')===arg?'':arg);break;
      case 'layout':{
        const prior=read('workspace','My board');
        if(prior!==arg){
          if(!Object.hasOwn(layouts,arg)&&arg!=='My board')return;
          save('layout.'+prior,tiles().map(({id,x,y,w,h})=>({id,x,y,w,h})));
          const saved=read('layout.'+arg,null)??preset(layouts[arg]||'',widgets);
          const personal=tiles().filter(x=>x.kind||read('pins',[]).includes(x.id)&&!saved.some(t=>t.id===x.id));
          const base=saved.filter(x=>Object.hasOwn(widgets,x.id));
          let y=Math.max(0,...base.map(x=>x.y+x.h));
          const custom=personal.map(t=>{
            const old=saved.find(x=>x.id===t.id);
            if(old)return {...t,...old};
            const copy={...t,y};y+=t.h;return copy;
          });
          await apply(settle([...base,...custom]));save('workspace',arg);
          for(const app of read('apps.'+arg,[]))if(launchers().includes(app))act('launch',{n:app}).catch(e=>notify(e.message));
        }
        close();go('Today');redraw();poll();return;
      }
      case 'preview':{
        const [id,html]=cards(s,api.timer(),new Set([arg]))[0];
        root.querySelector('.os-content').innerHTML=button('← Gallery','panel','Gallery','pill')+html.replace('data-w="'+id+'"','');
        return;
      }
      case 'add':case 'find':{
        const mode=root.querySelector('[data-size="'+arg+'"]')?.value;
        const [,w,h,minW,minH]=widgets[arg];
        const size=mode==='s'?{w:minW,h:minH}:mode==='l'?{w:Math.min(12,w+3),h:Math.min(30,h+3)}:{};
        close();go('Today');if(!tiles().some(t=>t.id===arg))await act('tile-on',{id:arg,size});
        document.querySelector('.board [data-w="'+arg+'"]')?.scrollIntoView({block:'center'});poll();return;
      }
      case 'remove':undoEntry=track().find(x=>x.id===arg);save('entries',track().filter(x=>x.id!==arg));break;
      case 'undo':if(undoEntry)save('entries',[undoEntry,...track()]);undoEntry=null;break;
      case 'done':save('entries',track().map(x=>x.id===arg?{...x,done:!x.done}:x));break;
      case 'forget':save('city','');weatherCity='';data.weather=null;break;
      case 'restore':case 'erase':{
        const old=read('drawing','');save('drawing',cmd==='restore'?read('prior',''):'');save('prior',old);
        const c=document.querySelector('.w-sketch canvas');if(c){c.width=c.width;delete c.dataset.ready;prepareSketch()}return;
      }
    }
    if(root.open)show(tab);redraw();
  }
  root.addEventListener('submit',e=>{
    e.preventDefault();
    const f=e.target,kind=f.dataset.entry,entry=Object.fromEntries(new FormData(f));
    try {
      if(kind==='budget')save('budget',+entry.amount);
      else if(!entry.name.trim())return status('Enter a name.');
      else if(kind==='exam'&&f.dataset.id){
        save('entries',track().map(x=>x.id===f.dataset.id?{...x,...entry,name:entry.name.trim()}:x));
      }else if(kind==='city'){
        if(entry.name.trim().length>80)return status('Use a shorter city name.');
        save('city',entry.name.trim());data.weather=null;weatherAt=0;
      }else save('entries',[{...entry,name:entry.name.trim(),amount:+entry.amount||0,kind,id:crypto.randomUUID(),created:Date.now()},...track()]);
      show(tab);redraw();
    }catch{status('Could not save. Check available storage.')}
  });
  document.addEventListener('click',e=>{
    const b=e.target.closest('button[data-os]');if(!b)return;
    b.disabled=true;
    execute(b.dataset.os,b.dataset.arg).catch(e=>status(e.message)).finally(()=>{b.disabled=false});
  });
  root.addEventListener('input',e=>{if(e.target.id==='os-q')root.querySelector('#os-results').innerHTML=search(e.target.value)});
  root.addEventListener('keydown',e=>{
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      const opts=[...root.querySelectorAll('#os-q, #os-results button')],i=opts.indexOf(e.target);
      if(i>=0){e.preventDefault();opts[(i+(e.key==='ArrowDown'?1:-1)+opts.length)%opts.length].focus()}
    }
    if(e.target.id==='os-q'&&e.key==='Enter'){
      e.preventDefault();
      const first=root.querySelector('#os-results button:not([data-os=task]):not([data-os=capture])');
      first?.click();
    }
  });
  document.addEventListener('keydown',e=>{
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&!e.shiftKey&&!e.altKey&&state()&&!e.target.closest('.xterm')&&!document.querySelector('#appearance[open]')&&!e.target.closest('.excalidraw')){
      e.preventDefault();show('Search');
    }
  });
  let weatherAt=0;
  async function poll() {
    if(!state()||document.hidden)return;
    const current=++sequence,has=k=>tiles().some(t=>t.id===k);
    const studio=has('studio')||has('recap')||tab==='Studio'||tab==='Review',agents=has('agents')||tab==='Agents'||tab==='Search';
    const city=read('city','');
    const requests=[];
    if(has('device'))requests.push(post('/api/device',{}).then(x=>({device:x})));
    if(studio||agents)requests.push(post('/api/workspace',{studio,agents}));
    if(city&&(has('forecast')||tab==='Weather')&&(weatherCity!==city||Date.now()-weatherAt>900000)){
      requests.push(post('/api/weather',{city}).then(x=>({weather:x})));
    }
    if(!requests.length)return;
    const responses=await Promise.allSettled(requests);
    if(current!==sequence)return;
    for(const r of responses)if(r.status==='fulfilled'){
      if(r.value.weather){if(city!==read('city',''))continue;weatherCity=city;weatherAt=Date.now()}
      Object.assign(data,r.value);
    }
    if(responses.some(r=>r.status==='rejected'))status('Some widgets are unavailable. Restart Hideout if it was just updated.');
    if(root.open&&['Studio','Review','Agents','Weather'].includes(tab)&&!root.querySelector('input:focus')&&![...root.querySelectorAll('input')].some(i=>i.value!==i.defaultValue))root.querySelector('.os-content').innerHTML=page(tab);
    if(tab==='Search'&&root.open&&!root.querySelector('#os-results :focus'))root.querySelector('#os-results').innerHTML=search(root.querySelector('#os-q').value);
    if(!root.open||tab!=='Gallery')redraw();
  }
  function prepareSketch(){
    const c=document.querySelector('.board .w-sketch canvas');if(!c||c.dataset.ready)return;
    c.dataset.ready='1';const g=c.getContext('2d');if(!g)return;
    const saved=read('drawing','');
    if(saved){const img=new Image();img.onload=()=>{if(saved===read('drawing',''))g.drawImage(img,0,0)};img.src=saved}
    const point=e=>{const r=c.getBoundingClientRect();return [(e.clientX-r.left)*c.width/r.width,(e.clientY-r.top)*c.height/r.height]};
    c.onpointerdown=e=>{c.setPointerCapture(e.pointerId);g.beginPath();g.moveTo(...point(e));g.lineCap='round';g.lineWidth=4;g.strokeStyle='#193354'};
    c.onpointermove=e=>{if(c.hasPointerCapture(e.pointerId)){g.lineTo(...point(e));g.stroke()}};
    c.onlostpointercapture=()=>{try{save('prior',read('drawing',''));save('drawing',c.toDataURL())}catch{notify('Sketch could not be saved.')}};
  }
  function tick() {
    const now=new Date();
    document.querySelectorAll('.board .os-flip').forEach(el=>el.querySelectorAll('b').forEach((b,i)=>{
      const value=String(i?now.getMinutes():now.getHours()).padStart(2,'0');
      if(b.textContent!==value){b.textContent=value;if(!matchMedia('(prefers-reduced-motion: reduce)').matches)b.animate?.([{transform:'rotateX(-80deg)'},{transform:'rotateX(0)'}],330)}
    }));
    const timer=api.timer();
    document.querySelector('.w-focus')?.style.setProperty('--sand',timer?Math.max(0,(timer.until-Date.now())/(timer.minutes*60000)):1);
  }
  setInterval(()=>{if(!document.hidden)tick()},1000);
  setInterval(poll,30000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)poll()});
  return {cards,coursework,show,poll,prepareSketch,tick,open:()=>root.open,active:()=>read('workspace','My board')};
}
