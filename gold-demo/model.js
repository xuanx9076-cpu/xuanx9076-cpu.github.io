export const DAY = 86400000;
const money = n => Math.round(n * 100) / 100;
const demand = (ok, message) => { if (!ok) throw Error(message); };
export const initial = () => ({
  plans: [{qty:1,fee:80},{qty:2,fee:150},{qty:5,fee:340}],
  rates: [{fee:10,premium:5,refs:1,volume:1},{fee:20,premium:10,refs:2,volume:10},{fee:50,premium:18,refs:3,volume:30}],
  pool: 100000, poolIn:100000, poolOut:0, accepting:true, stop:20, take:40, allowed: [], review:false, users:{}, tick:0
});
export function user(state,id,ref) {
  if (!state.users[id]) state.users[id] = {id, ref: state.users[ref] && ref !== id ? ref : '', balance:{A:10000,B:10000}, plan:null, orders:[], fills:[], history:[], ledger:[], rewards:[], volume:0};
  return state.users[id];
}
export function quote(account,tick) {
  return money((account==='A'?3790:3787) + Math.sin(tick*.81)*4 + Math.sin(tick*.37)*2);
}
function entry(u,account,kind,amount,now) {
  u.balance[account]=money(u.balance[account]+amount);
  u.ledger.unshift({now,account,kind,amount:money(amount)});
}
function level(s,u) {
  const children=Object.values(s.users).filter(x=>x.ref===u.id);
  const teams=children.map(c=>level(s,c));
  const volume=(u.volumeA||0)+teams.reduce((sum,t)=>sum+t.volume,0);
  let rank=0;
  for(let i=0;i<3;i++){
    const active=teams.filter(t=>i===0?t.volume>0:i===1?t.rank===1||t.rank===2:t.rank>0).length;
    if(volume>=s.rates[i].volume && active>=s.rates[i].refs) rank=i+1;
  }
  return {rank,volume};
}
function commission(s,u,a,type,base,now) {
  let parent=s.users[u.ref],paid=0;
  while(parent){
    if(!s.review || s.allowed.includes(parent.id)){
      const rank=a==='A'?level(s,parent).rank:0;
      const rate=a==='B'?10:rank?s.rates[rank-1][type]:0;
      if(rate>paid) entry(parent,a,type==='fee'?'手续费返佣':'保费返佣',base*(rate-paid)/100,now);
      paid=Math.max(rate,paid);
    }
    parent=a==='A'?s.users[parent.ref]:null;
  }
}
function expiry(time) {
  const d=new Date(time);
  return Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,1);
}
export function settle(s,now) {
  for(const u of Object.values(s.users)){
    while(u.plan && u.plan.end<=now){
      const p=u.plan, when=p.end;
      if(!p.renew || u.balance.A<p.fee){u.plan=null;break;}
      entry(u,'A','自动续保',-p.fee,when);commission(s,u,'A','premium',p.fee,when);
      p.end=expiry(when);
    }
    for(const o of u.orders){
      const price=quote(o.account,s.tick);
      const hit=o.side==='long'?(price<=o.stop||price>=o.take):(price>=o.stop||price<=o.take);
      if(hit)close(s,u,o,o.qty,price,now);
    }
    u.orders=u.orders.filter(o=>o.qty>0);
    for(const r of u.rewards){
      const days=Math.min(16,Math.max(0,Math.floor(now/DAY)-Math.floor(r.now/DAY)));
      if(days<=r.days)continue;
      const released=money(r.amount*days/16);
      entry(u,'A','盈利返利',released-r.paid,now);
      Object.assign(r,{days,paid:released});
    }
  }
}
export function action(s,u,b,now=Date.now()){
  const a=b.account;
  demand(['A','B'].includes(a),'账户无效');
  if(b.type==='deposit'||b.type==='withdraw'){
    const amount=b.amount;
    demand(Number.isFinite(amount)&&money(amount)===amount&&amount>0&&amount<=100000,'请输入 0–100000 范围内的正金额，最多两位小数');
    demand(b.type==='deposit'||u.balance[a]>=amount,'可用余额不足');
    entry(u,a,b.type==='deposit'?'模拟转入':'模拟转出',b.type==='deposit'?amount:-amount,now);return;
  }
  if(b.type==='pay'){
    demand(a==='A','仅 A 账户可设置保费');
    const p=s.plans.find(p=>p.qty===b.qty);
    demand(p && (!u.plan || p.qty>u.plan.qty),'请选择更高的保险交易量');
    const due=money(Math.max(0,p.fee-(u.plan?.fee||0)));
    demand(u.balance.A>=due,'A 账户余额不足');
    entry(u,'A','保费交费',-due,now);commission(s,u,'A','premium',due,now);
    u.plan={...p,renew:u.plan?.renew??true,end:u.plan?.end??expiry(now)};return;
  }
  if(b.type==='renew'){ demand(a==='A' && u.plan,'当前无保费计划');u.plan.renew=!u.plan.renew;return; }
  const q=quote(a,s.tick), insured=a==='A'&&Boolean(u.plan);
  demand(['long','short'].includes(b.side),'方向无效');
  const qty=insured?u.plan.qty:Number(b.qty);
  if(b.type==='open'){
    demand(Math.abs(qty*100-Math.round(qty*100))<1e-8 && qty>=.01 && qty<=1000,'手数范围为 0.01–1000，最多两位小数');
    const fee=money(qty*.5), margin=money(qty*100);
    if(a==='A'){
      demand(s.accepting,'管理方已暂停接单');
      demand(s.pool-frozen(s)>=margin,'管理方流动性不足');
    }
    demand(u.balance[a]>=fee+margin,'可用余额不足');
    entry(u,a,'开仓保证金',-margin,now);entry(u,a,'交易手续费',-fee,now);
    u.volume+=qty;if(a==='A')u.volumeA=(u.volumeA||0)+qty;commission(s,u,a,'fee',fee,now);
    u.fills.unshift({account:a,qty,price:q,kind:"开仓",now});
    u.orders.unshift({account:a,side:b.side,qty,price:q,now,insured,stop:money(q+(b.side==='long'?-s.stop:s.stop)),take:money(q+(b.side==='long'?s.take:-s.take))});return;
  }
  demand(['partial','all'].includes(b.type),'操作无效');
  const matching=u.orders.filter(o=>o.account===a && o.side===b.side).reverse();
  const total=money(matching.reduce((v,o)=>v+o.qty,0));
  let left=b.type==='all'?total:qty;
  demand(Number.isFinite(left)&&left>0&&left<=total,'该方向可平仓手数不足');
  for(const o of matching){
    if(left<=0)break;
    const n=Math.min(o.qty,left);
    close(s,u,o,n,q,now);
    left=money(left-n);
  }
  u.orders=u.orders.filter(o=>o.qty>0);
}

