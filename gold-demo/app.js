import {demoRequest} from './demo-api.js';
import {referral, setReferralTab, referralDialog} from './referral.js';
const $=id=>document.getElementById(id);
const num=n=>Number(n).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const date=n=>new Date(n).toLocaleString('zh-CN',{hour12:false});
const pair=a=>a==='A'?'XAU / GOLD':'XAU / USD';
const buttons=(values,selected,key)=>values.map(([v,label])=>`<button type="button" data-${key}="${v}" class="${v===selected?'on':''}" aria-pressed="${v===selected}">${label}</button>`).join('');
// Keep the control and its indicator mounted while its panel changes.
function updateChoices(group, choices, selected, key) {
  for (const [index, [value, label]] of choices.entries()) {
    let button = group.children[index];
    if (!button) {
      button = document.createElement('button');
      button.type = 'button';
      group.append(button);
    }
    button.dataset[key] = value;
    if (button.textContent !== label) button.textContent = label;
    button.classList.toggle('on', value === selected);
    button.setAttribute('aria-pressed', String(value === selected));
  }
  while (group.children.length > choices.length) group.lastElementChild.remove();
}

function alignIndicator(group) {
  const selected = group.querySelector(':scope > .on');
  if (!selected || !group.clientWidth) return;
  group.style.setProperty('--indicator-left', selected.offsetLeft + 'px');
  group.style.setProperty('--indicator-width', selected.offsetWidth + 'px');
  group.classList.add('indicator-ready');
}
const indicatorGroups = [...document.querySelectorAll('[data-indicator]')];
const indicatorObserver = new ResizeObserver(entries => {
  for (const {target} of entries) alignIndicator(target);
});
indicatorGroups.forEach(group => indicatorObserver.observe(group));
function alignIndicators() { indicatorGroups.forEach(alignIndicator); }
document.fonts.ready.then(alignIndicators);
const row=(k,v)=>`<div class="row"><span class="muted">${k}</span><b>${v}</b></div>`;
const table=(heads,rows,empty)=>`<div class="scroll"><table><thead><tr>${heads.map(h=>'<th>'+h+'</th>').join('')}</tr></thead><tbody>${rows.map(r=>'<tr>'+r.map((v,i)=>'<td data-label="'+heads[i]+'">'+v+'</td>').join('')+'</tr>').join('')}</tbody></table></div>${rows.length?'':'<div class="empty">'+empty+'</div>'}`;
const tabs=['当前仓位','当前委托','历史委托','历史成交','资金流水'];
let state,account='A',mode='trade',operation='open',side='long',period='15',record=tabs[0],qty='1',pending=false,noticeTimer;
function say(msg) {
  clearTimeout(noticeTimer);
  const feedback = $('dialog').open ? $('dialogFeedback') : $('notice');
  feedback.textContent = msg;
  noticeTimer = setTimeout(() => feedback.textContent = '', 3200);
}
$('dialog').addEventListener('close', () => $('dialogFeedback').textContent = '');
async function api(path,body){
 const res=await demoRequest(path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});
 const result=await res.json();if(!res.ok)throw Error(result.error);return result;
}
const lib=window.LightweightCharts;
const chartLine='#dedfdf';
const crosshairLine={color:'#959794',style:lib.LineStyle.Dashed,labelBackgroundColor:'#e4e5e3'};
const chart=lib.createChart($('chart'),{
 autoSize:true,
 layout:{background:{color:'#f9fafc'},textColor:'#70716f',fontFamily:'Arial, "PingFang SC", sans-serif',fontSize:11,
   panes:{separatorColor:chartLine,enableResize:false}},
 grid:{vertLines:{color:chartLine},horzLines:{color:chartLine}},
 crosshair:{mode:lib.CrosshairMode.Normal,vertLine:crosshairLine,horzLine:crosshairLine},
 rightPriceScale:{borderColor:chartLine,scaleMargins:{top:.08,bottom:.08}},
 timeScale:{borderColor:chartLine,timeVisible:true,secondsVisible:false,rightOffset:4,barSpacing:9,minBarSpacing:3},
 handleScroll:{vertTouchDrag:false},
 localization:{locale:'zh-CN',priceFormatter:num}
});
const candles=chart.addSeries(lib.CandlestickSeries,{upColor:'#0aaf62',downColor:'#eb4853',borderVisible:false,
 wickUpColor:'#0aaf62',wickDownColor:'#eb4853',priceLineColor:'#5f7629',priceLineStyle:lib.LineStyle.Dashed});
