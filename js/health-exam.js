/* =====================================================================
   health-exam.js · 건강검진 목록 (HEX01-L)
   · 상단 필터(기준연도·검진 유형·부서) · 요약 카드(클릭=상태 필터)
   · 개인정보 최소수집: 인원수·수검률·증빙만 관리하고 개인별 검진 결과는 담지 않는다
     (건강진단 결과 = 민감정보 · 개보법 §23·산안법 §132 / 사업주 수령 문서는 집계형 결과표)
   · 완료 결과는 인력평가 「종사자의 건강진단 등 건강관리」 항목에 자동 연계
   · 2026-12-15 — 결과 안내 공문을 걷었다(작업환경측정과 같은 모양). 계획에 검진 시간·검진 담당자,
     «결과 등록 및 안내» 순간 검진 담당자·부서 담당자에게 알림(DYSH.hcAnnounce). 도구 줄에 [작업공정별 유해인자](HZP)
   ===================================================================== */
(function (global) {
    'use strict';

    var V = function () { return global.DYV2; };
    var S = function () { return global.DYSH; };
    function esc(s) { return V().esc(String(s == null ? '' : s)); }
    /* ===== 권한 (CLAUDE.md §12) =====
     * 건강검진은 **개인 건강정보**다 — 남의 부서 검진 결과·대상 인원을 볼 이유가 없다.
     * 조회 범위는 DYROLE.scope(), 조작(계획 등록·증빙 첨부)은 DYROLE.canAct() 단일 출처.
     * 부서를 **이름**으로 저장하는 도메인이라 DYV2.deptIdOf() 로 id 를 얻어 물어본다(§3). */
    function R() { return global.DYROLE; }
    function inScope(r) { return !R() || R().inScope(V().deptIdOf(r.dept)); }
    function canAct(deptName) { return !R() || R().canAct(deptName ? V().deptIdOf(deptName) : ''); }
    function roNote() { return R() ? R().readOnlyNote('검진 계획 등록·증빙 첨부') : ''; }
    /* 등록 부서 — 부서 담당자는 소속 부서로 고정하고 주관부서 담당자만 고른다(기획확인 4차 3-3,
       2026-10-06). 교육 등록 폼과 같은 규칙이다(DYEDU.canPickDept). 종전에는 판정에 부서를 넘기지
       않아(canAct()) 부서 담당자가 남의 부서 계획을 등록할 수 있었고, 그 건은 조회 범위 밖이라
       등록한 본인 목록에서도 사라졌다. 작업환경측정·건강검진이 같은 규칙을 쓴다. */
    function canPickDept() { return !R() || R().canAct(R().OWNER_DEPT); }
    function myDeptName() {
        var p = R() && R().current ? R().current() : null;
        var n = p && p.deptId ? V().orgNode(p.deptId) : null;
        return n ? n.name : '';
    }
    /* 조작 차단 문구 — 조사는 DYV2.josa() 가 붙인다('증빙 첨부은(는)' 같은 표기를 내지 않는다) */
    function denyNote(what) { return what + V().josa(what, '은', '는') + ' 해당 부서 담당자가 수행합니다.'; }

    var state = { mount: null, year: '2026', type: '', dept: '', tile: 'all' };

    function ownerName(o) { return (o || '').split('·').pop().trim(); }

    function baseRows() {
        return S().health().filter(function (r) {
            return inScope(r)
                && (!state.year || String(r.year) === state.year)
                /* 일반+특수 건은 두 유형 필터 모두에 보인다 */
                && (!state.type || S().hcHasType(r, state.type))
                && (!state.dept || r.dept === state.dept);
        });
    }
    /* 필터는 '건(행)' 단위 상태 타일에만 적용 — 인원(명) 집계는 순수 지표(비클릭) */
    function tilePass(r) {
        switch (state.tile) {
            case 'followup':   return S().hcFollowup(r);
            case 'overdue':    return S().effHealth(r).key === 'OVERDUE';
            default:           return true;
        }
    }

    function stChip(r) { var st = S().effHealth(r); return '<span class="sh-st ' + st.tone + '">' + esc(st.label) + '</span>'; }
    function typeTag(t) { return '<span class="sh-tag' + (t === '특수건강진단' || t === '일반+특수' ? ' spec' : '') + '">' + esc(t) + '</span>'; }
    /* 예정 칸 — 기간 · 방식 · 시간(출장만) */
    function planText(r) { return esc(S().hcPeriodText(r)); }
    /* 예정 칸 아래 줄 — 방식 · 시간(출장만) · 검진 담당자 · 같은 계획 (2026-12-15 검수: 한 줄에 몰아 «출/장»처럼 끊겼다) */
    function planSub(r) {
        var a = [];
        if (r.method) a.push((r.method === 'clinic' ? '내원' : '출장') + (r.visitTime && !r.done && r.method !== 'clinic' ? ' ' + esc(r.visitTime) : ''));
        else if (r.visitTime && !r.done) a.push(esc(r.visitTime));
        if (r.contactName && !r.done) a.push('담당 ' + esc(String(r.contactName).split(' ')[0]));
        var out = a.length ? '<div class="sh-cellsub">' + a.join(' · ') + '</div>' : '';
        if (planCount(r) > 1) out += '<div class="sh-cellsub">같은 계획 ' + planCount(r) + '개 부서</div>';
        return out;
    }

    /* 인원(명) 지표 3종은 비클릭 KPI, 상태(건) 2종만 클릭 필터 — 값 단위와 필터 대상 단위를 일치 */
    function tiles(sum) {
        var kpis = [
            { label: '전체 대상자', val: sum.target,    unit: '명', tone: 'info' },
            { label: '검진 완료',   val: sum.examined,  unit: '명', tone: 'success' },
            { label: '미검진',      val: sum.unexamined, unit: '명', tone: 'neutral' }
        ];
        var filters = [
            { k: 'followup', label: '사후관리 대상', val: sum.followup, unit: '건', tone: 'warning' },
            { k: 'overdue',  label: '기한 초과',    val: sum.overdue,  unit: '건', tone: 'danger' }
        ];
        var kpiHtml = kpis.map(function (d) {
            return '<div class="sh-tile is-kpi tone-' + d.tone + '">' +
                '<span class="sh-tile-label"><span class="sh-tile-dot"></span>' + d.label + '</span>' +
                '<span class="sh-tile-value">' + d.val + '<span class="unit">' + d.unit + '</span></span></div>';
        }).join('');
        var fHtml = filters.map(function (d) {
            var on = state.tile === d.k;
            return '<button type="button" class="sh-tile tone-' + d.tone + (on ? ' is-active' : '') +
                '" aria-pressed="' + (on ? 'true' : 'false') + '" title="클릭하여 목록 필터"' +
                ' onclick="HEX.setTile(\'' + d.k + '\')">' +
                '<span class="sh-tile-label"><span class="sh-tile-dot"></span>' + d.label + '</span>' +
                '<span class="sh-tile-value">' + d.val + '<span class="unit">' + d.unit + '</span></span></button>';
        }).join('');
        return '<div class="sh-sum">' + kpiHtml + fHtml + '</div>';
    }

    function toolbarHtml() {
        var deptOpts = ['<option value="">부서 전체</option>'].concat(
            /* 조회 범위 밖 부서는 필터 선택지에도 내지 않는다 — 목록에서 지워 놓고
               드롭다운에 남기면 '있는데 안 보여준다'로 읽힌다(§12). */
            uniq(S().health().filter(inScope).map(function (r) { return r.dept; })).map(function (d) {
                return '<option value="' + esc(d) + '"' + (state.dept === d ? ' selected' : '') + '>' + esc(d) + '</option>';
            })).join('');
        return '<div class="sh-toolbar"><div class="sh-filters">' +
            '<span class="sh-fl">기준연도</span>' +
            '<select class="form-select" aria-label="기준연도" onchange="HEX.setYear(this.value)">' + yearOpt('2026') + yearOpt('2025') + '</select>' +
            '<span class="sh-fl">검진 유형</span>' +
            '<select class="form-select" aria-label="검진 유형" onchange="HEX.setType(this.value)">' +
                '<option value="">전체</option>' +
                '<option value="일반건강검진"' + (state.type === '일반건강검진' ? ' selected' : '') + '>일반건강검진</option>' +
                '<option value="특수건강진단"' + (state.type === '특수건강진단' ? ' selected' : '') + '>특수건강진단</option>' +
            '</select>' +
            '<span class="sh-fl">부서</span>' +
            '<select class="form-select" aria-label="부서" onchange="HEX.setDept(this.value)">' + deptOpts + '</select>' +
            '</div>' +
            /* [작업공정별 유해인자]는 보는 사람 누구에게나 — 등록·대상 확인 권한은 창 안에서 가른다(HZP) */
            '<div style="display:flex;gap:var(--sp-2);flex-wrap:wrap;">' + (global.HZP ? global.HZP.button() : '') +
            (canAct() ? '<button type="button" class="btn btn-outline" onclick="HEX.openNew()">검진 계획 등록</button>' +
                '<button type="button" class="btn btn-primary" onclick="HEX.openResult()">＋ 결과 등록 및 안내</button>' : '') + '</div></div>';
    }

    function render() {
        if (!state.mount) return;
        var base = baseRows();
        var sum = S().healthSummary(base);
        var list = base.filter(tilePass);

        var linkbar =
            '<div class="sh-linkbar">' + S().icon('check', 18) + '<div>' +
                /* 운영 T14(2026-11-04) — 연계·개인정보 원칙 설명은 걷고 이 화면에서 하는 일만 남긴다 */
                '이 화면은 검진 계획·대상자·수검 여부·사후관리를 관리합니다. 결과표와 개인별 검진 결과는 올리지 않습니다.</div>' +
            '</div>';

        var thead = '<th>대상 부서</th><th>검진 유형</th><th>위탁 검진기관</th><th>예정일 · 실시일</th>' +
            '<th class="num">대상 인원</th><th class="num">수검률</th><th>결과</th><th>사후관리</th><th>완료 상태</th><th>담당자</th>';
        var rows = list.length ? list.map(rowSimple).join('') :
            '<tr><td colspan="10" class="sh-empty">조건에 맞는 건강검진 건이 없습니다.</td></tr>';

        state.mount.innerHTML = linkbar + tiles(sum) + toolbarHtml() + roNote() +
            '<div class="sh-wrap"><table class="sh-table"><thead><tr>' + thead + '</tr></thead><tbody>' + rows + '</tbody></table></div>';
    }

    /* 공통 셀 조각 */
    function eviCell(r) {
        /* 결과 통보서를 올리지 않으므로(2026-12-15) 이 칸은 «결과를 등록했는가»다 */
        if (r.done) return '<span class="sh-attached">' + S().icon('check') + '등록 ' + esc(String(r.done).slice(5)) + '</span>';
        /* 결과는 [결과 등록 및 안내] 한 창에서 실시일·수검·§210 소견을 함께 받는다 */
        return resultable(r)
            ? '<button type="button" class="sh-pill-link" onclick="event.stopPropagation();HEX.openResult(\'' + r.id + '\')">＋ 결과 등록 및 안내</button>'
            : '<span class="sh-pill-none">미등록</span>';
    }
    function followupCell(r) {
        /* §210 소견 기록 — 인원·진행·보고 기한만(이름·소견 없음, 기획 3-5 ⑥) */
        var fr = S().hcFindingRows(r);
        if (fr.length) {
            var pend = S().hcFuPending(r).length, labDone = S().hcLaborDone(r), due = S().hcLaborDue(r);
            var chip = labDone ? '<span class="sh-res ok">보고 완료</span>'
                : pend ? '<span class="sh-res warn">조치 ' + (fr.length - pend) + '/' + fr.length + '명</span>'
                : '<span class="sh-res warn">보고 전</span>';
            return chip + (labDone ? '' : '<div class="sh-cellsub sh-nowrap">보고 기한 ' + esc(String(due).slice(5)) + '</div>');
        }
        return r.followupNeeded
            ? (r.followupDone ? '<span class="sh-res ok">완료</span>' : '<span class="sh-res warn">대상</span>')
            : '<span style="color:var(--text-gray)">해당없음</span>';
    }
    function baseCells(r) {
        var doneTxt = r.done ? esc(r.done) : '<span style="color:var(--text-gray)">미실시</span>';
        return '<td><a class="sh-rowlink" href="health-exam-detail.html?id=' + r.id + '" onclick="event.stopPropagation()">' + esc(r.dept) + '</a></td>' +
            '<td>' + typeTag(r.type) + '</td>' +
            '<td>' + esc(r.agency) + '</td>' +
            '<td>' + planText(r) + ' <span style="color:var(--text-gray)">/</span> ' + doneTxt + planSub(r) + '</td>';
    }

    function planCount(r) { return r.planId ? S().hcPlanRows(r.planId).length : 0; }
    /* 목록 행 — 대상 인원·수검률·결과 등록·사후관리 진행 */
    function rowSimple(r) {
        /* 실시일이 없으면 수검률은 «-»(운영 E04 ②) — 판정은 DYSH.hcRate 한 곳 */
        var rate = S().hcRate(r);
        return '<tr onclick="HEX.detail(\'' + r.id + '\')">' + baseCells(r) +
            '<td class="num">' + r.targetCount + '</td>' +
            '<td class="num">' + (rate == null ? '<span style="color:var(--text-gray)">-</span>' : rate + '%') + '</td>' +
            '<td>' + eviCell(r) + '</td>' +
            '<td>' + followupCell(r) + '</td>' +
            '<td>' + stChip(r) + '</td>' +
            '<td class="sh-nowrap">' + esc(ownerName(r.owner)) + '</td></tr>';
    }

    function yearOpt(y) { return '<option value="' + y + '"' + (state.year === y ? ' selected' : '') + '>' + y + '년</option>'; }
    function uniq(a) { var s = {}, o = []; a.forEach(function (x) { if (!s[x]) { s[x] = 1; o.push(x); } }); return o; }

    function setYear(v) { state.year = v; render(); }
    function setType(v) { state.type = v; render(); }
    function setDept(v) { state.dept = v; render(); }
    function setTile(v) { state.tile = (state.tile === v ? 'all' : v); render(); }
    function detail(id) { location.href = 'health-exam-detail.html?id=' + id; }

    /* ===== 결과 등록 — 한 창에서 끝낸다 (작업환경측정 [＋ 결과 등록]과 같다, 2026-11-16) =====
     * 실시일 + 건별 수검(명단이 있으면 사람마다) · 사후관리 대상 · §210 소견을 한 번에 받는다(결과 통보서는 올리지 않는다, 2026-12-15).
     * 계획이 없으면 같은 창에서 부서·유형·대상 인원을 적어 그 자리에서 건을 만든다.
     * 개인별 결과는 받지 않는다 — 인원 집계와 사후관리 대상 «유무»뿐이다. */
    var RG = null;
    function resultable(r) { return r && !r.done && canAct(r.dept); }
    function openResult(rowId) {
        if (!canAct()) { V().toast(denyNote('결과 등록')); return; }
        var r = rowId ? S().healthOf(rowId) : null;
        if (rowId && !resultable(r)) { V().toast('이 건에는 결과를 등록할 수 없습니다.'); return; }
        RG = { date: r && r.plannedEnd && r.plannedEnd < S().TODAY ? r.plannedEnd : S().TODAY, received: S().TODAY,
            agency: r ? (r.agency === '미지정' ? '' : r.agency) : '', sel: {}, extra: [] };
        if (r) RG.sel[r.id] = { ex: r.targetCount, fu: false };
        renderResult();
    }
    function rgCands() {
        return S().hcYearRows(String(RG.date).slice(0, 4)).filter(resultable);
    }
    function rgCapture() {
        if (!RG) return;
        var g = function (id) { return document.getElementById(id); };
        if (g('hr-date')) RG.date = g('hr-date').value || RG.date;
        if (g('hr-agency')) RG.agency = g('hr-agency').value;
        if (g('hr-recv')) RG.received = g('hr-recv').value || RG.received;
        Object.keys(RG.sel).forEach(function (k) {
            var o = RG.sel[k], rr = S().healthOf(k);
            /* 명단이 있는 계획은 사람별 수검 체크(2026-12-15 2단계) */
            if (rr && rr.targets && g('hr-ex-' + k + '-box')) { o.exKeys = global.HCT.examKeys('hr-ex-' + k, rr.targets); o.ex = o.exKeys.length; }
            else if (g('hr-ex-' + k)) o.ex = Number(g('hr-ex-' + k).value);
            if (g('hr-fu-' + k)) o.fu = g('hr-fu-' + k).checked;
            /* §210 소견 — 명단이 있는 특수 계열은 사람마다(2026-12-15 3단계) */
            if (rr && S().hcUsesFindings(rr)) { o.fd = global.HCT.findRead('hr-lb-' + k + '-fd', rr.targets); o.lb = Object.keys(o.fd).length > 0; }
            else o.lb = g('hr-lb-' + k) ? g('hr-lb-' + k).checked : false;
        });
        RG.extra.forEach(function (o, i) {
            if (g('hr-xt-type-' + i)) o.type = g('hr-xt-type-' + i).value;
            if (g('hr-xt-tg-' + i)) o.target = Number(g('hr-xt-tg-' + i).value);
            if (g('hr-xt-ex-' + i)) o.ex = Number(g('hr-xt-ex-' + i).value);
            if (g('hr-xt-fu-' + i)) o.fu = g('hr-xt-fu-' + i).checked;
            o.lb = g('hr-xt-lb-' + i) ? g('hr-xt-lb-' + i).checked : false;
        });
    }
    /* 법정 보고 소견(시행규칙 §210③) — 특수·수시·임시검진에만 묻는다. 고르면 결과표를 받은 날부터 30일 안에
       재난안전과가 사후관리 조치결과 보고서를 노동관서에 낸다. 일반검진·요관찰 소견은 법정 보고 대상이 아니다. */
    function laborField(idLb, o, type) {
        if (!S().hcLegalType(typeof type === 'object' ? type : { type: type })) return '';
        return '<label style="flex-basis:100%;"><input type="checkbox" id="' + idLb + '"' + (o.lb ? ' checked' : '') + ' onchange="HEX.rgRedraw()"> ' +
            '근로 금지·제한, 작업전환, 근로시간 단축, 직업병 확진 의뢰 소견 있음 <span class="file-hint">노동관서 보고 대상 — 결과표 받은 날부터 30일</span></label>';
    }
    function lineFields(idEx, idFu, o, target, type, idLb, rec) {
        /* 명단이 있는 계획 — 사람별 수검 체크. 처음에는 전원 체크(대개 다 받는다) */
        var exHtml = rec && rec.targets
            ? '<div style="flex-basis:100%;" id="' + idEx + '-box"><span class="file-hint">받은 사람에 체크 — 체크하지 않은 사람은 미검진으로 추가검진 할 일에 이름으로 남습니다.</span>' +
                global.HCT.examHtml(idEx, rec.targets.map(function (t) { return Object.assign({}, t, { examined: o.exKeys ? o.exKeys.indexOf(t.key) >= 0 : true }); }),
                    S().hcUsesFindings(rec) ? { onchange: 'HEX.rgRedraw()' } : {}) + '</div>'
            : '<label class="file-hint" for="' + idEx + '">수검자 수</label><input type="number" class="form-input" id="' + idEx + '" style="width:90px;" min="0"' +
                (target != null ? ' max="' + target + '"' : '') + ' value="' + esc(o.ex != null ? o.ex : (target || 0)) + '">' +
              (target != null ? '<span class="file-hint">/ 대상 ' + target + '명</span>' : '');
        var fdHtml = rec && S().hcUsesFindings(rec)
            ? '<div style="flex-basis:100%;"><span class="file-hint">§210 소견 — 받은 사람 중 해당하는 사람만(하나라도 있으면 노동관서 보고 대상 · 그 부서 할 일에 사람마다 조치 기록)</span>' +
                global.HCT.findHtml(idLb + '-fd', rec.targets.map(function (t) {
                    return Object.assign({}, t, { findings: (o.fd && o.fd[t.key]) || [], examined: o.exKeys ? o.exKeys.indexOf(t.key) >= 0 : true });
                }), { onchange: 'HEX.rgRedraw()', byExam: true }) + '</div>'
            : laborField(idLb, o, type);
        return '<div style="display:flex;flex-wrap:wrap;gap:var(--sp-2);margin-top:var(--sp-2);align-items:center;">' + exHtml +
            /* §210 소견이 있으면 사후관리 대상은 저절로 켜진다 — 따로 끌 수 없다 */
            (function () { var auto = !!(o.fd && Object.keys(o.fd).length);
                return '<label><input type="checkbox" id="' + idFu + '"' + (o.fu || auto ? ' checked' : '') + (auto ? ' disabled' : '') + '> 사후관리 대상 있음' +
                    (auto ? ' <span class="file-hint">§210 소견이 있어 켜짐</span>' : '') + '</label>'; })() +
            fdHtml + '</div>';
    }
    function renderResult() {
        var cand = rgCands();
        Object.keys(RG.sel).forEach(function (k) { if (!cand.some(function (r) { return r.id === k; })) delete RG.sel[k]; });
        var rows = cand.map(function (r) {
            var o = RG.sel[r.id];
            return '<div style="border:1px solid var(--card-line);border-radius:var(--radius-sm);padding:var(--sp-2) var(--sp-3);margin-bottom:var(--sp-1-5, 6px);">' +
                '<label style="display:flex;gap:var(--sp-2);align-items:center;"><input type="checkbox"' + (o ? ' checked' : '') +
                    ' onchange="HEX.rgToggle(\'' + r.id + '\', this.checked)"> <b>' + esc(r.dept) + '</b> <span class="file-hint">' + esc(r.type) + ' · 계획 ' + esc(String(r.planned || '').slice(5)) + '</span></label>' +
                (o ? lineFields('hr-ex-' + r.id, 'hr-fu-' + r.id, o, r.targetCount, r, 'hr-lb-' + r.id, r) : '') +
            '</div>';
        }).join('');
        var extra = RG.extra.map(function (o, i) {
            return '<div style="border:1px dashed var(--card-line);border-radius:var(--radius-sm);padding:var(--sp-2) var(--sp-3);margin-bottom:var(--sp-1-5, 6px);">' +
                '<div style="display:flex;flex-wrap:wrap;gap:var(--sp-2);align-items:center;"><b>' + esc(o.dept) + '</b>' +
                    '<select class="form-select" id="hr-xt-type-' + i + '" style="width:auto;" aria-label="검진 유형" onchange="HEX.rgRedraw()">' +
                        ['일반건강검진', '특수건강진단'].map(function (t) { return '<option' + (o.type === t ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select>' +
                    '<label class="file-hint" for="hr-xt-tg-' + i + '">대상자 수</label><input type="number" class="form-input" id="hr-xt-tg-' + i + '" style="width:90px;" min="1" value="' + esc(o.target || '') + '">' +
                    '<button type="button" class="btn btn-sm btn-outline" onclick="HEX.rgDropExtra(' + i + ')">빼기</button></div>' +
                lineFields('hr-xt-ex-' + i, 'hr-xt-fu-' + i, o, null, o.type, 'hr-xt-lb-' + i) +
            '</div>';
        }).join('');
        var fixed = !canPickDept();
        var anyLb = Object.keys(RG.sel).some(function (k) { return RG.sel[k].lb; }) || RG.extra.some(function (o) { return o.lb; });
        V().openModal('건강검진 결과 등록 및 안내',
            /* 결과 통보서는 올리지 않는다(2026-12-15 4차 통화) — 개인정보가 많고 결과는 검진기관이 근로자에게 직접 보낸다(시행규칙 §209①·②).
               안내 상자는 하나로(검수 2026-12-15 — 두 상자가 겹쳐 쌓였다) */
            '<p class="file-hint" style="margin-bottom:var(--sp-3);">건마다 수검 인원(명단이 있으면 받은 사람)과 사후관리 대상 유무를 적습니다. ' +
                '등록하면 검진 담당자와 부서 담당자에게 알림이 가고, 미검진자 추가검진·사후관리는 그 부서 내 할일에 바로 생깁니다.<br>' +
                '결과표 원본은 올리지 않습니다 — 결과는 검진기관이 근로자에게 직접 보내고, 결과표는 재난안전과가 5년(고시 물질 취급자 30년) 보관합니다.</p>' +
            '<div style="display:flex;flex-wrap:wrap;gap:var(--sp-3);margin:var(--sp-3) 0;">' +
                '<div><label class="form-label" for="hr-date">검진 실시일 <span style="color:var(--status-danger-fg)">*</span></label>' +
                    '<input type="date" class="form-input" id="hr-date" value="' + esc(RG.date) + '" onchange="HEX.rgRedraw()"></div>' +
                /* 결과표 받은 날 — 노동관서 보고 소견이 있을 때만(§210④ «받은 날부터 30일»의 시작점) */
                (anyLb ? '<div><label class="form-label" for="hr-recv">결과표 받은 날 <span style="color:var(--status-danger-fg)">*</span></label>' +
                    '<input type="date" class="form-input" id="hr-recv" value="' + esc(RG.received) + '">' +
                    '<p class="file-hint">노동관서 보고 기한(받은 날부터 30일)을 셉니다.</p></div>' : '') +
                '<div style="flex:1 1 200px;"><label class="form-label" for="hr-agency">검진기관</label>' +
                    '<input type="text" class="form-input" id="hr-agency" value="' + esc(RG.agency || '') + '" placeholder="예: (주)녹십자헬스케어"></div>' +
            '</div>' +
            '<label class="form-label">검진 건 <span style="color:var(--status-danger-fg)">*</span> <span class="file-hint">' + esc(String(RG.date).slice(0, 4)) + '년 · 결과가 아직 없는 계획</span></label>' +
            (rows || '<p class="file-hint">결과를 기다리는 계획이 없습니다.</p>') + extra +
            '<div class="orgpick-field" id="hr-xt-field" style="margin-top:var(--sp-2);">' +
                (fixed ? '<button type="button" class="btn btn-sm btn-outline" onclick="HEX.rgAddExtra(\'' + esc(myDeptName()) + '\')">＋ 계획에 없는 검진 추가</button>'
                       : '<button type="button" class="btn btn-sm btn-outline" onclick="HEX.rgCapture();ORGPICK.toggle(\'hr-xt-field\',\'dept\',\'HEX.rgAddExtra\')">＋ 계획에 없는 검진 추가 (부서 고르기)</button>') +
            '</div>',
            '<button type="button" class="btn btn-secondary" onclick="DYV2.closeModal()">취소</button>' +
            '<button type="button" class="btn btn-primary" onclick="HEX.saveResult()">등록 및 안내</button>');
    }
    function rgRedraw() { rgCapture(); renderResult(); }
    function rgToggle(id, on) { rgCapture(); if (on) { var r = S().healthOf(id); RG.sel[id] = { ex: r ? r.targetCount : 0, fu: false }; } else delete RG.sel[id]; renderResult(); }
    function rgAddExtra(name) {
        rgCapture();
        if (!name) return;
        if (!canAct(name)) { V().toast(denyNote('다른 부서 검진 결과 등록')); return; }
        RG.extra.push({ dept: name, type: '일반건강검진', target: '', ex: '', fu: false });
        renderResult();
    }
    function rgDropExtra(i) { rgCapture(); RG.extra.splice(i, 1); renderResult(); }
    function saveResult() {
        if (!RG) return;
        rgCapture();
        if (!canAct()) { V().toast(denyNote('결과 등록')); return; }
        if (!RG.date || RG.date > S().TODAY) { V().toast('검진 실시일을 확인하세요 — 오늘 이후일 수 없습니다.'); return; }
        var picked = rgCands().filter(function (r) { return RG.sel[r.id]; });
        if (!picked.length && !RG.extra.length) { V().toast('결과를 등록할 검진을 1건 이상 고르세요.'); return; }
        var anyLb = picked.some(function (r) { return RG.sel[r.id].lb && S().hcLegalType(r); }) || RG.extra.some(function (o) { return o.lb && S().hcLegalType({ type: o.type }); });
        if (anyLb && (!RG.received || RG.received < RG.date || RG.received > S().TODAY)) { V().toast('결과표 받은 날을 확인하세요 — 실시일과 오늘 사이입니다.'); return; }
        for (var i = 0; i < picked.length; i++) {
            var oi = RG.sel[picked[i].id];
            if (oi.fd) {
                var bad = picked[i].targets.filter(function (t) { return oi.fd[t.key] && (oi.exKeys || []).indexOf(t.key) < 0; })[0];
                if (bad) { V().toast(picked[i].dept + ' — ' + bad.name + ' — 받지 않은 사람에게 소견을 적을 수 없습니다(받은 사람에 먼저 체크).'); return; }
            }
            if (picked[i].targets) continue;   // 명단이 있으면 체크 수가 곧 수검자 수
            var ex = RG.sel[picked[i].id].ex;
            if (!Number.isInteger(ex) || ex < 0 || ex > picked[i].targetCount) { V().toast(picked[i].dept + ' — 수검자 수는 0명 이상 대상자 수 이하입니다.'); return; }
        }
        for (var j = 0; j < RG.extra.length; j++) {
            var o = RG.extra[j];
            if (!Number.isInteger(o.target) || o.target < 1) { V().toast(o.dept + ' — 대상자 수를 1명 이상 입력하세요.'); return; }
            if (!Number.isInteger(o.ex) || o.ex < 0 || o.ex > o.target) { V().toast(o.dept + ' — 수검자 수는 0명 이상 대상자 수 이하입니다.'); return; }
        }
        var n = 0, agency = (RG.agency || '').trim(), sentTo = {};
        var finish = function (r, o) {
            if (!r || !resultable(r)) return;
            if (agency && (!r.agency || r.agency === '미지정')) r.agency = agency;
            var lb = !!o.lb && S().hcLegalType(r);
            if (S().completeHealth(r.id, { doneDate: RG.date, received: lb ? RG.received : '', examinedCount: o.ex, examinedKeys: o.exKeys,
                followupNeeded: !!o.fu || lb, laborReport: lb, findings: o.fd || undefined })) n++;
            /* 결과 등록이 곧 안내다 — 공문 없이 검진 담당자·부서 담당자에게 알림(본문에 수치 없음) */
            S().hcAnnounce(S().healthOf(r.id), 'result').forEach(function (nm) { sentTo[nm] = 1; });
        };
        picked.forEach(function (r) { finish(r, RG.sel[r.id]); });
        RG.extra.forEach(function (o) {
            if (!canAct(o.dept)) return;
            var r = S().addHealth({ dept: o.dept, type: o.type, agency: agency || '미지정', targetCount: o.target, planned: RG.date });
            finish(r, o);
        });
        RG = null; V().closeModal(); render();
        var who = Object.keys(sentTo);
        V().toast(n ? '결과를 ' + n + '건 등록했습니다.' + (who.length ? ' ' + who.join('·') + '에게 안내했습니다.' : '') : '등록하지 못했습니다.');
    }

    /* ===== 검진 계획 등록 — 기간 · 여러 부서 · 대상자 명단 (2026-12-15 3차 통화) =====
     * 유형(일반·특수 체크 — 둘 다 가능) · 방식(출장/내원) · 기간(시작~종료) · 시간(출장만) · 기관 · 대상 부서(여러 개).
     * 부서마다 검진 담당자(기본값 = 그 부서 담당자)와 대상자 명단(HCT — 작업공정 «특수검진: 대상» 취급 인원 자동).
     * 저장하면 부서마다 기록이 생기고 같은 계획 번호로 묶인다(DYSH.addHealthPlan). 판정은 DYSH.hcPlanIssue 한 곳. */
    var PL = null;
    function plTypesNow() { var a = []; if (PL.g) a.push('일반건강검진'); if (PL.s) a.push('특수건강진단'); return a; }
    function myDeptId() { var p = R() && R().current ? R().current() : null; return p && p.deptId ? p.deptId : ''; }
    function plInit(did) {
        if (PL.depts[did]) { PL.depts[did].types = plTypesNow(); return; }
        var n = V().orgNode(did); if (!n) return;
        var A = global.DYADM, c = A && A.deptContacts ? A.deptContacts(did) : null;
        var p0 = c && c.people && c.people[0];
        PL.depts[did] = { dept: n.name, types: plTypesNow(),
            contact: p0 ? { uid: p0.uid, label: p0.name + (p0.role ? ' ' + p0.role : '') } : null,
            targets: S().hcMergeCandidates(n.name, [], plTypesNow()).targets };
    }
    function plOrder() {
        var sel = Object.keys(PL.sel).filter(function (k) { return PL.sel[k]; });
        var order = V().orgDepts().map(function (d) { return d.id; });
        return sel.sort(function (a, b) { return order.indexOf(a) - order.indexOf(b); });
    }
    function plCaptureAll() { plOrder().forEach(function (did) { if (global.HCT) global.HCT.capture(did); }); }
    function plDraw() {
        var box = document.getElementById('he-n-depts'); if (!box) return;
        var dids = plOrder();
        box.innerHTML = dids.length ? dids.map(function (did) {
            var d = PL.depts[did];
            return '<div class="sh-card" style="margin-top:var(--sp-3);">' +
                '<div class="sh-card-h">' + esc(d.dept) + '</div>' +
                '<div style="margin-bottom:var(--sp-2);"><label class="form-label" for="he-n-ct-' + did + '-in">검진 담당자</label>' +
                    '<div class="orgpick-field" id="he-n-ct-' + did + '"><div style="display:flex;gap:8px;">' +
                        '<input type="text" class="form-input" id="he-n-ct-' + did + '-in" readonly style="flex:1;" placeholder="비우면 ' + esc(d.dept) + ' 담당자에게 안내" value="' + esc(d.contact ? d.contact.label : '') + '">' +
                        '<button type="button" class="btn btn-outline" onclick="HEX.plCtOpen(\'' + did + '\')">조직도</button>' +
                    '</div></div></div>' +
                global.HCT.card(did, { noNote: true }) +
            '</div>';
        }).join('') : '<p class="file-hint" style="margin-top:var(--sp-2);">대상 부서를 고르면 부서마다 대상자 명단이 여기에 나옵니다.</p>';
    }
    function openNew() {
        if (!canAct()) { V().toast(denyNote('검진 계획 등록')); return; }
        var owner = canPickDept();
        PL = { g: false, s: true, sel: {}, depts: {}, ctFor: '' };
        /* 한 부서 명단을 고치면 다른 부서 카드의 입력도 읽어 둔 뒤 다시 그린다(고친 부서는 HCT 가 이미 읽었다) */
        if (global.HCT) global.HCT.use({ get: function (did) { return PL && PL.depts[did]; },
            redraw: function (did) { plOrder().forEach(function (d) { if (d !== did) global.HCT.capture(d); }); plDraw(); } });
        if (!owner) { var me = myDeptId(); if (me) { PL.sel[me] = true; plInit(me); } }
        var start = S().addDays(S().TODAY, 14);
        var req = ' <span style="color:var(--status-danger-fg)">*</span>';
        /* wide 변형은 본문을 flex 로 늘어놓는다 — 한 덩어리(width 100%)로 감싸야 칸이 왼쪽 줄에 맞춰 위에서부터 쌓인다(2026-12-15 GUI 검수) */
        V().openModal('건강검진 계획 등록',
            '<div style="width:100%;max-width:960px;">' +
            '<div class="ri-modal-row" style="margin-bottom:12px;"><span class="form-label">검진 유형' + req + '</span>' +
                '<div style="display:flex;gap:var(--sp-4);flex-wrap:wrap;">' +
                    '<label><input type="checkbox" id="he-n-g" onchange="HEX.plType()"> 일반건강검진</label>' +
                    '<label><input type="checkbox" id="he-n-s" checked onchange="HEX.plType()"> 특수건강진단</label></div>' +
                '<p class="file-hint">둘 다 고르면 한 사람이 일반·특수를 함께 받을 수 있습니다 — 겹치는 검사 항목은 한 번만 받습니다.</p></div>' +
            '<div class="ri-modal-row" style="margin-bottom:12px;"><span class="form-label">검진 방식' + req + '</span>' +
                '<div style="display:flex;gap:var(--sp-4);flex-wrap:wrap;">' +
                    '<label><input type="radio" name="he-n-method" value="visit" checked onchange="HEX.plMethod()"> 출장 검진 <span class="file-hint">검진기관이 군청·사업장으로 옴</span></label>' +
                    '<label><input type="radio" name="he-n-method" value="clinic" onchange="HEX.plMethod()"> 내원 검진 <span class="file-hint">기간 안에 각자 병원 방문</span></label></div></div>' +
            '<div class="ri-modal-row" style="margin-bottom:12px;display:flex;gap:var(--sp-3);flex-wrap:wrap;">' +
                '<div style="flex:1 1 150px;"><label class="form-label" for="he-n-planned">검진 시작일' + req + '</label>' +
                    '<input type="date" class="form-input" id="he-n-planned" min="' + S().TODAY + '" value="' + start + '" onchange="HEX.plStart()"></div>' +
                '<div style="flex:1 1 150px;"><label class="form-label" for="he-n-end">검진 종료일' + req + '</label>' +
                    '<input type="date" class="form-input" id="he-n-end" min="' + start + '" value="' + start + '"></div>' +
                '<div style="flex:1 1 130px;" id="he-n-timewrap"><label class="form-label" for="he-n-time">검진 시간' + req + '</label>' +
                    '<input type="time" class="form-input" id="he-n-time" value="09:00"></div></div>' +
            '<div class="ri-modal-row" style="margin-bottom:12px;"><label class="form-label" for="he-n-agency">위탁 검진기관' + req + '</label>' +
                '<input type="text" class="form-input" id="he-n-agency" placeholder="예: 담양군보건소 / (주)녹십자헬스케어"></div>' +
            '<div class="ri-modal-row" style="margin-bottom:12px;"><label><input type="checkbox" id="he-n-carc"> 고용노동부 고시 30년 보존 대상 물질 취급 기록</label></div>' +
            '<div class="ri-modal-row"><span class="form-label">대상 부서' + req + (owner ? ' <span class="file-hint">선택 <b id="he-n-dcnt">0</b>개</span>' : '') + '</span>' +
                (owner
                    ? global.ORGPICK.deptsPanel('he-n-dtree', { selectedPath: 'HEX.plSel', onToggle: 'HEX.plTog', countId: 'he-n-dcnt' })
                    : '<p><b>' + esc(myDeptName()) + '</b> <span class="file-hint">소속 부서 계획으로 등록합니다 — 다른 부서 계획은 그 부서 담당자가 등록합니다.</span></p>') +
                '<div id="he-n-depts"></div>' +
                '<p class="file-hint" style="margin-top:var(--sp-2);">대상자는 [작업공정별 유해인자]에서 재난안전과가 «특수검진: 대상»으로 확인한 작업공정의 취급 인원을 불러옵니다. ' +
                    '뺀 사람은 지우지 않고 «이번 제외»로 남깁니다(법 §133 — 다음 검진 때 챙길 사람). 저장하면 부서마다 검진 기록이 생기고 검진 담당자(비우면 부서 담당자)에게 검진 일정이 알림으로 갑니다.</p></div></div>',
            '<button type="button" class="btn btn-secondary" onclick="DYV2.closeModal()">취소</button>' +
            '<button type="button" class="btn btn-primary" onclick="HEX.saveNew()">등록</button>', { variant: 'wide' });
        plDraw();
    }
    function plSel() { return PL ? PL.sel : {}; }
    function plTog(did, on) {
        if (!PL) return;
        plCaptureAll();
        if (on && !canAct(V().orgNode(did) ? V().orgNode(did).name : '')) { V().toast(denyNote('다른 부서 검진 계획 등록')); return; }
        PL.sel[did] = !!on;
        if (on) plInit(did);
        plDraw();
    }
    function plType() {
        if (!PL) return;
        plCaptureAll();
        var before = plTypesNow();
        PL.g = !!(document.getElementById('he-n-g') || {}).checked;
        PL.s = !!(document.getElementById('he-n-s') || {}).checked;
        var after = plTypesNow();
        Object.keys(PL.depts).forEach(function (did) { global.HCT.retype(did, before, after); });
        plDraw();
    }
    function plMethodNow() { var el = document.querySelector('input[name="he-n-method"]:checked'); return el ? el.value : 'visit'; }
    function plMethod() { var w = document.getElementById('he-n-timewrap'); if (w) w.style.display = plMethodNow() === 'visit' ? '' : 'none'; }
    function plStart() {
        var s0 = document.getElementById('he-n-planned'), e0 = document.getElementById('he-n-end');
        if (!s0 || !e0) return;
        e0.min = s0.value || S().TODAY;
        if (!e0.value || e0.value < s0.value) e0.value = s0.value;
    }
    function plCtOpen(did) {
        if (!PL) return;
        PL.ctFor = did;
        global.ORGPICK.toggle('he-n-ct-' + did, 'memberUid', 'HEX.plCt', { rootId: did });
    }
    function plCt(uid, name, role) {
        if (!PL || !PL.ctFor || !PL.depts[PL.ctFor]) return;
        PL.depts[PL.ctFor].contact = uid ? { uid: uid, label: (name || '') + (role ? ' ' + role : '') } : null;
        var inp = document.getElementById('he-n-ct-' + PL.ctFor + '-in'); if (inp) inp.value = PL.depts[PL.ctFor].contact ? PL.depts[PL.ctFor].contact.label : '';
    }
    function saveNew() {
        if (!PL) return;
        if (!canAct()) { V().toast(denyNote('검진 계획 등록')); return; }
        plCaptureAll();
        var g = function (id) { return document.getElementById(id); };
        var method = plMethodNow();
        var o = {
            types: plTypesNow(), method: method,
            planned: (g('he-n-planned') || {}).value || '', plannedEnd: (g('he-n-end') || {}).value || '',
            visitTime: method === 'visit' ? ((g('he-n-time') || {}).value || '') : '',
            agency: ((g('he-n-agency') || {}).value || '').trim(), carcinogen: !!(g('he-n-carc') || {}).checked,
            depts: plOrder().map(function (did) {
                var d = PL.depts[did];
                return { dept: d.dept, contactUid: d.contact ? d.contact.uid : '', contactName: d.contact ? d.contact.label : '', targets: d.targets };
            })
        };
        var iss = S().hcPlanIssue(o);
        if (iss) { V().toast(iss); return; }
        /* 같은 부서·같은 유형·같은 시작일의 검진 전 계획이 있으면 두 번 세우지 않는다 */
        var label = S().hcTypeLabel(o.types);
        var dup = o.depts.filter(function (x) {
            return S().health().some(function (r) { return !r.done && r.dept === x.dept && r.type === label && r.planned === o.planned; });
        })[0];
        if (dup) { V().toast(dup.dept + ' — 같은 유형·시작일의 검진 계획이 이미 있습니다.'); return; }
        var recs = S().addHealthPlan(o);
        if (!recs) { V().toast('저장하지 못했습니다.'); return; }
        var sent = {};
        recs.forEach(function (r) { S().hcAnnounce(r, 'plan').forEach(function (nm) { sent[nm] = 1; }); });
        PL = null; V().closeModal(); render();
        var who = Object.keys(sent);
        V().toast('검진 계획을 ' + (recs.length > 1 ? recs.length + '개 부서에 ' : '') + '등록했습니다.' + (who.length ? ' ' + who.join('·') + '에게 검진 일정을 알렸습니다.' : ''));
    }

    function init(mountId) {
        state.mount = document.getElementById(mountId);
        if (!state.mount) return;
        var q = new URLSearchParams(location.search);
        if (q.get('dept')) state.dept = q.get('dept');
        if (q.get('year')) state.year = q.get('year');
        render();
        if (global.HZP) {
            global.HZP.onChange(render);
            if (q.get('hz')) global.HZP.open(q.get('hz') === '1' ? '' : q.get('hz'));
        }
    }

    global.HEX = { init: init,
        setYear: setYear, setType: setType, setDept: setDept, setTile: setTile,
        detail: detail, openResult: openResult, saveResult: saveResult, rgRedraw: rgRedraw, rgToggle: rgToggle,
        rgAddExtra: rgAddExtra, rgDropExtra: rgDropExtra, rgCapture: rgCapture,
        openNew: openNew, saveNew: saveNew, plSel: plSel, plTog: plTog, plType: plType, plMethod: plMethod, plStart: plStart, plCtOpen: plCtOpen, plCt: plCt };
})(window);
