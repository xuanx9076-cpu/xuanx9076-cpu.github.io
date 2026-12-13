import {initial,user,quote,settle,action,poolAction} from './model.js';
function config(db,body){
  if(!Array.isArray(body.plans)||body.plans.length<1||body.plans.length>20)throw Error('请设置 1–20 个保费档位');
  let qty=0,fee=0;
  for(const p of body.plans){
    if(!Number.isSafeInteger(p.qty)||p.qty<=qty||p.qty>1000||!Number.isFinite(p.fee)||p.fee<=fee)throw Error('手数和保费须逐档递增');
    qty=p.qty;fee=p.fee;
  }
  if(body.rates?.length!==3||body.rates.some((r,i)=>['fee','premium','refs','volume'].some(k=>!Number.isFinite(r[k])||r[k]<0)||r.fee>100||r.premium>100||!Number.isInteger(r.refs)||(i&&(r.fee<body.rates[i-1].fee||r.premium<body.rates[i-1].premium))))throw Error('请核对三级费率与门槛');
  if(!Array.isArray(body.allowed)||body.allowed.some(id=>!/^MG-[A-F0-9]{12}$/.test(id)))throw Error('白名单请填写演示账户编号');
  Object.assign(db,{plans:body.plans,rates:body.rates,allowed:body.allowed,review:!!body.review});
}
const storageKey = 'gold-public-demo-v1';
function readPreview(path, options) {
  const endpoint = path.split('?')[0];
  if (endpoint === '/api/login') return {token:'public-demo'};
  if (endpoint === '/api/logout') return {};
  const db = JSON.parse(localStorage.getItem(storageKey)) || initial();
  const now = Date.now();
  db.tick = Math.floor(now / 10000);
  settle(db,now);
  const body = options.body ? JSON.parse(options.body) : {};
  let result = db;
  if (endpoint === '/api/pool') poolAction(db,body);
  else if (endpoint === '/api/config') config(db,body);
  else if (endpoint === '/api/state' || endpoint === '/api/action') {
    const u = user(db,'MG-000000000001','');
    if (endpoint === '/api/action') action(db,u,body,now);
    result = {user:u,plans:db.plans,rates:db.rates,
      quotes:{A:quote('A',db.tick),B:quote('B',db.tick)},invites:[],invited:0};
  } else if (endpoint !== '/api/console') throw Error('未知的演示操作');
  localStorage.setItem(storageKey,JSON.stringify(db));
  return result;
}
export async function demoRequest(path, options = {}) {
  try {
    const read = () => readPreview(path, options);
    const result = navigator.locks ? await navigator.locks.request(storageKey, read) : read();
    return new Response(JSON.stringify(result));
  } catch (error) {
    return new Response(JSON.stringify({error:error.message}), {status:400});
  }
}