function addVolumePane(){
 const series=chart.addSeries(lib.HistogramSeries,{priceFormat:{type:'volume'},priceLineVisible:false,lastValueVisible:false},1);
 chart.panes()[1].setHeight(82);
 return series;
}
let vol=addVolumePane();
const maColors=['#e39a16','#8755d9','#1473e6','#c63a93'];
const ma=maColors.map(color=>chart.addSeries(lib.LineSeries,{color,lineWidth:1,lastValueVisible:false,priceLineVisible:false,crosshairMarkerVisible:false}));
const visibleBars={1:156,3:144,5:132,15:96,30:92,60:84,120:80,240:72,360:70,480:68,720:66,1440:64,4320:62,10080:60,43200:58};
const extraPeriods=[['1','1m'],['30','30m'],['120','2h'],['360','6h'],['480','8h'],['720','12h'],['4320','3D'],['10080','1W'],['43200','1M']];
let chartKey='';
function market(){
 const price=state.quotes[account],step=Number(period)*60,end=Math.floor(Date.now()/1000/step)*step;
 const seed=Number(period)*7+(account==='A'?37:55);
 let rng=seed;const rand=()=>((rng=rng*16807%2147483647)/2147483647);
 let last=price-16;const bars=[];
 const count=visibleBars[period]+100;
 const today=new Date();
 for(let i=0;i<count;i++){
   const open=last,close=open+(rand()-.445)*3.5+Math.sin(i*.14)*.44;
   const offset=i-count+1;
   const time=period==='43200'?Date.UTC(today.getUTCFullYear(),today.getUTCMonth()+offset,1)/1000:end+offset*step;
   bars.push({time,open,close,high:Math.max(open,close)+rand()*1.8,low:Math.min(open,close)-rand()*1.8});last=close;
 }
 const shift=price-last;
 for(const b of bars)for(const k of ['open','high','low','close'])b[k]+=shift;
 candles.setData(bars);vol?.setData(bars.map(b=>({time:b.time,value:100+Math.abs(b.close-b.open)*180+rand()*90,color:b.close>b.open?'rgba(10,175,98,.34)':'rgba(235,72,83,.34)'})));
 [5,10,30,60].forEach((len,j)=>ma[j].setData(bars.slice(len-1).map((b,i)=>({time:b.time,value:bars.slice(i,i+len).reduce((v,x)=>v+x.close,0)/len}))));
 displayBar(bars.at(-1), ma.map(series=>series.data().at(-1)?.value));
 if(chartKey!==account+period){chart.timeScale().setVisibleLogicalRange({from:bars.length-visibleBars[period],to:bars.length+4});chartKey=account+period;}
 $('pair').textContent=pair(account);$('venue').textContent=account==='A'?'管理方市场 · 模拟':'Fufuture 执行 · 模拟';
 $('price').textContent=num(price);const delta=(price/bars[0].open-1)*100;
 $('change').textContent=(delta>=0?'+':'')+delta.toFixed(2)+'%';$('change').className=$('price').className=delta>=0?'up':'down';
 const high=Math.max(...bars.map(b=>b.high)), low=Math.min(...bars.map(b=>b.low));
 $('high').textContent=num(high);$('low').textContent=num(low);
 $('market').style.setProperty('--range-position',(high>low?100*(price-low)/(high-low):50)+'%');
}
function countdown(){
 const el=$('ends'),p=state?.user.plan;if(!el||!p)return;
 const minutes=Math.max(0,Math.ceil((p.end-Date.now())/60000));
 el.textContent=Math.floor(minutes/1440)+'天 '+Math.floor(minutes%1440/60)+'小时 '+minutes%60+'分';
}
function planPicker(choices, currentPlan) {
 const label=currentPlan?'修改保险档位':'选择保险档位';
 const format=plan=>plan.qty+' 手 · '+num(plan.fee)+' 保费';
 const previous=Number($('plans')?.value);
 const selected=choices.find(plan=>plan.qty===previous)||choices[0];
 return `<label id="plan-label" for="plans">${label}</label>
   <div class="plan-picker">
     <button type="button" id="plans" value="${selected.qty}" aria-labelledby="plan-label plan-value" aria-haspopup="menu" aria-expanded="false" aria-controls="plan-menu"><span id="plan-value">${format(selected)}</span><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="m3 6 5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
     <div id="plan-menu" role="menu" aria-labelledby="plan-label" hidden>${choices.map(plan=>`<button type="button" role="menuitemradio" tabindex="-1" value="${plan.qty}" aria-checked="${plan===selected}">${format(plan)}</button>`).join('')}</div>
   </div>`;
}
function setPlanMenu(open) {
 const menu=$('plan-menu');
 if(!menu)return;
 menu.hidden=!open;
 $('plans').setAttribute('aria-expanded',String(open));
 if(open)menu.querySelector('[aria-checked="true"]').focus();
}
document.addEventListener('pointerdown',e=>{
 if(!e.target.closest('.plan-picker'))setPlanMenu(false);
});
document.addEventListener('focusout',e=>{
 if(e.target.closest('.plan-picker')&&!e.relatedTarget?.closest('.plan-picker'))setPlanMenu(false);
});
document.addEventListener('keydown',e=>{
 if(!e.target.closest('.plan-picker'))return;
 const options=Array.from($('plan-menu').children);
 const index=options.indexOf(e.target);
 if(e.key==='Escape'){
   setPlanMenu(false);
   $('plans').focus();
 }else if(['ArrowUp','ArrowDown','Home','End'].includes(e.key)){
   e.preventDefault();
   if(index<0)setPlanMenu(true);
   else {
     const next=e.key==='Home'?0:e.key==='End'?options.length-1:index+(e.key==='ArrowDown'?1:-1);
     options[(next+options.length)%options.length].focus();
   }
 }
});
function ticket(){
 const u=state.user,p=u.plan,insured=account==='A'&&p;
 $('status').textContent=insured?'保费交易中':'非保费交易中';
 updateChoices($('tradeMode'), [['trade','持仓交易'],['premium',account==='B'?'保费详情':'保费交易']], mode, 'mode');
 const operations=[['open','开仓'],['partial',account==='A'?'部分平仓':'平仓']];
 if(account==='A')operations.push(['all','全部平仓']);
 updateChoices($('orderMode'), operations, operation, 'operation');
 $('orderMode').hidden = mode === 'premium';
 if(mode==='premium'){
   const choices=state.plans.filter(x=>!p||x.qty>p.qty);
   $('orderFields').innerHTML=row('A 账户保险交易量',p?p.qty+' 手':'未设定')+row('本期保险费用',num(p?.fee||0))+(p?row(p.renew?'正常续费':'暂停续费','<span id="ends"></span>'):'')+(account==='B'?'<p class="muted">B 账户仅可查看 A 账户的保费设定。</p>':(choices.length?`${planPicker(choices, p)}<div class="controls"><button class="submit" data-act="pay">${p?'补交差额':'交费'} <span id="due"></span></button></div>`:'')+(p?`<div class="controls"><button data-act="renew">${p.renew?'暂停续费':'恢复续费'}</button></div>`:''));
   updateDue();countdown();return;
 }
 const close=operation!=='open';
 const readonly=Boolean(insured)||operation==='all';
 $('orderFields').innerHTML=row(account+' 账户可用',num(u.balance[account]))
   +'<label for="qty">数量</label><div class="field"><input id="qty" type="number" min=".01" max="1000" step=".01" '+(readonly?'readonly':'')+'><span>手</span></div>'
   +'<div class="controls">'+[['long',close?'平多':'做多'],['short',close?'平空':'做空']].map(([v,l])=>'<button class="trade-'+v+'" data-act="'+operation+'" data-side="'+v+'">'+l+'</button>').join('')+'</div>'
   +'<div class="order-estimates">'+row('多仓可平',num(openQty('long'))+' 手')+row('空仓可平',num(openQty('short'))+' 手')+'</div>'
   +'<p class="muted">'+(operation==='all'?'选择平多或平空，一次平掉该方向全部仓位。':insured?'按 A 账户保险交易量逐笔执行。':'开仓时自动设置止盈止损。')+'</p>';
 $('qty').value=operation==='all'?'':insured?p.qty:qty;
 if(operation==='all')$('qty').placeholder='全部';
 function openQty(dir){return u.orders.filter(o=>o.account===account&&o.side===dir).reduce((sum,o)=>sum+o.qty,0);}

}
function updateDue(){if($('due'))$('due').textContent=num(Math.max(0,state.plans.find(x=>x.qty===Number($('plans').value)).fee-(state.user.plan?.fee||0)));}
const recordTabs = $('recordsNav');
function updateRecordFades() {
  const maxScroll = Math.max(0, recordTabs.scrollWidth - recordTabs.clientWidth);
  const offset = Math.min(maxScroll, Math.max(0, recordTabs.scrollLeft));
  const fadeWidth = Math.min(36, recordTabs.clientWidth * 0.12);
  recordTabs.style.setProperty('--fade-left', Math.min(fadeWidth, offset) + 'px');
  recordTabs.style.setProperty('--fade-right', Math.min(fadeWidth, maxScroll - offset) + 'px');
}
recordTabs.addEventListener('scroll', updateRecordFades, {passive:true});
new ResizeObserver(updateRecordFades).observe(recordTabs);
document.fonts.ready.then(updateRecordFades);

