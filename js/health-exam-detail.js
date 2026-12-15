/* =====================================================================
   health-exam-detail.js · 건강검진 상세·조치 (HEX01-D)
   · 검진 일정·대상자 현황(집계)·실시 증빙·미검진 사유·사후관리·이력
   · 개인별 검진 결과는 담지 않는다 — 민감정보(개보법 §23·산안법 §132)이고
     사업주가 받는 법정 문서도 집계형 결과표다. 이 화면의 인원 값은 대상자 수·수검자 수뿐이다.
   · 증빙 등록 / 미검진 사유 / 기한 재설정 / 알림 발송 / 완료·사후관리 처리
   ===================================================================== */
(function (global) {
    'use strict';

    var V = function () { return global.DYV2; };
    var S = function () { return global.DYSH; };
    function esc(s) { return V().esc(String(s == null ? '' : s)); }
    function toast(m) { V().toast(m); }

    var state = { id: null, mount: null };

    function stChip(r) { var st = S().effHealth(r); return '<span class="sh-st ' + st.tone + '">' + esc(st.label) + '</span>'; }
    function typeTag(t) { return '<span class="sh-tag' + (t === '특수건강진단' || t === '일반+특수' ? ' spec' : '') + '">' + esc(t) + '</span>'; }
    function methodLabel(r) { return r.method === 'clinic' ? '내원 검진' : r.method === 'visit' ? '출장 검진' : ''; }
    /* ===== 권한 (CLAUDE.md §12) — 목록과 같은 단일 출처 =====
     * 목록에서 지운 행은 **주소로도 못 연다**. 렌더에서만 지우면 URL·콘솔로 뚫린다.
     * 종전에는 이 상세에 게이트가 하나도 없어, 조회 전용 계층(과장·소장)이
     * 남의 부서 검진 건을 주소로 열고 완료 처리까지 할 수 있었다(실측 재현).
     * 건강검진은 대상·수검 인원이 실린 도메인이라 조회 범위가 특히 중요하다.
     * 부서를 **이름**으로 저장하는 도메인이라 DYV2.deptIdOf() 로 id 를 얻는다(§3). */
    function R() { return global.DYROLE; }
    function did(r) { return V().deptIdOf(r && r.dept ? r.dept : ''); }
    function inScope(r) { return !R() || R().inScope(did(r)); }
    function canAct(r) { return !R() || R().canAct(did(r)); }
    function roNote(r) { return R() ? R().readOnlyNote('검진 계획 등록·증빙 첨부', did(r)) : ''; }
    /* 조회 범위 밖 — 내용을 한 글자도 내지 않는다(어느 부서 건인지도 밝히지 않는다) */
    function outOfScope() {
        return '<div class="v2-empty">조회 범위 밖입니다 — 소속 부서 건만 볼 수 있습니다.' +
            '<div style="margin-top:10px;"><a class="btn btn-outline" href="health-exam.html">‹ 건강검진 목록</a></div></div>';
    }
    /* 조작 차단 — 버튼을 숨기는 것만으로는 전역 호출로 뚫린다 */
    function canOwner() { return !R() || R().canAct(R().OWNER_DEPT); }
    function deny(r, what) {
        if (canAct(r)) return false;
        toast(what + V().josa(what, '은', '는') + ' 해당 부서 담당자가 수행합니다.');
        return true;
    }


    function render() {
        var r = S().healthOf(state.id);
        if (!r) { state.mount.innerHTML = '<div class="sh-empty">해당 건강검진 건을 찾을 수 없습니다.</div>'; return; }
        if (!inScope(r)) { state.mount.innerHTML = outOfScope(); return; }
        var may = canAct(r);
        var unex = S().hcUnexamined(r);
        var done = !!r.done;
        /* 실시일이 없으면 수검률은 «-»(운영 E04 ②) — 목록과 같은 DYSH.hcRate */
        var rate = S().hcRate(r);
        var barTone = rate == null ? '' : rate >= 100 ? '' : (rate >= 80 ? 'warn' : 'danger');

        /* ===== 진행 순서 · «지금 할 일» — 작업환경측정 상세와 같은 구조 =====
         * ① 결과 등록 및 안내 → (필요할 때만) 추가검진 · 사후관리 · 노동관서 제출.
         * 결과 안내 공문은 2026-12-15 걷었다 — 결과 등록 순간 검진 담당자·부서 담당자에게 알림이 간다(DYSH.hcAnnounce).
         * 강조는 그 단계를 하는 사람에게만 — 권한이 있는 버튼은 그대로 남는다. */
        var p = R() && R().current ? R().current() : null;
        var staff = !p || p.tier === 'staff';
        var meOwner = staff && (!R() || R().canAct(R().OWNER_DEPT));
        var meDept = staff && !!p && !!p.deptId && p.deptId === did(r);
        var own = S().regByOf(r) === 'owner';
        var doer = own ? '재난안전과' : r.dept;
        var mineDoer = own ? meOwner : meDept;
        var fuNeed = !!r.followupNeeded;
        var labRep = S().hcLaborReport(r), labDue = labRep ? S().hcLaborDue(r) : '';
        var hadExtra = (r.history || []).some(function (h) { return /추가검진/.test(h.event); });
        var steps = [
            { key: 'complete', lab: '결과 등록 및 안내', who: doer, mine: mineDoer, done: done,
              note: done ? '실시 ' + r.done + (r.received ? ' · 결과표 받은 날 ' + r.received : '') + ' · 수검 ' + r.examinedCount + ' / ' + r.targetCount + '명' + (fuNeed ? ' · 사후관리 대상 있음' : '')
                  : '실시일 · ' + (r.targets ? '받은 사람' : '수검자 수') + ' · 사후관리 대상 유무를 한 창에서 — 등록하면 ' +
                    (r.contactName ? String(r.contactName).split(' ')[0] + '·' : '') + r.dept + ' 담당자에게 안내' },
            { key: 'extra', lab: '미검진자 추가검진 반영', who: r.dept, mine: meDept, done: done && unex === 0, skip: !done || (unex === 0 && !hadExtra),
              note: unex > 0 ? '미검진 ' + unex + '명' + (r.extraExamDate ? ' · 추가검진 예정 ' + r.extraExamDate : '') : '전원 수검' },
            { key: 'followup', lab: '사후관리 완료', who: r.dept, mine: meDept, done: !!r.followupDone, skip: !done || !fuNeed,
              note: r.followupDone ? (r.followupResult || '완료') : (labRep ? '조치 기한 ' + labDue + ' — 노동관서 보고 대상' : '유소견자 조치') },
            { key: 'labor', lab: '노동관서 제출 기록', who: '재난안전과', mine: meOwner, done: !!r.laborSubmittedAt, skip: !labRep,
              note: r.laborSubmittedAt ? r.laborSubmittedAt + ' 제출 (사후관리 조치결과 보고서)' : '결과표 받은 날부터 30일 — ' + labDue + '까지 (조치 증명 서류 또는 실시 계획)' }
        ];
        var cur = S().flowCur(steps), cs = cur >= 0 ? steps[cur] : null;
        var nowKey = cs && cs.mine && may ? cs.key : '';
        /* 노동관서 제출은 부서 사후관리와 같은 시기에 재난안전과가 한다(작업환경측정과 같다) — 부서 차례여도 강조 */
        if (!nowKey && meOwner && may && labRep && !r.laborSubmittedAt) nowKey = 'labor';

        /* 버튼은 단계 순서대로 — 보조 처리(결과 수정·증빙 추가·기한·사유·알림)는 뒤에 */
        var B = function (key, label, fn) { return '<button type="button" class="btn btn-outline" data-step="' + key + '" onclick="' + fn + '">' + label + '</button>'; };
        var acts = '';
        if (may) {
            if (!done) acts += B('complete', '결과 등록 및 안내', 'HEXD.complete()');
            if (!done) acts += '<button type="button" class="btn btn-outline" onclick="HEXD.openVisit()">검진 담당자·시간</button>';
            if (done && unex > 0) acts += B('extra', '추가검진 반영', 'HEXD.complete()');
            else if (S().hcFollowup(r)) acts += B('followup', '사후관리 완료', 'HEXD.complete()');
            if (labRep && !r.laborSubmittedAt && meOwner) acts += B('labor', '노동관서 제출일 기록', 'HEXD.laborSubmit()');
            /* 결과 수정 — 언제든(결과 안내 공문을 걷어 잠금이 없다, 2026-12-15). 고친 내용은 이력에 남는다 */
            if (done) acts += '<button type="button" class="btn btn-outline" onclick="HEXD.editResult()">결과 수정</button>';
            if (!done || unex > 0) acts += '<button type="button" class="btn btn-outline" onclick="HEXD.resetDue()">기한 재설정</button>';
            if (!done || unex > 0) acts += '<button type="button" class="btn btn-outline" onclick="HEXD.reason()">미검진 사유 입력</button>';
            /* 알림(재촉)은 부서에 남은 일이 있을 때만 — 끝난 건에 재촉할 것이 없다 */
            if (S().hcNotifyOpen(r)) acts += '<button type="button" class="btn btn-outline" onclick="HEXD.notify()">알림 발송</button>';
        }
        var actions = S().flowHtml('진행 순서', steps, nowKey) +
            (acts ? '<div class="sh-actions" style="margin-bottom:14px;">' + acts + '</div>' : roNote(r));

        /* 연계 설명 안내(인력 평가 반영)는 걷었다(운영 T14, 2026-11-04) */
        var linknote = '';

        /* 개요 + 검진 일정 */
        var overview =
            '<div class="sh-card"><div class="sh-card-h">개요 <span>' + typeTag(r.type) + ' ' + stChip(r) + '</span></div>' +
            '<dl class="sh-kv">' +
                '<dt>대상 부서</dt><dd><b>' + esc(r.dept) + '</b></dd>' +
                '<dt>위탁 검진기관</dt><dd>' + esc(r.agency) + '</dd>' +
                '<dt>기준연도 · 반기</dt><dd>' + esc(r.year) + '년 · ' + S().halfLabel(r.planned) + '</dd>' +
                '<dt>' + (r.plannedEnd ? '검진 기간' : '검진 예정일') + ' · ' + (r.method === 'clinic' ? '방식' : '시간') + '</dt><dd>' + esc(S().hcPeriodText(r)) +
                    (methodLabel(r) ? ' · ' + methodLabel(r) : '') + (r.visitTime ? ' ' + esc(r.visitTime) : '') + '</dd>' +
                (r.planId && S().hcPlanRows(r.planId).length > 1 ? '<dt>같은 계획</dt><dd>' + S().hcPlanRows(r.planId).length + '개 부서 · 계획 번호 ' + esc(r.planId) + '</dd>' : '') +
                '<dt>검진 담당자</dt><dd>' + (r.contactName ? esc(r.contactName) : '<span style="color:var(--text-gray)">미지정</span>') + '</dd>' +
                '<dt>검진 실시일</dt><dd>' + (done ? esc(r.done) : '<span style="color:var(--text-gray)">미실시</span>') + '</dd>' +
                (r.extraExamDate ? '<dt>추가검진 예정일</dt><dd><b>' + esc(r.extraExamDate) + '</b></dd>' : '') +
                '<dt>담당자</dt><dd>' + esc(r.owner) + '</dd>' +
                '<dt>대상 근거</dt><dd>' + esc(r.targetBasis || '현업 종사자 · 유해인자 노출') + '</dd>' +
                '<dt>결과 보존연한</dt><dd><b>' + S().retentionOf(r) + '년</b>' +
                    (r.carcinogen ? ' <span style="color:var(--status-warning-fg)">(고시 대상 물질)</span>' : '') + '</dd>' +
            '</dl></div>';

        /* 대상자 현황 */
        var status =
            '<div class="sh-card"><div class="sh-card-h">대상자 현황 <span class="sub">수검률 ' + (rate == null ? '-' : rate + '%') + '</span></div>' +
            '<dl class="sh-kv">' +
                '<dt>대상자 수</dt><dd><b>' + r.targetCount + '</b> 명</dd>' +
                '<dt>수검자 수</dt><dd><b style="color:var(--status-success-fg)">' + r.examinedCount + '</b> 명</dd>' +
                '<dt>미검진자 수</dt><dd><b style="color:' + (unex > 0 ? 'var(--status-danger-fg)' : 'var(--text-gray)') + '">' + unex + '</b> 명' +
                    (done && unex > 0 && r.targets ? ' <span style="color:var(--text-gray)">(' + esc(S().hcUnexaminedNames(r).join(', ')) + ')</span>' : '') + '</dd>' +
            '</dl>' +
            '<div class="sh-bar ' + barTone + '"><span style="width:' + (rate || 0) + '%"></span></div></div>';

        /* 결과표 — 올리지 않는다(2026-12-15 4차 통화). 개인정보가 많고 결과는 검진기관이 근로자에게 직접 보낸다(시행규칙 §209①·②).
           보존(§241② 5년 · 고시 물질 30년)은 재난안전과가 시스템 밖에서 한다. 이전에 올린 파일은 재난안전과에게만 이력으로 보인다. */
        var oldFiles = S().hcReportFiles(r);
        var evidence =
            '<div class="sh-card"><div class="sh-card-h">결과표 <span class="sub">시스템에 올리지 않음</span></div>' +
            '<div style="font-size:13px;color:var(--text-gray);">결과는 검진기관이 근로자에게 직접 보냅니다. 결과표는 재난안전과가 ' + S().retentionOf(r) + '년 보관합니다' +
                (r.carcinogen ? '(고시 대상 물질)' : '') + '.</div>' +
            (oldFiles.length && canOwner()
                ? '<div style="margin-top:10px;"><span class="file-hint">이전에 올린 파일(이력)</span><div class="sh-photos">' + oldFiles.map(function (f) {
                      return '<div class="sh-photo has">' + S().icon('file', 26) + '<span>' + esc(f.name) + '</span></div>';
                  }).join('') +
                  (oldFiles.some(function (f) { return f.sample; }) ? '<div style="align-self:center;">' + V().sampleChip('파일 이름은 예시 자료입니다.') + '</div>' : '') + '</div></div>'
                : '') +
            '</div>';

        /* 사후관리 — 상세형: 계획/실적 / 단순형: 이행 여부만 */
        var fuFlag = r.followupNeeded ? (r.followupDone ? '<span class="sh-res ok">완료</span>' : '<span class="sh-res warn">대상</span>') : '<span class="sh-res none">해당없음</span>';
        var fuDue = S().legalSubmitDue('hc', r);
        var fuDueHtml = '';
        if (fuDue) {
            var fdl = S().daysLeft(fuDue.date);
            var fuTone = fdl == null ? '' : (fdl < 0 ? 'var(--status-danger-fg)' : (fdl <= 14 ? 'var(--status-warning-fg)' : ''));
            var fuTag = fdl == null ? '' : (fdl < 0 ? ' (' + (-fdl) + '일 초과)' : (fdl <= 14 ? ' (D-' + fdl + ')' : ''));
            fuDueHtml = '<dt>' + esc(fuDue.label) + '</dt><dd><b' + (fuTone ? ' style="color:' + fuTone + '"' : '') + '>' + esc(fuDue.date) + fuTag + '</b></dd>';
        }
        /* 사후관리 — 이행 여부와 법정 제출기한만 관리한다.
           유소견자 개인별 계획·실적은 민감정보라 이 시스템이 담지 않는다(§ 개인정보 최소수집). */
        var followup =
            '<div class="sh-card"><div class="sh-card-h">사후관리 <span>' + fuFlag + '</span></div>' +
            (r.followupNeeded
                ? '<dl class="sh-kv">' +
                    '<dt>조치 실적</dt><dd>' + (r.followupResult ? '<div class="sh-reasonbox">' + esc(r.followupResult) + '</div>' : '<span style="color:var(--text-gray)">미입력 — [사후관리 완료]에서 기록</span>') + '</dd>' +
                    fuDueHtml +
                  '</dl>' +
                  (labRep ? '<dl class="sh-kv"><dt>노동관서 제출</dt><dd>' + (r.laborSubmittedAt ? esc(r.laborSubmittedAt) + ' 제출' : '<span style="color:var(--text-gray)">미제출</span>') + '</dd></dl>' +
                      '<div style="margin-top:10px;font-size:12px;color:var(--text-gray);">근로 금지·제한, 작업전환 등 소견이 있어 결과표를 받은 날부터 30일 안에 사후관리 조치결과 보고서를 관할 지방고용노동관서에 냅니다.</div>'
                    : '<div style="margin-top:10px;font-size:12px;color:var(--text-gray);">노동관서 보고 대상 소견이 없어 법정 제출기한이 없습니다.</div>') +
                  '<div style="margin-top:10px;font-size:12px;color:var(--text-gray);">개인별 유소견 내역은 검진기관·보건담당이 관리하며 이 시스템에 등록하지 않습니다. 여기에는 <b>부서 단위 조치 실적</b>만 기록합니다.</div>'
                : '<div style="font-size:13px;color:var(--text-gray);">유소견·업무제한 등 사후관리 대상이 없습니다.</div>') +
            '</div>';

        /* 미검진 사유 */
        var reasonCard = '';
        if (!done || unex > 0) {
            reasonCard =
                '<div class="sh-card"><div class="sh-card-h">미검진 사유 · 추가검진</div>' +
                '<dl class="sh-kv">' +
                    '<dt>미검진 사유</dt><dd>' + (r.reason ? '<div class="sh-reasonbox">' + esc(r.reason) + '</div>' : '<span style="color:var(--text-gray)">미입력</span>') + '</dd>' +
                    '<dt>추가검진 예정일</dt><dd>' + (r.extraExamDate ? '<b>' + esc(r.extraExamDate) + '</b>' : '<span style="color:var(--text-gray)">미정</span>') + '</dd>' +
                '</dl></div>';
        }

        /* 이력 */
        var histCard =
            '<div class="sh-card"><div class="sh-card-h">처리 · 변경 이력</div>' +
            '<ul class="sh-hist">' + (r.history || []).map(function (h) {
                return '<li><span class="sh-hist-at">' + esc(h.at) + '</span>' +
                    '<div class="sh-hist-ev">' + esc(h.event) + '</div>' +
                    '<span class="sh-hist-actor">' + esc(h.actor) + '</span></li>';
            }).join('') + '</ul></div>';

        /* 대상자 명단 — 작업공정 연계로 만든 계획(2026-12-15 3차 통화)만. 옛 기록은 숫자뿐이라 카드를 내지 않는다 */
        var tgCard = '';
        if (r.targets && global.HCT) {
            tgCard = '<div class="sh-card"><div class="sh-card-h">대상자 명단' +
                (may && !done ? ' <button type="button" class="btn btn-sm btn-outline" onclick="HEXD.openTargets()">대상자 고치기</button>' : '') + '</div>' +
                global.HCT.view(r.targets, S().hcPlanTypes(r), done) +
                (done ? '<p class="file-hint" style="margin-top:var(--sp-2);">결과를 등록해 명단을 잠갔습니다.</p>' : '') + '</div>';
        }
        state.mount.innerHTML = actions + linknote +
            '<div class="sh-detail">' + overview + status + tgCard + evidence + followup + reasonCard + histCard + '</div>';
        S().markNow(state.mount, nowKey);
    }

    /* ── 미검진 사유 ── */
    function reason() {
        if (deny(S().healthOf(state.id), '미검진 사유 입력')) return;
        var r = S().healthOf(state.id);
        V().openModal('미검진 사유 입력',
            '<div style="margin-bottom:12px;"><label class="form-label">미검진 사유 <span style="color:var(--status-danger-fg)">*</span></label>' +
                '<textarea class="form-textarea" id="hd-reason" rows="3" placeholder="예: 교대근무자 일정 미조정 / 검진기관 예약 지연">' + esc(r.reason || '') + '</textarea></div>' +
            '<div><label class="form-label">추가검진 예정일</label>' +
                '<input type="date" class="form-input" id="hd-extra" value="' + esc(r.extraExamDate || S().addDays(S().TODAY, 30)) + '"></div>',
            '<button type="button" class="btn btn-secondary" onclick="DYV2.closeModal()">취소</button>' +
            '<button type="button" class="btn btn-primary" onclick="HEXD.saveReason()">저장</button>');
    }
    function saveReason() {
        if (deny(S().healthOf(state.id), '미검진 사유 입력')) return;
        var v = (document.getElementById('hd-reason').value || '').trim();
        if (!v) { toast('사유를 입력하세요.'); return; }
        S().setReason('hc', state.id, v, document.getElementById('hd-extra').value);
        V().closeModal(); render(); toast('미검진 사유가 저장되었습니다.');
    }

    /* ── 기한 재설정 ── */
    function resetDue() {
        if (deny(S().healthOf(state.id), '기한 재설정')) return;
        var r = S().healthOf(state.id);
        /* 검진 전 — 검진 기간(시작~종료)을 고친다(2026-12-15 3차 통화) */
        if (!r.done) {
            var st0 = r.planned && r.planned >= S().TODAY ? r.planned : S().addDays(S().TODAY, 14);
            var en0 = r.plannedEnd && r.plannedEnd >= st0 ? r.plannedEnd : st0;
            V().openModal('검진 기간 바꾸기',
                '<div style="display:flex;gap:var(--sp-3);flex-wrap:wrap;margin-bottom:10px;">' +
                    '<div style="flex:1 1 150px;"><label class="form-label" for="hd-due">검진 시작일</label>' +
                        '<input type="date" class="form-input" id="hd-due" min="' + S().TODAY + '" value="' + esc(st0) + '" onchange="var e=document.getElementById(\'hd-due-end\');e.min=this.value;if(e.value<this.value)e.value=this.value;"></div>' +
                    '<div style="flex:1 1 150px;"><label class="form-label" for="hd-due-end">검진 종료일</label>' +
                        '<input type="date" class="form-input" id="hd-due-end" min="' + esc(st0) + '" value="' + esc(en0) + '"></div></div>' +
                '<p class="file-hint">바꾸면 ' + esc(r.contactName ? String(r.contactName).split(' ')[0] : r.dept + ' 담당자') + '에게 새 일정을 다시 알립니다.</p>',
                '<button type="button" class="btn btn-secondary" onclick="DYV2.closeModal()">취소</button>' +
                '<button type="button" class="btn btn-primary" onclick="HEXD.savePeriod()">저장</button>');
            return;
        }
        var useExtra = !!r.done;
        var field = useExtra ? 'extraExamDate' : 'planned';
        var cur = useExtra ? r.extraExamDate : r.planned;
        V().openModal('기한 재설정',
            '<p style="font-size:13px;margin-bottom:10px;">' + (useExtra ? '추가검진 예정일을 재설정합니다.' : '검진 예정일을 재설정합니다.') + '</p>' +
            '<label class="form-label">' + (useExtra ? '추가검진 예정일' : '검진 예정일') + '</label>' +
            '<input type="date" class="form-input" id="hd-due" min="' + S().TODAY + '" value="' + esc(cur && cur >= S().TODAY ? cur : S().addDays(S().TODAY, 30)) + '">' +
            (useExtra ? '' : '<p class="file-hint" style="margin-top:8px;">바꾸면 ' + esc(r.contactName ? String(r.contactName).split(' ')[0] : r.dept + ' 담당자') + '에게 새 일정을 다시 알립니다.</p>'),
            '<button type="button" class="btn btn-secondary" onclick="DYV2.closeModal()">취소</button>' +
            '<button type="button" class="btn btn-primary" onclick="HEXD.saveDue(\'' + field + '\')">저장</button>');
    }
    function saveDue(field) {
        if (deny(S().healthOf(state.id), '기한 재설정')) return;
        var v = document.getElementById('hd-due').value;
        if (!v) { toast('날짜를 선택하세요.'); return; }
        if (v < S().TODAY) { toast('오늘 이후 날짜로 고르세요.'); return; }
        var r0 = S().healthOf(state.id), same = r0 && r0[field] === v;
        S().resetDue('hc', state.id, field, v);
        /* 검진 예정일이 바뀌면 검진 담당자에게 새 일정을 다시 알린다 */
        var sent = field === 'planned' && !same ? S().hcAnnounce(S().healthOf(state.id), 'plan') : [];
        V().closeModal(); render(); toast('기한이 재설정되었습니다.' + (sent.length ? ' ' + sent.join('·') + '에게 새 일정을 알렸습니다.' : ''));
    }

    function savePeriod() {
        var r = S().healthOf(state.id);
        if (deny(r, '기한 재설정')) return;
        var st = (document.getElementById('hd-due') || {}).value || '', en = (document.getElementById('hd-due-end') || {}).value || st;
        if (!st) { toast('검진 시작일을 고르세요.'); return; }
        if (st < S().TODAY) { toast('오늘 이후 날짜로 고르세요.'); return; }
        if (en < st) { toast('검진 종료일은 시작일과 같거나 뒤여야 합니다.'); return; }
        var same = r.planned === st && (r.plannedEnd || r.planned) === en;
        if (!S().setHcPeriod(state.id, st, en)) { toast('저장하지 못했습니다.'); return; }
        var sent = same ? [] : S().hcAnnounce(S().healthOf(state.id), 'plan');
        V().closeModal(); render();
        toast(same ? '바뀐 내용이 없습니다.' : '검진 기간을 바꿨습니다.' + (sent.length ? ' ' + sent.join('·') + '에게 새 일정을 알렸습니다.' : ''));
    }

    /* ── 대상자 명단 고치기 — 결과 등록 전만(HCT 편집기 · 저장은 DYSH.setHcTargets) ── */
    var ET = null;
    function openTargets() {
        var r = S().healthOf(state.id);
        if (deny(r, '대상자 명단 수정')) return;
        if (!r.targets || r.done) { toast('결과를 등록한 건은 명단을 고치지 않습니다.'); return; }
        ET = { dept: r.dept, types: S().hcPlanTypes(r), targets: JSON.parse(JSON.stringify(r.targets)) };
        global.HCT.use({ get: function () { return ET; }, redraw: function () { drawTargets(); } });
        V().openModal('대상자 명단 — ' + r.dept,
            '<div id="hd-t-box"></div>',
            '<button type="button" class="btn btn-secondary" onclick="DYV2.closeModal()">취소</button>' +
            '<button type="button" class="btn btn-primary" onclick="HEXD.saveTargets()">저장</button>', { variant: 'wide' });
        drawTargets();
    }
    function drawTargets() { var b = document.getElementById('hd-t-box'); if (b && ET) b.innerHTML = global.HCT.card('d'); }
    function saveTargets() {
        var r = S().healthOf(state.id);
        if (deny(r, '대상자 명단 수정') || !ET) return;
        global.HCT.capture('d');
        var iss = S().hcTargetsIssue(ET.targets, ET.types, '');
        if (iss) { toast(iss); return; }
        var before = JSON.stringify(r.targets);
        if (!S().setHcTargets(state.id, ET.targets)) { toast('저장하지 못했습니다.'); return; }
        var changed = JSON.stringify(S().healthOf(state.id).targets) !== before;
        ET = null; V().closeModal(); render();
        toast(changed ? '대상자 명단을 고쳤습니다 — 대상 ' + S().healthOf(state.id).targetCount + '명.' : '바뀐 내용이 없습니다.');
    }

    /* ── 검진 담당자·검진 시간 — 검진 전 건(계획 등록 때 이 칸이 없던 옛 건도 이 길로) ── */
    var VT = null;
    function openVisit() {
        var r = S().healthOf(state.id);
        if (deny(r, '검진 담당자 지정')) return;
        if (r.done) { toast('검진이 끝난 건입니다.'); return; }
        VT = r.contactUid ? { uid: r.contactUid, label: r.contactName } : null;
        V().openModal('검진 담당자·시간',
            '<p class="file-hint" style="margin-bottom:10px;">' + (r.plannedEnd ? '검진 기간 ' : '검진 예정일 ') + esc(S().hcPeriodText(r)) + (methodLabel(r) ? ' · ' + methodLabel(r) : '') +
                ' — 날짜는 [기한 재설정]에서 바꿉니다. 저장하면 검진 담당자에게 검진 일정이 알림으로 갑니다.</p>' +
            (r.method === 'clinic' ? '' :
            '<div style="margin-bottom:12px;"><label class="form-label" for="hd-v-time">검진 시간 <span style="color:var(--status-danger-fg)">*</span></label>' +
                '<input type="time" class="form-input" id="hd-v-time" value="' + esc(r.visitTime || '09:00') + '"></div>') +
            '<div style="margin-bottom:12px;"><label class="form-label" for="hd-v-who">검진 담당자 <span style="color:var(--status-danger-fg)">*</span></label>' +
                '<div class="orgpick-field" id="hd-v-whofield"><div style="display:flex;gap:8px;">' +
                    '<input type="text" class="form-input" id="hd-v-who" style="flex:1;" readonly placeholder="그 부서에서 검진 일정·대상자를 챙길 사람" value="' + esc(VT ? VT.label : '') + '">' +
                    '<button type="button" class="btn btn-outline" onclick="ORGPICK.toggle(\'hd-v-whofield\',\'memberUid\',\'HEXD.pickVisit\',{rootId:\'' + did(r) + '\'})">조직도</button>' +
                '</div></div></div>',
            '<button type="button" class="btn btn-secondary" onclick="DYV2.closeModal()">취소</button>' +
            '<button type="button" class="btn btn-primary" onclick="HEXD.saveVisit()">저장</button>');
    }
    function pickVisit(uid, name, role) {
        VT = uid ? { uid: uid, label: (name || '') + (role ? ' ' + role : '') } : null;
        var inp = document.getElementById('hd-v-who'); if (inp && VT) inp.value = VT.label;
    }
    function saveVisit() {
        var r = S().healthOf(state.id);
        if (deny(r, '검진 담당자 지정')) return;
        var t = (document.getElementById('hd-v-time') || {}).value || '';
        if (!t && r.method !== 'clinic') { toast('검진 시간을 입력하세요.'); return; }
        if (!VT) { toast('검진 담당자를 조직도에서 고르세요.'); return; }
        if (!S().contactOk(r.dept, VT.uid)) { toast('검진 담당자는 ' + r.dept + ' 구성원 중에서 고르세요.'); return; }
        if (!S().setHcVisit(state.id, { visitTime: t, contactUid: VT.uid, contactName: VT.label })) { toast('저장하지 못했습니다.'); return; }
        var sent = S().hcAnnounce(S().healthOf(state.id), 'plan');
        V().closeModal(); render(); toast(sent.length ? sent.join('·') + '에게 검진 일정을 알렸습니다.' : '검진 담당자·시간을 저장했습니다.');
    }

    /* ── 알림 발송 ── */
    /* 알림 — 받는 사람의 «내 할일 알림»(헤더 알림함 · DYLayout.ntfPush)이다. 문자·메일은 없고,
       새올 포틀릿에는 내 할일 대기 건수가 보인다(2026-11-16). 받는 사람은 조직도에서 한 사람을 고르거나
       고르지 않으면 그 부서 전체다. */
    var NT = null;
    function notify() {
        if (deny(S().healthOf(state.id), '알림 발송')) return;
        var r = S().healthOf(state.id);
        if (!S().hcNotifyOpen(r)) { toast('부서에 남은 일이 없는 건입니다.'); return; }
        /* 받는 사람 처음 값은 검진 담당자다(작업환경측정 현장 담당자와 같다, 2026-12-15) */
        NT = r.contactUid ? { uid: r.contactUid, label: r.contactName } : null;
        var msg0 = !r.done
            ? '[건강검진] ' + r.dept + ' ' + (r.type || '') + ' ' + S().hcPeriodText(r) + (methodLabel(r) ? ' ' + methodLabel(r) : '') + (r.visitTime ? ' ' + r.visitTime : '') + ' — 대상자가 검진을 받도록 안내해 주세요'
            : '[건강검진] ' + r.dept + ' ' + (r.type || '') + ' 진행 요청';
        V().openModal('알림 발송',
            '<div style="margin-bottom:12px;"><label class="form-label" for="hd-nt-to">받는 사람 <span style="font-weight:400;color:var(--text-gray)">(고르지 않으면 ' + esc(r.dept) + ' 전체)</span></label>' +
                '<div class="orgpick-field" id="hd-nt-tofield"><div style="display:flex;gap:8px;">' +
                    '<input type="text" class="form-input" id="hd-nt-to" style="flex:1;" readonly value="' + esc(NT ? NT.label : r.dept + ' 전체') + '">' +
                    '<button type="button" class="btn btn-outline" onclick="ORGPICK.toggle(\'hd-nt-tofield\',\'memberUid\',\'HEXD.pickRecipient\')">조직도</button>' +
                '</div></div></div>' +
            '<div style="margin-bottom:12px;"><label class="form-label" for="hd-nt-msg">알림 내용</label>' +
                '<textarea class="form-textarea" id="hd-nt-msg" rows="2">' + esc(msg0) + '</textarea></div>' +
            '<div class="sh-req" style="font-size:12px;line-height:1.5;">받는 사람의 <b>내 할일</b>에 알림으로 들어갑니다. 새올 포틀릿에는 내 할일에 남은 대기 건수가 보입니다.</div>',
            '<button type="button" class="btn btn-secondary" onclick="DYV2.closeModal()">취소</button>' +
            '<button type="button" class="btn btn-primary" onclick="HEXD.sendNotify()">보내기</button>');
    }
    function pickRecipient(uid, name, role) {
        NT = uid ? { uid: uid, label: (name || '') + (role ? ' ' + role : '') } : null;
        var inp = document.getElementById('hd-nt-to'); if (inp && NT) inp.value = NT.label;
    }
    function sendNotify() {
        var r = S().healthOf(state.id);
        if (deny(r, '알림 발송')) return;
        if (!S().hcNotifyOpen(r)) { toast('부서에 남은 일이 없는 건입니다.'); return; }
        var msg = ((document.getElementById('hd-nt-msg') || {}).value || '').trim();
        if (!msg) { toast('알림 내용을 입력하세요.'); return; }
        var L = global.DYLayout;
        if (L && L.ntfPush) L.ntfPush(Object.assign({ cat: 'workenv', catLabel: '건강검진', title: msg,
            href: 'health-exam-detail.html?id=' + encodeURIComponent(r.id), work: 'my-work.html' },
            NT ? { toUids: [NT.uid] } : { toDept: did(r) }));
        S().notify('hc', state.id, NT ? NT.label : r.dept + ' 전체');
        V().closeModal(); render(); toast('받는 사람 내 할일에 알림을 보냈습니다.');
    }


    /* ── 완료 처리 ── */
    /* 결과표 받은 날 칸 — 노동관서 보고 소견(§210③)을 고르면 보인다(§210④ «받은 날부터 30일»의 시작점) */
    function recvBlock(prefix, r, on) {
        return '<div id="' + prefix + '-recvwrap" style="margin:8px 0 12px;' + (on ? '' : 'display:none;') + '"><label class="form-label" for="' + prefix + '-recv">결과표 받은 날 <span style="color:var(--status-danger-fg)">*</span></label>' +
            '<input type="date" class="form-input" id="' + prefix + '-recv" value="' + esc(r.received || S().TODAY) + '">' +
            '<p class="file-hint">노동관서 보고 기한(받은 날부터 30일)을 셉니다.</p></div>';
    }
    function exField(prefix, r, ex0, lockDone) {
        if (r.targets && global.HCT) {
            return '<div style="margin-bottom:12px;"><span class="form-label">받은 사람 (대상 ' + r.targetCount + '명)</span>' +
                '<p class="file-hint">받은 사람에 체크 — 체크하지 않은 사람은 미검진으로 추가검진 할 일에 이름으로 남습니다.</p>' +
                global.HCT.examHtml(prefix, r.targets, { all: !r.done, lockDone: !!lockDone }) + '</div>';
        }
        return '<div style="margin-bottom:12px;"><label class="form-label" for="' + prefix + '">' + (lockDone ? '누적 수검자 수' : '수검자 수') + ' (대상 ' + r.targetCount + '명)</label>' +
            '<input type="number" class="form-input" id="' + prefix + '" value="' + ex0 + '" min="' + (lockDone ? r.examinedCount : 0) + '" max="' + r.targetCount + '"></div>';
    }
    /* 수검 값 읽기 — 명단이면 체크한 사람 열쇠, 아니면 숫자 */
    function readEx(prefix, r) {
        if (r.targets && global.HCT) { var k = global.HCT.examKeys(prefix, r.targets); return { keys: k, n: k.length }; }
        return { keys: null, n: Number((document.getElementById(prefix) || {}).value) };
    }
    function laborToggle(prefix) { return ' onchange="var w=document.getElementById(\'' + prefix + '-recvwrap\');if(w)w.style.display=this.checked?\'\':\'none\';"'; }
    /* 결과 수정 — 언제든(작업환경측정 [결과 수정]과 같다, 2026-12-15). 수검자·사후관리 대상·노동관서 보고 소견이 바뀌면 다시 안내 */
    function editResult() {
        var r = S().healthOf(state.id);
        if (deny(r, '결과 수정')) return;
        if (!r.done) { toast('아직 결과를 등록하지 않았습니다.'); return; }
        V().openModal('결과 수정',
            '<p class="file-hint" style="margin-bottom:10px;">고친 내용은 이력에 남습니다. 수검자·사후관리 대상·노동관서 보고 소견이 바뀌면 ' +
                esc((r.contactName ? String(r.contactName).split(' ')[0] + '와 ' : '') + r.dept + ' 담당자') + '에게 다시 안내합니다.</p>' +
            '<div style="margin-bottom:12px;"><label class="form-label" for="hd-e-date">검진 실시일</label><input type="date" class="form-input" id="hd-e-date" value="' + esc(r.done) + '"></div>' +
            exField('hd-e-ex', r, r.examinedCount, false) +
            '<label><input type="checkbox" id="hd-e-fu"' + (r.followupNeeded ? ' checked' : '') + '> 사후관리 대상 있음</label>' + laborCk('hd-e-lb', r, laborToggle('hd-e')) +
            (S().hcLegalType(r) ? recvBlock('hd-e', r, !!r.laborReport) : ''),
            '<button type="button" class="btn btn-secondary" onclick="DYV2.closeModal()">취소</button>' +
            '<button type="button" class="btn btn-primary" onclick="HEXD.saveEdit()">저장</button>');
    }
    function saveEdit() {
        var r = S().healthOf(state.id);
        if (deny(r, '결과 수정')) return;
        var d = document.getElementById('hd-e-date').value, ex = readEx('hd-e-ex', r);
        if (!d || d > S().TODAY) { toast('검진 실시일을 확인하세요.'); return; }
        if (!ex.keys && (!Number.isInteger(ex.n) || ex.n < 0 || ex.n > r.targetCount)) { toast('수검자 수는 0명 이상 대상자 수 이하로 입력하세요.'); return; }
        var lbE = document.getElementById('hd-e-lb'), lb = !!(lbE && lbE.checked);
        var rv = lb ? ((document.getElementById('hd-e-recv') || {}).value || '') : '';
        if (lb && (!rv || rv < d || rv > S().TODAY)) { toast('결과표 받은 날을 확인하세요 — 실시일과 오늘 사이입니다.'); return; }
        var sig = function (x) { return [x.examinedCount, !!x.followupNeeded, !!x.laborReport, JSON.stringify((x.targets || []).map(function (t) { return !!t.examined; }))].join('|'); };
        var sig0 = sig(r);
        var r1 = S().editHealthResult(state.id, { doneDate: d, examinedCount: ex.keys ? undefined : ex.n, examinedKeys: ex.keys, received: rv,
                followupNeeded: document.getElementById('hd-e-fu').checked || lb, laborReport: lb });
        if (!r1) { V().closeModal(); toast('저장하지 못했습니다.'); return; }
        var sent = sig(r1) !== sig0 ? S().hcAnnounce(r1, 'edit') : [];
        V().closeModal(); render(); toast('결과를 고쳤습니다.' + (sent.length ? ' ' + sent.join('·') + '에게 바뀐 결과를 안내했습니다.' : ''));
    }
    function complete() {
        if (deny(S().healthOf(state.id), '결과 등록')) return;
        var r = S().healthOf(state.id);
        if (!r.done) {
            /* 실시일·수검·사후관리 대상을 한 번에 받는다. 결과 통보서는 올리지 않는다(2026-12-15 4차 통화) */
            var d0 = r.plannedEnd && r.plannedEnd < S().TODAY ? r.plannedEnd : S().TODAY;
            V().openModal('결과 등록 및 안내',
                '<p class="file-hint" style="margin-bottom:10px;">등록하면 ' + esc((r.contactName ? String(r.contactName).split(' ')[0] + '와 ' : '') + r.dept + ' 담당자') +
                    '에게 결과가 등록됐다는 알림이 가고, 미검진자 추가검진·사후관리는 그 부서 내 할일에 바로 생깁니다.</p>' +
                '<p class="file-hint" style="margin-bottom:10px;">결과표 원본은 이 시스템에 올리지 않습니다. 결과는 검진기관이 근로자에게 직접 보냅니다. 결과표는 재난안전과가 ' + S().retentionOf(r) + '년 보관합니다.</p>' +
                '<div style="margin-bottom:12px;"><label class="form-label" for="hd-c-date">검진 실시일 <span style="color:var(--status-danger-fg)">*</span></label>' +
                    '<input type="date" class="form-input" id="hd-c-date" value="' + esc(d0) + '"></div>' +
                exField('hd-c-ex', r, r.targetCount, false) +
                /* 사후관리 대상 여부는 결과를 받는 이 시점에 정해진다 — 여기서 받지 않으면 사후관리 축이 신규 건에서 열리지 않는다 */
                '<div><label><input type="checkbox" id="hd-c-fu-need"' + (r.followupNeeded ? ' checked' : '') + '> ' +
                    '사후관리 대상 있음 <span style="color:var(--text-gray);font-size:var(--fs-12);">— 유소견·업무제한 등 조치가 필요한 사람이 있는 경우</span></label>' +
                    laborCk('hd-c-lb', r, laborToggle('hd-c')) + (S().hcLegalType(r) ? recvBlock('hd-c', r, false) : '') +
                    '<div class="sh-req" style="margin-top:8px;font-size:12px;">개인별 소견은 등록하지 않습니다. 대상 유무만 기록하고 조치 실적은 부서 단위로 적습니다.</div></div>',
                '<button type="button" class="btn btn-secondary" onclick="DYV2.closeModal()">취소</button>' +
                '<button type="button" class="btn btn-primary" onclick="HEXD.saveComplete()">등록 및 안내</button>');
        } else if (S().hcUnexamined(r) > 0) {
            V().openModal('추가검진 반영',
                '<p style="font-size:13px;margin-bottom:10px;">추가검진 결과를 반영합니다. ' + (r.targets ? '추가로 받은 사람에 체크하세요(이미 받은 사람은 잠겨 있습니다).' : '누적 수검자 수를 적습니다.') + '</p>' +
                exField('hd-c-ex', r, r.targetCount, true),
                '<button type="button" class="btn btn-secondary" onclick="DYV2.closeModal()">취소</button>' +
                '<button type="button" class="btn btn-primary" onclick="HEXD.saveComplete()">반영</button>');
        } else if (S().hcFollowup(r)) {
            V().openModal('사후관리 완료',
                '<div><label class="form-label">사후관리 실적</label>' +
                    '<textarea class="form-textarea" id="hd-c-fu" rows="3" placeholder="예: 유소견자 2차검사 완료·정상 종결 / 업무전환 조치">' + esc(r.followupResult || '') + '</textarea></div>',
                '<button type="button" class="btn btn-secondary" onclick="DYV2.closeModal()">취소</button>' +
                '<button type="button" class="btn btn-primary" onclick="HEXD.saveFollowup()">사후관리 완료</button>');
        } else {
            toast('이미 완료된 건입니다.');
        }
    }
    function saveComplete() {
        if (deny(S().healthOf(state.id), '결과 등록')) return;
        var r = S().healthOf(state.id);
        var ex = readEx('hd-c-ex', r);
        var dateEl = document.getElementById('hd-c-date');
        var first = !r.done;
        if (!ex.keys && (!Number.isInteger(ex.n) || ex.n < 0 || ex.n > r.targetCount)) { toast('수검자 수는 0명 이상 대상자 수 이하로 입력하세요.'); return; }
        if (dateEl && (!dateEl.value || dateEl.value > S().TODAY)) { toast('검진 실시일을 확인하세요.'); return; }
        var fuEl = document.getElementById('hd-c-fu-need'), lbEl = document.getElementById('hd-c-lb');
        var lb = !!(lbEl && lbEl.checked);
        var rv = lb ? ((document.getElementById('hd-c-recv') || {}).value || '') : '';
        if (first && lb && (!rv || rv > S().TODAY || (dateEl && rv < dateEl.value))) { toast('결과표 받은 날을 확인하세요 — 실시일과 오늘 사이입니다.'); return; }
        if (!first && !ex.keys && ex.n < (r.examinedCount || 0)) { toast('누적 수검자 수는 지금(' + r.examinedCount + '명)보다 적을 수 없습니다.'); return; }
        var res = S().completeHealth(state.id, { doneDate: dateEl ? dateEl.value : undefined,
            examinedCount: ex.keys ? undefined : ex.n, examinedKeys: ex.keys, received: rv,
            followupNeeded: fuEl ? (!!fuEl.checked || lb) : undefined, laborReport: lb });
        if (!res) { toast(first ? '저장하지 못했습니다.' : '추가로 받은 사람을 체크하세요.'); return; }
        /* 결과 등록이 곧 안내다 — 공문 없이 검진 담당자·부서 담당자에게(본문에 수치 없음) */
        var sent = first ? S().hcAnnounce(S().healthOf(state.id), 'result') : [];
        V().closeModal(); render();
        toast(first ? '결과를 등록했습니다.' + (sent.length ? ' ' + sent.join('·') + '에게 안내했습니다.' : '') : '추가검진을 반영했습니다.');
    }
    function saveFollowup() {
        if (deny(S().healthOf(state.id), '사후관리 완료')) return;
        var v = (document.getElementById('hd-c-fu').value || '').trim();
        if (!v) { toast('사후관리 실적을 입력하세요.'); return; }
        S().completeHealth(state.id, { followupResult: v });
        V().closeModal(); render(); toast('사후관리 완료 처리되었습니다.');
    }

    /* 법정 보고 소견(시행규칙 §210③) — 특수·수시·임시검진에만 묻는다 */
    function laborCk(id, r, extra) {
        if (!S().hcLegalType(r)) return '';
        return '<div style="margin-top:8px;"><label><input type="checkbox" id="' + id + '"' + (r.laborReport ? ' checked' : '') + (extra || '') + '> ' +
            '근로 금지·제한, 작업전환, 근로시간 단축, 직업병 확진 의뢰 소견 있음 <span style="color:var(--text-gray);font-size:var(--fs-12);">— 노동관서 보고 대상(결과표 받은 날부터 30일)</span></label></div>';
    }
    /* 사후관리 조치결과 보고서 노동관서 제출일 — 재난안전과 담당자(시행규칙 §210④) */
    function laborSubmit() {
        var r = S().healthOf(state.id);
        if (!canOwner()) { toast('노동관서 제출은 재난안전과 담당자가 기록합니다.'); return; }
        if (!r || !S().hcLaborReport(r)) return;
        V().openModal('노동관서 제출일 기록',
            '<p class="file-hint" style="margin-bottom:10px;">사후관리 조치결과 보고서(조치 증명 서류 또는 실시 계획 첨부)를 관할 지방고용노동관서에 낸 날을 적습니다. 기한: ' + esc(S().hcLaborDue(r)) + '</p>' +
            '<label class="form-label" for="hd-l-date">제출일</label><input type="date" class="form-input" id="hd-l-date" value="' + esc(S().TODAY) + '">',
            '<button type="button" class="btn btn-secondary" onclick="DYV2.closeModal()">취소</button>' +
            '<button type="button" class="btn btn-primary" onclick="HEXD.saveLabor()">저장</button>');
    }
    function saveLabor() {
        if (!canOwner()) { toast('노동관서 제출은 재난안전과 담당자가 기록합니다.'); return; }
        var r = S().healthOf(state.id), v = (document.getElementById('hd-l-date') || {}).value;
        if (!v || v > S().TODAY) { toast('제출일을 확인하세요.'); return; }
        if (r && v < S().hcReceived(r)) { toast('제출일은 결과표를 받은 날 이후입니다.'); return; }
        if (!S().setHcLaborSubmit(state.id, v)) { toast('노동관서 보고 대상 건만 기록합니다.'); return; }
        V().closeModal(); render(); toast('노동관서 제출일을 기록했습니다.');
    }

    function init(mountId) {
        state.mount = document.getElementById(mountId);
        if (!state.mount) return;
        state.id = new URLSearchParams(location.search).get('id');
        render();
    }

    global.HEXD = { init: init,
        reason: reason, saveReason: saveReason, resetDue: resetDue, saveDue: saveDue,
        notify: notify, pickRecipient: pickRecipient, sendNotify: sendNotify, complete: complete, saveComplete: saveComplete,
        saveFollowup: saveFollowup, editResult: editResult, saveEdit: saveEdit, laborSubmit: laborSubmit, saveLabor: saveLabor,
        openVisit: openVisit, pickVisit: pickVisit, saveVisit: saveVisit, savePeriod: savePeriod,
        openTargets: openTargets, saveTargets: saveTargets };
})(window);
