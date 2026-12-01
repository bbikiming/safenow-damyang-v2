/* =====================================================================
   edu-status.js · 이수현황 (EDU-STATUS)
   ---------------------------------------------------------------------
   docs/planning/기획-안전보건교육-재설계-v1.md §8.
   · 뷰 전환: 부서별 요약 ↔ 대상자별 상세 (기본 = 부서별 요약, v1.1 §8.5)
   · 대상자별: 주기(2026년까지 채용일·지정일 기준 개인별, 2027-01-01부터 달력 반기·연도 — DYEDU.cycleOf) · 기간·D-day · 필요 · 인정 · 미달 · 완료
   · 미이수자 개별/일괄 독촉 → 부서 담당자 알림 목업 + reminders 기록
   · 독촉 이력 열람 · 딥링크 ?dept={deptId}&short=1
   표준: 탭 .sub-tab · 배지 chip-status · 표 .table-figma · 게이지 .progress
   ===================================================================== */
(function (global) {
    'use strict';
    var V = function () { return global.DYV2; };
    var E = function () { return global.DYEDU; };
    function esc(s) { return V().esc(String(s == null ? '' : s)); }
    function toast(m) { V().toast(m); }

    var state = { mount: null, view: 'summary', fDept: '', fCat: '', fEmp: '', fQ: '', fStatus: '', fPct: '', fHire: '', fSrc: '', checked: {} };
    /* view: 'summary' | 'detail'
     * 모집단 필터(요약·상세 공통) — fCat 교육 대상(현업근로자·관리감독자) · fEmp 고용형태(공무원·공무직·기간제·일용)
     *                              · fHire 채용연도 · fSrc 명단 출처
     * fStatus(상세 전용): '' 전체 | 'done' 완료 | 'short' 미달(미이수) | 'over' 기한초과 | 'soon' 마감임박(D-30)
     * fPct(요약 전용): '' 전체 | '100' 완료 | 'mid' 70% 이상 | 'low' 70% 미만
     * ※ 모집단 필터는 요약 완료율에도 적용된다 — '관리감독자만 본 부서별 완료율'이 성립해야 하므로
     *   DYEDU.deptSummary(date, filterFn) 에 같은 조건을 넘겨 다시 집계한다. */

    /* 개인 이수이력 열람 범위 (docs/planning/확정-미결사항-위험성평가-교육-v1.md §5)
       개인정보보호법의 목적 내 최소 이용 — 교육 이수 기록은 산안법 §29 이행 증빙이
       목적이므로 그 목적에 필요한 범위로 좁힌다.
         본인·소속 부서 = 자기 부서원 / 재난안전과·군수 = 전 부서
       **부서별 요약도 같은 범위다 (2026-11-05 운영 P01)** — 종전에는 «개인이 식별되지
       않는다»며 부서별 완료율을 전 부서에 공개했는데, 운영에서 부서 담당자 계정에 다른 부서
       줄이 보여 «근로자 명단과 같은 조회 범위»로 확정했다. 부서 간 비교는 전 부서를 보는
       재난안전과·군수가 한다(그 둘은 scope 'all' 이라 잃는 것이 없다).
       종전에는 누구로 접속해도 전 직원의 개인별 이수시간이 보였다. */
    /* 독촉 발신자 — 하드코딩하면 담양읍장이 눌러도 재난안전과가 보낸 것으로 남는다
       (위험성평가 remindBy() 와 같은 근거). */
    function actorLabel() {
        var R = global.DYROLE;
        return (R && R.actorLabel) ? R.actorLabel() : '재난안전과';
    }
    function canSeePerson(deptId) {
        var R = global.DYROLE;
        return !R || !R.inScope || R.inScope(deptId);
    }
    /* 현업업무 없음 갭(2차 통화 · 1단계) — 새 안내 줄을 만들지 않고 집계 대상 배지 끝에 붙인다. 누르면 현업근로자 명단 «현업업무 없음» */
    function dutyGap() {
        if (!E().dutyStats) return '';
        var n = E().dutyStats(E().rosterWorkers().filter(function (w) { return canSeePerson(w.deptId); })).none;
        return n ? ' · <a href="edu-workers.html?duty=none">현업업무 없는 사람 ' + n + '명</a>' : '';
    }
    /* 독촉 권한 — 독촉 경로(이행점검·경영방침·교육·위험성평가)가 같은 판정을 쓴다(DYROLE.canRemind,
       기획확인 4차 C-32 · 2026-10-06). 종전에는 이 화면만 검사가 없어 총괄 책임자(군수)에게도
       [일괄 독촉]이 떴다. 선택칸도 같은 판정으로 낸다 — 처리 버튼이 없는 계정에 선택칸만 남기지 않는다. */
    function canRemindDept(deptId) {
        var R = global.DYROLE;
        if (!R || !R.canRemind) return true;
        /* 자기 자신에게는 보내지 않는다 — 부서 단위로 읽는다(SCR-ADMIN-002 §6, 2026-11-10).
           받는 사람이 그 부서 담당자라서, 그 부서 담당자가 누르면 자기·같은 과 담당자에게 간다.
           부서장(super)은 자기 부서를 독촉한다. 이행점검·경영방침(DEPTCHK canRemindRow)과 같은 식이다. */
        var p = R.current ? R.current() : null;
        if (p && p.tier === 'staff' && p.deptId === deptId) return false;
        return R.canRemind(deptId);
    }
    /* 관리감독자 이수증은 본인과 부서 담당자가 받는다 — 본인에게는 보내지 않는다. 그 밖은 부서 단위 판정 */
    function canRemindWorker(w) {
        if (w.category !== 'SUPERVISOR') return canRemindDept(w.deptId);
        if (E().isSelf(w)) return false;
        /* 팀장은 부서장에게 독촉하지 않는다 */
        var p = global.DYROLE && global.DYROLE.current ? global.DYROLE.current() : null;
        if (p && p.teamLead && p.deptId === w.deptId && E().isDeptLead(w)) return false;
        return E().isOwnerStaff() || canRemindDept(w.deptId);
    }
    function splitSup(ids) {
        var s = ids.filter(function (id) { return E().workerOf(id).category === 'SUPERVISOR'; });
        return { sup: s, rest: ids.filter(function (id) { return s.indexOf(id) === -1; }) };
    }
    function toText(dId, ids) {
        var g = splitSup(ids);
        return (g.sup.length ? ['본인 ' + g.sup.map(function (id) { return E().workerOf(id).name; }).join('·')] : []).concat(g.rest.length || g.sup.length ? [contactOf(dId)] : []).join(' · ');
    }
    function remindDeny() {
        var R = global.DYROLE;
        return (R && R.remindDenyNote) ? R.remindDenyNote('독촉') : '독촉 권한이 없습니다.';
    }
    /* 독촉 받는 사람 — 부서 안전보건 담당자 → 없으면 부서장 대체(DYADM.contactText 단일 출처) */
    function contactOf(deptId) {
        var D = global.DYADM;
        if (!D || !D.deptContacts) return '부서 담당자';
        var c = D.deptContacts(deptId), ppl = recipientsOf(deptId);
        /* 보내는 사람 자신은 받는 사람에서 뺀다(자기 자신에게는 보내지 않는다) */
        if (ppl.length === c.people.length) return D.contactText(deptId);
        if (!ppl.length) return '받는 사람 없음(보내는 사람 본인만 지정됨)';
        return ppl.map(function (x) { return x.name; }).join('·') + '(' + c.label + ')';
    }
    function recipientsOf(deptId) {
        var D = global.DYADM, R = global.DYROLE;
        if (!D || !D.deptContacts) return [];
        var me = R && R.current ? (R.current() || {}).uid : '';
        return D.deptContacts(deptId).people.filter(function (x) { return x && x.uid && x.uid !== me; });
    }
    /* 모집단 판정 — 요약·상세가 반드시 같은 사람 집합을 본다 (단일 출처) */
    function inPopulation(w) {
        if (state.fCat && !E().inCat(w, state.fCat)) return false;
        if (state.fEmp && w.empType !== state.fEmp) return false;
        if (state.fHire && String(w.hireDate || '').slice(0, 4) !== state.fHire) return false;
        if (state.fSrc && (w.source || '') !== state.fSrc) return false;
        return true;
    }
    /* 적용된 모집단 조건을 사람이 읽는 문장으로 — 필터를 걸고도 전체 수치로 오독하는 것을 막는다 */
    function populationLabel() {
        var parts = [];
        if (state.fCat) parts.push(E().CAT_LABEL[state.fCat]);
        if (state.fEmp) parts.push(E().EMP_LABEL[state.fEmp]);
        if (state.fHire) parts.push(state.fHire + '년 채용');
        if (state.fSrc) parts.push(E().SRC_LABEL[state.fSrc]);
        return parts.length ? parts.join(' · ') : '전체 대상자';
    }
    /* 모집단 필터 3종 — 두 뷰가 같은 필드를 공유한다 */
    function populationFields() {
        var hireYears = EDUFILTER.yearOptions(E().workers().map(function (w) { return w.hireDate; }), '채용연도 전체');
        return [
            { type: 'select', id: 'es-cat', value: state.fCat, label: '교육 대상',
              options: [['', '교육 대상 전체']].concat(Object.keys(E().CAT_LABEL).map(function (k) { return [k, E().CAT_LABEL[k]]; })),
              on: "EDUS.setF('Cat', this.value)" },
            { type: 'select', id: 'es-emp', value: state.fEmp, label: '고용형태',
              options: [['', '고용형태 전체']].concat(Object.keys(E().EMP_LABEL).map(function (k) { return [k, E().EMP_LABEL[k]]; })),
              on: "EDUS.setF('Emp', this.value)" },
            { type: 'select', id: 'es-hire', value: state.fHire, label: '채용연도',
              options: hireYears, on: "EDUS.setF('Hire', this.value)" }
        ];
    }

    /* 개인별 결재 열은 **없다** — 한 사람 이수 확인서는 결재가 아니라 증명서라
       보고서·제증명이 발급한다(SCR-EDU-005 §6). 교육 공문은 걷었다(2026-11-23). */

    function render() {
        if (!state.mount) return;
        var tabs =
            '<div class="sub-tabs" style="margin-bottom:12px;">' +
                '<button type="button" class="sub-tab' + (state.view === 'summary' ? ' active' : '') + '" onclick="EDUS.setView(\'summary\')">부서별 요약</button>' +
                '<button type="button" class="sub-tab' + (state.view === 'detail' ? ' active' : '') + '" onclick="EDUS.setView(\'detail\')">대상자별 상세</button>' +
            '</div>';
        state.mount.innerHTML = tabs + (state.view === 'summary' ? renderSummary() : renderDetail());
    }
    function selectedCount() { return Object.keys(state.checked).filter(function (k) { return state.checked[k]; }).length; }
    function setView(v) { state.view = v; state.checked = {}; render(); }
    function setF(k, v) { state['f' + k] = v; state.checked = {}; EDUFILTER.rerender(render); }
    function resetF() {
        state.fDept = ''; state.fCat = ''; state.fEmp = ''; state.fQ = ''; state.fStatus = ''; state.fPct = '';
        state.fHire = ''; state.fSrc = '';
        state.checked = {}; render();
    }

    function renderSummary() {
        /* 완료율은 선택된 모집단(구분·고용형태·채용연도) 기준으로 다시 계산한다 */
        /* 조회 범위 밖 부서는 줄 자체를 내지 않는다(운영 P01) — 근로자 명단과 같은 범위 */
        /* 교육 대상을 고르지 않으면 현업근로자만 센다 — 관리감독자는 줄에 따로 적는다(2026-12-01) */
        var onlySup = state.fCat === 'SUPERVISOR', Yr = +E().TODAY.slice(0, 4);
        var all = E().deptSummary(E().TODAY, function (w) { return inPopulation(w) && (onlySup ? E().supTarget(w, Yr) : w.category !== 'SUPERVISOR'); }, { keepEmpty: true })
            .filter(function (d) { return canSeePerson(d.deptId); });
        var arr = all.filter(function (d) {
            if (state.fPct === '100' && d.pct !== 100) return false;
            if (state.fPct === 'mid' && !(d.pct !== null && d.pct >= 70 && d.pct < 100)) return false;
            if (state.fPct === 'low' && !(d.pct !== null && d.pct < 70)) return false;
            if (state.fPct === 'unknown' && d.unassessable < 1) return false;
            return EDUFILTER.match(state.fQ, [d.name]);
        });
        var bar = EDUFILTER.bar([
            { type: 'search', id: 'es-q', value: state.fQ, placeholder: '부서명 검색', on: "EDUS.setF('Q', this.value)" }
        ].concat(populationFields()).concat([
            { type: 'select', id: 'es-pct', value: state.fPct, label: '완료율',
              options: [['', '완료율 전체'], ['100', '100% 완료'], ['mid', '70% 이상'], ['low', '70% 미만'], ['unknown', '기준일 미등록 있음']],
              on: "EDUS.setF('Pct', this.value)" }
        ]), {
            count: arr.length, unit: '개 부서', reset: 'EDUS.resetF()',
            actions: '<button type="button" class="btn btn-outline btn-sm" onclick="EDUS.openReminders()">📜 독촉 이력</button>'
        });
        var rows = arr.length ? arr.map(function (d) {
            var barCls = d.pct === null ? 'neutral' : (d.pct === 100 ? 'green' : (d.pct >= 70 ? 'warning' : 'danger'));
            /* 대상 0명은 완료율을 계산하지 않는다 — 0%로 내면 아무 대상도 없는 부서가
               최하위로 올라와 실제로 미달인 부서를 가린다(정의서 §3). */
            var pctText = d.total === 0 ? '대상 없음' : (d.pct === null ? '판정 불가' : d.pct + '%');
            return '<tr>' +
                '<td class="edu-name">' + esc(d.name) + '</td>' +
                '<td>' + d.total + '명' + supLine(d.deptId) + (d.unassessable ? '<br><span class="edu-short">기준일 미등록 ' + d.unassessable + '명</span>' : '') + '</td>' +
                '<td>' + d.done + '명</td>' +
                '<td><div class="progress edu-gauge"><div class="progress-bar ' + barCls + '" style="width:' + (d.pct || 0) + '%"></div></div>' +
                    '<span class="edu-bar-txt">' + pctText + '</span></td>' +
                /* 범위 밖 부서는 위에서 줄째 뺐다 — 여기 오는 줄은 전부 [상세]를 열 수 있다 */
                '<td><button type="button" class="btn btn-outline btn-sm" onclick="EDUS.viewDept(\'' + d.deptId + '\')">상세</button></td>' +
            '</tr>';
        }).join('') : '<tr><td colspan="5"><div class="v2-empty">' +
            (all.length ? '조건에 맞는 부서가 없습니다.' : '데이터가 없습니다.') + '</div></td></tr>';

        /* 배지는 '집계 모집단'(populationLabel = 구분·고용형태·채용연도·출처)의 전체 수치를 보여준다.
         * 완료율 밴드·부서명 검색은 표시할 부서 행만 좁히는 뷰 필터이므로 모집단 합계(all)로 집계해야
         * 라벨(모집단)과 수치의 범위가 일치한다. 좁혀진 부서 수는 필터 바의 결과 건수가 담당한다. */
        function supLine(id) {
            if (onlySup || state.fCat === 'FIELD') return '';
            var s = E().supDeptCount(id, Yr, inPopulation);
            return s.total ? '<br><a class="file-hint" href="edu-status.html?dept=' + encodeURIComponent(id) + '&cat=SUPERVISOR">관리감독자 ' + s.done + '/' + s.total + '명 완료</a>' : '';
        }
        var popTotal = all.reduce(function (n, d) { return n + d.total; }, 0);
        var popDone = all.reduce(function (n, d) { return n + d.done; }, 0);
        var popUnknown = all.reduce(function (n, d) { return n + d.unassessable; }, 0);
        return bar +
            '<div class="edu-card" data-tour="status-summary"><div class="edu-card-title">부서별 이수 현황 ' +
                '<span style="font-size:var(--fs-12);color:var(--text-gray);font-weight:var(--fw-regular);">(기준일 ' + E().TODAY + ')</span>' +
                '<span class="edu-pop-note">집계 대상 <b>' + esc(populationLabel()) + (state.fCat ? '' : ' (관리감독자는 줄에 따로)') + '</b> · ' + popTotal + '명 중 완료 ' + popDone + '명' + (popUnknown ? ' · 기준일 미등록 ' + popUnknown + '명' : '') + dutyGap() + '</span>' +
            '</div>' +
            '<div class="edu-scroll"><table class="table-figma table-compact"><thead><tr>' +
                '<th>부서</th><th>대상 인원</th><th>완료 인원</th><th>완료율</th><th></th>' +
            '</tr></thead><tbody>' + rows + '</tbody></table></div>' +
        '</div>';
    }

    /* 요약 표의 [상세]·딥링크로도 남의 부서 개인 명단을 열 수 없다 —
       렌더에서만 지우면 URL·콘솔로 뚫린다(§12 와 같은 규칙). */
    function viewDept(deptId) {
        if (!canSeePerson(deptId)) {
            V().toast(E().deptName(deptId) + ' 부서원의 개인 이수이력은 열람할 수 없습니다.');
            return;
        }
        state.view = 'detail'; state.fDept = deptId; state.checked = {}; render();
    }

    function renderDetail() {
        var all = E().workers().filter(function (w) {
            if (!canSeePerson(w.deptId)) return false;     /* 개인 열람 범위 (§5) */
            if (state.fDept && w.deptId !== state.fDept) return false;
            if (!inPopulation(w)) return false;
            return EDUFILTER.match(state.fQ, [w.name, E().deptName(w.deptId), E().workLabel(w), E().empLabel(w.empType)]);
        }).map(function (w) { return E().statusRow(w, E().TODAY); })
          /* 올해 대상이 아닌 관리감독자는 줄을 내지 않는다 — 판정할 것이 없다 */
          .filter(function (r) { return r.worker.category !== 'SUPERVISOR' || r.assessable; });
        var list = all.filter(function (r) {
            if (state.fStatus === 'done') return r.complete;
            if (state.fStatus === 'short') return r.assessable && !r.complete;
            if (state.fStatus === 'unknown') return !r.assessable;
            if (state.fStatus === 'over') return r.assessable && !r.complete && r.cycle.daysToEnd < 0;
            if (state.fStatus === 'soon') return r.assessable && !r.complete && r.cycle.daysToEnd >= 0 && r.cycle.daysToEnd <= 30;
            return true;
        });
        list.sort(function (a, b) {
            /* 미달자 먼저, 그다음 D-day 임박순 */
            if (a.assessable !== b.assessable) return a.assessable ? 1 : -1;
            if (a.complete !== b.complete) return a.complete ? 1 : -1;
            return (a.cycle.daysToEnd || 0) - (b.cycle.daysToEnd || 0);
        });

        var rows = list.length ? list.map(function (r) {
            var w = r.worker;
            var cyc = r.cycle;
            /* D-day 배지 tone — 완료 success · 기한초과 danger · 30일 이내 warning · 그 외 neutral */
            var dTone = !r.assessable ? 'warning' : (r.complete ? V().toneOf('완료') : (cyc.daysToEnd < 0 ? V().toneOf('기한초과') : (cyc.daysToEnd <= 30 ? V().toneOf('지연') : 'neutral')));
            var dTxt = !r.assessable ? cyc.reason : (r.complete ? '완료' : (cyc.daysToEnd < 0 ? '기한초과 D+' + Math.abs(cyc.daysToEnd) : 'D-' + cyc.daysToEnd));
            var ck = state.checked[w.id] ? ' checked' : '';
            /* 관리감독자는 부서가 할 일(이수증)이 있을 때만 — 집합교육은 재난안전과가 연다 */
            var canRemind = r.assessable && !r.complete && (!r.sup || !!r.sup.action) && canRemindWorker(w);
            var ckEl = canRemind
                ? '<input type="checkbox"' + ck + ' onchange="EDUS.toggleCheck(\'' + w.id + '\', this.checked)" aria-label="' + esc(w.name) + ' 선택">'
                : '';
            var empLabel = E().empLabel(w.empType) + (w.contractMonths ? '[' + w.contractMonths + '개월]' : '');
            var certEl = r.complete
                ? '<a class="btn btn-outline btn-sm" href="reports.html?kind=' + encodeURIComponent('개인 안전보건교육 이수 확인서') + '&person=' + encodeURIComponent(w.id) + '">발급</a>'
                : '<button type="button" class="btn btn-outline btn-sm" disabled title="현재 주기 이수 완료 후 발급할 수 있습니다.">발급</button>';
            return '<tr' + (r.complete ? '' : ' class="row-short"') + '>' +
                '<td style="text-align:center;">' + ckEl + '</td>' +
                '<td class="edu-name">' + esc(w.name) + '</td>' +
                '<td style="white-space:normal;word-break:keep-all;">' + esc(E().deptName(w.deptId)) + '</td>' +
                '<td style="white-space:normal;word-break:keep-all;">' + esc(E().workLabel(w)) + '</td>' +
                '<td>' + esc(empLabel).replace('[', '<br>[') + '</td>' +
                '<td>' + esc(w.hireDate) + '</td>' +
                /* 개인별 주기(2026년까지)는 이름이 없어 시작일을 앞에 둔다 · 달력 주기(2027~)는 «2027 상반기» 이름을 앞에 */
                '<td>' + (r.assessable ? (cyc.label
                    ? esc(cyc.label) + '<br><span style="font-size:var(--fs-12);color:var(--text-gray);">' + esc(cyc.start.slice(5)) + ' ~ ' + esc(cyc.end.slice(5)) + '</span>'
                    : esc(cyc.start) + '<br><span style="font-size:var(--fs-12);color:var(--text-gray);">~ ' + esc(cyc.end) + '</span>') : '') + '<div><span class="chip-status chip-sm ' + dTone + '">' + dTxt + '</span></div></td>' +   /* D-day 는 주기 칸 안에 — 1280px 에서 확인서 열이 잘렸다 */
                '<td>' + (r.assessable ? r.need + 'h' : '-') + '</td>' +
                '<td>' + (r.assessable ? r.done + 'h' + (r.sup ? '<br><span class="file-hint">집합 ' + r.sup.group + '<br>우편 ' + r.sup.mail + '</span>' : '') : '-') + '</td>' +
                '<td>' + (r.assessable ? (r.short ? '<span class="edu-short">' + r.short + 'h</span>' : '0h') : '-') + '</td>' +
                '<td>' + (!r.assessable ? '<span class="chip-status chip-sm warning">판정 불가</span>' : r.sup ? '<a href="edu-sup.html?tab=' + (r.sup.need === 16 && r.sup.group >= 8 ? 'mail&year=' + r.sup.year : 'group') + '"><span class="chip-status chip-sm ' + V().toneOf(r.sup.state) + '">' + esc(r.sup.state) + '</span></a>' : (r.complete
                    ? '<span class="chip-status chip-sm ' + V().toneOf('완료') + '">완료</span>'
                    : '<span class="chip-status chip-sm ' + V().toneOf('미이수') + '">미이수</span>')) + '</td>' +
                '<td>' + certEl + '</td>' +
            '</tr>';
        }).join('') : '<tr><td colspan="12"><div class="v2-empty">조건에 맞는 대상자가 없습니다.</div></td></tr>';

        var bar = EDUFILTER.bar([
            { type: 'search', id: 'es-q', value: state.fQ, placeholder: '이름·부서·현업업무 검색', on: "EDUS.setF('Q', this.value)" },
            { type: 'select', id: 'es-dept', value: state.fDept, label: '부서',
              /* 필터도 조회 범위를 따른다 — 목록에서 지워 놓고 드롭다운에 남기면
                 "있는데 안 보여준다"로 읽힌다(CLAUDE.md §12). */
              options: [['', '부서 전체']].concat(E().deptCandidates()
                  .filter(function (d) { return canSeePerson(d.id); })
                  .map(function (d) { return [d.id, d.name]; })),
              on: "EDUS.setF('Dept', this.value)" }
        ].concat(populationFields()).concat([
            { type: 'select', id: 'es-src', value: state.fSrc, label: '명단 출처',
              options: [['', '출처 전체']].concat(Object.keys(E().SRC_LABEL).map(function (k) { return [k, E().SRC_LABEL[k]]; })),
              on: "EDUS.setF('Src', this.value)" },
            { type: 'select', id: 'es-status', value: state.fStatus, label: '이수 상태',
              options: [['', '이수 상태 전체'], ['short', '미이수(미달)'], ['unknown', '기준일 미등록'], ['over', '기한초과'], ['soon', '마감 임박 (D-30)'], ['done', '완료']],
              on: "EDUS.setF('Status', this.value)" }
        ]), {
            count: list.length, unit: '명', reset: 'EDUS.resetF()',
            actions: (anyRemind(list)
                    ? '<button type="button" class="btn btn-primary btn-sm" id="edus-bulk-btn" onclick="EDUS.remindBulk()">일괄 독촉 (' + selectedCount() + ')</button>'
                    : '') +
                '<button type="button" class="btn btn-outline btn-sm" onclick="EDUS.openReminders()">📜 독촉 이력</button>'
        });

        return bar +
            '<div class="edu-card"><div class="edu-card-title">대상자별 상세 ' +
                '<span style="font-size:var(--fs-12);color:var(--text-gray);font-weight:var(--fw-regular);">(기준일 ' + E().TODAY + ' · ' + list.length + '명)</span>' +
                '<span class="edu-pop-note">조회 대상 <b>' + esc(populationLabel()) + '</b> · 미이수 ' +
                    list.filter(function (r) { return r.assessable && !r.complete; }).length + '명</span>' +
            '</div>' +
            '<div class="edu-scroll">' +
            '<table class="table-figma table-compact table-nowrap"><thead><tr>' +
                '<th style="width:30px;"></th><th>이름</th><th>부서</th><th>현업업무</th><th>고용형태</th>' +
                '<th>채용일</th><th>현재 주기</th>' +
                '<th>필요</th><th>인정</th><th>미달</th><th>정기</th><th>확인서</th>' +
            '</tr></thead><tbody>' + rows + '</tbody></table>' +
            '</div>' +
        '</div>';
    }

    function toggleCheck(id, on) {
        if (on) state.checked[id] = true; else delete state.checked[id];
        /* 전체 재렌더 대신 툴바 카운트만 인플레이스 갱신 — 표 스크롤 보존 (이식 시 보완) */
        var btn = document.getElementById('edus-bulk-btn');
        if (btn) btn.textContent = '일괄 독촉 (' + selectedCount() + ')';
    }

    /* =============== 독촉 =============== */
    /* 이 목록에 내가 독촉할 수 있는 부서 사람이 하나라도 있는가 — 없으면 버튼을 내지 않는다 */
    function anyRemind(list) {
        return (list || []).some(function (r) { return (!r.sup || r.sup.action) && canRemindWorker(r.worker); });
    }
    /* 선택 중 독촉 권한이 없는 부서 사람은 빼고 센다 — 화면 밖(전역 호출)에서 넣은 선택까지 막는다 */
    function remindIds() {
        return Object.keys(state.checked).filter(function (k) {
            if (!state.checked[k]) return false;
            var w = E().workerOf(k);
            var sr = w ? E().statusRow(w, E().TODAY) : null;
            return !!w && !(sr.sup && !sr.sup.action) && canRemindWorker(w);
        });
    }
    /* 다른 화면(관리감독자 우편교육)에서 같은 독촉 창을 연다 — 판정·저장·알림은 여기 한 곳 */
    var afterRemind = null;
    function remindFor(ids, fn) { state.checked = {}; ids.forEach(function (id) { state.checked[id] = true; }); afterRemind = fn || null; remindBulk(); }
    function remindBulk() {
        var all = Object.keys(state.checked).filter(function (k) { return state.checked[k]; });
        var ids = remindIds();
        if (all.length && !ids.length) { toast(remindDeny()); return; }
        if (!ids.length) { toast('미이수자를 1명 이상 선택하세요.'); return; }
        /* 부서별로 묶기 */
        var byDept = {};
        ids.forEach(function (wid) {
            var w = E().workerOf(wid); if (!w) return;
            (byDept[w.deptId] = byDept[w.deptId] || []).push(wid);
        });
        var body = '<div class="check-notice" style="margin-bottom:10px;">받는 사람의 <b>내 할일</b>에 독촉 알림이 들어갑니다. 새올 포틀릿에는 내 할일 대기 건수가 보입니다.</div>' +
            '<p style="font-size:var(--fs-13);">선택한 <b>' + ids.length + '명</b>의 미이수를 받는 사람의 내 할일로 알립니다.</p>' +
            '<div style="max-height:200px;overflow-y:auto;margin-top:8px;">' +
            Object.keys(byDept).map(function (dId) {
                var names = byDept[dId].map(function (wid) { return E().workerOf(wid).name; }).join(', ');
                return '<div style="padding:6px 10px;background:var(--gray-50);border-radius:var(--radius-md);margin-bottom:4px;font-size:var(--fs-12);">' +
                    '<b>' + esc(E().deptName(dId)) + '</b> · ' + byDept[dId].length + '명 <span style="color:var(--text-gray);">(' + esc(names) + ')</span>' +
                    /* 보내기 전에 누가 받는지 밝힌다(기획확인 4차 C-32) — 담당자가 없으면 부서장이 대신 받는다 */
                    '<br><span style="color:var(--text-gray);">받는 사람 ' + esc(toText(dId, byDept[dId])) + '</span>' +
                    '</div>';
            }).join('') + '</div>' +
            '<div class="edu-modal-row" style="margin-top:8px;"><label class="form-label" for="edus-memo">추가 메모 (선택)</label>' +
            '<textarea class="form-textarea" id="edus-memo" rows="2" placeholder="예: 주기 종료 전 이수 필수"></textarea></div>';
        V().openModal('미이수자 일괄 독촉',
            body,
            '<button type="button" class="btn btn-secondary" onclick="DYV2.closeModal()">취소</button>' +
            '<button type="button" class="btn btn-primary" onclick="EDUS.doRemind()">독촉 발송</button>');
    }
    function doRemind() {
        /* 저장에도 여는 쪽과 같은 판정 — 버튼만 감추면 전역 호출로 뚫린다 */
        var ids = remindIds();
        if (!ids.length) { V().closeModal(); toast(remindDeny()); return; }
        var memo = (document.getElementById('edus-memo').value || '').trim();
        var byDept = {};
        ids.forEach(function (wid) {
            var w = E().workerOf(wid); if (!w) return;
            (byDept[w.deptId] = byDept[w.deptId] || []).push(wid);
        });
        Object.keys(byDept).forEach(function (dId) {
            E().addReminder({ by: actorLabel(), deptId: dId, workerIds: byDept[dId], memo: memo || '미이수 안전보건교육 이수 요청' });
            /* 헤더 알림 — 그 부서 담당자(없으면 부서장)에게(확정본 §2-1 ⑦ · ES-14) */
            var grp = splitSup(byDept[dId]), to = grp.rest.length ? recipientsOf(dId).map(function (x) { return x.uid; }) : [];
            grp.sup.forEach(function (id) {
                try { global.DYLayout.ntfPush({ cat: 'compliance', catLabel: '이행', toUids: [id.replace(/^w_/, '')].concat(recipientsOf(dId).map(function (x) { return x.uid; })).filter(function (u, i, a) { return u && a.indexOf(u) === i; }), title: '관리감독자 이수증 등록 독촉 — ' + E().workerOf(id).name + (memo ? ' · ' + memo : ''), href: supHref([id]), work: 'my-work.html', basis: 'osh-29' }); } catch (e) {}
            });
            if (to.length && global.DYLayout && global.DYLayout.ntfPush) {
                try {
                    global.DYLayout.ntfPush({ cat: 'compliance', catLabel: '이행', toUids: to,
                        title: '안전보건교육 미이수 독촉 — ' + E().deptName(dId) + ' ' + grp.rest.length + '명 · ' + (memo || '미이수 안전보건교육 이수 요청'),
                        href: 'edu-status.html?dept=' + encodeURIComponent(dId), work: 'my-work.html', basis: 'osh-29' });
                } catch (e) {}
            }
        });
        V().closeModal();
        toast(Object.keys(byDept).length + '개 부서, ' + ids.length + '명 독촉 — 받는 사람 내 할일에 알림을 보냈습니다');
        state.checked = {};
        render();
        if (afterRemind) { var af = afterRemind; afterRemind = null; af(); }
    }

    /* 관리감독자만 독촉하면 이수증을 올리는 자리로 — 집합 이수증이 섞이면 내 할일로 */
    function supHref(ids) { return ids.every(function (id) { return E().statusRow(E().workerOf(id), E().TODAY).sup.action === 'MAIL'; }) ? 'edu-sup.html?tab=mail' : 'my-work.html'; }

    /* =============== 독촉 이력 =============== */
    function openReminders() {
        /* 독촉 이력도 같은 범위 — 대상자 이름이 실려 있다(운영 P01) */
        var arr = E().reminders().filter(function (r) { return canSeePerson(r.deptId); })
            .slice().sort(function (a, b) { return (b.at || '').localeCompare(a.at || ''); });
        var rows = arr.length ? arr.map(function (r) {
            var names = (r.workerIds || []).map(function (wid) { var w = E().workerOf(wid); return w ? w.name : wid; }).join(', ');
            return '<tr>' +
                '<td>' + esc(r.at) + '</td>' +
                '<td>' + esc(E().deptName(r.deptId)) + '</td>' +
                '<td>' + (r.workerIds || []).length + '명</td>' +
                '<td style="font-size:var(--fs-12);color:var(--text-gray);">' + esc(names) + '</td>' +
                '<td>' + esc(r.memo || '') + '</td>' +
                '<td>' + esc(r.by || '') + '</td>' +
            '</tr>';
        }).join('') : '<tr><td colspan="6"><div class="v2-empty">독촉 이력이 없습니다.</div></td></tr>';
        V().openModal('독촉 이력 (' + arr.length + '건)',
            '<div class="edu-scroll" style="max-height:400px;overflow-y:auto;">' +
            '<table class="table-figma table-compact"><thead><tr>' +
                '<th>일시</th><th>부서</th><th>인원</th><th>대상자</th><th>메모</th><th>발신</th>' +
            '</tr></thead><tbody>' + rows + '</tbody></table></div>',
            '<button type="button" class="btn btn-primary" onclick="DYV2.closeModal()">닫기</button>');
    }

    function init(mountId) {
        state.mount = document.getElementById(mountId);
        if (!state.mount) return;
        var q = new URLSearchParams(location.search);
        /* 딥링크도 [상세] 버튼과 같은 판정을 지난다 — 범위 밖 부서를 그대로 걸면 빈 표만 떠서
           「조건에 맞는 대상자가 없습니다」가 그 부서에 대상자가 없다는 뜻으로 읽힌다
           (2026-09-28 권한별 QA). 그때는 요약에 머물고 [상세]와 같은 사유를 알린다. */
        /* 그 링크의 나머지 조건(미달 등)도 그 부서에 대한 것이라 함께 버린다 — 남기면 나중에
           [대상자별 상세]를 눌렀을 때 영문 모를 필터가 걸려 있다 */
        var deniedDept = q.get('dept') && !canSeePerson(q.get('dept')) ? q.get('dept') : '';
        if (!deniedDept) {
            if (q.get('dept')) { state.fDept = q.get('dept'); state.view = 'detail'; }
            /* 모집단 딥링크 — 예: ?cat=SUPERVISOR (관리감독자만) · ?emp=CIVIL&status=short */
            if (q.get('cat') && E().CAT_LABEL[q.get('cat')]) { state.fCat = q.get('cat'); state.view = 'detail'; }
            if (q.get('emp') && E().EMP_LABEL[q.get('emp')]) { state.fEmp = q.get('emp'); state.view = 'detail'; }
            /* 하위호환 — 기존 딥링크 ?short=1 은 새 '이수 상태' 필터의 미달 값으로 매핑 */
            if (q.get('short') === '1') { state.fStatus = 'short'; state.view = 'detail'; }
            if (q.get('status')) { state.fStatus = q.get('status'); state.view = 'detail'; }
        }
        render();
        if (deniedDept) V().toast(E().deptName(deniedDept) + ' 부서원의 개인 이수이력은 열람할 수 없습니다.');
    }
    global.EDUS = {
        init: init, setView: setView, setF: setF, resetF: resetF, viewDept: viewDept,
        toggleCheck: toggleCheck, remindFor: remindFor, canRemindWorker: canRemindWorker, remindBulk: remindBulk, doRemind: doRemind,
        openReminders: openReminders
    };
})(window);