function recordReference(tab, account) {
 switch(tab){
   case '当前仓位':
     return {note:'查看尚未平仓的手数、开仓价和止盈止损价。',rows:[
       [pair(account),'做多','1.00','3,780.00','3,820.00 / 3,760.00'],
       [pair(account),'做空','0.50','3,790.00','3,750.00 / 3,810.00']
     ]};
   case '当前委托':
     return {note:'这里显示等待成交的委托。本终端的市价委托成交后可在「历史委托」查看。',rows:[
       ['市价委托','做多','1.00']
     ]};
   case '历史委托':
     return {note:'按成交时间查看每笔委托的开平仓操作、手数和成交价。',rows:[
       ['12/11 10:15','市价委托','平仓','1.00','3,788.50'],
       ['12/11 09:30','市价委托','开仓','1.00','3,780.00']
     ]};
   case '历史成交':
     return {note:'查看已平仓交易的盈亏，以及适用的返利进度和亏损补贴。',rows:[
       ['12/11 10:15','做多','1.00','8.50','—','0.00']
     ]};
   case '资金流水':
     return {note:'正数表示资金计入账户，负数表示资金从可用余额中扣除。',rows:[
       ['12/11 09:30','交易手续费','-0.50'],
       ['12/11 09:30','开仓保证金','-100.00'],
       ['12/11 09:00','模拟转入','1,000.00']
     ]};
 }
}
function records(){
 updateChoices(recordTabs,tabs.map(t=>[t,t]),record,'record');
 updateRecordFades();
 const u=state.user,opens=u.orders.filter(x=>x.account===account),closed=u.history.filter(x=>x.account===account);
 const dir=o=>o.side==='long'?'做多':'做空';let h,r;
 if(record===tabs[0]){h=['交易对','方向','数量（手）','开仓价','止盈 / 止损'];r=opens.map(o=>[pair(account),dir(o),o.qty,num(o.price),num(o.take)+' / '+num(o.stop)]);}
 if(record===tabs[1]){h=['委托类型','方向','数量（手）'];r=[];}
 if(record===tabs[2]){h=['成交时间','委托类型','操作','数量（手）','价格'];r=(u.fills||[]).filter(x=>x.account===account).map(o=>[date(o.now),'市价委托',o.kind,o.qty,num(o.price)]);}
 if(record===tabs[3]){h=['平仓时间','方向','数量（手）','盈亏','返利进度','亏损补贴'];r=closed.map(o=>[date(o.now),dir(o),o.qty,num(o.pnl),o.rewardIndex!=null?u.rewards[o.rewardIndex].days+' / 16 天':'—',num(o.bonus)]);}
 if(record===tabs[4]){h=['时间','类型','金额'];r=u.ledger.filter(x=>x.account===account).map(x=>[date(x.now),x.kind,num(x.amount)]);}
 const reference=recordReference(record,account);
 const referenceTable=table(h,reference.rows,'');
 const content=r.length
   ? table(h,r,'')+`<details class="record-samples"><summary>查看示例数据</summary>${referenceTable}</details>`
   : `<section aria-label="${record}示例数据"><p class="record-sample-label">暂无${record}记录 · 以下为示例数据</p>${referenceTable}</section>`;
 $('records').innerHTML=`<p class="record-note">${reference.note}</p>${content}`;
 $('assetAccount').textContent=account+' 账户';
 $('assets').innerHTML='<small>可用余额 · 模拟计价单位</small><div class="amount">'+num(u.balance[account])+'</div>'+row('持仓保证金',num(opens.reduce((s,x)=>s+x.qty*100,0)))+(account==='A'?row('待释放返利池',num(u.rewards.reduce((s,x)=>s+x.amount-x.paid,0)))+row('累计亏损补贴',num(closed.reduce((s,x)=>s+x.bonus,0))):'');
}
function funding(){
 $('assets').insertAdjacentHTML('beforeend','<div class="controls"><button data-transfer="deposit">存入</button><button data-transfer="withdraw">取出</button></div>');
}
function displayBar(bar,averages) {
 if(!bar)return;
 const vals=['open','high','low','close'].map(k=>k[0].toUpperCase()+' '+num(bar[k]));
 $('legend').innerHTML='<div>'+vals.map(x=>'<b>'+x+'</b>').join('')+'</div>';
 const labels=averages.map((value,i)=>value==null||!ma[i].options().visible?'':`<b style="color:${maColors[i]}">MA${[5,10,30,60][i]} ${num(value)}</b>`);
 $('legend').insertAdjacentHTML('beforeend','<div>'+labels.join('')+'</div>');
}
chart.subscribeCrosshairMove(e=>{
 if(e.time)displayBar(e.seriesData.get(candles),ma.map(m=>e.seriesData.get(m)?.value));
 else displayBar(candles.data().at(-1),ma.map(m=>m.data().at(-1)?.value));
});
function render(){
 const ref=location.hash==='#referral';$('trade').hidden=ref;$('referral').hidden=!ref;
 document.querySelectorAll('header nav a').forEach(a=>a.classList.toggle('on',a.hash===(ref?'#referral':'#trade')));
 renderDock(ref);
 if(ref){referral(state,num,date,table);alignIndicators();return;}
 updateChoices($('accounts'),[['A','A 账户'],['B','B 账户']],account,'account');
 $('periods').innerHTML=buttons([['3','3m'],['5','5m'],['15','15m'],['60','1h'],['240','4h'],['1440','1D']],period,'period');
 $('extraPeriods').innerHTML=buttons(extraPeriods,period,'period');
 $('moreRange').textContent=extraPeriods.find(([value])=>value===period)?.[1]||'更多';
 ticket();records();funding();market();showFavorite();alignIndicators();
}
document.addEventListener('input',e=>{if(e.target.id==='qty')qty=e.target.value;if(e.target.id==='fund')fundError('');});
document.addEventListener('change',e=>{if(e.target.id==='plans')updateDue();
 if(e.target.matches('[data-ma]')){ma[Number(e.target.dataset.ma)].applyOptions({visible:e.target.checked});market();}
 if(e.target.matches('[data-volume]')){
   if(e.target.checked)vol=addVolumePane();
   else {chart.removeSeries(vol);vol=null;}
   market();
 }});
