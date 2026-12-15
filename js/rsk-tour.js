/* =====================================================================
   rsk-tour.js · 정기 위험성평가 단계별 안내 (전역 RSKTOUR)

   엔진은 js/tour-core.js(DYTOUR) 와 공유한다 — 이 파일은 **단계 정의**만 한다.
   생성부터 온나라 이관까지 9단계. 주관부서(박안전)와 부서 담당자를 오가는
   흐름이라 단계마다 요구 페르소나를 선언하고, 투어가 전환까지 처리한다.

   로드 순서: layout.js → common.js → rsk-data.js → 화면 모듈 → tour-core.js → rsk-tour.js
   ===================================================================== */
(function (global) {
    'use strict';

    var V = function () { return global.DYV2; };
    var D = function () { return global.DYRSK; };
    function toast(m) { V().toast(m); }

    var OWNER_P = 'staff';                    /* 박안전 — 재난안전과 담당자(주관부서) */
    /* 부서 담당자 페르소나가 있는 부서만 시연 대상이 될 수 있다
       (관리감독자 페르소나는 canAct()=false 라 제출·완료를 못 한다) */
    var DEPT_PERSONA = { water: 'wat', env: 'envst', safety: 'staff' };
    var PREF_DEPT = ['water', 'env'];

    function year() { return +String(V().today()).slice(0, 4); }
    /* 정기평가는 반기마다 한 건 — 안내는 기준일의 반기 평가를 따라간다(2026-12-15) */
    function half() { return +String(V().today()).slice(5, 7) > 6 ? 'H2' : 'H1'; }
    function A() { var l = D().assessments(year(), half()) || []; return l[0] || null; }

    /* 시연 대상 부서 — 하드코딩하지 않고 **실제 대상 부서에서 고른다**.
       발표자가 마법사에서 물순환사업소를 안 골랐어도 투어가 죽지 않아야 한다.
       ★ 부서 담당자로 접속했으면 **그 사람의 부서를 먼저** 본다 —
         '내 역할' 관점에서 남의 부서를 따라가면 그건 내 역할이 아니다. */
    function demoDept() {
        var a = A();
        var me = global.DYROLE && global.DYROLE.current ? global.DYROLE.current() : null;
        var mine = (me && me.tier === 'staff' && me.deptId !== 'safety' && DEPT_PERSONA[me.deptId]) ? me.deptId : '';
        if (!a) return mine || 'water';
        var ids = (a.depts || []).map(function (d) { return d.deptId; });
        if (mine && ids.indexOf(mine) >= 0) return mine;
        if (mine) return mine;   /* 대상 부서가 아니어도 내 부서를 가리킨다 — 그래야 '대상 아님'을 정직하게 말한다 */
        for (var i = 0; i < PREF_DEPT.length; i++) { if (ids.indexOf(PREF_DEPT[i]) >= 0) return PREF_DEPT[i]; }
        for (var j = 0; j < ids.length; j++) { if (DEPT_PERSONA[ids[j]]) return ids[j]; }
        return ids[0] || 'water';
    }
    /* 내 부서가 그 해 평가 대상인가 — 아니면 3·6단계 자체가 없다 */
    function deptListed() {
        var a = A(); if (!a) return false;
        var id = demoDept();
        return (a.depts || []).some(function (x) { return x.deptId === id; });
    }
    function deptPersona() { return DEPT_PERSONA[demoDept()] || OWNER_P; }
    function deptNm() { return D().deptName(demoDept()); }
    function dp() {
        var a = A(); if (!a) return null;
        var id = demoDept();
        return (a.depts || []).filter(function (x) { return x.deptId === id; })[0] || null;
    }
    function imps() { var a = A(); return a ? D().improvementsFor(a.id, demoDept()) : []; }
    function doc() { var a = A(); return a ? D().latestDoc('A|' + a.id) : null; }

    function ownerP() { return OWNER_P; }
    /* 받침에 맞는 조사 (DYTOUR 가 노출) */
    function jo(w, a, b) { return global.DYTOUR ? global.DYTOUR.josa(w, a, b) : a; }

    var STEPS = [
        {
            key: 'create', label: '생성', page: 'rsk-list.html',
            persona: ownerP, href: function () { return 'rsk-list.html'; },
            selector: '[data-tour="rsk-create"]',
            title: '정기평가 생성',
            where: '화면 오른쪽 위 <b>[＋ 정기평가 생성]</b>',
            clickPath: [
                '[＋ 정기평가 생성] — 마법사가 열립니다',
                'STEP1 조직도에서 대상 부서 선택 — 연습은 한 곳만 남기세요',
                'STEP2 설문 제출 기한 · 점검일자 [일괄 적용] → [생성]'
            ],
            desc: '대상 부서와 부서별 점검일자, 설문 제출 기한을 정합니다. 생성만으로는 부서에 아무것도 가지 않습니다 — 점검일과 기한은 다음 단계의 설문조사표 요청에 실려 갑니다.',
            script: '반기마다 정기 위험성평가를 시스템에서 한 건으로 엽니다(상반기·하반기 절차는 같습니다). 종전에는 부서별로 공문과 엑셀을 따로 돌렸습니다.',
            modalGuide: '대상 부서가 많으면 뒤에서 <b>결과 공문 기안 조건(전 부서 확인 완료)</b>을 채우느라 끝까지 가지 못합니다. 한 곳만 남기세요.',
            modalAction: { label: '연습용으로 물순환사업소만 선택', fn: 'RSKTOUR.pickDemoDept()' },
            actionLabel: '정기평가 생성 열기',
            action: function () { global.RSKLIST.openWizard(); },
            done: function () { return !!A(); },
            note: function () { var a = A(); return a ? '대상 부서 ' + (a.depts || []).length + '개' : '미생성'; }
        },
        {
            key: 'survey', label: '설문 요청', page: 'rsk-list.html',
            persona: ownerP, href: function () { return 'rsk-list.html'; },
            selector: '[data-tour="rsk-survey"]',
            title: '설문조사표 양식 · 설문조사표 요청',
            where: '요약 카드의 <b>[＋ 첨부]</b> → <b>[설문조사표 요청 보내기 →]</b>',
            clickPath: [
                '요약 카드의 [＋ 첨부]로 공통 양식을 붙입니다',
                '[설문조사표 요청 보내기 →] — 대상 부서·점검일·받는 사람을 확인합니다',
                '[요청 보내기] — 이 순간 대상 부서에 제출 요청이 갑니다'
            ],
            desc: '양식을 붙이는 것만으로는 부서에 아무것도 가지 않습니다. [요청 보내기]를 누르는 순간 부서 할 일과 알림이 생깁니다. 공문은 보내지 않습니다.',
            script: '공문 없이 시스템 요청만 나갑니다 — 부서 내 할일에 설문조사표 제출이 바로 뜹니다. 온나라 공문은 평가를 마친 뒤 결과 공문 한 번입니다.',
            modalGuide: '받는 부서와 점검일을 확인하고 <b>[요청 보내기]</b>를 누르세요. 보낸 뒤에는 양식을 바꿀 수 없습니다.',
            actionLabel: '설문조사표 요청 열기',
            action: function () {
                var a = A(); if (!a) return;
                var p = D().surveyProgress(a.id);
                if (!p.total || p.done < p.total) { global.RSKLIST.openSurveyAll(); return; }
                global.RSKLIST.openSurveyReq();
            },
            done: function () { var a = A(); return !!a && (D().surveyRequested(a) || (D().surveySkipped && D().surveySkipped(a))); },
            note: function () {
                var a = A(); if (!a) return '평가 생성 후';
                if (D().surveyRequested(a)) return '요청 ' + a.surveyReq.at + ' · 기한 ' + (a.surveyDue || '-');
                if (D().surveySkipped && D().surveySkipped(a)) return '설문 단계 없음 — 외부 용역으로 이미 실시한 평가';
                var p = D().surveyProgress(a.id);
                return '양식 적용 ' + p.done + ' / ' + p.total + ' · 요청 전';
            }
        },
        {
            /* 2026-08-11 — 제출을 위험성평가 화면 안으로 옮겼다('내 할일' 의존 제거).
               투어도 같은 자리를 가리켜야 한다. */
            key: 'submit', label: '부서제출', page: 'rsk-list.html',
            persona: deptPersona, scopeDept: demoDept,
            href: function () { return 'rsk-list.html'; },
            selector: '[data-tour="rsk-submit"]',
            title: '부서가 설문조사표를 작성해 제출',
            where: '<b>내 부서 진행 상황</b> 1단계의 <b>[지금 제출하기]</b>',
            clickPath: [
                '1단계의 [지금 제출하기] — 제출 모달이 열립니다',
                '배포된 양식을 내려받고, 작성본을 올린 뒤 [첨부]'
            ],
            desc: '설문 제출 기한까지 부서가 작성본을 올립니다. 여기서부터 부서 담당자 관점입니다.',
            script: '요청을 받은 부서는 이 화면(또는 내 할일)에서 바로 제출합니다. 제출 시각과 제출자가 그대로 이력에 남습니다.',
            /* 이 모달은 형제 단계(2·4)와 달리 파일명 입력이 아니라 **실제 파일 입력**이라
               "파일명을 그대로 두고 [제출]" 이 거짓이었다 — 그대로 누르면 막힌다.
               무대에서 OS 파일 대화상자를 여는 건 느리고 발표자 개인 파일이 노출되므로
               1단계 pickDemoDept() 와 같은 방식으로 시연용 이름을 넣어 준다. */
            modalGuide: '배포된 <b>양식</b>을 내려받는 것까지 보여준 뒤, 파일을 고르고 <b>[첨부]</b>를 누르세요 — 파일명은 이미 채워져 있습니다.',
            actionLabel: '설문조사표 제출 열기',
            /* **화면과 같은 경로를 쓴다** — 이 단계의 페이지는 rsk-list 이고 화면의
               [지금 제출하기]가 RSKLIST.openMySubmit() 이다. 종전에는 MYWORK.openReport()
               를 불렀는데, 그 함수의 권한 판정은 내 할일 화면의 부서 필터(state.deptId)를
               보므로 rsk-list 에서는 값이 비어 **'이 부서의 담당자만 제출할 수 있습니다'로
               막혔다**. 투어가 여는 모달과 화면이 여는 모달이 다르면 안내도 어긋난다. */
            action: function () {
                var a = A(); if (!a) { toast('먼저 1단계에서 정기평가를 생성하세요.'); return; }
                if (!global.RSKLIST || !global.RSKLIST.openMySubmit) { location.href = this.href(); return; }
                global.RSKLIST.openMySubmit();
            },
            /* 보고서가 등록되면 설문 제출은 마감된다 — 못 낸 부서도 이 단계는 더 할 수 없으므로 끝난 것으로 센다.
               종전에는 «제출 파일 있음»만 봐서 마감된 부서의 진행이 영영 0 으로 남았다(2026-11-16 사용성 검증). */
            done: function () {
                var d = dp(); if (d && d.reportFile) return true;
                var a = A(); return !!(a && a.review && a.review.stage && a.review.stage !== 'NONE');
            },
            note: function () {
                var a = A(); if (!a) return '평가 생성 후';
                if (!deptListed()) return deptNm() + jo(deptNm(), '은 ', '는 ') + a.year + '년 평가 대상 부서가 아닙니다';
                var p = D().deptReportProgress(a);
                var d = dp();
                if (!(d && d.reportFile) && a.review && a.review.stage && a.review.stage !== 'NONE') return deptNm() + ' 미제출 · 마감(보고서 등록)';
                return '제출 ' + p.done + ' / ' + p.total + (d && d.reportFile ? ' · ' + deptNm() + ' 제출 완료' : '');
            }
        },
        {
            key: 'review', label: '보고서', page: 'rsk-list.html',
            persona: ownerP, href: function () { return 'rsk-list.html'; },
            selector: '[data-tour="rsk-report"]',
            title: '용역 보고서 · 조치기한',
            where: '용역업체 보고서 카드의 <b>[＋ 통합 보고서 첨부]</b>',
            clickPath: [
                '[＋ 통합 보고서 첨부] — 통합 보고서를 고릅니다',
                '조치기한을 넣고 [일괄 적용] (부서마다 다르면 표에서 고칩니다)',
                '[첨부] — 다음은 조치를 요청할 부서를 고르는 표입니다'
            ],
            desc: '보고서를 올리면서 기한을 함께 정합니다. 유해위험요인·조치 내용은 재난안전과가 적지 않습니다 — 부서가 보고서를 보고 직접 입력합니다.',
            script: '종전에는 재난안전과가 보고서를 읽어 부서별 조치를 대신 적었습니다. 이제 기한만 정하고, 무엇을 할지는 그 부서가 씁니다.',
            modalGuide: '파일을 고르고 <b>조치기한</b>을 일괄 적용한 뒤 <b>[첨부]</b>를 누르세요.',
            actionLabel: '보고서 첨부 열기',
            action: function () { global.RSKLIST.uploadReport(); },
            done: function () { var a = A(); var st = a && a.review && a.review.stage; return st === 'REVIEW' || st === 'DELIVERED'; },
            note: function () {
                var a = A(); if (!a) return '평가 생성 후';
                var st = a.review && a.review.stage;
                return st === 'DELIVERED' ? '조치 요청 완료' : st === 'REVIEW' ? '보고서·기한 등록 · 요청 전' : '보고서 미첨부';
            }
        },
        {
            key: 'deliver', label: '조치 요청', page: 'rsk-list.html',
            persona: ownerP, href: function () { return 'rsk-list.html'; },
            selector: '[data-tour="rsk-deliver"]',
            title: '개선 필요 부서 선택 · 조치 요청',
            where: '부서별 조치 표 제목 줄의 <b>[조치 요청 →]</b>',
            clickPath: [
                '«요청» 열에서 개선이 필요한 부서만 체크합니다 — 고르지 않은 부서는 «지적사항 없음»으로 완료됩니다',
                '[조치 요청 →] — 고른 부서·조치기한·받는 사람을 확인합니다',
                '[요청 보내기] — 고른 부서에 개선조치 작성 요청이 갑니다'
            ],
            desc: '보낸 순간 고른 부서의 내 할일에 «부서별 개선조치 작성»이 뜹니다. 부서는 이 화면에서 보고서를 내려받습니다.',
            script: '공문 없이 기한이 붙은 부서 할 일로 바로 이어집니다.',
            modalGuide: '고른 부서와 조치기한을 확인하고 <b>[요청 보내기]</b>를 누르세요.',
            actionLabel: '조치 요청 열기',
            action: function () { global.RSKLIST.openActionReq(); },
            done: function () { var a = A(); return !!(a && a.review && a.review.stage === 'DELIVERED'); },
            note: function () {
                var a = A(); if (!a) return '평가 생성 후';
                return a.actionReq ? '요청 ' + a.actionReq.depts.length + '개 부서 · ' + a.actionReq.at : '조치 요청 전';
            }
        },
        {
            /* 완료 처리는 **이 화면 안에서** 한다 (2026-08-14 발주처 지시) — 개선조치는
               독립 메뉴가 아니므로 rsk-imp 대장·상세로 투어가 나가지 않는다.
               [개선조치 완료 처리] → 부서 상세(IMPCARD) 카드의 [완료 처리] 가 그 경로다. */
            key: 'complete', label: '조치완료', page: 'rsk-list.html',
            persona: deptPersona, scopeDept: demoDept,
            href: function () { return 'rsk-list.html'; },
            selector: '[data-tour="rsk-complete"]',
            title: '부서가 작성표를 쓰고 → 완료',
            /* 앵커가 둘이다 — 작성 중에는 작성표의 [＋ 행 추가], 입력 완료 뒤에는 «내 부서 진행 상황»의 [개선조치 완료 처리]
               (둘은 동시에 화면에 없다). 종전에는 [＋ 행 추가]만 가리켜 입력 완료 뒤 «화면에 없는 요소»가 됐다. */
            where: '작성 중에는 우리 부서 작성표의 <b>[＋ 행 추가]</b> · 입력 완료 뒤에는 «내 부서 진행 상황»의 <b>[개선조치 완료 처리]</b>',
            clickPath: [
                '블록 위 통합 보고서를 열어 우리 부서 해당 내용을 확인합니다',
                '[＋ 행 추가]로 유해위험요인·개선조치를 적고, 다 적으면 [입력 완료] — 둘 다 적은 줄이 개선조치가 됩니다',
                '조치를 마친 건은 [개선조치 완료 처리] → 카드의 [완료 처리]에서 개선 후 사진과 서명을 올립니다 (못 마치면 [담당자 지정 · 기한 연장])'
            ],
            desc: '무엇을 할지는 부서가 보고서를 보고 같은 작성표에 직접 적습니다. [입력 완료]를 누르면 유해위험요인·개선조치를 둘 다 적은 줄이 개선조치가 됩니다.',
            script: '증빙이 붙은 완료만 인정합니다. 이 사진이 그대로 뒤에서 만들 결과 공문의 근거가 됩니다.',
            modalGuide: '완료 처리는 <b>사진과 서명이 모두 있어야</b> 저장됩니다.',
            /* 무대에서 OS 파일 대화상자를 열지 않기 위한 시연 수단이다(3단계와 같은 이유).
               실제 파일 입력란은 그대로 두므로 증빙 요건을 낮추는 것이 아니다.
               완료 모달을 그리는 주체가 MYWORK 이므로 그쪽 도우미를 쓴다. */
            /* when — 이 필드가 있는 모달에서만 버튼을 낸다. 앞서 열리는 조치 상세 카드에는
               대상 행(cmplId)이 정해지지 않아, 거기서 누르면 어느 건의 사진인지 알 수 없다. */
            modalAction: { label: '예시 사진 넣기', fn: 'MYWORK.pickAfterDemo()', when: '#mw-cmpl-desc' },
            actionLabel: '개선조치 작성·완료 열기',
            action: function () {
                var a = A(), d = dp();
                if (!global.RSKLIST || !a) return;
                if (d && d.request && !d.inputDone) { location.href = D().asmtHref(a); return; }   /* 작성표는 화면에 있다 */
                global.RSKLIST.openDept(demoDept());
            },
            done: function () {
                var d = dp(); if (!d || !d.deliveredAt) return false;
                if (!d.request) return true;   /* 지적사항 없음 — 이 부서는 할 일이 없다 */
                var ms = imps();
                return !!d.inputDone && ms.every(function (m) { return m.status === 'DONE'; });
            },
            note: function () {
                var a = A();
                if (a && !deptListed()) return deptNm() + jo(deptNm(), '은 ', '는 ') + a.year + '년 평가 대상 부서가 아닙니다';
                var d = dp(); if (!d || !d.deliveredAt) return '조치 요청 대기';
                if (!d.request) return deptNm() + ' — 지적사항 없음';
                var ms = imps();
                var n = ms.filter(function (m) { return m.status === 'DONE'; }).length;
                return deptNm() + (d.inputDone ? ' 개선조치 ' + ms.length + '건 · 완료 ' + n + '건' : ' 작성 중');
            }
        },
        {
            key: 'confirm', label: '완료확인', page: 'rsk-list.html',
            persona: ownerP, href: function () { return 'rsk-list.html'; },
            selector: '[data-tour="rsk-confirm"]',
            title: '주관부서가 증빙을 열어 보고 확인',
            where: '표 위 노란 띠의 <b>[확인 대기 건만 보기 →]</b>',
            clickPath: [
                '[확인 대기 건만 보기 →]',
                '개선 전·후 사진을 열어 봅니다',
                '[열람했습니다] 체크 → [확인] (문제가 있으면 사유를 적어 [반려])'
            ],
            desc: '부서가 완료를 눌렀다고 끝이 아닙니다. 증빙을 확인해야 결과 공문을 기안할 수 있습니다.',
            script: '여기가 종전에 비어 있던 자리입니다 — 아무도 확인하지 않고 평가가 끝나던 구멍을 메웠습니다.',
            modalGuide: '사진을 열어 본 뒤 <b>열람했습니다</b>를 체크해야 <b>[확인]</b>이 열립니다.',
            actionLabel: '확인 대기 건 열기',
            action: function () { global.RSKLIST.openConfirmQueue(); },
            done: function () { var a = A(); return !!a && D().docReady(a.id); },
            note: function () {
                var a = A(); if (!a) return '조치 요청 후';
                var c = D().confirmCount(a.id);
                if (!c.total) return '확인할 개선조치 없음';
                return '확인 ' + c.ok + ' / ' + c.total +
                    (c.wait ? ' · 대기 ' + c.wait : '') + (c.returned ? ' · 반려 ' + c.returned : '');
            }
        },
        {
            key: 'draft', label: '공문', page: 'rsk-list.html',
            persona: ownerP, href: function () { return 'rsk-list.html'; },
            selector: '[data-tour="rsk-doc"]',
            title: '결과 공문 기안 → 미리보기 → 온나라로 보내기',
            where: '<b>결과 공문</b> 띠의 <b>[결과 공문 기안]</b>',
            clickPath: [
                '[결과 공문 기안] — 전 건 확인이 끝나야 활성화됩니다',
                '제목·수신·본문을 직접 입력합니다 (자동 생성하지 않습니다)',
                '[문서 미리보기 →] 로 넘어가면 그 화면에 [온나라로 보내기]가 있습니다'
            ],
            desc: '이 평가에서 온나라로 가는 공문은 이것 한 번입니다. 본문을 쓰고 확인된 조치 결과를 붙임으로 엮어 온나라 연계기안함으로 보냅니다. 검토·결재는 담당자가 온나라에서 지정합니다.',
            script: '시스템이 하는 일은 여기까지입니다 — 양식을 갖추고 붙임을 엮어 온나라로 넘기는 것. 결재는 온나라에서 이뤄집니다.',
            modalGuide: '본문은 <b>직접 타이핑</b>합니다. 시스템은 붙임을 엮고 수치를 세어 ‘삽입’ 칩으로 건네줄 뿐입니다.',
            actionLabel: '결과 공문 기안 열기',
            action: function () {
                var a = A(); if (!a) return;
                if (!D().docReady(a.id)) { toast('전 건 확인이 끝나야 기안할 수 있습니다 (7단계).'); return; }
                global.DYRSKDOC.open(a.id);
            },
            done: function () { return !!doc(); },
            note: function () { var d = doc(); return d ? d.no + ' · ' + d.status : '보내기 전'; }
        },
        {
            key: 'receive', label: '결재회신', page: 'rsk-list.html',
            persona: ownerP, href: function () { return 'rsk-list.html'; },
            selector: '[data-tour="rsk-doc"]',
            title: '온나라 결재 결과 수신',
            where: '<b>결과 공문</b> 띠의 <b>[결재 상태]</b>',
            clickPath: [
                '[결재 상태]',
                '[결재 완료]·[반려]·[반송] — 연계 적용 후에는 온나라가 결과를 보내옵니다'
            ],
            desc: '우리 시스템은 온나라 기안함에 넣고 결재 결과를 받아오기만 합니다. 반려·반송되면 같은 평가에서 다시 보냅니다.',
            script: '온나라 연동은 아직 적용 전입니다. 그때까지는 파일 내려받기와 수동 결과 기록을 사용합니다.',
            actionLabel: '결재 상태 열기',
            action: function () {
                var a = A(); if (!a) return;
                if (!doc()) { toast('먼저 8단계에서 결과 공문을 온나라로 보내세요.'); return; }
                global.DYRSKDOC.openStatus(a.id);
            },
            done: function () { var d = doc(); return !!d && d.status === '결재완료'; },
            note: function () { var d = doc(); return d ? '현재 ' + d.status : '기안 후'; }
        }
    ];

    var T = global.DYTOUR.define({
        key: 'rsk', ns: 'RSKTOUR', skey: 'dy-tour-rsk-v1', steps: STEPS, ownerPersona: 'staff', pageLabels: { 'rsk-list.html': '정기 위험성평가', 'my-work.html': '내 할일' },
        kicker: function () { return year() + ' ' + D().HALF_LABEL[half()] + ' 정기 위험성평가'; },
        flowTitle: function () { return year() + '년 ' + D().HALF_LABEL[half()] + ' 정기 위험성평가 — 전체 흐름 ' + STEPS.length + '단계'; },
        flowNote: function () {
            var R = global.DYROLE;
            if (R && R.inScope && !R.inScope(demoDept())) {
                return '대상 부서가 <b>조회 범위 밖</b>이라 부서 단계의 진행은 표시하지 않습니다. ' +
                    '소속 부서 몫만 보려면 그 부서 담당자 관점으로 접속하세요.';
            }
            return '대상 부서는 <b>' + V().esc(deptNm()) + '</b> 기준입니다. ' +
                '대상 부서가 많으면 결과 공문 기안 조건(전 부서 확인 완료)을 채우느라 끝까지 가지 못하니, ' +
                '생성 단계에서 한 곳만 고르세요.';
        },
        barTitle: function () { return '정기 위험성평가는 이렇게 진행합니다 — ' + STEPS.length + '걸음'; },
        barDesc: function () {
            return '생성 → 설문조사표 요청 → 부서 제출 → 보고서·조치기한 → 조치 요청 → 부서 입력·완료 → 완료 확인 → 결과 공문(온나라 한 번) → 결재 회신. ' +
                '가이드가 <b>어디를 누를지</b> 짚어 줍니다.';
        }
    });

    /* 1단계 모달 도우미 — 마법사 부서 선택을 시연용으로 한 곳만 남긴다 */
    T.pickDemoDept = function () {
        var sel = global.RSKLIST && global.RSKLIST.wizSelDepts ? global.RSKLIST.wizSelDepts() : null;
        if (!sel) { toast('부서 선택 단계에서만 쓸 수 있습니다.'); return; }
        Object.keys(sel).forEach(function (k) { delete sel[k]; });
        sel.water = true;
        if (global.ORGPICK && global.ORGPICK.refreshDepts) global.ORGPICK.refreshDepts('rl-w-orgtree');
        toast(D().deptName('water') + ' 한 곳만 선택했습니다.');
    };

    global.RSKTOUR = T;
})(window);
