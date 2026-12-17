/* =====================================================================
   rsk-imp-cards.js · 개선조치 상세 카드 (전역 IMPCARD)
   · 정기평가 부서 상세(rsk-list)와 수시평가 조치 상세(rsk-occ)가 **같은 화면**을 쓴다.
     화면마다 카드를 다시 짜면 한쪽만 고쳐지고 다른 쪽이 조용히 뒤처진다 (CLAUDE.md §7).
   · 표가 아니라 카드인 이유: 건마다 개선 전·후 사진이 붙어 6열 표로는 좁은 폭에서
     못 읽고, 전·후 '대조'가 표의 한 칸으로 묻힌다.
   · 사진 확대는 카드 안 인라인 (모달 적층 금지, §1).
   ===================================================================== */
(function (global) {
    'use strict';

    var V = function () { return global.DYV2; };
    var D = function () { return global.DYRSK; };
    function esc(s) { return V().esc(String(s == null ? '' : s)); }
    function basisHtml(h) {
        var b = h && h.basis;
        if (!b) return '';   /* 근거는 선택 항목 — 없으면 자리 자체를 만들지 않는다 */
        return global.DYLAW ? DYLAW.basisChip(b) : '<span class="law-basis-plain">' + esc(b) + '</span>';
    }
    function fmtSize(n) {
        if (!n && n !== 0) return '';
        return n < 1048576 ? (n / 1024).toFixed(0) + 'KB' : (n / 1048576).toFixed(1) + 'MB';
    }

    /* CTX — 열려 있는 상세 {key, title, metaHtml, noteHtml, items(), canRemind, onRemind}
       filter/open 은 재렌더 사이에 유지되어야 하는 화면 상태다. */
    var CTX = null;

    /* 사진 배열 — 신규는 객체(썸네일 보유), 옛 데이터는 파일명 문자열/불리언이다.
       옛 값도 '있었다'는 사실은 남기고 미리보기만 없다고 밝힌다. */
    function photoItems(m, kind) {
        var arr = (kind === 'before' ? m.before_photos : m.after_photos) || [];
        if (arr.length) return arr;
        var legacy = kind === 'before' ? m.before_photo : m.after_photo;
        if (typeof legacy === 'string' && legacy.trim()) {
            return legacy.split(',').map(function (s) { return { name: s.trim() }; });
        }
        if (legacy === true) return [{ name: '(파일명 미기록)' }];
        return [];
    }
    function impStatus(m, overdue) {
        if (m.status === 'DONE') return '완료';
        return overdue ? '기한초과' : (m.status === 'IN_PROGRESS' ? '진행중' : '예정');
    }

    function shotHtml(m, kind, f, n) {
        var src = f.thumb || f.url;
        var key = m.id + ':' + kind + ':' + n;
        var sel = CTX && CTX.open === key;
        /* 볼 수 없는 첨부(옛 시드·비이미지)는 버튼으로 만들지 않는다 —
           눌러도 아무 일이 없는 버튼은 없는 기능을 약속하는 것이다. */
        if (!src) {
            return '<span class="rl-imp-shot is-plain" title="' + esc(f.name) + '">' +
                '<span class="rl-imp-shot-x">미리보기 없음</span></span>';
        }
        return '<button type="button" class="rl-imp-shot' + (sel ? ' is-open' : '') + '"' +
            ' onclick="IMPCARD.shot(\'' + esc(key) + '\')" aria-expanded="' + (sel ? 'true' : 'false') + '"' +
            ' aria-label="' + esc(f.name) + ' 크게 보기"><img src="' + esc(src) + '" alt=""></button>';
    }
    function shotViewHtml(m) {
        if (!CTX || !CTX.open || CTX.open.indexOf(m.id + ':') !== 0) return '';
        var p = CTX.open.split(':');
        var f = (photoItems(m, p[1]) || [])[Number(p[2])];
        var full = f && (f.url || f.thumb);
        if (!full) return '';
        var dim = f.w && f.h ? f.w + '×' + f.h + 'px · ' : '';
        return '<figure class="rl-imp-view">' +
            '<img src="' + esc(full) + '" alt="' + esc(f.name) + '"' +
                (f.thumb && f.thumb !== full ? ' onerror="this.onerror=null;this.src=\'' + esc(f.thumb) + '\'"' : '') + '>' +
            '<figcaption><b>' + (p[1] === 'before' ? '개선 전' : '개선 후') + '</b> ' + esc(f.name) +
                '<span class="rl-imp-view-meta">' + dim + (f.size ? fmtSize(f.size) : '') + '</span>' +
                '<button type="button" class="btn btn-outline btn-sm" onclick="IMPCARD.shot(\'\')">닫기</button>' +
            '</figcaption></figure>';
    }
    function sideHtml(m, kind) {
        var items = photoItems(m, kind);
        var lab = kind === 'before' ? '개선 전' : '개선 후';
        var body = items.length
            ? '<div class="rl-imp-shots">' + items.map(function (f, n) { return shotHtml(m, kind, f, n); }).join('') + '</div>'
            : '<div class="rl-imp-shots"><span class="rl-imp-shot is-empty">' +
                  '<span class="rl-imp-shot-x">' + (kind === 'after' ? '미제출' : '없음') + '</span></span></div>';
        return '<div class="rl-imp-side' + (kind === 'after' && !items.length ? ' is-missing' : '') + '">' +
            '<div class="rl-imp-side-lab">' + lab +
                (items.length > 1 ? ' <span class="rl-imp-side-n">' + items.length + '장</span>' : '') + '</div>' +
            body + '</div>';
    }
    /* 전·후 둘 다 없으면 빈 상자 두 개로 200px 를 낭비하지 않는다 — 한 줄로 사실만 말한다 */
    function pairHtml(m) {
        var b = photoItems(m, 'before').length, a = photoItems(m, 'after').length;
        /* 완료 전 건은 «사진이 없다»가 결함이 아니다 — 사진은 [완료 처리]에서 받는다(2026-11-16 작성표 사진 열 걷음).
           오류처럼 읽히지 않게 다음에 할 일을 말한다. 완료됐는데 사진이 없는 옛 기록만 «없음»으로 드러낸다. */
        if (!b && !a) return m.status === 'DONE'
            ? '<p class="rl-imp-nopair">증빙 사진 없음 — 개선 전·후 모두 미제출</p>'
            : '<p class="file-hint" style="margin:6px 0;">개선 후 사진은 완료 처리 때 올립니다</p>';
        return '<div class="rl-imp-pair">' + sideHtml(m, 'before') + sideHtml(m, 'after') + '</div>';
    }
    function impCard(m, no) {
        var overdue = D().isOverdue(m);
        var lbl = impStatus(m, overdue);
        var sig = m.signature || {};
        var basis = m.hazard && m.hazard.basis;
        var meta = [];
        /* 시설물 — 조치하러 갈 대상을 담당자가 알아야 개선 전·후 사진을 찍으러 간다.
           **미지정만** 줄을 만들지 않는다. '해당 없음'은 앞 단계에서 확인이 끝난 결과라
           그대로 보여 준다(판정은 D().facilLabel() 한 곳). */
        var facil = D().facilLabel ? D().facilLabel(m) : '';
        if (facil) meta.push('<span>시설물 <b>' + esc(facil) + '</b></span>');
        if (m.hazard && m.hazard.category) meta.push('<span>분류 <b>' + esc(m.hazard.category) + '</b></span>');
        meta.push('<span>담당자 <b>' + (m.assigned_to ? esc(m.assigned_to) : '미지정') + '</b></span>');
        /* 기한이 없는 건은 '-' 로 뭉개지 않는다 — 수시평가는 조치기한이 선택이라 실제로 생긴다.
           '-' 는 값이 비었다는 뜻으로도 읽혀 확인이 필요한 상태라는 사실이 묻힌다. */
        var dueTxt = m.due || m.due_date;
        meta.push('<span>기한 <b class="' + (overdue ? 'rl-overdue' : '') + '">' + (dueTxt ? esc(dueTxt) : '미지정') + '</b></span>');
        /* 담당자·기한 변경 — **권한이 두 갈래다** (발주처 2026-08-06)
             담당자 = 그 부서가 정한다. 재난안전과가 남의 부서 누가 할지 지정하는 것은
                     월권이고, 실제로 누가 적임인지도 그 부서가 안다.
             기한   = 주관부서가 정한다. 부서가 스스로 미루면 관리가 무너진다.
           완료된 건은 어느 쪽도 바꾸지 않는다(끝난 일을 고치는 건 기록 조작이다). */
        if (amendKind(m) && m.status !== 'DONE') {
            meta.push('<button type="button" class="rl-imp-amend" onclick="IMPCARD.amendOpen(\'' + esc(m.id) + '\')">' +
                amendLabel(m) + '</button>');
        }
        if (amendLogHtml(m)) meta.push(amendLogHtml(m));
        return '<article class="rl-imp-card' + (overdue ? ' is-overdue' : '') + '">' +
            '<header class="rl-imp-card-head">' +
                '<span class="rl-imp-no">' + no + '</span>' +
                '<h4 class="rl-imp-title">' + esc((m.hazard && m.hazard.name) || m.hazard_risk_factor || '-') + '</h4>' +
                '<span class="chip-status ' + V().toneOf(lbl) + ' chip-sm">' + lbl + '</span>' +
            '</header>' +
            '<p class="rl-imp-metaline">' + meta.join('') + '</p>' +
            (basis ? '<p class="rl-imp-basis">' + basisHtml(m.hazard) + '</p>' : '') +
            '<p class="rl-imp-action">' + esc(m.description || m.action || '-') + '</p>' +
            pairHtml(m) +
            shotViewHtml(m) +
            confirmBar(m) +
            '<footer class="rl-imp-foot">' +
                (m.status === 'DONE'
                    ? '<span class="rl-imp-done">완료 ' + esc(m.completed_date || '-') +
                          (sig.by ? ' · 전자서명 <b>' + esc(sig.by) + '</b>' : '') + '</span>' +
                      (m.action_content ? '<span class="rl-imp-donetxt">' + esc(m.action_content) + '</span>' : '')
                    : '<span class="rl-imp-todo">' + (photoItems(m, 'after').length
                          ? '개선 후 사진 제출됨 — 완료 확인 대기'
                          : '완료 처리 전 — 기한 ' + esc(m.due || m.due_date || '-')) + '</span>') +
                (overdue && CTX.canRemind && CTX.onRemind
                    ? '<button type="button" class="btn btn-outline btn-sm rl-imp-remind" onclick="' +
                          esc(CTX.onRemind) + '(\'' + m.id + '\')">재촉</button>'
                    : '') +
            '</footer>' +
        '</article>';
    }

    /* ===== 조치 완료 확인 (재난안전과) =====
     * 부서가 올린 증빙을 실제로 열어보고 확인/반려한다. 이 단계가 없으면 부서의
     * 자기 선언이 곧 평가 완료가 된다. 새 모달을 띄우지 않고 카드 안에서 펼친다(§1). */
    function cfmState(m) {
        try { return D().confirmState(m); } catch (e) { return ''; }
    }
    function cfmInfo(m) {
        try { return D().confirmOf(m); } catch (e) { return { state: 'WAIT', round: 1 }; }
    }
    function confirmBar(m) {
        /* 미완료 건 — **그 부서 담당자면 여기서 바로 완료 처리한다.**
           종전에는 완료 등록 경로가 '내 할일' 하나뿐이라, 위험성평가 화면에서
           개선조치를 보다가 처리하려면 화면을 옮겨야 했다(발주처 지적).
           MYWORK 이 있는 화면(내 할일)에서는 그 화면의 버튼이 이미 하므로 중복을 피한다. */
        if (m.status !== 'DONE') {
            if (canComplete(m) && global.MYWORK && global.MYWORK.complete
                && !/my-work\.html$/.test(location.pathname)) {
                return '<div class="rl-imp-doact">' +
                    '<button type="button" class="btn btn-primary btn-sm"' +
                    ' onclick="MYWORK.completeFrom(\'' + esc(m.id) + '\')">완료 처리</button>' +
                    '<span class="rl-imp-doact-note">조치를 마쳤으면 개선 후 사진 · 완료일 · 서명을 올립니다.</span>' +
                '</div>';
            }
            return '';
        }
        var st = cfmState(m); if (!st) return '';
        var c = cfmInfo(m);
        var locked = global.DYRSKDOC && m.assessment_id ? DYRSKDOC.lockOf(m.assessment_id) : null;
        var out = '';

        /* 반려 배너 — 담당자·확인자 양쪽 화면에 상시 뜬다. 무엇을 왜 다시 해야 하는지가
           도착하지 않으면 반려가 작동하지 않는다. */
        if (st === 'RETURNED') {
            out += '<div class="rl-imp-return" role="note">' +
                '<b>확인 반려</b> · ' + esc(c.at || '') + ' · ' + esc(c.by || '재난안전과') +
                (c.round > 1 ? ' <span class="rl-imp-round">' + c.round + '회차 제출</span>' : '') +
                '<p>' + esc(c.reason || '') + '</p>' +
                '<span class="rl-imp-return-how">담당자가 <b>완료 처리</b>를 다시 하면 확인 대기로 돌아갑니다.</span>' +
            '</div>';
            /* 그 부서 담당자면 **이 카드에서 바로** 다시 제출한다 — 안내만 하고 수단을 내지 않으면
               담당자는 내 할일로 옮겨 가야 했다. 내 할일과 같은 [재제출] 이름·같은 완료 창을 쓴다.
               MYWORK 이 있는 화면(내 할일)에서는 그 화면의 버튼이 이미 하므로 중복을 피한다. */
            if (canComplete(m) && global.MYWORK && global.MYWORK.complete
                && !/my-work\.html$/.test(location.pathname)) {
                out += '<div class="rl-imp-doact">' +
                    '<button type="button" class="btn btn-primary btn-sm"' +
                    ' onclick="MYWORK.completeFrom(\'' + esc(m.id) + '\')">재제출</button>' +
                    '<span class="rl-imp-doact-note">반려 사유를 반영해 증빙을 보완하고 다시 제출합니다.</span>' +
                '</div>';
            }
        } else if (st === 'OK') {
            out += '<div class="rl-imp-cfm-ok">확인 ' + esc(c.at || '') + ' · ' + esc(c.by || '재난안전과') +
                (c.round > 1 ? ' <span class="rl-imp-round">' + c.round + '회차 제출분</span>' : '') + '</div>';
        }

        if (!CTX.canConfirm) return out;

        if (locked) {
            out += '<div class="rl-imp-cfm-lock">🔒 결과 공문을 보냈습니다(' + esc(locked) + ') — 확인 결과를 변경할 수 없습니다.</div>';
            return out;
        }
        if (st === 'OK') {
            out += '<div class="rl-imp-cfm-acts">' +
                '<button type="button" class="btn btn-outline btn-sm" onclick="IMPCARD.cfmCancel(\'' + esc(m.id) + '\')">확인 취소</button>' +
            '</div>';
            return out;
        }
        /* 확인 대기 · 반려 상태 — 인라인 패널 토글 */
        var openNow = CTX.cfmOpen === m.id;
        out += '<div class="rl-imp-cfm-acts">' +
            '<button type="button" class="btn btn-primary btn-sm" onclick="IMPCARD.cfmToggle(\'' + esc(m.id) + '\')"' +
            ' aria-expanded="' + (openNow ? 'true' : 'false') + '">' +
            (openNow ? '확인 닫기' : (st === 'RETURNED' ? '재확인' : '완료 확인')) + '</button>' +
        '</div>';
        if (openNow) out += confirmPanel(m);
        return out;
    }
    function confirmPanel(m) {
        var before = photoItems(m, 'before').length, after = photoItems(m, 'after').length;
        var sig = m.signature || {};
        var c = cfmInfo(m);
        var showReturn = CTX.cfmReturn === m.id;
        /* 재제출 건이면 직전 파일명과 같은지 알려 준다 — 막지는 않는다(같은 이름으로
           재촬영했을 수 있다). 확인자가 판단할 재료만 준다. */
        var sameName = '';
        if (c.round > 1 && (m.after_photos || []).length) {
            sameName = '<p class="rl-imp-cfm-warn">재제출 건입니다 — 개선 후 사진이 실제로 교체되었는지 확인하세요.</p>';
        }
        return '<div class="rl-imp-cfm">' +
            '<div class="rl-imp-cfm-head"><b>완료 확인</b> <span class="rl-imp-cfm-sub">증빙을 열어 본 뒤 확인하거나 반려합니다.</span></div>' +
            '<ul class="rl-imp-cfm-list">' +
                '<li>개선 전 <b>' + before + '장</b> · 개선 후 <b>' + after + '장</b></li>' +
                '<li>완료일 <b>' + esc(m.completed_date || '-') + '</b>' +
                    (sig.by ? ' · 전자서명 <b>' + esc(sig.by) + '</b>' : '') + '</li>' +
                (m.action_content ? '<li>조치 내용 ' + esc(m.action_content) + '</li>' : '') +
            '</ul>' + sameName +
            '<label class="rl-imp-cfm-ck"><input type="checkbox" id="cfmck-' + esc(m.id) + '"' +
                ' onchange="IMPCARD.cfmCk(\'' + esc(m.id) + '\')">' +
                '<span>개선 전·후 사진과 조치 내용을 <b>열람했습니다</b></span></label>' +
            (showReturn
                ? '<div class="rl-imp-cfm-rj"><label class="form-label" for="cfmrj-' + esc(m.id) + '">반려 사유 <span class="rskdoc-req">*</span></label>' +
                  '<textarea class="form-textarea" id="cfmrj-' + esc(m.id) + '" rows="2" placeholder="무엇을 다시 해야 하는지 적으세요"></textarea>' +
                  '<div class="rl-imp-cfm-btns">' +
                    '<button type="button" class="btn btn-secondary btn-sm" onclick="IMPCARD.cfmReturnCancel()">취소</button>' +
                    '<button type="button" class="btn btn-primary btn-sm" onclick="IMPCARD.cfmDoReturn(\'' + esc(m.id) + '\')">반려</button>' +
                  '</div></div>'
                : '<div class="rl-imp-cfm-btns">' +
                    '<button type="button" class="btn btn-outline btn-sm" onclick="IMPCARD.cfmReturnOpen(\'' + esc(m.id) + '\')">반려</button>' +
                    '<button type="button" class="btn btn-primary btn-sm" id="cfmok-' + esc(m.id) + '" disabled' +
                        ' onclick="IMPCARD.cfmDo(\'' + esc(m.id) + '\')">확인</button>' +
                  '</div>') +
        '</div>';
    }
    function cfmToggle(id) { CTX.cfmOpen = (CTX.cfmOpen === id) ? '' : id; CTX.cfmReturn = ''; render(); }
    /* 체크박스는 재렌더 없이 버튼만 켠다 — 재렌더하면 방금 누른 체크가 날아간다 */
    function cfmCk(id) {
        var ck = document.getElementById('cfmck-' + id), btn = document.getElementById('cfmok-' + id);
        if (ck && btn) btn.disabled = !ck.checked;
    }
    function cfmReturnOpen(id) { CTX.cfmReturn = id; render(); }
    function cfmReturnCancel() { CTX.cfmReturn = ''; render(); }
    function who() {
        var p = global.DYROLE && global.DYROLE.current ? global.DYROLE.current() : null;
        return p ? p.name : '재난안전과';
    }
    /* ===== 완료 확인·반려·확인 취소 가드 (2026-09-28 권한별 QA §6-1) =====
     * 확인자는 주관부서(재난안전과) **담당자**다 — rsk-list canManage() 와 같은 식이다.
     * CTX.canConfirm 은 «이 카드에서 확인을 하는가»(수시평가 카드는 끈다)일 뿐이고, 카드는
     * 전역 호출(IMPCARD.open)로 누구나 열 수 있으므로 **사람**을 따로 본다. 데이터 계층
     * (DYRSK.confirmImprovement 등)은 역할을 보지 않아, 종전에는 부서 담당자가 콘솔로 자기
     * 조치를 «확인»할 수 있었다. 공문이 올라간 뒤에는 확인 결과를 바꾸지 않는다(잠금 판정은
     * DYRSKDOC.lockOf 한 곳 — 카드가 버튼을 감추는 조건과 같다). */
    function canConfirmRole() {
        var R = global.DYROLE;
        if (!R || !R.canAct) return true;               /* 롤 스위처 없는 환경은 종전대로 */
        return R.canAct(R.OWNER_DEPT);
    }
    function cfmGate(id) {
        if (!CTX || !CTX.canConfirm || !canConfirmRole()) {
            V().toast('완료 확인·반려는 주관부서(재난안전과) 담당자가 합니다.');
            return null;
        }
        var m = D().improvementOf(id); if (!m) return null;
        var locked = global.DYRSKDOC && m.assessment_id ? DYRSKDOC.lockOf(m.assessment_id) : null;
        if (locked) { V().toast('결과 공문을 보냈습니다(' + locked + ') — 확인 결과를 변경할 수 없습니다.'); return null; }
        return m;
    }
    function cfmDo(id) {
        if (!cfmGate(id)) return;
        var r = D().confirmImprovement(id, who());
        if (r && r.error) { V().toast(r.error); return; }
        CTX.cfmOpen = ''; CTX.cfmReturn = '';
        V().toast('조치 완료 확인');
        render(); bubble();
    }
    function cfmDoReturn(id) {
        if (!cfmGate(id)) return;
        var el = document.getElementById('cfmrj-' + id);
        var r = D().returnImprovement(id, who(), (el && el.value) || '');
        if (r && r.error) { V().toast(r.error); return; }
        CTX.cfmOpen = ''; CTX.cfmReturn = '';
        V().toast('반려 — 담당자 화면에 사유가 전달됩니다');
        render(); bubble();
    }
    function cfmCancel(id) {
        if (!cfmGate(id)) return;
        var r = D().cancelConfirm(id, who());
        if (r && r.error) { V().toast(r.error); return; }
        V().toast('확인 취소 — 확인 대기로 되돌렸습니다');
        render(); bubble();
    }
    /* 바깥 화면(목록·배너)도 함께 갱신 */
    function bubble() { if (global.DYRSKDOC) DYRSKDOC.registerRefresh && null; if (typeof CTX.onChange === 'function') CTX.onChange(); }

    /* ===== 공개 API =====
     * open(opts) — opts: {key, title, metaHtml, noteHtml, emptyHtml, items(fn|array),
     *                     canRemind, onRemind('전역함수경로')}
     *   items 는 함수로 넘기면 재렌더마다 다시 읽는다(완료 처리 후 즉시 반영). */

    /* ===== 완료 권한 — 수정(기한 변경) 권한과 **다른 축**이다 (MUST, 2026-08-14) =====
     * 조치 결과를 적고 서명하는 것은 **그 조치를 맡은 부서 담당자 본인**이다.
     * 종전에는 amendKind(m) === 'owner' 로 완료 버튼을 판정해 두 가지가 어긋났다.
     *   ① 주관부서(재난안전과) 담당자는 자기 부서 조치에도 'both' 가 나와 **완료 버튼이 없었다**.
     *   ② 목록의 CTA(수시평가 [조치 상세 · 완료 처리])는 권한과 무관하게 떠서,
     *      남의 부서 조치를 열면 약속한 버튼이 카드 안에 없었다.
     * 판정은 여기 하나이고 목록 버튼과 카드가 같이 본다. my-work canAct() 와 같은 기준이다
     * (남의 이름으로 완료를 찍는 것은 기록 위조다). */
    function canComplete(m) {
        /* **할 일인지는 DYRSK.needsAction 한 곳에서** 판정한다(CLAUDE.md §4-3 MUST).
           반려 건은 설계상 status 가 DONE 으로 남지만 담당자가 다시 제출해야 한다. 종전에는
           status==='DONE' 이면 false 라, 정기평가 진행 카드의 [개선조치 완료 처리]가 연 부서
           상세에 반려 건 재제출 수단이 없었다 — 막다른 길(2026-09-28 권한별 QA §6-2). */
        if (!m) return false;
        if (D().needsAction ? !D().needsAction(m) : m.status === 'DONE') return false;
        var R = global.DYROLE;
        if (!R || !R.current) return true;                /* 롤 스위처 없는 환경은 종전대로 */
        var p = R.current();
        if (!p || p.tier !== 'staff') return false;       /* 관리·감독은 조회 */
        return !!p.deptId && p.deptId === m.dept_id;      /* 그 조치를 맡은 부서 담당자 */
    }
    /* '' 권한 없음 | 'owner' 담당자만(그 부서) | 'both' 담당자+기한(주관부서) */
    function amendKind(m) {
        var R = global.DYROLE;
        if (!R || !R.current) return 'both';
        var p = R.current();
        if (!p || p.tier !== 'staff') return '';          /* 관리·감독은 조회 */
        if (p.deptId === R.OWNER_DEPT) return 'both';     /* 재난안전과 담당자 */
        return (p.deptId && p.deptId === m.dept_id) ? 'owner' : '';
    }

    /* 부서의 기한 연장 (2026-11-11 2차 교육 반영안 ⑦ «필요 시 기한 연장») —
     * 정기평가 개선조치는 그 부서 담당자가 **늦추는 쪽으로만** 직접 바꾼다. 사유는 필수이고
     * 이력에 남으며 재난안전과에 알림이 간다. 당기는 것·수시평가 건은 종전대로 주관부서 몫이다. */
    /* 담당자·기한 변경 버튼 이름 — 카드와 내 할일이 같은 이름을 쓴다(가이드가 한 이름으로 안내한다) */
    function amendLabel(m) {
        return amendKind(m) === 'owner' ? (canExtend(m) ? '담당자 지정 · 기한 연장' : '담당자 지정') : '변경';
    }
    function canExtend(m) {
        return amendKind(m) === 'owner' && m.source_type === 'risk_assessment' && !!m.assessment_id && m.status !== 'DONE';
    }
    /* 변경 이력 — 기한이 밀린 사실은 그 자리에 남아 있어야 관리 수단이 된다 */
    function amendLogHtml(m) {
        var logs = (m.history || []).filter(function (h) { return h.type === 'AMEND'; });
        if (!logs.length) return '';
        var last = logs[logs.length - 1];
        return '<span class="rl-imp-amendlog" title="' + esc(logs.map(function (h) { return h.at + ' ' + h.memo; }).join('\n')) + '">' +
            '변경 ' + logs.length + '회 · 최근 ' + esc(last.memo.split(' — 사유')[0]) + '</span>';
    }
    function amendOpen(id) {
        var m = D().improvementOf(id); if (!m) return;
        var kind = amendKind(m);
        if (!kind) { V().toast('이 개선조치를 변경할 권한이 없습니다.'); return; }
        /* 완료된 건은 어느 쪽도 바꾸지 않는다 — 카드가 [변경]을 내지 않는 조건과 같다 */
        if (m.status === 'DONE') { V().toast('완료된 개선조치는 담당자·기한을 바꾸지 않습니다.'); return; }
        AMEND = id;
        V().openModal(kind === 'both' ? '담당자 · 기한 변경' : (canExtend(m) ? '담당자 지정 · 기한 연장' : '담당자 지정'),
            '<p style="font-size:var(--fs-13);margin:0 0 4px;"><b>' +
                esc((m.hazard && m.hazard.name) || m.hazard_risk_factor || '-') + '</b></p>' +
            '<p class="file-hint">' +
                (kind === 'both'
                    ? '바꾼 내용과 사유가 이력에 남습니다.'
                    /* 부서 계정 안내는 할 일만 — 우리 부서 사람 중에서 고른다(운영 T29, 2026-11-04) */
                    : '우리 부서 구성원 중에서 담당자를 고릅니다. 바꾼 내용과 사유가 이력에 남습니다.') +
                (m.assigned_to ? ' <b>사유 없이는 저장되지 않습니다.</b>' : ' 처음 지정할 때는 사유를 비워 두어도 됩니다 — 바꾸거나 기한을 늦출 때만 적습니다.') + '</p>' +
            '<div class="rl-modal-row" style="margin-top:10px;">' +
                '<label class="form-label" for="imp-am-owner">담당자</label>' +
                '<div class="orgpick-field" id="imp-am-field"><div style="display:flex;gap:8px;align-items:center;">' +
                    '<input type="text" class="form-input" id="imp-am-owner" readonly placeholder="조직도에서 선택"' +
                        ' style="flex:1;background:var(--gray-50);" value="' + esc(m.assigned_to || '') + '">' +
                    /* 후보는 그 개선조치 부서 사람만(A-19) — 다른 부서 사람은 조회 범위 밖이라 그 건을 열 수 없다 */
                    '<button type="button" class="btn btn-outline" onclick="ORGPICK.toggle(\'imp-am-field\',\'member\',\'IMPCARD.amendPick\',{rootId:\'' + esc(m.dept_id) + '\'})">조직도</button>' +
                '</div></div></div>' +
            (kind === 'both' || canExtend(m)
                ? '<div class="rl-modal-row"><label class="form-label" for="imp-am-due">' + (kind === 'both' ? '기한' : '기한 연장') + '</label>' +
                    '<input type="date" class="form-input" id="imp-am-due" value="' + esc(m.due || m.due_date || '') + '"' +
                        ' min="' + esc(kind === 'both' ? V().today() : (m.due || m.due_date || '')) + '"' + ' style="max-width:200px;">' +
                    (kind === 'both' ? '' : '<p class="file-hint">기한 안에 마치지 못하면 늦출 수 있습니다. 재난안전과에 알림이 갑니다.</p>') + '</div>'
                /* 부서는 기한을 못 바꾼다 — 왜 없는지 밝히지 않으면 '기능이 빠졌다'로 읽힌다 */
                : '<div class="rl-modal-row"><label class="form-label">기한</label>' +
                    '<div><b>' + esc(m.due || m.due_date || '-') + '</b>' +
                    '<p class="file-hint">기한 변경은 주관부서(재난안전과)에 요청하세요.</p></div></div>') +
            '<div class="rl-modal-row"><label class="form-label" for="imp-am-why">' + (m.assigned_to ? '변경 사유 <span style="color:var(--status-danger-fg)">*</span>' : '사유 <span style="font-weight:400;color:var(--text-gray);">(기한을 늦출 때만 필수)</span>') + '</label>' +
                '<textarea class="form-textarea" id="imp-am-why" rows="2" placeholder="' + (m.assigned_to ? '예: 담당자 인사이동 · 자재 수급 지연으로 2주 연장' : '예: 자재 수급 지연으로 2주 연장') + '"></textarea></div>',
            '<button type="button" class="btn btn-secondary" onclick="DYV2.closeModal()">취소</button>' +
            '<button type="button" class="btn btn-primary" onclick="IMPCARD.amendSave()">저장</button>');
    }
    function amendPick(label) { var el = document.getElementById('imp-am-owner'); if (el) el.value = label; }
    function amendSave() {
        if (!AMEND) return;
        var g = function (id) { var e = document.getElementById(id); return e ? e.value : ''; };
        var why = String(g('imp-am-why') || '').trim();
        /* 처음 담당자를 정하는 것은 «변경»이 아니다 — 사유를 받지 않는다(2026-11-16 사용성 검증: 처음 지정인데
           «변경 사유를 입력하세요»로 거절됐다). 담당자를 바꾸거나 기한을 늦출 때만 사유가 필요하다. */
        var mm0 = D().improvementOf(AMEND);
        var firstAssign = mm0 && !String(mm0.assigned_to || '').trim() && !(g('imp-am-due') && g('imp-am-due') !== (mm0.due || mm0.due_date || ''));
        if (!why && firstAssign && String(g('imp-am-owner') || '').trim()) why = '담당자 지정';
        if (!why) { V().toast('변경 사유를 입력하세요.'); var w = document.getElementById('imp-am-why'); if (w) w.focus(); return; }
        var by = (global.DYROLE && global.DYROLE.current && global.DYROLE.current().name) || '';
        var mm = D().improvementOf(AMEND);
        /* 저장에도 여는 쪽과 같은 판정 — 창을 연 뒤 완료됐거나 권한이 바뀐 경우까지 막는다 */
        if (!mm || !amendKind(mm) || mm.status === 'DONE') {
            AMEND = null; V().closeModal();
            V().toast(mm && mm.status === 'DONE' ? '완료된 개선조치는 담당자·기한을 바꾸지 않습니다.' : '이 개선조치를 변경할 권한이 없습니다.');
            return;
        }
        var owner = g('imp-am-owner').trim();
        /* 다른 부서 사람은 저장하지 않는다(A-19) — 바꾸지 않은 옛 값은 그대로 둔다(기한만 고치는 경우) */
        if (owner !== String(mm.assigned_to || '').trim() && global.ORGPICK && !ORGPICK.memberInDept(owner, mm.dept_id)) {
            V().toast('담당자는 이 개선조치 부서(' + D().deptName(mm.dept_id) + ') 사람 중에서 고릅니다.');
            return;
        }
        var patch = { assigned_to: owner };
        /* 새로 정하는 기한은 오늘 이후여야 한다 — 지난 날짜로 바꾸면 저장하는 순간 기한 경과다.
           바꾸지 않은 옛 기한(이미 지난 기한 포함)은 그대로 둔다(담당자만 고치는 경우). */
        var od0 = mm.due || mm.due_date || '', nd0 = g('imp-am-due');
        if ((amendKind(mm) === 'both' || canExtend(mm)) && nd0 && nd0 !== od0 && nd0 < V().today()) {
            V().toast('기한은 오늘(' + V().today() + ') 이후로 정합니다.'); return;
        }
        /* 부서 담당자가 보낸 요청에 기한이 섞이지 않게 — 화면에 칸이 없어도 막는다 */
        if (amendKind(mm) === 'both') patch.due = g('imp-am-due');
        var extended = false;
        if (canExtend(mm)) {
            var nd = g('imp-am-due'), od = mm.due || mm.due_date || '';
            if (nd && nd !== od) {
                if (od && nd < od) { V().toast('기한은 늦추는 쪽으로만 바꿀 수 있습니다 — 앞당기려면 재난안전과에 요청하세요.'); return; }
                patch.due = nd; extended = true;
            }
        }
        var r = D().amendImprovement(AMEND, patch, why, by);
        AMEND = null;
        if (!r) { V().toast('변경하지 못했습니다.'); return; }
        /* 담당자를 정하거나 바꾸면 그 사람에게 알린다(본인 지정 제외 — notifyOwner 가 거른다) */
        if (owner && owner !== String(mm.assigned_to || '').trim() && D().notifyOwner) D().notifyOwner(r);
        if (extended && global.DYLayout && global.DYLayout.ntfPush) {
            var aa = D().assessmentOf(r.assessment_id) || {};
            global.DYLayout.ntfPush({
                cat: 'risk', catLabel: '위험성평가', toDept: (global.DYROLE && global.DYROLE.OWNER_DEPT) || 'safety', toTier: ['staff'],
                title: D().deptName(r.dept_id) + ' 개선조치 기한 연장 — ' + ((r.hazard && r.hazard.name) || '') + ' → ' + patch.due + ' (사유: ' + why + ')',
                href: global.DYRSK.asmtHref(aa.year ? aa : null, '&dept=' + r.dept_id), work: 'my-work.html'
            });
        }
        V().closeModal();
        if (CTX && CTX.onChange) { try { CTX.onChange(); } catch (e) {} }
        /* 카드 화면이 열려 있지 않은 곳(내 할일 목록)에서도 불린다 — 그때는 그 화면이
           스스로 다시 그린다. CTX 없이 render() 를 부르면 엉뚱한 것을 그린다. */
        if (CTX) render();
        else if (global.MYWORK && global.MYWORK.sync) { try { global.MYWORK.sync(); } catch (e) {} }
        /* 토스트는 **다시 그린 뒤** 띄운다 — sync() 가 제 안내로 덮어쓴다 */
        V().toast(patch.due !== undefined ? '담당자·기한 변경 · 이력에 남겼습니다' : '담당자 지정 · 이력에 남겼습니다');
    }

    function open(opts) {
        CTX = {
            key: opts.key || '', title: opts.title || '개선조치 상세',
            metaHtml: opts.metaHtml || '', noteHtml: opts.noteHtml || '',
            emptyHtml: opts.emptyHtml || '전달된 개선조치가 없습니다.',
            items: opts.items, canRemind: !!opts.canRemind, onRemind: opts.onRemind || '',
            /* 완료 확인 — **기본 false**. 수시평가 조치 상세는 확인 주체가 외부 용역
               안전관리자라 흐름이 다르므로 켜지 않는다. */
            canConfirm: !!opts.canConfirm, onChange: opts.onChange || null,
            /* groupByDept — 여러 부서 건을 한 화면에 모을 때(확인 대기 모아 보기) 부서별 묶음
               제목을 단다. 카드에는 부서가 찍히지 않아 묶지 않으면 어느 부서 건인지 모른다. */
            groupByDept: !!opts.groupByDept,
            filter: 'all', open: '', cfmOpen: '', cfmReturn: '', bulk: ''
        };
        render();
    }
    function itemsOf() {
        var it = CTX && CTX.items;
        return (typeof it === 'function' ? it() : it) || [];
    }
    function filter(f) { if (!CTX) return; CTX.filter = f; CTX.open = ''; render(); }

    /* ===== 일괄 확인 (기획확인 4차 회신 · 2026-10-06) =====
     * 확인은 **건마다 저장한다** — 확인자·확인일·회차가 건마다 남고, 부서 상태는 저장하지
     * 않고 그 부서 건들에서 파생한다. 화면은 부서 단위로 묶어 한 번에 누르게 할 뿐이다.
     * 대상은 그 부서의 «확인 대기»뿐이다 — 반려 건은 재제출을 기다리는 중이라 빼고, 공문이
     * 올라간 평가 건은 잠금 판정(DYRSKDOC.lockOf) 그대로 빠진다.
     * «증빙을 열어 본 뒤 확인»(SCR-RISK-001 §4-6)은 일괄에서도 같다 — 건마다 조치 내용·사진
     * 수·완료일·서명을 한 화면에 펼쳐 두고, 열람 체크를 해야 [확인]이 켜진다.
     * 반려는 일괄로 하지 않는다 — 사유가 건마다 달라야 담당자가 무엇을 다시 할지 안다.
     * 일괄 확인은 알림을 만들지 않는다(받는 사람이 할 일이 없다). */
    function canBulk() { return !!(CTX && CTX.canConfirm && canConfirmRole()); }
    function bulkTargets(deptId) {
        return itemsOf().filter(function (m) {
            if (m.status !== 'DONE' || cfmInfo(m).state !== 'WAIT') return false;
            if (deptId && m.dept_id !== deptId) return false;
            return !(global.DYRSKDOC && m.assessment_id && DYRSKDOC.lockOf(m.assessment_id));
        });
    }
    function bulkBtn(deptId, n) {
        if (!canBulk() || n < 2) return '';
        return '<button type="button" class="btn btn-outline btn-sm" onclick="IMPCARD.bulkOpen(\'' + esc(deptId || '') + '\')">' +
            '확인 대기 ' + n + '건 한 번에 확인</button>';
    }
    function bulkOpen(deptId) {
        if (!canBulk()) { V().toast('완료 확인·반려는 주관부서(재난안전과) 담당자가 합니다.'); return; }
        if (!CTX) return;
        CTX.bulk = deptId || '*'; CTX.cfmOpen = ''; CTX.cfmReturn = '';
        render();
    }
    function bulkClose() { if (!CTX) return; CTX.bulk = ''; render(); }
    /* 체크박스는 재렌더 없이 버튼만 켠다(cfmCk 와 같다) */
    function bulkCk() {
        var ck = document.getElementById('imp-bulk-ck'), btn = document.getElementById('imp-bulk-ok');
        if (ck && btn) btn.disabled = !ck.checked;
    }
    function bulkDo() {
        if (!CTX || !CTX.bulk) return;
        /* 저장에도 여는 쪽과 같은 판정 — 버튼만 감추면 전역 호출로 뚫린다 */
        if (!canBulk()) { V().toast('완료 확인·반려는 주관부서(재난안전과) 담당자가 합니다.'); return; }
        var ck = document.getElementById('imp-bulk-ck');
        if (!ck || !ck.checked) { V().toast('증빙을 열람했다는 확인란에 체크하세요.'); return; }
        var list = bulkTargets(CTX.bulk === '*' ? '' : CTX.bulk), ok = 0;
        list.forEach(function (m) {
            var r = D().confirmImprovement(m.id, who());
            if (!(r && r.error)) ok++;
        });
        CTX.bulk = '';
        render(); bubble();
        V().toast(ok + '건 확인 — 확인자·확인일이 건마다 기록됐습니다');
    }
    function bulkView() {
        var dep = CTX.bulk === '*' ? '' : CTX.bulk;
        var list = bulkTargets(dep);
        var held = itemsOf().filter(function (m) {
            return m.status === 'DONE' && cfmInfo(m).state === 'RETURNED' && (!dep || m.dept_id === dep);
        }).length;
        var scope = dep ? D().deptName(dep) : '전 부서';
        if (!list.length) {
            return '<div class="v2-empty">한 번에 확인할 «확인 대기» 건이 없습니다.</div>';
        }
        var rows = list.map(function (m, i) {
            var c = cfmInfo(m), sig = m.signature || {};
            return '<li>' +
                '<span class="rl-imp-bulk-no">' + (i + 1) + '</span>' +
                '<div class="rl-imp-bulk-main">' +
                    '<b>' + esc((m.hazard && m.hazard.name) || m.hazard_risk_factor || '-') + '</b>' +
                    (dep ? '' : ' <span class="rl-imp-bulk-dim">' + esc(D().deptName(m.dept_id)) + '</span>') +
                    '<p>' + esc(m.action_content || '조치 내용 없음') + '</p>' +
                    '<p class="rl-imp-bulk-dim">개선 전 ' + photoItems(m, 'before').length + '장 · 개선 후 ' +
                        photoItems(m, 'after').length + '장 · 완료일 ' + esc(m.completed_date || '-') +
                        (sig.by ? ' · 전자서명 ' + esc(sig.by) : '') +
                        (c.round > 1 ? ' · <b>재제출 ' + c.round + '회차</b> — 사진이 교체됐는지 보세요' : '') + '</p>' +
                '</div></li>';
        }).join('');
        return '<div class="rl-imp-bulk">' +
            '<p class="rl-imp-bulk-head"><b>' + esc(scope) + ' — 확인 대기 ' + list.length + '건</b></p>' +
            '<p class="file-hint">건마다 따로 확인한 것과 같은 기록(확인자·확인일)이 남습니다. ' +
                '반려는 건마다 사유를 달아 각 카드에서 합니다.' +
                (held ? ' 반려 후 재제출을 기다리는 ' + held + '건은 빠졌습니다.' : '') + '</p>' +
            '<ol class="rl-imp-bulk-list">' + rows + '</ol>' +
            '<label class="rl-imp-cfm-ck"><input type="checkbox" id="imp-bulk-ck" onchange="IMPCARD.bulkCk()">' +
                '<span>위 ' + list.length + '건의 조치 내용과 개선 전·후 사진을 <b>열람했습니다</b></span></label>' +
        '</div>';
    }
    function shot(key) { if (!CTX) return; CTX.open = (CTX.open === key) ? '' : key; render(); }

    function render() {
        if (!CTX) return;
        if (CTX.bulk) {
            var n = bulkTargets(CTX.bulk === '*' ? '' : CTX.bulk).length;
            V().openModal(CTX.title,
                '<div class="rl-imp-wrap">' + bulkView() + '</div>',
                '<button type="button" class="btn btn-secondary" onclick="IMPCARD.bulkClose()">← 목록으로</button>' +
                (n ? '<button type="button" class="btn btn-primary" id="imp-bulk-ok" disabled onclick="IMPCARD.bulkDo()">' + n + '건 확인</button>' : ''),
                { variant: 'wide' });
            return;
        }
        var all = itemsOf();
        var cnt = { all: all.length, over: 0, todo: 0, done: 0 };
        all.forEach(function (m) {
            if (m.status === 'DONE') cnt.done++;
            else { cnt.todo++; if (D().isOverdue(m)) cnt.over++; }
        });
        /* 급한 것부터 — 기한초과 → 미완료 → 완료. 건수가 많을수록 정렬이 곧 우선순위다. */
        var rank = function (m) { return m.status === 'DONE' ? 2 : (D().isOverdue(m) ? 0 : 1); };
        var list = all.filter(function (m) {
            if (CTX.filter === 'over') return m.status !== 'DONE' && D().isOverdue(m);
            if (CTX.filter === 'todo') return m.status !== 'DONE';
            if (CTX.filter === 'done') return m.status === 'DONE';
            return true;
        }).slice().sort(function (x, y) { return rank(x) - rank(y); });

        var pct = cnt.all ? Math.round(cnt.done / cnt.all * 100) : 0;
        var head =
            '<div class="rl-imp-sum">' +
                '<div class="rl-imp-sum-top">' +
                    '<b>개선조치 ' + cnt.all + '건</b>' +
                    '<span class="rl-imp-sum-rate">완료 ' + cnt.done + ' / ' + cnt.all + ' (' + pct + '%)</span>' +
                '</div>' +
                '<div class="progress" role="img" aria-label="완료율 ' + pct + '퍼센트">' +
                    '<div class="progress-bar green" style="width:' + pct + '%;"></div></div>' +
                (CTX.metaHtml ? '<div class="rl-imp-sum-meta">' + CTX.metaHtml + '</div>' : '') +
                singleDeptBulk(all) +
            '</div>';
        /* 필터는 건수가 적을 땐 소음이다 — 4건 이상일 때만 낸다 */
        var chip = function (k, lab, n, tone) {
            if (!n && k !== 'all') return '';
            return '<button type="button" class="rl-imp-fchip' + (CTX.filter === k ? ' is-on' : '') +
                (tone ? ' ' + tone : '') + '" onclick="IMPCARD.filter(\'' + k + '\')"' +
                (CTX.filter === k ? ' aria-current="true"' : '') + '>' + lab + ' <b>' + n + '</b></button>';
        };
        var filters = cnt.all >= 4
            ? '<div class="rl-imp-filters" role="group" aria-label="개선조치 상태 필터">' +
                  chip('all', '전체', cnt.all, '') + chip('over', '기한초과', cnt.over, 'is-danger') +
                  chip('todo', '미완료', cnt.todo, '') + chip('done', '완료', cnt.done, '') +
              '</div>'
            : '';
        var cards = list.length
            ? (CTX.groupByDept ? groupedCards(list)
                : '<div class="rl-imp-cards">' + list.map(function (m) { return impCard(m, all.indexOf(m) + 1); }).join('')   /* 번호는 작성 순서 그대로 — 완료하면 정렬은 바뀌어도 «1번»이 «2번»이 되지 않게(2026-11-16 사용성 검증) */ + '</div>')
            : '<div class="v2-empty">' + (cnt.all ? '이 조건에 해당하는 개선조치가 없습니다.' : CTX.emptyHtml) + '</div>';

        /* modal-wide 의 본문은 `display:flex; justify-content:center` 라 자식이 여럿이면
           가로로 흩어진다(문서 1장을 가운데 두려고 만든 규칙). 한 겹으로 싸서 넘긴다. */
        V().openModal(CTX.title,
            '<div class="rl-imp-wrap">' + head + filters + cards +
            (CTX.noteHtml ? '<p class="rl-imp-note">' + CTX.noteHtml + '</p>' : '') + '</div>',
            '<button type="button" class="btn btn-primary" onclick="DYV2.closeModal()">닫기</button>',
            { variant: 'wide' });
    }

    /* 한 부서 화면([관리])이면 요약 아래에 그 부서 일괄 확인 버튼을 단다 */
    function singleDeptBulk(all) {
        if (CTX.groupByDept || !all.length) return '';
        var dep = all[0].dept_id;
        if (all.some(function (m) { return m.dept_id !== dep; })) return '';
        var b = bulkBtn(dep, bulkTargets(dep).length);
        return b ? '<div class="rl-imp-grp-act">' + b + '</div>' : '';
    }
    /* 여러 부서 건 — 부서별 묶음 제목 아래 카드를 놓는다(1차 점검 «부서별로 묶어 달라»).
       정렬(기한초과 → 미완료 → 완료)은 묶음 안에서 그대로 유지된다. */
    function groupedCards(list) {
        var order = [], by = {};
        list.forEach(function (m) {
            if (!by[m.dept_id]) { by[m.dept_id] = []; order.push(m.dept_id); }
            by[m.dept_id].push(m);
        });
        var no = 0;
        return order.map(function (dep) {
            var g = by[dep];
            var wait = g.filter(function (m) { return m.status === 'DONE' && cfmInfo(m).state === 'WAIT'; }).length;
            var rj = g.filter(function (m) { return m.status === 'DONE' && cfmInfo(m).state === 'RETURNED'; }).length;
            return '<section class="rl-imp-grp" aria-label="' + esc(D().deptName(dep)) + '">' +
                '<div class="rl-imp-grp-head"><b>' + esc(D().deptName(dep)) + '</b>' +
                    '<span class="rl-imp-grp-cnt">확인 대기 ' + wait + '건' + (rj ? ' · 반려 ' + rj + '건' : '') + '</span>' +
                    bulkBtn(dep, bulkTargets(dep).length) +
                '</div>' +
                '<div class="rl-imp-cards">' + g.map(function (m) { no++; return impCard(m, no); }).join('') + '</div>' +
            '</section>';
        }).join('');
    }

    var AMEND = null;
    global.IMPCARD = {
        open: open, amendOpen: amendOpen, amendPick: amendPick, amendSave: amendSave, filter: filter, shot: shot, render: render, photoItems: photoItems,
        cfmToggle: cfmToggle, cfmCk: cfmCk, cfmDo: cfmDo,
        cfmReturnOpen: cfmReturnOpen, cfmReturnCancel: cfmReturnCancel, cfmDoReturn: cfmDoReturn,
        cfmCancel: cfmCancel,
        bulkOpen: bulkOpen, bulkClose: bulkClose, bulkCk: bulkCk, bulkDo: bulkDo,
        /* 목록 화면이 CTA 문구를 같은 기준으로 정하기 위해 함께 공개한다 */
        canComplete: canComplete, amendLabel: amendLabel
    };
})(window);