const chartMenus=Array.from(document.querySelectorAll('.tools details'));
document.addEventListener('pointerdown',event=>{
 for(const menu of chartMenus)if(!menu.contains(event.target))menu.open=false;
});
document.addEventListener('keydown',event=>{
 if(event.key!=='Escape')return;
 for(const menu of chartMenus)if(menu.open){menu.open=false;menu.querySelector('summary').focus();}
});
function fundError(message) {
  $('fund-error').textContent=message;
  $('fund-error').hidden=!message;
  $('fund').setAttribute('aria-invalid',String(Boolean(message)));
}
function validateFund(){
  const field=$('fund'), amount=Number(field.value);
  if(!/^\d*\.?\d{0,2}$/.test(field.value.trim())||!Number.isFinite(amount)||amount<=0)return '请输入大于零的金额，最多两位小数';
  return amount>Number(field.dataset.limit)?'金额超过本次可划转额度':'';
}
document.addEventListener('focusout',e=>{
  if(e.target.id==='fund' && e.target.value && !e.relatedTarget?.matches('[data-max],[data-cancel],#dismiss'))fundError(validateFund());
});
document.addEventListener('click',async e=>{
 const btn=e.target.closest('button');if(!btn||pending||!state)return;
 const d=btn.dataset;
 if(btn.id==='plans'){setPlanMenu($('plan-menu').hidden);return;}
 if(btn.closest('#plan-menu')){
   $('plans').value=btn.value;
   $('plan-value').textContent=btn.textContent;
   for(const option of $('plan-menu').children)option.setAttribute('aria-checked',String(option===btn));
   setPlanMenu(false);
   $('plans').focus();
   updateDue();
   return;
 }
 if(d.copy!==undefined){const input=d.copy==='poster'?$('poster-link'):btn.previousElementSibling;try{await navigator.clipboard.writeText(input.value);say('已复制管理方邀请链接');}catch{input.select();say('已选中邀请链接，可手动复制');}return;}
 if(d.jump){jumpToDockSection(btn);return;}
 if(d.dialog){try{await referralDialog(d.dialog,state,table);}catch(e){say(e.message);}return;}
 if(d.refTab){setReferralTab(d.refTab);referral(state,num,date,table);alignIndicator($('ref-tabs'));return;}
 if(d.max!==undefined){$('fund').value=Number($('fund').dataset.limit).toFixed(2);fundError('');return;}
 if(d.download!==undefined){
   const link=document.createElement('a');link.href=$('invite-poster').toDataURL('image/png');link.download='黄金对冲-管理方邀请海报.png';link.click();return;
 }
 if(btn.id==='dismiss'||d.cancel!==undefined){$('dialog').close();return;}
 if(btn.id==='favorite'){const key='mg-gold-favorite-'+account;localStorage.setItem(key,localStorage.getItem(key)==='1'?'0':'1');showFavorite();return;}
 if(btn.id==='reload'){try{state=await api('/api/state');render();say('交易记录已刷新');}catch(e){say(e.message);}return;}
 if(d.transfer){
   const deposit=d.transfer==='deposit',verb=deposit?'存入':'取出';
   const limit=deposit?100000:Math.min(100000,state.user.balance[account]);
   $('dialog').dataset.kind='fund';
   $('dialog-title').textContent=account+' 账户 · 模拟'+verb;
   $('dialog-body').innerHTML=`<form id="fund-form" novalidate>
     <label for="fund">${verb}金额</label>
     <div class="fund-field"><input id="fund" type="text" inputmode="decimal" autocomplete="off" data-limit="${limit}" aria-describedby="fund-error" placeholder="最大可${deposit?'充':'提'} ${num(limit)}"><button type="button" data-max>最大</button></div>
     <p id="fund-error" role="alert" hidden></p>
     <div class="modal-actions"><button type="button" data-cancel>取消</button><button type="submit" class="primary-action" data-act="${d.transfer}">确定</button></div>
   </form>`;
   $('fund-form').onsubmit=e=>e.preventDefault();
   $('dialog').showModal();return;
 }
 if(d.account){account=d.account;qty='1';if(account==='B'&&operation==='all')operation='partial';}
 if(d.operation)operation=d.operation;
 if(d.mode)mode=d.mode;if(d.side)side=d.side;if(d.period){period=d.period;$('rangeMenu').open=false;}if(d.record)record=d.record;
 if(d.act){
   if(btn.closest('#fund-form')){
     e.preventDefault();
     const message=validateFund();if(message){fundError(message);$('fund').focus();return;}
   }
   pending=true;btn.disabled=true;
   try{state=await api('/api/action',{type:d.act,account,side,amount:Number($('fund')?.value),qty:Number(d.act==='pay'?$('plans').value:qty)});if($('dialog').open)$('dialog').close();say('模拟操作已记录');}
   catch(e){
     if($('dialog').open && $('fund')){fundError(e.message);btn.disabled=false;}else if($('dialog').open){
       let error=$('dialog-body').querySelector('.error');
       if(!error){error=document.createElement('p');error.className='error';error.setAttribute('role','alert');$('dialog-body').append(error);}
       error.textContent=e.message;btn.disabled=false;
     }else say(e.message);
   }finally{pending=false;}
 }
 render();
});
window.addEventListener('hashchange',()=>{if(state){render();window.scrollTo(0,0);}});
// Anchor the bottom sheet to the visible area when a phone keyboard opens.
const visibleViewport = window.visualViewport;
if (visibleViewport) {
  const syncDialogViewport = () => {
    const style = $('dialog').style;
    style.setProperty('--visible-height', visibleViewport.height + 'px');
    style.setProperty('--visible-top', visibleViewport.offsetTop + 'px');
  };
  visibleViewport.addEventListener('resize', syncDialogViewport);
  visibleViewport.addEventListener('scroll', syncDialogViewport);
  syncDialogViewport();
}
$('dialog').addEventListener('click',e=>{if(e.target===$('dialog')){const b=e.target.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)$('dialog').close();}});
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#indicators'))$('indicators').open=false;});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape')$('indicators').open=false;
 if(!e.target.closest('.tabrow, #orderMode, #accounts')||!['ArrowLeft','ArrowRight'].includes(e.key))return;
 const buttons=[...e.target.closest('.tabrow, #orderMode, #accounts').querySelectorAll('button')];const i=buttons.indexOf(e.target);
 if(i<0)return;e.preventDefault();
 const next=buttons[(i+(e.key==='ArrowRight'?1:-1)+buttons.length)%buttons.length];const [key,value]=Object.entries(next.dataset)[0];next.click();
 requestAnimationFrame(()=>document.querySelector('[data-'+key.replace(/[A-Z]/g,c=>'-'+c.toLowerCase())+'="'+value+'"]')?.focus());
});
function showFavorite(){
 const active=localStorage.getItem('mg-gold-favorite-'+account)==='1';$('favorite').setAttribute('aria-label',(active?'取消收藏 ':'收藏 ')+pair(account));$('favorite').setAttribute('aria-pressed',active);
}
const dock=document.querySelector('.dock');
const icons = {
  'market': 'M232,208a8,8,0,0,1-8,8H32a8,8,0,0,1-8-8V48a8,8,0,0,1,16,0V156.69l50.34-50.35a8,8,0,0,1,11.32,0L128,132.69,180.69,80H160a8,8,0,0,1,0-16h40a8,8,0,0,1,8,8v40a8,8,0,0,1-16,0V91.31l-58.34,58.35a8,8,0,0,1-11.32,0L96,123.31l-56,56V200H224A8,8,0,0,1,232,208Z',
  'positions': 'M88,64a8,8,0,0,1,8-8H216a8,8,0,0,1,0,16H96A8,8,0,0,1,88,64Zm128,56H96a8,8,0,0,0,0,16H216a8,8,0,0,0,0-16Zm0,64H96a8,8,0,0,0,0,16H216a8,8,0,0,0,0-16ZM56,56H40a8,8,0,0,0,0,16H56a8,8,0,0,0,0-16Zm0,64H40a8,8,0,0,0,0,16H56a8,8,0,0,0,0-16Zm0,64H40a8,8,0,0,0,0,16H56a8,8,0,0,0,0-16Z',
  'order': 'M213.66,181.66l-32,32a8,8,0,0,1-11.32-11.32L188.69,184H48a8,8,0,0,1,0-16H188.69l-18.35-18.34a8,8,0,0,1,11.32-11.32l32,32A8,8,0,0,1,213.66,181.66Zm-139.32-64a8,8,0,0,0,11.32-11.32L67.31,88H208a8,8,0,0,0,0-16H67.31L85.66,53.66A8,8,0,0,0,74.34,42.34l-32,32a8,8,0,0,0,0,11.32Z',
  'balance': 'M216,64H56a8,8,0,0,1,0-16H192a8,8,0,0,0,0-16H56A24,24,0,0,0,32,56V184a24,24,0,0,0,24,24H216a16,16,0,0,0,16-16V80A16,16,0,0,0,216,64Zm0,128H56a8,8,0,0,1-8-8V78.63A23.84,23.84,0,0,0,56,80H216Zm-48-60a12,12,0,1,1,12,12A12,12,0,0,1,168,132Z',
  'invite': 'M176,160a39.89,39.89,0,0,0-28.62,12.09l-46.1-29.63a39.8,39.8,0,0,0,0-28.92l46.1-29.63a40,40,0,1,0-8.66-13.45l-46.1,29.63a40,40,0,1,0,0,55.82l46.1,29.63A40,40,0,1,0,176,160Zm0-128a24,24,0,1,1-24,24A24,24,0,0,1,176,32ZM64,152a24,24,0,1,1,24-24A24,24,0,0,1,64,152Zm112,72a24,24,0,1,1,24-24A24,24,0,0,1,176,224Z',
  'flow': 'M221.66,133.66l-72,72a8,8,0,0,1-11.32-11.32L196.69,136H40a8,8,0,0,1,0-16H196.69L138.34,61.66a8,8,0,0,1,11.32-11.32l72,72A8,8,0,0,1,221.66,133.66Z',
  'ref-records': 'M168,152a8,8,0,0,1-8,8H96a8,8,0,0,1,0-16h64A8,8,0,0,1,168,152Zm-8-40H96a8,8,0,0,0,0,16h64a8,8,0,0,0,0-16Zm56-64V216a16,16,0,0,1-16,16H56a16,16,0,0,1-16-16V48A16,16,0,0,1,56,32H92.26a47.92,47.92,0,0,1,71.48,0H200A16,16,0,0,1,216,48ZM96,64h64a32,32,0,0,0-64,0ZM200,48H173.25A47.93,47.93,0,0,1,176,64v8a8,8,0,0,1-8,8H88a8,8,0,0,1-8-8V64a47.93,47.93,0,0,1,2.75-16H56V216H200Z',
};
const filledDockIcons = {
  'invite': 'M212,200a36,36,0,1,1-69.85-12.25l-53-34.05a36,36,0,1,1,0-51.4l53-34a36.09,36.09,0,1,1,8.67,13.45l-53,34.05a36,36,0,0,1,0,24.5l53,34.05A36,36,0,0,1,212,200Z',
  'flow': 'M221.66,133.66l-72,72A8,8,0,0,1,136,200V136H40a8,8,0,0,1,0-16h96V56a8,8,0,0,1,13.66-5.66l72,72A8,8,0,0,1,221.66,133.66Z',
  'ref-records': 'M200,32H163.74a47.92,47.92,0,0,0-71.48,0H56A16,16,0,0,0,40,48V216a16,16,0,0,0,16,16H200a16,16,0,0,0,16-16V48A16,16,0,0,0,200,32Zm-72,0a32,32,0,0,1,32,32H96A32,32,0,0,1,128,32Zm32,128H96a8,8,0,0,1,0-16h64a8,8,0,0,1,0,16Zm0-32H96a8,8,0,0,1,0-16h64a8,8,0,0,1,0,16Z',
};
let dockPage;
let dockScrollTimer;
let dockGesture;

