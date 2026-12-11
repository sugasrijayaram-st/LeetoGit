(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const all = selector => [...document.querySelectorAll(selector)];
  const text = (id, value) => { $(id).textContent = value; };
  const node = (tag, value, cls) => { const n = document.createElement(tag); if (value !== undefined) n.textContent = value; if (cls) n.className = cls; return n; };
  const nav = all('[data-page]');
  function go(id) {
    document.querySelector('.heat-tooltip')?.remove();
    if (!nav.some(n => n.dataset.page === id)) id = 'overview';
    all('.page').forEach(p => p.classList.toggle('active', p.id === id));
    nav.forEach(n => n.dataset.page === id ? n.setAttribute('aria-current','page') : n.removeAttribute('aria-current'));
    text('toolbarTitle', nav.find(n => n.dataset.page === id).textContent.trim());
  }
  function navigate(id) { location.hash = id; go(id); }
  nav.forEach(n => n.addEventListener('click', () => navigate(n.dataset.page)));
  all('[data-go]').forEach(n => n.addEventListener('click', () => navigate(n.dataset.go)));
  window.addEventListener('hashchange', () => go(location.hash.slice(1)));
  go(location.hash.slice(1));
  const defaults = { useDifficultyFolder:false,useLanguageFolder:false,useTimestampFilename:false,autoCommitSolutionPost:true,leetogit_reduce_motion:false };
  const theme = value => {
    const light = value === 'light' || (!value && matchMedia('(prefers-color-scheme: light)').matches);
    document.body.classList.toggle('light',light);
    for(const id of ['theme','themeSelect']) { $(id).setAttribute('aria-pressed',String(light)); $(id).setAttribute('aria-label',light?'Switch to dark mode':'Switch to light mode'); $(id).title=$(id).getAttribute('aria-label'); }
  };
  for (const id of ['theme','themeSelect']) $(id).addEventListener('click', async () => {
    const value = document.body.classList.contains('light')?'dark':'light';
    theme(value); try { await chrome.storage.local.set({leetogit_theme:value}); } catch { text('settings-status','Could not save theme.'); }
  });
  function applyPrefs(data) {
    theme(data.leetogit_theme);
    all('[data-pref]').forEach(n => { n.checked = data[n.dataset.pref] ?? defaults[n.dataset.pref]; });
    document.body.classList.toggle('reduce-motion',Boolean(data.leetogit_reduce_motion));
    if (document.activeElement !== $('commit')) $('commit').value = data.custom_commit_message || '';
  }
  all('[data-pref]').forEach(n => n.addEventListener('change',async () => {
    try { await chrome.storage.local.set({[n.dataset.pref]:n.checked}); text('settings-status','Preference saved.'); }
    catch { n.checked = !n.checked; text('settings-status','Preference could not be saved.'); }
  }));
  async function saveTemplate(value) { try { await chrome.storage.local.set({custom_commit_message:value}); $('commit').value=value||''; text('settings-status','Commit template saved.'); } catch { text('settings-status','Could not save template.'); } }
  $('save-commit').addEventListener('click',()=>saveTemplate($('commit').value.trim()||null));
  $('reset-commit').addEventListener('click',()=>saveTemplate(null));
  const successful = new Set(['success','updated','unchanged','repaired','metadata']);
  const labels = {success:'Synced',updated:'Updated',unchanged:'Already synced',repaired:'Repaired',metadata:'Files updated',failure:'Incomplete',rejected:'Not accepted',unverified:'Not verified'};
  let events = [];
  let renderedActivityKey = null;
  const localDay = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  const parseDay = s => new Date(`${s}T12:00:00`);
  function addDays(d,n){const c=new Date(d);c.setDate(c.getDate()+n);return c;}
  const formatDay = d => d.toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'});
  function table() {
    const filter=$('filter').value;
    const rows=events.filter(e=>filter==='all'||(filter==='synced'&&successful.has(e.kind))||(filter==='failed'&&e.kind==='failure')||(filter==='other'&&!successful.has(e.kind)&&e.kind!=='failure'));
    const body=$('activity-body');body.replaceChildren();
    if(!rows.length){const tr=node('tr'),td=node('td','No recorded activity matches this filter.','muted');td.colSpan=4;tr.append(td);body.append(tr);return;}
    for(const e of rows){const tr=node('tr'),td=node('td');td.append(node('strong',e.problem||'Unknown problem'),node('br'),node('small',formatDay(new Date(e.at))));tr.append(td,node('td',e.language||'\u2014'),node('td',e.runtime||'\u2014'),node('td',labels[e.kind]||e.kind,successful.has(e.kind)?'green':e.kind==='failure'?'red':'muted'));body.append(tr);}
  }
  $('filter').addEventListener('change',table);
  function heat(id,weeks,byDay){
    const root=$(id),today=parseDay(localDay(new Date())),start=addDays(today,-((today.getDay()+6)%7)-7*(weeks-1));
    const range=[...byDay.entries()].filter(([k])=>k>=localDay(start)&&k<=localDay(today)).reduce((s,[,m])=>s+m.size,0);
    let current=0,longest=0,run=0,prev=null;
    for(const key of [...byDay.keys()].sort()){run=prev&&localDay(addDays(parseDay(prev),1))===key?run+1:1;longest=Math.max(longest,run);prev=key;}
    let cursor=today;if(!byDay.has(localDay(cursor)))cursor=addDays(cursor,-1);while(byDay.has(localDay(cursor))){current++;cursor=addDays(cursor,-1);}
    root.innerHTML=`<div class="row between heading-small"><div><h3>Daily contributions</h3><small>Unique successfully synced problems per day</small></div><small>Last ${weeks} weeks</small></div><div class="heat-summary"><div><strong>${range}</strong><small>Daily solves in range</small></div><div><strong>${current} day${current === 1 ? "" : "s"}</strong><small>Current streak</small></div><div><strong>${longest} day${longest === 1 ? "" : "s"}</strong><small>Longest tracked streak</small></div></div><div class="heat-scroll"><div class="heat-layout"><div class="heat-weekdays"><span></span><span>Mon</span><span></span><span>Wed</span><span></span><span>Fri</span><span></span><span>Sun</span></div><div class="heat-main"><div class="heat-months" aria-hidden="true"></div><div class="heat-cells" role="group" aria-label="Choose an activity date"></div></div></div></div><div class="row heat-legend"><small>Less</small>${[0,1,2,3,4].map(n=>`<span class="heat-key" data-level="${n}"></span>`).join('')}<small>More</small></div><div class="heat-detail" aria-live="polite"></div><small>Calendar includes locally recorded successful syncs only. Earlier repository solutions are counted above, not imported into the calendar.</small>`;
    const months=root.querySelector('.heat-months'),cells=root.querySelector('.heat-cells'),detail=root.querySelector('.heat-detail');let selected,lastMonth=-1;
    function dayContent(d, container, limit=Infinity) {
      const list=[...(byDay.get(localDay(d))||new Map()).values()];
      container.replaceChildren();
      const head=node('div',undefined,'heat-day-header');
      head.append(node('span',d.toLocaleDateString(undefined,{weekday:'long',month:'short',day:'numeric',year:'numeric'}),'heat-date'),node('strong',`${list.length} problem${list.length===1?'':'s'} synced`,list.length?'green':'muted'));
      container.append(head);
      if(!list.length) container.append(node('p','No recorded successful syncs on this day.','heat-empty'));
      const items=node('div',undefined,'heat-day-list');
      for(const e of list.slice(0,limit)){
        const row=node('div',undefined,'heat-problem'),info=node('div');
        const name=String(e.problem).replace(/-/g,' ');
        info.append(node('strong',name),node('small',[e.language,e.runtime].filter(Boolean).join(' \u00b7 ')||'Language unavailable'));
        row.append(node('span','\u2713','heat-check'),info);items.append(row);
      }
      if(items.childElementCount)container.append(items);
      if(list.length>limit)container.append(node('small',`+${list.length-limit} more \u00b7 select this day to view all`,'muted'));
    }
    function select(d,b){selected?.setAttribute('aria-pressed','false');selected=b;b.setAttribute('aria-pressed','true');dayContent(d,detail);}
    function hideTooltip(){document.querySelector('.heat-tooltip')?.remove();}
    function showTooltip(d,b){
      hideTooltip();const tip=node('div',undefined,'heat-tooltip');tip.id='heat-tooltip';tip.setAttribute('role','tooltip');dayContent(d,tip,4);document.body.append(tip);
      const r=b.getBoundingClientRect(),t=tip.getBoundingClientRect();
      tip.style.left=`${Math.max(8,Math.min(innerWidth-t.width-8,r.left+r.width/2-t.width/2))}px`;
      tip.style.top=`${Math.max(8,r.top-t.height-10>=8?r.top-t.height-10:Math.min(innerHeight-t.height-8,r.bottom+10))}px`;
      b.setAttribute('aria-describedby',tip.id);
    }
    for(let w=0;w<weeks;w++){const d=addDays(start,w*7);months.append(node('span',d.getMonth()!==lastMonth?d.toLocaleDateString(undefined,{month:'short'}):''));lastMonth=d.getMonth();}
    for(let i=0;i<weeks*7;i++){const d=addDays(start,i),key=localDay(d),n=byDay.get(key)?.size||0,b=node('button',undefined,'heat-cell');b.type='button';b.dataset.level=n===0?0:n===1?1:n<=3?2:n<=5?3:4;b.setAttribute('aria-pressed','false');b.setAttribute('aria-label',`${formatDay(d)}: ${n} recorded problems`);b.dataset.date=key;if(key>localDay(today)){b.classList.add('future');b.disabled=true;}else { b.addEventListener('click',()=>{select(d,b);hideTooltip();}); b.addEventListener('mouseenter',()=>showTooltip(d,b)); b.addEventListener('mouseleave',()=>{hideTooltip();b.removeAttribute('aria-describedby');}); b.addEventListener('focus',()=>showTooltip(d,b)); b.addEventListener('blur',()=>{hideTooltip();b.removeAttribute('aria-describedby');}); }cells.append(b);if(key===localDay(today))select(d,b);}
  }
  function activity(){
    document.querySelector('.heat-tooltip')?.remove();
    table();const recent=$('recent-activity');recent.replaceChildren();
    if(!events.length)recent.append(node('p','No activity recorded yet. Submit a solution to get started.','muted'));
    for(const e of events.slice(0,4)){const row=node('div',undefined,'row between activity-item'),info=node('div');info.append(node('strong',e.problem||'Unknown problem'),node('br'),node('small',`${e.language||'\u2014'} \u00b7 ${formatDay(new Date(e.at))}`));row.append(info,node('span',labels[e.kind]||e.kind,successful.has(e.kind)?'green':'muted'));recent.append(row);}
    const last=events.find(e=>e.runtime);text('last-result',last?.runtime||'\u2014');text('last-description',last?`${last.problem} \u00b7 ${last.language||'\u2014'}`:'No recorded runtime');
    const byDay=new Map(),languages=new Map();
    for(const e of events.filter(e=>successful.has(e.kind)&&e.problem)){const day=localDay(new Date(e.at));if(!byDay.has(day))byDay.set(day,new Map());byDay.get(day).set(e.problem,e);if(e.language)languages.set(e.language,(languages.get(e.language)||0)+1);}
    heat('overviewHeat',12,byDay);heat('analyticsHeat',52,byDay);
    const chart=$('weekly-chart');chart.replaceChildren();const today=parseDay(localDay(new Date())),days=Array.from({length:7},(_,i)=>addDays(today,i-6)),counts=days.map(d=>events.filter(e=>successful.has(e.kind)&&localDay(new Date(e.at))===localDay(d)).length),max=Math.max(1,...counts);days.forEach((d,i)=>{const col=node('div'),bar=node('i');bar.style.height=`${counts[i]/max*75}%`;bar.title=`${counts[i]} recorded syncs`;col.append(node('small',String(counts[i])),bar,node('small',d.toLocaleDateString(undefined,{weekday:'short'})));chart.append(col);});
    const lang=$('language-breakdown');lang.replaceChildren();const total=[...languages.values()].reduce((a,b)=>a+b,0);if(!total)lang.append(node('p','No recorded successful syncs yet.','muted'));for(const [name,count] of [...languages].sort((a,b)=>b[1]-a[1])){const row=node('div',undefined,'row between');row.append(node('span',name),node('strong',`${Math.round(count/total*100)}%`));lang.append(row);}
  }
  function repositionHeatTooltip() {
    const tip = document.getElementById('heat-tooltip');
    if (!tip) return;

    const anchor =
      document.querySelector('.heat-cell[aria-describedby="heat-tooltip"]:hover') ||
      document.querySelector('.heat-cell[aria-describedby="heat-tooltip"]:focus');

    if (!anchor) {
      tip.remove();
      return;
    }

    const r = anchor.getBoundingClientRect();

    if (
      r.bottom <= 0 ||
      r.top >= innerHeight ||
      r.right <= 0 ||
      r.left >= innerWidth
    ) {
      tip.remove();
      anchor.removeAttribute('aria-describedby');
      return;
    }

    const t = tip.getBoundingClientRect();

    tip.style.left = `${Math.max(
      8,
      Math.min(innerWidth - t.width - 8,
      r.left + r.width / 2 - t.width / 2)
    )}px`;

    tip.style.top = `${Math.max(
      8,
      r.top - t.height - 10 >= 8
        ? r.top - t.height - 10
        : Math.min(innerHeight - t.height - 8, r.bottom + 10)
    )}px`;
  }

  window.addEventListener('scroll', repositionHeatTooltip, true);
  window.addEventListener('resize', repositionHeatTooltip);
  document.addEventListener('keydown',e=>{if(e.key==='Escape')document.querySelector('.heat-tooltip')?.remove();});
  let switching=false;
  $('switch-form').addEventListener('submit',async e=>{
    e.preventDefault();if(switching)return;
    const input=$('new-repository'),repo=input.value.trim();
    if(!/^[A-Za-z0-9][A-Za-z0-9-]*\/[A-Za-z0-9_.-]+$/.test(repo)||['.','..'].includes(repo.split('/')[1])){text('switch-status','Enter a valid owner/repository name.');input.focus();return;}
    switching=true;input.disabled=true;$('switch-repository').disabled=true;
    text('switch-status','Verifying repository access\u2026');
    try{
      const result=await chrome.runtime.sendMessage({action:'leetogitSwitchRepository',repository:repo});
      if(!result?.ok)throw Error(result?.error||'Repository switch unavailable');
      text('switch-status',`Destination: ${result.repository}. ${result.changed?'Future uploads will use this repository.':'Already configured.'}`);
      input.value='';await load();await view.refresh();
    }catch(error){text('switch-status',error.message);}
    finally{switching=false;input.disabled=false;$('switch-repository').disabled=false;}
  });
  let revision=0;
  async function load(){const version=++revision;const data=await chrome.storage.local.get(null);if(version!==revision)return;applyPrefs(data);const repo=data.leethub_token&&typeof data.leethub_hook==='string'&&/^[\w.-]+\/[\w.-]+$/.test(data.leethub_hook)?data.leethub_hook:null;const recentRepos=$('recent-repositories');recentRepos.replaceChildren();for(const name of Array.isArray(data.leetogit_recent_repositories)?data.leetogit_recent_repositories:[]){if(typeof name==='string'){const opt=node('option');opt.value=name;recentRepos.append(opt);}} $('switch-repository').disabled=switching||!repo; const snap=data.leetogit_registry_active;const verified=repo&&snap?.repo===repo.toLowerCase()&&snap.counts;all('[data-repo]').forEach(n=>n.textContent=repo||'No repository connected');text('repo-count',repo?'1':'0');text('connection-status',verified?'Repository counts verified':repo?'Connection saved \u00b7 verification pending':'Connect GitHub to start');text('side-status',repo?'Repository configured':'Not connected');text('repo-status',verified?'Verified counts available':repo?'Not verified':'Disconnected');text('repo-meta',verified?`${snap.branch} \u00b7 ${new Date(snap.refreshedAt).toLocaleString()}`:'No verified branch');$('repo-link').hidden=!repo;if(repo)$('repo-link').href=`https://github.com/${repo}`;else $('repo-link').removeAttribute('href');for(const name of ['easy','medium','hard']){const count=verified&&Number.isSafeInteger(snap.counts[name])?snap.counts[name]:null;all(`[data-count="${name}"]`).forEach(n=>n.textContent=count??'\u2014');$(`${name}-bar`).style.width=`${count!==null&&snap.counts.solved?100*count/snap.counts.solved:0}%`;}
    events=repo?Object.entries(data).filter(([k,v])=>k.startsWith('leetogit_activity_v1:')&&v?.repo===repo.toLowerCase()&&Number.isFinite(Date.parse(v.at))).map(([,v])=>v).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)):[];
    const activityKey = JSON.stringify([
      repo?.toLowerCase() || null,
      localDay(new Date()),
      events
    ]);

    if (renderedActivityKey !== activityKey) {
      activity();
      renderedActivityKey = activityKey;
    }
  }
  const view=LeetoGitRegistryView.create({button:$('refresh-counts'),status:message=>text('registry-status',message)});
  chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local')load().catch(()=>text('registry-status','Could not load local workspace data.'));});
  load().then(()=>view.start()).catch(()=>text('registry-status','Could not initialize workspace.'));
})();
