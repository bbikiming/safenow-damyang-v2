/* =====================================================================
   survey-data.js · 온라인 이행점검 — 저장·판정 (전역 DYSV)
   ---------------------------------------------------------------------
   점검표(회차 × 축) → 서식 → 구역 → 문항. 부서 응답은 점검표 × 부서 한 벌이다.
   · 흐름·권한·낱말은 이행점검(DEPTCHK)과 같다 — 권한 판정은 DEPTCHK 의 함수를 부른다.
     같은 판정을 두 군데에 적으면 한쪽만 바뀐다.
   · 진행·결과·집계는 이 파일 한 곳에서 낸다. 화면과 내 할일이 직접 세지 않는다.
   · 이행점검·대시보드·이행 관리·자동발행의 판정은 읽지도 쓰지도 않는다.
   · 답은 문항 id 로 잇는다. 확인(confirm)은 별도 축이고 답을 건드리지 않는다.
   · 쓰기 함수는 {ok, why} 를 돌려준다 — 화면은 반환값을 보고 말한다.
   정본: docs/planning/기획-이행점검-온라인점검표-메뉴신설-20261201-v1.md
   ===================================================================== */
(function (global) {
    'use strict';

    var SKEY = 'dy-survey-v1';        /* 시드를 바꾸면 올린다 */
    var FKEY = 'dy-survey-files-v1';  /* 문항별 증빙 파일(1MB 이하만 세션 보관) */
    var V = function () { return global.DYV2; };
    var C = function () { return global.DEPTCHK; };
    var R = function () { return global.DYROLE; };
    function today() { return V().today(); }
    function pad(n) { return (n < 10 ? '0' : '') + n; }
    function hm() { var t = new Date(); return pad(t.getHours()) + ':' + pad(t.getMinutes()); }
    function nowTs() { return today() + ' ' + hm(); }
    function addDays(iso, n) {
        var p = iso.split('-'), d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] + n));
        return isNaN(d) ? '' : d.toISOString().slice(0, 10);
    }
    function clone(o) { return JSON.parse(JSON.stringify(o)); }
    function me() { return (R() && R().current && R().current()) || {}; }
    function own() { return (R() && R().OWNER_DEPT) || 'safety'; }
    function no(why, x) { return Object.assign({ ok: false, why: why }, x || {}); }
    var OK = { ok: true };
    function deptName(id) { var n = V().orgNode && V().orgNode(id); return n ? n.name : id; }
    function periodLabel(p) { return String(p || '').replace(/^(\d{4})-H([12])$/, function (m, y, h) { return y + '년 ' + (h === '1' ? '상반기' : '하반기'); }); }
    function periodStart(p) { return p.slice(0, 4) + (p.slice(-1) === '1' ? '-01-01' : '-07-01'); }
    function periodEnd(p) { return p.slice(0, 4) + (p.slice(-1) === '1' ? '-06-30' : '-12-31'); }
    var AXIS = { industrial: '중대산업재해', citizen: '중대시민재해' };
    var AXIS_CODE = { industrial: 'IND', citizen: 'CIV' };
    /* 답 코드 — 저장은 코드, 문구는 화면 */
    var ANS = { Y: '이행', N: '미이행', NA: '해당없음', G: '양호', M: '보통', B: '미흡' };
    function scaleOf(sec) { return sec.scale && sec.scale[0] === '양호' ? ['G', 'M', 'B'] : ['Y', 'N', 'NA']; }

    /* ================= 저장 ================= */
    var db = null, timer = null;
    function load() {
        if (db) return db;
        try { db = JSON.parse(global.sessionStorage.getItem(SKEY) || 'null'); } catch (e) { db = null; }
        if (!db) { db = seed(); flush(); }
        return db;
    }
    function flush() {
        if (timer) { clearTimeout(timer); timer = null; }
        if (!db) return true;   /* 아직 읽지 않았다 — 빈 값으로 덮어쓰지 않는다 */
        try { global.sessionStorage.setItem(SKEY, JSON.stringify(db)); return true; } catch (e) { V().toast('브라우저 저장 공간이 부족해 저장하지 못했습니다.'); return false; }
    }
    /* 글자를 칠 때마다 전체를 다시 쓰지 않는다 — 잠깐 모았다가 쓰고, 화면을 떠날 때 남김없이 쓴다 */
    function soft() { if (timer) clearTimeout(timer); timer = setTimeout(flush, 250); }
    if (global.addEventListener) global.addEventListener('pagehide', function () { if (timer) flush(); });
    function reset() {
        db = null; FMEM = {};
        try {
            [SKEY, FKEY, 'dy-svydoc-seq', 'dy-svyclose-seq'].forEach(function (k) { global.sessionStorage.removeItem(k); });
            var NK = 'dy-ntf-dyn-v1', dyn = JSON.parse(global.sessionStorage.getItem(NK) || '[]');
            global.sessionStorage.setItem(NK, JSON.stringify(dyn.filter(function (n) { return !/^sbm-survey\.html/.test(n.href || ''); })));
        } catch (e) {}
        load();
    }

    /* ================= 점검표 읽기 ================= */
    function forms() { return load().forms.slice().sort(function (a, b) { return a.period < b.period ? 1 : a.period > b.period ? -1 : 0; }); }
    function form(id) { return load().forms.filter(function (f) { return f.id === id; })[0] || null; }
    function lockOf(f) { var c = f && f.closed; return c && (c.status === '기안함 전송' || c.status === '결재중' || c.status === '결재완료') ? c.status : ''; }
    function stateOf(f) {
        if (!f.dist) return '배포 전';
        if (lockOf(f)) return '마감 보고됨';
        return today() > f.dist.due ? '기한 경과' : '진행 중';
    }
    /* 배포한 뒤에는 배포한 순간의 문항으로 그린다 */
    function partsOf(f) { return f.dist ? (f.versions[f.ver] || f.parts) : f.parts; }
    function onItems(sec) { return sec.items.filter(function (it) { return it.on; }); }
    /* 넣은 문항이 하나도 없는 구역·서식은 부서 화면에 내지 않는다 */
    function liveParts(f, audience) {
        return partsOf(f).filter(function (p) { return p.on && (!audience || p.audience === audience); }).map(function (p) {
            return Object.assign({}, p, { sections: p.sections.filter(function (s) { return s.on && onItems(s).length; }).map(function (s) { return Object.assign({}, s, { items: onItems(s) }); }) });
        }).filter(function (p) { return p.sections.length; });
    }
    function partCount(p) { return p.sections.reduce(function (n, s) { return n + s.items.length; }, 0); }
    function itemCounts(f) {
        var o = { dept: 0, site: 0, contract: 0, one: 0, owner: 0, off: 0, all: 0 };
        liveParts(f).forEach(function (p) {
            var n = partCount(p);
            o.all += n;
            if (p.audience === 'owner') { o.owner += n; return; }
            o.dept += n;
            if (p.unit === 'site') o.site += n; else if (p.unit === 'contract') o.contract += n; else o.one += n;
        });
        partsOf(f).forEach(function (p) { p.sections.forEach(function (s) { s.items.forEach(function (it) { if (!(p.on && s.on && it.on)) o.off++; }); }); });
        return o;
    }
    function countText(f) { var c = itemCounts(f); return '부서 문항 ' + c.dept + '개 · 사업장별 ' + c.site + '개 · 계약별 ' + c.contract + '개'; }
    /* 배포 전 점검표는 재난안전과 사람만 본다 */
    function canSeeForm(f) {
        if (!f) return false;
        var p = me();
        if (p.deptId === own()) return true;
        if (!f.dist) return false;
        if (p.tier === 'head') return true;
        return !!p.deptId && f.dist.targets.indexOf(p.deptId) !== -1;
    }
    function isTarget(f, deptId) { return !!(f && f.dist && f.dist.targets.indexOf(deptId) !== -1); }

    /* ================= 점검표 만들기·문항 고치기 ================= */
    function isOwner() { return C().isOwnerStaff(); }
    var OWNER_DENY = '점검표 만들기·문항·배포·마감 보고는 재난안전과 담당자가 합니다.';
    function template(axis) {
        return global.DYSVT.parts.filter(function (p) { return p.axis === axis; }).map(function (p) {
            var q = clone(p);
            q.on = true; q.custom = false; delete q.itemCount;
            q.sections.forEach(function (s, i) {
                s.sid = q.code + '-S' + pad(i + 1); s.on = true; s.custom = false;
                s.items.forEach(function (it) { it.on = true; it.attach = false; it.custom = false; });
            });
            return q;
        });
    }
    function newForm(period, axis, parts, title, by, at) {
        return { id: 'SV-' + period + '-' + AXIS_CODE[axis], axis: axis, period: period, title: title, ver: 1,
            createdBy: by, createdAt: at, savedAt: '', parts: parts, versions: {}, pending: null, dist: null, closed: null, closedLog: [], reminds: {} };
    }
    function defaultTitle(period, axis) { return periodLabel(period) + ' ' + AXIS[axis] + ' 의무이행 점검표'; }
    function create(o) {
        if (!isOwner()) return no(OWNER_DENY);
        if (!/^\d{4}-H[12]$/.test(o.period || '')) return no('회차를 고르세요.');
        var axis = 'industrial';   /* 시민재해는 3단계 */
        var id = 'SV-' + o.period + '-' + AXIS_CODE[axis];
        if (form(id)) return no('이미 있습니다 — ' + form(id).title, { id: id });
        if (!String(o.title || '').trim()) return no('제목을 적어 주세요.');
        var parts = [];
        if (o.start === 'copy') {
            var src = form(o.from);
            if (!src || src.axis !== axis) return no('복사할 점검표를 고르세요.');
            parts = clone(partsOf(src));
        } else if (o.start !== 'blank') parts = template(axis);
        load().forms.push(newForm(o.period, axis, parts, String(o.title).trim(), me().name || '', nowTs()));
        flush();
        return { ok: true, id: id };
    }
    function editGate(f) {
        if (!f) return no('점검표를 찾지 못했습니다.');
        if (!isOwner()) return no(OWNER_DENY);
        if (f.dist) return no('배포한 점검표입니다 — 문항은 볼 수만 있습니다.');
        if (f.pending) return no('시달 공문을 기안하고 있습니다 — 기안을 버리면 문항을 다시 고칠 수 있습니다.');
        return OK;
    }
    function canEdit(f) { return editGate(f).ok; }
    function stamp(f, quick) { f.savedAt = nowTs(); if (quick) soft(); else flush(); return OK; }
    function findSec(f, sid) { var r = null; f.parts.forEach(function (p, pi) { p.sections.forEach(function (s, si) { if (s.sid === sid) r = { p: p, pi: pi, s: s, si: si }; }); }); return r; }
    function findItem(f, id) { var r = null; f.parts.forEach(function (p) { p.sections.forEach(function (s) { s.items.forEach(function (it, i) { if (it.id === id) r = { p: p, s: s, it: it, i: i }; }); }); }); return r; }
    function findPart(f, code) { return f.parts.filter(function (p) { return p.code === code; })[0] || null; }
    var seq = 0;
    function uidOf(prefix) { return prefix + '-' + Date.now().toString(36) + (seq++).toString(36); }
    function lines(s) { return String(s || '').split('\n').map(function (x) { return x.trim(); }).filter(Boolean); }
    function setItem(fid, id, patch) {
        var f = form(fid), g = editGate(f); if (!g.ok) return g;
        var h = findItem(f, id); if (!h) return no('문항을 찾지 못했습니다.');
        if ('text' in patch && !String(patch.text).trim()) return no('문장을 적어 주세요', { field: 'text' });
        ['text', 'cycle'].forEach(function (k) { if (k in patch) h.it[k] = String(patch[k]).trim(); });
        if ('detail' in patch) h.it.detail = lines(patch.detail);
        if ('basis' in patch) h.it.basis = lines(patch.basis);
        ['on', 'attach'].forEach(function (k) { if (k in patch) h.it[k] = !!patch[k]; });
        return stamp(f, !('on' in patch || 'attach' in patch));
    }
    function addItem(fid, sid, from) {
        var f = form(fid), g = editGate(f); if (!g.ok) return g;
        var h = findSec(f, sid); if (!h) return no('구역을 찾지 못했습니다.');
        var base = from ? findItem(f, from) : null;
        var it = base ? clone(base.it) : { text: '새 문항', detail: [], basis: [], cycle: '', mark: '', local: false, attach: false };
        it.id = uidOf('C'); it.custom = true; it.on = true; if (base) it.mark = '';
        h.s.items.splice(base ? base.i + 1 : h.s.items.length, 0, it);
        stamp(f); return { ok: true, id: it.id };
    }
    /* 전달 양식 문항은 지울 수 없다 — 뺄 수만 있다(되살릴 수 있어야 한다) */
    function delItem(fid, id) {
        var f = form(fid), g = editGate(f); if (!g.ok) return g;
        var h = findItem(f, id); if (!h) return no('문항을 찾지 못했습니다.');
        if (!h.it.custom) return no('전달 양식 문항은 지우지 않고 뺍니다.');
        h.s.items.splice(h.i, 1); return stamp(f);
    }
    function shift(a, i, dir) { var j = i + dir; if (j < 0 || j >= a.length) return false; var t = a[i]; a[i] = a[j]; a[j] = t; return true; }
    function moveItem(fid, id, dir) {
        var f = form(fid), g = editGate(f); if (!g.ok) return g;
        var h = findItem(f, id); if (!h || !shift(h.s.items, h.i, dir)) return no('더 옮길 수 없습니다.');
        return stamp(f);
    }
    function setSection(fid, sid, patch) {
        var f = form(fid), g = editGate(f); if (!g.ok) return g;
        var h = findSec(f, sid); if (!h) return no('구역을 찾지 못했습니다.');
        if ('title' in patch) { if (!String(patch.title).trim()) return no('구역 제목을 적어 주세요'); h.s.title = String(patch.title).trim(); }
        if ('notes' in patch) h.s.notes = lines(patch.notes);
        if ('evidence' in patch) h.s.evidence = lines(patch.evidence);
        if ('on' in patch) h.s.on = !!patch.on;
        if ('scale' in patch) h.s.scale = patch.scale === 'G' ? ['양호', '보통', '미흡'] : ['이행', '미이행', '해당없음'];
        return stamp(f, 'title' in patch || 'notes' in patch || 'evidence' in patch);
    }
    function addSection(fid, code) {
        var f = form(fid), g = editGate(f); if (!g.ok) return g;
        var p = findPart(f, code); if (!p) return no('서식을 찾지 못했습니다.');
        var s = { sid: uidOf('S'), title: '새 구역', scale: ['이행', '미이행', '해당없음'], notes: [], evidence: [], items: [], on: true, custom: true };
        p.sections.push(s); stamp(f); return { ok: true, sid: s.sid };
    }
    function delSection(fid, sid) {
        var f = form(fid), g = editGate(f); if (!g.ok) return g;
        var h = findSec(f, sid); if (!h || !h.s.custom) return no('전달 양식 구역은 지우지 않고 뺍니다.');
        if (h.s.items.some(function (it) { return !it.custom; })) return no('전달 양식 문항이 든 구역은 지울 수 없습니다.');
        h.p.sections.splice(h.si, 1); return stamp(f);
    }
    function moveSection(fid, sid, dir) {
        var f = form(fid), g = editGate(f); if (!g.ok) return g;
        var h = findSec(f, sid); if (!h || !shift(h.p.sections, h.si, dir)) return no('더 옮길 수 없습니다.');
        return stamp(f);
    }
    function setPart(fid, code, patch) {
        var f = form(fid), g = editGate(f); if (!g.ok) return g;
        var p = findPart(f, code); if (!p) return no('서식을 찾지 못했습니다.');
        if ('title' in patch) { if (!String(patch.title).trim()) return no('서식 이름을 적어 주세요'); p.title = String(patch.title).trim(); }
        if ('on' in patch) p.on = !!patch.on;
        return stamp(f, 'title' in patch);
    }
    /* 새 서식은 «부서 1부»만 — 사업장별·계약별 서식은 전달 양식의 것만 있다 */
    function addPart(fid) {
        var f = form(fid), g = editGate(f); if (!g.ok) return g;
        var ref = global.DYSVT.parts.filter(function (p) { return p.axis === f.axis && p.audience === 'dept'; })[0];
        var p = { code: uidOf('P'), axis: f.axis, label: '', title: '새 서식', intro: [], tables: [], footer: clone(ref.footer), sign: clone(ref.sign),
            audience: 'dept', unit: 'dept', who: '전 부서 — 부서 1부', sections: [], on: true, custom: true };
        f.parts.push(p); stamp(f); return { ok: true, code: p.code };
    }
    function delPart(fid, code) {
        var f = form(fid), g = editGate(f); if (!g.ok) return g;
        var p = findPart(f, code); if (!p || !p.custom) return no('전달 양식 서식은 지우지 않고 뺍니다.');
        f.parts = f.parts.filter(function (x) { return x !== p; }); return stamp(f);
    }

    /* ================= 배포 ================= */
    function allDepts() { return C().depts().map(function (d) { return d.id; }); }
    function validIso(s) { return /^\d{4}-\d{2}-\d{2}$/.test(s || '') && addDays(s, 0) === s;   /* 02-31 같은 없는 날짜를 거른다 */ }
    function defaultDue(f) { var e = periodEnd(f.period); return e > today() ? e : addDays(today(), 14); }
    function distIssue(f, o) {
        if (!(o.targets || []).length) return '대상 부서를 1개 이상 고르세요.';
        if (o.targets.some(function (t) { return allDepts().indexOf(t) === -1; })) return '조직도에 없는 부서가 있습니다.';
        if (!validIso(o.due)) return '제출 기한을 정하세요.';
        if (o.due <= today() && !(f.dist && o.due === f.dist.due)) return '기한은 오늘 이후로 정하세요.';
        if (!itemCounts(f).dept) return '넣은 부서 문항이 없습니다 — 문항 탭에서 문항을 넣으세요.';
        return '';
    }
    function setPending(fid, o) {
        var f = form(fid), g = editGate(f); if (!g.ok) return g;
        var why = distIssue(f, o); if (why) return no(why);
        f.pending = { due: o.due, note: String(o.note || ''), targets: o.targets.slice(), by: me().name || '' };
        flush(); return OK;
    }
    function dropPending(fid) {
        var f = form(fid); if (!f || !isOwner()) return no(OWNER_DENY);
        if (!f.pending) return no('기안 중인 배포가 없습니다.');
        f.pending = null; flush(); return OK;
    }
    function lastDoc(f) { var d = f && f.dist && f.dist.docs; return d && d.length ? d[d.length - 1] : null; }
    /* 시달 공문을 다시 보내는 것은 반려·반송된 경우뿐이다(배포는 유지) */
    function canResend(f) { var d = lastDoc(f); return !!(isOwner() && d && (d.status === '반려' || d.status === '반송') && !lockOf(f)); }
    /* 연계가 성공 응답을 준 순간 — 배포한다 */
    function sent(fid, doc) {
        var f = form(fid); if (!f || !isOwner()) return no(OWNER_DENY);
        if (f.dist) {
            if (!canResend(f)) return no('이미 시달 공문을 보낸 점검표입니다.');
            doc.targets = f.dist.targets.slice(); f.dist.docs.push(doc); flush(); return OK;
        }
        var p = f.pending; if (!p) return no('기안 중인 배포가 없습니다.');
        var why = distIssue(f, p); if (why) return no(why);
        doc.targets = p.targets.slice();
        f.versions[f.ver] = clone(f.parts);
        f.dist = { at: today(), by: p.by, due: p.due, targets: p.targets.slice(), note: p.note, changedAt: '', docs: [doc] };
        f.pending = null; flush();
        f.dist.targets.forEach(function (d) { ntfDist(f, d); });
        return OK;
    }
    function updateDist(fid, o) {
        var f = form(fid); if (!f || !isOwner()) return no(OWNER_DENY);
        if (!f.dist) return no('아직 배포하지 않은 점검표입니다.');
        if (lockOf(f)) return no(LOCK_MSG);
        var why = distIssue(f, o); if (why) return no(why);
        var d = f.dist;
        if (o.due < d.due) return no('기한은 늘릴 수만 있습니다.');
        var gone = d.targets.filter(function (x) { return o.targets.indexOf(x) === -1; });
        if (gone.some(function (x) { return progressOf(f, x) !== '미제출'; })) return no('제출한 부서는 대상에서 뺄 수 없습니다.');
        var added = o.targets.filter(function (x) { return d.targets.indexOf(x) === -1; }), moved = o.due !== d.due, from = d.due;
        f.dist = Object.assign({}, d, { due: o.due, note: String(o.note || ''), targets: o.targets.slice(), changedAt: today() });
        flush();
        added.forEach(function (x) { ntfDist(f, x); });
        if (moved) o.targets.forEach(function (x) { if (added.indexOf(x) === -1 && !submitted(f, x)) ntfDue(f, x, from); });
        return { ok: true, added: added.length, removed: gone.length, moved: moved };
    }

    /* ================= 부서 응답 ================= */
    var LOCK_MSG = '군수께 보고되었습니다 — 반려·반송되면 다시 열립니다.';
    function rkey(fid, deptId) { return fid + '|' + deptId; }
    function resp(fid, deptId) { return load().resp[rkey(fid, deptId)] || null; }
    function blank() { return { ver: 1, parts: {}, draft: null, editedBy: '', editedAt: '', checkDate: '', submittedAt: '', submittedBy: '', submittedByUid: '', submitUids: [], round: 0, confirm: null, log: [] }; }
    function ensure(fid, deptId) { var d = load(), k = rkey(fid, deptId); if (!d.resp[k]) d.resp[k] = blank(); return d.resp[k]; }
    function progressOf(f, deptId) {
        if (!isTarget(f, deptId)) return '대상 아님';
        var r = resp(f.id, deptId);
        if (!r || !r.submittedAt) return '미제출';
        var s = r.confirm && r.confirm.state;
        return s === 'RETURNED' ? '반려' : s === 'OK' ? '확인 완료' : '확인 대기';
    }
    /* 부서 할 일이 끝났나 — 결과가 무엇이든 제출하면 끝난다. 반려되면 다시 할 일이다 */
    function submitted(f, deptId) { var p = progressOf(f, deptId); return p === '확인 대기' || p === '확인 완료'; }
    function isLate(f, deptId) { var r = resp(f.id, deptId); return !!(r && r.submittedAt && r.submittedAt.slice(0, 10) > f.dist.due); }
    /* 지금 고칠 수 있나 — 미제출 · 반려 · 확인 대기에서 [제출 고치기]를 누른 동안 */
    function writable(f, deptId) {
        if (!f || !f.dist) return no('배포되지 않은 점검표입니다.');
        if (!isTarget(f, deptId)) return no('이 점검표의 대상 부서가 아닙니다');
        if (!C().canSubmit(deptId)) return no('점검표 작성·제출은 그 부서 담당자가 합니다.', { deny: true });
        if (lockOf(f)) return no(LOCK_MSG);
        var p = progressOf(f, deptId), r = resp(f.id, deptId);
        if (p === '확인 완료') return no('확인 완료된 점검표입니다 — 재난안전과에 확인 취소를 요청하세요.');
        if (p === '확인 대기' && !(r && r.draft)) return no('제출한 점검표입니다 — [제출 고치기]를 누르면 고칠 수 있습니다.');
        return OK;
    }
    /* 제출한 값과 고치는 값을 가른다 — 다시 [제출]해야 반영된다 */
    function work(f, deptId, forWrite) {
        var r = forWrite ? ensure(f.id, deptId) : resp(f.id, deptId);
        if (!r) return {};
        if (forWrite && r.submittedAt && !r.draft) r.draft = clone(r.parts);
        return r.draft || r.parts;
    }
    function shown(f, deptId, draft) { var r = resp(f.id, deptId); return r ? ((draft && r.draft) || r.parts) : {}; }
    function partOf(f, code) { return liveParts(f).filter(function (p) { return p.code === code; })[0] || null; }
    function box(parts, code) { return parts[code] || { units: [] }; }
    /* 부서 1부 서식의 단위는 하나(D)뿐이다 */
    function unitsOf(p, parts) {
        var b = box(parts, p.code);
        if (p.unit === 'dept') return [(b.units || [])[0] || { uid: 'D', info: {}, answers: {} }];
        return b.none ? [] : (b.units || []);
    }
    function touch(r) { r.editedBy = me().name || ''; r.editedAt = nowTs(); }
    function log(r, what, note) { r.log.push({ at: nowTs(), by: R() && R().actorLabel ? R().actorLabel() : (me().name || ''), what: what, note: note || '' }); }
    /* «답했다» — 답을 골랐고 그 답이 요구하는 칸이 다 찼다. 기한은 낸 날(안 냈으면 오늘) 기준으로 본다 */
    function missing(a, ref) {
        if (!a || !a.v) return ['v'];
        var m = [], b = function (k) { if (!String(a[k] || '').trim()) m.push(k); };
        if (a.v === 'N') { b('reason'); b('plan'); b('owner'); if (!validIso(a.due) || a.due <= ref) m.push('due'); }
        if (a.v === 'NA') b('reason');
        if (a.v === 'B') b('reason');
        return m;
    }
    function refDate(f, deptId, draft) { var r = deptId && resp(f.id, deptId); /* 고치는 값과 반려된 값만 오늘로 본다 — 제출본은 낸 날 기준이라 조치 기한이 지나도 «답함»이다 */
        var live = draft && r && (r.draft || (r.confirm && r.confirm.state === 'RETURNED'));
        return r && r.submittedAt && !live ? r.submittedAt.slice(0, 10) : today(); }
    function tally(p, u, ref) {
        var t = { total: 0, answered: 0, un: 0, Y: 0, N: 0, NA: 0, G: 0, M: 0, B: 0 };
        p.sections.forEach(function (s) { s.items.forEach(function (it) {
            t.total++;
            var a = (u.answers || {})[it.id];
            if (missing(a, ref).length) t.un++; else { t.answered++; t[a.v]++; }
        }); });
        return t;
    }
    /* 부서 전체 — 작성 대상을 정하지 않은 서식이 있으면 분모를 모른다(total = null) */
    function counts(f, deptId, draft) {
        var parts = shown(f, deptId, draft), ref = refDate(f, deptId, draft);
        var o = { total: 0, answered: 0, un: 0, Y: 0, N: 0, NA: 0, G: 0, M: 0, B: 0, sites: 0, contracts: 0, undecided: 0, chosen: 0, started: false };
        liveParts(f, 'dept').forEach(function (p) {
            var b = box(parts, p.code), us = unitsOf(p, parts);
            if (b.none) { o.started = true; return; }
            if (p.unit !== 'dept' && !us.length) { o.undecided++; return; }
            if (p.unit === 'site') o.sites += us.length;
            if (p.unit === 'contract') o.contracts += us.length;
            if (p.unit !== 'dept') o.started = true;
            us.forEach(function (u) {
                var t = tally(p, u, ref);
                Object.keys(t).forEach(function (k) { o[k] += t[k]; });
                if (Object.keys(u.answers || {}).some(function (k) { return u.answers[k].v; })) o.started = true;
            });
        });
        if (o.undecided) o.total = null;
        return o;
    }
    function resultOf(f, deptId, draft) {
        var r = resp(f.id, deptId);
        if (!r || (!r.submittedAt && !draft)) return '';
        var c = counts(f, deptId, draft);
        if (c.N || c.B) return '일부 미이행';
        if (c.NA === c.answered) return '해당없음';
        return '전 항목 이행';
    }
    var FIELDS = ['v', 'reason', 'plan', 'owner', 'due', 'note', 'files'];
    function findLive(p, itemId) { var r = null; p.sections.forEach(function (s) { s.items.forEach(function (it) { if (it.id === itemId) r = { s: s, it: it }; }); }); return r; }
    function applyAns(u, hit, patch) {
        if ('v' in patch && scaleOf(hit.s).indexOf(patch.v) === -1) return no('이 문항에 없는 답입니다.');
        var a = u.answers[hit.it.id] = u.answers[hit.it.id] || {};
        /* 답을 바꾸면 그 답에 없는 칸은 거둔다 — 이행으로 바꿨는데 조치계획이 남으면 지면이 거짓이 된다 */
        if ('v' in patch && a.v && a.v !== patch.v) ['reason', 'plan', 'owner', 'due', 'note'].forEach(function (k) { delete a[k]; });
        FIELDS.forEach(function (k) { if (k in patch) a[k] = k === 'files' ? patch[k] : String(patch[k]); });
        return OK;
    }
    function unitFor(p, parts, uid, make) {
        var b = parts[p.code];
        if (p.unit === 'dept') {
            if (!b && make) b = parts[p.code] = { units: [] };
            if (b && !b.units.length && make) b.units.push({ uid: 'D', src: 'dept', ref: '', info: {}, answers: {} });
            return b && b.units[0];
        }
        return b && (b.units || []).filter(function (u) { return u.uid === uid; })[0];
    }
    function setAnswer(fid, deptId, code, uid, itemId, patch) {
        var f = form(fid), g = writable(f, deptId); if (!g.ok) return g;
        var p = partOf(f, code); if (!p || p.audience !== 'dept') return no('서식을 찾지 못했습니다.');
        var hit = findLive(p, itemId); if (!hit) return no('문항을 찾지 못했습니다.');
        if ('files' in patch && !hit.it.attach) return no('파일을 받지 않는 문항입니다.');
        var u = unitFor(p, work(f, deptId, true), uid, true); if (!u) return no('작성 대상을 먼저 정하세요.');
        var r = applyAns(u, hit, patch); if (!r.ok) return r;
        touch(resp(fid, deptId)); if ('v' in patch || 'files' in patch) flush(); else soft();
        return OK;
    }
    function partGate(fid, deptId, code) {
        var f = form(fid), g = writable(f, deptId); if (!g.ok) return g;
        var p = partOf(f, code); if (!p || p.unit === 'dept' || p.audience !== 'dept') return no('작성 대상을 정하는 서식이 아닙니다.');
        var w = work(f, deptId, true), b = w[code] = w[code] || { units: [] };
        return { ok: true, f: f, p: p, b: b };
    }
    function addUnit(fid, deptId, code, o) {
        var g = partGate(fid, deptId, code); if (!g.ok) return g;
        if (!String((o.info || {}).name || '').trim()) return no(g.p.unit === 'site' ? '사업장 이름을 적어 주세요.' : '사업명을 적어 주세요.');
        if (o.ref && g.b.units.some(function (u) { return u.ref === o.ref; })) return no('이미 고른 계약입니다.');
        if (o.src === 'contract') { /* 우리 부서 · 이번 반기 계약만 — 화면 밖 호출로 남의 계약을 싣지 않는다 */
            if (!contractRows(g.f, deptId).some(function (r) { return r.id === o.ref; })) return no('우리 부서가 감독하는 이번 반기 계약이 아닙니다.');
        }
        var max = g.b.units.reduce(function (n, u) { return Math.max(n, +String(u.uid).slice(1) || 0); }, +g.b.last || 0) + 1;
        g.b.last = max; delete g.b.none;
        var u = { uid: 'U' + max, src: o.src || 'manual', ref: o.ref || '', info: clone(o.info), answers: {} };
        g.b.units.push(u); touch(resp(fid, deptId)); flush();
        return { ok: true, uid: u.uid };
    }
    function setUnit(fid, deptId, code, uid, info) {
        var g = partGate(fid, deptId, code); if (!g.ok) return g;
        var u = g.b.units.filter(function (x) { return x.uid === uid; })[0]; if (!u) return no('작성 대상을 찾지 못했습니다.');
        if ('name' in info && !String(info.name).trim()) return no(g.p.unit === 'site' ? '사업장 이름을 적어 주세요.' : '사업명을 적어 주세요.');
        Object.assign(u.info, info); touch(resp(fid, deptId)); flush(); return OK;
    }
    function delUnit(fid, deptId, code, uid) {
        var g = partGate(fid, deptId, code); if (!g.ok) return g;
        g.b.units = g.b.units.filter(function (u) { return u.uid !== uid; });
        touch(resp(fid, deptId)); flush(); return OK;
    }
    /* «작성 대상 없음» — 사유가 있어야 낼 수 있다. null 이면 거둔다 */
    function setNone(fid, deptId, code, reason) {
        var g = partGate(fid, deptId, code); if (!g.ok) return g;
        if (reason == null) delete g.b.none;
        else {
            if (g.b.units.length) return no('작성 대상이 있습니다 — 먼저 지우세요.');
            g.b.none = { reason: String(reason) };
        }
        touch(resp(fid, deptId)); if (reason) soft(); else flush(); return OK;
    }
    /* 답·사유·조치계획만 옮긴다. 파일은 사업장마다 다른 증빙이라 옮기지 않는다 */
    function copyUnit(fid, deptId, code, from, to) {
        var g = partGate(fid, deptId, code); if (!g.ok) return g;
        var a = g.b.units.filter(function (u) { return u.uid === from; })[0], b = g.b.units.filter(function (u) { return u.uid === to; })[0];
        if (!a || !b || a === b) return no('복사할 대상을 고르세요.');
        b.answers = clone(a.answers);
        Object.keys(b.answers).forEach(function (k) { delete b.answers[k].files; });
        touch(resp(fid, deptId)); flush(); return OK;
    }
    /* 도급관리의 우리 부서 · 이번 반기 계약. 이 화면에 도급 원장이 실려 있지 않으면 null(모름) */
    function contractRows(f, deptId) {
        var D = global.DYCON; if (!D) return null;
        var rd = D.roundOf(periodStart(f.period));
        return D.rows().filter(function (r) { return r.cancel !== 'Y' && D.deptIdOf(r) === deptId && D.inRound(r, rd) === true; });
    }
    /* 제출을 막는 것 — [{code, uid, sid, itemId, kind, why}] 화면이 «그 자리로 가기»를 낸다 */
    function submitIssues(f, deptId) {
        var parts = work(f, deptId), out = [];
        liveParts(f, 'dept').forEach(function (p) {
            var b = box(parts, p.code), us = unitsOf(p, parts);
            if (b.none) { if (!String(b.none.reason || '').trim()) out.push({ kind: 'reason', code: p.code, why: '작성 대상이 없는 사유를 적어 주세요' }); return; }
            if (p.unit !== 'dept' && !us.length) { out.push({ kind: 'target', code: p.code, why: '작성 대상을 정해 주세요' }); return; }
            us.forEach(function (u) { p.sections.forEach(function (s) { s.items.forEach(function (it) {
                if (missing((u.answers || {})[it.id], today()).length) out.push({ kind: 'item', code: p.code, uid: u.uid, sid: s.sid, itemId: it.id, why: it.text });
            }); }); });
        });
        return out;
    }
    function submit(fid, deptId, checkDate) {
        var f = form(fid), g = writable(f, deptId); if (!g.ok) return g;
        var iss = submitIssues(f, deptId);
        var tg = iss.filter(function (x) { return x.kind !== 'item'; })[0];
        if (tg) return no(tg.why, { issues: iss });
        if (iss.length) return no('답하지 않은 문항이 ' + iss.length + '개 있습니다.', { issues: iss });
        if (!validIso(checkDate) || checkDate > today()) return no('점검일은 오늘까지의 날짜로 정하세요.');
        var r = ensure(fid, deptId), was = progressOf(f, deptId);
        if (r.draft) { r.parts = r.draft; r.draft = null; }
        r.ver = f.ver; r.checkDate = checkDate; delete r.sample;
        r.submittedAt = nowTs(); r.submittedBy = me().name || ''; r.submittedByUid = me().uid || '';
        r.round = was === '반려' ? (r.round || 1) + 1 : (r.round || 1);   /* 차수는 반려된 뒤 다시 낼 때만 오른다 */
        if (was === '미제출') r.submitUids = [];
        if (r.submitUids.indexOf(me().uid) === -1) r.submitUids.push(me().uid);
        r.confirm = { state: 'WAIT', by: '', at: '', reason: '' };
        touch(r); log(r, was === '확인 대기' ? '제출 고침' : was === '반려' ? '다시 제출(' + r.round + '차)' : '제출');
        flush(); ntfSubmit(f, deptId);
        return OK;
    }
    /* [제출 고치기] — 고치는 값은 따로 두고 다시 [제출]해야 반영된다 */
    function beginEdit(fid, deptId) {
        var f = form(fid);
        if (!f || !C().canSubmit(deptId)) return no('점검표 작성·제출은 그 부서 담당자가 합니다.');
        if (lockOf(f)) return no(LOCK_MSG);
        if (progressOf(f, deptId) !== '확인 대기') return no('검토를 기다리는 제출만 고칠 수 있습니다.');
        var r = resp(fid, deptId); if (!r.draft) r.draft = clone(r.parts);
        touch(r); log(r, '제출 고치기 시작'); flush(); return OK;
    }
    function dropEdit(fid, deptId) {
        var f = form(fid), g = writable(f, deptId); if (!g.ok) return g;
        var r = resp(fid, deptId); if (!r || !r.draft) return no('고치던 내용이 없습니다.');
        r.draft = null; log(r, '고치기 그만둠'); flush(); return OK;
    }
    function unsubmit(fid, deptId) {
        var f = form(fid);
        if (!f || !C().canSubmit(deptId)) return no('점검표 작성·제출은 그 부서 담당자가 합니다.');
        if (lockOf(f)) return no(LOCK_MSG);
        if (progressOf(f, deptId) !== '확인 대기') return no('검토를 기다리는 제출만 취소할 수 있습니다.');
        var r = resp(fid, deptId);
        r.draft = null; r.submittedAt = ''; r.submittedBy = ''; r.submittedByUid = ''; r.confirm = null; r.submitUids = [];
        touch(r); log(r, '제출 취소'); flush(); return OK;
    }

    /* ================= 검토 ================= */
    function reviewGate(f, deptId) {
        if (!f || !C().canReviewer()) return no('검토는 재난안전과 담당자·팀장이 합니다.');
        if (lockOf(f)) return no(LOCK_MSG);
        var r = resp(f.id, deptId);
        if (r && (r.submittedByUid === me().uid || (r.submitUids || []).indexOf(me().uid) !== -1)) return no('본인이 낸 응답은 다른 담당자나 팀장이 검토합니다.', { self: true });
        return OK;
    }
    function canReview(f, deptId) { return reviewGate(f, deptId).ok; }
    function approve(fid, deptId) {
        var f = form(fid), g = reviewGate(f, deptId); if (!g.ok) return g;
        if (progressOf(f, deptId) !== '확인 대기') return no('확인 대기 상태가 아닙니다.');
        var r = resp(fid, deptId); r.draft = null;
        r.confirm = { state: 'OK', by: me().name || '', byUid: me().uid || '', at: nowTs(), reason: '' };
        log(r, '승인'); flush(); return OK;
    }
    function giveBack(fid, deptId, reason) {
        var f = form(fid), g = reviewGate(f, deptId); if (!g.ok) return g;
        if (progressOf(f, deptId) !== '확인 대기') return no('확인 대기 상태가 아닙니다.');
        reason = String(reason || '').trim(); if (!reason) return no('반려 사유를 적어 주세요.');
        var r = resp(fid, deptId);
        r.confirm = { state: 'RETURNED', by: me().name || '', at: nowTs(), reason: reason };
        log(r, '반려', reason); flush(); ntfReturn(f, deptId, reason); return OK;
    }
    function unconfirm(fid, deptId, reason) {
        var f = form(fid), g = reviewGate(f, deptId); if (!g.ok) return g;
        if (progressOf(f, deptId) !== '확인 완료') return no('확인 완료 상태가 아닙니다.');
        reason = String(reason || '').trim(); if (!reason) return no('확인을 취소하는 사유를 적어 주세요.');
        var r = resp(fid, deptId); r.confirm = { state: 'WAIT', by: '', at: '', reason: '' };
        log(r, '확인 취소', reason); flush(); return OK;
    }
    function canRemind(f, deptId) {
        if (!f || !f.dist || lockOf(f)) return false;
        var p = progressOf(f, deptId);
        return (p === '미제출' || p === '반려') && C().canRemindRow(deptId) && (!R() || !R().inScope || R().inScope(deptId));
    }
    function reminds(f, deptId) { return (f.reminds || {})[deptId] || []; }
    function contact(deptId) { var A = global.DYADM; return A && A.deptContacts ? A.deptContacts(deptId) : { people: [], kind: 'none' }; }
    function contactText(deptId) { var A = global.DYADM; return A && A.contactText ? A.contactText(deptId) : '부서 담당자'; }
    function remind(fid, deptId) {
        var f = form(fid); if (!canRemind(f, deptId)) return no('독촉할 수 없습니다 — 미제출·반려 부서에 재난안전과와 그 부서장이 보냅니다.');
        var to = contact(deptId).people.map(function (x) { return x.uid; }).filter(Boolean);
        var what = progressOf(f, deptId) === '반려' ? '반려 재제출 독촉' : '작성·제출 독촉';
        (f.reminds[deptId] = f.reminds[deptId] || []).push({ at: nowTs(), by: R().actorLabel(), to: contactText(deptId), what: what });
        flush();
        if (to.length) push(to, short(f) + ' ' + what + ' (기한 ' + f.dist.due + ')', deptHref(f, deptId));
        return { ok: true, received: to.length > 0, what: what };
    }

    /* ================= 총괄 점검표(재난안전과) ================= */
    function ownerOf(f) { return load().owner[f.id] || { answers: {}, doneAt: '', doneBy: '' }; }
    function ownerGate(f) {
        if (!f || !f.dist) return no('배포되지 않은 점검표입니다.');
        if (!isOwner()) return no('총괄 점검표는 재난안전과 담당자가 작성합니다.');
        if (lockOf(f)) return no(LOCK_MSG);
        return OK;
    }
    function ownerWritable(f) { var g = ownerGate(f); return !g.ok ? g : ownerOf(f).doneAt ? no('작성을 마친 총괄 점검표입니다 — [다시 열기]로 고칩니다.') : OK; }
    function setOwner(fid, code, itemId, patch) {
        var f = form(fid), g = ownerWritable(f); if (!g.ok) return g;
        var p = partOf(f, code); if (!p || p.audience !== 'owner') return no('서식을 찾지 못했습니다.');
        var hit = findLive(p, itemId); if (!hit) return no('문항을 찾지 못했습니다.');
        if ('files' in patch && !hit.it.attach) return no('파일을 받지 않는 문항입니다.');
        var d = load(), o = d.owner[fid] = d.owner[fid] || { answers: {}, doneAt: '', doneBy: '' };
        var r = applyAns(o, hit, patch); if (!r.ok) return r;
        o.editedBy = me().name; o.editedAt = nowTs();
        if ('v' in patch || 'files' in patch) flush(); else soft();
        return OK;
    }
    function ownerCounts(f) {
        var o = ownerOf(f), t = { total: 0, answered: 0, un: 0, Y: 0, N: 0, NA: 0, G: 0, M: 0, B: 0 }, ref = o.doneAt ? o.doneAt.slice(0, 10) : today();
        liveParts(f, 'owner').forEach(function (p) { var x = tally(p, o, ref); Object.keys(t).forEach(function (k) { t[k] += x[k]; }); });
        return t;
    }
    function ownerDone(fid) {
        var f = form(fid), g = ownerWritable(f); if (!g.ok) return g;
        var c = ownerCounts(f); if (c.un) return no('답하지 않은 문항이 ' + c.un + '개 있습니다.');
        var o = load().owner[fid]; o.doneAt = nowTs(); o.doneBy = me().name || ''; o.doneByUid = me().uid || ''; flush(); return OK;
    }
    function ownerReopen(fid) {
        var f = form(fid), g = ownerGate(f); if (!g.ok) return g;
        var o = load().owner[fid]; if (!o || !o.doneAt) return no('작성을 마치지 않았습니다.');
        o.doneAt = ''; o.doneBy = ''; flush(); return OK;
    }

    /* ================= 집계 ================= */
    function summary(f) {
        var s = { total: 0, submitted: 0, ok: 0, wait: 0, returned: 0, none: 0, miss: 0 };
        (f.dist ? f.dist.targets : []).forEach(function (d) {
            s.total++;
            var p = progressOf(f, d);
            if (p === '미제출') { s.none++; return; }
            s.submitted++;
            if (p === '확인 완료') s.ok++; else if (p === '반려') s.returned++; else s.wait++;
            var c = counts(f, d); if (c.N || c.B) s.miss++;
        });
        return s;
    }
    /* 문항별 — 제출한 응답의 작성 단위만 센다(작성 중인 답은 세지 않는다) */
    function itemStats(f) {
        var out = [], R0 = R();
        var ds = f.dist.targets.filter(function (d) { return progressOf(f, d) !== '미제출' && (!R0 || !R0.inScope || R0.inScope(d)); });
        liveParts(f, 'dept').forEach(function (p) { p.sections.forEach(function (s) { s.items.forEach(function (it) {
            var row = { part: p, sec: s, item: it, n: 0, Y: 0, N: 0, NA: 0, G: 0, M: 0, B: 0, bad: [], na: [], who: { Y: [], N: [], NA: [], G: [], M: [], B: [] } };
            ds.forEach(function (d) { unitsOf(p, shown(f, d)).forEach(function (u) {
                var a = (u.answers || {})[it.id]; if (!a || !a.v) return;
                row.n++; row[a.v]++;
                var e = { dept: d, unit: unitName(p, u), a: a };
                row.who[a.v].push(e);
                if (a.v === 'N' || a.v === 'B') row.bad.push(e);
                if (a.v === 'NA') row.na.push(e);
            }); });
            out.push(row);
        }); }); });
        return out;
    }
    function zero() { return { n: 0, Y: 0, N: 0, NA: 0, G: 0, M: 0, B: 0 }; }
    function addTo(o, x) { Object.keys(zero()).forEach(function (k) { o[k] += x[k] || 0; }); return o; }
    /* 구역별 — 문항별 집계를 더한 값이다(따로 세지 않는다) */
    function sectionStats(f, stats) {
        var out = [], by = {};
        (stats || itemStats(f)).forEach(function (r) {
            var k = r.part.code + '|' + r.sec.sid;
            if (!by[k]) { by[k] = Object.assign({ part: r.part, sec: r.sec, items: 0, deptN: {} }, zero()); out.push(by[k]); }
            by[k].items++; addTo(by[k], r);
            ['Y', 'N', 'NA', 'G', 'M', 'B'].forEach(function (v) { r.who[v].forEach(function (e) {
                var d = by[k].deptN[e.dept] = by[k].deptN[e.dept] || zero(); d.n++; d[v]++;
            }); });
        });
        return out;
    }
    /* 한 부서 응답 — 작성 단위 × 구역의 답 줄(요약 그림과 지면이 같은 차례) */
    function answerMap(f, deptId, draft) {
        var parts = shown(f, deptId, draft), out = [];
        liveParts(f, 'dept').forEach(function (p) {
            if (box(parts, p.code).none) { out.push({ part: p, none: box(parts, p.code).none.reason, rows: [] }); return; }
            unitsOf(p, parts).forEach(function (u) {
                out.push({ part: p, uid: u.uid, unit: unitName(p, u), rows: p.sections.map(function (s) {
                    var o = Object.assign({ sec: s, cells: [] }, zero());
                    s.items.forEach(function (it) { var a = (u.answers || {})[it.id], v = a && a.v || ''; o.cells.push({ item: it, v: v }); if (v) { o.n++; o[v]++; } });
                    return o;
                }) });
            });
        });
        return out;
    }
    function unitName(p, u) { return p.unit === 'dept' ? '' : ((u.info || {}).name || ''); }
    /* 한 부서 응답에서 꼭 볼 것 — kinds 에 든 답만 */
    function pick(f, deptId, kinds, draft) {
        var out = [], parts = shown(f, deptId, draft);
        liveParts(f, 'dept').forEach(function (p) { unitsOf(p, parts).forEach(function (u) { p.sections.forEach(function (s) { s.items.forEach(function (it) {
            var a = (u.answers || {})[it.id];
            if (a && kinds.indexOf(a.v) !== -1) out.push({ part: p, unit: unitName(p, u), uid: u.uid, sec: s, item: it, a: a });
        }); }); }); });
        return out;
    }
    function nones(f, deptId) {
        var parts = shown(f, deptId), rows = contractRows(f, deptId);
        return liveParts(f, 'dept').filter(function (p) { return box(parts, p.code).none; }).map(function (p) {
            return { part: p, reason: box(parts, p.code).none.reason, contracts: p.unit === 'contract' && rows ? rows.length : 0 };
        });
    }

    /* ================= 마감 ================= */
    function closeReady(f) {
        if (!f || !f.dist || lockOf(f)) return '';
        var s = summary(f);
        if (s.total && s.ok === s.total) return '전 부서 확인 완료 — 마감 보고 차례';
        return today() > f.dist.due ? '기한 경과 — 마감 보고 차례' : '';
    }
    function closeTitle(f) { return periodLabel(f.period) + ' ' + AXIS[f.axis] + ' 의무이행 점검 결과 (보고)'; }
    function closeForm(fid, docNo) {
        var f = form(fid); if (!f || !isOwner()) return no('반기 마감 보고는 재난안전과 담당자가 합니다.');
        if (!f.dist) return no('배포되지 않은 점검표입니다.');
        if (lockOf(f)) return no('마감 보고는 이미 온나라로 보냈습니다.');
        if (f.closed) (f.closedLog = f.closedLog || []).push(f.closed);   /* 반려·반송된 앞 기록은 지우지 않는다 */
        f.closed = { at: today(), status: '기안함 전송', by: me().name || '', byUid: me().uid || '', docNo: docNo, title: closeTitle(f), apprDate: '' };
        flush(); return OK;
    }
    /* 온나라 연계 회신이 부르는 자리 — 사람이 옮겨 적는 수단은 화면에 두지 않는다.
       what: 'dist'(시달 공문) | 'close'(마감 보고) */
    function receive(fid, what, o) {
        var f = form(fid); if (!f) return no('점검표를 찾지 못했습니다.');
        if (['결재중', '결재완료', '반려', '반송'].indexOf(o.status) === -1) return no('모르는 회신입니다.');
        var t = what === 'dist' ? lastDoc(f) : f.closed; if (!t) return no('보낸 공문이 없습니다.');
        t.status = o.status;
        if (o.status === '결재완료') { t.apprDate = o.date || today(); t.prodNo = o.no || ''; }
        if (o.reason) t.reason = o.reason;
        flush();
        if ((o.status === '반려' || o.status === '반송') && t.byUid)
            push([t.byUid], short(f) + (what === 'dist' ? ' 시달 공문 ' : ' 마감 보고 ') + o.status + (o.reason ? ' — ' + o.reason : ''), 'sbm-survey.html?form=' + f.id + '&tab=' + (what === 'dist' ? 'dist' : 'answers'));
        return OK;
    }

    /* ================= 알림 ================= */
    function short(f) { return periodLabel(f.period).replace('년', '') + ' ' + AXIS[f.axis] + ' 온라인 이행점검'; }
    function deptHref(f, d) { return 'sbm-survey.html?form=' + f.id + '&dept=' + d; }
    function push(uids, title, href) {
        var L = global.DYLayout;
        uids = uids.filter(function (x, i) { return x && uids.indexOf(x) === i; });
        if (!L || !L.ntfPush || !uids.length) return;
        L.ntfPush({ cat: 'compliance', catLabel: '이행', toUids: uids, title: title, href: href, work: 'my-work.html?cat=comply', basis: 'cse-5' });
    }
    function ntfDist(f, d) { push(C().workUids(d), short(f) + ' 자체점검 실시 통보 — 점검표가 배포되었습니다(기한 ' + f.dist.due + ')', deptHref(f, d)); }
    function ntfDue(f, d, from) { push(C().workUids(d), short(f) + ' 제출 기한이 ' + from.slice(5) + ' → ' + f.dist.due.slice(5) + ' 로 바뀌었습니다', deptHref(f, d)); }
    function ntfSubmit(f, d) { push(C().reviewerUids(), deptName(d) + ' ' + short(f) + ' 결과 제출 — 검토 요청', deptHref(f, d)); }
    function ntfReturn(f, d, why) {
        var r = resp(f.id, d), c = contact(d);
        push((r.submitUids || []).concat([r.submittedByUid], c.kind === 'staff' ? C().workUids(d) : []), short(f) + ' 반려 — ' + why, deptHref(f, d));
    }

    /* ================= 증빙 파일 ================= */
    var FMEM = {};
    function fstore() { try { return JSON.parse(global.sessionStorage.getItem(FKEY) || '{}'); } catch (e) { return {}; } }
    function keep(it) {
        var id = 'SF' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), f = it && (it.file || it._f);
        if (f) {
            FMEM[id] = f;
            if (f.size <= 1024 * 1024 && global.FileReader) {
                var r = new FileReader();
                r.onload = function () { try { var s = fstore(); s[id] = r.result; global.sessionStorage.setItem(FKEY, JSON.stringify(s)); } catch (e) { /* 용량 초과 — 메모리로만 */ } };
                r.readAsDataURL(f);
            }
        }
        return { name: it.name, size: it.size || null, fid: f ? id : '' };
    }
    function openFile(fid, name) {
        if (!fid) { V().toast('예시 자료라 내려받을 파일이 없습니다.'); return; }
        var f = FMEM[fid]; if (f) { V().download(name || f.name, f); return; }
        var d = fstore()[fid];
        if (!d) { V().toast('이 브라우저에 파일이 남아 있지 않습니다 — 1MB가 넘는 파일은 다시 올려야 내려받을 수 있습니다.'); return; }
        fetch(d).then(function (r) { return r.blob(); }).then(function (b) { V().download(name || 'file', b); }).catch(function () { V().toast('파일을 열지 못했습니다.'); });
    }

    /* ================= 예시 자료 =================
     * «전부 이행 + 지정한 문항만 다른 답»을 함수로 만든다. 날짜는 오늘에서 파생한다.
     * 물순환사업소·재난안전과는 비워 둔다 — 직접 써 볼 자리다. */
    function seed() {
        var T = today(), period = '2026-H2', at = addDays(T, -7), due = addDays(T, 17);
        var f = newForm(period, 'industrial', template('industrial'), defaultTitle(period, 'industrial'), '박안전', at + ' 09:20');
        var all = allDepts();
        f.savedAt = at + ' 10:05'; f.versions[1] = clone(f.parts);
        var note = DEFAULT_NOTE;
        f.dist = { at: at, by: '박안전', due: due, targets: all, note: note, changedAt: '', docs: [{
            sid: '재난안전과-4502-0', no: '재난안전과-4502', at: at, status: '결재완료', prodNo: '재난안전과-4507', apprDate: addDays(at, 1),
            docType: '외부발송', to: '수신자 참조', title: periodLabel(period) + ' 중대산업재해 이행사항 자체점검 실시 통보', body: docBody(f, { targets: all, due: due, note: note }),
            attach: [], annex: true, basis: [], recipients: all.slice(), targets: all.slice(), line: [], lineText: '', by: '박안전', byUid: 'u_jjt2', dept: '재난안전과' }] };
        var P = {}; f.parts.forEach(function (p) { P[p.code] = p; });
        function fill(code, over, limit) {
            var a = {}, n = 0;
            P[code].sections.forEach(function (s) { s.items.forEach(function (it) { if (limit != null && n >= limit) return; n++; a[it.id] = { v: scaleOf(s)[0] }; }); });
            Object.keys(over || {}).forEach(function (k) { if (a[k]) a[k] = over[k]; });
            return a;
        }
        function na(ids, why) { var o = {}; ids.forEach(function (id) { o[id] = { v: 'NA', reason: why }; }); return o; }
        function secIds(code, i) { return P[code].sections[i].items.map(function (x) { return x.id; }); }
        function u(i, info, answers, ref) { return { uid: 'U' + i, src: ref ? 'contract' : 'manual', ref: ref || '', info: info, answers: answers }; }
        function site(name, duty, sup, w) { return { name: name, duty: duty, sup: sup, w1: w[0], w2: w[1], w3: 0, w4: 0, a1: 0, a2: 0, a3: 0, a4: 0 }; }
        function con(kind, co, name, term, place) { return { kind: kind, co: co, name: name, term: term, place: place }; }
        function rec(parts, o) { return Object.assign(blank(), { parts: parts, sample: true }, o); }
        function sub(day, t, who, uid) { var x = addDays(T, day) + ' ' + t; return { checkDate: addDays(T, day), submittedAt: x, submittedBy: who, submittedByUid: uid, submitUids: [uid], editedBy: who, editedAt: x, round: 1 }; }
        var D = function (answers) { return { units: [{ uid: 'D', src: 'dept', ref: '', info: {}, answers: answers }] }; };
        var resp = {}, K = function (d) { return f.id + '|' + d; };
        var naEvt = '올해 해당 사실이 발생하지 않음';

        var envS = sub(-4, '15:20', '정환경', 'u_env2');
        resp[K('env')] = rec({
            IND1: D(fill('IND1')),
            IND2: { last: 1, units: [u(1, site('자원순환센터', '생활폐기물 선별·반출', '차환경', [6, 4]), fill('IND2'))] },
            IND3: { last: 1, units: [u(1, con('용역', '(예시)녹색환경', '자원순환센터 시설 점검 용역', '2026-07-01 ~ 2026-12-31', '담양군 자원순환센터'), fill('IND3'))] }
        }, Object.assign(envS, { confirm: { state: 'OK', by: '박안전', byUid: 'u_jjt2', at: addDays(T, -3) + ' 10:10', reason: '' },
            log: [{ at: envS.submittedAt, by: '환경과 정환경', what: '제출', note: '' }, { at: addDays(T, -3) + ' 10:10', by: '재난안전과 박안전', what: '승인', note: '' }] }));

        var conS = sub(-3, '16:40', '박현장', 'u_con2');
        var c3 = secIds('IND2', 4), over = na(secIds('IND2', 11), naEvt);
        over[c3[1]] = { v: 'N', reason: '도로보수 작업장 개선조치 2건 중 1건을 기한까지 마치지 못함', plan: '배수로 덮개 교체 공사를 발주하고 완료 사진을 등록', owner: '김도현', due: addDays(T, 40) };
        var cOver = {}; cOver[secIds('IND3', 1)[0]] = { v: 'N', reason: '착공 전 수급인 안전보건 수준 평가표를 작성하지 않음', plan: '수급인 평가표를 작성해 계약 서류에 붙임', owner: '박현장', due: addDays(T, 20) };
        resp[K('construct')] = rec({
            IND1: D(fill('IND1')),
            IND2: { last: 1, units: [u(1, site('도로보수 현장사무소', '군도·농어촌도로 보수', '이건설', [5, 8]), fill('IND2', over))] },
            IND3: { last: 2, units: [u(1, con('공사', '(예시)군도건설', '군도 5호선 정비공사', '2026-03-02 ~ 2026-10-30', '군도 5호선'), fill('IND3', cOver), 'M-1'),
                u(2, con('용역', '(예시)도로기술단', '위험도로 구조개선 실시설계 용역', '2026-08-03 ~ 2026-12-18', '금성면 일원'), fill('IND3', na(secIds('IND3', 4), '현장 작업이 없는 설계 용역임')))] }
        }, Object.assign(conS, { confirm: { state: 'WAIT', by: '', at: '', reason: '' }, log: [{ at: conS.submittedAt, by: '건설과 박현장', what: '제출', note: '' }] }));

        var facS = sub(-4, '11:05', '한담당', 'u_fac2'), m3 = secIds('IND2', 5), fo = na(secIds('IND2', 11), naEvt);
        var why = '붙임2 3-3 방호조치 미이행의 조치계획이 구체적이지 않습니다 — 교체할 장비와 담당 업체를 적어 다시 제출해 주세요.';
        fo[m3[2]] = { v: 'N', reason: '예초기 날접촉 예방장치 1대 파손', plan: '교체 예정', owner: '한담당', due: addDays(T, 30) };
        resp[K('facility')] = rec({
            IND1: D(fill('IND1')),
            IND2: { last: 2, units: [u(1, site('담양종합체육관', '시설 관리·청소', '임시설', [4, 3]), fill('IND2', fo)), u(2, site('공설운동장', '잔디 관리·예초', '임시설', [2, 4]), fill('IND2', na(secIds('IND2', 11), naEvt)))] },
            IND3: { units: [], none: { reason: '이번 반기에 새로 발주하거나 진행 중인 도급·용역·위탁이 없음' } }
        }, Object.assign(facS, { confirm: { state: 'RETURNED', by: '박안전', at: addDays(T, -3) + ' 14:30', reason: why },
            log: [{ at: facS.submittedAt, by: '공공시설사업소 한담당', what: '제출', note: '' }, { at: addDays(T, -3) + ' 14:30', by: '재난안전과 박안전', what: '반려', note: why }] }));

        resp[K('culture')] = rec({
            IND1: D(fill('IND1')),
            IND2: { last: 1, units: [u(1, site('담빛예술창고', '전시 시설 관리', '', [2, 2]), fill('IND2', {}, 20))] }
        }, { editedBy: '한지훈', editedAt: addDays(T, -1) + ' 17:25' });

        var owner = {}; owner[f.id] = { answers: fill('IND0', {}, 12), doneAt: '', doneBy: '', editedBy: '박안전', editedAt: addDays(T, -1) + ' 11:40' };
        return { forms: [f], resp: resp, owner: owner };
    }
    var DEFAULT_NOTE = '문항마다 이행·미이행·해당없음을 골라 주세요. 미이행은 조치계획을, 해당없음은 사유를 적습니다. 증빙 사진·파일은 필요할 때만 붙입니다.';
    function docChips(f, src) {
        var per = periodLabel(f.period), ax = AXIS[f.axis];
        return [
            { label: '실시 안내', text: '1. ' + per + ' ' + ax + ' 예방을 위한 안전·보건 확보의무 이행사항 자체점검을 아래와 같이 실시하오니, 부서별로 점검표를 작성하여 기한 내 제출하여 주시기 바랍니다.' },
            { label: '점검 개요', text: '  가. 점검 대상: 붙임 별지의 ' + src.targets.length + '개 부서\n  나. 제출 기한: ' + src.due + '\n  다. 제출 방법: 중대재해 통합관리시스템 › 안전보건관리체계 › 온라인 이행점검에서 문항에 답해 제출' },
            { label: '미이행 작성 안내', text: '  라. 이행되지 않은 문항은 사유와 조치계획(내용·담당·기한)을 함께 적어 제출' }
        ].concat(src.note ? [{ label: '배포 안내 문구', text: '  마. ' + src.note }] : []);
    }
    function docBody(f, src) { return docChips(f, src).map(function (x) { return x.text; }).join('\n'); }

    global.DYSV = {
        AXIS: AXIS, ANS: ANS, LOCK_MSG: LOCK_MSG, DEFAULT_NOTE: DEFAULT_NOTE, scaleOf: scaleOf, scaleKind: function (s) { return scaleOf(s)[0]; },
        periodLabel: periodLabel, periodStart: periodStart, periodEnd: periodEnd, defaultTitle: defaultTitle, defaultDue: defaultDue, addDays: addDays, deptName: deptName,
        forms: forms, form: form, stateOf: stateOf, lockOf: lockOf, partsOf: partsOf, liveParts: liveParts, partCount: partCount, itemCounts: itemCounts, countText: countText,
        canSeeForm: canSeeForm, isTarget: isTarget, isOwner: isOwner, canEdit: canEdit, editGate: editGate, flush: flush,
        create: create, setItem: setItem, addItem: addItem, delItem: delItem, moveItem: moveItem, setSection: setSection, addSection: addSection, delSection: delSection, moveSection: moveSection,
        setPart: setPart, addPart: addPart, delPart: delPart, findItem: findItem, findSec: findSec,
        distIssue: distIssue, setPending: setPending, dropPending: dropPending, sent: sent, canResend: canResend, lastDoc: lastDoc, updateDist: updateDist, docChips: docChips, docBody: docBody,
        resp: resp, progressOf: progressOf, submitted: submitted, isLate: isLate, resultOf: resultOf, counts: counts, tally: tally, missing: missing, writable: writable,
        shown: shown, box: box, unitsOf: unitsOf, unitName: unitName, setAnswer: setAnswer, addUnit: addUnit, setUnit: setUnit, delUnit: delUnit, setNone: setNone, copyUnit: copyUnit,
        contractRows: contractRows, submitIssues: submitIssues, submit: submit, beginEdit: beginEdit, dropEdit: dropEdit, unsubmit: unsubmit,
        reviewGate: reviewGate, canReview: canReview, approve: approve, giveBack: giveBack, unconfirm: unconfirm, canRemind: canRemind, reminds: reminds, contactText: contactText, remind: remind,
        ownerOf: ownerOf, ownerGate: ownerGate, ownerWritable: ownerWritable, setOwner: setOwner, ownerCounts: ownerCounts, ownerDone: ownerDone, ownerReopen: ownerReopen,
        summary: summary, itemStats: itemStats, sectionStats: sectionStats, answerMap: answerMap, pick: pick, nones: nones, closeReady: closeReady, closeTitle: closeTitle, closeForm: closeForm, receive: receive,
        keep: keep, openFile: openFile, reset: reset
    };
})(window);