function renderDock(ref) {
  if (dockPage === ref) return;
  dockPage = ref;
  finishDockGesture(false);
  clearTimeout(dockScrollTimer);
  dockScrollTimer = null;
  const items = ref
    ? [['invite','邀请'], ['flow','流程'], ['ref-records','我的记录']]
    : [['market','图表'], ['positions','仓位'], ['order','下单'], ['balance','资产']];
  dock.innerHTML = items.map(([id, title]) => {
    const filled = filledDockIcons[id] ? `<path class="dock-icon-fill" d="${filledDockIcons[id]}"/>` : '';
    return `<button type="button" data-jump="${id}"><svg aria-hidden="true" viewBox="0 0 256 256" fill="currentColor"><path d="${icons[id]}"/>${filled}</svg><span>${title}</span></button>`;
  }).join('');
  updateDock();
  requestAnimationFrame(updateDock);
}

function selectDockButton(active) {
  for (const button of dock.children) {
    button.classList.toggle('on', button === active);
    if (button === active) button.setAttribute('aria-current', 'location');
    else button.removeAttribute('aria-current');
  }
}

function releaseDockScroll() {
  clearTimeout(dockScrollTimer);
  dockScrollTimer = null;
}

function jumpToDockSection(button) {
  selectDockButton(button);
  releaseDockScroll();
  // Keep the selected destination highlighted while intermediate sections pass.
  dockScrollTimer = setTimeout(releaseDockScroll, 1000);
  $(button.dataset.jump).scrollIntoView({
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
  });
}

