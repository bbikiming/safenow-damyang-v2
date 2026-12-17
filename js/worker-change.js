/* =====================================================================
   worker-change.js · 현업근로자 관리 › 작업내용 변경 이력 (전역 WKCHG)
   ---------------------------------------------------------------------
   2026-11-16 임영준 주무관 2차 통화 — «작업내용 변경되는 거까지 여기서 등록을 시켜야지만이 기타 교육
   등록할 때 대상자가 뜨거든요». 현업근로자 명단에서 현업업무를 바꾸면(변경일 필수) 여기 한 줄이 남고,
   그 변경일 이후 «작업내용 변경 시 교육» 기록이 법정 최소 시간(별표4)을 채웠으면 이수다 — 기록은 있는데 시간이 모자라면
   «시간 미달»(기타교육 카드의 «법정 최소 미달»과 같은 판정). 판정은 DYEDU(dutyChanges · changeEduRecord) 한 곳.
   이 화면은 기록을 만들지 않는다 — 변경은 명단에서, 교육은 기타교육에서 한다(같은 입력을 두 곳에 두지 않는다).
   조회 범위: 부서 담당자는 자기 부서, 재난안전과·군수는 전 부서(DYROLE.inScope).
   근거 문서: docs/planning/기획-안전보건교육-채용시·기타검토전용·현업근로자관리-2차통화-20261116-v1.md §4-3
   ===================================================================== */
