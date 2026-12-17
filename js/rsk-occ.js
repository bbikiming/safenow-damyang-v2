/* =====================================================================
   rsk-occ.js · 수시 위험성평가 (RSK03-L)  — 2026-07-30 회의 반영
   · 연도 셀렉트 + 실시 사유 필터 (고시 §15② 1~5호 + ③ 법정 6종)
   · [＋등록] → **실시 사유 선택**을 먼저 거친 뒤 등록 폼으로 (빈 폼 직행 금지)
   · 작성 방식 둘 중 하나를 고른다(2026-12-14 사용자 지시)
       ① 양식에 작성해 올리기 — 재난안전과 현행 양식(있으면)이나 위탁 안전관리자가 작성해 준 파일을 올린다.
          현행 양식이 없어도 고를 수 있다(2026-12-15 — 12-07 회의 «안전관리자가 만들어 놓은 파일에 고쳐서 넣는다»).
          개선조치로 추적할 요인·대책 두 칸만 함께 적는다(원인·시설물·사진은 받지 않는다 — 양식에 있다).
       ② 시스템에서 직접 입력 — 종전 등록 폼 그대로(요인·원인·감소대책·시설물·담당자·사진).
       두 방식 모두 요인·대책 행이 개선조치가 된다. 방식을 바꿔도 적어 둔 값은 남는다.
   · 안전관리자 **검토파일 등록 = 검토 완료**(REVIEWED). 외부 용역이라 전자결재 불가.
   · 기존 등록 폼은 존치한다 — 발주처가 "버리기는 아까운데 … 안전 관리자랑 대화하고 나서"
     라며 폐기 판단을 유보했다. 지우지 말 것.
   ===================================================================== */