function updateDock() {
  const buttons = [...dock.children];
  if (!buttons.length || dockScrollTimer || !dock.offsetWidth) return;
  let active = buttons[0];
  if (scrollY > 0) {
    for (const button of buttons) {
      if ($(button.dataset.jump).getBoundingClientRect().top < innerHeight * .42) active = button;
    }
    if (innerHeight + scrollY >= document.documentElement.scrollHeight - 2) active = buttons.at(-1);
  }
  selectDockButton(active);
}
window.addEventListener('scroll', updateDock, { passive: true });
window.addEventListener('resize', updateDock);
window.addEventListener('wheel', releaseDockScroll, { passive: true });
window.addEventListener('touchstart', releaseDockScroll, { passive: true });
window.addEventListener('keydown', releaseDockScroll);

function moveDockLens(x) {
  const g = dockGesture;
  const center = Math.min(g.centers.at(-1), Math.max(g.centers[0], g.origin + x - g.startX));
  const step = Math.abs(center - (g.lastCenter ?? center));
  dock.style.setProperty('--lens-x', (center - g.width / 2) + 'px');
  dock.style.setProperty('--lens-stretch', String(1.12 + Math.min(step / g.width, .08)));
  g.lastCenter = center;
  let closest = 0;
  g.buttons.forEach((button, index) => {
    const distance = g.centers[index] - center;
    if (Math.abs(distance) < Math.abs(g.centers[closest] - center)) closest = index;
    const weight = Math.max(0, 1 - Math.abs(distance) / (g.width * .9));
    button.style.setProperty('--optical-scale', String(1 + .18 * weight));
    button.style.setProperty('--optical-offset', (distance * .15 * weight) + 'px');
  });
  if (g.target !== g.buttons[closest]) g.target.removeAttribute('data-preview');
  g.target = g.buttons[closest];
  g.target.setAttribute('data-preview', '');
}

