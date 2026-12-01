/* =====================================================================
   edu-workers.js · 현업근로자 관리 › 현업근로자 명단 (전역 EDUW)
   ---------------------------------------------------------------------
   2026-11-30 임영준 주무관 통화로 다시 짰다 — docs/planning/기획-현업근로자등록-구분·지정일제거-20261130-v1.md
   · 직접 등록 = 현업근로자. 받는 값은 이름 · 현업업무(6가지, 1개 이상) · 고용형태 · 채용일 · 계약기간(기간제·일용)
   · «구분»(사무직·비사무직·판매·관리감독자)과 «관리감독자 지정일»은 없다 — 열 · 필터 · 입력 · [지정일 등록] 모두.
     관리감독자는 재난안전과가 따로 지정하고, 이 명단에 싣지 않는다. 되살리지 말 것(추가 요청이 오면 그때 설계한다)
   · 모든 줄에 [수정] 하나 — 담당 업무(현업업무)를 바꾸면 작업내용 변경 이력에 남고 기타교육 «작업내용 변경 시 교육»
     대상자로 올라간다(2026-11-30 15:56 통화 «현업근로자 명단에 변경을 할 수 있는 거를 만들어 가지고»).
     인사연동분(source='HR')은 인사정보가 읽기 전용이고 [수정]에서 업무만 바꾼다
   표준: 배지 chip-status+DYV2.toneOf · 표 .table-figma · 필터 EDUFILTER
   ===================================================================== */
