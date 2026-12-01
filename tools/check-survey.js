#!/usr/bin/env node
/* 온라인 이행점검 논리 검사 — node tools/check-survey.js
 *   ① 권한 × 상태 전수: 허용·거절이 정의서와 같고, 거절되면 저장값이 한 글자도 바뀌지 않는다
 *   ② 무작위 조작: 진행·집계·확인의 불변식(열 가지 문항 유형을 넣은 점검표)
 *   --mutate 로 결함을 일부러 넣어 검사가 잡는지 확인한다(절대 실패하지 않는 검사를 막는다) */
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = path.dirname(__dirname), src = f => fs.readFileSync(path.join(ROOT, 'js', f + '.js'), 'utf8');
function run(code, N) {
    const st = {}, S = { getItem: k => k in st ? st[k] : null, setItem: (k, v) => { st[k] = String(v); }, removeItem: k => { delete st[k]; } };
    const el = () => ({ style: {}, dataset: {}, children: [], classList: { add() {}, remove() {}, toggle() {}, contains() {} }, appendChild() {}, setAttribute() {}, getAttribute() { return null; }, addEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; } });
    let role = 'staff';
    const c = { console, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, sessionStorage: S, localStorage: { getItem: k => k === 'dy-role-sim-v1' ? role : null, setItem() {}, removeItem() {} }, location: { search: '', pathname: '/x.html', href: '' }, URLSearchParams, document: Object.assign(el(), { body: el(), head: el(), documentElement: el(), readyState: 'loading', getElementById: () => null, createElement: el }), matchMedia: () => ({ matches: false, addEventListener() {} }), addEventListener() {}, navigator: {}, history: {} };
    c.window = c; vm.createContext(c);
    ['layout', 'common', 'adm-perm', 'dept-check', 'contract-ledger', 'survey-templates'].forEach(f => vm.runInContext(src(f), c));
    vm.runInContext(code, c); c.DYV2.toast = () => {};
    const D = () => c.DYSV, R = c.DYROLE, T = c.DYV2.today(), fut = D().addDays(T, 40), bad = []; let n = 0;
    const A = (m, v) => { n++; if (!v) bad.push(m); };
    const snap = () => { D().flush(); return st['dy-survey-v2']; };
    const restore = s => { st['dy-survey-v2'] = s; vm.runInContext(code, c); D().forms(); };
    D().forms(); const base = snap(), id = 'SV-2026-H2-IND';
    const roles = ['mayor', 'safety', 'fac', 'town', 'staff', 'jjtlead', 'watlead', 'watteam', 'wat', 'envst'], depts = ['water', 'env', 'safety', 'construct', 'facility', 'culture', 'town_damyang'];
    const ops = p => ({ setAnswer: d => d.setAnswer(id, p, 'IND1', 'D', 'IND1-01-01', { v: 'NA', reason: 'r' }), addUnit: d => d.addUnit(id, p, 'IND2', { info: { name: 'n' } }), submit: d => d.submit(id, p, T), beginEdit: d => d.beginEdit(id, p), unsubmit: d => d.unsubmit(id, p), approve: d => d.approve(id, p), giveBack: d => d.giveBack(id, p, 'w'), unconfirm: d => d.unconfirm(id, p, 'w'), remind: d => d.remind(id, p), updateDist: d => d.updateDist(id, { due: fut, targets: c.DEPTCHK.depts().map(x => x.id), note: '' }), setOwner: d => d.setOwner(id, 'IND0', 'IND0-01-01', { v: 'NA', reason: 'x' }), closeForm: d => d.closeForm(id, { no: 'n' }), addOwn: d => d.addOwnPart(id, p, 'IND3'), create: d => d.create({ period: '2028-H1', title: 't' }), setItem: d => d.setItem(id, 'IND1-01-01', { text: 'x' }), addItem: d => d.addItem(id, 'IND1-S01', null, 'text'), sent: d => d.sent(id, {}) });
    for (const r of roles) for (const dep of depts) for (const lock of [0, 1]) for (const k in ops(dep)) {
        restore(base); role = 'staff'; if (lock) { const f = D().form(id); f.closed = { status: '기안함 전송', docNo: 'L' }; D().flush(); } role = r;
        const d = D(), b = snap(), p = R.current(), pr = d.progressOf(d.form(id), dep), res = ops(dep)[k](d), mine = p.deptId === dep && p.tier === 'staff', rev = r === 'staff' || r === 'jjtlead';
        if (!res.ok) A('거절인데 저장이 바뀜 ' + [k, r, dep, lock], snap() === b);
        const exp = { setAnswer: !lock && mine && /미제출|반려/.test(pr), addUnit: !lock && mine && /미제출|반려/.test(pr), beginEdit: !lock && mine && pr === '확인 대기', unsubmit: !lock && mine && pr === '확인 대기', approve: !lock && rev && pr === '확인 대기', giveBack: !lock && rev && pr === '확인 대기', unconfirm: !lock && rev && pr === '확인 완료',
            remind: !lock && /미제출|반려/.test(pr) && p.tier !== 'head' && (p.deptId === 'safety' || p.deptId === dep) && !mine, updateDist: r === 'staff' && !lock, setOwner: r === 'staff' && !lock, addOwn: !lock && mine && /town_damyang|safety/.test(dep) && /미제출|반려/.test(pr), closeForm: false, create: r === 'staff' }[k] || false;
        A('판정이 다름 ' + [k, r, dep, pr, 'lock' + lock, res.why || ''], res.ok === exp);
    }
    /* 지우기 되돌리기 — 바로 앞 삭제 한 번만, 다른 고침·배포 뒤에는 안 된다 */
    restore(base); role = 'staff'; { const d = D(), g = d.create({ period: '2027-H1', start: 'template', title: 'u' }).id, x = d.addItem(g, 'IND1-S01', null, 'single').id; d.setItem(g, x, { text: 'u' });
        const at = () => JSON.stringify(d.form(g).parts), b = at(); d.delItem(g, x); A('되돌리기', d.undo(g).ok && at() === b); A('두 번은 없음', !d.undo(g).ok);
        d.delItem(g, x); role = 'wat'; A('남은 못 되돌림', !d.undo(g).ok); role = 'staff'; d.setItem(g, 'IND1-01-01', { text: 'z' }); const c = at(); A('고친 뒤엔 없음', !d.undo(g).ok && at() === c);
        const y = d.addItem(g, 'IND1-S01', null, 'text').id; d.setItem(g, y, { text: 'y' }); d.delItem(g, y); d.setPending(g, { due: fut, targets: ['water'], note: '' }); d.sent(g, { status: '결재완료' }); const e = at(); A('배포 뒤엔 없음', !d.undo(g).ok && at() === e); }
    /* ── 점검표 지정 ── */
    restore(base); { role = 'staff'; let d = D(); const all = c.DEPTCHK.depts().map(x => x.id), g = d.create({ period: '2027-H1', start: 'template', title: 'a' }).id, f = () => D().form(g);
        const mk = o => { const a = {}; all.forEach(x => { a[x] = o[x] || []; }); return a; }, skip = {}; all.forEach(x => { skip[x] = '해당 없음'; });
        const A1 = mk({ water: ['IND1', 'IND2', 'IND3'], env: ['IND1'], safety: ['IND1', 'IND2'] }), P = (a, s) => d.setPending(g, { due: fut, note: '', assign: a, skip: s || skip });
        A('지정 없는 서식 막음', !P(mk({ env: ['IND1', 'IND2'] })).ok); A('사유 없는 제외 막음', !P(A1, {}).ok); A('없는 부서 막음', !P(Object.assign({ zzz: ['IND1'] }, A1)).ok);
        A('전 부서 서식은 빠지지 않는다', P(mk({ water: ['IND2', 'IND3'], env: ['IND1'], safety: ['IND1', 'IND2'] })).ok && f().pending.assign.water.includes('IND1')); d.dropPending(g); A('지정', P(A1).ok);
        A('대상 = 지정된 부서', f().pending.targets.join() === all.filter(x => A1[x].length).join()); d.sent(g, { status: '결재완료' });
        const one = dep => d.partsFor(f(), dep, true).map(p => p.code).join(), all1 = dep => d.liveParts(f(), 'dept')[0].sections.forEach(s => s.items.forEach(i => d.setAnswer(g, dep, 'IND1', 'D', i.id, { v: 'Y' })));
        A('env 는 붙임1 만', one('env') === 'IND1'); role = 'envst'; A('지정 안 된 서식 답 거절', !d.setAnswer(g, 'env', 'IND2', 'U1', 'IND2-01-01', { v: 'Y' }).ok && !d.addUnit(g, 'env', 'IND3', { info: { name: 'x' } }).ok && !d.setNone(g, 'env', 'IND3', 'x').ok);
        all1('env'); d.resp(g, 'env').parts.IND2 = { units: [{ uid: 'U1', info: {}, answers: {} }] }; A('단위가 있어도 지정 안 된 서식은 거절', !d.setAnswer(g, 'env', 'IND2', 'U1', 'IND2-01-01', { v: 'Y' }).ok); delete d.resp(g, 'env').parts.IND2; A('분모는 지정된 것만', d.counts(f(), 'env').total === 4 && d.counts(f(), 'env').un === 0); A('붙임1만으로 제출', d.submit(g, 'env', T).ok); A('제출 뒤 스스로 더하기 거절', !d.addOwnPart(g, 'env', 'IND3').ok);
        const pend = () => ({ due: f().dist.due, note: '', assign: JSON.parse(JSON.stringify(f().dist.assign)), skip }), up = fn => { const o = pend(); fn(o.assign); return d.updateDist(g, o).ok; };
        role = 'staff'; A('제출한 부서에 더하기 거절', !up(a => a.env.push('IND3'))); A('제출한 부서 빼기 거절', !up(a => { a.env = []; }));
        d.giveBack(g, 'env', 'w'); A('반려 뒤 더하기', up(a => a.env.push('IND3'))); A('반려된 제출본은 그대로 완결', d.counts(f(), 'env').un === 0 && d.counts(f(), 'env').total === 4 && d.pick(f(), 'env', ['Y']).length === 4); A('새 작성에는 미답', d.submitIssues(f(), 'env').length > 0);
        role = 'wat'; const n0 = d.prepare(g, 'water').n; A('미리 채우기는 한 번', d.prepare(g, 'water').n === 0); A('미리 채운 것은 시작이 아니다', !d.partStarted(f(), 'water', 'IND3') && !d.counts(f(), 'water', true).started); role = 'wat'; A('남의 부서 미리 채우기 거절', !d.prepare(g, 'safety').ok);
        d.addUnit(g, 'water', 'IND2', { info: { name: 's' } }); role = 'staff'; A('시작한 서식 빼기 거절', !up(a => { a.water = ['IND1', 'IND3']; })); A('시작한 부서 빼기 거절', !up(a => { a.water = []; }));
        A('시작 전 빼기', up(a => { a.safety = ['IND1']; })); A('기록', f().distLog.length >= 2); A('스스로 더하기', d.addOwnPart(g, 'safety', 'IND2').ok && one('safety') === 'IND1,IND2'); A('두 번 더하기 거절', !d.addOwnPart(g, 'safety', 'IND2').ok); role = 'wat'; A('남의 부서에 더하기 거절', !d.addOwnPart(g, 'safety', 'IND3').ok); role = 'staff';
        const ps = d.partSummary(f()); A('점검표별 대상', ps.find(x => x.part.code === 'IND1').total === 3 && ps.find(x => x.part.code === 'IND2').total === 2); A('집계에 지정 안 한 부서 없음', d.itemStats(f()).every(x => x.part.code === 'IND1' || x.who.Y.every(e => d.partsFor(f(), e.dept).some(p => p.code === x.part.code))));
        const h = d.create({ period: '2027-H2', start: 'copy', from: g, title: 'b' }).id, df = d.defaultAssign(d.form(h)); A('다음 회차는 지난 지정 그대로', df.from && all.every(x => df.assign[x].join() === d.assigned(f(), x).join()));
        A('지정 없는 옛 회차', (() => { const o = d.form(id), k = o.dist.assign; delete o.dist.assign; const r0 = d.assigned(o, 'water').length; o.dist.assign = k; return r0 === 3; })());
        A('지정을 주지 않은 고치기는 지정을 바꾸지 않는다', (() => { const b = JSON.stringify(f().dist.assign); d.updateDist(g, { due: f().dist.due, targets: f().dist.targets, note: 'n' }); return JSON.stringify(f().dist.assign) === b; })()); }
    /* ── 취합 · 군수 보고 ── */
    restore(base); { role = 'staff'; const d = D(), f = d.form(id); A('기한 전 막음', d.closeCheck(f).some(x => x.k === 'due' && x.level === 'block'));
        f.dist.due = d.addDays(T, -1); A('기한 뒤 미제출은 알림', d.closeCheck(f).some(x => x.k === 'none' && x.level === 'warn') && !d.closeCheck(f).some(x => x.k === 'due')); A('총괄 미완 막음', !d.closeForm(id, { no: 'n' }).ok && !f.closed);
        d.liveParts(f, 'owner').forEach(p => p.sections.forEach(s => s.items.forEach(i => d.setOwner(id, 'IND0', i.id, { v: 'Y' })))); d.ownerDone(id); A('순서가 물리는 문항 알림', d.closeCheck(f).some(x => x.k === 'self')); A('결정 사항 알림', d.closeCheck(f).some(x => x.k === 'ask')); d.setAsk(id, 'x'); A('적으면 사라짐', !d.closeCheck(f).some(x => x.k === 'ask'));
        const st0 = d.itemStats(f); let tot = 0; d.liveParts(f, 'owner').forEach(p => p.sections.forEach(s => s.items.forEach(i => { const o = d.rollup(f, i.id, st0); if (!o) return; tot++; A('취합 합 ' + i.id, o.n === o.Y + o.N + o.NA + o.G + o.M + o.B && o.submitted + o.unsub.length === o.depts); A('취합 = 문항별 ' + i.id, o.N + o.B === st0.filter(x => x.bad.length && (({ 'IND0-01-04': /IND2-S0[45]/, 'IND0-01-13': /IND3/ })[i.id] || /^$/).test(x.sec.sid)).reduce((t, x) => t + x.bad.length, 0) || !/IND0-01-04|IND0-01-13/.test(i.id)); }))); A('취합 문항 9', tot === 9);
        const fw = c.DEPTCHK.flow; c.DEPTCHK.flow = { closed: () => ({ status: '결재중' }) }; A('다른 메뉴 중복 막음', !d.closeGate(f).ok); c.DEPTCHK.flow = fw;
        role = 'safety'; A('과장 보내기 거절', !d.closeForm(id, { no: 'n' }).ok && !d.setAsk(id, 'y').ok); role = 'wat'; A('부서 보내기 거절', !d.closeForm(id, { no: 'n' }).ok); role = 'staff';
        A('보내기', d.closeForm(id, { no: 'n1', sid: 's1', annexSnap: [{ title: 'a', html: 'A' }] }).ok && f.closed.ver === 1); A('두 번 보내기 거절', !d.closeForm(id, { no: 'n2' }).ok); A('잠긴 뒤 결정 사항 거절', !d.setAsk(id, 'z').ok); role = 'envst'; A('잠긴 뒤 더하기 거절', !d.addOwnPart(id, 'env', 'IND2').ok); role = 'wat'; A('잠긴 뒤 미리 채우기 거절', !d.prepare(id, 'water').ok);
        A('남은 기안 정리 거절', !d.closeGone(id, 'x').ok); role = 'staff'; A('사유 없는 정리 거절', !d.closeGone(id, ' ').ok); d.receive(id, 'close', { status: '결재중' }); A('결재중은 정리 못 함', !d.closeGone(id, 'x').ok); d.receive(id, 'close', { status: '반려', reason: 'r' }); A('반려면 열림', !d.lockOf(f) && d.closeGate(f).ok);
        A('2판', d.closeForm(id, { no: 'n2', sid: 's2' }).ok && f.closed.ver === 2 && d.closeDocs(f).length === 2 && d.closeDocs(f)[0].annexSnap[0].html === 'A'); A('정리', d.closeGone(id, '잘못 올림').ok && !d.lockOf(f)); d.closeForm(id, { no: 'n3', sid: 's3' }); const z = snap(); restore(z); A('판이 저장된다', D().closeDocs(D().form(id)).map(x => x.ver).join() === '1,2,3'); }
    /* ② 열 유형을 모두 넣은 점검표 */
    restore(base); role = 'staff'; const d0 = D(), fid = d0.create({ period: '2027-H1', start: 'template', title: 't' }).id;
    ['IND1-S01', 'IND2-S01'].forEach(s => d0.TYPES.forEach(t => { const x = d0.addItem(fid, s, null, t.k).id; d0.setItem(fid, x, { text: t.label }); if (t.k === 'text') d0.setItem(fid, x, { req: false }); }));
    d0.setItem(fid, 'IND1-01-01', { attach: 'image' }); d0.setPending(fid, { due: fut, targets: ['water', 'env', 'safety'], note: '' }); A('배포', d0.sent(fid, { status: '결재완료' }).ok); const b2 = snap();
    /* 확정 사례 — 무작위로는 잘 만나지 않는 자리 */
    role = 'wat'; { const d = D(), f = d.form(fid), p = d.liveParts(f, 'dept')[0], sec = p.sections[0], by = t => sec.items.find(x => x.type === t).id, set = (i, v) => d.setAnswer(fid, 'water', 'IND1', 'D', i, v).ok;
        d.prepare(fid, 'water'); ['IND2', 'IND3'].forEach(x => { const r0 = d.setNone(fid, 'water', x, '없음'); A('미리 채운 것은 «없음»으로 거둘 수 있다 ' + x, r0.ok); });
        sec.items.forEach(it => { if (d.isReq(sec, it) && it.type !== 'number') set(it.id, d.isJudge(sec, it) ? { v: d.scaleOf(sec, it)[0] } : it.type === 'single' ? { val: it.options[0].id } : it.type === 'multi' ? { val: [it.options[0].id] } : { val: it.type === 'date' ? T : 'a' }); });
        A('한 문항 남으면 제출 막음', d.counts(f, 'water').un === 1 && !d.submit(fid, 'water', T).ok); A('숫자 채움', set(by('number'), { val: '0' }));
        A('선택 문항은 분모 밖', d.counts(f, 'water').un === 0 && d.counts(f, 'water').total === 4 + 2 + 5); A('없는 보기', !set(by('single'), { val: 'zz' })); A('없는 날짜', !set(by('date'), { val: '2027-02-31' })); A('숫자 아님', !set(by('number'), { val: 'x' }));
        A('판정에 값', !set(by('check'), { val: 'x' })); A('글에 파일', !set(by('text'), { files: [] })); A('제출', d.submit(fid, 'water', T).ok); A('결과', d.resultOf(f, 'water') === '전 항목 이행');
        const st0 = d.itemStats(f); A('판정 응답 6 · 값 응답 5', st0.reduce((t, x) => t + x.n, 0) === 6 && st0.reduce((t, x) => t + x.vals.length, 0) === 5); A('값 0 도 값이다', st0.find(x => x.type === 'number').vals.length === 1); restore(b2); }
    let seed = 7; const rnd = m => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return Math.floor(seed / 0x80000000 * m); }, pick = a => a[rnd(a.length)], cnt = {};
    const V = ['Y', 'N', 'NA', 'G', 'M', 'B'];
    const value = (d, s, it) => { const t = d.typeOf(s, it); if (d.isJudge(s, it)) { const v = pick(d.scaleOf(s, it)); return v === 'N' ? { v, reason: 'a', plan: 'b', owner: 'c', due: fut } : { v, reason: 'x' }; } if (d.typeInfo(t).file) return { files: [{ name: 'a.png', fid: '' }] }; return { val: t === 'single' ? pick(it.options).id : t === 'multi' ? [pick(it.options).id] : t === 'number' ? String(rnd(99)) : t === 'date' ? T : 'abc' }; };
    const fill = (d, dep) => { const f = d.form(fid); d.liveParts(f, 'dept').forEach(p => { let b = d.box(d.shown(f, dep, true), p.code); if (p.unit !== 'dept' && !b.none && !(b.units || []).length) rnd(2) ? (d.setNone(fid, dep, p.code, ''), d.setNone(fid, dep, p.code, '없음')) : d.addUnit(fid, dep, p.code, { info: { name: 'u' } });
        if (d.box(d.shown(f, dep, true), p.code).none) { d.setNone(fid, dep, p.code, '없음'); return; }
        d.unitsOf(p, d.shown(f, dep, true)).forEach(u => p.sections.forEach(s => s.items.forEach(it => { const a = (u.answers || {})[it.id]; if (d.missing(s, it, a, T).length || (!d.isReq(s, it) && rnd(2))) d.setAnswer(fid, dep, p.code, u.uid, it.id, value(d, s, it)); }))); }); };
    for (let i = 0; i < N; i++) {
        if (i % 400 === 0) restore(b2);
        const d = D(), r = pick(['wat', 'envst', 'staff', 'jjtlead', 'mayor', 'watlead']); role = r; const dep = pick(['water', 'env', 'safety']), f = d.form(fid), pr0 = d.progressOf(f, dep), was = JSON.stringify(d.resp(fid, dep) && d.resp(fid, dep).parts);
        const k = pick(['fill', 'fill', 'submit', 'submit', 'beginEdit', 'dropEdit', 'unsubmit', 'approve', 'giveBack', 'unconfirm', 'ans', 'junk', 'unit', 'del', 'none', 'remind', 'close', 'recv']); let res = { ok: false };
        const sec = d.liveParts(f, 'dept')[0].sections[0], it = pick(sec.items);
        if (k === 'fill') fill(d, dep); else if (k === 'submit') res = d.submit(fid, dep, T); else if (k === 'ans') res = d.setAnswer(fid, dep, 'IND1', 'D', it.id, value(d, sec, it)); else if (k === 'junk') { res = d.setAnswer(fid, dep, 'IND1', 'D', it.id, pick([{ v: 'zz' }, { val: 'zz' }, { val: ['zz'] }, { val: '2027-02-31' }])); const t = d.typeOf(sec, it); if (res.ok) A('틀린 값이 저장됨 ' + t, /text|long/.test(t)); }
        else if (k === 'unit') res = d.addUnit(fid, dep, pick(['IND1', 'IND2', 'IND3']), { info: { name: pick(['a', '']) } }); else if (k === 'del') { const u = d.box(d.shown(f, dep, true), 'IND2').units || []; res = d.delUnit(fid, dep, 'IND2', u.length ? pick(u).uid : 'U9'); } else if (k === 'none') res = d.setNone(fid, dep, 'IND3', pick([null, '', 'r']));
        else if (k === 'close') { if (!rnd(8) && r === 'staff' && !d.lockOf(f)) { if (f.closed) (f.closedLog = f.closedLog || []).push(f.closed); f.closed = { status: '기안함 전송', docNo: 'x', byUid: '' }; d.flush(); res = { ok: true }; } A('기한 전 마감', !d.closeForm(fid, { no: 'x' }).ok); } else if (k === 'recv') { if (d.lockOf(f)) res = d.receive(fid, 'close', { status: '반려' }); } else res = d[k](fid, dep, /give|uncon/.test(k) ? pick(['', 'w']) : undefined);
        if (res.ok) cnt[k] = (cnt[k] || 0) + 1;
        const x = d.resp(fid, dep), pr = d.progressOf(f, dep);
        if (x) {
            const q = d.counts(f, dep); A('제출했는데 미답', !(x.submittedAt && (q.un || q.total == null))); A('답 합계', V.reduce((t, v) => t + q[v], 0) + q.V === q.answered && (q.total == null || q.answered + q.un === q.total));
            A('확인 없는 제출', !!x.submittedAt === !!x.confirm); A('끝났는데 고치는 값', !(/확인 완료|미제출/.test(pr) && x.draft)); A('없음과 단위 공존', !(d.box(x.parts, 'IND3').none && (d.box(x.parts, 'IND3').units || []).length));
            if (pr0 === pr && /확인 대기|반려/.test(pr) && k !== 'submit') A('제출본이 제출 없이 바뀜 ' + k, JSON.stringify(x.parts) === was); if (k === 'approve' && res.ok) A('본인 승인', !x.submitUids.includes(R.current().uid));
            if (x.submittedAt) A('결과', (d.resultOf(f, dep) === '일부 미이행') === !!(q.N + q.B));
        }
        if (i % 50 === 0) { role = 'staff'; const s = d.summary(f), st0 = d.itemStats(f), se = d.sectionStats(f, st0), sum = (a, v) => a.reduce((t, r0) => t + r0[v], 0); A('요약 합', s.none + s.ok + s.wait + s.returned === s.total);
            const subs = f.dist.targets.filter(t => d.progressOf(f, t) !== '미제출'); V.forEach(v => A('문항=구역=부서 합 ' + v, sum(st0, v) === sum(se, v) && sum(se, v) === subs.reduce((t, y) => t + d.counts(f, y)[v], 0)));
            A('값 합', st0.reduce((t, r0) => t + r0.vals.length, 0) === se.reduce((t, y) => t + (y.V || 0), 0)); const z = snap(); restore(z); A('저장 → 다시 읽기', snap() === z); }
    }
    return { n, bad, cnt };
}
const code = src('survey-data');
if (process.argv.includes('--mutate')) {
    const M = [['본인 검토 허용', 'if (r && (r.submittedByUid === me().uid', 'if (false && (r.submittedByUid === me().uid'], ['제출본 직접 수정', 'if (forWrite && r.submittedAt && !r.draft) r.draft = clone(r.parts);', ''], ['미답 제출 허용', "if (iss.length) return no('답하지 않은", "if (false) return no('답하지 않은"], ['남의 부서 작성', "if (!C().canSubmit(deptId)) return no('점검표 작성·제출은 그 부서 담당자가 합니다.', { deny", "if (false) return no('점검표 작성·제출은 그 부서 담당자가 합니다.', { deny"], ['선택 문항을 세기', 'if (!isReq(s, it)) return;   /*', 'if (false) return;   /*'], ['값을 이행으로 세기', "t[isJudge(s, it) ? a.v : 'V']++", "t[isJudge(s, it) ? a.v : 'Y']++"], ['없는 보기 저장', "if (t0 === 'single' && x && ids", "if (false && x && ids"], ['값 문항을 판정 통계에', 'if (!isJudge(s, it)) { if (hasVal', 'if (false) { if (hasVal'], ['지정 무시하고 저장', "var p = deptPart(f, deptId, code); if (!p) return no('우리 부서에 지정되지 않은 점검표입니다.');\n        var hit", "var p = partOf(f, code);\n        var hit"], ['제출본 지정 무시', "c = !draft && r && r.submittedAt && r.codes ? r.codes : assigned(f, d)", "c = assigned(f, d)"], ['시작한 서식 빼기', "if (pg !== '미제출' || partStarted(f, x, c)) stop", "if (false) stop"], ['제출 뒤 더하기', "if (pg !== '미제출' && pg !== '반려') stop", "if (false) stop"], ['기한 전 보고', "if (!late && s.none + s.returned)", "if (false)"], ['총괄 미완 보고', "if (oc.total && !od.doneAt)", "if (false)"], ['앞 판 지우기', "if (f.closed) (f.closedLog = f.closedLog || []).push(f.closed);", ""], ['남의 부서 더하기', "var f = form(fid), g = writable(f, d); if (!g.ok) return g;\n        if (['미제출', '반려'].indexOf(progressOf(f, d)) === -1) return no('제출한 뒤", "var f = form(fid);\n        if (['미제출', '반려'].indexOf(progressOf(f, d)) === -1) return no('제출한 뒤"], ['전 부서 서식 빠짐', " || fixed.indexOf(c) !== -1", ""], ['없는 날짜 저장', "if (t0 === 'date' && x && !validIso(x))", "if (false)"]];
    let miss = 0; M.forEach(([n, a, b]) => { if (code.split(a).length !== 2) { console.log('✗ 앵커 없음 ' + n); miss++; return; } let hit; try { hit = run(code.replace(a, b), 3000).bad.length; } catch (e) { hit = 1; } console.log((hit ? '✓ 잡음 ' : '✗ 놓침 ') + n); if (!hit) miss++; }); process.exit(miss ? 1 : 0);
}
const r = run(code, 12000); console.log(r.n + '개 검사 · 위반 ' + r.bad.length + ' · 성사된 조작 ' + JSON.stringify(r.cnt)); [...new Set(r.bad)].slice(0, 10).forEach(x => console.log('  ✗ ' + x)); process.exit(r.bad.length ? 1 : 0);
