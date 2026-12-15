/* =====================================================================
   sh-data.js · 산업보건관리 도메인 데이터·세션 스토어 (DYSH)
   ---------------------------------------------------------------------
   안전보건관리책임자 법정 직무(산안법 §15) 중 위탁용역으로 수행되는
   ① 작업환경측정  ② 건강검진(일반·특수) 의 계획·실시·증빙·후속조치를 관리.
   완료 결과·증빙은 인력평가(안전보건관리책임자 평가) 항목에 자동 연계된다.

   · 백엔드 없는 정적 구성 — sessionStorage 로 화면 간 상태 유지.
   · 공용 상태 모델: 완료 / 미완료 / 보완 필요 / 기한 초과 (effWorkEnv·effHealth)
   · 전역: DYSH.*  (js/common.js 뒤에 로드 — DYV2.ORG 파생 부서 사용)
   ===================================================================== */
(function (global) {
    'use strict';

    /* v5 — 예시 자료를 2026-11-13 기준 운영 상태로 다시 깔았다(2026 상반기 측정·개선 완료 · 하반기 9~10월
            측정, 개선 진행 1건 · 11월 예정 · 이력은 최신이 위). id 를 WE/HC-2026-10 까지 늘렸다.
       v4 — 작업환경측정 시드를 사업장 관리(DYSITE) 식별값에 연결(siteId·마스터 이름·판정 상태).
            WE-2026-02(하수처리장)의 소관을 물순환사업소로 바로잡았다.
       v3 — 관리 버전 3종(단순/상세/절차)을 단순 첨부형 하나로 확정하면서
            개인별 결과(persons)·절차 진행 상태(proc)·열람권한(privacy) 시드를 걷어냈다.
       시드 스키마·값이 바뀌면 키를 올린다 — 안 올리면 옛 브라우저의 스토어가 살아남아
       화면과 시드가 조용히 갈린다. */
    /* v6 — 결과 안내 공문(weDocs)·노출기준 초과(exceed)·노동관서 제출일·결과보고서 파일 이름(reportFiles)·
            등록 주체(regBy)를 더했다(기획-작업환경측정-첨부·공문흐름-20261116-v2). */
    /* v7 — 건강검진도 결과 안내 공문(hcDocs)·결과보고서 파일 이름(reportFiles)·등록 주체(regBy)를 더했다
            (작업환경측정과 같은 «결과 등록 → 결과 안내 공문» 2단계, 2026-11-16). */
    /* v10 — 작업환경측정 결과 안내 공문을 걷고(2026-12-15 임영준 주무관 통화) 계획에 현장 담당자·방문 시간을 더했다.
       v11 — 측정 전 예시 2건에 현장 담당자·방문 시간을 채웠다(같은 날 QA).
       v12 — 건강검진 결과 안내 공문을 걷고 계획에 검진 담당자·검진 시간을 더했다 · 작업공정별 유해인자(procs)를 더했다
             (2026-12-15 2차 통화 — 기획-작업공정별유해인자·MSDS등록·건강검진공문제거-20261215-v1).
       v13 — 건강검진 예시 이력 «결과 통보서 받음» → «결과표 받음»(통보서는 올리지 않는다, 같은 날 통화 점검). */
    var SKEY = 'damyangShV13';
    /* 기준일·기준연도 — DYV2.today() 단일 출처 (시연일 변경은 common.js DEMO_TODAY 한 줄) */
    var TODAY = (global.DYV2 && global.DYV2.today) ? global.DYV2.today() : '2026-11-13';
    var CURYEAR = Number(TODAY.slice(0, 4));

    /* ================= 공용 상태 메타 ================= */
    /* 4개 공용 상태 — 목록/요약/칩에서 동일하게 사용 */
    var STATUS = {
        DONE:       { key: 'DONE',       label: '완료',      tone: 'success' },
        PENDING:    { key: 'PENDING',    label: '미완료',    tone: 'neutral' },
        SUPPLEMENT: { key: 'SUPPLEMENT', label: '보완 필요', tone: 'warning' },
        OVERDUE:    { key: 'OVERDUE',    label: '기한 초과', tone: 'danger' }
    };

    /* ── 공용 인라인 아이콘 (하우스 Lucide 세트 · currentColor · stroke 1.75) ──
       이모지 대신 SVG로 단일 아이콘 세트를 유지한다(layout.js ICON 과 동일 스타일). */
    var ICON_PATHS = {
        file:   '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>',
        image:  '<rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.09-3.09a2 2 0 0 0-2.82 0L6 21"/>',
        lock:   '<rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
        unlock: '<rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/>',
        link:   '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
        alert:  '<path d="m10.29 3.86-8.4 14.74A2 2 0 0 0 3.62 22h16.76a2 2 0 0 0 1.73-3.4L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
        check:  '<path d="m9 12 2 2 4-4"/><circle cx="12" cy="12" r="10"/>'
    };
    function icon(name, size) {
        size = size || 14;
        return '<svg class="sh-ic" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" ' +
            'stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" ' +
            'aria-hidden="true" focusable="false" style="vertical-align:-0.15em;flex:0 0 auto;">' + (ICON_PATHS[name] || '') + '</svg>';
    }

    function daysLeft(dateStr) {
        if (!dateStr) return null;
        return Math.round((new Date(dateStr) - new Date(TODAY)) / 86400000);
    }
    function isPast(dateStr) { var d = daysLeft(dateStr); return d != null && d < 0; }

    /* ================= 스토어 ================= */
    var db = null;

    function seed() {
        /* 작업환경측정 — 반기 1회(년·반기). 대상: 유해인자 노출 사업장/현장.
           result: '적정' | '개선 필요' | null(미측정) */
        /* 작업환경측정 — 사업장은 사업장 관리(DYSITE)의 식별값(siteId)으로 참조한다.
           이름(site)·판정 상태는 계획 생성 시점 스냅샷이라 함께 보존한다(SCR-WEM-001 §4-2).
           구체 작업 위치(약품동·탈수기실·기계실)는 targetBasis 가 갖는다.
           siteId 가 없으면 중복 계획 검사와 사업장 사용중 판정이 이름 대조로 떨어져
           마스터와 한 글자만 달라도 조용히 어긋난다. */
        /* 이력(history)은 **최신이 위**다 — 화면 처리(pushHist)가 unshift 로 쌓으므로 시드도 같은 순서로 둔다.
           예시 자료 기간: 2025 상·하반기(지난 기록) → 2026 상반기(측정·개선 완료) → 2026 하반기(9~10월 측정,
           개선 진행 1건 · 11월 예정 2건). 담당자는 조직도(DYV2.ORG) 실인물만 쓴다. */
        var workenv = [
            /* ── 2026 상반기 ── */
            { id: 'WE-2026-01', year: 2026, half: 'H1', dept: '물순환사업소',
              siteId: 'S01', site: '담양정수장', siteTargetState: '검토 중',
              subject: '소음·분진·염소가스 등 12종', vendor: '(주)한국산업보건환경연구원',
              planned: '2026-05-20', done: '2026-05-22', report: true,
              result: '적정', improveReq: '', improveDue: '', improveDone: false,
              beforePhoto: false, afterPhoto: false, owner: '물순환사업소 · 서담당',
              reason: '', expectedDone: '',
              carcinogen: false, targetBasis: '현업 종사자 · 유해인자 노출(정수처리 약품동)',
              history: [
                { at: '2026-06-10', actor: '서담당', event: '결과보고서 접수 · 결과 「적정」 확인' },
                { at: '2026-05-22', actor: '(주)한국산업보건환경연구원', event: '측정 실시 완료' },
                { at: '2026-04-30', actor: '서담당', event: '측정 계획 수립 · 위탁계약 체결' }
              ] },
            { id: 'WE-2026-02', year: 2026, half: 'H1', dept: '물순환사업소',
              siteId: 'S02', site: '담양하수처리장', siteTargetState: '검토 중',
              subject: '황화수소·분진·소음 등 9종', vendor: '(주)그린환경보건원',
              planned: '2026-05-18', done: '2026-05-25', report: true,
              result: '개선 필요', improveReq: '탈수기실 국소배기장치 성능 저하 — 후드 풍속 기준 미달, 배기설비 보수 및 재측정 필요',
              improveDue: '2026-07-24', improveDone: true,
              improveDoneAt: '2026-07-17', improveResult: '탈수기실 후드 교체·배기덕트 보수 후 재측정 — 후드 풍속 기준 충족',
              beforePhoto: true, afterPhoto: true, owner: '물순환사업소 · 서담당',
              reason: '', expectedDone: '',
              carcinogen: false, targetBasis: '현업 종사자 · 유해인자 노출(하수처리 탈수기실)',
              history: [
                { at: '2026-07-17', actor: '서담당', event: '개선조치 완료 · 탈수기실 후드 교체·배기덕트 보수 후 재측정 기준 충족 · 조치 후 증빙 등록' },
                { at: '2026-07-02', actor: '서담당', event: '국소배기장치 보수 착공(후드·덕트)' },
                { at: '2026-06-05', actor: '서담당', event: '결과보고서 접수 · 결과 「개선 필요」 · 개선기한 2026-07-24 설정' },
                { at: '2026-05-25', actor: '(주)그린환경보건원', event: '측정 실시 완료' },
                { at: '2026-04-28', actor: '서담당', event: '측정 계획 수립 · 위탁계약 체결' }
              ] },
            { id: 'WE-2026-03', year: 2026, half: 'H1', dept: '환경과',
              siteId: 'S07', site: '자원순환센터(재활용선별)', siteTargetState: '검토 중',
              subject: '분진·악취·중금속 등 8종', vendor: '(주)한국산업보건환경연구원',
              planned: '2026-06-16', done: '2026-06-18', report: true,
              result: '적정', improveReq: '', improveDue: '', improveDone: false,
              beforePhoto: false, afterPhoto: false, owner: '환경과 · 정환경',
              reason: '', expectedDone: '',
              carcinogen: true, targetBasis: '현업 종사자 · 발암성 유해인자(결정질 실리카 분진) 노출',
              history: [
                { at: '2026-07-03', actor: '정환경', event: '결과보고서 접수 · 결과 「적정」(분진 노출기준 근접 — 하반기 재확인)' },
                { at: '2026-06-18', actor: '(주)한국산업보건환경연구원', event: '측정 실시 완료' },
                { at: '2026-05-20', actor: '정환경', event: '측정 계획 수립 · 위탁계약 체결(예정일 2026-06-16)' }
              ] },
            { id: 'WE-2026-04', year: 2026, half: 'H1', dept: '건설과',
              siteId: 'S09', site: '도로보수 작업현장(직영보수반)', siteTargetState: '검토 중',
              subject: '소음·진동·분진 등 6종', vendor: '(주)그린환경보건원',
              planned: '2026-06-05', done: '2026-06-26', report: true,
              result: '적정', improveReq: '', improveDue: '', improveDone: false,
              beforePhoto: false, afterPhoto: false, owner: '건설과 · 박현장',
              reason: '위탁업체 일정 지연 및 현장 우천으로 예정일 내 미실시',
              expectedDone: '2026-06-30',
              carcinogen: false, targetBasis: '현업 종사자 · 유해인자 노출(도로보수 현장)',
              history: [
                { at: '2026-07-10', actor: '박현장', event: '결과보고서 접수 · 결과 「적정」 확인' },
                { at: '2026-06-26', actor: '(주)그린환경보건원', event: '측정 실시 완료' },
                { at: '2026-06-08', actor: '박현장', event: '미완료 사유 등록 · 예상완료일 2026-06-30' },
                { at: '2026-05-10', actor: '박현장', event: '측정 계획 수립 · 위탁계약 체결(예정일 2026-06-05)' }
              ] },
            { id: 'WE-2026-05', year: 2026, half: 'H1', dept: '공공시설사업소',
              siteId: 'S04', site: '담양국민체육센터(실내수영장)', siteTargetState: '검토 중',
              subject: '염소가스·습도·소음 등 5종', vendor: '(주)한국산업보건환경연구원',
              planned: '2026-06-10', done: '2026-06-12', report: true,
              result: '개선 필요', improveReq: '염소가스 농도 노출기준 초과 — 자동염소주입기 밀폐 및 배기 개선 필요',
              improveDue: '2026-08-10', improveDone: true, exceed: true, laborSubmittedAt: '2026-08-05',
              improveDoneAt: '2026-07-29', improveResult: '기계실 자동염소주입기 밀폐커버 설치·배기팬 증설 후 재측정 — 노출기준 이내',
              beforePhoto: true, afterPhoto: true, owner: '공공시설사업소 · 한담당',
              reason: '', expectedDone: '',
              carcinogen: false, targetBasis: '현업 종사자 · 유해인자 노출(실내수영장 염소가스)',
              history: [
                { at: '2026-07-29', actor: '한담당', event: '개선조치 완료 · 염소주입기 밀폐커버 설치·배기팬 증설 후 재측정 노출기준 이내 · 조치 후 증빙 등록' },
                { at: '2026-06-18', actor: '한담당', event: '결과보고서 접수 · 결과 「개선 필요」 · 개선기한 2026-08-10 설정' },
                { at: '2026-06-12', actor: '(주)한국산업보건환경연구원', event: '측정 실시 완료' },
                { at: '2026-05-15', actor: '한담당', event: '측정 계획 수립 · 위탁계약 체결' }
              ] },
            /* ── 2026 하반기 ── */
            { id: 'WE-2026-06', year: 2026, half: 'H2', dept: '물순환사업소',
              siteId: 'S01', site: '담양정수장', siteTargetState: '검토 중',
              subject: '소음·분진·염소가스 등 12종', vendor: '(주)한국산업보건환경연구원',
              planned: '2026-09-15', done: '2026-09-16', report: true,
              result: '적정', improveReq: '', improveDue: '', improveDone: false,
              beforePhoto: false, afterPhoto: false, owner: '물순환사업소 · 서담당',
              reason: '', expectedDone: '',
              carcinogen: false, targetBasis: '현업 종사자 · 유해인자 노출(정수처리 약품동)',
              history: [
                { at: '2026-10-02', actor: '서담당', event: '결과보고서 접수 · 결과 「적정」 확인' },
                { at: '2026-09-16', actor: '(주)한국산업보건환경연구원', event: '측정 실시 완료' },
                { at: '2026-08-20', actor: '서담당', event: '측정 계획 수립 · 위탁계약 체결(예정일 2026-09-15)' }
              ] },
            { id: 'WE-2026-07', year: 2026, half: 'H2', dept: '물순환사업소',
              siteId: 'S02', site: '담양하수처리장', siteTargetState: '검토 중',
              subject: '황화수소·분진·소음 등 9종', vendor: '(주)그린환경보건원',
              planned: '2026-09-22', done: '2026-09-23', report: true,
              result: '적정', improveReq: '', improveDue: '', improveDone: false,
              beforePhoto: false, afterPhoto: false, owner: '물순환사업소 · 서담당',
              reason: '', expectedDone: '',
              carcinogen: false, targetBasis: '현업 종사자 · 유해인자 노출(하수처리 탈수기실)',
              history: [
                { at: '2026-10-08', actor: '서담당', event: '결과보고서 접수 · 결과 「적정」(상반기 개선 후 탈수기실 기준 충족 유지)' },
                { at: '2026-09-23', actor: '(주)그린환경보건원', event: '측정 실시 완료' },
                { at: '2026-08-21', actor: '서담당', event: '측정 계획 수립 · 위탁계약 체결(예정일 2026-09-22)' }
              ] },
            { id: 'WE-2026-08', year: 2026, half: 'H2', dept: '환경과',
              siteId: 'S07', site: '자원순환센터(재활용선별)', siteTargetState: '검토 중',
              subject: '분진·악취·중금속 등 8종', vendor: '(주)한국산업보건환경연구원',
              planned: '2026-10-13', done: '2026-10-14', report: true,
              result: '개선 필요', improveReq: '선별라인 투입구 분진(결정질 실리카) 노출기준 초과 — 집진기 필터 교체 및 투입구 국소배기 보강 필요',
              improveDue: '2026-12-11', improveDone: false, exceed: true,
              beforePhoto: true, afterPhoto: false, owner: '환경과 · 정환경',
              reason: '', expectedDone: '',
              carcinogen: true, targetBasis: '현업 종사자 · 발암성 유해인자(결정질 실리카 분진) 노출',
              history: [
                { at: '2026-11-09', actor: '정환경', event: '집진기 필터 교체 완료 · 투입구 국소배기 보강 공사 발주(11월 말 준공 예정)' },
                { at: '2026-10-28', actor: '정환경', event: '결과보고서 접수 · 결과 「개선 필요」 · 개선기한 2026-12-11 설정 · 조치 전 사진 등록' },
                { at: '2026-10-14', actor: '(주)한국산업보건환경연구원', event: '측정 실시 완료' },
                { at: '2026-09-10', actor: '정환경', event: '측정 계획 수립 · 위탁계약 체결(예정일 2026-10-13)' }
              ] },
            { id: 'WE-2026-09', year: 2026, half: 'H2', dept: '공공시설사업소',
              siteId: 'S04', site: '담양국민체육센터(실내수영장)', siteTargetState: '검토 중',
              subject: '염소가스·습도·소음 등 5종', vendor: '(주)한국산업보건환경연구원',
              planned: '2026-11-18', visitTime: '10:00', contactUid: 'u_fac2', contactName: '한담당 시설안전 담당', done: '', report: false,
              result: null, improveReq: '', improveDue: '', improveDone: false,
              beforePhoto: false, afterPhoto: false, owner: '공공시설사업소 · 한담당',
              reason: '', expectedDone: '',
              carcinogen: false, targetBasis: '현업 종사자 · 유해인자 노출(실내수영장 염소가스)',
              history: [
                { at: '2026-10-21', actor: '한담당', event: '측정 계획 수립 · 위탁계약 체결(예정일 2026-11-18 — 수영장 정기휴관일)' }
              ] },
            { id: 'WE-2026-10', year: 2026, half: 'H2', dept: '건설과',
              siteId: 'S09', site: '도로보수 작업현장(직영보수반)', siteTargetState: '검토 중',
              subject: '소음·진동·분진 등 6종', vendor: '(주)그린환경보건원',
              planned: '2026-11-25', visitTime: '09:30', contactUid: 'u_con2', contactName: '박현장 현장안전 담당 주무관', done: '', report: false,
              result: null, improveReq: '', improveDue: '', improveDone: false,
              beforePhoto: false, afterPhoto: false, owner: '건설과 · 박현장',
              reason: '', expectedDone: '',
              carcinogen: false, targetBasis: '현업 종사자 · 유해인자 노출(도로보수 현장)',
              history: [
                { at: '2026-11-02', actor: '박현장', event: '측정 계획 수립 · 위탁계약 체결(예정일 2026-11-25)' }
              ] },
            /* ── 2025 (지난 기록) ── */
            { id: 'WE-2025-01', year: 2025, half: 'H2', dept: '물순환사업소',
              siteId: 'S01', site: '담양정수장', siteTargetState: '검토 중',
              subject: '소음·분진·염소가스 등 12종', vendor: '(주)한국산업보건환경연구원',
              planned: '2025-11-18', done: '2025-11-20', report: true,
              result: '적정', improveReq: '', improveDue: '', improveDone: false,
              beforePhoto: false, afterPhoto: false, owner: '물순환사업소 · 서담당',
              reason: '', expectedDone: '',
              carcinogen: false, targetBasis: '현업 종사자 · 유해인자 노출(정수처리 약품동)',
              history: [
                { at: '2025-12-05', actor: '서담당', event: '결과보고서 접수 · 결과 「적정」' },
                { at: '2025-11-20', actor: '(주)한국산업보건환경연구원', event: '측정 실시 완료' }
              ] },
            { id: 'WE-2025-02', year: 2025, half: 'H2', dept: '공공시설사업소',
              siteId: 'S04', site: '담양국민체육센터(실내수영장)', siteTargetState: '검토 중',
              subject: '염소가스·습도·소음 등 5종', vendor: '(주)한국산업보건환경연구원',
              planned: '2025-11-11', done: '2025-11-12', report: true,
              result: '개선 필요', improveReq: '기계실 염소가스 농도 노출기준 근접·환기 부족 — 기계실 급배기 개선 필요',
              improveDue: '2026-01-09', improveDone: true,
              improveDoneAt: '2025-12-30', improveResult: '기계실 급기구 신설·배기팬 교체 — 재측정 노출기준 이내',
              beforePhoto: true, afterPhoto: true, owner: '공공시설사업소 · 한담당',
              reason: '', expectedDone: '',
              carcinogen: false, targetBasis: '현업 종사자 · 유해인자 노출(실내수영장 염소가스)',
              history: [
                { at: '2025-12-30', actor: '한담당', event: '개선조치 완료 · 기계실 급기구 신설·배기팬 교체 · 조치 후 증빙 등록' },
                { at: '2025-11-26', actor: '한담당', event: '결과보고서 접수 · 결과 「개선 필요」 · 개선기한 2026-01-09 설정' },
                { at: '2025-11-12', actor: '(주)한국산업보건환경연구원', event: '측정 실시 완료' }
              ] },
            { id: 'WE-2025-03', year: 2025, half: 'H1', dept: '물순환사업소',
              siteId: 'S02', site: '담양하수처리장', siteTargetState: '검토 중',
              subject: '황화수소·분진·소음 등 9종', vendor: '(주)그린환경보건원',
              planned: '2025-05-21', done: '2025-05-21', report: true,
              result: '적정', improveReq: '', improveDue: '', improveDone: false,
              beforePhoto: false, afterPhoto: false, owner: '물순환사업소 · 서담당',
              reason: '', expectedDone: '',
              carcinogen: false, targetBasis: '현업 종사자 · 유해인자 노출(하수처리 탈수기실)',
              history: [
                { at: '2025-06-09', actor: '서담당', event: '결과보고서 접수 · 결과 「적정」' },
                { at: '2025-05-21', actor: '(주)그린환경보건원', event: '측정 실시 완료' }
              ] }
        ];

        /* 건강검진 — 일반건강검진(연1회 전 직원)·특수건강진단(반기, 유해인자 노출자).
           개인별 검진 결과는 담지 않는다 — 건강진단 결과는 민감정보(개보법 §23·산안법 §132)이고
           사업주가 실제로 받는 법정 문서도 개인 임상기록이 아니라 집계형 결과표다.
           이 스토어가 가진 개인 단위 값은 대상자 수·수검자 수뿐이다. */
        var health = [
            { id: 'HC-2026-01', year: 2026, type: '일반건강검진', dept: '건설과',
              agency: '담양군보건소', planned: '2026-04-10', done: '2026-04-15', received: '2026-04-30',
              targetCount: 24, examinedCount: 24, evidence: true,
              followupNeeded: true, followupDone: true, followupResult: '유소견 1명 2차검사 실시 — 정상 종결(2026-05-12)',
              owner: '건설과 · 박현장', reason: '', extraExamDate: '2026-05-08',
              carcinogen: false, targetBasis: '일반건강검진(상시근로자 대상)',
              history: [
                { at: '2026-05-12', actor: '박현장', event: '사후관리 완료 · 유소견 1명 2차검사 정상 종결' },
                { at: '2026-05-08', actor: '박현장', event: '추가검진 반영 (수검 24/24)' },
                { at: '2026-04-30', actor: '박현장', event: '실시 증빙 등록 · 사후관리 대상 확인(유소견 1) · 미수검 2명 추가검진 2026-05-08 예정' },
                { at: '2026-04-15', actor: '담양군보건소', event: '단체검진 실시(수검 22/24)' },
                { at: '2026-03-20', actor: '박현장', event: '검진 계획 수립 · 담양군보건소 위탁' }
              ] },
            { id: 'HC-2026-02', year: 2026, type: '일반건강검진', dept: '환경과',
              agency: '국민건강보험공단(지정검진기관)', planned: '2026-03-18', done: '2026-03-22', received: '2026-04-05',
              targetCount: 18, examinedCount: 18, evidence: true,
              followupNeeded: false, followupDone: false, followupResult: '',
              owner: '환경과 · 최보건', reason: '', extraExamDate: '',
              carcinogen: false, targetBasis: '일반건강검진(상시근로자 대상)',
              history: [
                { at: '2026-04-05', actor: '최보건', event: '실시 증빙 등록 · 사후관리 대상 없음' },
                { at: '2026-03-22', actor: '지정검진기관', event: '검진 실시(수검 18/18)' },
                { at: '2026-02-25', actor: '최보건', event: '검진 계획 수립' }
              ] },
            { id: 'HC-2026-03', year: 2026, type: '특수건강진단', dept: '물순환사업소',
              agency: '(주)녹십자헬스케어 특수검진센터', planned: '2026-05-10', done: '2026-05-14', received: '2026-05-28',
              targetCount: 12, examinedCount: 12, evidence: true,
              followupNeeded: true, followupDone: true,
              followupResult: '소음성 난청 요관찰 2명 — 청력보호구 지급·청력 재검(8월) 결과 변화 없음, 관찰 유지',
              owner: '물순환사업소 · 서담당', reason: '교대근무자 3명 일정 미조정',
              extraExamDate: '2026-06-12',
              carcinogen: false, targetBasis: '특수건강진단 대상(염소·소음 노출자)',
              history: [
                { at: '2026-08-20', actor: '서담당', event: '사후관리 완료 · 요관찰 2명 청력 재검 결과 변화 없음(관찰 유지)' },
                { at: '2026-06-12', actor: '서담당', event: '추가검진 반영 (수검 12/12)' },
                { at: '2026-05-28', actor: '서담당', event: '미수검 3명 추가검진 2026-06-12 예정 등록 · 실시 증빙 등록' },
                { at: '2026-05-14', actor: '(주)녹십자헬스케어', event: '특수검진 실시(수검 9/12)' },
                { at: '2026-04-15', actor: '서담당', event: '특수검진 대상자 선정(염소·소음 노출 12명)' }
              ] },
            { id: 'HC-2026-04', year: 2026, type: '특수건강진단', dept: '공공시설사업소',
              agency: '(주)녹십자헬스케어 특수검진센터', planned: '2026-06-05', done: '2026-07-08', received: '2026-07-20',
              targetCount: 15, examinedCount: 15, evidence: true,
              followupNeeded: true, followupDone: true, followupResult: '염소 노출 작업전환 소견 1명 — 비노출 공정으로 작업전환·호흡보호구 지급, 8월 재검 정상',
              laborReport: true, laborSubmittedAt: '2026-08-12',
              owner: '공공시설사업소 · 한담당',
              reason: '위탁 검진기관 예약 지연 — 재예약 진행', extraExamDate: '',
              carcinogen: false, targetBasis: '특수건강진단 대상(유해인자 노출자)',
              history: [
                { at: '2026-08-12', actor: '박안전', event: '노동관서 제출 기록 · 2026-08-12 (사후관리 조치결과 보고서)' },
                { at: '2026-08-04', actor: '한담당', event: '사후관리 완료 · 작업전환 소견 1명 비노출 공정 전환·보호구 지급' },
                { at: '2026-07-20', actor: '박안전', event: '결과 등록 · 결과표 받음 · 사후관리 대상(작업전환 소견 1) · 노동관서 보고 대상' },
                { at: '2026-07-08', actor: '(주)녹십자헬스케어', event: '특수검진 실시(수검 15/15)' },
                { at: '2026-06-08', actor: '한담당', event: '미완료 사유 등록(검진기관 예약 지연) · 2026-07-08 재예약' },
                { at: '2026-05-01', actor: '한담당', event: '특수검진 대상자 선정(15명) · 예정일 2026-06-05' }
              ] },
            { id: 'HC-2026-05', year: 2026, type: '일반건강검진', dept: '문화체육과',
              agency: '국민건강보험공단(지정검진기관)', planned: '2026-07-30', done: '2026-07-30', received: '2026-08-12',
              targetCount: 9, examinedCount: 9, evidence: true,
              followupNeeded: false, followupDone: false, followupResult: '',
              owner: '문화체육과 · 오세영', reason: '', extraExamDate: '',
              carcinogen: false, targetBasis: '일반건강검진(상시근로자 대상)',
              history: [
                { at: '2026-08-12', actor: '오세영', event: '실시 증빙 등록 · 사후관리 대상 없음' },
                { at: '2026-07-30', actor: '지정검진기관', event: '검진 실시(수검 9/9)' },
                { at: '2026-06-25', actor: '오세영', event: '검진 계획 수립 · 개인별 검진 안내(예정일 2026-07-30)' }
              ] },
            { id: 'HC-2026-06', year: 2026, type: '특수건강진단', dept: '건설과',
              agency: '(주)녹십자헬스케어 특수검진센터', planned: '2026-05-25', done: '2026-05-28', received: '2026-06-05',
              targetCount: 8, examinedCount: 8, evidence: true,
              followupNeeded: false, followupDone: false, followupResult: '',
              owner: '건설과 · 박현장', reason: '', extraExamDate: '',
              carcinogen: true, targetBasis: '특수건강진단 대상(발암성 분진 노출자)',
              history: [
                { at: '2026-06-05', actor: '박현장', event: '실시 증빙 등록' },
                { at: '2026-05-28', actor: '(주)녹십자헬스케어', event: '특수검진 실시(수검 8/8) · 사후관리 대상 없음' },
                { at: '2026-04-30', actor: '박현장', event: '특수검진 대상자 선정(분진·소음 노출 8명)' }
              ] },
            { id: 'HC-2026-07', year: 2026, type: '일반건강검진', dept: '담양읍',
              agency: '국민건강보험공단(지정검진기관)', planned: '2026-09-09', done: '2026-09-10', received: '2026-09-24',
              targetCount: 5, examinedCount: 5, evidence: true,
              followupNeeded: false, followupDone: false, followupResult: '',
              owner: '담양읍 · 배주민', reason: '', extraExamDate: '',
              carcinogen: false, targetBasis: '일반건강검진(상시근로자 대상)',
              history: [
                { at: '2026-09-24', actor: '배주민', event: '실시 증빙 등록 · 사후관리 대상 없음' },
                { at: '2026-09-10', actor: '지정검진기관', event: '검진 실시(수검 5/5)' },
                { at: '2026-08-14', actor: '배주민', event: '검진 계획 수립(예정일 2026-09-09)' }
              ] },
            { id: 'HC-2026-08', year: 2026, type: '일반건강검진', dept: '보건소',
              agency: '담양군보건소', planned: '2026-10-14', done: '2026-10-16', received: '2026-10-30',
              targetCount: 11, examinedCount: 10, evidence: true,
              followupNeeded: false, followupDone: false, followupResult: '',
              owner: '보건소 · 윤담당', reason: '1명 병가 중 — 복귀 후 추가검진', extraExamDate: '2026-11-27',
              carcinogen: false, targetBasis: '일반건강검진(상시근로자 대상 · 방역·소독반 포함)',
              history: [
                { at: '2026-10-30', actor: '윤담당', event: '실시 증빙 등록 · 미수검 1명 추가검진 2026-11-27 예정 등록' },
                { at: '2026-10-16', actor: '담양군보건소', event: '단체검진 실시(수검 10/11)' },
                { at: '2026-09-22', actor: '윤담당', event: '검진 계획 수립(예정일 2026-10-14)' }
              ] },
            { id: 'HC-2026-09', year: 2026, type: '특수건강진단', dept: '환경과',
              agency: '(주)녹십자헬스케어 특수검진센터', planned: '2026-10-27', done: '2026-10-29', received: '2026-11-10',
              targetCount: 6, examinedCount: 6, evidence: true,
              followupNeeded: true, followupDone: false, followupResult: '', laborReport: true,
              owner: '환경과 · 최보건', reason: '', extraExamDate: '',
              carcinogen: true, targetBasis: '특수건강진단 대상(자원순환센터 결정질 실리카 분진 노출자)',
              history: [
                { at: '2026-11-10', actor: '박안전', event: '결과 등록 · 결과표 받음 · 사후관리 대상(직업병 확진 의뢰 소견 1명) · 노동관서 보고 대상' },
                { at: '2026-10-29', actor: '(주)녹십자헬스케어', event: '특수검진 실시(수검 6/6)' },
                { at: '2026-10-05', actor: '최보건', event: '특수검진 대상자 선정(선별라인 분진 노출 6명)' }
              ] },
            { id: 'HC-2026-10', year: 2026, type: '일반건강검진', dept: '물순환사업소', visitTime: '09:00', contactUid: 'u_wat2', contactName: '서담당 시설 담당',
              agency: '국민건강보험공단(지정검진기관)', planned: '2026-11-24', done: '',
              targetCount: 7, examinedCount: 0, evidence: false,   /* 미실시(예정 미래) → 수검 0 (done=''↔examinedCount=0 불변식) */
              followupNeeded: false, followupDone: false, followupResult: '',
              owner: '물순환사업소 · 서담당', reason: '', extraExamDate: '',
              carcinogen: false, targetBasis: '일반건강검진(상시근로자 대상)',
              history: [
                { at: '2026-10-26', actor: '서담당', event: '검진 계획 수립 · 개인별 검진 안내(예정일 2026-11-24)' }
              ] },
            /* ── 2025 (지난 기록) ── */
            { id: 'HC-2025-01', year: 2025, type: '일반건강검진', dept: '건설과',
              agency: '담양군보건소', planned: '2025-04-12', done: '2025-04-16', received: '2025-04-30',
              targetCount: 22, examinedCount: 22, evidence: true,
              followupNeeded: true, followupDone: true,
              followupResult: '2차검사 정상 종결', owner: '건설과 · 박현장', reason: '', extraExamDate: '2025-05-07',
              carcinogen: false, targetBasis: '일반건강검진(상시근로자 대상)',
              history: [
                { at: '2025-06-10', actor: '박현장', event: '사후관리 완료(2차검사 정상)' },
                { at: '2025-05-07', actor: '박현장', event: '추가검진 반영 (수검 22/22)' },
                { at: '2025-04-16', actor: '담양군보건소', event: '단체검진 실시(수검 21/22)' }
              ] },
            { id: 'HC-2025-02', year: 2025, type: '특수건강진단', dept: '물순환사업소',
              agency: '(주)녹십자헬스케어 특수검진센터', planned: '2025-05-20', done: '2025-05-22', received: '2025-06-05',
              targetCount: 12, examinedCount: 12, evidence: true,
              followupNeeded: true, followupDone: true, followupResult: '소음 요관찰 1명 — 청력보호구 지급·관찰 유지',
              owner: '물순환사업소 · 서담당', reason: '', extraExamDate: '',
              carcinogen: false, targetBasis: '특수건강진단 대상(염소·소음 노출자)',
              history: [
                { at: '2025-06-19', actor: '서담당', event: '사후관리 완료 · 요관찰 1명 청력보호구 지급' },
                { at: '2025-05-22', actor: '(주)녹십자헬스케어', event: '특수검진 실시(수검 12/12)' }
              ] },
            { id: 'HC-2025-03', year: 2025, type: '특수건강진단', dept: '공공시설사업소',
              agency: '(주)녹십자헬스케어 특수검진센터', planned: '2025-06-11', done: '2025-06-12', received: '2025-06-26',
              targetCount: 14, examinedCount: 14, evidence: true,
              followupNeeded: false, followupDone: false, followupResult: '',
              owner: '공공시설사업소 · 한담당', reason: '', extraExamDate: '',
              carcinogen: false, targetBasis: '특수건강진단 대상(유해인자 노출자)',
              history: [
                { at: '2025-06-26', actor: '한담당', event: '실시 증빙 등록 · 사후관리 대상 없음' },
                { at: '2025-06-12', actor: '(주)녹십자헬스케어', event: '특수검진 실시(수검 14/14)' }
              ] }
        ];

        /* 결과 안내 공문 — 재난안전과가 온나라로 보낸 옛 기록(예시 자료). 2026-12-15 공문을 걷어 화면에 내지 않고
           이력으로만 남는다. 원장 제목과 같은 이름을 쓴다. */
        function deptIds(names) {
            var V = global.DYV2, seen = {}, out = [];
            names.forEach(function (n) { var id = V && V.deptIdOf ? V.deptIdOf(n) : n; if (id && !seen[id]) { seen[id] = 1; out.push(id); } });
            return out;
        }
        function sdoc(sid, year, half, at, rowIds, status) {
            var rows = workenv.filter(function (r) { return rowIds.indexOf(r.id) >= 0; });
            var hl = half === 'H2' ? '하반기' : '상반기';
            return { sid: sid, no: '재난안전과-' + sid.slice(-4), at: at, status: status, year: year, half: half, rowIds: rowIds,
                docType: '외부발송', title: year + '년 ' + hl + ' 작업환경측정 결과 안내', to: '수신자 참조',
                body: '1. ' + year + '년 ' + hl + ' 작업환경측정 결과를 붙임과 같이 알려 드립니다.\n2. 해당 작업장 근로자에게 측정 결과를 알려 주시기 바랍니다.',
                attach: [], annex: true, basis: [], recipients: deptIds(rows.map(function (r) { return r.dept; })),
                by: '박안전', byUid: 'u_jjt2', dept: '재난안전과', sample: true };
        }
        var weDocs = [
            sdoc('WEN-2025-0001', 2025, 'H1', '2025-06-12', ['WE-2025-03'], '결재완료'),
            sdoc('WEN-2025-0002', 2025, 'H2', '2025-11-28', ['WE-2025-01', 'WE-2025-02'], '결재완료'),
            sdoc('WEN-2026-0001', 2026, 'H1', '2026-07-14', ['WE-2026-01', 'WE-2026-02', 'WE-2026-03', 'WE-2026-04', 'WE-2026-05'], '결재완료'),
            sdoc('WEN-2026-0002', 2026, 'H2', '2026-10-30', ['WE-2026-06', 'WE-2026-07', 'WE-2026-08'], '결재완료')
        ];

        /* 건강검진 결과 안내 공문 — 재난안전과가 부서장에게 보낸 기록(예시 자료). 별지는 부서별 집계만 싣는다
           (대상·수검·미검진·사후관리 대상 유무) — 개인별 결과는 싣지 않는다(산안법 §132②·③). */
        function hdoc(sid, year, at, rowIds, n) {
            var rows = health.filter(function (r) { return rowIds.indexOf(r.id) >= 0; });
            return { sid: sid, no: '재난안전과-' + sid.slice(-4), at: at, status: '결재완료', year: year, rowIds: rowIds,
                docType: '외부발송', title: year + '년 건강검진 결과 안내' + (n > 1 ? '(' + n + '차)' : ''), to: '수신자 참조',
                body: '1. ' + year + '년 건강검진 실시 결과를 붙임과 같이 알려 드립니다.\n2. 개인별 결과는 검진기관이 본인에게 통보합니다. 사후관리 대상이 있는 부서는 조치하여 주시기 바랍니다.',
                attach: [], annex: true, basis: [], recipients: deptIds(rows.map(function (r) { return r.dept; })),
                by: '박안전', byUid: 'u_jjt2', dept: '재난안전과', sample: true };
        }
        var hcDocs = [
            /* 결과 통보서가 들어온 뒤 바로 보낸다 — 부서는 공문을 받고 추가검진·사후관리를 시작한다.
               HC-2026-09(환경과 특수, 11-10 결과표 수령)는 아직 보내지 않았다 — 노동관서 보고 대상이라
               공문 기한이 12-10(받은 날 + 30일)이다(실습 자리). */
            hdoc('HCN-2025-0001', 2025, '2025-05-07', ['HC-2025-01'], 1),
            hdoc('HCN-2025-0002', 2025, '2025-06-09', ['HC-2025-02'], 2),
            hdoc('HCN-2025-0003', 2025, '2025-07-01', ['HC-2025-03'], 3),
            hdoc('HCN-2026-0001', 2026, '2026-05-04', ['HC-2026-02', 'HC-2026-01'], 1),
            hdoc('HCN-2026-0002', 2026, '2026-06-08', ['HC-2026-03', 'HC-2026-06'], 2),
            hdoc('HCN-2026-0003', 2026, '2026-07-22', ['HC-2026-04'], 3),
            hdoc('HCN-2026-0004', 2026, '2026-09-25', ['HC-2026-05', 'HC-2026-07'], 4),
            hdoc('HCN-2026-0005', 2026, '2026-11-03', ['HC-2026-08'], 5)
        ];

        /* 작업공정별 유해인자 — 부서가 등록하고 재난안전과가 위탁 보건관리 업체에 넘겨 대상을 확인한다(2026-12-15 2차 통화).
           예시 1건(물순환사업소)만 둔다 — 나머지 부서는 실습에서 등록한다. MSDS 파일은 이름뿐인 예시 자료(fid 없음)다. */
        var procs = [
            { id: 'HP-1', dept: '물순환사업소', siteId: 'S01', site: '담양정수장', proc: '염소 투입·약품 주입', hazards: ['염소', '폴리염화알루미늄(PAC)', '소음'],
              msds: [{ name: '차아염소산나트륨 MSDS.pdf', size: null, fid: '' }, { name: '폴리염화알루미늄(PAC) MSDS.pdf', size: null, fid: '' }],
              workers: [{ wid: 'w_u_wat3', name: '하정수' }, { wid: 'w_wat_c1', name: '한지훈' }, { wid: 'w_wat_c2', name: '오태섭' }],
              review: { we: '대상', hc: '대상', note: '위탁 보건관리 업체 검토 — 염소 취급, 측정·특수검진 대상(2026-03-05)', by: '박안전', at: '2026-03-05' },
              regBy: '하정수', regAt: '2026-02-20', sample: true,
              history: [
                { at: '2026-03-05', actor: '박안전', event: '대상 확인 결과 기록 · 측정 대상 · 특수건강진단 대상' },
                { at: '2026-02-20', actor: '하정수', event: '작업공정 등록 · 염소 투입·약품 주입 (취급 3명 · MSDS 2건)' }
              ] }
        ];

        return { workenv: workenv, health: health, weDocs: weDocs, hcDocs: hcDocs, procs: procs, seqWE: 13, seqHC: 13, seqWEN: 2, seqHCN: 8, seqHP: 1 };
    }

    function load() {
        if (db) return db;
        try {
            var raw = global.sessionStorage.getItem(SKEY);
            db = raw ? JSON.parse(raw) : seed();
        } catch (e) { db = seed(); }
        return db;
    }
    function save() { try { global.sessionStorage.setItem(SKEY, JSON.stringify(db)); } catch (e) {} }
    function reset() { db = seed(); save(); return db; }

    /* 기록에 남는 이름은 화면이 조립하지 않는다 — DYROLE.actorLabel() 단일 출처
       (doc-progress.js·work-data.js 선례). 특정인 이름을 박아 두면 소관이 부서별로
       갈린 뒤 물순환사업소 담당자가 등록해도 재난안전과가 한 것으로 남는다 —
       rsk-list 의 remindBy() 가 같은 이유로 하드코딩을 걷어낸 자리다(§4-3). */
    function actorNow() {
        var R = global.DYROLE;
        return (R && R.actorLabel) ? R.actorLabel() : '시스템';
    }
    /* 새 건의 담당자 — 그 부서 담당자가 직접 등록하면 그 사람, 아니면 «담당자»(부서가 정한다) */
    function ownerFor(dept) {
        var R = global.DYROLE, p = R && R.current ? R.current() : null;
        var did = global.DYV2 && global.DYV2.deptIdOf ? global.DYV2.deptIdOf(dept) : dept;
        return (dept || '') + ' · ' + (p && p.tier === 'staff' && p.deptId && p.deptId === did ? p.name : '담당자');
    }
    function pushHist(rec, event, actor) {
        (rec.history = rec.history || []).unshift({ at: TODAY, actor: actor || actorNow(), event: event });
    }

    function halfOf(planned) { return (planned && Number(planned.slice(5, 7)) >= 7) ? 'H2' : 'H1'; }
    function yearOf(planned) { return planned ? Number(planned.slice(0, 4)) : CURYEAR; }
    function halfLabel(planned) { return halfOf(planned) === 'H2' ? '하반기' : '상반기'; }

    /* ================= 보존연한·법정 제출기한 헬퍼 ================= */
    /* 결과 보존연한 — 고용노동부 고시 대상 물질 기록은 30년, 그 외 5년 */
    function retentionOf(rec) { return rec && rec.carcinogen ? 30 : 5; }
    /* dateStr('YYYY-MM-DD')에 n일을 더한 날짜 문자열 반환 */
    function addDays(dateStr, n) {
        if (!dateStr) return '';
        var d = new Date(dateStr);
        if (isNaN(d.getTime())) return '';
        d.setUTCDate(d.getUTCDate() + Number(n || 0));   // 'YYYY-MM-DD'는 UTC 자정 파싱 → UTC 접근자로 통일(시간대 하루 어긋남 방지)
        var y = d.getUTCFullYear();
        var m = String(d.getUTCMonth() + 1).padStart(2, '0');
        var day = String(d.getUTCDate()).padStart(2, '0');
        return y + '-' + m + '-' + day;
    }
    /* 법정 제출기한 — we: 노출기준 초과 시 측정일부터 60일 / hc: 유소견자 조치결과 30일 */
    function legalSubmitDue(kind, rec) {
        if (!rec) return null;
        if (kind === 'we') {
            /* 시행규칙 §188③ — **노출기준 초과** 공정만 시료채취를 마친 날부터 60일 이내에 개선 증명 서류
               또는 개선 계획을 관할 지방고용노동관서에 낸다. 종전에는 «개선 필요» 전부에 걸어 초과가 아닌
               개선(후드 풍속 미달 등)에도 법정 기한을 붙였고, 정작 제출 여부는 기록하지 않았다. */
            if (rec.exceed && rec.done && !rec.laborSubmittedAt) {
                return { label: '노동관서 제출기한', date: addDays(rec.done, 60) };
            }
            return null;
        }
        if (kind === 'hc') {
            /* 시행규칙 §210③·④ — 특수·수시·임시건강진단에서 근로 금지·제한, 작업전환, 근로시간 단축,
               직업병 확진 의뢰 소견이 있는 결과표를 **받은 날**부터 30일 안에 사후관리 조치결과 보고서를
               관할 지방고용노동관서에 낸다(사업주 = 재난안전과). 종전에는 «사후관리 대상 전부 · 실시일 + 30일»
               이라 일반검진에도 법정 기한이 붙고, 결과표가 실시일 + 30일 안에 오는 탓에 받는 날 이미 지나 있었다. */
            if (hcLaborReport(rec) && rec.done && !hcLaborDone(rec)) {
                return { label: '노동관서 제출기한', date: hcLaborDue(rec) };
            }
            return null;
        }
        return null;
    }

    /* ================= 작업환경측정 ================= */
    function workEnv() { return load().workenv; }
    function addWorkEnv(o) {
        o = o || {};
        /* 현장 담당자는 그 부서 사람만 — 화면이 좁혀도 전역 호출로 들어올 수 있다 */
        if (o.contactUid && !contactOk(o.dept, o.contactUid)) return null;
        var d = load(); d.seqWE++;
        var rec = { id: 'WE-' + yearOf(o.planned) + '-N' + d.seqWE, year: yearOf(o.planned), half: halfOf(o.planned),
            dept: o.dept || '', siteId: o.siteId || '', site: o.site || o.dept || '',
            siteTargetState: o.siteTargetState || '검토 중', subject: o.subject || '', vendor: o.vendor || '미지정',
            planned: o.planned || '', visitTime: o.visitTime || '',
            /* 현장 담당자 — 측정기관이 방문할 때 현장에서 맞는 그 부서 사람(2026-12-15 통화). 계획 등록 때 알림을 받는다 */
            contactUid: o.contactUid || '', contactName: o.contactName || '',
            done: '', report: false, result: null, improveReq: '', improveDue: '',
            improveDone: false, beforePhoto: false, afterPhoto: false, owner: ownerFor(o.dept),
            reason: '', expectedDone: '', carcinogen: !!o.carcinogen,
            /* 등록 주체 — 재난안전과 담당자가 등록하면 'owner'(위탁 측정), 부서 담당자가 등록하면 'dept'(자체 측정).
               2026-12-15 결과 안내 공문을 걷은 뒤로는 상세 진행 순서의 «누가 결과를 등록하나» 표시에만 쓴다. */
            regBy: (global.DYROLE && global.DYROLE.canAct && global.DYROLE.canAct(global.DYROLE.OWNER_DEPT)) ? 'owner' : 'dept',
            reportFiles: [],
            targetBasis: o.targetBasis || '현업 종사자 · 유해인자 노출(' + (o.dept || '해당 부서') + ')',
            history: [{ at: TODAY, actor: actorNow(), event: '측정 계획 등록 (예정일 ' + (o.planned || '-') + (o.visitTime ? ' ' + o.visitTime : '') + ')' +
                (o.contactName ? ' · 현장 담당자 ' + o.contactName : '') }] };
        d.workenv.push(rec); save(); return rec;
    }
    function workEnvOf(id) { var a = workEnv(); for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; }

    /* 공용 상태 산출 — 완료/미완료/보완 필요/기한 초과 */
    function effWorkEnv(r) {
        if (!r.done) {
            return isPast(r.planned) ? STATUS.OVERDUE : STATUS.PENDING;
        }
        if (r.result === '개선 필요' && !r.improveDone) {
            return isPast(r.improveDue) ? STATUS.OVERDUE : STATUS.SUPPLEMENT;
        }
        return STATUS.DONE;
    }
    function weMeasured(r) { return !!r.done; }
    function weNeedsImprove(r) { return r.result === '개선 필요' && !r.improveDone; }

    /* 요약 집계 (필터된 목록 기준) */
    function workEnvSummary(rows) {
        rows = rows || workEnv();
        var s = { total: rows.length, measured: 0, unmeasured: 0, improve: 0, overdue: 0 };
        rows.forEach(function (r) {
            if (weMeasured(r)) s.measured++; else s.unmeasured++;
            if (weNeedsImprove(r)) s.improve++;
            if (effWorkEnv(r).key === 'OVERDUE') s.overdue++;
        });
        return s;
    }

    /* 인력평가 연계 지표 — 부서 스코프(당해연도) */
    function workEnvLink(dept) {
        var rows = workEnv().filter(function (r) { return r.year === CURYEAR && (!dept || r.dept === dept); });
        var s = workEnvSummary(rows);
        s.rate = s.total ? Math.round(s.measured / s.total * 100) : null;
        s.done = 0;
        rows.forEach(function (r) { if (effWorkEnv(r).key === 'DONE') s.done++; });
        s.completeRate = s.total ? Math.round(s.done / s.total * 100) : null;
        return s;
    }

    /* ================= 작업환경측정 안내 (2026-12-15 — 결과 안내 공문 걷음) =================
     * 결과 안내 공문(2026-11-16 v2)은 걷었다 — 결과 등록이 곧 안내다(weAnnounce). 옛 공문 기록(weDocs)은
     * 이력으로만 남고 화면에 내지 않는다(건강검진 결과 안내 공문도 같은 날 걷었다). */
    function regByOf(r) { return (r && r.regBy) || 'owner'; }
    function weDocs() { var d = load(); return d.weDocs || (d.weDocs = []); }
    /* 〔2026-12-15 걷음〕 결과 안내 공문을 없애 잠금도 없다 — 결과는 «결과 등록 및 안내» 순간 부서에 알려지고
       공문이 없으므로 고칠 수 없게 묶을 원본도 없다. 호출부 호환을 위해 함수는 두고 언제나 null 을 준다.
       옛 공문 기록(weDocs)은 이력으로만 남는다. */
    function weLockOf(rowId) {
        return null;
    }
    /* ===== 안내 알림 — 공문 대신 시스템 알림(2026-12-15 임영준 주무관 통화) =====
     * 'plan'   — 계획 등록 순간 현장 담당자에게 «언제 측정기관이 방문하는지»(담당자가 잊어 근로자가 없던 사례)
     * 'result' — 결과 등록이 곧 안내다. 현장 담당자가 있으면 그 사람, 없으면 그 부서(부서 담당자)
     * 받는 사람의 내 할일 알림(헤더 알림함 · DYLayout.ntfPush)으로 들어간다. 알림을 보냈다는 사실은 이력에 남긴다. */
    /* 그 부서(하위 포함) 구성원인가 — 현장 담당자 판정 한 곳(계획 등록 · 담당자 지정 · 화면) */
    function contactOk(dept, uid) {
        var V = global.DYV2; if (!uid || !V || !V.orgNode) return false;
        var hit = false;
        (function walk(n) {
            if (!n || hit) return;
            (n.members || []).forEach(function (m) { if (m.uid === uid) hit = true; });
            (n.children || []).forEach(walk);
        })(V.orgNode(V.deptIdOf ? V.deptIdOf(dept) : dept));
        return hit;
    }
    /* 받는 사람 — 작업환경측정(현장 담당자)·건강검진(검진 담당자) 공용. r.contactUid 가 그 담당자다.
       일정 안내는 담당자(없으면 부서 담당자), 결과 안내는 담당자 + 부서 담당자
       (결과를 보고 조치하는 것은 그 부서다 — 통화 03:47). 부서 담당자는 DYADM.deptContacts 한 곳
       (등급 → 부서장 대체 → 없음, CLAUDE §12). 보내는 본인은 뺀다(본인이 본인에게 알리지 않는다). */
    function contactRecipients(r, kind) {
        var V = global.DYV2, A = global.DYADM, R = global.DYROLE;
        var did = V && V.deptIdOf ? V.deptIdOf(r.dept) : r.dept;
        var out = [];
        if (r.contactUid) out.push(r.contactUid);
        if (!r.contactUid || kind !== 'plan') {
            var c = A && A.deptContacts ? A.deptContacts(did) : null;
            var people = c ? c.people : (R && R.leadOf && R.leadOf(did) ? [R.leadOf(did)] : []);
            people.forEach(function (p) { if (p && p.uid && out.indexOf(p.uid) < 0) out.push(p.uid); });
        }
        var me = R && R.current ? R.current() : null;
        return out.filter(function (u) { return !me || u !== me.uid; });
    }
    function weContactOk(dept, uid) { return contactOk(dept, uid); }
    /* 재난안전과(주관부서) 담당자 — «전담부서» 등급 → 없으면 과장. 보내는 사람 본인은 뺀다 */
    function ownerRecipients() {
        var A = global.DYADM, R = global.DYROLE, own = R && R.OWNER_DEPT ? R.OWNER_DEPT : 'safety';
        var c = A && A.deptContacts ? A.deptContacts(own) : null;
        var people = c ? c.people : (R && R.leadOf && R.leadOf(own) ? [R.leadOf(own)] : []);
        var me = R && R.current ? R.current() : null;
        return people.map(function (p) { return p && p.uid; }).filter(function (u) { return u && (!me || u !== me.uid); });
    }
    function uidName(uid) {
        var V = global.DYV2, nm = '';
        if (V && V.orgWalk) V.orgWalk(function (n) { (n.members || []).forEach(function (m) { if (m.uid === uid) nm = m.name; }); });
        return nm || uid;
    }
    /* 안내 알림 — 공문 대신 시스템 알림(2026-12-15 임영준 주무관 통화).
     *   'plan'   — 계획 등록 · 현장 담당자·방문 시간 지정 · 예정일 변경 때 «언제 측정기관이 방문하는지»
     *   'result' — 결과 등록이 곧 안내다(결과 수정으로 결과·기한·초과 여부가 바뀌어도 다시)
     * 받는 사람의 내 할일 알림(헤더 알림함 · DYLayout.ntfPush). 보낸 건이 있으면 이력에 받는 사람을 남기고
     * 이름 목록을 돌려준다 — 화면은 보낸 때만 «알렸습니다»라고 말한다. 그 건을 처리할 수 있는 사람만 보낸다. */
    function weAnnounce(r, kind) {
        var L = global.DYLayout, V = global.DYV2, R = global.DYROLE;
        if (!r || !L || !L.ntfPush) return [];
        if (R && R.canAct && !R.canAct(V && V.deptIdOf ? V.deptIdOf(r.dept) : r.dept)) return [];
        var to = contactRecipients(r, kind);
        if (!to.length) return [];
        var title = kind === 'plan'
            ? '[작업환경측정] ' + r.site + ' 측정 방문 ' + r.planned + (r.visitTime ? ' ' + r.visitTime : '') +
                (r.vendor && r.vendor !== '미지정' ? ' · ' + r.vendor : '') + ' — 근로자가 현장에 있도록 준비해 주세요'
            : '[작업환경측정] ' + r.site + ' 측정 결과 「' + r.result + '」' + (r.exceed ? ' · 노출기준 초과' : '') +
                (r.result === '개선 필요' ? ' — 개선조치 기한 ' + (r.improveDue || '-') : '');
        L.ntfPush({ cat: 'workenv', catLabel: '작업환경측정', title: title, toUids: to,
            href: 'work-env-detail.html?id=' + encodeURIComponent(r.id), work: 'my-work.html' });
        var names = to.map(uidName);
        notify('we', r.id, names.join('·') + (kind === 'plan' ? ' · 측정 방문 안내' : ' · 결과 안내'));
        return names;
    }
    /* 현장 담당자·방문 시간 지정 — 측정 전 건만. 계획 등록 때 이 칸이 없던 옛 건이 이 길로 담당자를 얻는다.
       예정일은 [기한 재설정]이 바꾼다(반기가 바뀌는 문제를 이 함수가 새로 만들지 않는다).
       저장 뒤 방문 안내 알림은 호출부가 weAnnounce 로 보낸다. */
    function setWeVisit(id, o) {
        var r = workEnvOf(id); if (!r || r.done || !o) return null;
        if (!o.visitTime || !o.contactUid || !contactOk(r.dept, o.contactUid)) return null;
        var R = global.DYROLE, V = global.DYV2;
        if (R && R.canAct && !R.canAct(V && V.deptIdOf ? V.deptIdOf(r.dept) : r.dept)) return null;
        var before = (r.visitTime || '시간 미정') + ' · ' + (r.contactName || '담당자 미지정');
        r.visitTime = o.visitTime; r.contactUid = o.contactUid; r.contactName = o.contactName || '';
        pushHist(r, '현장 담당자·방문 시간 지정 · ' + before + ' → ' + r.visitTime + ' · ' + r.contactName);
        save(); return r;
    }

    function halfRows(year, half) {
        return workEnv().filter(function (r) { return String(r.year) === String(year) && r.half === half; });
    }
    /* 결과보고서 파일 — 이름이 있어야 공문 붙임 후보가 된다. 이름 없이 «첨부됨»만 남은 옛 예시 행은
       위탁업체·반기로 이름을 지어 보인다(같은 업체·반기는 같은 이름 → 공문 붙임에서 한 번만 나온다). */
    function reportFiles(r) {
        if (!r) return [];
        if (r.reportFiles && r.reportFiles.length) return r.reportFiles;
        return r.report ? [{ name: r.vendor + ' 작업환경측정 결과보고서(' + r.year + ' ' + (r.half === 'H2' ? '하반기' : '상반기') + ').pdf', sample: true }] : [];
    }
    /* 시행규칙 §190① 단서 — 노출기준 초과 시 그 측정일부터 3개월에 1회 이상(화학적 인자 · 고시 물질 기준) */
    function addMonths(dateStr, n) {
        if (!dateStr) return '';
        var d = new Date(dateStr); if (isNaN(d.getTime())) return '';
        d.setUTCMonth(d.getUTCMonth() + n);
        return d.toISOString().slice(0, 10);
    }
    function remeasureDue(r) { return r && r.exceed && r.done ? addMonths(r.done, 3) : ''; }
    /* 노출기준 초과 건 노동관서 제출일(재난안전과) */
    function setLaborSubmit(id, date) {
        var r = workEnvOf(id); if (!r || !r.exceed || !r.done || !date) return null;
        r.laborSubmittedAt = date;
        pushHist(r, '노동관서 제출 기록 · ' + date + ' (개선 증명 서류 또는 개선 계획)');
        save(); return r;
    }
    /* 결과 수정 — 언제든(결과 안내 공문을 걷어 잠금이 없다, 2026-12-15) */
    function editWorkEnvResult(id, opts) {
        var r = workEnvOf(id); if (!r || !r.done || weLockOf(id)) return null;
        opts = opts || {};
        var before = r.result;
        r.done = opts.doneDate || r.done;
        r.result = opts.result || r.result;
        if (r.result === '개선 필요') {
            r.improveReq = opts.improveReq || ''; r.improveDue = opts.improveDue || '';
            r.exceed = !!opts.exceed;
        } else {
            r.improveReq = ''; r.improveDue = ''; r.exceed = false; r.laborSubmittedAt = '';
        }
        pushHist(r, '결과 수정 · 「' + before + '」 → 「' + r.result + '」' + (r.exceed ? ' · 노출기준 초과' : ''));
        save(); return r;
    }
    /* 할 일 — 내 할일이 이 함수 한 곳에서 센다.
     *   improve — 개선 필요 · 미완료(결과 등록 및 안내로 부서에 알려진 것 — 공문은 2026-12-15 걷었다)
     *   labor   — (주관부서) 노출기준 초과 건의 노동관서 제출 기한 */
    /* 결과 안내 공문의 기한 — 공문에 실을 행 중 법정 기한이 걸린 것의 가장 이른 날.
     *   we: 노출기준 초과 → 시료채취 + 60일(§188③) · hc: 법정 보고 대상 → 결과표 받은 날 + 30일(§210④)
     * 부서는 공문을 받아야 조치를 시작하므로, 공문이 늦으면 법정 기한 안에 개선·조치를 못 한다.
     * 법정 기한이 걸린 행이 없으면 ''(기한 없음) — 날짜를 지어내지 않는다. */
    function noticeDue(kind, rows) {
        var ds = (rows || []).map(function (r) {
            if (kind === 'we') return r.exceed && r.done ? addDays(r.done, 60) : '';
            return hcLaborReport(r) ? hcLaborDue(r) : '';
        }).filter(Boolean).sort();
        return ds[0] || '';
    }
    function weTodos(deptId) {
        var V = global.DYV2, R = global.DYROLE, out = [];
        var owner = R && R.OWNER_DEPT ? R.OWNER_DEPT : 'safety';
        workEnv().forEach(function (r) {
            var did = V && V.deptIdOf ? V.deptIdOf(r.dept) : r.dept;
            /* 결과 등록이 곧 안내다(2026-12-15) — 개선 필요 결과는 등록하는 순간 그 부서 할 일이 된다 */
            if (did === deptId && weNeedsImprove(r)) {
                out.push({ kind: 'improve', row: r, due: r.improveDue });
            }
        });
        if (deptId === owner) {
            workEnv().forEach(function (r) {
                var due = legalSubmitDue('we', r);
                if (due) out.push({ kind: 'labor', row: r, due: due.date });
            });
        }
        return out;
    }

    /* ================= 진행 순서 · «지금 할 일» (2026-11-16) =================
     * 작업환경측정·건강검진 상세가 함께 쓰는 순서 목록. 위험성평가 «내 부서 진행 상황»(.rl-my-steps)과
     * «지금 할 일» 강조(.dy-now)를 그대로 쓴다 — 새 계열을 만들지 않는다(CLAUDE.md §7).
     *   steps[] = { key, lab, who, done, skip, note, mine }
     *     mine — 지금 접속한 사람이 이 단계를 하는 사람인가(화면이 판정해 넘긴다)
     *   지금 단계 = 끝나지 않았고 건너뛰지 않는 첫 단계. 그 단계가 내 것이면 그 버튼(data-step=key)에
     *   강조를 걸고, 아니면 «기다리는 중 — 누가 무엇을»을 말한다. 단계는 저장하지 않고 매번 파생한다. */
    function flowCur(steps) {
        /* urgent — 순서와 상관없이 법정 기한이 걸린 단계가 남았으면 그것이 지금 단계다
           (건강검진 §210 사후관리: 결과표 받은 날부터 30일 — 미검진자 추가검진보다 먼저, 2026-12-15 GUI 검수) */
        for (var u = 0; u < steps.length; u++) if (steps[u].urgent && !steps[u].done && !steps[u].skip) return u;
        for (var i = 0; i < steps.length; i++) if (!steps[i].done && !steps[i].skip) return i;
        return -1;
    }
    function flowHtml(title, steps, nowKey) {
        var esc = (global.DYV2 && global.DYV2.esc) ? global.DYV2.esc : function (x) { return String(x == null ? '' : x); };
        var cur = flowCur(steps), c = cur >= 0 ? steps[cur] : null;
        var n = 0;
        var items = steps.filter(function (s) { return !s.skip; }).map(function (s) {
            n++;
            var now = c && s.key === c.key;
            return '<li class="rl-my-step' + (s.done ? ' is-done' : (now ? ' is-now' : '')) + (s.mine ? ' is-mine' : '') + '">' +
                '<span class="rl-my-no">' + (s.done ? '✓' : n) + '</span>' +
                '<span class="rl-my-body"><b>' + esc(s.lab) + '</b>' +
                    '<span class="rl-my-who">' + esc(s.who) + '</span>' +
                    (s.note ? '<span class="rl-my-note">' + esc(s.note) + '</span>' : '') +
                '</span></li>';
        }).join('');
        var bar;
        if (!c) bar = '<div class="dy-now-bar is-wait" role="status"><span class="dy-now-bar-k">완료</span><span class="dy-now-bar-t">모든 단계가 끝났습니다.</span></div>';
        else if (nowKey) bar = '<div class="dy-now-bar" role="status"><span class="dy-now-bar-k">지금 할 일</span><span class="dy-now-bar-t">' +
            esc((steps.filter(function (s) { return s.key === nowKey; })[0] || c).lab) + ' — 아래 강조된 버튼을 누릅니다.</span></div>';
        else bar = '<div class="dy-now-bar is-wait" role="status"><span class="dy-now-bar-k">기다리는 중</span><span class="dy-now-bar-t">' +
            esc(c.who) + V_josa(c.who) + ' ' + esc(c.lab) + V_eul(c.lab) + ' 합니다.</span></div>';
        return '<section class="rl-my card" aria-label="' + esc(title) + '">' +
            '<div class="rl-my-head"><b>' + esc(title) + '</b></div>' +
            '<ol class="rl-my-steps">' + items + '</ol></section>' + bar;
    }
    function V_josa(w) { return (global.DYV2 && global.DYV2.josa) ? global.DYV2.josa(w, '이', '가') : '이(가)'; }
    function V_eul(w) { return (global.DYV2 && global.DYV2.josa) ? global.DYV2.josa(w, '을', '를') : '을(를)'; }
    /* 지금 할 일 버튼에 강조 — 화면이 innerHTML 을 그린 뒤 부른다(DOM 참조를 들고 있지 않는다) */
    function markNow(root, key) {
        if (!root || !key) return;
        var el = root.querySelector('[data-step="' + key + '"]'); if (!el) return;
        el.classList.add('dy-now', 'dy-now-pulse');
        el.setAttribute('aria-describedby', 'dy-now-tag');
        el.insertAdjacentHTML('afterend', '<span class="dy-now-tag" id="dy-now-tag">지금 할 일</span>');
    }

    /* ================= 건강검진 ================= */
    function health() { return load().health; }
    function addHealth(o) {
        o = o || {};
        /* 검진 담당자는 그 부서 사람만 — 작업환경측정 현장 담당자와 같은 판정(contactOk) */
        if (o.contactUid && !contactOk(o.dept, o.contactUid)) return null;
        var d = load(); d.seqHC++;
        var rec = { id: 'HC-' + yearOf(o.planned) + '-N' + d.seqHC, year: yearOf(o.planned), type: o.type || '일반건강검진',
            dept: o.dept || '', agency: o.agency || '미지정', planned: o.planned || '', done: '',
            /* 검진 시간 · 검진 담당자 — 그 부서에서 검진 일정·대상자를 챙기는 사람(2026-12-15 — 작업환경측정과 같은 모양) */
            visitTime: o.visitTime || '', contactUid: o.contactUid || '', contactName: o.contactName || '',
            targetCount: o.targetCount || 0, examinedCount: 0, evidence: false, followupNeeded: false, followupDone: false,
            followupResult: '', owner: ownerFor(o.dept), reason: '', extraExamDate: '',
            regBy: (global.DYROLE && global.DYROLE.canAct && global.DYROLE.canAct(global.DYROLE.OWNER_DEPT)) ? 'owner' : 'dept',
            reportFiles: [],
            carcinogen: !!o.carcinogen,
            targetBasis: o.targetBasis || ((o.type || '일반건강검진') === '특수건강진단' ? '특수건강진단 대상(유해인자 노출자)' : '일반건강검진(상시근로자 대상)'),
            history: [{ at: TODAY, actor: actorNow(), event: (o.type || '일반건강검진') + ' 계획 등록 (예정일 ' + (o.planned || '-') + (o.visitTime ? ' ' + o.visitTime : '') + ')' +
                (o.contactName ? ' · 검진 담당자 ' + o.contactName : '') }] };
        d.health.push(rec); save(); return rec;
    }
    /* ================= 검진 계획 — 기간 · 여러 부서 · 대상자 명단 (2026-12-15 3차 통화) =================
     * 등록 한 번 · 기록은 부서마다(같은 planId 로 묶는다). 조회 범위·부서 할 일·알림·수검률이 전부 부서 단위라서다.
     * 검진 유형은 일반·특수 하나 이상(같이 받으면 겹치는 항목이 빠진다 — 시행규칙 §198④·§206④).
     * 대상자 명단은 [작업공정별 유해인자]에서 재난안전과가 «특수검진: 대상»으로 확인한 공정의 취급 인원을
     * 사람 단위로 합쳐 불러온다(확인 전 = 후보, 비대상 = 불러오지 않음). 담당자가 빼고(사유) 더한다.
     * 대상자 수는 명단에서 센다 — 명단이 없는 옛 기록만 숫자(targetCount)를 그대로 쓴다. */
    var HC_TYPES = ['일반건강검진', '특수건강진단'];
    var HC_OUT_REASONS = ['입원·병가', '휴직', '퇴직·전출', '다른 기관에서 받음(결과 증명 서류 제출)', '그 밖'];
    function hcTypes(r) {
        if (r && r.types && r.types.length) return r.types.slice();
        return r && r.type ? [r.type] : [];
    }
    function hcTypeLabel(types) {
        var g = types.indexOf('일반건강검진') >= 0, sp = types.indexOf('특수건강진단') >= 0;
        return g && sp ? '일반+특수' : sp ? '특수건강진단' : g ? '일반건강검진' : (types[0] || '');
    }
    function hcHasType(r, t) { return hcTypes(r).indexOf(t) >= 0; }
    /* 계획에서 고른 유형(명단 편집 칸) — 부서 기록의 types 는 그 부서에서 실제로 받는 사람이 있는 유형이다.
       환경과에 특수 대상이 없으면 그 기록은 «일반»이다(법정 보고 소견 칸 · 유형 필터가 이것을 본다). */
    function hcPlanTypes(r) { return r && r.planTypes && r.planTypes.length ? r.planTypes.slice() : hcTypes(r); }
    function hcUsedTypes(targets, planTypes) {
        var c = hcCount(targets), out = [];
        if (planTypes.indexOf('일반건강검진') >= 0 && c.general) out.push('일반건강검진');
        if (planTypes.indexOf('특수건강진단') >= 0 && c.special) out.push('특수건강진단');
        return out.length ? out : planTypes.slice();
    }
    /* 사람 줄 — st: 'in' 대상 · 'cand' 후보(재난안전과 확인 전, 세지 않음) · 'out' 이번 제외(사유) */
    function hcCandidates(dept) {
        var map = {}, out = [];
        procs().forEach(function (p) {
            if (p.dept !== dept) return;
            var st = (p.review || {}).hc || '확인 전';
            if (st === '비대상') return;
            (p.workers || []).forEach(function (w) {
                var key = w.wid ? w.wid : 'n:' + w.name;
                var c = map[key];
                if (!c) { c = map[key] = { key: key, wid: w.wid || '', name: w.name, procs: [], hazards: [], src: w.wid ? 'hz' : 'hzname', confirmed: false }; out.push(c); }
                if (c.procs.indexOf(p.proc) < 0) c.procs.push(p.proc);
                (p.hazards || []).forEach(function (h) { if (c.hazards.indexOf(h) < 0) c.hazards.push(h); });
                if (st === '대상') c.confirmed = true;
            });
        });
        return out;
    }
    function tKey(t) { return t.wid ? t.wid : 'n:' + t.name; }
    /* 작업공정에서 불러와 지금 명단에 합친다(저장하지 않는다 — 화면이 고른 뒤 저장).
       직접 더한 사람과 이번 제외한 사람은 그대로 두고, 불러온 사람은 새 자료로 갈아끼운다. */
    function hcMergeCandidates(dept, cur, types) {
        var g = types.indexOf('일반건강검진') >= 0, sp = types.indexOf('특수건강진단') >= 0;
        cur = (cur || []).map(function (t) { return Object.assign({}, t); });
        var keep = {}, out = [], dropped = 0, added = 0;
        cur.forEach(function (t) { keep[tKey(t)] = t; });
        var cands = sp ? hcCandidates(dept) : [];
        var seen = {};
        cands.forEach(function (c) {
            seen[c.key] = 1;
            var old = keep[c.key];
            if (old) {
                old.procs = c.procs.slice(); old.hazards = c.hazards.slice();
                if (old.src === 'roster' || old.src === 'name') old.src = c.src;
                if (old.st === 'cand' && c.confirmed) { old.st = 'in'; old.special = true; old.general = g; }
                out.push(old);
            } else {
                added++;
                out.push({ key: c.key, wid: c.wid, name: c.name, procs: c.procs.slice(), hazards: c.hazards.slice(), src: c.src,
                    general: g && c.confirmed, special: sp && c.confirmed, st: c.confirmed ? 'in' : 'cand', reason: '', note: '' });
            }
        });
        cur.forEach(function (t) {
            if (seen[tKey(t)]) return;
            if (t.src === 'hz' || t.src === 'hzname') {
                if (t.st === 'out') { out.push(t); } else dropped++;
                return;
            }
            out.push(t);
        });
        return { targets: out, added: added, dropped: dropped };
    }
    function hcCount(targets) {
        var c = { in: 0, general: 0, special: 0, out: 0, cand: 0 };
        (targets || []).forEach(function (t) {
            if (t.st === 'in') { c.in++; if (t.general) c.general++; if (t.special) c.special++; }
            else if (t.st === 'out') c.out++; else c.cand++;
        });
        return c;
    }
    /* 명단 검사 — 문구를 돌려준다(없으면 ''). 저장 함수가 다시 본다 */
    function hcTargetsIssue(targets, types, dept) {
        var g = types.indexOf('일반건강검진') >= 0, sp = types.indexOf('특수건강진단') >= 0;
        var pre = dept ? dept + ' — ' : '';
        if (!hcCount(targets).in) return pre + '대상자를 1명 이상 넣으세요.';
        for (var i = 0; i < targets.length; i++) {
            var t = targets[i];
            if (!String(t.name || '').trim()) return pre + '이름이 빈 줄이 있습니다.';
            if (t.st === 'in' && (!g || !t.general) && (!sp || !t.special)) return pre + t.name + ' — 받을 검진(일반·특수)을 하나 이상 고르세요.';
            if (t.st === 'out') {
                if (HC_OUT_REASONS.indexOf(t.reason) < 0) return pre + t.name + ' — 이번 제외 사유를 고르세요.';
                if (t.reason === '그 밖' && !String(t.note || '').trim()) return pre + t.name + ' — 제외 사유를 적으세요.';
            }
        }
        return '';
    }
    function cleanTargets(targets, types) {
        var g = types.indexOf('일반건강검진') >= 0, sp = types.indexOf('특수건강진단') >= 0, seen = {};
        return (targets || []).filter(function (t) {
            var k = tKey(t); if (seen[k]) return false; seen[k] = 1; return true;
        }).map(function (t) {
            var st = t.st === 'out' ? 'out' : t.st === 'cand' ? 'cand' : 'in';
            return { key: tKey(t), wid: t.wid || '', name: String(t.name).trim(), procs: (t.procs || []).slice(), hazards: (t.hazards || []).slice(),
                src: t.src || 'name', general: g && !!t.general, special: sp && !!t.special, st: st,
                reason: st === 'out' ? t.reason : '', note: st === 'out' ? String(t.note || '').trim() : '' };
        });
    }
    function hcBasis(targets, types) {
        var hz = [];
        (targets || []).forEach(function (t) { if (t.st === 'in' && t.special) (t.hazards || []).forEach(function (h) { if (hz.indexOf(h) < 0) hz.push(h); }); });
        var c = hcCount(targets), parts = [];
        if (types.indexOf('특수건강진단') >= 0) parts.push('특수 ' + c.special + '명' + (hz.length ? ' — 유해인자 ' + hz.join(', ') : ''));
        if (types.indexOf('일반건강검진') >= 0) parts.push('일반 ' + c.general + '명');
        return parts.join(' · ');
    }
    function hcPlanIssue(o) {
        var types = (o.types || []).filter(function (t) { return HC_TYPES.indexOf(t) >= 0; });
        if (!types.length) return '검진 유형을 하나 이상 고르세요.';
        if (o.method !== 'visit' && o.method !== 'clinic') return '검진 방식을 고르세요.';
        if (!o.planned) return '검진 시작일을 고르세요.';
        if (o.planned < TODAY) return '검진 시작일은 오늘 이후로 고르세요 — 이미 한 검진은 [결과 등록 및 안내]로 남깁니다.';
        if (!o.plannedEnd || o.plannedEnd < o.planned) return '검진 종료일은 시작일과 같거나 뒤여야 합니다.';
        if (o.method === 'visit' && !o.visitTime) return '출장 검진은 검진 시간을 입력하세요.';
        if (!String(o.agency || '').trim()) return '위탁 검진기관을 입력하세요.';
        if (!o.depts || !o.depts.length) return '대상 부서를 하나 이상 고르세요.';
        for (var i = 0; i < o.depts.length; i++) {
            var d = o.depts[i];
            if (!procCanAct(d.dept)) return d.dept + ' — 그 부서 담당자 또는 재난안전과 담당자가 등록합니다.';
            if (d.contactUid && !contactOk(d.dept, d.contactUid)) return d.dept + ' — 검진 담당자는 그 부서 사람 중에서 고르세요.';
            var iss = hcTargetsIssue(d.targets || [], types, d.dept); if (iss) return iss;
        }
        return '';
    }
    /* 계획 등록 — 다 맞아야 저장한다(일부 부서만 저장하지 않는다). 만든 기록 배열 또는 null */
    function addHealthPlan(o) {
        o = o || {};
        if (hcPlanIssue(o)) return null;
        var types = HC_TYPES.filter(function (t) { return o.types.indexOf(t) >= 0; });
        var d = load(); d.seqPL = (d.seqPL || 0) + 1;
        var planId = 'PL-' + yearOf(o.planned) + '-N' + d.seqPL;
        var period = o.planned + (o.plannedEnd !== o.planned ? ' ~ ' + o.plannedEnd : '');
        var recs = o.depts.map(function (x) {
            d.seqHC++;
            var tg = cleanTargets(x.targets, types), c = hcCount(tg), used = hcUsedTypes(tg, types);
            var rec = { id: 'HC-' + yearOf(o.planned) + '-N' + d.seqHC, year: yearOf(o.planned), planId: planId,
                planTypes: types, types: used, type: hcTypeLabel(used), method: o.method,
                dept: x.dept, agency: String(o.agency).trim(), planned: o.planned, plannedEnd: o.plannedEnd, done: '',
                visitTime: o.method === 'visit' ? o.visitTime : '', contactUid: x.contactUid || '', contactName: x.contactName || '',
                targets: tg, targetCount: c.in, examinedCount: 0, evidence: false, followupNeeded: false, followupDone: false,
                followupResult: '', owner: x.contactName ? x.dept + ' · ' + String(x.contactName).split(' ')[0] : ownerFor(x.dept), reason: '', extraExamDate: '',
                regBy: (global.DYROLE && global.DYROLE.canAct && global.DYROLE.canAct(global.DYROLE.OWNER_DEPT)) ? 'owner' : 'dept',
                reportFiles: [], carcinogen: !!o.carcinogen,
                targetBasis: hcBasis(tg, types),
                history: [{ at: TODAY, actor: actorNow(), event: hcTypeLabel(used) + ' 계획 등록 (' + (o.method === 'visit' ? '출장' : '내원') + ' ' + period +
                    (o.method === 'visit' ? ' ' + o.visitTime : '') + ') · 대상 ' + c.in + '명(일반 ' + c.general + ' · 특수 ' + c.special + ')' +
                    (c.out ? ' · 이번 제외 ' + c.out + '명' : '') + (o.depts.length > 1 ? ' · 같은 계획 ' + o.depts.length + '개 부서' : '') +
                    (x.contactName ? ' · 검진 담당자 ' + x.contactName : '') }] };
            d.health.push(rec);
            return rec;
        });
        save(); return recs;
    }
    /* 사람별 수검 — 명단이 있는 기록은 수검 ☑ 수가 곧 수검자 수다(2026-12-15 4차 통화 · 2단계) */
    function hcSetExamined(r, keys, addOnly) {
        if (!r || !r.targets || !keys) return;
        var on = {}; keys.forEach(function (k) { on[k] = 1; });
        r.targets.forEach(function (t) {
            if (t.st !== 'in') { t.examined = false; return; }
            t.examined = addOnly ? (!!t.examined || !!on[t.key]) : !!on[t.key];
        });
        r.examinedCount = r.targets.filter(function (t) { return t.st === 'in' && t.examined; }).length;
    }
    function hcUnexaminedNames(r) {
        return r && r.targets ? r.targets.filter(function (t) { return t.st === 'in' && !t.examined; }).map(function (t) { return t.name; }) : [];
    }
    /* ================= §210 사후관리 (2026-12-15 4차 통화 · 3단계) =================
     * 특수·수시·임시건강진단 결과 근로 금지·제한 · 작업전환 · 근로시간 단축 · 직업병 확진 의뢰 안내 소견이 있으면
     * (시행규칙 §210③) 부서가 사람마다 조치를 하고 기록하며, 재난안전과가 결과표를 받은 날부터 30일 안에
     * 사후관리 조치결과 보고서(별지 제86호서식)를 관할 지방고용노동관서에 낸다(§210④).
     *   소견   — 대상자 줄의 findings[] (명단이 있는 특수 계열 기록만 · 받은 사람만)
     *   조치   — 대상자 줄의 fu{actions[], etc, doneAt | planDate+planText, explained, files[], by, at}
     *   보고   — 기록의 laborDocs[](온나라 단순 기안 · 결재완료 = 제출) · 연계 전 대체 수단 laborSubmittedAt(날짜만)
     * 사람 이름·소견은 처리하는 사람(재난안전과 담당자 · 그 부서 담당자 · 검진 담당자)에게만 보인다(hcFuCanSee).
     * 이력·알림에는 사람 이름·소견을 싣지 않는다 — 수만. */
    var HC_FINDINGS = ['근로 금지·제한', '작업전환', '근로시간 단축', '직업병 확진 의뢰 안내'];
    var HC_ACTIONS = ['근로 금지·제한', '작업 전환', '작업장소 변경', '근로시간 단축', '야간근로 제한', '직업병 확진 의뢰 안내', '그 밖'];
    function hcUsesFindings(r) { return !!(r && r.targets && hcLegalType(r)); }
    function hcFindingRows(r) {
        return r && r.targets ? r.targets.filter(function (t) { return t.st === 'in' && t.examined && t.findings && t.findings.length; }) : [];
    }
    function hcFuOk(t) {
        var f = t && t.fu;
        return !!(f && f.actions && f.actions.length && (f.doneAt || (f.planDate && f.planText)) && f.explained);
    }
    function hcFuPending(r) { return hcFindingRows(r).filter(function (t) { return !hcFuOk(t); }); }
    /* 소견이 있는 기록의 사후관리 완료 = 소견자 전원 조치 기록(조치일 또는 실시 계획 — §210④ 가 둘 다 인정) */
    function hcFuSync(r) {
        var rows = hcFindingRows(r);
        if (!hcUsesFindings(r) || !rows.length) return;
        var pend = hcFuPending(r).length;
        r.followupNeeded = true;
        r.followupDone = pend === 0;
        r.followupResult = pend === 0 ? '§210 조치 기록 ' + rows.length + '명' : '';
    }
    /* 소견 넣기 — map: 대상자 key → 소견 배열. 받은 사람(examined)만 소견을 갖는다. 소견이 사라진 사람은 조치 기록도 거둔다 */
    function hcSetFindings(r, map) {
        if (!hcUsesFindings(r) || !map) return;
        var had = hcFindingRows(r).length;
        r.targets.forEach(function (t) {
            var f = (t.st === 'in' && t.examined && map[t.key]) ? map[t.key].filter(function (x) { return HC_FINDINGS.indexOf(x) >= 0; }) : [];
            t.findings = f;
            if (!f.length) delete t.fu;
        });
        r.laborReport = hcFindingRows(r).length > 0;
        if (r.laborReport) hcFuSync(r);
        else if (had) { r.followupDone = false; r.followupResult = ''; }
    }
    function hcLaborDocs(r) { return (r && r.laborDocs) || []; }
    function hcLaborDoc(r) { var a = hcLaborDocs(r); return a.length ? a[a.length - 1] : null; }
    /* 보고 공문이 기안함·결재 중이거나 결재완료면 소견·조치 기록·받은 날을 고치지 않는다 — 보낸 보고서와 기록이 갈린다 */
    function hcLaborLock(r) { var d = hcLaborDoc(r); return !!d && ['기안함 전송', '결재중', '결재완료'].indexOf(d.status) >= 0; }
    /* 노동관서 보고 끝 = 보고 공문 결재완료(제출) 또는 연계 전 대체 기록(제출일) */
    function hcLaborDone(r) { var d = hcLaborDoc(r); return !!(r && (r.laborSubmittedAt || (d && d.status === '결재완료'))); }
    /* 사람 이름·소견을 보는 사람 — 처리하는 사람만(2026-12-15 기획 Q9 권장안) */
    function hcFuCanSee(r) {
        var R = global.DYROLE, V = global.DYV2;
        if (!R || !R.current) return true;
        var p = R.current(); if (!p || !r) return false;
        if (r.contactUid && p.uid === r.contactUid) return true;
        if (p.tier !== 'staff') return false;
        return p.deptId === R.OWNER_DEPT || p.deptId === (V && V.deptIdOf ? V.deptIdOf(r.dept) : r.dept);
    }
    function hcFuIssue(r, t, o) {
        if (!r || !r.done) return '결과를 먼저 등록하세요.';
        if (!t || hcFindingRows(r).indexOf(t) < 0) return '사후관리 대상(§210 소견)인 사람이 아닙니다.';
        if (hcLaborLock(r)) return '노동관서 보고 공문을 보낸 뒤에는 조치 기록을 고치지 않습니다 — 반려·반송되면 다시 열립니다.';
        o = o || {};
        var acts = (o.actions || []).filter(function (x) { return HC_ACTIONS.indexOf(x) >= 0; });
        if (!acts.length) return '조치 종류를 하나 이상 고르세요.';
        if (acts.indexOf('그 밖') >= 0 && !String(o.etc || '').trim()) return '«그 밖» 조치 내용을 적으세요.';
        if (o.mode === 'done') {
            if (!o.doneAt) return '조치일을 고르세요.';
            if (o.doneAt < r.done || o.doneAt > TODAY) return '조치일은 검진 실시일과 오늘 사이입니다.';
        } else if (o.mode === 'plan') {
            if (!o.planDate) return '조치 예정일을 고르세요.';
            if (o.planDate < TODAY) return '조치 예정일은 오늘 이후입니다 — 이미 한 조치는 «조치 완료»로 적습니다.';
            if (!String(o.planText || '').trim()) return '실시 계획 내용을 적으세요.';
        } else return '조치 완료 또는 실시 계획을 고르세요.';
        if (!o.explained) return '근로자에게 조치 내용을 설명했는지 확인하세요(§210① — 사업주 의무).';
        return '';
    }
    /* 조치 기록 — 그 부서 담당자 · 재난안전과 담당자(측정·검진 처리와 같은 주체). 받는 값은 hcFuIssue 한 곳에서 본다 */
    function recordHcFu(id, key, o) {
        var r = healthOf(id); if (!r) return { error: '검진 기록을 찾지 못했습니다.' };
        if (!procCanAct(r.dept)) return { error: '조치 기록은 ' + r.dept + ' 담당자 또는 재난안전과 담당자가 합니다.' };
        var t = (r.targets || []).filter(function (x) { return x.key === key; })[0];
        var why = hcFuIssue(r, t, o); if (why) return { error: why };
        var before = hcFuPending(r).length;
        t.fu = {
            actions: o.actions.filter(function (x) { return HC_ACTIONS.indexOf(x) >= 0; }),
            etc: String(o.etc || '').trim(),
            doneAt: o.mode === 'done' ? o.doneAt : '', planDate: o.mode === 'plan' ? o.planDate : '',
            planText: o.mode === 'plan' ? String(o.planText || '').trim() : '',
            explained: true, files: (o.files || []).slice(0, 10), by: actorNow(), at: TODAY
        };
        hcFuSync(r);
        var rows = hcFindingRows(r), left = hcFuPending(r).length;
        pushHist(r, '사후관리 조치 기록 (' + (rows.length - left) + '/' + rows.length + '명)');
        save();
        return { r: r, allDone: before > 0 && left === 0 };
    }
    /* 노동관서 보고 공문 — 저장·회신(DYDOC 단순 기안 · 위험성평가 결과 공문과 같은 상태 규칙) */
    function pushHcLaborDoc(id, doc) {
        var r = healthOf(id); if (!r) return null;
        (r.laborDocs = r.laborDocs || []).push(doc);
        doc.log = [{ at: TODAY, st: doc.status, by: doc.by || '', memo: '온나라 연계기안함 전송 (결재선 없음)' }];
        pushHist(r, '노동관서 보고 공문 보냄 · 연계 번호 ' + doc.no);
        save(); return doc;
    }
    function receiveHcLabor(id, sid, status, memo, extra) {
        var r = healthOf(id); if (!r) return { error: '검진 기록을 찾지 못했습니다.' };
        var doc = hcLaborDocs(r).filter(function (x) { return x.sid === sid; })[0];
        if (!doc) return { error: '문서를 찾지 못했습니다.' };
        if (hcLaborDoc(r) !== doc) return { error: '다시 보내 최신 건이 아닙니다 — 상태를 바꿀 수 없습니다.' };
        if (doc.status !== '기안함 전송' && doc.status !== '결재중') return { error: '이미 ' + doc.status + '된 공문입니다.' };
        if (['결재중', '결재완료', '반려', '반송'].indexOf(status) < 0) return { error: '알 수 없는 상태입니다.' };
        extra = extra || {};
        if (status === '결재완료' && !(extra.prodNo && extra.apprDate)) return { error: '생산등록번호와 결재일이 필요합니다.' };
        if (status === '반려' && !(extra.rejectedAt && String(memo || '').trim())) return { error: '반려일과 사유가 필요합니다.' };
        if (status === '반송' && !String(memo || '').trim()) return { error: '반송 사유가 필요합니다.' };
        ['prodNo', 'apprDate', 'rejectedAt'].forEach(function (k) { if (extra[k]) doc[k] = extra[k]; });
        if (memo) doc.reason = memo;
        doc.status = status;
        (doc.log = doc.log || []).push({ at: TODAY, st: status, by: '온나라', memo: memo || '' });
        pushHist(r, '노동관서 보고 공문 회신 — ' + status + (status === '결재완료' ? ' · ' + extra.prodNo + ' (' + extra.apprDate + ')' : memo ? ' · ' + memo : ''));
        save(); return doc;
    }
    function hcPlanRows(planId) { return planId ? health().filter(function (r) { return r.planId === planId; }) : []; }
    /* 대상자 명단 고치기 — 결과 등록 전만 */
    function setHcTargets(id, targets) {
        var r = healthOf(id); if (!r || r.done || !r.targets) return null;
        if (!procCanAct(r.dept)) return null;
        var types = hcPlanTypes(r);
        if (hcTargetsIssue(targets || [], types, '')) return null;
        var tg = cleanTargets(targets, types), c = hcCount(tg), before = hcCount(r.targets);
        if (JSON.stringify(tg) === JSON.stringify(r.targets)) return r;
        r.targets = tg; r.targetCount = c.in; r.targetBasis = hcBasis(tg, types);
        r.types = hcUsedTypes(tg, types); r.type = hcTypeLabel(r.types);
        pushHist(r, '대상자 명단 수정 · 대상 ' + before.in + ' → ' + c.in + '명(일반 ' + c.general + ' · 특수 ' + c.special + ')' + (c.out ? ' · 이번 제외 ' + c.out + '명' : ''));
        save(); return r;
    }
    /* 검진 기간 바꾸기 — 결과 등록 전만. 호출부가 바뀌었으면 hcAnnounce('plan') */
    function setHcPeriod(id, start, end) {
        var r = healthOf(id); if (!r || r.done || !start) return null;
        if (!procCanAct(r.dept)) return null;
        end = end || start;
        if (start < TODAY || end < start) return null;
        if (r.planned === start && (r.plannedEnd || r.planned) === end) return r;
        var old = hcPeriodText(r);
        r.planned = start; r.plannedEnd = end; r.year = yearOf(start);
        pushHist(r, '검진 기간 변경 · ' + old + ' → ' + hcPeriodText(r));
        save(); return r;
    }
    function hcPeriodText(r) {
        if (!r) return '';
        var t = r.planned || '-';
        if (r.plannedEnd && r.plannedEnd !== r.planned) t += ' ~ ' + r.plannedEnd;
        return t;
    }

    function healthOf(id) { var a = health(); for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; }

    /* «기한 초과»는 예정일이 지났고 실시일이 없을 때(미실시) · 추가검진 예정일이 지났을 때 ·
       유소견 조치결과 제출기한이 지났을 때뿐이다(운영 E04 ③). 실시일이 없으면 수검률은 «-»다(hcRate). */
    function effHealth(r) {
        if (!r.done) {
            /* 검진 기간이면 종료일이 지나야 기한 초과다(2026-12-15 3차 통화 — 내원 검진은 기간 안에 각자 받는다) */
            return isPast(r.plannedEnd || r.planned) ? STATUS.OVERDUE : STATUS.PENDING;
        }
        var unexamined = Math.max(0, (r.targetCount || 0) - (r.examinedCount || 0));
        if (unexamined > 0) {
            return isPast(r.extraExamDate) && r.extraExamDate ? STATUS.OVERDUE : STATUS.SUPPLEMENT;
        }
        if ((r.followupNeeded && !r.followupDone) || (hcLaborReport(r) && !hcLaborDone(r))) {
            /* 법정 보고 대상만 기한 초과가 된다 — 결과표를 받은 날 + 30일(§210④) */
            var fdue = hcLaborReport(r) && !hcLaborDone(r) ? hcLaborDue(r) : '';
            return (fdue && isPast(fdue)) ? STATUS.OVERDUE : STATUS.SUPPLEMENT;
        }
        return STATUS.DONE;
    }
    function hcUnexamined(r) { return Math.max(0, (r.targetCount || 0) - (r.examinedCount || 0)); }
    /* 수검률 — 실시일이 없으면 null(화면은 «-»). 목록·상세가 같은 값을 쓴다(운영 E04 ②) */
    function hcRate(r) {
        if (!r || !r.done || !r.targetCount) return null;
        return Math.round((r.examinedCount || 0) / r.targetCount * 100);
    }
    function hcFollowup(r) { return !!r.followupNeeded && !r.followupDone; }
    /* 법정 보고 대상 검진 유형(§210③) — 이 시스템의 유형은 일반·특수 둘이지만 수시·임시가 생겨도 같은 판정이다 */
    var HC_LEGAL_TYPES = { '특수건강진단': 1, '수시건강진단': 1, '임시건강진단': 1 };
    function hcLegalType(r) { return !!(r && (HC_LEGAL_TYPES[r.type] || hcTypes(r).some(function (t) { return HC_LEGAL_TYPES[t]; }))); }
    function hcLaborReport(r) { return !!(r && r.laborReport && hcLegalType(r) && r.done); }
    /* 결과 통보서를 받은 날 — 없던 옛 행은 실시일로 본다(기한을 늦추는 쪽으로 추정하지 않는다) */
    function hcReceived(r) { return (r && (r.received || r.done)) || ''; }
    function hcLaborDue(r) { return hcReceived(r) ? addDays(hcReceived(r), 30) : ''; }
    /* 부서 사후관리 기한 — 법정 보고 대상이면 노동관서 제출기한, 아니면 법정 기한 없음('') */
    function hcFollowupDue(r) { return hcLaborReport(r) ? hcLaborDue(r) : ''; }
    function setHcLaborSubmit(id, date) {
        var r = healthOf(id); if (!r || !hcLaborReport(r) || !date) return null;
        /* 사람별 소견 기록은 부서 조치 기록이 끝나야 보고서를 낼 수 있다 — 보고 공문 기안과 같은 조건(2026-12-15 검수) */
        if (hcFindingRows(r).length && hcFuPending(r).length) return null;
        if (hcLaborLock(r)) return null;
        r.laborSubmittedAt = date;
        pushHist(r, '노동관서 제출 기록 · ' + date + ' (사후관리 조치결과 보고서)');
        save(); return r;
    }

    function healthSummary(rows) {
        rows = rows || health();
        var s = { rows: rows.length, target: 0, examined: 0, unexamined: 0, followup: 0, overdue: 0 };
        rows.forEach(function (r) {
            s.target += (r.targetCount || 0);
            s.examined += (r.examinedCount || 0);
            s.unexamined += hcUnexamined(r);
            if (hcFollowup(r)) s.followup++;
            if (effHealth(r).key === 'OVERDUE') s.overdue++;
        });
        return s;
    }

    /* 인력평가 연계 지표 — 부서 스코프(당해연도) */
    function healthLink(dept) {
        var rows = health().filter(function (r) { return r.year === CURYEAR && (!dept || r.dept === dept); });
        var s = healthSummary(rows);
        s.rate = s.target ? Math.round(s.examined / s.target * 100) : null;
        return s;
    }

    /* ================= 건강검진 안내 (2026-12-15 — 결과 안내 공문 걷음, 작업환경측정과 같은 모양) =================
     * 결과 안내 공문(2026-11-16)은 걷었다 — 결과 등록이 곧 안내다(hcAnnounce). 옛 공문 기록(hcDocs)은 이력으로만
     * 남고 화면에 내지 않는다. 공문이 없으므로 결과를 묶을 원본도 없다 — hcLockOf 는 호출부 호환으로만 남고 언제나 null. */
    function hcDocs() { var d = load(); return d.hcDocs || (d.hcDocs = []); }
    function hcLockOf(rowId) { return null; }
    function hcYearRows(year) { return health().filter(function (r) { return String(r.year) === String(year); }); }
    /* 안내 알림 — 'plan' 검진 일정(계획 등록 · 검진 담당자·시간 지정 · 예정일 변경) / 'result' 결과 등록 / 'edit' 결과 수정.
     * 본문에 수치(수검·미검진·사후관리 대상)를 싣지 않는다 — 부서 인원이 적으면 집계가 사람을 가리키고 알림은 화면보다
     * 넓게 퍼진다(SCR-ADMIN-002 §6 · 산안법 §132②·③). 결과는 권한 있는 화면에서 본다. 받는 사람·권한·본인 제외는
     * 작업환경측정과 같은 contactRecipients 한 곳이다. 보낸 이름 목록을 돌려준다. */
    function hcAnnounce(r, kind) {
        var L = global.DYLayout, V = global.DYV2, R = global.DYROLE;
        if (!r || !L || !L.ntfPush) return [];
        if (R && R.canAct && !R.canAct(V && V.deptIdOf ? V.deptIdOf(r.dept) : r.dept)) return [];
        var fuN = hcFindingRows(r).length;
        var to = kind === 'fuDone' ? ownerRecipients() : contactRecipients(r, kind);
        if (!to.length) return [];
        /* 사람 이름·소견·인원수는 싣지 않는다 — 기한만(§132 · 기획 3-5 ⑥ · 작은 부서에서는 수도 사람을 가리킨다) */
        var title = kind === 'fuDone'
            ? '[건강검진] ' + r.dept + ' ' + r.type + ' 사후관리 조치 기록이 끝났습니다 — 노동관서 보고 공문을 기안하세요 · 기한 ' + hcLaborDue(r)
            : (kind === 'result' || kind === 'edit') && fuN && !r.followupDone
            ? '[건강검진] ' + r.dept + ' ' + r.type + ' 결과가 ' + (kind === 'edit' ? '바뀌었습니다' : '등록됐습니다') + ' — 사후관리 조치 요청(§210) · 기한 ' + hcLaborDue(r) + ' · 조치 내용을 기록해 주세요'
            : kind === 'plan'
            ? '[건강검진] ' + r.dept + ' ' + r.type + ' ' + hcPeriodText(r) + (r.method === 'clinic' ? ' 내원 검진' : r.method === 'visit' ? ' 출장 검진' : '') + (r.visitTime ? ' ' + r.visitTime : '') +
                (r.agency && r.agency !== '미지정' ? ' · ' + r.agency : '') + ' — 대상자가 검진을 받도록 안내해 주세요'
            : '[건강검진] ' + r.dept + ' ' + r.type + ' 결과가 ' + (kind === 'edit' ? '바뀌었습니다' : '등록됐습니다') + ' — 미검진자 추가검진·사후관리가 있으면 내 할일에 생깁니다';
        L.ntfPush({ cat: 'workenv', catLabel: '건강검진', title: title, toUids: to,
            href: 'health-exam-detail.html?id=' + encodeURIComponent(r.id), work: 'my-work.html' });
        var names = to.map(uidName);
        notify('hc', r.id, names.join('·') + (kind === 'plan' ? ' · 검진 일정 안내' : kind === 'fuDone' ? ' · 사후관리 조치 기록 완료 안내' : kind === 'edit' ? ' · 바뀐 결과 안내' : ' · 결과 안내'));
        return names;
    }
    /* 검진 담당자·검진 시간 지정 — 검진 전 건만(옛 건이 이 길로 담당자를 얻는다). 알림은 호출부가 hcAnnounce 로 */
    function setHcVisit(id, o) {
        var r = healthOf(id); if (!r || r.done || !o) return null;
        if ((r.method !== 'clinic' && !o.visitTime) || !o.contactUid || !contactOk(r.dept, o.contactUid)) return null;
        var R = global.DYROLE, V = global.DYV2;
        if (R && R.canAct && !R.canAct(V && V.deptIdOf ? V.deptIdOf(r.dept) : r.dept)) return null;
        var before = (r.method === 'clinic' ? '내원' : (r.visitTime || '시간 미정')) + ' · ' + (r.contactName || '담당자 미지정');
        r.visitTime = r.method === 'clinic' ? '' : o.visitTime; r.contactUid = o.contactUid; r.contactName = o.contactName || '';
        pushHist(r, '검진 담당자·검진 시간 지정 · ' + before + ' → ' + (r.method === 'clinic' ? '내원' : r.visitTime) + ' · ' + r.contactName);
        save(); return r;
    }
    function hcReportFiles(r) {
        if (!r) return [];
        if (r.reportFiles && r.reportFiles.length) return r.reportFiles;
        return r.evidence ? [{ name: (r.agency || '검진기관') + ' ' + r.type + ' 결과 통보서(' + r.year + ').pdf', sample: true }] : [];
    }
    /* 결과 수정 — 언제든(결과 안내 공문을 걷어 잠금이 없다, 2026-12-15). 바뀌면 호출부가 hcAnnounce 로 다시 안내한다 */
    function editHealthResult(id, opts) {
        var r = healthOf(id); if (!r || !r.done) return null;
        var R = global.DYROLE, V = global.DYV2;
        if (R && R.canAct && !R.canAct(V && V.deptIdOf ? V.deptIdOf(r.dept) : r.dept)) return null;
        opts = opts || {};
        var before = r.examinedCount + '/' + r.targetCount + (r.followupNeeded ? ' · 사후관리 대상' : '');
        if (opts.doneDate) r.done = opts.doneDate;
        if (r.targets && opts.examinedKeys) hcSetExamined(r, opts.examinedKeys, false);
        else if (opts.examinedCount != null) r.examinedCount = Math.min(r.targetCount || 0, opts.examinedCount);
        var lock = hcLaborLock(r);
        if (opts.followupNeeded != null) { r.followupNeeded = !!opts.followupNeeded; if (!r.followupNeeded) { r.followupDone = false; r.followupResult = ''; } }
        /* 보고 공문을 보낸 뒤에는 소견·받은 날을 고치지 않는다(보낸 보고서와 갈린다) — 반려·반송되면 다시 열린다 */
        if (!lock) {
            if (hcUsesFindings(r) && opts.findings) hcSetFindings(r, opts.findings);
            else if (opts.laborReport != null) r.laborReport = !!(r.followupNeeded && opts.laborReport && hcLegalType(r));
            /* 결과표 받은 날은 보고 소견이 있을 때만 남는다(§210④ 기한의 시작점) */
            if (r.laborReport) { if (opts.received) r.received = opts.received; if (!r.received) r.received = r.done; }
            else { r.received = ''; r.laborSubmittedAt = ''; }
        }
        if (hcFindingRows(r).length) hcFuSync(r);
        pushHist(r, '결과 수정 · ' + before + ' → ' + r.examinedCount + '/' + r.targetCount + (r.followupNeeded ? ' · 사후관리 대상' : ''));
        save(); return r;
    }
    /* 할 일 — 부서: 결과가 등록된 건의 미검진자 추가검진 · 사후관리(결과 등록이 곧 안내다, 2026-12-15)
     *          재난안전과: 노동관서 보고(시행규칙 §210③·④ — 사업주 의무라 그대로) */
    function hcTodos(deptId) {
        var V = global.DYV2, R = global.DYROLE, out = [];
        var owner = R && R.OWNER_DEPT ? R.OWNER_DEPT : 'safety';
        health().forEach(function (r) {
            var did = V && V.deptIdOf ? V.deptIdOf(r.dept) : r.dept;
            if (did !== deptId || !r.done) return;
            if (hcUnexamined(r) > 0) out.push({ kind: 'extra', row: r, due: r.extraExamDate || '' });
            /* §210 소견 사후관리는 추가검진을 기다리지 않는다 — 기한이 결과표를 받은 날부터 흐른다(2026-12-15 3단계). 옛 기록은 종전대로 추가검진 뒤 */
            if (hcFollowup(r) && (hcFindingRows(r).length || hcUnexamined(r) === 0)) out.push({ kind: 'followup', row: r, due: hcFollowupDue(r) });
        });
        if (deptId === owner) {
            /* 노동관서 제출 — 결과를 등록하는 순간 생긴다(작업환경측정 labor 와 같다) */
            health().forEach(function (r) {
                var due = legalSubmitDue('hc', r);
                /* 부서가 직접 등록한 검진도 노동관서 보고는 사업주(재난안전과)가 한다 — 작업환경측정 labor 와 같다 */
                if (due) out.push({ kind: 'labor', row: r, due: due.date });
            });
        }
        return out;
    }

    /* 알림(재촉)을 낼 수 있는가 — 부서에 남은 일이 있을 때만(측정·검진 전 · 개선조치 · 추가검진 · 사후관리).
       상세 화면의 버튼과 보내기 함수가 이 한 곳을 본다. */
    function weNotifyOpen(r) { return !!r && (!r.done || weNeedsImprove(r)); }
    function hcNotifyOpen(r) { return !!r && (!r.done || hcUnexamined(r) > 0 || hcFollowup(r)); }

    /* ================= 공용 처리 액션(양 모듈 공유) ================= */
    /* 증빙/결과보고서 등록
     * 작업환경측정 첨부는 **용도가 둘**이다(기획확인 4차 3-1, 2026-10-06):
     *   '결과보고서' — 측정 완료 판정의 근거. 다시 올리면 이전 판을 지우지 않고 판 번호를 올린다
     *                 (측정 결과 서류 보존 — 산안법 시행규칙 §241① 5년, 고시 물질 30년)
     *   '개선 증빙'  — 개선 완료 판정의 근거(조치 후 증빙)
     * 종전에는 어느 버튼으로 올려도 결과보고서로 저장돼, 개선 증빙을 올리면 «보고서가 있다»가 됐다. */
    function attachEvidence(kind, id, label, fileName) {
        var r = (kind === 'we') ? workEnvOf(id) : healthOf(id);
        if (!r) return null;
        if (kind === 'we') {
            if (label === '개선 전 사진') {
                r.beforePhoto = true;
                pushHist(r, '개선 전 사진 등록' + (fileName ? ' · ' + fileName : ''));
            } else if (label === '개선 증빙') {
                r.afterPhoto = true;
                pushHist(r, '개선 증빙 등록' + (fileName ? ' · ' + fileName : ''));
            } else {
                /* 결과 안내 공문을 보낸 뒤에는 결과보고서를 바꾸지 않는다 — 공문 붙임과 시스템 기록이 갈린다 */
                if (weLockOf(r.id)) return null;
                r.reportVersions = (r.reportVersions || (r.report ? 1 : 0)) + 1;
                r.report = true;
                if (fileName) (r.reportFiles = r.reportFiles || []).push({ name: fileName, at: TODAY, by: actorNow() });
                pushHist(r, '결과보고서 등록' + (fileName ? ' · ' + fileName : '') + (r.reportVersions > 1 ? ' · 제' + r.reportVersions + '판(이전 판 보존)' : ''));
            }
        } else {
            /* 결과보고서(실시 증빙)는 실시일이 있어야 붙는다(운영 E04, 2026-11-04) —
               «미실시인데 결과보고서 첨부됨»이 생기면 상태(기한 초과)와 증빙이 서로 다른 말을 한다.
               화면 두 곳(목록·상세)이 같은 판정을 보도록 저장 계층에서 막는다. */
            /* 결과 통보서·결과표는 이 시스템에 올리지 않는다(2026-12-15 4차 통화 — 개인정보가 많고 결과는 검진기관이
               근로자에게 직접 보낸다, 시행규칙 §209①·②). 보존(§241② 5년·고시 물질 30년)은 재난안전과가 시스템 밖에서 한다.
               옛 기록의 reportFiles 는 이력으로만 남는다. */
            return null;
            if (fileName) (r.reportFiles = r.reportFiles || []).push({ name: fileName, at: TODAY, by: actorNow() });
            pushHist(r, (label || '증빙파일') + ' 등록' + (fileName ? ' · ' + fileName : ''));
        }
        save(); return r;
    }
    /* 미완료(미실시) 사유 입력 */
    function setReason(kind, id, reason, expectedDone) {
        var r = (kind === 'we') ? workEnvOf(id) : healthOf(id);
        if (!r) return null;
        r.reason = reason || '';
        if (kind === 'we' && expectedDone != null) r.expectedDone = expectedDone;
        if (kind === 'hc' && expectedDone != null) r.extraExamDate = expectedDone;
        pushHist(r, '미완료 사유 등록' + (expectedDone ? ' · 예상완료일 ' + expectedDone : ''));
        save(); return r;
    }
    /* 기한 재설정 (작업환경=개선기한/예정일, 건강=예정일/추가검진일) */
    function resetDue(kind, id, field, value) {
        var r = (kind === 'we') ? workEnvOf(id) : healthOf(id);
        if (!r) return null;
        var old = r[field] || '-';
        r[field] = value;
        pushHist(r, '기한 재설정 (' + field + ') ' + old + ' → ' + value);
        save(); return r;
    }
    /* 알림 — 시스템 안 «내 할일» 알림이다(문자·메일 없음). 새올 포틀릿에는 내 할일 대기 건수가 보인다 */
    function notify(kind, id, to) {
        var r = (kind === 'we') ? workEnvOf(id) : healthOf(id);
        if (!r) return null;
        pushHist(r, '내 할일 알림 → ' + (to || r.owner), actorNow());
        save(); return r;
    }
    /* 완료 처리 — 작업환경: 측정 실시 확정 or 개선조치 완료 / 건강: 검진 완료 or 사후관리 완료 */
    function completeWorkEnv(id, opts) {
        var r = workEnvOf(id); if (!r) return null;
        opts = opts || {};
        if (!r.done) {
            r.done = opts.doneDate || TODAY;
            r.result = opts.result || '적정';
            if (r.result === '개선 필요') {
                r.improveReq = opts.improveReq || r.improveReq; r.improveDue = opts.improveDue || r.improveDue;
                r.exceed = !!opts.exceed;
            }
            pushHist(r, '측정 실시 완료 · 결과 「' + r.result + '」' + (r.exceed ? ' · 노출기준 초과' : ''));
        } else if (opts.doneDate) {
            /* 이미 완료한 건에 측정 완료를 다시 저장하지 않는다 — 고치려면 [결과 수정](공문 전까지) */
            return null;
        } else if (weNeedsImprove(r)) {
            r.improveDone = true; r.afterPhoto = true;
            r.improveDoneAt = opts.improveDoneAt || TODAY;
            r.improveResult = opts.improveResult || r.improveResult || '';
            pushHist(r, '개선조치 완료 · ' + r.improveResult + ' · 조치 후 증빙 등록');
        }
        save(); return r;
    }
    function completeHealth(id, opts) {
        var r = healthOf(id); if (!r) return null;
        opts = opts || {};
        if (!r.done) {
            r.done = opts.doneDate || TODAY;
            if (r.targets && opts.examinedKeys) hcSetExamined(r, opts.examinedKeys, false);
            else if (opts.examinedCount != null) r.examinedCount = Math.min(r.targetCount || 0, opts.examinedCount);   // 수검자 ≤ 대상자 상한
            /* 사후관리 대상 여부는 결과 통보서를 받는 이 시점에만 정해진다.
               종전에는 시드 밖에서 이 값을 true 로 만드는 코드가 없어, 새로 등록한
               검진은 유소견자가 나와도 사후관리 축이 영영 열리지 않았다(완료 버튼이
               hcFollowup 을 보고 나오는데 그 값이 늘 false 였다). */
            if (opts.followupNeeded != null) r.followupNeeded = !!opts.followupNeeded;
            /* 명단이 있는 특수 계열 기록은 소견을 사람마다 받는다(§210③ — 3단계). 옛 기록은 체크 하나 그대로 */
            if (hcUsesFindings(r) && opts.findings) hcSetFindings(r, opts.findings);
            else r.laborReport = !!(r.followupNeeded && opts.laborReport && hcLegalType(r));
            /* 결과표 받은 날은 노동관서 보고 기한(§210④ 받은 날 + 30일)의 시작점이라 보고 소견이 있을 때만 받는다 */
            r.received = r.laborReport ? (opts.received || TODAY) : '';
            pushHist(r, '검진 실시 완료 (수검 ' + r.examinedCount + '/' + r.targetCount + (r.received ? ' · 결과표 받은 날 ' + r.received : '') + ')'
                + (r.followupNeeded ? ' · 사후관리 대상' : '') + (r.laborReport ? ' · 노동관서 보고 대상' + (hcFindingRows(r).length ? ' ' + hcFindingRows(r).length + '명' : '') : ''));
        } else if (hcUnexamined(r) > 0 && r.targets && opts.examinedKeys) {
            /* 명단이 있으면 추가검진은 받은 사람을 체크한다 — 늘리기만 한다 */
            var before = r.examinedCount;
            hcSetExamined(r, opts.examinedKeys, true);
            if (r.examinedCount === before) return null;
            pushHist(r, '추가검진 반영 (수검 ' + r.examinedCount + '/' + r.targetCount + ')');
        } else if (hcUnexamined(r) > 0 && opts.examinedCount != null) {
            /* 추가검진은 누적 수검자를 늘리기만 한다 — 줄이는 것은 결과 수정(공문 전)의 몫이다.
               공문을 보낸 뒤 줄이면 공문 별지의 수검 인원과 기록이 갈린다. */
            if (opts.examinedCount < (r.examinedCount || 0)) return null;
            r.examinedCount = Math.min(r.targetCount, opts.examinedCount);
            pushHist(r, '추가검진 반영 (수검 ' + r.examinedCount + '/' + r.targetCount + ')');
        } else if (hcFollowup(r)) {
            /* 소견이 있는 기록은 사람마다 조치 기록으로만 끝난다(recordHcFu) — 한 줄 실적으로 닫지 않는다 */
            if (hcFindingRows(r).length) return null;
            r.followupDone = true;
            r.followupResult = opts.followupResult || r.followupResult || '';
            pushHist(r, '사후관리 완료 · ' + r.followupResult);
        }
        save(); return r;
    }

    /* ================= 작업공정별 유해인자 (2026-12-15 2차 통화) =================
     * 부서가 작업 공정마다 유해인자 · MSDS · 취급 인원을 올리고, 재난안전과가 받아 위탁 보건관리 업체에 넘겨
     * 작업환경측정·특수건강진단 대상인지 확인한다. 측정·검진 두 화면이 같은 기록을 본다(버튼 하나 · 창 하나).
     * 등록·수정·삭제 = 그 부서 담당자 · 재난안전과 담당자(DYROLE.canAct(부서)) / 대상 확인 결과 = 재난안전과 담당자.
     * 확인 결과는 계획을 자동으로 만들지 않는다 — 상·하반기 대상 선정은 주무관 회신 대기다. */
    var REVIEW_STATES = ['확인 전', '대상', '비대상'];
    function procs() { var d = load(); return d.procs || (d.procs = []); }
    function procOf(id) { var a = procs(); for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; }
    function procCanAct(dept) {
        var R = global.DYROLE, V = global.DYV2;
        return !R || !R.canAct || R.canAct(V && V.deptIdOf ? V.deptIdOf(dept) : dept);
    }
    function procCanReview() { var R = global.DYROLE; return !R || !R.canAct || R.canAct(R.OWNER_DEPT); }
    function procInScope(p) {
        var R = global.DYROLE, V = global.DYV2;
        return !R || !R.inScope || R.inScope(V && V.deptIdOf ? V.deptIdOf(p.dept) : p.dept);
    }
    function splitHazards(v) {
        var a = Array.isArray(v) ? v : String(v || '').split(/[,，·、\n]/);
        var seen = {}, out = [];
        a.forEach(function (x) { x = String(x || '').trim(); if (x && !seen[x]) { seen[x] = 1; out.push(x); } });
        return out;
    }
    /* 입력 검사 한 곳 — 빈 문자열이면 통과, 아니면 사유 */
    function procIssue(o) {
        if (!o || !o.dept) return '부서를 고르세요.';
        if (!String(o.proc || '').trim()) return '작업 공정을 입력하세요.';
        if (!splitHazards(o.hazards).length) return '유해인자를 1개 이상 입력하세요.';
        if (!(o.workers || []).filter(function (w) { return w && String(w.name || '').trim(); }).length) return '취급 인원을 1명 이상 등록하세요.';
        if ((o.msds || []).length > 10) return 'MSDS 는 최대 10개까지 올립니다.';
        return '';
    }
    function cleanWorkers(arr) {
        var seen = {}, out = [];
        (arr || []).forEach(function (w) {
            var n = String((w && w.name) || '').trim(); if (!n) return;
            var k = (w.wid || '') + '|' + n; if (seen[k]) return; seen[k] = 1;
            out.push({ wid: w.wid || '', name: n });
        });
        return out;
    }
    function emptyReview() { return { we: '확인 전', hc: '확인 전', note: '', by: '', at: '' }; }
    function addProc(o) {
        o = o || {};
        if (procIssue(o) || !procCanAct(o.dept)) return null;
        var d = load(); d.seqHP = (d.seqHP || 0) + 1;
        var rec = { id: 'HP-N' + d.seqHP, dept: o.dept, siteId: o.siteId || '', site: o.site || '', proc: String(o.proc).trim(),
            hazards: splitHazards(o.hazards), msds: (o.msds || []).slice(), workers: cleanWorkers(o.workers),
            review: emptyReview(), regBy: actorNow(), regAt: TODAY,
            history: [{ at: TODAY, actor: actorNow(), event: '작업공정 등록 · ' + String(o.proc).trim() +
                ' (취급 ' + cleanWorkers(o.workers).length + '명 · MSDS ' + (o.msds || []).length + '건)' }] };
        procs().push(rec); save(); return rec;
    }
    /* 고치면 대상 확인 결과는 «확인 전»으로 돌아간다 — 옛 MSDS 로 내린 판단이 새 자료의 판단으로 읽히지 않게 */
    function updateProc(id, o) {
        var r = procOf(id); if (!r || !o) return null;
        var next = { dept: r.dept, proc: o.proc, hazards: o.hazards, workers: o.workers, msds: o.msds };
        if (procIssue(next) || !procCanAct(r.dept)) return null;
        var sig = function (x) { return JSON.stringify([x.siteId || '', String(x.proc || '').trim(), splitHazards(x.hazards), (x.msds || []).map(function (f) { return f.name + '|' + (f.fid || ''); }), cleanWorkers(x.workers)]); };
        var changed = sig(r) !== sig(o);
        if (!changed) return r;
        r.siteId = o.siteId || ''; r.site = o.site || ''; r.proc = String(o.proc).trim();
        r.hazards = splitHazards(o.hazards); r.msds = (o.msds || []).slice(); r.workers = cleanWorkers(o.workers);
        var hadReview = r.review && (r.review.we !== '확인 전' || r.review.hc !== '확인 전');
        r.review = emptyReview(); r.updAt = TODAY; r.sample = false;
        pushHist(r, '작업공정 수정 · ' + r.proc + ' (취급 ' + r.workers.length + '명 · MSDS ' + r.msds.length + '건)' + (hadReview ? ' — 대상 확인 결과를 «확인 전»으로 되돌림' : ''));
        save(); return r;
    }
    function removeProc(id) {
        var r = procOf(id); if (!r || !procCanAct(r.dept)) return false;
        var d = load(); d.procs = procs().filter(function (x) { return x.id !== id; }); save(); return true;
    }
    function setProcReview(id, o) {
        var r = procOf(id); if (!r || !o || !procCanReview()) return null;
        if (REVIEW_STATES.indexOf(o.we) < 0 || REVIEW_STATES.indexOf(o.hc) < 0) return null;
        var note = String(o.note || '').trim();
        if ((o.we !== '확인 전' || o.hc !== '확인 전') && !note) return null;
        r.review = { we: o.we, hc: o.hc, note: note, by: actorNow(), at: TODAY };
        pushHist(r, '대상 확인 결과 기록 · 측정 ' + o.we + ' · 특수건강진단 ' + o.hc);
        save(); return r;
    }
    function procPending(p) { var v = (p && p.review) || {}; return !!p && (v.we === '확인 전' || v.hc === '확인 전'); }
    /* 알림 — 'reg' 부서 등록·수정 → 재난안전과 담당자 / 'review' 대상 확인 결과 → 그 부서 담당자.
       받는 사람은 DYADM.deptContacts 한 곳(없으면 부서장) · 본인 제외. 보낸 이름 목록을 돌려준다. */
    function procAnnounce(p, kind) {
        var L = global.DYLayout, V = global.DYV2, R = global.DYROLE, A = global.DYADM;
        if (!p || !L || !L.ntfPush) return [];
        var did = kind === 'review' ? (V && V.deptIdOf ? V.deptIdOf(p.dept) : p.dept) : (R && R.OWNER_DEPT ? R.OWNER_DEPT : 'safety');
        var c = A && A.deptContacts ? A.deptContacts(did) : null;
        var people = c ? c.people : (R && R.leadOf && R.leadOf(did) ? [R.leadOf(did)] : []);
        var me = R && R.current ? R.current() : null;
        var to = people.map(function (x) { return x && x.uid; }).filter(function (u) { return u && (!me || u !== me.uid); });
        if (!to.length) return [];
        var title = kind === 'review'
            ? '[유해인자] ' + p.dept + ' ' + p.proc + ' 대상 확인 — 작업환경측정 ' + p.review.we + ' · 특수건강진단 ' + p.review.hc
            : '[유해인자] ' + p.dept + ' ' + p.proc + ' 작업공정 ' + (p.updAt ? '변경' : '등록') + ' — 유해인자 ' + p.hazards.length + '종 · MSDS ' + p.msds.length + '건 · 대상 확인 필요';
        L.ntfPush({ cat: 'workenv', catLabel: '작업공정 유해인자', title: title, toUids: to,
            href: 'work-env.html?hz=' + encodeURIComponent(p.id), work: 'my-work.html' });
        var names = to.map(uidName);
        pushHist(p, '내 할일 알림 → ' + names.join('·')); save();
        return names;
    }

    /* ================= 부서 목록(조직도 파생) ================= */
    function depts() {
        var out = [];
        if (global.DYV2 && DYV2.orgWalk) {
            DYV2.orgWalk(function (n) {
                if (n.type === 'dept' || n.type === 'office' || n.type === 'town') out.push(n.name);
            });
        }
        return out;
    }

    var api = {
        TODAY: TODAY, CURYEAR: CURYEAR, STATUS: STATUS, icon: icon,
        daysLeft: daysLeft, isPast: isPast, reset: reset, depts: depts,
        retentionOf: retentionOf, addDays: addDays, legalSubmitDue: legalSubmitDue, halfLabel: halfLabel,
        /* 작업환경측정 */
        workEnv: workEnv, workEnvOf: workEnvOf, addWorkEnv: addWorkEnv, effWorkEnv: effWorkEnv,
        weMeasured: weMeasured, weNeedsImprove: weNeedsImprove,
        workEnvSummary: workEnvSummary, workEnvLink: workEnvLink,
        weNotifyOpen: weNotifyOpen, hcNotifyOpen: hcNotifyOpen,
        regByOf: regByOf, weDocs: weDocs, weLockOf: weLockOf, weAnnounce: weAnnounce, setWeVisit: setWeVisit, weContactOk: weContactOk, contactOk: contactOk, halfRows: halfRows,
        reportFiles: reportFiles,
        flowCur: flowCur, flowHtml: flowHtml, markNow: markNow,
        remeasureDue: remeasureDue, setLaborSubmit: setLaborSubmit, editWorkEnvResult: editWorkEnvResult, weTodos: weTodos,
        /* 건강검진 */
        health: health, healthOf: healthOf, addHealth: addHealth, effHealth: effHealth, hcRate: hcRate,
        hcUnexamined: hcUnexamined, hcFollowup: hcFollowup,
        hcDocs: hcDocs, hcLockOf: hcLockOf, hcLegalType: hcLegalType, hcLaborReport: hcLaborReport, hcReceived: hcReceived, hcLaborDue: hcLaborDue, hcFollowupDue: hcFollowupDue, setHcLaborSubmit: setHcLaborSubmit, noticeDue: noticeDue, hcYearRows: hcYearRows,
        hcReportFiles: hcReportFiles, hcAnnounce: hcAnnounce, setHcVisit: setHcVisit,
        HC_TYPES: HC_TYPES, HC_OUT_REASONS: HC_OUT_REASONS, hcTypes: hcTypes, hcPlanTypes: hcPlanTypes, hcTypeLabel: hcTypeLabel, hcHasType: hcHasType,
        hcCandidates: hcCandidates, hcMergeCandidates: hcMergeCandidates, hcCount: hcCount, hcTargetsIssue: hcTargetsIssue, hcPlanIssue: hcPlanIssue,
        addHealthPlan: addHealthPlan, hcPlanRows: hcPlanRows, hcUnexaminedNames: hcUnexaminedNames,
        HC_FINDINGS: HC_FINDINGS, HC_ACTIONS: HC_ACTIONS, hcUsesFindings: hcUsesFindings, hcFindingRows: hcFindingRows, hcFuOk: hcFuOk,
        hcFuPending: hcFuPending, hcFuCanSee: hcFuCanSee, hcFuIssue: hcFuIssue, recordHcFu: recordHcFu,
        hcLaborDocs: hcLaborDocs, hcLaborDoc: hcLaborDoc, hcLaborLock: hcLaborLock, hcLaborDone: hcLaborDone,
        pushHcLaborDoc: pushHcLaborDoc, receiveHcLabor: receiveHcLabor, setHcTargets: setHcTargets, setHcPeriod: setHcPeriod, hcPeriodText: hcPeriodText,
        editHealthResult: editHealthResult, hcTodos: hcTodos,
        healthSummary: healthSummary, healthLink: healthLink,
        /* 작업공정별 유해인자 */
        REVIEW_STATES: REVIEW_STATES, procs: procs, procOf: procOf, addProc: addProc, updateProc: updateProc, removeProc: removeProc,
        setProcReview: setProcReview, procAnnounce: procAnnounce, procIssue: procIssue, procPending: procPending,
        procCanAct: procCanAct, procCanReview: procCanReview, procInScope: procInScope, splitHazards: splitHazards,
        /* 공용 처리 */
        attachEvidence: attachEvidence, setReason: setReason, resetDue: resetDue,
        notify: notify, completeWorkEnv: completeWorkEnv, completeHealth: completeHealth
    };
    global.DYSH = global.DYSH || {};
    Object.keys(api).forEach(function (k) { global.DYSH[k] = api[k]; });
})(window);