(function (global) {
    'use strict';
    var V = function () { return global.DYV2; };
    var E = function () { return global.DYEDU; };
    function esc(s) { return V().esc(String(s == null ? '' : s)); }
    var state = { mount: null, q: '', dept: '', edu: '' };

    function inScope(deptId) { var R = global.DYROLE; return !R || !R.inScope || R.inScope(deptId); }
    function chips(list) {
        return (list || []).map(function (n) {
            var d = E().dutyOf(n);
            return d ? '<span class="chip-status chip-sm info" title="' + esc(d.no + '. ' + d.text) + '">' + esc(d.short) + '</span>' : '';
        }).join(' ') || '<span class="file-hint">없음</span>';
    }
    /* 상태 판정은 DYEDU.dutyChangeState 한 곳 — 시간 미달은 미이수 쪽이다. 해당 없음·새 변경으로 본 줄은 어느 쪽에도 세지 않는다 */
    function done(x) { return x.state === 'DONE'; }
    function todo(x) { return x.state === 'TODO' || x.state === 'SHORT'; }
    var ASIDE = { NONE: '해당 없음', NEXT: '다음 변경으로 봄', LEFT: '명단에서 제외됨' };
    function render() {
        if (!state.mount) return;
        var all = E().dutyChanges().filter(function (x) { return inScope(x.worker.deptId); });
        var list = all.filter(function (x) {
            /* 조건·검색은 줄에 보이는 부서(바꿀 때의 부서)로 — 누가 볼 수 있는지는 지금 부서로 정한다 */
            if (state.dept && (x.log.deptId || x.worker.deptId) !== state.dept) return false;
            if (state.edu === 'done' && !done(x)) return false;
            if (state.edu === 'todo' && !todo(x)) return false;
            return EDUFILTER.match(state.q, [x.worker.name, E().deptName(x.log.deptId || x.worker.deptId)]);
        });
        var todoN = all.filter(todo).length;
        var depts = {}; all.forEach(function (x) { depts[x.log.deptId || x.worker.deptId] = 1; });
        var deptIds = Object.keys(depts);
        var head = EDUFILTER.bar([
            { type: 'search', id: 'wc-q', value: state.q, placeholder: '이름·부서 검색', on: "WKCHG.setF('q', this.value)" },
            /* 고를 부서가 하나뿐이면 두지 않는다(§12 — 부서 담당자 화면) */
            deptIds.length > 1 ? { type: 'select', id: 'wc-dept', value: state.dept, label: '부서',
              options: [['', '부서 전체']].concat(deptIds.map(function (d) { return [d, E().deptName(d)]; })),
              on: "WKCHG.setF('dept', this.value)" } : null,
            { type: 'select', id: 'wc-edu', value: state.edu, label: '교육',
              options: [['', '교육 전체'], ['todo', '교육 미이수'], ['done', '교육 이수']], on: "WKCHG.setF('edu', this.value)" }
        ], { count: list.length, unit: '건', reset: 'WKCHG.resetF()',
            actions: E().canRegister() ? '<a class="btn btn-primary" href="edu-workers.html">담당 업무 바꾸기</a>' : '' });
        /* 0건이면 요약 줄을 두지 않는다 — 빈 표가 같은 말을 한다(2차 통화 검토 C-8) */
        var sum = all.length ? '<p class="file-hint edu-duty-sum">작업내용 변경 <b>' + all.length + '</b>건' +
            /* 미이수 0건이면 그 문장을 감춘다(11-18 개발서버 QA 4-3) */
            (todoN ? ' · <button type="button" class="edu-cancel-link" onclick="WKCHG.setF(\'edu\', \'todo\')">작업내용 변경 시 교육 미이수 <b>' + todoN + '</b>건</button>' : '') +
            ' — 담당 업무는 현업근로자 명단의 [수정]에서 바꿉니다.</p>' : '';
        var rows = list.length ? list.map(function (x) {
            var w = x.worker, l = x.log;
            var supMode = w.category === 'SUPERVISOR';
            var canReg = E().canActOwnDept(w.deptId);
            /* 관리감독자 기타 교육은 메뉴에서 뺐다(2026-12-01) — 그 화면으로 보내지 않는다 */
            var regBtn = canReg && !supMode ? ' <a class="btn btn-primary btn-sm" href="edu-etc.html?type=change&worker=' + encodeURIComponent(w.id) + '">기타 교육 등록</a>' : '';
            var edu = ASIDE[x.state]
                ? '<span class="file-hint">' + ASIDE[x.state] + '</span>'
                : done(x)
                ? '<span class="chip-status chip-sm ' + V().toneOf('완료') + '">이수</span> <span class="file-hint">' + esc(x.edu.date) + (x.edu.via ? ' · ' + esc(x.edu.via) : '') + '</span>'
                : x.edu
                ? '<span class="chip-status chip-sm ' + V().toneOf('미제출') + '" title="' + esc(x.edu.date + ' 교육 ' + x.edu.got + 'h — 법정 최소 ' + x.edu.need + 'h') + '">시간 미달</span>' +
                  ' <span class="file-hint">' + x.edu.got + ' / ' + x.edu.need + 'h</span>' + regBtn
                : '<span class="chip-status chip-sm ' + V().toneOf('미제출') + '">미이수</span>' + regBtn;
            return '<tr>' +
                '<td style="white-space:nowrap;">' + esc(l.at) + '</td>' +
                '<td style="white-space:nowrap;">' + esc(E().deptName(l.deptId || w.deptId)) + '</td>' +
                '<td class="edu-name" style="white-space:nowrap;">' + esc(E().personLabel(w.id)) + '</td>' +
                '<td style="white-space:nowrap;">' + esc(E().empLabel(w.empType)) + '</td>' +
                '<td>' + chips(l.from) + ' → ' + chips(l.to) + '</td>' +
                '<td>' + edu + '</td>' +
                '<td>' + esc(l.by || '') + '</td>' +
                /* 잘못 바꿨을 때 — 가장 최근 변경이고 교육 기록이 없을 때만(DYEDU.canUndoDuty) */
                '<td class="col-action">' + (E().canUndoDuty(w.id, l) ? '<button type="button" class="btn btn-outline btn-sm" onclick="WKCHG.confirmUndo(\'' + w.id + '\')">변경 취소</button>' : '') + '</td>' +
            '</tr>';
        }).join('') : '<tr><td colspan="8"><div class="v2-empty">' + (all.length ? '조건에 맞는 변경 기록이 없습니다.' : '아직 작업내용 변경 기록이 없습니다 — 현업근로자 명단의 [수정]에서 담당 업무를 바꾸면 여기 남습니다.') + '</div></td></tr>';
        state.mount.innerHTML = head + sum +
            '<div class="edu-card"><div class="edu-scroll"><table class="table-figma table-compact"><thead><tr>' +
                '<th>변경일</th><th>부서</th><th>성명</th><th style="white-space:nowrap;">고용형태</th><th>현업업무 변경</th><th>작업내용 변경 시 교육</th><th>등록자</th><th></th>' +
            '</tr></thead><tbody>' + rows + '</tbody></table></div></div>';
    }
    function confirmUndo(id) {
        var w = E().workerOf(id); if (!E().canUndoDuty(id)) { V().toast('취소할 수 없는 변경입니다.'); return; }
        var l = w.dutyLog[w.dutyLog.length - 1];
        V().openModal('작업내용 변경 취소',
            '<p style="font-size:var(--fs-13);"><b>' + esc(w.name) + '</b>의 ' + esc(l.at) + ' 변경을 지우고 현업업무를 변경 전으로 되돌립니다.</p>' +
            '<p style="margin:6px 0;">' + chips(l.to) + ' → ' + chips(l.from) + '</p>' +
            '<p class="file-hint">잘못 바꿨을 때만 취소합니다. «작업내용 변경 시 교육» 대상자에서도 빠집니다.</p>',
            '<button type="button" class="btn btn-secondary" onclick="DYV2.closeModal()">닫기</button>' +
            '<button type="button" class="btn btn-primary" onclick="WKCHG.doUndo(\'' + id + '\')">변경 취소</button>');
    }
    function doUndo(id) {
        var ok = E().undoDutyChange(id, global.DYROLE && global.DYROLE.actorLabel ? global.DYROLE.actorLabel() : '');
        V().closeModal(); V().toast(ok ? '작업내용 변경을 취소했습니다.' : '취소할 수 없는 변경입니다.'); render();
    }
    function setF(k, v) { state[k] = v; EDUFILTER.rerender(render); }
    function resetF() { state.q = ''; state.dept = ''; state.edu = ''; render(); }
    function init(mountId) {
        state.mount = document.getElementById(mountId);
        if (!state.mount) return;
        /* ?edu=todo — 현업근로자 명단 «변경 후 교육 미이수» · 기타교육 «모두 보기» */
        var q = new URLSearchParams(location.search).get('edu');
        if (q === 'todo' || q === 'done') state.edu = q;
        render();
    }
    global.WKCHG = { confirmUndo: confirmUndo, doUndo: doUndo, init: init, setF: setF, resetF: resetF };
})(window);