function liftDockLens(x) {
  const g = dockGesture;
  clearTimeout(g.timer);
  if (!dock.offsetWidth) { finishDockGesture(false); return; }
  dock.setPointerCapture(g.id);
  dock.dataset.lens = 'held';
  moveDockLens(x);
}

let suppressDockClick = false;
function finishDockGesture(commit) {
  const g = dockGesture;
  if (!g) return;
  dockGesture = null;
  clearTimeout(g.timer);
  if (!dock.hasAttribute('data-lens')) return;
  if (dock.hasPointerCapture(g.id)) dock.releasePointerCapture(g.id);
  suppressDockClick = true;
  for (const button of g.buttons) {
    button.removeAttribute('data-preview');
    button.style.removeProperty('--optical-scale');
    button.style.removeProperty('--optical-offset');
  }
  dock.removeAttribute('data-lens');
  dock.style.removeProperty('--lens-stretch');
  dock.style.removeProperty('--lens-x');
  if (commit) g.target.click();
}

dock.addEventListener('pointerdown', event => {
  finishDockGesture(false);
  const target = event.target.closest('button[data-jump]');
  if (!target || !event.isPrimary || event.button !== 0) return;
  suppressDockClick = false;
  const buttons = [...dock.children];
  const centers = buttons.map(button => button.offsetLeft + button.offsetWidth / 2);
  dockGesture = {
    buttons, centers, target, id: event.pointerId, origin: centers[buttons.indexOf(target)],
    width: target.offsetWidth, startX: event.clientX, startY: event.clientY,
    timer: setTimeout(() => liftDockLens(event.clientX), 240)
  };
});
window.addEventListener('pointermove', event => {
  const g = dockGesture;
  if (g?.id !== event.pointerId) return;
  if (dock.dataset.lens === 'held') { moveDockLens(event.clientX); return; }
  const dx = Math.abs(event.clientX - g.startX), dy = Math.abs(event.clientY - g.startY);
  if (dx >= 8 && dx > dy * 1.4) liftDockLens(event.clientX);
  else if (dy > 10) finishDockGesture(false);
});
window.addEventListener('pointerup', event => {
  if (dockGesture?.id !== event.pointerId) return;
  if (dock.dataset.lens === 'held') moveDockLens(event.clientX);
  finishDockGesture(true);
});
for (const type of ['pointercancel', 'lostpointercapture']) {
  window.addEventListener(type, event => {
    if (dockGesture?.id === event.pointerId && (type !== 'lostpointercapture' || event.target === dock)) {
      finishDockGesture(false);
    }
  });
}
window.addEventListener('blur', () => finishDockGesture(false));
dock.addEventListener('contextmenu', event => { if (dockGesture) event.preventDefault(); });
dock.addEventListener('click', event => {
  if (suppressDockClick && event.isTrusted && event.detail) {
    event.preventDefault();
    event.stopImmediatePropagation();
    suppressDockClick = false;
  }
}, true);

