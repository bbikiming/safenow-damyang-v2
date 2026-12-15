/* =====================================================================
   my-work.js · 내 할일 (전역, v1.1 §6.2 · UX 개편 2026-07-21)
   ---------------------------------------------------------------------
   부서 담당자 관점의 전 업무 통합 내 할일. 위험성평가 전용이었던 rsk-my를
   승격해 결재·위험·개선·점검·의견·이행·도급·평가·교육 도메인을 한 화면에.
   레퍼런스: v1 myw01-v.

   [화면 구조]
   · 상단: "내 할일" · 최종 동기화 시각 · [동기화]
   · KPI 칩 5개(클릭=필터): 지연 / 오늘 마감 / 이번주 / 결재 대기 / 전체
   · 뷰 탭 3개:
       - 마감 할일   : 기한 중심 그룹(지연/이번주/예정/기타) — 미완료만
       - 발행된 업무 : 업무 목록(DY_DOCS_V2)에서 이 부서로 발행된 담당 문서
       - 완료한 업무 : 완료된 마감 할일 + 완료된 발행 업무. 첨부형은 여기서
                       [첨부 재등록]으로 추후 수정 가능 (2026-07-21 UX 개편)
   · 처리 유형(atype)별 액션 — "지금 할 수 있는 건 여기서 끝낸다":
       attach   → 팝업(단일 모달 DYV2.openModal)에서 파일 첨부 후 완료
       menu     → 해당 메뉴로 딥링크 (처리 위치 라벨 함께 표기)
       download → 설문조사표 등 즉시 내려받기
       inline   → 재촉 응답·완료 처리 등 기존 인라인 폼/모달
   · 카드 자체 클릭 = 대표 액션 실행 (menu형 이동 / attach형 첨부 팝업) —
     알림에서 넘어와 "누르면 바로 진행"되는 흐름 (버튼·링크 클릭은 제외)
   · 발행된 업무의 처리유형 매핑: 첨부파일=attach / 전자문서·프로그램=menu
   · 위험성평가·안전보건교육 실데이터 편입 + 타 카테고리 목업 시드
   · 상단 부서 셀렉트로 관점 전환 — DYV2.ORG 파생
   ===================================================================== */
