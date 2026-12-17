/* =====================================================================
   work-env.js · 작업환경측정 목록 (WEM01-L)
   · 상단 필터(기준연도·반기·부서) · 요약 카드(클릭=상태 필터)
   · 목록 → work-env-detail · 완료 결과는 인력평가 항목에 자동 연계
   ===================================================================== */
(function (global) {
    'use strict';

    var V = function () { return global.DYV2; };
    var S = function () { return global.DYSH; };
    function esc(s) { return V().esc(String(s == null ? '' : s)); }
    /* ===== 권한 (CLAUDE.md §12) =====
     * 작업환경측정 결과는 그 부서 사업장의 것이다 — 남의 부서 측정 결과를 볼 이유가 없다.
     * 조회 범위는 DYROLE.scope(), 조작(계획 등록·결과 첨부)은 DYROLE.canAct() 단일 출처.
     * 부서를 **이름**으로 저장하는 도메인이라 DYV2.deptIdOf() 로 id 를 얻어 물어본다(§3). */
    function R() { return global.DYROLE; }
    function inScope(r) { return !R() || R().inScope(V().deptIdOf(r.dept)); }
    function canAct(deptName) { return !R() || R().canAct(deptName ? V().deptIdOf(deptName) : ''); }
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
    function deptFieldHtml(fieldId, inputId, onpick, value) {
        var fixed = !canPickDept();
        return '<div class="orgpick-field" id="' + fieldId + '"><div style="display:flex;gap:8px;">' +
                '<input type="text" class="form-input" id="' + inputId + '" readonly placeholder="조직도에서 부서 선택" style="flex:1;" value="' + esc(value || '') + '">' +
                (fixed ? '' : '<button type="button" class="btn btn-outline" onclick="ORGPICK.toggle(\'' + fieldId + '\',\'dept\',\'' + onpick + '\')">조직도</button>') +
            '</div>' +
            (fixed ? '<p class="file-hint">소속 부서 계획으로 등록합니다 — 다른 부서 계획은 그 부서 담당자가 등록합니다.</p>' : '') +
        '</div>';
    }
    function halfName(h) { return h === 'H2' ? '하반기' : '상반기'; }
    function roNote() { return R() ? R().readOnlyNote('측정 계획 등록·결과 첨부') : ''; }
    /* 조작 차단 문구 — 조사는 DYV2.josa() 가 붙인다(라벨마다 받침이 갈려 고정 표기를 쓸 수 없다) */
    function denyNote(what) { return what + V().josa(what, '은', '는') + ' 해당 부서 담당자가 수행합니다.'; }

    var state = { mount: null, year: '2026', half: '', dept: '', tile: 'all' };

    function ownerName(o) { return (o || '').split('·').pop().trim(); }

    /* 필터 적용 (요약 카드는 tile 제외 집계에 쓰므로 base/list 분리) */
    function baseRows() {
        return S().workEnv().filter(function (r) {
            return inScope(r)
                && (!state.year || String(r.year) === state.year)
                && (!state.half || r.half === state.half)
                && (!state.dept || r.dept === state.dept);
        });
    }
    function tilePass(r) {
        switch (state.tile) {
            case 'measured':   return S().weMeasured(r);
            case 'unmeasured': return !S().weMeasured(r);
            case 'improve':    return S().weNeedsImprove(r);
            case 'overdue':    return S().effWorkEnv(r).key === 'OVERDUE';
            default:           return true;
        }
    }

    function stChip(r) { var st = S().effWorkEnv(r); return '<span class="sh-st ' + st.tone + '">' + esc(st.label) + '</span>'; }
    function resBadge(r) {
        if (!r.result) return '<span class="sh-res none">미측정</span>';
        if (r.result === '적정') return '<span class="sh-res ok">적정</span>';
        /* 노출기준 초과는 목록에서도 보인다(2026-12-15 통화 — «유해인자가 기준을 넘으면 표시») — 색만이 아니라 글자로 */
        return '<span class="sh-res warn">개선 필요</span>' + (r.exceed ? '<div class="sh-cellsub" style="color:var(--status-danger-fg);font-weight:var(--fw-semibold);white-space:nowrap;">노출기준 초과</div>' : '');
    }
    function dueCell(r) {
        if (r.result !== '개선 필요' || r.improveDone) return '<span style="color:var(--text-gray)">—</span>';
        var dl = S().daysLeft(r.improveDue);
        var cls = dl == null ? '' : (dl < 0 ? 'over' : (dl <= 14 ? 'soon' : ''));
        var tag = dl == null ? '' : (dl < 0 ? ' (' + (-dl) + '일 초과)' : (dl <= 14 ? ' (D-' + dl + ')' : ''));
        return '<span class="sh-due ' + cls + '">' + esc(r.improveDue || '-') + tag + '</span>';
    }

    function tiles(sum) {
        var defs = [
            { k: 'all',        label: '전체 대상',  val: sum.total,     tone: 'info' },
            { k: 'measured',   label: '측정 완료',  val: sum.measured,  tone: 'success' },
            { k: 'unmeasured', label: '미실시',     val: sum.unmeasured, tone: 'neutral' },
            { k: 'improve',    label: '개선 필요',  val: sum.improve,   tone: 'warning' },
            { k: 'overdue',    label: '기한 초과',  val: sum.overdue,   tone: 'danger' }
        ];
        return '<div class="sh-sum" role="group" aria-label="상태별 필터">' + defs.map(function (d) {
            var on = state.tile === d.k;
            return '<button type="button" class="sh-tile tone-' + d.tone + (on ? ' is-active' : '') +
                '" aria-pressed="' + (on ? 'true' : 'false') + '" title="클릭하여 목록 필터"' +
                ' onclick="WENV.setTile(\'' + d.k + '\')">' +
                '<span class="sh-tile-label"><span class="sh-tile-dot"></span>' + d.label + '</span>' +
                '<span class="sh-tile-value">' + d.val + '<span class="unit">건</span></span></button>';
        }).join('') + '</div>';
    }

    function render() {
        if (!state.mount) return;
        var base = baseRows();
        var sum = S().workEnvSummary(base);
        var list = base.filter(tilePass);
        var deptOpts = ['<option value="">부서 전체</option>'].concat(
            /* 조회 범위 밖 부서는 필터 선택지에도 내지 않는다 — 목록에서 지워 놓고
               드롭다운에 남기면 '있는데 안 보여준다'로 읽힌다(§12). */
            uniq(S().workEnv().filter(inScope).map(function (r) { return r.dept; })).map(function (d) {
                return '<option value="' + esc(d) + '"' + (state.dept === d ? ' selected' : '') + '>' + esc(d) + '</option>';
            })).join('');

        var linkbar =
            '<div class="sh-linkbar">' +
                S().icon('check', 18) +
                /* 운영 T13(2026-11-04) — 연계·법령 설명은 걷고 이 화면에서 할 일만 남긴다 */
                '<div>개선 필요 결과는 <b>개선조치 기한</b> 내 조치·재측정으로 관리하세요.</div>' +
            '</div>';

        var toolbar =
            '<div class="sh-toolbar"><div class="sh-filters">' +
                '<span class="sh-fl" id="wf-year">기준연도</span>' +
                '<select class="form-select" aria-label="기준연도" onchange="WENV.setYear(this.value)">' +
                    yearOpt('2026') + yearOpt('2025') +
                '</select>' +
                '<span class="sh-fl">반기</span>' +
                '<select class="form-select" aria-label="반기" onchange="WENV.setHalf(this.value)">' +
                    '<option value="">전체</option>' +
                    '<option value="H1"' + (state.half === 'H1' ? ' selected' : '') + '>상반기</option>' +
                    '<option value="H2"' + (state.half === 'H2' ? ' selected' : '') + '>하반기</option>' +
                '</select>' +
                '<span class="sh-fl">부서</span>' +
                '<select class="form-select" aria-label="부서" onchange="WENV.setDept(this.value)">' + deptOpts + '</select>' +
            '</div>' +
            /* [작업공정별 유해인자]는 보는 사람 누구에게나 — 등록·대상 확인 권한은 창 안에서 가른다(HZP) */
            '<div style="display:flex;gap:var(--sp-2);flex-wrap:wrap;">' + (global.HZP ? global.HZP.button() : '') +
            (canAct() ? '<button type="button" class="btn btn-outline" onclick="WENV.openNew()">측정 계획 등록</button>' +
                '<button type="button" class="btn btn-primary" onclick="WENV.openResult()">＋ 결과 등록 및 안내</button>' : '') + '</div></div>';

        var rows = list.length ? list.map(rowHtml).join('') :
            '<tr><td colspan="9" class="sh-empty">조건에 맞는 작업환경측정 건이 없습니다.</td></tr>';

        state.mount.innerHTML = linkbar + tiles(sum) + toolbar + roNote() +
            '<div class="sh-wrap"><table class="sh-table"><thead><tr>' +
                '<th>대상 부서 / 사업장</th><th>측정 대상</th><th>위탁업체</th><th>측정 예정일 · 실시일</th>' +
                '<th>결과보고서</th><th>측정 결과</th><th>개선조치 기한</th><th>완료 여부</th><th>담당자</th>' +
            '</tr></thead><tbody>' + rows + '</tbody></table></div>';
    }

    function rowHtml(r) {
        // 목록에서 바로 증빙 첨부 → 상세 왕복 제거(고빈도 액션). 첨부 완료 시 상태 표시.
        var report = r.report
            ? '<span class="sh-attached">' + S().icon('file') + '첨부됨</span>'
            : (attachable(r)
                ? '<button type="button" class="sh-pill-link" onclick="event.stopPropagation();WENV.openResult(\'' + r.id + '\')">＋ 결과 등록 및 안내</button>'
                : '<span class="sh-pill-none">미첨부</span>');
        var doneTxt = r.done ? esc(r.done) : '<span style="color:var(--text-gray)">미실시</span>';
        return '<tr onclick="WENV.detail(\'' + r.id + '\')">' +
            '<td><a class="sh-rowlink" href="work-env-detail.html?id=' + r.id + '" onclick="event.stopPropagation()">' + esc(r.dept) + '</a><div class="sh-cellsub">' + esc(r.site) + '</div></td>' +
            '<td>' + esc(r.subject) + '</td>' +
            '<td>' + esc(r.vendor) + '</td>' +
            '<td>' + esc(r.planned) + (r.visitTime ? ' ' + esc(r.visitTime) : '') + ' <span style="color:var(--text-gray)">/</span> ' + doneTxt +
                (r.contactName ? '<div class="sh-cellsub">현장 ' + esc(r.contactName) + '</div>' : '') + '</td>' +
            '<td>' + report + '</td>' +
            '<td>' + resBadge(r) + '</td>' +
            '<td>' + dueCell(r) + '</td>' +
            '<td>' + stChip(r) + '</td>' +
            '<td class="sh-nowrap">' + esc(ownerName(r.owner)) + '</td></tr>';
    }

    function yearOpt(y) { return '<option value="' + y + '"' + (state.year === y ? ' selected' : '') + '>' + y + '년</option>'; }
    function uniq(a) { var s = {}, o = []; a.forEach(function (x) { if (!s[x]) { s[x] = 1; o.push(x); } }); return o; }

    function setYear(v) { state.year = v; render(); }
    function setHalf(v) { state.half = v; render(); }
    function setDept(v) { state.dept = v; render(); }
    function setTile(v) { state.tile = (state.tile === v ? 'all' : v); render(); }
    function detail(id) { location.href = 'work-env-detail.html?id=' + id; }

    /* 목록 인라인 증빙 첨부 — 상세 진입 없이 결과보고서 등록 */
    /* ===== 결과 등록 — 한 창에서 끝낸다 (2026-11-16 «2단계로») =====
     * 측정기관이 보낸 결과보고서 한 부 + 측정(시료채취) 완료일 + 사업장별 결과(적정/개선 필요)를 한 번에 받는다.
     * 계획을 미리 등록하지 않았어도 사업장 관리의 사업장을 골라 그 자리에서 건을 만든다 — 실제 업무는
     * «보고서를 받아 결과를 알린다»이고, 계획 등록·보고서 첨부·결과 입력을 세 번 나눌 이유가 없다.
     * 저장은 건마다 attachEvidence(결과보고서) → completeWorkEnv 로 기존 판정·잠금 경로를 그대로 지난다. */
    var RG = null;
    function attachable(r) { return r && !r.done && canAct(r.dept) && !S().weLockOf(r.id); }
    function halfOfDate(d) { return Number(String(d).slice(5, 7)) >= 7 ? 'H2' : 'H1'; }
    /* 고를 수 있는 사업장 — 그 반기에 결과가 아직 없는 곳(계획이 있으면 그 건, 없으면 사업장 관리에서) */
    function rgCandidates() {
        var y = Number(String(RG.date).slice(0, 4)), h = halfOfDate(RG.date);
        var rows = S().halfRows(y, h), out = [], seen = {};
        rows.forEach(function (r) {
            if (r.done || !attachable(r)) { if (r.siteId) seen[r.siteId] = 1; return; }
            seen[r.siteId || r.id] = 1;
            out.push({ k: r.id, rowId: r.id, dept: r.dept, name: r.site, siteId: r.siteId, planned: r.planned, vendor: r.vendor, contact: r.contactName });
        });
        (global.DYSITE ? DYSITE.sites() : []).forEach(function (st) {
            if (seen[st.id] || st.active === false || st.targetState === '비대상' || !canAct(st.dept)) return;
            out.push({ k: 'S:' + st.id, siteId: st.id, dept: st.dept, name: st.name, site: st });
        });
        return out;
    }
    function openResult(rowId) {
        if (!canAct()) { V().toast(denyNote('결과 등록')); return; }
        var r = rowId ? S().workEnvOf(rowId) : null;
        if (rowId && !attachable(r)) { V().toast('이 건에는 결과를 등록할 수 없습니다.'); return; }
        RG = { date: S().TODAY, file: null, vendor: r ? (r.vendor === '미지정' ? '' : r.vendor) : '', sel: {} };
        if (r) RG.sel[r.id] = { result: '적정' };
        renderResult();
    }
    function rgCapture() {
        if (!RG) return;
        var g = function (id) { return document.getElementById(id); };
        if (g('rg-date')) RG.date = g('rg-date').value || RG.date;
        if (g('rg-vendor')) RG.vendor = g('rg-vendor').value;
        Object.keys(RG.sel).forEach(function (k) {
            var o = RG.sel[k], sk = k.replace(/[^A-Za-z0-9_-]/g, '_');
            if (g('rg-res-' + sk)) o.result = g('rg-res-' + sk).value;
            if (g('rg-req-' + sk)) o.req = g('rg-req-' + sk).value;
            if (g('rg-due-' + sk)) o.due = g('rg-due-' + sk).value;
            if (g('rg-ex-' + sk)) o.exceed = g('rg-ex-' + sk).checked;
        });
    }
    function renderResult() {
        var cand = rgCandidates();
        /* 날짜를 바꿔 반기가 달라지면 그 반기에 없는 선택은 버린다 */
        Object.keys(RG.sel).forEach(function (k) { if (!cand.some(function (c) { return c.k === k; })) delete RG.sel[k]; });
        var rows = cand.map(function (c) {
            var o = RG.sel[c.k], sk = c.k.replace(/[^A-Za-z0-9_-]/g, '_');
            var imp = o && o.result === '개선 필요';
            return '<div style="border:1px solid var(--card-line);border-radius:var(--radius-sm);padding:var(--sp-2) var(--sp-3);margin-bottom:var(--sp-1-5, 6px);">' +
                '<label style="display:flex;gap:var(--sp-2);align-items:center;"><input type="checkbox"' + (o ? ' checked' : '') +
                    ' onchange="WENV.rgToggle(\'' + c.k + '\', this.checked)"> <b>' + esc(c.name) + '</b> <span class="file-hint">' + esc(c.dept) +
                    (c.rowId ? ' · 계획 ' + esc(String(c.planned || '').slice(5)) : '') + ' · 안내 → ' + esc((c.contact ? c.contact + ' · ' : '') + '부서 담당자') + '</span></label>' +
                (o ? '<div style="display:flex;flex-wrap:wrap;gap:var(--sp-2);margin-top:var(--sp-2);align-items:center;">' +
                        '<select class="form-select" id="rg-res-' + sk + '" aria-label="' + esc(c.name) + ' 측정 결과" onchange="WENV.rgRedraw()" style="width:auto;">' +
                            '<option value="적정"' + (imp ? '' : ' selected') + '>적정</option><option value="개선 필요"' + (imp ? ' selected' : '') + '>개선 필요</option></select>' +
                        (imp ? '<input type="text" class="form-input" id="rg-req-' + sk + '" placeholder="개선 요구사항" style="flex:1 1 220px;" value="' + esc(o.req || '') + '">' +
                            '<label class="file-hint" for="rg-due-' + sk + '">조치기한</label><input type="date" class="form-input" id="rg-due-' + sk + '" style="width:auto;" value="' + esc(o.due || S().addDays(RG.date || S().TODAY, 30)) + '">' +
                            '<label><input type="checkbox" id="rg-ex-' + sk + '"' + (o.exceed ? ' checked' : '') + '> 노출기준 초과</label>' : '') +
                    '</div>' : '') +
            '</div>';
        }).join('');
        var y = String(RG.date).slice(0, 4), h = halfOfDate(RG.date);
        V().openModal('작업환경측정 결과 등록 및 안내',
            '<p class="file-hint" style="margin-bottom:var(--sp-3);">측정기관이 보낸 결과보고서를 올리고 사업장마다 결과를 고릅니다. ' +
                '등록하면 그 사업장 현장 담당자와 부서 담당자에게 결과가 바로 안내되고, 개선 필요면 그 부서 내 할일에 개선조치가 생깁니다.</p>' +
            '<label class="form-label">결과보고서 <span style="color:var(--status-danger-fg)">*</span></label>' +
            (RG.file ? '<p style="margin-bottom:var(--sp-2);">' + S().icon('file') + ' <b>' + esc(RG.file.name) + '</b></p>' : '') +
            V().uploadDrop('파일을 끌어다 놓거나 클릭하여 업로드', null, { hint: true, pick: 'WENV.rgPick' }) +
            '<div style="display:flex;flex-wrap:wrap;gap:var(--sp-3);margin:var(--sp-3) 0;">' +
                '<div><label class="form-label" for="rg-date">측정(시료채취) 완료일 <span style="color:var(--status-danger-fg)">*</span></label>' +
                    '<input type="date" class="form-input" id="rg-date" value="' + esc(RG.date) + '" onchange="WENV.rgRedraw()"></div>' +
                '<div style="flex:1 1 200px;"><label class="form-label" for="rg-vendor">측정기관</label>' +
                    '<input type="text" class="form-input" id="rg-vendor" value="' + esc(RG.vendor || '') + '" placeholder="예: (주)한국산업보건환경연구원"></div>' +
            '</div>' +
            '<label class="form-label">사업장 <span style="color:var(--status-danger-fg)">*</span> <span class="file-hint">' + esc(y) + ' ' + halfName(h) + ' · 결과가 아직 없는 곳</span></label>' +
            (rows || '<p class="file-hint">이 반기에 결과를 등록할 사업장이 없습니다.</p>'),
            '<button type="button" class="btn btn-secondary" onclick="DYV2.closeModal()">취소</button>' +
            '<button type="button" class="btn btn-primary" onclick="WENV.saveResult()">등록 및 안내</button>');
    }
    function rgRedraw() { rgCapture(); renderResult(); }
    function rgToggle(k, on) { rgCapture(); if (on) RG.sel[k] = { result: '적정' }; else delete RG.sel[k]; renderResult(); }
    function rgPick(items) { rgCapture(); RG.file = items && items[0] ? { name: items[0].name, size: items[0].size } : null; renderResult(); }
    function saveResult() {
        if (!RG) return;
        rgCapture();
        if (!canAct()) { V().toast(denyNote('결과 등록')); return; }
        if (!RG.file) { V().toast('결과보고서 파일을 올리세요.'); return; }
        if (!RG.date || RG.date > S().TODAY) { V().toast('측정(시료채취) 완료일을 확인하세요 — 오늘 이후일 수 없습니다.'); return; }
        var cand = rgCandidates(), picked = cand.filter(function (c) { return RG.sel[c.k]; });
        if (!picked.length) { V().toast('결과를 등록할 사업장을 1곳 이상 고르세요.'); return; }
        var legal = S().addDays(RG.date, 60);
        for (var i = 0; i < picked.length; i++) {
            var o = RG.sel[picked[i].k], nm = picked[i].name;
            if (o.result !== '개선 필요') continue;
            if (!String(o.req || '').trim()) { V().toast(nm + ' — 개선 요구사항을 입력하세요.'); return; }
            if (!o.due || o.due <= RG.date || o.due < S().TODAY) { V().toast(nm + ' — 조치기한은 측정일·오늘 이후로 고르세요.'); return; }
            if (o.exceed && o.due > legal) { V().toast(nm + ' — 노출기준 초과는 조치기한이 ' + legal + ' 이내여야 합니다(법정 제출기한).'); return; }
        }
        var n = 0, sent = 0;
        picked.forEach(function (c) {
            var o = RG.sel[c.k], r = c.rowId ? S().workEnvOf(c.rowId) : null;
            if (!r) {
                if (!canAct(c.dept)) return;
                r = S().addWorkEnv({ dept: c.dept, siteId: c.siteId, site: c.name, siteTargetState: c.site.targetState || '검토 중',
                    subject: c.site.hazards || '', vendor: (RG.vendor || '').trim(), planned: RG.date });
            } else if (RG.vendor && (!r.vendor || r.vendor === '미지정')) r.vendor = RG.vendor.trim();
            if (!attachable(r)) return;
            if (!S().attachEvidence('we', r.id, '결과보고서', RG.file.name)) return;
            if (S().completeWorkEnv(r.id, { doneDate: RG.date, result: o.result, improveReq: (o.req || '').trim(), improveDue: o.due, exceed: !!o.exceed })) {
                n++; if (S().weAnnounce(S().workEnvOf(r.id), 'result').length) sent++;
            }
        });
        RG = null; V().closeModal(); render();
        V().toast(n ? '결과를 ' + n + '곳에 등록했습니다.' + (sent ? ' ' + sent + '곳에 결과를 안내했습니다.' : '') : '등록하지 못했습니다.');
    }

    function openNew() {
        if (!canAct()) { V().toast(denyNote('측정 계획 등록')); return; }
        CT = null;
        V().openModal('작업환경측정 계획 등록',
            /* 대상 부서 — 조직도(DYV2.ORG) 인라인 트리에서 선택(단일 모달 규칙: 별도 모달 없이 입력 아래 펼침) */
            '<div class="ri-modal-row" style="margin-bottom:12px;"><label class="form-label" for="we-n-deptname">대상 부서 <span style="color:var(--status-danger-fg)">*</span></label>' +
                deptFieldHtml('we-n-deptfield', 'we-n-deptname', 'WENV.pickDept', canPickDept() ? (state.dept || '') : myDeptName()) + '</div>' +
            /* 사업장 — 사업장 마스터(시스템 관리)에서 부서별로 등록된 사업장 드롭다운 */
            '<div class="ri-modal-row" style="margin-bottom:12px;"><label class="form-label" for="we-n-site">사업장 <span style="color:var(--status-danger-fg)">*</span></label>' +
                '<select class="form-select" id="we-n-site" onchange="WENV.onSiteChange()"><option value="">부서를 먼저 선택하세요</option></select>' +
                '<div style="font-size:var(--fs-12);color:var(--text-gray);margin-top:3px;">사업장 목록은 <b>시스템 관리 &gt; 사업장 관리</b>에서 관리합니다.</div>' +
                /* 그 사업장(없으면 그 부서)에 등록된 작업공정·유해인자·대상 확인 결과 — 참고만, 막지 않는다(2026-12-15 2차 통화) */
                '<div id="we-n-hzref"></div></div>' +
            '<div class="ri-modal-row" style="margin-bottom:12px;"><label class="form-label" for="we-n-subject">측정 대상(유해인자) <span style="color:var(--status-danger-fg)">*</span></label>' +
                '<input type="text" class="form-input" id="we-n-subject" placeholder="예: 소음·분진·유기용제 등 (사업장 선택 시 자동 채움)"></div>' +
            '<div class="ri-modal-row" style="margin-bottom:12px;"><label class="form-label" for="we-n-vendor">위탁업체</label>' +
                '<input type="text" class="form-input" id="we-n-vendor" placeholder="예: (주)한국산업보건환경연구원"></div>' +
            '<div class="ri-modal-row" style="margin-bottom:12px;display:flex;gap:var(--sp-3);flex-wrap:wrap;">' +
                '<div style="flex:1 1 160px;"><label class="form-label" for="we-n-planned">측정 예정일 <span style="color:var(--status-danger-fg)">*</span></label>' +
                    '<input type="date" class="form-input" id="we-n-planned" min="' + S().TODAY + '" value="' + S().addDays(S().TODAY, 14) + '"></div>' +
                '<div style="flex:1 1 140px;"><label class="form-label" for="we-n-time">방문 시간 <span style="color:var(--status-danger-fg)">*</span></label>' +
                    '<input type="time" class="form-input" id="we-n-time" value="10:00"></div></div>' +
            /* 현장 담당자 — 측정기관을 현장에서 맞는 그 부서 사람. 고른 부서 구성원만(ORGPICK memberUid · rootId) */
            '<div class="ri-modal-row" style="margin-bottom:12px;"><label class="form-label" for="we-n-contact">현장 담당자 <span style="color:var(--status-danger-fg)">*</span></label>' +
                '<div class="orgpick-field" id="we-n-contactfield"><div style="display:flex;gap:var(--sp-2);">' +
                    '<input type="text" class="form-input" id="we-n-contact" style="flex:1;" readonly placeholder="측정기관을 현장에서 맞을 사람">' +
                    '<button type="button" class="btn btn-outline" onclick="WENV.openContact()">조직도</button>' +
                '</div></div>' +
                '<div class="file-hint" style="margin-top:3px;">등록하면 이 사람에게 측정 방문 일시가 알림으로 갑니다.</div></div>' +
            '<div class="ri-modal-row"><label><input type="checkbox" id="we-n-carc"> 고용노동부 고시 30년 보존 대상 물질 기록</label></div>',
            '<button type="button" class="btn btn-secondary" onclick="DYV2.closeModal()">취소</button>' +
            '<button type="button" class="btn btn-primary" onclick="WENV.saveNew()">등록</button>');
        /* 목록에서 부서 필터가 걸려 있거나 소속 부서로 고정되면 사업장도 채운다 */
        var initDept = canPickDept() ? state.dept : myDeptName();
        if (initDept) updateSiteOptions(initDept);
    }
    /* 부서 선택(공용 ORGPICK)에서 호출 — 부서명 세팅 + 사업장 드롭다운 갱신 */
    function pickDept(name) {
        if (!canAct(name)) { V().toast(denyNote('다른 부서 측정 계획 등록')); return; }
        var inp = document.getElementById('we-n-deptname');
        /* 부서를 바꾸면 옛 부서 사람으로 고른 현장 담당자를 비운다(개선조치 담당자와 같은 규칙) */
        if (inp && inp.value !== name) { CT = null; var c = document.getElementById('we-n-contact'); if (c) c.value = ''; }
        if (inp) inp.value = name;
        updateSiteOptions(name);
    }
    /* 현장 담당자 고르기 — 고른 부서 구성원만 */
    var CT = null;
    function openContact() {
        var dept = ((document.getElementById('we-n-deptname') || {}).value || '').trim();
        if (!dept) { V().toast('대상 부서를 먼저 선택하세요.'); return; }
        global.ORGPICK.toggle('we-n-contactfield', 'memberUid', 'WENV.pickContact', { rootId: V().deptIdOf(dept) });
    }
    function pickContact(uid, name, role) {
        CT = uid ? { uid: uid, name: name || '', role: role || '' } : null;
        var inp = document.getElementById('we-n-contact'); if (inp && CT) inp.value = CT.name + (CT.role ? ' ' + CT.role : '');
    }
    function updateSiteOptions(dept) {
        var sel = document.getElementById('we-n-site'); if (!sel) return;
        var list = global.DYSITE ? DYSITE.sitesByDept(dept) : [];
        if (!list.length) {
            sel.innerHTML = '<option value="">등록된 사업장 없음 — 시스템 관리 &gt; 사업장 관리에서 등록</option>';
        } else {
            sel.innerHTML = '<option value="">-- 사업장 선택 --</option>' + list.map(function (s) {
                return '<option value="' + esc(s.id) + '" data-haz="' + esc(s.hazards || '') + '" data-target="' + esc(s.targetState || '검토 중') + '">' +
                    esc(s.name) + ' (' + esc(s.type) + ' · ' + esc(s.targetState || '검토 중') + ')</option>';
            }).join('');
        }
        hzRef();
    }
    function hzRef() {
        var box = document.getElementById('we-n-hzref'); if (!box || !global.HZP) return;
        var dept = ((document.getElementById('we-n-deptname') || {}).value || '').trim();
        box.innerHTML = global.HZP.refLine(dept, (document.getElementById('we-n-site') || {}).value || '', 'we');
    }
    function onSiteChange() {
        hzRef();
        var sel = document.getElementById('we-n-site'); if (!sel) return;
        var opt = sel.options[sel.selectedIndex];
        var haz = opt ? opt.getAttribute('data-haz') : '';
        var subj = document.getElementById('we-n-subject');
        if (subj && haz && !subj.value.trim()) subj.value = haz;   // 유해인자 자동 채움(비어있을 때만)
    }
    function saveNew() {
        if (!canAct()) { V().toast(denyNote('측정 계획 등록')); return; }
        var dept = (document.getElementById('we-n-deptname').value || '').trim();
        /* 저장에도 같은 판정 — 화면에서 부서를 고정해도 전역 호출로 다른 부서가 들어올 수 있다 */
        if (dept && !canAct(dept)) { V().toast(denyNote('다른 부서 측정 계획 등록')); return; }
        var siteId = document.getElementById('we-n-site').value || '';
        var siteRec = global.DYSITE && siteId ? DYSITE.siteOf(siteId) : null;
        var subject = (document.getElementById('we-n-subject').value || '').trim();
        var planned = document.getElementById('we-n-planned').value;
        var visitTime = (document.getElementById('we-n-time') || {}).value || '';
        if (!dept) { V().toast('대상 부서를 선택하세요.'); return; }
        if (!siteRec) { V().toast('사업장을 선택하세요.'); return; }
        if (!subject) { V().toast('측정 대상을 입력하세요.'); return; }
        if (!planned) { V().toast('측정 예정일을 선택하세요.'); return; }
        /* 지난 날짜로 계획을 세우면 등록 순간 기한 초과가 되고 방문 안내가 이미 지난 날을 알린다 —
           이미 한 측정은 계획 없이 [＋ 결과 등록 및 안내]로 바로 남긴다 */
        if (planned < S().TODAY) { V().toast('측정 예정일은 오늘 이후로 고르세요 — 이미 한 측정은 [결과 등록 및 안내]로 남깁니다.'); return; }
        if (!visitTime) { V().toast('측정기관 방문 시간을 입력하세요.'); return; }
        if (!CT) { V().toast('현장 담당자를 조직도에서 고르세요.'); return; }
        /* 다른 부서 사람이면 알림을 받고도 그 건을 열 수 없다 — 화면이 좁혀도 저장에서 다시 본다 */
        if (!S().weContactOk(dept, CT.uid)) { V().toast('현장 담당자는 ' + dept + ' 구성원 중에서 고르세요.'); return; }
        /* 중복 계획 — year 는 숫자로 저장되므로 문자열과 직접 비교하면 영영 안 걸린다.
           (실측: r.year === '2026' 은 0건, String(r.year) === '2026' 은 1건 — 건강검진도 같은 원인이었다) */
        var dup = S().workEnv().filter(function (r) {
            var sameSite = r.siteId ? r.siteId === siteId : (r.dept === dept && r.site === siteRec.name);
            return sameSite && String(r.year) === String(planned).slice(0, 4) && r.half === (Number(String(planned).slice(5, 7)) <= 6 ? 'H1' : 'H2') &&
                String(r.subject || '').trim().replace(/\s+/g, ' ').toLowerCase() === subject.replace(/\s+/g, ' ').toLowerCase();
        })[0];
        if (dup) { V().toast('같은 반기·사업장·유해인자의 측정계획이 이미 있습니다.'); return; }
        var rec = S().addWorkEnv({
            dept: dept,
            siteId: siteId,
            site: siteRec.name,
            siteTargetState: siteRec.targetState || '검토 중',
            subject: subject,
            vendor: (document.getElementById('we-n-vendor').value || '').trim(),
            planned: planned,
            visitTime: visitTime,
            contactUid: CT.uid,
            contactName: CT.name + (CT.role ? ' ' + CT.role : ''),
            carcinogen: !!document.getElementById('we-n-carc').checked
        });
        if (!rec) { V().toast('저장하지 못했습니다 — 현장 담당자를 확인하세요.'); return; }
        var sent = S().weAnnounce(rec, 'plan');
        CT = null;
        V().closeModal(); render();
        V().toast(sent.length ? '측정 계획을 등록하고 ' + sent.join('·') + '에게 방문 일시를 알렸습니다.' : '측정 계획을 등록했습니다.');
    }

    function init(mountId) {
        state.mount = document.getElementById(mountId);
        if (!state.mount) return;
        var q = new URLSearchParams(location.search);
        if (q.get('dept')) state.dept = q.get('dept');
        if (q.get('year')) state.year = q.get('year');
        if (q.get('half') === 'H1' || q.get('half') === 'H2') state.half = q.get('half');
        render();
        if (global.HZP) {
            global.HZP.onChange(render);
            /* 알림·내 할일에서 온 주소(?hz=공정 id 또는 1) — 작업공정별 유해인자 창을 바로 연다 */
            if (q.get('hz')) global.HZP.open(q.get('hz') === '1' ? '' : q.get('hz'));
        }
    }

    global.WENV = { init: init, setYear: setYear, setHalf: setHalf, setDept: setDept, setTile: setTile,
        detail: detail, openResult: openResult, saveResult: saveResult, rgRedraw: rgRedraw, rgToggle: rgToggle, rgPick: rgPick,
        openNew: openNew, saveNew: saveNew,
        pickDept: pickDept, onSiteChange: onSiteChange, openContact: openContact, pickContact: pickContact };
})(window);
