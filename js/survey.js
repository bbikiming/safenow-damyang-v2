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
    var SHORT = { IND0: '총괄 점검표', IND1: '일반업무', IND2: '시설물·현업근로자', IND3: '도급·용역·위탁' };
    function shortTitle(p) { var t = global.DYSVT.parts.filter(function (x) { return x.code === p.code; })[0]; return t && t.title === p.title && SHORT[p.code] ? SHORT[p.code] : p.title; }
    function unitLabel(p) { return p.audience === 'owner' ? '재난안전과 1부' : p.unit === 'site' ? '현업업무(사업장)별 1부' : p.unit === 'contract' ? '발주 건별 1부' : '부서 1부'; }
    function josa(w, a, b) { return V.josa(w, a, b); }

    /* ================= 주소 ================= */
    var S = { open: null, secOpen: null, partTitle: false, dist: null, ret: null, stat: {}, missOnly: false, unitEdit: null, noneOpen: {}, print: '' };
    var Q = {};
    function readQ() { var p = new URLSearchParams(location.search); Q = {}; p.forEach(function (v, k) { Q[k] = v; }); }
    function url(o) { var s = Object.keys(o).filter(function (k) { return o[k] != null && o[k] !== ''; }).map(function (k) { return k + '=' + encodeURIComponent(o[k]); }).join('&'); return 'sbm-survey.html' + (s ? '?' + s : ''); }
    function go(o, keep) {
        history.pushState(null, '', url(o)); readQ();
        S.open = S.secOpen = S.ret = S.unitEdit = null; S.partTitle = false;
        render();
        if (!keep) { try { global.scrollTo(0, 0); } catch (e) {} }
    }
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
        tipHide(); land();
    }
    /* 주소가 가리키는 문항·구역을 화면에 보인다 — 한 번만 옮긴다 */
    var landed = '';
    function land() {
        var k = location.search; if (landed === k) return; landed = k;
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
        if (Q.owner) return isSafety() || me().tier === 'head' ? (f.dist ? ownerView(f) : bounce('배포되지 않은 점검표입니다.')) : bounce('총괄 점검표는 재난안전과가 작성합니다.');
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
        if (isSafety()) h += fs.filter(function (f) { return D.isTarget(f, own()) && !D.lockOf(f); }).map(function (f) {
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
        if (p === '확인 완료' || D.lockOf(f)) l = p === '미제출' ? '응답 보기' : '점검표 보기';
        else if (p === '확인 대기') l = w ? '이어서 고치기' : '제출 내용 보기';
        else if (!w) l = '응답 보기';
        else l = p === '반려' ? '다시 제출' : c.started ? '이어서 작성' : '작성하기';
        return link({ form: f.id, dept: d }, l, 'btn ' + (w ? 'btn-primary' : 'btn-outline'));
    }
    function myCards(fs) {
        var d = me().deptId, cur = fs.filter(function (f) { return !D.lockOf(f); }), past = fs.filter(function (f) { return D.lockOf(f); });
        var card = function (f) {
            var p = D.progressOf(f, d), r = D.resp(f.id, d), c = D.counts(f, d, true);
            return '<section class="card svy-card"><div class="svy-card-h"><h2>' + esc(f.title) + sample(f) + '</h2>' + chip(p) + (p === '미제출' && c.started ? ' ' + chip('작성 중') : '') + '</div>' +
                '<p class="svy-sub">기한 ' + dueText(f) + (D.stateOf(f) === '기한 경과' ? ' ' + chip('기한 경과') : '') + ' · 재난안전과 ' + md(f.dist.at) + ' 배포 · ' + esc(progText(f, d)) + '</p>' +
                '<p class="svy-sub">' + D.liveParts(f, 'dept').map(function (x) { return esc(shortTitle(x)) + (x.unit === 'site' ? '(사업장별) ' : x.unit === 'contract' ? '(계약별) ' : ' ') + D.partCount(x) + '문항'; }).join(' · ') + '</p>' +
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
            '<div class="form-label">축</div><p class="svy-static">중대산업재해</p>' +
            '<fieldset class="svy-fs"><legend class="form-label">시작 방법</legend>' +
                '<label><input type="radio" name="svy-c-start" value="template" checked onchange="SVY.createSync()"> 전달 양식에서 시작 <span class="svy-sub">서식 4개 · 107문항</span></label>' +
                '<label><input type="radio" name="svy-c-start" value="copy"' + (fs.length ? '' : ' disabled') + ' onchange="SVY.createSync()"> 지난 점검표 복사</label>' +
                '<select class="form-select" id="svy-c-from" aria-label="복사할 점검표" hidden>' + fs.map(function (f) { return opt(f.id, f.title); }).join('') + '</select>' +
                '<label><input type="radio" name="svy-c-start" value="blank" onchange="SVY.createSync()"> 빈 점검표</label></fieldset>' +
            '<label class="form-label" for="svy-c-title">제목</label><input class="form-input" id="svy-c-title" value="' + esc(D.defaultTitle(cur, 'industrial')) + '">' +
            '<div id="svy-c-dup" aria-live="polite"></div></div>',
            btn('취소', 'DYV2.closeModal()', 'btn-secondary') + btn('만들기', 'SVY.createGo()', 'btn-primary', 'id="svy-c-go"'));
        createSync();
    }
    function createVal() { var r = doc.querySelector('input[name="svy-c-start"]:checked'); return { period: $('svy-c-per').value, start: r ? r.value : '', from: $('svy-c-from').value, title: $('svy-c-title').value }; }
    function createSync(title) {
        var v = createVal(), f = D.form('SV-' + v.period + '-IND');
        $('svy-c-from').hidden = v.start !== 'copy';
        if (title) $('svy-c-title').value = D.defaultTitle(v.period, 'industrial');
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
    function cntText(f, n) { n = n || D.itemCounts(f); return '부서 문항 ' + n.dept + '개 · 사업장별 ' + n.site + '개 · 계약별 ' + n.contract + '개 · 총괄 ' + n.owner + '개' + (n.off ? ' · 뺀 문항 ' + n.off + '개' : '') + (f.savedAt && !f.dist ? ' · 저장됨 ' + esc(f.savedAt.slice(11)) : ''); }
    function tab(t) { go({ form: Q.form, tab: t }); }
    function F() { return D.form(Q.form); }
    function syncCnt() { var el = $('svy-cnt'); if (el) el.innerHTML = cntText(F()); }

    /* ── 문항 탭 ── */
    function itemsTab(f) {
        var edit = D.canEdit(f), g = D.editGate(f), ps = D.partsOf(f);
        var p = ps.filter(function (x) { return x.code === Q.part; })[0] || ps[0];
        var pre = !edit ? '<div class="check-notice">' + esc(f.dist ? '배포한 점검표입니다 — 문항은 볼 수만 있습니다.' : g.why) + '</div>' : '';
        return pre + '<div class="svy-split"><nav class="svy-side" aria-label="서식"><b class="svy-side-h">서식</b>' + ps.map(function (x) {
            return '<button type="button" id="svy-p-' + x.code + '" class="svy-side-i' + (x === p ? ' is-on' : '') + (x.on ? '' : ' is-off') + '"' + (x === p ? ' aria-current="true"' : '') + ' onclick="SVY.part(\'' + x.code + '\')"><span>' + esc(partName(x)) + (x.on ? '' : ' (뺌)') + '</span><em>' +
                x.sections.reduce(function (n, s) { return n + (x.on && s.on ? s.items.filter(function (i) { return i.on; }).length : 0); }, 0) + '</em></button>';
        }).join('') + (edit ? btn('＋ 서식 추가', 'SVY.addPart()', 'btn-outline btn-sm') : '') + '</nav><div class="svy-main">' +
            (p ? partPane(f, p, edit) : '<div class="v2-empty">서식이 없습니다' + (edit ? ' — [＋ 서식 추가]로 시작합니다' : '') + '</div>') + '</div></div>';
    }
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
        return '<section class="svy-sec' + (s.on && p.on ? '' : ' is-off') + '" id="svy-s-' + s.sid + '"><div class="svy-sec-h"><h4>' + esc(s.title) + (s.on ? '' : ' (뺌)') + '</h4><span class="svy-sub">' + scaleText(s) + '</span>' +
            (edit ? '<span class="svy-acts">' + btn('구역 고치기', "SVY.secOpen('" + s.sid + "')", 'btn-sm btn-outline', 'aria-expanded="' + (S.secOpen === s.sid) + '" id="svy-so-' + s.sid + '"') +
                btn('▲', "SVY.moveSec('" + s.sid + "',-1)", 'btn-sm btn-outline', 'id="svy-su-' + s.sid + '" aria-label="' + esc(s.title) + ' 위로"' + (i === 0 ? ' disabled' : '')) + btn('▼', "SVY.moveSec('" + s.sid + "',1)", 'btn-sm btn-outline', 'id="svy-sd-' + s.sid + '" aria-label="' + esc(s.title) + ' 아래로"' + (i === p.sections.length - 1 ? ' disabled' : '')) + '</span>' : '') + '</div>' +
            (edit && S.secOpen === s.sid ? secEdit(s) : '') + guide(s) +
            '<div class="svy-items">' + s.items.map(function (it, n) { return itemRow(s, it, n, edit); }).join('') + (s.items.length ? '' : '<p class="v2-empty">문항이 없습니다</p>') + '</div>' +
            (edit ? '<div class="svy-add">' + btn('＋ 문항 추가', "SVY.addItem('" + s.sid + "')", 'btn-sm btn-outline') + '</div>' : '') + '</section>';
    }
    function guide(s) {
        var a = (s.evidence || []).map(function (x) { return '(증빙자료) ' + x; }).concat(s.notes || []);
        return a.length ? '<p class="svy-guide">' + a.map(esc).join('<br>') + '</p>' : '';
    }
    function secEdit(s) {
        var id = s.sid, ta = function (k, l) { return '<label class="form-label" for="svy-se-' + k + '">' + l + '</label><textarea class="form-textarea" id="svy-se-' + k + '" rows="2" oninput="SVY.secText(\'' + id + '\',\'' + k + '\',this)">' + esc((s[k] || []).join('\n')) + '</textarea>'; };
        return '<div class="svy-edit"><label class="form-label" for="svy-se-title">제목</label><input class="form-input" id="svy-se-title" value="' + esc(s.title) + '" oninput="SVY.secText(\'' + id + '\',\'title\',this)"><p class="svy-err" id="svy-se-err" role="alert"></p>' +
            ta('evidence', '증빙자료 안내 (한 줄에 하나)') + ta('notes', '※ 주석 (한 줄에 하나)') +
            '<label class="form-label" for="svy-se-scale">응답 방식</label><select class="form-select" id="svy-se-scale" onchange="SVY.setSec(\'' + id + '\',{scale:this.value})"><option value="Y"' + (D.scaleKind(s) === 'Y' ? ' selected' : '') + '>이행 / 미이행 / 해당없음</option><option value="G"' + (D.scaleKind(s) === 'G' ? ' selected' : '') + '>양호 / 보통 / 미흡</option></select>' +
            '<label class="svy-ck"><input type="checkbox" id="svy-se-on"' + (s.on ? ' checked' : '') + ' onchange="SVY.setSec(\'' + id + '\',{on:this.checked})"> 이번 점검표에 넣기</label>' +
            '<div class="svy-row">' + (s.custom && s.items.every(function (x) { return x.custom; }) ? btn('구역 삭제', "SVY.delSec('" + id + "')", 'btn-sm btn-outline') : '') + btn('닫기', "SVY.secOpen('" + id + "')", 'btn-sm btn-outline') + '</div></div>';
    }
    function itemRow(s, it, n, edit) {
        var open = edit && S.open === it.id, id = it.id;
        return '<div class="svy-it' + (it.on ? '' : ' is-off') + (open ? ' is-open' : '') + '" id="svy-i-' + id + '">' +
            (edit ? '<button type="button" class="svy-it-h" id="svy-ib-' + id + '" aria-expanded="' + open + '" onclick="SVY.itemOpen(\'' + id + '\')">' : '<div class="svy-it-h">') +
                '<span class="svy-no">' + (n + 1) + '</span><span class="svy-it-t">' + esc(it.text) + (it.on ? '' : ' <i>(뺌)</i>') + (it.attach ? ' <i>증빙 받기</i>' : '') + '<small>' + esc([it.cycle].concat(it.basis).filter(Boolean).join(' · ')) + '</small>' + (!edit && it.detail.length ? '<small>' + it.detail.map(esc).join('<br>') + '</small>' : '') + '</span>' +
            (edit ? '</button>' : '</div>') + (open ? itemEdit(s, it, n) : '') + '</div>';
    }
    function itemEdit(s, it, n) {
        var id = it.id, on = function (k) { return ' oninput="SVY.itemText(\'' + id + '\',\'' + k + '\',this)"'; };
        return '<div class="svy-edit"><label class="form-label" for="svy-e-text">문장 <span class="roc-req">*</span></label><textarea class="form-textarea" id="svy-e-text" rows="2"' + on('text') + '>' + esc(it.text) + '</textarea><p class="svy-err" id="svy-e-err" role="alert"></p>' +
            '<label class="form-label" for="svy-e-detail">세부 설명</label><textarea class="form-textarea" id="svy-e-detail" rows="3"' + on('detail') + '>' + esc(it.detail.join('\n')) + '</textarea>' +
            '<div class="svy-two"><div><label class="form-label" for="svy-e-basis">근거 (한 줄에 하나)</label><textarea class="form-textarea" id="svy-e-basis" rows="2"' + on('basis') + '>' + esc(it.basis.join('\n')) + '</textarea></div>' +
            '<div><label class="form-label" for="svy-e-cycle">법정 주기</label><input class="form-input" id="svy-e-cycle" value="' + esc(it.cycle) + '"' + on('cycle') + '></div></div>' +
            '<label class="svy-ck"><input type="checkbox" id="svy-e-attach"' + (it.attach ? ' checked' : '') + ' onchange="SVY.setItem(\'' + id + '\',{attach:this.checked})"> 증빙 사진·파일 받기(선택)</label>' +
            '<label class="svy-ck"><input type="checkbox" id="svy-e-on"' + (it.on ? ' checked' : '') + ' onchange="SVY.setItem(\'' + id + '\',{on:this.checked})"> 이번 점검표에 넣기</label>' +
            '<div class="svy-row">' + btn('복제', "SVY.addItem('" + s.sid + "','" + id + "')", 'btn-sm btn-outline') + (it.custom ? btn('삭제', "SVY.delItem('" + id + "')", 'btn-sm btn-outline') : '') +
            '<span class="svy-push svy-row">' + btn('▲', "SVY.moveItem('" + id + "',-1)", 'btn-sm btn-outline', 'id="svy-e-up" aria-label="위로"' + (n === 0 ? ' disabled' : '')) + btn('▼', "SVY.moveItem('" + id + "',1)", 'btn-sm btn-outline', 'id="svy-e-dn" aria-label="아래로"' + (n === s.items.length - 1 ? ' disabled' : '')) + '</span></div></div>';
    }
    function part(c) { go({ form: Q.form, tab: 'items', part: c }); }
    function err(id, r) { var e = $(id); if (e) e.textContent = r.ok ? '' : r.why; }
    function itemText(id, k, el) {
        var p = {}; p[k] = el.value; var r = D.setItem(Q.form, id, p);
        if (k === 'text') { err('svy-e-err', r); el.setAttribute('aria-invalid', String(!r.ok)); } else if (!r.ok) toast(r.why);
        if (r.ok) { syncItemHead(id); syncCnt(); }
    }
    /* 고친 줄의 머리만 바꾼다 — 입력 칸은 건드리지 않는다 */
    function syncItemHead(id) {
        var h = D.findItem(F(), id), box = $('svy-i-' + id); if (!h || !box) return;
        var t = doc.createElement('div'); t.innerHTML = itemRow(h.s, h.it, h.i, true);
        box.querySelector('.svy-it-h').innerHTML = t.querySelector('.svy-it-h').innerHTML;
        box.classList.toggle('is-off', !h.it.on);
    }
    function redrawItem(id) {
        var h = D.findItem(F(), id), box = $('svy-i-' + id); if (!h || !box) return;
        box.outerHTML = itemRow(h.s, h.it, h.i, D.canEdit(F()));
    }
    function itemOpen(id) {
        D.flush(); var prev = S.open; S.open = prev === id ? null : id;
        if (prev && prev !== id) redrawItem(prev);
        redrawItem(id); var b = $('svy-ib-' + id); if (b) b.focus({ preventScroll: true });
    }
    function setItem(id, p) { if (said(D.setItem(Q.form, id, p))) { syncItemHead(id); syncCnt(); syncSide(); } }
    function syncSide() { var f = F(), t = doc.createElement('div'), n = mount.querySelector('.svy-side'); if (!n) return; t.innerHTML = itemsTab(f); n.innerHTML = t.querySelector('.svy-side').innerHTML; }
    function addItem(sid, from) { var r = D.addItem(Q.form, sid, from); if (!said(r)) return; S.open = r.id; render(); var t = $('svy-e-text'); if (t) { t.focus(); t.select(); } }
    function delItem(id) { if (said(D.delItem(Q.form, id), '문항을 지웠습니다')) { S.open = null; render(); } }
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
    function delSec(sid) { if (said(D.delSection(Q.form, sid), '구역을 지웠습니다')) { S.secOpen = null; render(); } }
    function moveSec(sid, d) { if (said(D.moveSection(Q.form, sid, d))) { render(); stayFocus('svy-su-' + sid, 'svy-sd-' + sid, d); } }
    function partTitle() { S.partTitle = !S.partTitle; D.flush(); render(); if (S.partTitle && $('svy-pt')) $('svy-pt').focus(); }
    function partText(code, el) { var r = D.setPart(Q.form, code, { title: el.value }); err('svy-pt-err', r); if (r.ok) { var h = mount.querySelector('.svy-part-h h3'); if (h) h.textContent = el.value; syncSide(); syncCnt(); } }
    function setPart(code, p) { if (said(D.setPart(Q.form, code, p))) render(); }
    function addPart() { var r = D.addPart(Q.form); if (!said(r)) return; history.replaceState(null, '', url({ form: Q.form, tab: 'items', part: r.code })); readQ(); S.partTitle = true; render(); var t = $('svy-pt'); if (t) { t.focus(); t.select(); } }
    function delPart(code) { if (said(D.delPart(Q.form, code), '서식을 지웠습니다')) go({ form: Q.form, tab: 'items' }); }

    /* ── 배포 탭 ── */
    function distState(f) {
        if (!S.dist || S.dist.id !== f.id) {
            var b = f.dist || f.pending || { due: D.defaultDue(f), note: D.DEFAULT_NOTE, targets: C.depts().map(function (d) { return d.id; }) };
            S.dist = { id: f.id, due: b.due, note: b.note, sel: {}, edit: false };
            b.targets.forEach(function (d) { S.dist.sel[d] = true; });
        }
        return S.dist;
    }
    function distForm(f, T, after) {
        return '<div class="svy-form"><label class="form-label" for="svy-d-due">제출 기한 <span class="roc-req">*</span></label><input type="date" class="form-input svy-date" id="svy-d-due" value="' + esc(T.due) + '" min="' + (after ? esc(f.dist.due) : D.addDays(V.today(), 1)) + '" onchange="SVY.distCap()">' +
            (after ? '<p class="file-hint">기한은 늘릴 수만 있습니다.</p>' : '') +
            '<label class="form-label" for="svy-d-note">안내</label><textarea class="form-textarea" id="svy-d-note" rows="3" oninput="SVY.distCap()">' + esc(T.note) + '</textarea>' +
            '<div class="form-label">대상 부서 <span class="roc-req">*</span> <span id="svy-d-n">' + selIds().length + '곳</span>' + (after ? ' <span class="file-hint">제출한 부서는 뺄 수 없습니다.</span>' : '') + '</div>' +
            global.ORGPICK.deptsPanel('svy-d-depts', { selectedPath: 'SVY.distSel', onToggle: 'SVY.distTog' }) + '</div>';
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
        return distForm(f, T, false) + gapLine + (n.off ? '<p class="svy-warn">뺀 문항 ' + n.off + '개는 부서에 보이지 않습니다.</p>' : '') +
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
            '<p class="file-hint">대상: ' + d.targets.map(function (x) { return esc(D.deptName(x)); }).join(', ') + '</p>' +
            (o && !D.lockOf(f) ? '<div class="cmp-dist-act">' + (D.canResend(f) ? btn('시달 공문 다시 보내기', 'SVY.draft()', 'btn-sm btn-primary') : '') + btn('배포 내용 고치기', 'SVY.distEdit(true)', 'btn-sm btn-outline') + '</div>' : D.lockOf(f) ? '<p class="file-hint">' + esc(D.LOCK_MSG) + '</p>' : '') + '</div>';
    }
    function selIds() { var s = S.dist ? S.dist.sel : {}; return Object.keys(s).filter(function (k) { return s[k]; }); }
    function distSel() { return S.dist ? S.dist.sel : {}; }
    function distTog(id, on) {
        var f = F(); if (!S.dist) return;
        if (!on && f.dist && D.progressOf(f, id) !== '미제출' && D.isTarget(f, id)) { toast('제출한 부서는 대상에서 뺄 수 없습니다.'); S.dist.sel[id] = true; global.ORGPICK.refreshDepts('svy-d-depts'); return; }
        if (on) S.dist.sel[id] = true; else delete S.dist.sel[id];
        var n = $('svy-d-n'); if (n) n.textContent = selIds().length + '곳';
    }
    function distCap() { if (S.dist) { if ($('svy-d-due')) S.dist.due = $('svy-d-due').value; if ($('svy-d-note')) S.dist.note = $('svy-d-note').value; } }
    function distEdit(on) { S.dist = null; distState(F()).edit = on && D.isOwner(); render(); }
    function distSave() {
        distCap(); var r = D.updateDist(Q.form, { due: S.dist.due, note: S.dist.note, targets: selIds() }); if (!said(r)) return;
        S.dist = null; toast('배포 내용을 고쳤습니다' + (r.added ? ' · 새 대상 ' + r.added + '개 부서에 배포 알림' : '') + (r.moved ? ' · 미제출 부서에 기한 변경 알림' : '')); render();
    }
    function draftStart() {
        distCap(); var r = D.setPending(Q.form, { due: S.dist.due, note: S.dist.note, targets: selIds() }); if (!said(r)) return;
        S.dist = null; render(); global.SVYDOC.open(Q.form);
    }
    function draft() { global.SVYDOC.open(Q.form); }
    function dropDraft() { if (said(D.dropPending(Q.form), '기안 중이던 배포를 버렸습니다 — 아무 데도 보내지 않았습니다')) { S.dist = null; render(); } }
    function defineDoc() {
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
                    { title: '점검 대상 부서', html: tbl(['연번', '부서', '받는 사람'], ((d && d.targets) || t.src.targets).map(function (x, i) { return [i + 1, esc(D.deptName(x)), esc(C.workText(x))]; })) }];
            },
            get lockNote() {
                var f = cur; if (!f) return '';
                if (f.dist) return '반려·반송된 시달 공문을 다시 보냅니다. 배포와 문항은 그대로입니다.';
                var n = D.itemCounts(f), p = f.pending || { targets: [], due: '' };
                return '대상 ' + p.targets.length + '곳 · 부서 문항 ' + n.dept + '개(사업장별 ' + n.site + ' · 계약별 ' + n.contract + ') · 기한 ' + md(p.due) + '. 보내는 순간 배포되고 문항은 더 고칠 수 없습니다.';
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
    var MARK = { Y: '○', N: '×', NA: '–', G: '○', M: '△', B: '×', '': '' };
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
        return '<div class="svy-bar"><span>기한 ' + dueText(f) + (f.closed ? ' · 마감 보고 ' + chip(f.closed.status) + ' ' + md(f.closed.at) + ' 보냄 · ' + (f.closed.prodNo ? '생산등록번호 ' + esc(f.closed.prodNo) : '연계 번호 ' + esc(f.closed.docNo)) + (f.closed.reason ? ' · 사유: ' + esc(f.closed.reason) : '') : '') + '</span><span class="svy-acts">' +
            btn('엑셀 내려받기', 'SVY.excel()', 'btn-sm btn-outline') +
            (rem.length ? btn('미제출 ' + rem.length + '개 부서 독촉', "SVY.remindAsk('" + f.id + "')", 'btn-sm btn-outline') : '') +
            (ready ? '<span class="chip-status chip-sm ' + V.toneOf('마감 보고 차례') + '">' + esc(ready) + '</span>' : '') +
            (o && !lock ? btn('반기 마감 · 군수 보고', 'SVY.closeOpen()', 'btn-sm ' + (ready ? 'btn-primary' : 'btn-outline')) : '') + '</span></div>' +
            (lock ? '<div class="check-notice">' + esc(D.LOCK_MSG) + '</div>' : '') +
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
        var top = '<div class="svy-grid2">' + panel('제출 현황', '', '<p class="svy-fig"><b>' + s.submitted + '</b><span>/ ' + s.total + '곳 제출</span></p>' + progBar(f)) +
            panel('전체 답', '제출한 부서 ' + s.submitted + '곳 · 답 ' + all.n + '개', all.n ? '<p class="svy-fig"><b class="is-bad">' + bad(all) + '</b><span>미이행·미흡 · ' + s.miss + '개 부서</span></p>' + '<div class="svy-prog2">' + strip(all, '전체 답').replace('svy-strip', 'svy-strip is-tall') + '<div class="svy-pk is-static">' +
                [['Y', '이행·양호', all.Y + all.G], ['M', '보통', all.M], ['N', '미이행·미흡', bad(all)], ['NA', '해당없음', all.NA]].map(function (x) { return '<span class="svy-pk-b"><i class="v-' + x[0] + '"></i><span>' + x[1] + '</span><b>' + x[2] + '</b></span>'; }).join('') + '</div></div>' : '<div class="v2-empty">아직 제출한 부서가 없습니다 — 제출하면 답이 모입니다</div>') + '</div>';
        return top + (all.n ? hotPanel(f, st0) + heatPanel(f, secs) + secPanel(f, secs, all.M) : '') + ownerLine(f);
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
            return h + link(itemHref(f, r), '<span class="svy-secs-t">' + esc(r.sec.title) + '<small>' + r.items + '문항</small></span>' + (r.n ? strip(r, r.sec.title) + '<span class="svy-secs-n">' + (bad(r) ? '<b class="is-bad">' + (D.scaleKind(r.sec) === 'G' ? '미흡 ' : '미이행 ') + bad(r) + '</b>' : '<span>' + (D.scaleKind(r.sec) === 'G' ? '미흡' : '미이행') + ' 없음</span>') + (r.NA ? ' · 해당없음 ' + r.NA : '') + ' <small>/ ' + r.n + '</small></span>' : '<span class="svy-strip is-empty"></span><span class="svy-secs-n svy-sub">응답 없음</span>'), 'svy-secs-a');
        }).join('') + '</div>');
    }
    /* 부서 × 구역 — 어느 부서가 어느 구역에서 걸리는지 한 장에 */
    function heatPanel(f, secs) {
        var ds = f.dist.targets.filter(function (d) { return R().inScope(d) && D.progressOf(f, d) !== '미제출'; }), groups = [];
        if (!ds.length) return '';
        secs.forEach(function (r) { var g = groups[groups.length - 1]; if (!g || g.code !== r.part.code) groups.push({ code: r.part.code, p: r.part, n: 1 }); else g.n++; });
        return panel('부서 × 구역', '제출한 부서만 · 칸의 숫자는 미이행·미흡 수 · 칸을 누르면 그 부서의 그 구역으로 갑니다',
            '<div class="svy-legend"><span><i class="h-ok">○</i>모두 이행</span><span><i class="h-bad">2</i>미이행·미흡</span><span><i class="h-mid">△</i>보통 있음</span><span><i class="h-na">–</i>모두 해당없음</span><span><i class="h-none"></i>작성 대상 없음</span></div>' +
            '<div class="svy-scroll svy-heatw" tabindex="0" role="region" aria-label="부서와 구역별 미이행 표"><table class="svy-heat"><thead><tr><th rowspan="2" scope="col">부서</th>' + groups.map(function (g) { return '<th colspan="' + g.n + '" scope="colgroup">' + esc(partName(g.p)) + '</th>'; }).join('') + '</tr><tr>' + secs.map(function (r) { return '<th scope="col"' + tipAttr(r.sec.title) + '><abbr title="' + esc(r.sec.title) + '">' + esc(secNo(r.sec)) + '</abbr></th>'; }).join('') + '</tr></thead><tbody>' +
            ds.map(function (d) {
                return '<tr><th scope="row">' + link({ form: f.id, dept: d }, esc(D.deptName(d))) + '</th>' + secs.map(function (r) {
                    var o = r.deptN[d], k = !o ? 'none' : bad(o) ? 'bad' : o.NA === o.n ? 'na' : o.M ? 'mid' : 'ok', txt = { none: '', bad: o && bad(o), na: '–', mid: '△', ok: '○' }[k];
                    var lab = D.deptName(d) + ' · ' + r.sec.title + ' — ' + (o ? distText(o) : '작성 대상 없음');
                    return '<td>' + (o ? '<a class="h-' + k + '" href="' + esc(url({ form: f.id, dept: d, at: r.part.code + '.' + r.sec.sid })) + '" onclick="return SVY.nav(event,this)" aria-label="' + esc(lab) + '"' + tipAttr(lab) + '>' + txt + '</a>' : '<span class="h-none"' + tipAttr(lab) + '><span class="sr-only">' + esc(lab) + '</span></span>') + '</td>';
                }).join('') + '</tr>';
            }).join('') + '</tbody></table></div>');
    }
    function allMiss() { S.missOnly = true; go({ form: Q.form, tab: 'answers', by: 'item', part: 'all' }); }

    function remindText(f, d) { var r = D.reminds(f, d); return r.length ? '독촉 ' + r.length + '회 · 최근 ' + esc(r[r.length - 1].at.slice(5)) : ''; }
    function deptTable(f) {
        var rows = deptRows(f);
        if (!rows.length) return '<div class="v2-empty">조건에 맞는 부서가 없습니다</div>';
        return '<div class="svy-scroll"><table class="table-figma svy-depts"><thead><tr><th>부서</th><th>진행</th><th>결과</th><th>답 분포</th><th>미이행</th><th>해당없음</th><th>사업장</th><th>계약</th><th>제출일</th><th></th></tr></thead><tbody>' + rows.map(function (d) {
            var p = D.progressOf(f, d), r = D.resp(f.id, d), sub = p !== '미제출', c = D.counts(f, d), res = D.resultOf(f, d);
            var act = p === '확인 대기' && D.canReview(f, d) ? link({ form: f.id, dept: d }, '검토', 'btn btn-sm btn-primary') : D.canRemind(f, d) && !sub ? btn('독촉', "SVY.remindAsk('" + f.id + "','" + d + "')", 'btn-sm btn-outline') : link({ form: f.id, dept: d }, '응답 보기', 'btn btn-sm btn-outline');
            return '<tr><td>' + link({ form: f.id, dept: d }, esc(D.deptName(d))) + (r && r.sample ? ' ' + V.sampleChip('예시 응답입니다.') : '') + '</td><td>' + chip(p) + (p === '확인 대기' && r.draft ? '<div class="svy-sub">부서가 고치는 중</div>' : '') + (remindText(f, d) ? '<div class="svy-sub">' + remindText(f, d) + '</div>' : '') + '</td>' +
                '<td>' + (res ? chip(res) : c.started ? chip('작성 중') : '—') + '</td><td class="svy-dist">' + (c.answered ? strip(Object.assign({ n: c.answered }, c, { n: c.answered }), D.deptName(d), c.total || 0) : '') + '<small>' + c.answered + ' / ' + (c.total == null ? '—' : c.total) + '</small></td><td>' + (sub ? c.N + c.B : '—') + '</td><td>' + (sub ? c.NA : '—') + '</td><td>' + (c.started ? c.sites : '—') + '</td><td>' + (c.started ? c.contracts : '—') + '</td>' +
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
        var vs = D.scaleOf(r.sec), no = r.sec.items.indexOf(r.item) + 1 || 1, id = r.item.id;
        return '<section class="card svy-qc' + (Q.q === id ? ' is-hit' : '') + '" id="svy-qc-' + id + '"><div class="svy-q-t"><span class="svy-no">' + no + '</span><span>' + esc(r.item.text) + '</span></div><p class="svy-sub svy-qc-s">' + esc([r.item.cycle].concat(r.item.basis).filter(Boolean).join(' · ')) + ' · <b>응답 ' + r.n + '개</b></p>' +
            (r.n ? '<div class="svy-bars">' + vs.map(function (v) {
                var n = r[v], key = id + '|' + v, open = n && (S.stat[key] === undefined ? !!BADV[v] : S.stat[key]);
                return '<button type="button" class="svy-bar1" id="svy-b1-' + id + '-' + v + '" aria-expanded="' + !!open + '"' + (n ? '' : ' disabled') + ' onclick="SVY.stat(\'' + id + '\',\'' + v + '\')" aria-label="' + D.ANS[v] + ' ' + n + '개, 응답 ' + r.n + '개 가운데"' + '><span class="svy-bar1-l">' + D.ANS[v] + '</span><span class="svy-bar1-t"><i class="v-' + v + '" style="width:' + (n / r.n * 100) + '%"></i></span><b class="' + (BADV[v] && n ? 'is-bad' : '') + '">' + n + '</b><span class="svy-bar1-c" aria-hidden="true">' + (n ? (open ? '▴' : '▾') : '') + '</span></button>' + (open ? whoList(f, r, v) : '');
            }).join('') + '</div>' : '<p class="svy-sub svy-qc-s">아직 응답이 없습니다</p>') + '</section>';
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
        if (b === 'item') { note.push(['조건', (c.part ? partName(c.part) + (c.sec ? ' › ' + c.sec.title : '') : '전체 문항') + (S.missOnly ? ' · 미이행 있는 문항만' : '')]); V.tableFile(['온라인이행점검', '문항별'], ['서식', '구역', '문항', '이행(양호)', '보통', '미이행(미흡)', '해당없음', '응답 수'], statRows(f).map(function (r) { return [partName(r.part), r.sec.title, r.item.text, r.Y + r.G, r.M, bad(r), r.NA, r.n]; }), note); return; }
        if (!b) { note.push(['보기', '요약 — 구역별 답']); V.tableFile(['온라인이행점검', '구역별'], ['서식', '구역', '문항 수', '이행(양호)', '보통', '미이행(미흡)', '해당없음', '답의 수'], D.sectionStats(f).map(function (r) { return [partName(r.part), r.sec.title, r.items, r.Y + r.G, r.M, bad(r), r.NA, r.n]; }), note); return; }
        note.push(['조건', ST[Q.st] || '전체']);
        V.tableFile(['온라인이행점검', '부서별'], ['부서', '진행', '결과', '답한 문항', '전체 문항', '미이행', '해당없음', '사업장', '계약', '제출일', '독촉'], deptRows(f).map(function (d) {
            var n = D.counts(f, d), p = D.progressOf(f, d), r = D.resp(f.id, d), sub = p !== '미제출';
            return [D.deptName(d), p, D.resultOf(f, d) || (n.started ? '작성 중' : ''), n.answered, n.total == null ? '' : n.total, sub ? n.N + n.B : '', sub ? n.NA : '', n.started ? n.sites : '', n.started ? n.contracts : '', sub ? r.submittedAt.slice(0, 10) : '', D.reminds(f, d).length];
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

    /* ── 마감 보고 ── */
    function closeOpen() {
        var f = F();
        if (!D.isOwner()) { toast('반기 마감 보고는 재난안전과 담당자가 합니다.'); return; }
        if (!f || !f.dist || D.lockOf(f)) { toast('마감 보고를 보낼 수 없는 점검표입니다.'); return; }
        var s = D.summary(f), oc = D.ownerCounts(f), od = D.ownerOf(f).doneAt, warn = [];
        if (s.none) warn.push('미제출 ' + s.none + '곳'); if (s.wait) warn.push('확인 대기 ' + s.wait + '건'); if (s.returned) warn.push('반려 ' + s.returned + '건');
        if (!od && oc.total) warn.push(oc.un ? '총괄 점검표 ' + oc.un + '문항 미작성' : '총괄 점검표 작성 완료 전');
        V.openModal(esc(D.periodLabel(f.period)) + ' 의무이행 점검 마감 보고 — 문서 미리보기',
            '<div class="pdf-noprint check-notice">군수께 올라갈 보고 내용입니다. 이 지면은 <b>PDF로 만들어 붙임 1</b>로 보내고 본문은 «' + esc(D.closeTitle(f)) + '» 한 줄입니다.' + (warn.length ? '<br><b>' + warn.join(' · ') + '</b> — 이대로 보내면 이 상태로 올라갑니다.' : '') + '</div>' + closePaper(f, s),
            btn('취소', 'DYV2.closeModal()', 'btn-secondary') + btn('온나라로 보내기', 'SVY.closeAsk()', 'btn-primary'), { variant: 'wide' });
    }
    function closePaper(f, s) {
        var d = f.dist, doc0 = D.lastDoc(f), bad = [], none = d.targets.filter(function (x) { return D.progressOf(f, x) === '미제출'; });
        d.targets.forEach(function (x) { D.pick(f, x, ['N', 'B']).forEach(function (r) { if (D.progressOf(f, x) !== '미제출') bad.push([esc(D.deptName(x)), esc(r.unit || '-'), esc(r.part.label + ' ' + r.sec.title + ' — ' + r.item.text), esc(r.a.reason || ''), esc(r.a.plan || ''), esc(r.a.owner || ''), esc(r.a.due || '')]); }); });
        var own0 = D.ownerOf(f);
        return '<div class="pdf-paper pdf-doc"><div class="pdf-title">' + esc(D.closeTitle(f)) + '</div><p class="pdf-doc-sub">배포 ' + esc(d.at) + ' · 기한 ' + esc(d.due) + (doc0 ? ' · 시달 공문 ' + esc(doc0.prodNo || '연계 번호 ' + doc0.no) : '') + '</p>' +
            '<h4 class="pdf-sec">요약</h4><p>대상 ' + s.total + ' · 제출 ' + s.submitted + ' · 확인 완료 ' + s.ok + ' · 확인 대기 ' + s.wait + ' · 반려 ' + s.returned + ' · 미제출 ' + s.none + ' · 미이행 문항이 있는 부서 ' + s.miss + '</p>' +
            '<h4 class="pdf-sec">부서별 점검 결과</h4>' + tbl(['부서', '진행', '결과', '사업장', '계약', '미이행 문항', '제출일'], d.targets.map(function (x) {
                var p = D.progressOf(f, x), c = D.counts(f, x), r = D.resp(f.id, x), sub = p !== '미제출';
                return [esc(D.deptName(x)), p === '확인 대기' || p === '반려' ? p + ' — 부서 제출값(미확인)' : p, D.resultOf(f, x) || '-', sub ? c.sites : '-', sub ? c.contracts : '-', sub ? c.N + c.B : '-', sub ? r.submittedAt.slice(0, 10) + (D.isLate(f, x) ? ' (지연)' : '') : '-'];
            })) +
            '<h4 class="pdf-sec">미이행 문항과 조치계획</h4>' + tbl(['부서', '사업장(계약)', '문항', '사유', '조치 내용', '담당', '기한'], bad) +
            '<h4 class="pdf-sec">미제출 부서</h4><p>' + (none.length ? none.map(function (x) { var n = D.reminds(f, x).length; return esc(D.deptName(x)) + ' (독촉 ' + n + '회)'; }).join(' · ') : '없음') + '</p>' +
            D.liveParts(f, 'owner').map(function (p) { return '<h4 class="pdf-sec">' + esc(p.title) + '</h4>' + p.sections.map(function (x) { return '<p class="pdf-subsec">' + esc(x.title) + '</p>' + qTable(x, own0.answers); }).join(''); }).join('') + '</div>';
    }
    function closeAsk() {
        if (!D.isOwner()) return;
        V.openModal('온나라로 보내면 되돌릴 수 없습니다', '<div class="rskdoc-send"><div class="rskdoc-lock-warn"><b>보내는 순간 이 점검표가 잠깁니다 — 작성·제출·검토·배포 수정이 모두 막힙니다.</b><br><span class="file-hint">검토·결재는 온나라 기안함에서 지정합니다. 반려·반송되면 다시 열립니다.</span></div></div>',
            btn('← 미리보기', 'SVY.closeOpen()', 'btn-secondary') + btn('보내기', 'SVY.closeGo()', 'btn-primary'));
    }
    function closeGo() {
        if (!D.isOwner()) { toast('반기 마감 보고는 재난안전과 담당자가 합니다.'); return; }
        var f = F(); if (!f || D.lockOf(f)) { toast('이미 보낸 마감 보고입니다.'); return; }
        var n = '재난안전과-' + nextSeq('dy-svyclose-seq', 4720), r = D.closeForm(f.id, n); if (!said(r)) return;
        V.openModal('온나라 기안함에 보냈습니다', global.DYDOC.sentHtml({ lead: '마감 보고 공문을 온나라 연계기안함에 보냈고, 이 점검표를 잠갔습니다.', status: '기안함 전송', rows: [
            ['문서', f.closed.title], ['연계 번호', n, '문서번호는 결재가 끝나면 온나라가 부여합니다.'], ['붙임', '1. ' + f.closed.title + '(PDF)'], ['다음 할 일', '온나라 기안함에서 검토·결재를 지정해 상신하세요.', '온나라에서 반려·반송되면 이 점검표가 다시 열립니다.']] }),
            btn('확인', 'DYV2.closeModal()', 'btn-primary'));
        render();
    }

    /* ================= 보기 C · 작성 =================
     * ctx 하나로 부서 작성 · 총괄 작성 · 미리보기 · 조회를 같은 함수로 그린다. */
    var X = null;
    function ctxDept(f, d) {
        var w = D.writable(f, d).ok;
        return { kind: 'dept', f: f, dept: d, ro: !w, parts: D.liveParts(f, 'dept'), data: function () { return D.shown(f, d, w || D.canSeeForm(f)); },
            unit: function (p, u) { return D.unitsOf(p, this.data()).filter(function (x) { return x.uid === u || p.unit === 'dept'; })[0]; },
            set: function (p, u, i, patch) { return D.setAnswer(f.id, d, p.code, u, i, patch); }, ref: V.today() };
    }
    function ctxOwner(f) {
        return { kind: 'owner', f: f, ro: !D.ownerWritable(f).ok, parts: D.liveParts(f, 'owner'), data: function () { return {}; },
            unit: function () { return Object.assign({ uid: 'D' }, D.ownerOf(f)); }, set: function (p, u, i, patch) { return D.setOwner(f.id, p.code, i, patch); }, ref: D.ownerOf(f).doneAt ? D.ownerOf(f).doneAt.slice(0, 10) : V.today() };
    }
    function ctxPreview(f) {
        return { kind: 'preview', f: f, ro: true, parts: D.liveParts(f, 'dept'), data: function () { return {}; },
            unit: function (p) { return { uid: 'D', info: { name: p.unit === 'site' ? '(사업장)' : '(계약)' }, answers: {} }; }, set: function () { return { ok: false, why: '미리보기 — 답은 저장되지 않습니다' }; }, ref: V.today() };
    }
    function base() { return X.kind === 'dept' ? { form: X.f.id, dept: X.dept } : X.kind === 'owner' ? { form: X.f.id, owner: 1 } : { form: X.f.id, tab: 'items', preview: 1 }; }
    function unitsX(p) { return X.kind === 'dept' ? D.unitsOf(p, X.data()) : [X.unit(p)]; }
    /* 화면 순서를 한 줄로 편다 — [이전]·[다음]과 순서 목록이 같은 것을 본다 */
    function steps() {
        var out = [];
        X.parts.forEach(function (p) {
            if (p.unit !== 'dept' && X.kind === 'dept') out.push({ p: p, step: 'target' });
            unitsX(p).forEach(function (u) { p.sections.forEach(function (s) { out.push({ p: p, u: u, s: s }); }); });
        });
        if (X.kind !== 'preview') out.push({ step: 'submit' });
        return out;
    }
    function keyOf(s) { return s.step === 'submit' ? { part: 'submit' } : s.step === 'target' ? { part: s.p.code, unit: 'target' } : { part: s.p.code, unit: s.u.uid, sec: s.s.sid }; }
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
        var h = X.parts.map(function (p) {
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
    function crumbText(s) { return s.step === 'submit' ? '확인' : (s.p ? partName(s.p) : '') + (s.step === 'target' ? ' › 작성 대상' : (s.p.unit !== 'dept' ? ' › ' + ((s.u.info || {}).name || '') : '') + ' › ' + s.s.title); }
    function writeBody() {
        var c = cur(), s = c.list[c.i];
        if (X.kind === 'dept' && !X.ro) try { sessionStorage.setItem('dy-svy-pos|' + X.f.id + '|' + X.dept, JSON.stringify(keyOf(s))); } catch (e) {}
        var p = c.list[c.i - 1], n = c.list[c.i + 1];
        return '<div class="svy-split svy-write"><nav class="svy-side" aria-label="작성 순서"><details class="svy-order"' + (V.below('lg') ? '' : ' open') + '><summary>' + esc(crumbText(s)) + '</summary><div id="svy-order">' + sideHtml(c) + '</div></details></nav>' +
            '<div class="svy-main">' + (s.step === 'target' ? targetPane(s.p) : s.step === 'submit' ? (X.kind === 'owner' ? ownerSubmit() : submitPane()) : secPane(s)) +
            '<div class="svy-foot svy-row">' + (p ? link(stepHref(p), '이전', 'btn btn-outline') : '<span></span>') + (n ? link(stepHref(n), n.step === 'submit' ? (X.kind === 'owner' ? '확인 · 작성 완료 ›' : '확인 · 제출 ›') : n.step === 'target' ? '다음 서식 ›' : s.p !== n.p ? '다음 서식 ›' : s.u !== n.u && s.u ? '다음 작성 대상 ›' : '다음 구역 ›', 'btn btn-primary') : '') + '</div></div></div>';
    }
    function secPane(s) {
        var all = s.p.sections, i = all.indexOf(s.s), tb = (s.p.tables || []).filter(function (t) { return t.under === s.s.title; })[0];
        return '<div class="svy-sec-top"><span>' + esc(crumbText(s)) + '</span><em>' + (i + 1) + ' / ' + all.length + '</em></div>' + guide(s.s) +
            (tb ? '<details class="svy-eg"><summary>관리대장 예시 보기</summary>' + tbl(tb.columns.map(esc), tb.sample.map(function (r) { return r.map(esc); })) + '</details>' : '') +
            s.s.items.map(function (it, n) { return card(s, it, n); }).join('');
    }
    function card(s, it, n) {
        var a = (s.u.answers || {})[it.id] || {}, id = it.id, g = [s.p.code, s.u.uid, id].join("','");
        return '<section class="svy-q" id="svy-q-' + id + '"><div class="svy-q-t" id="svy-ql-' + id + '"><span class="svy-no">' + (n + 1) + '</span><span>' + esc(it.text) + '</span></div>' +
            '<p class="svy-sub">' + esc([it.cycle].concat(it.basis).filter(Boolean).join(' · ')) + '</p>' +
            (it.detail.length ? '<details class="svy-more"><summary>세부 내용 보기</summary><div class="lawinfo-inline">' + it.detail.map(esc).join('<br>') + '</div></details>' : '') +
            '<div class="svy-opts" role="radiogroup" aria-labelledby="svy-ql-' + id + '">' + D.scaleOf(s.s).map(function (v) {
                return '<label class="svy-opt is-' + v + '"><input type="radio" id="svy-r-' + id + '-' + v + '" name="svy-r-' + id + '" value="' + v + '"' + (a.v === v ? ' checked' : '') + (X.ro ? ' disabled' : '') + ' onchange="SVY.ans(\'' + g + '\',this.value)"><span>' + D.ANS[v] + '</span></label>';
            }).join('') + '</div><div id="svy-x-' + id + '">' + extras(s, it, a) + '</div></section>';
    }
    function extras(s, it, a) {
        var id = it.id, g = [s.p.code, s.u.uid, id].join("','"), miss = a.v ? D.missing(a, X.ref) : [];
        var fld = function (k, label, req, type, ph) {
            var bad = miss.indexOf(k) !== -1, at = ' id="svy-f-' + k + '-' + id + '"' + (X.ro ? ' disabled' : '') + (bad ? ' aria-invalid="true"' : '') + ' oninput="SVY.txt(\'' + g + '\',\'' + k + '\',this)"';
            return '<div class="svy-f' + (bad ? ' is-miss' : '') + '" id="svy-fb-' + k + '-' + id + '"><label class="form-label" for="svy-f-' + k + '-' + id + '">' + label + (req ? ' <span class="roc-req">*</span>' : '') + '</label>' +
                (type === 'ta' ? '<textarea class="form-textarea" rows="2"' + at + '>' + esc(a[k] || '') + '</textarea>' : '<input class="form-input" type="' + (type || 'text') + '" value="' + esc(a[k] || '') + '"' + (type === 'date' ? ' min="' + D.addDays(V.today(), 1) + '"' : '') + at + '>') + '</div>';
        };
        var h = '';
        if (a.v === 'Y') h = fld('note', '비고', false);
        if (a.v === 'N') h = fld('reason', '미이행 사유', true, 'ta') + fld('plan', '조치계획 — 내용', true, 'ta') + '<div class="svy-two">' + fld('owner', '담당', true) + fld('due', '기한', true, 'date') + '</div>';
        if (a.v === 'NA') h = fld('reason', '해당없음 사유', true, 'ta') + (!X.ro && prevReason(s, it) ? btn('앞 문항과 같은 사유', "SVY.same('" + g + "')", 'btn-sm btn-outline') : '');
        if (a.v === 'M') h = fld('reason', '개선사항', false, 'ta');
        if (a.v === 'B') h = fld('reason', '개선사항', true, 'ta');
        if (it.attach) {
            (SVY.pk = SVY.pk || {})[id.replace(/\W/g, '_')] = function (files) { addFiles(s.p.code, s.u.uid, id, files); };
            h += '<div class="svy-f"><div class="form-label">증빙 사진·파일 (선택)</div>' + (X.ro ? '' : V.uploadDrop('<b>증빙 사진·파일</b> 클릭 또는 끌어놓기', null, { profile: 'general', hint: true, multiple: true, pick: 'SVY.pk.' + id.replace(/\W/g, '_') })) +
                (a.files || []).map(function (f, i) { return '<div class="svy-file">' + fileBtn(f) + (X.ro ? '' : '<button type="button" class="edu-attach-del" aria-label="' + esc(f.name) + ' 빼기" onclick="SVY.delFile(\'' + g + '\',' + i + ')">×</button>') + '</div>'; }).join('') + '</div>';
        }
        return h;
    }
    function fileBtn(f) { return '<button type="button" class="edu-file-link" onclick="DYSV.openFile(\'' + q(f.fid) + '\',\'' + q(f.name) + '\')">📎 ' + esc(f.name) + '</button>'; }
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
        var patch = { v: v }, h0 = spot(code, uid, item), a0 = (h0.u.answers || {})[item] || {};
        if (v === 'N' && a0.v !== 'N') patch.owner = me().name || '';
        var r = X.set(h0.p, uid, item, { v: v }); if (!said(r)) { render(); return; }
        if (patch.owner) X.set(h0.p, uid, item, { owner: patch.owner });
        sync(code, uid, item, true);
    }
    function txt(code, uid, item, k, el) {
        var h = spot(code, uid, item), p = {}; p[k] = el.value;
        if (!said(X.set(h.p, uid, item, p))) return;
        sync(code, uid, item, false);
    }
    function same(code, uid, item) { var h = spot(code, uid, item); if (said(X.set(h.p, uid, item, { reason: prevReason(h, h.it) }))) { sync(code, uid, item, true); var f = $('svy-f-reason-' + item); if (f) f.focus(); } }
    function addFiles(code, uid, item, files) {
        var h = spot(code, uid, item), a = (h.u.answers || {})[item] || {}, all = (a.files || []).concat(files.map(D.keep));
        if (all.length > 10) { toast('파일은 10개까지 붙일 수 있습니다.'); all = all.slice(0, 10); }
        if (said(X.set(h.p, uid, item, { files: all }))) sync(code, uid, item, true);
    }
    function delFile(code, uid, item, i) { var h = spot(code, uid, item), l = ((h.u.answers || {})[item].files || []).slice(); l.splice(i, 1); if (said(X.set(h.p, uid, item, { files: l }))) sync(code, uid, item, true); }
    /* 바뀐 문항 한 개와 진행 표시만 다시 그린다 */
    function sync(code, uid, item, redraw) {
        var h = spot(code, uid, item), a = (h.u.answers || {})[item] || {}, miss = a.v ? D.missing(a, X.ref) : [];
        if (redraw && $('svy-x-' + item)) $('svy-x-' + item).innerHTML = extras(h, h.it, a);
        ['reason', 'plan', 'owner', 'due'].forEach(function (k) { var b = $('svy-fb-' + k + '-' + item), bad = miss.indexOf(k) !== -1; if (b) { b.classList.toggle('is-miss', bad); $('svy-f-' + k + '-' + item).setAttribute('aria-invalid', String(bad)); } });
        var o = $('svy-order'); if (o) o.innerHTML = sideHtml(cur());
        var pr = $('svy-prog'); if (pr) pr.innerHTML = progHtml();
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
    function unitForm(p, u) {
        var i = u ? u.info : {}, id = u ? u.uid : 'new', site = p.unit === 'site', inp = function (x, num) { return '<div><label class="form-label" for="svy-u-' + x[0] + '">' + x[1] + (x[2] ? ' <span class="roc-req">*</span>' : '') + '</label><input class="form-input" id="svy-u-' + x[0] + '" ' + (num ? 'type="number" min="0" step="1" inputmode="numeric"' : '') + ' value="' + esc(i[x[0]] == null ? (num ? 0 : '') : i[x[0]]) + '"></div>'; };
        return '<div class="svy-edit"><div class="svy-two">' + (site ? SITE : CON).map(function (x) { return inp(x); }).join('') + '</div>' + (site ? '<div class="form-label svy-gap">종사자수(명)</div><div class="svy-four">' + SITEN.map(function (x) { return inp(x, 1); }).join('') + '</div><div class="form-label svy-gap">산업재해(건)</div><div class="svy-four">' + SITEA.map(function (x) { return inp(x, 1); }).join('') + '</div>' : '') +
            '<div class="svy-row svy-gap">' + btn('취소', "SVY.unitEdit(null)", 'btn-secondary') + btn(u ? '저장' : '추가', "SVY.unitSave('" + p.code + "','" + id + "')", 'btn-primary') + '</div></div>';
    }
    function conInfo(r) { return { kind: r.cat || r.kind || '', co: r.co || '', name: r.name || '', term: [r.start, r.end].filter(Boolean).join(' ~ '), place: '' }; }
    function targetPane(p) {
        var f = X.f, b = D.box(X.data(), p.code), site = p.unit === 'site', us = b.units || [], rows = site ? [] : D.contractRows(f, X.dept) || [], ro = X.ro;
        var refs = us.map(function (u) { return u.ref; });
        var h = '<div class="svy-sec-top"><span>' + esc(partName(p)) + ' › 작성 대상</span></div><p>' + (site ? '우리 부서의 현업업무(사업장)를 적어 주세요. 사업장마다 한 부씩 작성합니다.' : '이번 반기 우리 부서가 발주한 도급·용역·위탁을 골라 주세요. 계약마다 한 부씩 작성합니다.') + ' <span class="svy-sub">' + D.partCount(p) + '문항</span></p>';
        if (b.none) h += '<div class="svy-edit"><b>' + noneLabel(p) + '</b><label class="form-label" for="svy-none-' + p.code + '">사유 <span class="roc-req">*</span></label><textarea class="form-textarea" id="svy-none-' + p.code + '" rows="2"' + (ro ? ' disabled' : '') + ' oninput="SVY.noneText(\'' + p.code + '\',this)">' + esc(b.none.reason) + '</textarea>' +
            (rows.length ? '<p class="svy-warn">도급관리에 우리 부서 계약 ' + rows.length + '건이 있습니다 — 그래도 없음으로 내면 재난안전과 검토 화면에 함께 표시됩니다.</p>' : '') + (ro ? '' : btn('작성 대상 정하기', "SVY.none('" + p.code + "',false)", 'btn-sm btn-outline')) + '</div>';
        else {
            if (!site && rows.length) h += '<fieldset class="svy-fs svy-cons"><legend class="form-label">도급관리의 우리 부서 계약 ' + rows.length + '건</legend>' + rows.map(function (r) { var on = refs.indexOf(r.id) !== -1; return '<label><input type="checkbox" id="svy-con-' + esc(r.id) + '"' + (on ? ' checked' : '') + (ro ? ' disabled' : '') + ' onchange="SVY.con(\'' + p.code + '\',\'' + q(r.id) + '\',this.checked)"><span><b>' + esc(r.name) + '</b><small>' + esc([r.cat || r.kind, r.co, [r.start, r.end].filter(Boolean).join(' ~ ')].filter(Boolean).join(' · ')) + '</small></span></label>'; }).join('') + '</fieldset>';
            else if (!site) h += '<p class="svy-sub">도급관리에 이번 반기 우리 부서 계약이 없습니다.</p>';
            h += us.map(function (u, n) {
                var t = tallyX(p, u), i = u.info || {};
                return '<div class="svy-unit"><div class="svy-unit-h"><div><b>' + esc(i.name) + '</b> <span class="svy-sub">' + esc((site ? [i.duty, i.sup ? '관리감독자 ' + i.sup : '', '종사자 ' + SITEN.reduce(function (s, x) { return s + (+i[x[0]] || 0); }, 0) + '명'] : [i.kind, i.co, i.term, i.place || '사업장위치 미입력']).filter(Boolean).join(' · ')) + ' · 답한 문항 ' + t.answered + ' / ' + t.total + '</span></div><span class="svy-acts">' +
                    link(Object.assign(base(), { part: p.code, unit: u.uid }), ro ? '보기' : '작성하기', 'btn btn-sm btn-outline') + (ro ? '' : btn('고치기', "SVY.unitEdit('" + p.code + '|' + u.uid + "')", 'btn-sm btn-outline') + btn('지우기', "SVY.unitDel('" + p.code + "','" + u.uid + "')", 'btn-sm btn-outline')) + '</span></div>' +
                    (!ro && us.length > 1 ? '<div class="svy-copy"><label for="svy-cp-' + u.uid + '">' + (site ? '다른 사업장의 답 복사' : '다른 계약의 답 복사') + '</label><select class="form-select" id="svy-cp-' + u.uid + '">' + us.filter(function (x) { return x !== u; }).map(function (x) { return '<option value="' + x.uid + '">' + esc((x.info || {}).name) + '</option>'; }).join('') + '</select>' + btn('복사', "SVY.copyAsk('" + p.code + "','" + u.uid + "')", 'btn-sm btn-outline') + '</div>' : '') +
                    (S.unitEdit === p.code + '|' + u.uid ? unitForm(p, u) : '') + '</div>';
            }).join('');
            if (!ro) h += S.unitEdit === p.code + '|new' ? unitForm(p, null) : '<div class="svy-row svy-gap">' + btn(site ? '＋ 사업장 추가' : '＋ 계약 직접 추가', "SVY.unitEdit('" + p.code + "|new')", us.length ? 'btn-outline' : 'btn-primary') + (us.length ? '' : btn(noneLabel(p), "SVY.none('" + p.code + "',true)", 'btn-outline')) + '</div>';
            else if (!us.length) h += '<div class="v2-empty">작성 대상을 아직 정하지 않았습니다</div>';
        }
        return h;
    }
    function noneLabel(p) { return p.unit === 'site' ? '우리 부서는 현업업무(사업장)가 없습니다' : '이번 반기 발주한 도급·용역·위탁이 없습니다'; }
    function unitEdit(k) { S.unitEdit = k; render(); if (k && $('svy-u-name')) $(k.indexOf('new') > 0 && $('svy-u-kind') ? 'svy-u-kind' : 'svy-u-name').focus(); }
    function unitSave(code, uid) {
        var p = X.parts.filter(function (x) { return x.code === code; })[0], i = {};
        (p.unit === 'site' ? SITE : CON).forEach(function (x) { i[x[0]] = $('svy-u-' + x[0]).value.trim(); });
        if (p.unit === 'site') SITEN.concat(SITEA).forEach(function (x) { i[x[0]] = Math.max(0, Math.floor(+$('svy-u-' + x[0]).value || 0)); });
        if (!said(uid === 'new' ? D.addUnit(X.f.id, X.dept, code, { src: 'manual', info: i }) : D.setUnit(X.f.id, X.dept, code, uid, i))) return;
        S.unitEdit = null; render();
    }
    function con(code, ref, on) {
        var b = D.box(X.data(), code), u = (b.units || []).filter(function (x) { return x.ref === ref; })[0];
        if (on) { var r = (D.contractRows(X.f, X.dept) || []).filter(function (x) { return x.id === ref; })[0]; if (r) said(D.addUnit(X.f.id, X.dept, code, { src: 'contract', ref: ref, info: conInfo(r) })); render(); }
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
    function sumRow(label, t) { return [esc(label), t.Y + t.G, t.M || '', t.N + t.B, t.NA, t.un ? '<b class="pdf-bad">' + t.un + '</b>' : 0]; }
    function issueHref(x) { return Object.assign(base(), { part: x.code, unit: x.kind === 'item' ? x.uid : 'target', sec: x.sid }); }
    function badList(l) { return l.length ? '<h4 class="svy-h4">미이행 · 미흡 문항 ' + l.length + '개</h4>' + '<ul class="svy-bad">' + l.map(function (r) { return '<li><b>' + esc((r.unit ? r.unit + ' · ' : '') + r.item.text) + '</b> ' + chip(D.ANS[r.a.v]) + '<br>' + esc(r.a.reason || '') + (r.a.v === 'N' ? '<br><span class="svy-sub">조치계획: ' + esc(r.a.plan || '') + ' · 담당 ' + esc(r.a.owner || '') + ' · 기한 ' + esc(r.a.due || '') + '</span>' : '') + '</li>'; }).join('') + '</ul>' : ''; }
    function submitPane() {
        var f = X.f, rows = [], iss = D.submitIssues(f, X.dept), un = iss.filter(function (x) { return x.kind === 'item'; }), tg = iss.filter(function (x) { return x.kind !== 'item'; });
        X.parts.forEach(function (p) {
            var b = D.box(X.data(), p.code), us = unitsX(p);
            if (b.none) rows.push([esc(partName(p)), { span: '작성 대상 없음 — ' + esc(b.none.reason || '(사유를 적어 주세요)') }]);
            else if (p.unit !== 'dept' && !us.length) rows.push([esc(partName(p)), { span: '작성 대상을 정해 주세요' }]);
            else us.forEach(function (u) { rows.push(sumRow(partName(p) + (D.unitName(p, u) ? ' · ' + D.unitName(p, u) : ''), tallyX(p, u))); });
        });
        var hr = ['서식 · 작성 대상', '이행(양호)', '보통', '미이행(미흡)', '해당없음', '답하지 않음'];
        return '<div class="svy-sec-top"><span>확인 · 제출</span></div><div class="svy-scroll"><table class="table-figma table-compact"><thead><tr>' + hr.map(function (x) { return '<th>' + x + '</th>'; }).join('') + '</tr></thead><tbody>' + rows.map(function (r) { return '<tr><td>' + r[0] + '</td>' + (r[1] && r[1].span ? '<td colspan="5">' + r[1].span + '</td>' : r.slice(1).map(function (c) { return '<td>' + c + '</td>'; }).join('')) + '</tr>'; }).join('') + '</tbody></table></div>' +
            tg.map(function (x) { return '<p class="svy-warn">' + esc(partName(X.parts.filter(function (p) { return p.code === x.code; })[0])) + ' — ' + esc(x.why) + ' ' + link(issueHref(x), '가기', 'btn btn-sm btn-outline') + '</p>'; }).join('') +
            (un.length ? '<p class="svy-warn">답하지 않은 문항이 ' + un.length + '개 있습니다. 답을 골랐어도 필수 칸이 비면 답하지 않은 것으로 셉니다. ' + link(issueHref(un[0]), '답하지 않은 문항으로 가기', 'btn btn-sm btn-outline') + '</p>' : '') +
            badList(D.pick(f, X.dept, ['N', 'B'], true)) +
            (X.ro ? '' : '<div class="svy-gap"><label class="form-label" for="svy-check">점검일 <span class="roc-req">*</span></label><input type="date" class="form-input svy-date" id="svy-check" max="' + V.today() + '" value="' + esc((D.resp(f.id, X.dept) || {}).checkDate || V.today()) + '"><p class="file-hint">부서장 확인이 필요하면 점검표를 인쇄해 서명받아 보관합니다.</p>' + btn('제출', 'SVY.submitAsk()', 'btn-primary') + '</div>');
    }
    var SUB = null;
    function submitAsk() {
        var iss = D.submitIssues(X.f, X.dept), d = $('svy-check').value;
        if (iss.length) { toast(iss.some(function (x) { return x.kind !== 'item'; }) ? iss.filter(function (x) { return x.kind !== 'item'; })[0].why : '답하지 않은 문항이 ' + iss.length + '개 있습니다.'); return; }
        if (!d || d > V.today()) { toast('점검일은 오늘까지의 날짜로 정하세요.'); return; }
        SUB = { form: X.f.id, dept: X.dept, date: d };
        V.openModal('점검표 제출', '<p>제출하면 재난안전과가 검토합니다. 검토 전에는 고치거나 취소할 수 있습니다.</p>' + (D.stateOf(X.f) === '기한 경과' ? '<p class="svy-warn">기한이 지나 «지연 제출»로 남습니다.</p>' : ''), btn('취소', 'DYV2.closeModal()', 'btn-secondary') + btn('제출', 'SVY.submitGo()', 'btn-primary'));
    }
    function submitGo() { if (!SUB) return; var r = D.submit(SUB.form, SUB.dept, SUB.date); V.closeModal(); if (!said(r, '점검표를 제출했습니다 — 재난안전과가 검토합니다')) return; try { sessionStorage.removeItem('dy-svy-pos|' + SUB.form + '|' + SUB.dept); } catch (e) {} go({ form: SUB.form, dept: SUB.dept }); }

    function deptView(f, d) {
        if (!D.isTarget(f, d)) return back() + '<div class="v2-empty">이 점검표의 대상 부서가 아닙니다</div>';
        var w = D.writable(f, d), p = D.progressOf(f, d), r = D.resp(f.id, d), mine = C.canSubmit(d);
        var topBack = isSafety() && !(mine && w.ok) || me().tier === 'head' ? back('응답', { form: f.id, tab: 'answers' }) : back();
        var hd = topBack + '<div class="svy-top"><h2>' + esc(f.title) + ' — ' + esc(D.deptName(d)) + (r && r.sample ? ' ' + V.sampleChip('예시 응답입니다.') : '') + '</h2>' + chip(p) + (D.lockOf(f) ? ' ' + chip('마감 보고됨') : '') + (p === '미제출' && D.counts(f, d, true).started ? ' ' + chip('작성 중') : '') + '</div>';
        /* 미제출 응답을 조회만 하는 사람 — 같은 작성 화면을 읽기 전용으로 */
        if (w.ok || (p === '미제출' && Q.paper !== '1')) {
            X = ctxDept(f, d);
            var editing = p === '확인 대기';
            return hd + (p === '반려' ? '<div class="svy-warn"><b>반려</b> ' + md(r.confirm.at) + ' ' + esc(r.confirm.by) + ' — ' + esc(r.confirm.reason) + '</div>' : '') +
                (editing ? '<div class="check-notice">제출한 내용을 고치고 있습니다 — 다시 [제출]해야 반영됩니다. ' + btn('고치기 그만두기', 'SVY.dropEdit()', 'btn-sm btn-outline') + '</div>' : '') +
                (w.ok ? '' : (D.lockOf(f) ? '<div class="check-notice">' + esc(D.LOCK_MSG) + '</div>' : R().readOnlyNote('점검표 작성·제출', d) || '<div class="dy-readonly" role="note"><b>조회 전용</b> — ' + esc(w.why) + '</div>')) +
                '<div class="svy-progbar"><span>기한 ' + dueText(f) + '</span><span class="svy-prog" id="svy-prog" aria-live="off">' + progHtml() + '</span>' + btn('점검표 보기', 'SVY.paperOpen()', 'btn-sm btn-outline svy-push') + '</div>' +
                (w.ok && f.dist.note ? V.notice('svy-note-' + f.id, '재난안전과 안내', esc(f.dist.note), { foldedByDefault: true }) : '') + writeBody();
        }
        X = ctxDept(f, d); X.ro = true;
        var rev = C.canReviewer();
        return hd + (p === '반려' ? '<div class="svy-warn"><b>반려</b> ' + md(r.confirm.at) + ' ' + esc(r.confirm.by) + ' — ' + esc(r.confirm.reason) + '</div>' : '') + (D.lockOf(f) ? '<div class="check-notice">' + esc(D.LOCK_MSG) + '</div>' : '') +
            pagerHtml(f, d) + reviewTop(f, d, r) +
            '<div class="svy-row svy-bar">' + btn('PDF 저장 / 인쇄', 'SVY.print()', 'btn-sm btn-outline') +
                (mine && p === '확인 대기' && !D.lockOf(f) ? btn('제출 고치기', 'SVY.beginEdit()', 'btn-sm btn-outline') + btn('제출 취소', 'SVY.unsubmitAsk()', 'btn-sm btn-outline') : '') +
                (mine && p === '확인 완료' && !D.lockOf(f) ? '<span class="file-hint">고치려면 재난안전과에 확인 취소를 요청하세요.</span>' : '') + '</div>' +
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
                return '<button type="button" class="svy-wf" onclick="SVY.jump(\'' + [b.part.code, r.sec.sid, b.uid].join("','") + '\')" aria-label="' + esc(lab) + '"><span class="svy-wf-t">' + esc(r.sec.title) + '</span><span class="svy-wf-c" aria-hidden="true">' + r.cells.map(function (c) { return '<i class="c-' + c.v + '"' + tipAttr(c.item.text + ' — ' + (D.ANS[c.v] || '미답')) + '>' + MARK[c.v] + '</i>'; }).join('') + '</span><span class="svy-wf-n">' + (bad(r) ? '<b class="is-bad">' + (D.scaleKind(r.sec) === 'G' ? '미흡 ' : '미이행 ') + bad(r) + '</b>' : '') + '</span></button>';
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
        var c = D.counts(f, d), ns = D.nones(f, d), res = D.resultOf(f, d), o = Object.assign({}, c, { n: c.answered });
        return panel('요약', esc(r.submittedBy) + ' ' + esc(r.submittedAt) + ' 제출' + (r.round > 1 ? ' (' + r.round + '차)' : '') + ' · 점검일 ' + esc(r.checkDate) + (D.isLate(f, d) ? ' ' + chip('지연 제출') : ''),
            '<div class="svy-figs"><p class="svy-fig"><b class="' + (c.N + c.B ? 'is-bad' : '') + '">' + (c.N + c.B) + '</b><span>미이행·미흡</span></p><p class="svy-fig"><b>' + (c.Y + c.G) + '</b><span>이행·양호</span></p><p class="svy-fig"><b>' + c.NA + '</b><span>해당없음</span></p>' + (c.M ? '<p class="svy-fig"><b>' + c.M + '</b><span>보통</span></p>' : '') + '<p class="svy-fig"><b>' + c.sites + '</b><span>사업장</span></p><p class="svy-fig"><b>' + c.contracts + '</b><span>계약</span></p></div>' +
            strip(o, D.deptName(d)).replace('svy-strip', 'svy-strip is-tall') + legend(!!c.M) +
            (r.draft && C.canReviewer() ? '<p class="svy-warn">부서가 제출 내용을 고치는 중입니다. 아래는 제출된 내용이고, 지금 승인하면 고치던 내용은 버려집니다.</p>' : '') +
            (isSafety() || me().tier === 'head' ? ns.map(function (x) { return x.contracts ? '<p class="svy-warn"><b>' + esc(partName(x.part)) + '</b> 작성 대상 없음 — ' + esc(x.reason) + '<br>도급관리에 이 부서 계약 ' + x.contracts + '건이 있습니다</p>' : ''; }).join('') : ''), res ? chip(res) : '');
    }
    function mustSee(f, d) {
        var b = D.pick(f, d, ['N', 'B']), na = D.pick(f, d, ['NA']);
        var one = function (x, k) { return '<li class="' + (k ? 'is-bad' : '') + '"><p><b>' + esc(x.item.text) + '</b></p><p class="svy-sub">' + esc([partName(x.part), x.unit, x.sec.title].filter(Boolean).join(' › ')) + '</p><p>' + chip(D.ANS[x.a.v]) + ' ' + esc(x.a.reason || '') + '</p>' + (x.a.v === 'N' ? '<dl class="svy-plan"><dt>조치계획</dt><dd>' + esc(x.a.plan || '') + '</dd><dt>담당</dt><dd>' + esc(x.a.owner || '') + '</dd><dt>기한</dt><dd>' + esc(x.a.due || '') + '</dd></dl>' : '') + '</li>'; };
        /* 같은 사유의 해당없음은 한 덩어리로 — 줄줄이 같은 말을 읽지 않게 */
        var g = []; na.forEach(function (x) { var k = (x.unit || '') + '|' + x.a.reason, h = g.filter(function (y) { return y.k === k; })[0]; if (h) h.l.push(x); else g.push({ k: k, u: x.unit, r: x.a.reason, l: [x] }); });
        return panel('꼭 볼 것', '', (b.length ? '<h4 class="svy-h4">미이행 · 미흡 ' + b.length + '개</h4><ul class="svy-must">' + b.map(function (x) { return one(x, 1); }).join('') + '</ul>' : '<p class="svy-sub">미이행·미흡 문항이 없습니다.</p>') +
            (na.length ? '<h4 class="svy-h4">해당없음 ' + na.length + '개 — 사유 ' + g.length + '가지</h4>' + g.map(function (x) { return '<details class="svy-nag"><summary><b>' + esc(x.r || '사유 없음') + '</b> <span class="svy-sub">' + esc(x.u || '') + ' · ' + x.l.length + '문항</span></summary><ul class="svy-bad">' + x.l.map(function (y) { return '<li>' + esc(y.item.text) + '</li>'; }).join('') + '</ul></details>'; }).join('') : ''));
    }
    function reviewTop(f, d, r) { return answerSum(f, d, r) + (isSafety() || me().tier === 'head' ? mustSee(f, d) : '') + glance(f, d); }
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
        return '<div class="svy-sec-top"><span>확인 · 작성 완료</span></div>' + tbl(['서식', '이행', '보통', '미이행', '해당없음', '답하지 않음'], [sumRow('총괄 점검표', c)]) +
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
            var a = (answers || {})[it.id] || {};
            return '<tr><td>' + esc(it.text) + (it.detail.length ? '<div class="svy-sub">' + it.detail.map(esc).join('<br>') + '</div>' : '') + '</td><td>' + it.basis.map(esc).join('<br>') + '</td><td>' + esc(it.cycle) + '</td>' + sc.map(function (v) { return '<td class="c">' + (a.v === v ? '○' : '') + '</td>'; }).join('') + '<td>' + ansText(a) + '</td></tr>';
        }).join('') + '</tbody></table></div>';
    }
    function dots(iso) { return String(iso || '').slice(0, 10).replace(/-0?/g, '. ') + (iso ? '.' : ''); }
    function sheet(f, p, u, d, r, blank) {
        var H2 = f.period.slice(-1) === '2', term = dots(D.periodStart(f.period)) + ' ~ ' + dots(D.periodEnd(f.period)) + ' ( [' + (H2 ? ' ' : '√') + '] 상반기 / [' + (H2 ? '√' : ' ') + '] 하반기 )';
        var who = blank ? '' : r && r.submittedAt ? r.submittedBy : '', i = (u && u.info) || {}, lead = d && R().leadOf ? R().leadOf(d) : null;
        var over = [['부 서 명', blank ? '' : D.deptName(d)], ['점검기간', term], ['점 검 자', who], ['점검내용', '']];
        var intro = (p.intro || []).map(function (x) { for (var k = 0; k < 3; k++) if (x.indexOf(over[k][0]) === 0) return over[k][0] + ' : ' + over[k][1]; return x; }).filter(function (x) { return x !== '점검부서 및 현업업무'; });
        if (!intro.some(function (x) { return x.indexOf('부 서 명') === 0; })) intro = ['□ 점검개요'].concat(over.slice(0, 3).map(function (x) { return x[0] + ' : ' + x[1]; })).concat(intro.filter(function (x) { return x.indexOf('점검기간') !== 0; }));
        var info = p.unit === 'site' ? tbl(['부 서', '관리감독자', '현업업무(사업장)', '업무내용(사업장)', '종사자수 계', '공무직', '기간제', '자활', '기타', '산업재해 발생', '경위보고', '조사표 제출', '수시 위험성평가'], [[blank ? '' : esc(D.deptName(d)), esc(i.sup || ''), esc(i.name || ''), esc(i.duty || ''), blank ? '' : SITEN.reduce(function (n, x) { return n + (+i[x[0]] || 0); }, 0)].concat(SITEN.map(function (x) { return blank ? '' : +i[x[0]] || 0; }), SITEA.map(function (x) { return blank ? '' : (+i[x[0]] || 0) + '건'; }))])
            : p.unit === 'contract' ? tbl(['구 분', '수급업체명', '사업명', '사업기간', '사업장위치'], [[i.kind, i.co, i.name, i.term, i.place].map(function (x) { return esc(x || ''); })]) : '';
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
        o = o || {}; var r = D.resp(f.id, d), parts = D.shown(f, d, o.draft);
        return D.liveParts(f, 'dept').map(function (p) {
            var b = D.box(parts, p.code);
            if (b.none) return '<details class="svy-sheetd"' + (o.fold ? '' : ' open') + '><summary>' + esc(partName(p)) + ' — 작성 대상 없음</summary><div class="pdf-paper pdf-doc svy-paper"><div class="pdf-title">' + esc((p.label ? '[' + p.label + '] ' : '') + p.title) + '</div><p>부 서 명 : ' + esc(D.deptName(d)) + '</p><p>작성 대상 없음 — ' + esc(b.none.reason) + '</p></div></details>';
            return D.unitsOf(p, parts).map(function (u) { var n = D.unitName(p, u); return '<details class="svy-sheetd"' + (o.fold ? '' : ' open') + '><summary>' + esc(partName(p) + (n ? ' · ' + n : '')) + '</summary>' + sheet(f, p, u, d, r) + '</details>'; }).join('');
        }).join('');
    }
    function blankPaper(f) { return D.liveParts(f, 'dept').map(function (p) { return sheet(f, p, null, '', null, true); }).join(''); }
    function paperOpen() { V.openModal('점검표 — ' + esc(D.deptName(X.dept)), '<div id="svy-sheet-m">' + (paper(X.f, X.dept, { draft: true }) || '') + '</div>', btn('닫기', 'DYV2.closeModal()', 'btn-primary'), { variant: 'wide', headHtml: btn('PDF 저장 / 인쇄', "SVY.print('svy-sheet-m')", 'btn-sm btn-outline') }); }
    /* 인쇄 — 지면만 body 바로 아래로 복사해 그것만 찍는다. 접힌 서식도 모두 펼친다 */
    function print(id) {
        var src = $(id || 'svy-sheet'); if (!src) return;
        var box = doc.createElement('div'); box.id = 'svy-print'; box.innerHTML = src.innerHTML;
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
        D.reset();
        try { Object.keys(sessionStorage).forEach(function (k) { if (k.indexOf('dy-svy-pos|') === 0) sessionStorage.removeItem(k); }); } catch (e) {}
        V.closeModal(); location.href = 'sbm-survey.html';
    }

    var SVY = global.SVY = {
        init: init, nav: nav, openForm: openForm, tab: tab, createOpen: createOpen, createSync: createSync, createGo: createGo,
        part: part, itemOpen: itemOpen, itemText: itemText, setItem: setItem, addItem: addItem, delItem: delItem, moveItem: moveItem,
        secOpen: secOpen, secText: secText, setSec: setSec, addSec: addSec, delSec: delSec, moveSec: moveSec, partTitle: partTitle, partText: partText, setPart: setPart, addPart: addPart, delPart: delPart,
        distSel: distSel, distTog: distTog, distCap: distCap, distEdit: distEdit, distSave: distSave, draftStart: draftStart, draft: draft, dropDraft: dropDraft,
        st: st, by: by, stat: stat, missOnly: missOnly, allMiss: allMiss, jump: jump, excel: excel, remindAsk: remindAsk, remindGo: remindGo, closeOpen: closeOpen, closeAsk: closeAsk, closeGo: closeGo,
        ans: ans, txt: txt, same: same, delFile: delFile, unitEdit: unitEdit, unitSave: unitSave, unitDel: unitDel, unitDelGo: unitDelGo, con: con, none: none, noneText: noneText, copyAsk: copyAsk, copyGo: copyGo,
        submitAsk: submitAsk, submitGo: submitGo, beginEdit: beginEdit, dropEdit: dropEdit, unsubmitAsk: unsubmitAsk, unsubmitGo: unsubmitGo,
        ret: ret, retGo: retGo, approve: approve, ownerDone: ownerDone, ownerReopen: ownerReopen, paperOpen: paperOpen, print: print, resetDemo: resetDemo, doReset: doReset
    };
})(window);