(function (global) {
    'use strict';

    var V = function () { return global.DYV2; };
    var D = function () { return global.DYRSK; };
    function esc(s) { return V().esc(String(s == null ? '' : s)); }
    function toast(m) { V().toast(m); }

    /* SVG 아이콘 (Lucide 계열 stroke 2 — 이모지 구조 아이콘 금지) */
    var ICO = {
        sync: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg>',
        bell: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>',
        clip: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>',
        arrow: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>',
        download: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
        check: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
        pin: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1z"/></svg>',
        eye: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>',
        fileText: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>'
    };
    function groupDot(tone) {
        return '<span class="mw-group-dot" style="background:var(--status-' + tone + '-fg);"></span>';
    }

    /* 오늘 기준 — DYV2.today() 단일 출처 (시연일 변경은 common.js DEMO_TODAY 한 줄) */
    function todayIso() { return DYV2.today(); }
    function daysBetween(dueIso) { return DYV2.daysTo(dueIso); }
    function bucket(dueIso, status) {
        if (status === 'DONE') return 'done';
        var d = daysBetween(dueIso);
        if (d == null) return 'other';
        if (d < 0) return 'overdue';
        if (d <= 7) return 'week';
        return 'plan';
    }
    /* 기한이 없는 건은 빈 배지로 두지 않는다 — 수시평가는 조치기한이 선택 항목이라
     * 기한 없는 개선조치가 실제로 만들어진다. 빈칸으로 두면 담당자는 언제까지인지 모르고,
     * 기한 초과 집계에서도 조용히 빠져 관리 대상에서 사라진다. 없다는 사실을 드러낸다. */
    function dDayText(dueIso, status) {
        if (status === 'DONE') return '완료';
        var d = daysBetween(dueIso);
        if (d == null) return '기한 미지정';
        if (d < 0) return 'D+' + Math.abs(d);
        if (d === 0) return 'D-day';
        return 'D-' + d;
    }

    /* 카테고리 메타 */
    var CATS = {
        approval:   { label: '결재',       color: 'var(--cat-approval-fg)',   bg: 'var(--cat-approval-bg)' },
        risk:       { label: '위험',       color: 'var(--cat-risk-fg)',       bg: 'var(--cat-risk-bg)' },
        improve:    { label: '개선',       color: 'var(--cat-improve-fg)',    bg: 'var(--cat-improve-bg)' },
        inspection: { label: '점검',       color: 'var(--cat-inspection-fg)', bg: 'var(--cat-inspection-bg)' },
        opinion:    { label: '의견',       color: 'var(--cat-opinion-fg)',    bg: 'var(--cat-opinion-bg)' },
        comply:     { label: '이행',       color: 'var(--cat-comply-fg)',     bg: 'var(--cat-comply-bg)' },
        contract:   { label: '도급',       color: 'var(--cat-contract-fg)',   bg: 'var(--cat-contract-bg)' },
        eval:       { label: '평가',       color: 'var(--cat-eval-fg)',       bg: 'var(--cat-eval-bg)' },
        edu:        { label: '교육',       color: 'var(--cat-edu-fg)',        bg: 'var(--cat-edu-bg)' }
    };

    /* 발행된 업무(프로그램형) menuKey → 실제 화면 딥링크 (DY_MENUS_V2 키 기준) */
    var MENU_HREF_V2 = {
        safety: 'menu.html?m=policy', risk: 'rsk-list.html', law: 'menu.html?m=comply',
        opinion: 'menu.html?m=opinion&sub=voice', edu: 'edu-status.html',
        contract: 'menu.html?m=contract', order: 'menu.html?m=contract',
        /* 2026-09-03 — 기준문서함(docs-archive)은 메뉴에서 뺐다. 비상대응·재해조사는
           전용 화면이 없으므로 그 이행을 보는 자리인 이행 관리로 보낸다. */
        emergency: 'cmp-status.html', incident: 'cmp-status.html'
    };

    /* 타 도메인 목업 시드 — atype: 처리 유형 / destLabel: 이동 목적지 라벨 */
    function otherSeeds() {
        return [
            /* 결재 — 메뉴 이동형 */
            /* 경영방침 v2.0 은 2026-01-29 결재완료 현행본이고 작성 중인 판이 없다 — «결재 요청» 카드는 예시 데이터와 어긋나
               게시 현황 확인으로 바꿨다(2026-11-13). 미게시(재무과)·미등록(담양읍) 부서가 실제로 남아 있다. */
            { id: 'A-01', cat: 'comply',     title: '경영방침(v2.0) 게시 현황 확인 — 미게시·미등록 부서',
              due: '2026-11-20', dept: 'safety', dept_label: '재난안전과',
              atype: 'menu', href: 'menu.html?m=policy', action: '게시 현황 보기', destLabel: '경영방침' },
            { id: 'A-02', cat: 'approval',   title: '2027 안전보건 예산 편성안 결재',
              due: '2026-11-25', dept: 'plan', dept_label: '기획예산실',
              /* 이 시스템에는 결재함이 없다(공통 권한정의 §7-4) — 결재는 온나라에서 한다.
                 「결재하러 가기」는 없는 동작을 약속하므로 실제로 하는 일로 고친다(검수 E). */
              atype: 'menu', href: 'bgt-main.html', action: '상신 상태 보기', destLabel: '예산 총괄표' },
            /* 점검 */
            /* I-01 «업무문서 안전점검 계열 16건 분류 확인»과 그 뒤를 이은 «문서 원장 미분류 N건 분류 확인»
               카드는 2026-10-12 에 걷었다 — 분류는 업무목록 엑셀이 정하고 이 시스템에서 하지 않는다. */
            { id: 'I-02', cat: 'inspection', title: '하반기 공중이용시설 안전점검 결과 정리 (담양읍 문화의전당)',
              due: '2026-11-18', dept: 'culture', dept_label: '문화체육과',
              atype: 'menu', href: 'fac-list.html', action: '처리하러 가기', destLabel: '시설물 대장' },
            /* 의견 — 파일 첨부형 (회의록 첨부로 완료) */
            { id: 'O-01', cat: 'opinion',    title: '산업안전보건위원회 수시회의(11-06) 회의록 등록',
              sub: '서명된 회의록 스캔본을 첨부하면 완료됩니다',
              due: '2026-11-20', dept: 'safety', dept_label: '재난안전과',
              atype: 'attach', href: 'menu.html?m=opinion&sub=committee', destLabel: '산업안전보건위원회' },
            /* 이행 */
            /* C-01 «의무이행 점검표 반기 마감 — 점검표 작성»은 2026-11-12 에 걷었다 — 이행점검 화면의 점검표 작성(F5)을
               걷었고, 반기 마감은 배포 기록에서 만드는 카드 10(«반기 마감 · 군수 보고»)이 맡는다. */
            /* C-02 «안전보건교육 3분기 실시 결과 정리»는 2026-11-17 에 걷었다 — 분기 실시 결과 보고를 2차 통화(11-16)로
               걷었고, 교육 할 일은 DYEDU.deptTodos 만 낸다(§4). 예시 카드가 없는 일을 «지연»으로 세고 있었다. */
            /* 도급 K-01 «도급사업 안전보건 점검표 제출»·K-02 «용역계약 재해예방 조치 검토»는 2026-11-26 에 걷었다 —
               11-20 팀장 보고(«점검표 작성 이거 평가 확인 이런 것도 다 빼버리고»)로 도급관리 목록이 법정 3항목
               «했음/안 함» 확인만 남겼고 두 카드가 가리키던 점검·검토 단계는 화면에 없다. 도급 할 일은 예시 카드가 아니라
               원장 판정(DYCON.deptTodo·ownerTodo)으로 collectItems 가 낸다(기획-도급관리-할일·알림-레거시정리-20261126 §3). */
            /* 평가 */
            { id: 'E-01', cat: 'eval',       title: '2026년 하반기 인력평가 응답 (안전보건관리책임자)',
              due: '2026-11-30', dept: 'safety', dept_label: '재난안전과',
              atype: 'menu', href: 'evl-eval.html', action: '평가하러 가기', destLabel: '인력 평가' }
        ];
    }

    var state = {
        mount: null, deptId: '',
        view: 'due',                    /* 'due' 마감 할일 | 'pub' 발행된 업무 | 'done' 완료한 업무 */
        doneMore: false,                /* 완료한 발행 업무 전체 펼침 여부 */
        fStatus: '', fCat: '', sort: 'due',
        openInline: {},                 /* {impId: {reason, due}} 재촉 응답 */
        attachCtx: null,                /* {id, kind:'seed'|'pub', redo} 열려있는 첨부 팝업 */
        wkMap: {},                      /* {itemId: {issueId, deptId, slots}} 자동발행 업무 역참조 */
        attachFiles: {},                /* {itemId: [파일명,...]} 선택된 모의 파일 */
        doneSeeds: {},                  /* {seedId: {at, files}} 첨부로 완료한 시드 */
        pubFiles: {},                   /* {docId: [파일명,...]} 발행 업무 첨부 완료본 (재등록용) */
        pubType: '', pubStatus: 'open', /* 발행 업무 필터 (open=미시행+진행) */
        /* 개선조치 완료 모달 입력 보존 — cmplPhotos 는 썸네일을 가진 파일 객체 배열 */
        cmplId: null, cmplDesc: '', cmplPhoto: '', cmplPhotos: [], cmplSign: '', cmplDate: '',
        /* 기준일(DYV2.today)에서 파생 — 박아 두면 날짜가 지나면 «며칠 전 동기화»가 된다(CLAUDE.md §11) */
        syncedAt: ((global.DYV2 && global.DYV2.today) ? global.DYV2.today() : '') + ' 09:00'
    };

    /* 개선조치가 생긴 평가로 가는 주소 — 연도·부서를 함께 싣는다(운영 E08·E13, 2026-11-04).
       연도 없는 주소는 기본 연도로 떨어져 **다른 해 평가**를 연다. 수시평가 건은 정기 화면이 아니라
       수시 화면으로 간다(종전에는 assessment_id 가 비어 정기 화면으로, 정규식이 빗나가면 ?year=undefined). */
    function impHref(m) {
        if (!m) return 'rsk-list.html';
        if (m.occ_id || m.source_type === 'occasional') {
            var o = D().occasionalOf ? D().occasionalOf(m.occ_id) : null;
            var oy = (o && o.year) || ((String(m.occ_id || '').match(/OCC-(\d{4})/) || [])[1]);
            return 'rsk-occ.html' + (oy ? '?year=' + oy : '');
        }
        var a = m.assessment_id && D().assessmentOf ? D().assessmentOf(m.assessment_id) : null;
        var y = (a && a.year) || ((String(m.assessment_id || '').match(/RA-(\d{4})/) || [])[1]);
        return 'rsk-list.html' + (y ? '?year=' + y + (m.dept_id ? '&dept=' + encodeURIComponent(m.dept_id) : '') : '');
    }

    /* ================= 아이템 수집 (마감 할일) ================= */
    function collectItems() {
        var out = [];
        /* 위험성평가 실데이터 — 점검예정 (카테고리 '위험') */
        try {
            (D().assessments() || []).forEach(function (a) {
                var closed = a.status === 'COMPLETED';
                (a.depts || []).forEach(function (dp) {
                    if (dp.deptId !== state.deptId) return;
                    /* 끝난 평가는 할 일이 아니다 — 다만 **제출한 기록**은 완료한 업무 탭에
                       남아야 한다. 끝났다고 지우면 소명할 자료가 사라진다. */
                    if (closed && !dp.reportFile) return;
                    /* 조치 입력 할 일(반영안 ⑦) — 조치 요청을 받은 순간 생기고 «입력 완료»로 끝난다.
                       조치 완료(사진)는 개선조치 건마다 따로 할 일로 뜬다(아래 개선조치 축). */
                    if (dp.request && !closed) {
                        var nIn = D().improvementsFor(a.id, dp.deptId).length;
                        out.push({
                            id: 'RSK-' + a.id + '-' + dp.deptId + '-input',
                            cat: 'risk',
                            title: a.title + ' — 부서별 개선조치 작성',
                            sub: '재난안전과 ' + dp.request.at + ' 조치 요청 · 작성표에 우리 부서 개선조치 작성' +
                                (nIn ? ' · 개선조치 ' + nIn + '건' : ''),
                            due: dp.dueDate || '',
                            status: dp.inputDone ? 'DONE' : 'IN_PROGRESS',
                            dept: dp.deptId, dept_label: D().deptName(dp.deptId),
                            href: 'rsk-list.html?year=' + a.year + '&dept=' + encodeURIComponent(dp.deptId),
                            atype: 'menu', action: '작성하러 가기', destLabel: '정기 위험성평가',
                            doneDate: dp.inputDone ? dp.inputDone.at : '', doneBy: dp.inputDone ? (dp.inputDone.by || '') : '',
                            doneText: dp.inputDone ? '입력 완료 · ' + (dp.inputDone.count ? dp.inputDone.count + '건' : '조치 대상 없음') : '',
                            /* 입력 미완료 재촉(2026-11-13 결정 D-2)을 받았으면 재촉 표시 */
                            remind: !dp.inputDone && (dp.inputReminds || []).length > 0,
                            /* 이번 주에 받은 요청 — 기한이 멀어 «예정» 묶음 아래에 묻히므로 «새 요청»을 단다(2026-11-16 사용성 검증) */
                            fresh: !dp.inputDone && !!dp.request.at && daysBetween(dp.request.at) != null && daysBetween(dp.request.at) >= -7
                        });
                    }
                    /* 설문조사표 제출은 요청을 받은 뒤에 할 일이 된다(반영안 ③) — 요청 전에는 부서가 받은 것이 없다 */
                    if (!(D().surveyRequested && D().surveyRequested(a)) && !dp.reportFile) return;
                    /* 보고서가 등록되면 제출은 마감된다 — 내지 못한 부서에 제출 할 일을 남기면 눌러도 거절되는 할 일이 된다 */
                    if (!dp.reportFile && ((a.review && a.review.stage) || 'NONE') !== 'NONE') return;
                    var f = dp.surveyFile || (a.files && a.files.surveyAll) || '';
                    /* 부서가 정기평가에서 실제로 하는 일은 '점검일에 참여'가 아니라
                     * **설문조사표를 작성해 제출**하는 것이다. 종전에는 양식 다운로드만 있고
                     * 제출 경로가 주관부서 화면에만 있어, 담당자가 자기 화면에서 끝낼 수 없었다. */
                    var done = !!dp.reportFile;
                    out.push({
                        id: 'RSK-' + a.id + '-' + dp.deptId + '-report',
                        cat: 'risk',
                        title: a.title + ' — 유해위험요인 설문조사표 작성·제출',
                        sub: (a.surveyReq ? '재난안전과 ' + a.surveyReq.at + ' 요청 · ' : '') + (dp.inspectDate ? '점검일 ' + dp.inspectDate + ' · ' : '') +
                             '양식 ' + (f || '미배포') +
                             (done ? ' · 제출 ' + esc(dp.reportFile) : '') +
                             /* 기한이 지나도 보고서 등록 전이면 받는다(2026-11-13 답신 2-5) — 표시만 한다 */
                             (D().surveyLate && D().surveyLate(a, dp) ? ' · 기한 지남 — 보고서 등록 전까지 제출할 수 있습니다' : ''),
                        due: a.surveyDue || dp.inspectDate || '',
                        status: done ? 'DONE' : 'IN_PROGRESS',
                        dept: dp.deptId, dept_label: D().deptName(dp.deptId),
                        href: 'rsk-list.html?year=' + a.year,
                        atype: 'rskreport',
                        rsk: { aid: a.id, deptId: dp.deptId, form: f, file: dp.reportFile || '' },
                        doneDate: dp.reportAt || '',
                        doneBy: dp.reportBy || '',
                        doneText: done ? '제출본 ' + dp.reportFile : '',
                        destLabel: '정기 위험성평가',
                        remind: false
                    });
                });
            });
        } catch (e) {}
        /* ── 업무 자동발행 (DYWORK) — 내게 배정된 건만 '마감 할일'에 든다 ──
         * 탭 경계(MUST): 배정된 인스턴스만 마감 할일, 미배정은 'arrived' 그룹.
         * 두 탭이 같은 건을 동시에 그리는 것을 이 규칙이 막는다. */
        try {
            var WK = global.DYWORK;
            if (WK) {
                var me = global.DYROLE && global.DYROLE.current ? global.DYROLE.current() : null;
                /* 이행점검 할 일은 재난안전과가 **배포한 회차·대상 부서**에만 생긴다(2026-11-12) —
                   양식·기한·대상 없이 날짜만 보고 빈 할 일을 먼저 내지 않는다. 기한도 배포에 적힌 날이다. */
                var CMPAX = { 'W-CMP-IND': 'comply-industrial', 'W-CMP-CIV': 'comply-citizen' };
                var DC = global.DEPTCHK;
                WK.deptTasks(state.deptId).forEach(function (t) {
                    if (t.issue.status === WK.IST.CANCELED) return;
                    /* 종결된 회차의 미완료는 할 일이 아니다 — 재난안전과가 취합을 끝냈으므로 더 낼 곳이 없다(이력으로만 남는다) */
                    if (t.issue.status === WK.IST.CLOSED && !t.done) return;
                    var cax = t.tpl && CMPAX[t.tpl.id];
                    var cdist = null;
                    /* 이행점검은 아래 «배포» 블록이 카드를 낸다 — 날짜 자동발행 카드는 내지 않는다(중복 방지) */
                    if (cax) return;
                    /* 교육 자동발행 카드(W-EDU-*)도 내지 않는다 — 교육 할 일은 DYEDU.deptTodos 가 낸다(같은 집합교육·같은 분기에
                       카드가 둘 셋 뜨던 중복, 2026-11-16). 완료 판정은 DYEDU.monthDone · quarterDone(등록부 · 실시 기록이 있는가 — 교육 공문은 2026-11-23 걷음)을 쓴다 */
                    if (t.tpl && /^W-EDU-/.test(t.tpl.id)) return;
                    var mine = me && t.assign.to === me.uid;
                    var unassigned = t.unassigned && !t.done;
                    /* 남이 배정받은 건은 내 할일이 아니다 — 부서 관점(대시보드 itemsFor)은 부서 전체를 센다 */
                    /* 관리·감독 계층(조회 전용)의 내 할일은 부서 전체를 본다 — 대시보드 «부서 할 일»과 같은 모수 */
                    var deptWide = state.deptView || (me && me.tier !== 'staff');
                    if (!mine && !unassigned && !deptWide) return;
                    state.wkMap['WK-' + t.id] = { issueId: t.issueId, deptId: t.deptId,
                        slots: (t.tpl && t.tpl.slots) || [] };
                    /* 끝난 건은 맡았던 사람의 기록이다 — 다만 부서 전체를 보는 관점(과장 · 소장 · 군수)은 부서가 끝낸 것을 다 본다.
                       종전에는 진행 중인 건은 부서 전체를 보이면서 끝난 건만 본인 것으로 걸러 «완료한 업무»가 담당자보다 적었다(2026-11-16) */
                    if (t.done && !mine && !deptWide) return;
                    var tpl = t.tpl || {};
                    var returned = t.confirm && t.confirm.state === 'RETURNED';
                    out.push({
                        id: 'WK-' + t.id,
                        cat: tpl.cat || 'comply',
                        title: t.name + ' — ' + t.periodLabel,
                        sub: cdist ? ('재난안전과 ' + cdist.at + ' 배포 · 점검표를 내려받아 작성한 뒤 결과를 제출합니다' +
                                (function () { var st = DC.stateOf(cax + '|' + t.issue.periodKey, t.deptId);
                                    return st.confirm && st.confirm.state === 'RETURNED' ? ' · 보완 요청: ' + (st.confirm.reason || '') : ''; })()) :
                             t.issue.issuedBy + ' ' + t.issue.issuedAt + ' 발행' +
                             ((tpl.slots || []).length
                                 ? ' · ' + tpl.slots.map(function (x) { return x.key; }).join('+') + ' 필요'
                                 : (tpl.destLabel ? ' · ' + tpl.destLabel + ' 화면에서 처리' : '')) +
                             (returned ? ' · 반려: ' + t.confirm.reason : ''),
                        due: cdist ? cdist.due : t.due,
                        status: t.done ? 'DONE' : 'IN_PROGRESS',
                        dept: t.deptId, dept_label: t.deptName,
                        href: cdist ? 'menu.html?m=comply&axis=' + (cax === 'comply-citizen' ? 'citizen' : 'industrial') + '&period=' + t.issue.periodKey : (tpl.href || ''),
                        destLabel: tpl.destLabel || '',
                        atype: unassigned ? 'wkassign' : (tpl.profile === 'menu' ? 'menu' : 'attach'),
                        action: tpl.profile === 'menu' ? '처리하러 가기' : '',
                        wk: { issueId: t.issueId, deptId: t.deptId, unassigned: unassigned, done: t.done },
                        origin: '발행',
                        wkSlots: (tpl.slots || []).map(function (x) { return x.key; }),
                        remind: (t.reminds || []).length > 0,
                        doneDate: t.submittedAt || '',
                        doneText: (t.files || []).length ? '첨부 ' + t.files.length + '건' : ''
                    });
                });
            }
        } catch (e) {}

        /* 이행점검 — 부서의 할 일: 재난안전과가 배포한 회차의 «결과 제출»(2026-11-12).
         * 배포하는 순간 대상 부서에 생기고, **결과가 무엇이든 제출하면 끝난다**(보완 요청이면 다시 뜬다).
         * 마감 보고(상신)된 회차는 잠겨 더 낼 수 없으므로 띄우지 않는다. */
        try {
            var DCS = global.DEPTCHK;
            if (DCS && DCS.flow && state.deptId) {
                var y2 = +todayIso().slice(0, 4);
                [y2 + '-H2', y2 + '-H1', (y2 - 1) + '-H2'].forEach(function (per) {
                    var cl2 = DCS.flow.closed(per);
                    var locked = cl2 && (cl2.status === '기안함 전송' || cl2.status === '결재중' || cl2.status === '결재완료');
                    [['comply-industrial', '중대산업재해', 'industrial'], ['comply-citizen', '중대시민재해', 'citizen']].forEach(function (ax) {
                        var key = ax[0] + '|' + per, d = DCS.flow.dist(key);
                        if (!d || (d.targets || []).indexOf(state.deptId) === -1) return;
                        /* 받는 사람 = 할 수 있는 사람(요청서 v2 R-15) — 그 부서 사람이면 지정 담당자, 없으면 실무자 전원,
                           실무자도 없으면 부서장에게만 뜬다. 부서 단위 할 일이라 한 사람이 내면 모두에게서 내려간다. */
                        var me2 = global.DYROLE && global.DYROLE.current ? global.DYROLE.current() : null;
                        /* 관리·감독 계층은 부서 전체를 «조회»한다(처리는 canAct 가 막는다) — 대시보드 부서 할 일과 같은 모수 */
                        if (!state.deptView && me2 && me2.tier === 'staff' && me2.deptId === state.deptId && DCS.workUids && DCS.workUids(state.deptId).indexOf(me2.uid) === -1) return;
                        var st = DCS.stateOf(key, state.deptId);
                        var ret = st.confirm && st.confirm.state === 'RETURNED';
                        var done = DCS.submitted(key, state.deptId);
                        if (!done && locked) return;
                        out.push({
                            id: 'CMP-SUB-' + key, cat: 'comply',
                            title: per.slice(0, 4) + ' ' + (per.slice(-1) === '1' ? '상반기' : '하반기') + ' ' + ax[1] + ' 의무이행 자체점검 — 결과 제출',
                            sub: ret ? '반려: ' + (st.confirm.reason || '') + ' — 고쳐서 다시 제출합니다'
                                     : '재난안전과 ' + d.at + ' 배포 · 점검표를 내려받아 작성한 뒤 결과를 제출합니다' +
                                       (DCS.carryOf && DCS.carryOf(key, state.deptId) ? ' · 지난 반기 미이행 조치 결과도 함께 적습니다' : ''),
                            due: d.due, status: done ? 'DONE' : 'IN_PROGRESS',
                            dept: state.deptId, dept_label: D().deptName(state.deptId),
                            href: 'menu.html?m=comply&axis=' + ax[2] + '&period=' + per,
                            atype: 'menu', action: ret ? '다시 제출하러 가기' : '제출하러 가기', destLabel: '이행점검',
                            doneDate: done ? (st.submittedAt || '') : '', doneBy: done ? (st.submittedBy || '') : '',
                            doneText: done ? '결과 제출' + (st.confirm && st.confirm.state === 'OK' ? ' · 재난안전과 확인 완료' : ' · 확인 대기') : '',
                            remind: false
                        });
                    });
                });
            }
        } catch (e) {}

        /* 이행점검 — 재난안전과 담당자의 할 일: 부서가 제출한 결과의 «확인»(2026-11-12).
         * 축·회차 1건당 한 줄로 묶는다. 마감 보고된 회차는 잠겨 있으므로 세지 않는다. */
        try {
            var DCK = global.DEPTCHK;
            var meC = global.DYROLE && global.DYROLE.current ? global.DYROLE.current() : null;
            var ownC = global.DYROLE && global.DYROLE.OWNER_DEPT;
            if (DCK && DCK.flow && meC && meC.tier === 'staff' && meC.deptId === ownC && state.deptId === ownC) {
                var yy = +todayIso().slice(0, 4);
                [yy + '-H2', yy + '-H1', (yy - 1) + '-H2'].forEach(function (per) {
                    /* 마감 보고 차례 — 전 부서 확인 완료 또는 기한 경과(이행점검 화면과 같은 판정, DEPTCHK.closeReady) */
                    var why = DCK.closeReady ? DCK.closeReady(per) : '';
                    if (why) {
                        out.push({
                            id: 'CMP-CLOSE-' + per, cat: 'comply',
                            title: per.slice(0, 4) + ' ' + (per.slice(-1) === '1' ? '상반기' : '하반기') + ' 의무이행 점검 — 반기 마감 · 군수 보고',
                            sub: why + ' · 보고서를 미리 보고 온나라로 보냅니다(보내면 이 회차가 잠깁니다)',
                            due: '', status: 'IN_PROGRESS', dept: ownC, dept_label: '재난안전과',
                            href: 'menu.html?m=comply&period=' + per, atype: 'menu', action: '마감 보고하러 가기', destLabel: '이행점검', remind: false
                        });
                    }
                    var cl = DCK.flow.closed(per);
                    if (cl && (cl.status === '기안함 전송' || cl.status === '결재중' || cl.status === '결재완료')) return;
                    [['comply-industrial', '중대산업재해'], ['comply-citizen', '중대시민재해']].forEach(function (ax) {
                        var key = ax[0] + '|' + per, d = DCK.flow.dist(key);
                        if (!d) return;
                        var sm = DCK.summary(key, { dist: d });
                        if (!sm.wait) return;
                        out.push({
                            id: 'CMP-CFM-' + key, cat: 'comply',
                            title: per.slice(0, 4) + ' ' + (per.slice(-1) === '1' ? '상반기' : '하반기') + ' ' + ax[1] + ' 의무이행 점검 — 확인 대기 ' + sm.wait + '건',
                            sub: '부서가 올린 점검표를 내려받아 보고 승인하거나 반려합니다' + (sm.none ? ' · 미제출 ' + sm.none + '개 부서' : ''),
                            due: '', status: 'IN_PROGRESS',
                            dept: ownC, dept_label: '재난안전과',
                            href: 'menu.html?m=comply&axis=' + (ax[0] === 'comply-citizen' ? 'citizen' : 'industrial') + '&period=' + per,
                            atype: 'menu', action: '확인하러 가기', destLabel: '이행점검',
                            remind: false
                        });
                    });
                });
            }
        } catch (e) {}

        /* 온라인 이행점검 (2026-12-01) — 판정은 DYSV 한 곳이다. 이행점검(DEPTCHK) 카드와 따로 뜬다 —
         * 같은 회차를 두 메뉴에서 모두 배포하면 카드가 둘이고, 제목의 메뉴 이름으로 가른다. */
        try {
            var SV = global.DYSV, DCV = global.DEPTCHK, meV = global.DYROLE && global.DYROLE.current ? global.DYROLE.current() : null;
            var ownV = global.DYROLE && global.DYROLE.OWNER_DEPT;
            if (SV && DCV && meV && state.deptId) SV.forms().forEach(function (f) {
                if (!f.dist) return;
                var lockV = SV.lockOf(f), lbl = SV.periodLabel(f.period).replace('년', '') + ' ' + SV.AXIS[f.axis] + ' 온라인 이행점검', dep = state.deptId;
                var add = function (o) { out.push(Object.assign({ cat: 'comply', due: '', status: 'IN_PROGRESS', dept: dep, dept_label: D().deptName(dep), atype: 'menu', destLabel: '온라인 이행점검', remind: false }, o)); };
                if (SV.isTarget(f, dep) && (state.deptView || meV.tier !== 'staff' || meV.deptId !== dep || DCV.workUids(dep).indexOf(meV.uid) !== -1)) {
                    var dn = SV.submitted(f, dep), rp = SV.resp(f.id, dep), rt = SV.progressOf(f, dep) === '반려', cn = SV.counts(f, dep, true);
                    if (dn || !SV.lockFor(f, dep)) add({
                        id: 'SVY-SUB-' + f.id, title: lbl + ' — 작성 · 제출',
                        sub: SV.isLateDept(f, dep) && !rt && !dn ? '군수 보고에 미제출로 실렸습니다 — 추가 제출하면 재난안전과가 추가로 보고합니다' : rt ? '반려: ' + rp.confirm.reason + ' — 고쳐서 다시 제출합니다' : '재난안전과 ' + f.dist.at + ' 배포 · 문항에 답해 제출합니다' + (cn.started ? ' · 답한 문항 ' + cn.answered + ' / ' + (cn.total == null ? '—' : cn.total) : ''),
                        due: f.dist.due, status: dn ? 'DONE' : 'IN_PROGRESS', href: 'sbm-survey.html?form=' + f.id + '&dept=' + dep,
                        action: dn ? '점검표 보기' : rt ? '다시 제출하러 가기' : cn.started ? '이어서 작성하기' : '작성하러 가기',
                        doneDate: dn ? rp.submittedAt.slice(0, 10) : '', doneBy: dn ? rp.submittedBy : '',
                        doneText: dn ? '제출 · ' + (rp.confirm.state === 'OK' ? '재난안전과 확인 완료' : '확인 대기') : ''
                    });
                }
                if (dep !== ownV || meV.deptId !== ownV) return;
                var sv = SV.summary(f);
                /* 내가 검토할 수 있는 것만 센다 — 본인이 낸 응답은 본인이 검토하지 않는다 */
                var wn = f.dist.targets.filter(function (x) { return SV.progressOf(f, x) === '확인 대기' && SV.canReview(f, x); }).length;
                if (wn) add({ id: 'SVY-CFM-' + f.id, title: '온라인 이행점검 확인 대기 ' + wn + '건', sub: lbl + ' · 부서 응답을 보고 승인하거나 반려합니다' + (sv.none ? ' · 미제출 ' + sv.none + '개 부서' : ''), href: 'sbm-survey.html?form=' + f.id + '&tab=answers&st=wait', action: '확인하러 가기' });
                if (lockV === '결재완료' && DCV.isOwnerStaff()) {
                    var acV = SV.actDepts(f).length, exV = SV.extReady(f).length, hrV = 'sbm-survey.html?form=' + f.id + '&tab=answers';
                    if (acV) add({ id: 'SVY-ACT-' + f.id, title: lbl + ' — 조치 이행 요청 ' + acV + '개 부서', sub: '군수 보고가 결재되었습니다 · 미이행이 있는 부서에 조치 이행을 요청합니다', href: hrV, action: '요청하러 가기' });
                    if (exV) add({ id: 'SVY-EXT-' + f.id, title: lbl + ' — 추가 보고 ' + exV + '개 부서', sub: '보고 뒤에 낸 점검표를 확인했습니다 · 추가로 보고합니다', href: hrV, action: '보고하러 가기' });
                }
                var rd = SV.closeReady(f);
                if (rd && DCV.isOwnerStaff()) add({ id: 'SVY-CLOSE-' + f.id, title: lbl + ' — 반기 마감 · 군수 보고', sub: rd + ' · 보고서를 미리 보고 온나라로 보냅니다(보내면 이 점검표가 잠깁니다)', href: 'sbm-survey.html?form=' + f.id + '&tab=answers', action: '마감 보고하러 가기' });
            });
        } catch (e) {}

        /* 도급 — 무엇이 할 일인지는 DYCON.deptTodo / ownerTodo 한 곳이 정한다(2026-11-26 · 기획-도급관리-할일·알림-레거시정리 §3).
         *   감독부서: 법정 의무(산업안전보건관리비 계상 · 기술지도 계약 · 안전보건대장 작성)를 아직 고르지 않은 계약 · 값 바뀜 다시 확인.
         *   재난안전과: 감독부서를 조직도에서 못 찾았거나 금액·기간이 비어 법정 의무를 판정할 수 없는 계약.
         * 계약마다가 아니라 부서마다 한 장이다(반입 한 번에 수백 건). 기한은 두지 않는다 — 법이 정한 시점(계획·착공 단계)은
         * 대개 지난 뒤에 남기는 기록이라 지난 날짜를 기한으로 달면 거의 전부 «지연»이 된다. «안 함»은 기록으로 끝난다.
         * 0건이면 카드를 내지 않는다(확인 대기 묶음 카드와 같은 방식) — 체크 기록은 도급관리 목록과 변경 이력에 남는다. */
        try {
            var CON = global.DYCON;
            if (CON && CON.deptTodo && state.deptId) {
                var ct = CON.deptTodo(state.deptId);
                if (ct.n) {
                    var itemTxt = CON.LEGAL.filter(function (L) { return ct.byItem[L.k]; }).map(function (L) { return L.act + ' ' + ct.byItem[L.k]; }).join(' · ');
                    out.push({
                        id: 'CON-CHK-' + state.deptId, cat: 'contract',
                        title: '도급 계약 법정 의무 확인 — ' + ct.n + '건',
                        sub: (itemTxt || '') + (ct.recheck ? (itemTxt ? ' · ' : '') + '값 바뀜 다시 확인 ' + ct.recheck + '건' : '') +
                             ' · 공사마다 «했음 / 안 함»과 근거 한 줄을 남깁니다',
                        due: '', status: 'IN_PROGRESS',
                        dept: state.deptId, dept_label: D().deptName(state.deptId),
                        href: 'menu.html?m=contract&tab=' + encodeURIComponent('확인 남음') + '&dept=' + encodeURIComponent(state.deptId) + '&start=1',
                        atype: 'menu', action: '확인 시작', destLabel: '도급관리', remind: false
                    });
                }
            }
            var meK = global.DYROLE && global.DYROLE.current ? global.DYROLE.current() : null;
            var ownK = global.DYROLE && global.DYROLE.OWNER_DEPT;
            if (CON && CON.ownerTodo && meK && meK.tier === 'staff' && meK.deptId === ownK && state.deptId === ownK) {
                var ot = CON.ownerTodo();
                if (ot.n) {
                    out.push({
                        id: 'CON-FIX', cat: 'contract',
                        title: '도급 계약 정리 — ' + ot.n + '건',
                        sub: [ot.nodept.length ? '감독부서 정하기 ' + ot.nodept.length + '건([수정]으로 조직도 부서 지정 — 정해야 그 부서가 체크합니다)' : '',
                              ot.noamt.length ? '금액·기간 확인 ' + ot.noamt.length + '건(e호조에서 바로잡아 다시 반입)' : ''].filter(Boolean).join(' · '),
                        due: '', status: 'IN_PROGRESS',
                        dept: ownK, dept_label: D().deptName(ownK),
                        href: 'menu.html?m=contract&tab=' + encodeURIComponent('전체') + '&fix=1',
                        atype: 'menu', action: '정리하러 가기', destLabel: '도급관리', remind: false
                    });
                }
            }
        } catch (e) {}

        /* 위험성평가 — 주관부서의 할 일: 부서가 완료한 개선조치의 «완료 확인» (기획확인 4차 3-5, 2026-10-06)
         * 내 할일은 «내가 해야 하는 것»이다. 개선조치를 **하는** 것은 그 부서의 일이라 다른 부서 건은
         * 여기 넣지 않지만, 그 결과를 **확인하는** 것은 주관부서 담당자의 일이라 전 부서 건을 센다.
         * 건마다 줄을 만들면 30건이 쌓이므로 평가 1건당 한 줄로 묶고, [확인하러 가기]가 확인 대기
         * 목록(부서별 묶음 · 일괄 확인)을 곧바로 연다. 확인 판정은 rsk-list canManage() 와 같은 식이다. */
        try {
            var me = global.DYROLE && global.DYROLE.current ? global.DYROLE.current() : null;
            var own = global.DYROLE && global.DYROLE.OWNER_DEPT;
            if (me && own && me.tier === 'staff' && me.deptId === own && state.deptId === own) {
                (D().assessments() || []).forEach(function (a) {
                    var c = D().confirmCount ? D().confirmCount(a.id) : null;
                    if (!c || !c.wait) return;
                    out.push({
                        id: 'RSK-CFM-' + a.id,
                        cat: 'risk',
                        title: a.title + ' — 개선조치 완료 확인 대기 ' + c.wait + '건',
                        sub: '부서가 올린 조치 내용·개선 전후 사진을 보고 확인하거나 반려합니다' +
                             (c.returned ? ' · 반려 후 재제출 대기 ' + c.returned + '건' : '') +
                             ' — 전 건이 확인돼야 공문을 기안할 수 있습니다',
                        due: '',
                        status: 'IN_PROGRESS',
                        dept: own, dept_label: D().deptName(own),
                        href: 'rsk-list.html?year=' + a.year + '&confirm=1',
                        atype: 'menu', action: '확인하러 가기', destLabel: '정기 위험성평가',
                        remind: false
                    });
                });
            }
        } catch (e) {}

        /* 위험성평가 실데이터 — 전달받은 개선조치 (카테고리 '개선') */
        try {
            D().improvements().filter(function (m) { return m.dept_id === state.deptId; }).forEach(function (m) {
                var isRemind = (m.history || []).some(function (h) { return h.type === 'REMIND'; }) && m.status !== 'DONE';
                /* 확인 반려 건은 status 가 DONE 이어도 담당자가 **다시 제출해야 한다**.
                 * 판정은 DYRSK.needsAction 한 곳에서만 한다(화면이 재구현하지 않는다). */
                var cf = D().confirmOf(m);
                var returned = D().confirmState(m) === 'RETURNED';
                var act = D().needsAction(m);
                out.push({
                    id: 'IMP-' + m.id,
                    cat: 'improve',
                    title: (m.hazard && m.hazard.name) || m.hazard_risk_factor || '개선조치',
                    sub: m.description || m.action || '',
                    due: m.due || m.due_date || '',
                    /* 반려 건은 '할 일'로 되돌린다 — 완료 탭에 묻히면 담당자가 영원히 못 본다 */
                    status: act ? 'IN_PROGRESS' : 'DONE',
                    returned: returned, returnReason: cf.reason || '', returnBy: cf.by || '', returnAt: cf.at || '',
                    round: cf.round || 1,
                    basis: (m.hazard && m.hazard.basis) || '',
                    /* 시설물 — 어디를 조치하러 가는지. 개선 전·후 사진을 찍을 대상이라
                       담당자 화면에서 가장 먼저 필요한 정보다. 세 상태 중 **미지정만**
                       빈 값이고 '해당 없음'은 그대로 온다(판정은 D().facilLabel() 한 곳). */
                    facil: D().facilLabel ? D().facilLabel(m) : '',
                    /* 담당자 — 누가 맡았는지 카드에서 보인다(2026-11-16 사용성 검증). 라벨은 «부서 · 역할 / 이름» */
                    owner: String(m.assigned_to || '').split('/').pop().trim(),
                    dept: m.dept_id, dept_label: D().deptName(m.dept_id),
                    href: impHref(m),
                    atype: 'inline',
                    action: returned ? '재제출' : (act ? (isRemind ? '재촉 응답' : '완료 처리') : '보기'),
                    remind: isRemind,
                    impId: m.id,
                    /* 완료 사실 — '완료했다'만으로는 소명이 안 된다. 언제·누가·무엇을 했고
                       증빙이 무엇인지가 함께 있어야 완료한 업무 탭이 기록으로 쓸모가 있다. */
                    doneDate: m.completed_date || '',
                    doneBy: (m.signature && m.signature.by) || '',
                    doneText: m.action_content || '',
                    shots: (global.IMPCARD ? IMPCARD.photoItems(m, 'after') : (m.after_photos || []))
                });
            });
        } catch (e) {}
        /* 안전보건교육 실데이터 — 집합교육 신청 가능 · 독촉받은 미이수
         * 무엇이 할 일인지는 DYEDU.deptTodos 한 곳이 정한다 — 대시보드가 같은 함수로 센다. */
        try {
            var Edu = global.DYEDU;
            if (Edu && Edu.deptTodos) {
                Edu.deptTodos(state.deptId).forEach(function (t) {
                    var cc = t.course;
                    var det = cc ? 'edu-reg-detail.html?id=' + encodeURIComponent(cc.id) : '';
                    var base = { cat: 'edu', status: 'IN_PROGRESS', dept: state.deptId, dept_label: Edu.deptName(state.deptId), atype: 'menu', remind: false };
                    var push = function (o) { var x = {}; Object.keys(base).forEach(function (k) { x[k] = base[k]; }); Object.keys(o).forEach(function (k) { x[k] = o[k]; }); out.push(x); };
                    if (t.kind === 'cert') {
                        var cw = t.worker, cs = t.st, mine = Edu.isSelf(cw);
                        /* 이수증은 본인과 그 부서 담당자의 할 일이다(2026-12-01 되돌림) */
                        push({ id: 'EDU-CERT-' + cw.id + '-' + cs.year, title: (cs.action === 'MAIL' ? '우편교육' : '집합교육') + ' 이수증 등록 — ' + cw.name + ' ' + cw.role,
                            sub: (cs.action === 'MAIL' ? '우편교육을 마치면 이수증 파일을 올립니다' : '집합교육 이수증 파일을 올립니다') + ' · ' + cs.year + '년 ' + cs.credit + '/' + cs.need + '시간' + (t.reminded ? ' · 독촉받음' : ''),
                            due: t.due, href: 'edu-sup.html?tab=' + (cs.action === 'MAIL' ? 'mail' : 'group') + '&cert=' + encodeURIComponent(cw.id) + '&year=' + cs.year,
                            action: (cs.action === 'MAIL' ? '우편교육' : '집합교육') + ' 이수증 등록', primary: true, selfAct: mine, destLabel: '관리감독자 정기교육', remind: t.reminded });
                        return;
                    }
                    if (t.kind === 'supyear') {
                        push({ id: 'EDU-SUPYEAR-' + t.year, title: t.year + '년 관리감독자 정기교육 — 작년 산업재해 여부 정하기', sub: '정하기 전에는 16시간으로 봅니다', due: t.due, href: 'edu-sup.html?set=year', action: '정하러 가기', destLabel: '관리감독자 정기교육' });
                        return;
                    }
                    if (t.kind === 'close') {
                        push({ id: 'EDU-CLOSE-' + cc.id, title: cc.desc + ' — 참석 확인', sub: '참석을 확인하고 종료해야 집합교육 시간이 인정됩니다', due: t.due, href: det, action: '참석 확인하러 가기', destLabel: '교육 상세' });
                        return;
                    }
                    if (t.kind === 'sign') {
                        push({ id: 'EDU-SIGN-' + cc.id, title: cc.desc + ' — 서명부 올리기',
                            sub: Edu.isSupGroup(cc) ? '참석자 서명부를 올립니다' : '한 장 서명부를 올리면 부서가 등록부에서 골라 씁니다', due: t.due, href: det, action: '서명부 올리러 가기', destLabel: '교육 상세' });
                        return;
                    }
                    if (t.kind === 'trip') {
                        push({ id: 'EDU-TRIP-' + cc.id, title: cc.desc + ' — 출장 결과 보고서 작성',
                            sub: '교육 자료 · 교육 사진 · 참석 인원(대략)을 적어 저장합니다', due: t.due,
                            href: det + '&trip=1', action: '보고서 쓰러 가기', destLabel: '교육 상세' });
                        return;
                    }
                    if (t.kind === 'apply') {
                        var c = t.course;
                        out.push({
                            id: 'EDU-APPLY-' + c.id,
                            cat: 'edu',
                            title: c.desc + ' — 참석자 등록부 등록',
                            sub: '교육 ' + Edu.lastSessionDate(c) + ' 종료 · 참석자 · 실제 참석시간 · 서명부 스캔을 올립니다',
                            due: t.due || c.date,
                            status: 'IN_PROGRESS',
                            dept: state.deptId, dept_label: Edu.deptName(state.deptId),
                            /* 참석자 등록부는 교육 상세에서 등록한다 — 종전에는 목록(edu-reg)으로 보내
                               담당자가 그 교육을 다시 찾아야 했고, 관리감독자 교육(SUP_REG)은 현업근로자
                               목록으로 떨어져 아예 보이지 않았다. */
                            href: 'edu-reg-detail.html?id=' + encodeURIComponent(c.id) + '&apply=1',
                            atype: 'menu', action: '등록부 올리러 가기', destLabel: '교육 상세', remind: false
                        });
                        return;
                    }
                    var w = t.worker, sr = t.row, r = t.reminder;
                    out.push({
                        id: 'EDU-REMIND-' + w.id + '-' + r.at,
                        cat: 'edu',
                        title: w.name + ' — 안전보건교육 미이수 (독촉)',
                        sub: '필요 ' + sr.need + 'h · 인정 ' + sr.done + 'h · 미달 ' + sr.short + 'h · ' + r.memo,
                        due: sr.cycle.end,
                        status: 'IN_PROGRESS',
                        dept: state.deptId, dept_label: Edu.deptName(state.deptId),
                        /* 관리감독자는 관리감독자 정기교육 화면으로 — 현업근로자 화면에는 그 교육이 없다 */
                        href: w.category === 'SUPERVISOR' ? 'edu-sup.html' : 'edu-reg.html?tab=self',
                        atype: 'menu', action: '자체교육 진행',
                        destLabel: w.category === 'SUPERVISOR' ? '관리감독자 정기교육' : '정기교육', remind: true
                    });
                });
            }
        } catch (e) {}
        /* 작업환경측정 — 무엇이 할 일인지는 DYSH.weTodos 한 곳이 정한다(2026-11-16)
         *   부서: «개선 필요» 결과의 개선조치(결과 등록 및 안내 순간 생긴다 — 공문은 2026-12-15 걷었다)
         *   재난안전과: 노출기준 초과 건 노동관서 제출 기한(시행규칙 §188③) */
        try {
            var Sh = global.DYSH;
            if (Sh && Sh.weTodos) {
                var shDept = '';
                try { shDept = D().deptName(state.deptId) || ''; } catch (e) {}
                Sh.weTodos(state.deptId).forEach(function (t) {
                    if (t.kind === 'improve') {
                        var r = t.row;
                        out.push({
                            id: 'WE-IMP-' + r.id, cat: 'improve',
                            title: r.site + ' — 작업환경측정 개선조치',
                            sub: (r.exceed ? '노출기준 초과 · ' : '') + (r.improveReq || ''),
                            due: r.improveDue, status: 'IN_PROGRESS',
                            dept: state.deptId, dept_label: shDept,
                            href: 'work-env-detail.html?id=' + encodeURIComponent(r.id),
                            atype: 'menu', action: '개선조치 하러 가기', destLabel: '작업환경측정 상세', remind: false
                        });
                    } else if (t.kind === 'labor') {
                        out.push({
                            id: 'WE-LABOR-' + t.row.id, cat: 'inspection',
                            title: t.row.site + ' — 노출기준 초과 노동관서 제출',
                            sub: '시료채취 ' + t.row.done + ' · 60일 안에 개선 증명 서류 또는 개선 계획 제출',
                            due: t.due, status: 'IN_PROGRESS',
                            dept: state.deptId, dept_label: shDept,
                            href: 'work-env-detail.html?id=' + encodeURIComponent(t.row.id), atype: 'menu', action: '제출일 기록하러 가기', destLabel: '작업환경측정 상세', remind: false
                        });
                    }
                });
            }
        } catch (e) {}
        /* 건강검진 — 무엇이 할 일인지는 DYSH.hcTodos 한 곳(작업환경측정 weTodos 와 같은 구조)
         *   부서: 결과가 등록된 검진의 미검진자 추가검진 · 사후관리(결과 등록이 곧 안내다 — 공문은 2026-12-15 걷음)
         *   재난안전과: 노동관서 보고 · 작업공정 대상 확인(부서가 올린 작업공정별 유해인자 — 2026-12-15 2차 통화) */
        try {
            var Sh2 = global.DYSH;
            if (Sh2 && Sh2.hcTodos) {
                var hcDept = '';
                try { hcDept = D().deptName(state.deptId) || ''; } catch (e) {}
                /* 작업공정 대상 확인 — 부서가 올린 작업공정별 유해인자·MSDS 를 위탁 보건관리 업체에 넘겨 확인한 결과를 적는다.
                   재난안전과에만 한 줄(확인 전 공정이 있을 때). 판정은 DYSH.procPending 한 곳 */
                var RR = global.DYROLE;
                if (Sh2.procs && RR && state.deptId === RR.OWNER_DEPT) {
                    var hzp = Sh2.procs().filter(Sh2.procPending);
                    if (hzp.length) out.push({
                        id: 'HZ-REVIEW', cat: 'inspection',
                        title: '작업공정 대상 확인 ' + hzp.length + '건',
                        sub: '부서가 올린 작업공정별 유해인자·MSDS — 위탁 보건관리 업체 확인 결과(작업환경측정·특수건강진단 대상)를 적습니다 · ' +
                            hzp.slice(0, 3).map(function (p) { return p.dept + ' ' + p.proc; }).join(' · ') + (hzp.length > 3 ? ' 외 ' + (hzp.length - 3) + '건' : ''),
                        due: '', status: 'IN_PROGRESS',
                        dept: state.deptId, dept_label: hcDept,
                        href: 'work-env.html?hz=1', atype: 'menu', action: '대상 확인하러 가기', destLabel: '작업공정별 유해인자', remind: false
                    });
                }
                Sh2.hcTodos(state.deptId).forEach(function (t) {
                    if (t.kind === 'labor') {
                        /* §210 소견이 사람마다 있는 기록은 보고 공문(온나라)으로 낸다 — 부서 조치 기록이 끝나야 기안(2026-12-15 3단계) */
                        var fr = Sh2.hcFindingRows ? Sh2.hcFindingRows(t.row).length : 0, fp = fr ? Sh2.hcFuPending(t.row).length : 0, ld = fr ? Sh2.hcLaborDoc(t.row) : null;
                        out.push({
                            id: 'HC-LABOR-' + t.row.id, cat: 'inspection',
                            title: t.row.dept + ' ' + t.row.type + ' — ' + (fr ? '노동관서 보고 공문(사후관리 조치결과)' : '사후관리 조치결과 노동관서 제출'),
                            sub: '결과표 받은 날 ' + Sh2.hcReceived(t.row) + ' · 30일 안에 ' + (fr
                                ? (ld && (ld.status === '기안함 전송' || ld.status === '결재중') ? '보고 공문 ' + ld.status + ' — 결재 결과를 기록합니다'
                                    : fp ? '부서 조치 기록 ' + (fr - fp) + '/' + fr + '명 — 끝나면 보고 공문 기안' : '부서 조치 기록 완료 — 보고 공문 기안')
                                : '조치 증명 서류 또는 실시 계획 제출'),
                            due: t.due, status: 'IN_PROGRESS',
                            dept: state.deptId, dept_label: hcDept,
                            href: 'health-exam-detail.html?id=' + encodeURIComponent(t.row.id), atype: 'menu', action: fr ? '보고 공문 처리하러 가기' : '제출일 기록하러 가기', destLabel: '건강검진 상세', remind: false
                        });
                        return;
                    }
                    var r = t.row, rfn = t.kind === 'followup' && Sh2.hcFindingRows ? Sh2.hcFindingRows(r).length : 0;
                    out.push({
                        id: 'HC-' + t.kind.toUpperCase() + '-' + r.id, cat: 'improve',
                        title: r.dept + ' ' + r.type + ' — ' + (t.kind === 'extra' ? '미검진자 추가검진' : rfn ? '사후관리 조치 기록(§210)' : '사후관리'),
                        /* 이름·소견은 싣지 않는다 — 수만(상세에서 처리하는 사람만 본다) */
                        sub: t.kind === 'extra' ? '미검진 ' + Sh2.hcUnexamined(r) + '명' : rfn ? '조치 기록 ' + (rfn - Sh2.hcFuPending(r).length) + '/' + rfn + '명 — 조치일 또는 실시 계획 · 근로자 설명 · 노동관서 보고 기한(결과표 받은 날부터 30일)' : (Sh2.hcLaborReport(r) ? '사후관리 대상 조치 — 노동관서 보고 대상(결과표 받은 날부터 30일)' : '사후관리 대상 조치'),
                        due: t.due, status: 'IN_PROGRESS',
                        dept: state.deptId, dept_label: hcDept,
                        href: 'health-exam-detail.html?id=' + encodeURIComponent(r.id),
                        atype: 'menu', action: t.kind === 'extra' ? '추가검진 반영하러 가기' : rfn ? '조치 기록하러 가기' : '사후관리 완료하러 가기', destLabel: '건강검진 상세', remind: false
                    });
                });
            }
        } catch (e) {}
        /* 타 도메인 목업 시드 — 첨부 완료한 시드는 DONE 으로 표시 */
        otherSeeds().forEach(function (s) {
            if (s.dept !== state.deptId) return;
            var doneRec = state.doneSeeds[s.id];
            out.push({
                id: s.id, cat: s.cat, title: s.title,
                sub: doneRec ? ('첨부 완료 · ' + doneRec.files.join(', ')) : (s.sub || ''),
                due: s.due,
                status: doneRec ? 'DONE' : 'IN_PROGRESS',
                dept: s.dept, dept_label: s.dept_label,
                href: s.href, atype: s.atype, action: s.action, destLabel: s.destLabel, primary: !!s.primary, selfAct: !!s.selfAct,
                remind: false
            });
        });
        return out;
    }

    /* ================= 발행된 업무 (DY_DOCS_V2) ================= */
    function pubDocs() {
        var deptName = '';
        try { deptName = D().deptName(state.deptId) || ''; } catch (e) {}
        var all = global.DY_DOCS_V2 || [];
        return all.filter(function (d) { return d.dept === deptName; });
    }
    function pubFiltered(docs) {
        var arr = docs.filter(function (d) {
            if (state.pubType && d.processType !== state.pubType) return false;
            if (state.pubStatus === 'open' && d.status === '완료') return false;
            if (state.pubStatus && state.pubStatus !== 'open' && d.status !== state.pubStatus) return false;
            return true;
        });
        var rank = { '미시행': 0, '진행': 1, '완료': 2 };
        arr.sort(function (a, b) {
            var r = (rank[a.status] || 0) - (rank[b.status] || 0);
            if (r !== 0) return r;
            return (b.updated || '').localeCompare(a.updated || '');
        });
        return arr;
    }

    /* ===== 예정 교육 (알림 · 할 일 아님) — 2026-11-13 X-1 =====
     * 교육 전인 집합교육을 대상 부서에 일시·장소로 미리 보인다. collectItems 에 넣지 않는다 —
     * 지연·이번주·전체 칩, «마감 할일» 탭 수, 대시보드 부서 할 일 수(itemsFor)는 할 일만 센다.
     * 대상 부서·«교육 전» 판정은 DYEDU.deptUpcoming 한 곳. 교육이 끝나는 날 사라지고
     * 그날부터 «참석자 등록부 등록» 할 일 카드가 생긴다. */
    function noticeItems() {
        var Edu = global.DYEDU;
        if (!Edu || !Edu.deptUpcoming) return [];
        try {
            return Edu.deptUpcoming(state.deptId).map(function (c) {
                return {
                    id: 'EDU-UPCOMING-' + c.id, cat: 'edu', notice: true,
                    title: Edu.upcomingTitle(c),
                    sub: Edu.isSupGroup(c) ? '교육이 끝나면 재난안전과가 참석을 확인합니다' : '교육이 끝나면(' + String(Edu.lastSessionDate(c)).slice(5) + ') 참석자 등록부 등록 할 일이 생깁니다',
                    due: c.date, status: 'NOTICE',
                    dept: state.deptId, dept_label: Edu.deptName(state.deptId),
                    href: 'edu-reg-detail.html?id=' + encodeURIComponent(c.id),
                    atype: 'menu', action: '교육 보기', remind: false
                };
            });
        } catch (e) { return []; }
    }

    /* ================= KPI ================= */
    function kpis(items) {
        var overdue = 0, today = 0, week = 0, approval = 0;
        items.forEach(function (it) {
            if (it.status === 'DONE') return;
            var d = daysBetween(it.due);
            if (d != null) {
                if (d < 0) overdue++;
                else if (d === 0) today++;
                else if (d <= 7) week++;
            }
            if (it.cat === 'approval') approval++;
        });
        return { overdue: overdue, today: today, week: week, approval: approval, total: items.length };
    }

    /* ================= 필터·정렬 (마감 할일) ================= */
    function filterAndSort(items) {
        var arr = items.filter(function (it) {
            if (state.fStatus) {
                var d = daysBetween(it.due);
                if (state.fStatus === 'arrived' && !(it.wk && it.wk.unassigned && it.status !== 'DONE')) return false;
                if (state.fStatus === 'overdue' && !(d != null && d < 0 && it.status !== 'DONE')) return false;
                if (state.fStatus === 'today' && !(d === 0 && it.status !== 'DONE')) return false;
                if (state.fStatus === 'week' && !(d != null && d >= 0 && d <= 7 && it.status !== 'DONE')) return false;
                if (state.fStatus === 'progress' && it.status !== 'IN_PROGRESS') return false;
                if (state.fStatus === 'plan' && !(d != null && d > 7)) return false;
            }
            if (state.fCat && it.cat !== state.fCat) return false;
            return true;
        });
        arr.sort(function (a, b) {
            if (state.sort === 'category') {
                if (a.cat !== b.cat) return (CATS[a.cat] ? CATS[a.cat].label : '').localeCompare(CATS[b.cat] ? CATS[b.cat].label : '');
                return (a.due || '').localeCompare(b.due || '');
            }
            var da = daysBetween(a.due), db = daysBetween(b.due);
            if (da == null && db == null) return 0;
            if (da == null) return 1;
            if (db == null) return -1;
            return da - db;
        });
        return arr;
    }

    /* ================= 그룹 — DONE 은 '완료한 업무' 탭으로 분리 ================= */
    var GROUPS = [
        /* 기한보다 배정이 먼저다 — 담당자가 없으면 지연이든 아니든 아무도 손대지 않는다 */
        { key: 'arrived', label: '우리 부서에 도착 · 담당자 미정', tone: 'warning' },
        { key: 'overdue', label: '지연',   tone: 'danger'  },
        { key: 'week',    label: '이번주', tone: 'warning' },
        { key: 'plan',    label: '예정',   tone: 'success' },
        { key: 'other',   label: '기타',   tone: 'neutral' }
    ];

    /* ================= 렌더 ================= */
    /* ===== 처리 권한 =====
     * 이 화면의 처리 액션(완료 처리·전자서명·제출·첨부)은 **그 부서 담당자 본인**만 한다.
     *   · 군수·실과장이 담당자 이름으로 완료 서명하면 그건 문서 위조다.
     *   · 담당자라도 **다른 부서**를 골라 보는 중이면 처리는 막는다.
     * 조회는 막지 않는다 — 진행 상황을 보는 것은 총괄·감독의 정당한 권한이다. */
    function canAct() {
        var p = global.DYROLE && global.DYROLE.current ? global.DYROLE.current() : null;
        if (!p) return true;                        /* 롤 스위처가 없는 환경은 종전대로 */
        if (p.tier !== 'staff') return false;       /* 총괄·관리감독자는 조회 전용 */
        return !!p.deptId && p.deptId === state.deptId;
    }
    function readOnlyNote() {
        var p = global.DYROLE && global.DYROLE.current ? global.DYROLE.current() : null;
        if (!p || canAct()) return '';
        var why = p.tier === 'head'
            ? '총괄 책임자는 전 부서 진행 상황을 <b>조회</b>합니다. 처리는 각 부서 담당자가 수행합니다.'
            : (p.tier === 'super'
                ? '관리감독자는 소속 부서 진행 상황을 <b>조회</b>합니다. 완료 처리·전자서명은 <b>담당자 본인</b>이 수행합니다. 내 교육 이수증은 내가 올립니다.'
                : '지금 보고 있는 부서는 <b>' + esc(D().deptName(state.deptId) || '') + '</b>입니다 — ' +
                  '내 소속(<b>' + esc(p.deptName || '') + '</b>)이 아니라 조회만 됩니다.');
        return '<div class="mw-readonly" role="note">' + ICO.eye + ' <span><b>조회 전용</b> — ' + why + '</span></div>';
    }

    /* 기본 부서는 '목록 첫 번째'가 아니라 **로그인한 사람의 소속 부서**다.
       권한 전환으로 부서 담당자가 되면 자기 부서 일이 바로 보여야 한다(?dept= 가 있으면 그게 우선). */
    function defaultDeptId(depts) {
        var mine = global.DYROLE && global.DYROLE.deptId ? global.DYROLE.deptId() : '';
        if (mine && depts.some(function (d) { return d.id === mine; })) return mine;
        return depts[0] && depts[0].id;
    }
    /* 관점 전환으로 갈 수 있는 부서 — **조회 범위 안**으로만 좁힌다(DYROLE.scope, layout.js).
       종전에는 11개 부서가 전원에게 열려 있어 물순환사업소 주무관이 재난안전과 할 일을
       열람할 수 있었다. 군수·재난안전과는 전 부서를 봐야 하므로 그대로 둔다. */
    function scopedDepts(depts) {
        var R = global.DYROLE;
        if (!R || !R.scope) return depts;
        var s = R.scope();
        if (s === 'all') return depts;
        var only = depts.filter(function (d) { return d.id === s; });
        /* 소속 부서가 후보에 없으면(데이터 0건) 이름만이라도 만들어 준다 — 빈 select 는 고장으로 읽힌다 */
        if (!only.length) {
            var n = V().orgNode(s);
            if (n) only = [{ id: s, name: n.name }];
        }
        return only.length ? only : depts;
    }
    function render() {
        if (!state.mount) return;
        var depts = scopedDepts(candidateDepts());
        /* 범위 밖 부서가 이미 물려 있으면(딥링크·이전 세션) 소속으로 되돌린다 */
        if (!state.deptId || !depts.some(function (d) { return d.id === state.deptId; })) {
            state.deptId = defaultDeptId(depts);
        }

        var items = collectItems();
        /* KPI 는 목록과 **같은 원본**을 센다 — 마감 할일 탭이 그리는 미완료 건(카테고리 조건 안)만.
           종전에는 완료 건까지 «전체»에 넣어 «전체 21» 옆에 카드가 11장이었다. 렌더마다 다시 센다. */
        var openItems = items.filter(function (i) { return i.status !== 'DONE' && (!state.fCat || i.cat === state.fCat); });
        var k = kpis(openItems);
        var pubs = pubDocs();
        var pubOpenN = pubs.filter(function (d) { return d.status !== '완료'; }).length;

        var deptOpts = depts.map(function (d) { return '<option value="' + d.id + '"' + (d.id === state.deptId ? ' selected' : '') + '>' + esc(d.name) + '</option>'; }).join('');

        /* 헤더 바 제거(2026-08-11) — 제목이 페이지 제목과 **같은 문자열**이라 60px 를
         * 정보 0 으로 썼다. 동기화·부서는 페이지 제목 줄로 올린다(work-admin 과 같은 패턴).
         * 부서명은 제목에 붙여 "누구 관점인지"를 한 줄에서 읽게 한다. */
        var head = '';
        injectHeadActions(depts, deptOpts);

        var arrivedN = openItems.filter(function (i) { return i.wk && i.wk.unassigned; }).length;
        /* KPI 4칩 — 실측(2026-08-11) 당시 6칩 중 4개가 0이었고 카드는 3장뿐이었다.
         * '오늘 마감'은 '이번주'에 포함되는 부분집합이고, '결재 대기'는 담당자
         * 처리 축이 아니라 결재 도메인이다. 축이 겹치거나 남의 도메인인 칩을 뺀다. */
        var kpi =
            '<div class="mw-kpis">' +
                kpiChip('warning', '배정 대기', arrivedN, 'arrived') +
                kpiChip('danger',  '지연',      k.overdue, 'overdue') +
                kpiChip('info',    '이번주',    k.week,    'week') +
                kpiChip('neutral', '전체',      k.total,   '') +
            '</div>';

        var doneN = items.filter(function (i) { return i.status === 'DONE'; }).length +
                    pubs.filter(function (d) { return d.status === '완료'; }).length;
        var tabs =
            '<div class="tabs mw-tabs">' +
                '<button type="button" class="tab' + (state.view === 'due' ? ' active' : '') + '" onclick="MYWORK.setView(\'due\')">마감 할일 <span class="mw-tab-n">' + items.filter(function (i) { return i.status !== 'DONE'; }).length + '</span></button>' +
                '<button type="button" class="tab' + (state.view === 'pub' ? ' active' : '') + '" onclick="MYWORK.setView(\'pub\')">담당 문서 <span class="mw-tab-n">' + pubOpenN + '</span></button>' +
                '<button type="button" class="tab' + (state.view === 'done' ? ' active' : '') + '" onclick="MYWORK.setView(\'done\')">완료한 업무 <span class="mw-tab-n">' + doneN + '</span></button>' +
            '</div>';

        var body = state.view === 'pub' ? renderPub(pubs)
                 : state.view === 'done' ? renderDone(items, pubs)
                 : renderDue(items);

        state.mount.innerHTML = head + readOnlyNote() + kpi + tabs + body;
        markNow();
    }
    /* «지금 할 일» — 마감 할일 목록 맨 위(가장 급한) 건의 주 버튼 하나를 강조한다(정기 위험성평가 화면과 같은 모양 ·
       .dy-now · 2회 맥동 · 꼬리표). 처리할 수 있는 담당자에게만 낸다 — 조회 계층에게 강조하면 누를 수 없는 버튼을 가리킨다.
       예정 교육 알림(할 일 아님) 묶음은 건너뛴다. (2026-11-16 — 입력 완료 뒤 «다음에 어디서 하나»를 바로 보이게) */
    var lastNowMw = '';
    function markNow() {
        if (state.view !== 'due' || !canAct()) { lastNowMw = ''; return; }
        var groups = state.mount.querySelectorAll('.mw-group:not(.mw-g-neutral):not(.mw-g-done) .mw-group-body');
        var btn = null;
        for (var gi = 0; gi < groups.length && !btn; gi++) btn = groups[gi].querySelector('.btn-primary');
        if (!btn) { lastNowMw = ''; return; }
        btn.classList.add('dy-now');
        var key = btn.getAttribute('onclick') || '';
        if (key !== lastNowMw) btn.classList.add('dy-now-pulse');
        lastNowMw = key;
        btn.insertAdjacentHTML('afterend', '<span class="dy-now-tag" id="mw-now-tag">지금 할 일</span>');
        btn.setAttribute('aria-describedby', 'mw-now-tag');
    }

    /* ---- 마감 할일 뷰 (미완료만 — 완료는 '완료한 업무' 탭) ---- */
    function renderDue(items) {
        items = items.filter(function (i) { return i.status !== 'DONE'; });
        var view = filterAndSort(items);

        /* 선택지는 지금 할 일에 실재하는 분류만(+ 걸려 있는 조건) — 고르면 0건이 되는 선택지는
           «있는데 안 보여준다»로 읽힌다(CLAUDE.md §5). 2026-11-26 도급 예시 카드를 걷으며 «도급»이 빈 선택지가 됐다. */
        var catHas = {};
        items.forEach(function (i) { catHas[i.cat] = true; });
        var catOpts = '<option value="">전체 카테고리</option>' +
            Object.keys(CATS).filter(function (k2) { return catHas[k2] || state.fCat === k2; }).map(function (k2) { return '<option value="' + k2 + '"' + (state.fCat === k2 ? ' selected' : '') + '>' + esc(CATS[k2].label) + '</option>'; }).join('');
        var filters =
            '<div class="mw-filters">' +
                /* 상태 셀렉트 제거(2026-08-11) — KPI 칩과 **같은 축을 두 번** 물었다.
                   칩이 이미 클릭 필터이므로 셀렉트는 중복이고, 두 컨트롤이 서로
                   다른 값을 가리키면 어느 쪽이 적용된 건지 알 수 없다. */
                '<select class="form-select" aria-label="카테고리 필터" onchange="MYWORK.setCat(this.value)">' + catOpts + '</select>' +
                '<select class="form-select" aria-label="정렬" onchange="MYWORK.setSort(this.value)">' +
                    '<option value="due"'      + (state.sort === 'due'      ? ' selected' : '') + '>마감 임박순</option>' +
                    '<option value="category"' + (state.sort === 'category' ? ' selected' : '') + '>카테고리순</option>' +
                '</select>' +
                ((state.fStatus || state.fCat)
                    ? '<button type="button" class="btn btn-sm btn-outline" onclick="MYWORK.kpiFilter(\'\')">필터 해제</button>' : '') +
                (view.length !== items.length
                    ? '<span class="mw-filter-count">' + view.length + ' / ' + items.length + '건 표시</span>'
                    : '<span class="mw-filter-count">' + items.length + '건</span>') +
            '</div>';

        var groupHtml = '';
        var grouped = {};
        GROUPS.forEach(function (g) { grouped[g.key] = []; });
        view.forEach(function (it) {
            var key = (it.wk && it.wk.unassigned && it.status !== 'DONE') ? 'arrived' : bucket(it.due, it.status);
            (grouped[key] || grouped.other).push(it);
        });

        GROUPS.forEach(function (g) {
            var list = grouped[g.key];
            if (!list.length) return;
            groupHtml += '<div class="mw-group mw-g-' + g.tone + (g.key === 'done' ? ' mw-g-done' : '') + '">' +
                '<div class="mw-group-head">' + groupDot(g.tone) +
                    '<span class="mw-group-label">' + g.label + '</span>' +
                    '<span class="mw-group-count">' + list.length + '건</span>' +
                '</div>' +
                '<div class="mw-group-body">' +
                    list.map(itemHtml).join('') +
                '</div>' +
            '</div>';
        });
        if (!view.length) {
            groupHtml = '<div class="mw-empty">조건에 맞는 할일이 없습니다.' +
                ((state.fStatus || state.fCat) ? ' <button type="button" class="btn btn-sm btn-outline" onclick="MYWORK.kpiFilter(\'\')">필터 해제</button>' : '') +
                '</div>';
        }
        /* 예정 교육 — 할 일 묶음 뒤에 따로(알림). 기한 칩 필터를 걸면 숨긴다(할 일이 아니다) */
        var notices = (!state.fStatus && (!state.fCat || state.fCat === 'edu')) ? noticeItems() : [];
        if (notices.length) {
            groupHtml += '<div class="mw-group mw-g-neutral">' +
                '<div class="mw-group-head">' + groupDot('neutral') +
                    '<span class="mw-group-label">예정 교육 — 알림 (할 일 아님)</span>' +
                    '<span class="mw-group-count">' + notices.length + '건</span>' +
                '</div>' +
                '<div class="mw-group-body">' + notices.map(itemHtml).join('') + '</div>' +
            '</div>';
        }
        return filters + groupHtml;
    }

    function kpiChip(tone, label, num, filterKey) {
        var active = filterKey ? (filterKey === 'approval' ? state.fCat === 'approval' : state.fStatus === filterKey)
                               : (!state.fStatus && !state.fCat);
        return '<button type="button" class="mw-kpi mw-kpi-' + tone + (active ? ' active' : '') + '"' +
            ' onclick="MYWORK.kpiFilter(\'' + filterKey + '\')" aria-pressed="' + (active ? 'true' : 'false') + '"' +
            ' title="클릭하면 해당 조건으로 필터링합니다">' +
            '<span class="mw-kpi-num">' + num + '</span><span class="mw-kpi-label">' + label + '</span></button>';
    }

    /* ---- 마감 할일 아이템 ---- */
    /* 액션을 페이지 제목 줄로 — 별도 헤더 바를 없앤다 */
    function injectHeadActions(depts, deptOpts) {
        var host = document.querySelector('.dy-page-title');
        if (!host) return;
        var t = host.querySelector('h1');
        var dname = (depts[0] && depts[0].name) || '';
        (depts || []).forEach(function (d) { if (d.id === state.deptId) dname = d.name; });
        if (t) t.textContent = '내 할일' + (dname ? ' — ' + dname : '');
        var old = host.querySelector('.page-head-action');
        if (old) old.remove();
        var wrap = document.createElement('div');
        wrap.className = 'page-head-action mw-headact';
        wrap.innerHTML =
            '<span class="mw-synced">동기화 <b>' + esc(state.syncedAt) + '</b></span>' +
            /* 고를 수 있는 부서가 하나뿐이면 select 를 띄우지 않는다 —
               선택지가 1개인 드롭다운은 '더 있는데 안 나온다'로 읽힌다 */
            (depts.length > 1
                ? '<select class="form-select" aria-label="부서 관점 전환" onchange="MYWORK.setDept(this.value)">' + deptOpts + '</select>'
                : '') +
            '<button type="button" class="btn btn-outline btn-sm" onclick="MYWORK.sync()">' + ICO.sync + ' 동기화</button>';
        host.appendChild(wrap);
    }

    function itemHtml(it) {
        var meta = CATS[it.cat] || { label: it.cat, color: 'var(--text-gray)', bg: 'var(--gray-200)' };
        var dTxt = dDayText(it.due, it.status);
        if (it.notice) dTxt = '교육 ' + dTxt;             /* 예정 교육 — 기한이 아니라 교육일까지 */
        var dCls = 'mw-dday';
        var dNum = daysBetween(it.due);
        if (it.status === 'DONE') dCls += ' done';
        else if (dNum == null) dCls += ' nodue';          /* 기한 미지정 — 초과와 구분한다 */
        else if (dNum < 0) dCls += ' over';
        else if (dNum <= 3) dCls += ' soon';

        var actionBtn = actionButtons(it);
        var subLine = it.sub ? '<div class="mw-item-sub">' + esc(it.sub) + '</div>' : '';
        /* 법령 근거 — 카드 자체가 대표 액션을 실행하므로 칩은 전파를 끊는다(원문만 펼침).
           조문 번호만으로는 이유를 알 수 없어 조문 제목을 함께 보여준다. */
        var basisRow = '';
        if (it.basis && window.DYLAW) {
            basisRow = '<div class="mw-item-basis">' +
                '<span class="mw-item-basis-lead">근거</span>' +
                DYLAW.basisChip(it.basis, { withTitle: true }) +
            '</div>';
        }
        var remindTag = (it.remind ? '<span class="mw-remind-tag">' + ICO.bell + ' 재촉</span> ' : '') +
            (it.fresh && it.status !== 'DONE' ? '<span class="chip-status info chip-sm">새 요청</span> ' : '');
        var catBadge = '<span class="mw-cat" style="color:' + meta.color + ';background:' + meta.bg + ';">' + esc(meta.label) + '</span>' +
            (it.origin ? ' <span class="chip-status info chip-sm">' + esc(it.origin) + '</span>' : '');
        var destChip = (it.atype === 'menu' && it.destLabel)
            ? '<span class="mw-dest">' + ICO.arrow + ' ' + esc(it.destLabel) + '에서 진행</span>' : '';

        var head =
            '<div class="mw-item-head">' +
                '<div class="mw-item-main">' +
                    catBadge + ' ' + remindTag +
                    '<span class="mw-item-title">' + esc(it.title) + '</span>' +
                    subLine +
                    basisRow +
                    '<div class="mw-item-meta">' +
                        '<span class="' + dCls + '">' + esc(dTxt) + '</span>' +
                        (it.due ? '<span class="mw-item-due">' + esc(it.due) + '</span>' : '') +
                        (it.dept_label ? '<span class="mw-item-dept">' + esc(it.dept_label) + '</span>' : '') +
                        /* 시설물 — 조치하러 갈 곳. 부서·기한 옆에 둔다(미지정이면 표시 안 함) */
                        (it.facil ? '<span class="mw-item-dept">시설물 ' + esc(it.facil) + '</span>' : '') +
                        (it.cat === 'improve' && it.status !== 'DONE'
                            ? '<span class="mw-item-dept">' + (it.owner ? '담당 ' + esc(it.owner) : '담당자 미지정') + '</span>' : '') +
                        destChip +
                    '</div>' +
                '</div>' +
                '<div class="mw-item-actions">' + actionBtn + '</div>' +
            '</div>';

        var inline = '';
        /* 확인 반려 — 무엇을 왜 다시 해야 하는지가 담당자 화면에 도착해야 반려가 작동한다 */
        if (it.returned) {
            inline += '<div class="mw-returned" role="note">' +
                '<b>재난안전과 반려</b> · ' + esc(it.returnAt) + ' · ' + esc(it.returnBy) +
                (it.round > 1 ? ' <span class="mw-returned-r">' + it.round + '회차 제출</span>' : '') +
                '<p>' + esc(it.returnReason) + '</p>' +
                '<span class="mw-returned-how">증빙을 보완해 <b>재제출</b>하면 확인 대기로 돌아갑니다.</span>' +
            '</div>';
        }
        /* 재촉 응답 인라인 폼 */
        if (it.impId && state.openInline[it.impId]) {
            var v = state.openInline[it.impId];
            inline = '<div class="mw-inline">' +
                '<div class="mw-inline-row"><label>재촉 응답 사유 <span style="color:var(--status-danger-fg)">*</span></label>' +
                    '<textarea rows="2" onchange="MYWORK.setRespReason(\'' + it.impId + '\', this.value)" placeholder="지연 사유·현장 상황">' + esc(v.reason) + '</textarea></div>' +
                '<div class="mw-inline-row"><label>수정 처리기한 <span style="color:var(--status-danger-fg)">*</span></label>' +
                    '<input type="date" value="' + esc(v.due) + '" onchange="MYWORK.setRespDue(\'' + it.impId + '\', this.value)"></div>' +
                '<div class="mw-inline-foot">' +
                    '<button type="button" class="btn btn-secondary btn-sm" onclick="MYWORK.toggleRespond(\'' + it.impId + '\')">취소</button>' +
                    '<button type="button" class="btn btn-primary btn-sm" onclick="MYWORK.submitRespond(\'' + it.impId + '\')">응답 제출</button>' +
                '</div>' +
            '</div>';
        }
        /* 카드 자체 클릭 = 대표 액션 (menu형 이동 · attach형 첨부 팝업) */
        var cardAct = '';
        if (it.status !== 'DONE' && canAct()) {
            if (it.atype === 'rskreport') cardAct = ' onclick="MYWORK.openReport(\'' + it.rsk.aid + '\',\'' + it.rsk.deptId + '\',event)"';
            else if (it.atype === 'attach') cardAct = ' onclick="MYWORK.cardAttach(\'' + it.id + '\',\'seed\',event)"';
            else if (it.atype === 'menu' && it.href) cardAct = ' onclick="MYWORK.go(\'' + esc(it.href) + '\',event)"';
        }

        return '<div class="mw-item' + (it.remind ? ' remind' : '') + (it.status === 'DONE' ? ' is-done' : '') +
            (cardAct ? ' mw-click' : '') + '"' + cardAct + '>' + head + inline + '</div>';
    }

    function actionButtons(it) {
        /* ── 자동발행 업무 ─────────────────────────────────────────────
         * 배정은 조작(canAct)이 아니라 **지휘**(DYROLE.assignKind)라 축이 다르다.
         * 그래서 canAct 가드보다 앞에서 판정한다 — 부서장은 조회 전용이지만
         * 배정은 할 수 있다(§14-7). */
        if (it.wk && it.wk.unassigned && it.status !== 'DONE') {
            var A = global.WKASSIGN;
            var can = A && A.canAssign(it.wk.deptId);
            var mineDept = global.DYROLE && global.DYROLE.canClaim && global.DYROLE.canClaim(it.wk.deptId);
            if (!can && !mineDept) {
                return '<span class="mw-item-sub">' + (A ? A.whoCanNote(it.wk.deptId) : '') + '</span>';
            }
            return (mineDept
                    ? '<button type="button" class="btn btn-primary btn-sm" onclick="MYWORK.wkClaim(\'' + esc(it.wk.issueId) + '\',\'' + esc(it.wk.deptId) + '\')">내가 맡기</button> '
                    : '') +
                (can
                    ? '<button type="button" class="btn btn-outline btn-sm" onclick="MYWORK.wkAssign(\'' + esc(it.wk.issueId) + '\',\'' + esc(it.wk.deptId) + '\')">담당자 지정</button>'
                    : '');
        }
        /* 처리 권한이 없으면 액션 대신 '보기' 만 — 눌러도 막힐 버튼을 띄우지 않는다
           (없는 권한을 시각적으로 약속하지 않는다) */
        if (it.selfAct && it.href && it.status !== 'DONE') {
            return '<a class="btn btn-primary btn-sm" href="' + esc(it.href) + '">' + esc(it.action) + ' ' + ICO.arrow + '</a>';
        }
        if (!canAct()) {
            if (it.impId) {
                return '<button type="button" class="btn btn-outline btn-sm" onclick="MYWORK.openDone(\'' + it.impId + '\')">상세 보기</button>';
            }
            return it.href
                ? '<a class="btn btn-outline btn-sm" href="' + esc(it.href) + '">보기 ' + ICO.arrow + '</a>'
                : '';
        }
        /* 개선조치 (인라인 폼/모달) */
        if (it.impId && it.remind) {
            return '<button type="button" class="btn btn-outline btn-sm" onclick="MYWORK.toggleRespond(\'' + it.impId + '\')">' +
                (state.openInline[it.impId] ? '응답 닫기' : '재촉 응답') + '</button>' +
                ' <button type="button" class="btn btn-primary btn-sm" onclick="MYWORK.complete(\'' + it.impId + '\')">완료 처리</button>';
        }
        if (it.impId && it.status !== 'DONE') {
            /* **담당자는 그 부서가 정한다**(발주처 2026-08-06) — 재난안전과는 부서까지만
               정해 내려보내고, 누가 할지는 부서가 안다. 미지정이면 지정부터 권한다. */
            var m0 = D().improvementOf(it.impId);
            /* 완료 처리한 건(반려돼 재제출 대기 중인 건 포함)은 담당자·기한을 바꾸지 않는다 — 누르면 거절하는 버튼을 내지 않는다 */
            var ownerBtn = (m0 && m0.status !== 'DONE' && global.IMPCARD && IMPCARD.amendOpen)
                ? '<button type="button" class="btn btn-outline btn-sm" onclick="IMPCARD.amendOpen(\'' + it.impId + '\')">' +
                  (IMPCARD.amendLabel ? IMPCARD.amendLabel(m0) : (m0.assigned_to ? '담당자 변경' : '담당자 지정')) + '</button> '
                : '';
            return ownerBtn +
                '<button type="button" class="btn btn-primary btn-sm" data-tour="mw-improve" onclick="MYWORK.complete(\'' + it.impId + '\')">' +
                (it.returned ? '재제출' : '완료 처리') + '</button>';
        }
        if (it.impId) {
            return '<a class="btn btn-outline btn-sm" href="' + esc(it.href) + '">보기</a>';
        }
        /* 정기평가 설문조사표 — 양식 받기 + 작성본 제출(실제 파일)을 이 자리에서 끝낸다 */
        if (it.atype === 'rskreport') {
            var call = "MYWORK.openReport('" + it.rsk.aid + "','" + it.rsk.deptId + "',event)";
            if (it.status === 'DONE') {
                return '<span class="mw-done-mark">' + ICO.check + ' 제출 완료</span>' +
                    ' <button type="button" class="btn btn-outline btn-sm" onclick="' + call + '">' +
                    ICO.clip + ' 교체</button>';
            }
            return '<button type="button" class="btn btn-primary btn-sm" data-tour="mw-rskreport" onclick="' + call + '">' +
                ICO.clip + ' 작성본 제출</button>';
        }
        /* 파일 첨부형 — 팝업(모달)에서 첨부해 완료 · 완료 후엔 재등록 가능 */
        if (it.atype === 'attach') {
            if (it.status === 'DONE') {
                return '<span class="mw-done-mark">' + ICO.check + ' 첨부 완료</span>' +
                    ' <button type="button" class="btn btn-outline btn-sm" onclick="MYWORK.openAttach(\'' + it.id + '\',\'seed\',true)">' +
                    ICO.clip + ' 첨부 재등록</button>';
            }
            return '<button type="button" class="btn btn-primary btn-sm" onclick="MYWORK.openAttach(\'' + it.id + '\',\'seed\')">' +
                ICO.clip + ' 파일 첨부</button>';
        }
        /* 다운로드형 */
        if (it.atype === 'download' && it.onclick) {
            return '<button type="button" class="btn btn-outline btn-sm" onclick="' + it.onclick + '">' + ICO.download + ' ' + esc(it.action || '다운로드') + '</button>';
        }
        /* 메뉴 이동형 */
        if (it.href) {
            return '<a class="btn ' + (it.primary ? 'btn-primary' : 'btn-outline') + ' btn-sm" href="' + esc(it.href) + '">' + esc(it.action || '보기') + ' ' + ICO.arrow + '</a>';
        }
        return '';
    }

    /* ---- 파일 첨부 팝업 (단일 모달 DYV2.openModal — 마감 할일 시드 · 발행 업무 공용) ----
       kind: 'seed' → doneSeeds 완료 / 'pub' → DY_DOCS_V2 status 갱신
       redo: true → 완료 건 첨부 재등록 (기존 파일을 새 첨부로 교체) */
    function attachItemTitle(ctx) {
        if (ctx.kind === 'pub') {
            var d = (global.DY_DOCS_V2 || []).find(function (x) { return x.id === ctx.id; });
            return d ? d.name : '';
        }
        var s = otherSeeds().filter(function (x) { return x.id === ctx.id; })[0];
        return s ? s.title : '';
    }
    function attachBodyHtml() {
        var ctx = state.attachCtx; if (!ctx) return '';
        var files = state.attachFiles[ctx.id] || [];
        var filePills = files.map(function (f, i) {
            return '<span class="mw-file-pill">' + ICO.fileText + ' ' + esc(f) +
                '<button type="button" class="mw-file-x" aria-label="' + esc(f) + ' 제거" onclick="MYWORK.removeFile(\'' + ctx.id + '\',' + i + ')">&times;</button></span>';
        }).join('');
        return '<div class="mw-attach">' +
            '<p class="mw-attach-target">' + esc(attachItemTitle(ctx)) + '</p>' +
            (ctx.redo ? '<p class="mw-attach-note">첨부 완료를 유지한 채 파일만 교체합니다. [재등록 완료]를 누르면 아래 목록이 새 첨부본으로 저장됩니다.</p>' : '') +
            V().uploadDrop('파일을 끌어다 놓거나 클릭하여 선택',
                "MYWORK.pickFile('" + ctx.id + "')", { hint: true }) +
            (files.length ? '<div class="mw-file-list">' + filePills + '</div>' : '') +
            '<div class="mw-inline-foot" style="margin-top:12px;">' +
                '<button type="button" class="btn btn-secondary btn-sm" onclick="DYV2.closeModal()">취소</button>' +
                '<button type="button" class="btn btn-primary btn-sm"' + (files.length ? '' : ' disabled') +
                    ' onclick="MYWORK.submitAttach()">' +
                    ICO.check + ' ' + (ctx.redo ? '재등록 완료' : '첨부 완료') + (files.length ? ' (' + files.length + ')' : '') + '</button>' +
            '</div>' +
        '</div>';
    }
    function renderAttachModal() {
        var el = document.getElementById('mw-attach-body');
        if (el) el.innerHTML = attachBodyHtml();
    }
    function openAttach(id, kind, redo) {
        redo = !!redo;
        if (redo) {
            var existing = kind === 'pub' ? state.pubFiles[id]
                : (state.doneSeeds[id] && state.doneSeeds[id].files);
            state.attachFiles[id] = (existing || []).slice();
        } else {
            state.attachFiles[id] = state.attachFiles[id] || [];
        }
        state.attachCtx = { id: id, kind: kind, redo: redo };
        V().openModal(redo ? '첨부파일 재등록' : '파일 첨부',
            '<div id="mw-attach-body">' + attachBodyHtml() + '</div>');
    }
    /* 카드 자체 클릭 핸들러 — 내부 버튼·링크 클릭은 그대로 통과 */
    function go(href, ev) {
        if (ev && ev.target.closest('a,button,input,textarea,label,.mw-inline')) return;
        window.location.href = href;
    }
    function cardAttach(id, kind, ev) {
        if (ev && ev.target.closest('a,button,input,textarea,label,.mw-inline')) return;
        openAttach(id, kind, false);
    }

    /* ---- 발행된 업무 뷰 ---- */
    function renderPub(pubs) {
        var deptName = '';
        try { deptName = D().deptName(state.deptId) || ''; } catch (e) {}
        if (!pubs.length) {
            return '<div class="mw-empty"><b>' + esc(deptName) + '</b> 부서로 발행된 업무가 없습니다.<br>' +
                '<span style="color:var(--text-gray);">법으로 해야 하는 일 중 아직 서류가 없는 것은 <b>이행 관리</b>에서 확인하고 올릴 수 있습니다.</span><br><br>' +
                '<a class="btn btn-sm btn-primary" href="cmp-status.html">이행 관리 열기 ' + ICO.arrow + '</a> ' +
                '<a class="btn btn-sm btn-outline" href="cmp-docs.html">문서 목록 열기 ' + ICO.arrow + '</a></div>';
        }
        var counts = { all: 0, '첨부파일': 0, '전자문서': 0, '프로그램': 0 };
        pubs.forEach(function (d) { if (d.status !== '완료') { counts.all++; counts[d.processType] = (counts[d.processType] || 0) + 1; } });

        var typeChip = function (t, label, n) {
            return '<button type="button" class="mw-pub-chip' + (state.pubType === t ? ' active' : '') + '"' +
                ' onclick="MYWORK.setPubType(\'' + t + '\')" aria-pressed="' + (state.pubType === t ? 'true' : 'false') + '">' +
                label + ' <b>' + n + '</b></button>';
        };
        var filters =
            '<div class="mw-filters">' +
                '<div class="mw-pub-chips" role="group" aria-label="처리유형 필터">' +
                    typeChip('', '전체', counts.all) +
                    typeChip('첨부파일', '바로 첨부', counts['첨부파일']) +
                    typeChip('전자문서', '양식 작성', counts['전자문서']) +
                    typeChip('프로그램', '메뉴 진행', counts['프로그램']) +
                '</div>' +
                '<select class="form-select" aria-label="상태 필터" onchange="MYWORK.setPubStatus(this.value)">' +
                    '<option value="open"' + (state.pubStatus === 'open' ? ' selected' : '') + '>미완료만</option>' +
                    '<option value="미시행"' + (state.pubStatus === '미시행' ? ' selected' : '') + '>미시행</option>' +
                    '<option value="진행"'   + (state.pubStatus === '진행' ? ' selected' : '') + '>진행</option>' +
                    '<option value=""'       + (state.pubStatus === '' ? ' selected' : '') + '>완료 포함 전체</option>' +
                '</select>' +
                '<a class="btn btn-sm btn-outline" href="cmp-status.html" style="margin-left:auto;">이행 관리 ' + ICO.arrow + '</a>' +
            '<a class="btn btn-sm btn-outline" href="cmp-docs.html">문서 목록 ' + ICO.arrow + '</a>' +
            '</div>';

        var view = pubFiltered(pubs);
        var rows = view.map(pubItemHtml).join('');
        if (!view.length) rows = '<div class="mw-empty">조건에 맞는 발행 업무가 없습니다.</div>';

        var note =
            '<div class="mw-pub-note">문서 목록에서 <b>' + esc(deptName) + '</b>로 발행된 담당 문서입니다. ' +
            '<b>바로 첨부</b>형은 여기서 파일을 올리면 끝나고, <b>양식 작성</b>·<b>메뉴 진행</b>형은 해당 화면으로 이동해 처리합니다.</div>';

        return note + filters + '<div class="mw-group"><div class="mw-group-body">' + rows + '</div></div>';
    }

    function pubItemHtml(d) {
        var tone = d.status === '완료' ? 'success' : d.status === '진행' ? 'info' : 'neutral';
        var stChip = '<span class="chip-status chip-sm ' + tone + '">' + esc(d.status) + '</span>';
        var typeChip = V().processTypeChip(d.processType);
        var pdca = d.pdca ? '<span class="chip-mini pdca">' + esc(d.pdca) + '</span>' : '';

        var action = '', destChip = '', cardAct = '';
        if (d.status === '완료') {
            action = '<span class="mw-done-mark">' + ICO.check + ' 완료</span>' +
                (d.processType === '첨부파일'
                    ? ' <button type="button" class="btn btn-outline btn-sm" onclick="MYWORK.openAttach(\'' + d.id + '\',\'pub\',true)">' + ICO.clip + ' 첨부 재등록</button>'
                    : '');
        } else if (d.processType === '첨부파일') {
            action = '<button type="button" class="btn btn-primary btn-sm" onclick="MYWORK.openAttach(\'' + d.id + '\',\'pub\')">' +
                ICO.clip + ' 파일 첨부</button>';
            cardAct = ' onclick="MYWORK.cardAttach(\'' + d.id + '\',\'pub\',event)"';
        } else if (d.processType === '전자문서') {
            destChip = '<span class="mw-dest">' + ICO.arrow + ' 문서 목록에서 작성</span>';
            action = '<a class="btn btn-outline btn-sm" href="cmp-docs.html">양식 작성 ' + ICO.arrow + '</a>';
            cardAct = ' onclick="MYWORK.go(\'cmp-docs.html\',event)"';
        } else {
            var menu = (global.DY_MENUS_V2 || {})[d.menuKey];
            var label = menu ? menu.label : '문서 목록';
            var href = MENU_HREF_V2[d.menuKey] || 'cmp-docs.html';
            destChip = '<span class="mw-dest">' + ICO.arrow + ' ' + esc(label) + '에서 진행</span>';
            action = '<a class="btn btn-outline btn-sm" href="' + esc(href) + '">진행하러 가기 ' + ICO.arrow + '</a>';
            cardAct = ' onclick="MYWORK.go(\'' + esc(href) + '\',event)"';
        }

        var inline = '';

        return '<div class="mw-item' + (d.status === '완료' ? ' is-done' : '') +
            (cardAct ? ' mw-click' : '') + '"' + cardAct + '>' +
            '<div class="mw-item-head">' +
                '<div class="mw-item-main">' +
                    typeChip + ' ' + pdca +
                    '<span class="mw-item-title">' + esc(d.name) + '</span>' +
                    '<div class="mw-item-sub">' + esc(d.theme || '') + (d.cycle ? ' · 주기 ' + esc(d.cycle) : '') + (d.setId ? ' · 세트 ' + esc(d.setId) : '') + '</div>' +
                    '<div class="mw-item-meta">' +
                        stChip +
                        (d.assignee ? '<span class="mw-item-dept">담당 ' + esc(d.assignee) + '</span>' : '') +
                        (d.updated ? '<span class="mw-item-due">수정 ' + esc(d.updated) + '</span>' : '') +
                        destChip +
                    '</div>' +
                '</div>' +
                '<div class="mw-item-actions">' + action + '</div>' +
            '</div>' + inline +
        '</div>';
    }

    /* ---- 완료한 업무 뷰 ------------------------------------------------
     * 설계 의도: '완료했다'는 사실만 남기면 목록이 쓸모가 없다. 이 탭을 여는 이유는
     * (a) 내가 뭘 끝냈는지 되짚거나 (b) 감사·소명에 쓸 기록을 찾는 것이다. 그래서
     *   · 날짜는 기한이 아니라 **완료일** — 종전에는 기한을 '완료 2026-10-31'로 찍어
     *     완료일인 것처럼 보였다(실제 완료일은 2026-07-31이었다).
     *   · 개선조치는 **개선 후 사진 썸네일**을 카드에 바로 붙이고, 누르면 전·후 대조
     *     상세(IMPCARD)로 들어간다 — 정기·수시 상세와 같은 화면.
     *   · **완료일 기준 시간 그룹**(이번 주 / 이번 달 / 이전) — 회고는 시간순이 자연스럽다.
     *   · 지연 완료는 감추지 않는다. 기한을 넘겨 끝낸 것도 사실이다.
     * -------------------------------------------------------------------- */
    function doneStamp(it) {
        return it.doneDate || it.due || '';
    }
    /* 완료일이 오늘로부터 며칠 전인지 — 그룹 배정용 */
    function doneAgo(it) {
        var s = doneStamp(it);
        if (!s) return 9999;
        var d = daysBetween(s);
        return d == null ? 9999 : -d;   /* daysBetween 은 미래가 +, 과거가 - 다 */
    }
    var DONE_BUCKETS = [
        { id: 'w', label: '최근 7일', tone: 'success', max: 7 },
        { id: 'm', label: '최근 30일', tone: 'neutral', max: 30 },
        { id: 'o', label: '그 이전', tone: 'neutral', max: Infinity }
    ];
    /* 기한을 넘겨 끝낸 건 — 사실이므로 배지로 드러낸다 */
    function lateDone(it) {
        if (!it.doneDate || !it.due) return false;
        return it.doneDate > it.due;
    }
    function doneShots(it) {
        var arr = it.shots || [];
        if (!arr.length) return '';
        var cells = arr.slice(0, 3).map(function (f) {
            var src = f.thumb || f.url;
            return '<span class="mw-done-shot">' +
                (src ? '<img src="' + esc(src) + '" alt="">' : '<span class="mw-done-shot-x">파일</span>') +
                '</span>';
        }).join('');
        return '<span class="mw-done-shots" aria-label="증빙 사진 ' + arr.length + '장">' + cells +
            (arr.length > 3 ? '<span class="mw-done-more">+' + (arr.length - 3) + '</span>' : '') + '</span>';
    }
    function doneItemHtml(it) {
        var meta = CATS[it.cat] || { label: it.cat, color: 'var(--text-gray)', bg: 'var(--gray-200)' };
        var late = lateDone(it);
        var facts = [];
        if (it.doneBy) facts.push('<span>확인 <b>' + esc(it.doneBy) + '</b></span>');
        if (it.due) facts.push('<span>기한 ' + esc(it.due) + '</span>');
        if (it.dept_label) facts.push('<span>' + esc(it.dept_label) + '</span>');
        var act = it.impId
            ? '<button type="button" class="btn btn-outline btn-sm" onclick="MYWORK.openDone(\'' + it.impId + '\')">조치 상세</button>'
            : (it.atype === 'rskreport'
                ? '<button type="button" class="btn btn-outline btn-sm" onclick="MYWORK.openReport(\'' + it.rsk.aid + '\',\'' + it.rsk.deptId + '\',event)">제출본 교체</button>'
                : (it.atype === 'attach'
                    ? '<button type="button" class="btn btn-outline btn-sm" onclick="MYWORK.openAttach(\'' + it.id + '\',\'seed\',true)">첨부 재등록</button>'
                    : (it.href ? '<a class="btn btn-outline btn-sm" href="' + esc(it.href) + '">보기</a>' : '')));
        return '<div class="mw-done-item">' +
            '<span class="mw-done-check" aria-hidden="true">' + ICO.check + '</span>' +
            '<div class="mw-done-body">' +
                '<div class="mw-done-top">' +
                    '<span class="mw-cat" style="color:' + meta.color + ';background:' + meta.bg + ';">' + esc(meta.label) + '</span>' +
                    '<span class="mw-done-title">' + esc(it.title) + '</span>' +
                    (late ? '<span class="chip-status warning chip-sm">기한 후 완료</span>' : '') +
                '</div>' +
                (it.doneText ? '<p class="mw-done-text">' + esc(it.doneText) + '</p>'
                             : (it.sub ? '<p class="mw-done-text is-sub">' + esc(it.sub) + '</p>' : '')) +
                '<div class="mw-done-facts">' +
                    '<span class="mw-done-date">완료 <b>' + esc(doneStamp(it) || '-') + '</b></span>' +
                    facts.join('') +
                '</div>' +
            '</div>' +
            doneShots(it) +
            (act ? '<div class="mw-done-act">' + act + '</div>' : '') +
        '</div>';
    }

    function renderDone(items, pubs) {
        var dueDone = items.filter(function (i) { return i.status === 'DONE'; });
        var pubDone = pubs.filter(function (d) { return d.status === '완료'; });
        if (!dueDone.length && !pubDone.length) {
            return '<div class="mw-empty">아직 완료한 업무가 없습니다.<br>' +
                '<span style="color:var(--text-gray);">마감 할일이나 발행된 업무를 처리하면 여기에 모입니다.</span></div>';
        }
        /* 카테고리 필터는 마감 할일 탭과 같은 상태(state.fCat)를 쓴다 — 탭을 옮겨도 관점이 유지된다 */
        var cats = {};
        dueDone.forEach(function (i) { cats[i.cat] = (cats[i.cat] || 0) + 1; });
        var withShots = dueDone.filter(function (i) { return (i.shots || []).length; }).length;
        var lates = dueDone.filter(lateDone).length;

        var sum =
            '<div class="mw-done-sum">' +
                '<span class="mw-done-sum-n"><b>' + (dueDone.length + pubDone.length) + '</b>건 완료</span>' +
                (withShots ? '<span class="mw-done-sum-i">' + ICO.check + ' 증빙 사진 ' + withShots + '건</span>' : '') +
                (lates ? '<span class="mw-done-sum-l">기한 후 완료 ' + lates + '건</span>' : '') +
            '</div>';

        var chips = Object.keys(cats).length > 1
            ? '<div class="mw-done-filters" role="group" aria-label="완료 업무 분류 필터">' +
                  '<button type="button" class="mw-done-fchip' + (state.fCat ? '' : ' is-on') +
                      '" onclick="MYWORK.setCat(\'\')"' + (state.fCat ? '' : ' aria-current="true"') +
                      '>전체 <b>' + dueDone.length + '</b></button>' +
                  Object.keys(cats).map(function (c) {
                      var m = CATS[c] || { label: c };
                      return '<button type="button" class="mw-done-fchip' + (state.fCat === c ? ' is-on' : '') +
                          '" onclick="MYWORK.setCat(\'' + c + '\')"' + (state.fCat === c ? ' aria-current="true"' : '') +
                          '>' + esc(m.label) + ' <b>' + cats[c] + '</b></button>';
                  }).join('') +
              '</div>'
            : '';

        var shown = state.fCat ? dueDone.filter(function (i) { return i.cat === state.fCat; }) : dueDone;
        /* 최근 완료가 위로 */
        shown = shown.slice().sort(function (a, b) { return doneAgo(a) - doneAgo(b); });

        var html = sum + chips;
        if (!shown.length && !pubDone.length) {
            html += '<div class="mw-empty">이 분류로 완료한 업무가 없습니다. ' +
                '<button type="button" class="btn btn-sm btn-outline" onclick="MYWORK.setCat(\'\')">필터 해제</button></div>';
        }
        DONE_BUCKETS.forEach(function (b, bi) {
            var min = bi === 0 ? -Infinity : DONE_BUCKETS[bi - 1].max;
            var list = shown.filter(function (i) { var d = doneAgo(i); return d > min && d <= b.max; });
            if (!list.length) return;
            html += '<div class="mw-group mw-g-done">' +
                '<div class="mw-group-head">' + groupDot(b.tone) +
                    '<span class="mw-group-label">' + b.label + '</span>' +
                    '<span class="mw-group-count">' + list.length + '건</span>' +
                '</div>' +
                '<div class="mw-group-body mw-done-list">' + list.map(doneItemHtml).join('') + '</div>' +
            '</div>';
        });
        if (pubDone.length) {
            /* 발행 업무는 수십 건까지 쌓인다 — 한 번에 다 펼치면 마감 할일 완료분이
               스크롤 아래로 밀려 보이지 않는다. 처음엔 접고 필요할 때 펼친다. */
            var CAP = 10;
            var capped = state.doneMore ? pubDone : pubDone.slice(0, CAP);
            html += '<div class="mw-group mw-g-done">' +
                '<div class="mw-group-head">' + groupDot('neutral') +
                    '<span class="mw-group-label">완료한 발행 업무</span>' +
                    '<span class="mw-group-count">' + pubDone.length + '건</span>' +
                '</div>' +
                '<div class="mw-group-body">' + capped.map(pubItemHtml).join('') +
                    (pubDone.length > CAP
                        ? '<div class="mw-done-more-row">' +
                              '<button type="button" class="btn btn-outline btn-sm" onclick="MYWORK.toggleDoneMore()"' +
                              ' aria-expanded="' + (state.doneMore ? 'true' : 'false') + '">' +
                              (state.doneMore ? '접기' : '나머지 ' + (pubDone.length - CAP) + '건 더 보기') +
                              '</button></div>'
                        : '') +
                '</div>' +
            '</div>';
        }
        html += '<p class="mw-done-note">완료 기록은 되돌릴 수 없습니다 — 증빙이 붙은 기록을 지우면 소명 자료가 사라집니다. ' +
            '내용을 고쳐야 하면 <b>제출본 교체</b>·<b>첨부 재등록</b>으로 파일만 바꾸세요.</p>';
        return html;
    }

    /* 완료한 개선조치 상세 — 정기·수시와 같은 카드 화면(IMPCARD)을 그대로 쓴다 */
    function openDone(impId) {
        var m = D().improvementOf(impId); if (!m) return;
        if (!global.IMPCARD) { toast('개선조치 상세 모듈을 불러오지 못했습니다.'); return; }
        IMPCARD.open({
            key: 'mywork:' + impId,
            title: '완료한 개선조치 — ' + D().deptName(m.dept_id),
            metaHtml:
                '<span>출처 <b>' + esc((D().SRC_META[m.source_type] || {}).label || '-') + '</b></span>' +
                (m.assessment_id ? '<span>평가 <b>' + esc(m.assessment_id) + '</b></span>' : '') +
                (m.occ_id ? '<span>수시평가 <b>' + esc(m.occ_id) + '</b></span>' : '') +
                '<span>조치기한 <b>' + esc(m.due || m.due_date || '-') + '</b></span>',
            noteHtml: '개선 전·후 사진을 눌러 크게 볼 수 있습니다.',
            items: function () { var x = D().improvementOf(impId); return x ? [x] : []; },
            canRemind: false
        });
    }

    /* ================= 부서 후보 (DYV2.ORG 파생) ================= */
    function candidateDepts() {
        var seen = {};
        try { D().assessments().forEach(function (a) { (a.depts || []).forEach(function (dp) { seen[dp.deptId] = (seen[dp.deptId] || 0) + 1; }); }); } catch (e) {}
        try { D().improvements().forEach(function (m) { if (m.dept_id) seen[m.dept_id] = (seen[m.dept_id] || 0) + 5; }); } catch (e) {}
        otherSeeds().forEach(function (s) { seen[s.dept] = (seen[s.dept] || 0) + 3; });
        var all = D().deptCandidates();
        var haveIds = {};
        all.forEach(function (x) { haveIds[x.id] = true; });
        Object.keys(seen).forEach(function (id) {
            if (!haveIds[id]) {
                var n = V().orgNode(id);
                if (n) all.push({ id: id, name: n.name });
            }
        });
        all.sort(function (a, b) { return (seen[b.id] || 0) - (seen[a.id] || 0); });
        return all;
    }

    /* ================= 액션 ================= */
    function setDept(id) {
        /* URL(?dept=)·직접 호출로도 범위를 벗어나지 못하게 한다 */
        var R = global.DYROLE, s = R && R.scope ? R.scope() : 'all';
        if (s !== 'all' && id !== s) { V().toast('소속 부서만 조회할 수 있습니다.'); return; }
        state.deptId = id; state.openInline = {}; state.attachCtx = null; render();
    }
    function setView(v) { state.view = v; render(); }
    function toggleDoneMore() { state.doneMore = !state.doneMore; render(); }
    function setStatus(v) { state.fStatus = v; render(); }
    function setCat(v) { state.fCat = v; render(); }
    function setSort(v) { state.sort = v; render(); }
    function setPubType(v) { state.pubType = v; render(); }
    function setPubStatus(v) { state.pubStatus = v; render(); }
    /* KPI 칩 클릭 → 필터 (전체=해제, 결재=카테고리) */
    function kpiFilter(key) {
        state.view = 'due';
        if (!key) { state.fStatus = ''; state.fCat = ''; }
        else if (key === 'approval') { state.fCat = 'approval'; state.fStatus = ''; }
        else { state.fStatus = key; state.fCat = ''; }
        render();
    }
    function sync() {
        var t = new Date();
        var pad = function (n) { return (n < 10 ? '0' : '') + n; };
        state.syncedAt = t.getFullYear() + '-' + pad(t.getMonth() + 1) + '-' + pad(t.getDate()) + ' ' + pad(t.getHours()) + ':' + pad(t.getMinutes());
        toast('내 할일 목록을 새로고침했습니다.');
        render();
    }

    /* ---- 파일 첨부 (프로토타입 모의 흐름 — 팝업 안에서만 갱신) ---- */
    var MOCK_FILES = ['스캔본_서명완료.pdf', '현장사진.jpg', '점검결과.hwp', '증빙자료.zip'];
    function pickFile(id) {
        var files = state.attachFiles[id] = state.attachFiles[id] || [];
        if (files.length >= V().FILE_LIMITS.maxCount) { toast('최대 ' + V().FILE_LIMITS.maxCount + '개까지 첨부할 수 있습니다.'); return; }
        files.push(MOCK_FILES[files.length % MOCK_FILES.length]);
        renderAttachModal();
    }
    function removeFile(id, idx) {
        var files = state.attachFiles[id];
        if (files) files.splice(idx, 1);
        renderAttachModal();
    }
    function submitAttach() {
        var ctx = state.attachCtx; if (!ctx) return;
        var files = state.attachFiles[ctx.id] || [];
        if (!files.length) { toast('첨부할 파일을 선택하세요.'); return; }
        /* 자동발행 업무 — 발행 엔진에 제출로 기록한다. 화면 로컬 상태(doneSeeds)에만
           남기면 주관부서의 회수 현황이 영원히 갱신되지 않는다. */
        var wk = state.wkMap[ctx.id];
        if (wk) {
            var need = (wk.slots || []).filter(function (x) { return x.required; });
            if (need.length && files.length < need.length) {
                toast('필수 증빙 ' + need.length + '개가 필요합니다 — ' +
                      need.map(function (x) { return x.key; }).join(' · '));
                return;
            }
            var payload = files.map(function (f, i) {
                return typeof f === 'string'
                    ? { name: f, slot: (wk.slots[i] || {}).key || '' }
                    : Object.assign({}, f, { slot: f.slot || (wk.slots[i] || {}).key || '' });
            });
            global.DYWORK.submit(wk.issueId, wk.deptId, payload, '');
            delete state.attachFiles[ctx.id];
            state.attachCtx = null;
            V().closeModal();
            toast('제출했습니다 — 재난안전과 접수 확인 대기로 넘어갑니다');
            render();
            return;
        }
        if (ctx.kind === 'pub') {
            var d = (global.DY_DOCS_V2 || []).find(function (x) { return x.id === ctx.id; });
            if (d) { d.status = '완료'; d.updated = todayIso(); }
            state.pubFiles[ctx.id] = files.slice();
            toast(ctx.redo ? '첨부 재등록 완료 — 새 파일로 교체되었습니다.'
                : '첨부 완료 — 문서 목록' + (d && d.setId ? ' (세트 ' + d.setId + ')' : '') + '에 반영되었습니다.');
        } else {
            state.doneSeeds[ctx.id] = { at: todayIso(), files: files.slice() };
            toast(ctx.redo ? '첨부 재등록 완료 — 새 파일로 교체되었습니다.'
                : '첨부 완료 — 완료한 업무 탭으로 이동했습니다.');
        }
        delete state.attachFiles[ctx.id];
        state.attachCtx = null;
        V().closeModal();
        render();
    }

    /* ---- 재촉 응답 인라인 폼 ---- */
    function toggleRespond(id) {
        if (state.openInline[id]) delete state.openInline[id];
        else {
            var m = D().improvementOf(id);
            state.openInline[id] = { reason: '', due: m ? (m.due || m.due_date || '') : '' };
        }
        render();
    }
    function setRespReason(id, v) { if (state.openInline[id]) state.openInline[id].reason = v; }
    function setRespDue(id, v) { if (state.openInline[id]) state.openInline[id].due = v; }
    function submitRespond(id) {
        var v = state.openInline[id]; if (!v) return;
        if (!v.reason.trim()) { toast('사유를 입력하세요.'); return; }
        if (!v.due) { toast('수정 처리기한을 선택하세요.'); return; }
        var m = D().improvementOf(id); if (!m) return;
        var who = D().deptName(state.deptId) + ' 담당자';
        var oldDue = m.due || m.due_date;
        D().pushImpHistory(id, { type: 'REASON', by: who, memo: '지연 사유: ' + v.reason.trim() });
        if (v.due !== oldDue) {
            m.due = v.due; m.due_date = v.due; D().saveImprovement();
            D().pushImpHistory(id, { type: 'DUE_CHANGE', by: who, memo: '기한 변경 ' + oldDue + ' → ' + v.due });
            D().pushHistory(m.assessment_id, { type: 'DUE_CHANGE', by: who, memo: (m.hazard && m.hazard.name || '') + ' 기한 ' + oldDue + ' → ' + v.due });
        }
        D().pushHistory(m.assessment_id, { type: 'REASON', by: who, memo: (m.hazard && m.hazard.name || '') + ' 사유: ' + v.reason.trim() });
        delete state.openInline[id];
        toast('재촉 응답 제출 완료'); render();
    }
    /* ---- 완료 처리 (단일 모달) ---- */
    /* 완료 요건(조치내용·완료일·개선 후 사진·서명)은 DYRSK.completeImprovement 가 강제한다.
     * 화면은 입력만 받고, 통과 여부는 데이터 계층 판정을 그대로 따른다 — 화면마다 규칙을
     * 다시 쓰면 어느 한 경로가 빠져나가 증빙 없는 완료가 기록된다. */
    function signerDefault() {
        var p = global.DYROLE && global.DYROLE.current ? global.DYROLE.current() : null;
        return p ? p.name : '';
    }
    function captureCmpl() {
        var el = function (x) { return document.getElementById(x); };
        if (el('mw-cmpl-desc')) state.cmplDesc = el('mw-cmpl-desc').value;
        if (el('mw-cmpl-sign')) state.cmplSign = el('mw-cmpl-sign').value;
        if (el('mw-cmpl-date')) state.cmplDate = el('mw-cmpl-date').value;
    }
    /* 개선 후 사진은 실제 파일을 고른다 — 이 사진 한 장이 조치 완료의 증빙이라
       파일명만 지어내면 담당자가 끝냈다는 사실을 소명할 수 없다. */
    function onPickAfter(files) {
        captureCmpl();
        state.cmplPhotos = (state.cmplPhotos || []).concat(files).slice(0, V().FILE_LIMITS.maxCount);
        state.cmplPhoto = state.cmplPhotos.map(function (f) { return f.name; }).join(', ');
        complete(state.cmplId);
        V().toast('개선 후 사진 ' + files.length + '건 첨부');
    }
    /* 개선 전 사진 — '후' 와 같은 방식. 다만 **선택**이라 없어도 완료된다.
       확인 화면(IMPCARD)이 전·후 대조로 증빙을 보는데 '전' 을 올릴 자리가 없어
       늘 '개선 전 없음' 이 떴다 — 입력 항목과 보여주는 이미지가 어긋나 있었다. */
    function onPickBefore(files) {
        captureCmpl();
        state.cmplBefore = (state.cmplBefore || []).concat(files).slice(0, V().FILE_LIMITS.maxCount);
        complete(state.cmplId);
        V().toast('개선 전 사진 ' + files.length + '건 첨부');
    }
    function delBefore(n) {
        captureCmpl();
        (state.cmplBefore || []).splice(n, 1);
        complete(state.cmplId);
    }
    function beforeShotsHtml() {
        var arr = state.cmplBefore || [];
        if (!arr.length) return '';
        return '<div class="mw-cmpl-shots">' + arr.map(function (f, n) {
            var src = f.thumb || f.url;
            return '<span class="mw-cmpl-shot">' +
                (src ? '<img src="' + esc(src) + '" alt="">' : '<span class="mw-cmpl-shot-x">파일</span>') +
                '<button type="button" class="mw-cmpl-shot-del" aria-label="' + esc(f.name) + ' 삭제"' +
                ' onclick="MYWORK.delBefore(' + n + ')">×</button></span>';
        }).join('') + '</div>';
    }
    /* 예시 개선 전 사진 — '후' 와 같은 이유(무대에서 OS 대화상자를 열지 않는다) */
    function pickBeforeDemo() {
        captureCmpl();
        var thumb = D().demoShot ? D().demoShot('before') : '';
        var m = D().improvementOf(state.cmplId) || {};
        var nm = ((m.hazard && m.hazard.name) || '개선조치').replace(/\s+/g, '_').slice(0, 20);
        onPickBefore([{ name: nm + '_개선전.jpg', size: 184320, type: 'image/jpeg', w: 1600, h: 1200, thumb: thumb }]);
    }
    function delAfter(n) {
        captureCmpl();
        (state.cmplPhotos || []).splice(n, 1);
        state.cmplPhoto = (state.cmplPhotos || []).map(function (f) { return f.name; }).join(', ');
        complete(state.cmplId);
    }
    /* 예시 개선 후 사진 — 위 주석대로 실사용은 실제 파일이 맞다. 다만 무대에서
       OS 파일 대화상자를 열면 느리고 발표자 개인 파일이 그대로 노출된다.
       시드가 이미 쓰는 썸네일(DYRSK.demoShot)을 그대로 넣어 증빙 화면까지 보여준다.
       단계별 안내 6단계의 [예시 사진 넣기] 가 부른다 — 실제 입력란은 그대로 남는다. */
    function pickAfterDemo() {
        captureCmpl();
        var thumb = D().demoShot ? D().demoShot('after') : '';
        var m = D().improvementOf(state.cmplId) || {};
        var nm = ((m.hazard && m.hazard.name) || '개선조치').replace(/\s+/g, '_').slice(0, 20);
        onPickAfter([{ name: nm + '_개선후.jpg', size: 184320, type: 'image/jpeg', w: 1600, h: 1200, thumb: thumb }]);
    }
    function afterShotsHtml() {
        var arr = state.cmplPhotos || [];
        if (!arr.length) return '';
        return '<div class="mw-cmpl-shots">' + arr.map(function (f, n) {
            var src = f.thumb || f.url;
            return '<span class="mw-cmpl-shot">' +
                (src ? '<img src="' + esc(src) + '" alt="">' : '<span class="mw-cmpl-shot-x">파일</span>') +
                '<button type="button" class="mw-cmpl-shot-del" aria-label="' + esc(f.name) + ' 삭제"' +
                ' onclick="MYWORK.delAfter(' + n + ')">×</button></span>';
        }).join('') + '</div>';
    }

    /* 다른 화면(위험성평가·수시 개선조치 카드)에서 부르는 진입점.
       canAct() 는 이 화면의 부서 필터(state.deptId)를 보는데, 다른 화면에서는 그
       필터가 없다 — 그 개선조치의 부서로 맞춰 주고 나서 판정하게 한다.
       my-work 안에서는 이미 같은 값이라 부작용이 없다. */
    function completeFrom(id) {
        var m = D().improvementOf(id); if (!m) return;
        if (!state.mount && m.dept_id) state.deptId = m.dept_id;
        complete(id);
    }
    function complete(id) {
        if (!canAct()) { toast('이 부서의 담당자만 완료 처리할 수 있습니다.'); return; }
        var m = D().improvementOf(id); if (!m) return;
        state.cmplId = id;
        V().openModal('개선조치 완료 처리',
            '<div style="font-size:var(--fs-13);">' +
                '<p><b>' + esc((m.hazard && m.hazard.name) || m.hazard_risk_factor || '') + '</b></p>' +
                '<p style="color:var(--text-gray);margin:6px 0 14px;">' + esc(m.description || m.action || '') + '</p>' +
                '<label for="mw-cmpl-desc" style="font-size:var(--fs-12);font-weight:700;color:var(--text-gray);display:block;margin-bottom:5px;">조치 내용 <span style="color:var(--status-danger-fg)">*</span></label>' +
                '<textarea class="form-textarea" id="mw-cmpl-desc" rows="3" placeholder="실제 조치한 내용을 입력하세요">' + esc(state.cmplDesc || '') + '</textarea>' +
                '<label for="mw-cmpl-date" style="font-size:var(--fs-12);font-weight:700;color:var(--text-gray);display:block;margin:14px 0 5px;">완료일 <span style="color:var(--status-danger-fg)">*</span></label>' +
                '<input type="date" class="form-input" id="mw-cmpl-date" value="' + esc(state.cmplDate || D().today()) + '" style="max-width:180px;">' +
                /* 확인 화면(IMPCARD)은 개선 전·후 대조로 증빙을 본다 — '전' 칸이 없어
                   확인 단계에서 늘 '개선 전 없음' 이 떴다. '전' 은 사후 발견 건에
                   없을 수 있어 **선택**이다(확정 기록 §7). */
                '<label style="font-size:var(--fs-12);font-weight:700;color:var(--text-gray);display:block;margin:14px 0 5px;">개선 전 사진 <span style="font-weight:400;">(선택)</span></label>' +
                beforeShotsHtml() +
                V().uploadDrop('<b>개선 전 사진</b> <span style="font-size:var(--fs-12);color:var(--text-gray);">클릭 또는 끌어놓기</span>',
                    null, { pick: 'MYWORK.onPickBefore', multiple: true, profile: 'image', style: 'padding:12px;' }) +
                '<p class="file-hint">조치 전 상태를 남기면 확인 단계에서 <b>전·후 대조</b>로 보입니다. 사후에 발견한 건이면 비워 두세요.</p>' +
                '<label style="font-size:var(--fs-12);font-weight:700;color:var(--text-gray);display:block;margin:14px 0 5px;">개선 후 사진 <span style="color:var(--status-danger-fg)">*</span></label>' +
                afterShotsHtml() +
                V().uploadDrop('<b>개선 후 사진</b> <span style="font-size:var(--fs-12);color:var(--text-gray);">클릭 또는 끌어놓기</span>',
                    null, { pick: 'MYWORK.onPickAfter', multiple: true, profile: 'image', style: 'padding:12px;' }) +
                '<p class="file-hint">개선 후 사진은 조치 완료의 증빙입니다. 없으면 완료 처리되지 않습니다.</p>' + V().fileHint('image') +
                '<label for="mw-cmpl-sign" style="font-size:var(--fs-12);font-weight:700;color:var(--text-gray);display:block;margin:14px 0 5px;">완료 확인 (전자서명) <span style="color:var(--status-danger-fg)">*</span></label>' +
                '<input type="text" class="form-input" id="mw-cmpl-sign" value="' + esc(state.cmplSign || signerDefault()) + '" placeholder="확인자 이름" style="max-width:220px;">' +
            '</div>',
            '<button type="button" class="btn btn-secondary" onclick="DYV2.closeModal()">취소</button>' +
            '<button type="button" class="btn btn-primary" onclick="MYWORK.doComplete(\'' + id + '\')">완료 처리</button>');
    }
    function doComplete(id) {
        /* 저장에도 여는 쪽(complete)과 같은 판정 — 그 조치를 맡은 부서 담당자 본인만 한다.
           판정은 IMPCARD.canComplete 단일 출처(할 일 판정 = DYRSK.needsAction · 부서 담당자 본인).
           종전에는 저장 함수가 판정 없이 열려 있었다(2026-09-28 권한별 QA §6-1). */
        var target = D().improvementOf(id);
        var may = target && (global.IMPCARD && global.IMPCARD.canComplete ? global.IMPCARD.canComplete(target) : canAct());
        if (!may) { V().closeModal(); toast('이 부서의 담당자만 완료 처리할 수 있습니다.'); return; }
        var el = function (x) { return document.getElementById(x); };
        var payload = {
            action: (el('mw-cmpl-desc') && el('mw-cmpl-desc').value || '').trim(),
            completedDate: el('mw-cmpl-date') && el('mw-cmpl-date').value,
            afterPhoto: state.cmplPhoto,
            afterPhotos: state.cmplPhotos || [],
            beforePhotos: state.cmplBefore || [],   /* 선택 — 확인 단계의 전·후 대조용 */
            by: (el('mw-cmpl-sign') && el('mw-cmpl-sign').value || '').trim(),
            signedBy: (el('mw-cmpl-sign') && el('mw-cmpl-sign').value || '').trim()
        };
        var err = D().completionError(payload);
        if (err) { toast(err); return; }
        D().completeImprovement(id, payload);
        state.cmplPhoto = ''; state.cmplPhotos = []; state.cmplBefore = []; state.cmplDesc = ''; state.cmplSign = '';
        state.cmplDate = ''; state.cmplId = null;
        V().closeModal();
        render();
        /* 개선조치 카드 화면에서 처리했으면 그 카드도 다시 그린다 */
        if (!state.mount && global.IMPCARD && global.IMPCARD.render) { try { global.IMPCARD.render(); } catch (e) {} }
        toast('완료 처리 · 전자서명 기록 · 평가 상세에 반영');
    }

    /* ===== 정기평가 — 유해위험요인 설문조사표 작성본 제출 =====
     * 부서가 정기평가에서 지는 몫이 여기서 끝난다. 제출하면 주관부서 화면
     * (rsk-list 부서별 보고서)에 그대로 뜨고, 이력에 '누가 언제' 가 남는다. */
    var RPT = null;   /* {aid, deptId, files:[]} */
    function openReport(aid, deptId, ev) {
        if (ev) { ev.preventDefault(); ev.stopPropagation(); }
        if (!canAct()) { toast('이 부서의 담당자만 제출할 수 있습니다.'); return; }
        var a = D().assessmentOf(aid); if (!a) return;
        var dp = (a.depts || []).filter(function (x) { return x.deptId === deptId; })[0];
        if (!dp) return;
        if (submitBlock(a)) { toast(submitBlock(a)); return; }
        if (!RPT || RPT.aid !== aid || RPT.deptId !== deptId) RPT = { aid: aid, deptId: deptId, files: [] };
        renderReport();
    }
    /* 제출을 받는 때 — 설문조사표 요청 뒤 · 보고서 등록 전 (rsk-list 와 같은 판정) */
    function submitBlock(a) {
        if (!a) return '평가를 찾지 못했습니다.';
        if (D().surveyRequested && !D().surveyRequested(a)) return '아직 설문조사표 요청이 오지 않았습니다.';
        if (a.status === 'COMPLETED' || ((a.review && a.review.stage) || 'NONE') !== 'NONE') return '보고서가 등록되어 제출본을 더 이상 바꿀 수 없습니다.';
        return '';
    }
    function renderReport() {
        var a = D().assessmentOf(RPT.aid); if (!a) return;
        var dp = (a.depts || []).filter(function (x) { return x.deptId === RPT.deptId; })[0];
        var form = dp.surveyFile || (a.files && a.files.surveyAll) || '';
        var picked = RPT.files.map(function (f, n) {
            return '<li><span class="mw-rpt-name">' + esc(f.name) + '</span>' +
                '<button type="button" class="mw-rpt-del" aria-label="' + esc(f.name) + ' 제외"' +
                ' onclick="MYWORK.delReport(' + n + ')">×</button></li>';
        }).join('');
        V().openModal('유해위험요인 설문조사표 제출 — ' + esc(D().deptName(RPT.deptId)),
            '<p class="mw-rpt-lead">' + esc(a.title) +
                (dp.inspectDate ? ' · 점검일 <b>' + esc(dp.inspectDate) + '</b>' : '') +
                (a.surveyDue ? ' · 제출 기한 <b>' + esc(a.surveyDue) + '</b>' : '') + '</p>' +
            '<div class="mw-rpt-step"><span class="mw-rpt-no">1</span>' +
                '<div><b>양식 받기</b>' +
                    (form
                        ? '<div><button type="button" class="btn btn-outline btn-sm" onclick="MYWORK.dlForm(\'' +
                              esc(form).replace(/'/g, "&#39;") + '\')">📥 ' + esc(form) + '</button></div>'
                        : '<p class="file-hint">배포된 양식이 없습니다 — 재난안전과에 문의하세요.</p>') +
                '</div></div>' +
            '<div class="mw-rpt-step"><span class="mw-rpt-no">2</span>' +
                '<div style="flex:1;min-width:0;"><b>작성본 제출</b>' +
                    (picked ? '<ul class="mw-rpt-list">' + picked + '</ul>' : '') +
                    V().uploadDrop('<b>작성한 설문조사표</b> <span style="font-size:var(--fs-12);color:var(--text-gray);">클릭 또는 끌어놓기</span>',
                        null, { pick: 'MYWORK.onPickReport', hint: true, style: 'padding:12px;' }) +
                    (dp.reportFile ? '<p class="file-hint">현재 제출본 <b>' + esc(dp.reportFile) + '</b>' +
                        (dp.reportAt ? ' (' + esc(dp.reportAt) + (dp.reportBy ? ' · ' + esc(dp.reportBy) : '') + ')' : '') +
                        ' — 새 파일을 올리면 교체됩니다.</p>' : '') +
                '</div></div>',
            '<button type="button" class="btn btn-secondary" onclick="DYV2.closeModal()">취소</button>' +
            '<button type="button" class="btn btn-primary" onclick="MYWORK.doReport()">제출</button>');
    }
    /* 이 세션에 재난안전과가 올린 양식이면 실제로 내려받는다(위험성평가 화면 [지금 제출하기]와 같은 창·같은 동작) */
    function dlForm(name) { if (D().downloadFile && D().downloadFile(name)) return; V().notReady('설문조사표 내려받기', '서식 파일 등록'); }
    function onPickReport(files) { RPT.files = files.slice(0, 1); renderReport(); }
    function delReport(n) { RPT.files.splice(n, 1); renderReport(); }
    /* 예시 파일명 — 무대에서 OS 파일 대화상자를 여는 건 느리고 위험하다
       (발표자의 개인 파일 목록이 그대로 노출된다). 개선 후 '사진'과 달리 작성본은
       파일 자체가 증빙이 아니라 제출 사실이 증빙이라 이름만으로도 흐름이 성립한다.
       단계별 안내 3단계의 [예시 파일명 넣기] 가 부른다. */
    function pickReportDemo() {
        if (!RPT) return;
        var a = D().assessmentOf(RPT.aid);
        var form = (a && ((a.depts || []).filter(function (x) { return x.deptId === RPT.deptId; })[0] || {}).surveyFile)
            || (a && a.files && a.files.surveyAll) || '유해위험요인설문조사표.hwpx';
        RPT.files = [{ name: D().deptName(RPT.deptId) + '_' + form.replace(/^.*_/, '') }];
        renderReport();
    }
    function doReport() {
        if (!RPT) return;
        var ra = D().assessmentOf(RPT.aid);
        if (submitBlock(ra)) { toast(submitBlock(ra)); return; }
        if (!RPT.files.length) { toast('작성한 설문조사표 파일을 선택하세요.'); return; }
        var p = global.DYROLE && global.DYROLE.current ? global.DYROLE.current() : null;
        var who = p ? (D().deptName(RPT.deptId) + ' · ' + p.name) : (D().deptName(RPT.deptId) + ' 담당자');
        D().setDeptReport(RPT.aid, RPT.deptId, RPT.files[0].name, who);
        RPT = null;
        V().closeModal(); toast('설문조사표를 제출했습니다 — 재난안전과에 전달됩니다'); render();
    }

    /* ================= init ================= */
    function init(mountId) {
        state.mount = document.getElementById(mountId);
        if (!state.mount) return;
        var q = new URLSearchParams(location.search);
        var pre = q.get('dept'); if (pre) state.deptId = pre;
        var fc = q.get('cat'); if (fc && CATS[fc]) state.fCat = fc;
        var dv = q.get('due');
        if (dv === 'over') state.fStatus = 'overdue';
        else if (dv === 'today') state.fStatus = 'today';
        else if (dv === 'week') state.fStatus = 'week';
        var vw = q.get('view');
        if (vw === 'pub' || vw === 'done') state.view = vw;
        render();
    }

    /* 배정 — WKASSIGN 공유 패널을 연다. 여기서 배정 UI 를 다시 그리지 않는다. */
    function wkAssign(issueId, deptId) {
        if (!global.WKASSIGN) return;
        global.WKASSIGN.open(issueId, deptId, render);
    }
    function wkClaim(issueId, deptId) {
        if (!global.WKASSIGN) return;
        global.WKASSIGN.claimAt(issueId, deptId, render);
    }

    /* 부서 관점 할 일 — 대시보드가 내 할일과 **같은 원본**으로 세게 한다(2026-11-13).
       opts.deptView: 배정된 사람과 무관하게 그 부서 업무 전체(관리감독자·군수 관점). */
    function itemsFor(deptId, opts) {
        var prev = state.deptId, prevView = state.deptView, prevMap = state.wkMap;
        state.deptId = deptId; state.deptView = !!(opts && opts.deptView); state.wkMap = {};
        try { return collectItems(); } catch (e) { return []; }
        finally { state.deptId = prev; state.deptView = prevView; state.wkMap = prevMap; }
    }

    global.MYWORK = {
        itemsFor: itemsFor, CATS: CATS,
        wkAssign: wkAssign, wkClaim: wkClaim,
        onPickAfter: onPickAfter, delAfter: delAfter, pickAfterDemo: pickAfterDemo,
        onPickBefore: onPickBefore, delBefore: delBefore, pickBeforeDemo: pickBeforeDemo,
        openReport: openReport, onPickReport: onPickReport, delReport: delReport, doReport: doReport, dlForm: dlForm,
        pickReportDemo: pickReportDemo,
        openDone: openDone, toggleDoneMore: toggleDoneMore,
        init: init, setDept: setDept, setView: setView,
        setStatus: setStatus, setCat: setCat, setSort: setSort, sync: sync,
        setPubType: setPubType, setPubStatus: setPubStatus, kpiFilter: kpiFilter,
        go: go, cardAttach: cardAttach,
        openAttach: openAttach, pickFile: pickFile, removeFile: removeFile, submitAttach: submitAttach,
        toggleRespond: toggleRespond, setRespReason: setRespReason, setRespDue: setRespDue, submitRespond: submitRespond,
        complete: complete, completeFrom: completeFrom, doComplete: doComplete
    };
})(window);
