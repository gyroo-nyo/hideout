const labels={shell:'Shell',claude:'Claude',codex:'Codex',gemini:'Gemini',ollama:'Ollama',agy:'Antigravity'};
const avatar=k=>Object.hasOwn(labels,k)?`<i class="agent-icon" data-brand="${k}" aria-hidden="true"><img alt="" src="/agents/${k}.${k==='ollama'?'svg':'png'}"></i>`:'';
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
async function request(body,keepalive=false){
  const r=await fetch('/api/terminal',{method:'POST',headers:{'Content-Type':'application/json','X-Dark-Hour':'1'},body:JSON.stringify(body),keepalive});
  const j=await r.json();
  if(!r.ok)throw Error(j.error||'Terminal unavailable.');
  return j;
}
export function workPage(post){
  const root=document.createElement('div');
  root.id='work';
  const $=q=>root.querySelector(q);
  const sessions=new Set();
  let active,starting=false,grant,mac;
  root.innerHTML=`<aside class="work-rail" aria-label="Terminal sidebar">
    <div class="work-tools"><label>Project<select aria-label="Project"></select></label><div id="tools" aria-label="Agents"></div></div>
    <div class="work-history"><h2>Recent sessions</h2><button class="goal" id="reload-work">Refresh</button></div><div id="recent"></div>
    </aside><section class="work-main" aria-label="Terminal"><div class="work-console"><div id="tabs"></div><div id="panes"><div id="welcome"><b>›_</b><h2>Start a terminal</h2><p>Tab through the agents and press Enter to start. Use Shell for any local command.</p><p>For Google sign-in, try Antigravity. Gemini CLI also offers API key and Vertex AI options.</p></div></div></div>
    <p id="work-status" role="status"></p></section>`;
  const say=t=>$('#work-status').textContent=t;
  function select(s){
    active=s;
    root.dataset.brand=s?.agent||'shell';
    $('#welcome').hidden=!!s;
    for(const x of sessions){
      x.el.hidden=x!==s;
      x.tab.setAttribute('aria-pressed',String(x===s));
    }
    if(s)requestAnimationFrame(()=>{if(active===s&&root.isConnected){s.fit();s.term.focus()}});
  }
  function dispose(s){
    sessions.delete(s);
    if(!s.done)request({op:'close',id:s.id},true).catch(()=>{});
    s.observer?.disconnect();s.term.dispose();s.el.remove();s.tab.parentElement.remove();
    if(active===s)select([...sessions].at(-1));
  }
  async function start(agent){
    if(starting)return;
    starting=true;
    const project=$('select').value;
    say('Approve the terminal request on your computer.');
    let Terminal,id;
    try{
      ({Terminal}=await import('./vendor/xterm/xterm.mjs'));
      ({id,grant}=await request({op:'start',agent,project,grant}));
    }finally{starting=false}
    const term=new Terminal({fontFamily:'Menlo, Consolas, monospace',fontSize:14,lineHeight:1.2,allowTransparency:true,cursorBlink:!matchMedia('(prefers-reduced-motion: reduce)').matches,scrollback:5000,theme:{background:'#00000000',foreground:'#f5f7ff',selectionBackground:'#799bff60',cursor:'#7fdfbb'}});
    const el=document.createElement('div'), group=document.createElement('span');
    $('#panes').append(el);$('#tabs').append(group);
    const tab=document.createElement('button'),exit=document.createElement('button');
    group.append(tab,exit);
    tab.textContent=labels[agent]+' · '+(project.split(/[\\/]/).pop()||'Home');
    tab.insertAdjacentHTML('afterbegin',avatar(agent));
    exit.textContent='×';exit.setAttribute('aria-label','Close '+tab.textContent);
    const s={term,tab,el,id,agent};
    let queue=Promise.resolve();
    const send=data=>{queue=queue.then(()=>sessions.has(s)&&!s.done&&request({...data,id})).catch(e=>say(e.message))};
    try{
      sessions.add(s);
      term.open(el);
      term.onData(input=>{for(let i=0;i<input.length;i+=8000)send({op:'write',input:input.slice(i,i+8000)})});
      term.onResize(({cols,rows})=>send({op:'resize',cols,rows}));
      s.fit=()=>{
        if(!el.clientWidth||el.hidden)return;
        const box=el.querySelector('.xterm-screen')?.getBoundingClientRect();
        if(!box?.width||!box.height)return;
        term.resize(Math.max(2,Math.min(500,Math.floor((el.clientWidth-16)*term.cols/box.width))),Math.max(2,Math.min(200,Math.floor(el.clientHeight*term.rows/box.height))));
      };
      s.observer=new ResizeObserver(s.fit);s.observer.observe(el);
      tab.onclick=()=>select(s);
      exit.onclick=()=>{
        if(!s.done&&exit.textContent==='×'){exit.textContent='End session?';setTimeout(()=>exit.textContent='×',3500);return}
        dispose(s);
      };
      select(s);say('');
      while(sessions.has(s)){
        const r=await request({op:'read',id});
        if(!sessions.has(s))return;
        if(r.output){
          term.write(r.output);
          tab.classList.add('receiving');
          clearTimeout(s.idle);s.idle=setTimeout(()=>tab.classList.remove('receiving'),800);
        }
        if(r.done){s.done=true;term.options.disableStdin=true;term.writeln('\r\n[Session ended · '+r.code+']');tab.append(' · ended');break}
      }
    }catch(e){
      if(sessions.has(s)){s.observer?.disconnect();request({op:'close',id}).catch(()=>{});s.done=true;say(e.message);tab.append(' · disconnected');exit.onclick=()=>dispose(s)}
    }
  }
  async function refresh(){
    try{
      const {sessions:recent,tools}=await post('/api/workspace',{agents:true});
      $('#tools').innerHTML=Object.entries(labels).map(([key,label],i)=>`<button class="pill" data-tool="${key}" ${tools?.includes(key)?'':'disabled title="CLI not found. Use Shell if installed elsewhere."'}>${avatar(key)}${label}<kbd>${mac?"⌘":"Ctrl+"}⇧${i+1}</kbd></button>`).join('');
      $('#recent').innerHTML=recent.map(session=>{
        const title=esc(session.name||session.tool);
        const date=new Date(session.time).toLocaleDateString(undefined,{day:'numeric',month:'short'});
        return `<button class="session-row" data-copy="${esc(session.id)}" title="Copy resume command for ${title}" aria-label="Copy resume command for ${title} in ${esc(session.tool)}">
          ${avatar(session.tool.toLowerCase())}
          <span><strong>${title}</strong><small>${esc(session.tool)} · ${date}</small></span>
          <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="2"/><path d="M4 13H3V4a1 1 0 0 1 1-1h9v1"/></svg>
        </button>`;
      }).join('')||'<p>No recent Claude or Codex sessions.</p>';
      for(const b of root.querySelectorAll('[data-copy]'))b.onclick=async()=>{
        const x=recent.find(v=>v.id===b.dataset.copy);
        const command=(x.tool==='Claude'?'claude --resume ':'codex resume ')+x.id;
        try{await navigator.clipboard.writeText(command);say('Copied. Paste in Shell inside the original project.')}
        catch{const field=document.createElement('input');field.readOnly=true;field.value=command;b.replaceWith(field);field.select()}
      };
    }catch(e){say(e.message)}
  }
  $('#reload-work').onclick=refresh;
  $('#tools').onclick=e=>{
    const b=e.target.closest('[data-tool]');
    if(b&&!b.disabled)start(b.dataset.tool).catch(err=>say(err.message));
  };
  document.addEventListener('keydown',e=>{
    if(!root.isConnected||e.isComposing||document.querySelector('dialog[open]'))return;
    const buttons=[...root.querySelectorAll('[data-tool]:enabled')];
    const i=buttons.indexOf(e.target);
    if((mac?e.metaKey:e.ctrlKey)&&e.shiftKey&&!e.altKey){
      const digit=/^Digit([1-6])$/.exec(e.code);
      if(!digit&&e.code!=='KeyK')return;
      e.preventDefault();e.stopPropagation();
      if(e.repeat)return;
      if(digit)root.querySelectorAll('[data-tool]')[Number(digit[1])-1]?.click();
      else buttons[0]?.focus();
      return;
    }
    if(e.target.closest?.('.xterm')||e.metaKey||e.ctrlKey||e.altKey)return;
    if(e.key==='Tab'&&e.target===document.querySelector('#stage')&&!e.shiftKey&&buttons.length){
      e.preventDefault();buttons[0].focus();return;
    }
    if(e.key==='Tab'&&!e.shiftKey&&e.target===$('select')&&buttons.length){
      e.preventDefault();buttons[0].focus();return;
    }
    if(e.key==='Tab'&&i>=0){
      const next=buttons[i+(e.shiftKey?-1:1)]||(e.shiftKey?$('select'):$('#reload-work'));
      e.preventDefault();next.focus();return;
    }
    if(e.key==='Tab'&&e.target.closest?.('.work-rail')){
      const history=[$('#reload-work'),...root.querySelectorAll('[data-copy]')];
      const index=history.indexOf(e.target);
      const next=history[index+(e.shiftKey?-1:1)]||(e.shiftKey?buttons.at(-1):null);
      if(index>=0&&next){e.preventDefault();next.focus();return}
    }
    if(i<0)return;
    if(e.key==='Enter'){e.preventDefault();if(!e.repeat)buttons[i].click();return}
    if(e.key==='Escape'&&active){e.preventDefault();active.term.focus();return}
    const step={ArrowUp:-1,ArrowLeft:-1,ArrowDown:1,ArrowRight:1}[e.key];
    if(step&&buttons[i+step]){e.preventDefault();buttons[i+step].focus()}
  },true);
  window.addEventListener('pagehide',e=>{if(!e.persisted)for(const s of sessions)dispose(s)});
  return (stage,state)=>{
    if(root.isConnected)return;
    const prior=$('select').value;
    $('select').innerHTML='<option value="">Home</option>'+state.projects.map(p=>`<option value="${esc(p.path)}">${esc(p.name)}</option>`).join('');
    $('select').value=prior;if($('select').selectedIndex<0)$('select').selectedIndex=0;
    mac=state.system==='mac';
    stage.replaceChildren(root);select(active);
    refresh().then(()=>{if(!active&&root.isConnected&&(document.activeElement===stage||document.activeElement===document.body))$('[data-tool]:enabled')?.focus({preventScroll:true})});
  };
}
