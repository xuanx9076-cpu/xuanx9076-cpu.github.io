const $ = id => document.getElementById(id);
const names = ['收益汇总', '收益记录', '我的邀请'];
let active = names[0];

export function referral(state, format, date, table) {
  const {user} = state;
  const link = new URL('./', location.href);
  link.searchParams.set('ref', user.id);
  link.hash = 'referral';
  $('referrer').value = user.ref || '尚未绑定';
  $('invite-link').value = link.href;
  const entries = user.ledger.filter(x => x.kind.endsWith('返佣'));
  $('earned').textContent = format(entries.reduce((sum,x) => sum + x.amount, 0));
  $('invited').textContent = state.invited;
  $('paid').textContent = entries.length;
  if (!$('ref-tabs').children.length) {
    for (const name of names) {
      const button = document.createElement('button');
      button.dataset.refTab = name;
      button.textContent = name;
      $('ref-tabs').append(button);
    }
  }
  for (const button of $('ref-tabs').children) {
    const selected = button.dataset.refTab === active;
    button.classList.toggle('on', selected);
    button.setAttribute('aria-pressed', selected);
  }
  let headers, rows;
  if (active === '收益汇总') {
    headers = ['账户', '佣金类别', '累计金额'];
    const groups = new Map();
    for (const x of entries) {
      const key = x.account + '/' + x.kind;
      groups.set(key, (groups.get(key) || 0) + x.amount);
    }
    rows = [...groups].map(([key,n]) => [...key.split('/'), format(n)]);
  } else if (active === '收益记录') {
    headers = ['发放时间', '账户', '佣金类别', '金额'];
    rows = entries.map(x => [date(x.now),x.account,x.kind,format(x.amount)]);
  } else {
    headers = ['邀请账户', '邀约状态'];
    rows = state.invites.map(id => [id,'已绑定 A / B']);
  }
  $('ref-table').innerHTML = table(headers,rows,'暂无'+active);
}
export function setReferralTab(name) {
  if (names.includes(name)) active = name;
}
export async function referralDialog(which, state, table) {
  const share = which === 'share';
  $('dialog').dataset.kind=which;
  $('dialog-title').textContent = share ? '分享邀请' : '返佣规则';
  if (share) {
    $('dialog-body').innerHTML = `<div class="poster-layout"><div class="poster-preview"><canvas id="invite-poster" width="1120" height="840" aria-label="管理方邀请海报与二维码"></canvas></div>
    <aside class="poster-settings"><h3>分享内容</h3><p>扫描海报二维码查看详情</p><label for="poster-link">分享链接</label><input id="poster-link" readonly><button class="primary-action" data-download>下载海报</button><button data-copy="poster">复制链接</button></aside></div>`;
    const url=$('invite-link').value;
    $('poster-link').value=url;
    const canvas=$('invite-poster'),ctx=canvas.getContext('2d');
    const qr=document.createElement('canvas');
    await window.GoldShareQR.toCanvas(qr,url,{width:144,margin:2});
    ctx.fillStyle='#f9fafc';ctx.fillRect(0,0,1120,840);
    const text=(value,x,y,size,color='#202020',weight=600)=>{
      ctx.font=weight+' '+size+'px Arial, "Hiragino Sans GB", "PingFang SC", sans-serif';
      ctx.fillStyle=color;ctx.fillText(value,x,y);
    };
    text('黄金对冲',52,84,36);text('管理方推荐计划',845,82,27,'#637d29');
    ctx.fillStyle='#dedfdf';ctx.fillRect(52,118,1016,2);
    text('邀请好友，赚取超额返佣',52,200,40);
    text('B 账户直推手续费返佣',52,310,26,'#676767',400);
    text('10%',52,412,100,'#687f2a');
    const badge=document.querySelector('.seal');
    if(badge.complete && badge.naturalWidth)ctx.drawImage(badge,720,132,360,360);
    ctx.fillStyle='white';ctx.fillRect(52,492,1016,134);
    text('A 账户返佣方式',76,540,23,'#676767',400);text('手续费与保费按团队级差返佣',76,594,32);
    ctx.drawImage(qr,52,660);text('扫码查看详情',224,732,28);text('本地模拟账户',224,775,21,'#676767',400);
  } else {
    $('dialog-body').innerHTML = '<h3>A 账户 · 团队级差</h3><p>按本级与下级的返佣比例差额分配。</p>'
      + table(['等级','手续费返佣','保费返佣'],state.rates.map((r,i)=>['V'+(i+1),r.fee+'%',r.premium+'%']),'')
      + '<h3>B 账户 · 直接邀请</h3><p>直接邀请用户的交易手续费按 10% 返佣。</p><div class="rule-actions"><button class="primary-action" data-cancel>我知道了</button></div>';
  }
  $('dialog').showModal();
}
