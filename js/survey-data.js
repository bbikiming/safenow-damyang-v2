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

    var SKEY = 'dy-survey-v2';        /* 시드를 바꾸면 올린다 */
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
    /* 작성 단위 — 서식이 무엇마다 한 부인가. src 는 고를 수 있는 원천 자료의 이름(없으면 직접 적는다) */
    var UNITS = {
        site: { label: '사업장', per: '현업업무(사업장)별', cnt: 'sites', name: '사업장 이름을 적어 주세요.', ph: '(사업장)', none: '우리 부서는 현업업무(사업장)가 없습니다', ask: '우리 부서의 현업업무(사업장)를 적어 주세요. 사업장마다 한 부씩 작성합니다.', src: '' },
        contract: { label: '계약', per: '발주 건별', cnt: 'contracts', name: '사업명을 적어 주세요.', ph: '(계약)', none: '이번 반기 발주한 도급·용역·위탁이 없습니다', ask: '이번 반기 우리 부서가 발주한 도급·용역·위탁을 골라 주세요. 계약마다 한 부씩 작성합니다.', src: '도급관리의 우리 부서 계약' },
        facility: { label: '시설', per: '시설별', cnt: 'facilities', name: '시설 이름을 적어 주세요.', ph: '(시설)', none: '우리 부서가 관리하는 공중이용시설이 없습니다', ask: '우리 부서가 관리하는 공중이용시설을 정해 주세요. 시설마다 한 부씩 작성합니다.', src: '시설물 대장의 우리 부서 시설' },
        material: { label: '품목', per: '품목별', cnt: 'materials', name: '원료·제조물 이름을 적어 주세요.', ph: '(품목)', none: '우리 부서가 다루는 원료·제조물이 없습니다', ask: '우리 부서가 생산·제조·판매·유통하는 원료·제조물을 정해 주세요. 품목마다 한 부씩 작성합니다.', src: '원료·제조물 대장의 우리 부서 품목' }
    };
    function unitOf(p) { return UNITS[p.unit] || null; }
    /* 이 점검표에 있는 작성 단위 — 표의 칸과 문구가 이 차례를 쓴다 */
    function unitKinds(f) { var o = []; liveParts(f, 'dept').forEach(function (p) { if (UNITS[p.unit] && o.indexOf(p.unit) === -1) o.push(p.unit); }); return o.map(function (k) { return Object.assign({ k: k }, UNITS[k]); }); }
    /* 답 코드 — 저장은 코드, 문구는 화면 */
    var ANS = { Y: '이행', N: '미이행', NA: '해당없음', G: '양호', M: '보통', B: '미흡' };
    /* ── 문항 유형 (2026-12-01) ──
     * 판정 유형(check·grade)만 이행 결과를 정한다. 나머지는 «값»이고 결과·이행 수에 들지 않는다.
     * 전달 양식 문항은 유형을 저장하지 않고 구역의 응답 방식을 따른다 — 유형을 고를 수 있는 것은 더한 문항뿐이다.
     * 사진·파일 문항은 언제나 선택이다(첨부를 필수로 하지 않는다). */
    var TYPES = [
        { k: 'check', g: '점검', label: '이행 점검', desc: '이행 · 미이행 · 해당없음', judge: true },
        { k: 'grade', g: '점검', label: '평가', desc: '양호 · 보통 · 미흡', judge: true },
        { k: 'single', g: '선택', label: '하나 선택', desc: '보기에서 하나만 고릅니다', opt: true },
        { k: 'multi', g: '선택', label: '여러 개 선택', desc: '보기에서 여러 개를 고릅니다', opt: true },
        { k: 'text', g: '입력', label: '짧은 글', desc: '한 줄로 적습니다' },
        { k: 'long', g: '입력', label: '긴 글', desc: '여러 줄로 적습니다' },
        { k: 'number', g: '입력', label: '숫자', desc: '인원 · 건수 · 금액' },
        { k: 'date', g: '입력', label: '날짜', desc: '달력에서 고릅니다' },
        { k: 'photo', g: '첨부', label: '사진', desc: '사진을 올립니다', file: 'image' },
        { k: 'file', g: '첨부', label: '파일', desc: '문서 · 사진 파일을 올립니다', file: 'general' }
    ];
    function typeInfo(k) { return TYPES.filter(function (t) { return t.k === k; })[0] || null; }
    function typeOf(sec, it) { return it && it.type && typeInfo(it.type) ? it.type : sec.scale && sec.scale[0] === '양호' ? 'grade' : 'check'; }
    function isJudge(sec, it) { return !!typeInfo(typeOf(sec, it)).judge; }
    function scaleOf(sec, it) { return typeOf(sec, it) === 'grade' ? ['G', 'M', 'B'] : typeOf(sec, it) === 'check' ? ['Y', 'N', 'NA'] : []; }
    function isReq(sec, it) { var t = typeInfo(typeOf(sec, it)); return t.judge ? true : t.file ? false : it.req !== false; }
    /* 판정 문항에 곁들이는 증빙 — '' | 'image' | 'file' (옛 값 true 는 파일) */
    function attachOf(it) { return it.attach === true ? 'file' : it.attach === 'image' || it.attach === 'file' ? it.attach : ''; }
    function fileKind(sec, it) { var t = typeInfo(typeOf(sec, it)); return t.file ? t.file : attachOf(it) === 'image' ? 'image' : attachOf(it) ? 'general' : ''; }
    function hasVal(sec, it, a) {
        var t = typeOf(sec, it); if (!a) return false;
        if (typeInfo(t).file) return !!(a.files || []).length;
        return t === 'multi' ? !!(a.val || []).length : a.val != null && String(a.val).trim() !== '';
    }
    /* 사람이 읽는 값 */
    function valText(sec, it, a) {
        if (!hasVal(sec, it, a)) return '';
        var t = typeOf(sec, it), lab = function (id) { var o = (it.options || []).filter(function (x) { return x.id === id; })[0]; return o ? o.label : ''; };
        if (t === 'single') return lab(a.val);
        if (t === 'multi') return a.val.map(lab).filter(Boolean).join(', ');
        if (t === 'number') return Number(a.val).toLocaleString('ko-KR') + (it.unit ? ' ' + it.unit : '');
        return typeInfo(t).file ? a.files.map(function (f) { return f.name; }).join(', ') : String(a.val);
    }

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
        db = null; FMEM = {}; UNDO = {};
        try {
            [SKEY, FKEY, 'dy-svydoc-seq', 'dy-svyclose-seq', 'dy-svyext-seq', 'dy-svyact-seq'].forEach(function (k) { global.sessionStorage.removeItem(k); });
            var NK = 'dy-ntf-dyn-v1', dyn = JSON.parse(global.sessionStorage.getItem(NK) || '[]');
            global.sessionStorage.setItem(NK, JSON.stringify(dyn.filter(function (n) { return !/^sbm-survey\.html/.test(n.href || ''); })));
        } catch (e) {}
        load();
    }

    /* ================= 점검표 읽기 ================= */
    function forms() { return load().forms.slice().sort(function (a, b) { return a.period < b.period ? 1 : a.period > b.period ? -1 : 0; }); }
    function form(id) { return load().forms.filter(function (f) { return f.id === id; })[0] || null; }
    function lockOf(f) { var c = f && f.closed; return c && (c.status === '기안함 전송' || c.status === '결재중' || c.status === '결재완료') ? c.status : ''; }
    /* ── 마감 뒤 추가 제출 (2단계, 2026-12-01) ──
     * 본 보고가 결재완료된 뒤, 보고할 때 «미제출»이던 부서만 다시 연다. 그 부서를 담은 추가 보고를 보내면 다시 잠근다.
     * 본 보고의 붙임과 수는 얼려 두었으므로 바뀌지 않는다. */
    function live(st) { return st === '기안함 전송' || st === '결재중' || st === '결재완료'; }
    function extOf(f, d) { return (f.exts || []).filter(function (x) { return live(x.status) && x.covers.indexOf(d) !== -1; })[0] || null; }
    function lateDepts(f) { return f && lockOf(f) === '결재완료' ? (f.closed.none || []).slice() : []; }
    function isLateDept(f, d) { return lateDepts(f).indexOf(d) !== -1; }
    /* 그 부서에 걸린 잠금 — 부서 축의 쓰기는 모두 이것을 본다 */
    function lockFor(f, d) { var l = lockOf(f); if (!l || !isLateDept(f, d)) return l; var x = extOf(f, d); return x ? x.status : ''; }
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
        var o = { dept: 0, site: 0, contract: 0, facility: 0, material: 0, one: 0, owner: 0, off: 0, all: 0 };
        liveParts(f).forEach(function (p) {
            var n = partCount(p);
            o.all += n;
            if (p.audience === 'owner') { o.owner += n; return; }
            o.dept += n;
            o[UNITS[p.unit] ? p.unit : 'one'] += n;
        });
        partsOf(f).forEach(function (p) { p.sections.forEach(function (s) { s.items.forEach(function (it) { if (!(p.on && s.on && it.on)) o.off++; }); }); });
        return o;
    }
    function countText(f, c) { c = c || itemCounts(f); return ['부서 문항 ' + c.dept + '개'].concat(unitKinds(f).map(function (u) { return u.label + '별 ' + c[u.k] + '개'; })).join(' · '); }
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
        var axis = o.axis || 'industrial'; if (!AXIS[axis]) return no('점검 종류를 고르세요.');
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
    /* 지우기 되돌리기 — 지운 직후 한 번만. 그 뒤에 무엇이든 고치면 거둔다(뒤의 고침까지 되돌리지 않게) */
    var UNDO = {};
    function mark(f, what) { UNDO[f.id] = { what: what, parts: clone(f.parts), fresh: true }; }
    function canUndo(fid) { return UNDO[fid] ? UNDO[fid].what : ''; }
    function undo(fid) {
        var f = form(fid), g = editGate(f); if (!g.ok) return g;
        var u = UNDO[fid]; if (!u) return no('되돌릴 것이 없습니다.');
        f.parts = u.parts; return stamp(f);
    }
    function stamp(f, quick) { if (UNDO[f.id] && UNDO[f.id].fresh) UNDO[f.id].fresh = false; else delete UNDO[f.id]; f.savedAt = nowTs(); if (quick) soft(); else flush(); return OK; }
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
        if ('on' in patch) h.it.on = !!patch.on;
        if ('attach' in patch) {
            if (['', 'image', 'file'].indexOf(patch.attach) === -1) return no('모르는 증빙 방식입니다.');
            if (!isJudge(h.s, h.it)) return no('증빙은 점검·평가 문항에만 곁들입니다.');
            h.it.attach = patch.attach;
        }
        if ('req' in patch) { if (isJudge(h.s, h.it) || typeInfo(typeOf(h.s, h.it)).file) return no('이 유형은 필수 여부를 바꾸지 않습니다.'); h.it.req = !!patch.req; }
        if ('unit' in patch) h.it.unit = String(patch.unit).trim().slice(0, 20);
        if ('type' in patch) {
            if (!h.it.custom) return no('전달 양식 문항의 유형은 바꾸지 않습니다 — 복제하면 바꿀 수 있습니다.');
            if (!typeInfo(patch.type)) return no('모르는 유형입니다.');
            setType(h.it, patch.type);
        }
        if ('options' in patch) {
            if (!typeInfo(typeOf(h.s, h.it)).opt) return no('보기가 없는 유형입니다.');
            if (!Array.isArray(patch.options) || patch.options.length > 30) return no('보기는 30개까지 둡니다.');
            h.it.options = patch.options.map(function (o) { return { id: o.id || uidOf('O'), label: String(o.label || '').slice(0, 200) }; });
        }
        return stamp(f, !('on' in patch || 'attach' in patch || 'type' in patch || 'req' in patch));
    }
    function setType(it, k) {
        it.type = k;
        if (typeInfo(k).opt && !(it.options || []).length) it.options = [{ id: uidOf('O'), label: '보기 1' }, { id: uidOf('O'), label: '보기 2' }];
        if (!typeInfo(k).judge) it.attach = '';
    }
    /* at 을 주면 그 자리에 넣는다. from 이면 그 문항을 바로 아래에 복제한다 */
    function addItem(fid, sid, from, type, at) {
        var f = form(fid), g = editGate(f); if (!g.ok) return g;
        var h = findSec(f, sid); if (!h) return no('구역을 찾지 못했습니다.');
        if (type && !typeInfo(type)) return no('모르는 유형입니다.');
        var base = from ? findItem(f, from) : null;
        var it = base ? clone(base.it) : { text: '제목 없는 문항', detail: [], basis: [], cycle: '', mark: '', local: false, attach: '' };
        it.id = uidOf('C'); it.custom = true; it.on = true; if (base) it.mark = '';
        setType(it, type || typeOf(h.s, base ? base.it : {}));
        h.s.items.splice(base ? base.i + 1 : at == null ? h.s.items.length : Math.max(0, Math.min(at, h.s.items.length)), 0, it);
        stamp(f); return { ok: true, id: it.id };
    }
    /* 배포 전에 고쳐야 할 문항 — 제목이 없거나 보기가 모자란 것 */
    function draftIssues(f) {
        var out = [];
        liveParts(f).forEach(function (p) { p.sections.forEach(function (s) { s.items.forEach(function (it) {
            if (it.custom && it.text === '제목 없는 문항') out.push({ code: p.code, id: it.id, why: '제목을 적어 주세요' });
            if (typeInfo(typeOf(s, it)).opt) {
                var l = (it.options || []).map(function (o) { return o.label.trim(); });
                if (l.length < 2 || l.some(function (x) { return !x; })) out.push({ code: p.code, id: it.id, why: '보기를 2개 이상 적어 주세요' });
                else if (l.some(function (x, i) { return l.indexOf(x) !== i; })) out.push({ code: p.code, id: it.id, why: '같은 보기가 있습니다' });
            }
        }); }); });
        return out;
    }
    /* 전달 양식 문항은 지울 수 없다 — 뺄 수만 있다(되살릴 수 있어야 한다) */
    function delItem(fid, id) {
        var f = form(fid), g = editGate(f); if (!g.ok) return g;
        var h = findItem(f, id); if (!h) return no('문항을 찾지 못했습니다.');
        if (!h.it.custom) return no('전달 양식 문항은 지우지 않고 뺍니다.');
        mark(f, '문항을 지웠습니다'); h.s.items.splice(h.i, 1); return stamp(f);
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
        mark(f, '구역을 지웠습니다'); h.p.sections.splice(h.si, 1); return stamp(f);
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
        mark(f, '서식을 지웠습니다'); f.parts = f.parts.filter(function (x) { return x.code !== code; }); return stamp(f);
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
        if (!f.dist && draftIssues(f).length) return '다 만들지 않은 문항이 ' + draftIssues(f).length + '개 있습니다 — 문항 탭에서 확인하세요.';
        return '';
    }
    /* ================= 점검표 지정 (2026-12-01) =================
     * 어느 부서가 어느 서식을 쓰는지 재난안전과가 정한다. 대상 부서 = 서식이 1개 이상 지정된 부서라 따로 저장하지 않고 지정에서 만든다.
     * 지정은 서식 단위다 — 부서마다 문항이 다르면 문항별 집계의 분모가 무너진다.
     * 지정 기록이 없는 옛 회차는 «모든 서식 지정»으로 읽는다. */
    function deptCodes(f) { return liveParts(f, 'dept').map(function (p) { return p.code; }); }
    /* 양식 이름이 «전 부서»인 서식 — 대상 부서라면 끌 수 없다 */
    function fixedPart(p) { return p.code === 'IND1' && !p.custom; }
    function codesIn(f, src, d) {
        var a = src && src.assign, all = deptCodes(f);
        if (!src || (src.targets || []).indexOf(d) === -1) return [];
        return a && a[d] ? all.filter(function (c) { return a[d].indexOf(c) !== -1; }) : all;
    }
    function assigned(f, d) { return codesIn(f, f && f.dist, d); }
    /* 그 부서가 쓰는 서식. 제출한 값을 볼 때는 **제출할 때의 지정**으로 본다 — 뒤에 더한 서식이 제출본을 미답으로 만들지 않게 */
    function partsFor(f, d, draft) {
        var r = f.dist && resp(f.id, d), c = !draft && r && r.submittedAt && r.codes ? r.codes : assigned(f, d);
        return liveParts(f, 'dept').filter(function (p) { return c.indexOf(p.code) !== -1; });
    }
    function deptPart(f, d, code) { return partsFor(f, d, true).filter(function (p) { return p.code === code; })[0] || null; }
    /* 저장할 모양으로 — 지정을 주지 않으면 대상 부서에 모든 서식 */
    function normDist(f, o) {
        var codes = deptCodes(f), a = {}, ds = allDepts();
        var fixed = liveParts(f, 'dept').filter(fixedPart).map(function (p) { return p.code; });
        if (o.assign) Object.keys(o.assign).forEach(function (d) { var l = o.assign[d] || []; if (l.length) a[d] = codes.filter(function (c) { return l.indexOf(c) !== -1 || fixed.indexOf(c) !== -1; }); });
        else (o.targets || []).forEach(function (d) { a[d] = codes.slice(); });
        var extra = Object.keys(a).filter(function (d) { return ds.indexOf(d) === -1; });
        var t = ds.filter(function (d) { return (a[d] || []).length; }).concat(extra), skip = {};
        ds.forEach(function (d) { if (t.indexOf(d) === -1 && o.skip && String(o.skip[d] || '').trim()) skip[d] = String(o.skip[d]).trim(); });
        return { due: o.due, note: String(o.note || ''), targets: t, assign: a, skip: skip, known: ds };
    }
    function workersOf(d) { var E = global.DYEDU; return E && E.rosterWorkers && E.isDutyWorker ? E.rosterWorkers().filter(function (w) { return w.deptId === d && E.isDutyWorker(w); }).length : null; }
    /* 지정의 근거 — 시스템은 보이기만 하고 지정은 사람이 한다. 부서 속성은 추정값이라 «확인»에만 쓴다 */
    function evidence(f, d, p, on) {
        var n, c;
        if (p.unit === 'site' && !p.custom) {
            n = workersOf(d); if (n == null) return { text: '', warn: '', base: false };
            var attr = !!((V().orgAttrs ? V().orgAttrs(d) : {}) || {}).fieldWorker;
            return { text: n ? '현업 ' + n + '명' : '', base: n > 0, warn: !on && n ? '현업근로자 명단에 ' + n + '명이 있습니다' : !on && attr ? '현업이 있는 부서로 알려져 있는데 명단에 현업업무가 지정된 사람이 없습니다' : on && !n ? '현업근로자 명단에 현업업무가 지정된 사람이 없습니다' : '' };
        }
        if ((p.unit === 'facility' || p.unit === 'material') && !p.custom) {
            c = sourceRows(f, d, p); if (!c) return { text: '', warn: '', base: false };
            var nm = p.unit === 'facility' ? '시설물 대장에 이 부서 시설 ' + c.length + '곳이 있습니다' : '원료·제조물 대장에 이 부서 품목 ' + c.length + '건이 있습니다';
            /* 대장에 있다고 곧 공중이용시설(별표 2·3)·별표 5 품목인 것은 아니다 — 품목은 시작값을 두지 않고 사람이 고른다 */
            return { text: c.length ? (p.unit === 'facility' ? '시설 ' : '품목 ') + c.length + (p.unit === 'facility' ? '곳' : '건') : '', base: p.unit === 'facility' && c.length > 0, warn: !on && c.length ? nm : on && !c.length ? (p.unit === 'facility' ? '시설물 대장에 이 부서가 소관인 시설이 없습니다' : '원료·제조물 대장에 이 부서 품목이 없습니다') : '' };
        }
        if (p.unit === 'contract' && !p.custom) {
            c = contractRows(f, d); if (!c) return { text: '', warn: '', base: false };
            return { text: c.length ? '계약 ' + c.length + '건' : '', base: c.length > 0, warn: !on && c.length ? '도급관리에 이번 반기 계약 ' + c.length + '건이 있습니다' : on && !c.length ? '도급관리에 이번 반기 계약이 없습니다' : '' };
        }
        return { text: '', warn: '', base: fixedPart(p) };
    }
    function prevForm(f) { return forms().filter(function (x) { return x.axis === f.axis && x.period < f.period && x.dist; })[0] || null; }
    /* 시작값 — 지난 회차 지정이 있으면 그대로, 없으면 근거에서 */
    function defaultAssign(f) {
        var pf = prevForm(f), pa = pf && pf.dist.assign, codes = deptCodes(f), a = {}, fresh = [];
        allDepts().forEach(function (d) {
            if (pa && (pa[d] || pf.dist.targets.indexOf(d) !== -1)) { a[d] = codesIn(pf, pf.dist, d).filter(function (c) { return codes.indexOf(c) !== -1; }); return; }
            /* 그때 있던 부서를 지정하지 않은 것은 «새 부서»가 아니라 재난안전과가 뺀 것이다 */
            if (pa && ((pf.dist.known || []).indexOf(d) !== -1 || (pf.dist.skip && pf.dist.skip[d]))) { a[d] = []; return; }
            if (pa) fresh.push(d);
            a[d] = liveParts(f, 'dept').filter(function (p) { return evidence(f, d, p, false).base; }).map(function (p) { return p.code; });
        });
        return { assign: a, from: pa ? pf : null, fresh: fresh };
    }
    /* 그 부서가 그 서식을 시작했나 — 미리 채운 작성 대상은 부서가 한 일이 아니다 */
    function answeredUnit(u) { return Object.keys(u.answers || {}).some(function (k) { var a = u.answers[k]; return a.v || (a.val != null && String(a.val) !== '') || (a.files || []).length; }); }
    function partStarted(f, d, code) {
        var x = resp(f.id, d); if (!x) return false;
        return [x.parts, x.draft].some(function (w) { var b = w && w[code]; return !!b && (!!b.none || (b.units || []).some(function (u) { return (!u.auto && u.src !== 'dept') || answeredUnit(u); })); });
    }
    function assignIssue(f, o, strict) {
        var bad = Object.keys(o.assign).filter(function (d) { return allDepts().indexOf(d) === -1; });
        if (bad.length) return '조직도에 없는 부서가 있습니다.';
        var un = liveParts(f, 'dept').filter(function (p) { return !Object.keys(o.assign).some(function (d) { return o.assign[d].indexOf(p.code) !== -1; }); });
        if (un.length) return '아무 부서에도 지정하지 않은 점검표가 있습니다 — ' + (un[0].label || un[0].title) + (strict ? '. 쓰지 않는 점검표는 문항 탭에서 빼세요.' : '');
        /* «전 부서» 서식이 있는 점검표만 빼는 사유를 받는다 — 시민재해는 해당 부서만 골라 보낸다 */
        if (strict && liveParts(f, 'dept').some(fixedPart)) { var miss = allDepts().filter(function (d) { return o.targets.indexOf(d) === -1 && !o.skip[d]; }); if (miss.length) return deptName(miss[0]) + ' — 점검표를 지정하지 않는 사유를 적어 주세요.'; }
        return '';
    }
    function partSummary(f) {
        return liveParts(f, 'dept').map(function (p) {
            var t = f.dist.targets.filter(function (d) { return partsFor(f, d).some(function (x) { return x.code === p.code; }); });
            return { part: p, total: t.length, submitted: t.filter(function (d) { return progressOf(f, d) !== '미제출'; }).length, none: t.filter(function (d) { return progressOf(f, d) !== '미제출' && box(shown(f, d), p.code).none; }).length };
        });
    }
    /* 부서가 빠진 점검표를 스스로 더한다 — 더할 수만 있고 뺄 수 없다 */
    function addOwnPart(fid, d, code) {
        var f = form(fid), g = writable(f, d); if (!g.ok) return g;
        if (['미제출', '반려'].indexOf(progressOf(f, d)) === -1) return no('제출한 뒤에는 점검표를 더할 수 없습니다 — 제출을 취소하고 더하세요.');
        var p = liveParts(f, 'dept').filter(function (x) { return x.code === code; })[0]; if (!p) return no('서식을 찾지 못했습니다.');
        if (assigned(f, d).indexOf(code) !== -1) return no('이미 지정된 점검표입니다.');
        f.dist.assign = f.dist.assign || {}; f.dist.assign[d] = deptCodes(f).filter(function (c) { return c === code || assigned(f, d).indexOf(c) !== -1; });
        var x = ensure(fid, d); touch(x); log(x, '점검표 추가', p.label || p.title);
        dlog(f, deptName(d) + ' 추가 — ' + (p.label || p.title) + '(부서가 더함)'); flush();
        push(C().reviewerUids(), deptName(d) + ' — ' + short(f) + ' «' + (p.label || p.title) + '»를 우리 부서 점검표로 더했습니다', 'sbm-survey.html?form=' + fid + '&tab=dist');
        return OK;
    }
    function dlog(f, what) { (f.distLog = f.distLog || []).push({ at: nowTs(), by: R() && R().actorLabel ? R().actorLabel() : (me().name || ''), what: what }); }
    /* 열었을 때 작성 대상을 미리 채운다(한 번만) — 도급은 이번 반기 우리 부서 계약, 사업장은 지난 회차에 낸 사업장. 답·인원·재해 건수는 옮기지 않는다 */
    function prepare(fid, d) {
        var f = form(fid), g = writable(f, d); if (!g.ok) return g;
        if (['미제출', '반려'].indexOf(progressOf(f, d)) === -1) return no('제출한 점검표입니다.');
        var x0 = resp(fid, d), n = 0;
        partsFor(f, d, true).forEach(function (p) {
            if (p.unit === 'dept' || p.custom) return;
            if (x0 && x0.pre && x0.pre[p.code]) return;
            var b = x0 && (x0.draft || x0.parts)[p.code]; if (b && (b.none || (b.units || []).length)) return;
            var list = p.unit === 'contract' ? (contractRows(f, d) || []).map(function (r) { return { src: 'contract', ref: r.id, info: conInfo(r) }; }) : prevUnits(f, d, p);
            if (!list.length) return;
            var w = work(f, d, true), x = resp(fid, d); x.pre = x.pre || {}; x.pre[p.code] = true; x0 = x;
            w[p.code] = { last: list.length, units: list.map(function (u, i) { return { uid: 'U' + (i + 1), src: u.src, ref: u.ref, auto: true, info: u.info, answers: {} }; }) };
            n += list.length;
        });
        if (n) flush();
        return { ok: true, n: n };
    }
    function conInfo(r) { return { kind: r.cat || r.kind || '', co: r.co || '', name: r.name || '', term: [r.start, r.end].filter(Boolean).join(' ~ '), place: '' }; }
    function prevUnits(f, d, p) {
        var pf = prevForm(f), x = pf && resp(pf.id, d); if (!x || !x.submittedAt) return [];
        return ((x.parts[p.code] || {}).units || []).map(function (u) {
            var i = Object.assign({}, u.info);
            if (p.unit === 'site') i = { name: u.info.name, duty: u.info.duty || '', sup: u.info.sup || '', w1: 0, w2: 0, w3: 0, w4: 0, a1: 0, a2: 0, a3: 0, a4: 0 };
            return { src: 'prev', ref: p.unit === 'contract' ? '' : u.ref || '', info: i };
        });
    }
    /* 시설물 대장 — 소관 부서가 적힌 시설만. 이 화면에 대장이 실려 있지 않으면 null(모름) */
    function facilRows(d) {
        var S0 = global.DY_FACIL_SEED, db0 = null; if (!S0) return null;
        try { db0 = JSON.parse(global.localStorage.getItem('dyfacil-v2') || 'null'); } catch (e) {}
        var recs = (db0 && db0.recs) || S0.recs, ext = (db0 && db0.ext) || S0.ext, nm = deptName(d);
        return recs.filter(function (x) { return (ext[x.facilNo] || {}).deptNm === nm; }).map(function (x) {
            var e = ext[x.facilNo];
            return { id: x.facilNo, name: x.facilNm, info: { name: x.facilNm, place: [x.addrDong, x.addrDetail].filter(Boolean).join(' '), use: x.kindNm || x.gbnNm || '', detail: [x.facilClass && x.facilClass !== '0' ? '제' + x.facilClass + '종' : '', e.sizeValue ? '규모 ' + e.sizeValue + (e.sizeUnit || '') : ''].filter(Boolean).join(' · '), trust: '', note: '' }, sub: [x.gbnNm, x.addrDong].filter(Boolean).join(' · ') };
        });
    }
    function matRows(d) {
        var M = global.DYMATERIAL; if (!M) return null; var nm = deptName(d);
        return M.list().filter(function (x) { return x.depts.indexOf(nm) !== -1; }).map(function (x) { return { id: x.id, name: x.name, info: { name: x.name, kind: x.kind, law: '', annex: '', note: '' }, sub: [x.kind, x.note].filter(Boolean).join(' · ') }; });
    }
    /* 작성 대상으로 고를 수 있는 원천 자료 */
    function sourceRows(f, d, p) {
        if (p.unit === 'contract') { var c = contractRows(f, d); return c && c.map(function (x) { return { id: x.id, name: x.name, info: conInfo(x), sub: [x.cat || x.kind, x.co, [x.start, x.end].filter(Boolean).join(' ~ ')].filter(Boolean).join(' · ') }; }); }
        return p.unit === 'facility' ? facilRows(d) : p.unit === 'material' ? matRows(d) : null;
    }
    /* ================= 지난 회차 미이행 조치 결과 (3단계) =================
     * 같은 종류의 바로 앞 회차에 낸 점검표의 미이행·미흡마다 «조치 완료 · 조치 중 · 미조치 + 내용»을 받는다.
     * 값은 응답 안에 함께 두어(_carry) 제출 고치기·반려가 답과 똑같이 다룬다. 낸 뒤에는 낼 때의 목록으로 본다. */
    var CARRY = { DONE: '조치 완료', DOING: '조치 중', NONE: '미조치' };
    function carryLive(f, d) {
        var pf = prevForm(f); if (!pf || progressOf(pf, d) === '미제출' || progressOf(pf, d) === '대상 아님') return [];
        var a = actOf(pf, d);
        return pick(pf, d, ['N', 'B']).map(function (x) { return { key: x.part.code + '|' + x.uid + '|' + x.item.id, from: pf.title, label: x.part.label || '', unit: x.unit, text: x.item.text, v: x.a.v, reason: x.a.reason || '', plan: x.a.plan || '', owner: x.a.owner || '', due: x.a.due || '', act: a ? a.prodNo || a.docNo || '' : '' }; });
    }
    function carryOf(f, d, draft) { var x = resp(f.id, d); return !draft && x && x.submittedAt && x.carryList ? x.carryList : carryLive(f, d); }
    function carryVal(f, d, key, draft) { return (shown(f, d, draft)._carry || {})[key] || {}; }
    function carryOk(v) { return !!(CARRY[v.state] && String(v.text || '').trim()); }
    function setCarry(fid, d, key, patch) {
        var f = form(fid), g = writable(f, d); if (!g.ok) return g;
        if (!carryLive(f, d).some(function (x) { return x.key === key; })) return no('지난 회차의 미이행 사항이 아닙니다.');
        if ('state' in patch && !CARRY[patch.state]) return no('조치 완료·조치 중·미조치 가운데 고르세요.');
        var w = work(f, d, true), c = w._carry = w._carry || {}, v = c[key] = c[key] || {};
        if ('state' in patch) v.state = patch.state;
        if ('text' in patch) v.text = String(patch.text || '').slice(0, 1000);
        touch(resp(fid, d)); if ('state' in patch) flush(); else soft(); return OK;
    }
    function carrySummary(f) {
        var o = { total: 0, DONE: 0, DOING: 0, NONE: 0, un: 0, depts: 0, rows: [] };
        (f.dist ? f.dist.targets : []).forEach(function (d) {
            var l = carryOf(f, d), sub = progressOf(f, d) !== '미제출'; if (l.length) o.depts++;
            l.forEach(function (x) { var v = sub ? carryVal(f, d, x.key) : {}; o.total++; if (carryOk(v)) o[v.state]++; else o.un++; o.rows.push({ dept: d, x: x, v: carryOk(v) ? v : null }); });
        });
        return o;
    }
    function setPending(fid, o) {
        var f = form(fid), g = editGate(f); if (!g.ok) return g;
        var strict = !!o.assign; o = normDist(f, o);
        var why = distIssue(f, o) || assignIssue(f, o, strict); if (why) return no(why);
        f.pending = Object.assign(o, { by: me().name || '' });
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
            doc.targets = f.dist.targets.slice(); if (f.dist.assign) doc.assign = clone(f.dist.assign); f.dist.docs.push(doc); flush(); return OK;
        }
        var p = f.pending; if (!p) return no('기안 중인 배포가 없습니다.');
        var why = distIssue(f, p); if (why) return no(why);
        doc.targets = p.targets.slice(); doc.assign = clone(p.assign);
        f.versions[f.ver] = clone(f.parts);
        f.dist = { at: today(), by: p.by, due: p.due, targets: p.targets.slice(), assign: clone(p.assign), skip: clone(p.skip || {}), known: (p.known || allDepts()).slice(), note: p.note, changedAt: '', docs: [doc] };
        f.pending = null; flush();
        f.dist.targets.forEach(function (d) { ntfDist(f, d); });
        return OK;
    }
    function updateDist(fid, o) {
        var f = form(fid); if (!f || !isOwner()) return no(OWNER_DENY);
        if (!f.dist) return no('아직 배포하지 않은 점검표입니다.');
        if (lockOf(f)) return no(lockMsg(f));
        var strict = !!o.assign; o = normDist(f, o);
        var why = distIssue(f, o) || (strict ? assignIssue(f, o, true) : ''); if (why) return no(why);
        var d = f.dist;
        if (!strict) o.targets.forEach(function (x) { if (d.targets.indexOf(x) !== -1) o.assign[x] = assigned(f, x); });   /* 지정을 주지 않으면 지금 지정을 그대로 둔다 */
        if (o.due < d.due) return no('기한은 늘릴 수만 있습니다.');
        var gone = d.targets.filter(function (x) { return o.targets.indexOf(x) === -1; });
        if (gone.some(function (x) { return progressOf(f, x) !== '미제출'; })) return no('제출한 부서는 대상에서 뺄 수 없습니다.');
        if (gone.some(function (x) { return assigned(f, x).some(function (c) { return partStarted(f, x, c); }); })) return no('작성을 시작한 부서는 대상에서 뺄 수 없습니다.');
        var more = [], stop = '', ch = [];
        o.targets.forEach(function (x) {
            if (d.targets.indexOf(x) === -1) return;
            var was = assigned(f, x), pg = progressOf(f, x), nm = function (c) { var p = findPart(f, c) || partOf(f, c); return p ? p.label || p.title : c; };
            was.forEach(function (c) { if (o.assign[x].indexOf(c) !== -1) return; if (pg !== '미제출' || partStarted(f, x, c)) stop = stop || deptName(x) + ' — 작성을 시작했거나 제출한 점검표는 뺄 수 없습니다.'; else ch.push(deptName(x) + ' 빼기 — ' + nm(c)); });
            o.assign[x].forEach(function (c) { if (was.indexOf(c) !== -1) return; if (pg !== '미제출' && pg !== '반려') stop = stop || deptName(x) + ' — 제출한 부서에는 점검표를 더할 수 없습니다. 반려한 뒤에 더하세요.'; else { if (more.indexOf(x) === -1) more.push(x); ch.push(deptName(x) + ' 추가 — ' + nm(c)); } });
        });
        if (stop) return no(stop);
        var added = o.targets.filter(function (x) { return d.targets.indexOf(x) === -1; }), moved = o.due !== d.due, from = d.due;
        f.dist = Object.assign({}, d, { due: o.due, note: String(o.note || ''), targets: o.targets.slice(), assign: o.assign, known: o.known, skip: strict ? o.skip : d.skip || {}, changedAt: today() });
        added.forEach(function (x) { ch.push(deptName(x) + ' 대상 추가'); }); gone.forEach(function (x) { ch.push(deptName(x) + ' 대상 제외'); });
        if (ch.length) dlog(f, ch.join(' · '));
        flush();
        more.forEach(function (x) { push(C().workUids(x), short(f) + ' — 작성할 점검표가 더해졌습니다', deptHref(f, x)); });
        added.forEach(function (x) { ntfDist(f, x); });
        if (moved) o.targets.forEach(function (x) { if (added.indexOf(x) === -1 && !submitted(f, x)) ntfDue(f, x, from); });
        return { ok: true, added: added.length, removed: gone.length, moved: moved, more: more.length };
    }

    /* ================= 부서 응답 ================= */
    var LOCK_MSG = '군수께 보고되었습니다 — 반려·반송되면 다시 열립니다.';
    function lockMsg(f) { return lockOf(f) === '결재완료' ? '군수께 보고되었습니다.' : LOCK_MSG; }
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
        if (lockFor(f, deptId)) return no(lockMsg(f));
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
    function missing(sec, it, a, ref) {
        if (!isJudge(sec, it)) return isReq(sec, it) && !hasVal(sec, it, a) ? ['val'] : [];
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
        var t = { total: 0, answered: 0, un: 0, Y: 0, N: 0, NA: 0, G: 0, M: 0, B: 0, V: 0 };
        p.sections.forEach(function (s) { s.items.forEach(function (it) {
            if (!isReq(s, it)) return;   /* 선택 문항은 진행 수에 넣지 않는다 — 비워도 다 답한 것이다 */
            t.total++;
            var a = (u.answers || {})[it.id];
            if (missing(s, it, a, ref).length) t.un++; else { t.answered++; t[isJudge(s, it) ? a.v : 'V']++; }
        }); });
        return t;
    }
    /* 부서 전체 — 작성 대상을 정하지 않은 서식이 있으면 분모를 모른다(total = null) */
    function counts(f, deptId, draft) {
        var parts = shown(f, deptId, draft), ref = refDate(f, deptId, draft);
        var o = { total: 0, answered: 0, un: 0, Y: 0, N: 0, NA: 0, G: 0, M: 0, B: 0, V: 0, sites: 0, contracts: 0, facilities: 0, materials: 0, undecided: 0, chosen: 0, started: false };
        partsFor(f, deptId, draft).forEach(function (p) {
            var b = box(parts, p.code), us = unitsOf(p, parts);
            if (b.none) { o.started = true; return; }
            if (p.unit !== 'dept' && !us.length) { o.undecided++; return; }
            if (UNITS[p.unit]) o[UNITS[p.unit].cnt] += us.length;
            if (p.unit !== 'dept' && us.some(function (u) { return !u.auto; })) o.started = true;
            us.forEach(function (u) {
                var t = tally(p, u, ref);
                Object.keys(t).forEach(function (k) { o[k] += t[k]; });
                if (answeredUnit(u)) o.started = true;
            });
        });
        if (Object.keys(parts._carry || {}).length) o.started = true;
        if (o.undecided) o.total = null;
        return o;
    }
    function resultOf(f, deptId, draft) {
        var r = resp(f.id, deptId);
        if (!r || (!r.submittedAt && !draft)) return '';
        var c = counts(f, deptId, draft);
        if (c.N || c.B) return '일부 미이행';
        if (c.NA === c.answered - c.V && (c.NA || !c.V)) return '해당없음';
        return '전 항목 이행';
    }
    var FIELDS = ['v', 'reason', 'plan', 'owner', 'due', 'note', 'files', 'val'];
    function findLive(p, itemId) { var r = null; p.sections.forEach(function (s) { s.items.forEach(function (it) { if (it.id === itemId) r = { s: s, it: it }; }); }); return r; }
    function applyAns(u, hit, patch) {
        if ('v' in patch && scaleOf(hit.s, hit.it).indexOf(patch.v) === -1) return no('이 문항에 없는 답입니다.');
        if ('files' in patch && !fileKind(hit.s, hit.it)) return no('파일을 받지 않는 문항입니다.');
        if ('val' in patch) { var t0 = typeOf(hit.s, hit.it), ids = (hit.it.options || []).map(function (o) { return o.id; }), x = patch.val;
            if (isJudge(hit.s, hit.it) || typeInfo(t0).file) return no('이 문항에 없는 답입니다.');
            if (t0 === 'multi') { if (!Array.isArray(x) || x.some(function (i) { return ids.indexOf(i) === -1; })) return no('보기에 없는 답입니다.'); }
            else { x = String(x == null ? '' : x);
                if (t0 === 'single' && x && ids.indexOf(x) === -1) return no('보기에 없는 답입니다.');
                if (t0 === 'number' && x && !isFinite(Number(x))) return no('숫자만 적습니다.');
                if (t0 === 'date' && x && !validIso(x)) return no('날짜를 고르세요.'); }
        }
        var a = u.answers[hit.it.id] = u.answers[hit.it.id] || {};
        /* 답을 바꾸면 그 답에 없는 칸은 거둔다 — 이행으로 바꿨는데 조치계획이 남으면 지면이 거짓이 된다 */
        if ('v' in patch && a.v && a.v !== patch.v) ['reason', 'plan', 'owner', 'due', 'note'].forEach(function (k) { delete a[k]; });
        FIELDS.forEach(function (k) { if (k in patch) a[k] = k === 'files' ? patch[k] : k === 'val' && Array.isArray(patch[k]) ? ids.filter(function (i) { return patch[k].indexOf(i) !== -1; }) : String(patch[k] == null ? '' : patch[k]); });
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
        var p = deptPart(f, deptId, code); if (!p) return no('우리 부서에 지정되지 않은 점검표입니다.');
        var hit = findLive(p, itemId); if (!hit) return no('문항을 찾지 못했습니다.');
        var u = unitFor(p, work(f, deptId, true), uid, true); if (!u) return no('작성 대상을 먼저 정하세요.');
        var r = applyAns(u, hit, patch); if (!r.ok) return r;
        touch(resp(fid, deptId)); if ('v' in patch || 'files' in patch) flush(); else soft();
        return OK;
    }
    function partGate(fid, deptId, code) {
        var f = form(fid), g = writable(f, deptId); if (!g.ok) return g;
        var p = deptPart(f, deptId, code); if (!p) return no('우리 부서에 지정되지 않은 점검표입니다.');
        if (p.unit === 'dept') return no('작성 대상을 정하는 서식이 아닙니다.');
        var w = work(f, deptId, true), b = w[code] = w[code] || { units: [] };
        return { ok: true, f: f, p: p, b: b };
    }
    function addUnit(fid, deptId, code, o) {
        var g = partGate(fid, deptId, code); if (!g.ok) return g;
        if (!String((o.info || {}).name || '').trim()) return no(unitOf(g.p).name);
        if (o.ref && g.b.units.some(function (u) { return u.ref === o.ref; })) return no('이미 고른 ' + unitOf(g.p).label + '입니다.');
        if (o.src && o.src !== 'manual') { /* 우리 부서 · 이번 반기 계약만 — 화면 밖 호출로 남의 계약을 싣지 않는다 */
            if (!(sourceRows(g.f, deptId, g.p) || []).some(function (r) { return r.id === o.ref; })) return no(g.p.unit === 'contract' ? '우리 부서가 감독하는 이번 반기 계약이 아닙니다.' : '우리 부서 ' + unitOf(g.p).label + '이 아닙니다.');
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
        if ('name' in info && !String(info.name).trim()) return no(unitOf(g.p).name);
        Object.assign(u.info, info); delete u.auto; touch(resp(fid, deptId)); flush(); return OK;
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
            if (g.b.units.some(function (u) { return !u.auto || answeredUnit(u); })) return no('작성 대상이 있습니다 — 먼저 지우세요.');
            g.b.units = [];   /* 미리 채운 것뿐이면 거둔다 */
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
        carryLive(f, deptId).forEach(function (x) { if (!carryOk((parts._carry || {})[x.key] || {})) out.push({ kind: 'carry', code: 'carry', key: x.key, why: '지난 회차 미이행 조치 결과를 적어 주세요' }); });
        partsFor(f, deptId, true).forEach(function (p) {
            var b = box(parts, p.code), us = unitsOf(p, parts);
            if (b.none) { if (!String(b.none.reason || '').trim()) out.push({ kind: 'reason', code: p.code, why: '작성 대상이 없는 사유를 적어 주세요' }); return; }
            if (p.unit !== 'dept' && !us.length) { out.push({ kind: 'target', code: p.code, why: '작성 대상을 정해 주세요' }); return; }
            us.forEach(function (u) { p.sections.forEach(function (s) { s.items.forEach(function (it) {
                if (missing(s, it, (u.answers || {})[it.id], today()).length) out.push({ kind: 'item', code: p.code, uid: u.uid, sid: s.sid, itemId: it.id, why: it.text });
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
        r.codes = assigned(f, deptId); r.carryList = carryLive(f, deptId); r.ver = f.ver; r.checkDate = checkDate; delete r.sample;
        r.submittedAt = nowTs(); r.submittedBy = me().name || ''; r.submittedByUid = me().uid || '';
        r.round = was === '반려' ? (r.round || 1) + 1 : (r.round || 1);   /* 차수는 반려된 뒤 다시 낼 때만 오른다 */
        if (was === '미제출') r.submitUids = [];
        if (r.submitUids.indexOf(me().uid) === -1) r.submitUids.push(me().uid);
        r.confirm = { state: 'WAIT', by: '', at: '', reason: '' };
        touch(r); log(r, isLateDept(f, deptId) ? '추가 제출' : was === '확인 대기' ? '제출 고침' : was === '반려' ? '다시 제출(' + r.round + '차)' : '제출');
        flush(); ntfSubmit(f, deptId);
        return OK;
    }
    /* [제출 고치기] — 고치는 값은 따로 두고 다시 [제출]해야 반영된다 */
    function beginEdit(fid, deptId) {
        var f = form(fid);
        if (!f || !C().canSubmit(deptId)) return no('점검표 작성·제출은 그 부서 담당자가 합니다.');
        if (lockFor(f, deptId)) return no(lockMsg(f));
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
        if (lockFor(f, deptId)) return no(lockMsg(f));
        if (progressOf(f, deptId) !== '확인 대기') return no('검토를 기다리는 제출만 취소할 수 있습니다.');
        var r = resp(fid, deptId);
        delete r.codes; delete r.carryList; r.draft = null; r.submittedAt = ''; r.submittedBy = ''; r.submittedByUid = ''; r.confirm = null; r.submitUids = [];
        touch(r); log(r, '제출 취소'); flush(); return OK;
    }

    /* ================= 검토 ================= */
    function reviewGate(f, deptId) {
        if (!f || !C().canReviewer()) return no('검토는 재난안전과 담당자·팀장이 합니다.');
        if (lockFor(f, deptId)) return no(lockMsg(f));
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
        if (!f || !f.dist || lockFor(f, deptId)) return false;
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
        if (lockOf(f)) return no(lockMsg(f));
        return OK;
    }
    function ownerWritable(f) { var g = ownerGate(f); return !g.ok ? g : ownerOf(f).doneAt ? no('작성을 마친 총괄 점검표입니다 — [다시 열기]로 고칩니다.') : OK; }
    function setOwner(fid, code, itemId, patch) {
        var f = form(fid), g = ownerWritable(f); if (!g.ok) return g;
        var p = partOf(f, code); if (!p || p.audience !== 'owner') return no('서식을 찾지 못했습니다.');
        var hit = findLive(p, itemId); if (!hit) return no('문항을 찾지 못했습니다.');
        var d = load(), o = d.owner[fid] = d.owner[fid] || { answers: {}, doneAt: '', doneBy: '' };
        var r = applyAns(o, hit, patch); if (!r.ok) return r;
        o.editedBy = me().name; o.editedAt = nowTs();
        if ('v' in patch || 'files' in patch) flush(); else soft();
        return OK;
    }
    function ownerCounts(f) {
        var o = ownerOf(f), t = { total: 0, answered: 0, un: 0, Y: 0, N: 0, NA: 0, G: 0, M: 0, B: 0, V: 0 }, ref = o.doneAt ? o.doneAt.slice(0, 10) : today();
        liveParts(f, 'owner').forEach(function (p) { var x = tally(p, o, ref); Object.keys(t).forEach(function (k) { t[k] += x[k]; }); });
        return t;
    }
    function ownerDone(fid) {
        var f = form(fid), g = ownerWritable(f); if (!g.ok) return g;
        var c = ownerCounts(f); if (!liveParts(f, 'owner').length) return no('이 점검표에는 총괄 점검표가 없습니다.');
        if (c.un) return no('답하지 않은 문항이 ' + c.un + '개 있습니다.');
        var all = load().owner, o = all[fid] = all[fid] || { answers: {}, doneAt: '', doneBy: '' }; o.doneAt = nowTs(); o.doneBy = me().name || ''; o.doneByUid = me().uid || ''; flush(); return OK;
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
        var has = {}; ds.forEach(function (d) { has[d] = partsFor(f, d).map(function (p) { return p.code; }); });
        liveParts(f, 'dept').forEach(function (p) { p.sections.forEach(function (s) { s.items.forEach(function (it) {
            var row = { part: p, sec: s, item: it, n: 0, Y: 0, N: 0, NA: 0, G: 0, M: 0, B: 0, bad: [], na: [], type: typeOf(s, it), vals: [], who: { Y: [], N: [], NA: [], G: [], M: [], B: [] } };
            ds.forEach(function (d) { if (has[d].indexOf(p.code) !== -1) unitsOf(p, shown(f, d)).forEach(function (u) {
                var a = (u.answers || {})[it.id]; if (!a) return;
                if (!isJudge(s, it)) { if (hasVal(s, it, a)) row.vals.push({ dept: d, unit: unitName(p, u), a: a }); return; }
                if (!a.v) return;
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
            r.vals.forEach(function (e) { var d = by[k].deptN[e.dept] = by[k].deptN[e.dept] || zero(); d.V = (d.V || 0) + 1; by[k].V = (by[k].V || 0) + 1; });
            ['Y', 'N', 'NA', 'G', 'M', 'B'].forEach(function (v) { r.who[v].forEach(function (e) {
                var d = by[k].deptN[e.dept] = by[k].deptN[e.dept] || zero(); d.n++; d[v]++;
            }); });
        });
        return out;
    }
    /* 한 부서 응답 — 작성 단위 × 구역의 답 줄(요약 그림과 지면이 같은 차례) */
    function answerMap(f, deptId, draft) {
        var parts = shown(f, deptId, draft), out = [];
        partsFor(f, deptId, draft).forEach(function (p) {
            if (box(parts, p.code).none) { out.push({ part: p, none: box(parts, p.code).none.reason, rows: [] }); return; }
            unitsOf(p, parts).forEach(function (u) {
                out.push({ part: p, uid: u.uid, unit: unitName(p, u), rows: p.sections.map(function (s) {
                    var o = Object.assign({ sec: s, cells: [] }, zero());
                    s.items.forEach(function (it) { var a = (u.answers || {})[it.id], j = isJudge(s, it), v = !a ? '' : j ? a.v || '' : hasVal(s, it, a) ? 'V' : ''; o.cells.push({ item: it, v: v, t: j ? '' : valText(s, it, a) }); if (v && j) { o.n++; o[v]++; } });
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
        partsFor(f, deptId, draft).forEach(function (p) { unitsOf(p, parts).forEach(function (u) { p.sections.forEach(function (s) { s.items.forEach(function (it) {
            var a = (u.answers || {})[it.id];
            if (a && kinds.indexOf(a.v) !== -1) out.push({ part: p, unit: unitName(p, u), uid: u.uid, sec: s, item: it, a: a });
        }); }); }); });
        return out;
    }
    function nones(f, deptId) {
        var parts = shown(f, deptId);
        return partsFor(f, deptId).filter(function (p) { return box(parts, p.code).none; }).map(function (p) {
            return { part: p, reason: box(parts, p.code).none.reason, contracts: (sourceRows(f, deptId, p) || []).length, unit: unitOf(p) };
        });
    }

    /* ================= 마감 ================= */
    function closeReady(f) {
        if (!f || !f.dist || lockOf(f)) return '';
        var s = summary(f);
        if (s.total && s.ok === s.total) return '전 부서 확인 완료 — 마감 보고 차례';
        return today() > f.dist.due ? '기한 경과 — 마감 보고 차례' : '';
    }
    function closeTitle(f) { return periodLabel(f.period) + ' ' + (f.axis === 'citizen' ? '중대(시민)재해' : '중대(산업)재해') + ' 예방을 위한 안전·보건확보 의무이행 점검 결과'; }
    /* ── 총괄 문항 ↔ 부서 문항 — 전달 양식에 «취합»이라 적힌 것만 잇는다(붙임1의 7·8번은 구역 번호가 없어 주무관 확인 대상) ──
     * 시스템은 숫자만 보인다. 총괄은 «모두 이행했나»가 아니라 «점검하고 필요한 조치를 했나»를 묻는다. */
    var ROLL = {
        'IND0-01-04': { t: '붙임2 3-1·3-2', secs: ['IND2-S04', 'IND2-S05'] }, 'IND0-01-08': { t: '붙임2 2', secs: ['IND2-S03'] },
        'IND0-01-11': { t: '붙임2 4', secs: ['IND2-S08'] }, 'IND0-01-12': { t: '붙임1·2 7', secs: ['IND2-S11'], items: ['IND1-01-04'] },
        'IND0-01-13': { t: '붙임3', secs: ['IND3-S01', 'IND3-S02', 'IND3-S03', 'IND3-S04', 'IND3-S05'] }, 'IND0-02-01': { t: '붙임2 7-2', secs: ['IND2-S12'] },
        'IND0-02-02': { t: '붙임2 6', secs: ['IND2-S10'] }, 'IND0-03-01': { t: '붙임1·2 8', secs: ['IND1-S01', 'IND2-S13'] }, 'IND0-03-03': { t: '붙임2 5', secs: ['IND2-S09'] }
    };
    function rollup(f, itemId, stats) {
        var m = ROLL[itemId]; if (!m || !f.dist) return null;
        var hit = function (p, s, it) { return m.secs.indexOf(s.sid) !== -1 || (m.items || []).indexOf(it.id) !== -1; };
        var rows = (stats || itemStats(f)).filter(function (x) { return hit(x.part, x.sec, x.item) && isJudge(x.sec, x.item); });
        var codes = rows.map(function (x) { return x.part.code; }), ds = f.dist.targets.filter(function (d) { return partsFor(f, d).some(function (p) { return codes.indexOf(p.code) !== -1; }); });
        var o = Object.assign({ label: m.t, items: rows.length, depts: ds.length, unsub: ds.filter(function (d) { return progressOf(f, d) === '미제출'; }), badDepts: [], first: null }, zero());
        rows.forEach(function (x) { addTo(o, x); x.bad.forEach(function (e) { if (o.badDepts.indexOf(e.dept) === -1) o.badDepts.push(e.dept); }); if (!o.first || (x.bad.length && !o.first.bad.length)) o.first = x; });
        o.submitted = ds.length - o.unsub.length;
        return o;
    }
    /* 보고 자체를 묻는 문항 — 이 점검표가 그 보고의 붙임이라 «본 보고로 보고함»을 비고로 남긴다 */
    var SELF = ['IND0-03-01', 'IND0-03-03'];
    var SELF_NOTE = '본 보고로 보고함';
    function setAsk(fid, text) {
        var f = form(fid); if (!f || !isOwner()) return no('반기 마감 보고는 재난안전과 담당자가 합니다.');
        if (!f.dist) return no('배포되지 않은 점검표입니다.');
        if (lockOf(f)) return no(lockMsg(f));
        f.ask = String(text || '').slice(0, 2000); soft(); return OK;
    }
    /* 보고 전 점검 — 막는 것(block)과 알리는 것(warn). 미제출은 기한이 지나면 막지 않는다 — 한 부서 때문에 «지체 없이»가 깨진다 */
    function closeCheck(f) {
        var s = summary(f), oc = ownerCounts(f), od = ownerOf(f), out = [], add = function (k, lv, t) { out.push({ k: k, level: lv, text: t }); }, late = today() > f.dist.due;
        var other = C().flow && C().flow.closed ? C().flow.closed(f.period) : null;
        if (other && ['기안함 전송', '결재중', '결재완료'].indexOf(other.status) !== -1) add('dup', 'block', '이행점검 메뉴에서 이 회차의 마감 보고를 이미 보냈습니다.');
        if (!late && s.none + s.returned) add('due', 'block', '제출 기한(' + f.dist.due + ') 전이고 아직 낼 부서가 ' + (s.none + s.returned) + '곳 있습니다.');
        if (oc.total && !od.doneAt) add('owner', 'block', oc.un ? '총괄 점검표에 답하지 않은 문항이 ' + oc.un + '개 있습니다.' : '총괄 점검표의 [작성 완료]를 누르지 않았습니다.');
        if (late && s.none) add('none', 'warn', '미제출 ' + s.none + '곳 — 보고서에 «미제출»로 실립니다.');
        if (late && s.returned) add('returned', 'warn', '반려 ' + s.returned + '곳 — «부서 제출값(미확인)»으로 실립니다.');
        if (s.wait) add('wait', 'warn', '확인 대기 ' + s.wait + '곳 — «부서 제출값(미확인)»으로 실립니다.');
        if (s.miss && !String(f.ask || '').trim()) add('ask', 'warn', '미이행이 있는데 «군수님 결정 사항»이 비어 있습니다.');
        var selfBad = []; liveParts(f, 'owner').forEach(function (p) { p.sections.forEach(function (x) { x.items.forEach(function (it) { var a = od.answers[it.id]; if (SELF.indexOf(it.id) !== -1 && a && a.v === 'Y' && !String(a.note || '').trim()) selfBad.push(it); }); }); });
        if (selfBad.length) add('self', 'warn', '군수 보고를 묻는 총괄 문항 ' + selfBad.length + '개가 «이행»인데 비고가 비어 있습니다 — 비고에 «' + SELF_NOTE + '»을 적습니다.');
        return out;
    }
    function closeGate(f) {
        if (!f || !isOwner()) return no('반기 마감 보고는 재난안전과 담당자가 합니다.');
        if (!f.dist) return no('배포되지 않은 점검표입니다.');
        if (lockOf(f)) return no('마감 보고는 이미 온나라로 보냈습니다.');
        var b = closeCheck(f).filter(function (x) { return x.level === 'block'; })[0];
        return b ? no(b.text) : OK;
    }
    /* 보낸 공문과 붙임(별지 사본)을 함께 얼린다 — 부서·사람 이름이 바뀌어도 보낸 그대로 열린다 */
    function closeForm(fid, doc) {
        var f = form(fid), g = closeGate(f); if (!g.ok) return g;
        if (f.closed) (f.closedLog = f.closedLog || []).push(f.closed);   /* 반려·반송된 앞 기록은 지우지 않는다 */
        f.closed = Object.assign({}, doc, { at: today(), status: '기안함 전송', by: me().name || '', byUid: me().uid || '', none: f.dist.targets.filter(function (d) { return progressOf(f, d) === '미제출'; }), bad: badDepts(f, f.dist.targets), docNo: doc.no, title: doc.title || closeTitle(f), apprDate: '', sentAt: nowTs(), ver: (f.closedLog || []).length + 1 });
        flush(); return OK;
    }
    function closeDocs(f) { return (f.closedLog || []).concat(f.closed ? [f.closed] : []); }
    function badDepts(f, ds) { return ds.filter(function (d) { if (progressOf(f, d) === '미제출') return false; var c = counts(f, d); return c.N + c.B > 0; }); }
    /* ── 추가 보고 — 늦게 낸 부서 가운데 확인을 마친 곳만 ── */
    function extReady(f) { return lateDepts(f).filter(function (d) { return !extOf(f, d) && progressOf(f, d) === '확인 완료'; }); }
    function extGate(f) {
        if (!f || !isOwner()) return no('추가 보고는 재난안전과 담당자가 합니다.');
        if (lockOf(f) !== '결재완료') return no('본 보고가 결재완료된 뒤에 보냅니다.');
        return extReady(f).length ? OK : no('추가로 보고할 부서가 없습니다 — 추가 제출을 승인하면 보낼 수 있습니다.');
    }
    function sendExt(fid, doc) {
        var f = form(fid), g = extGate(f); if (!g.ok) return g;
        var ds = extReady(f);
        (f.exts = f.exts || []).push(Object.assign({}, doc, { at: today(), status: '기안함 전송', by: me().name || '', byUid: me().uid || '', docNo: doc.no, covers: ds, bad: badDepts(f, ds), apprDate: '' }));
        flush(); return OK;
    }
    /* ── 조치 이행 요청 — 군수가 결재한 보고에서 미이행·미흡이 나온 부서 ──
     * 결재 전에는 요청하지 않는다(군수가 정하기 전에 조치를 지시하지 않는다). 이미 요청한 부서는 다시 세지 않는다. */
    function actDepts(f) {
        if (!f || lockOf(f) !== '결재완료') return [];
        var l = (f.closed.bad || []).slice();
        (f.exts || []).forEach(function (x) { if (x.status === '결재완료') x.bad.forEach(function (d) { if (l.indexOf(d) === -1) l.push(d); }); });
        return l.filter(function (d) { return !actOf(f, d); });
    }
    function actOf(f, d) { return (f.acts || []).filter(function (x) { return live(x.status) && x.covers.indexOf(d) !== -1; })[0] || null; }
    function actGate(f) {
        if (!f || !isOwner()) return no('조치 이행 요청은 재난안전과 담당자가 합니다.');
        if (lockOf(f) !== '결재완료') return no('군수 보고가 결재완료된 뒤에 보냅니다.');
        return actDepts(f).length ? OK : no('조치를 요청할 부서가 없습니다.');
    }
    function sendAct(fid, doc) {
        var f = form(fid), g = actGate(f); if (!g.ok) return g;
        var c = actDepts(f).filter(function (d) { return (doc.recipients || []).indexOf(d) !== -1; });
        if (!c.length) return no('미이행이 있는 부서를 1곳 이상 수신처에 넣으세요.');
        (f.acts = f.acts || []).push(Object.assign({}, doc, { at: today(), status: '기안함 전송', by: me().name || '', byUid: me().uid || '', docNo: doc.no, covers: c, apprDate: '' }));
        flush(); c.forEach(function (d) { push(C().workUids(d), short(f) + ' 미이행 조치 이행 요청 — 점검표에 적은 조치계획을 기한까지 이행해 주세요', deptHref(f, d)); });
        return OK;
    }
    function docsOf(f, kind) { return kind === 'close' ? closeDocs(f) : (kind === 'ext' ? f.exts : f.acts) || []; }
    function docOf(f, kind, sid) { return docsOf(f, kind).filter(function (x) { return x.sid === sid; })[0] || null; }
    /* 온나라 기안함에서 기안을 지워 회신이 오지 않을 때 — 승인·반려를 옮겨 적는 자리가 아니라 «기안이 없어졌다»만 기록한다 */
    function docGone(fid, kind, sid, reason) {
        var f = form(fid); if (!f || !isOwner()) return no('재난안전과 담당자가 합니다.');
        var t = docOf(f, kind, sid); if (!t || t.status !== '기안함 전송') return no('기안함에 있는 공문만 정리할 수 있습니다.');
        reason = String(reason || '').trim(); if (!reason) return no('사유를 적어 주세요.');
        t.status = '기안 삭제'; t.reason = reason; t.goneBy = R().actorLabel(); t.goneAt = nowTs(); flush(); return OK;
    }
    function closeGone(fid, reason) { var f = form(fid); return docGone(fid, 'close', f && f.closed ? f.closed.sid : '', reason); }
    /* 온나라 연계 회신이 부르는 자리 — 사람이 옮겨 적는 수단은 화면에 두지 않는다.
       what: 'dist'(시달 공문) | 'close'(마감 보고) | 'ext'(추가 보고) | 'act'(조치 이행 요청). 여럿이면 o.sid 로 가린다 */
    var DOC_NAME = { dist: ' 시달 공문 ', close: ' 마감 보고 ', ext: ' 추가 보고 ', act: ' 조치 이행 요청 ' };
    function receive(fid, what, o) {
        var f = form(fid); if (!f) return no('점검표를 찾지 못했습니다.');
        if (['결재중', '결재완료', '반려', '반송'].indexOf(o.status) === -1) return no('모르는 회신입니다.');
        var l = what === 'dist' ? ((f.dist && f.dist.docs) || []) : docsOf(f, what), t = o.sid ? l.filter(function (x) { return x.sid === o.sid; })[0] : l[l.length - 1];
        if (!t) return no('보낸 공문이 없습니다.');
        /* 회신은 그 공문에만 붙는다 — 앞 공문의 늦은 회신이 다시 보낸 공문의 상태를 바꾸지 않게 */
        if ((what === 'dist' || what === 'close') && t !== l[l.length - 1]) return no('다시 보낸 뒤라 앞 공문의 회신은 받지 않습니다.');
        if (t.status === '결재완료') return o.status === '결재완료' ? OK : no('결재완료된 공문입니다.');
        /* 반려·반송은 끝난 것이다. «기안 삭제»는 사람이 적은 것이라 온나라의 결재완료만 이긴다 */
        if (!live(t.status) && !(t.status === '기안 삭제' && o.status === '결재완료')) return no('이미 끝난 공문입니다.');
        if (!live(t.status) && (what === 'ext' || what === 'act') && t.covers.some(function (d) { return what === 'ext' ? extOf(f, d) : actOf(f, d); })) return no('같은 부서를 담은 다른 공문을 이미 보냈습니다.');
        if (t.status === '기안 삭제') t.revived = true;   /* 다시 열려 있던 동안 고친 내용은 보낸 공문과 다를 수 있다 — 화면이 밝힌다 */
        t.status = o.status;
        if (o.status === '결재완료') { t.apprDate = o.date || today(); t.prodNo = o.no || ''; }
        if (o.reason) t.reason = o.reason;
        flush();
        if ((o.status === '반려' || o.status === '반송') && t.byUid)
            push([t.byUid], short(f) + DOC_NAME[what] + o.status + (o.reason ? ' — ' + o.reason : ''), 'sbm-survey.html?form=' + f.id + '&tab=' + (what === 'dist' ? 'dist' : 'answers'));
        if (what === 'close' && o.status === '결재완료') lateDepts(f).forEach(function (d) { push(C().workUids(d), short(f) + ' — 추가 제출을 받습니다(보고할 때 미제출)', deptHref(f, d)); });
        return OK;
    }

    /* ================= 알림 ================= */
    function short(f) { return periodLabel(f.period).replace('년', '') + ' ' + AXIS[f.axis] + ' 온라인 이행점검'; }
    function deptHref(f, d) { return 'sbm-survey.html?form=' + f.id + '&dept=' + d; }
    function push(uids, title, href) {
        var L = global.DYLayout;
        uids = uids.filter(function (x, i) { return x && uids.indexOf(x) === i; });
        if (!L || !L.ntfPush || !uids.length) return;
        L.ntfPush({ cat: 'compliance', catLabel: '이행', toUids: uids, title: title, href: href, work: 'my-work.html?cat=comply', basis: /-CIV/.test(href) ? 'cse-11' : 'cse-5' });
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
    var URLS = {};
    function fileUrl(fid) { if (!fid) return ''; if (FMEM[fid]) return URLS[fid] = URLS[fid] || global.URL.createObjectURL(FMEM[fid]); return fstore()[fid] || ''; }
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
        var two = ['safety', 'env', 'culture', 'construct', 'facility', 'water', 'town_damyang'], three = ['env', 'culture', 'health', 'construct', 'facility', 'water'], as = {};
        all.forEach(function (d) { as[d] = ['IND1'].concat(two.indexOf(d) !== -1 ? ['IND2'] : [], three.indexOf(d) !== -1 ? ['IND3'] : []); });
        f.dist = { at: at, by: '박안전', due: due, targets: all, assign: as, skip: {}, note: note, changedAt: '', docs: [{
            sid: '재난안전과-4502-0', no: '재난안전과-4502', at: at, status: '결재완료', prodNo: '재난안전과-4507', apprDate: addDays(at, 1),
            docType: '외부발송', to: '수신자 참조', title: periodLabel(period) + ' 중대산업재해 이행사항 자체점검 실시 통보', body: docBody(f, { targets: all, due: due, note: note }),
            attach: [], annex: true, basis: [], recipients: all.slice(), targets: all.slice(), assign: clone(as), line: [], lineText: '', by: '박안전', byUid: 'u_jjt2', dept: '재난안전과' }] };
        var P = {}; f.parts.forEach(function (p) { P[p.code] = p; });
        function fill(code, over, limit) {
            var a = {}, n = 0;
            P[code].sections.forEach(function (s) { s.items.forEach(function (it) { if (limit != null && n >= limit) return; n++; a[it.id] = { v: scaleOf(s, it)[0] }; }); });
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
        AXIS: AXIS, ANS: ANS, LOCK_MSG: LOCK_MSG, lockMsg: lockMsg, DEFAULT_NOTE: DEFAULT_NOTE, scaleOf: scaleOf, scaleKind: function (s, it) { return s.scale && s.scale[0] === '양호' && !it ? 'G' : scaleOf(s, it)[0] || ''; },
        TYPES: TYPES, typeInfo: typeInfo, typeOf: typeOf, isJudge: isJudge, isReq: isReq, attachOf: attachOf, fileKind: fileKind, hasVal: hasVal, valText: valText, draftIssues: draftIssues, canUndo: canUndo, undo: undo, fileUrl: fileUrl,
        periodLabel: periodLabel, periodStart: periodStart, periodEnd: periodEnd, defaultTitle: defaultTitle, defaultDue: defaultDue, addDays: addDays, deptName: deptName,
        forms: forms, form: form, stateOf: stateOf, lockOf: lockOf, partsOf: partsOf, liveParts: liveParts, partCount: partCount, itemCounts: itemCounts, countText: countText,
        canSeeForm: canSeeForm, isTarget: isTarget, isOwner: isOwner, canEdit: canEdit, editGate: editGate, flush: flush,
        create: create, setItem: setItem, addItem: addItem, delItem: delItem, moveItem: moveItem, setSection: setSection, addSection: addSection, delSection: delSection, moveSection: moveSection,
        setPart: setPart, addPart: addPart, delPart: delPart, findItem: findItem, findSec: findSec,
        distIssue: distIssue, setPending: setPending, dropPending: dropPending, sent: sent, canResend: canResend, lastDoc: lastDoc, updateDist: updateDist, docChips: docChips, docBody: docBody,
        resp: resp, progressOf: progressOf, submitted: submitted, isLate: isLate, resultOf: resultOf, counts: counts, tally: tally, missing: missing, writable: writable,
        shown: shown, box: box, unitsOf: unitsOf, unitName: unitName, setAnswer: setAnswer, addUnit: addUnit, setUnit: setUnit, delUnit: delUnit, setNone: setNone, copyUnit: copyUnit,
        UNITS: UNITS, unitOf: unitOf, unitKinds: unitKinds, sourceRows: sourceRows, CARRY: CARRY, carryOf: carryOf, carryLive: carryLive, carryVal: carryVal, carryOk: carryOk, setCarry: setCarry, carrySummary: carrySummary,
        deptCodes: deptCodes, fixedPart: fixedPart, codesIn: codesIn, assigned: assigned, partsFor: partsFor, evidence: evidence, prevForm: prevForm, defaultAssign: defaultAssign, normDist: normDist, assignIssue: assignIssue, partStarted: partStarted, partSummary: partSummary, addOwnPart: addOwnPart, prepare: prepare, conInfo: conInfo, answeredUnit: answeredUnit,
        rollup: rollup, SELF: SELF, SELF_NOTE: SELF_NOTE, setAsk: setAsk, closeCheck: closeCheck, closeGate: closeGate, closeDocs: closeDocs, closeGone: closeGone, docGone: docGone, docsOf: docsOf, lateDepts: lateDepts, isLateDept: isLateDept, lockFor: lockFor, extOf: extOf, extReady: extReady, extGate: extGate, sendExt: sendExt, actDepts: actDepts, actOf: actOf, actGate: actGate, sendAct: sendAct, live: live,
        contractRows: contractRows, submitIssues: submitIssues, submit: submit, beginEdit: beginEdit, dropEdit: dropEdit, unsubmit: unsubmit,
        reviewGate: reviewGate, canReview: canReview, approve: approve, giveBack: giveBack, unconfirm: unconfirm, canRemind: canRemind, reminds: reminds, contactText: contactText, remind: remind,
        ownerOf: ownerOf, ownerGate: ownerGate, ownerWritable: ownerWritable, setOwner: setOwner, ownerCounts: ownerCounts, ownerDone: ownerDone, ownerReopen: ownerReopen,
        summary: summary, itemStats: itemStats, sectionStats: sectionStats, answerMap: answerMap, pick: pick, nones: nones, closeReady: closeReady, closeTitle: closeTitle, closeForm: closeForm, receive: receive,
        keep: keep, openFile: openFile, reset: reset
    };
})(window);
