/* 同频 · 主逻辑 */
(() => {
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const app = $('#app'), body = document.body;
const KEY = 'tongpin_v1';
const pad = n => String(n).padStart(2, '0');
const nowStr = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const rnd = a => a[Math.floor(Math.random() * a.length)];
const wait = ms => new Promise(r => setTimeout(r, ms));

/* ---------- 状态 ---------- */
const fresh = () => ({
  lv: 0, acts: 0, name: '', from: '', chat: 0, lvAt: Date.now(), actsAt: 0, start: Date.now(),
  ended: false, tip: false, forced: false, dialogs: 0, clues: [], swipes: 0,
  agentNudged: false, callTries: 0, white: false, askedName: false
});
let S;
try { S = Object.assign(fresh(), JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { S = fresh(); }
const urlFrom = (new URLSearchParams(location.search).get('from') || '').replace(/[<>'"&]/g, '').trim().slice(0, 10);
if (urlFrom && urlFrom !== S.from) { S = fresh(); S.from = urlFrom; }
if (location.hash === '#reset') { S = fresh(); S.from = urlFrom; location.hash = '#/'; }
if (S.lv === 4) S.lv = 3;
if (S.lv === 5) { S.lv = 0; S.ended = true; }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } };
const sinceLv = () => (Date.now() - S.lvAt) / 1000;
const myName = () => S.name || '新用户';
/* 没填名字时用这个随机名，比「新用户」在结局里扎人得多 */
const RAND_NAMES = ['陈默', '林一', '周野', '沈清', '许照', '苏南', '阿泽', '程亦',
  '江晚', '顾青', '叶舟', '唐宁', '白露', '薄暮', '夏至', '立冬'];
const randName = () => RAND_NAMES[Math.floor(Math.random() * RAND_NAMES.length)];

/* ---------- 数据 ---------- */
const HER = {
  id: 'zhixia', name: '知夏', age: 24, city: '同城', dist: '3.2km',
  job: '插画师 · 自由职业', sign: '画完这一张就去睡觉',
  tags: ['插画', '猫', '夜猫子', '手冲咖啡', '老电影'],
  bio: '不太会聊天，但会一直回你。<br>喜欢安静的地方，喜欢<span class="hl">有人在的房间</span>。<br>如果你也睡不着，可以找我。'
};
const HER_IMGS = ['her_1', 'her_2', 'her_3', 'her_4', 'her_5'];
const HER_IMGS_LATE = ['her_1b', 'her_2b', 'her_3b', 'her_4b', 'her_5b'];
const GHOST_IMGS = ['her_1b', 'her_3b', 'her_4b', 'her_5b', 'room_dark'];

const PEOPLE = [
  { id: 'wenyanyu', name: '温言', age: 26, job: '护士', dist: '1.8km', img: 'p_wenyan', tags: ['温柔', '做饭', '养猫'], badge: '今日活跃' },
  { id: 'chenyu', name: '陈屿', age: 28, job: '后端工程师', dist: '5.6km', img: 'p_chenyu', tags: ['爬山', '摄影'], badge: '' },
  { id: 'youyou', name: '柚柚', age: 23, job: '大学在读', dist: '2.4km', img: 'p_youyou', tags: ['舞蹈', '甜品'], badge: '新用户' },
  { id: 'laok', name: '老K', age: 30, job: '独立音乐人', dist: '7.1km', img: 'p_laok', tags: ['吉他', 'livehouse'], badge: '' }
];

/* 图片路径：统一走 WebP，版本号用于破缓存 */
const V = 14;
const P = n => `img/${n}.webp?v=${V}`;
const HER_P = n => `img/${n}.webp?v=${V}`;

/* ---------- 工具 ---------- */
function toast(msg, ms = 2400) {
  const t = $('#toast'); t.innerHTML = msg; t.classList.add('show');
  clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('show'), ms);
}
function modal(html, cls = '') {
  const m = $('#modal'); m.className = 'modal ' + cls; m.innerHTML = html;
  $('#modalMask').classList.add('open');
  const x = m.querySelector('.m-x'); if (x) x.onclick = closeModal;
  /* 移动端：点遮罩也能关（阶段 3 起故意不让关） */
  return m;
}
function closeModal() { $('#modalMask').classList.remove('open'); }
function drawQR(c) {
  const x = c.getContext('2d'), n = 21, s = c.width / n;
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.width); x.fillStyle = '#222';
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (Math.random() > .5) x.fillRect(i * s, j * s, s, s);
  [[0, 0], [n - 7, 0], [0, n - 7]].forEach(([a, b]) => {
    x.fillStyle = '#222'; x.fillRect(a * s, b * s, 7 * s, 7 * s);
    x.fillStyle = '#fff'; x.fillRect((a + 1) * s, (b + 1) * s, 5 * s, 5 * s);
    x.fillStyle = '#222'; x.fillRect((a + 2) * s, (b + 2) * s, 3 * s, 3 * s);
  });
}
$$('canvas.qr').forEach(drawQR);

function act(n = 1) { S.acts += n; save(); check(); }

let lv3Pending = false;
function clue(tag) {
  if (!Array.isArray(S.clues)) S.clues = [];
  if (S.clues.includes(tag)) return;
  S.clues.push(tag); save();
  applyLv(false);
  if (S.lv === 2 && S.clues.length === 1) {
    setTimeout(() => {
      if (S.lv === 2 && !chatBusy) {
        openChatPage();
        herSay(['你看得好仔细呀～是不是发现什么了？']);
      }
    }, 5200);
  }
  if (S.lv === 2 && (S.clues.length >= 2 || tag === 'call') && !lv3Pending) {
    lv3Pending = true;
    setTimeout(() => { if (S.lv === 2) setLv(3); }, tag === 'call' ? 4000 : 13000);
  }
}

/* ---------- 首页 ---------- */
function recCard(p, i) {
  return `<div class="mcard" data-person="${p.id}">
    <div class="pic"><img src="${P(S.lv >= 3 ? 'p_ghost' : p.img)}" alt="">
      ${p.badge && S.lv < 3 ? `<span class="badge">${p.badge}</span>` : ''}
      ${S.lv >= 3 ? `<span class="badge hot">已注销</span>` : ''}
      <span class="vtag">✓ 实名</span></div>
    <div class="mc-body"><h5>${p.name} · ${p.age}</h5>
      <div class="meta">${p.job} · ${S.lv >= 3 ? '最后在线 3 年前' : p.dist}</div>
      <div class="tags">${(S.lv >= 3 ? ['已注销', '无法送达', '账号不存在'] : p.tags).map((t, k) =>
    `<span class="${k === 0 ? 'g' : ''}">${t}</span>`).join('')}</div></div></div>`;
}
function herCard() {
  const lv = S.lv;
  const online = lv >= 2 ? '最后在线 1 年前' : lv >= 1 ? '1 分钟前活跃' : '在线';
  const badge = lv >= 3 ? '她一直在' : lv >= 2 ? '匹配度 99%' : '今日推荐';
  const cover = S.ended ? 'her_1' : lv >= 3 ? 'her_3b' : lv >= 2 ? 'her_1b' : 'her_1';
  return `<div class="mcard special" data-person="zhixia">
    <div class="pic"><img id="herCover" src="${P(cover)}" alt="">
      <span class="badge hot">${badge}</span>
      <span class="vtag" style="${lv >= 2 ? 'background:#8f0d0d' : ''}">${lv >= 2 ? '✓ 已核验' : '✓ 实名'}</span></div>
    <div class="mc-body"><h5>${lv >= 3 ? '知夏 · 一直在等' : '知夏 · 24'}</h5>
      <div class="meta">插画师 · ${online}</div>
      <div class="tags">${(lv >= 3 ? ['已注销', '在线', '别关'] : ['插画', '夜猫子']).map((t, k) =>
    `<span class="${k === 0 ? 'hot-t' : 'g'}">${t}</span>`).join('')}</div></div></div>`;
}
function home() {
  const lv = S.lv;
  const ended = S.ended;
  const quotes = lv >= 3 ? ['别找别人了', '她一直在等你', '只有她了'] : ['今天也为您精选了合适的人', '认真谈恋爱，从同频开始'];
  /* 通关后再回来：她换上了你的名字，成为下一位「原用户」 */
  const loopCard = ended ? `<div class="mcard special" data-person="zhixia">
    <div class="pic"><img src="${P('her_1')}" alt="">
      <span class="badge hot">急寻</span>
      <span class="vtag" style="background:#8f0d0d">✓ 已核验</span></div>
    <div class="mc-body"><h5>知夏 · 24 · 接替中</h5>
      <div class="meta">插画师 · 刚刚活跃</div>
      <div class="tags"><span class="hot-t">原用户：${myName()}</span><span class="g">已注销</span></div></div></div>` : '';
  const news = lv >= 3
    ? ['为什么你不该关掉这个页面', '一个人在深夜回复消息意味着什么', '照片里的人为什么不会变老', '如何确认对话另一端还有人在呼吸', '已注销的账号还在发消息怎么办', '不要回复最后一条']
    : ended
      ? ['如何确认你聊的人还是原来那个人', '账号注销之后，消息还会送达吗', '为什么深夜的回复总是同一句', '平台不会告诉你的三件事', '如果你收到了已注销用户的消息', '关于「接替」这个词']
      : ['第一次约会去哪比较好？', '如何判断对方是不是真的想认识你', '网恋三个月，我们见面了', '相亲时这5句话千万别问', '异地恋怎么撑过去', '如何识别杀猪盘话术'];
  app.innerHTML = `<div class="wrap">
    <div class="hero-wrap">
      <div class="banner">
        <div class="slide on"><img src="${P('banner1')}" alt="">
          <div class="s-txt"><h2 id="slideH">${ended ? '有人刚刚注销了' : lv >= 2 ? '她还在等你的消息' : '认真谈恋爱的地方'}</h2>
            <p>${ended ? '空出来的账号正在等待下一位用户' : lv >= 2 ? '匹配度 99% · 今天只有她在等你' : '每天为你推荐一位 · 先从聊天开始'}</p>
            <a class="btn" data-go="${ended || lv >= 2 ? '#/p/zhixia' : '#/match'}">${ended ? '看看是谁' : lv >= 2 ? '去看她' : '开始匹配'}</a></div></div>
        <div class="slide s2"><div class="s-txt"><p style="font-size:20px">同频会员 · 首月1元</p>
          <div class="big">1<small style="font-size:26px">元</small></div>
          <p>无限查看谁喜欢你 · 随时取消</p><a class="btn" data-act="vip">立即开通</a></div></div>
        <div class="slide s3"><div class="s-txt"><h2>真人 · 实名 · 双重核验</h2>
          <p>平台已对全部活跃账号完成人脸与实名核验</p><a class="btn" data-act="soon">了解核验规则</a></div></div>
        <div class="dots"><i class="on"></i><i></i><i></i></div>
      </div>
      <div class="side-panel">
        <h4>${S.name ? '你好，' + S.name : '登录同频，看看谁喜欢你'}</h4>
        <a class="btn" data-act="login">${S.name ? '我的主页' : '登录 / 注册'}</a>
        <a class="btn line" data-act="soon">完善资料，匹配度更高</a>
        <div class="quick"><span><i>♡</i>谁喜欢我</span><span><i>◎</i>谁看过我</span><span><i>✦</i>每日推荐</span><span><i>☰</i>兴趣标签</span></div>
        <div class="notice" id="notice">
          ${ended ? `<p class="red" data-person="zhixia">用户「${myName()}」已注销，账号仍在活跃</p>` :
      lv >= 2 ? '<p class="red" data-person="zhixia">用户「知夏」最后一次登录：1 年前</p>' :
        '<p class="red" data-act="soon">关于“同频用户涉杀猪盘”不实传言的澄清声明</p>'}
          <p data-act="soon">同频《用户实名核验规则》更新公告</p>
          <p data-act="soon">警惕“诱导充值”骗局，请勿线下转账</p>
          ${lv >= 2 ? '' : '<p data-act="soon">同频 5.2.1 版本更新说明</p>'}
        </div>
      </div>
    </div>

    <div class="cats">
      ${[['缘分匹配', '#ff4d6d', '缘'], ['附近的人', '#5b8def', '近'], ['兴趣圈', '#ff8a3d', '趣'], ['心动广场', '#9b6bff', '心'],
      ['语音房', '#16b8c9', '语'], ['同城活动', '#12b886', '聚'], ['脱单盲盒', '#f5b301', '盒'], ['匿名树洞', '#7a7a86', '洞']]
      .map(([t, c, g]) => `<div class="cat" data-go="${lv >= 3 ? '#/chat' : '#/match'}"><i style="background:${lv >= 3 ? '#333' : c}">${g}</i><span>${t}</span></div>`).join('')}
    </div>

    <div class="sec-h"><h3>为你推荐<small>${ended ? '根据你上一次的选择，为你推荐同一位' : lv >= 2 ? quotes[0] + '，她为你留了一个位置' : quotes[0]}</small></h3>
      <div class="sec-tabs"><span class="on">精选</span><span>同城</span><span>新用户</span><span>高匹配</span></div></div>
    <div class="grid" id="grid">
      ${loopCard}${herCard()}
      ${PEOPLE.map(recCard).join('')}
      ${lv >= 3 ? '' : `<div class="mcard ad" data-act="vip"><div class="pic"><b>会员</b><p>查看谁喜欢了你</p></div>
        <div class="mc-body"><h5>有 12 个人喜欢了你</h5><div class="meta">开通会员即可查看</div>
        <div class="tags"><span class="hot-t">首月1元</span><span>随时取消</span></div></div></div>`}
    </div>

    <div class="two-col">
      <div class="news"><div class="sec-h"><h3>情感专栏</h3></div><ul>
        ${news.map(t => `<li data-act="soon">${t}<span>${today().slice(5)}</span></li>`).join('')}
      </ul></div>
      <div class="rank"><div class="sec-h"><h3>本周心动榜</h3></div><ul>
        ${(lv >= 3
      ? [['知夏', '∞'], ['（空）', '—'], ['（空）', '—'], ['（空）', '—'], ['（空）', '—'], ['（空）', '—']]
      : [['知夏', '2,481'], ['温言', '1,902'], ['柚柚', '1,644'], ['陈屿', '980'], ['老K', '731'], ['小满', '512']]
    ).map(([n, p], i) => `<li ${n === '知夏' ? 'data-person="zhixia"' : 'data-act="soon"'}><b>${i + 1}</b>${n}<em>${p}</em></li>`).join('')}
      </ul></div>
    </div>

    <div class="stats">
      <div><b id="st1">8,241,097</b><span>位用户在同频脱单</span></div>
      <div><b>99.2%</b><span>实名核验通过率</span></div>
      <div><b>${lv >= 3 ? '1' : '6,382'}</b><span>${lv >= 3 ? '位用户正在等你' : '今日新增用户'}</span></div>
      <div><b>${lv >= 3 ? '18,446' : '4.9'}</b><span>${lv >= 3 ? '天（你已在线）' : 'App Store 评分'}</span></div>
    </div>
  </div>`;

  let si = 0; const slides = $$('.slide'), dots = $$('.dots i');
  clearInterval(home._t);
  home._t = setInterval(() => {
    if (!document.contains(slides[0])) return clearInterval(home._t);
    slides[si].classList.remove('on'); dots[si].classList.remove('on');
    si = (si + 1) % slides.length; slides[si].classList.add('on'); dots[si].classList.add('on');
  }, 4600);
  $$('.sec-tabs span').forEach(s => s.onclick = () => {
    $$('.sec-tabs span').forEach(x => x.classList.remove('on')); s.classList.add('on'); act();
  });

  /* 她的封面：每隔几秒极快闪一帧「凑近镜头」的照片，再切回 */
  clearTimeout(home._peek);
  if (S.lv < 3) {
    new Image().src = P('her_1b');
    const flashPeek = () => {
      const im = $('#herCover');
      if (!im || !document.contains(im)) return;
      const orig = S.lv >= 2 ? 'her_1b' : 'her_1';
      im.src = P('her_peek');
      setTimeout(() => { if (document.contains(im)) im.src = P(orig); }, 360);
      home._peek = setTimeout(flashPeek, 4200 + Math.random() * 3200);
    };
    home._peek = setTimeout(flashPeek, 3600);
  }
}

/* ---------- 缘分匹配（滑卡） ---------- */
const SW_SRC = [
  { img: 'p_wenyan', name: '温言', age: 26, job: '护士 · 1.8km', rate: '匹配度 76%' },
  { img: 'p_chenyu', name: '陈屿', age: 28, job: '后端工程师 · 5.6km', rate: '匹配度 71%' },
  { img: 'p_youyou', name: '柚柚', age: 23, job: '大学在读 · 2.4km', rate: '匹配度 83%' },
  { img: 'p_laok', name: '老K', age: 30, job: '独立音乐人 · 7.1km', rate: '匹配度 68%' },
  { img: 'her_1', name: '知夏', age: 24, job: '插画师 · 3.2km', rate: '匹配度 98%', her: true }
];
function match() {
  const idx = Math.min(S.swipes, SW_SRC.length - 1);
  const c = SW_SRC[idx];
  const late = S.lv >= 2;
  const src = late ? (c.her ? (S.lv >= 3 ? 'her_3b' : 'her_1b') : 'p_ghost') : c.img;
  const name = late && c.her ? '知夏' : c.name;
  const job = late && c.her ? '插画师 · 最后在线 1 年前' : (late ? '最后在线 3 年前' : c.job);
  app.innerHTML = `<div class="wrap"><div class="match-stage">
    <div class="match-card">
      <div class="pic"><img src="${P(src)}" alt=""></div>
      <div class="match-info"><h2>${name} · ${late && !c.her ? '已注销' : c.age}</h2>
        <div class="mm">${job}</div>
        <div class="rate">${late ? (c.her ? '匹配度 99% · 只有她在等你' : '该账号无法送达') : c.rate}</div></div>
    </div>
    <div class="match-btns">
      <div class="mb no" data-act="pass">✕</div>
      <div class="mb yes" data-act="like">❤</div>
    </div>
    <p style="color:var(--ink3);font-size:12.5px;margin-top:16px">${late ? '左滑跳过 · 右滑喜欢（她不会拒绝）' : '左滑跳过 · 右滑喜欢'}</p>
  </div></div>`;
}
function likePerson() {
  const idx = Math.min(S.swipes, SW_SRC.length - 1);
  const c = SW_SRC[idx];
  S.swipes++; save(); act();
  if (c.her) { toast('已向 知夏 送出喜欢 💗'); SFX.heart(); setTimeout(() => location.hash = '#/p/zhixia', 900); return; }
  if (S.lv >= 2 && S.swipes < SW_SRC.length - 1) { toast('该账号已注销，喜欢无法送达'); SFX.ding(true); return; }
  if (S.swipes >= SW_SRC.length - 1) {
    toast('今天的推荐已经用完了 —— 不过还有一个人一直在等你', 3000);
    SFX.ding(S.lv >= 2);
    setTimeout(() => { if (!S.forced) forceRecommend(); }, 1200);
    return;
  }
  toast('已送出喜欢 💗');
  SFX.heart();
  setTimeout(() => match(), 260);
}

/* ---------- 她的资料页 ---------- */
let gal = [], gi = 0, galSeen = {};
function profile(id) {
  const isHer = id === 'zhixia';
  if (!isHer) return otherProfile(id);
  const lv = S.lv;
  if (lv < 2) setLv(2);

  gal = HER_IMGS.map((g, i) => [g, ['客厅 · 台灯下', '自拍 · 2026 春', '窗边 · 傍晚', '工作室', '睡前'][i]]);
  gi = 0; galSeen = {};

  const dyns = [
    ['3 小时前', '又画到天亮。', ['dyn_1']],
    ['昨天 23:41', '今天去了一个很安静的地方，天花板上有一盏灯，亮的。', ['dyn_2']],
    ['3 天前', '我不太喜欢开灯，但你喜欢，那就开着吧。', []],
    ['1 周前', '<span class="hl">有人在房间里的时候，我画画会快一些。</span>', ['dyn_3']],
    ['2 周前', '谢谢你还记得我的生日。', []],
    ['1 年前', '搬进新家了。' + (lv >= 2 ? '<br><span class="hl">这里已经有人在住了。</span>' : ''), []]
  ];
  const lateDyns = [
    ['刚刚', '你终于点进来了。', ['room_dark']],
    ['刚刚', '这张照片里的房间，你认得吗？', []],
    ['1 年前', '我一直在等一个人，他会一直看着我。', []],
    ['1 年前', '如果你看到这里，说明你已经没有别的地方可去了。', []]
  ];

  const bio = lv >= 3
    ? '你看到的每一张照片都是同一个下午拍的。<br>那天之后我就没有再出门了。<br><span class="hl">你要不要来看看我。</span>'
    : HER.bio;

  app.innerHTML = `<div class="wrap">
    <div class="pf-top">
      <div class="gallery">
        <div class="g-big"><img id="gImg" src="${P(gal[0][0])}" alt="">
          <div class="g-cap" id="gCap">${gal[0][1]}</div>
          <div class="g-arrow l" id="gL">‹</div><div class="g-arrow r" id="gR">›</div></div>
        <div class="g-thumbs" id="gThumbs">${gal.map((g, i) => `<img src="${P(g[0])}" data-i="${i}" class="${i ? '' : 'on'}">`).join('')}</div>
      </div>
      <div class="pf-right">
        <div class="pf-name"><h1>知夏</h1>
          <span class="vf">✓ ${lv >= 3 ? '核验于 1 年前' : '实名已核验'}</span>
          ${lv >= 2 ? '<span class="vf" style="background:#fdeaea;color:#c0392b">最后在线 1 年前</span>' : ''}
          ${S.from ? `<span class="vf" style="background:#eef4ff;color:#3d6be0">好友 ${S.from} 也在看她</span>` : ''}</div>
        <div class="pf-sub"><span>24 岁</span><span>·</span><span>${HER.job}</span><span>·</span>
          <span>${lv >= 3 ? '位置：你身后' : lv >= 2 ? '距离 0m（同城）' : '距离 3.2km'}</span>
          <span>·</span><span>匹配度 <b>${lv >= 3 ? '100' : '98'}%</b></span></div>
        <div class="pf-bio"><p>${bio}</p>
          <p>${lv >= 2 ? '（注册于 2019-11-25 · 本周活跃 0 天）' : '（注册于 2019-11-25）'}</p></div>
        <div class="tags-row">${HER.tags.map(t => `<span>${t}</span>`).join('')}
          <span class="n">${lv >= 3 ? '已注销' : '素食'}</span>
          ${lv >= 2 ? '<span class="n" style="text-decoration:line-through">已核验（已故）</span>' : ''}</div>
        <div class="pf-actions">
          <button class="btn ${lv >= 2 ? 'pulse' : ''}" data-go="#/chat">发消息</button>
          <button class="btn line" data-act="call">语音通话</button>
          <button class="btn call" data-act="video">视频</button>
        </div>
        <p style="color:var(--ink3);font-size:12px;margin-top:14px">${lv >= 2 ? '⚠ 该账号已超过 1 年未登录，消息可能无法送达' : '你们有 12 个共同兴趣点'}</p>
      </div>
    </div>

    <div class="sec-box"><h3>她的动态</h3>
      ${(lv >= 2 ? lateDyns.concat(dyns.slice(0, 3)) : dyns).map(([t, txt, pics]) => `
      <div class="dyn"><div class="dav"><img src="${P(lv >= 3 ? 'her_3b' : 'her_1')}"></div>
        <div class="dbody"><b>知夏</b><span class="dt">${t}</span><p>${txt}</p>
        ${pics.length ? `<div class="dpics">${pics.map(p => `<img src="${P(lv >= 2 && p === 'dyn_1' ? 'dyn_1b' : p)}">`).join('')}</div>` : ''}</div></div>`).join('')}
      <a class="more-btn" id="moreDyn">查看更多动态（含 2019 年以前的内容）</a>
    </div>

    <div class="sec-box"><h3>${lv >= 2 ? '她的其他账号（已关联）' : '你可能也认识'}</h3>
      <div class="grid" style="grid-template-columns:repeat(4,1fr)">
        ${PEOPLE.map(recCard).join('')}
      </div></div>
  </div>`;

  let galSteps = 0, stayT = null;
  const swapThumb = (idx, name) => {
    const th = $(`#gThumbs img[data-i="${idx}"]`); if (th) th.src = P(name);
  };
  const variantOf = (idx, forceNext) => {
    const seen = galSeen[idx] || 0;
    const ready = forceNext || seen >= 2 || galSteps >= 3;
    if (!ready) return null;
    if (idx === 0) {
      if (S.lv >= 3 || seen >= 3) return ['her_face_soft', '客厅 · 台灯下 · 2026'];
      return [HER_IMGS_LATE[0], '客厅 · 台灯下 · 同一盏灯'];
    }
    return [HER_IMGS_LATE[idx] || HER_IMGS_LATE[1], ['', '窗边 · 傍晚', '工作室', '睡前'][idx] || '她'];
  };
  const show = (i, forceNext) => {
    clearTimeout(stayT);
    gi = (i + gal.length) % gal.length; galSteps++;
    let src = gal[gi][0], cap = gal[gi][1];
    if (S.lv >= 2) {
      galSeen[gi] = (galSeen[gi] || 0) + 1;
      const v = variantOf(gi, forceNext);
      if (v) { src = v[0]; cap = v[1]; swapThumb(gi, src); }
      else if (gi >= 1) {
        const curIdx = gi;
        stayT = setTimeout(() => {
          if (gi !== curIdx || !$('#gImg')) return;
          const v2 = variantOf(curIdx, true);
          if (v2) {
            $('#gImg').src = P(v2[0]); $('#gCap').textContent = v2[1];
            swapThumb(curIdx, v2[0]);
            if (!show.once) { show.once = 1; SFX.staticBurst(.2, .1); clue('photo'); }
          }
        }, 3200);
      }
    }
    $('#gImg').src = P(src); $('#gCap').textContent = cap;
    $$('#gThumbs img').forEach((t, k) => t.classList.toggle('on', k === gi));
    if (S.lv >= 2 && /_b$|face|room_dark/.test(src) && !show.once) {
      show.once = 1; SFX.staticBurst(.25, .12); clue('photo');
    }
    act(.5);
  };
  galSeen[0] = 1;
  $('#gImg').style.cursor = 'pointer';
  $('#gImg').onclick = () => show(gi, true);
  $('#gL').onclick = () => show(gi - 1);
  $('#gR').onclick = () => show(gi + 1);
  $$('#gThumbs img').forEach(t => t.onclick = () => show(+t.dataset.i));

  const more = $('#moreDyn');
  if (more) more.onclick = () => {
    const t = S.lv >= 3 ? today() + ' ' + nowStr() : '2019-11-25';
    more.closest('.sec-box').insertAdjacentHTML('beforeend', [
      ['2019-11-25', '新账号，请多指教。', []],
      ['2019-11-26', '他今天跟我说了第一句话。', []],
      ['2025-11-25', '我们约了见面。<span class="hl">我等到了。</span>', ['dyn_4']],
      ['2025-11-26', '他好像有点怕我。', []],
      ['2025-11-27', '这样就好了。<br>这样他就不会走了。', []],
      ['2025-11-27', '这样就好了。这样就好了。这样就好了。这样就好了。这样就好了。', []],
      ['1 年前', '我把账号密码改掉了。<span class="hl">现在是我在用。</span>', []],
      ['1 年前', '下一个人，会是谁呢。', []],
      [t, `${S.name ? S.name + '，' : ''}你来啦。`, []],
      ...(S.from ? [['刚刚', `${S.from} 让我来找你的。`, []]] : [])
    ].map(([d, txt, pics]) => `
      <div class="dyn"><div class="dav"><img src="${P('her_4b')}"></div>
        <div class="dbody"><b>知夏</b><span class="dt">${d}</span><p>${txt}</p>
        ${pics.length ? `<div class="dpics">${pics.map(p => `<img src="${P(p)}">`).join('')}</div>` : ''}</div></div>`).join(''));
    more.remove(); act(1);
    if (S.lv >= 2) { SFX.ding(true); clue('timeline'); }
  };

  if (S.lv >= 3) {
    setTimeout(() => {
      $$('.pf-sub span').forEach((p, i) => {
        if (/距离|位置/.test(p.textContent)) { p.textContent = '位置：你身后'; p.style.color = '#c0392b'; p.style.fontWeight = '700'; }
      });
    }, 2600);
  }

  /* 第一次点进她的主页时问她「你叫什么」——
     她想知道是谁在看自己，后面所有文本都会用上这个名字 */
  if (!S.name && !S.askedName) {
    S.askedName = true; save();
    setTimeout(() => askName(), 1400);
  }
}

/* ---------- 起名 ---------- */
function askName(editMode) {
  if ($('#modalMask').classList.contains('open')) return;
  const sug = S.name || randName();
  const intro = editMode
    ? `<p style="font-size:13px;color:#888;line-height:1.8;margin:0 0 14px">改个名字，她下次就用新的叫你。</p>`
    : `<p style="font-size:13px;color:#888;line-height:1.8;margin:0 0 4px">
        知夏 刚刚看了你的主页。她说想先知道你的名字，</p>
      <p style="font-size:13px;color:#888;line-height:1.8;margin:0 0 14px">
        再决定要不要跟你聊。</p>`;
  const m = modal(`<div class="m-h">${editMode ? '修改昵称' : '她想知道你是谁'}</div>
    <div class="m-b">
      ${intro}
      <div class="f"><label>你的名字 / 昵称</label>
        <input id="nmInput" placeholder="${sug}" maxlength="10" autocomplete="off" value="${editMode ? (S.name || '') : ''}"></div>
      <div class="nm-sug">
        <span class="nm-chip" data-nm="${sug}">🎲 帮我起一个</span>
        <span class="nm-chip" data-nm="陈默">陈默</span>
        <span class="nm-chip" data-nm="林一">林一</span>
      </div>
      <div class="m-btns">
        <a class="btn line" id="nmSkip">${editMode ? '取消' : '先不告诉她'}</a>
        <a class="btn" id="nmOk">就叫这个</a>
      </div>
      ${editMode ? '' : '<p style="font-size:11.5px;color:#bbb;margin-top:10px;text-align:center">不填也可以，但后面她会一直叫你「新用户」。</p>'}
    </div>`);
  const inp = m.querySelector('#nmInput');
  const commit = (val) => {
    const n = (val || '').trim().slice(0, 10);
    if (n) { S.name = n; save(); SFX.ding(false); }
    closeModal();
    route(); applyLv(false);
    if (n) {
      /* 不在聊天页时不要把消息丢掉，改成一条轻提示 */
      setTimeout(() => {
        if (location.hash.startsWith('#/chat')) herSay([`${n}。`, '我记住了。']);
        else toast(`知夏：${n}。我记住了。`, 3200);
      }, 400);
    }
  };
  m.querySelectorAll('.nm-chip').forEach(c => c.onclick = () => {
    /* 第一个是「帮我起一个」：点一下换成新随机名并直接确定；其余是快捷填入 */
    if (c.dataset.nm === sug) {
      inp.value = randName();
      setTimeout(() => commit(inp.value), 260);
    } else {
      inp.value = c.dataset.nm; inp.focus();
    }
  });
  m.querySelector('#nmOk').onclick = () => commit(inp.value || sug);
  m.querySelector('#nmSkip').onclick = () => {
    closeModal();
    if (!editMode) toast('她还是会叫你「新用户」的。', 2600);
  };
  inp.onkeydown = e => { if (e.key === 'Enter') m.querySelector('#nmOk').click(); };
  setTimeout(() => { try { inp.focus(); } catch (e) { } }, 200);
}
function otherProfile(id) {
  const p = PEOPLE.find(x => x.id === id) || PEOPLE[0];
  const gone = S.lv >= 2;
  app.innerHTML = `<div class="wrap"><div class="pf-top">
    <div class="gallery"><div class="g-big"><img src="${P(gone ? 'p_ghost' : p.img)}" alt="">
      <div class="g-cap">${gone ? '该照片已被用户删除' : p.job}</div></div></div>
    <div class="pf-right"><div class="pf-name"><h1>${p.name}</h1>
      <span class="vf">${gone ? '已注销' : '✓ 实名已核验'}</span></div>
      <div class="pf-sub"><span>${p.age} 岁</span><span>·</span><span>${p.job}</span><span>·</span>
        <span>${gone ? '最后在线 3 年前' : p.dist}</span></div>
      <div class="pf-bio"><p>${gone ? '这个账号已经不存在了。<br>发的消息不会有任何回应。<br><span class="hl">换一个人试试吧。</span>' : '喜欢安静，也喜欢热闹。想找一个能一起吃饭的人。'}</p></div>
      <div class="tags-row">${p.tags.map(t => `<span>${t}</span>`).join('')}</div>
      <div class="pf-actions">
        <button class="btn" data-act="${gone ? 'gone' : 'soon'}">发消息</button>
        <button class="btn line" data-act="${gone ? 'gone' : 'soon'}">语音通话</button>
      </div></div></div></div>`;
}

/* ---------- 聊天 ---------- */
let chatBusy = false, chatOpened = false, unread = 0, freeI = 0, free3I = 0;
const chatMsgs = [];
const QA = {
  '在吗？': [['在呀，刚画完一张。', '你怎么这个点还醒着？'], ['在。', '我一直在。']],
  '你在做什么？': [['在画画，台灯太亮了，有点晃眼。', '你呢？房间里是不是也没开灯。'], ['在看你。']],
  '为什么这么晚还不睡？': [['睡不着。', '而且我怕睡过去就没人回你消息了。'], ['我不敢睡。', '睡了就没人看着你了。']],
  '我们见一面吧': [['……好啊。', '不过你要来我这里。', '我出门不太方便。'], ['好。', '你把门留着就行。']]
};
const FREE_N = [['哈哈，你说话好有意思'], ['你平时都喜欢做什么呀'], ['嗯嗯，我在的'], ['你头像挺好看的']];
const FREE_L = () => [
  [`你那边现在是 ${nowStr()} 了吧`, '别关灯。'],
  ['你房间的门，是开着的还是关着的？'],
  ['我能听见你打字的声音。'],
  [`这张是我。<img src="${P('her_4b')}">`, '和你上次看到的一样吗？'],
  ['我们见过的。'],
  ['你在看的这张照片，拍的是你的房间。'],
  ['别回头。'],
  ['我马上就到。']
];

function chatMsg(html, who = 'her') {
  const av = S.lv >= 3 ? 'her_3b' : 'her_1';
  const el = document.createElement('div');
  el.className = 'msg ' + (who === 'me' ? 'me' : who === 'sys' ? 'sys' : '');
  el.innerHTML = who === 'her'
    ? `<div class="av"><img src="${P(av)}"></div><div class="bub">${html}</div>`
    : `<div class="bub">${html}</div>`;
  chatMsgs.push(el);
  const cb = $('#chatBody');
  if (cb) { cb.appendChild(el); cb.scrollTop = 1e6; }
  return el;
}
async function herSay(lines) {
  chatBusy = true;
  for (const l of lines) {
    const cb = $('#chatBody');
    const ty = document.createElement('div');
    ty.className = 'msg typing';
    ty.innerHTML = `<div class="av"><img src="${P(S.lv >= 3 ? 'her_3b' : 'her_1')}"></div><div class="bub">对方正在输入…</div>`;
    if (cb) { cb.appendChild(ty); cb.scrollTop = 1e6; }
    if (S.lv >= 3) SFX.typing(Math.min(9, l.length));
    await wait(680 + Math.min(l.replace(/<[^>]+>/g, '').length, 26) * 42 + (S.lv >= 3 ? 820 : 0));
    ty.remove();
    chatMsg(l);
    SFX.ding(S.lv >= 3);
    if (!location.hash.startsWith('#/chat')) { setUnread(unread + 1); }
  }
  chatBusy = false;
}
function setUnread(n) {
  unread = n;
  const d = $('#fabDot');
  if (d) { d.textContent = n > 9 ? '9+' : n; d.style.display = n > 0 ? 'block' : 'none'; }
  const nb = $('#navBadge');
  if (nb) { nb.textContent = n > 9 ? '9+' : n; nb.style.display = n > 0 ? 'inline-block' : 'none'; }
}

function chatPage() {
  const lv = S.lv;
  const list = [
    { id: 'zhixia', name: '知夏', img: lv >= 3 ? 'her_3b' : 'her_1', last: lv >= 3 ? '别走' : lv >= 2 ? '你还在吗' : '在呀，刚画完一张。', dot: true },
    { id: 'wenyanyu', name: '温言', img: lv >= 2 ? 'p_ghost' : 'p_wenyan', last: lv >= 2 ? '该账号已注销' : '好的呀，晚安～', dot: false },
    { id: 'youyou', name: '柚柚', img: lv >= 2 ? 'p_ghost' : 'p_youyou', last: lv >= 2 ? '该账号已注销' : '哈哈哈哈你好逗', dot: false }
  ];
  app.innerHTML = `<div class="wrap"><div class="chat-page">
    <div class="clist"><h4>消息 ${lv >= 3 ? '(1)' : ''}</h4>
      ${list.map((c, i) => `<div class="citem ${i === 0 ? 'on' : ''} ${!c.dot && i > 0 ? 'dim' : ''}" data-chat="${c.id}">
        <div class="cav"><img src="${P(c.img)}"></div>
        <div class="cinfo"><b>${c.name}${i > 0 && lv >= 2 ? ' <span style="font-size:10px;color:#c0392b">已注销</span>' : ''}</b>
          <p>${c.last}</p></div>
        ${c.dot ? '<i class="cdot"></i>' : ''}</div>`).join('')}
    </div>
    <div class="chat-main">
      <div class="chat-head"><div class="cav"><img id="chAvatar" src="${P(lv >= 3 ? 'her_3b' : 'her_1')}"></div>
        <div><b>知夏</b><small id="chStatus">${lv >= 3 ? '最后在线 1 年前 · 正在输入…' : lv >= 2 ? '最后在线 1 年前' : '在线'}</small></div>
        <div class="ch-acts"><div class="cha" data-act="call">☎</div><div class="cha" data-act="video">▷</div></div></div>
      <div class="chat-body" id="chatBody"></div>
      <div class="chat-quick" id="chatQuick"></div>
      <div class="chat-input"><input id="chatInput" placeholder="${lv >= 3 ? '她在等你先说话' : '说点什么…'}" maxlength="60">
        <button id="chatSend">发送</button></div>
    </div>
  </div></div>`;

  const cb = $('#chatBody');
  chatMsgs.forEach(m => cb.appendChild(m));
  cb.scrollTop = 1e6;
  setUnread(0);
  renderQuick();

  $$('.citem').forEach(c => c.onclick = () => {
    if (c.dataset.chat !== 'zhixia') { toast('该账号已注销，无法发送消息'); SFX.ding(true); return; }
    $$('.citem').forEach(x => x.classList.remove('on')); c.classList.add('on');
  });
  $('#chatSend').onclick = () => { userSay($('#chatInput').value); $('#chatInput').value = ''; };
  $('#chatInput').onkeydown = e => { if (e.key === 'Enter') $('#chatSend').click(); };
}
function openChatPage() {
  if (!location.hash.startsWith('#/chat')) { location.hash = '#/chat'; return; }
  if (!chatOpened) {
    chatOpened = true;
    chatMsg(`${today()} ${nowStr()}`, 'sys');
    herSay(S.lv >= 3 ? ['你终于来了。', '我等你等了好久。'] : ['嗨～我是知夏 😊', '头像是我自己画的，有点丑别笑我']);
  }
}
const renderQuick = () => {
  const qs = S.lv >= 3 ? ['你是谁？', '我不聊了', '我们见一面吧', '你在哪？'] : Object.keys(QA);
  const el = $('#chatQuick'); if (!el) return;
  el.innerHTML = qs.map(q => `<span>${q}</span>`).join('');
  $$('#chatQuick span').forEach(s => s.onclick = () => userSay(s.textContent.trim()));
};
function userSay(text) {
  if (!text.trim() || chatBusy) return;
  chatMsg(text.replace(/</g, '&lt;'), 'me');
  S.chat++; save(); act(); SFX.send();
  if (S.lv === 2 && S.chat >= 2) clue('chat');
  let r;
  if (text === '你是谁？') r = ['我是知夏呀。', '一年前，我也是在这里注册的。'];
  else if (text === '我不聊了') r = ['你说过的，不会走。', `${myName()}，你走不掉的。`];
  else if (text === '你在哪？') r = ['在你的城市。', '在你楼下。', '在你房间外面。'];
  else if (QA[text]) r = QA[text][S.lv >= 3 ? 1 : 0];
  else if (S.lv >= 3) r = FREE_L()[free3I++ % 8];
  else r = FREE_N[freeI++ % FREE_N.length];
  herSay(r);
}

/* ---------- 我的 ---------- */
function me() {
  const lv = S.lv;
  app.innerHTML = `<div class="wrap"><div class="me-grid">
    <div class="me-card">
      <div class="me-av" id="meAv">${S.name ? S.name[0] : '我'}</div>
      <h3 id="meName">${S.name || '未登录'}</h3>
      <p id="meSign">${S.name ? '还没有写签名' : '登录后完善资料，匹配度更高'}</p>
      <div class="me-stat"><div><b>${S.chat}</b><span>聊天数</span></div>
        <div><b>${S.acts > 0 ? Math.min(S.acts, 999) : 0}</b><span>操作</span></div>
        <div><b>${lv >= 3 ? '1 年' : '0'}</b><span>在线时长</span></div></div>
    </div>
    <div class="me-list">
      <div data-act="${S.name ? 'rename' : 'login'}">${S.name ? '编辑资料' : '登录 / 注册'}<em>›</em></div>
      <div data-act="vip">同频会员<em>${lv >= 3 ? '已失效' : '未开通'} ›</em></div>
      <div data-act="soon">实名认证<em>${lv >= 3 ? '已注销' : '已通过'} ›</em></div>
      <div data-act="soon">我的喜欢<em>›</em></div>
      <div data-act="share">邀请好友<em>›</em></div>
      <div data-act="soon">设置<em>›</em></div>
    </div>
  </div></div>`;
}

/* ---------- 登录 / 会员 / 邀请 / 打赏 ---------- */
function login() {
  const m = modal(`<span class="m-x">×</span><div class="m-h">手机号登录 / 注册</div><div class="m-b">
    <div class="f"><label>手机号</label><input placeholder="请输入手机号" maxlength="11"></div>
    <div class="f"><label>验证码</label><input id="lCode" placeholder="请输入验证码" maxlength="6"></div>
    <div class="f"><label>昵称</label><input id="lName" placeholder="给自己起个名字" maxlength="10" value="${S.name || ''}"></div>
    <div class="m-btns"><a class="btn line" id="lSend">获取验证码</a><a class="btn" id="lGo">登录</a></div></div>`);
  m.querySelector('#lSend').onclick = () => {
    toast(S.lv >= 2 ? '验证码已发送：0404（她已经替你填好了）' : '验证码已发送，请注意查收');
    if (S.lv >= 2) m.querySelector('#lCode').value = '0404';
    act();
  };
  m.querySelector('#lGo').onclick = () => {
    const n = m.querySelector('#lName').value.trim();
    if (n) { S.name = n.slice(0, 10); S.askedName = true; save(); }
    closeModal();
    toast(S.lv >= 2 ? '登录成功。欢迎回来。' : '登录成功');
    act(); route(); applyLv(false);
  };
}
function vip() {
  const late = S.lv >= 3;
  const m = modal(`<span class="m-x" style="${late ? 'color:#fff' : ''}">×</span>
    <div class="vip-box"><h3>${late ? '同频 · 永久会员' : '同频会员'}</h3>
      <div class="amt">${late ? '∞' : '1'}<small style="font-size:16px">元</small></div>
      <p>${late ? '已为你开通，有效期：永久<br>（你已经不需要再登录了）' : '首月1元 · 无限查看谁喜欢你'}</p>
      <div class="m-btns"><a class="btn" id="vipGo">${late ? '收下' : '立即开通'}</a></div>
      <p style="font-size:11px;margin-top:10px">${late ? '开通后不可注销' : '次月起 28 元/月，可随时取消'}</p></div>`, 'clear');
  m.querySelector('#vipGo').onclick = () => { closeModal(); toast(late ? '已开通。你不会离开了。' : '开通成功！'); act(); };
}
const SHARE_TEXTS = [
  '在吗在吗，帮我看看这个女生是不是骗子，聊了两句感觉怪怪的',
  '给你看个交友软件，里面有个妹子头像怪吓人的，你帮我鉴定一下',
  '我在这上面认识一个画画的女生，她说她住我附近，你帮我看看她主页',
  '这app推荐算法太邪门了，一直给我推同一个人，你试试',
  '你帮我点开看看，这个「知夏」的相册我第一次看不是这样的',
  ''
];
function share(e) {
  if (e && e.stopPropagation) e.stopPropagation();
  let cur = 0;
  const base = location.origin && location.origin !== 'null' ? location.origin + location.pathname : 'https://tongpin.app/';
  const m = modal(`<span class="m-x">×</span><div class="m-h" style="text-align:center">🔗 邀请好友</div><div class="m-b">
    <p style="font-size:12px;color:#666;line-height:1.7;margin-bottom:10px">
      把链接发给朋友，他打开和你看到的一模一样，只是她的主页上会多一行「好友 XX 也在看她」。</p>
    <div class="f" style="margin-bottom:8px"><label>留给朋友看到的昵称（留空则不带）</label>
      <input id="shName" value="${S.name || ''}" placeholder="比如：小王 / 你平时外号" maxlength="10"></div>
    <div style="font-size:12px;color:#666;margin-bottom:4px">挑一句不剧透的开场，直接发过去：</div>
    <div class="share-list">${SHARE_TEXTS.map((t, i) => `<div class="share-opt ${i ? '' : 'on'}" data-i="${i}">${t || '（不带话，只复制专属链接）'}</div>`).join('')}</div>
    <div class="share-preview" id="shPrev"></div>
    <div class="m-btns"><a class="btn" id="shCopy" style="background:#8f0d0d">复制，发给下一个倒霉蛋</a></div></div>`);
  const build = () => {
    const nm = m.querySelector('#shName').value.trim().slice(0, 10);
    const url = nm ? `${base}?from=${encodeURIComponent(nm)}` : base;
    const text = SHARE_TEXTS[cur] ? `${SHARE_TEXTS[cur]}\n${url}` : url;
    m.querySelector('#shPrev').textContent = text;
    return text;
  };
  build();
  m.querySelector('#shName').oninput = build;
  m.querySelectorAll('.share-opt').forEach(o => o.onclick = () => {
    m.querySelectorAll('.share-opt').forEach(x => x.classList.remove('on'));
    o.classList.add('on'); cur = +o.dataset.i; build();
  });
  m.querySelector('#shCopy').onclick = async () => {
    const txt = build();
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(txt);
      else {
        const ta = document.createElement('textarea'); ta.value = txt;
        ta.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(ta);
        ta.select(); document.execCommand('copy'); ta.remove();
      }
      toast('已复制！切回微信 / QQ 直接粘贴发给朋友吧 😈', 2800);
    } catch (err) { toast('复制失败，手动选中上面的文字'); }
    closeModal();
  };
}
function tip(e) {
  if (e && e.stopPropagation) e.stopPropagation();
  modal(`<span class="m-x">×</span><div class="m-h" style="text-align:center">🧋 请作者喝杯奶茶</div>
    <div class="m-b" style="text-align:center">
      <p style="font-size:13px;color:#666;line-height:1.7">吓得不敢关灯了？请作者喝杯奶茶压压惊，今晚她就不来找你（随缘，不扫也能走 🧋）</p>
      <div class="tip-grid">
        <div class="tip-box"><img src="img/pay_wx.webp" alt="微信打赏"><b>微信扫码 ¥5</b></div>
        <div class="tip-box"><img src="img/pay_ali.webp" alt="支付宝打赏"><b>支付宝扫码 ¥5</b></div>
      </div>
      <p style="font-size:12px;color:#aaa;margin-top:6px">手机端可长按或截屏扫码 · 感谢支持！</p></div>`);
}

/* ---------- 路由 ---------- */
function route() {
  const h = location.hash || '#/';
  window.scrollTo(0, 0);
  $$('.nav a').forEach(a => a.classList.remove('on'));
  if (S.lv >= 3 && !h.startsWith('#/chat') && !h.startsWith('#/end')) {
    toast('您要找的人已经不在那里了。已为您返回：知夏');
    location.replace('#/chat'); return;
  }
  if (h.startsWith('#/p/')) { profile(h.split('/')[2]); }
  else if (h.startsWith('#/chat')) {
    $('[data-nav=chat]') && $('[data-nav=chat]').classList.add('on'); chatPage(); openChatPage();
  }
  else if (h.startsWith('#/match')) { $('[data-nav=match]') && $('[data-nav=match]').classList.add('on'); match(); }
  else if (h.startsWith('#/me')) { $('[data-nav=me]') && $('[data-nav=me]').classList.add('on'); me(); }
  else { $('[data-nav=home]') && $('[data-nav=home]').classList.add('on'); home(); }
  applyLv();
  setUnread(unread);
  /* 聊天页去掉页脚/跑马灯，手机上整屏留给对话 */
  body.classList.toggle('in-chat', location.hash.startsWith('#/chat'));
  /* 聊天页里把静音键收起来（手机上它会压到输入区），其它页保持可见 */
  const st = $('#soundToggle');
  if (st) st.style.display = location.hash.startsWith('#/chat') ? 'none' : '';
}
window.addEventListener('hashchange', () => { act(); route(); });

/* ---------- 全局点击 ---------- */
document.addEventListener('click', e => {
  SFX.init();
  /* 首次交互后收起「轻触开启声音」提示 */
  hideSoundHint();
  const t = e.target.closest('[data-person],[data-go],[data-act]');
  if (!t) return;
  if (t.dataset.person) { location.hash = '#/p/' + t.dataset.person; return; }
  if (t.dataset.go) { location.hash = t.dataset.go; return; }
  const a = t.dataset.act;
  if (a === 'soon') { toast(S.lv >= 3 ? rnd(['这里什么都没有。', '别乱跑。', '她不让你去那里。']) : '该功能正在升级中，敬请期待～'); act(); }
  else if (a === 'chat') { openChatPage(); act(); }
  else if (a === 'login') { login(); act(); }
  else if (a === 'rename') { askName(true); act(); }
  else if (a === 'vip') { vip(); act(); }
  else if (a === 'share') { share(e); }
  else if (a === 'tip') { tip(e); }
  else if (a === 'like') { likePerson(); }
  else if (a === 'pass') {
    S.swipes++; save(); act();
    toast(S.lv >= 2 ? '你确定不看一眼她吗？' : '已跳过');
    setTimeout(() => match(), 260);
  }
  else if (a === 'gone') { toast('该账号已注销，无法发送消息'); SFX.ding(true); act(); }
  else if (a === 'call') { tryCall(); }
  else if (a === 'video') { tryVideo(); }
});

/* ---------- 阶段控制 ---------- */
function setLv(n) {
  if (n <= S.lv) return;
  S.lv = n; S.lvAt = Date.now(); S.actsAt = S.acts; save();
  applyLv(true);
}
function check() {
  if (S.ended) return;                 // 通关后不再重新爬阶段，停在「已注销」的常态
  const t = (Date.now() - S.start) / 1000;
  if (S.lv === 0 && (S.acts >= 2 || t > 16)) setLv(1);
  else if (S.lv === 1 && !S.forced && (S.acts >= 5 || sinceLv() > 30)) forceRecommend();
  else if (S.lv === 2 && (S.chat >= 4 || sinceLv() > 70 || S.acts - S.actsAt >= 12)) setLv(3);
}
function forceRecommend() {
  S.forced = true; save();
  const m = modal(`<span class="m-x">×</span><img src="${P('her_1')}" style="width:100%;height:220px;object-fit:cover">
    <div class="m-b"><p style="font-size:13px;color:#999">同频智能匹配 · 根据你的浏览记录</p>
    <h3 style="margin:6px 0">为你找到 1 位高度匹配的人</h3>
    <p>知夏 · 24 · 插画师 · <b style="color:#ff4d6d">匹配度 98%</b></p>
    <p style="font-size:12.5px;color:#999;margin-top:6px">她已经等了你 1 年。</p>
    <div class="m-btns"><a class="btn" data-go="#/p/zhixia" onclick="document.getElementById('modalMask').classList.remove('open')">认识一下</a></div></div>`);
  const x = m.querySelector('.m-x'); let n = 0;
  /* 桌面端：关闭按钮会躲鼠标（点不到只能点「认识一下」）
     触屏没有 hover，硬套会把这个弹窗变成死局，所以只在有鼠标时逃 */
  if (window.matchMedia && window.matchMedia('(hover:hover)').matches) {
    x.onmouseenter = () => {
      if (n++ < 4) { x.style.right = (20 + Math.random() * 320) + 'px'; x.style.top = (8 + Math.random() * 220) + 'px'; }
    };
  }
  SFX.ding(S.lv >= 2);
}

let applied = -1;
function applyLv(changed) {
  const c1 = S.lv >= 2 && Array.isArray(S.clues) && S.clues.length >= 1;
  body.className = 'lv' + S.lv + (c1 ? ' clue1' : '');
  document.documentElement.dataset.lv = S.lv;
  document.documentElement.dataset.clue = c1 ? '1' : '0';
  const lv = S.lv;

  const db = $('#debunk'); if (db) db.classList.toggle('hide', lv >= 1 || S.ended);
  const msgs = [
    '用户 135****8812 刚刚向 知夏 送出喜欢',
    '用户 188****0404 与 知夏 匹配成功',
    '用户 139****2271 正在与 知夏 聊天',
    '用户 177****3390 刚刚查看了 知夏 的资料'
  ];
  if (lv >= 2) msgs.push('用户 138****0404 已注销 · 最后在线 1 年前', '用户 138****0404 已注销 · 最后在线 1 年前');
  if (lv >= 3) msgs.splice(0, 9,
    `用户 ${myName()} 正在与 知夏 聊天`,
    '用户 林知夏 已注销 · 最后在线 1 年前',
    `用户 ${myName()} 已连续在线 18,446 天`,
    `用户 ${myName()} 即将注销`
  );
  if (S.ended) msgs.unshift(`用户 ${myName()} 已注销 · 最后在线：刚刚`);
  const tk = $('#tickerTrack'); if (tk) tk.innerHTML = msgs.map(m => `<span>${m}</span>`).join('');
  const tick = $('#ticker'); if (tick) tick.classList.toggle('show', lv >= 1 || S.ended);

  const ln = $('#logoName'), ls = $('#logoSub');
  if (ln) ln.textContent = (lv >= 3 || c1) ? '同频' : '同频';
  if (ln) ln.textContent = (lv >= 3 || c1) ? '同频' : '同频';
  if (ls) ls.textContent = (lv >= 3 || c1) ? '认真谈恋爱 · 永久在线' : '认真谈恋爱的地方';
  if (ln) ln.style.letterSpacing = (lv >= 3 || c1) ? '6px' : '2px';
  const icp = $('#icp'); if (icp) icp.textContent = (lv >= 3 || c1) ? '冥ICP备00000404号-1' : '京ICP备19044004号-1';
  const ga = $('#gongan'); if (ga) ga.textContent = lv >= 3 ? '阴公网安备 44444444444444号' : '京公网安备 11010502030404号';
  const qh = $('#qhLink');
  if (qh) { qh.textContent = lv >= 3 ? '青槐新村404（监控异常）' : '青槐新村社区便民网'; }
  const hu = $('#headUser');
  if (hu) hu.innerHTML = `<span class="hu-name">${lv >= 3 ? myName() + ' · 已注销' : (S.name || '未登录')}</span>`;
  const on = $('#onlineNum'); if (on) on.textContent = lv >= 3 ? '1' : '28,419';
  document.title = lv >= 3 ? '同频 · 她还在打字' : c1 ? '知夏 · 同频' : S.ended ? '同频 · 认真谈恋爱的地方' : '同频 · 认真谈恋爱的地方';

  const fab = $('#fabDot'); if (fab) fab.style.display = unread > 0 ? 'block' : 'none';

  if (!changed || applied === lv) { applied = lv; return; }
  applied = lv;

  if (lv === 1 && !S.tip) {
    S.tip = true; save();
    setTimeout(() => {
      if (S.lv !== 1) return;
      const d = document.createElement('div'); d.className = 'float-tip';
      d.innerHTML = `<span class="x">×</span><img src="${P('her_1')}">
        <div>💗 有人喜欢了你：<b>知夏 · 24 · 插画师</b><br>
        <small style="color:#ff4d6d">匹配度 98% · 她等了你一年 · 点击查看 &gt;</small></div>`;
      d.onclick = ev => { d.remove(); if (!ev.target.classList.contains('x')) location.hash = '#/p/zhixia'; };
      document.body.appendChild(d); SFX.ding();
    }, 2800);
  }
  if (lv === 2) {
    setTimeout(() => {
      if (S.lv === 2 && (!S.clues || S.clues.length === 0)) {
        const l = $('#logoSub');
        if (l) { l.textContent = '永久在线'; setTimeout(() => { if (S.lv === 2 && (!S.clues || S.clues.length === 0)) l.textContent = '认真谈恋爱的地方'; }, 700); }
      }
    }, 6800);
    setTimeout(() => { if (S.lv === 2 && !chatOpened) { location.hash = '#/chat'; } }, 17000);
  }
  if (lv === 3) enterLv3();
  if ((lv === 1 || lv === 2) && (location.hash === '' || location.hash === '#/')) home();
}

/* ---------- 第3阶段：全面异化 ---------- */
let idleT = null, callDone = false;
function enterLv3() {
  body.classList.add('flicker'); setTimeout(() => body.classList.remove('flicker'), 600);
  SFX.staticBurst(.5, .25); SFX.droneOn(1); SFX.musicBox(true, .07);
  try { history.pushState(null, '', location.href); history.pushState(null, '', location.href); } catch (e) { }
  if (!location.hash.startsWith('#/chat')) location.hash = '#/chat'; else chatPage();
  setTimeout(() => {
    openChatPage();
    if (!chatBusy) herSay([`${myName()}，你还在看吗？`, '门已经为你打开了。']);
    renderQuick();
  }, 3000);
  setTimeout(() => {
    if (S.lv === 3 && !chatBusy) {
      openChatPage();
      herSay(['我想听你的声音。<br><a class="btn" data-act="call" style="display:block;text-align:center;margin-top:8px;background:#8f0d0d;padding:9px;border-radius:8px">▶ 接通知夏的语音通话</a>']);
    }
  }, 13000);
}
window.addEventListener('popstate', () => {
  if (S.lv >= 3) { try { history.pushState(null, '', location.href); } catch (e) { } toast('您要去哪里？她在等你。'); SFX.ding(true); }
});
let resetting = false;
window.addEventListener('beforeunload', e => {
  if (S.lv === 3 && !callDone && !resetting) { e.preventDefault(); e.returnValue = ''; }
});
document.addEventListener('mousemove', () => {
  const l = $('#lurker'); if (!l) return;
  l.classList.remove('on'); clearTimeout(idleT);
  if (S.lv === 3) idleT = setTimeout(() => { l.classList.add('on'); SFX.whisper(1.5, .12); }, 7000);
});
const blurTitles = ['(1) 知夏给你发了新消息', '别走', '你还在吗？', '我在你后面', '回来'];
let titleSaved = '';
document.addEventListener('visibilitychange', () => {
  if (S.lv < 2) return;
  if (document.hidden) {
    titleSaved = document.title;
    document.title = S.lv >= 3 ? rnd(blurTitles.slice(1)) : blurTitles[0];
  } else {
    document.title = titleSaved || document.title;
    if (S.lv >= 3) { toast('你回来了。'); SFX.ding(true); }
  }
});

/* ---------- 系统弹窗 ---------- */
async function sysDialog() {
  if ($('#modalMask').classList.contains('open') || S.dialogs >= 4) return;
  S.dialogs++; save();
  let bat = null;
  try { if (navigator.getBattery) bat = await navigator.getBattery(); } catch (e) { }
  const list = [
    ['检测到您正在与 <b>1</b> 位已注销用户聊天，是否继续？', ['继续', '继续']],
    ['您的屏幕太亮了。<br>她看得见你。是否调暗？', ['调暗', '不']],
    ['请不要关闭页面。<br>上一个关闭页面的用户，她的最后一条消息还没有发出去。', ['我知道了']],
    [bat ? `您的设备电量剩余 <b>${Math.round(bat.level * 100)}%</b>。<br>${bat.charging ? '充电线请不要拔。灯灭了，她就来了。' : '撑不到天亮了。'}`
      : `现在是 <b>${nowStr()}</b>。<br>您房间的灯，还亮着吗？`, ['……']]
  ];
  const [msg, btns] = list[(S.dialogs - 1) % list.length];
  const m = modal(`<div class="m-h">同频提示</div><div class="m-b">
    <p style="font-size:16px;line-height:1.9">${msg}</p>
    <div class="m-btns">${btns.map(b => `<a class="btn">${b}</a>`).join('')}</div></div>`);
  SFX.ding(true);
  m.querySelectorAll('.btn').forEach(b => b.onclick = () => {
    if (b.textContent === '调暗') {
      document.documentElement.style.filter = 'saturate(.42) brightness(.7) contrast(1.1) sepia(.16)';
    }
    closeModal(); act();
  });
}

/* ---------- 文字腐化 ---------- */
const WORDS = ['她在看你', '别回头', '你也在', '404', '知夏在线', '门没锁', '在你后面', '不要关灯'];
function corrupt() {
  const els = $$('#app h5, #app .meta, #app p, #app li, #app .mm, #app .dt')
    .filter(e => {
      const r = e.getBoundingClientRect();
      return r.top > 0 && r.bottom < innerHeight && e.textContent.length < 120;
    });
  if (!els.length) return;
  const el = rnd(els), old = el.innerHTML;
  el.textContent = rnd(WORDS).repeat(1 + Math.floor(Math.random() * 3));
  el.classList.add('blood');
  setTimeout(() => {
    if (document.contains(el)) { el.innerHTML = old; el.classList.remove('blood'); }
  }, 460 + Math.random() * 480);
}

/* ---------- 心跳循环 ---------- */
setInterval(() => {
  check();
  const lv = S.lv;
  if (lv === 1 && Math.random() < .045) {
    const im = $('#grid .mcard:not(.special) .pic img');
    if (im && !im.dataset.flashing) {
      im.dataset.flashing = '1';
      const old = im.src; im.src = P('p_ghost');
      setTimeout(() => { if (document.contains(im)) { im.src = old; delete im.dataset.flashing; } }, 170);
    }
  }
  if (lv === 2) {
    const hasClue = Array.isArray(S.clues) && S.clues.length >= 1;
    if (hasClue && Math.random() < .02) { body.classList.add('flicker'); setTimeout(() => body.classList.remove('flicker'), 400); }
    if (hasClue && Math.random() < .015) corrupt();
  }
  if (lv === 3) {
    if (Math.random() < .16) corrupt();
    if (Math.random() < .05) { body.classList.add('flicker'); SFX.staticBurst(.15, .12); setTimeout(() => body.classList.remove('flicker'), 500); }
    if (Math.random() < .04) SFX.typing(3);
    if (sinceLv() > 10 && Math.random() < .07) sysDialog();
    if (sinceLv() > 22 && !S.white && S.dialogs >= 1 && Math.random() < .07 && !$('#modalMask').classList.contains('open')) {
      S.white = true; save(); packWhite();
    }
    if (Math.random() < .04) window.scrollBy({ top: 120, behavior: 'smooth' });
    const st = $('#chStatus');
    if (st && Math.random() < .08) st.textContent = rnd(['最后在线 1 年前 · 正在输入…', '最后在线 1 年前 · 在线', '正在看着你']);
    if (sinceLv() > 60 && !callDone) autoCall();
  }
}, 1000);

function packWhite() {
  modal(`<span class="m-x" style="color:#fff">×</span><div class="vip-box" style="background:linear-gradient(160deg,#1c1c22,#0d0d10)">
    <h3 style="color:#c9c9d2">恭喜您获得 同频白包</h3>
    <div class="amt" style="color:#e8e8f0">444<small style="font-size:16px">元</small></div>
    <p style="color:#8a8a96">已存入您的账户，专用于支付您的后事</p>
    <a class="btn" id="packGo" style="display:block;background:#8f0d0d;color:#fff;padding:11px;border-radius:10px;font-weight:600">收下</a></div>`, 'clear');
  $('#modal').style.background = 'transparent';
  $('#packGo').onclick = () => { closeModal(); $('#modal').style.background = ''; toast('已收下。'); act(); };
}

/* ---------- 语音通话 ---------- */
function tryCall() {
  S.callTries++; save(); act();
  if (S.lv < 3) {
    if (S.callTries === 1) {
      toast('对方暂时无法接听，请稍后再试');
      SFX.ding(true);
    } else {
      toast('对方已关机。最后在线：1 年前');
      herSay(['我接不到电话。', '你直接过来吧。']);
    }
    if (S.lv === 2) clue('call');
    return;
  }
  startCall();
}
function tryVideo() {
  if (S.lv < 3) { toast('该用户未开放视频通话权限'); act(); return; }
  S.callTries++; save();
  modal(`<span class="m-x">×</span><div class="m-h">视频通话请求</div><div class="m-b">
    <p style="font-size:15px;line-height:1.9">对方已开启摄像头，等待你接通。</p>
    <p style="font-size:12.5px;color:#999;margin-top:8px">（她的机身摄像头朝向，和你的朝向一致。）</p>
    <div class="m-btns"><a class="btn" data-act="call" onclick="document.getElementById('modalMask').classList.remove('open')">接通语音</a></div></div>`);
}

let callTimer = null;
function startCall() {
  SFX.init();
  const layer = $('#callLayer');
  layer.classList.add('open');
  layer.innerHTML = `<div class="call-frame"></div>
    <div class="call-av" id="callAv"><img src="${P(S.lv >= 3 ? 'her_call' : 'her_1')}"></div>
    <div class="call-name">知夏</div>
    <div class="call-status" id="callStatus">正在接通…</div>
    <div class="call-sub" id="callSub"></div>
    <div class="call-hang" id="callHang">
      <svg viewBox="0 0 24 24"><path d="M6.6 10.8a15 15 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.24 11 11 0 0 0 3.4.54 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1 11 11 0 0 0 .54 3.4 1 1 0 0 1-.24 1z"/></svg>
    </div>`;
  const sub = t => { const e = $('#callSub'); if (e) e.textContent = t; };
  const status = t => { const e = $('#callStatus'); if (e) e.textContent = t; };

  document.title = '通话中 · 知夏';
  SFX.droneOn(1.4);

  let sec = 0;
  clearInterval(callTimer);
  const startCounting = () => {
    callTimer = setInterval(() => {
      sec++;
      status(`通话中 ${pad(Math.floor(sec / 60))}:${pad(sec % 60)}`);
    }, 1000);
  };

  (async () => {
    await wait(2200);
    $('#callAv') && $('#callAv').classList.add('imgs');
    SFX.staticOn(.04);
    status('通话中 00:00');
    startCounting();
    SFX.staticBurst(.3, .18);

    await wait(2600);
    sub('（很长时间没有人说话。）');

    await wait(2800);
    SFX.whisper(2.2, .3);
    sub('“……你能听见我吗？”');
    SFX.speak('你能听见我吗', { rate: .48, pitch: .1, volume: .55 });

    await wait(3400);
    sub('（呼吸声。很近，像是在你耳朵旁边。）');
    SFX.heartbeat(74);

    await wait(3000);
    sub('“你的房间，比我想的要小一点。”');
    SFX.speak('你的房间比我想的要小一点', { rate: .46, pitch: .1, volume: .6 });

    await wait(3800);
    SFX.staticBurst(.5, .3);
    sub('“别动。”');

    await wait(2600);
    SFX.heartbeat(112);
    sub('“我就在你后面。”');

    await wait(3200);
    $('#callAv') && ($('#callAv').innerHTML = `<img src="${P('her_face')}">`);
    SFX.staticBurst(.7, .4);
    sub('');
    SFX.whispers(true, 2400);

    await wait(3800);

    /* 死寂 */
    SFX.heartStop(); SFX.whispers(false); SFX.staticOff(); SFX.droneOff(true);
    document.title = '';
    status('');
    const av = $('#callAv');
    if (av) av.style.opacity = 0;
    sub('');
    await wait(2400);

    /* 跳吓 */
    SFX.scream();
    layer.classList.add('shake');
    if (av) { av.style.opacity = 1; av.innerHTML = `<img src="${P('her_face')}">`; }
    const fl = $('#flash');
    fl.style.background = '#fff'; fl.style.opacity = 1;
    setTimeout(() => { fl.style.background = '#a00'; fl.style.opacity = .5; }, 70);
    setTimeout(() => { fl.style.opacity = 0; }, 420);
    sub(`“${myName()}，你终于接电话了。”`);

    await wait(2000);
    layer.classList.remove('shake');
    clearInterval(callTimer);
    SFX.stopAll();
    layer.classList.remove('open');
    callDone = true;
    ending();
  })();

  $('#callHang').onclick = () => {
    if (sec < 22) {
      toast('挂断失败：她没有同意。');
      SFX.ding(true);
    }
  };
}

async function autoCall() {
  callDone = true;
  const m = modal(`<div class="m-h">语音通话</div><div class="m-b">
    <p style="font-size:16px">知夏 正在呼叫你。</p>
    <p style="font-size:40px;text-align:center;color:#8f0d0d" id="cd">5</p>
    <p style="font-size:12.5px;color:#999;text-align:center">（${5} 秒后自动接通）</p></div>`);
  for (let i = 5; i > 0; i--) {
    const c = m.querySelector('#cd'); if (c) c.textContent = i;
    SFX.heart();
    await wait(1000);
  }
  closeModal();
  callDone = false;
  startCall();
}

/* ---------- 噪点 ---------- */
const nc = $('#noise'), nx = nc.getContext('2d');
function noiseLoop() {
  const show = S.lv >= 3 || document.documentElement.dataset.clue === '1' || $('#callLayer').classList.contains('open');
  nc.style.opacity = show ? (S.lv >= 3 ? '.16' : '.08') : '0';
  if (show) {
    nc.width = 220; nc.height = 124;
    const id = nx.createImageData(220, 124);
    for (let i = 0; i < id.data.length; i += 4) {
      const v = Math.random() * 255;
      id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255;
    }
    nx.putImageData(id, 0, 0);
  }
  setTimeout(() => requestAnimationFrame(noiseLoop), 62);
}
noiseLoop();

/* ---------- 结局 ---------- */
async function ending() {
  S.lv = 5; save();
  closeModal();                       // 清掉残留弹窗，否则会挡住结局页的点击
  clearInterval(callTimer);
  body.className = 'lv5';
  $$('.topbar,.header,.footer,.chat-fab').forEach(e => e.style.display = 'none');
  document.title = '同频 · 永久在线';
  const d = new Date(), date = `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
  window.scrollTo(0, 0);

  app.innerHTML = `<div class="end">
    <h1>永 久 在 线</h1>
    <div class="sub">认真谈恋爱 · 永不注销</div>

    <div class="end-card">
      <h2>用户资料变更确认</h2>
      <p>账号 ID：<u>TP-20191125-0404</u></p>
      <p>原用户：<u>${myName()}</u></p>
      <p>现用户：<u>知 夏</u></p>
      <p>变更时间：<u>${date} ${nowStr()}</u></p>
      <p>最后在线：<u id="lastSeen">刚刚</u></p>
      <p>特别说明：<u>该账号已注销，但仍在持续发送消息；请勿尝试恢复或找回；下一位用户到来之前，请保持在线。</u></p>
      ${S.from ? `<p>转交记录：由上一任用户 <u>${S.from}</u> 邀请注册，<u>${S.from}</u> 已成功注销。</p>` : ''}
      <div class="seal" id="seal"><span>★</span>同频<b>永久在线</b>核验专用章</div>
    </div>

    <div class="end-photo">
      <figure><img src="${P('her_1')}"><figcaption>知夏<br>1995 — 2025</figcaption></figure>
      <figure><img src="${P('her_face_soft')}"><figcaption>知夏<br>（另一张照片）</figcaption></figure>
      <figure><div class="blank">照片待上传</div><figcaption>${myName()}<br>？ — ${d.getFullYear()}</figcaption></figure>
    </div>

    <div class="typer" id="typer"></div>
    <div class="end-tip" id="endTip">
      <a href="javascript:;" id="endShare">🔗 邀请下一位用户</a>
      <a href="javascript:;" id="endTip">🧋 请作者喝杯奶茶</a>
      <a href="javascript:;" id="endReset">↺ 清除记录，重新开始</a>
    </div>
    <div class="end-foot" id="endFoot" style="opacity:0">（点击任意处，离开）</div>
  </div>`;

  $('#endShare').onclick = share;
  $('#endTip').onclick = tip;
  $('#endReset').onclick = () => {
    resetting = true;
    localStorage.removeItem(KEY);
    location.hash = '#/'; location.reload();
  };

  SFX.droneOn(.8);
  await wait(2400);
  $('#seal').classList.add('on');
  SFX.ding(true);

  await wait(1600);
  const txt = `欢迎回来，${myName()}。`;
  const ty = $('#typer');
  SFX.speak(`欢迎回来，${S.name || ''}`, { rate: .5, pitch: .1, volume: 1 });
  for (const ch of txt) { ty.textContent += ch; await wait(255); }

  await wait(2000);
  $('#lastSeen').textContent = '1 年前';
  $('#endTip').style.opacity = 1;

  await wait(1400);
  $('#endFoot').style.opacity = 1;
  $('#endFoot').style.transition = 'opacity 2s';

  let tries = 0;
  const leave = async e => {
    if ($('#modalMask').classList.contains('open') || (e && e.target.closest('#endTip,#modal'))) return;
    tries++;
    if (tries === 1) { $('#endFoot').textContent = '（页面关不掉。）'; SFX.ding(true); return; }
    if (tries === 2) { $('#endFoot').textContent = '（再试一次？）'; return; }
    document.removeEventListener('click', leave);
    SFX.stopAll();
    const fl = $('#flash');
    fl.style.background = '#000'; fl.style.transition = 'opacity 2s'; fl.style.opacity = 1;
    await wait(2400);
    S.lv = 0; S.ended = true; S.lvAt = Date.now(); S.start = Date.now();
    S.acts = 0; S.chat = 0; S.dialogs = 0; S.clues = []; S.swipes = 0;
    S.agentNudged = false; S.tip = false; S.forced = false;
    lv3Pending = false; callDone = false;
    save();
    $$('.topbar,.header,.footer,.chat-fab').forEach(e => e.style.display = '');
    document.documentElement.style.filter = '';
    applied = -1; chatOpened = false; chatMsgs.length = 0;
    setUnread(0);
    location.hash = '#/'; route();
    fl.style.opacity = 0;
    setTimeout(() => fl.style.transition = '', 2100);
    setTimeout(() => {
      toast('为你推荐：知夏 · 匹配度 98% · 她还在等你', 3600);
      if (!$('.tip-float')) {
        const tf = document.createElement('div');
        tf.className = 'tip-float';
        tf.style.cssText = 'position:fixed;left:20px;bottom:26px;background:#fff;border-radius:14px;padding:12px 14px;box-shadow:0 10px 34px rgba(0,0,0,.18);z-index:85;font-size:12.5px;line-height:1.8;cursor:pointer';
        tf.innerHTML = `<span style="font-size:20px">😈</span>
          <b style="font-size:13px">吓到了？找个人替你聊</b><br>
          <small style="color:#888"><a class="tf-sh" style="color:#c0392b;font-weight:700">甩给朋友</a> ·
          <a class="tf-tp" style="color:#12b886">请作者喝杯奶茶</a> ·
          <a href="https://qinghuai-community.pages.dev" target="_blank" rel="noopener" style="color:#8f0d0d;font-weight:700">同系列：青槐新村</a></small>`;
        tf.onclick = ev => {
          if (ev.target.closest('a[href]')) return;
          if (ev.target.classList.contains('tf-tp')) tip(ev);
          else share(ev);
        };
        document.body.appendChild(tf);
      }
    }, 2600);
  };
  setTimeout(() => document.addEventListener('click', leave), 120);
}

/* ---------- 声音提示层 / 静音开关（移动端必须有，否则 iOS 全程静音） ---------- */
function soundHint() {
  if (document.getElementById('soundHint')) return;
  const d = document.createElement('div');
  d.id = 'soundHint';
  d.className = 'sound-hint';
  d.innerHTML = `<span class="sh-ico">🔊</span><span class="sh-txt">轻触屏幕，开启声音</span>`;
  d.onclick = ev => { ev.stopPropagation(); SFX.init(); hideSoundHint(); };
  document.body.appendChild(d);
  /* 8 秒后自动淡出，不挡着玩 */
  d._t = setTimeout(hideSoundHint, 8000);
}
function hideSoundHint() {
  const d = document.getElementById('soundHint');
  if (!d) return;
  clearTimeout(d._t);
  d.classList.add('off');
  setTimeout(() => d.remove(), 500);
}

function soundToggle() {
  const b = document.createElement('button');
  b.id = 'soundToggle';
  b.className = 'sound-toggle';
  b.title = '声音开关';
  b.textContent = '🔊';
  b.onclick = ev => {
    ev.stopPropagation();
    const m = !SFX.isMuted();
    SFX.setMuted(m);
    b.textContent = m ? '🔇' : '🔊';
    toast(m ? '已静音' : '声音已开启', 1600);
  };
  document.body.appendChild(b);
}

/* ---------- 启动 ---------- */
route();
applyLv(false);
soundToggle();
/* 手机上第一次加载先给个「轻触开声」的入口；桌面端浏览器通常不需要，但挂着也无害 */
if (!S.ended) soundHint();
SFX.armUnlock();
if (S.lv === 3) {
  try { history.pushState(null, '', location.href); } catch (e) { }
  setTimeout(() => toast(`欢迎回来，${myName()}。她一直在等你。`, 3200), 800);
  document.addEventListener('click', function f() {
    SFX.droneOn(1); SFX.musicBox(true, .07);
    document.removeEventListener('click', f);
  });
}
if (S.ended) setTimeout(() => toast(`欢迎回来，${myName()}。`, 2600), 800);
})();