(function (global) {
    'use strict';
    var V = function () { return global.DYV2; };
    var E = function () { return global.DYEDU; };
    /* 계약기간을 받아야 하는 고용형태 — 채용시교육 필요시간 판정에 쓰인다 */
    function needsContract(emp) { return emp === 'CONTRACT' || emp === 'DAILY'; }
    function esc(s) { return V().esc(String(s == null ? '' : s)); }
    function toast(m) { V().toast(m); }

    var state = { mount: null, fDept: '', fEmp: '', fSrc: '', fQ: '', fYear: '', fDuty: '' };
    var F = null;
    var PEND = {};   /* 업무가 바뀐 뒤 «작업내용 변경 시 교육»을 아직 못 채운 사람 */

    /* 조회 범위 — 이 화면은 근로자 **개인 정보**(이름·채용일·고용형태·계약기간)를 다룬다.
       종전에는 누구로 접속해도 전 부서 명단이 보였다. 판정은 DYROLE.inScope 한 곳이고
       화면이 p.deptId 로 직접 거르지 않는다(CLAUDE.md §12). 부서별 인원 집계는 이수현황이
       맡으므로 여기서 범위를 좁혀도 총괄 관리가 막히지 않는다. */
    function inScope(deptId) {
        var R = global.DYROLE;
        return !R || !R.inScope || R.inScope(deptId);
    }
    /* ===== 조작 권한 — 판정은 DYEDU.canActOwnDept 한 곳이다 =====
     * 버튼만 감추면 전역 호출로 뚫리므로 진입·저장 함수에도 같은 판정을 건다. */
    /* 명단 등록·수정·삭제는 그 부서 담당자만 — 재난안전과도 자기 부서만(11-17 개발 확인 요청 5-2).
       공용 denyMsg 는 «또는 재난안전과 담당자»라고 말하므로 이 화면은 따로 말한다 */
    function deny(deptId) {
        var R = global.DYROLE && global.DYROLE.current ? global.DYROLE.current() : null;
        if (R && R.tier !== 'staff') { toast(E().denyMsg(deptId)); return; }
        toast((deptId ? E().deptName(deptId) + ' 명단은 ' : '현업근로자 명단은 ') + '그 부서 담당자가 등록·수정합니다.');
    }
    function render() {
        if (!state.mount) return;
        var all = E().rosterWorkers().filter(function (w) { return inScope(w.deptId); });
        var list = all.filter(function (w) {
            if (state.fDept && w.deptId !== state.fDept) return false;
            if (state.fEmp && w.empType !== state.fEmp) return false;
            if (state.fSrc && w.source !== state.fSrc) return false;
            if (state.fYear && String(w.hireDate || '').slice(0, 4) !== state.fYear) return false;
            if (state.fDuty === 'any' && !E().isDutyWorker(w)) return false;
            if (state.fDuty === 'none' && E().isDutyWorker(w)) return false;
            if (/^[1-6]$/.test(state.fDuty || '') && (w.duties || []).indexOf(+state.fDuty) === -1) return false;
            return EDUFILTER.match(state.fQ, [w.name, E().deptName(w.deptId)]);
        });
        /* 고칠 수 있는 우리 부서 → 현업업무가 있는 사람 순(같은 묶음 안은 원래 차례). 전 부서를 보는 재난안전과에서
           [수정]이 첫 화면에 없으면 «변경할 수 있는 것이 없다»고 읽힌다(11-30 통화) */
        var rank = function (w) { return (E().canActOwnDept(w.deptId) ? 0 : 2) + (E().isDutyWorker(w) ? 0 : 1); };
        list = [0, 1, 2, 3].reduce(function (out, r) { return out.concat(list.filter(function (w) { return rank(w) === r; })); }, []);

        /* 부서 조건도 조회 범위를 따르고, 고를 부서가 하나뿐이면 두지 않는다(§12 — 2차 통화 검토 C-4) */
        var scopedDepts = E().deptCandidates().filter(function (d) { return inScope(d.id); });
        var head = EDUFILTER.bar([
            { type: 'search', id: 'ew-q', value: state.fQ, placeholder: '이름·부서 검색', on: "EDUW.setF('q', this.value)" },
            scopedDepts.length > 1 ? { type: 'select', id: 'ew-f-dept', value: state.fDept, label: '부서',
              options: [['', '부서 전체']].concat(scopedDepts.map(function (d) { return [d.id, d.name]; })),
              on: "EDUW.setF('dept', this.value)" } : null,
            /* 현업업무(고시 제2020-62호 별표 1) — 업무별 · 있음 · 없음 */
            { type: 'select', id: 'ew-f-duty', value: state.fDuty, label: '현업업무',
              options: [['', '현업업무 전체'], ['any', '현업업무 있음'], ['none', '현업업무 없음']]
                  .concat(E().DUTY_TYPES.map(function (d) { return [String(d.no), d.short]; })),
              on: "EDUW.setF('duty', this.value)" },
            { type: 'select', id: 'ew-f-emp', value: state.fEmp, label: '고용형태',
              options: [['', '고용형태 전체']].concat(Object.keys(E().EMP_LABEL).map(function (k) { return [k, E().EMP_LABEL[k]]; })),
              on: "EDUW.setF('emp', this.value)" },
            { type: 'select', id: 'ew-f-src', value: state.fSrc, label: '명단 출처',
              options: [['', '출처 전체']].concat(Object.keys(E().SRC_LABEL).map(function (k) { return [k, E().SRC_LABEL[k]]; })),
              on: "EDUW.setF('src', this.value)" },
            { type: 'select', id: 'ew-f-year', value: state.fYear, label: '채용연도',
              options: EDUFILTER.yearOptions(all.map(function (w) { return w.hireDate; }), '채용연도 전체'),
              on: "EDUW.setF('year', this.value)" }
        ], {
            count: list.length + ' / ' + all.length, unit: '명', reset: 'EDUW.resetF()',
            actions: E().canRegister() && E().canActOwnDept(E().defaultDeptId())
                ? '<button type="button" class="btn btn-primary" onclick="EDUW.openAdd()">＋ 직접 등록</button>'
                : '<span class="file-hint">명단 등록은 각 부서 담당자가 합니다</span>'
        });

        PEND = {};
        E().changePending('', false).forEach(function (w) { PEND[w.id] = 1; });
        var rows = list.length ? list.map(rowHtml).join('')
            : '<tr><td colspan="6"><div class="v2-empty">조건에 맞는 근로자가 없습니다.</div></td></tr>';
        /* 인사 연동 명단에는 사무직도 들어 있다 — 현업업무 유무로 나눠 수를 밝힌다(누르면 그 필터) */
        var st = E().dutyStats(all);
        var sum = '<p class="file-hint edu-duty-sum">' +
            '<button type="button" class="edu-cancel-link" onclick="EDUW.setF(\'duty\', \'any\')">현업업무 있음 <b>' + st.duty + '</b>명</button> · ' +
            '<button type="button" class="edu-cancel-link" onclick="EDUW.setF(\'duty\', \'none\')">현업업무 없음 <b>' + st.none + '</b>명</button>' +
            ' <span>— 현업업무 기준: ' + esc(E().DUTY_SOURCE) + (E().canRegister() && scopedDepts.length > 1 ? ' · 다른 부서 사람은 그 부서 담당자가 수정합니다' : '') + '</span></p>';
        var table =
            '<div class="edu-card"><div class="edu-scroll"><table class="table-figma table-compact"><thead><tr>' +
                '<th>이름</th><th>부서</th><th>현업업무</th><th>고용형태</th><th>채용일</th><th></th>' +
            '</tr></thead><tbody>' + rows + '</tbody></table></div></div>';
        /* 관리·감독 계층에는 등록·수정 수단 대신 누가 하는지를 밝힌다(담당자에게는 '') */
        var ro = global.DYROLE && global.DYROLE.readOnlyNote ? global.DYROLE.readOnlyNote('현업근로자 명단 등록·수정') : '';
        state.mount.innerHTML = ro + head + sum + table;
    }
    function rowHtml(w) {
        /* v1.1 §8.5: 자물쇠 제거 · 이름 옆 출처 칩 · 고용형태에 계약기간 병합 */
        var srcLabel = E().srcLabel(w.source);
        var srcChip = '<span class="chip-status chip-sm ' + V().toneOf(srcLabel) + '" style="margin-right:5px;"' +
            (w.source === 'HR' ? ' title="인사정보에서 들어온 사람 — 담당 업무만 바꿉니다"' : '') + '>' + esc(srcLabel) + '</span>';
        var empLabel = E().empLabel(w.empType) + (w.contractMonths ? '[' + w.contractMonths + '개월]' : '');
        /* [수정]은 모든 줄에 같은 이름으로 — 인사 연동 줄만 [현업업무]라 «변경할 수 있는 것이 없다»고 읽혔다(11-30 통화).
           누르는 사람은 그 부서 담당자 — 재난안전과도 자기 부서만(11-17 개발 확인 요청 5-2) */
        var act = !E().canActOwnDept(w.deptId) ? ''
            : '<button type="button" class="btn btn-outline btn-sm" onclick="EDUW.openEdit(\'' + w.id + '\')" aria-label="' + esc(w.name) + ' 수정">수정</button>' +
              (w.source === 'HR' ? '' : ' <button type="button" class="btn btn-outline btn-sm" style="border-color:var(--status-danger-border);color:var(--status-danger-fg);" onclick="EDUW.remove(\'' + w.id + '\')">삭제</button>');
        return '<tr>' +
            /* 이름·부서·채용일은 짧은 값이라 꺾지 않는다 — 1280px 에서 2~3줄로 꺾여 표가 길어졌다(C-6) */
            '<td class="edu-name" style="white-space:nowrap;">' + srcChip + esc(w.name) + '</td>' +
            '<td style="white-space:nowrap;">' + esc(E().deptName(w.deptId)) + '</td>' +
            '<td>' + dutyChips(w) + (PEND[w.id] ? ' <a class="chip-status chip-sm warning" href="worker-change.html?edu=todo">변경 후 교육 미이수</a>' : '') + '</td>' +
            '<td>' + esc(empLabel) + '</td>' +
            '<td style="white-space:nowrap;">' + esc(w.hireDate) + '</td>' +
            '<td class="col-action">' + act + '</td>' +
        '</tr>';
    }
    /* 현업업무 칩 — 번호만 쓰지 않고 짧은 이름, 고시 문구 전문은 마우스를 올리면(검수 U-1) */
    function dutyChips(w) {
        var ds = w.duties || [];
        if (!ds.length) return '<span style="color:var(--text-gray);font-size:var(--fs-12);">—</span>';
        return ds.map(function (n) { var d = E().dutyOf(n); return d ? '<span class="chip-status chip-sm info" title="' + esc(d.no + '. ' + d.text) + '">' + esc(d.short) + '</span>' : ''; }).join(' ');
    }
    /* 현업업무 고르기 — 짧은 이름 굵게 + 고시 문구 작게. 직접 등록·수정과 인사 연동 [현업업무] 창이 같이 쓴다 */
    function dutyFieldHtml(duties, required) {
        return '<div class="edu-modal-row" role="group" aria-labelledby="ew-duty-lb"><span class="form-label" id="ew-duty-lb">현업업무 ' +
                (required ? '<span style="color:var(--status-danger-fg)">*</span> ' : '') +
                '<span style="color:var(--text-gray);font-weight:var(--fw-regular);">하는 업무를 모두 고르세요 (' + esc(E().DUTY_SOURCE) + ')</span></span>' +
            E().DUTY_TYPES.map(function (d) {
                return '<label class="edu-tg-member"><input type="checkbox"' + (duties[d.no] ? ' checked' : '') +
                    ' onchange="EDUW.toggleDuty(' + d.no + ', this.checked)"><span><b>' + esc(d.short) + '</b> ' +
                    '<span style="color:var(--text-gray);font-size:var(--fs-12);">' + esc(d.text) + '</span></span></label>';
            }).join('') + '</div><div id="ew-dutychange">' + changeHtml() + '</div>';
    }
    /* 이미 업무가 있던 사람의 업무를 바꿀 때만 변경일을 받는다 */
    function changeHtml() {
        /* 처음 고르는 것은 변경이 아니다 — 말하지 않으면 «이력에 안 남는다»고 읽힌다 */
        if (F.mode === 'edit' && !F.tracked && dutyList(F.duties).length)
            return '<p class="file-hint" style="margin:0 0 10px;">현업업무를 처음 정하는 것이라 작업내용 변경으로 남기지 않습니다.</p>';
        return !dutyChanged() ? ''
            : '<div class="check-notice" style="margin-bottom:10px;"><b>작업내용 변경</b> — ' + esc(names(F.origDuties)) + ' → <b>' + esc(names(dutyList(F.duties))) + '</b>' +
                '<div style="margin-top:8px;"><label class="form-label" for="ew-dutyat">작업내용 변경일 <span style="color:var(--status-danger-fg)">*</span></label>' +
                '<input type="date" class="form-input" id="ew-dutyat" max="' + E().today() + '" value="' + esc(F.dutyChangedAt || '') + '"></div>' +
                '<p style="margin:6px 0 0;font-size:var(--fs-12);">' + (dutyList(F.duties).length
                    ? '저장하면 작업내용 변경 이력에 남고, 기타교육 «작업내용 변경 시 교육» 대상자로 올라갑니다.'
                    : '저장하면 현업업무가 없어진 것으로 작업내용 변경 이력에 남습니다.') + '</p></div>';
    }
    function names(list) { return (list || []).map(function (n) { var d = E().dutyOf(n); return d ? d.short : ''; }).filter(Boolean).join(' · ') || '없음'; }
    function dutyList(map) { return Object.keys(map || {}).filter(function (k) { return map[k]; }).map(Number).sort(); }
    function dutyChanged() { return !!(F && F.tracked && JSON.stringify(F.origDuties) !== JSON.stringify(dutyList(F.duties))); }
    /* 창을 다시 그리지 않고 변경일 칸만 바꾼다 — 다시 그리면 체크할 때마다 포커스·스크롤이 날아간다 */
    function toggleDuty(no, on) {
        if (!F) return;
        captureDuty();
        F.duties[no] = !!on;
        var box = document.getElementById('ew-dutychange');
        if (box) box.innerHTML = changeHtml();
    }
    function captureDuty() { var el = document.getElementById('ew-dutyat'); if (el) F.dutyChangedAt = el.value; }
    function setF(k, v) { state['f' + k[0].toUpperCase() + k.slice(1)] = v; EDUFILTER.rerender(render); }
    function resetF() {
        state.fDept = ''; state.fEmp = ''; state.fSrc = ''; state.fQ = ''; state.fYear = ''; state.fDuty = '';
        render();
    }

    /* =============== 등록/수정 모달 =============== */
    function openAdd() {
        if (!E().canRegister() || !E().canActOwnDept(E().defaultDeptId())) { deny(E().defaultDeptId()); return; }
        /* 기본 부서는 로그인한 사람의 소속 — 목록 첫 부서를 기본으로 두면 남의 부서 명단에 들어가고,
           조회 범위 밖이라 등록한 본인 목록에서도 사라진다 */
        F = { mode: 'add', name: '', deptId: E().defaultDeptId(), empType: 'CONTRACT', hireDate: E().today(), contractMonths: 12, duties: {}, origDuties: [], tracked: false, dutyChangedAt: '' };
        renderForm();
    }
    function openEdit(id) {
        var w = E().workerOf(id); if (!w || !w.active) return;
        if (w.category === 'SUPERVISOR') return;   /* 관리감독자는 이 명단에 없다 */
        if (!E().canActOwnDept(w.deptId)) { deny(w.deptId); return; }
        var dmap = {}; (w.duties || []).forEach(function (n) { dmap[n] = true; });
        F = { mode: 'edit', hr: w.source === 'HR', id: id, origDeptId: w.deptId, name: w.name, deptId: w.deptId, empType: w.empType, hireDate: w.hireDate,
              contractMonths: w.contractMonths || 0, duties: dmap, origDuties: (w.duties || []).slice().sort(), tracked: E().dutyTracked(w), dutyChangedAt: E().today() };
        renderForm();
    }
    function renderForm() {
        var empOpts = Object.keys(E().EMP_LABEL).map(function (k) { return '<option value="' + k + '"' + (k === F.empType ? ' selected' : '') + '>' + esc(E().EMP_LABEL[k]) + '</option>'; }).join('');
        /* 인사 연동 — 인사정보는 보여만 주고 담당 업무만 바꾼다 */
        if (F.hr) {
            V().openModal('현업근로자 수정',
                '<p style="margin:0 0 4px;font-size:var(--fs-13);"><b>' + esc(F.name) + '</b> · ' + esc(E().deptName(F.deptId)) + ' · ' +
                    esc(E().empLabel(F.empType)) + (F.contractMonths ? '[' + F.contractMonths + '개월]' : '') + ' · ' + esc(F.hireDate) + ' 채용</p>' +
                '<p class="file-hint" style="margin:0 0 10px;">인사정보에서 들어온 사람이라 담당 업무만 바꿉니다.</p>' +
                dutyFieldHtml(F.duties, false),
                '<button type="button" class="btn btn-secondary" onclick="DYV2.closeModal()">취소</button>' +
                '<button type="button" class="btn btn-primary" onclick="EDUW.doSave()">저장</button>');
            return;
        }
        var req = ' <span style="color:var(--status-danger-fg)">*</span>';
        var body =
            '<div class="edu-modal-row-2">' +
                '<div><label class="form-label" for="ew-name">이름' + req + '</label>' +
                    '<input type="text" class="form-input" id="ew-name" value="' + esc(F.name) + '"></div>' +
                /* 부서는 소속 부서로 고정 — 조직도 없음(11-17 개발 확인 요청 5-2) */
                '<div><label class="form-label" for="ew-dept">부서</label>' +
                    '<input type="text" class="form-input" id="ew-dept" value="' + esc(E().deptName(F.deptId)) + '" readonly style="background:var(--gray-50);"></div>' +
            '</div>' +
            dutyFieldHtml(F.duties, true) +
            '<div class="edu-modal-row-2">' +
                '<div><label class="form-label" for="ew-emp">고용형태' + req + '</label>' +
                    '<select class="form-select" id="ew-emp" onchange="EDUW.setEmp(this.value)">' + empOpts + '</select></div>' +
                '<div><label class="form-label" for="ew-hire">채용일' + req + '</label>' +
                    '<input type="date" class="form-input" id="ew-hire" value="' + esc(F.hireDate) + '"></div>' +
            '</div>' +
            /* 계약기간은 **기간제·일용일 때만** 받는다 — 공무원·공무직에게 계약기간을 물으면
               뜻이 없는 값이 저장되고, 그 값이 채용시교육 필요시간(1/4/8h) 판정에 쓰인다.
               고용형태를 바꾸면 그 값은 저장되지 않는다(setEmp 에서 함께 비운다). */
            (needsContract(F.empType)
                ? '<div class="edu-modal-row"><label class="form-label" for="ew-cm">계약기간 (개월)' + req + '</label>' +
                    '<input type="number" step="0.1" min="0" class="form-input" id="ew-cm" aria-describedby="ew-cm-note" value="' + esc(F.contractMonths) + '">' +
                    '<p class="file-hint" id="ew-cm-note">채용시교육 시간이 이 값으로 정해집니다 — 1주 이하 1시간 · 1개월 이하 4시간 · 그 밖 8시간</p></div>'
                : '');
        V().openModal(F.mode === 'add' ? '현업근로자 직접 등록' : '현업근로자 수정', body,
            '<button type="button" class="btn btn-secondary" onclick="DYV2.closeModal()">취소</button>' +
            '<button type="button" class="btn btn-primary" onclick="EDUW.doSave()">' + (F.mode === 'add' ? '등록' : '저장') + '</button>');
    }
    /* 재렌더 전 입력값 보존 (부서 선택 시 타이핑 값 유실 방지) */
    function captureForm() {
        var el = function (id) { return document.getElementById(id); };
        if (el('ew-name')) F.name = el('ew-name').value.trim();
        if (el('ew-emp')) F.empType = el('ew-emp').value;
        if (el('ew-hire')) F.hireDate = el('ew-hire').value;
        if (el('ew-cm')) F.contractMonths = parseFloat(el('ew-cm').value) || 0;
        if (el('ew-dutyat')) F.dutyChangedAt = el('ew-dutyat').value;
    }
    /* 고용형태를 바꾸면 입력칸 구성이 달라지므로 다시 그린다. 다른 칸의 입력값은
       capture 로 보존한다(모달 재렌더 전 capture — 이 코드베이스 관례).
       계약기간을 받지 않는 형태로 바꾸면 **그 값은 버린다** — 남겨 두면 공무원인데
       계약기간이 붙은 레코드가 저장되고, 그 값이 채용시교육 필요시간 판정에 쓰인다. */
    function setEmp(v) {
        captureForm();
        F.empType = v;
        if (!needsContract(v)) F.contractMonths = '';
        renderForm();
    }
    function doSave() {
        captureForm();
        /* 저장 경로에도 같은 판정 — 수정이면 원래 부서와 바꾼 부서 둘 다 내 소관이어야 한다 */
        if (F.mode === 'edit' && !E().canActOwnDept(F.origDeptId)) { deny(F.origDeptId); return; }
        if (!E().canActOwnDept(F.deptId)) { deny(F.deptId); return; }
        var changed = dutyChanged();
        if (F.hr) {
            if (changed) { var hrWhy = E().dutyDateIssue(E().workerOf(F.id), F.dutyChangedAt, F.hireDate); if (hrWhy) { toast(hrWhy); return; } }
            if (!E().updateWorker(F.id, { duties: dutyList(F.duties), dutyChangedAt: F.dutyChangedAt, dutyBy: actor() })) { toast('저장하지 못했습니다 — 현업업무를 확인하세요.'); return; }
            saved(changed); return;
        }
        if (!F.name) { toast('이름을 입력하세요.'); return; }
        if (!F.hireDate) { toast('채용일을 입력하세요.'); return; }
        /* 계약기간은 **필수 표시(*)만 있고 검증이 없었다**(2026-09-01). 비운 채 저장하면
           captureForm 의 `parseFloat(...) || 0` 이 **0** 을 넣고, 그 0 이 hireHours 의
           `contractMonths <= 0.25`(1주 이하) 갈래에 걸려 **채용시교육 필요시간이 8h 가
           아니라 1h** 가 된다. 그 사람만 틀리는 것이 아니라 이수 판정과 부서별 완료율이
           함께 어긋난다. 화면정의서 SCR-EDU-006 §5 가 「기간제·일용 시 0보다 큰 기간」을
           필수로 규정하므로 정의서가 맞고 구현이 빠져 있던 것이다.
           일용(DAILY)은 hireHours 가 계약기간을 보지 않지만 정의서가 둘 다 요구하므로
           함께 막는다 — 기록으로서의 값이 있고, 고용형태를 기간제로 바꾸는 순간 판정에 쓰인다. */
        if (needsContract(F.empType) && !(F.contractMonths > 0)) {
            toast('계약기간을 0보다 크게 입력하세요 — 채용시교육 필요시간(1·4·8h)이 이 값으로 갈립니다.');
            return;
        }
        /* 현업업무 — 판정은 DYEDU.dutyIssue 한 곳(직접 등록·수정이 같은 검사) */
        var dWhy = E().dutyIssue(dutyList(F.duties), 'MANUAL');
        if (dWhy) { toast(dWhy); return; }
        var hdWhy = F.mode === 'edit' ? E().hireDateIssue(E().workerOf(F.id), F.hireDate) : '';
        if (hdWhy) { toast(hdWhy); return; }
        if (changed) { var atWhy = E().dutyDateIssue(E().workerOf(F.id), F.dutyChangedAt, F.hireDate); if (atWhy) { toast(atWhy); return; } }
        if (F.mode === 'add') {
            /* 데이터 계층이 거절하면 저장되지 않는다 — 반환값을 보지 않으면
               «완료» 토스트만 뜨고 명단에는 없는 상태가 된다(화면이 거짓말을 한다). */
            if (!E().addWorker({ name: F.name, deptId: F.deptId, empType: F.empType, hireDate: F.hireDate, contractMonths: F.contractMonths, source: 'MANUAL', duties: dutyList(F.duties) })) {
                toast('저장하지 못했습니다 — 계약기간·현업업무를 확인하세요.'); return;
            }
            toast(F.name + ' 근로자 등록 완료');
        } else {
            if (!E().updateWorker(F.id, { name: F.name, deptId: F.deptId, empType: F.empType, hireDate: F.hireDate, contractMonths: F.contractMonths, duties: dutyList(F.duties), dutyChangedAt: F.dutyChangedAt, dutyBy: actor() })) {
                toast('저장하지 못했습니다 — 계약기간·현업업무·변경일을 확인하세요.'); return;
            }
            saved(changed); return;
        }
        V().closeModal(); render();
    }
    function actor() { return global.DYROLE && global.DYROLE.actorLabel ? global.DYROLE.actorLabel() : ''; }
    /* 업무를 바꿨으면 어디에 남고 다음에 무엇을 하는지 말한다 */
    function saved(changed) {
        var id = F && F.id, any = F && dutyList(F.duties).length;
        var up = any && E().changePending('', false).some(function (w) { return w.id === id; });
        V().closeModal();
        toast(!changed ? '저장했습니다.'
            : up ? '작업내용 변경 이력에 남겼습니다 — 기타교육 «작업내용 변경 시 교육» 대상자에 올랐습니다.'
            : any ? '작업내용 변경 이력에 남겼습니다 — 변경일 이후 교육 기록이 있어 이수로 봅니다.'
            : '작업내용 변경 이력에 남겼습니다.');
        render();
    }
    function remove(id) {
        var w = E().workerOf(id); if (!w || !w.active || w.source === 'HR' || w.category === 'SUPERVISOR') return;   /* 인사 연동분은 삭제하지 않는다 */
        if (!E().canActOwnDept(w.deptId)) { deny(w.deptId); return; }
        V().openModal('근로자 삭제',
            '<p style="font-size:var(--fs-13);"><b>' + esc(w.name) + '</b> 근로자를 명단에서 제외합니다. 이력은 보존됩니다.</p>',
            '<button type="button" class="btn btn-secondary" onclick="DYV2.closeModal()">취소</button>' +
            '<button type="button" class="btn btn-primary" onclick="EDUW.doRemove(\'' + id + '\')">삭제</button>');
    }
    function doRemove(id) {
        var w = E().workerOf(id);
        if (w && !E().canActOwnDept(w.deptId)) { V().closeModal(); deny(w.deptId); return; }
        if (!E().removeWorker(id)) { V().closeModal(); return; }
        V().closeModal();
        toast('근로자를 명단에서 제외했습니다.');
        render();
    }

    function init(mountId) {
        state.mount = document.getElementById(mountId);
        if (!state.mount) return;
        /* ?duty=none — 이수현황 «현업업무 없는 사람 n명»에서 바로 그 사람들로 */
        var qd = new URLSearchParams(location.search).get('duty');
        if (qd) state.fDuty = qd;
        render();
    }
    global.EDUW = {
        setEmp: setEmp,
        init: init, setF: setF, resetF: resetF,
        openAdd: openAdd, openEdit: openEdit, doSave: doSave, remove: remove, doRemove: doRemove,
        toggleDuty: toggleDuty
    };
})(window);
