/* =====================================================================
   survey.js · 온라인 이행점검 화면 (전역 SVY)
   ---------------------------------------------------------------------
   보기 셋 — A 목록 / B 점검표 관리(문항·배포·응답) / C 작성·응답 보기.
   주소가 보기를 정한다: ?form= &tab= / ?form= &dept= &part= &unit= &sec= / &owner=1
   · 저장·판정은 DYSV 한 곳. 화면은 반환값(ok)을 보고 말한다.
   · 모달은 만들기·확인 창·공문뿐. 편집·작성·검토·반려 사유는 본문에서 펼친다.
   · 글자를 치는 동안 화면을 다시 그리지 않는다 — 바뀐 조각만 갈아 끼운다.
   ===================================================================== */
(function (global) {
    'use strict';

    var D = global.DYSV, V = global.DYV2, C = global.DEPTCHK, doc = global.document;
    function R() { return global.DYROLE; }
    function me() { return R().current() || {}; }
    function esc(s) { return V.esc(s); }
    /* 인라인 핸들러 인자 — 작은따옴표 문자열 안에 안전하게 넣는다 */
    function q(s) { return esc(String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")); }
    function toast(m) { V.toast(m); }
    function $(id) { return doc.getElementById(id); }
    function own() { return R().OWNER_DEPT; }
    function isSafety() { return me().deptId === own(); }
    function chip(t) { return '<span class="chip-status chip-sm ' + V.toneOf(t) + '">' + esc(t) + '</span>'; }
    function md(iso) { return String(iso || '').slice(5, 10); }
    function dday(iso) { var n = V.daysTo(iso); return n >= 0 ? 'D-' + n : 'D+' + (-n); }
    function dueText(f) { return md(f.dist.due) + (D.lockOf(f) ? '' : ' (' + dday(f.dist.due) + ')'); }
    function btn(label, act, cls, attr) { return '<button type="button" class="btn ' + (cls || 'btn-outline') + '" onclick="' + act + '"' + (attr ? ' ' + attr : '') + '>' + label + '</button>'; }
    function said(r, okMsg) { if (!r.ok) { toast(r.why); return false; } if (okMsg) toast(okMsg); return true; }
    function partName(p) { return (p.label ? p.label + ' ' : '') + shortTitle(p); }
    var SHORT = { IND0: '총괄 점검표', IND1: '일반업무', IND2: '시설물·현업근로자', IND3: '도급·용역·위탁', CIV1: '공중이용시설', CIV2: '원료·제조물' };
    function shortTitle(p) { var t = global.DYSVT.parts.filter(function (x) { return x.code === p.code; })[0]; return t && t.title === p.title && SHORT[p.code] ? SHORT[p.code] : p.title; }
    function unitLabel(p) { return p.audience === 'owner' ? '재난안전과 1부' : D.unitOf(p) ? D.unitOf(p).per + ' 1부' : '부서 1부'; }
    function josa(w, a, b) { return V.josa(w, a, b); }

    /* 선 아이콘 한 벌 — 문항 유형과 속성 줄 */
    var IC = {
        check: '<path d="M9 11l3 3 8-8"/><path d="M20 12v7a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h10"/>', grade: '<path d="M4 20V14M10 20V9M16 20V4"/>',
        single: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>', multi: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 12l3 3 5-6"/>',
        text: '<path d="M4 9h16M4 15h9"/>', long: '<path d="M4 6h16M4 10h16M4 14h16M4 18h9"/>', number: '<path d="M9 4L7 20M17 4l-2 16M4 9h17M3 15h17"/>',
        date: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>', photo: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-8 8"/>',
        file: '<path d="M14 3H7a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V7z"/><path d="M14 3v4h4"/>', clip: '<path d="M20 11l-8 8a5 5 0 0 1-7-7l9-9a3 3 0 0 1 5 5l-9 9a1 1 0 0 1-2-2l8-8"/>',
        law: '<path d="M12 3v18M6 21h12M5 7h14M5 7l-3 7h6zM19 7l-3 7h6z"/>', cycle: '<path d="M4 12a8 8 0 0 1 14-5l2 2M20 12a8 8 0 0 1-14 5l-2-2M20 4v5h-5M4 20v-5h5"/>',
        req: '<path d="M12 4v16M5 8l14 8M19 8L5 16"/>', unit: '<path d="M4 17V7h16v10M8 7v4M12 7v6M16 7v4"/>', plus: '<path d="M12 5v14M5 12h14"/>', down: '<path d="M6 9l6 6 6-6"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>'
    };
    function ic(k) { return '<svg class="svy-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + IC[k] + '</svg>'; }
    function typeName(s, it) { return D.typeInfo(D.typeOf(s, it)).label; }
    function attachName(it) { var a = D.attachOf(it); return a === 'image' ? '사진' : a === 'file' ? '파일' : ''; }

    /* ================= 주소 ================= */
    var S = { open: null, secOpen: null, partTitle: false, dist: null, ret: null, stat: {}, stash: {}, touched: {}, missOnly: false, unitEdit: null, noneOpen: {}, print: '' };
    var Q = {};
    function readQ() { var p = new URLSearchParams(location.search); Q = {}; p.forEach(function (v, k) { Q[k] = v; }); }
    function url(o) { var s = Object.keys(o).filter(function (k) { return o[k] != null && o[k] !== ''; }).map(function (k) { return k + '=' + encodeURIComponent(o[k]); }).join('&'); return 'sbm-survey.html' + (s ? '?' + s : ''); }
    function go(o, keep) {
        var was = Q; D.flush();
        history.pushState(null, '', url(o)); readQ();
        S.menu = S.hl = null; S.open = S.secOpen = S.ret = S.unitEdit = null; S.partTitle = false;
        render();
        if (keep) return;
        /* 같은 점검표 안에서 구역을 옮길 때는 머리글을 다시 지나게 하지 않는다 — 구역 첫머리로 가고 초점도 거기 둔다 */
        var h = $('svy-step'), same = Q.part && was.form === Q.form && (was.dept || '') === (Q.dept || '') && (was.owner || '') === (Q.owner || '') && (was.preview || '') === (Q.preview || '');
        if (h && same) { h.scrollIntoView({ block: 'start' }); var t = h.querySelector('[data-h]') || h; t.setAttribute('tabindex', '-1'); t.focus({ preventScroll: true }); }
        else { try { global.scrollTo(0, 0); } catch (e) {} }
    }
    /* 왼쪽 목록에서 지금 자리가 보이게 한다 */
    function sideShow() { var n = mount.querySelector('.svy-side'), on = n && [].slice.call(n.querySelectorAll('.is-on')).pop(); if (on && n.scrollHeight > n.clientHeight) n.scrollTop = Math.max(0, on.offsetTop - n.clientHeight / 2); }
    function openForm(id) { go({ form: id }); }
    /* 링크 — 새 탭으로도 열리도록 실제 href 를 갖는다 */
    function link(o, label, cls, attr) { return '<a class="' + (cls || 'svy-link') + '" href="' + esc(url(o)) + '" onclick="return SVY.nav(event,this)"' + (attr ? ' ' + attr : '') + '>' + label + '</a>'; }
    function nav(e, el) {
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.button) return true;
        var p = {}; new URL(el.href).searchParams.forEach(function (v, k) { p[k] = v; });
        go(p, el.hasAttribute('data-keep')); return false;
    }
    function back(label, o) { return '<a class="detail-back-link svy-back" href="' + esc(url(o || {})) + '" onclick="return SVY.nav(event,this)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6"/></svg>' + esc(label || '온라인 이행점검') + '</a>'; }

    /* ================= 그리기 ================= */
    var mount = null;
    function init(el) {
        mount = el; readQ(); defineDoc();
        doc.addEventListener('pointerdown', function (e) { if (S.menu && !(e.target.closest && e.target.closest('.svy-menu,[data-menu]'))) menuClose(); });
        doc.addEventListener('pointerover', tipShow); doc.addEventListener('focusin', tipShow); global.addEventListener('scroll', tipHide, true);
        global.addEventListener('popstate', function () { readQ(); render(); });
        render();
        /* 페이지 제목은 레이아웃이 나중에 끼운다 — 제목 줄 버튼을 그 뒤에 한 번 더 붙인다 */
        if (doc.readyState !== 'complete') { doc.addEventListener('DOMContentLoaded', head); global.addEventListener('load', head); }
    }
    function head() {
        var host = doc.querySelector('.dy-page-title'); if (!host) return;
        var old = host.querySelector('.page-head-action'); if (old) old.remove();
        if (Q.form || !D.isOwner()) return;
        var w = doc.createElement('div'); w.className = 'page-head-action';
        w.innerHTML = btn('＋ 점검표 만들기', 'SVY.createOpen()', 'btn-primary btn-sm');
        host.appendChild(w);
    }
    /* 다시 그려도 포커스와 스크롤을 잃지 않는다 */
    function render() {
        if (!mount) return;
        var ae = doc.activeElement, id = ae && mount.contains(ae) ? ae.id : '', y = global.scrollY;
        mount.innerHTML = view();
        head();
        if (id && $(id)) $(id).focus({ preventScroll: true });
        try { global.scrollTo(0, y); } catch (e) {}
        tipHide(); sideShow(); land();
    }
    /* 주소가 가리키는 문항·구역을 화면에 보인다 — 한 번만 옮긴다 */
    var landed = '';
    function land() {
        var k = location.search; if (landed === k) return; landed = k;
        if (Q.hl && $('svy-q-' + Q.hl)) setTimeout(function () { hit(Q.hl); }, 0);
        if (Q.q && $('svy-qc-' + Q.q)) setTimeout(function () { var e = $('svy-qc-' + Q.q); if (e) e.scrollIntoView({ block: 'center' }); }, 0);
        if (Q.at && Q.dept) setTimeout(function () { var i = Q.at.indexOf('.'); jump(Q.at.slice(0, i), Q.at.slice(i + 1)); }, 0);
    }
    /* 그림 풍선 안내 — 마우스와 키보드 초점에서 같은 값을 보인다 */
    function tipHide() { var t = $('svy-tip'); if (t) t.hidden = true; }
    function tipShow(e) {
        var el = e.target && e.target.closest ? e.target.closest('#svy-app [data-tip]') : null; if (!el) { tipHide(); return; }
        var t = $('svy-tip'); if (!t) { t = doc.createElement('div'); t.id = 'svy-tip'; t.className = 'svy-tip'; t.setAttribute('aria-hidden', 'true'); doc.body.appendChild(t); }
        t.textContent = el.getAttribute('data-tip'); t.hidden = false;
        var r = el.getBoundingClientRect(), w = t.offsetWidth, h = t.offsetHeight;
        t.style.left = Math.max(8, Math.min(r.left + r.width / 2 - w / 2, doc.documentElement.clientWidth - w - 8)) + 'px';
        t.style.top = (r.top - h - 8 > 0 ? r.top - h - 8 : r.bottom + 8) + 'px';
    }
    function view() {
        if (!Q.form) return listView();
        var f = D.form(Q.form);
        if (!f || !D.canSeeForm(f)) return bounce('열 수 없는 점검표입니다.');
        if (Q.owner) return isSafety() || me().tier === 'head' ? (!f.dist ? bounce('배포되지 않은 점검표입니다.') : D.liveParts(f, 'owner').length ? ownerView(f) : bounce('이 점검표에는 총괄 점검표가 없습니다.')) : bounce('총괄 점검표는 재난안전과가 작성합니다.');
        if (Q.dept) {
            if (!R().inScope(Q.dept)) return bounce('조회 범위 밖 부서입니다.');
            if (!f.dist) return bounce('배포되지 않은 점검표입니다.');
            return deptView(f, Q.dept);
        }
        if (isSafety() || me().tier === 'head') return manageView(f);
        return f.dist ? (Q.dept = me().deptId, deptView(f, me().deptId)) : bounce('배포되지 않은 점검표입니다.');
    }
    function bounce(msg) { history.replaceState(null, '', 'sbm-survey.html'); readQ(); setTimeout(function () { toast(msg); }, 0); return listView(); }

    /* ================= 보기 A · 목록 ================= */
    function sample(f) { return f.id === 'SV-2026-H2-IND' ? ' ' + V.sampleChip('예시로 만든 점검표와 부서 응답입니다.') : ''; }
    function listView() {
        var fs = D.forms().filter(D.canSeeForm), mgr = isSafety() || me().tier === 'head';
        var h = V.notice('svy-list', mgr ? '<b>점검표를 배포</b>하면 부서가 화면에서 문항에 답해 제출합니다.' : '<b>문항마다 이행·미이행·해당없음</b>을 골라 제출합니다.',
            '답은 고르는 즉시 저장됩니다. 파일로 작성해 올리는 점검은 이행점검 메뉴에서 합니다.', { foldedByDefault: true });
        if (!mgr) return h + R().readOnlyNote('점검표 작성·제출', me().deptId) + myCards(fs);
        if (isSafety()) h += fs.filter(function (f) { return D.isTarget(f, own()) && !D.lockFor(f, own()); }).map(function (f) {
            var a = mainAct(f, own()), p = D.progressOf(f, own());
            return '<div class="svy-mine"><div><b>우리 부서(재난안전과) 작성</b> ' + esc(D.periodLabel(f.period) + ' ' + D.AXIS[f.axis]) + ' ' + chip(p) + ' <span class="svy-sub">기한 ' + dueText(f) + ' · ' + esc(progText(f, own())) + '</span></div>' + a + '</div>';
        }).join('');
        if (!fs.length) return h + '<div class="v2-empty">아직 만든 점검표가 없습니다' + (D.isOwner() ? ' — [＋ 점검표 만들기]로 시작합니다' : '') + '</div>';
        return h + '<div class="svy-scroll"><table class="table-figma svy-list"><thead><tr><th>점검표</th><th>상태</th><th>문항(부서/총괄)</th><th>대상</th><th>제출</th><th>확인 대기</th><th>기한</th></tr></thead><tbody>' +
            fs.map(function (f) {
                var n = D.itemCounts(f), s = D.summary(f), st = D.stateOf(f);
                return '<tr><td>' + link({ form: f.id, tab: f.dist ? 'answers' : 'items' }, esc(f.title)) + sample(f) + '</td><td>' + chip(st) + (f.pending ? '<div class="svy-sub">시달 공문 기안 중</div>' : '') + '</td>' +
                    '<td>' + n.dept + ' / ' + n.owner + '</td><td>' + (f.dist ? s.total + '곳' : '-') + '</td><td>' + (f.dist ? s.submitted + ' / ' + s.total : '-') + '</td><td>' + (f.dist ? s.wait + '건' : '-') + '</td><td>' + (f.dist ? dueText(f) : '-') + '</td></tr>';
            }).join('') + '</tbody></table></div>';
    }
    function progText(f, d) {
        var c = D.counts(f, d, true);
        return '답한 문항 ' + c.answered + (c.total == null ? ' / —' : ' / ' + c.total);
    }
    function mainAct(f, d) {
        var p = D.progressOf(f, d), w = D.writable(f, d).ok, c = D.counts(f, d, true), l;
        if (p === '확인 완료' || D.lockFor(f, d)) l = p === '미제출' ? '응답 보기' : '점검표 보기';
        else if (p === '확인 대기') l = w ? '이어서 고치기' : '제출 내용 보기';
        else if (!w) l = '응답 보기';
        else l = p === '반려' ? '다시 제출' : c.started ? '이어서 작성' : '작성하기';
        return link({ form: f.id, dept: d }, l, 'btn ' + (w ? 'btn-primary' : 'btn-outline'));
    }
    function myCards(fs) {
        var d = me().deptId, cur = fs.filter(function (f) { return !D.lockFor(f, d); }), past = fs.filter(function (f) { return D.lockFor(f, d); });
        var card = function (f) {
            var p = D.progressOf(f, d), r = D.resp(f.id, d), c = D.counts(f, d, true);
            return '<section class="card svy-card"><div class="svy-card-h"><h2>' + esc(f.title) + sample(f) + '</h2>' + chip(p) + (p === '미제출' && c.started ? ' ' + chip('작성 중') : '') + '</div>' +
                '<p class="svy-sub">기한 ' + dueText(f) + (D.stateOf(f) === '기한 경과' ? ' ' + chip('기한 경과') : '') + ' · 재난안전과 ' + md(f.dist.at) + ' 배포 · ' + esc(progText(f, d)) + '</p>' +
                '<p class="svy-sub">작성할 점검표 — ' + D.partsFor(f, d, true).map(function (x) { return esc(shortTitle(x)) + (D.unitOf(x) ? '(' + D.unitOf(x).label + '별) ' : ' ') + D.partCount(x) + '문항'; }).join(' · ') + '</p>' +
                (p === '반려' ? '<div class="svy-warn"><b>반려</b> — ' + esc(r.confirm.reason) + '</div>' : '') +
                (D.canRemind(f, d) && me().tier !== 'staff' ? '<p class="svy-sub">' + remindText(f, d) + '</p>' : '') +
                '<div class="svy-card-f">' + (D.canRemind(f, d) ? btn('독촉', "SVY.remindAsk('" + f.id + "','" + d + "')") : '') + mainAct(f, d) + '</div></section>';
        };
        return '<h2 class="svy-h">' + esc(me().deptName || '') + '</h2>' + (cur.length ? cur.map(card).join('') : '<div class="v2-empty">재난안전과가 점검표를 배포하면 여기서 작성합니다.</div>') +
            '<details class="svy-past"><summary>지난 점검표 ' + past.length + '건</summary>' + past.map(card).join('') + '</details>';
    }

    /* 만들기 — 모달 1개 */
    function createOpen() {
        if (!D.isOwner()) { toast('점검표 만들기는 재난안전과 담당자가 합니다.'); return; }
        var t = V.today(), y = +t.slice(0, 4), cur = y + (+t.slice(5, 7) <= 6 ? '-H1' : '-H2');
        var opt = function (v, l, sel) { return '<option value="' + v + '"' + (sel ? ' selected' : '') + '>' + esc(l) + '</option>'; };
        var ps = []; [y, y + 1].forEach(function (n) { ps.push(n + '-H1', n + '-H2'); });
        var fs = D.forms();
        V.openModal('점검표 만들기',
            '<div class="svy-form"><label class="form-label" for="svy-c-per">회차</label><select class="form-select" id="svy-c-per" onchange="SVY.createSync(true)">' + ps.map(function (p) { return opt(p, D.periodLabel(p), p === cur); }).join('') + '</select>' +
            '<label class="form-label" for="svy-c-axis">점검 종류</label><select class="form-select" id="svy-c-axis" onchange="SVY.createSync(true)">' + Object.keys(D.AXIS).map(function (k) { return opt(k, D.AXIS[k]); }).join('') + '</select>' +
            '<fieldset class="svy-fs"><legend class="form-label">시작 방법</legend>' +
                '<label><input type="radio" name="svy-c-start" value="template" checked onchange="SVY.createSync()"> 전달 양식에서 시작 <span class="svy-sub" id="svy-c-n"></span></label>' +
                '<label><input type="radio" name="svy-c-start" value="copy"' + (fs.length ? '' : ' disabled') + ' onchange="SVY.createSync()"> 지난 점검표 복사</label>' +
                '<select class="form-select" id="svy-c-from" aria-label="복사할 점검표" hidden>' + fs.map(function (f) { return opt(f.id, f.title); }).join('') + '</select>' +
                '<label><input type="radio" name="svy-c-start" value="blank" onchange="SVY.createSync()"> 빈 점검표</label></fieldset>' +
            '<label class="form-label" for="svy-c-title">제목</label><input class="form-input" id="svy-c-title" value="' + esc(D.defaultTitle(cur, 'industrial')) + '">' +
            '<div id="svy-c-dup" aria-live="polite"></div></div>',
            btn('취소', 'DYV2.closeModal()', 'btn-secondary') + btn('만들기', 'SVY.createGo()', 'btn-primary', 'id="svy-c-go"'));
        createSync(true);
    }
    function createVal() { var r = doc.querySelector('input[name="svy-c-start"]:checked'); return { axis: $('svy-c-axis').value, period: $('svy-c-per').value, start: r ? r.value : '', from: $('svy-c-from').value, title: $('svy-c-title').value }; }
    function createSync(title) {
        var v = createVal(), f = D.form('SV-' + v.period + '-' + (v.axis === 'citizen' ? 'CIV' : 'IND')), tp = global.DYSVT.parts.filter(function (p) { return p.axis === v.axis; }), fr = D.forms().filter(function (x) { return x.axis === v.axis; }), cp = doc.querySelector('input[name="svy-c-start"][value="copy"]');
        $('svy-c-n').textContent = '서식 ' + tp.length + '개 · ' + tp.reduce(function (n, p) { return n + p.sections.reduce(function (m, x) { return m + x.items.length; }, 0); }, 0) + '문항';
        if (title) { $('svy-c-from').innerHTML = fr.map(function (x) { return '<option value="' + x.id + '">' + esc(x.title) + '</option>'; }).join(''); cp.disabled = !fr.length; if (cp.checked && !fr.length) { doc.querySelector('input[name="svy-c-start"][value="template"]').checked = true; v = createVal(); } }
        $('svy-c-from').hidden = v.start !== 'copy';
        if (title) $('svy-c-title').value = D.defaultTitle(v.period, v.axis);
        $('svy-c-go').disabled = !!f;
        $('svy-c-dup').innerHTML = f ? '<p class="svy-warn">이미 있습니다 — ' + esc(f.title) + ' ' + btn('열기', "DYV2.closeModal();SVY.openForm('" + f.id + "')", 'btn-sm btn-outline') + '</p>' : '';
    }
    function createGo() {
        var r = D.create(createVal()); if (!said(r)) return;
        V.closeModal(); toast('점검표를 만들었습니다'); go({ form: r.id, tab: 'items' });
    }

    /* ================= 보기 B · 점검표 관리 ================= */
    function manageView(f) {
        if (Q.preview) return previewView(f);
        var tab = Q.tab || (f.dist ? 'answers' : 'items'), n = D.itemCounts(f);
        var tabs = [['items', '문항'], ['dist', '배포']].concat(f.dist ? [['answers', '응답']] : []);
        if (!tabs.some(function (t) { return t[0] === tab; })) tab = 'items';
        Q.tab = tab;
        return back() + '<div class="svy-top"><h2>' + esc(f.title) + sample(f) + '</h2>' + chip(D.stateOf(f)) +
                (tab === 'items' ? link({ form: f.id, tab: 'items', preview: 1 }, '부서 화면으로 미리보기', 'btn btn-outline btn-sm svy-push') : '') + '</div>' +
            '<div class="svy-tabs"><div class="sub-tabs" role="tablist">' + tabs.map(function (t) {
                return '<button type="button" role="tab" id="svy-tab-' + t[0] + '" aria-selected="' + (t[0] === tab) + '" class="sub-tab' + (t[0] === tab ? ' active' : '') + '" onclick="SVY.tab(\'' + t[0] + '\')">' + t[1] + '</button>';
            }).join('') + '</div><span class="svy-sub" id="svy-cnt">' + cntText(f, n) + '</span></div>' +
            (tab === 'items' ? itemsTab(f) : tab === 'dist' ? distTab(f) : answersTab(f));
    }
    function cntText(f, n) { return (n = n || D.itemCounts(f), D.countText(f, n)) + (n.owner ? ' · 총괄 ' + n.owner + '개' : '') + (n.off ? ' · 뺀 문항 ' + n.off + '개' : '') + (f.savedAt && !f.dist ? ' · 저장됨 ' + esc(f.savedAt.slice(11)) : ''); }
    function unitNums(f, c) { return D.unitKinds(f).map(function (u) { return u.label + ' ' + c[u.cnt]; }).join(' · '); }
    function tab(t) { go({ form: Q.form, tab: t }); }
    function F() { return D.form(Q.form); }
    function syncCnt() { var u = $('svy-undo-w'); if (u) u.innerHTML = undoBar(); var el = $('svy-cnt'); if (el) el.innerHTML = cntText(F()); }

    /* ── 문항 탭 ── */
    function itemsTab(f) {
        var edit = D.canEdit(f), g = D.editGate(f), ps = D.partsOf(f);
        var p = ps.filter(function (x) { return x.code === Q.part; })[0] || ps[0];
        var pre = !edit ? '<div class="check-notice">' + esc(f.dist ? '배포한 점검표입니다 — 문항은 볼 수만 있습니다.' : g.why) + '</div>' : '';
        return pre + '<div class="svy-split"><nav class="svy-side" aria-label="서식"><b class="svy-side-h">서식</b>' + ps.map(function (x) {
            return '<button type="button" id="svy-p-' + x.code + '" class="svy-side-i' + (x === p ? ' is-on' : '') + (x.on ? '' : ' is-off') + '"' + (x === p ? ' aria-current="true"' : '') + ' onclick="SVY.part(\'' + x.code + '\')"><span>' + esc(partName(x)) + (x.on ? '' : ' (뺌)') + '</span><em>' +
                x.sections.reduce(function (n, s) { return n + (x.on && s.on ? s.items.filter(function (i) { return i.on; }).length : 0); }, 0) + '</em></button>' + (x === p && x.sections.length > 1 ? x.sections.map(function (y) { return '<button type="button" class="svy-side-i is-sec' + (y.on ? '' : ' is-off') + '" onclick="SVY.toSec(\'' + y.sid + '\')"><span>' + esc(y.title) + '</span><em>' + y.items.filter(function (i) { return i.on; }).length + '</em></button>'; }).join('') : '');
        }).join('') + (edit ? btn('＋ 서식 추가', 'SVY.addPart()', 'btn-outline btn-sm') : '') + '</nav><div class="svy-main">' +
            (p ? partPane(f, p, edit) : '<div class="v2-empty">서식이 없습니다' + (edit ? ' — [＋ 서식 추가]로 시작합니다' : '') + '</div>') + '</div></div><div id="svy-undo-w">' + undoBar() + '</div>';
    }
    function undoBar() { var w = D.canUndo(Q.form); return w ? '<div class="svy-undo" role="status"><span>' + esc(w) + '</span>' + btn('되돌리기', 'SVY.undo()', 'btn-sm btn-primary', 'id="svy-undo-b"') + '</div>' : ''; }
    function partPane(f, p, edit) {
        return '<div class="svy-part-h"><h3>' + esc((p.label ? p.label + ' ' : '') + p.title) + '</h3><span class="svy-sub">' + unitLabel(p) + '</span>' +
            (edit ? '<span class="svy-acts">' + btn('이름 고치기', 'SVY.partTitle()', 'btn-sm btn-outline') + btn(p.on ? '서식 빼기' : '서식 넣기', "SVY.setPart('" + p.code + "',{on:" + !p.on + "})", 'btn-sm btn-outline') + (p.custom ? btn('삭제', "SVY.delPart('" + p.code + "')", 'btn-sm btn-outline') : '') + '</span>' : '') + '</div>' +
            (edit && S.partTitle ? '<div class="svy-edit"><label class="form-label" for="svy-pt">서식 이름</label><input class="form-input" id="svy-pt" value="' + esc(p.title) + '" oninput="SVY.partText(\'' + p.code + '\',this)"><p class="svy-err" id="svy-pt-err" role="alert"></p>' + btn('닫기', 'SVY.partTitle()', 'btn-sm btn-outline') + '</div>' : '') +
            p.sections.map(function (s) { return secBlock(f, p, s, edit); }).join('') +
            (edit ? '<div class="svy-add">' + btn('＋ 구역 추가', "SVY.addSec('" + p.code + "')", 'btn-outline') + '</div>' : '');
    }
    function scaleText(s) { return s.scale.join(' / '); }
    function secBlock(f, p, s, edit) {
        var i = p.sections.indexOf(s);
        return '<section class="svy-fs2' + (s.on && p.on ? '' : ' is-off') + '" id="svy-s-' + s.sid + '"><div class="card svy-fh"><div class="svy-sec-h"><h4>' + esc(s.title) + (s.on ? '' : ' (뺌)') + '</h4><span class="svy-sub">' + s.items.filter(function (x) { return x.on; }).length + '문항</span>' +
            (edit ? '<span class="svy-acts">' + btn('구역 고치기', "SVY.secOpen('" + s.sid + "')", 'btn-sm btn-outline', 'aria-expanded="' + (S.secOpen === s.sid) + '" id="svy-so-' + s.sid + '"') +
                btn('▲', "SVY.moveSec('" + s.sid + "',-1)", 'btn-sm btn-outline', 'id="svy-su-' + s.sid + '" aria-label="' + esc(s.title) + ' 위로"' + (i === 0 ? ' disabled' : '')) + btn('▼', "SVY.moveSec('" + s.sid + "',1)", 'btn-sm btn-outline', 'id="svy-sd-' + s.sid + '" aria-label="' + esc(s.title) + ' 아래로"' + (i === p.sections.length - 1 ? ' disabled' : '')) + '</span>' : '') + '</div>' + guide(s) +
            (edit && S.secOpen === s.sid ? secEdit(s) : '') + '</div>' +
            s.items.map(function (it, n) { return (edit ? insLine(s, n) : '') + itemRow(s, it, n, edit); }).join('') +
            (edit ? '<div class="svy-addw">' + btn(ic('plus') + ' 문항 추가', "SVY.menu('add','" + s.sid + "')", 'svy-addb', 'id="svy-ab-' + s.sid + '" data-menu aria-haspopup="menu" aria-expanded="' + menuIs('add', s.sid) + '"') + (menuIs('add', s.sid) ? typeMenu() : '') + '</div>' : s.items.length ? '' : '<p class="v2-empty">문항이 없습니다</p>') + '</section>';
    }
    /* 문항 사이 끼워 넣기 — 줄에 마우스를 올리거나 초점이 가면 ＋ 가 나온다 */
    function insLine(s, n) {
        var k = s.sid + '#' + n, on = menuIs('ins', k);
        return '<div class="svy-ins' + (on ? ' is-on' : '') + '"><button type="button" data-menu id="svy-in-' + k + '" aria-haspopup="menu" aria-expanded="' + on + '" aria-label="' + (n + 1) + '번 앞에 문항 넣기" onclick="SVY.menu(\'ins\',\'' + k + '\')">' + ic('plus') + '</button>' + (on ? typeMenu() : '') + '</div>';
    }
    /* ── 유형 메뉴 — 이름으로 찾고, 화살표와 Enter 로 고른다 ── */
    function menuIs(at, k) { return !!(S.menu && S.menu.at === at && S.menu.k === k); }
    function typeMenu(now) {
        var last = '';
        return '<div class="svy-menu" id="svy-menu" onkeydown="SVY.menuKey(event)"><input class="form-input" id="svy-mq" type="text" placeholder="유형 찾기" aria-label="문항 유형 찾기" autocomplete="off" oninput="SVY.menuFind(this.value)"><div role="menu" aria-label="문항 유형">' + D.TYPES.map(function (t) {
            var h = t.g !== last ? '<p class="svy-menu-g" role="presentation">' + t.g + '</p>' : ''; last = t.g;
            return h + '<button type="button" role="menuitemradio" aria-checked="' + (now === t.k) + '" class="svy-menu-i" data-t="' + esc(t.label + ' ' + t.desc + ' ' + t.g) + '" onclick="SVY.menuPick(\'' + t.k + '\')">' + ic(t.k) + '<span><b>' + t.label + '</b><small>' + t.desc + '</small></span></button>';
        }).join('') + '<p class="svy-sub" id="svy-menu-0" hidden>맞는 유형이 없습니다</p></div></div>';
    }
    function menu(at, k) {
        S.menu = menuIs(at, k) ? null : { at: at, k: k }; D.flush(); render();
        if (S.menu && $('svy-mq')) { $('svy-mq').focus({ preventScroll: true }); $('svy-menu').scrollIntoView({ block: 'nearest' }); }
    }
    function menuClose(back) { if (!S.menu) return; var m = S.menu; S.menu = null; render(); if (back) { var b = $({ ins: 'svy-in-', add: 'svy-ab-', type: 'svy-tb-' }[m.at] + m.k); if (b) b.focus({ preventScroll: true }); } }
    function menuFind(v) {
        var l = [].slice.call(doc.querySelectorAll('.svy-menu-i')), n = 0; v = v.replace(/^\//, '').trim();
        l.forEach(function (b) { b.hidden = !!v && b.getAttribute('data-t').indexOf(v) === -1; if (!b.hidden) n++; });
        [].forEach.call(doc.querySelectorAll('.svy-menu-g'), function (g) { g.hidden = !!v; }); $('svy-menu-0').hidden = n > 0;
    }
    function menuKey(e) {
        var l = [].filter.call(doc.querySelectorAll('.svy-menu-i'), function (b) { return !b.hidden; }), i = l.indexOf(doc.activeElement);
        if (e.key === 'Escape') { e.preventDefault(); menuClose(true); }
        else if (e.key === 'ArrowDown') { e.preventDefault(); if (l.length) l[(i + 1) % l.length].focus(); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); if (i <= 0) $('svy-mq').focus(); else l[i - 1].focus(); }
        else if (e.key === 'Enter' && doc.activeElement === $('svy-mq')) { e.preventDefault(); if (l.length) l[0].click(); }
    }
    function menuPick(t) {
        var m = S.menu; if (!m) return; S.menu = null;
        if (m.at === 'type') { said(D.setItem(Q.form, m.k, { type: t })); render(); var b = $('svy-tb-' + m.k); if (b) b.focus({ preventScroll: true }); return; }
        var x = m.k.split('#'), r = D.addItem(Q.form, x[0], null, t, m.at === 'ins' ? +x[1] : null);
        if (!said(r)) { render(); return; }
        S.open = r.id; render(); openedFocus(true);
    }
    function openedFocus(sel) { var t = $('svy-e-text'); if (!t) return; t.focus({ preventScroll: true }); if (sel) t.select(); var c = t.closest('.svy-b'); if (c) c.scrollIntoView({ block: 'nearest' }); }
    function guide(s) {
        var a = (s.evidence || []).map(function (x) { return '(증빙자료) ' + x; }).concat(s.notes || []);
        return a.length ? '<p class="svy-guide">' + a.map(esc).join('<br>') + '</p>' : '';
    }
    function secEdit(s) {
        var id = s.sid, ta = function (k, l) { return '<label class="form-label" for="svy-se-' + k + '">' + l + '</label><textarea class="form-textarea" id="svy-se-' + k + '" rows="2" oninput="SVY.secText(\'' + id + '\',\'' + k + '\',this)">' + esc((s[k] || []).join('\n')) + '</textarea>'; };
        return '<div class="svy-edit"><label class="form-label" for="svy-se-title">제목</label><input class="form-input" id="svy-se-title" value="' + esc(s.title) + '" oninput="SVY.secText(\'' + id + '\',\'title\',this)"><p class="svy-err" id="svy-se-err" role="alert"></p>' +
            ta('evidence', '증빙자료 안내 (한 줄에 하나)') + ta('notes', '※ 주석 (한 줄에 하나)') +
            '<label class="form-label" for="svy-se-scale">전달 양식 문항의 답</label><select class="form-select" id="svy-se-scale" onchange="SVY.setSec(\'' + id + '\',{scale:this.value})"><option value="Y"' + (D.scaleKind(s) === 'Y' ? ' selected' : '') + '>이행 / 미이행 / 해당없음</option><option value="G"' + (D.scaleKind(s) === 'G' ? ' selected' : '') + '>양호 / 보통 / 미흡</option></select>' +
            '<label class="svy-ck"><input type="checkbox" id="svy-se-on"' + (s.on ? ' checked' : '') + ' onchange="SVY.setSec(\'' + id + '\',{on:this.checked})"> 이번 점검표에 넣기</label>' +
            '<div class="svy-row">' + (s.custom && s.items.every(function (x) { return x.custom; }) ? btn('구역 삭제', "SVY.delSec('" + id + "')", 'btn-sm btn-outline') : '') + btn('닫기', "SVY.secOpen('" + id + "')", 'btn-sm btn-outline') + '</div></div>';
    }
    /* 답이 어떻게 보이는지 — 닫힌 카드와 편집 중인 카드가 같은 그림을 쓴다(누를 수 없다) */
    function look(s, it) {
        var t = D.typeOf(s, it), box = function (k) { return '<span class="svy-lk"><i class="' + k + '"></i>'; };
        if (D.isJudge(s, it)) return '<span class="svy-look is-row">' + D.scaleOf(s, it).map(function (v) { return box('r') + D.ANS[v] + '</span>'; }).join('') + (attachName(it) ? '<span class="svy-lk">' + ic('clip') + '증빙 ' + attachName(it) + '</span>' : '') + '</span>';
        if (D.typeInfo(t).opt) return '<span class="svy-look">' + (it.options || []).slice(0, 5).map(function (o) { return box(t === 'single' ? 'r' : 'c') + esc(o.label || '(빈 보기)') + '</span>'; }).join('') + ((it.options || []).length > 5 ? '<span class="svy-sub">외 ' + (it.options.length - 5) + '개</span>' : '') + '</span>';
        if (D.typeInfo(t).file) return '<span class="svy-look"><span class="svy-ph is-drop">' + ic(t) + (t === 'photo' ? '사진 올리기' : '파일 올리기') + '</span></span>';
        return '<span class="svy-look"><span class="svy-ph' + (t === 'long' ? ' is-long' : '') + '">' + { text: '짧은 글', long: '긴 글', number: '숫자' + (it.unit ? ' (' + esc(it.unit) + ')' : ''), date: '연도 - 월 - 일' }[t] + '</span></span>';
    }
    function tag(s, it) { return '<span class="svy-tag">' + ic(D.typeOf(s, it)) + typeName(s, it) + '</span>'; }
    function itemRow(s, it, n, edit) {
        var open = edit && S.open === it.id, id = it.id, issue = edit && !open && D.draftIssues(F()).filter(function (x) { return x.id === id; })[0];
        var sub = [it.cycle].concat(it.basis).filter(Boolean).join(' · ');
        if (open) return '<div class="card svy-b is-open' + (it.on ? '' : ' is-off') + '" id="svy-i-' + id + '">' + itemEdit(s, it, n) + '</div>';
        var body = '<span class="svy-b-t"><span class="svy-no">' + (n + 1) + '</span><span class="svy-b-q">' + esc(it.text) + (D.isReq(s, it) ? ' <span class="roc-req" aria-label="필수">*</span>' : '') + (it.on ? '' : ' <i>(뺌)</i>') + '</span>' + tag(s, it) + '</span>' + (sub ? '<span class="svy-sub svy-b-s">' + esc(sub) + '</span>' : '') + (!edit && it.detail.length ? '<span class="svy-sub svy-b-s">' + it.detail.map(esc).join('<br>') + '</span>' : '') + look(s, it) + (issue ? '<span class="svy-err">' + esc(issue.why) + '</span>' : '');
        return '<div class="card svy-b' + (it.on ? '' : ' is-off') + '" id="svy-i-' + id + '">' + (edit ? '<button type="button" class="svy-b-h" id="svy-ib-' + id + '" aria-expanded="false" onclick="SVY.itemOpen(\'' + id + '\')">' + body + '</button>' : '<div class="svy-b-h">' + body + '</div>') + '</div>';
    }
    /* 속성 한 줄 — 노션의 속성처럼 «아이콘 · 이름 · 값» */
    function prop(icon, label, html, forId) { return '<div class="svy-pr"><' + (forId ? 'label for="' + forId + '"' : 'span') + ' class="svy-pr-k">' + ic(icon) + label + '</' + (forId ? 'label' : 'span') + '><div class="svy-pr-v">' + html + '</div></div>'; }
    function pick1(name, now, list, fn) { return '<div class="svy-seg" role="group" aria-label="' + name + '">' + list.map(function (x) { return '<button type="button" id="svy-sg-' + name + '-' + (x[0] || 'none') + '" aria-pressed="' + (now === x[0]) + '" class="' + (now === x[0] ? 'is-on' : '') + '" onclick="' + fn(x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div>'; }
    function itemEdit(s, it, n) {
        var id = it.id, t = D.typeOf(s, it), info = D.typeInfo(t), on = function (k) { return ' oninput="SVY.itemText(\'' + id + '\',\'' + k + '\',this)"'; };
        var area = function (k, v, ph) { return '<textarea class="svy-in" id="svy-e-' + k + '" rows="1" placeholder="' + ph + '"' + on(k) + '>' + esc(v) + '</textarea>'; };
        return '<div class="svy-ed-top"><span class="svy-no">' + (n + 1) + '</span><textarea class="svy-ed-t" id="svy-e-text" rows="1" aria-label="문항" placeholder="문항을 적어 주세요"' + on('text') + ' onkeydown="SVY.titleKey(event,\'' + id + '\')">' + esc(it.text) + '</textarea>' +
                '<div class="svy-tbw">' + (it.custom ? '<button type="button" class="svy-typeb" data-menu id="svy-tb-' + id + '" aria-haspopup="menu" aria-expanded="' + menuIs('type', id) + '" onclick="SVY.menu(\'type\',\'' + id + '\')">' + ic(t) + '<span>' + info.label + '</span>' + ic('down') + '</button>' + (menuIs('type', id) ? typeMenu(t) : '') : '<span class="svy-typeb is-lock">' + ic(t) + '<span>' + info.label + '</span></span>') + '</div></div>' +
            '<p class="svy-err" id="svy-e-err" role="alert"></p>' +
            '<div class="svy-ed-a">' + (info.opt ? optEdit(s, it, t) : look(s, it)) + (info.judge ? '<p class="svy-sub">' + (t === 'check' ? '미이행은 사유·조치계획·담당·기한, 해당없음은 사유를 함께 받습니다.' : '미흡은 개선사항을 함께 받습니다.') + '</p>' : '') + (it.custom ? '' : '<p class="svy-sub">전달 양식 문항입니다 — 유형을 바꾸려면 [복제]한 뒤 이 문항을 뺍니다.</p>') + '</div>' +
            '<div class="svy-props">' +
                (info.judge ? prop('clip', '증빙', pick1('증빙', D.attachOf(it), [['', '받지 않음'], ['image', ic('photo') + '사진'], ['file', ic('file') + '파일']], function (v) { return "SVY.setItem('" + id + "',{attach:'" + v + "'})"; })) : '') +
                (!info.judge ? prop('req', '필수', info.file ? '<span class="svy-sub">첨부는 언제나 선택입니다</span>' : pick1('필수', D.isReq(s, it) ? 'y' : 'n', [['y', '필수'], ['n', '선택']], function (v) { return "SVY.setItem('" + id + "',{req:" + (v === 'y') + '})'; })) : '') +
                (t === 'number' ? prop('unit', '단위', '<input class="svy-in" id="svy-e-unit" maxlength="20" placeholder="예: 명, 건, 원" value="' + esc(it.unit || '') + '"' + on('unit') + '>', 'svy-e-unit') : '') +
                prop('long', '세부 설명', area('detail', it.detail.join('\n'), '비어 있음'), 'svy-e-detail') + prop('law', '근거', area('basis', it.basis.join('\n'), '비어 있음'), 'svy-e-basis') + prop('cycle', '법정 주기', '<input class="svy-in" id="svy-e-cycle" placeholder="비어 있음" value="' + esc(it.cycle) + '"' + on('cycle') + '>', 'svy-e-cycle') + '</div>' +
            '<div class="svy-ed-f">' + btn('복제', "SVY.addItem('" + s.sid + "','" + id + "')", 'btn-sm btn-outline') + (it.custom ? btn('삭제', "SVY.delItem('" + id + "')", 'btn-sm btn-outline') : '') + btn(it.on ? '이번 점검표에서 빼기' : '이번 점검표에 넣기', "SVY.setItem('" + id + "',{on:" + !it.on + '})', 'btn-sm btn-outline', 'id="svy-e-on"') +
                '<span class="svy-push svy-row">' + btn('▲', "SVY.moveItem('" + id + "',-1)", 'btn-sm btn-outline', 'id="svy-e-up" aria-label="위로"' + (n === 0 ? ' disabled' : '')) + btn('▼', "SVY.moveItem('" + id + "',1)", 'btn-sm btn-outline', 'id="svy-e-dn" aria-label="아래로"' + (n === s.items.length - 1 ? ' disabled' : '')) + btn('닫기', "SVY.itemOpen('" + id + "')", 'btn-sm btn-primary', 'id="svy-ib-' + id + '"') + '</span></div>';
    }
    /* 보기 — Enter 로 다음 보기, 빈 칸에서 Backspace 로 지운다 */
    function optEdit(s, it, t) {
        return '<div class="svy-optl">' + it.options.map(function (o, i) {
            return '<div class="svy-opte"><i class="svy-mk ' + (t === 'single' ? 'r' : 'c') + '" aria-hidden="true"></i><input class="svy-in" id="svy-o-' + i + '" value="' + esc(o.label) + '" aria-label="보기 ' + (i + 1) + '" placeholder="보기 ' + (i + 1) + '" maxlength="200" oninput="SVY.optText(\'' + it.id + '\',' + i + ',this.value)" onkeydown="SVY.optKey(event,\'' + it.id + '\',' + i + ')">' +
                '<button type="button" class="svy-icb" aria-label="보기 ' + (i + 1) + ' 지우기"' + (it.options.length < 3 ? ' disabled' : '') + ' onclick="SVY.optDel(\'' + it.id + '\',' + i + ')">' + ic('x') + '</button></div>';
        }).join('') + '<button type="button" class="svy-opta" id="svy-o-add" onclick="SVY.optAdd(\'' + it.id + '\')">' + ic('plus') + '보기 추가</button></div>';
    }
    function opts(id) { return D.findItem(F(), id).it.options.map(function (o) { return { id: o.id, label: o.label }; }); }
    function optText(id, i, v) { var l = opts(id); l[i].label = v; said(D.setItem(Q.form, id, { options: l })); syncCnt(); }
    function optAdd(id, at) { var l = opts(id), i = at == null ? l.length : at; l.splice(i, 0, { label: '' }); if (said(D.setItem(Q.form, id, { options: l }))) { redrawItem(id); if ($('svy-o-' + i)) $('svy-o-' + i).focus(); } }
    function optDel(id, i) { var l = opts(id); if (l.length < 3) return; l.splice(i, 1); if (said(D.setItem(Q.form, id, { options: l }))) { redrawItem(id); var e = $('svy-o-' + Math.max(0, i - 1)); if (e) e.focus(); } }
    function optKey(e, id, i) {
        if (e.isComposing) return;
        if (e.key === 'Enter') { e.preventDefault(); optAdd(id, i + 1); }
        if (e.key === 'Backspace' && !e.target.value && opts(id).length > 2) { e.preventDefault(); optDel(id, i); }
    }
    /* 문항 칸에서 «/» 로 시작하면 유형 메뉴 */
    function titleKey(e, id) {
        if (e.isComposing) return;
        if (e.key === '/' && (!e.target.value || (e.target.selectionStart === 0 && e.target.selectionEnd === e.target.value.length)) && D.findItem(F(), id).it.custom) { e.preventDefault(); menu('type', id); }
        if (e.key === 'Enter') e.preventDefault();
    }
    function undo() { if (said(D.undo(Q.form), '되돌렸습니다')) render(); }
    function toSec(sid) { var e = $('svy-s-' + sid); if (!e) return; e.scrollIntoView({ block: 'start' }); var h = e.querySelector('h4'); h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
    function part(c) { go({ form: Q.form, tab: 'items', part: c }); }
    function err(id, r) { var e = $(id); if (e) e.textContent = r.ok ? '' : r.why; }
    function itemText(id, k, el) {
        var p = {}; p[k] = el.value; var r = D.setItem(Q.form, id, p);
        if (k === 'text') { err('svy-e-err', r); el.setAttribute('aria-invalid', String(!r.ok)); } else if (!r.ok) toast(r.why);
        if (r.ok) syncCnt();
    }
    function redrawItem(id) {
        var h = D.findItem(F(), id), box = $('svy-i-' + id); if (!h || !box) return;
        box.outerHTML = itemRow(h.s, h.it, h.i, D.canEdit(F()));
    }
    function itemOpen(id) {
        var tt = $('svy-e-text'); if (tt && !tt.value.trim()) toast('문항이 비어 있어 앞의 내용으로 되돌렸습니다');
        D.flush(); var prev = S.open; S.open = prev === id ? null : id;
        if (prev && prev !== id) redrawItem(prev);
        S.menu = null; redrawItem(id); if (S.open) openedFocus(); else { var b = $('svy-ib-' + id); if (b) b.focus({ preventScroll: true }); }
    }
    function setItem(id, p) { var ae = doc.activeElement && doc.activeElement.id; if (said(D.setItem(Q.form, id, p))) { redrawItem(id); if (ae && $(ae)) $(ae).focus({ preventScroll: true }); syncCnt(); syncSide(); } }
    function syncSide() { var f = F(), t = doc.createElement('div'), n = mount.querySelector('.svy-side'); if (!n) return; t.innerHTML = itemsTab(f); n.innerHTML = t.querySelector('.svy-side').innerHTML; }
    function addItem(sid, from) { var r = D.addItem(Q.form, sid, from); if (!said(r)) return; S.open = r.id; render(); openedFocus(true); }
    function delItem(id) { if (said(D.delItem(Q.form, id))) { S.open = null; render(); } }
    function moveItem(id, d) { if (said(D.moveItem(Q.form, id, d))) { render(); stayFocus('svy-e-up', 'svy-e-dn', d); } }
    function stayFocus(up, dn, d) { var a = $(d < 0 ? up : dn); if (a && a.disabled) a = $(d < 0 ? dn : up); if (a) a.focus({ preventScroll: true }); }
    function secOpen(sid) { D.flush(); S.secOpen = S.secOpen === sid ? null : sid; render(); }
    function secText(sid, k, el) {
        var p = {}; p[k] = el.value; var r = D.setSection(Q.form, sid, p);
        if (k === 'title') { err('svy-se-err', r); if (r.ok) { var h = mount.querySelector('#svy-s-' + CSS.escape(sid) + ' h4'); if (h) h.textContent = el.value; } }
        else if (!r.ok) toast(r.why);
        if (r.ok) syncCnt();
    }
    function setSec(sid, p) { if (said(D.setSection(Q.form, sid, p))) render(); }
    function addSec(code) { var r = D.addSection(Q.form, code); if (!said(r)) return; S.secOpen = r.sid; render(); var t = $('svy-se-title'); if (t) { t.focus(); t.select(); } }
    function delSec(sid) { if (said(D.delSection(Q.form, sid))) { S.secOpen = null; render(); } }
    function moveSec(sid, d) { if (said(D.moveSection(Q.form, sid, d))) { render(); stayFocus('svy-su-' + sid, 'svy-sd-' + sid, d); } }
    function partTitle() { S.partTitle = !S.partTitle; D.flush(); render(); if (S.partTitle && $('svy-pt')) $('svy-pt').focus(); }
    function partText(code, el) { var r = D.setPart(Q.form, code, { title: el.value }); err('svy-pt-err', r); if (r.ok) { var h = mount.querySelector('.svy-part-h h3'); if (h) h.textContent = el.value; syncSide(); syncCnt(); } }
    function setPart(code, p) { if (said(D.setPart(Q.form, code, p))) render(); }
    function addPart() { var r = D.addPart(Q.form); if (!said(r)) return; history.replaceState(null, '', url({ form: Q.form, tab: 'items', part: r.code })); readQ(); S.partTitle = true; render(); var t = $('svy-pt'); if (t) { t.focus(); t.select(); } }
    function delPart(code) { if (said(D.delPart(Q.form, code))) go({ form: Q.form, tab: 'items' }); }

    /* ── 배포 탭 ── */
    function distState(f) {
        if (!S.dist || S.dist.id !== f.id) {
            var b = f.dist || f.pending, z = b ? null : D.defaultAssign(f);
            S.dist = { id: f.id, due: b ? b.due : D.defaultDue(f), note: b ? b.note : D.DEFAULT_NOTE, assign: {}, skip: Object.assign({}, b && b.skip), edit: false, from: z && z.from, fresh: z ? z.fresh : [] };
            C.depts().forEach(function (d) { S.dist.assign[d.id] = z ? z.assign[d.id] || [] : D.codesIn(f, b, d.id); });
        }
        return S.dist;
    }
    function distForm(f, T, after) {
        return '<div class="svy-form svy-distf"><label class="form-label" for="svy-d-due">제출 기한 <span class="roc-req">*</span></label><input type="date" class="form-input svy-date" id="svy-d-due" value="' + esc(T.due) + '" min="' + (after ? esc(f.dist.due) : D.addDays(V.today(), 1)) + '" onchange="SVY.distCap()">' +
            (after ? '<p class="file-hint">기한은 늘릴 수만 있습니다.</p>' : '') +
            '<label class="form-label" for="svy-d-note">안내</label><textarea class="form-textarea" id="svy-d-note" rows="3" oninput="SVY.distCap()">' + esc(T.note) + '</textarea>' + assignForm(f, T, after) + '</div>';
    }
    /* 점검표 지정 — 행은 부서, 열은 서식. 근거는 옆에 보이고 지정은 사람이 한다 */
    function unitMul(p) { return D.partCount(p) + '문항' + (D.unitOf(p) ? ' × ' + D.unitOf(p).label : ''); }
    function partHead(p) { return '<b>' + esc(p.label || '') + '</b><span>' + esc(shortTitle(p)) + '</span><small>' + (D.fixedPart(p) ? '전 부서 · ' : '') + unitMul(p) + '</small>'; }
    function assignForm(f, T, after) {
        var ps = D.liveParts(f, 'dept'), ds = C.depts(), on = function (d, p) { return (T.assign[d] || []).indexOf(p.code) !== -1; }, warn = [];
        var fx = ps.some(D.fixedPart);
        var rows = ds.map(function (d0) {
            var d = d0.id, tg = (T.assign[d] || []).length > 0, st = after && D.isTarget(f, d) ? D.progressOf(f, d) : '', busy = st && (st !== '미제출' || D.assigned(f, d).some(function (c) { return D.partStarted(f, d, c); }));
            return '<tr' + (tg ? '' : ' class="is-off"') + '><th scope="row">' + (fx ? '<label><input type="checkbox" id="svy-as-' + d + '"' + (tg ? ' checked' : '') + (busy ? ' disabled' : '') + ' onchange="SVY.asRow(\'' + d + '\',this.checked)"> ' + esc(d0.name) + '</label>' : '<span class="svy-as-n">' + esc(d0.name) + '</span>') + (st ? ' ' + chip(st) : '') + (T.fresh.indexOf(d) !== -1 ? ' <span class="svy-as-w">새 부서 — 지정을 확인하세요</span>' : '') + '</th>' +
                (tg || !fx ? ps.map(function (p) {
                    var o = on(d, p), e = D.evidence(f, d, p, o), lockCell = after && st && (o && D.assigned(f, d).indexOf(p.code) !== -1 ? st !== '미제출' || D.partStarted(f, d, p.code) : st !== '미제출' && st !== '반려');
                    if (e.warn) warn.push('<b>' + esc(d0.name) + ' · ' + esc(p.label || p.title) + '</b> — ' + esc(e.warn));
                    if (D.fixedPart(p)) return '<td class="c"><span class="svy-as-fix">' + ic('check') + '<span class="sr-only">지정됨</span></span></td>';
                    return '<td class="c' + (e.warn ? ' is-warn' : '') + '"><label><input type="checkbox" id="svy-as-' + d + '-' + esc(p.code) + '"' + (o ? ' checked' : '') + (lockCell ? ' disabled' : '') + ' aria-label="' + esc(d0.name + ' ' + (p.label || p.title)) + '" onchange="SVY.asCell(\'' + d + '\',\'' + q(p.code) + '\',this.checked)">' + (e.text ? '<small>' + esc(e.text) + '</small>' : '') + (e.warn ? '<small class="svy-as-w">▲ 확인</small>' : '') + '</label></td>';
                }).join('') + '<td class="svy-sub">' + ps.filter(function (p) { return on(d, p); }).map(unitMul).join(' + ') + '</td>'
                    : '<td colspan="' + (ps.length + 1) + '"><input class="form-input" id="svy-sk-' + d + '" placeholder="지정하지 않는 사유" aria-label="' + esc(d0.name) + ' 지정하지 않는 사유" value="' + esc(T.skip[d] || '') + '" oninput="SVY.asSkip(\'' + d + '\',this.value)"></td>') + '</tr>';
        }).join('');
        var n = ds.filter(function (d) { return (T.assign[d.id] || []).length; }).length;
        return '<div class="form-label">점검표 지정 <span class="roc-req">*</span> <span class="svy-sub">부서마다 작성할 점검표를 정합니다 · 대상 ' + n + '곳' + (T.from ? ' · ' + esc(T.from.title) + '의 지정에서 시작' : '') + '</span></div>' +
            '<div class="svy-scroll"><table class="table-figma svy-as"><thead><tr><th scope="col">부서</th>' + ps.map(function (p) {
                var k = ds.filter(function (d) { return on(d.id, p); }).length;
                return '<th scope="col" class="c">' + partHead(p) + '<em>' + k + ' / ' + ds.length + '</em>' + (D.fixedPart(p) || after ? '' : btn(k === n ? '모두 해제' : '모두 지정', "SVY.asCol('" + q(p.code) + "'," + (k !== n) + ')', 'btn-sm btn-outline', 'id="svy-ac-' + esc(p.code) + '"')) + '</th>';
            }).join('') + '<th scope="col">받을 문항</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
            (warn.length ? '<details class="svy-warn svy-as-l"' + (warn.length < 4 ? ' open' : '') + '><summary><b>확인할 것 ' + warn.length + '건</b> — 지정은 그대로 보낼 수 있습니다</summary><ul>' + warn.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul></details>' : '') +
            (after ? '<p class="file-hint">작성을 시작했거나 제출한 점검표는 뺄 수 없고, 제출한 부서에는 반려한 뒤에 더할 수 있습니다.</p>' : '');
    }
    function asRow(d, on) {
        distCap(); var f = F(); S.dist.assign[d] = !on ? [] : D.liveParts(f, 'dept').filter(function (p) { return D.evidence(f, d, p, false).base; }).map(function (p) { return p.code; });
        if (on && !S.dist.assign[d].length) S.dist.assign[d] = [D.deptCodes(f)[0]];
        render(); if (!on && $('svy-sk-' + d)) $('svy-sk-' + d).focus();
    }
    function asCell(d, code, on) { distCap(); var l = (S.dist.assign[d] || []).filter(function (c) { return c !== code; }); S.dist.assign[d] = on ? l.concat([code]) : l; render(); }
    function asCol(code, on) { distCap(); C.depts().forEach(function (d) { var l = S.dist.assign[d.id] || []; if (!l.length && D.liveParts(F(), 'dept').some(D.fixedPart) && on) return; S.dist.assign[d.id] = l.filter(function (c) { return c !== code; }).concat(on ? [code] : []); }); render(); }
    function asSkip(d, v) { S.dist.skip[d] = v; }
    function distVal() { return { due: S.dist.due, note: S.dist.note, assign: S.dist.assign, skip: S.dist.skip }; }
    function assignTable(f, src) {
        var ps = D.liveParts(f, 'dept');
        return tbl(['부서'].concat(ps.map(function (p) { return esc(p.label || shortTitle(p)); })), src.targets.map(function (d) { var c = D.codesIn(f, src, d); return [esc(D.deptName(d))].concat(ps.map(function (p) { return c.indexOf(p.code) !== -1 ? '○' : '–'; })); }));
    }
    function distTab(f) {
        var T = distState(f), o = D.isOwner(), gap = C.gap();
        var gapLine = gap.missing ? '<p class="file-hint">조직도에 등록된 부서 ' + gap.registered + ' / ' + gap.expected + '개 — 나머지 ' + gap.missing + '개 부서는 명단을 받지 못했습니다.</p>' : '';
        if (f.dist) return distHead(f) + (T.edit && o && !D.lockOf(f) ? distForm(f, T, true) + gapLine + '<div class="svy-row">' + btn('취소', 'SVY.distEdit(false)', 'btn-secondary') + btn('저장', 'SVY.distSave()', 'btn-primary') + '</div>' : '');
        if (f.pending) return '<div class="cmp-dist"><div class="cmp-dist-h"><span class="chip-status chip-sm ' + V.toneOf('작성중') + '">시달 공문 기안 중</span> 기한 ' + esc(f.pending.due) + ' · 대상 ' + f.pending.targets.length + '개 부서</div>' +
            '<p class="file-hint">아직 배포되지 않았습니다 — 시달 공문을 온나라로 보내는 순간 대상 부서에 할 일·알림이 갑니다.</p>' +
            (o ? '<div class="cmp-dist-act">' + btn('공문 기안 이어 하기', 'SVY.draft()', 'btn-sm btn-primary') + btn('기안 버리기', 'SVY.dropDraft()', 'btn-sm btn-outline') + '</div>' : '') + '</div>';
        if (!o) return '<div class="v2-empty">재난안전과 담당자가 배포합니다.</div>';
        var n = D.itemCounts(f);
        return distForm(f, T, false) + gapLine + (D.draftIssues(f).length ? '<p class="svy-warn">다 만들지 않은 문항이 ' + D.draftIssues(f).length + '개 있습니다 — ' + link({ form: f.id, tab: 'items', part: D.draftIssues(f)[0].code }, '문항 탭에서 확인', 'svy-link') + '</p>' : '') + (n.off ? '<p class="svy-warn">뺀 문항 ' + n.off + '개는 부서에 보이지 않습니다.</p>' : '') +
            '<div class="svy-row svy-foot"><span class="file-hint">' + esc(D.countText(f)) + ' — 다음 단계에서 시달 공문을 작성해 온나라로 보냅니다. 보내는 순간 배포됩니다.</span>' + btn('공문 기안 →', 'SVY.draftStart()', 'btn-primary') + '</div>';
    }
    function docLine(f, d) {
        return '<div class="svy-docline"><b>시달 공문</b> ' + chip(d.status) + ' ' + md(d.at) + ' 보냄 · ' + (d.status === '결재완료' && d.prodNo ? '생산등록번호 ' + esc(d.prodNo) + ' · 결재일 ' + esc(d.apprDate) : '연계 번호 ' + esc(d.no)) + (d.reason ? ' · 사유: ' + esc(d.reason) : '') + ' ' +
            btn('공문 보기', "SVYDOC.openDoc('" + f.id + "','" + q(d.sid) + "')", 'btn-sm btn-outline') + '</div>';
    }
    function distHead(f) {
        var d = f.dist, o = D.isOwner(), last = D.lastDoc(f);
        return '<div class="cmp-dist"><div class="cmp-dist-h">' + chip(D.stateOf(f)) + ' 배포 ' + esc(d.at) + ' · 기한 ' + esc(d.due) + (D.lockOf(f) ? '' : ' (' + dday(d.due) + ')') + ' · 대상 ' + d.targets.length + '개 부서' + (d.changedAt ? ' · ' + md(d.changedAt) + ' 고침' : '') + sample(f) + '</div>' +
            (d.note ? '<p>' + esc(d.note) + '</p>' : '') + d.docs.map(function (x) { return docLine(f, x); }).join('') +
            (last && last.status === '기안함 전송' ? '<p class="file-hint">온나라 기안함에서 검토·결재를 지정해 상신하세요. 결재가 끝나면 각 부서로 시행됩니다.</p>' : '') +
            '<details class="svy-past"><summary>부서별 점검표 지정 — ' + D.partSummary(f).map(function (x) { return esc(x.part.label || shortTitle(x.part)) + ' ' + x.total + '곳'; }).join(' · ') + '</summary>' + assignTable(f, d) + (Object.keys(d.skip || {}).length ? '<p class="svy-sub">지정하지 않은 부서 — ' + Object.keys(d.skip).map(function (x) { return esc(D.deptName(x) + '(' + d.skip[x] + ')'); }).join(' · ') + '</p>' : '') + '</details>' +
            ((f.distLog || []).length ? '<details class="svy-past"><summary>지정을 바꾼 기록 ' + f.distLog.length + '건</summary><ul class="svy-log">' + f.distLog.map(function (x) { return '<li>' + esc(x.at) + ' · ' + esc(x.by) + ' · ' + esc(x.what) + '</li>'; }).join('') + '</ul></details>' : '') +
            (o && !D.lockOf(f) ? '<div class="cmp-dist-act">' + (D.canResend(f) ? btn('시달 공문 다시 보내기', 'SVY.draft()', 'btn-sm btn-primary') : '') + btn('배포 내용 고치기', 'SVY.distEdit(true)', 'btn-sm btn-outline') + '</div>' : D.lockOf(f) ? '<p class="file-hint">' + esc(D.lockMsg(f)) + '</p>' : '') + '</div>';
    }
    function distCap() { if (S.dist) { if ($('svy-d-due')) S.dist.due = $('svy-d-due').value; if ($('svy-d-note')) S.dist.note = $('svy-d-note').value; } }
    function distEdit(on) { S.dist = null; distState(F()).edit = on && D.isOwner(); render(); }
    function distSave() {
        distCap(); var r = D.updateDist(Q.form, distVal()); if (!said(r)) return;
        S.dist = null; toast('배포 내용을 고쳤습니다' + (r.added ? ' · 새 대상 ' + r.added + '개 부서에 배포 알림' : '') + (r.more ? ' · 점검표를 더한 ' + r.more + '개 부서에 알림' : '') + (r.moved ? ' · 미제출 부서에 기한 변경 알림' : '')); render();
    }
    function draftStart() {
        distCap(); var r = D.setPending(Q.form, distVal()); if (!said(r)) return;
        S.dist = null; render(); global.SVYDOC.open(Q.form);
    }
    function draft() { global.SVYDOC.open(Q.form); }
    function dropDraft() { if (said(D.dropPending(Q.form), '기안 중이던 배포를 버렸습니다 — 아무 데도 보내지 않았습니다')) { S.dist = null; render(); } }
    function defineDoc() {
        defineEnd();
        var cur = null;
        global.DYDOC.define({
            ns: 'SVYDOC', lkey: 'dy-svydoc-apprline-v1', simple: true,
            targetOf: function (id) { var f = D.form(id); if (!f || !D.canSeeForm(f)) return null; cur = f; return { f: f, src: f.dist || f.pending || { targets: [], due: '', note: '' } }; },
            subjectOf: function (t) { return D.periodLabel(t.f.period) + ' ' + D.AXIS[t.f.axis] + ' 이행사항 자체점검 실시 통보'; },
            titleOf: function (t) { return D.periodLabel(t.f.period) + ' ' + D.AXIS[t.f.axis] + ' 이행사항 자체점검 실시 통보'; },
            initOf: function (t) {
                var d = D.canResend(t.f) ? D.lastDoc(t.f) : null;
                return { docType: '외부발송', to: '수신자 참조', title: d ? d.title : null, body: d ? d.body : D.docBody(t.f, t.src), notice: d ? d.status + (d.reason ? ' — ' + d.reason : '') + '. 고쳐서 다시 보냅니다(배포는 그대로입니다).' : '' };
            },
            recipientsDefault: function (t) { return t.src.targets.slice(); }, recipientsDefaultLabel: '점검 대상 부서 전부',
            recipientName: function (id) { return D.deptName(id) + '장'; },
            recipientWarn: function (t, ids) {
                var a = t.src.targets.filter(function (x) { return ids.indexOf(x) === -1; }), b = ids.filter(function (x) { return t.src.targets.indexOf(x) === -1; });
                return [a.length ? '공문을 받지 않는 점검 대상 ' + a.length + '곳 — 시스템 할 일·알림만' : '', b.length ? '점검 대상이 아닌 수신처 ' + b.length + '곳 — 공문만' : ''].filter(Boolean).join('<br>');
            },
            canDraft: function () { return D.isOwner() ? { ok: true } : { ok: false, why: '점검 배포(시달 공문)는 재난안전과 담당자가 합니다.' }; },
            ready: function (t) { return (t.f.pending && !t.f.dist) || D.canResend(t.f) ? { ok: true } : { ok: false, why: '이미 시달 공문을 보낸 점검표입니다.' }; },
            chips: function (t) { return D.docChips(t.f, t.src); },
            attachOf: function () { return []; },
            annexes: function (t, d) {
                return [{ title: '점검표 문항', html: blankPaper(t.f) },
                    { title: '점검 대상 부서', html: tbl(['연번', '부서', '작성할 점검표', '받는 사람'], ((d && d.targets) || t.src.targets).map(function (x, i) { var c = D.codesIn(t.f, d && d.targets ? d : t.src, x); return [i + 1, esc(D.deptName(x)), D.liveParts(t.f, 'dept').filter(function (p) { return c.indexOf(p.code) !== -1; }).map(function (p) { return esc(p.label || shortTitle(p)); }).join(', '), esc(C.workText(x))]; })) }];
            },
            get lockNote() {
                var f = cur; if (!f) return '';
                if (f.dist) return '반려·반송된 시달 공문을 다시 보냅니다. 배포와 문항은 그대로입니다.';
                var n = D.itemCounts(f), p = f.pending || { targets: [], due: '' };
                return '대상 ' + p.targets.length + '곳 · ' + D.countText(f, n) + ' · 기한 ' + md(p.due) + '. 보내는 순간 배포되고 문항은 더 고칠 수 없습니다.';
            },
            sentNote: '시달 공문을 온나라 연계기안함에 보냈습니다.',
            nextNo: function () { return '재난안전과-' + nextSeq('dy-svydoc-seq', 4620); },
            docsFor: function (t) { return (t.f.dist && t.f.dist.docs) || []; },
            save: function (t, d) { var r = D.sent(t.f.id, d); if (!r.ok) toast(r.why); }
        });
        global.SVYDOC.registerRefresh(render);
    }
    function nextSeq(k, base) { var n = base; try { n = (+sessionStorage.getItem(k) || base) + 1; sessionStorage.setItem(k, String(n)); } catch (e) {} return n; }
    function tbl(h, rows) { return '<div class="pdf-tablewrap"><table class="table-figma table-doc"><thead><tr>' + h.map(function (x) { return '<th>' + x + '</th>'; }).join('') + '</tr></thead><tbody>' + (rows.length ? rows.map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + c + '</td>'; }).join('') + '</tr>'; }).join('') : '<tr><td colspan="' + h.length + '">없음</td></tr>') + '</tbody></table></div>'; }

    /* ── 응답 탭 — 요약 · 문항별 · 부서별 (개별 응답은 보기 C) ──
     * 구글 폼의 응답 화면과 같은 차례다: 전체를 먼저 보고, 문항을 보고, 한 부서를 본다.
     * 색은 답(상태)을 뜻할 때만 쓰고 글자·숫자·무늬를 늘 함께 낸다. 비율(%)로 이행을 말하지 않는다 —
     * 부서가 스스로 적은 값이라 개수로 말한다. */
    var ST = { none: '미제출', wait: '확인 대기', returned: '반려', ok: '확인 완료' };
    var MARK = { Y: '○', N: '×', NA: '–', G: '○', M: '△', B: '×', V: '●', '': '' };
    var BADV = { N: 1, B: 1 };
    function byNow() { return Q.by === 'item' || Q.by === 'dept' ? Q.by : ST[Q.st] ? 'dept' : ''; }
    function deptRows(f) { return f.dist.targets.filter(function (d) { return R().inScope(d) && (!ST[Q.st] || D.progressOf(f, d) === ST[Q.st]); }); }
    function tipAttr(t) { return ' data-tip="' + esc(t) + '"'; }
    function bad(o) { return o.N + o.B; }
    function distText(o) { return ['Y', 'G', 'M', 'N', 'B', 'NA'].filter(function (v) { return o[v]; }).map(function (v) { return D.ANS[v] + ' ' + o[v]; }).join(' · ') || '응답 없음'; }
    /* 한 줄 막대 — 길이는 답의 수. 0인 답은 그리지 않는다 */
    function strip(o, label, total) {
        /* 이행과 양호, 미이행과 미흡은 같은 뜻이라 한 조각으로 잇는다 */
        var seg = [['Y', 'G'], ['M'], ['N', 'B'], ['NA']].map(function (g) { return { v: g[0], n: g.reduce(function (t, v) { return t + o[v]; }, 0), l: g.filter(function (v) { return o[v]; }).map(function (v) { return D.ANS[v] + ' ' + o[v]; }).join(' · ') }; }).filter(function (x) { return x.n; }), rest = (total || 0) - o.n;
        return '<span class="svy-strip" role="img" aria-label="' + esc((label ? label + ' — ' : '') + distText(o)) + '">' + seg.map(function (x) {
            return '<i class="v-' + x.v + '" style="flex-grow:' + x.n + '"' + tipAttr((label ? label + ' · ' : '') + x.l + ' / ' + o.n) + '></i>';
        }).join('') + (rest > 0 ? '<i class="v-none" style="flex-grow:' + rest + '"' + tipAttr('미답 ' + rest) + '></i>' : '') + '</span>';
    }
    function legend(gmb) { return '<div class="svy-legend" aria-label="범례">' + [['Y', '이행·양호']].concat(gmb ? [['M', '보통']] : [], [['N', '미이행·미흡'], ['NA', '해당없음']]).map(function (x) { return '<span><i class="v-' + x[0] + '"></i>' + x[1] + '</span>'; }).join('') + '</div>'; }
    function panel(title, sub, body, right) { return '<section class="card svy-panel"><div class="svy-panel-h"><h3>' + title + '</h3>' + (sub ? '<span class="svy-sub">' + sub + '</span>' : '') + (right ? '<span class="svy-push">' + right + '</span>' : '') + '</div>' + body + '</section>'; }
    function secNo(s) { var m = String(s.title).match(/^([0-9]+(?:-[0-9]+)?|[①-⑳])/); return m ? m[1] : String(s.title).replace(/^□\s*(점검항목\s*[–-]\s*)?/, '').slice(0, 4); }
    function itemHref(f, r, x) { return Object.assign({ form: f.id, tab: 'answers', by: 'item', part: r.part.code, sec: r.sec.sid }, x || {}); }

    function answersTab(f) {
        var ready = D.closeReady(f), o = D.isOwner(), lock = D.lockOf(f), by0 = byNow();
        var rem = f.dist.targets.filter(function (d) { return D.progressOf(f, d) === '미제출' && D.canRemind(f, d); });
        var t = function (k, l) { return '<button type="button" class="sub-tab' + (by0 === k ? ' active' : '') + '" id="svy-by-' + (k || 'sum') + '" aria-pressed="' + (by0 === k) + '" onclick="SVY.by(\'' + k + '\')">' + l + '</button>'; };
        return '<div class="svy-bar"><span>기한 ' + dueText(f) + '</span><span class="svy-acts">' +
            btn('엑셀 내려받기', 'SVY.excel()', 'btn-sm btn-outline') +
            (rem.length ? btn('미제출 ' + rem.length + '개 부서 독촉', "SVY.remindAsk('" + f.id + "')", 'btn-sm btn-outline') : '') +
            (ready ? '<span class="chip-status chip-sm ' + V.toneOf('마감 보고 차례') + '">' + esc(ready) + '</span>' : '') +
            (o && !lock ? btn('반기 마감 · 군수 보고', 'SVY.closeOpen()', 'btn-sm ' + (ready ? 'btn-primary' : 'btn-outline')) : '') + '</span></div>' +
            (lock ? '<div class="check-notice">' + esc(D.lockMsg(f)) + '</div>' : '') + closeCard(f) +
            '<div class="sub-tabs svy-by">' + t('', '요약') + t('item', '문항별') + t('dept', '부서별') + '</div>' +
            (by0 === 'item' ? itemView(f) : by0 === 'dept' ? progBar(f) + deptTable(f) : sumView(f));
    }
    /* 제출 현황 — 띠와 범례가 같은 조건 버튼이다 */
    var PK = [['ok', '확인 완료'], ['wait', '확인 대기'], ['returned', '반려'], ['none', '미제출']];
    function progBar(f) {
        var s = D.summary(f), late = D.stateOf(f) === '기한 경과', n = { ok: s.ok, wait: s.wait, returned: s.returned, none: s.none };
        return '<div class="svy-prog2"><div class="svy-strip is-tall" role="img" aria-label="' + esc(PK.map(function (k) { return k[1] + ' ' + n[k[0]]; }).join(' · ')) + '">' + PK.filter(function (k) { return n[k[0]]; }).map(function (k) { return '<i class="p-' + k[0] + '" style="flex-grow:' + n[k[0]] + '"' + tipAttr(k[1] + ' ' + n[k[0]] + '곳') + '></i>'; }).join('') + '</div><div class="svy-pk">' +
            '<button type="button" class="svy-pk-b' + (!ST[Q.st] && byNow() === 'dept' ? ' is-on' : '') + '" id="svy-k-all" aria-pressed="' + (!ST[Q.st] && byNow() === 'dept') + '" onclick="SVY.st(\'\')"><span>전체</span><b>' + s.total + '</b></button>' +
            PK.map(function (k) { var on = Q.st === k[0]; return '<button type="button" class="svy-pk-b' + (on ? ' is-on' : '') + '" id="svy-k-' + k[0] + '" aria-pressed="' + on + '" onclick="SVY.st(\'' + k[0] + '\')"><i class="p-' + k[0] + '"></i><span>' + k[1] + (k[0] === 'none' && late ? '(기한 경과)' : '') + '</span><b>' + n[k[0]] + '</b></button>'; }).join('') + '</div></div>';
    }
    /* ── 요약 ── */
    function sumView(f) {
        var s = D.summary(f), st0 = D.itemStats(f), secs = D.sectionStats(f, st0), all = { n: 0, Y: 0, N: 0, NA: 0, G: 0, M: 0, B: 0 };
        secs.forEach(function (x) { Object.keys(all).forEach(function (k) { all[k] += x[k]; }); });
        var top = '<div class="svy-grid2">' + panel('제출 현황', '', '<p class="svy-fig"><b>' + s.submitted + '</b><span>/ ' + s.total + '곳 제출</span></p>' + progBar(f) + '<p class="svy-sub">점검표별 제출 — ' + D.partSummary(f).map(function (x) { return esc(x.part.label || shortTitle(x.part)) + ' ' + x.submitted + ' / ' + x.total + '곳'; }).join(' · ') + '</p>') +
            panel('전체 답', '제출한 부서 ' + s.submitted + '곳 · 답 ' + all.n + '개', all.n ? '<p class="svy-fig"><b class="is-bad">' + bad(all) + '</b><span>미이행·미흡 · ' + s.miss + '개 부서</span></p>' + '<div class="svy-prog2">' + strip(all, '전체 답').replace('svy-strip', 'svy-strip is-tall') + '<div class="svy-pk is-static">' +
                [['Y', '이행·양호', all.Y + all.G], ['M', '보통', all.M], ['N', '미이행·미흡', bad(all)], ['NA', '해당없음', all.NA]].map(function (x) { return '<span class="svy-pk-b"><i class="v-' + x[0] + '"></i><span>' + x[1] + '</span><b>' + x[2] + '</b></span>'; }).join('') + '</div></div>' : '<div class="v2-empty">아직 제출한 부서가 없습니다 — 제출하면 답이 모입니다</div>') + '</div>';
        return top + (all.n ? hotPanel(f, st0) + heatPanel(f, secs) + secPanel(f, secs, all.M) : '') + carryPanel(f) + ownerLine(f);
    }
    function carryPanel(f) {
        var c = D.carrySummary(f); if (!c.total) return '';
        return panel('지난 회차 미이행 조치 결과', c.depts + '개 부서 ' + c.total + '건 · 조치 완료 ' + c.DONE + ' · 조치 중 ' + c.DOING + ' · 미조치 ' + c.NONE + ' · 미보고 ' + c.un, carryTbl(c.rows, true));
    }
    /* 먼저 볼 문항 — 미이행·미흡이 많은 차례, 다섯 개 */
    function hotPanel(f, st0) {
        var l = st0.filter(function (r) { return r.bad.length; }).sort(function (a, b) { return b.bad.length - a.bad.length; });
        if (!l.length) return panel('먼저 볼 문항', '', '<p class="svy-sub">미이행·미흡으로 답한 문항이 없습니다.</p>');
        return panel('먼저 볼 문항', '미이행·미흡이 많은 차례 · 숫자는 미이행 수 / 응답 수', '<ol class="svy-hot">' + l.slice(0, 5).map(function (r) {
            var ds = r.bad.map(function (e) { return D.deptName(e.dept); }).filter(function (x, i, a) { return a.indexOf(x) === i; });
            return '<li>' + link(itemHref(f, r, { q: r.item.id }), '<span class="svy-hot-t">' + esc(r.item.text) + '<small>' + esc(partName(r.part) + ' › ' + r.sec.title) + ' · ' + esc(ds.join(', ')) + '</small></span><span class="svy-hbar"><i class="v-N" style="width:' + (r.bad.length / r.n * 100) + '%"></i></span><span class="svy-hot-n"><b class="is-bad">' + r.bad.length + '</b> / ' + r.n + '</span>', 'svy-hot-a') + '</li>';
        }).join('') + '</ol>', l.length > 5 ? btn('미이행 문항 ' + l.length + '개 모두 보기', 'SVY.allMiss()', 'btn-sm btn-outline') : '');
    }
    function secPanel(f, secs, m) {
        var last = '';
        return panel('구역별 답', '막대 길이는 그 구역의 답 비중, 숫자는 답의 수', legend(!!m) + '<div class="svy-secs">' + secs.map(function (r) {
            var h = r.part.code !== last ? '<h4 class="svy-stat-h">' + esc(partName(r.part)) + '</h4>' : ''; last = r.part.code;
            return h + link(itemHref(f, r), '<span class="svy-secs-t">' + esc(r.sec.title) + '<small>' + r.items + '문항</small></span>' + (r.n ? strip(r, r.sec.title) + '<span class="svy-secs-n">' + (bad(r) ? '<b class="is-bad">' + (D.scaleKind(r.sec) === 'G' ? '미흡 ' : '미이행 ') + bad(r) + '</b>' : '<span>' + (D.scaleKind(r.sec) === 'G' ? '미흡' : '미이행') + ' 없음</span>') + (r.NA ? ' · 해당없음 ' + r.NA : '') + ' <small>/ ' + r.n + '</small></span>' : '<span class="svy-strip is-empty"></span><span class="svy-secs-n svy-sub">' + (r.V ? '그 밖의 답 ' + r.V : '응답 없음') + '</span>'), 'svy-secs-a');
        }).join('') + '</div>');
    }
    /* 부서 × 구역 — 어느 부서가 어느 구역에서 걸리는지 한 장에 */
    function heatPanel(f, secs) {
        var ds = f.dist.targets.filter(function (d) { return R().inScope(d) && D.progressOf(f, d) !== '미제출'; }), groups = [];
        if (!ds.length) return '';
        secs.forEach(function (r) { var g = groups[groups.length - 1]; if (!g || g.code !== r.part.code) groups.push({ code: r.part.code, p: r.part, n: 1 }); else g.n++; });
        return panel('부서 × 구역', '제출한 부서만 · 칸의 숫자는 미이행·미흡 수 · 칸을 누르면 그 부서의 그 구역으로 갑니다',
            '<div class="svy-legend"><span><i class="h-ok">○</i>모두 이행</span><span><i class="h-bad">2</i>미이행·미흡</span><span><i class="h-mid">△</i>보통 있음</span><span><i class="h-na">–</i>모두 해당없음</span><span><i class="h-none"></i>작성 대상 없음</span><span><i class="h-off"></i>지정하지 않음</span></div>' +
            '<div class="svy-scroll svy-heatw" tabindex="0" role="region" aria-label="부서와 구역별 미이행 표"><table class="svy-heat"><thead><tr><th rowspan="2" scope="col">부서</th>' + groups.map(function (g) { return '<th colspan="' + g.n + '" scope="colgroup">' + esc(partName(g.p)) + '</th>'; }).join('') + '</tr><tr>' + secs.map(function (r) { return '<th scope="col"' + tipAttr(r.sec.title) + '><abbr title="' + esc(r.sec.title) + '">' + esc(secNo(r.sec)) + '</abbr></th>'; }).join('') + '</tr></thead><tbody>' +
            ds.map(function (d) {
                return '<tr><th scope="row">' + link({ form: f.id, dept: d }, esc(D.deptName(d))) + '</th>' + secs.map(function (r) {
                    var o = r.deptN[d], as = D.partsFor(f, d).some(function (p) { return p.code === r.part.code; }), k = !o ? (as ? 'none' : 'off') : bad(o) ? 'bad' : !o.n ? 'val' : o.NA === o.n ? 'na' : o.M ? 'mid' : 'ok', txt = { none: '', off: '', bad: o && bad(o), na: '–', mid: '△', ok: '○', val: '●' }[k];
                    var lab = D.deptName(d) + ' · ' + r.sec.title + ' — ' + (o ? (o.n ? distText(o) : '그 밖의 답 ' + (o.V || 0)) : as ? '작성 대상 없음' : '지정하지 않음');
                    return '<td>' + (o ? '<a class="h-' + k + '" href="' + esc(url({ form: f.id, dept: d, at: r.part.code + '.' + r.sec.sid })) + '" onclick="return SVY.nav(event,this)" aria-label="' + esc(lab) + '"' + tipAttr(lab) + '>' + txt + '</a>' : '<span class="h-' + k + '"' + tipAttr(lab) + '><span class="sr-only">' + esc(lab) + '</span></span>') + '</td>';
                }).join('') + '</tr>';
            }).join('') + '</tbody></table></div>');
    }
    function allMiss() { S.missOnly = true; go({ form: Q.form, tab: 'answers', by: 'item', part: 'all' }); }

    function remindText(f, d) { var r = D.reminds(f, d); return r.length ? '독촉 ' + r.length + '회 · 최근 ' + esc(r[r.length - 1].at.slice(5)) : ''; }
    function deptTable(f) {
        var rows = deptRows(f);
        if (!rows.length) return '<div class="v2-empty">조건에 맞는 부서가 없습니다</div>';
        return '<div class="svy-scroll"><table class="table-figma svy-depts"><thead><tr><th>부서</th><th>진행</th><th>결과</th><th>답 분포</th><th>미이행</th><th>해당없음</th>' + D.unitKinds(f).map(function (u) { return '<th>' + u.label + '</th>'; }).join('') + '<th>제출일</th><th></th></tr></thead><tbody>' + rows.map(function (d) {
            var p = D.progressOf(f, d), r = D.resp(f.id, d), sub = p !== '미제출', c = D.counts(f, d), res = D.resultOf(f, d);
            var act = p === '확인 대기' && D.canReview(f, d) ? link({ form: f.id, dept: d }, '검토', 'btn btn-sm btn-primary') : D.canRemind(f, d) && !sub ? btn('독촉', "SVY.remindAsk('" + f.id + "','" + d + "')", 'btn-sm btn-outline') : link({ form: f.id, dept: d }, '응답 보기', 'btn btn-sm btn-outline');
            return '<tr><td>' + link({ form: f.id, dept: d }, esc(D.deptName(d))) + (r && r.sample ? ' ' + V.sampleChip('예시 응답입니다.') : '') + '</td><td>' + chip(p) + (p === '확인 대기' && r.draft ? '<div class="svy-sub">부서가 고치는 중</div>' : '') + (remindText(f, d) ? '<div class="svy-sub">' + remindText(f, d) + '</div>' : '') + '</td>' +
                '<td>' + (res ? chip(res) : c.started ? chip('작성 중') : '—') + '</td><td class="svy-dist">' + (c.answered ? strip(Object.assign({ n: c.answered }, c, { n: c.answered }), D.deptName(d), c.total || 0) : '') + '<small>' + c.answered + ' / ' + (c.total == null ? '—' : c.total) + '</small></td><td>' + (sub ? c.N + c.B : '—') + '</td><td>' + (sub ? c.NA : '—') + '</td>' + D.unitKinds(f).map(function (u) { return '<td>' + (c.started ? c[u.cnt] : '—') + '</td>'; }).join('') +
                '<td>' + (sub ? md(r.submittedAt) + (D.isLate(f, d) ? ' ' + chip('지연 제출') : '') : '—') + '</td><td><span class="svy-acts">' + act + (p === '반려' && D.canRemind(f, d) ? btn('독촉', "SVY.remindAsk('" + f.id + "','" + d + "')", 'btn-sm btn-outline') : '') + '</span></td></tr>';
        }).join('') + '</tbody></table></div>';
    }
    function ownerLine(f) {
        var c = D.ownerCounts(f), o = D.ownerOf(f); if (!c.total) return '';
        return '<div class="svy-mine svy-ownerline"><div><b>재난안전과 총괄 점검표</b> ' + c.total + '문항 · ' + (o.doneAt ? chip('작성 완료') + ' ' + esc(o.doneBy) + ' ' + md(o.doneAt) : c.answered + ' / ' + c.total + (c.answered ? ' ' + chip('작성 중') : '')) + sample(f) + '</div>' +
            link({ form: f.id, owner: 1 }, D.ownerWritable(f).ok ? (c.answered ? '이어서 작성' : '작성하기') : '점검표 보기', 'btn btn-outline btn-sm') + '</div>';
    }
    function st(v) { go({ form: Q.form, tab: 'answers', by: 'dept', st: v }, true); }
    function by(v) { S.missOnly = false; go({ form: Q.form, tab: 'answers', by: v }, true); }
    /* 문항별 — 지금 고른 서식·구역의 문항(part=all 이면 전부) */
    function itemScope(f) {
        var ps = D.liveParts(f, 'dept'), p = Q.part === 'all' ? null : ps.filter(function (x) { return x.code === Q.part; })[0] || ps[0];
        var sec = p && p.sections.filter(function (x) { return x.sid === Q.sec; })[0];
        return { parts: ps, part: p, sec: sec };
    }
    function statRows(f) {
        var c = itemScope(f);
        return D.itemStats(f).filter(function (r) { return (!c.part || r.part.code === c.part.code) && (!c.sec || r.sec.sid === c.sec.sid) && (!S.missOnly || r.bad.length); });
    }
    function itemView(f) {
        var c = itemScope(f), rows = statRows(f), secs = D.sectionStats(f), last = '', base0 = { form: f.id, tab: 'answers', by: 'item' };
        var sideI = function (o, label, n, on, cls) { return link(o, '<span>' + label + '</span><em>' + (n ? '<b class="is-bad">' + n + '</b>' : '') + '</em>', 'svy-side-i ' + (cls || '') + (on ? ' is-on' : ''), (on ? 'aria-current="true" ' : '') + 'data-keep'); };
        var tot = function (p) { return secs.filter(function (x) { return !p || x.part.code === p.code; }).reduce(function (n, x) { return n + bad(x); }, 0); };
        var side = sideI(Object.assign({}, base0, { part: 'all' }), '전체 문항', tot(), !c.part, 'is-part') + c.parts.map(function (p) {
            var on = c.part && c.part.code === p.code;
            return sideI(Object.assign({}, base0, { part: p.code }), esc(partName(p)), tot(p), on && !c.sec, 'is-part') + (on ? p.sections.map(function (x) { var t = secs.filter(function (y) { return y.part.code === p.code && y.sec.sid === x.sid; })[0]; return sideI(Object.assign({}, base0, { part: p.code, sec: x.sid }), esc(x.title), t ? bad(t) : 0, c.sec && c.sec.sid === x.sid, 'is-sec'); }).join('') : '');
        }).join('');
        var now = c.part ? partName(c.part) + (c.sec ? ' › ' + c.sec.title : '') : '전체 문항';
        return '<div class="svy-split"><nav class="svy-side" aria-label="서식과 구역"><details class="svy-order"' + (V.below('lg') ? '' : ' open') + '><summary>' + esc(now) + '</summary>' + side + '<p class="svy-sub svy-side-note">빨간 숫자는 미이행·미흡 수</p></details></nav><div class="svy-main">' +
            '<div class="svy-bar"><label class="svy-ck"><input type="checkbox" id="svy-missonly"' + (S.missOnly ? ' checked' : '') + ' onchange="SVY.missOnly(this.checked)"> 미이행 있는 문항만</label><span class="svy-sub">문항 ' + rows.length + '개 · 응답 수는 제출한 작성 단위(부서·사업장·계약)입니다</span></div>' +
            (rows.length ? rows.map(function (r) { var k = r.part.code + '|' + r.sec.sid, h = k !== last && !c.sec ? '<h4 class="svy-stat-h">' + esc(partName(r.part)) + ' › ' + esc(r.sec.title) + '</h4>' : ''; last = k; return h + qCard(f, r); }).join('') : '<div class="v2-empty">조건에 맞는 문항이 없습니다</div>') + '</div></div>';
    }
    /* 문항 카드 — 답마다 막대 한 줄. 줄을 누르면 그렇게 답한 부서가 펼쳐진다. 미이행·미흡은 늘 펼쳐 둔다 */
    function qCard(f, r) {
        if (!D.isJudge(r.sec, r.item)) return vCard(f, r);
        var vs = D.scaleOf(r.sec, r.item), no = r.sec.items.indexOf(r.item) + 1 || 1, id = r.item.id;
        return '<section class="card svy-qc' + (Q.q === id ? ' is-hit' : '') + '" id="svy-qc-' + id + '"><div class="svy-q-t"><span class="svy-no">' + no + '</span><span>' + esc(r.item.text) + '</span></div><p class="svy-sub svy-qc-s">' + esc([r.item.cycle].concat(r.item.basis).filter(Boolean).join(' · ')) + ' · <b>응답 ' + r.n + '개</b></p>' +
            (r.n ? '<div class="svy-bars">' + vs.map(function (v) {
                var n = r[v], key = id + '|' + v, open = n && (S.stat[key] === undefined ? !!BADV[v] : S.stat[key]);
                return '<button type="button" class="svy-bar1" id="svy-b1-' + id + '-' + v + '" aria-expanded="' + !!open + '"' + (n ? '' : ' disabled') + ' onclick="SVY.stat(\'' + id + '\',\'' + v + '\')" aria-label="' + D.ANS[v] + ' ' + n + '개, 응답 ' + r.n + '개 가운데"' + '><span class="svy-bar1-l">' + D.ANS[v] + '</span><span class="svy-bar1-t"><i class="v-' + v + '" style="width:' + (n / r.n * 100) + '%"></i></span><b class="' + (BADV[v] && n ? 'is-bad' : '') + '">' + n + '</b><span class="svy-bar1-c" aria-hidden="true">' + (n ? (open ? '▴' : '▾') : '') + '</span></button>' + (open ? whoList(f, r, v) : '');
            }).join('') + '</div>' : '<p class="svy-sub svy-qc-s">아직 응답이 없습니다</p>') + '</section>';
    }
    /* 값 문항 — 선택은 보기별 막대, 숫자는 합계·범위, 글·날짜는 답 목록, 첨부는 파일 목록 */
    function vCard(f, r) {
        var it = r.item, id = it.id, t = r.type, l = r.vals, no = r.sec.items.indexOf(it) + 1 || 1, info = D.typeInfo(t), h = '';
        var who = function (e) { return link({ form: f.id, dept: e.dept, at: r.part.code + '.' + r.sec.sid }, esc(D.deptName(e.dept) + (e.unit ? ' · ' + e.unit : ''))); };
        if (!l.length) h = '<p class="svy-sub svy-qc-s">아직 응답이 없습니다</p>';
        else if (info.opt) h = '<div class="svy-bars">' + (it.options || []).map(function (o) {
            var w = l.filter(function (e) { return t === 'single' ? e.a.val === o.id : e.a.val.indexOf(o.id) !== -1; }), k = id + '|' + o.id, open = w.length && S.stat[k];
            return '<button type="button" class="svy-bar1 is-wide" id="svy-b1-' + id + '-' + o.id + '" aria-expanded="' + !!open + '"' + (w.length ? '' : ' disabled') + ' onclick="SVY.stat(\'' + id + '\',\'' + o.id + '\')"><span class="svy-bar1-o">' + esc(o.label) + '</span><span class="svy-bar1-t"><i class="v-V" style="width:' + (w.length / l.length * 100) + '%"></i></span><b>' + w.length + '</b><span class="svy-bar1-c" aria-hidden="true">' + (w.length ? (open ? '▴' : '▾') : '') + '</span></button>' + (open ? '<ul class="svy-who">' + w.map(function (e) { return '<li>' + who(e) + '</li>'; }).join('') + '</ul>' : '');
        }).join('') + '</div>';
        else {
            if (t === 'number') { var ns = l.map(function (e) { return Number(e.a.val); }), sum = ns.reduce(function (a, b) { return a + b; }, 0), nf = function (x) { return (Math.round(x * 100) / 100).toLocaleString('ko-KR'); }; h = '<div class="svy-figs svy-qc-s">' + [['합계', sum], ['평균', sum / ns.length], ['가장 작은 값', Math.min.apply(null, ns)], ['가장 큰 값', Math.max.apply(null, ns)]].map(function (x) { return '<p class="svy-fig"><b>' + nf(x[1]) + '</b><span>' + esc(it.unit || '') + ' ' + x[0] + '</span></p>'; }).join('') + '</div>'; }
            h += '<ul class="svy-who svy-bars">' + l.map(function (e) { return '<li>' + who(e) + (info.file ? '<div class="svy-files">' + e.a.files.map(function (x) { var u = D.fileUrl(x.fid); return '<div class="svy-file">' + (u && /\.(jpe?g|png|gif)$/i.test(x.name) ? '<img src="' + esc(u) + '" alt="' + esc(x.name) + '">' : '') + fileBtn(x) + '</div>'; }).join('') + '</div>' : '<p>' + esc(D.valText(r.sec, it, e.a)).replace(/\n/g, '<br>') + '</p>') + '</li>'; }).join('') + '</ul>';
        }
        return '<section class="card svy-qc' + (Q.q === id ? ' is-hit' : '') + '" id="svy-qc-' + id + '"><div class="svy-q-t"><span class="svy-no">' + no + '</span><span>' + esc(it.text) + '</span>' + tag(r.sec, it) + '</div><p class="svy-sub svy-qc-s">' + esc([it.cycle].concat(it.basis).filter(Boolean).join(' · ')) + ' <b>응답 ' + l.length + '개</b></p>' + h + '</section>';
    }
    function whoList(f, r, v) {
        return '<ul class="svy-who' + (BADV[v] ? ' is-bad' : '') + '">' + r.who[v].map(function (e) {
            var a = e.a;
            return '<li>' + link({ form: f.id, dept: e.dept, at: r.part.code + '.' + r.sec.sid }, esc(D.deptName(e.dept) + (e.unit ? ' · ' + e.unit : ''))) + (a.reason ? '<p>' + esc(a.reason) + '</p>' : a.note ? '<p>' + esc(a.note) + '</p>' : '') + (v === 'N' ? '<p class="svy-sub">조치계획 ' + esc(a.plan || '') + '</p><p class="svy-sub">담당 ' + esc(a.owner || '') + ' · 기한 ' + esc(a.due || '') + (a.due && a.due < V.today() ? ' ' + chip('기한 경과') : '') + '</p>' : '') + (a.files || []).map(fileBtn).join(' ') + '</li>';
        }).join('') + '</ul>';
    }
    function stat(id, v) { var k = id + '|' + v; S.stat[k] = !(S.stat[k] === undefined ? !!BADV[v] : S.stat[k]); render(); }
    function missOnly(v) { S.missOnly = v; render(); }
    function excel() {
        var f = F(), b = byNow(), c = itemScope(f), note = [['점검표', f.title], ['기준일', V.today()]];
        if (b === 'item') { note.push(['조건', (c.part ? partName(c.part) + (c.sec ? ' › ' + c.sec.title : '') : '전체 문항') + (S.missOnly ? ' · 미이행 있는 문항만' : '')]); V.tableFile(['온라인이행점검', '문항별'], ['서식', '구역', '문항', '이행(양호)', '보통', '미이행(미흡)', '해당없음', '응답 수', '유형'], statRows(f).map(function (r) { return [partName(r.part), r.sec.title, r.item.text, r.Y + r.G, r.M, bad(r), r.NA, r.n || r.vals.length, typeName(r.sec, r.item)]; }), note); return; }
        if (!b) { note.push(['보기', '요약 — 구역별 답']); V.tableFile(['온라인이행점검', '구역별'], ['서식', '구역', '문항 수', '이행(양호)', '보통', '미이행(미흡)', '해당없음', '답의 수'], D.sectionStats(f).map(function (r) { return [partName(r.part), r.sec.title, r.items, r.Y + r.G, r.M, bad(r), r.NA, r.n]; }), note); return; }
        note.push(['조건', ST[Q.st] || '전체']);
        V.tableFile(['온라인이행점검', '부서별'], ['부서', '진행', '결과', '답한 문항', '전체 문항', '미이행', '해당없음'].concat(D.unitKinds(f).map(function (u) { return u.label; }), ['제출일', '독촉']), deptRows(f).map(function (d) {
            var n = D.counts(f, d), p = D.progressOf(f, d), r = D.resp(f.id, d), sub = p !== '미제출';
            return [D.deptName(d), p, D.resultOf(f, d) || (n.started ? '작성 중' : ''), n.answered, n.total == null ? '' : n.total, sub ? n.N + n.B : '', sub ? n.NA : ''].concat(D.unitKinds(f).map(function (u) { return n.started ? n[u.cnt] : ''; }), [sub ? r.submittedAt.slice(0, 10) : '', D.reminds(f, d).length]);
        }), note);
    }
    function remindList(f, d) { return d ? [d] : f.dist.targets.filter(function (x) { return D.progressOf(f, x) === '미제출' && D.canRemind(f, x); }); }
    function remindAsk(fid, d) {
        var f = D.form(fid), list = remindList(f, d).filter(function (x) { return D.canRemind(f, x); });
        if (!list.length) { toast('독촉할 부서가 없습니다.'); return; }
        V.openModal(list.length === 1 ? D.deptName(list[0]) + ' 독촉' : '미제출 ' + list.length + '개 부서 독촉', tbl(['부서', '받는 사람', '이전 독촉'], list.map(function (x) { return [esc(D.deptName(x)), esc(D.contactText(x)), (D.reminds(f, x).length || 0) + '회']; })),
            btn('취소', 'DYV2.closeModal()', 'btn-secondary') + btn('독촉 보내기', "SVY.remindGo('" + fid + "'" + (d ? ",'" + d + "'" : '') + ')', 'btn-primary'));
    }
    function remindGo(fid, d) {
        var n = 0, none = 0;
        remindList(D.form(fid), d).forEach(function (x) { var r = D.remind(fid, x); if (r.ok) { if (r.received) n++; else none++; } });
        V.closeModal(); toast(n ? n + '개 부서에 독촉을 보냈습니다' + (none ? ' · 받는 사람이 없는 ' + none + '개 부서는 기록만 남겼습니다' : '') : none ? '받는 사람이 없어 기록만 남겼습니다' : '독촉할 부서가 없습니다.'); render();
    }

    /* ── 군수 보고 — 준비 → 공문 기안 → 미리보기 → 온나라로 보내기 ──
     * 부서 점검표 원본은 붙이지 않는다(907쪽). 붙임 셋: 결과 보고서 · 총괄 점검표 · 부서별 취합표 */
    function canSeeReport() { return isSafety() || me().tier === 'head'; }
    function docRow(f, kind, ns, c, label) {
        return '<div class="svy-docline">' + chip(c.status) + ' <b>' + label + '</b> ' + md(c.at) + ' ' + esc(c.by) + ' · ' + (c.status === '결재완료' && c.prodNo ? '생산등록번호 ' + esc(c.prodNo) + ' · 결재일 ' + esc(c.apprDate) : '연계 번호 ' + esc(c.docNo)) + (c.covers ? ' · ' + c.covers.map(function (d) { return esc(D.deptName(d)); }).join(', ') : '') + (c.reason ? ' · 사유: ' + esc(c.reason) : '') + (c.revived ? ' <span class="svy-as-w">지운 것으로 적은 뒤 결재되었습니다 — 그 사이 고친 내용은 보낸 공문과 다를 수 있습니다</span>' : '') + ' ' + btn('공문 · 붙임 보기', ns + ".openDoc('" + f.id + "','" + q(c.sid) + "')", 'btn-sm btn-outline') +
            (c.status === '기안함 전송' && D.isOwner() ? btn('기안함에서 지웠습니다', "SVY.goneOpen('" + kind + "','" + q(c.sid) + "')", 'btn-sm btn-outline') : '') + '</div>';
    }
    function closeCard(f) {
        var l = D.closeDocs(f), o = D.isOwner(); if (!l.length || !canSeeReport()) return '';
        var done = D.lockOf(f) === '결재완료', late = D.lateDepts(f), exr = D.extReady(f), ad = D.actDepts(f), exts = D.docsOf(f, 'ext'), acts = D.docsOf(f, 'act');
        return '<section class="card svy-panel svy-rep"><div class="svy-panel-h"><h3>군수 보고</h3><span class="svy-sub">점검표 원본과 증빙은 이 시스템에 보관합니다</span>' + (o ? '<span class="svy-push svy-acts">' + btn('조치계획 엑셀', 'SVY.planExcel()', 'btn-sm btn-outline') + btn('부서 점검표 저장', 'SVY.bundleOpen()', 'btn-sm btn-outline') + '</span>' : '') + '</div>' +
            l.slice().reverse().map(function (c) { return docRow(f, 'close', 'SVYEND', c, c.ver + '판'); }).join('') + (f.closed && f.closed.status === '기안함 전송' ? '<p class="file-hint">온나라 기안함에서 검토·결재를 지정해 상신하세요.</p>' : '') +
            (done ? '<div class="svy-rep2"><div class="svy-rep2-h"><h4>조치 이행 요청</h4><span class="svy-sub">' + (ad.length ? '요청할 부서 ' + ad.length + '곳 — ' + ad.map(function (d) { return esc(D.deptName(d)); }).join(', ') : acts.length ? '요청을 모두 보냈습니다' : '미이행·미흡이 있는 부서가 없습니다') + '</span>' + (o && ad.length ? '<span class="svy-push">' + btn('조치 요청 공문 기안', "SVYACT.open('" + f.id + "')", 'btn-sm btn-primary') + '</span>' : '') + '</div>' + acts.slice().reverse().map(function (c) { return docRow(f, 'act', 'SVYACT', c, '조치 요청'); }).join('') + '</div>' : '') +
            (done && late.length ? '<div class="svy-rep2"><div class="svy-rep2-h"><h4>추가 제출 · 추가 보고</h4><span class="svy-sub">보고할 때 미제출 ' + late.length + '곳</span>' + (o && exr.length ? '<span class="svy-push">' + btn('추가 보고 기안 — ' + exr.length + '곳', "SVYEXT.open('" + f.id + "')", 'btn-sm btn-primary') + '</span>' : '') + '</div><div class="svy-late">' + late.map(function (d) { var x = D.extOf(f, d); return '<span class="svy-late-i">' + link({ form: f.id, dept: d }, esc(D.deptName(d)), 'svy-link') + ' ' + chip(x ? '추가 보고' : D.progressOf(f, d)) + '</span>'; }).join('<span class="svy-sub"> · </span>') + '</div>' + exts.slice().reverse().map(function (c) { return docRow(f, 'ext', 'SVYEXT', c, '추가 보고'); }).join('') + '</div>' : '') + '</section>';
    }
    var GONE = null;
    function goneOpen(kind, sid) {
        if (!D.isOwner()) return;
        GONE = [kind, sid];
        V.openModal('기안함에서 지운 공문', '<p>온나라 기안함에서 이 공문을 지웠을 때만 누릅니다. ' + (kind === 'close' ? '점검표가 다시 열리고 보고를 다시 보낼 수 있습니다.' : '같은 부서로 다시 보낼 수 있습니다.') + ' 승인·반려는 온나라가 알려 줍니다.</p><label class="form-label" for="svy-gone">사유 <span class="roc-req">*</span></label><textarea class="form-textarea" id="svy-gone" rows="2"></textarea>', btn('취소', 'DYV2.closeModal()', 'btn-secondary') + btn('다시 열기', 'SVY.goneGo()', 'btn-primary'));
    }
    function goneGo() { if (!GONE || !said(D.docGone(Q.form, GONE[0], GONE[1], $('svy-gone').value), '지운 공문으로 기록했습니다')) return; V.closeModal(); render(); }
    function planExcel() {
        var f = F(); if (!D.isOwner() || !f) return;
        V.tableFile(['온라인이행점검', '조치계획'], ['부서', '확인', '점검표', '작성 대상', '구역', '문항', '답', '사유', '조치 내용', '담당', '기한'], badRows(f).map(function (x) { return [D.deptName(x.dept), x.pg, x.part.label || shortTitle(x.part), x.unit || '', x.sec.title, x.item.text, D.ANS[x.a.v], x.a.reason || '', x.a.plan || '', x.a.owner || '', x.a.due || '']; }), [['점검표', f.title], ['기준일', V.today()]]);
    }
    /* 부서 점검표 저장 — 고른 부서의 지면을 한 번에 찍는다. 한 곳만 고르면 그 부서의 PDF 가 된다 */
    var BUN = {};
    function bundleOpen() {
        var f = F(); if (!D.isOwner() || !f || !f.dist) { toast('부서 점검표 저장은 재난안전과 담당자가 합니다.'); return; }
        var ds = f.dist.targets.filter(function (d) { return D.progressOf(f, d) !== '미제출'; }); if (!ds.length) { toast('제출한 부서가 없습니다.'); return; }
        BUN = {}; ds.forEach(function (d) { BUN[d] = true; });
        V.openModal('부서 점검표 저장', '<p>인쇄 창에서 «PDF로 저장»을 고릅니다. 부서마다 파일을 나누려면 한 곳씩 고르세요. 증빙 파일은 부서 응답에서 내려받습니다.</p><div class="svy-bun"><label><input type="checkbox" id="svy-bn-all" checked onchange="SVY.bunAll(this.checked)"> <b>제출한 부서 ' + ds.length + '곳 모두</b></label>' + ds.map(function (d) { var c = D.counts(f, d); return '<label><input type="checkbox" class="svy-bn" id="svy-bn-' + d + '" value="' + d + '" checked onchange="SVY.bunSync()"> ' + esc(D.deptName(d)) + ' ' + chip(D.progressOf(f, d)) + ' <span class="svy-sub">' + unitNums(f, c) + '</span></label>'; }).join('') + '</div>', btn('취소', 'DYV2.closeModal()', 'btn-secondary') + btn('PDF 저장 / 인쇄', 'SVY.bunGo()', 'btn-primary', 'id="svy-bn-go"'));
    }
    function bunList() { return [].filter.call(doc.querySelectorAll('.svy-bn'), function (x) { return x.checked; }).map(function (x) { return x.value; }); }
    function bunSync() { var n = bunList().length, t = doc.querySelectorAll('.svy-bn').length; $('svy-bn-all').checked = n === t; $('svy-bn-go').disabled = !n; }
    function bunAll(on) { [].forEach.call(doc.querySelectorAll('.svy-bn'), function (x) { x.checked = on; }); bunSync(); }
    function bunHtml(f, ds) { return ds.filter(function (d) { return D.isTarget(f, d) && D.progressOf(f, d) !== '미제출'; }).map(function (d) { return paper(f, d); }).join(''); }
    function bunGo() {
        var f = F(), ds = bunList(); if (!D.isOwner() || !ds.length) return;
        V.closeModal(); var t = doc.title; doc.title = f.title + ' ' + (ds.length === 1 ? D.deptName(ds[0]) : ds.length + '개 부서');
        try { printHtml(bunHtml(f, ds)); } finally { doc.title = t; }
    }
    function closeOpen() {
        var f = F();
        if (!D.isOwner()) { toast('반기 마감 보고는 재난안전과 담당자가 합니다.'); return; }
        if (!f || !f.dist || D.lockOf(f)) { toast('마감 보고를 보낼 수 없는 점검표입니다.'); return; }
        var s = D.summary(f), l = D.closeCheck(f), stop = l.filter(function (x) { return x.level === 'block'; });
        V.openModal('군수 보고 준비 — ' + esc(D.periodLabel(f.period)) + ' ' + esc(D.AXIS[f.axis]),
            '<div class="svy-prep"><div><h4 class="svy-h4">보고 전 점검</h4>' + (l.length ? '<ul class="svy-prep-l">' + l.map(function (x) { return '<li class="is-' + x.level + '"><b>' + (x.level === 'block' ? '막힘' : '확인') + '</b><span>' + esc(x.text) + '</span></li>'; }).join('') + '</ul>' : '<p>확인할 것이 없습니다.</p>') +
                (stop.some(function (x) { return x.k === 'owner'; }) ? btn('총괄 점검표 작성하기', "DYV2.closeModal();SVY.ownerGo()", 'btn-sm btn-outline') : '') + '</div>' +
            '<div><h4 class="svy-h4">보고 내용</h4><p>대상 ' + s.total + ' · 제출 ' + s.submitted + ' · 확인 완료 ' + s.ok + ' · 미제출 ' + s.none + '개 부서 · 미이행이 있는 부서 ' + s.miss + '곳</p>' +
                '<label class="form-label" for="svy-ask">군수님 결정 사항</label><textarea class="form-textarea" id="svy-ask" rows="6" placeholder="예) 물순환사업소 방호덮개 교체 예산 추가 편성" oninput="SVY.ask(this.value)">' + esc(f.ask || '') + '</textarea><p class="file-hint">이행되지 않은 사항에 필요한 인력·예산·이행 지시를 적습니다. 보고서 4번에 그대로 실립니다.</p></div></div>',
            (stop.length ? '<span class="rskdoc-foot-note">' + esc(stop[0].text) + '</span>' : '') + btn('닫기', 'DYV2.closeModal()', 'btn-secondary') + (stop.length ? '' : btn('공문 기안 →', 'SVY.closeDraft()', 'btn-primary')), { variant: 'wide' });
    }
    function ask(v) { D.setAsk(Q.form, v); }
    function ownerGo() { go({ form: Q.form, owner: 1 }); }
    function closeDraft() { var f = F(), g = D.closeGate(f); if (!said(g)) return; D.flush(); global.SVYEND.open(f.id); }
    var ENDF = null, ACTF = null;
    /* 여러 부서가 함께 받는 붙임이라 사유와 담당자 이름은 싣지 않는다 — 조치에 필요한 것만 */
    function actTable(f, ids) { return tbl(['부서', '작성 대상', '점검 항목', '조치 내용', '기한'], badRows(f).filter(function (x) { return ids.indexOf(x.dept) !== -1; }).sort(function (a, b) { return ids.indexOf(a.dept) - ids.indexOf(b.dept); }).map(function (x) { return [esc(D.deptName(x.dept)), esc(x.unit || '-'), esc((x.part.label || '') + ' ' + secNo(x.sec) + ' ' + x.item.text), esc(x.a.plan || x.a.reason || ''), esc(x.a.due || '-')]; })); }
    function defineEnd() {
        global.DYDOC.define({
            ns: 'SVYEND', lkey: 'dy-svyend-apprline-v1', simple: true, publicity: '부분공개(제6호)',
            targetOf: function (id) { var f = D.form(id); if (!f || !f.dist || !canSeeReport()) return null; ENDF = f; return { f: f }; },
            subjectOf: function (t) { return D.closeTitle(t.f); }, titleOf: function (t) { return D.closeTitle(t.f); },
            initOf: function (t) { var c = t.f.closed; return { docType: '내부결재', title: c ? c.title : null, body: c ? c.body : '', notice: c ? c.status + (c.reason ? ' — ' + c.reason : '') + '. 고쳐서 다시 보냅니다(' + ((t.f.closedLog || []).length + 2) + '판).' : '' }; },
            canDraft: function () { return D.isOwner() ? { ok: true } : { ok: false, why: '반기 마감 보고는 재난안전과 담당자가 합니다.' }; },
            ready: function (t) { return D.closeGate(t.f); },
            chips: function (t) { return closeChips(t.f); }, attachOf: function () { return []; },
            annexes: function (t) { return endAnnexes(t.f); },
            get lockNote() { return '보내는 순간 이 점검표가 잠깁니다 — 작성·제출·검토·배포 수정이 모두 막힙니다. 반려·반송되면 다시 열립니다.'; },
            sentNote: '마감 보고 공문을 온나라 연계기안함에 보냈고, 이 점검표를 잠갔습니다.',
            nextNo: function () { return '재난안전과-' + nextSeq('dy-svyclose-seq', 4720); },
            docsFor: function (t) { return D.closeDocs(t.f); },
            save: function (t, d) { var r = D.closeForm(t.f.id, d); if (!r.ok) toast(r.why); }
        });
        global.SVYEND.registerRefresh(render);
        var owner = function (t, why) { return D.isOwner() ? { ok: true } : { ok: false, why: why }; };
        var again = function (l) { var c = l[l.length - 1]; return c && !D.live(c.status) ? { title: c.title, body: c.body, notice: c.status + (c.reason ? ' — ' + c.reason : '') + '. 고쳐서 다시 보냅니다.' } : { title: null, body: '', notice: '' }; };
        global.DYDOC.define({
            ns: 'SVYEXT', lkey: 'dy-svyext-apprline-v1', simple: true, publicity: '부분공개(제6호)',
            targetOf: function (id) { var f = D.form(id); return f && f.dist && canSeeReport() ? { f: f } : null; },
            subjectOf: function (t) { return D.closeTitle(t.f) + '(추가)'; }, titleOf: function (t) { return D.closeTitle(t.f) + '(추가)'; },
            initOf: function (t) { return Object.assign({ docType: '내부결재' }, again(D.docsOf(t.f, 'ext'))); },
            canDraft: function (t) { return owner(t, '추가 보고는 재난안전과 담당자가 합니다.'); }, ready: function (t) { return D.extGate(t.f); },
            chips: function (t) {
                var f = t.f, ds = D.extReady(f), k = badRows(f).filter(function (x) { return ds.indexOf(x.dept) !== -1; }).length;
                return [{ label: '관련 근거', text: '1. 관련: ' + (f.closed.prodNo ? f.closed.prodNo + '(' + f.closed.apprDate + ') ' : '') + f.closed.title },
                    { label: '추가 제출 결과', text: '2. 위 점검 결과 보고 때 제출하지 않은 부서의 점검 결과를 추가로 보고합니다.\n  가. 추가 제출: ' + ds.map(D.deptName).join(', ') + '(' + ds.length + '개 부서)\n  나. 점검 결과: 미이행·미흡 ' + k + '건' }]
                    .concat(k ? [{ label: '결정 사항', text: '3. 미이행·미흡 ' + k + '건에 대한 조치 이행 지시를 요청드립니다.' }] : []);
            },
            attachOf: function () { return []; },
            annexes: function (t, d) { var ds = d && d.covers ? d.covers : D.extReady(t.f); return [{ title: '추가 제출 부서 점검 결과', html: repAll(t.f, D.itemStats(t.f), ds) }]; },
            lockNote: '보내는 순간 추가 제출한 부서의 점검표가 다시 잠깁니다. 본 보고는 바뀌지 않습니다.', sentNote: '추가 보고 공문을 온나라 연계기안함에 보냈습니다.',
            nextNo: function () { return '재난안전과-' + nextSeq('dy-svyext-seq', 4820); }, docsFor: function (t) { return D.docsOf(t.f, 'ext'); },
            save: function (t, d) { var r = D.sendExt(t.f.id, d); if (!r.ok) toast(r.why); }
        });
        global.SVYEXT.registerRefresh(render);
        var cand = function (t) { return D.actDepts(t.f); };
        global.DYDOC.define({
            ns: 'SVYACT', lkey: 'dy-svyact-apprline-v1', simple: true, publicity: '부분공개(제6호)',
            targetOf: function (id) { var f = D.form(id); return f && f.dist && canSeeReport() ? { f: f } : null; },
            subjectOf: function (t) { return D.periodLabel(t.f.period) + ' ' + D.AXIS[t.f.axis] + ' 의무이행 점검 결과 미이행 사항 조치 이행 요청'; }, titleOf: function (t) { return D.periodLabel(t.f.period) + ' ' + D.AXIS[t.f.axis] + ' 의무이행 점검 결과 미이행 사항 조치 이행 요청'; },
            initOf: function (t) { return Object.assign({ docType: '외부발송', to: '수신자 참조' }, again(D.docsOf(t.f, 'act'))); },
            recipientsDefault: cand, recipientsDefaultLabel: '미이행·미흡이 있는 부서 전부', recipientName: function (id) { return D.deptName(id) + '장'; },
            recipientWarn: function (t, ids) {
                var c = cand(t), a = c.filter(function (x) { return ids.indexOf(x) === -1; }), b = ids.filter(function (x) { return c.indexOf(x) === -1; });
                return [a.length ? '요청하지 않는 미이행 부서 ' + a.length + '곳 — 나중에 따로 보낼 수 있습니다' : '', b.length ? '미이행이 없는 수신처 ' + b.length + '곳 — 붙임에 실릴 내용이 없습니다' : ''].filter(Boolean).join('<br>');
            },
            canDraft: function (t) { return owner(t, '조치 이행 요청은 재난안전과 담당자가 합니다.'); },
            ready: function (t) { var g = D.actGate(t.f); if (!g.ok) return g; var sel = global.SVYACT && Object.keys(global.SVYACT.rcSel()); return ACTF === t.f.id && sel && sel.length && !sel.some(function (d) { return cand(t).indexOf(d) !== -1; }) ? { ok: false, why: '미이행이 있는 부서를 1곳 이상 수신처에 넣으세요.' } : g; },
            chips: function (t) {
                var f = t.f, doc0 = f.closed;
                return [{ label: '관련 근거', text: '1. 관련: ' + lawText(f) + (doc0.prodNo ? ', ' + doc0.prodNo + '(' + doc0.apprDate + ')' : '') },
                    { label: '조치 요청', text: '2. ' + D.periodLabel(f.period) + ' ' + D.AXIS[f.axis] + ' 의무이행 점검에서 확인된 미이행 사항을 붙임과 같이 알려 드리니, 조치계획을 기한까지 이행하여 주시기 바랍니다.' },
                    { label: '결과 확인', text: '3. 조치 결과는 다음 반기 점검 때 확인합니다.' }]
                    .concat(String(f.ask || '').trim() ? [{ label: '군수님 결정 사항', text: '4. 결정 사항: ' + f.ask.trim() }] : []);
            },
            attachOf: function () { return []; },
            annexes: function (t, d) { var ids = d ? d.recipients || [] : Object.keys(global.SVYACT.rcSel()); if (!ids.length) ids = cand(t); return [{ title: '미이행 사항과 조치계획', html: actTable(t.f, ids) }]; },
            lockNote: '결재가 끝나면 온나라가 수신 부서로 시행합니다. 보내는 순간 그 부서에 알림이 갑니다.', sentNote: '조치 이행 요청 공문을 온나라 연계기안함에 보냈습니다.',
            nextNo: function () { return '재난안전과-' + nextSeq('dy-svyact-seq', 4920); }, docsFor: function (t) { return D.docsOf(t.f, 'act'); },
            save: function (t, d) { var r = D.sendAct(t.f.id, d); if (!r.ok) toast(r.why); }
        });
        global.SVYACT.registerRefresh(render);
        var open0 = global.SVYACT.open; global.SVYACT.open = function (id) { ACTF = null; open0(id); ACTF = id; };
    }
    function closeChips(f) {
        var s = D.summary(f), k = badRows(f).length, doc0 = D.lastDoc(f);
        return [
            { label: '관련 근거', text: '1. 관련: ' + lawText(f) + (doc0 && doc0.prodNo ? ', ' + doc0.prodNo + '(' + doc0.apprDate + ')' : '') },
            { label: '점검 개요', text: '2. ' + D.periodLabel(f.period) + ' ' + D.AXIS[f.axis] + ' 예방을 위한 안전·보건 확보의무 이행 점검 결과를 보고합니다.\n  가. 점검 대상: ' + s.total + '개 부서\n  나. 점검 방법: 부서 자체점검 후 재난안전과 확인' },
            { label: '결과 요약', text: '  다. 점검 결과: 제출 ' + s.submitted + '개 부서(확인 완료 ' + s.ok + '), 미제출 ' + s.none + '개 부서, 미이행·미흡 ' + k + '건(' + s.miss + '개 부서)' }
        ].concat(k ? [{ label: '결정 사항', text: '3. 미이행·미흡 ' + k + '건에 대한 조치 이행 지시를 요청드립니다.' }] : []);
    }
    function lawText(f) { return '중대재해 처벌 등에 관한 법률 시행령 ' + (f.axis === 'citizen' ? '제9조제2항, 제10조, 제11조제2항' : '제5조제2항'); }
    function unconf(p) { return p === '확인 대기' || p === '반려' ? ' — 부서 제출값(미확인)' : ''; }
    function badRows(f) {
        var l = [];
        f.dist.targets.forEach(function (d) { var pg = D.progressOf(f, d); if (pg === '미제출') return; D.pick(f, d, ['N', 'B']).forEach(function (x) { l.push(Object.assign({ dept: d, pg: pg }, x)); }); });
        return l.sort(function (a, b) { return (a.a.due || '9') < (b.a.due || '9') ? -1 : (a.a.due || '9') > (b.a.due || '9') ? 1 : 0; });
    }
    function badTr(x) { return [esc(D.deptName(x.dept)) + (unconf(x.pg) ? '<br><small>미확인</small>' : ''), esc(x.unit || '-'), esc((x.part.label || '') + ' ' + secNo(x.sec) + ' ' + x.item.text) + ' (' + D.ANS[x.a.v] + ')', esc(x.a.reason || ''), esc(x.a.plan || ''), esc(x.a.owner || ''), esc(x.a.due || '')]; }
    var BADH = ['부서', '작성 대상', '문항', '사유', '조치 내용', '담당', '기한'];
    function endAnnexes(f) { var st0 = D.itemStats(f); return [{ title: '점검 결과 보고서', html: repMain(f, st0) }].concat(D.liveParts(f, 'owner').length ? [{ title: '총괄 점검표', html: repOwner(f) }] : [], [{ title: '부서별 점검 결과 취합표', html: repAll(f, st0) }]); }
    /* 붙임 1 — 군수가 읽는 자료 */
    function repMain(f, st0) {
        var s = D.summary(f), d = f.dist, doc0 = D.lastDoc(f), own0 = D.ownerOf(f), bads = badRows(f), ps = D.partSummary(f), rest = { n: 0, Y: 0, N: 0, NA: 0, G: 0, M: 0, B: 0 }, roll = [];
        D.liveParts(f, 'owner').forEach(function (p) { p.sections.forEach(function (x) { x.items.forEach(function (it) {
            var a = own0.answers[it.id] || {}, o = D.rollup(f, it.id, st0);
            if (!o) { if (a.v) { rest.n++; rest[a.v]++; } return; }
            roll.push([esc(it.text), a.v ? D.ANS[a.v] : '-', o.items ? o.submitted + ' / ' + o.depts : '취합할 문항 없음', o.n || '-', o.n ? bad(o) + (o.badDepts.length ? '(' + o.badDepts.length + '개 부서)' : '') : '-']);
        }); }); });
        var none = d.targets.filter(function (x) { return D.progressOf(f, x) === '미제출'; }), un = d.targets.filter(function (x) { return unconf(D.progressOf(f, x)); }), L = function (a) { return a.map(function (x) { return esc(D.deptName(x)); }).join(', '); };
        var own1 = D.liveParts(f, 'owner').length > 0, cs = D.carrySummary(f);
        if (!own1) roll = D.sectionStats(f, st0).map(function (x) { var k = Object.keys(x.deptN), b = k.filter(function (y) { return bad(x.deptN[y]); }); return [esc((x.part.label || '') + ' ' + x.sec.title), k.length, x.n, bad(x) ? bad(x) + '(' + b.length + '개 부서)' : 0]; });
        return '<div class="pdf-title">' + esc(D.periodLabel(f.period) + ' ' + D.AXIS[f.axis]) + ' 의무이행 점검 결과 보고서</div>' +
            '<h4 class="pdf-sec">1. 점검 개요</h4>' + tbl(['구분', '내용'], [['점검 기간', dots(D.periodStart(f.period)) + ' ~ ' + dots(D.periodEnd(f.period))], ['점검 대상', s.total + '개 부서 — ' + ps.map(function (x) { return esc((x.part.label || shortTitle(x.part)) + ' ' + x.total + '곳'); }).join(', ')], ['점검 방법', '부서 자체점검 → 재난안전과 확인'], ['시달 공문', doc0 ? esc(doc0.prodNo || '연계 번호 ' + doc0.no) + ' · ' + esc(d.at) : '-'], ['제출 기한', esc(d.due)]]) +
            '<h4 class="pdf-sec">2. 결과 한눈에</h4>' + tbl(['대상', '제출', '확인 완료', '확인 대기', '반려', '미제출', '미이행이 있는 부서', '미이행·미흡'], [[s.total, s.submitted, s.ok, s.wait, s.returned, s.none, s.miss, bads.length + '건']]) +
            '<h4 class="pdf-sec">3. 의무별 결과</h4>' + tbl(own1 ? ['총괄 점검 항목', '재난안전과', '제출 부서', '부서 답', '미이행·미흡'] : ['점검 구역', '답한 부서', '부서 답', '미이행·미흡'], roll) + (rest.n ? '<p>그 밖의 총괄 문항 ' + rest.n + '개 — ' + distText(rest) + ' (붙임 총괄 점검표)</p>' : '') +
            '<h4 class="pdf-sec">4. 군수님 결정 사항</h4><p>' + (String(f.ask || '').trim() ? esc(f.ask).replace(/\n/g, '<br>') : '없음') + '</p>' +
            '<h4 class="pdf-sec">5. 미이행과 조치계획</h4>' + tbl(BADH, bads.slice(0, 10).map(badTr)) + (bads.length > 10 ? '<p>기한이 빠른 10건입니다. 나머지 ' + (bads.length - 10) + '건은 붙임 취합표에 있습니다.</p>' : '') +
            '<h4 class="pdf-sec">6. 확인하지 못한 것</h4><p>미제출 ' + none.length + '개 부서' + (none.length ? ' — ' + none.map(function (x) { return esc(D.deptName(x)) + '(독촉 ' + D.reminds(f, x).length + '회)'; }).join(', ') : '') + '<br>부서 제출값(미확인) ' + un.length + '개 부서' + (un.length ? ' — ' + L(un) : '') + '</p>' +
            (cs.total ? '<h4 class="pdf-sec">7. 지난 회차 미이행 조치 결과</h4><p>' + cs.total + '건 — 조치 완료 ' + cs.DONE + ' · 조치 중 ' + cs.DOING + ' · 미조치 ' + cs.NONE + ' · 미보고 ' + cs.un + '</p>' + carryTbl(cs.rows.filter(function (x) { return !x.v || x.v.state !== 'DONE'; }), true) : '') +
            '<p class="pdf-doc-sub">자료 기준 ' + esc(V.today()) + ' · ' + ((f.closedLog || []).length + (f.closed ? 2 : 1)) + '판</p>';
    }
    /* 붙임 2 — 전달 양식 모양. 서명·군수 보고일은 비운다(결재는 온나라에서) */
    function repOwner(f) {
        var o = D.ownerOf(f);
        return D.liveParts(f, 'owner').map(function (p) {
            return '<div class="pdf-title">' + esc(p.title) + '</div><p>점검기간 : ' + dots(D.periodStart(f.period)) + ' ~ ' + dots(D.periodEnd(f.period)) + ' · 점검자 : 재난안전과 ' + esc(o.doneBy) + '</p>' + p.sections.map(function (x) { return '<p class="pdf-subsec">' + esc(x.title) + '</p>' + qTable(x, o.answers); }).join('') +
                '<h4 class="pdf-sec">점검확인 및 보고</h4>' + tbl(['구분', '소속', '성명', '서명', '일자'], (p.sign || []).map(function (x, i) { return [esc(x), i ? '' : '재난안전과', i ? '' : esc(o.doneBy), '', i ? '' : dots(o.doneAt)]; })) + '<div class="pdf-doc-foot">' + (p.footer || []).map(function (x) { return '<p>' + esc(x) + '</p>'; }).join('') + '</div>';
        }).join('');
    }
    /* 붙임 3 — 담당자·감사용 */
    function repAll(f, st0, only) {
        var ds = only || f.dist.targets, secs = D.sectionStats(f, st0), has = {}, sub = function (d) { return D.progressOf(f, d) !== '미제출'; };
        ds.forEach(function (d) { has[d] = D.partsFor(f, d).map(function (p) { return p.code; }); });
        var lab = function (p) { return esc(p.label || shortTitle(p)); };
        var mat = D.liveParts(f, 'dept').map(function (p) {
            var ss = secs.filter(function (x) { return x.part.code === p.code; });
            return '<p class="pdf-subsec">' + lab(p) + ' ' + esc(shortTitle(p)) + '</p><div class="svy-mat">' + tbl(['부서'].concat(ss.map(function (x) { return esc(secNo(x.sec)); })), ds.map(function (d) {
                return [esc(D.deptName(d))].concat(ss.map(function (x) { var o = x.deptN[d]; return has[d].indexOf(p.code) === -1 ? '–' : !sub(d) ? '미제출' : D.box(D.shown(f, d), p.code).none ? '없음' : !o ? '·' : bad(o) ? '<b class="pdf-bad">' + bad(o) + '</b>' : 0; }));
            })) + '</div>';
        }).join('');
        var na = [];
        ds.filter(sub).forEach(function (d) { var g = {}; D.pick(f, d, ['NA']).forEach(function (x) { var k = x.part.code + '|' + x.a.reason; (g[k] = g[k] || { p: x.part, r: x.a.reason, n: 0 }).n++; }); Object.keys(g).forEach(function (k) { na.push([esc(D.deptName(d)), lab(g[k].p), esc(g[k].r || ''), g[k].n]); }); D.nones(f, d).forEach(function (x) { na.push([esc(D.deptName(d)), lab(x.part), '작성 대상 없음 — ' + esc(x.reason), x.contracts ? x.unit.src.replace('우리 부서 ', '') + ' ' + x.contracts + '건' : '-']); }); });
        return '<h4 class="pdf-sec">1. 제출 현황</h4>' + tbl(['부서', '작성할 점검표', '진행'].concat(D.unitKinds(f).map(function (u) { return u.label; }), ['제출자', '제출일', '승인자', '승인일']), ds.map(function (d) {
                var r = D.resp(f.id, d), c = D.counts(f, d), pg = D.progressOf(f, d), z = sub(d), ok = pg === '확인 완료';
                return [esc(D.deptName(d)), D.partsFor(f, d).map(lab).join(', '), pg + (unconf(pg) ? '(미확인)' : '')].concat(D.unitKinds(f).map(function (u) { return z ? c[u.cnt] : '-'; }), [z ? esc(r.submittedBy) : '-', z ? r.submittedAt.slice(0, 10) + (D.isLate(f, d) ? '(지연)' : '') : '-', ok ? esc(r.confirm.by) : '-', ok ? r.confirm.at.slice(0, 10) : '-']);
            })) + (!only && Object.keys(f.dist.skip || {}).length ? '<p>점검표를 지정하지 않은 부서 — ' + Object.keys(f.dist.skip).map(function (d) { return esc(D.deptName(d) + '(' + f.dist.skip[d] + ')'); }).join(', ') + '</p>' : '') +
            '<h4 class="pdf-sec">2. 부서 × 구역</h4><p>숫자는 미이행·미흡 수 · – 지정하지 않음 · 없음 작성 대상 없음</p>' + mat +
            '<h4 class="pdf-sec">3. 미이행 · 미흡</h4>' + tbl(BADH, badRows(f).filter(function (x) { return ds.indexOf(x.dept) !== -1; }).map(badTr)) +
            '<h4 class="pdf-sec">4. 해당없음 · 작성 대상 없음</h4>' + tbl(['부서', '점검표', '사유', '문항 수'], na) +
            '<h4 class="pdf-sec">5. 제출본 목록</h4>' + tbl(['부서', '점검표', '작성 대상', '답', '첨부', '차수'], [].concat.apply([], ds.filter(sub).map(function (d) {
                var r = D.resp(f.id, d); return D.partsFor(f, d).filter(function (p) { return !D.box(r.parts, p.code).none; }).map(function (p) { var n = 0, fl = 0, us = D.unitsOf(p, r.parts); us.forEach(function (u) { Object.keys(u.answers || {}).forEach(function (k) { n++; fl += (u.answers[k].files || []).length; }); }); return [esc(D.deptName(d)), lab(p), p.unit === 'dept' ? '부서 1부' : us.map(function (u) { return esc(D.unitName(p, u)); }).join(', '), n, fl, (r.round || 1) + '차']; });
            }))) + (function () { var cr = [].concat.apply([], ds.map(function (d) { return carryRows(f, d); })); return cr.length ? '<h4 class="pdf-sec">6. 지난 회차 미이행 조치 결과</h4>' + carryTbl(cr, true) : ''; })() + '<p>점검표 원본과 증빙 파일은 중대재해예방 통합관리시스템에 보관합니다.</p>';
    }

    /* ================= 보기 C · 작성 =================
     * ctx 하나로 부서 작성 · 총괄 작성 · 미리보기 · 조회를 같은 함수로 그린다. */
    var X = null;
    function ctxDept(f, d) {
        var w = D.writable(f, d).ok;
        return { kind: 'dept', f: f, dept: d, ro: !w, parts: D.partsFor(f, d, w || D.progressOf(f, d) === '미제출'), data: function () { return D.shown(f, d, w || D.canSeeForm(f)); },
            unit: function (p, u) { return D.unitsOf(p, this.data()).filter(function (x) { return x.uid === u || p.unit === 'dept'; })[0]; },
            set: function (p, u, i, patch) { return D.setAnswer(f.id, d, p.code, u, i, patch); }, ref: V.today() };
    }
    function ctxOwner(f) {
        return { kind: 'owner', f: f, stats: D.itemStats(f), ro: !D.ownerWritable(f).ok, parts: D.liveParts(f, 'owner'), data: function () { return {}; },
            unit: function () { return Object.assign({ uid: 'D' }, D.ownerOf(f)); }, set: function (p, u, i, patch) { return D.setOwner(f.id, p.code, i, patch); }, ref: D.ownerOf(f).doneAt ? D.ownerOf(f).doneAt.slice(0, 10) : V.today() };
    }
    function ctxPreview(f) {
        return { kind: 'preview', f: f, ro: true, parts: D.liveParts(f, 'dept'), data: function () { return {}; },
            unit: function (p) { return { uid: 'D', info: { name: D.unitOf(p) ? D.unitOf(p).ph : '' }, answers: {} }; }, set: function () { return { ok: false, why: '미리보기 — 답은 저장되지 않습니다' }; }, ref: V.today() };
    }
    function base() { return X.kind === 'dept' ? { form: X.f.id, dept: X.dept } : X.kind === 'owner' ? { form: X.f.id, owner: 1 } : { form: X.f.id, tab: 'items', preview: 1 }; }
    function unitsX(p) { return X.kind === 'dept' ? D.unitsOf(p, X.data()) : [X.unit(p)]; }
    /* 화면 순서를 한 줄로 편다 — [이전]·[다음]과 순서 목록이 같은 것을 본다 */
    function steps() {
        var out = [];
        if (X.kind === 'dept' && carryX().length) out.push({ step: 'carry' });
        X.parts.forEach(function (p) {
            if (p.unit !== 'dept' && X.kind === 'dept') out.push({ p: p, step: 'target' });
            unitsX(p).forEach(function (u) { p.sections.forEach(function (s) { out.push({ p: p, u: u, s: s }); }); });
        });
        if (X.kind !== 'preview') out.push({ step: 'submit' });
        return out;
    }
    function keyOf(s) { return s.step === 'submit' ? { part: 'submit' } : s.step === 'carry' ? { part: 'carry' } : s.step === 'target' ? { part: s.p.code, unit: 'target' } : { part: s.p.code, unit: s.u.uid, sec: s.s.sid }; }
    function cur() {
        var a = steps(), i = -1, k = function (fn) { if (i < 0) a.some(function (s, n) { if (fn(s)) { i = n; return true; } }); };
        if (!Q.part && X.kind === 'dept' && !X.ro) { var w = null; try { w = JSON.parse(sessionStorage.getItem('dy-svy-pos|' + X.f.id + '|' + X.dept) || 'null'); } catch (e) {} if (w) { Q.part = w.part; Q.unit = w.unit; Q.sec = w.sec; } }
        if (Q.part) { k(function (s) { var x = keyOf(s); return x.part === Q.part && (x.unit || '') === (Q.unit || '') && (x.sec || '') === (Q.sec || ''); }); k(function (s) { var x = keyOf(s); return x.part === Q.part && x.unit === Q.unit; }); k(function (s) { return keyOf(s).part === Q.part; }); }
        return { list: a, i: Math.max(i, 0) };
    }
    function stepHref(s) { return Object.assign(base(), keyOf(s)); }
    function tallyX(p, u) { return D.tally(p, u, X.ref); }
    function secTally(s, u) { return D.tally({ sections: [s] }, u, X.ref); }
    function nOf(t) { return t.un ? t.answered + ' / ' + t.total : '<span class="svy-done">✓</span> ' + t.total; }
    function sideHtml(c) {
        var now = c.list[c.i], n = 0;
        var item = function (s, label, right, cls) {
            var k = keyOf(s), on = (now === s && (cls !== 'is-part' || now.step)) || (now.p === s.p && now.u && s.u && now.u.uid === s.u.uid && cls === 'is-unit' && !now.step);
            return link(stepHref(s), '<span>' + label + '</span><em>' + right + '</em>', 'svy-side-i ' + (cls || '') + (on ? ' is-on' : ''), (on ? 'aria-current="step"' : '') + ' id="svy-n-' + esc([k.part, k.unit, cls === 'is-sec' ? k.sec : ''].join('_')) + '"');
        };
        var cf = c.list[0].step === 'carry' ? c.list[0] : null, cu = cf ? carryX().filter(function (x) { return !D.carryOk(carryV(x.key)); }).length : 0;
        var h = (cf ? item(cf, '지난 회차 조치 결과', cu ? (carryX().length - cu) + ' / ' + carryX().length : '<span class="svy-done">✓</span> ' + carryX().length, 'is-part') : '') + X.parts.map(function (p) {
            n++;
            var us = unitsX(p), first = c.list.filter(function (s) { return s.p === p; })[0], b = X.kind === 'dept' ? D.box(X.data(), p.code) : {};
            var secs = function (u) { return p.sections.map(function (s, i) { var st = c.list.filter(function (x) { return x.p === p && x.u === u && x.s === s; })[0]; return st ? item(st, esc(s.title), nOf(secTally(s, u)), 'is-sec') : ''; }).join(''); };
            var here = now.p === p && now.u;
            if (p.unit === 'dept' || X.kind !== 'dept') return item(first, n + ' ' + esc(shortTitle(p)), nOf(tallyX(p, us[0])), 'is-part') + (here ? secs(now.u) : '');
            return '<div class="svy-side-p">' + n + ' ' + esc(shortTitle(p)) + '</div>' + item(first, '작성 대상', b.none ? '없음' : us.length ? us.length + '곳' : '정하기', 'is-unit0') +
                us.map(function (u) { var f = c.list.filter(function (x) { return x.p === p && x.u === u; })[0]; return item(f, esc((u.info || {}).name || ''), nOf(tallyX(p, u)), 'is-unit') + (here && now.u.uid === u.uid ? secs(now.u) : ''); }).join('');
        }).join('');
        var last = c.list[c.list.length - 1];
        return h + (last.step === 'submit' ? item(last, (n + 1) + ' ' + (X.kind === 'owner' ? '확인 · 작성 완료' : '확인 · 제출'), '', 'is-part') : '');
    }
    function crumbText(s) { return s.step === 'submit' ? '확인' : s.step === 'carry' ? '지난 회차 조치 결과' : (s.p ? partName(s.p) : '') + (s.step === 'target' ? ' › 작성 대상' : (s.p.unit !== 'dept' ? ' › ' + ((s.u.info || {}).name || '') : '') + ' › ' + s.s.title); }
    function writeBody() {
        var c = cur(), s = c.list[c.i];
        if (X.kind === 'dept' && !X.ro) try { sessionStorage.setItem('dy-svy-pos|' + X.f.id + '|' + X.dept, JSON.stringify(keyOf(s))); } catch (e) {}
        var p = c.list[c.i - 1], n = c.list[c.i + 1];
        return '<div class="svy-split svy-write"><nav class="svy-side" aria-label="작성 순서"><details class="svy-order"' + (V.below('lg') ? '' : ' open') + '><summary>' + esc(crumbText(s)) + '</summary><div id="svy-order">' + sideHtml(c) + '</div></details></nav>' +
            '<div class="svy-main" id="svy-step">' + (s.step === 'carry' ? carryPane() : s.step === 'target' ? targetPane(s.p) : s.step === 'submit' ? (X.kind === 'owner' ? ownerSubmit() : submitPane()) : secPane(s)) +
            '<div class="svy-foot svy-row' + (X.ro ? '' : ' is-stick') + '">' + (X.ro ? '' : '<span class="svy-sub svy-foot-s" id="svy-foot-s" aria-live="polite">' + footText() + '</span>') + (p ? link(stepHref(p), '이전', 'btn btn-outline') : '<span></span>') + (X.ro || s.step === 'submit' ? '' : btn('다음 미답 문항', 'SVY.nextUn()', 'btn-outline svy-push')) + (n ? link(stepHref(n), n.step === 'submit' ? (X.kind === 'owner' ? '확인 · 작성 완료 ›' : '확인 · 제출 ›') : n.step === 'target' ? '다음 서식 ›' : s.p !== n.p ? '다음 서식 ›' : s.u !== n.u && s.u ? '다음 작성 대상 ›' : '다음 구역 ›', 'btn btn-primary') : '') + '</div></div></div>';
    }
    /* ── 지난 회차 미이행 조치 결과 ── */
    function carryX() { return X.kind === 'dept' ? D.carryOf(X.f, X.dept, !X.ro || D.progressOf(X.f, X.dept) === '미제출') : []; }
    function carryV(key) { return D.carryVal(X.f, X.dept, key, true); }
    function cid(key) { return key.replace(/[^\w]/g, '_'); }
    function carryWhat(x) { return esc((x.label ? x.label + ' · ' : '') + (x.unit ? x.unit + ' · ' : '') + x.text); }
    function carryPane() {
        var l = carryX();
        return '<div class="card svy-fh"><h3 data-h>지난 회차 미이행 조치 결과</h3><p>' + esc(l[0].from) + '에서 이행하지 못한 ' + l.length + '건입니다.' + (X.ro ? '' : ' 어떻게 되었는지 적어 주세요.') + '</p></div>' + l.map(function (x) {
            var v = carryV(x.key), i = cid(x.key), k = q(x.key);
            return '<section class="card svy-q" id="svy-cr-' + i + '"><div class="svy-q-t"><span id="svy-cl-' + i + '">' + carryWhat(x) + ' <span class="roc-req" aria-label="필수">*</span></span><span class="svy-ok" id="svy-ck-' + i + '"' + (D.carryOk(v) ? '' : ' hidden') + '>' + ic('check') + '답함</span></div>' +
                '<p class="svy-sub">' + esc([x.reason && '사유: ' + x.reason, x.plan && '조치계획: ' + x.plan, x.owner && '담당 ' + x.owner, x.due && '기한 ' + x.due, x.act && '조치 이행 요청 ' + x.act].filter(Boolean).join(' · ')) + '</p>' +
                '<div class="svy-q-a svy-cra"><div class="svy-opts" role="radiogroup" aria-labelledby="svy-cl-' + i + '">' + Object.keys(D.CARRY).map(function (c) { return '<label class="svy-opt is-' + { DONE: 'Y', DOING: 'M', NONE: 'N' }[c] + '"><input type="radio" id="svy-cv-' + i + '-' + c + '" name="svy-cv-' + i + '"' + (v.state === c ? ' checked' : '') + (X.ro ? ' disabled' : '') + ' onchange="SVY.carry(\'' + k + '\',\'' + c + '\')"><span>' + D.CARRY[c] + '</span></label>'; }).join('') + '</div>' +
                '<div class="svy-f" id="svy-cb-' + i + '"><label class="form-label" for="svy-ct-' + i + '">조치 내용 · 사유 <span class="roc-req">*</span></label><textarea class="form-textarea" rows="2" id="svy-ct-' + i + '"' + (X.ro ? ' disabled' : '') + ' oninput="SVY.carryText(\'' + k + '\',this.value)" onblur="SVY.carryBlur(\'' + k + '\')">' + esc(v.text || '') + '</textarea></div></div></section>';
        }).join('');
    }
    function carry(key, c) { if (said(D.setCarry(X.f.id, X.dept, key, { state: c }))) carrySync(key); }
    function carryText(key, v) { if (said(D.setCarry(X.f.id, X.dept, key, { text: v }))) carrySync(key); }
    function carryBlur(key) { S.touched['carry|' + key] = 1; carrySync(key); }
    function carrySync(key) {
        var v = carryV(key), i = cid(key), k = $('svy-ck-' + i); if (!k) return;
        k.hidden = !D.carryOk(v); $('svy-cb-' + i).classList.toggle('is-miss', !!S.touched['carry|' + key] && !String(v.text || '').trim());
        var o = $('svy-order'); if (o) o.innerHTML = sideHtml(cur()); var ft = $('svy-foot-s'); if (ft) ft.innerHTML = footText(); sideShow();
    }
    function carryTbl(rows, dept) { return tbl((dept ? ['부서'] : []).concat(['점검 항목', '조치계획', '기한', '결과', '조치 내용 · 사유']), rows.map(function (r) { return (dept ? [esc(D.deptName(r.dept))] : []).concat([carryWhat(r.x), esc(r.x.plan || r.x.reason), esc(r.x.due || '-'), r.v ? D.CARRY[r.v.state] : '<b class="pdf-bad">미보고</b>', r.v ? esc(r.v.text) : '']); })); }
    function carryRows(f, d, draft) { return D.carryOf(f, d, draft).map(function (x) { var v = D.carryVal(f, d, x.key, draft); return { dept: d, x: x, v: D.carryOk(v) ? v : null }; }); }
    function missOf(s, it) { return D.missing(s.s, it, (s.u.answers || {})[it.id], X.ref).length > 0; }
    function secPane(s) {
        var all = s.p.sections, i = all.indexOf(s.s), tb = (s.p.tables || []).filter(function (t) { return t.under === s.s.title; })[0];
        return '<div class="card svy-fh"><p class="svy-sub">' + esc(partName(s.p) + (s.p.unit !== 'dept' ? ' › ' + ((s.u.info || {}).name || '') : '')) + '<span class="svy-push">' + (i + 1) + ' / ' + all.length + '</span></p><h3 data-h>' + esc(s.s.title) + '</h3>' + guide(s.s) +
            (tb ? '<details class="svy-eg"><summary>관리대장 예시 보기</summary>' + tbl(tb.columns.map(esc), tb.sample.map(function (r) { return r.map(esc); })) + '</details>' : '') + '</div>' +
            s.s.items.map(function (it, n) { return card(s, it, n); }).join('');
    }
    function card(s, it, n) {
        var id = it.id, done = !missOf(s, it) && (D.isReq(s.s, it) || D.hasVal(s.s, it, (s.u.answers || {})[id]));
        return '<section class="card svy-q' + (S.hl === id ? ' is-hl' : '') + '" id="svy-q-' + id + '"><div class="svy-q-t"><span class="svy-no">' + (n + 1) + '</span><span id="svy-ql-' + id + '">' + esc(it.text) + (D.isReq(s.s, it) ? ' <span class="roc-req" aria-label="필수">*</span>' : ' <span class="svy-sub">(선택)</span>') + '</span><span class="svy-ok" id="svy-ok-' + id + '"' + (done ? '' : ' hidden') + '>' + ic('check') + '답함</span></div>' +
            '<p class="svy-sub svy-q-s">' + esc([it.cycle].concat(it.basis).filter(Boolean).join(' · ')) + '</p>' +
            (it.detail.length ? '<details class="svy-more svy-q-s"><summary>세부 내용 보기</summary><div class="lawinfo-inline">' + it.detail.map(esc).join('<br>') + '</div></details>' : '') + (X.kind === 'owner' ? rollHtml(X.f, it) : '') +
            '<div class="svy-q-a">' + field(s, it) + '<div id="svy-x-' + id + '">' + extras(s, it, (s.u.answers || {})[id] || {}) + '</div></div></section>';
    }
    function rollHtml(f, it) {
        var o = D.rollup(f, it.id, X.stats); if (!o) return '';
        if (!o.items) return '<div class="svy-roll"><b>부서 취합</b> ' + esc(o.label) + ' — 취합할 부서 문항이 없습니다</div>';
        return '<div class="svy-roll"><div><b>부서 취합</b> <span class="svy-sub">' + esc(o.label) + ' · ' + o.items + '문항 · 제출 ' + o.submitted + ' / ' + o.depts + '개 부서</span>' + (o.n ? '<span class="svy-push">' + link({ form: f.id, tab: 'answers', by: 'item', part: o.first.part.code, sec: o.first.sec.sid, q: o.first.item.id }, '문항별 보기') + '</span>' : '') + '</div>' +
            '<div>' + (o.n ? strip(o, o.label) + '<span>답 ' + o.n + '건 — ' + distText(o) + (o.badDepts.length ? ' <b class="is-bad">(' + o.badDepts.map(function (d) { return esc(D.deptName(d)); }).join(', ') + ')</b>' : '') + '</span>' : '<span>제출한 답이 없습니다</span>') + '</div>' +
            (o.unsub.length ? '<p class="svy-sub">미제출 ' + o.unsub.length + '곳 — ' + o.unsub.map(function (d) { return esc(D.deptName(d)); }).join(', ') + '</p>' : '') + '</div>';
    }
    /* 유형에 맞는 답 칸 */
    function field(s, it) {
        var a = (s.u.answers || {})[it.id] || {}, id = it.id, g = [s.p.code, s.u.uid, id].join("','"), t = D.typeOf(s.s, it), dis = X.ro ? ' disabled' : '', lab = ' aria-labelledby="svy-ql-' + id + '"';
        if (D.isJudge(s.s, it)) return '<div class="svy-opts" role="radiogroup"' + lab + '>' + D.scaleOf(s.s, it).map(function (v) {
            return '<label class="svy-opt is-' + v + '"><input type="radio" id="svy-r-' + id + '-' + v + '" name="svy-r-' + id + '" value="' + v + '"' + (a.v === v ? ' checked' : '') + dis + ' onchange="SVY.ans(\'' + g + '\',this.value)"><span>' + D.ANS[v] + '</span></label>';
        }).join('') + '</div>';
        if (D.typeInfo(t).opt) return '<div class="svy-optv" role="' + (t === 'single' ? 'radiogroup' : 'group') + '"' + lab + '>' + (it.options || []).map(function (o) {
            var on = t === 'single' ? a.val === o.id : (a.val || []).indexOf(o.id) !== -1;
            return '<label class="svy-opt is-row"><input type="' + (t === 'single' ? 'radio' : 'checkbox') + '" id="svy-r-' + id + '-' + o.id + '" name="svy-r-' + id + '"' + (on ? ' checked' : '') + dis + ' onchange="SVY.pickv(\'' + g + '\',\'' + o.id + '\',this.checked)"><span>' + esc(o.label) + '</span></label>';
        }).join('') + (t === 'single' && !D.isReq(s.s, it) && !X.ro ? btn('선택 지우기', "SVY.pickv('" + g + "','',true)", 'btn-sm btn-outline') : '') + '</div>';
        if (D.typeInfo(t).file) return '';
        var at = ' id="svy-v-' + id + '"' + lab + dis + ' oninput="SVY.val(\'' + g + '\',this)"', v = esc(a.val == null ? '' : a.val);
        if (t === 'long') return '<textarea class="form-textarea svy-vin" rows="3"' + at + ' placeholder="내 답변">' + v + '</textarea>';
        if (t === 'number') return '<div class="svy-num"><input class="form-input" type="number" step="any" inputmode="decimal" value="' + v + '"' + at + '>' + (it.unit ? '<span>' + esc(it.unit) + '</span>' : '') + '</div>';
        return '<input class="form-input svy-vin' + (t === 'date' ? ' svy-date' : '') + '" type="' + (t === 'date' ? 'date' : 'text') + '" value="' + v + '"' + at + (t === 'text' ? ' placeholder="내 답변" maxlength="500"' : '') + '>';
    }
    function val(code, uid, item, el) { var h = spot(code, uid, item); if (said(X.set(h.p, uid, item, { val: el.value }))) sync(code, uid, item, false); }
    function pickv(code, uid, item, o, on) {
        var h = spot(code, uid, item), a = (h.u.answers || {})[item] || {}, multi = D.typeOf(h.s, h.it) === 'multi';
        var v = multi ? (a.val || []).filter(function (x) { return x !== o; }).concat(on ? [o] : []) : o;
        if (said(X.set(h.p, uid, item, { val: v }))) { if (!o) { var q0 = $('svy-q-' + item); [].forEach.call(q0.querySelectorAll('input'), function (i) { i.checked = false; }); } sync(code, uid, item, false); }
    }
    /* 다음 미답 — 지금 구역부터 차례로 찾는다. 작성 대상을 정하지 않은 서식도 멈출 자리다 */
    function nextUn() {
        var c = cur(), n = c.list.length, here = c.list[c.i];
        for (var k = 0; k < n; k++) {
            var s = c.list[(c.i + k) % n], it = null, b;
            if (s.step === 'submit') continue;
            if (s.step === 'carry') { var cm = carryX().filter(function (x) { return !D.carryOk(carryV(x.key)); })[0]; if (cm) { if (s !== here) go(stepHref(s)); S.touched['carry|' + cm.key] = 1; carrySync(cm.key); var ci = $('svy-cr-' + cid(cm.key)); if (ci) { ci.scrollIntoView({ block: 'center' }); ci.querySelector('input').focus({ preventScroll: true }); } return; } continue; }
            if (s.step === 'target') { b = D.box(X.data(), s.p.code); if (!(b.units || []).length && !(b.none && String(b.none.reason || '').trim())) { if (s !== here) go(stepHref(s)); else toast('작성 대상을 정해 주세요'); return; } continue; }
            it = s.s.items.filter(function (i) { return missOf(s, i); })[0];
            if (it) { if (s !== here) go(stepHref(s), true); hit(it.id); toast((partName(s.p) + ' › ' + s.s.title) + ' — ' + (s.s.items.indexOf(it) + 1) + '번 문항'); return; }
        }
        go(Object.assign(base(), { part: 'submit' })); toast('모두 답했습니다');
    }
    function hit(id) {
        [].forEach.call(doc.querySelectorAll('.svy-q.is-hl'), function (e) { e.classList.remove('is-hl'); }); S.hl = id; S.touched[tkey(id)] = 1;
        var h0 = spot(Q.part || X.parts[0].code, Q.unit || 'D', id); if (h0) sync(h0.p.code, h0.u.uid, id, true);
        var q0 = $('svy-q-' + id); if (!q0) return; q0.classList.add('is-hl'); q0.scrollIntoView({ block: 'center' });
        var f = q0.querySelector('.is-miss input,.is-miss textarea') || q0.querySelector('input,textarea'); if (f) f.focus({ preventScroll: true });
    }
    function extras(s, it, a) {
        var id = it.id, g = [s.p.code, s.u.uid, id].join("','"), miss = a.v ? D.missing(s.s, it, a, X.ref) : [], fk = D.fileKind(s.s, it), solo = !D.isJudge(s.s, it);
        var fld = function (k, label, req, type, ph) {
            var bad = miss.indexOf(k) !== -1 && warn(id, k), at = ' onblur="SVY.touch(\'' + g + '\',\'' + k + '\')" id="svy-f-' + k + '-' + id + '"' + (X.ro ? ' disabled' : '') + (bad ? ' aria-invalid="true"' : '') + ' oninput="SVY.txt(\'' + g + '\',\'' + k + '\',this)"';
            return '<div class="svy-f' + (bad ? ' is-miss' : '') + '" id="svy-fb-' + k + '-' + id + '"><label class="form-label" for="svy-f-' + k + '-' + id + '">' + label + (req ? ' <span class="roc-req">*</span>' : '') + '</label>' +
                (type === 'ta' ? '<textarea class="form-textarea" rows="2"' + at + '>' + esc(a[k] || '') + '</textarea>' : '<input class="form-input" type="' + (type || 'text') + '" value="' + esc(a[k] || '') + '"' + (type === 'date' ? ' min="' + D.addDays(V.today(), 1) + '"' : '') + at + '>') + '</div>';
        };
        var h = '';
        if (a.v === 'Y') h = fld('note', '비고', false) + (X.kind === 'owner' && !X.ro && D.SELF.indexOf(id) !== -1 && a.note !== D.SELF_NOTE ? btn('＋ ' + D.SELF_NOTE, "SVY.selfNote('" + g + "')", 'btn-sm btn-outline') : '');
        if (a.v === 'N') h = fld('reason', '미이행 사유', true, 'ta') + fld('plan', '조치계획 — 내용', true, 'ta') + '<div class="svy-two">' + fld('owner', '담당', true) + fld('due', '기한', true, 'date') + '</div>';
        if (a.v === 'NA') h = fld('reason', '해당없음 사유', true, 'ta') + (!X.ro && prevReason(s, it) ? btn('앞 문항과 같은 사유', "SVY.same('" + g + "')", 'btn-sm btn-outline') : '');
        if (a.v === 'M') h = fld('reason', '개선사항', false, 'ta');
        if (a.v === 'B') h = fld('reason', '개선사항', true, 'ta');
        if (fk) {
            (SVY.pk = SVY.pk || {})[id.replace(/\W/g, '_')] = function (files) { addFiles(s.p.code, s.u.uid, id, files); };
            h += '<div class="svy-f">' + (solo ? '' : '<div class="form-label">증빙 ' + attachName(it) + ' (선택)</div>') + (X.ro ? ((a.files || []).length ? '' : '<p class="svy-sub">올린 파일이 없습니다</p>') : V.uploadDrop(ic(fk === 'image' ? 'photo' : 'file') + '<b>' + (fk === 'image' ? '사진' : '파일') + ' 올리기</b> <span class="svy-sub">눌러서 고르거나 끌어 놓습니다</span>', null, { profile: fk, hint: true, multiple: true, pick: 'SVY.pk.' + id.replace(/\W/g, '_') })) +
                '<div class="svy-files">' + (a.files || []).map(function (f, i) { var u = fk === 'image' || /\.(jpe?g|png|gif)$/i.test(f.name) ? D.fileUrl(f.fid) : ''; return '<div class="svy-file">' + (u ? '<img src="' + esc(u) + '" alt="' + esc(f.name) + '">' : '') + fileBtn(f) + (X.ro ? '' : '<button type="button" class="edu-attach-del" aria-label="' + esc(f.name) + ' 빼기" onclick="SVY.delFile(\'' + g + '\',' + i + ')">×</button>') + '</div>'; }).join('') + '</div></div>';
        }
        return h;
    }
    function fileBtn(f) { return '<button type="button" class="edu-file-link" onclick="DYSV.openFile(\'' + q(f.fid) + '\',\'' + q(f.name) + '\')">' + ic('clip') + esc(f.name) + '</button>'; }
    function spot(code, uid, item) {
        var p = X.parts.filter(function (x) { return x.code === code; })[0], s = p && p.sections.filter(function (x) { return x.items.some(function (i) { return i.id === item; }); })[0];
        return p && s && { p: p, s: s, u: X.unit(p, uid) || { uid: uid, answers: {} }, it: s.items.filter(function (i) { return i.id === item; })[0] };
    }
    /* 바로 위 해당없음 사유 — 같은 작성 단위 안에서 앞 문항·앞 구역까지 거슬러 찾는다 */
    function prevReason(s, it) {
        var last = '', done = false;
        s.p.sections.forEach(function (x) { x.items.forEach(function (i) { if (done) return; if (i.id === it.id) { done = true; return; } var a = (s.u.answers || {})[i.id]; if (a && a.v === 'NA' && a.reason) last = a.reason; }); });
        return last;
    }
    function ans(code, uid, item, v) {
        var patch = { v: v }, h0 = spot(code, uid, item), a0 = Object.assign({}, (h0.u.answers || {})[item]);
        if (v === 'N' && a0.v !== 'N') patch.owner = me().name || '';
        /* 잘못 눌렀다 돌아와도 적던 것을 잃지 않는다 — 답마다 적던 칸을 이 화면에 두었다가 되살린다(저장본에는 지금 답의 것만 남는다) */
        var key = [X.kind, X.f.id, X.dept || '', uid, item].join('|') + '|', old = {}; ['reason', 'plan', 'owner', 'due', 'note'].forEach(function (k) { if (a0[k]) old[k] = a0[k]; });
        if (a0.v && a0.v !== v) S.stash[key + a0.v] = old;
        var r = X.set(h0.p, uid, item, { v: v }); if (!said(r)) { render(); return; }
        var back1 = a0.v !== v && S.stash[key + v];
        if (back1 && Object.keys(back1).length) X.set(h0.p, uid, item, back1); else if (patch.owner) X.set(h0.p, uid, item, { owner: patch.owner });
        sync(code, uid, item, true);
    }
    function txt(code, uid, item, k, el) {
        var h = spot(code, uid, item), p = {}; p[k] = el.value;
        if (!said(X.set(h.p, uid, item, p))) return;
        sync(code, uid, item, false);
    }
    function selfNote(code, uid, item) { var h = spot(code, uid, item); if (said(X.set(h.p, uid, item, { note: D.SELF_NOTE }))) sync(code, uid, item, true); }
    function same(code, uid, item) { var h = spot(code, uid, item); if (said(X.set(h.p, uid, item, { reason: prevReason(h, h.it) }))) { sync(code, uid, item, true); var f = $('svy-f-reason-' + item); if (f) f.focus(); } }
    function addFiles(code, uid, item, files) {
        var h = spot(code, uid, item), a = (h.u.answers || {})[item] || {}, mx = D.fileKind(h.s, h.it) === 'image' ? 5 : 10, all = (a.files || []).concat(files.map(D.keep));
        if (all.length > mx) { toast((mx === 5 ? '사진은 ' : '파일은 ') + mx + '개까지 붙일 수 있습니다.'); all = all.slice(0, mx); }
        if (said(X.set(h.p, uid, item, { files: all }))) sync(code, uid, item, true);
    }
    function delFile(code, uid, item, i) { var h = spot(code, uid, item), l = ((h.u.answers || {})[item].files || []).slice(); l.splice(i, 1); if (said(X.set(h.p, uid, item, { files: l }))) sync(code, uid, item, true); }
    /* 바뀐 문항 한 개와 진행 표시만 다시 그린다 */
    function sync(code, uid, item, redraw) {
        var h = spot(code, uid, item), a = (h.u.answers || {})[item] || {}, miss = a.v ? D.missing(h.s, h.it, a, X.ref) : [];
        if (redraw && $('svy-x-' + item)) $('svy-x-' + item).innerHTML = extras(h, h.it, a);
        ['reason', 'plan', 'owner', 'due'].forEach(function (k) { var b = $('svy-fb-' + k + '-' + item), bad = miss.indexOf(k) !== -1 && warn(item, k); if (b) { b.classList.toggle('is-miss', bad); $('svy-f-' + k + '-' + item).setAttribute('aria-invalid', String(bad)); } });
        var dn = $('svy-ok-' + item); if (dn) dn.hidden = !!D.missing(h.s, h.it, a, X.ref).length || !(D.isReq(h.s, h.it) || D.hasVal(h.s, h.it, a));
        var o = $('svy-order'); if (o) o.innerHTML = sideHtml(cur());
        var pr = $('svy-prog'); if (pr) pr.innerHTML = progHtml();
        var ft = $('svy-foot-s'); if (ft) ft.innerHTML = footText();
        sideShow();
    }
    /* 빨간 표시는 그 칸을 지나간 뒤, 또는 미답을 찾아온 문항에만 — 고르자마자 나무라지 않는다 */
    function tkey(item, k) { return [X.f.id, X.dept || '', Q.unit || '', item, k || ''].join('|'); }
    function warn(item, k) { return !!(S.touched[tkey(item, k)] || S.touched[tkey(item)] || S.hl === item); }
    function touch(code, uid, item, k) { S.touched[tkey(item, k)] = 1; if (spot(code, uid, item)) sync(code, uid, item, false); }
    function footText() {
        var c = X.kind === 'owner' ? D.ownerCounts(X.f) : D.counts(X.f, X.dept, true), r = X.kind === 'owner' ? D.ownerOf(X.f) : D.resp(X.f.id, X.dept) || {};
        return '답한 문항 <b>' + c.answered + (c.total == null ? '' : ' / ' + c.total) + '</b>' + (r.editedAt ? ' · 저장됨 ' + esc(r.editedAt.slice(0, 10) === V.today() ? r.editedAt.slice(11) : r.editedAt.slice(5)) : '');
    }
    function progHtml() {
        var c = X.kind === 'owner' ? D.ownerCounts(X.f) : D.counts(X.f, X.dept, true), r = X.kind === 'owner' ? D.ownerOf(X.f) : D.resp(X.f.id, X.dept) || {};
        var pc = c.total ? Math.round(c.answered / c.total * 100) : 0;
        return '<span>답한 문항 <b>' + c.answered + ' / ' + (c.total == null ? '—' : c.total) + '</b></span><span class="progress" role="progressbar" aria-label="답한 문항" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pc + '"><span class="progress-bar" style="width:' + pc + '%"></span></span>' +
            (c.total == null ? '<span class="svy-sub">작성 대상을 정하면 전체 수가 나옵니다</span>' : '') + (r.editedAt ? '<span class="svy-sub">임시 저장됨 ' + esc(r.editedAt.slice(0, 10) === V.today() ? r.editedAt.slice(11) : r.editedAt.slice(5)) + ' · ' + esc(r.editedBy || '') + '</span>' : '');
    }

    /* ── 작성 대상 ── */
    var SITE = [['name', '현업업무(사업장) 이름', 1], ['duty', '업무내용'], ['sup', '관리감독자']], SITEN = [['w1', '공무직'], ['w2', '기간제'], ['w3', '자활'], ['w4', '기타']], SITEA = [['a1', '산업재해 발생'], ['a2', '경위보고'], ['a3', '조사표 제출'], ['a4', '수시 위험성평가']];
    var CON = [['kind', '구분'], ['co', '수급업체명'], ['name', '사업명', 1], ['term', '사업기간'], ['place', '사업장위치']];
    var FACI = [['name', '시설명', 1], ['place', '위치'], ['use', '용도'], ['detail', '세부현황'], ['trust', '위탁 여부'], ['note', '비고']];
    var MATI = [['name', '원료·제조물명', 1], ['kind', '생산·제조·판매·유통 구분'], ['law', '적용 관계법령'], ['annex', '영 별표 5 해당'], ['note', '비고']];
    var UF = { site: SITE, contract: CON, facility: FACI, material: MATI };
    function unitForm(p, u) {
        var i = u ? u.info : {}, id = u ? u.uid : 'new', site = p.unit === 'site', inp = function (x, num) { return '<div><label class="form-label" for="svy-u-' + x[0] + '">' + x[1] + (x[2] ? ' <span class="roc-req">*</span>' : '') + '</label><input class="form-input" id="svy-u-' + x[0] + '" ' + (num ? 'type="number" min="0" step="1" inputmode="numeric"' : '') + ' value="' + esc(i[x[0]] == null ? (num ? 0 : '') : i[x[0]]) + '"></div>'; };
        return '<div class="svy-edit"><div class="svy-two">' + UF[p.unit].map(function (x) { return inp(x); }).join('') + '</div>' + (site ? '<div class="form-label svy-gap">종사자수(명)</div><div class="svy-four">' + SITEN.map(function (x) { return inp(x, 1); }).join('') + '</div><div class="form-label svy-gap">산업재해(건)</div><div class="svy-four">' + SITEA.map(function (x) { return inp(x, 1); }).join('') + '</div>' : '') +
            '<div class="svy-row svy-gap">' + btn('취소', "SVY.unitEdit(null)", 'btn-secondary') + btn(u ? '저장' : '추가', "SVY.unitSave('" + p.code + "','" + id + "')", 'btn-primary') + '</div></div>';
    }
    function targetPane(p) {
        var f = X.f, b = D.box(X.data(), p.code), site = p.unit === 'site', us = b.units || [], U = D.unitOf(p), rows = D.sourceRows(f, X.dept, p) || [], ro = X.ro;
        var refs = us.map(function (u) { return u.ref; }), pre = us.filter(function (u) { return u.auto; }).length;
        var h = '<div class="svy-sec-top"><span data-h>' + esc(partName(p)) + ' › 작성 대상</span></div><p>' + U.ask + ' <span class="svy-sub">' + D.partCount(p) + '문항</span></p>';
        if (pre && !ro) h += '<p class="check-notice">' + (p.unit === 'contract' ? '도급관리의 이번 반기 계약 ' + pre + '건을 불러왔습니다 — 빠진 계약만 더합니다.' : '지난 회차에 낸 ' + U.label + ' ' + pre + '건을 불러왔습니다 — ' + (site ? '인원과 산업재해 건수를 적고, ' : '') + '바뀐 것만 더하거나 지웁니다.') + '</p>';
        if (b.none) h += '<div class="svy-edit"><b>' + noneLabel(p) + '</b><label class="form-label" for="svy-none-' + p.code + '">사유 <span class="roc-req">*</span></label><textarea class="form-textarea" id="svy-none-' + p.code + '" rows="2"' + (ro ? ' disabled' : '') + ' oninput="SVY.noneText(\'' + p.code + '\',this)">' + esc(b.none.reason) + '</textarea>' +
            (rows.length ? '<p class="svy-warn">' + U.src + '이 ' + rows.length + '건 있습니다 — 그래도 없음으로 내면 재난안전과 검토 화면에 함께 표시됩니다.</p>' : '') + (ro ? '' : btn('작성 대상 정하기', "SVY.none('" + p.code + "',false)", 'btn-sm btn-outline')) + '</div>';
        else {
            if (rows.length) h += '<fieldset class="svy-fs svy-cons"><legend class="form-label">' + U.src + ' ' + rows.length + '건</legend>' + rows.map(function (r) { var on = refs.indexOf(r.id) !== -1; return '<label><input type="checkbox" id="svy-con-' + esc(r.id) + '"' + (on ? ' checked' : '') + (ro ? ' disabled' : '') + ' onchange="SVY.con(\'' + p.code + '\',\'' + q(r.id) + '\',this.checked)"><span><b>' + esc(r.name) + '</b><small>' + esc(r.sub) + '</small></span></label>'; }).join('') + '</fieldset>';
            else if (U.src) h += '<p class="svy-sub">' + U.src + '이 없습니다 — 있으면 직접 더합니다.</p>';
            if (p.unit === 'facility') h += '<p class="svy-sub">시설물 대장에 있다고 모두 공중이용시설은 아닙니다 — 법 제2조제4호와 영 별표 2·3에 해당하는 시설만 고릅니다.</p>';
            h += us.map(function (u, n) {
                var t = tallyX(p, u), i = u.info || {};
                return '<div class="svy-unit"><div class="svy-unit-h"><div><b>' + esc(i.name) + '</b> <span class="svy-sub">' + esc((site ? [i.duty, i.sup ? '관리감독자 ' + i.sup : '', '종사자 ' + SITEN.reduce(function (s, x) { return s + (+i[x[0]] || 0); }, 0) + '명'] : p.unit === 'contract' ? [i.kind, i.co, i.term, i.place || '사업장위치 미입력'] : UF[p.unit].slice(1).map(function (x) { return i[x[0]]; })).filter(Boolean).join(' · ')) + ' · 답한 문항 ' + t.answered + ' / ' + t.total + '</span></div><span class="svy-acts">' +
                    link(Object.assign(base(), { part: p.code, unit: u.uid }), ro ? '보기' : '작성하기', 'btn btn-sm btn-outline') + (ro ? '' : btn('고치기', "SVY.unitEdit('" + p.code + '|' + u.uid + "')", 'btn-sm btn-outline') + btn('지우기', "SVY.unitDel('" + p.code + "','" + u.uid + "')", 'btn-sm btn-outline')) + '</span></div>' +
                    (!ro && us.length > 1 ? '<div class="svy-copy"><label for="svy-cp-' + u.uid + '">' + '다른 ' + U.label + '의 답 복사' + '</label><select class="form-select" id="svy-cp-' + u.uid + '">' + us.filter(function (x) { return x !== u; }).map(function (x) { return '<option value="' + x.uid + '">' + esc((x.info || {}).name) + '</option>'; }).join('') + '</select>' + btn('복사', "SVY.copyAsk('" + p.code + "','" + u.uid + "')", 'btn-sm btn-outline') + '</div>' : '') +
                    (S.unitEdit === p.code + '|' + u.uid ? unitForm(p, u) : '') + '</div>';
            }).join('');
            if (!ro) h += S.unitEdit === p.code + '|new' ? unitForm(p, null) : '<div class="svy-row svy-gap">' + btn(site ? '＋ 사업장 추가' : '＋ ' + U.label + ' 직접 추가', "SVY.unitEdit('" + p.code + "|new')", us.length ? 'btn-outline' : 'btn-primary') + (us.some(function (u) { return !u.auto || D.answeredUnit(u); }) ? '' : btn(noneLabel(p), "SVY.none('" + p.code + "',true)", 'btn-outline')) + '</div>';
            else if (!us.length) h += '<div class="v2-empty">작성 대상을 아직 정하지 않았습니다</div>';
        }
        return h;
    }
    function noneLabel(p) { return D.unitOf(p).none; }
    function unitEdit(k) { S.unitEdit = k; render(); if (k && $('svy-u-name')) $(k.indexOf('new') > 0 && $('svy-u-kind') ? 'svy-u-kind' : 'svy-u-name').focus(); }
    function unitSave(code, uid) {
        var p = X.parts.filter(function (x) { return x.code === code; })[0], i = {};
        UF[p.unit].forEach(function (x) { i[x[0]] = $('svy-u-' + x[0]).value.trim(); });
        if (p.unit === 'site') SITEN.concat(SITEA).forEach(function (x) { i[x[0]] = Math.max(0, Math.floor(+$('svy-u-' + x[0]).value || 0)); });
        if (!said(uid === 'new' ? D.addUnit(X.f.id, X.dept, code, { src: 'manual', info: i }) : D.setUnit(X.f.id, X.dept, code, uid, i))) return;
        S.unitEdit = null; render();
    }
    function con(code, ref, on) {
        var b = D.box(X.data(), code), u = (b.units || []).filter(function (x) { return x.ref === ref; })[0];
        if (on) { var p0 = X.parts.filter(function (x) { return x.code === code; })[0], r = (D.sourceRows(X.f, X.dept, p0) || []).filter(function (x) { return x.id === ref; })[0]; if (r) said(D.addUnit(X.f.id, X.dept, code, { src: p0.unit, ref: ref, info: r.info })); render(); }
        else if (u) unitDel(code, u.uid);
    }
    function unitDel(code, uid) {
        var u = (D.box(X.data(), code).units || []).filter(function (x) { return x.uid === uid; })[0]; if (!u) return;
        var n = Object.keys(u.answers).filter(function (k) { return u.answers[k].v; }).length;
        if (!n) { unitDelGo(code, uid); return; }
        render();   /* 체크를 푼 채로 남지 않게 */
        V.openModal('작성 대상 지우기', '<p><b>' + esc(u.info.name) + '</b>' + josa(u.info.name, '을', '를') + ' 지웁니다. 답한 문항 ' + n + '개가 함께 지워집니다.</p>', btn('취소', 'DYV2.closeModal()', 'btn-secondary') + btn('지우기', "SVY.unitDelGo('" + code + "','" + uid + "')", 'btn-primary'));
    }
    function unitDelGo(code, uid) { V.closeModal(); said(D.delUnit(X.f.id, X.dept, code, uid)); render(); }
    function none(code, on) { if (said(D.setNone(X.f.id, X.dept, code, on ? '' : null))) { render(); if (on && $('svy-none-' + code)) $('svy-none-' + code).focus(); } }
    function noneText(code, el) { if (said(D.setNone(X.f.id, X.dept, code, el.value))) { var pr = $('svy-prog'); if (pr) pr.innerHTML = progHtml(); } }
    function copyAsk(code, uid) {
        var from = $('svy-cp-' + uid).value, u = D.box(X.data(), code).units.filter(function (x) { return x.uid === uid; })[0], n = Object.keys(u.answers).filter(function (k) { return u.answers[k].v; }).length;
        if (!n) { copyGo(code, from, uid); return; }
        V.openModal('답 복사', '<p>이미 답한 문항 ' + n + '개가 복사한 답으로 바뀝니다.</p>', btn('취소', 'DYV2.closeModal()', 'btn-secondary') + btn('복사', "SVY.copyGo('" + code + "','" + from + "','" + uid + "')", 'btn-primary'));
    }
    function copyGo(code, from, uid) { V.closeModal(); if (said(D.copyUnit(X.f.id, X.dept, code, from, uid), '답을 복사했습니다 — 첨부 파일은 복사하지 않습니다')) render(); }

    /* ── 확인 · 제출 ── */
    function sumRow(label, t) { return [esc(label), t.Y + t.G, t.M || '', t.N + t.B, t.NA, t.V || '', t.un ? '<b class="pdf-bad">' + t.un + '</b>' : 0]; }
    function issueHref(x) { return Object.assign(base(), x.kind === 'carry' ? { part: 'carry' } : { part: x.code, unit: x.kind === 'item' ? x.uid : 'target', sec: x.sid, hl: x.itemId }); }
    function badList(l) { return l.length ? '<h4 class="svy-h4">미이행 · 미흡 문항 ' + l.length + '개</h4>' + '<ul class="svy-bad">' + l.map(function (r) { return '<li><b>' + esc((r.unit ? r.unit + ' · ' : '') + r.item.text) + '</b> ' + chip(D.ANS[r.a.v]) + '<br>' + esc(r.a.reason || '') + (r.a.v === 'N' ? '<br><span class="svy-sub">조치계획: ' + esc(r.a.plan || '') + ' · 담당 ' + esc(r.a.owner || '') + ' · 기한 ' + esc(r.a.due || '') + '</span>' : '') + '</li>'; }).join('') + '</ul>' : ''; }
    function submitPane() {
        var f = X.f, rows = [], iss = D.submitIssues(f, X.dept), un = iss.filter(function (x) { return x.kind === 'item'; }), tg = iss.filter(function (x, i) { return x.kind !== 'item' && (x.kind !== 'carry' || iss[i - 1] === undefined || iss[i - 1].kind !== 'carry'); });
        X.parts.forEach(function (p) {
            var b = D.box(X.data(), p.code), us = unitsX(p);
            if (b.none) rows.push([esc(partName(p)), { span: '작성 대상 없음 — ' + esc(b.none.reason || '(사유를 적어 주세요)') }]);
            else if (p.unit !== 'dept' && !us.length) rows.push([esc(partName(p)), { span: '작성 대상을 정해 주세요' }]);
            else us.forEach(function (u) { rows.push(sumRow(partName(p) + (D.unitName(p, u) ? ' · ' + D.unitName(p, u) : ''), tallyX(p, u))); });
        });
        var hr = ['서식 · 작성 대상', '이행(양호)', '보통', '미이행(미흡)', '해당없음', '그 밖의 답', '답하지 않음'];
        return '<div class="svy-sec-top"><span data-h>확인 · 제출</span></div><div class="svy-scroll"><table class="table-figma table-compact"><thead><tr>' + hr.map(function (x) { return '<th>' + x + '</th>'; }).join('') + '</tr></thead><tbody>' + rows.map(function (r) { return '<tr><td>' + r[0] + '</td>' + (r[1] && r[1].span ? '<td colspan="6">' + r[1].span + '</td>' : r.slice(1).map(function (c) { return '<td>' + c + '</td>'; }).join('')) + '</tr>'; }).join('') + '</tbody></table></div>' +
            tg.map(function (x) { return '<p class="svy-warn">' + esc(x.kind === 'carry' ? '지난 회차 조치 결과' : partName(X.parts.filter(function (p) { return p.code === x.code; })[0])) + ' — ' + esc(x.why) + ' ' + link(issueHref(x), '가기', 'btn btn-sm btn-outline') + '</p>'; }).join('') +
            (un.length ? '<p class="svy-warn">답하지 않은 문항이 ' + un.length + '개 있습니다. 답을 골랐어도 필수 칸이 비면 답하지 않은 것으로 셉니다. ' + link(issueHref(un[0]), '답하지 않은 문항으로 가기', 'btn btn-sm btn-outline') + '</p>' : '') +
            ownMore(f) + badList(D.pick(f, X.dept, ['N', 'B'], true)) +
            (X.ro ? '' : '<div class="svy-gap"><label class="form-label" for="svy-check">점검일 <span class="roc-req">*</span></label><input type="date" class="form-input svy-date" id="svy-check" max="' + V.today() + '" value="' + esc((D.resp(f.id, X.dept) || {}).checkDate || V.today()) + '"><p class="file-hint">부서장 확인이 필요하면 점검표를 인쇄해 서명받아 보관합니다.</p>' + btn('제출', 'SVY.submitAsk()', 'btn-primary') + '</div>');
    }
    /* 지정되지 않은 점검표 — 우리 부서에도 해당하면 스스로 더한다(더할 수만 있다) */
    function ownMore(f) {
        var a = D.assigned(f, X.dept), l = D.liveParts(f, 'dept').filter(function (p) { return a.indexOf(p.code) === -1; }), pg = D.progressOf(f, X.dept);
        if (X.ro || !l.length || (pg !== '미제출' && pg !== '반려')) return '';
        return '<div class="svy-more-p"><b>재난안전과가 지정하지 않은 점검표</b>' + l.map(function (p) { return '<div><span>' + esc(partName(p)) + ' <small class="svy-sub">' + unitMul(p) + '</small></span>' + btn('우리 부서도 해당합니다', "SVY.ownAdd('" + q(p.code) + "')", 'btn-sm btn-outline') + '</div>'; }).join('') + '</div>';
    }
    function ownAdd(code) {
        var p = D.liveParts(X.f, 'dept').filter(function (x) { return x.code === code; })[0]; if (!p) return;
        V.openModal('점검표 더하기', '<p><b>' + esc(partName(p)) + '</b>' + josa(partName(p), '을', '를') + ' 우리 부서 점검표로 더합니다. 재난안전과에 알림이 가고, 빼는 것은 재난안전과가 합니다.</p>', btn('취소', 'DYV2.closeModal()', 'btn-secondary') + btn('더하기', "SVY.ownAddGo('" + q(code) + "')", 'btn-primary'));
    }
    function ownAddGo(code) { V.closeModal(); if (said(D.addOwnPart(X.f.id, X.dept, code), '점검표를 더했습니다')) go({ form: X.f.id, dept: X.dept, part: code, unit: 'target' }); }
    var SUB = null;
    function submitAsk() {
        var iss = D.submitIssues(X.f, X.dept), d = $('svy-check').value;
        if (iss.length) { toast(iss.some(function (x) { return x.kind !== 'item'; }) ? iss.filter(function (x) { return x.kind !== 'item'; })[0].why : '답하지 않은 문항이 ' + iss.length + '개 있습니다.'); return; }
        if (!d || d > V.today()) { toast('점검일은 오늘까지의 날짜로 정하세요.'); return; }
        SUB = { form: X.f.id, dept: X.dept, date: d };
        V.openModal('점검표 제출', '<p>제출하면 재난안전과가 검토합니다. 검토 전에는 고치거나 취소할 수 있습니다.</p>' + (D.stateOf(X.f) === '기한 경과' ? '<p class="svy-warn">기한이 지나 «지연 제출»로 남습니다.</p>' : ''), btn('취소', 'DYV2.closeModal()', 'btn-secondary') + btn('제출', 'SVY.submitGo()', 'btn-primary'));
    }
    function submitGo() { if (!SUB) return; var r = D.submit(SUB.form, SUB.dept, SUB.date); V.closeModal(); if (!said(r, '점검표를 제출했습니다 — 재난안전과가 검토합니다')) return; try { sessionStorage.removeItem('dy-svy-pos|' + SUB.form + '|' + SUB.dept); } catch (e) {} go({ form: SUB.form, dept: SUB.dept }); }

    function lateNote(f, d) { return D.isLateDept(f, d) && !D.lockFor(f, d) ? '<div class="check-notice"><b>추가 제출</b> — 군수 보고에 «미제출»로 실린 점검표입니다. 지금 작성해 제출하면 재난안전과가 확인해 추가로 보고합니다.</div>' : ''; }
    /* 조치 이행 요청 — 새로 적을 것은 없다. 점검표에 적은 조치계획을 기한까지 이행한다 */
    function actNote(f, d) {
        var a = D.actOf(f, d); if (!a) return '';
        return '<div class="svy-warn"><b>조치 이행 요청</b> ' + md(a.at) + ' ' + chip(a.status) + (a.prodNo ? ' ' + esc(a.prodNo) : '') + ' — 아래 조치계획을 기한까지 이행해 주세요.<ul class="svy-actl">' + D.pick(f, d, ['N', 'B']).map(function (x) { return '<li>' + esc((x.unit ? x.unit + ' · ' : '') + x.item.text) + (x.a.plan ? ' — ' + esc(x.a.plan) : '') + (x.a.due ? ' <b>' + esc(x.a.due) + '</b>' : '') + '</li>'; }).join('') + '</ul></div>';
    }
    function deptView(f, d) {
        if (!D.isTarget(f, d)) return back() + '<div class="v2-empty">이 점검표의 대상 부서가 아닙니다</div>';
        var w = D.writable(f, d), p = D.progressOf(f, d), r = D.resp(f.id, d), mine = C.canSubmit(d);
        var topBack = isSafety() && !(mine && w.ok) || me().tier === 'head' ? back('응답', { form: f.id, tab: 'answers' }) : back();
        var hd = topBack + '<div class="svy-top"><h2>' + esc(f.title) + ' — ' + esc(D.deptName(d)) + (r && r.sample ? ' ' + V.sampleChip('예시 응답입니다.') : '') + '</h2>' + chip(p) + (D.lockFor(f, d) ? ' ' + chip('마감 보고됨') : '') + (p === '미제출' && D.counts(f, d, true).started ? ' ' + chip('작성 중') : '') + '</div>';
        hd += lateNote(f, d) + actNote(f, d);
        /* 미제출 응답을 조회만 하는 사람 — 같은 작성 화면을 읽기 전용으로 */
        if (w.ok) D.prepare(f.id, d);
        if (w.ok || (p === '미제출' && Q.paper !== '1')) {
            X = ctxDept(f, d);
            var editing = p === '확인 대기';
            return hd + (p === '반려' ? '<div class="svy-warn"><b>반려</b> ' + md(r.confirm.at) + ' ' + esc(r.confirm.by) + ' — ' + esc(r.confirm.reason) + '</div>' : '') +
                (editing ? '<div class="check-notice">제출한 내용을 고치고 있습니다 — 다시 [제출]해야 반영됩니다. ' + btn('고치기 그만두기', 'SVY.dropEdit()', 'btn-sm btn-outline') + '</div>' : '') +
                (w.ok ? '' : (D.lockFor(f, d) ? '<div class="check-notice">' + esc(D.lockMsg(f)) + '</div>' : R().readOnlyNote('점검표 작성·제출', d) || '<div class="dy-readonly" role="note"><b>조회 전용</b> — ' + esc(w.why) + '</div>')) +
                '<div class="svy-progbar"><span>기한 ' + dueText(f) + '</span><span class="svy-prog" id="svy-prog" aria-live="off">' + progHtml() + '</span>' + btn('점검표 보기', 'SVY.paperOpen()', 'btn-sm btn-outline svy-push') + '</div>' +
                (w.ok && f.dist.note ? V.notice('svy-note-' + f.id, '재난안전과 안내', esc(f.dist.note), { foldedByDefault: true }) : '') + writeBody();
        }
        X = ctxDept(f, d); X.ro = true;
        var rev = C.canReviewer();
        return hd + (p === '반려' ? '<div class="svy-warn"><b>반려</b> ' + md(r.confirm.at) + ' ' + esc(r.confirm.by) + ' — ' + esc(r.confirm.reason) + '</div>' : '') + (D.lockFor(f, d) ? '<div class="check-notice">' + esc(D.lockMsg(f)) + '</div>' : '') +
            pagerHtml(f, d) + reviewTop(f, d, r) +
            '<div class="svy-row svy-bar">' + btn('PDF 저장 / 인쇄', 'SVY.print()', 'btn-sm btn-outline') +
                (mine && p === '확인 대기' && !D.lockFor(f, d) ? btn('제출 고치기', 'SVY.beginEdit()', 'btn-sm btn-outline') + btn('제출 취소', 'SVY.unsubmitAsk()', 'btn-sm btn-outline') : '') +
                (mine && p === '확인 완료' && !D.lockFor(f, d) ? '<span class="file-hint">고치려면 재난안전과에 확인 취소를 요청하세요.</span>' : '') + '</div>' +
            '<div id="svy-sheet">' + paper(f, d, { fold: true }) + '</div>' + logHtml(r) + (rev ? reviewFoot(f, d, p) : '');
    }
    function logHtml(r) { return r && r.log.length ? '<details class="svy-past"><summary>처리 기록 ' + r.log.length + '건</summary><ul class="svy-log">' + r.log.map(function (x) { return '<li>' + esc(x.at) + ' · ' + esc(x.by) + ' · <b>' + esc(x.what) + '</b>' + (x.note ? ' — ' + esc(x.note) : '') + '</li>'; }).join('') + '</ul></details>' : ''; }
    function beginEdit() { if (said(D.beginEdit(Q.form, Q.dept))) go({ form: Q.form, dept: Q.dept }); }
    function dropEdit() { if (said(D.dropEdit(Q.form, Q.dept), '고치던 내용을 버렸습니다 — 제출한 내용은 그대로입니다')) go({ form: Q.form, dept: Q.dept }); }
    function unsubmitAsk() { V.openModal('제출 취소', '<p>미제출로 돌아갑니다. 답한 내용은 그대로 남습니다.</p>', btn('닫기', 'DYV2.closeModal()', 'btn-secondary') + btn('제출 취소', 'SVY.unsubmitGo()', 'btn-primary')); }
    function unsubmitGo() { V.closeModal(); if (said(D.unsubmit(Q.form, Q.dept), '제출을 취소했습니다 — 답은 남아 있습니다')) go({ form: Q.form, dept: Q.dept }); }

    /* ── 검토 ── */
    /* 개별 응답 — 이전·다음 제출 부서 */
    function pagerHtml(f, d) {
        if (!isSafety() && me().tier !== 'head') return '';
        var l = f.dist.targets.filter(function (x) { return D.progressOf(f, x) !== '미제출' && R().inScope(x); }), i = l.indexOf(d), p = l[i - 1], n = l[i + 1];
        var b = function (x, t) { return x ? link({ form: f.id, dept: x }, t, 'btn btn-sm btn-outline') : '<span class="btn btn-sm btn-outline" aria-disabled="true">' + t + '</span>'; };
        return '<nav class="svy-pager pdf-noprint" aria-label="제출한 부서 넘기기">' + b(p, '‹ ' + (p ? esc(D.deptName(p)) : '이전')) + '<span class="svy-sub">제출한 부서 ' + (i + 1) + ' / ' + l.length + '</span>' + b(n, (n ? esc(D.deptName(n)) : '다음') + ' ›') + '</nav>';
    }
    function glance(f, d) {
        var m = D.answerMap(f, d), g = m.some(function (x) { return x.rows.some(function (r) { return r.M || r.B; }); });
        return panel('한눈에 보기', '칸 하나가 문항 하나 · 구역을 누르면 점검표의 그 자리로 갑니다', '<div class="svy-legend"><span><i class="c-Y">○</i>이행·양호</span>' + (g ? '<span><i class="c-M">△</i>보통</span>' : '') + '<span><i class="c-N">×</i>미이행·미흡</span><span><i class="c-NA">–</i>해당없음</span></div>' + m.map(function (b) {
            var h = '<h4 class="svy-stat-h">' + esc(partName(b.part) + (b.unit ? ' · ' + b.unit : '')) + '</h4>';
            if (b.none != null) return h + '<p class="svy-sub">작성 대상 없음 — ' + esc(b.none) + '</p>';
            return h + b.rows.map(function (r) {
                var lab = r.sec.title + ' — ' + distText(r);
                return '<button type="button" class="svy-wf" onclick="SVY.jump(\'' + [b.part.code, r.sec.sid, b.uid].join("','") + '\')" aria-label="' + esc(lab) + '"><span class="svy-wf-t">' + esc(r.sec.title) + '</span><span class="svy-wf-c" aria-hidden="true">' + r.cells.map(function (c) { return '<i class="c-' + c.v + '"' + tipAttr(c.item.text + ' — ' + (D.ANS[c.v] || c.t || '미답')) + '>' + MARK[c.v] + '</i>'; }).join('') + '</span><span class="svy-wf-n">' + (bad(r) ? '<b class="is-bad">' + (D.scaleKind(r.sec) === 'G' ? '미흡 ' : '미이행 ') + bad(r) + '</b>' : '') + '</span></button>';
            }).join('');
        }).join(''));
    }
    /* 점검표 지면의 그 구역으로 — 접힌 서식을 펼치고 옮긴다 */
    function jump(code, sid, uid) {
        var el = [].filter.call(doc.querySelectorAll('#svy-sheet [data-at]'), function (x) { return x.getAttribute('data-at') === code + '.' + sid && (!uid || x.getAttribute('data-u') === uid); })[0];
        if (!el) return;
        var det = el.closest('details'); if (det) det.open = true;
        el.setAttribute('tabindex', '-1'); el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'start' });
        [].forEach.call(doc.querySelectorAll('.svy-at'), function (x) { x.classList.remove('svy-at'); }); el.classList.add('svy-at');
    }
    function answerSum(f, d, r) {
        var c = D.counts(f, d), ns = D.nones(f, d), res = D.resultOf(f, d), o = Object.assign({}, c, { n: c.answered - c.V });
        return panel('요약', esc(r.submittedBy) + ' ' + esc(r.submittedAt) + ' 제출' + (r.round > 1 ? ' (' + r.round + '차)' : '') + ' · 점검일 ' + esc(r.checkDate) + (D.isLate(f, d) ? ' ' + chip('지연 제출') : ''),
            '<div class="svy-figs"><p class="svy-fig"><b class="' + (c.N + c.B ? 'is-bad' : '') + '">' + (c.N + c.B) + '</b><span>미이행·미흡</span></p><p class="svy-fig"><b>' + (c.Y + c.G) + '</b><span>이행·양호</span></p><p class="svy-fig"><b>' + c.NA + '</b><span>해당없음</span></p>' + (c.M ? '<p class="svy-fig"><b>' + c.M + '</b><span>보통</span></p>' : '') + (c.V ? '<p class="svy-fig"><b>' + c.V + '</b><span>그 밖의 답</span></p>' : '') + '' + D.unitKinds(f).map(function (u) { return '<p class="svy-fig"><b>' + c[u.cnt] + '</b><span>' + u.label + '</span></p>'; }).join('') + '</div>' +
            strip(o, D.deptName(d)).replace('svy-strip', 'svy-strip is-tall') + legend(!!c.M) +
            (r.draft && C.canReviewer() ? '<p class="svy-warn">부서가 제출 내용을 고치는 중입니다. 아래는 제출된 내용이고, 지금 승인하면 고치던 내용은 버려집니다.</p>' : '') +
            (isSafety() || me().tier === 'head' ? ns.map(function (x) { return x.contracts ? '<p class="svy-warn"><b>' + esc(partName(x.part)) + '</b> 작성 대상 없음 — ' + esc(x.reason) + '<br>' + x.unit.src.replace('우리 부서', '이 부서') + '이 ' + x.contracts + '건 있습니다</p>' : ''; }).join('') : ''), res ? chip(res) : '');
    }
    function mustSee(f, d) {
        var b = D.pick(f, d, ['N', 'B']), na = D.pick(f, d, ['NA']);
        var one = function (x, k) { return '<li class="' + (k ? 'is-bad' : '') + '"><p><b>' + esc(x.item.text) + '</b></p><p class="svy-sub">' + esc([partName(x.part), x.unit, x.sec.title].filter(Boolean).join(' › ')) + '</p><p>' + chip(D.ANS[x.a.v]) + ' ' + esc(x.a.reason || '') + '</p>' + (x.a.v === 'N' ? '<dl class="svy-plan"><dt>조치계획</dt><dd>' + esc(x.a.plan || '') + '</dd><dt>담당</dt><dd>' + esc(x.a.owner || '') + '</dd><dt>기한</dt><dd>' + esc(x.a.due || '') + '</dd></dl>' : '') + '</li>'; };
        /* 같은 사유의 해당없음은 한 덩어리로 — 줄줄이 같은 말을 읽지 않게 */
        var g = []; na.forEach(function (x) { var k = (x.unit || '') + '|' + x.a.reason, h = g.filter(function (y) { return y.k === k; })[0]; if (h) h.l.push(x); else g.push({ k: k, u: x.unit, r: x.a.reason, l: [x] }); });
        return panel('꼭 볼 것', '', (b.length ? '<h4 class="svy-h4">미이행 · 미흡 ' + b.length + '개</h4><ul class="svy-must">' + b.map(function (x) { return one(x, 1); }).join('') + '</ul>' : '<p class="svy-sub">미이행·미흡 문항이 없습니다.</p>') +
            (na.length ? '<h4 class="svy-h4">해당없음 ' + na.length + '개 — 사유 ' + g.length + '가지</h4>' + g.map(function (x) { return '<details class="svy-nag"><summary><b>' + esc(x.r || '사유 없음') + '</b> <span class="svy-sub">' + esc(x.u || '') + ' · ' + x.l.length + '문항</span></summary><ul class="svy-bad">' + x.l.map(function (y) { return '<li>' + esc(y.item.text) + '</li>'; }).join('') + '</ul></details>'; }).join('') : ''));
    }
    function reviewTop(f, d, r) { var cr = carryRows(f, d); return answerSum(f, d, r) + (cr.length ? panel('지난 회차 미이행 조치 결과', esc(cr[0].x.from), carryTbl(cr)) : '') + (isSafety() || me().tier === 'head' ? mustSee(f, d) : '') + glance(f, d); }
    function reviewFoot(f, d, p) {
        var g = D.reviewGate(f, d);
        if (p !== '확인 대기' && p !== '확인 완료') return '';
        if (!g.ok) return '<div class="svy-sticky pdf-noprint">' + esc(g.why) + '</div>';
        return '<div class="svy-sticky pdf-noprint">' + (S.ret ? '<div class="svy-f"><label class="form-label" for="svy-ret">' + (S.ret === 'return' ? '반려 사유' : '확인 취소 사유') + ' <span class="roc-req">*</span></label><textarea class="form-textarea" id="svy-ret" rows="2"></textarea></div><div class="svy-row">' + btn('취소', 'SVY.ret(null)', 'btn-secondary') + btn(S.ret === 'return' ? '반려하기' : '확인 취소하기', 'SVY.retGo()', 'btn-primary') + '</div>'
            : '<div class="svy-row">' + (p === '확인 대기' ? btn('반려', "SVY.ret('return')", 'btn-outline') + btn('승인', 'SVY.approve()', 'btn-primary') : btn('확인 취소', "SVY.ret('undo')", 'btn-outline')) + '</div>') + '</div>';
    }
    function ret(k) { S.ret = k; render(); if (k && $('svy-ret')) $('svy-ret').focus(); }
    function retGo() { var v = $('svy-ret').value, u = S.ret === 'undo'; if (said(u ? D.unconfirm(Q.form, Q.dept, v) : D.giveBack(Q.form, Q.dept, v), u ? '확인을 취소했습니다' : '반려했습니다 — 부서에 알림을 보냈습니다')) { S.ret = null; render(); } }
    function approve() { if (said(D.approve(Q.form, Q.dept), '승인했습니다')) render(); }

    /* ── 총괄 점검표 ── */
    function ownerView(f) {
        X = ctxOwner(f); var g = D.ownerWritable(f), o = D.ownerOf(f);
        return back('응답', { form: f.id, tab: 'answers' }) + '<div class="svy-top"><h2>' + esc(f.title) + ' — 재난안전과 총괄 점검표' + sample(f) + '</h2>' + (o.doneAt ? chip('작성 완료') : '') + '</div>' +
            (g.ok ? '' : '<div class="check-notice">' + esc(g.why) + '</div>') + '<div class="svy-progbar"><span class="svy-prog" id="svy-prog">' + progHtml() + '</span>' + (D.ownerGate(f).ok && o.doneAt ? btn('다시 열기', 'SVY.ownerReopen()', 'btn-sm btn-outline svy-push') : '') + '</div>' + writeBody();
    }
    function ownerSubmit() {
        var c = D.ownerCounts(X.f);
        return '<div class="svy-sec-top"><span>확인 · 작성 완료</span></div>' + tbl(['서식', '이행', '보통', '미이행', '해당없음', '그 밖의 답', '답하지 않음'], [sumRow('총괄 점검표', c)]) +
            (c.un ? '<p class="svy-warn">답하지 않은 문항이 ' + c.un + '개 있습니다.</p>' : '') + (X.ro ? '' : '<div class="svy-gap">' + btn('작성 완료', 'SVY.ownerDone()', 'btn-primary', c.un ? 'disabled' : '') + '</div>');
    }
    function ownerDone() { if (said(D.ownerDone(Q.form), '총괄 점검표 작성을 마쳤습니다')) go({ form: Q.form, tab: 'answers' }); }
    function ownerReopen() { if (said(D.ownerReopen(Q.form))) render(); }
    function previewView(f) {
        X = ctxPreview(f);
        return back('문항', { form: f.id, tab: 'items' }) + '<div class="svy-top"><h2>' + esc(f.title) + '</h2></div><div class="check-notice">미리보기 — 답은 저장되지 않습니다 ' + link({ form: f.id, tab: 'items' }, '문항으로 돌아가기', 'btn btn-sm btn-outline') + '</div>' + (X.parts.length ? writeBody() : '<div class="v2-empty">넣은 부서 문항이 없습니다</div>');
    }

    /* ================= 점검표 지면 ================= */
    function ansText(a) {
        if (!a || !a.v) return '';
        return [a.v === 'M' || a.v === 'B' ? (a.reason ? '개선사항: ' + a.reason : '') : a.reason, a.v === 'N' ? '조치계획: ' + (a.plan || '') + ' (담당 ' + (a.owner || '') + ' · 기한 ' + (a.due || '') + ')' : '', a.note].concat((a.files || []).map(function (f) { return '첨부: ' + f.name; })).filter(Boolean).map(esc).join('<br>');
    }
    function qTable(s, answers) {
        var sc = D.scaleOf(s), lab = (s.items[0] || {}).remarkLabel || (sc[0] === 'G' ? '개선사항' : '미이행·해당없음 사유 및 조치계획(내용·담당·기한)');
        return '<div class="pdf-tablewrap"><table class="table-figma table-doc svy-ptable"><thead><tr><th>점검 항목</th><th>근거</th><th>법정 주기</th>' + sc.map(function (v) { return '<th class="c">' + D.ANS[v] + '</th>'; }).join('') + '<th>' + esc(lab) + '</th></tr></thead><tbody>' + s.items.map(function (it) {
            var a = (answers || {})[it.id] || {}, same = D.scaleOf(s, it)[0] === sc[0], info = D.typeInfo(D.typeOf(s, it));
            var mid = same ? sc.map(function (v) { return '<td class="c">' + (a.v === v ? '○' : '') + '</td>'; }).join('') + '<td>' + ansText(a) + '</td>'
                /* 표의 답 칸과 다른 유형 — 네 칸을 이어 값을 적는다. 빈 점검표에는 무엇을 적는지 보인다 */
                : '<td colspan="4">' + (info.judge ? (a.v ? D.ANS[a.v] + (ansText(a) ? ' — ' + ansText(a) : '') : D.scaleOf(s, it).map(function (v) { return '[ ] ' + D.ANS[v]; }).join('  ')) : D.hasVal(s, it, a) ? esc(D.valText(s, it, a)) : info.opt ? (it.options || []).map(function (o) { return '[ ] ' + esc(o.label); }).join('  ') : '(' + info.label + (it.unit ? ' · ' + esc(it.unit) : '') + ')') + '</td>';
            return '<tr><td>' + esc(it.text) + (it.detail.length ? '<div class="svy-sub">' + it.detail.map(esc).join('<br>') + '</div>' : '') + '</td><td>' + it.basis.map(esc).join('<br>') + '</td><td>' + esc(it.cycle) + '</td>' + mid + '</tr>';
        }).join('') + '</tbody></table></div>';
    }
    function dots(iso) { return String(iso || '').slice(0, 10).replace(/-0?/g, '. ') + (iso ? '.' : ''); }
    function sheet(f, p, u, d, r, blank) {
        var H2 = f.period.slice(-1) === '2', term = dots(D.periodStart(f.period)) + ' ~ ' + dots(D.periodEnd(f.period)) + ' ( [' + (H2 ? ' ' : '√') + '] 상반기 / [' + (H2 ? '√' : ' ') + '] 하반기 )';
        var who = blank ? '' : r && r.submittedAt ? r.submittedBy : '', i = (u && u.info) || {}, lead = d && R().leadOf ? R().leadOf(d) : null;
        var over = [['부 서 명', blank ? '' : D.deptName(d)], ['점검기간', term], ['점 검 자', who], ['점검내용', '']];
        var intro = (p.intro || []).map(function (x) { for (var k = 0; k < 3; k++) if (x.indexOf(over[k][0]) === 0) return over[k][0] + ' : ' + over[k][1]; return x; }).filter(function (x) { return x !== '점검부서 및 현업업무'; });
        if (p.axis === 'citizen') intro = intro.filter(function (x) { return x.indexOf('(부서명') !== 0 && x.indexOf('Ⅰ') !== 0; });
        if (!intro.some(function (x) { return x.indexOf('부 서 명') === 0; })) intro = ['□ 점검개요'].concat(over.slice(0, 3).map(function (x) { return x[0] + ' : ' + x[1]; })).concat(intro.filter(function (x) { return x.indexOf('점검기간') !== 0; }));
        var info = p.unit === 'site' ? tbl(['부 서', '관리감독자', '현업업무(사업장)', '업무내용(사업장)', '종사자수 계', '공무직', '기간제', '자활', '기타', '산업재해 발생', '경위보고', '조사표 제출', '수시 위험성평가'], [[blank ? '' : esc(D.deptName(d)), esc(i.sup || ''), esc(i.name || ''), esc(i.duty || ''), blank ? '' : SITEN.reduce(function (n, x) { return n + (+i[x[0]] || 0); }, 0)].concat(SITEN.map(function (x) { return blank ? '' : +i[x[0]] || 0; }), SITEA.map(function (x) { return blank ? '' : (+i[x[0]] || 0) + '건'; }))])
            : p.unit === 'contract' ? tbl(['구 분', '수급업체명', '사업명', '사업기간', '사업장위치'], [[i.kind, i.co, i.name, i.term, i.place].map(function (x) { return esc(x || ''); })]) : p.unit === 'facility' || p.unit === 'material' ? '<p class="pdf-subsec">점검대상</p>' + tbl(UF[p.unit].map(function (x) { return esc(x[1]); }), [UF[p.unit].map(function (x) { return esc(i[x[0]] || ''); })]) : '';
        var lastParent = null, body = p.sections.map(function (s) {
            var h = s.parent && s.parent !== lastParent && s.parent !== p.title ? '<h4 class="pdf-sec">' + esc(s.parent) + '</h4>' : ''; lastParent = s.parent;
            return h + '<p class="pdf-subsec" data-at="' + esc(p.code + '.' + s.sid) + '" data-u="' + esc(u ? u.uid : '') + '">' + esc(s.title) + '</p>' + guide(s) + qTable(s, u && u.answers);
        }).join('');
        var okd = r && r.confirm && r.confirm.state === 'OK', ap = f.closed && f.closed.status === '결재완료' ? f.closed.apprDate : '';
        var rows = [[blank ? '' : D.deptName(d), who, who ? dots(r.submittedAt) : ''], [blank ? '' : D.deptName(d), lead ? lead.name : '', ''], ['재난안전과', okd ? r.confirm.by : '', okd ? dots(r.confirm.at) : ''], ['', '', dots(ap)]];
        return '<div class="pdf-paper pdf-doc svy-paper"><div class="pdf-title">' + esc((p.label ? '[' + p.label + '] ' : '') + p.title) + '</div><div class="svy-intro">' + intro.map(function (x) { return '<div>' + esc(x) + '</div>'; }).join('') + '</div>' + info + body +
            '<h4 class="pdf-sec">점검확인 및 보고</h4>' + tbl(['구분', '소속', '성명', '서명', '일자'], (p.sign || []).map(function (x, n) { var w = rows[n] || ['', '', '']; return [esc(x), esc(w[0]), esc(w[1]), '', esc(w[2])]; })) +
            '<div class="pdf-doc-foot">' + (p.footer || []).map(function (x) { return '<p>' + esc(x) + '</p>'; }).join('') + '</div></div>';
    }
    function paper(f, d, o) {
        o = o || {}; var r = D.resp(f.id, d), parts = D.shown(f, d, o.draft), cr = carryRows(f, d, o.draft);
        return (cr.length ? '<details class="svy-sheetd"' + (o.fold ? '' : ' open') + '><summary>지난 회차 미이행 조치 결과 ' + cr.length + '건</summary><div class="pdf-paper pdf-doc svy-paper"><div class="pdf-title">지난 회차 미이행 조치 결과</div><p>부 서 명 : ' + esc(D.deptName(d)) + '</p>' + carryTbl(cr) + '</div></details>' : '') + D.partsFor(f, d, o.draft).map(function (p) {
            var b = D.box(parts, p.code);
            if (b.none) return '<details class="svy-sheetd"' + (o.fold ? '' : ' open') + '><summary>' + esc(partName(p)) + ' — 작성 대상 없음</summary><div class="pdf-paper pdf-doc svy-paper"><div class="pdf-title">' + esc((p.label ? '[' + p.label + '] ' : '') + p.title) + '</div><p>부 서 명 : ' + esc(D.deptName(d)) + '</p><p>작성 대상 없음 — ' + esc(b.none.reason) + '</p></div></details>';
            return D.unitsOf(p, parts).map(function (u) { var n = D.unitName(p, u); return '<details class="svy-sheetd"' + (o.fold ? '' : ' open') + '><summary>' + esc(partName(p) + (n ? ' · ' + n : '')) + '</summary>' + sheet(f, p, u, d, r) + '</details>'; }).join('');
        }).join('');
    }
    function blankPaper(f) { return D.liveParts(f, 'dept').map(function (p) { return sheet(f, p, null, '', null, true); }).join(''); }
    function paperOpen() { V.openModal('점검표 — ' + esc(D.deptName(X.dept)), '<div id="svy-sheet-m">' + (paper(X.f, X.dept, { draft: true }) || '') + '</div>', btn('닫기', 'DYV2.closeModal()', 'btn-primary'), { variant: 'wide', headHtml: btn('PDF 저장 / 인쇄', "SVY.print('svy-sheet-m')", 'btn-sm btn-outline') }); }
    /* 인쇄 — 지면만 body 바로 아래로 복사해 그것만 찍는다. 접힌 서식도 모두 펼친다 */
    function print(id) {
        var src = $(id || 'svy-sheet'); if (src) printHtml(src.innerHTML);
    }
    function printHtml(html) {
        var box = doc.createElement('div'); box.id = 'svy-print'; box.innerHTML = html;
        box.querySelectorAll('details').forEach(function (d) { d.open = true; });
        doc.body.appendChild(box); doc.body.classList.add('svy-printing');
        try { global.print(); } finally { doc.body.classList.remove('svy-printing'); box.remove(); }
    }

    /* 예시 데이터 되돌리기 — 도움말 시트가 부른다 */
    function resetDemo() {
        if (!D.isOwner()) { toast('예시 데이터 되돌리기는 재난안전과 담당자가 합니다.'); return; }
        V.openModal('예시 데이터 되돌리기', '<p>온라인 이행점검을 처음 예시로 되돌립니다. 이 화면에서 만든 점검표·배포·응답·검토·독촉·마감 보고와 그 알림이 사라집니다. 이행점검(파일 제출)은 그대로입니다.</p>', btn('취소', 'DYV2.closeModal()', 'btn-secondary') + btn('되돌리기', 'SVY.doReset()', 'btn-primary'));
    }
    function doReset() {
        if (!D.isOwner()) return;
        D.reset(); S.stash = {}; S.touched = {};
        try { Object.keys(sessionStorage).forEach(function (k) { if (k.indexOf('dy-svy-pos|') === 0) sessionStorage.removeItem(k); }); } catch (e) {}
        V.closeModal(); location.href = 'sbm-survey.html';
    }

    var SVY = global.SVY = {
        init: init, nav: nav, openForm: openForm, tab: tab, createOpen: createOpen, createSync: createSync, createGo: createGo,
        part: part, undo: undo, toSec: toSec, touch: touch, menu: menu, menuKey: menuKey, menuFind: menuFind, menuPick: menuPick, titleKey: titleKey, optText: optText, optAdd: optAdd, optDel: optDel, optKey: optKey, val: val, pickv: pickv, nextUn: nextUn, itemOpen: itemOpen, itemText: itemText, setItem: setItem, addItem: addItem, delItem: delItem, moveItem: moveItem,
        secOpen: secOpen, secText: secText, setSec: setSec, addSec: addSec, delSec: delSec, moveSec: moveSec, partTitle: partTitle, partText: partText, setPart: setPart, addPart: addPart, delPart: delPart,
        distCap: distCap, distEdit: distEdit, distSave: distSave, draftStart: draftStart, draft: draft, dropDraft: dropDraft,
        st: st, by: by, stat: stat, missOnly: missOnly, allMiss: allMiss, jump: jump, excel: excel, remindAsk: remindAsk, remindGo: remindGo, closeOpen: closeOpen, closeDraft: closeDraft, ask: ask, ownerGo: ownerGo, carry: carry, carryText: carryText, carryBlur: carryBlur, goneOpen: goneOpen, goneGo: goneGo, planExcel: planExcel, bundleOpen: bundleOpen, bunSync: bunSync, bunAll: bunAll, bunGo: bunGo, asRow: asRow, asCell: asCell, asCol: asCol, asSkip: asSkip, ownAdd: ownAdd, ownAddGo: ownAddGo, selfNote: selfNote,
        ans: ans, txt: txt, same: same, delFile: delFile, unitEdit: unitEdit, unitSave: unitSave, unitDel: unitDel, unitDelGo: unitDelGo, con: con, none: none, noneText: noneText, copyAsk: copyAsk, copyGo: copyGo,
        submitAsk: submitAsk, submitGo: submitGo, beginEdit: beginEdit, dropEdit: dropEdit, unsubmitAsk: unsubmitAsk, unsubmitGo: unsubmitGo,
        ret: ret, retGo: retGo, approve: approve, ownerDone: ownerDone, ownerReopen: ownerReopen, paperOpen: paperOpen, print: print, resetDemo: resetDemo, doReset: doReset
    };
})(window);
