import {demoRequest} from '../demo-api.js';
const $=id=>document.getElementById(id);
const modules={'流动性':['流动性'],'业务记录':['保费记录','返佣记录','充提币记录','历史成交'],'运营设置':['保费设定','返佣设定','白名单']};
const lastTab=Object.fromEntries(Object.entries(modules).map(([name,tabs])=>[name,tabs[0]]));
const filters={account:'',from:'',to:''};
let section='流动性',tab='流动性',db,key=sessionStorage.getItem('mg-admin-session')||'',csvRows=[];
const fmt=n=>Number(n).toFixed(2);
const date=n=>new Date(n).toLocaleString('zh-CN',{hour12:false});
const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const table=(cols,rows)=>'<div class="scroll"><table><thead><tr>'+cols.map(c=>'<th>'+esc(c)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(c=>'<td>'+esc(c)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'+(rows.length?'':'<div class="empty">暂无记录</div>');
async function request(body,endpoint){
 const res=await demoRequest(endpoint||(body?'/api/config':'/api/console'),{method:body?'POST':'GET',headers:{'Content-Type':'application/json','X-Preview-Session':key},body:body?JSON.stringify(body):undefined});
 const data=await res.json();
 if(res.status===401)clearSession();
 if(!res.ok)throw Error(data.error);db=data;
}
const input=(name,value)=>`<input aria-label="${name}" type="number" min="0" step="any" value="${value}">`;
const nav=$('nav'), navScroll=$('navScroll');
let navTabs=[],navigationVersion=0;
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');

function updateNavFades(){
 if(!navTabs.length)return;
 const bounds=navScroll.getBoundingClientRect();
 navScroll.classList.toggle('fade-left',navTabs[0].getBoundingClientRect().left<bounds.left-1);
 navScroll.classList.toggle('fade-right',navTabs.at(-1).getBoundingClientRect().right>bounds.right+1);
}
function alignNav(center=false){
 if(!navScroll.clientWidth)return;
 const active=nav.querySelector('[aria-selected="true"]');
 if(!active)return;
 const last=navTabs.at(-1);
 const overflowing=last.offsetLeft+last.offsetWidth+16>navScroll.clientWidth;
 nav.style.paddingRight=overflowing?Math.max(16,(navScroll.clientWidth-last.offsetWidth)/2)+'px':'16px';
 nav.style.setProperty('--indicator-x',active.offsetLeft+'px');
 nav.style.setProperty('--indicator-width',active.offsetWidth+'px');
 if(center)navScroll.scrollTo({left:active.offsetLeft+(active.offsetWidth-navScroll.clientWidth)/2,behavior:reducedMotion.matches?'instant':'smooth'});
 updateNavFades();
}
function renderNav(){
 $('pageTitle').textContent=section;
 const compact=modules[section].length===1;
 $('tabBar').hidden=compact;
 const sectionButtons=[...$('sections').children];
 sectionButtons.forEach((button,index)=>{
   const selected=button.dataset.section===section;
   button.setAttribute('aria-pressed',String(selected));
   if(selected)$('sections').style.setProperty('--section-index',index);
 });
 if(nav.dataset.section!==section){
   navObserver.disconnect();
   nav.dataset.section=section;
   nav.setAttribute('aria-label',section);
   nav.innerHTML=compact?'':modules[section].map((name,i)=>`<button type="button" id="sub-tab-${i}" role="tab" aria-controls="panel" data-tab="${name}">${name}</button>`).join('');
   navTabs=Array.from(nav.children);
   navScroll.scrollLeft=0;
   navObserver.observe(navScroll);
   navTabs.forEach(button=>navObserver.observe(button));
 }
 $('panel').setAttribute('role',compact?'region':'tabpanel');
 if(compact){$('panel').setAttribute('aria-labelledby','pageTitle');return;}
 const active=navTabs[modules[section].indexOf(tab)];
 const changed=active.getAttribute('aria-selected')!=='true';
 for(const button of navTabs){
   button.setAttribute('aria-selected',String(button===active));
   button.tabIndex=button===active?0:-1;
 }
 $('panel').setAttribute('aria-labelledby',active.id);
 alignNav(changed);
}
navScroll.addEventListener('scroll',updateNavFades,{passive:true});
const navObserver=new ResizeObserver(()=>alignNav(true));
nav.addEventListener('keydown',e=>{
 const index=navTabs.indexOf(e.target);
 if(index<0)return;
 const next={ArrowRight:(index+1)%navTabs.length,ArrowLeft:(index+navTabs.length-1)%navTabs.length,Home:0,End:navTabs.length-1}[e.key];
 if(next===undefined)return;
 e.preventDefault();
 navTabs[next].focus({preventScroll:true});
 navTabs[next].click();
});
const positionCols=['账户编号','账户','方向','数量（手）','开仓价','保费交易'];
const historyCols=[...positionCols,'平仓价','用户盈亏','亏损补贴','平仓时间'];
const positionRow=o=>[o.id,o.account,o.side==='long'?'多':'空',o.qty,fmt(o.price),o.insured?'是':'否'];
const historyRow=o=>[...positionRow(o),fmt(o.exit),fmt(o.pnl),fmt(o.bonus),date(o.now)];
const numberText=n=>(Number(n)||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const rateFields=[['fee','手续费 %'],['premium','保费 %'],['refs','直属门槛'],['volume','团队交易量（手）']];

function recordList(columns,rows,summary){
 if(!rows.length)return '<div class="empty">暂无记录</div>';
 const cards=rows.map(row=>{
   const [title,value,note]=summary(row);
   const fields=columns.map((col,i)=>`<div><dt>${esc(col)}</dt><dd>${esc(row[i])}</dd></div>`).join('');
   return `<details><summary><strong>${esc(title)}</strong><b>${esc(value)}</b><small>${esc(note)}</small></summary><dl>${fields}</dl></details>`;
 }).join('');
 return `<div class="desktop-records">${table(columns,rows)}</div><div class="mobile-records">${cards}</div>`;
}
function recordFilters(){
 return `<form class="record-filters" id="recordFilters">
   <label><span>账户编号</span><input name="account" type="search" value="${esc(filters.account)}" placeholder="搜索账户编号"></label>
   <label class="record-date">开始日期<input type="date" name="from" value="${esc(filters.from)}"></label>
   <label class="record-date">结束日期<input type="date" name="to" value="${esc(filters.to)}"></label>
   <button type="reset" class="record-reset">重置</button>
   <button type="button" class="record-show-filter" id="showRecordFilters" aria-haspopup="dialog" aria-controls="recordFilterDialog">筛选</button>
   <div class="record-applied" id="recordApplied" hidden></div>
 </form><div id="recordResults"></div>
 <dialog id="recordFilterDialog" aria-labelledby="recordFilterTitle">
   <div class="cardhead"><h2 id="recordFilterTitle">筛选日期</h2><button type="button" data-filter-cancel aria-label="取消日期筛选">×</button></div>
   <form id="recordDateForm">
     <label>开始日期<input type="date" name="from"></label>
     <label>结束日期<input type="date" name="to"></label>
     <p class="error" role="alert" id="recordFilterError"></p>
     <div class="record-sheet-actions"><button type="reset">重置日期</button><button class="submit" type="submit">应用筛选</button></div>
   </form>
 </dialog>`;
}
function updateAppliedDates(){
 const active=Boolean(filters.from||filters.to);
 $('showRecordFilters').textContent=active?'筛选 · 1':'筛选';
 const applied=$('recordApplied');
 applied.hidden=!active;
 applied.textContent=active?`${filters.from||'不限开始日期'} 至 ${filters.to||'不限结束日期'}`:'';
}
function recordEmpty(label){
 if(!filters.account.trim()&&!filters.from&&!filters.to)return `<p class="record-empty">暂无${label}</p>`;
 return '<div class="record-empty">没有符合条件的记录<button type="reset" form="recordFilters">清除筛选</button></div>';
}
function renderRecords(){
 const results=$('recordResults');
 updateAppliedDates();
 const start=filters.from?new Date(filters.from+'T00:00:00').getTime():-Infinity;
 const end=filters.to?new Date(filters.to+'T23:59:59.999').getTime():Infinity;
 if(start>end){results.innerHTML='<p class="error" role="alert">结束日期须晚于或等于开始日期</p>';return;}
 const users=Object.values(db.users).filter(u=>u.id.toLowerCase().includes(filters.account.trim().toLowerCase()));
 const inRange=x=>x.now>=start&&x.now<=end;
 const newest=(a,b)=>b.now-a.now;
 if(tab==='历史成交'){
   const rows=users.flatMap(u=>u.history.filter(inRange).map(o=>({...o,id:u.id}))).sort(newest).map(historyRow);
   csvRows=[historyCols,...rows];
   results.innerHTML='<div class="record-heading"><h3>历史成交</h3><button data-export>下载成交明细</button></div>'+(rows.length?recordList(historyCols,rows,r=>[r[0],r[3]+' 手',r[9]+' · '+r[2]]):recordEmpty(tab));
   return;
 }
 const kindMatches=kind=>tab==='返佣记录'?kind.endsWith('返佣'):tab==='保费记录'?['保费交费','自动续保'].includes(kind):['模拟转入','模拟转出'].includes(kind);
 const entries=users.flatMap(u=>u.ledger.filter(x=>inRange(x)&&kindMatches(x.kind)).map(x=>({...x,id:u.id}))).sort(newest);
 const columns=['发生时间','账户编号','账户','类型','金额'];
 const rows=entries.map(x=>[date(x.now),x.id,x.account,x.kind,fmt(x.amount)]);
 let accounts='';
 if(tab==='保费记录'){
   const ids=new Set(entries.map(x=>x.id));
   const accountsWithPlan=users.filter(u=>ids.has(u.id)||(!filters.from&&!filters.to&&u.plan));
   const planRows=accountsWithPlan.map(u=>[u.id,u.plan?date(u.plan.end):'—',fmt(u.balance.A),u.plan?.renew?'是':'否']);
   accounts=`<details class="policy-summary"><summary>账户保单现状 <span>${planRows.length} 个账户</span></summary>`+recordList(['账户编号','有效期至','A 账户余额','到期续保'],planRows,r=>[r[0],r[2], '有效期至 '+r[1]])+'</details>';
 }
 const list=rows.length?recordList(columns,rows,r=>[r[1],r[4],r[0]+' · '+r[3]]):recordEmpty(tab==='保费记录'?'保费流水':tab);
 results.innerHTML=`<h3>${tab}</h3>`+list+accounts;
}
function rateSummary(fee,premium){
 const percentage=value=>value===''?'—':value+'%';
 return '手续费 '+percentage(fee)+' · 保费 '+percentage(premium);
}
$('panel').addEventListener('input',e=>{
 const row=e.target.closest('.rate-level');
 if(!row)return;
 const [fee,premium]=row.querySelectorAll('input');
 row.querySelector('.rate-summary').textContent=rateSummary(fee.value,premium.value);
});
function ratesForm(users){
 const rows=db.rates.map((rate,index)=>`<tr class="rate-level" data-open="${index===0}">
   <th scope="row"><span class="desktop-level">V${index+1}</span><button type="button" data-rate-toggle aria-expanded="${index===0}">V${index+1}<small class="rate-summary">${esc(rateSummary(rate.fee,rate.premium))}</small><span class="rate-chevron" aria-hidden="true">⌄</span></button></th>
   ${rateFields.map(([key,label])=>`<td><label><span>${label}</span>${input(label,rate[key])}</label></td>`).join('')}
 </tr>`).join('');
 const teamRows=users.map(u=>[u.id,u.ref||'—',u.volume]);
 return `<div class="settings-split rates-workspace">
   <section class="card settings-editor rates-form" aria-labelledby="ratesTitle">
     <div class="editor-heading"><h2 id="ratesTitle">等级费率</h2><span>${db.rates.length} 个等级</span></div>
     <table aria-labelledby="ratesTitle"><thead><tr><th scope="col">等级</th>${rateFields.map(([,label])=>'<th scope="col">'+label+'</th>').join('')}</tr></thead><tbody id="rates">${rows}</tbody></table>
     <div class="editor-actions"><button class="submit" data-save>保存返佣设置</button></div>
   </section>
   <section class="card settings-editor team-panel" aria-labelledby="teamTitle">
     <div class="editor-heading"><h2 id="teamTitle">团队关系</h2><span>${users.length} 个账户</span></div>
     ${table(['账户编号','上级账户','本人交易量（手）'],teamRows)}
   </section>
 </div>`;
}
function premiumSettings(){
 return `<section class="settings-layout" aria-labelledby="premiumTitle">
   <div class="settings-context">
     <h2 id="premiumTitle">保费档位</h2>
     <p>为不同交易手数设置保费。手数和保费均须逐档递增，最多可设置 20 档。</p>
   </div>
   <div class="card settings-editor">
     <div class="editor-heading"><h3>档位明细</h3><span id="tierCount">${db.plans.length} / 20</span></div>
     <table class="premium-grid"><thead><tr><th scope="col">保险交易量（手）</th><th scope="col">保费</th><th scope="col">操作</th></tr></thead>
       <tbody id="plans">${db.plans.map(p=>planRow(p.qty,p.fee)).join('')}</tbody></table>
     <div class="editor-actions"><button data-add ${db.plans.length>=20?'disabled':''}>增加档位</button><button class="submit" data-save>保存档位</button></div>
   </div>
 </section>`;
}
function whitelistSettings(){
 return `<section class="settings-layout" aria-labelledby="reviewTitle">
   <div class="settings-context">
     <h2 id="reviewTitle">返佣资格审核</h2>
     <p>开启后，仅名单内的账户可获得返佣。</p>
     <label class="review-option"><input type="checkbox" role="switch" id="review" ${db.review?'checked':''}><span>启用返佣资格审核</span></label>
   </div>
   <div class="card settings-editor">
     <div class="editor-heading"><h3><label for="ids">允许返佣的账户</label></h3></div>
     <p class="field-note" id="idFormat">填写演示账户编号，每行一个。</p>
     <textarea id="ids" rows="5" aria-describedby="idFormat" spellcheck="false" autocapitalize="none">${esc(db.allowed.join('\n'))}</textarea>
     <div class="editor-actions"><button class="submit" data-save>保存名单</button></div>
   </div>
 </section>`;
}
function render(){
 $('login').hidden=true;$('dashboard').hidden=false;$('logout').hidden=false;
 renderNav();
 const us=Object.values(db.users);
 let html='', controls='';
 if(tab==='流动性'){
   const positions=us.flatMap(u=>u.orders.map(x=>({...x,id:u.id})));
   const closed=us.flatMap(u=>u.history.map(x=>({...x,id:u.id}))).sort((a,b)=>b.now-a.now);
   const apos=positions.filter(o=>o.account==='A'),locked=apos.reduce((s,o)=>s+o.qty*100,0),aClosed=closed.filter(o=>o.account==='A');
   const unreal=apos.reduce((sum,o)=>sum+((3790+Math.sin(db.tick*.81)*4+Math.sin(db.tick*.37)*2)-o.price)*o.qty*(o.side==='long'?-1:1),0);
   const positionsBody=positions.length
     ? recordList(positionCols,positions.map(positionRow),r=>[r[0],r[2]+' · '+r[3]+' 手',r[1]+' 账户 · 开仓价 '+r[4]])
     : '<p class="positions-empty">当前没有持仓</p>';
   html=`<section class="pool-summary" aria-label="流动性概览"><div class="market-heading"><h2>XAU / GOLD</h2><span class="accept-state" data-open="${db.accepting}">${db.accepting?'接单中':'已暂停接单'}</span></div>
   <div class="pool-overview">
     <dl class="pool-balance"><dt>可用流动性</dt><dd><strong>${numberText(db.pool-locked)}</strong><span>模拟计价单位</span></dd></dl>
     <dl class="pool-breakdown"><div><dt>资金池总额</dt><dd>${numberText(db.pool)}</dd></div><div><dt>已冻结</dt><dd>${numberText(locked)}</dd></div></dl>
   </div>
   <div class="pool-pnl"><span>已实现盈亏 <b>${numberText(-aClosed.reduce((s,o)=>s+o.pnl,0))}</b></span><span>未实现盈亏 <b>${numberText(unreal)}</b></span><span>亏损补贴额 <b>${numberText(aClosed.reduce((s,o)=>s+o.bonus,0))}</b></span></div>
   </section><div class="positions-heading"><h3>当前持仓 <span>· ${positions.length}</span></h3><button class="pool-text-button" data-export aria-label="导出持仓与平仓明细">导出明细 <span aria-hidden="true">↓</span></button></div>${positionsBody}`;
   controls=`<section class="card liquidity-controls">
     <section>
       <h3>流动性操作</h3>
       <dl class="pool-totals">
         <div><dt>累计转入</dt><dd>${numberText(db.poolIn)}</dd></div>
         <div><dt>累计转出</dt><dd>${numberText(db.poolOut)}</dd></div>
       </dl>
       <div class="pool-actions">
         <button data-pool="in">转入</button><button data-pool="out" data-available="${fmt(Math.max(0,db.pool-locked))}">转出</button>
         <button data-pool="toggle" class="pool-text-button">${db.accepting?'暂停接单':'恢复接单'}</button>
       </div>
     </section>
     <section>
       <div class="limits-heading"><h3>新仓止盈止损</h3><button id="editLimits" class="pool-text-button" aria-controls="limitsForm">编辑</button></div>
       <dl id="activeLimits" class="pool-totals"><div><dt>止盈价差</dt><dd>${db.take}</dd></div><div><dt>止损价差</dt><dd>${db.stop}</dd></div></dl>
       <form id="limitsForm" hidden>
         <div class="pool-limits">
           <label>止盈价差<input id="take" name="take" required min=".01" max="1000" step="any" type="number" value="${db.take}"></label>
           <label>止损价差<input id="stop" name="stop" required min=".01" max="1000" step="any" type="number" value="${db.stop}"></label>
         </div>
         <p class="error" id="limitsError" role="alert"></p>
         <div class="pool-actions"><button type="submit" data-pool="limits">保存价差</button><button type="button" id="cancelLimits">取消</button></div>
       </form>
     </section>
   </section>`;
   csvRows=[['状态',...historyCols],...positions.map(o=>['持仓',...positionRow(o),'','','','']),...closed.map(o=>['已平仓',...historyRow(o)])];
 }
 if(tab==='保费设定')html=premiumSettings();
 if(tab==='返佣设定')html=ratesForm(us);
 if(tab==='白名单')html=whitelistSettings();
 if(section==='业务记录')html=recordFilters();
 $('panel').innerHTML=section==='运营设置'?html:'<section class="card">'+html+'</section>'+controls;
 if(section==='业务记录')renderRecords();
}
$('panel').addEventListener('input',e=>{
 if(e.target.form?.id==='recordDateForm')$('recordFilterError').textContent='';
 if(e.target.form?.id!=='recordFilters')return;
 filters[e.target.name]=e.target.value;
 renderRecords();
});
$('panel').addEventListener('reset',e=>{
 if(e.target.id==='recordDateForm')$('recordFilterError').textContent='';
 if(e.target.id!=='recordFilters')return;
 e.preventDefault();
 for(const name of Object.keys(filters)){filters[name]='';e.target.elements[name].value='';}
 renderRecords();
});
$('panel').addEventListener('click',e=>{
 const button=e.target.closest('button');
 if(button?.id==='showRecordFilters'){
   const form=$('recordDateForm');
   form.elements.from.value=filters.from;form.elements.to.value=filters.to;
   $('recordFilterError').textContent='';
   $('recordFilterDialog').showModal();
 }else if(button?.hasAttribute('data-filter-cancel')){
   $('recordFilterDialog').close();
 }else if(e.target.id==='recordFilterDialog'){
   const bounds=e.target.getBoundingClientRect();
   if(e.clientX<bounds.left||e.clientX>bounds.right||e.clientY<bounds.top||e.clientY>bounds.bottom)e.target.close();
 }
});
$('panel').addEventListener('submit',e=>{
 if(e.target.id==='recordFilters'){e.preventDefault();return;}
 if(e.target.id!=='recordDateForm')return;
 e.preventDefault();
 const {from,to}=e.target.elements;
 if(from.value&&to.value&&from.value>to.value){
   $('recordFilterError').textContent='结束日期须晚于或等于开始日期';to.focus();return;
 }
 const fields=$('recordFilters').elements;
 fields.from.value=filters.from=from.value;
 fields.to.value=filters.to=to.value;
 $('recordFilterDialog').close();
 renderRecords();
});
function planRow(q,f){return '<tr><td>'+input('保险交易量',q)+'</td><td>'+input('保费',f)+'</td><td><button data-remove>移除</button></td></tr>';}
async function access(){await request();sessionStorage.setItem('mg-admin-session',key);render();}
function clearSession(){
  if(poolDialog.open)poolDialog.close();
  if($('recordFilterDialog')?.open)$('recordFilterDialog').close();
  navigationVersion++;
  section='流动性';tab='流动性';
  for(const name of Object.keys(modules))lastTab[name]=modules[name][0];
  for(const name of Object.keys(filters))filters[name]='';
  key='';
  db=null;
  sessionStorage.removeItem('mg-admin-session');
  $('dashboard').hidden=true;$('logout').hidden=true;
  $('login').hidden=false;
}
sessionStorage.removeItem('mg-admin-preview');
$('login').querySelector('form').onsubmit=async e=>{
  e.preventDefault();
  const button=e.currentTarget.querySelector('button');
  button.disabled=true;
  $('msg').textContent='';
  try{
    const response=await demoRequest('/api/login',{method:'POST'});
    const result=await response.json();
    if(!response.ok)throw Error(result.error);
    key=result.token;
    await access();
  }catch(error){
    $('msg').className='error';
    $('msg').textContent=error.message;
  }finally{button.disabled=false;}
};
$('logout').onclick=async ()=>{
  try{
    const response=await demoRequest('/api/logout',{method:'POST',headers:{'X-Preview-Session':key}});
    if(!response.ok)throw Error('退出失败，请重试');
    clearSession();
    $('msg').textContent='';
  }catch(error){$('msg').className='error';$('msg').textContent=error.message;}
};
const poolDialog=$('poolDialog'), poolForm=$('poolForm');
function openPoolTransfer(trigger){
  const direction=trigger.dataset.pool;
  const title=direction==='in'?'添加流动性':'转出流动性';
  poolForm.reset();
  poolForm.dataset.direction=direction;
  $('poolTitle').textContent=title;
  $('poolConfirm').textContent=title;
  $('poolMax').hidden=direction!=='out';
  $('poolMax').value=trigger.dataset.available||'';
  setPoolError('');
  poolDialog.showModal();
}
poolDialog.addEventListener('click',e=>{
  if($('poolConfirm').disabled)return;
  if(e.target.closest('[data-dismiss-pool]')){poolDialog.close();return;}
  if(e.target!==poolDialog)return;
  const rect=poolDialog.getBoundingClientRect();
  if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)poolDialog.close();
});
poolDialog.addEventListener('cancel',e=>{if($('poolConfirm').disabled)e.preventDefault();});
function setPoolError(message){
  $('poolError').textContent=message;
  $('poolAmount').setAttribute('aria-invalid',String(Boolean(message)));
}
poolForm.oninput=()=>setPoolError('');
$('poolMax').onclick=()=>{
  $('poolAmount').value=$('poolMax').value;
  setPoolError('');
  $('poolAmount').focus();
};
poolForm.onsubmit=async e=>{
  e.preventDefault();
  const confirm=$('poolConfirm'), direction=poolForm.dataset.direction;
  if(confirm.disabled||!poolDialog.open)return;
  const field=$('poolAmount');
  const value=field.value.trim(), amount=Number(value);
  if(!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(value)||!Number.isFinite(amount)||amount<=0){
    setPoolError('请输入大于 0 的金额，最多保留两位小数');
    field.focus();
    return;
  }
  confirm.disabled=true;
  try{
    await request({type:direction,amount},'/api/pool');
    poolDialog.close();
    render();
    document.querySelector(`[data-pool="${direction}"]`)?.focus({preventScroll:true});
    $('msg').className='up';
    $('msg').textContent=(direction==='in'?'已转入 ':'已转出 ')+fmt(amount);
  }catch(error){
    if(poolDialog.open){setPoolError(error.message);field.focus();}
    else{$('msg').className='error';$('msg').textContent=error.message;}
  }finally{confirm.disabled=false;}
};
if(window.visualViewport){
  const viewport=window.visualViewport;
  const fitPoolDialog=()=>{
    document.body.style.setProperty('--keyboard-inset',Math.max(0,window.innerHeight-viewport.height-viewport.offsetTop)+'px');
    document.body.style.setProperty('--visible-height',viewport.height+'px');
  };
  viewport.addEventListener('resize',fitPoolDialog);
  viewport.addEventListener('scroll',fitPoolDialog);
  fitPoolDialog();
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('button');if(!b||!db)return;const d=b.dataset;
 try{
 $('msg').textContent='';
 if(d.section||d.tab){
   const nextSection=d.section||section, nextTab=d.tab||lastTab[nextSection];
   const navigation=++navigationVersion;
   if(nextSection===section&&nextTab===tab)return;
   await request();
   if(navigation!==navigationVersion||!key)return;
   const sectionChanged=section!==nextSection;
   section=nextSection;tab=nextTab;lastTab[section]=tab;
   render();
   if(sectionChanged)window.scrollTo({top:0,behavior:'instant'});
   return;
 }
 if('rateToggle' in d){
   const row=b.closest('tr'),open=row.dataset.open!=='true';
   row.dataset.open=String(open);b.setAttribute('aria-expanded',String(open));
   return;
 }
 if('refresh' in d){
   b.disabled=true;
   try{await request();render();}finally{b.disabled=false;}
 }
 if('add' in d||'remove' in d){
   const plans=$('plans');
   if('remove' in d)b.closest('tr').remove();
   else if(plans.rows.length<20){
     plans.insertAdjacentHTML('beforeend',planRow('',''));
     plans.rows[plans.rows.length-1].querySelector('input').focus();
   }
   $('tierCount').textContent=plans.rows.length+' / 20';
   $('panel').querySelector('[data-add]').disabled=plans.rows.length>=20;
 }
 if('save' in d){
   const {plans,rates,allowed,review}=db;const v={plans,rates,allowed,review};
   if(tab==='保费设定')v.plans=[...$('plans').rows].map(tr=>{const [q,f]=tr.querySelectorAll('input');return {qty:q.valueAsNumber,fee:f.valueAsNumber};});
   if(tab==='返佣设定')v.rates=[...$('rates').rows].map(tr=>Object.fromEntries([...tr.querySelectorAll('input')].map((x,i)=>[rateFields[i][0],x.valueAsNumber])));
   if(tab==='白名单'){v.review=$('review').checked;v.allowed=$('ids').value.trim().split(/\s+/).filter(Boolean);}
   await request(v);render();$('msg').className='up';$('msg').textContent='设置已保存';
 }
 if(d.pool==='in'||d.pool==='out'){openPoolTransfer(b);return;}
 if(b.id==='editLimits'||b.id==='cancelLimits'){
   const edit=b.id==='editLimits';
   $('limitsForm').reset();
   $('limitsError').textContent='';
   $('limitsForm').hidden=!edit;
   $('activeLimits').hidden=edit;
   $('editLimits').hidden=edit;
   $(edit?'take':'editLimits').focus();
 }
 if(d.pool==='toggle'){
   b.disabled=true;
   try{await request({type:'toggle'},'/api/pool');render();}finally{b.disabled=false;}
 }
 if('export' in d){
   const content=csvRows.map(r=>r.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n');
   const url=URL.createObjectURL(new Blob(['\uFEFF',content],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='管理方黄金交易明细.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),500);
 }
 }catch(e){$('msg').className='error';$('msg').textContent=e.message;}
});
$('panel').addEventListener('submit',async e=>{
 const form=e.target;
 if(form.id!=='limitsForm')return;
 e.preventDefault();
 const save=form.querySelector('[type=submit]');
 if(save.disabled)return;
 save.disabled=true;
 $('cancelLimits').disabled=true;
 try{
   await request({type:'limits',take:form.elements.take.valueAsNumber,stop:form.elements.stop.valueAsNumber},'/api/pool');
   if(form.isConnected){
     render();
     $('editLimits').focus({preventScroll:true});
     $('msg').className='up';
     $('msg').textContent='新仓止盈止损价差已保存';
   }
 }catch(error){
   const message=form.isConnected&&db?$('limitsError'):$('msg');
   message.className='error';
   message.textContent=error.message;
 }finally{
   if(form.isConnected){save.disabled=false;$('cancelLimits').disabled=false;}
 }
});
if(key)access().catch(()=>sessionStorage.removeItem('mg-admin-session'));
