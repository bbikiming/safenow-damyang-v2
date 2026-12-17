/* =========================================================================
 * DYCON — 도급·용역·위탁 계약 원장 (2026-10-15 신설)
 * -------------------------------------------------------------------------
 * 도급관리(SCR-SBM-004)와 조직 › 공사별 안전관리자 선임 현황(SCR-SBM-002 §4-5)이
 * **같은 원장**을 읽는다. 종전에는 두 화면이 각자 배열(CONTRACT_BIZ_STATE ·
 * ORG_CONSTRUCTION_STATE)을 들고 있어 같은 공사의 금액·기간이 화면마다 갈릴 수
 * 있었다(SCR-SBM-002 §6 «같은 원장을 쓴다»).
 *
 * 계약이 들어오는 경로는 둘이다 — e호조 계약대장 **파일 반입**(주관부서 담당자)과
 * **직접 등록**(e호조에 없는 계약). 법정 의무(산업안전보건관리비 계상 · 기술지도 계약 ·
 * 안전보건대장 작성)는 구분·금액으로 자동으로 붙고, 그 계약 감독부서 담당자가 항목마다
 * «했음 / 안 함»을 남긴다(11-20 팀장 보고 14:45). 2026-11-26 — 점검 대상 판정·반기 점검표·
 * 위험성평가 확인·수급인 평가·서약서 축을 걷었다(기획-도급관리-할일·알림-레거시정리-20261126 §6).
 *
 * 계약 원장 값(관리번호·계약종류·계약명·계약일자·준공예정일자·총계약금액·업체명·
 * 사업자등록번호·감독부서)은 이 시스템이 고치지 않는다 — 다음 반입에 덮인다.
 * 사람이 정하는 값(구분·감독부서 고침·건축허가 대상·착공일 보완·법정 의무 체크·
 * 안전관리자)은 반입이 덮지 않는다.
 *
 * 근거 — 도급관리 정의서 §6 «e호조 계약대장 파일 반입» · «점검 항목 생성 규칙»,
 *        `docs/planning/전달-개발-e호조계약대장-회신-20261015-v1.md`
 * ========================================================================= */