export function frozen(s){
  return money(Object.values(s.users).flatMap(u=>u.orders).filter(o=>o.account==='A').reduce((sum,o)=>sum+o.qty*100,0));
}
export function poolAction(s,b){
  if(b.type==='toggle'){s.accepting=!s.accepting;return;}
  if(b.type==='limits'){
    demand([b.stop,b.take].every(n=>Number.isFinite(n)&&n>=.01&&n<=1000),'止盈止损价差须在 0.01 到 1000 之间');s.stop=b.stop;s.take=b.take;return;
  }
  demand(['in','out'].includes(b.type)&&Number.isFinite(b.amount)&&b.amount>0&&money(b.amount)===b.amount,'请输入有效的转入或转出金额');
  demand(b.type==='in'||b.amount<=s.pool-frozen(s),'可用流动性不足');
  if(b.type==='in'){s.poolIn+=b.amount;s.pool+=b.amount;}else{s.poolOut+=b.amount;s.pool-=b.amount;}
}

function close(s,u,o,n,q,now){
  const a=o.account, insured=a==="A"&&Boolean(u.plan);
    const pnl=money((q-o.price)*n*(o.side==='long'?1:-1));
    const bonus=insured&&pnl<0?money(-pnl*.3):0;
    const reward=insured&&pnl>0?{now,amount:pnl,paid:0,days:0}:null;
    if(reward)u.rewards.push(reward);
    if(a==="A")s.pool=money(s.pool-pnl-bonus);
    entry(u,a,'释放保证金',n*100,now);
    if(!reward)entry(u,a,'平仓盈亏',pnl,now);
    if(bonus)entry(u,a,'亏损补贴',bonus,now);
    u.fills.unshift({account:a,qty:n,price:q,kind:"平仓",now});
    u.history.unshift({...o,qty:n,exit:q,pnl,bonus,insured,rewardIndex:reward?u.rewards.length-1:null,now});
    o.qty=money(o.qty-n);
}