function installDockRefraction() {
  if (!/Chrom(?:e|ium)\//.test(navigator.userAgent) || !CSS.supports('backdrop-filter', 'url(#lens)')) return;
  const element = (tag, attrs) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, String(value));
    return node;
  };
  let svg, revision = 0;
  new ResizeObserver(() => {
    const width = dock.offsetWidth, height = dock.offsetHeight;
    if (Math.min(width, height) < 32) {
      svg?.remove();
      svg = null;
      dock.style.removeProperty('--dock-refraction');
      return;
    }
    const radius = height / 2, rim = Math.min(8, radius / 3);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const map = ctx.createImageData(width, height);
    // A neutral center leaves text clear. The rounded rim alone displaces the backdrop.
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const dx = x + .5 - Math.max(radius, Math.min(width - radius, x + .5));
        const dy = y + .5 - radius;
        const distance = Math.hypot(dx, dy);
        const edge = Math.max(0, 1 - Math.abs(radius - distance) / rim) ** 2.6;
        const weight = distance ? 126 * edge / distance : 0;
        const i = (y * width + x) * 4;
        map.data[i] = 128 - dx * weight;
        map.data[i + 1] = 128 - dy * weight;
        map.data[i + 2] = 128;
        map.data[i + 3] = 255;
      }
    }
    ctx.putImageData(map, 0, 0);
    const filter = element('filter', { id: 'managed-dock-rim-' + ++revision, x: 0, y: 0,
      width: '100%', height: '100%', 'color-interpolation-filters': 'sRGB' });
    filter.append(element('feImage', { href: canvas.toDataURL(), width, height, preserveAspectRatio: 'none', result: 'rim' }));
    filter.append(element('feDisplacementMap', { in: 'SourceGraphic', in2: 'rim', scale: rim * 1.6, xChannelSelector: 'R', yChannelSelector: 'G' }));
    if (!svg) {
      svg = element('svg', { width: 0, height: 0, 'aria-hidden': 'true', focusable: 'false' });
      svg.style.position = 'fixed';
      document.body.append(svg);
    }
    svg.replaceChildren(filter);
    dock.style.setProperty('--dock-refraction', 'url(#' + filter.id + ')');
  }).observe(dock);
}
installDockRefraction();
try{state=await api('/api/state'+location.search);render();}catch(e){say('无法载入管理方预览：'+e.message);}
setInterval(countdown,1000);
let refreshing=false;
setInterval(async()=>{
 if(!state||pending||refreshing||document.hidden)return;
 refreshing=true;
 const previous=state;
 try{
   const next=await api('/api/state');
   if(pending||state!==previous)return;
   state=next;
   if(location.hash==='#referral'){
     referral(state,num,date,table);
   }else{
     market();
     if(JSON.stringify(previous.user)!==JSON.stringify(next.user)||JSON.stringify(previous.plans)!==JSON.stringify(next.plans)){
       if(!document.activeElement.closest('input,select'))render();
     }
   }
 }catch(e){say(e.message);}finally{refreshing=false;}
},10000);