(function (global) {
    'use strict';
    const V = () => global.DYV2;
    const R = () => global.DYROLE;
    const SKEY = 'dy-contract-v7';   /* v3(2026-11-25): 법정 3항목 이행 체크(chk) · v4(같은 날): 체크 변경 이력(chkLog) · v7(2026-11-26): 판정 축 제거 */

    /* 파일 머리글 — 줄바꿈·공백을 지운 이름으로 찾는다(실제 파일 머리글이 «계약해지\r\n여부»처럼 줄이 갈려 있다).
       열 순서로 찾지 않는다 — e호조 화면에서 내려받는 열 구성이 바뀌어도 이름이 같으면 읽힌다. */
    const COLS = {
        mngNo: '계약대장관리번호', kind: '계약종류', name: '계약명', signed: '계약일자',
        end: '준공예정일자', amount: '총계약금액', co: '업체명', brn: '사업자등록번호', dept: '감독부서',
    };
    /* 받아 두는 칸 — 없어도 반입은 된다. 해지여부는 법정 의무 체크에서 거르는 필터, 계약내용은 [수정] 판단 근거,
       신규/장기는 «장기계속» 표시에만 쓴다. */
    const KEEP = { cancel: '계약해지여부', content: '계약내용', term: '신규/장기' };
    const LEDGER = ['kind', 'name', 'signed', 'start', 'end', 'amount', 'co', 'brn', 'dept', 'cancel', 'content', 'term'];

    /* 점검 유형 = RFP SFR-013 관리 항목 5분류. e호조 원값(공사·용역·물품)과 **다른 칸**이다.
       물품은 «기타»가 기본 — 담양군 시설 안에서 설치 작업이 따를 때만 재난안전과가 [수정]으로 «구매설치»로 바꾼다. */
    const CATS = ['공사', '용역', '구매설치', '위탁', '기타'];
    const KIND_TO_CAT = { '공사': '공사', '용역': '용역', '물품': '기타' };

    /* 법정 금액 기준 — 전부 법이 정한 값이다(우리가 정한 금액이 아니다 — EXT-14 와 혼동하지 말 것).
       판정 보조 표시일 뿐 제외 근거가 아니다(중처법 시행령 §4제9호 반기 점검에는 금액 기준이 없다). */
    const LEGAL = [
        { k: 'oshcost', label: '산업안전보건관리비', act: '산업안전보건관리비 계상', min: 2e7,              basis: '산업안전보건법 제72조 · 건설업 산업안전보건관리비 계상 및 사용기준 제3조' },
        { k: 'tech',    label: '기술지도',           act: '기술지도 계약',           min: 1e8, max: 1.2e10, basis: '산업안전보건법 제73조 · 같은 법 시행령 제59조' },
        { k: 'ledger',  label: '안전보건대장',       act: '안전보건대장 작성',       min: 5e9,              basis: '산업안전보건법 제67조 · 같은 법 시행령 제55조' },
    ];
    /* 세 항목 설명 — 화면의 «이 화면은 무엇을 하나요» · 확인 패널 · 도움말이 같은 글을 쓴다(2026-11-26 UX 재설계).
       «법이 요구하는 것»은 산안법 §67·§72·§73 원문(DYLAW 스냅샷)을 옮긴 요지다 — 조문을 고치면 여기도 다시 읽는다. */
    const ITEM_HELP = {
        oshcost: { when: '공사 · 2천만원 이상', ask: '사업 계획을 세울 때 공사금액(도급금액·사업비)에 산업안전보건관리비를 넣었나요?',
            law: '발주자가 건설공사 사업 계획을 수립할 때 산업안전보건관리비를 도급금액 또는 사업비에 계상', yes: '설계내역서·도급내역서에 관리비가 반영돼 있다',
            eg: '예: 설계내역서 반영 · 도급내역서 1,200만원', egNo: '예: 설계 때 빠짐 — 변경계약 때 반영 예정', ref: '산업안전보건법 제72조' },
        tech: { when: '공사 · 1억원 이상 120억원 미만 또는 건축허가 대상 공사(금액 무관) · 1개월 미만 공사 제외', ask: '착공 전에 건설재해예방전문지도기관과 기술지도 계약을 맺었나요?',
            law: '발주자(또는 시공을 총괄·관리하는 자)가 착공하려는 경우 건설재해예방전문지도기관과 지도계약 체결', yes: '지도기관과 계약했다',
            eg: '예: ○○안전기술 · 계약일 2026-03-02', egNo: '예: 착공 전 계약을 놓침 — 지도기관 섭외 중', ref: '산업안전보건법 제73조 · 시행령 제59조',
            /* 시행령 §59① 단서의 제외 사유 중 계약대장으로 알 수 없는 둘 — 감독부서가 «해당 없음(법정 제외)»으로 고르고 사유를 적는다(2026-11-27 기획 확정).
               1호(1개월 미만)는 시스템이 기간으로 빼고, 2호(섬 지역)는 담양군에 해당하지 않는다. */
            exempt: '안전관리자 자격자를 그 공사에만 전담 선임한 공사(시행령 §59① 3호) · 유해위험방지계획서를 제출해야 하는 공사(4호)',
            egX: '예: §59① 3호 — 시공사 안전관리자 전담 선임' },
        ledger: { when: '공사 · 50억원 이상', ask: '계획·설계·시공 단계의 안전보건대장을 작성하거나 작성하게 하고 확인했나요?',
            law: '발주자가 계획 단계 기본안전보건대장 작성 → 설계 단계 설계안전보건대장 작성하게 하고 확인 → 시공 단계 공사안전보건대장 작성하게 하고 이행 확인', yes: '단계별 대장을 작성·확인했다',
            eg: '예: 기본·설계 대장 확인, 공사대장 작성 중', egNo: '예: 기본안전보건대장 미작성 — 설계 단계부터 작성 예정', ref: '산업안전보건법 제67조' },
    };
    /* 금액 구간 — 목록 조건(2026-11-25, 11-20 회의자료 6번 «e호조 공사·용역 금액별 구분»).
       구간 경계는 위 법정 기준(2천만 · 1억 · 50억)을 그대로 쓴다 — 우리가 정한 경계를 두면 «이 구간이 왜 여기서
       끊기나»에 답할 수 없다. 경계에 걸린 값은 위 구간으로 간다(법정 기준이 «이상»이라서). */
    const BANDS = [
        { k: 'u2k',  label: '2천만원 미만', max: 2e7,             hint: '산업안전보건관리비 계상 기준 미만' },
        { k: 'm1e',  label: '2천만~1억원',  min: 2e7, max: 1e8,   hint: '산업안전보건관리비 계상 대상(공사)' },
        { k: 'm50e', label: '1억~50억원',   min: 1e8, max: 5e9,   hint: '기술지도 대상 구간(공사)' },
        { k: 'o50e', label: '50억원 이상',  min: 5e9,             hint: '안전보건대장·안전관리자 선임 대상(공사)' },
        { k: 'none', label: '금액 없음',                          hint: '계약금액이 비었거나 0원' },
    ];
    function bandOf(r) {
        if (!(typeof r.amount === 'number' && r.amount > 0)) return 'none';
        const b = BANDS.find(x => x.k !== 'none' && (x.min == null || r.amount >= x.min) && (x.max == null || r.amount < x.max));
        return b ? b.k : 'none';
    }
    /* 큰 금액을 한눈에 — 6,480,000,000 → «64억 8,000만원». 표에는 원 단위와 함께 둔다(원 단위가 정본). */
    function wonShort(n) {
        if (!(typeof n === 'number' && n > 0)) return '';
        const eok = Math.floor(n / 1e8), man = Math.round((n % 1e8) / 1e4);
        if (!eok) return man.toLocaleString('ko-KR') + '만원';
        return eok.toLocaleString('ko-KR') + '억' + (man ? ' ' + man.toLocaleString('ko-KR') + '만' : '') + '원';
    }
    /* 바뀐 값 표기 — «3억원 → 3억 2,000만원»(요청서 v3 §4-6). 0·빈 값은 «0원» */
    function wonText(v) { const n = Number(v) || 0; return wonShort(n) || '0원'; }
    /* 할 일 기준일 — 준공예정일자가 이 날보다 앞선 계약은 할 일·알림에서 뺀다(2026-11-26 사용자 확정 «가져온 뒤 시스템이 거른다»).
       계약대장은 «그 해 계약 전부»로 받고 거르는 일은 시스템이 한다 — 추출 조건(준공예정 기준·연도 무관)을 사람에게 맡기면
       조건을 한 번 놓칠 때마다 결과가 틀어진다(실제로 받은 2025 파일이 계약 연도로 뽑혀 왔다). 지난 계약은 목록에 기록으로 남고
       원하면 체크할 수 있다 — 소급 체크를 강제하지 않을 뿐이다(2025 실측: 의무 대상 27건 중 24건이 2025년 준공). */
    const TODO_FROM = '2026-01-01';
    function beforeBase(r) { return !!(r.end && r.end < TODO_FROM); }
    const TECH_TOPO_MAX = 1.5e10;   /* 토목공사업은 150억 미만까지 — 업종이 자료에 없어 120억~150억은 판정 보류 */
    const MGR_MIN = 5e9;            /* 안전관리자 선임 — 시행령 별표3 제49호 건설업(시공사 의무) */

    /* ── 저장 ── sessionStorage 하나(업무 자동발행 dy-work-v1 과 같은 방식) */
    let ST = null;
    function load() { try { return JSON.parse(sessionStorage.getItem(SKEY) || 'null'); } catch (e) { return null; } }
    function save() { try { sessionStorage.setItem(SKEY, JSON.stringify(ST)); } catch (e) { V().toast('저장 공간이 부족해 이 화면을 닫으면 반입 결과가 사라집니다'); } }

    function blank(o) {
        return Object.assign({
            id: '', src: 'manual', mngNo: '', srcNo: '', kind: '', name: '', signed: '', start: '', end: '',
            amount: '', co: '', brn: '', dept: '', owner: '담양군', cancel: '', content: '', term: '',
            cat: '기타', permit: false,   /* permit: 건축허가 대상 공사(1억 미만이라도 기술지도 — 시행령 §59) · [수정]으로 */
            startFix: '', missing: false, importId: '',
            mgr: '', mgrSt: '미시행',
            chk: {},   /* 법정 3항목 이행 체크 { k: { v:'Y'|'N', by, at } } — 11-20 팀장 보고 14:45 */
            chkLog: [], /* 체크 변경 이력 [{ k, from, to, by, at }] — 덮어쓰면 «누가 했음을 안 함으로 바꿨나»가 사라진다 */
            deptFix: '', /* 감독부서 고침 — e호조 감독부서가 조직도 이름과 다를 때 재난안전과가 고른 조직도 부서. 원장 값은 그대로 둔다(재반입이 덮지 않게) */
            fixLog: [], /* 정보 고침 이력 [{ field, from, to, by, at, reason }] — 구분·감독부서·직접 등록 값 */
            recheck: null, /* 재반입으로 금액·기간이 바뀐 계약 { at, what } — 누가 체크를 다시 고르면 풀린다 */
        }, o);
    }
    function split(period) {
        const p = String(period == null ? '' : period).split('~').map(s => s.trim());
        return { from: p[0] || '', to: p[1] || '' };
    }

    /* ── 예시 자료 ──
       ① 담양군 계약정보시스템(gyeyak.damyang.go.kr) 공개 목록에서 옮겨 적은 계약 10건 — id 는 그 시스템 「번호」.
          계약기간은 목록 화면에 없어 10건 중 1건만 있다(지어내지 않는다). 전부 용역이라 법정 의무(공사만)는 없다.
       ② 직접 등록한 공사 4건(감독부서는 조직도 부서) — 끝난 공사 1 · 진행 중 3(그중 하나는 50억 이상이라 안전관리자 선임 대상).
          법정 의무 체크는 «확인 남음»이 두 부서에 하나씩 남게 둔다 — 물순환사업소 M-2 기술지도 계약 · 문화체육과 M-4 두 항목
          (내 할일 «도급 계약 법정 의무 확인» 카드가 실제 판정으로 뜬다 — 2026-11-26).
          수급업체는 직접 등록의 필수 칸이라 예시 이름을 «(예시)»를 붙여 둔다(비어 있으면 [수정]가 막힌다 — 2026-11-25 점검).
       e호조 반입분은 시드로 두지 않는다 — 실제 파일을 올려야 들어온다. */
    function seed() {
        const gy = [
            ['4173', '2026년 담양군 마을상수도 기술진단용역 추진, 감독공무원 지명 및 임명', '물순환사업소', '(주)우리종합기술', '2026-08-11', '2026-08-14 ~ 2027-08-13', 61000000],
            ['4172', '2026년도 의원 연구단체 정책개발연구용역 계약 추진', '의회사무과', '(사)한국행정발전연구원', '2026-07-30', '', 20460000],
            ['4171', '담양군보건소 이전신축 조성사업 교통성검토 용역', '보건소', '(주)우리이엔티', '2026-07-28', '', 22000000],
            ['4170', '2026년 담양공공하수처리시설 정밀안전점검 용역 시행', '물순환사업소', '(주)태성기술개발', '2026-07-27', '', 16300000],
            ['4169', '2026년 고서공공하수처리시설 외 1개소 하반기 정기안전점검용역 시행', '물순환사업소', '주식회사 길성이앤시', '2026-07-24', '', 11200000],
            ['4168', '가사문학면 학선리 개선동마을 등 3개소 소규모수도시설 지하수영향조사 용역', '물순환사업소', '(주)우진엔지니어링', '2026-07-17', '', 19980000],
            ['4167', '창평면 용수리 부동제 여수로 정비공사 폐기물처리용역 - 도급액', '본청', '(주)금성환경산업', '2026-07-07', '', 1555000],
            ['4166', '농어촌 생활용수(창평지구) 개발사업 폐기물처리용역(1차)', '물순환사업소', '(주)대림환경', '2026-07-06', '', 58700000],
            ['4165', '담양, 고서, 무증, 태암 공공하수도 재해복구사업 실시설계 용역', '물순환사업소', '(주)진성기술단', '2026-07-01', '', 16100000],
            ['4164', '담양읍 백동리(251-15) 하수관로 정비사업 설계안정성검토', '물순환사업소', '(주)태성기술개발', '2026-07-01', '', 7500000],
        ].map(a => {
            const p = split(a[5]);
            return blank({ id: 'G-' + a[0], src: 'gyeyak', srcNo: a[0], kind: '용역', cat: '용역', name: a[1], dept: a[2], co: a[3],
                signed: a[4], start: p.from, end: p.to, amount: a[6] });
        });
        const org = [
            blank({ id: 'M-1', src: 'manual', kind: '공사', cat: '공사', name: '군도 5호선 정비공사', dept: '건설과', co: '(예시)군도건설', brn: '', start: '2026-03-02', end: '2026-10-30', amount: 1240000000, startFix: '2026-03-04', mgrSt: '완료',
                    chk: { oshcost: { v: 'Y', by: '박현장', at: '2026-03-06 10:12' }, tech: { v: 'Y', by: '박현장', at: '2026-03-06 10:13' } } }),
            blank({ id: 'M-2', src: 'manual', kind: '공사', cat: '공사', name: '담양정수장 내진보강 공사', dept: '물순환사업소', co: '(예시)정수토건', start: '2026-06-01', end: '2026-12-20', amount: 870000000, startFix: '2026-06-03', mgrSt: '완료',
                    chk: { oshcost: { v: 'Y', by: '하정수', at: '2026-06-05 15:40' } } }),
            blank({ id: 'M-3', src: 'manual', kind: '공사', cat: '공사', name: '담양 공공하수처리시설 증설공사(1단계)', dept: '물순환사업소', co: '(예시)하수환경건설', start: '2026-09-14', end: '2027-12-31', amount: 6480000000, startFix: '2026-09-21', mgr: '', mgrSt: '진행',
                    chk: { oshcost: { v: 'Y', by: '하정수', at: '2026-09-23 09:30' }, tech: { v: 'Y', by: '하정수', at: '2026-09-23 09:31' }, ledger: { v: 'N', by: '하정수', at: '2026-09-23 09:32' } } }),
            blank({ id: 'M-4', src: 'manual', kind: '공사', cat: '공사', name: '담양종합체육관 지붕 방수 보수공사', dept: '문화체육과', co: '(예시)방수공업', start: '2026-10-19', end: '2026-12-18', amount: 386000000 }),
        ];
        /* 예시 체크는 이력도 함께 — 처음 고른 기록 한 줄씩 */
        org.forEach(r => Object.keys(r.chk || {}).forEach(k => r.chkLog.push({ k: k, from: '', to: r.chk[k].v, by: r.chk[k].by, at: r.chk[k].at })));
        return { v: 3, rows: gy.concat(org), imports: [], seq: 4 };
    }
    function state() { if (!ST) ST = load() || seed(); return ST; }
    function rows() { return state().rows; }
    function get(id) { return rows().find(r => r.id === id) || null; }

    /* ── 날짜·회차 ── */
    function today() { return V().today(); }
    function roundOf(iso) {
        const t = iso || today(), y = t.slice(0, 4), h = Number(t.slice(5, 7)) <= 6 ? 1 : 2;
        return { key: y + 'H' + h, label: y + ' ' + (h === 1 ? '상반기' : '하반기'),
                 start: y + (h === 1 ? '-01-01' : '-07-01'), end: y + (h === 1 ? '-06-30' : '-12-31') };
    }
    /* 계약 시작 — 착공일(보완)이 있으면 그 값, 없으면 원장의 시작(파일은 계약일자) */
    function startOf(r) { return r.startFix || r.start || r.signed || ''; }
    function startBasis(r) { return r.startFix ? '착공일' : (r.start ? '' : '계약일'); }
    function periodBad(r) { const s = r.start || r.signed; return !!(s && r.end && r.end < s); }
    function amountOk(r) { return typeof r.amount === 'number' && r.amount > 0; }
    /* 자료 확인 필요 — 기간이 뒤집혔거나, 반입분인데 금액이 0원·빈 값. 직접 등록은 금액을 비워 둘 수 있어 세지 않는다. */
    function flagged(r) { return periodBad(r) || (!amountOk(r) && r.src === 'ehojo'); }
    /* 이번 회차와 겹치나 — true / false / null(기간이 뒤집혀 판정 불가). 기간을 모르면 걸러 내지 않는다 —
       모르는 것을 «대상 아님»으로 단정하면 점검하지 않은 현장이 사라진다. */
    function inRound(r, rd) {
        if (periodBad(r)) return null;
        rd = rd || roundOf();
        const from = startOf(r), to = r.end;
        if (from && from > rd.end) return false;
        if (to && to < rd.start) return false;
        return true;
    }
    function ended(r) { return !!(r.end && r.end < today()); }

    /* ── 법정 적용(자동) — 점검 유형 «공사»만 ── */
    /* 착공일부터 1개월이 차는 날(민법 §157 단서·§160 — 착공일은 0시 시작이라 첫날을 넣는다).
       11-01 착공 → 11-30 이면 1개월이 찬다. 다음 달에 같은 날이 없으면(01-31) 그 달 말일이 만료일이다.
       종전에는 «시작+1개월»(12-01) 앞이면 미만으로 봐 11-01~11-30 공사의 기술지도가 빠졌다(2026-11-26 QA). */
    function monthFull(iso) {
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); if (!m) return '';
        const y = +m[1], mo = +m[2], d = +m[3];
        const ny = mo === 12 ? y + 1 : y, nm = mo === 12 ? 1 : mo + 1;
        const last = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
        const t = d <= last ? new Date(Date.UTC(ny, nm - 1, d - 1)) : new Date(Date.UTC(ny, nm - 1, last));
        return t.toISOString().slice(0, 10);
    }
    function legal(r) {
        if (r.cat !== '공사') return { state: 'na', items: [] };
        if (!amountOk(r)) return { state: 'unknown', items: [] };
        const a = r.amount, items = [];
        LEGAL.forEach(L => {
            if (L.k === 'tech') {
                /* 시행령 §59① — «1억 이상 120억 미만 공사 **와** 건축허가 대상 공사». 건축허가 대상이면 금액과 무관하게 걸린다(2026-11-27 조문 재확인).
                   120억~150억(토목은 150억 미만까지)은 업종이 자료에 없어 판정 보류 — 건축허가 대상이면 보류가 아니라 대상이다. */
                const inBand = a >= L.min && a < L.max;
                if (!inBand && !r.permit) {
                    if (a >= 1.2e10 && a < TECH_TOPO_MAX) items.push({ k: 'tech', label: '기술지도 판정 보류', hold: 'topo', basis: L.basis });
                    return;
                }
                /* 공사기간 1개월 미만은 제외(시행령 §59①1). 기간이 뒤집힌 계약은 길이를 알 수 없어 빼지 않고 보류로 둔다 —
                   조용히 빼면 기술지도 대상이 사라진다. */
                if (periodBad(r)) { items.push({ k: 'tech', label: '기술지도 (기간 확인 필요)', hold: 'period', basis: L.basis }); return; }
                const s = startOf(r);
                if (s && r.end && r.end < monthFull(s)) return;
                items.push({ k: L.k, label: L.label, basis: L.basis });
                return;
            }
            if (a >= L.min && (!L.max || a < L.max)) items.push({ k: L.k, label: L.label, basis: L.basis });
        });
        return { state: items.length ? 'some' : 'none', items: items };
    }
    /* ── 법정 3항목 이행 체크 (2026-11-25 · 11-20 팀장 보고 14:45) ──
       «산업안전보건관리비 계상이 돼 있냐 기술지도 지도하고 있냐 안전보건대장 … 이것만 법적 사항들만 계속 체크».
       군이 수급인 자료를 받아 입력·평가하지 않고, 그 계약 감독부서가 «했다/안 했다»만 남긴다.
       체크할 수 있는 항목 = legal() 이 낸 항목 중 판정 보류(hold)가 아닌 것. 보류·금액 미상은 체크 대상이 아니다. */
    function checkItems(r) { if (r.cancel === 'Y') return []; const L = legal(r); return L.state === 'some' ? L.items.filter(i => !i.hold) : []; }
    function actOf(k) { if (k === 'recheck') return '값 바뀜 다시 확인'; const L = LEGAL.find(x => x.k === k); return L ? L.act : k; }
    /* na(공사 아님·기준 미만) · todo(금액 미상·판정 보류·아직 안 고른 항목) · no(하나라도 «안 함») · done(전부 «했음») */
    function checkState(r) {
        if (r.cancel === 'Y') return 'na';   /* 해지된 계약은 체크 대상이 아니다 — 이미 남긴 체크는 지우지 않는다 */
        const L = legal(r);
        if (L.state === 'na' || L.state === 'none') return 'na';
        /* 금액 미상 · 기간 뒤집힘은 재난안전과가 e호조를 바로잡으면 풀리므로 «확인 남음»이다. 기술지도 120억~150억 판정 보류(topo)는
           누구도 풀 수 없어 탭 판정을 막지 않는다 — 막으면 나머지 항목을 다 골라도 «확인 남음»에 영영 남아 «지금 할 일» 건수와 탭 건수가 갈린다(2026-11-26 최종 검토) */
        if (L.state === 'unknown' || L.items.some(i => i.hold === 'period')) return 'todo';
        const c = r.chk || {}, items = checkItems(r);
        if (items.some(i => c[i.k] && c[i.k].v === 'N')) return 'no';
        /* «해당 없음(법정 제외)»(X)은 그 항목이 끝난 것 — «안 함»에 섞지 않는다(군수 현황의 «안 함» 건수가 법정 제외로 부풀지 않게) */
        return items.every(i => c[i.k] && (c[i.k].v === 'Y' || c[i.k].v === 'X')) ? 'done' : 'todo';
    }
    function checkLog(r, k) { return (r.chkLog || []).filter(e => !k || e.k === k); }
    function checkText(v) { return v === 'Y' ? '했음' : v === 'N' ? '안 함' : v === 'X' ? '해당 없음(법정 제외)' : v === 'OK' ? '확인함' : '확인 전'; }
    /* 항목마다 고를 수 있는 값 — «해당 없음(법정 제외)»은 기술지도에만 있다(제외 사유가 조문에 있는 항목) */
    function valuesOf(k) { return k === 'tech' ? ['', 'Y', 'N', 'X'] : ['', 'Y', 'N']; }
    /* «값 바뀜 — 다시 확인»을 값은 그대로 둔 채 확인했다고 남긴다 — 값이 맞으면 고를 것이 없어 표시를 풀 길이 없었다 */
    function clearRecheck(id) {
        const r = get(id); if (!r || !r.recheck) return { ok: false, why: '다시 확인할 것이 없습니다' };
        if (!canCheck(r)) return { ok: false, why: checkDenyMsg(r) };
        (r.chkLog = r.chkLog || []).push({ k: 'recheck', from: '', to: 'OK', by: actor(), at: stamp(), what: r.recheck.what });
        r.recheck = null; save(); return { ok: true };
    }
    /* note — «했음»의 근거 · «안 함»의 사유 한 줄(선택 · 100자, 2026-11-26 UX 재설계). 판정에는 쓰지 않는다.
       값이 같아도 근거만 바뀌면 저장한다(이력에 남긴다). «확인 전»으로 되돌리면 근거도 비운다. */
    const NOTE_MAX = 100;
    function setCheck(id, k, v, note) {
        const r = get(id); if (!r) return { ok: false, why: '계약을 찾을 수 없습니다' };
        if (!canCheck(r)) return { ok: false, why: checkDenyMsg(r) };
        if (!checkItems(r).some(i => i.k === k)) return { ok: false, why: '이 계약의 법정 의무 항목이 아닙니다' };
        if (valuesOf(k).indexOf(v) < 0) return { ok: false, why: '값이 잘못됐습니다' };
        const nt = v ? String(note == null ? ((r.chk && r.chk[k] && r.chk[k].note) || '') : note).trim() : '';
        if (v === 'X' && !nt) return { ok: false, why: actOf(k) + ' — «해당 없음»은 제외 사유를 적어 주세요(시행령 §59① 3호 · 4호)' };
        if (nt.length > NOTE_MAX) return { ok: false, why: actOf(k) + ' — 근거(사유)는 ' + NOTE_MAX + '자 이내로 적어 주세요' };
        if (!r.chk) r.chk = {};
        if (!Array.isArray(r.chkLog)) r.chkLog = [];
        const from = r.chk[k] ? r.chk[k].v : '', fromNote = r.chk[k] ? (r.chk[k].note || '') : '';
        if (from === v && fromNote === nt) return { ok: true, row: r, same: true };
        const by = actor(), at = stamp();
        if (v) r.chk[k] = { v: v, by: by, at: at, note: nt }; else delete r.chk[k];
        r.chkLog.push({ k: k, from: from, to: v, by: by, at: at, note: nt });
        r.recheck = null;   /* 누가 다시 골랐으면 «다시 확인» 표시를 푼다 */
        save(); return { ok: true, row: r };
    }

    /* 안전관리자 선임 의무(시공사) — required / none / unknown */
    function mgrDuty(r) { if (!amountOk(r)) return 'unknown'; return r.amount >= MGR_MIN ? 'required' : 'none'; }

    /* ── 권한 — 반입·판정은 주관부서 담당자, 착공일·점검은 그 계약 감독부서 담당자(주관부서 포함) ── */
    function canManage() { const D = R(); return !D || D.canAct(D.OWNER_DEPT); }
    function deptOf(r) { return r.deptFix || r.dept || ''; }
    function deptIdOf(r) { return V().deptIdOf ? V().deptIdOf(deptOf(r)) : ''; }
    /* 계약 줄의 처리(착공일·점검표·위험성평가 확인·서약서)는 그 계약 **사업부서 담당자**와 주관부서 담당자만 한다.
       사업부서가 조직도에 없으면(deptIdOf → '') canAct('') 가 «부서 없는 전사 항목»으로 읽혀 **모든 부서 담당자가
       통과**했다 — 운영 P06(담양읍 계정에 관광과·건설과 계약의 [점검표 작성]·[첨부]가 열림)이 그 구멍이다.
       부서를 모르면 주관부서 소관으로 본다(교육 DYEDU.courseDeptOf 와 같은 원칙, CLAUDE.md §4). */
    function canActRow(r) {
        const D = R(); if (!D) return true;
        const id = deptIdOf(r);
        return id ? D.canAct(id) : D.canAct(D.OWNER_DEPT);
    }
    /* 법정 의무 체크는 그 계약 **감독부서 담당자만** 남긴다(2026-11-26) — canActRow 는 DYROLE.canAct 라 재난안전과 담당자에게
       전 부서를 연다. 그러면 재난안전과가 남의 부서 «했음»을 대신 남겨 기록의 값이 없어진다(교육 DYEDU.canActOwnDept 와 같은 근거).
       감독부서를 조직도에서 찾지 못한 계약은 아무도 체크하지 않는다 — 재난안전과가 [수정]으로 부서를 정한다(ownerTodo). */
    function canCheck(r) {
        const D = R(); if (!D || !D.current) return true;
        const p = D.current(), id = deptIdOf(r);
        return !!(p && p.tier === 'staff' && id && p.deptId === id);
    }
    function checkDenyMsg(r) {
        if (!deptIdOf(r)) return '감독부서를 조직도 부서와 맞추지 못해 체크할 부서가 없습니다 — 재난안전과가 [수정]으로 감독부서를 정하면 그 부서가 체크합니다';
        const D = R(), p = D && D.current ? D.current() : null;
        /* 관리·감독 계층에게 «그 부서 담당자가 체크합니다»만 말하면 자기 부서 계약에서도 왜 안 되는지 모른다 */
        if (p && p.tier !== 'staff') return '관리·감독 계층은 조회만 합니다 — ' + deptOf(r) + ' 담당자가 체크합니다';
        return deptOf(r) + ' 담당자가 체크합니다';
    }

    /* ── 할 일 (2026-11-26 · 기획-도급관리-할일·알림-레거시정리 §3) ──
       무엇이 할 일인지는 여기 한 곳이 정한다 — 내 할일 카드·대시보드 부서 할 일 수·알림 판정이 같은 함수를 센다.
       기한은 두지 않는다(법이 정한 시점은 계획·착공 단계이고 체크는 대개 그 뒤에 남기는 기록이다 — 지난 날짜를 기한으로
       달면 거의 전부 «지연»이 된다). 회차도 보지 않는다(법정 의무는 계약마다 한 번). «안 함»은 기록으로 끝난다. */
    function pendingOf(r) {
        if (!r || r.cancel === 'Y' || beforeBase(r)) return null;
        const c = r.chk || {};
        const items = checkItems(r).filter(i => !(c[i.k] && ['Y', 'N', 'X'].indexOf(c[i.k].v) >= 0));
        const recheck = !!r.recheck && checkItems(r).length > 0;
        return (items.length || recheck) ? { items: items, recheck: recheck } : null;
    }
    function deptTodo(deptId) {
        const out = { n: 0, rows: [], byItem: {}, recheck: 0 };
        if (!deptId) return out;
        rows().forEach(r => {
            if (deptIdOf(r) !== deptId) return;
            const pd = pendingOf(r); if (!pd) return;
            out.rows.push(r); out.n++;
            pd.items.forEach(i => { out.byItem[i.k] = (out.byItem[i.k] || 0) + 1; });
            if (pd.recheck) out.recheck++;
        });
        return out;
    }
    /* 재난안전과가 정리할 계약 — 법정 의무가 걸리는데 감독부서를 조직도에서 못 찾았거나, e호조 공사인데 금액·기간이 비어
       의무를 판정할 수 없다(조용히 «해당 없음»이 되면 관리비·기술지도 대상이 사라진다). 기술지도 120억~150억 판정 보류는
       업종 입력이 없어 누구도 풀 수 없으므로 넣지 않는다(눌러도 할 수 없는 할 일). */
    function noDept(r) { if (r.cancel === 'Y' || beforeBase(r) || deptIdOf(r)) return false; const L = legal(r); return checkItems(r).length > 0 || L.state === 'unknown'; }
    function noAmt(r) { return r.cancel !== 'Y' && !beforeBase(r) && r.src === 'ehojo' && r.cat === '공사' && (!amountOk(r) || periodBad(r)); }
    function needsFix(r) { return noDept(r) || noAmt(r); }
    function ownerTodo() {
        const a = rows().filter(noDept), b = rows().filter(noAmt);
        return { n: rows().filter(needsFix).length, nodept: a, noamt: b };
    }

    /* ── 알림 «도급 계약 법정 의무 확인 요청» (§4) ──
       저장 전 snapTodo() 를 떠 두고 저장 뒤 notifyNew(before, what) 를 부르면, 감독부서 확인 대상이 새로 생긴 부서마다
       한 건씩 알린다. 저장한 사람의 부서에는 보내지 않는다(자기 부서 일을 자기에게 알리지 않는다).
       받는 사람은 DYADM.deptContacts(부서 안전보건 담당자 → 없으면 부서장). 아무도 없으면 보내지 않는다(보냈다고 가장하지 않는다). */
    /* 부서 → 계약 → 남은 항목 키(값 바뀜은 'recheck'). 줄 단위로만 비교하면 이미 남은 항목이 있던 계약에 항목이 더 붙을 때
       (예: [수정]으로 건축허가 대상 → 기술지도 추가) 알림이 빠진다 — 항목 단위로 비교한다. */
    function snapTodo() {
        const m = {};
        rows().forEach(r => {
            const id = deptIdOf(r), pd = id && pendingOf(r); if (!pd) return;
            (m[id] = m[id] || {})[r.id] = pd.items.map(i => i.k).concat(pd.recheck ? ['recheck'] : []);
        });
        return m;
    }
    function notifyNew(before, what) {
        const after = snapTodo(), sent = [];
        const D = R(), me = D && D.current ? D.current() : null;
        const L = global.DYLayout, ADM = global.DYADM;
        Object.keys(after).forEach(deptId => {
            const was = before[deptId] || {};
            const fresh = Object.keys(after[deptId]).filter(id => after[deptId][id].some(k => !(was[id] || []).includes(k))).map(get).filter(Boolean);
            if (!fresh.length || (me && me.deptId === deptId)) return;
            const c = ADM && ADM.deptContacts ? ADM.deptContacts(deptId) : { people: [] };
            const uids = (c.people || []).map(x => x.uid).filter(Boolean);
            const detail = typeof what === 'function' ? what(fresh) : what;
            let nid = '';
            if (uids.length && L && L.ntfPush) {
                /* 제목은 고정하고 건수·사업명은 본문 한 줄로 — 같은 사람에게 같은 제목이 짧은 사이에 다시 가면 운영 알림이 한 건으로 합치므로
                   제목에 건수를 넣으면 같은 일이 다른 알림으로 쌓인다(2026-11-27 개발 문의 4 회신) */
                nid = L.ntfPush({ cat: 'compliance', catLabel: '도급', toUids: uids,   /* 분류는 «다음 행동» 기준(SCR-COM-004 §6) — 법정 의무 이행 체크라 «이행» 칩으로 찾는다. 배지 이름만 «도급» */
                    title: '도급 계약 법정 의무 확인 요청', desc: detail,
                    href: 'menu.html?m=contract&tab=' + encodeURIComponent('확인 남음') + '&dept=' + encodeURIComponent(deptId) + '&start=1',
                    work: 'my-work.html?cat=contract', basis: 'osh-72' });
            }
            sent.push({ deptId: deptId, n: fresh.length, nid: nid || '', to: uids.length ? (ADM && ADM.contactText ? ADM.contactText(deptId) : '') : '' });
        });
        return sent;
    }
    function actor() { const D = R(); const p = D && D.current && D.current(); return p ? p.name : '담당자'; }
    function stamp() { const d = new Date(), z = n => String(n).padStart(2, '0'); return today() + ' ' + z(d.getHours()) + ':' + z(d.getMinutes()); }

    /* ── 파일 반입 ── */
    function norm(s) { return String(s == null ? '' : s).replace(/\s+/g, ''); }
    function asDate(v) {
        const s = String(v == null ? '' : v).trim();
        if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
        if (/^\d{4}\.\d{2}\.\d{2}/.test(s)) return s.slice(0, 10).replace(/\./g, '-');
        if (/^\d{8}$/.test(s)) return s.slice(0, 4) + '-' + s.slice(4, 6) + '-' + s.slice(6, 8);
        if (/^\d+(\.\d+)?$/.test(s)) return global.DYXLSX ? global.DYXLSX.serialDate(s) : '';
        return '';
    }
    function asAmount(v) { const s = String(v == null ? '' : v).replace(/,/g, '').trim(); if (!s) return ''; const n = Number(s); return isFinite(n) ? Math.round(n) : ''; }
    function asBrn(v) { let s = String(v == null ? '' : v).replace(/\D/g, ''); if (s && s.length < 10) s = s.padStart(10, '0'); return s; }

    /* rows(2차원 배열) → 검사 결과. 필수 칸이 하나라도 없으면 **파일 전체를 받지 않는다** —
       일부만 반영하면 어느 값이 옛것인지 알 수 없다(정의서 §5-4). */
    function parse(table) {
        const hi = table.findIndex(line => line.some(c => norm(c) === COLS.mngNo));
        if (hi < 0) return { error: '계약대장 파일이 아닙니다 — «' + COLS.mngNo + '» 칸을 찾지 못했습니다' };
        const head = table[hi].map(norm), idx = {};
        Object.keys(COLS).forEach(k => { idx[k] = head.indexOf(COLS[k]); });
        Object.keys(KEEP).forEach(k => { idx[k] = head.indexOf(norm(KEEP[k])); });
        const miss = Object.keys(COLS).filter(k => idx[k] < 0).map(k => COLS[k]);
        if (miss.length) return { error: '필수 칸이 없어 반입하지 않았습니다 — ' + miss.join(' · ') };
        const out = [], skipped = [], seen = {};
        for (let i = hi + 1; i < table.length; i++) {
            const line = table[i], g = k => idx[k] >= 0 ? String(line[idx[k]] == null ? '' : line[idx[k]]).trim() : '';
            if (!line.some(c => String(c || '').trim())) continue;   /* 빈 줄 */
            const mng = g('mngNo');
            if (!mng) { skipped.push({ row: i + 1, why: '관리번호 없음' }); continue; }
            if (seen[mng]) { skipped.push({ row: i + 1, why: '관리번호 중복(' + mng + ')' }); continue; }
            seen[mng] = true;
            const signed = asDate(g('signed'));
            out.push({ mngNo: mng, kind: g('kind'), name: g('name'), signed: signed, start: signed, end: asDate(g('end')),
                amount: asAmount(g('amount')), co: g('co'), brn: asBrn(g('brn')), dept: g('dept'),
                cancel: g('cancel').toUpperCase() === 'Y' ? 'Y' : 'N', content: g('content'), term: g('term') });
        }
        return { list: out, skipped: skipped };
    }

    /* 반입 — 관리번호로 갱신(upsert). 사람이 정한 값은 덮지 않는다. 최근 파일에 없는 계약은 지우지 않는다. */
    function applyImport(list, meta) {
        const st = state();
        const imp = { id: 'IMP-' + (st.imports.length + 1), at: stamp(), by: actor(), file: meta.file || '', extracted: meta.extracted || '',
            total: list.length, added: [], changed: [], missingSet: [], prevImport: [], skipped: meta.skipped || [], flagged: 0, undone: false };
        const inFile = {};
        list.forEach(L => {
            inFile[L.mngNo] = true;
            const ex = st.rows.find(r => r.src === 'ehojo' && r.mngNo === L.mngNo);
            if (ex) {
                const prev = {};
                LEDGER.forEach(k => { if (String(ex[k]) !== String(L[k])) prev[k] = ex[k]; });
                const wasMissing = ex.missing;
                if (Object.keys(prev).length || wasMissing) {
                    imp.changed.push({ id: ex.id, prev: prev, missing: wasMissing, recheck: ex.recheck, chk: JSON.parse(JSON.stringify(ex.chk || {})), chkLogN: (ex.chkLog || []).length, fixLogN: (ex.fixLog || []).length });
                    const beforeKeys = checkItems(ex).map(i => i.k);
                    LEDGER.forEach(k => { ex[k] = L[k]; });
                    /* 금액·기간이 바뀌면 법정 항목이 달라질 수 있다 — 더는 걸리지 않는 항목의 체크는 이력에 남기고 비운다
                       (남겨 두면 금액이 다시 오를 때 확인 없이 «했음»이 되살아난다). 체크가 있던 계약에는 «다시 확인»을 단다. */
                    const keyChanged = ['amount', 'start', 'signed', 'end', 'kind'].filter(k => k in prev);
                    if (keyChanged.length && Object.keys(ex.chk || {}).length) {
                        const afterKeys = checkItems(ex).map(i => i.k);
                        Object.keys(ex.chk).forEach(k => {
                            if (afterKeys.indexOf(k) >= 0) return;
                            (ex.chkLog = ex.chkLog || []).push({ k: k, from: ex.chk[k].v, to: '', by: '반입(값 변경)', at: imp.at });
                            delete ex.chk[k];
                        });
                        const fmt = (k, v) => k === 'amount' ? wonText(v) : (v || '-');
                        ex.recheck = { at: imp.at, what: keyChanged.map(k => ({ amount: '계약금액', start: '시작일', signed: '계약일', end: '종료일', kind: '계약종류' })[k] + ' ' + fmt(k, prev[k]) + ' → ' + fmt(k, ex[k])).join(' · '),
                            before: beforeKeys };
                    }
                    ex.missing = false;
                }
                imp.prevImport.push({ id: ex.id, importId: ex.importId });
                ex.importId = imp.id;
            } else {
                const row = blank(Object.assign({ id: 'E-' + L.mngNo, src: 'ehojo', cat: KIND_TO_CAT[L.kind] || '기타', importId: imp.id }, L));
                st.rows.push(row); imp.added.push(row.id);
            }
        });
        /* «최근 파일에 없음»은 이 파일이 다룬 계약 연도 안에서만 판정한다(2026-11-26 QA) — 계약대장을 «연도별 그 해 계약 전부»로
           받으므로, 2026년 파일을 올렸다고 2025년 계약 전부가 «없음»이 되면 안 된다. 연도는 계약일자로 본다. */
        const yearOf = x => String(x.signed || x.start || '').slice(0, 4);
        const fileYears = {}; list.forEach(L => { const y = yearOf(L); if (y) fileYears[y] = true; });
        st.rows.forEach(r => {
            if (r.src === 'ehojo' && !inFile[r.mngNo] && !r.missing && fileYears[yearOf(r)]) { r.missing = true; imp.missingSet.push(r.id); }
        });
        imp.flagged = st.rows.filter(r => r.src === 'ehojo' && inFile[r.mngNo] && flagged(r)).length;
        st.imports.push(imp);
        save();
        return imp;
    }
    /* 가장 최근 반입만 되돌린다 — 그 뒤에 착공일·법정 의무 체크·수정 기록이 붙은 계약이 있으면 막는다. */
    function undoBlockers(imp) {
        /* 법정 3항목 체크 기록이 붙은 계약도 막는다 — 지우면 그 기록과 변경 이력까지 사라진다(2026-11-25 점검에서 실제로 지워졌다) */
        const added = imp.added.map(get).filter(r => r && (r.startFix || r.permit || Object.keys(r.chk || {}).length || (r.chkLog || []).length || (r.fixLog || []).length));
        /* 값이 바뀐 계약도 — 반입 뒤 감독부서가 새로 고르거나 고친 기록이 있으면 되돌리기가 그 기록을 반입 전 값으로 덮어 조용히 지운다(2026-11-27 검토).
           반입이 스스로 남긴 기록(«반입(값 변경)»)은 세지 않는다 */
        const changed = imp.changed.map(c => ({ c: c, r: get(c.id) })).filter(x => x.r && (
            (x.r.chkLog || []).slice(x.c.chkLogN).some(e => e.by !== '반입(값 변경)') || (x.r.fixLog || []).length > (x.c.fixLogN || 0))).map(x => x.r);
        return added.concat(changed);
    }
    /* 반입이 보낸 알림 id 를 반입 기록에 남긴다 — 되돌리기가 거둔다 */
    function markImportNtf(id, ids) {
        const imp = state().imports.find(x => x.id === id); if (!imp) return;
        imp.ntfIds = (ids || []).filter(Boolean); save();
    }
    function lastImport() { const im = state().imports.filter(x => !x.undone); return im[im.length - 1] || null; }
    function undoImport(id) {
        const st = state(), imp = st.imports.find(x => x.id === id);
        if (!imp || imp.undone || imp !== lastImport()) return { ok: false, why: '가장 최근 반입만 되돌릴 수 있습니다' };
        const blk = undoBlockers(imp);
        if (blk.length) return { ok: false, why: '이 반입으로 들어오거나 값이 바뀐 계약 중 ' + blk.length + '건에 반입 뒤 남긴 착공일·법정 의무 체크·수정 기록이 있어 되돌릴 수 없습니다' };
        st.rows = st.rows.filter(r => imp.added.indexOf(r.id) < 0);
        imp.changed.forEach(c => { const r = get(c.id); if (!r) return; Object.assign(r, c.prev); r.missing = c.missing;
            if (c.chk) { r.chk = c.chk; r.recheck = c.recheck || null; if (r.chkLog && c.chkLogN != null) r.chkLog = r.chkLog.slice(0, c.chkLogN); } });
        imp.missingSet.forEach(i => { const r = get(i); if (r) r.missing = false; });
        (imp.prevImport || []).forEach(x => { const r = get(x.id); if (r) r.importId = x.importId; });
        imp.undone = true; save();
        /* 이 반입이 보낸 확인 요청 알림도 거둔다 — 남기면 되돌린 «새 계약·값 바뀜»을 가리키는 알림이 된다 */
        const L = global.DYLayout; if (imp.ntfIds && imp.ntfIds.length && L && L.ntfRemove) L.ntfRemove(imp.ntfIds);
        return { ok: true, imp: imp };
    }

    function setStartFix(id, date) {
        const r = get(id); if (!r) return { ok: false, why: '계약을 찾지 못했습니다' };
        if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, why: '날짜 형식이 아닙니다' };
        if (date && r.end && date > r.end) return { ok: false, why: '착공일이 준공예정일보다 늦습니다' };
        r.startFix = date || ''; save(); return { ok: true };
    }
    function setMgr(id, name, st) { const r = get(id); if (!r) return null; if (name != null) r.mgr = name; if (st) r.mgrSt = st; save(); return r; }

    /* 직접 등록 — e호조에 없는 계약. 법정 의무는 구분·금액으로 자동으로 붙는다. */
    function addManual(d) {
        const st = state();
        st.seq = (st.seq || 0) + 1;
        const row = blank(Object.assign({ id: 'M-' + st.seq, src: 'manual', kind: d.cat, cat: d.cat }, d));
        st.rows.push(row); save(); return row;
    }
    function updateManual(id, d) { const r = get(id); if (!r || r.src !== 'manual') return null; Object.assign(r, d); save(); return r; }

    /* ── 정보 고침 — 구분·감독부서는 재난안전과, 직접 등록 값은 그 부서 담당자·재난안전과. 사유와 함께 이력에 남긴다 ── */
    function fixRow(id, d, reason) {
        const r = get(id); if (!r) return { ok: false, why: '계약을 찾을 수 없습니다' };
        const why = String(reason || '').trim();
        const isManual = r.src === 'manual';
        if (!isManual && !canManage()) return { ok: false, why: '구분·감독부서 수정은 재난안전과 담당자가 합니다' };
        if (isManual && !canActRow(r) && !canManage()) return { ok: false, why: (deptOf(r) || '감독부서') + ' 담당자가 수정합니다' };
        if (!isManual && !why) return { ok: false, why: '수정 사유를 적어 주세요 — e호조 원장과 다른 값을 쓰는 근거입니다' };
        const by = actor(), at = stamp(), log = [];
        const beforeKeys = checkItems(r).map(i => i.k);
        const set = (field, label, to) => {
            const from = field === 'dept' && !isManual ? deptOf(r) : r[field];
            if (to == null || String(from == null ? '' : from) === String(to)) return;
            log.push({ field: label, from: from == null ? '' : String(from), to: String(to), by: by, at: at, reason: why });
            if (field === 'dept' && !isManual) r.deptFix = (to === r.dept ? '' : to);
            else r[field] = to;
        };
        if (d.cat != null) { if (CATS.indexOf(d.cat) < 0) return { ok: false, why: '구분 값이 잘못됐습니다' }; set('cat', '구분', d.cat); }
        if (d.dept != null) set('dept', '감독부서', d.dept);
        /* 건축허가 대상 — 1억 미만 공사라도 기술지도가 걸린다(시행령 §59). 받던 자리가 판정 창뿐이라 판정을 걷으며 여기로 옮겼다(2026-11-26) */
        if (d.permit != null) { const to = !!d.permit; if (!!r.permit !== to) { log.push({ field: '건축허가 대상', from: r.permit ? '예' : '아니오', to: to ? '예' : '아니오', by: by, at: at, reason: why }); r.permit = to; } }
        if (isManual) {
            if (d.name != null) set('name', '사업명', d.name);
            if (d.co != null) set('co', '수급업체', d.co);
            if (d.brn != null) set('brn', '사업자등록번호', d.brn);
            if (d.start != null) { set('start', '계약 시작', d.start); r.signed = r.start; }
            if (d.end != null) set('end', '계약 종료', d.end);
            if (d.amount != null) set('amount', '계약금액', d.amount);
        }
        if (!log.length) return { ok: true, row: r, same: true };
        /* 판정에 쓰는 값(구분·건축허가 대상 · 직접 등록의 금액·기간)이 바뀌면 반입과 같은 규칙을 탄다(§6-3, 2026-11-27 최종 검토) —
           더는 걸리지 않는 항목의 체크는 이력에 남기고 비운다. 남겨 두면 값을 되돌릴 때 확인 없이 «했음»이 되살아난다
           (예: 60억 → 40억 → 60억이면 안전보건대장 «했음»이 그대로 돌아왔다). 금액·기간이 바뀌었는데 남은 체크가 있으면 «다시 확인»을 단다. */
        const JUDGE = ['구분', '건축허가 대상', '계약 시작', '계약 종료', '계약금액'], VALS = ['계약 시작', '계약 종료', '계약금액'];
        if (r.chk && Object.keys(r.chk).length && log.some(e => JUDGE.indexOf(e.field) >= 0)) {
            const afterKeys = checkItems(r).map(i => i.k);
            if (!Array.isArray(r.chkLog)) r.chkLog = [];
            Object.keys(r.chk).forEach(k => {
                if (afterKeys.indexOf(k) >= 0) return;
                r.chkLog.push({ k: k, from: r.chk[k].v, to: '', by: '수정(값 변경)', at: at });
                delete r.chk[k];
            });
            const vals = log.filter(e => VALS.indexOf(e.field) >= 0);
            const fmt = (e, v) => e.field === '계약금액' ? wonText(v) : (v || '-');
            if (vals.length && Object.keys(r.chk).length)
                r.recheck = { at: at, by: '수정', what: vals.map(e => e.field + ' ' + fmt(e, e.from) + ' → ' + fmt(e, e.to)).join(' · '), before: beforeKeys };
        }
        (r.fixLog = r.fixLog || []).push.apply(r.fixLog, log);
        save(); return { ok: true, row: r, n: log.length };
    }
    /* 직접 등록 삭제 — 사유 필수. 지운 계약은 기록(체크·이력 포함)을 «삭제한 계약»에 남긴다 */
    function removeManual(id, reason) {
        const st = state(), r = get(id);
        if (!r || r.src !== 'manual') return { ok: false, why: '직접 등록한 계약만 지울 수 있습니다' };
        if (!canActRow(r) && !canManage()) return { ok: false, why: (deptOf(r) || '감독부서') + ' 담당자가 삭제합니다' };
        const why = String(reason || '').trim();
        if (!why) return { ok: false, why: '삭제 사유를 적어 주세요' };
        (st.removed = st.removed || []).push({ row: JSON.parse(JSON.stringify(r)), by: actor(), at: stamp(), reason: why });
        st.rows = st.rows.filter(x => x.id !== id);
        save(); return { ok: true };
    }
    function maskBrn(b) { return b && b.length === 10 ? b.slice(0, 3) + '-' + b.slice(3, 5) + '-*****' : ''; }

    global.DYCON = {
        COLS, KEEP, CATS, LEGAL, MGR_MIN, BANDS, bandOf, wonShort, TODO_FROM, beforeBase,
        state, rows, get, roundOf, startOf, startBasis, periodBad, amountOk, flagged, inRound, ended,
        legal, mgrDuty, canManage, canActRow, canCheck, checkDenyMsg, deptIdOf, checkItems, checkState, setCheck,
        pendingOf, deptTodo, ownerTodo, needsFix, snapTodo, notifyNew, actOf, checkLog, checkText, valuesOf, deptOf, fixRow, removeManual, clearRecheck,
        ITEM_HELP, NOTE_MAX, parse, applyImport, lastImport, markImportNtf, undoImport, setStartFix, setMgr,
        addManual, updateManual, maskBrn,
        reset() { ST = seed(); save(); },
    };
})(window);