(function (global) {
    'use strict';

    var V = function () { return global.DYV2; };
    var D = function () { return global.DYRSK; };
    function esc(s) { return V().esc(String(s == null ? '' : s)); }
    function toast(m) { V().toast(m); }

    /* 기본 연도 = 기준일(DYV2.today)의 연도(§11) */
    function curYear() { try { return +String(global.DYV2.today()).slice(0, 4); } catch (e) { return new Date().getFullYear(); } }
    var state = { mount: null, year: curYear(), fReason: '' };

    /* ===== 조회 범위 · 조작 권한 =====
     * 수시평가는 **부서가 자기 사업장 건을 등록**하고, **안전관리자 검토 서명**은
     * 주관부서(재난안전과)가 받아 붙인다(외부 용역이라 전자결재가 안 된다 — §4-3).
     * 종전에는 판정이 없어서 환경과 주무관이 물순환사업소 재해 건을 보고
     * [＋ 검토파일 등록]·[해제]까지 누를 수 있었다. 범위는 DYROLE.scope() 단일 출처. */
    function R() { return global.DYROLE; }
    function inScope(o) { return !R() || R().inScope(o.deptId); }
    function isStaff() { var p = R() && R().current(); return !p || p.tier === 'staff'; }
    /* 등록 — 자기 부서 건을 올리는 것이므로 부서 담당자면 된다 */
    function canRegister() { return isStaff(); }
    /* 그 부서 명의로 올릴 수 있는가 — DYROLE.canAct 단일 출처(주관부서 담당자는 전 부서).
       종전에는 담당자 여부만 봐서 부서 담당자가 남의 부서 명의로 저장할 수 있었고, 저장된
       건은 조회 범위 밖이라 **등록한 본인 목록에서도 사라졌다**(2026-09-28 권한별 QA). */
    function canRegisterFor(deptId) { return !R() || !R().canAct || R().canAct(deptId); }
    /* 부서를 고를 수 있는 사람 — 전 부서 건을 받는 주관부서 담당자뿐이다 */
    function canPickDept() { return canReview(); }
    function deptDeny(deptId) {
        var mine = R() && R().current ? R().current().deptName : '';
        toast(D().deptName(deptId) + ' 수시평가는 그 부서 담당자가 등록합니다' + (mine ? ' — 소속(' + mine + ') 건으로 등록하세요.' : '.'));
    }
    /* 검토 서명 첨부·해제 — 주관부서(재난안전과) 담당자만 */
    function canReview() {
        if (!R()) return true;
        var p = R().current();
        return !!p && p.tier === 'staff' && p.deptId === R().OWNER_DEPT;
    }
    function scopeNote() {
        if (!R()) return '';
        var p = R().current(), s = R().scope(), why;
        if (canReview()) return '';
        if (p.tier === 'head') why = '총괄 책임자는 <b>전 부서</b> 수시평가를 조회합니다. 등록·검토는 각 부서와 주관부서가 수행합니다.';
        else if (s === 'all') why = '주관부서 안에서도 등록·<b>안전관리자 검토 첨부</b>는 담당자(주무관)가 수행합니다.';
        else if (!isStaff()) why = '<b>' + esc(p.deptName || '') + '</b> 소관 건만 표시됩니다 — 등록·완료 처리는 <b>담당자 본인</b>이 수행합니다.';
        else why = '<b>' + esc(p.deptName || '') + '</b> 소관 건만 표시됩니다 — ' +
                   '<b>안전관리자 검토 서명</b> 첨부는 주관부서(<b>재난안전과</b>)가 수행합니다.';
        return '<div class="rl-ro" role="note"><b>조회 범위</b> — ' + why + '</div>';
    }
    var F = null; /* 등록 폼 상태 */

    function render() {
        if (!state.mount) return;
        var years = D().occasionalYears();
        if (years.indexOf(state.year) === -1) years.unshift(state.year);
        years.sort(function (a, b) { return b - a; });

        var list = D().occasionals(state.year).filter(function (o) {
            return inScope(o) && (!state.fReason || o.reason === state.fReason);
        });

        var head =
            '<div class="roc-toolbar">' +
                '<div class="roc-tb-left">' +
                    '<label class="roc-tb-label">연도</label>' +
                    '<select class="form-select" onchange="RSKOCC.setYear(+this.value)">' +
                        years.map(function (y) { return '<option value="' + y + '"' + (y === state.year ? ' selected' : '') + '>' + y + '년</option>'; }).join('') +
                    '</select>' +
                    '<label class="roc-tb-label" style="margin-left:12px;">사유</label>' +
                    '<select class="form-select" onchange="RSKOCC.setReason(this.value)">' +
                        '<option value="">전체</option>' +
                        Object.keys(D().OCC_REASONS).map(function (k) {
                            return '<option value="' + k + '"' + (state.fReason === k ? ' selected' : '') + '>' + esc(D().OCC_REASONS[k].label) + '</option>';
                        }).join('') +
                    '</select>' +
                '</div>' +
                '<div>' +
                    /* 양식 파일이 등록되기 전에는 내려받기 버튼을 내지 않는다(운영 T31, 2026-11-04) —
                       누르면 «준비 중»만 말하는 버튼은 두지 않는다. 파일이 생기면 D().OCC_FORM_READY 를 켠다. */
                    /* 양식 — 재난안전과 담당자는 [양식 관리](올리기·바꾸기·이력), 그 밖은 현행 양식이 있을 때만 내려받기 */
                    (canReview()
                        ? '<button type="button" class="btn btn-outline" onclick="RSKOCC.openFormAdmin()">양식 관리' +
                            (formReady() ? ' <span class="roc-tb-ver">v' + esc(D().occForm().ver) + '</span>' : ' <span class="roc-tb-ver is-none">없음</span>') + '</button> '
                        : (formReady() ? '<button type="button" class="btn btn-outline" onclick="RSKOCC.downloadForm()">📥 양식 내려받기 <span class="roc-tb-ver">v' + esc(D().occForm().ver) + '</span></button> ' : '')) +
                    (canRegister()
                        ? '<button type="button" class="btn btn-primary" data-tour="occ-create" onclick="RSKOCC.openReasonGate()">＋ 수시평가 등록</button> '
                        : '') +
                    /* 되돌리기는 도움말 시트(헤더 [?]) 안에 있다 — 정기와 같다.
                       권한 가드는 resetDemo() 안에 그대로 있다. */
                '</div>' +
            '</div>' +
            reasonGuideHtml();

        var rows = list.length ? list.map(rowHtml).join('') :
            /* 빈 상태는 표준 .v2-empty 로 (CLAUDE.md §7) — 화면마다 회색 문구를 새로 쓰지 않는다 */
            '<tr><td colspan="8"><div class="v2-empty">' + state.year + '년 수시 위험성평가가 없습니다.<br>' +
            '위 <b>실시 사유</b>에 해당하는 일이 생기면 [＋ 수시평가 등록]으로 시작하세요.</div></td></tr>';
        /* 7열이라 좁은 화면에서 내용 칸이 눌린다 — 표를 스크롤 래퍼에 넣고 최소폭을 준다 (CLAUDE.md §9-5) */
        var table =
            '<div class="roc-table-scroll"><table class="roc-table"><thead><tr>' +
                '<th style="width:104px;">발생일</th><th style="width:150px;">실시 사유</th>' +
                '<th style="width:120px;">부서</th><th style="min-width:200px;">내용 / 첨부</th>' +
                '<th style="width:170px;">개선조치</th>' +
                '<th style="width:190px;">안전관리자 검토</th>' +
                '<th style="width:88px;">상태</th><th style="width:76px;">관리</th>' +
            '</tr></thead><tbody>' + rows + '</tbody></table></div>';

        state.mount.innerHTML = head + scopeNote() + table;
    }

    /* 화면 상단 안내 — 법령을 읽고 판단시키지 않고, 조문이 정한 6가지를 골라 쓰게 한다.
     * 근거 표기는 DYLAW 칩으로만 낸다(CLAUDE.md §10 — 근거를 문자열로 직접 쓰지 않는다). */
    function reasonGuideHtml() {
        var R = D().OCC_REASONS;
        var chip = window.DYLAW ? ' ' + DYLAW.basisChip(D().OCC_BASIS) : '';
        var items = Object.keys(R).map(function (k) {
            return '<li><b>' + esc(R[k].label) + '</b> — ' + esc(R[k].desc) + '</li>';
        }).join('');
        return '<div class="check-notice" style="margin-bottom:12px;">' +
            '<div style="font-weight:var(--fw-bold);">수시 위험성평가 실시 사유' + chip + '</div>' +
            '<p style="margin:4px 0 0;">아래 사유에 해당하면 수시 위험성평가를 실시해야 합니다. ' +
            '<b>[＋ 수시평가 등록]</b>을 누르면 먼저 해당 사유를 고르고, 그 사유에 맞춰 등록으로 넘어갑니다.</p>' +
            '<ul style="margin:6px 0 0;padding-left:18px;">' + items + '</ul>' +
        '</div>';
    }

    /* 개선조치 진행 — 수시평가를 '등록하고 끝'으로 두지 않기 위해 진행률을 같은 줄에 낸다.
       조치를 마무리하는 자리는 **이 화면의 조치 상세 카드**다(2026-08-14). */
    /* 내가 완료 처리할 수 있는 미완료 조치가 이 건에 있는가 — 판정은 IMPCARD.canComplete
       한 곳이다. 목록 CTA 와 카드 안 버튼이 같은 기준을 봐야 한다:
       종전에는 미완료이기만 하면 '완료 처리'라고 써 놓아, 남의 부서 조치를 연 담당자에게
       약속한 버튼이 카드에 없었다. */
    function myCompletable(occId) {
        if (!global.IMPCARD || !IMPCARD.canComplete) return false;
        return (D().occImprovements(occId) || []).some(function (m) { return IMPCARD.canComplete(m); });
    }
    function impCell(o) {
        var c = D().occImpCount(o.id);
        if (!c.total) return '<span class="roc-imp-none">감소대책 없음</span>';
        var mineTodo = c.done < c.total && myCompletable(o.id);
        var pct = Math.round(c.done / c.total * 100);
        var lbl = c.done === c.total ? '조치완료' : '조치중';
        return '<div class="roc-imp">' +
            '<div class="roc-imp-top">' +
                '<span class="chip-status ' + V().toneOf(lbl) + ' chip-sm">' + lbl + '</span>' +
                '<span class="roc-imp-n">' + c.done + ' / ' + c.total + '</span>' +
            '</div>' +
            '<div class="progress" role="img" aria-label="완료율 ' + pct + '퍼센트">' +
                '<div class="progress-bar green" style="width:' + pct + '%;"></div></div>' +
            '<div class="roc-imp-acts">' +
                /* 조치가 끝난 뒤 '무엇을 어떻게 고쳤는지'를 사진까지 보는 자리 —
                   정기평가 부서 상세와 같은 화면(IMPCARD)을 쓴다 (CLAUDE.md §7). */
                /* 미완료 건도 **이 화면 안에서** 끝낸다 (2026-08-14 발주처 지시) —
                   개선조치는 독립 메뉴가 아니므로 rsk-imp 대장으로 내보내지 않는다.
                   같은 IMPCARD 카드에 그 부서 담당자용 [완료 처리]가 이미 붙는다. */
                '<button type="button" class="btn ' + (mineTodo ? 'btn-primary' : 'btn-outline') +
                    ' btn-sm" data-tour="occ-imp" onclick="RSKOCC.openImp(\'' + o.id + '\')">' +
                    (mineTodo ? '조치 상세 · 완료 처리' : '조치 상세') + '</button>' +
            '</div>' +
        '</div>';
    }
    /* 수시평가 1건에서 나온 개선조치 상세 — 정기평가와 동일한 카드 화면 */
    function openImp(occId) {
        var o = D().occasionalOf(occId); if (!o) return;
        if (!global.IMPCARD) { toast('개선조치 상세 모듈을 불러오지 못했습니다.'); return; }
        var rMeta = D().OCC_REASONS[o.reason] || { label: o.reason };
        var files = (o.files || []).map(function (f) { return f.name; }).join(', ');
        IMPCARD.open({
            key: 'occ:' + occId,
            title: esc(o.id) + ' 조치 상세 — ' + esc(D().deptName(o.deptId)),
            metaHtml:
                '<span>발생일 <b>' + esc(o.date || '-') + '</b></span>' +
                '<span>실시 사유 <b>' + esc(rMeta.label) + '</b></span>' +
                (files ? '<span>첨부 <b>' + esc(files) + '</b></span>' : '') +
                (o.reviewFile
                    ? '<span>안전관리자 검토 <b>' + esc(o.reviewer || '안전관리자') + ' · ' + esc(o.reviewedAt || '-') + '</b></span>'
                    : '<span>안전관리자 검토 <b>미완료</b></span>'),
            noteHtml: '수시평가는 실시로 끝나지 않습니다 — <b>위험성 감소대책을 실행</b>해야 완결됩니다. ' +
                '그 부서 담당자는 <b>이 카드에서 바로</b> 완료 처리하며, 같은 건을 <b>내 할일</b>에서 올려도 같은 곳에 쌓입니다.',
            emptyHtml: '이 수시평가에는 등록된 감소대책이 없습니다.',
            items: function () { return D().occImprovements(occId); },
            /* 기한이 지난 감소대책도 재촉한다 — 정기평가 카드와 같은 판정(DYROLE.canRemind)·같은 알림.
               종전에는 수시 건에 재촉 수단이 없어 기한 초과가 쌓여도 알릴 길이 없었다. */
            canRemind: canRemindDept(o.deptId),
            onRemind: 'RSKOCC.remindOne',
            onChange: render
        });
    }
    function canRemindDept(deptId) {
        return !!R() && (!R().canRemind || R().canRemind(deptId)) && (!R().inScope || R().inScope(deptId));
    }
    function remindBy() {
        var p = R() && R().current ? R().current() : null;
        return p ? ((p.deptName ? p.deptName + ' ' : '') + p.name) : '재난안전과';
    }
    function remindOne(impId) {
        var m = D().improvementOf(impId); if (!m) return;
        if (R() && R().inScope && !R().inScope(m.dept_id)) { toast('소속 부서 소관이 아닙니다.'); return; }
        if (!canRemindDept(m.dept_id)) {
            toast(R() && R().remindDenyNote ? R().remindDenyNote('재촉') : '재촉은 주관부서(재난안전과)와 그 부서가 합니다.');
            return;
        }
        if (!D().isOverdue(m)) { toast('기한초과 건이 아닙니다.'); return; }
        /* 사람 단위 — 누른 사람이 그 건의 담당자면 자기에게 보내는 재촉이다(SCR-ADMIN-002 §6) */
        var me = R() && R().current ? R().current() : null;
        if (me && m.assigned_to && m.dept_id === me.deptId && String(m.assigned_to).split('/').pop().trim() === me.name) { toast('본인이 담당자인 건은 재촉하지 않습니다.'); return; }
        var by = remindBy();
        D().pushImpHistory(m.id, { type: 'REMIND', by: by, memo: '기한초과 재촉 (기한 ' + (m.due || m.due_date) + ')' });
        D().remindNotify(m, by);
        var who = m.assigned_to ? String(m.assigned_to).split('/').pop().trim()
            : (global.DYADM && global.DYADM.contactText ? global.DYADM.contactText(m.dept_id) : '부서 담당자');
        toast('재촉 · 받는 사람 ' + who);
        /* 카드를 그 자리에서 다시 그려 재촉 이력이 바로 보이게 한다 */
        if (global.IMPCARD && IMPCARD.render) { try { IMPCARD.render(); } catch (e) {} }
        render();
    }
    function rowHtml(o) {
        var rMeta = D().OCC_REASONS[o.reason] || { label: o.reason };
        var stChip = o.status === 'REVIEWED'
            ? '<span class="chip-mini st-done">검토완료</span>'
            : '<span class="chip-mini st-doing">등록됨</span>';
        var files = (o.files || []).map(function (f) { return f.name; }).join(', ');
        /* 안전관리자 검토 — 서명 파일이 붙으면 그 자체가 검토 완료다(외부 용역이라 전자결재 불가) */
        /* 검토 서명 첨부·해제는 주관부서 담당자만 — 다른 사람에게는 결과만 보인다 */
        var mayReview = canReview();
        var reviewCell = o.reviewFile
            ? '<div class="roc-files">📎 ' + esc(o.reviewFile) + '</div>' +
              '<div style="font-size:var(--fs-12);color:var(--text-gray);margin-top:2px;">' +
                  esc(o.reviewer || '안전관리자') + ' · ' + esc(o.reviewedAt || '-') + '</div>' +
              (mayReview ? ' <button type="button" class="btn btn-outline btn-sm" onclick="RSKOCC.clearReviewFile(\'' + o.id + '\')">해제</button>' : '')
            : (mayReview
                ? '<button type="button" class="btn btn-outline btn-sm" data-tour="occ-review" onclick="RSKOCC.openReviewFile(\'' + o.id + '\')">＋ 검토파일 등록</button>'
                : '<span style="color:var(--text-gray);font-size:var(--fs-12);">재난안전과 접수 대기</span>');
        return '<tr>' +
            '<td>' + esc(o.date || '-') + '</td>' +
            '<td><span class="roc-reason ' + o.reason + '">' + esc(rMeta.label) + '</span></td>' +
            '<td>' + esc(D().deptName(o.deptId)) + '</td>' +
            '<td><div>' + esc(o.desc || '-') + '</div>' +
                /* 재해 건은 작업 재개 예정일이 곧 법정 기한이다 — 목록에서 바로 보여야
                   담당자가 "언제까지 끝내야 하는지"를 열어보지 않고 안다 */
                (o.resumeDate
                    ? '<div class="roc-acc-line"><b>작업 재개 예정 ' + esc(o.resumeDate) + '</b>' +
                      ' <span>그 전까지 평가 완료</span></div>' : '') +
                modeLine(o) +
                (files ? '<div class="roc-files">첨부 ' + esc(files) + '</div>' : '') + '</td>' +
            '<td>' + impCell(o) + '</td>' +
            '<td>' + reviewCell + '</td>' +
            '<td>' + stChip + '</td>' +
            '<td><button type="button" class="btn btn-outline btn-sm" onclick="RSKOCC.openView(\'' + o.id + '\')">이력</button></td>' +
        '</tr>';
    }

    function setYear(y) { state.year = y; render(); }
    function setReason(r) { state.fReason = r; render(); }

    /* =============== 실시 사유 선택 (등록 진입점) ===============
     * 발주처: "법 규정이 첫 번째가 들어가야지 눌렀을 때 그 해당 사항을 들어가야지만이
     *          수시 평가 등록을 할 수가 있어요."
     * 빈 등록 폼을 바로 열지 않고, 조문이 정한 6가지 사유 중 하나를 먼저 고르게 한다.
     * 단일 모달 규칙(CLAUDE.md §1) — 새 모달을 쌓지 않고 같은 모달의 본문을 등록 폼으로 교체한다. */
    function openReasonGate() {
        if (!canRegister()) { toast('수시평가 등록은 부서 담당자 본인이 수행합니다.'); return; }
        var R = D().OCC_REASONS;
        var chip = window.DYLAW ? ' ' + DYLAW.basisChip(D().OCC_BASIS) : '';
        var cards = Object.keys(R).map(function (k) {
            var r = R[k];
            return '<button type="button" class="roc-reason-pick" onclick="RSKOCC.openRegister(null, \'' + k + '\')">' +
                '<span class="roc-reason-no">' + r.no + '</span>' +
                '<span class="roc-reason-body"><b>' + esc(r.label) + '</b>' +
                    '<span class="roc-reason-desc">' + esc(r.desc) + '</span></span>' +
            '</button>';
        }).join('');
        V().openModal('수시 위험성평가 — 실시 사유 선택',
            '<p style="font-size:var(--fs-13);margin:0 0 10px;">어떤 사유로 수시평가를 실시하는지 먼저 고르세요.' + chip + '</p>' +
            '<div class="roc-reason-list">' + cards + '</div>',
            '<button type="button" class="btn btn-secondary" onclick="DYV2.closeModal()">취소</button>');
    }
    /* ===== 양식 — 재난안전과가 올린 현행 양식 (DYRSK.occForm, 2026-12-14) =====
       양식이 없으면 내려받기 버튼을 내지 않는다(운영 T31 취지 — 없는 양식을 설명하지 않는다).
       «양식에 작성해 올리기»는 양식이 없어도 고른다 — 안전관리자 파일을 올리는 길이다(2026-12-15). */
    function formReady() { return !!D().occForm(); }
    function fileOpen(key, name) {
        if (key && D().hasFile && D().hasFile(key)) { D().downloadFile(key, name); return; }
        toast('예시 자료라 내려받을 파일이 없습니다 — ' + name);
    }
    function downloadForm() {
        var f = D().occForm(); if (!f) { toast('재난안전과가 올린 양식이 없습니다.'); return; }
        fileOpen(f.key, f.name);
    }
    function downloadFormVer(i) {
        var h = D().occFormHistory()[i]; if (!h) return;
        fileOpen(h.key, h.name);
    }
    /* 작성본 교체(2026-12-15) — 등록 뒤 안전관리자 수정본이 오면 바꾼다. 그 부서 명의로 등록할 수 있는 사람
       (그 부서 담당자 · 재난안전과 담당자)이 검토 완료 전까지만. 이전 파일은 이력에 남는다. */
    function canReplace(o) {
        return !!o && o.mode === 'form' && !!o.formFile && o.status !== 'REVIEWED' && canRegister() && canRegisterFor(o.deptId) && inScope(o);
    }
    var REP = { id: '', file: null };
    function openReplace(id) {
        var o = D().occasionalOf(id);
        if (!o) return;
        if (!inScope(o)) { toast('조회 범위 밖 부서 건입니다.'); return; }
        if (o.status === 'REVIEWED') { toast('검토가 끝난 건의 작성본은 바꾸지 않습니다 — 검토파일을 해제한 뒤 바꿉니다.'); return; }
        if (!canRegister()) { toast('작성본은 부서 담당자가 바꿉니다 — 관리·감독 계층은 조회만 합니다.'); return; }
        if (!canReplace(o)) { toast(D().deptName(o.deptId) + ' 작성본은 그 부서 담당자가 바꿉니다.'); return; }
        REP = { id: id, file: null };
        renderReplace(o);
    }
    function renderReplace(o) {
        V().openModal('작성본 교체 — ' + esc(o.id),
            '<p style="font-size:var(--fs-13);line-height:1.6;margin:0 0 8px;">지금 작성본 <b>' + esc(o.formFile.name) + '</b>을(를) 새 파일로 바꿉니다. ' +
                '이전 파일은 이력에 남습니다. 개선조치로 챙길 요인·대책은 그대로이고, 바뀐 내용이 있으면 개선조치 카드에서 고칩니다.</p>' +
            (REP.file
                ? '<div class="roc-filled"><span class="chip-status success chip-sm">새 파일</span> <b>' + esc(REP.file.name) + '</b></div>'
                : V().uploadDrop('<b>새 작성본을 끌어다 놓거나 눌러서 선택</b>', null, { pick: 'RSKOCC.onPickReplace', hint: true, profile: 'occform' })),
            '<button type="button" class="btn btn-secondary" onclick="DYV2.closeModal()">취소</button>' +
            '<button type="button" class="btn btn-primary"' + (REP.file ? '' : ' disabled') + ' onclick="RSKOCC.doReplace()">교체</button>');
    }
    function onPickReplace(files) {
        var file = files && files[0]; if (!file) return;
        var o = D().occasionalOf(REP.id); if (!o) return;
        var key = 'occfill:' + Date.now() + ':' + file.name;
        D().stashFile(key, file);
        REP.file = { name: file.name, size: file.size, key: key };
        renderReplace(o);
    }
    function doReplace() {
        var o = D().occasionalOf(REP.id); if (!o) return;
        if (!canReplace(o)) { toast(D().deptName(o.deptId) + ' 작성본은 그 부서 담당자가 바꿉니다.'); return; }
        if (!REP.file) { toast('새 작성본을 고르세요.'); return; }
        var rv = D().replaceOccFormFile(o.id, REP.file);
        if (rv && rv.error) { toast(rv.error); return; }
        V().closeModal(); toast('작성본을 바꿨습니다 — 이전 파일은 이력에 남았습니다'); render();
    }
    function modeLine(o) {
        if (o.mode === 'form' && o.formFile) {
            return '<div class="roc-files roc-mode-line"><span class="chip-status info chip-sm">양식 작성' + (o.formVer ? ' v' + esc(o.formVer) : '') + '</span> ' +
                '<button type="button" class="roc-link" onclick="RSKOCC.openFilled(\'' + esc(o.id) + '\')">' + esc(o.formFile.name) + '</button>' +
                (canReplace(o) ? ' <button type="button" class="roc-link" onclick="RSKOCC.openReplace(\'' + esc(o.id) + '\')">교체</button>' : '') +
                '</div>';
        }
        return '<div class="roc-files roc-mode-line"><span class="chip-status neutral chip-sm">직접 입력</span></div>';
    }
    function openFilled(id) {
        var o = D().occasionalOf(id); if (!o || !o.formFile) return;
        if (!inScope(o)) { toast('조회 범위 밖 부서 건입니다.'); return; }
        fileOpen(o.formFile.key, o.formFile.name);
    }

    /* ===== 양식 관리 — 재난안전과 담당자 (한 모달 안에서 올리기·바꾸기·이력) ===== */
    function openFormAdmin() {
        if (!canReview()) { toast('수시평가 양식은 주관부서(재난안전과) 담당자가 올립니다.'); return; }
        var f = D().occForm(), hist = D().occFormHistory();
        var cur = f
            ? '<div class="roc-form-cur">' +
                '<div class="roc-form-cur-h"><span class="chip-status success chip-sm">현행 v' + esc(f.ver) + '</span> ' +
                    '<b>' + esc(f.name) + '</b>' + (f.sample ? ' ' + V().sampleChip('처음 등록된 양식은 예시 자료입니다') : '') + '</div>' +
                '<div class="roc-files">' + esc(f.by || '') + ' · ' + esc(f.at || '') + '</div>' +
                '<div class="roc-form-cur-acts">' +
                    '<button type="button" class="btn btn-outline btn-sm" onclick="RSKOCC.downloadForm()">📥 내려받기</button>' +
                    '<button type="button" class="btn btn-outline btn-sm" onclick="RSKOCC.confirmClearForm()">양식 내리기</button>' +
                '</div></div>'
            : '<div class="v2-empty" style="padding:14px;">올린 양식이 없습니다 — 부서는 내려받을 양식 없이, 안전관리자가 작성한 파일을 올리거나 시스템에서 직접 입력합니다.</div>';
        var rows = hist.map(function (h, i) {
            return '<tr><td>v' + esc(h.ver) + '</td><td><button type="button" class="roc-link" onclick="RSKOCC.downloadFormVer(' + i + ')">' + esc(h.name) + '</button></td>' +
                '<td>' + esc(h.by || '') + '</td><td>' + esc(h.at || '') + ' ~ ' + esc(h.endedAt || '') + '</td></tr>';
        }).join('');
        V().openModal('수시 위험성평가 양식 관리',
            '<p style="font-size:var(--fs-13);line-height:1.6;margin:0 0 10px;">부서가 «양식에 작성해 올리기»를 고르면 여기 올린 <b>현행 양식</b>을 내려받아 쓸 수 있습니다(안전관리자가 작성해 준 파일을 바로 올려도 됩니다). ' +
                '새로 올리면 판이 바뀌고 이전 판은 아래 이력으로 남습니다 — 이미 등록된 건은 작성한 판이 그대로 기록됩니다.</p>' +
            cur +
            '<div class="roc-modal-row" style="margin-top:12px;"><label class="form-label">' + (f ? '새 판 올리기' : '양식 올리기') + '</label>' +
                V().uploadDrop('<b>양식 파일을 끌어다 놓거나 눌러서 선택</b>', null, { pick: 'RSKOCC.onPickForm', hint: true, profile: 'occform' }) +
                '<p class="file-hint">양식에 <b>안전관리자 확인·서명란</b>을 넣어 두면 검토 서명을 같은 파일로 받습니다.</p></div>' +
            (rows ? '<div class="roc-modal-row"><label class="form-label">이전 판</label>' +
                '<div class="roc-table-scroll"><table class="table-figma table-compact"><thead><tr><th style="width:56px;">판</th><th>파일</th><th>올린 사람</th><th>사용 기간</th></tr></thead><tbody>' + rows + '</tbody></table></div></div>' : ''),
            '<button type="button" class="btn btn-primary" onclick="DYV2.closeModal()">닫기</button>');
    }
    function onPickForm(files) {
        if (!canReview()) { toast('수시평가 양식은 주관부서(재난안전과) 담당자가 올립니다.'); return; }
        var file = files && files[0]; if (!file) return;
        var key = 'occform:' + Date.now() + ':' + file.name;
        D().stashFile(key, file);
        var by = (R() && R().current) ? ((R().current().deptName || '') + ' ' + (R().current().name || '')).trim() : '';
        var r = D().setOccForm({ name: file.name, size: file.size, key: key }, by);
        if (r && r.error) { toast(r.error); return; }
        toast('양식을 올렸습니다(v' + r.ver + ') — 지금부터 부서가 이 판을 내려받습니다');
        openFormAdmin(); render();
    }
    function confirmClearForm() {
        if (!canReview()) return;
        var f = D().occForm(); if (!f) return;
        V().openModal('양식 내리기',
            '<p style="font-size:var(--fs-13);line-height:1.6;">현행 양식(<b>v' + esc(f.ver) + ' · ' + esc(f.name) + '</b>)을 내립니다.</p>' +
            '<ul style="font-size:var(--fs-13);line-height:1.7;margin:6px 0 0 18px;list-style:disc;">' +
                '<li>이후 부서는 양식을 내려받을 수 없습니다 — 안전관리자가 작성한 파일을 올리거나 시스템에서 직접 입력합니다.</li>' +
                '<li>이미 양식으로 등록된 건과 그 파일은 그대로 남습니다.</li>' +
                '<li>내린 판은 이력에 남고, 새 판을 올리면 부서가 다시 내려받을 수 있습니다.</li></ul>',
            '<button type="button" class="btn btn-secondary" onclick="RSKOCC.openFormAdmin()">취소</button>' +
            '<button type="button" class="btn btn-primary" onclick="RSKOCC.doClearForm()">내리기</button>');
    }
    function doClearForm() {
        if (!canReview()) return;
        var by = (R() && R().current) ? R().current().name : '';
        D().clearOccForm(by);
        toast('양식을 내렸습니다 — 부서는 내려받을 양식 없이 등록합니다');
        openFormAdmin(); render();
    }

    /* ===== 예시 데이터 되돌리기 =====
     * DYRSK.reset() 은 **정기·수시·개선조치를 한 저장소에서 함께** 되돌린다.
     * 수시 화면에서 눌렀는데 정기 진행분까지 사라지면 놀라므로 미리 밝힌다. */
    function resetDemo() {
        if (!canReview()) { toast('예시 데이터 되돌리기는 주관부서(재난안전과) 담당자만 할 수 있습니다.'); return; }
        V().openModal('예시 데이터 되돌리기',
            '<p style="font-size:var(--fs-13);line-height:1.6;">위험성평가 예시 자료를 처음 상태로 되돌립니다.</p>' +
            '<p style="font-size:var(--fs-13);line-height:1.6;margin-top:8px;">' +
                '<b>수시평가뿐 아니라 정기 위험성평가·개선조치도 함께</b> 초기화됩니다 — ' +
                '한 저장소를 쓰기 때문입니다. 새로 등록·처리한 내역이 모두 사라지고 ' +
                '<b>처음 예시 자료</b>(정기평가 ' + curYear() + ' 미등록 · 2024·2025 완료)로 돌아갑니다.</p>' +
            '<p style="font-size:var(--fs-12);color:var(--text-gray);margin-top:8px;">진행 중인 단계별 안내도 함께 닫힙니다.</p>',
            '<button type="button" class="btn btn-secondary" onclick="DYV2.closeModal()">취소</button>' +
            '<button type="button" class="btn btn-primary" onclick="RSKOCC.doResetDemo()">초기화</button>');
    }
    function doResetDemo() {
        if (!canReview()) { toast('예시 데이터 되돌리기는 주관부서(재난안전과) 담당자만 할 수 있습니다.'); return; }
        D().reset();
        V().closeModal();
        state.fReason = '';
        /* 투어 커서·고정 관점도 함께 되돌린다 — 데이터만 지우면 패널이 마지막 단계를
           가리킨 채 남아 두 번째 시연이 끝에서 시작하는 것처럼 보인다. */
        ['OCCTOUR', 'RSKTOUR'].forEach(function (n) {
            var t = global[n];
            if (t && t.active && t.active()) t.stop();
        });
        toast('예시 데이터를 처음 상태로 되돌렸습니다');
        render();
    }

    /* =============== 등록 =============== */
    function openRegister(prefillDeptId, reason) {
        /* 진입 함수에도 같은 판정 — 도움말 시트의 바로가기가 사유 선택을 거치지 않고 여기로 온다 */
        if (!canRegister()) { toast('수시평가 등록은 부서 담당자 본인이 수행합니다.'); return; }
        var depts = D().deptCandidates();
        /* 기본 부서는 로그인한 담당자의 소속 — 자기 부서 평가를 남의 부서로 올리는 사고를 줄인다 */
        var mine = global.DYROLE && global.DYROLE.deptId ? global.DYROLE.deptId() : '';
        /* 미리 채울 부서가 내 소관이 아니면 쓰지 않는다 — 전역 호출로 남의 부서를 넘길 수 있다 */
        if (prefillDeptId && !canRegisterFor(prefillDeptId)) prefillDeptId = '';
        F = {
            deptId: prefillDeptId || (mine && depts.some(function (d) { return d.id === mine; }) ? mine : '') ||
                    (depts[0] && depts[0].id) || '',
            reason: reason || 'ACCIDENT', date: D().today(), desc: '', files: [],
            accident: '', resumeDate: '',   /* 재해 사유 전용 (고시 §15③ · 실시 시점은 ① «관련 작업을 시작하기 전까지») */
            /* 실시 결과 — 유해위험요인과 감소대책. 여기 적은 행이 개선조치가 된다. */
            hazards: [newHazard()],
            due: '',
            /* 작성 방식 — 지난번 고른 방식을 기억한다. 양식이 없으면 직접 입력뿐 */
            mode: lastMode() === 'form' ? 'form' : 'direct',
            formFile: null
        };
        renderRegister();
    }
    /* 시설물(facilNo·facilNm)은 선택 항목이다 — 수시평가 사유 6종 중 '건설물의 설치·이전·변경·해체'와
     * '기계·설비 등의 정비 또는 보수'는 애초에 시설물이 원인이라 정기평가보다 오히려 결합도가 높다.
     * 잇는 키는 이름이 아니라 시설물번호다(동명 시설물·개명 대비). 정기 검수 행과 같은 규칙. */
    /* 시설물 축은 **세 상태**다 — 지정 / 해당 없음(확인 결과 붙지 않음) / 미지정(아직 판단 안 함).
     * 정기 검수 행(rsk-list)과 같은 규칙이며, 둘이 같은 개선조치 테이블로 흘러가므로
     * 어긋나면 개선조치에서 빈 값의 뜻을 정할 수 없다. 종전에는 수시만 2상태여서
     * **미입력을 '해당 없음'이라는 판단으로 단정**했다 — 이 프로젝트가 다른 축에서
     * 명시적으로 금지한 실패 모드다(부서 이행 체크의 '해당 없음' 사유 강제와 같은 근거). */
    function newHazard() { return { name: '', cause: '', action: '', owner: '', facilNo: '', facilNm: '', facilNa: false, beforePhotos: [] }; }

    /* 재해 발생(고시 §15③)만 추가 필수 항목을 둔다 (docs/planning/확정-미결사항… §2)
       2026-11-04 전부개정으로 종전 ② 5호의 «작업을 재개하기 전에» 단서는 없어졌고, 실시 시점은
       모든 수시평가에 공통인 ① «관련 작업을 시작하기 전까지»가 됐다. 재해로 멈춘 작업은 다시
       시작하는 날이 곧 «관련 작업을 시작하기 전»의 끝이므로 재개 예정일을 남겨야 기한을 셀 수 있고,
       무엇 때문에 멈춘 작업인지(재해 개요)도 함께 있어야 재개 판단을 소명할 수 있다.
       다른 사유는 작업 시작일이 등록 내용(발생일)에 이미 드러나 따로 받지 않는다. */
    function isAccident() { return F && F.reason === 'ACCIDENT'; }
    function accidentRowsHtml() {
        if (!isAccident()) return '';
        return '<div class="roc-modal-row roc-acc-note">' +
                '<b>재해 발생 건은 멈춘 작업을 다시 시작하기 전에 평가를 마쳐야 합니다.</b> ' +
                '<span>수시평가는 관련 작업을 시작하기 전까지 실시합니다.</span></div>' +
            '<div class="roc-modal-row"><label class="form-label" for="roc-r-acc">재해 개요 <span style="color:var(--status-danger-fg)">*</span></label>' +
                '<textarea class="form-textarea" id="roc-r-acc" rows="2"' +
                    ' placeholder="언제·어디서·누가·어떻게 다쳤는지와 멈춘 작업">' + esc(F.accident || '') + '</textarea></div>' +
            '<div class="roc-modal-row"><label class="form-label" for="roc-r-resume">작업 재개 예정일 <span style="color:var(--status-danger-fg)">*</span></label>' +
                '<input type="date" class="form-input" id="roc-r-resume" value="' + esc(F.resumeDate || '') + '" style="max-width:200px;">' +
                '<p class="file-hint">이 날짜 전까지 평가를 마쳐야 합니다.</p></div>';
    }

    /* 시설물 칸 — 직접 입력 행과 양식 방식 행이 같이 쓴다(2026-12-15 — 양식 방식도 시설물 대장의
       «개선조치 내역»에 쌓이게). 세 상태(미지정 · 해당 없음 · 지정)를 오간다. */
    function facilFieldHtml(h, i, label) {
        return '' +
            '<label class="form-label">' + label + '</label>' +
                '<div class="orgpick-field" id="roc-hz-ff' + i + '">' +
                    /* 입력과 버튼을 한 줄에 두면 세 상태를 오가는 버튼 두 개가 자리를 먹어
                       시설물명이 들어갈 폭이 90px 남짓밖에 안 된다 — 이름을 못 읽는다.
                       입력은 한 줄을 통째로 쓰고 버튼은 그 아래로 내린다(좁은 화면에서도 같다). */
                    '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
                        '<input type="text" class="form-input" id="roc-hz-fn' + i + '" readonly' +
                            ' placeholder="미지정 — 아직 판단하지 않음" style="flex:1 1 100%;"' +
                            ' value="' + esc(h.facilNo ? (h.facilNm || h.facilNo) : (h.facilNa ? '해당 없음' : '')) + '">' +
                        /* 세 상태를 오갈 수 있어야 한다 — 잘못 고른 것도, 잘못 '해당 없음' 한 것도
                           미지정으로 되돌아갈 길이 있어야 판단을 취소할 수 있다. */
                        (h.facilNo || h.facilNa
                            ? '<button type="button" class="btn btn-outline" onclick="RSKOCC.hzClearFacil(' + i + ')">미지정으로</button>'
                            : '<button type="button" class="btn btn-outline" onclick="RSKOCC.hzNaFacil(' + i + ')">해당 없음</button>') +
                        (h.facilNo
                            ? ''
                            : '<button type="button" class="btn btn-outline" onclick="RSKOCC.hzPickFacil(' + i + ')">시설물 대장</button>') +
                    '</div></div>';
    }
    /* ===== 실시 결과 행 — 요인 / 원인 / 감소대책 / 담당자 / 개선 전 사진 ===== */
    function hazRowHtml(h, i) {
        var photos = (h.beforePhotos || []);
        var thumbs = photos.map(function (f, n) {
            var src = f.thumb || f.url;
            return '<span class="roc-hz-shot">' +
                (src ? '<img src="' + esc(src) + '" alt="">' : '<span class="roc-hz-shot-x">파일</span>') +
                '<button type="button" class="roc-hz-shot-del" aria-label="' + esc(f.name) + ' 삭제"' +
                ' onclick="RSKOCC.hzDelPhoto(' + i + ',' + n + ')">×</button></span>';
        }).join('');
        return '<div class="roc-hz" data-i="' + i + '">' +
            '<div class="roc-hz-head"><span class="roc-hz-no">' + (i + 1) + '</span>' +
                '<button type="button" class="roc-hz-del" onclick="RSKOCC.hzDel(' + i + ')"' +
                ' aria-label="' + (i + 1) + '번 행 삭제">× 행 삭제</button></div>' +
            '<div class="roc-hz-grid">' +
                facilFieldHtml(h, i, '시설물') +
                '<label class="form-label" for="roc-hz-n' + i + '">유해위험요인 <span class="roc-req">*</span></label>' +
                '<input type="text" class="form-input" id="roc-hz-n' + i + '" value="' + esc(h.name) + '"' +
                    ' placeholder="예: 정수장 개구부 추락 위험">' +
                '<label class="form-label" for="roc-hz-c' + i + '">원인</label>' +
                '<input type="text" class="form-input" id="roc-hz-c' + i + '" value="' + esc(h.cause) + '"' +
                    ' placeholder="예: 난간 미설치">' +
                '<label class="form-label" for="roc-hz-a' + i + '">위험성 감소대책 <span class="roc-req">*</span></label>' +
                '<textarea class="form-textarea" id="roc-hz-a' + i + '" rows="2"' +
                    ' placeholder="실제로 할 조치를 적으세요">' + esc(h.action) + '</textarea>' +
                '<label class="form-label">조치 담당자</label>' +
                '<div class="orgpick-field" id="roc-hz-of' + i + '">' +
                    '<div style="display:flex;gap:8px;">' +
                        '<input type="text" class="form-input" id="roc-hz-o' + i + '" readonly' +
                            ' placeholder="조직도에서 선택" style="flex:1;" value="' + esc(h.owner) + '">' +
                        '<button type="button" class="btn btn-outline"' +
                            ' onclick="RSKOCC.hzPickOwner(' + i + ')">조직도</button>' +
                    '</div></div>' +
                '<label class="form-label">개선 전 사진</label>' +
                '<div>' + (thumbs ? '<div class="roc-hz-shots">' + thumbs + '</div>' : '') +
                    V().uploadDrop('<b>개선 전 사진</b> <span style="font-size:var(--fs-12);color:var(--text-gray);">클릭 또는 끌어놓기</span>',
                        null, { pick: 'RSKOCC.hzPick' + i, multiple: true, style: 'padding:10px;' }) +
                '</div>' +
            '</div>' +
        '</div>';
    }
    /* ===== 작성 방식 (2026-12-14) ===== */
    var MODE_KEY = 'dy-occ-mode';
    function lastMode() { try { return global.localStorage.getItem(MODE_KEY) || ''; } catch (e) { return ''; } }
    function setMode(m) {
        captureRegister();
        F.mode = m === 'form' ? 'form' : 'direct';
        F.dropOk = false;
        try { global.localStorage.setItem(MODE_KEY, F.mode); } catch (e) {}
        renderRegister();
    }
    function modeChooserHtml() {
        var f = D().occForm();
        var card = function (m, icon, title, desc, disabled) {
            var on = F.mode === m;
            return '<label class="roc-mode' + (on ? ' is-on' : '') + (disabled ? ' is-off' : '') + '">' +
                '<input type="radio" name="roc-mode" value="' + m + '"' + (on ? ' checked' : '') + (disabled ? ' disabled' : '') +
                    ' onchange="RSKOCC.setMode(\'' + m + '\')">' +
                '<span class="roc-mode-ico" aria-hidden="true">' + icon + '</span>' +
                '<span class="roc-mode-body"><b>' + title + '</b><span>' + desc + '</span></span></label>';
        };
        return '<div class="roc-modal-row"><span class="form-label" id="roc-mode-lab">작성 방식 <span style="color:var(--status-danger-fg)">*</span></span>' +
            '<div class="roc-mode-grid" role="radiogroup" aria-labelledby="roc-mode-lab">' +
                card('form', '📄', '양식에 작성해 올리기',
                    (f ? '재난안전과 양식(v' + esc(f.ver) + ')이나 안전관리자가 작성한 파일을 올립니다.'
                       : '안전관리자가 작성한 파일을 그대로 올립니다.') + ' 개선조치로 챙길 요인·대책만 따로 적습니다.', false) +
                card('direct', '⌨', '시스템에서 직접 입력',
                    '유해위험요인·원인·감소대책·시설물·사진을 이 창에서 바로 적습니다.', false) +
            '</div>' +
            '<span class="file-hint" style="display:block;margin-top:4px;">방식을 바꿔도 적어 둔 내용은 남습니다.</span></div>';
    }
    /* 양식 방식의 개선조치 행 — 요인·대책(필수)·시설물·담당자(선택). 원인·사진은 양식에 있다.
       시설물은 2026-12-15 에 더했다 — 빠지면 이 방식의 개선조치가 시설물 대장 «개선조치 내역»에 쌓이지 않는다 */
    function hazRowCompactHtml(h, i) {
        return '<div class="roc-hz roc-hz-compact" data-i="' + i + '">' +
            '<div class="roc-hz-head"><span class="roc-hz-no">' + (i + 1) + '</span>' +
                '<button type="button" class="roc-hz-del" onclick="RSKOCC.hzDel(' + i + ')" aria-label="' + (i + 1) + '번 행 삭제">× 행 삭제</button></div>' +
            '<div class="roc-hz-grid">' +
                '<label class="form-label" for="roc-hz-n' + i + '">유해위험요인 <span class="roc-req">*</span></label>' +
                '<input type="text" class="form-input" id="roc-hz-n' + i + '" value="' + esc(h.name) + '" placeholder="양식에 적은 요인을 한 줄로">' +
                facilFieldHtml(h, i, '시설물 (선택)') +
                '<label class="form-label" for="roc-hz-a' + i + '">위험성 감소대책 <span class="roc-req">*</span></label>' +
                '<input type="text" class="form-input" id="roc-hz-a' + i + '" value="' + esc(h.action) + '" placeholder="실제로 할 조치를 한 줄로">' +
                '<label class="form-label">조치 담당자</label>' +
                '<div class="orgpick-field" id="roc-hz-of' + i + '"><div style="display:flex;gap:8px;">' +
                    '<input type="text" class="form-input" id="roc-hz-o' + i + '" readonly placeholder="선택 — 조직도에서" style="flex:1;" value="' + esc(h.owner) + '">' +
                    '<button type="button" class="btn btn-outline" onclick="RSKOCC.hzPickOwner(' + i + ')">조직도</button>' +
                '</div></div>' +
            '</div></div>';
    }
    function formSectionHtml() {
        var f = D().occForm();
        var filled = F.formFile
            ? '<div class="roc-filled"><span class="chip-status success chip-sm">올림</span> <b>' + esc(F.formFile.name) + '</b>' +
                ' <button type="button" class="roc-link" onclick="RSKOCC.clearFilled()">빼기</button></div>'
            : V().uploadDrop('<b>작성한 파일을 끌어다 놓거나 눌러서 선택</b>', null, { pick: 'RSKOCC.onPickFilled', hint: true, profile: 'occform' });
        return '<div class="roc-mode-sec">' +
            '<div class="roc-step"><span class="roc-step-no">1</span><div class="roc-step-body">' + (f ? '<b>양식 내려받기</b> <span class="file-hint">(선택)</span>' : '<b>재난안전과 양식 없음</b>') +
                (f
                    ? '<div class="roc-files">' + esc(f.name) + ' · v' + esc(f.ver) + ' · ' + esc(f.at) + '</div>' +
                      '<button type="button" class="btn btn-outline btn-sm" style="margin-top:6px;" onclick="RSKOCC.downloadForm()">📥 양식 내려받기</button>' +
                      '<p class="file-hint" style="margin-top:4px;">안전관리자가 작성해 준 파일이 있으면 내려받지 않고 2단계에서 바로 올립니다.</p>'
                    : '<p class="file-hint" style="margin-top:2px;">재난안전과가 올린 양식이 없습니다 — 안전관리자가 작성해 준 파일을 2단계에서 바로 올립니다.</p>') +
                '</div></div>' +
            '<div class="roc-step"><span class="roc-step-no">2</span><div class="roc-step-body"><b>작성한 파일 올리기 <span class="roc-req">*</span></b>' +
                '<div style="margin-top:6px;">' + filled + '</div></div></div>' +
            '<div class="roc-step"><span class="roc-step-no">3</span><div class="roc-step-body"><b>개선조치로 챙길 항목 <span class="roc-req">*</span></b>' +
                '<p class="file-hint" style="margin-top:2px;">양식의 감소대책 중 실제로 조치할 것을 한 줄씩 적습니다. 여기 적은 행이 <b>개선조치</b>가 되어 완료 사진까지 챙깁니다.</p>' +
                '<div id="roc-hz-list">' + F.hazards.map(hazRowCompactHtml).join('') + '</div>' +
                '<button type="button" class="btn btn-outline btn-sm" onclick="RSKOCC.hzAdd()">＋ 항목 추가</button></div></div>' +
            (dropCount()
                ? '<div class="check-notice" style="margin-top:10px;" role="status">직접 입력에서 적어 둔 <b>원인·개선 전 사진(' + dropCount() + '개 행)</b>은 이 방식으로 저장되지 않습니다 — 그 내용은 올린 파일에 있어야 합니다.' +
                    (F.dropOk ? ' 그대로 등록하려면 <b>[등록]</b>을 한 번 더 누르세요.' : '') + '</div>'
                : '') +
        '</div>';
    }
    function onPickFilled(files) {
        captureRegister();
        var file = files && files[0]; if (!file) return;
        var key = 'occfill:' + Date.now() + ':' + file.name;
        D().stashFile(key, file);
        F.formFile = { name: file.name, size: file.size, key: key };
        renderRegister(); toast('작성한 파일을 올렸습니다');
    }
    function clearFilled() { captureRegister(); F.formFile = null; renderRegister(); }
    /* 양식 방식으로 저장하면 남지 않는 값(직접 입력에서 적은 원인 · 개선 전 사진)의 행 수 */
    function dropCount() {
        return F.hazards.filter(function (h) { return String(h.cause || '').trim() || (h.beforePhotos || []).length; }).length;
    }

    function renderRegister() {
        /* 양식이 그사이 내려졌으면 직접 입력으로 돌린다 — 없는 양식으로 등록하지 않게 */
        var reasonOpts = Object.keys(D().OCC_REASONS).map(function (k) {
            return '<option value="' + k + '"' + (F.reason === k ? ' selected' : '') + '>' + esc(D().OCC_REASONS[k].label) + '</option>';
        }).join('');
        var fileList = F.files.length
            ? F.files.map(function (f, i) { return '<div style="font-size:12px;padding:3px 0;">' + esc(f.name) + ' <button type="button" style="border:none;background:none;color:var(--status-danger-fg);cursor:pointer;" onclick="RSKOCC.regDelFile(' + i + ')">×</button></div>'; }).join('')
            : '<div style="font-size:12px;color:var(--text-gray);">첨부 파일 없음</div>';
        var body =
            /* 부서 — 공용 인라인 조직도(ORGPICK)에서 선택 (단일 모달 규칙: 별도 모달 없이 입력 아래 펼침) */
            '<div class="roc-modal-row"><label class="form-label" for="roc-r-deptname">부서 <span style="color:var(--status-danger-fg)">*</span></label>' +
                '<div class="orgpick-field" id="roc-r-deptfield"><div style="display:flex;gap:8px;">' +
                    '<input type="text" class="form-input" id="roc-r-deptname" readonly placeholder="조직도에서 부서 선택" style="flex:1;" value="' + esc(F.deptId ? D().deptName(F.deptId) : '') + '">' +
                    /* 부서는 주관부서 담당자만 고른다 — 부서 담당자는 소속 부서로 고정(선택지가 하나인
                       선택 수단은 «더 있는데 안 나온다»로 읽힌다) */
                    (canPickDept() ? '<button type="button" class="btn btn-outline" onclick="ORGPICK.toggle(\'roc-r-deptfield\',\'deptId\',\'RSKOCC.pickDept\')">조직도</button>' : '') +
                '</div>' +
                (canPickDept() ? '' : '<p class="file-hint">소속 부서 건으로 등록합니다 — 다른 부서 건은 그 부서 담당자가 등록합니다.</p>') +
                '</div></div>' +
            '<div class="roc-modal-row"><label class="form-label" for="roc-r-reason">실시 사유 <span style="color:var(--status-danger-fg)">*</span></label>' +
                /* 재해 사유를 고르면 전용 필수 칸이 나타나야 하므로 그 자리에서 다시 그린다.
                   재렌더 전 captureRegister() 로 적어 둔 값을 반드시 보존한다. */
                '<select class="form-select" id="roc-r-reason" onchange="RSKOCC.onReasonChange()">' + reasonOpts + '</select>' +
                '<p class="file-hint">' + esc((D().OCC_REASONS[F.reason] || {}).desc || '') + '</p></div>' +
            '<div class="roc-modal-row"><label class="form-label">발생일 <span style="color:var(--status-danger-fg)">*</span></label>' +
                '<input type="date" class="form-input" id="roc-r-date" value="' + esc(F.date) + '" style="max-width:200px;"></div>' +
            '<div class="roc-modal-row"><label class="form-label">내용 <span style="color:var(--status-danger-fg)">*</span></label>' +
                '<textarea class="form-textarea" id="roc-r-desc" rows="3" placeholder="사고·변경 사항의 경위와 필요한 위험성 재평가 요청 사항">' + esc(F.desc) + '</textarea></div>' +
            accidentRowsHtml() +
            modeChooserHtml() +
            (F.mode === 'form'
                ? '<div class="roc-modal-row roc-hz-sec">' + formSectionHtml() + '</div>'
                : '') +
            '<div class="roc-modal-row"><label class="form-label">' + (F.mode === 'form' ? '그 밖의 관련 자료' : '첨부파일') + '</label>' +
                '<div>' + fileList + '</div>' +
                /* 업로드 칸은 전 화면 공용 모양 하나(uploadDrop) — 버튼 하나짜리를 두지 않는다(기획확인 4차 D-1) */
                V().uploadDrop('<b>첨부파일을 끌어다 놓거나 눌러서 선택</b>', 'RSKOCC.regAddFile()', { hint: true, style: 'margin-top:6px;' }) +
            '</div>' +
            /* 수시평가는 '실시했다'로 끝나지 않는다 — 감소대책을 수립·실행해야 완결된다.
             * 여기 적은 행이 그대로 개선조치가 되어 담당자의 [개선조치] 목록에 뜬다. */
            (F.mode === 'form' ? '' : '<div class="roc-modal-row roc-hz-sec">' +
                '<label class="form-label">실시 결과 — 유해위험요인과 감소대책 <span class="roc-req">*</span></label>' +
                '<p class="file-hint" style="margin-top:0;">여기 적은 행이 <b>개선조치</b>가 되어 담당자의 ' +
                    '<b>개선조치</b> 목록에 뜹니다. 조치를 끝내고 <b>개선 후 사진</b>을 올리면 완료됩니다.</p>' +
                '<div id="roc-hz-list">' + F.hazards.map(hazRowHtml).join('') + '</div>' +
                '<button type="button" class="btn btn-outline btn-sm" onclick="RSKOCC.hzAdd()">＋ 요인 추가</button>' +
            '</div>') +
            '<div class="roc-modal-row"><label class="form-label" for="roc-r-due">조치기한</label>' +
                '<input type="date" class="form-input" id="roc-r-due" value="' + esc(F.due) + '" min="' + esc(D().today()) + '" style="max-width:200px;">' +
                '<p class="file-hint">비워 두면 기한 없이 등록됩니다.</p></div>';
        V().openModal('수시 위험성평가 등록', body,
            '<button type="button" class="btn btn-secondary" onclick="DYV2.closeModal()">취소</button>' +
            '<button type="button" class="btn btn-primary" onclick="RSKOCC.doRegister()">등록</button>');
    }
    function regAddFile() {
        F.files.push({ name: '첨부_' + (F.files.length + 1) + '.pdf' });
        toast('목록에 추가했습니다 — 파일 저장은 문서관리 연계 후 적용됩니다'); renderRegister();
    }
    function regDelFile(i) { F.files.splice(i, 1); renderRegister(); }
    /* 조직도(ORGPICK 'deptId' 모드)에서 호출 — 표시는 부서명, 저장은 deptId */
    function pickDept(id, name) {
        if (!canRegisterFor(id)) { deptDeny(id); return; }
        captureRegister();
        var prev = F.deptId;
        F.deptId = id;
        /* 담당자는 부서에 딸려 있다(A-19) — 부서를 바꾸면 옛 부서 사람으로 고른 담당자를 비운다.
           남겨 두면 다른 부서 사람이 조치 담당자가 되어 그 건을 볼 수 없다. */
        var cleared = 0;
        if (prev && prev !== id && window.ORGPICK) {
            (F.hazards || []).forEach(function (h) {
                if (h.owner && !ORGPICK.memberInDept(h.owner, id)) { h.owner = ''; cleared++; }
            });
        }
        if (cleared) { renderRegister(); toast('부서를 바꿔 담당자 ' + cleared + '명을 비웠습니다 — 새 부서 사람 중에서 다시 고르세요.'); return; }
        var inp = document.getElementById('roc-r-deptname'); if (inp) inp.value = name;
    }
    function onReasonChange() { captureRegister(); renderRegister(); }
    function captureRegister() {
        /* 부서는 조직도 선택 시 F.deptId 에 이미 반영되어 있다(읽기전용 입력이라 DOM 에서 읽지 않는다) */
        var el = function (id) { return document.getElementById(id); };
        if (el('roc-r-reason')) F.reason = el('roc-r-reason').value;
        if (el('roc-r-date')) F.date = el('roc-r-date').value;
        if (el('roc-r-desc')) F.desc = (el('roc-r-desc').value || '').trim();
        if (el('roc-r-due')) F.due = el('roc-r-due').value;
        if (el('roc-r-acc')) F.accident = (el('roc-r-acc').value || '').trim();
        if (el('roc-r-resume')) F.resumeDate = el('roc-r-resume').value;
        /* 재렌더 전에 반드시 부른다 — 안 그러면 사진 한 장 올릴 때마다 적어 둔 글이 날아간다 */
        F.hazards.forEach(function (h, i) {
            if (el('roc-hz-n' + i)) h.name = el('roc-hz-n' + i).value;
            if (el('roc-hz-c' + i)) h.cause = el('roc-hz-c' + i).value;
            if (el('roc-hz-a' + i)) h.action = el('roc-hz-a' + i).value;
            if (el('roc-hz-o' + i)) h.owner = el('roc-hz-o' + i).value;
        });
    }
    function hzAdd() {
        captureRegister();
        if (F.hazards.length >= 10) { toast('한 번에 최대 10건까지 등록합니다.'); return; }
        F.hazards.push(newHazard()); renderRegister();
    }
    /* 시설물 지정 — 정기 검수 행과 같은 GUI(DYFACIL 인라인 대장). 새 창을 겹치지 않는다. */
    function hzPickFacil(i) {
        if (!global.DYFACIL) { toast('시설물 대장을 불러오지 못했습니다.'); return; }
        DYFACIL.toggle('roc-hz-ff' + i, 'RSKOCC.hzSetFacil' + i);
    }
    function hzSetFacil(i, no, nm) {
        var h = F.hazards[i]; if (!h) return;
        h.facilNo = no; h.facilNm = nm || (global.DYFACIL ? DYFACIL.label(no) : '');
        h.facilNa = false;   /* 지정하면 '해당 없음'은 자동으로 풀린다 — 둘은 배타다 */
        renderRegister();
        toast('시설물 지정: ' + (h.facilNm || no));
    }
    function hzNaFacil(i) {
        var h = F.hazards[i]; if (!h) return;
        h.facilNo = ''; h.facilNm = ''; h.facilNa = true;
        renderRegister(); toast('시설물 해당 없음으로 표시');
    }
    function hzClearFacil(i) {
        var h = F.hazards[i]; if (!h) return;
        h.facilNo = ''; h.facilNm = ''; h.facilNa = false;
        renderRegister(); toast('미지정으로 되돌림');
    }
    function hzDel(i) {
        captureRegister();
        if (F.hazards.length <= 1) { toast('최소 1건은 있어야 합니다 — 내용을 지워서 비워 두세요.'); return; }
        F.hazards.splice(i, 1); renderRegister();
    }
    /* 담당자는 조직도(ORGPICK member)로만 고른다 — 모달 안이라 별도 모달을 띄우지 않고 필드 아래 펼친다 */
    function hzPickOwner(i) {
        captureRegister();
        /* 후보는 등록 부서 사람만(A-19). 부서를 아직 안 골랐으면 먼저 고르게 한다 */
        if (!F.deptId) { toast('부서를 먼저 고르세요 — 담당자는 그 부서 사람 중에서 고릅니다.'); return; }
        window.ORGPICK && ORGPICK.toggle('roc-hz-of' + i, 'member', 'RSKOCC.hzOwnerPicked' + i, { rootId: F.deptId });
    }
    function hzDelPhoto(i, n) {
        captureRegister();
        (F.hazards[i].beforePhotos || []).splice(n, 1); renderRegister();
    }
    /* uploadDrop/ORGPICK 은 전역 함수 경로 문자열을 부르므로 행 번호별 얇은 진입점을 만들어 둔다 */
    function wireHazardHooks() {
        for (var i = 0; i < 10; i++) (function (n) {
            global.RSKOCC['hzPick' + n] = function (files) {
                captureRegister();
                var h = F.hazards[n]; if (!h) return;
                h.beforePhotos = (h.beforePhotos || []).concat(files).slice(0, V().FILE_LIMITS.maxCount);
                renderRegister(); toast('개선 전 사진 ' + files.length + '건 첨부');
            };
            global.RSKOCC['hzOwnerPicked' + n] = function (v) {
                captureRegister();
                var h = F.hazards[n]; if (!h) return;
                h.owner = v; renderRegister();
            };
            /* 시설물 선택 콜백 — DYFACIL.toggle 이 (시설물번호, 시설물명) 으로 부른다 */
            global.RSKOCC['hzSetFacil' + n] = function (no, nm) {
                captureRegister();
                hzSetFacil(n, no, nm);
            };
        })(i);
    }
    function doRegister() {
        if (!canRegister()) { toast('수시평가 등록은 부서 담당자 본인이 수행합니다.'); return; }
        captureRegister();
        if (!F.deptId || !F.reason || !F.date || !F.desc) { toast('부서·사유·발생일·내용을 모두 입력하세요.'); return; }
        /* 저장 경로에도 같은 판정 — 버튼만 감추면 전역 호출(RSKOCC.pickDept)로 뚫린다 */
        if (!canRegisterFor(F.deptId)) { deptDeny(F.deptId); return; }
        /* 재해 건은 작업 재개 시점이 곧 법정 기한이라 비워 두면 기한을 셀 수 없다 */
        if (isAccident()) {
            if (!F.accident) { toast('재해 개요를 입력하세요.'); var a = document.getElementById('roc-r-acc'); if (a) a.focus(); return; }
            if (!F.resumeDate) { toast('작업 재개 예정일을 입력하세요 — 그 전까지 평가를 마쳐야 합니다.'); var r2 = document.getElementById('roc-r-resume'); if (r2) r2.focus(); return; }
        }
        /* 양식 방식은 작성한 양식이 있어야 한다 */
        if (F.mode === 'form' && !F.formFile) { toast('작성한 파일을 올리세요 — 2단계'); return; }
        var hz = F.hazards.filter(function (h) {
            return String(h.name || '').trim() && String(h.action || '').trim();
        });
        /* 담당자는 등록 부서 사람만(A-19) — 조직도를 좁혀도 전역 호출로 다른 값이 들어올 수 있다 */
        if (window.ORGPICK && F.hazards.some(function (h) { return !ORGPICK.memberInDept(h.owner, F.deptId); })) {
            toast('담당자는 ' + D().deptName(F.deptId) + ' 사람 중에서 고릅니다 — 다른 부서 사람이 지정된 행이 있습니다.');
            return;
        }
        /* 요인만 적고 대책이 비면 '평가는 했는데 조치는 없는' 기록이 남는다 — 그 상태로 넘기지 않는다 */
        if (!hz.length) {
            toast(F.mode === 'form' ? '개선조치로 챙길 요인·대책을 최소 1건 적으세요 — 3단계' : '유해위험요인과 위험성 감소대책을 최소 1건 입력하세요.');
            var el = document.getElementById('roc-hz-n0'); if (el) el.focus();
            return;
        }
        if (F.due && F.due < D().today()) {
            toast('조치기한은 오늘(' + D().today() + ') 이후로 정합니다.');
            var de = document.getElementById('roc-r-due'); if (de) de.focus();
            return;
        }
        /* 방식 전환 경고(2026-12-15) — 직접 입력에서 적어 둔 원인·개선 전 사진은 양식 방식으로 저장하면 남지 않는다.
           조용히 버리지 않고 한 번 알린 뒤, [등록]을 다시 눌러야 저장한다(새 창을 띄우지 않는다 — 단일 모달). */
        var dropN = F.mode === 'form' ? dropCount() : 0;
        if (dropN && !F.dropOk) { F.dropOk = true; renderRegister(); toast('직접 입력에 적은 원인·개선 전 사진은 저장되지 않습니다 — 그대로 등록하려면 [등록]을 한 번 더 누르세요'); return; }
        var it = D().addOccasional({
            year: state.year, deptId: F.deptId, reason: F.reason,
            date: F.date, desc: F.desc, files: F.files,
            accident: F.accident, resumeDate: F.resumeDate,
            /* 원본에는 **적은 그대로** 남긴다 — 개선조치는 요인·대책이 모두 채워진
               행에서만 생기지만(addOccasional 내부에서 다시 거른다), 부분 입력 행을
               저장 단계에서 지워 버리면 담당자가 적어 둔 내용이 소리 없이 사라진다. */
            /* 양식 방식은 화면에 보이는 요인·대책·담당자만 저장한다 — 직접 입력에서 적다 바꾼
               원인·사진이 보이지 않는 채로 실리지 않게(그 내용은 올린 양식이 정본이다). 시설물은 양식 행에도 있다(12-15) */
            hazards: F.mode === 'form'
                ? F.hazards.map(function (h) { return Object.assign(newHazard(), { name: h.name, action: h.action, owner: h.owner, facilNo: h.facilNo || '', facilNm: h.facilNm || '', facilNa: !!h.facilNa }); })
                : F.hazards,
            due: F.due,
            mode: F.mode, formFile: F.mode === 'form' ? F.formFile : null,
            formVer: F.mode === 'form' && D().occForm() ? D().occForm().ver : 0
        });
        if (it && it.error) { toast(it.error); return; }
        V().closeModal();
        toast('수시평가 등록 · 개선조치 ' + hz.length + '건 생성 — 목록의 [조치 상세]에서 조치를 마무리하세요');
        render();
    }

    /* =============== 안전관리자 검토 ===============
     * 안전관리자가 외부 용역이라 시스템에 로그인해 직접 완료를 누를 수 없다.
     * 오프라인으로 검토·서명을 받아 온 파일을 담당자가 올리면 그 시점이 검토 완료다.
     * 시스템이 확인하지 못하는 부분(서명의 진위)은 감추지 않고 화면에 그대로 밝힌다. */
    function openReviewFile(id) {
        if (!canReview()) { toast('안전관리자 검토 서명은 주관부서(재난안전과) 담당자가 첨부합니다.'); return; }
        var o = D().occasionalOf(id); if (!o) return;
        RV_FROM_FORM = '';
        /* 양식 방식이고 작성본에 안전관리자 서명이 들어 있으면 같은 파일을 검토파일로 쓴다(2026-12-15 — 두 번 올리지 않게) */
        var useForm = (o.mode === 'form' && o.formFile)
            ? '<div class="roc-modal-row" style="margin-bottom:8px;"><button type="button" class="btn btn-outline btn-sm" onclick="RSKOCC.useFormAsReview(\'' + esc(id) + '\')">부서 작성본을 검토파일로 쓰기</button>' +
                '<span class="file-hint" style="display:block;margin-top:4px;">작성본 <b>' + esc(o.formFile.name) + '</b>에 안전관리자 확인·서명이 들어 있을 때만 씁니다. 따로 받은 서명본이 있으면 아래에 올립니다.</span></div>'
            : '';
        V().openModal('안전관리자 검토파일 등록',
            '<p style="font-size:var(--fs-13);margin:0 0 8px;">' + esc(D().deptName(o.deptId)) + ' · ' + esc(o.date) + '</p>' +
            '<div class="check-notice" style="margin-bottom:10px;">담양군은 상시근로자 300명 미만이라 안전관리자를 <b>외부 용역</b>으로 두고 있어, ' +
                '안전관리자가 이 시스템에서 직접 검토 완료를 누를 수 없습니다. ' +
                '<b>서명받은 검토파일을 올리면 검토 완료로 처리</b>됩니다. 서명의 진위는 시스템이 확인하지 않습니다.</div>' +
            useForm +
            /* 실제 파일 선택 — DYV2.uploadDrop opts.pick (형식·용량 검증 포함) */
            V().uploadDrop(
                '<div style="font-weight:700;">클릭하여 안전관리자 서명 검토파일 선택</div>' +
                '<div style="font-size:var(--fs-12);color:var(--text-gray);margin-top:4px;">또는 파일을 이 영역에 끌어다 놓으세요</div>',
                null, { hint: true, pick: 'RSKOCC.onPickReview' }) +
            '<div id="roc-picked" class="rl-picked" aria-live="polite"></div>' +
            '<div class="roc-modal-row" style="margin-top:10px;"><label class="form-label" for="roc-rv-name">파일명</label>' +
                '<input type="text" class="form-input" id="roc-rv-name" value="' + esc(o.id + '_안전관리자검토_서명본.pdf') + '"></div>' +
            '<div class="roc-modal-row"><label class="form-label" for="roc-rv-by">안전관리자(검토자)</label>' +
                '<input type="text" class="form-input" id="roc-rv-by" placeholder="예: ○○안전기술원 김○○" style="max-width:280px;"></div>' +
            /* 검토일은 업로드일과 다르다 — 외부 용역이 검토를 마친 날을 적는다.
               비워 두면 등록일로 기록되며 그 사실을 안내로 밝힌다. */
            '<div class="roc-modal-row"><label class="form-label" for="roc-rv-at">검토일</label>' +
                '<input type="date" class="form-input" id="roc-rv-at" value="' + esc(o.reviewedAt || '') + '" max="' + esc(D().today()) + '" style="max-width:200px;">' +
                '<span class="file-hint">안전관리자가 검토를 마친 날입니다. 비워 두면 오늘 등록일로 기록됩니다.</span></div>',
            '<button type="button" class="btn btn-secondary" onclick="DYV2.closeModal()">취소</button>' +
            '<button type="button" class="btn btn-primary" onclick="RSKOCC.doReviewFile(\'' + id + '\')">등록 · 검토완료</button>');
    }
    /* uploadDrop(pick) 콜백 — 고른 파일명이 파일명 칸에 자동으로 들어간다 */
    var RV_FROM_FORM = '';
    function useFormAsReview(id) {
        var o = D().occasionalOf(id); if (!o || !o.formFile) return;
        RV_FROM_FORM = id;
        var el = document.getElementById('roc-rv-name'); if (el) el.value = o.formFile.name;
        var slot = document.getElementById('roc-picked');
        if (slot) slot.innerHTML = '<span class="chip-status chip-sm success">부서 작성본 사용</span> <b>' + esc(o.formFile.name) + '</b>';
        toast('부서 작성본을 검토파일로 씁니다');
    }
    function onPickReview(files) {
        RV_FROM_FORM = '';
        var f = files && files[0]; if (!f) return;
        var el = document.getElementById('roc-rv-name');
        if (el) el.value = f.name;
        var slot = document.getElementById('roc-picked');
        if (slot) {
            var kb = f.size < 1048576 ? (f.size / 1024).toFixed(0) + 'KB' : (f.size / 1048576).toFixed(1) + 'MB';
            slot.innerHTML = '<span class="chip-status chip-sm success">선택됨</span> <b>' + esc(f.name) + '</b>' +
                ' <span class="rl-picked-size">' + kb + '</span>';
        }
        toast('파일 선택: ' + f.name);
    }
    function doReviewFile(id) {
        if (!canReview()) { toast('안전관리자 검토 서명은 주관부서(재난안전과) 담당자가 첨부합니다.'); return; }
        var nameEl = document.getElementById('roc-rv-name');
        var byEl = document.getElementById('roc-rv-by');
        var atEl = document.getElementById('roc-rv-at');
        var name = ((nameEl && nameEl.value) || '').trim();
        if (!name) { toast('파일명을 입력하세요.'); if (nameEl) nameEl.focus(); return; }
        /* 이 단계가 남기는 것은 '누가 검토했는가'다 — 이름 없이 검토완료로 넘기면
           외부 용역 안전관리자의 검토 사실을 소명할 수 없고, 이력에도 '안전관리자'
           라는 총칭만 남는다. 파일명과 같은 강도로 막는다. */
        var by = ((byEl && byEl.value) || '').trim();
        if (!by) { toast('검토한 안전관리자 이름을 입력하세요.'); if (byEl) byEl.focus(); return; }
        var at = ((atEl && atEl.value) || '').trim();
        if (at && at > D().today()) { toast('검토일은 오늘(' + D().today() + ') 이전 날짜로 적습니다.'); if (atEl) atEl.focus(); return; }
        var o2 = D().occasionalOf(id);
        var fromForm = RV_FROM_FORM === id && o2 && o2.formFile && name === o2.formFile.name;
        var rv = D().setOccReviewFile(id, name, by, at, fromForm);
        if (rv && rv.error) { toast(rv.error); return; }
        V().closeModal(); toast('안전관리자 검토파일 등록 · 검토완료 처리'); render();
    }
    /* 해제는 안전관리자 서명 검토본을 지우고 검토완료를 되돌린다 — 종전에는 누르는 즉시
       지워졌다. 되돌릴 수 없는 회수이므로 무엇이 사라지는지 밝히고 한 번 확인받는다(§4 CRUD). */
    function clearReviewFile(id) {
        if (!canReview()) { toast('안전관리자 검토 서명은 주관부서(재난안전과) 담당자가 첨부합니다.'); return; }
        var o = D().occasionalOf(id); if (!o) return;
        V().openModal('검토파일 해제 — ' + esc(o.id || id),
            '<p>안전관리자 검토파일을 지우고 <b>검토완료</b>를 해제합니다. 지운 파일은 되살릴 수 없으며, ' +
            '다시 검토완료로 만들려면 서명된 검토파일을 새로 등록해야 합니다.</p>',
            '<button class="btn btn-outline" onclick="DYV2.closeModal()">취소</button>' +
            '<button class="btn btn-primary" onclick="RSKOCC.doClearReviewFile(\'' + esc(id) + '\')">해제</button>');
    }
    function doClearReviewFile(id) {
        if (!canReview()) { toast('안전관리자 검토 서명은 주관부서(재난안전과) 담당자가 첨부합니다.'); return; }
        D().setOccReviewFile(id, '');
        V().closeModal();
        toast('검토파일 삭제 · 검토완료 해제'); render();
    }

    /* =============== 이력 =============== */
    function openView(id) {
        var o = D().occasionalOf(id); if (!o) return;
        var LABELS = { REGISTER:'등록', REVIEW:'검토', NOTIFY:'알림', STATUS:'상태변경', FORM:'작성본' };
        var rows = (o.history || []).map(function (h) {
            return '<div style="display:flex;gap:12px;padding:8px 0;border-bottom:1px dashed var(--card-line);font-size:13px;">' +
                '<span style="width:130px;font-size:12px;color:var(--text-gray);">' + esc(h.at) + '</span>' +
                '<span class="chip-mini st-doing" style="flex:none;">' + esc(LABELS[h.type] || h.type) + '</span>' +
                '<span style="flex:1;">' + esc(h.memo) + (h.by ? '<span style="font-size:var(--fs-12);color:var(--text-gray);margin-left:6px;">— ' + esc(h.by) + '</span>' : '') + '</span>' +
            '</div>';
        }).join('');
        V().openModal(esc(o.id) + ' 이력',
            '<div style="font-size:13px;color:var(--text-gray);margin-bottom:10px;">' +
                '부서 <b style="color:var(--text-black);">' + esc(D().deptName(o.deptId)) + '</b> · ' +
                '사유 <b style="color:var(--text-black);">' + esc((D().OCC_REASONS[o.reason] || {}).label || o.reason) + '</b> · ' +
                '발생일 <b style="color:var(--text-black);">' + esc(o.date) + '</b> · ' +
                '작성 방식 <b style="color:var(--text-black);">' + (o.mode === 'form' ? '양식 작성' + (o.formVer ? ' v' + esc(o.formVer) : '') : '직접 입력') + '</b>' +
            '</div>' + (o.mode === 'form' && o.formFile ? '<div style="margin-bottom:10px;">' + modeLine(o) + '</div>' : '') +
            '<div>' + rows + '</div>',
            '<button type="button" class="btn btn-primary" onclick="DYV2.closeModal()">닫기</button>');
    }

    function init(mountId) {
        state.mount = document.getElementById(mountId);
        if (!state.mount) return;
        var q = new URLSearchParams(location.search);
        var yr = q.get('year'); if (yr) state.year = +yr;
        render();
        /* rsk-my에서 진입한 프리필 부서 */
        var pre = q.get('dept');
        if (q.get('new') === '1') openRegister(pre || '');
    }

    global.RSKOCC = {
        init: init, setYear: setYear, setReason: setReason,
        /* 등록은 반드시 실시 사유 선택을 거친다 (2026-07-30 회의) */
        openReasonGate: openReasonGate, downloadForm: downloadForm, onReasonChange: onReasonChange,
        /* 작성 방식 · 양식 (2026-12-14) */
        setMode: setMode, onPickFilled: onPickFilled, clearFilled: clearFilled, openFilled: openFilled,
        openFormAdmin: openFormAdmin, onPickForm: onPickForm, confirmClearForm: confirmClearForm, doClearForm: doClearForm, downloadFormVer: downloadFormVer,
        resetDemo: resetDemo, doResetDemo: doResetDemo,
        openRegister: openRegister, pickDept: pickDept, regAddFile: regAddFile, regDelFile: regDelFile, doRegister: doRegister,
        /* 실시 결과 행 (유해위험요인 → 개선조치) */
        hzAdd: hzAdd, hzDel: hzDel, hzPickOwner: hzPickOwner, hzDelPhoto: hzDelPhoto,
        /* 행 시설물 — FMS 시설물 대장(SCR-FAC-001) 연계. 선택 항목이다 */
        hzPickFacil: hzPickFacil, hzClearFacil: hzClearFacil, hzNaFacil: hzNaFacil,
        openImp: openImp, remindOne: remindOne,
        /* 안전관리자 검토 — 서명 파일 등록이 곧 검토 완료 */
        openReviewFile: openReviewFile, onPickReview: onPickReview, useFormAsReview: useFormAsReview,
        openReplace: openReplace, onPickReplace: onPickReplace, doReplace: doReplace, doReviewFile: doReviewFile, clearReviewFile: clearReviewFile, doClearReviewFile: doClearReviewFile,
        openView: openView
    };
    wireHazardHooks();   /* 행별 uploadDrop/ORGPICK 진입점을 RSKOCC 에 붙인다 */
})(window);
