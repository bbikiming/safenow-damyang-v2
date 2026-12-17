/* =========================================================================
 * 안전보건관리체계 — 공통 대메뉴 화면 (v2.2 — 기획 v1 컨펌 반영: 버튼 실동작)
 *   탭: [업무 기능](기본) · [문서]
 *   모든 등록·점검·평가 버튼은 e-Doc 엔진(표준 폼 7종)을 호출한다.
 *   확정 시 온나라 결재 요청 팝업 1회 · 점검 X 항목 → 개선조치 자동 등록.
 *   위험성평가·유해·위험요인·안전보건교육은 전용 화면으로 리다이렉트.
 * ========================================================================= */
(function () {
    'use strict';
    const V = window.DYV2, E = window.EDOC, T = window.EDOC_T;
    const params = new URLSearchParams(location.search);
    const KEY = V.MENUS[params.get('m')] ? params.get('m') : 'policy';

    // 위험성평가·작업공정·개선조치·교육은 전용 정적 화면으로 리다이렉트 (개선조치는 독립 메뉴가 아니라 위험성평가 rsk-list.html 로 보낸다)
    if (KEY === 'risk' || KEY === 'hazard' || KEY === 'improve' || KEY === 'edu') {
        location.replace(V.MENUS[KEY].href);
        return;
    }

    /* ===== 조작 권한 (CLAUDE.md §12) =====
     * 관리·감독(군수·과장·소장)은 조회만 한다 — 담당자 이름으로 대신 등록·평가하면
     * 그건 문서 위조다. 판정은 DYROLE.canAct() 단일 출처. */
    function canAct(deptId) { return !window.DYROLE || window.DYROLE.canAct(deptId || ''); }
    function actGate(what) {
        if (canAct()) return false;
        V.toast(what + '은(는) 담당자 본인이 수행합니다 — 관리감독자는 조회만 합니다.');
        return true;
    }
    const META = V.MENUS[KEY];
    const MY_DOCS = V.byMenu(KEY);
    const esc = V.esc;
    const ST = V.statusChip;

    /* ── 헤더 ── */
    document.title = META.label + ' - 담양군 중대재해예방통합관리시스템 v2';
    document.getElementById('sbm-title').textContent = META.label;
    /* '문서 N건' 은 이 대메뉴에 걸린 **업무문서** 수인데, 화면 표에는 다른 축이
       나온다(경영방침은 방침 버전 3건). 나란히 놓이면 "10건이라면서 3개만 보이네요"로
       읽힌다 — 무엇을 센 숫자인지 밝힌다. */
    /* 요구사항 번호(SFR-…)는 사용자가 알 필요가 없는 코드라 부제에 넣지 않는다
       (운영 요청 T25 — «화면 코드는 쓰지 않는다», 2026-11-05). */
    document.getElementById('sbm-subtitle').textContent =
        '안전보건관리체계 > ' + META.label + ' · 관련 업무문서 ' + MY_DOCS.length + '건';

    /* ── 의견청취: 대메뉴 승격 — sub 파라미터로 3개 SNB 페이지 분기(voice/committee/council) ── */
    const OPN_SUB_MAP = { voice: '의견청취·건의함', committee: '산업안전보건위원회', council: '협의체·점검표' };
    let OPN_SUB = null;
    if (KEY === 'opinion') {
        OPN_SUB = params.get('sub');
        if (!OPN_SUB_MAP[OPN_SUB]) OPN_SUB = 'voice';
        const subLabel = OPN_SUB_MAP[OPN_SUB];
        document.title = subLabel + ' - 담양군 중대재해예방통합관리시스템 v2';
        document.getElementById('sbm-title').textContent = subLabel;
        document.getElementById('sbm-subtitle').textContent = '의견청취 > ' + subLabel;
    }

    /* ── 탭 ── */
    const tabs = document.querySelectorAll('#sbm-tabs .tab');
    function showTab(name) {
        tabs.forEach(t => t.classList.toggle('active', t.dataset.tab === name));
        document.querySelectorAll('[data-pane]').forEach(p => { p.style.display = p.dataset.pane === name ? '' : 'none'; });
    }
    tabs.forEach(t => t.addEventListener('click', () => showTab(t.dataset.tab)));
    if (params.get('tab') === 'docs') showTab('docs');

    /* ── 마크업 헬퍼 ── */
    function statboxes(items) {
        return '<div style="display:grid; grid-template-columns:repeat(auto-fit,minmax(140px,1fr)); gap:10px; margin-bottom:16px;">' +
            items.map(([cls, num, label]) =>
                '<div class="statbox ' + cls + '"><div class="statbox-num">' + num + '</div><div class="statbox-label">' + label + '</div></div>').join('') + '</div>';
    }
    function tbl(heads, rows) {
        return '<div style="overflow-x:auto;"><table class="table-figma"><thead><tr>' +
            heads.map(h => '<th>' + h + '</th>').join('') + '</tr></thead><tbody>' +
            rows.map(r => '<tr>' + r.map(c => '<td>' + c + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
    }
    function sectionCard(title, body, actionsHtml) {
        return '<div class="card" style="margin-bottom:16px;"><div class="card-header"><span class="card-title">' + title + '</span>' +
            (actionsHtml || '') + '</div><div class="card-body">' + body + '</div></div>';
    }
    /* 상태 스테퍼 (안전나우 U1) */
    function stepper(flow, cur, rejected) {
        if (rejected) return '<span class="flow-step rejected">반려</span>';
        const i = flow.indexOf(cur);
        return '<span class="flow-stepper">' + flow.map((s, j) =>
            '<span class="flow-step ' + (j < i ? 'done' : j === i ? 'cur' : '') + '">' + s + '</span>' +
            (j < flow.length - 1 ? '<span class="flow-arrow">›</span>' : '')).join('') + '</span>';
    }
    /* e-Doc 상태 칩 (저장된 인스턴스가 있으면 표시) */
    function docStChip(id) {
        const st = E.statusOf(id);
        return st ? (E.STCHIP[st] || '') : '<span class="chip-mini wt">미작성</span>';
    }

    /* =====================================================================
     * 메뉴별 업무 기능 — 모든 버튼이 실동작 (window.PG 핸들러)
     * ===================================================================== */
    const PG = window.PG = {};

    /* =====================================================================
     * 결재선 — 공용 조각 하나만 쓴다 (CLAUDE.md §7-1)
     * ---------------------------------------------------------------------
     * 종전에는 경영방침·의견청취 점검결과지가 [온나라 결재 상신]을 누르는 순간
     * 곧바로 `결재중` 으로 넘어갔다 — **결재선을 한 번도 묻지 않았다.** 그러고는
     * 결재 이력 모달이 「김담당 → 이팀장 → 부군수」 같은 **조직도에 없는 이름**을
     * 고정으로 찍었다. 상신은 결재선 전체를 한 번에 넘기는 일이라 그 값이 없으면
     * 애초에 올릴 수 없다.
     *
     * 그래서 상신 앞에 **결재선 지정 단계**를 하나 넣는다. 공문 기안 폼을 새로
     * 만들지는 않는다 — 이 두 화면은 문서가 이미 있고(방침 버전 · 점검결과지)
     * 없는 것은 결재선뿐이다. 지정과 상신을 한 모달에서 끝낸다.
     * ===================================================================== */
    const APPRLN = (window.DYDOC && window.DYDOC.approvalLine)
        ? window.DYDOC.approvalLine({
            ns: 'PG.ln', key: 'dy-sbm-apprline-v1',
            onChange: () => { const el = document.getElementById('sbm-lnmount'); if (el) el.innerHTML = APPRLN.lineEditorHtml(); },
        })
        : null;
    if (APPRLN) PG.ln = APPRLN;

    /* 상신 확인 — 결재선을 고르고 [상신]을 눌러야 넘어간다.
       onDone(snapshot) 은 도메인이 상태를 바꾸고 결재선을 저장한다. */
    function apprSubmit(title, onDone) {
        if (!APPRLN) { onDone(null); return; }
        V.openModal('온나라 결재 상신 — ' + esc(title),
            '<div class="rskdoc-send">' +
                '<p class="file-hint">검토자·결재자를 조직도에서 고르세요. 기안·검토·결재는 서로 다른 사람이어야 합니다.</p>' +
                '<div id="sbm-lnmount">' + APPRLN.lineEditorHtml() + '</div>' +
                '<div class="rskdoc-lock-warn" style="margin-top:10px;"><b>상신 후에는 수정할 수 없습니다.</b><br>' +
                '<span class="file-hint">결재 이력에 남습니다. 다시 고치려면 반려를 받아야 합니다.</span></div>' +
            '</div>',
            '<button class="btn btn-secondary" onclick="DYV2.closeModal()">취소</button>' +
            '<button class="btn btn-primary" onclick="PG._apprGo()">상신</button>');
        PG._apprGo = () => {
            if (APPRLN.lineDenied()) return;      /* 버튼만 잠그면 전역 호출로 뚫린다 */
            const snap = APPRLN.snapshot();
            V.closeModal();
            onDone(snap);
        };
    }
    /* 결재 이력 행 — **저장된 결재선에서 파생한다.** 고정 3행을 찍지 않는다.
       상신 사실까지만 만들고 승인·반려는 온나라 회신 몫이다(§7-4). */
    function apprRows(appr, snap, at, done) {
        if (!snap || !snap.line) return [];
        const L = snap.line;
        const label = i => (window.DYDOC ? DYDOC.stepLabel(i, L.length) : (i === L.length - 1 ? '결재' : '검토'));
        const rows = [[at, '결재 상신', snap.by, '-']];
        const n = (appr === '승인완료') ? L.length : Math.min(done || 0, L.length);
        for (let i = 0; i < n; i++) rows.push([at, label(i) + ' 승인', L[i].name, i === L.length - 1 ? '승인 완료' : '-']);
        if (appr === '반려') rows.push([at, '반려', (L[Math.min(n, L.length - 1)] || {}).name || '-', '보완 후 재상신 요망']);
        return rows;
    }

    /* ── 결재 결과 회신 등록 (연계 전 수동 기록) ─────────────────────
     * **경영방침은 결재 결과를 받는 도메인이다**(2026-08-28 확정 · `_공통_권한정의.md` §7-4).
     * 가르는 기준은 「결재 결과가 후속 업무를 여는가」인데, 경영방침은 **승인완료라야
     * 현행본이 되고** 그래야 이행점검·게시가 열린다. 회신이 없으면 새로 상신한 방침이
     * 결재중에 갇혀 영영 현행본이 되지 못한다(2026-08-28 검수에서 발견).
     *
     * **자체 결재가 아니다 — 셋을 지킨다.**
     *   ① 화면에 **연계 전 수동 기록**임을 밝힌다(결재하는 자리가 아니라 옮겨 적는 자리).
     *   ② 승인 단계·처리자를 **그 문서 결재선에서 파생**한다 — 고정 이름 금지.
     *   ③ 회신 등록은 결재가 아니라서 결재선과 무관하게 담당자가 한다.
     * 같은 형태가 예산 총괄표에 있다(`js/bgt.js` recvBox·receiveOnnara).
     *
     * ns: 'PG.polRecv' 처럼 이 조각의 핸들러가 놓인 전역 경로. */
    function recvBox(ns, id, appr, snap, steps) {
        if (appr !== '결재중') return '';
        const line = (snap && snap.line) || [];
        const done = (steps || 0);
        const label = i => (window.DYDOC ? DYDOC.stepLabel(i, line.length) : (i === line.length - 1 ? '결재' : '검토'));
        const midLeft = line.length > 1 && done < line.length - 1;
        const nextName = line[done] ? line[done].name : '';
        return '<div class="bgt-sim-box">' +
            '<div class="bgt-sim-head">결재 결과 회신 등록 — 연계 전 수동 기록</div>' +
            '<p class="file-hint" style="margin-bottom:10px;">온나라에서 받은 결재 결과를 옮겨 적습니다.</p>' +
            '<div class="bgt-act-btns">' +
                (midLeft ? '<button class="btn btn-sm btn-outline" onclick="' + ns + '(\'' + id + '\',\'mid\')">' +
                    esc(label(done)) + ' 승인 회신' + (nextName ? ' (' + esc(nextName) + ')' : '') + '</button>' : '') +
                '<button class="btn btn-sm btn-primary" onclick="' + ns + '(\'' + id + '\',\'approve\')">결재 완료 회신</button>' +
                '<button class="btn btn-sm btn-outline" onclick="' + ns + '(\'' + id + '\',\'reject\')">반려 회신</button>' +
            '</div>' +
            '<div id="sbm-reject-form" style="display:none;"></div>' +
        '</div>';
    }
    /* 회신 입력 — 별도 모달을 띄우지 않고 인라인으로 편다(CLAUDE.md §1).
     * 결재완료는 **생산등록번호·결재일**, 반려는 **반려일·사유**가 필수다(공통 권한정의 §7-4 ·
     * 2026-10-07 회신 · 11-05 회신 #6) — 번호가 있어야 옮겨 적은 결과를 온나라 원본으로 되짚는다. */
    function rejectInline(ns, id, mode) {
        const box = document.getElementById('sbm-reject-form'); if (!box) return;
        mode = mode || 'reject';
        if (box.style.display !== 'none' && box.innerHTML && box.getAttribute('data-mode') === mode) { box.style.display = 'none'; box.innerHTML = ''; return; }
        box.style.display = 'block';
        box.setAttribute('data-mode', mode);
        const today = V.today();
        box.innerHTML = mode === 'approve'
            ? '<div class="bgt-reject-inline">' +
                '<label class="form-label" for="sbm-recv-no">생산등록번호 (필수)</label>' +
                '<input id="sbm-recv-no" type="text" class="form-input" placeholder="예: 재난안전과-1234">' +
                '<label class="form-label" for="sbm-recv-date" style="margin-top:8px;">결재일 (필수)</label>' +
                '<input id="sbm-recv-date" type="date" class="form-input" max="' + today + '">' +
                '<div class="bgt-act-btns" style="margin-top:8px;">' +
                    '<button class="btn btn-outline btn-sm" onclick="' + ns + '(\'' + id + '\',\'cancel\')">취소</button>' +
                    '<button class="btn btn-primary btn-sm" onclick="' + ns + '(\'' + id + '\',\'doApprove\')">결재 완료 회신 등록</button>' +
                '</div></div>'
            : '<div class="bgt-reject-inline">' +
                '<label class="form-label" for="sbm-recv-date">반려일 (필수)</label>' +
                '<input id="sbm-recv-date" type="date" class="form-input" max="' + today + '">' +
                '<label class="form-label" for="sbm-reject-reason" style="margin-top:8px;">반려 사유 (필수)</label>' +
                '<textarea id="sbm-reject-reason" class="form-textarea" rows="2" placeholder="온나라에서 회신된 반려 사유를 그대로 옮겨 적으세요"></textarea>' +
                '<div class="bgt-act-btns" style="margin-top:8px;">' +
                    '<button class="btn btn-outline btn-sm" onclick="' + ns + '(\'' + id + '\',\'cancel\')">취소</button>' +
                    '<button class="btn btn-primary btn-sm" onclick="' + ns + '(\'' + id + '\',\'doReject\')">반려 회신 등록</button>' +
                '</div></div>';
        const first = document.getElementById(mode === 'approve' ? 'sbm-recv-no' : 'sbm-recv-date'); if (first) first.focus();
    }
    /* 회신 반영 — 단계·처리자를 **결재선에서 파생**한다(안전장치 ②).
     * extra: { no, date } — 결재완료의 생산등록번호·결재일 / 반려의 반려일.
     * 반환: {ok, msg, appr} — 도메인이 상태를 받아 자기 객체에 쓴다. */
    function applyRecv(kind, appr, snap, doneSteps, reason, extra) {
        const line = (snap && snap.line) || [];
        const label = i => (window.DYDOC ? DYDOC.stepLabel(i, line.length) : (i === line.length - 1 ? '결재' : '검토'));
        const x = extra || {};
        const dateBad = d => !d || d > V.today();
        if (kind === 'mid') {
            if (!(line.length > 1 && doneSteps < line.length - 1)) return { ok: false, msg: '중간 결재가 이미 완료되었습니다.' };
            return { ok: true, appr: '결재중', done: doneSteps + 1, msg: label(doneSteps) + ' 승인 회신이 등록되었습니다.' };
        }
        if (kind === 'approve') {
            const no = String(x.no || '').trim();
            if (!no) return { ok: false, msg: '생산등록번호를 입력하세요 — 온나라 원본을 찾는 번호입니다.' };
            if (dateBad(x.date)) return { ok: false, msg: '결재일을 입력하세요(오늘 이후는 안 됩니다).' };
            return { ok: true, appr: '승인완료', done: line.length, no: no, date: x.date, msg: '결재 완료 회신이 등록되었습니다 — 현행본으로 반영됩니다.' };
        }
        if (kind === 'reject') {
            const rs = String(reason || '').trim();
            if (dateBad(x.date)) return { ok: false, msg: '반려일을 입력하세요(오늘 이후는 안 됩니다).' };
            if (!rs) return { ok: false, msg: '반려 사유를 입력하세요.' };
            return { ok: true, appr: '반려', done: doneSteps, reason: rs, date: x.date, msg: '반려 회신이 등록되었습니다 — 고쳐서 다시 상신할 수 있습니다.' };
        }
        return { ok: false, msg: '알 수 없는 회신 유형입니다.' };
    }

    /* 지난 문서의 결재선 — **예시 값**이다(§15). 종전에는 이력 모달이
       「김담당 → 이팀장 → 부군수」라는 **조직도에 없는 이름**을 고정으로 찍었다.
       실인물 uid 로 바꿔 두어야 지금 규칙과 같은 형태로 읽히고, 온나라에 넘길
       계정 식별자가 무엇인지도 드러난다. `sample` 표시는 지우지 말 것. */
    function sampleLine() {
        return {
            by: '박안전', byUid: 'u_jjt2',
            line: [{ uid: 'u_jjt1', name: '김중대', role: '중대재해팀장', dept: '재난안전과' },
                   { uid: 'u_safe1', name: '홍길동', role: '재난안전과장', dept: '재난안전과' }],
            lineText: '기안 박안전 → 검토 김중대 → 결재 홍길동', sample: true,
        };
    }

    /* 경영방침 상태 — 경영방침 화면과 이행점검 › 체계 점검(§4-1 줄)이 **같은 값**을 읽는다(운영 E03).
       종전에는 policy() 안에서만 시드를 만들어, 체계 점검 줄이 방침 상태를 모른 채 고정 문구를 찍었다. */
    function polState() {
        /* ===== SSOT (window.POLICY_STATE) ===== */
        if (!window.POLICY_STATE) {
            window.POLICY_STATE = {
                tab: 'policy', view: 'list', ver: null, draftType: null, draftVer: null,
                /* 예시 자료 — 2026-11-13 기준 운영 이력(2026-11-13 개정).
                   v1.0(2024 최초) → v1.1(2025-07 개정) → v2.0(2026-02 제정, 현행). 결재일·생산등록번호는 온나라 결재 결과 */
                VERSIONS: [
                    { ver: '2.0', type: '제정', title: '담양군 안전·보건 경영방침', goal: '군민과 종사자의 생명·안전을 최우선으로 하는 안전 담양',
                      details: ['중대산업재해·중대시민재해 ZERO', '정기 위험성평가 이행률 100%', '안전보건교육 이수율 95% 이상'],
                      inspector: '재난안전과 · 재난안전과장 / 홍길동', effDate: '2026-02-02', appr: '승인완료',
                      prodNo: '재난안전과-0386', apprDate: '2026-01-29',
                      inspections: [{ half: '2026 상반기', date: '2026-06-22', result: '적합', inspector: '홍길동' }],
                      postings: [{ id: 'L1', loc: '군청 본관 1층 게시판', photo: '본관 1층 게시판 게시 사진', date: '2026-02-03', status: '게시완료' },
                                 { id: 'L2', loc: '내부망(새올) 전자게시', photo: '새올 전자게시 화면 캡처', date: '2026-02-02', status: '게시완료' }],
                      evidence: [{ id: 'E1', name: '담양군_안전보건_경영방침_2026.pdf', kind: '본문' }, { id: 'E2', name: '경영방침_의견수렴결과(2026-01-12~01-21).xlsx', kind: '의견수렴' },
                                 { id: 'E3', name: '산업안전보건위원회_2025_4분기_심의결과.pdf', kind: '심의' }],
                      postedDate: '2026-02-03', pdf: { docNo: '재난안전과-0386', issued: '2026-01-29', signer: '담양군수 김담양' } },
                    { ver: '1.1', type: '개정', title: '담양군 안전·보건 경영방침', goal: '안전한 일터, 건강한 담양',
                      details: ['중대재해 ZERO 유지', '위험성평가 이행률 100%', '안전보건교육 이수율 90% 이상'], inspector: '재난안전과 · 재난안전과장 / 홍길동',
                      effDate: '2025-07-01', appr: '승인완료', prodNo: '재난안전과-2071', apprDate: '2025-06-26',
                      inspections: [{ half: '2025 하반기', date: '2025-12-10', result: '보완 필요', inspector: '홍길동' }],
                      postings: [{ id: 'L1', loc: '군청 본관 1층 게시판', photo: '본관 1층 게시판 게시 사진', date: '2025-07-03', status: '게시완료' }],
                      evidence: [{ id: 'E1', name: '담양군_안전보건_경영방침_v1.1(개정).pdf', kind: '본문' }], postedDate: '2025-07-03',
                      pdf: { docNo: '재난안전과-2071', issued: '2025-06-26', signer: '담양군수 김담양' } },
                    { ver: '1.0', type: '최초', title: '담양군 안전·보건 경영방침', goal: '안전 담양 원년 — 중대재해 예방 체계 구축',
                      details: ['중대재해 예방 관리체계 구축', '위험성평가 도입'], inspector: '재난안전과 · 재난안전과장 / 홍길동',
                      effDate: '2024-03-01', appr: '승인완료', prodNo: '재난안전과-0598', apprDate: '2024-02-26',
                      inspections: [{ half: '2024 상반기', date: '2024-06-20', result: '적합', inspector: '홍길동' },
                                    { half: '2024 하반기', date: '2024-12-12', result: '적합', inspector: '홍길동' },
                                    { half: '2025 상반기', date: '2025-06-19', result: '보완 필요', inspector: '홍길동' }],
                      postings: [{ id: 'L1', loc: '군청 본관 1층 게시판', photo: '본관 1층 게시판 게시 사진', date: '2024-03-04', status: '게시완료' }],
                      evidence: [{ id: 'E1', name: '담양군_안전보건_경영방침_v1.0.pdf', kind: '본문' }], postedDate: '2024-03-04',
                      pdf: { docNo: '재난안전과-0598', issued: '2024-02-26', signer: '담양군수 김담양' } },
                ],
            };
        }
        const S = window.POLICY_STATE;
        /* 시드 버전은 결재선 없이 '승인완료'만 갖고 있었다 — 이력이 통째로 비어 화면이
           무엇을 보여주는지 전달되지 않는다. 예시 값으로 채우되 예시임을 표시한다. */
        S.VERSIONS.forEach(v => {
            if (v.appr !== '미상신' && !v.approval) { v.approval = sampleLine(); v.apprAt = (v.pdf && v.pdf.issued) || v.effDate; }
        });
        S.VERSIONS.sort((a, b) => parseFloat(b.ver) - parseFloat(a.ver));
        return S;
    }

    const PROGRAM = {
        /* ── 경영방침 [SFR-005] 전면 재개편: 버전 목록형 3탭(경영방침/이행점검/게시 현황) + 상세(PDF 미리보기) + 등록(최초/제정/개정). 마스터(근거법령·고려사항·점검표·가이드 CRUD)는 상세에서 모달로 진입(RFP 유지). ── */
        policy() {
            /* ===== 마스터 데이터 (RFP CRUD — 상세 배지→모달) ===== */
            const LAWS = [
                ['중대재해처벌법 시행령', '제4조 1호', '안전보건 목표·경영방침 수립'],
                ['산업안전보건법', '제14조', '안전보건경영방침 설정·게시·주지'],
                ['산업안전보건법', '제15조', '안전보건관리책임자 지정'],
                ['산업안전보건법', '제24조', '산업안전보건위원회 운영'],
                ['산업안전보건법', '제36조', '위험성평가 시행'],
            ];
            const CONSIDER = [
                ['설정 시', '조직 규모·업종 특성에 맞는 목표 수준 설정'],
                ['설정 시', '전년도 재해·점검 결과를 목표에 반영'],
                ['공통', '종사자 의견을 수렴하여 목표·방침에 반영'],
                ['점검 시', '목표 대비 달성도와 미달 원인 분석'],
                ['점검 시', '법령 개정사항이 방침에 반영되었는지 확인'],
            ];
            const GUIDE = [
                ['1', '경영방침 작성 원칙', '최고경영자(군수)의 안전보건 의지 표현 · 법규 준수·지속 개선 · 조직 특성 반영 · 전 종사자 이해 가능', '산업안전보건법 §14 · 중처법 시행령 §4-1'],
                ['2', '목표(KPI) 설정', '측정 가능·달성 가능(SMART) · 전년 재해·점검 결과 반영 · 산출식·집계주기·책임부서 명시', '중처법 시행령 §4-1'],
                ['3', '게시·주지 의무', '확정 후 전 종사자 게시·공지 · 도급·용역·위탁 종사자 주지 · 사업장 게시', '산업안전보건법 §14'],
                ['4', '점검·환류', '반기 1회 이상 적정성 점검 · 보완 시 개선조치 · 법령개정·조직변경 시 갱신 · 결과를 차기 목표 반영', '중처법 시행령 §4-1'],
            ];
            const subT = t => '<p style="font-size:12px; font-weight:700; color:var(--main-dark2); margin:0 0 8px;">' + t + '</p>';
            const delBtn = '<button class="btn btn-sm btn-outline" onclick="this.closest(\'tr\').remove(); DYV2.toast(\'삭제되었습니다\')">삭제</button>';

            /* 설정 가이드 모달 */
            PG.policyGuide = () => V.openModal('목표·경영방침 설정 가이드',
                '<div style="font-size:13px; line-height:1.7;">' + GUIDE.map(s =>
                    '<div style="display:flex; gap:10px; padding:10px 0; border-bottom:1px solid var(--card-line);">' +
                    '<span style="flex-shrink:0; width:24px; height:24px; border-radius:6px; background:var(--main); color:var(--surface); font-weight:700; display:flex; align-items:center; justify-content:center;">' + s[0] + '</span>' +
                    '<div><div style="font-weight:700; color:var(--main-dark2);">' + s[1] + '</div>' +
                    '<div style="color:var(--text-black);">' + s[2] + '</div>' +
                    '<div style="font-size:12px; color:var(--main-dark); font-weight:600; margin-top:2px;">근거: ' + s[3] + '</div></div></div>').join('') + '</div>',
                '<button class="btn btn-primary" onclick="DYV2.closeModal()">확인</button>');

            /* 근거·고려사항 관리 모달 (CRUD) */
            PG.policyBasis = () => V.openModal('근거법령·고려사항 관리',
                subT('관련 근거·법령 ↔ 세부내용 매칭') +
                '<div style="overflow-x:auto;"><table class="table-figma"><thead><tr><th>법령</th><th>조항</th><th>세부내용</th><th></th></tr></thead><tbody id="policy-law-tbody">' +
                LAWS.map(r => '<tr><td><input value="' + r[0] + '" style="width:100%"></td><td><input value="' + r[1] + '" style="width:100%"></td><td><input value="' + r[2] + '" style="width:100%"></td><td>' + delBtn + '</td></tr>').join('') +
                '</tbody></table></div>' +
                '<button class="btn btn-sm btn-outline" style="margin-top:8px;" onclick="PG.policyLawAdd()">+ 법령 추가</button>' +
                '<div style="margin-top:16px;"></div>' + subT('설정·점검 고려사항') +
                '<div style="overflow-x:auto;"><table class="table-figma"><thead><tr><th>구분</th><th>고려사항</th><th></th></tr></thead><tbody id="policy-consider-tbody">' +
                CONSIDER.map(r => '<tr><td><select><option' + (r[0] === '설정 시' ? ' selected' : '') + '>설정 시</option><option' + (r[0] === '점검 시' ? ' selected' : '') + '>점검 시</option><option' + (r[0] === '공통' ? ' selected' : '') + '>공통</option></select></td><td><input value="' + r[1] + '" style="width:100%"></td><td>' + delBtn + '</td></tr>').join('') +
                '</tbody></table></div>' +
                '<button class="btn btn-sm btn-outline" style="margin-top:8px;" onclick="PG.policyConsiderAdd()">+ 고려사항 추가</button>',
                '<button class="btn btn-secondary" onclick="DYV2.closeModal()">닫기</button>' +
                '<button class="btn btn-primary" onclick="DYV2.closeModal(); DYV2.toast(\'근거·고려사항이 저장되었습니다\')">저장</button>');

            /* 점검표 관리 모달 (CRUD) — 관련 근거는 근거법령 사전(LAW_DICT)에서 선택 인용 */
            /* 관리와 F5가 같은 마스터를 사용한다. 실제 편집기는 아래 근거 설정 화면 하나다. */
            PG.policyChecklist = () => {
                const v = POL.active();
                if (!v) { V.toast('현행 경영방침이 없어 점검표를 관리할 수 없습니다'); return; }
                PG.polChkBasis(v.ver);
            };

            /* '추가' 폼 — 단일 모달 규칙: 모달이 열려 있으면 모달 본문 안 인라인(.stack-inline)으로,
               모달이 없으면(페이지 위) 단일 오버레이로 표시(적층 방지). */
            PG._stackOpen = (title, body, foot) => {
                PG._stackClose();
                const host = document.querySelector('#v2-modal .modal-body');
                if (host) {
                    const panel = document.createElement('div');
                    panel.id = 'stack-inline'; panel.className = 'stack-inline';
                    panel.innerHTML =
                        '<div class="stack-inline-head"><span>' + title + '</span>' +
                        '<button type="button" class="modal-close" onclick="PG._stackClose()" aria-label="닫기">&times;</button></div>' +
                        '<div class="stack-inline-body">' + body + '</div>' +
                        '<div class="stack-inline-foot">' + foot + '</div>';
                    host.appendChild(panel);
                    panel.scrollIntoView({ block: 'nearest' });
                    const first = panel.querySelector('input, select'); if (first) first.focus();
                } else {
                    /* 모달이 없는 페이지 위 — 적층이 아니므로 공용 모달 1개로 표시. */
                    PG._stackModal = true;
                    V.openModal(title, body, foot);
                }
            };
            PG._stackClose = () => {
                const p = document.getElementById('stack-inline'); if (p) p.remove();
                if (PG._stackModal) { PG._stackModal = false; V.closeModal(); }
            };
            PG.policyLawAdd = () => PG._stackOpen('근거 법령 추가',
                '<div class="preset-form-grid">' +
                '<span class="k">법령</span><input id="law-add-law" type="text" placeholder="예: 산업안전보건법">' +
                '<span class="k">조항</span><input id="law-add-art" type="text" placeholder="예: 제36조">' +
                '<span class="k">세부내용</span><input id="law-add-detail" type="text" placeholder="방침 적용 세부내용">' +
                '</div>',
                '<button class="btn btn-secondary" onclick="PG._stackClose()">취소</button>' +
                '<button class="btn btn-primary" onclick="PG.policyLawAddSave()">등록</button>');
            PG.policyLawAddSave = () => {
                const law = (document.getElementById('law-add-law') || {}).value || '';
                const art = (document.getElementById('law-add-art') || {}).value || '';
                const detail = (document.getElementById('law-add-detail') || {}).value || '';
                const tb = document.getElementById('policy-law-tbody');
                if (tb) { const tr = document.createElement('tr'); tr.innerHTML = '<td><input value="' + V.esc(law) + '" style="width:100%"></td><td><input value="' + V.esc(art) + '" style="width:100%"></td><td><input value="' + V.esc(detail) + '" style="width:100%"></td><td>' + delBtn + '</td>'; tb.appendChild(tr); }
                PG._stackClose(); V.toast('근거 법령이 추가되었습니다');
            };
            PG.policyConsiderAdd = () => PG._stackOpen('고려사항 추가',
                '<div class="preset-form-grid">' +
                '<span class="k">구분</span><select id="con-add-type"><option>설정 시</option><option>점검 시</option><option>공통</option></select>' +
                '<span class="k">고려사항</span><input id="con-add-text" type="text" placeholder="고려사항 내용을 입력하세요">' +
                '</div>',
                '<button class="btn btn-secondary" onclick="PG._stackClose()">취소</button>' +
                '<button class="btn btn-primary" onclick="PG.policyConsiderAddSave()">등록</button>');
            PG.policyConsiderAddSave = () => {
                const ty = (document.getElementById('con-add-type') || {}).value || '설정 시';
                const tx = (document.getElementById('con-add-text') || {}).value || '';
                const tb = document.getElementById('policy-consider-tbody');
                if (tb) { const tr = document.createElement('tr'); const s = '<select><option' + (ty === '설정 시' ? ' selected' : '') + '>설정 시</option><option' + (ty === '점검 시' ? ' selected' : '') + '>점검 시</option><option' + (ty === '공통' ? ' selected' : '') + '>공통</option></select>'; tr.innerHTML = '<td>' + s + '</td><td><input value="' + V.esc(tx) + '" style="width:100%"></td><td>' + delBtn + '</td>'; tb.appendChild(tr); }
                PG._stackClose(); V.toast('고려사항이 추가되었습니다');
            };
            PG.policyChkItemAdd = () => PG._stackOpen('점검 항목 추가',
                '<div class="preset-form-grid">' +
                '<span class="k">영역</span><input id="chk-add-area" type="text" placeholder="예: 목표·KPI">' +
                '<span class="k">점검 항목</span><input id="chk-add-item" type="text" placeholder="점검할 항목">' +
                '<span class="k">결과유형</span><select id="chk-add-type"><option>O / X</option><option>텍스트</option></select>' +
                '<span class="k">관련 근거</span><input id="chk-add-basis" list="pol-law-list" type="text" placeholder="근거법령 사전에서 선택 (예: 산업안전보건법 제36조)">' +
                '</div>',
                '<button class="btn btn-secondary" onclick="PG._stackClose()">취소</button>' +
                '<button class="btn btn-primary" onclick="PG.policyChkItemAddSave()">등록</button>');
            PG.policyChkItemAddSave = () => {
                const ar = (document.getElementById('chk-add-area') || {}).value || '';
                const it = (document.getElementById('chk-add-item') || {}).value || '';
                const ty = (document.getElementById('chk-add-type') || {}).value || 'O / X';
                const ba = (document.getElementById('chk-add-basis') || {}).value || '';
                const tb = document.getElementById('policy-chk-tbody');
                if (tb) { const tr = document.createElement('tr'); const s = '<select><option' + (ty === 'O / X' ? ' selected' : '') + '>O / X</option><option' + (ty === '텍스트' ? ' selected' : '') + '>텍스트</option></select>'; tr.innerHTML = '<td><input value="' + V.esc(ar) + '" style="width:100%"></td><td><input value="' + V.esc(it) + '" style="width:100%"></td><td>' + s + '</td><td><input value="' + V.esc(ba) + '" list="pol-law-list" style="width:100%"></td><td>' + delBtn + '</td>'; tb.appendChild(tr); }
                PG._stackClose(); V.toast('점검 항목이 추가되었습니다');
            };

            /* ===== 점검표 관련 근거 설정 (현행본 전용 CRUD) =====
               점검 항목별 '관련 근거(법령·조항)'를 등록·수정하고, 조문 상세를 LAW_DICT에 등록해
               점검표·점검표 뷰어의 근거 태그 호버 툴팁에 즉시 반영. 결재 승인완료된 현행본에서만 가능. */
            PG.polChkBasis = ver => {
                const v = S.VERSIONS.find(x => x.ver === ver) || POL.active(); if (!v) return;
                if (!POL.isActive(v)) { V.toast('현행(결재 승인완료) 방침에서만 점검표 근거를 등록·수정할 수 있습니다'); return; }
                const items = (T.CHECKLIST_PRESETS && T.CHECKLIST_PRESETS.policy) || [];
                const opts = Object.keys(T.LAW_DICT || {}).map(k => '<option value="' + V.esc(k) + '">').join('');
                /* 행 HTML 생성 — 영역·항목·유형·근거 모두 편집 가능(추가/삭제 지원) */
                const rowHtml = it => {
                    const has = !!(T.LAW_DICT || {})[it.basis];
                    const isText = it.type === '텍스트';
                    return '<tr>' +
                        '<td><input class="cb-area" value="' + V.esc(it.area || '') + '" style="width:100%" placeholder="영역"></td>' +
                        '<td style="min-width:150px;"><input class="cb-item" value="' + V.esc(it.item || '') + '" style="width:100%" placeholder="점검 항목"></td>' +
                        '<td><select class="cb-type"><option' + (isText ? '' : ' selected') + '>O / X</option><option' + (isText ? ' selected' : '') + '>텍스트</option></select></td>' +
                        '<td style="min-width:200px;"><input class="cb-basis" list="chkb-laws" value="' + V.esc(it.basis || '') + '" style="width:100%" placeholder="예: 산업안전보건법 제36조"></td>' +
                        '<td style="white-space:nowrap;"><span class="cb-stat chip-mini ' + (has ? 'st-done' : 'wt-attach') + '">' + (has ? '조문 등록됨' : '조문 미등록') + '</span></td>' +
                        '<td style="white-space:nowrap;"><button class="btn btn-sm btn-outline" onclick="PG.polChkLawDetail(this)">조문 상세</button> ' +
                        '<button class="btn btn-sm btn-outline" onclick="PG.polChkRowDel(this)" title="행 삭제">삭제</button></td>' +
                        '</tr>';
                };
                PG._chkbRowHtml = rowHtml;
                const rows = items.map(rowHtml).join('');
                V.openModal('점검표 관련 근거 설정 — 현행본 v' + v.ver,
                    '<datalist id="chkb-laws">' + opts + '</datalist>' +
                    '<p style="font-size:12px; color:var(--text-gray); margin:0 0 10px; line-height:1.6;">각 점검 항목의 <b>관련 근거(법령·조항)</b>를 등록·수정하고, 하단 [+ 점검 항목 추가]로 <b>행을 추가</b>하거나 [삭제]로 <b>제거</b>할 수 있습니다. [조문 상세]에서 조·항·내용을 등록하면 점검표·점검표 뷰어의 근거 태그에 <b>호버 툴팁</b>으로 표시됩니다. <b>결재 승인완료된 현행본에서만</b> 가능합니다.</p>' +
                    '<div style="overflow-x:auto;"><table class="table-figma"><thead><tr><th>영역</th><th>점검 항목</th><th>유형</th><th>관련 근거</th><th>조문</th><th></th></tr></thead><tbody id="pol-chkb-tbody">' + rows + '</tbody></table></div>' +
                    '<button class="btn btn-sm btn-outline" style="margin-top:8px;" onclick="PG.polChkRowAdd()">+ 점검 항목 추가</button>',
                    '<button class="btn btn-secondary" onclick="DYV2.closeModal()">취소</button>' +
                    '<button class="btn btn-primary" onclick="PG.polChkBasisSave()">저장</button>');
            };
            PG.polChkRowAdd = () => {
                const tb = document.getElementById('pol-chkb-tbody');
                if (!tb || !PG._chkbRowHtml) return;
                const tmp = document.createElement('tbody');
                tmp.innerHTML = PG._chkbRowHtml({ area: '', item: '', type: 'O / X', basis: '' });
                const tr = tmp.firstElementChild;
                tb.appendChild(tr);
                const f = tr.querySelector('.cb-area'); if (f) f.focus();
            };
            PG.polChkRowDel = btn => { const tr = btn.closest('tr'); if (tr) tr.remove(); };
            PG.polChkBasisSave = () => {
                const tb = document.getElementById('pol-chkb-tbody');
                if (!tb) { V.closeModal(); return; }
                const list = [];
                let invalid = null;
                Array.prototype.slice.call(tb.querySelectorAll('tr')).forEach(tr => {
                    const area = ((tr.querySelector('.cb-area') || {}).value || '').trim();
                    const item = ((tr.querySelector('.cb-item') || {}).value || '').trim();
                    const type = ((tr.querySelector('.cb-type') || {}).value || 'O / X').trim();
                    const basis = ((tr.querySelector('.cb-basis') || {}).value || '').trim();
                    if (!area && !item) return; // 빈 행 제외
                    if (!item && !invalid) invalid = tr.querySelector('.cb-item');
                    list.push({ area: area, item: item, type: type, basis: basis });
                });
                if (invalid) { V.toast('점검 항목명을 입력하세요'); invalid.focus(); return; }
                if (!list.length) { V.toast('점검 항목을 1건 이상 등록하세요'); return; }
                /* 마스터를 바꾸기 전에 기존 작성·확정 문서에 당시 항목을 고정한다. */
                if (window.EDOC && EDOC.freezeChecklist) {
                    EDOC.freezeChecklist('EDOC-경영방침점검-', (T.CHECKLIST_PRESETS && T.CHECKLIST_PRESETS.policy) || []);
                }
                T.CHECKLIST_PRESETS = T.CHECKLIST_PRESETS || {};
                T.CHECKLIST_PRESETS.policy = list;
                V.closeModal(); render(); V.toast('점검표 마스터가 저장되었습니다 — 새 문서부터 적용됩니다');
            };
            PG.polChkLawDetail = btn => {
                const tr = btn.closest('tr'); if (!tr) return;
                PG._cldRow = tr;
                const key = ((tr.querySelector('.cb-basis') || {}).value || '').trim();
                const itemName = ((tr.querySelector('.cb-item') || {}).value || '').trim();
                const d = (T.LAW_DICT || {})[key] || {};
                PG._stackOpen('조문 상세 등록 · 점검 항목 「' + V.esc(itemName) + '」',
                    '<div class="preset-form-grid">' +
                    '<span class="k">근거 표기</span><input id="cld-key" type="text" value="' + V.esc(key) + '" placeholder="예: 산업안전보건법 제36조">' +
                    '<span class="k">법령</span><input id="cld-law" type="text" value="' + V.esc(d.law || '') + '" placeholder="예: 산업안전보건법">' +
                    '<span class="k">조항</span><input id="cld-art" type="text" value="' + V.esc(d.art || '') + '" placeholder="예: 제36조">' +
                    '<span class="k">호</span><input id="cld-clause" type="text" value="' + V.esc(d.clause || '') + '" placeholder="예: 제1호 (없으면 비움)">' +
                    '<span class="k">조문 제목</span><input id="cld-title" type="text" value="' + V.esc(d.title || '') + '" placeholder="예: 위험성평가의 실시">' +
                    '<span class="k">조문 내용</span><textarea id="cld-text" rows="3" style="width:100%; resize:vertical;" placeholder="조문 본문을 입력하세요">' + V.esc(d.text || '') + '</textarea>' +
                    '</div>',
                    '<button class="btn btn-secondary" onclick="PG._stackClose()">취소</button>' +
                    '<button class="btn btn-primary" onclick="PG.polChkLawDetailSave()">저장</button>');
            };
            PG.polChkLawDetailSave = () => {
                const key = ((document.getElementById('cld-key') || {}).value || '').trim();
                if (!key) { V.toast('근거 표기를 입력하세요'); return; }
                T.LAW_DICT = T.LAW_DICT || {};
                T.LAW_DICT[key] = {
                    law: ((document.getElementById('cld-law') || {}).value || '').trim(),
                    art: ((document.getElementById('cld-art') || {}).value || '').trim(),
                    clause: ((document.getElementById('cld-clause') || {}).value || '').trim(),
                    title: ((document.getElementById('cld-title') || {}).value || '').trim(),
                    text: ((document.getElementById('cld-text') || {}).value || '').trim(),
                };
                const tr = PG._cldRow;
                if (tr) {
                    const inp = tr.querySelector('.cb-basis'); if (inp) inp.value = key;
                    const stat = tr.querySelector('.cb-stat'); if (stat) { stat.className = 'cb-stat chip-mini st-done'; stat.textContent = '조문 등록됨'; }
                }
                PG._stackClose(); V.toast('조문 상세가 등록되었습니다 — 근거 태그 호버 시 표시됩니다');
            };

            const S = polState();
            const POL = {
                cur: () => S.VERSIONS.find(v => v.ver === S.ver) || S.VERSIONS[0] || null,
                lastInspection: v => (v && v.inspections && v.inspections.length) ? v.inspections[v.inspections.length - 1] : null,
                /* 현행본 = 결재 승인완료된 확정 문서 중 가장 최근 시행본 (버전 숫자 아님) */
                active: () => {
                    const ap = S.VERSIONS.filter(v => v.appr === '승인완료');
                    if (!ap.length) return null;
                    return ap.slice().sort((a, b) => (b.effDate || '').localeCompare(a.effDate || ''))[0];
                },
                isActive: v => { const a = POL.active && POL.active(); return !!a && !!v && a.ver === v.ver; },
                nextVer: type => {
                    if (!S.VERSIONS.length || type === '최초') return '1.0';
                    const c = parseFloat(S.VERSIONS[0].ver);
                    return type === '제정' ? (Math.floor(c) + 1) + '.0' : (Math.round((c + 0.1) * 10) / 10).toFixed(1);
                },
            };
            /* 칩 유틸 */
            const apprColor = a => ({ '미상신': 'neutral', '결재중': 'info', '승인완료': 'success', '반려': 'danger' }[a] || 'neutral');
            /* 저장 값은 '승인완료' 그대로 두고(회신·현행본 판정이 이 값을 본다) 화면 말은 «결재완료»로 낸다 —
               이행점검·교육·위험성평가 공문과 운영 가이드가 모두 «결재완료»라 이 화면만 다른 말을 하고 있었다 */
            const apprLbl = a => a === '승인완료' ? '결재완료' : (a || '미상신');
            const apprChip = a => '<span class="chip-status ' + apprColor(a) + '">' + apprLbl(a) + '</span>';
            /* 반기 점검 — 마지막 점검이 **어느 반기**인지 붙인다. 현행본인데 이번 반기 점검이 없으면 그 사실을 함께 낸다
               («점검완료 · 06-22»만 있으면 11월에 하반기 점검까지 끝난 것으로 읽혔다, 2026-11-13 실습 점검) */
            const curHalf = () => { const t = V.today(); return t.slice(0, 4) + ' ' + (+t.slice(5, 7) <= 6 ? '상반기' : '하반기'); };
            const checkChip = v => {
                const i = POL.lastInspection(v);
                const due = POL.isActive(v) && (!i || i.half !== curHalf());
                return (i ? '<span class="chip-status success">' + esc(i.half || '') + ' 점검 완료 · ' + i.date + '</span>' : '<span class="chip-status neutral">미점검</span>') +
                    (due && i ? ' <span class="chip-status warning">' + curHalf() + ' 미점검</span>' : '');
            };
            const typeChip = t => '<span class="chip-mini ' + (t === '제정' ? 'wt-elec' : t === '개정' ? 'wt' : 'st-done') + '">' + t + '</span>';
            /* 버전 상태는 **결재로 정한다** (운영 E09 · 23건 #9, 2026-11-04 확정):
               결재완료 최신본 = 현행 · 결재 전 최신본 = 작성중(미상신·반려면 수정 가능, 상신하면 잠김)
               · 그 밖(새 현행본에 밀려난 판, 새 판에 밀려난 미결재본) = 이력.
               현행본이 없을 때 하나뿐인 방침을 «이력»·«이전 버전»으로 다루면 고칠 길이 없어진다
               (운영에서 실제로 유일본 v1.0 이 잠겨 실제 방침을 넣지 못했다). */
            const isDraft = v => !!v && v.appr !== '승인완료' && v === S.VERSIONS[0];
            const canEditVer = v => isDraft(v) && (v.appr === '미상신' || v.appr === '반려');
            const draftOf = () => (isDraft(S.VERSIONS[0]) ? S.VERSIONS[0] : null);
            const stateChip = v => {
                const lb = POL.isActive(v) ? '현행' : (isDraft(v) ? '작성중' : '이력');
                return '<span class="chip-status ' + V.toneOf(lb) + '">' + lb + '</span>';
            };
            /* 경영방침의 등록·수정·개정·제정·상신·회신·점검은 **재난안전과 담당자**가 한다
               (운영 23건 #19 — 부서 계정에 [개정]·[제정]이 보였다). 판정은 DYROLE.canAct(주관부서) 한 곳이고
               버튼을 감추는 것과 함께 진입·저장 함수에도 건다(버튼만 감추면 전역 호출로 뚫린다). */
            const OWNER = (window.DYROLE && window.DYROLE.OWNER_DEPT) || 'safety';
            const polCan = () => canAct(OWNER);
            const polDeny = what => canAct()
                ? what + V.josa(what, '은', '는') + ' 재난안전과 담당자가 합니다.'
                : what + V.josa(what, '은', '는') + ' 담당자가 합니다 — 관리·감독 계층은 조회만 합니다.';
            const polGate = what => { if (polCan()) return false; V.toast(polDeny(what)); return true; };
            const resultChip = r => '<span class="chip-status ' + (r === '적합' ? 'success' : r === '부적합' ? 'danger' : 'warning') + '">' + r + '</span>';

            /* ===== 라우터 ===== */
            PG.go = (tab, view, ver) => { if (tab) S.tab = tab; if (view) S.view = view; if (ver !== undefined) S.ver = ver; render(); };
            PG.polTab = name => PG.go(name, 'list', null);
            PG.polOpen = ver => PG.go(S.tab, 'detail', ver);
            PG.polBack = () => {
                /* 수정 폼에서 [취소]하면 그 판의 상세로 돌아간다 — 목록으로 튕기면 하던 일을 잃는다. */
                if (S.view === 'form' && S.editVer) { const ver = S.editVer; S.editVer = null; PG.go(S.tab, 'detail', ver); return; }
                S.editVer = null; PG.go(S.tab, 'list', null);
            };
            PG.polGoBoard = () => PG.go('board', 'list', null);

            /* 등록(최초/제정/개정) */
            PG.polNew = () => {
                if (polGate('경영방침 등록')) return;
                if (!S.VERSIONS.length) { S.editVer = null; S.draftType = '최초'; S.draftVer = '1.0'; PG.go('policy', 'form'); return; }
                /* 작성중인 판이 있으면 그 위에 또 만들지 않는다 — 결재 전 판이 둘이면 어느 것을 상신할지 갈린다. */
                const dr = draftOf();
                if (dr) { V.toast('작성중인 판(v' + dr.ver + ')이 있습니다 — 그 판을 고치거나 상신하세요.'); PG.go('policy', 'detail', dr.ver); return; }
                PG._stackOpen('경영방침 등록',
                    '<p style="font-size:13px; color:var(--text-gray); margin-bottom:14px;">현재 최신본 <b>v' + S.VERSIONS[0].ver + '</b> 기준으로 새 버전을 만듭니다. 구분을 선택하세요.</p>' +
                    '<div style="display:flex; gap:10px;">' +
                    '<button type="button" class="pol-kind-btn" onclick="PG.polNewKind(\'개정\')"><b>개정</b><span>v' + POL.nextVer('개정') + ' · +0.1</span><small>소폭 보완·갱신</small></button>' +
                    '<button type="button" class="pol-kind-btn" onclick="PG.polNewKind(\'제정\')"><b>제정</b><span>v' + POL.nextVer('제정') + ' · +1.0</span><small>전면 재수립</small></button>' +
                    '</div>',
                    '<button class="btn btn-secondary" onclick="PG._stackClose()">취소</button>');
            };
            PG.polNewKind = type => {
                if (polGate('경영방침 ' + type)) return;
                const dr = draftOf();
                if (dr) { PG._stackClose(); V.toast('작성중인 판(v' + dr.ver + ')이 있습니다 — 그 판을 고치거나 상신하세요.'); return; }
                S.editVer = null; S.draftType = type; S.draftVer = POL.nextVer(type); PG._stackClose(); PG.go('policy', 'form');
            };
            /* [수정] — 작성중(미상신·반려)인 판만 고친다. 상신한 판은 잠긴다(반려 회신을 받으면 다시 열린다). */
            PG.polEdit = ver => {
                if (polGate('경영방침 수정')) return;
                const v = S.VERSIONS.find(x => x.ver === ver); if (!v) return;
                if (!canEditVer(v)) { V.toast(v.appr === '결재중' ? '상신한 방침은 고칠 수 없습니다 — 반려 회신을 받으면 다시 고칠 수 있습니다.' : '작성중인 방침만 고칠 수 있습니다.'); return; }
                S.editVer = v.ver; S.draftType = v.type; S.draftVer = v.ver; PG.go('policy', 'form');
            };
            const goalEditRow = val => '<div class="goal-row"><input type="text" value="' + V.esc(val) + '" placeholder="세부 방침을 입력하세요"><button type="button" class="goal-del" onclick="this.closest(\'.goal-row\').remove()" aria-label="삭제">×</button></div>';
            PG.polGoalAdd = () => { const l = document.getElementById('pol-form-goals'); if (!l) return; l.insertAdjacentHTML('beforeend', goalEditRow('')); const ii = l.querySelectorAll('input'); if (ii.length) ii[ii.length - 1].focus(); };
            PG.polPickInspector = () => E.openOrgTree('pol-form-inspector');
            PG.polSave = () => {
                if (polGate('경영방침 저장')) return;
                const goal = ((document.getElementById('pol-form-goal') || {}).value || '').trim();
                if (!goal) { V.toast('목표를 입력하세요'); return; }
                const details = Array.from(document.querySelectorAll('#pol-form-goals input')).map(i => i.value.trim()).filter(Boolean);
                if (!details.length) { V.toast('세부 방침을 하나 이상 입력하세요'); return; }
                const effDate = ((document.getElementById('pol-form-eff') || {}).value || '').trim();
                if (!effDate) { V.toast('시행일을 입력하세요'); return; }
                const inspector = (document.getElementById('pol-form-inspector') || {}).value || '';
                if (S.editVer) {
                    const v = S.VERSIONS.find(x => x.ver === S.editVer);
                    if (!v || !canEditVer(v)) { V.toast('작성중인 방침만 고칠 수 있습니다.'); return; }
                    Object.assign(v, { goal, details, inspector, effDate });
                    S.editVer = null; S.draftType = null; S.draftVer = null;
                    PG.go('policy', 'detail', v.ver);
                    V.toast('경영방침 v' + v.ver + '을(를) 고쳤습니다');
                    return;
                }
                const v = { ver: S.draftVer, type: S.draftType, title: '담양군 안전·보건 경영방침', goal, details, inspector,
                    effDate, appr: '미상신', inspections: [], postings: [], evidence: [], postedDate: '',
                    pdf: { docNo: '(상신 전)', issued: '-', signer: '담양군수' } };
                S.VERSIONS.unshift(v); S.draftType = null; S.draftVer = null;
                PG.go('policy', 'detail', v.ver);
                V.toast('경영방침 v' + v.ver + ' (' + v.type + ') 등록 완료 — 작성중입니다. 상신해 결재를 받으면 현행본이 됩니다');
            };
            PG.polRevise = () => PG.polNewKind('개정');
            PG.polEnact = () => PG.polNewKind('제정');

            /* 온나라 결재 — 상태를 임의로 바꾸던 전역 `polApprSet` 은 제거했다(2026-08-28).
               검증 없이 결재 상태를 세팅할 수 있어 결재선·회신 규칙을 통째로 우회했다.
               상태는 상신(polOnnara)과 회신 등록(polRecv) 두 경로로만 바뀐다. */
            /* 결재 결과 회신 등록 — 단계·처리자는 결재선에서 파생한다(recvBox·applyRecv 주석). */
            PG.polRecv = (ver, kind) => {
                if (polGate('결재 결과 회신 등록')) return;
                const v = S.VERSIONS.find(x => x.ver === ver); if (!v) return;
                if (kind === 'reject' || kind === 'approve') { rejectInline('PG.polRecv', ver, kind); return; }
                if (kind === 'cancel') { const b = document.getElementById('sbm-reject-form'); if (b) { b.style.display = 'none'; b.innerHTML = ''; } return; }
                const fv = id => ((document.getElementById(id) || {}).value || '').trim();
                let reason = '', extra = {};
                if (kind === 'doReject') { reason = fv('sbm-reject-reason'); extra = { date: fv('sbm-recv-date') }; kind = 'reject'; }
                else if (kind === 'doApprove') { extra = { no: fv('sbm-recv-no'), date: fv('sbm-recv-date') }; kind = 'approve'; }
                const r = applyRecv(kind, v.appr, v.approval, v.recvDone || 0, reason, extra);
                if (!r.ok) { V.toast(r.msg); return; }
                v.appr = r.appr;
                v.recvDone = r.done;
                if (r.reason) { v.rejectReason = r.reason; v.rejectDate = r.date; }
                if (r.appr === '승인완료') {
                    /* 생산등록번호·결재일은 결재로 생긴 값이다 — 지면의 문서번호·시행 표기가 이 값을 쓴다. */
                    v.prodNo = r.no; v.apprDate = r.date; v.docNo = r.no;
                    v.pdf = Object.assign({}, v.pdf, { docNo: r.no, issued: r.date });
                }
                V.toast(r.msg);
                if (r.appr === '결재중') { PG.polApprHistory(ver); }   /* 중간 승인 — 모달 유지 */
                else { V.closeModal(); }
                render();
            };
            /* 상신 전에 **결재선을 지정한다** — 종전에는 누르는 즉시 결재중이 됐다.
               결재선은 그 방침 버전에 저장하고 이력·팝업이 같은 값 하나를 읽는다. */
            PG.polOnnara = ver => {
                if (polGate('경영방침 결재 상신')) return;
                const v = S.VERSIONS.find(x => x.ver === ver); if (!v) return;
                if (!canEditVer(v)) { V.toast(v.appr === '결재중' ? '이미 상신한 방침입니다.' : '작성중인 방침만 상신합니다.'); return; }
                apprSubmit('경영방침 v' + ver, snap => {
                    v.appr = '결재중';
                    v.apprAt = V.today() + ' 09:00';
                    v.approval = snap;
                    v.recvDone = 0;          /* 재상신이면 회신 진행도 초기화 */
                    v.rejectReason = '';
                    v.docNo = E.onnaraPopup('경영방침 v' + ver, '', snap);
                    render();
                });
            };
            PG.polApprHistory = ver => {
                const v = ver ? S.VERSIONS.find(x => x.ver === ver) : POL.active();
                const rows = v ? apprRows(v.appr, v.approval, v.apprAt || V.today(), v.recvDone || 0) : [];
                V.openModal('온나라 결재 ' + (v && v.appr === '결재중' ? '상태 — 회신 등록' : '이력') + (v ? ' — v' + v.ver + (v.docNo ? ' · ' + v.docNo : '') : ''),
                    (rows.length
                        ? '<div style="overflow-x:auto;"><table class="table-figma"><thead><tr><th>일시</th><th>처리</th><th>처리자</th><th>비고</th></tr></thead><tbody>' +
                          rows.map(r => '<tr><td>' + esc(r[0]) + '</td><td>' + esc(r[1]) + '</td><td>' + esc(r[2]) + '</td><td>' + esc(r[3]) + '</td></tr>').join('') +
                          '</tbody></table></div>' +
                          ((v && v.approval && v.approval.sample) ? '<p style="margin-top:8px;">' + V.sampleChip('지난 버전의 결재선은 예시 값입니다') + '</p>' : '') +
                          '<p class="file-hint" style="margin-top:10px;">결재 완료·반려는 <b>온나라에서</b> 판단합니다 — 진행 상황은 온나라에서 확인하세요.</p>' +
                          ((v && v.appr === '승인완료' && v.prodNo) ? '<p class="file-hint">생산등록번호 <b>' + esc(v.prodNo) + '</b> · 결재일 ' + esc(v.apprDate || '-') + '</p>' : '') +
                          ((v && v.appr === '반려' && v.rejectReason) ? '<p class="file-hint">반려 ' + esc(v.rejectDate || '') + ' — ' + esc(v.rejectReason) + '</p>' : '') +
                          (v ? recvBox('PG.polRecv', v.ver, v.appr, v.approval, v.recvDone || 0) : '')
                        : '<div class="v2-empty">결재 이력이 없습니다 — 상신하면 이력이 기록됩니다.</div>'),
                    '<button class="btn btn-primary" onclick="DYV2.closeModal()">확인</button>');
            };

            /* PDF 미리보기 */
            const pdfPaper = v => '<div class="pdf-paper">' +
                '<div class="pdf-head"><span>' + (v.pdf.signer || '담양군') + '</span><span>문서번호 ' + (v.pdf.docNo || '-') + '</span></div>' +
                '<div class="pdf-title">' + V.esc(v.title) + ' <span class="pdf-ver">v' + v.ver + '</span></div>' +
                '<div class="pdf-slogan">' + V.esc(v.goal) + '</div>' +
                '<div class="pdf-sec">세부 방침</div><ol class="pdf-list">' + (v.details || []).map(d => '<li>' + V.esc(d) + '</li>').join('') + '</ol>' +
                '<div class="pdf-sign">시행일 ' + (v.effDate || '-') + '<br><br><b>' + (v.pdf.signer || '담양군수') + '</b> (직인)</div>' +
                '</div>';
            PG.polPdfDownload = () => V.notReady('PDF 내려받기', '문서 출력 연계');
            PG.polPdfClose = () => V.closeModal();
            /* 문서 미리보기 — 공용 모달 'wide' 변형(자작 오버레이 폐지, 단일 모달 규칙 §1). */
            PG.polPdfFull = ver => {
                const v = S.VERSIONS.find(x => x.ver === ver) || POL.cur(); if (!v) return;
                V.openModal('경영방침 v' + v.ver + ' 문서 미리보기', pdfPaper(v), '', {
                    variant: 'wide',
                    headHtml: '<button class="btn btn-sm btn-outline" onclick="PG.polPdfDownload()">PDF 다운로드</button>',
                });
            };

            /* 게시(상세) — 좌측 사진(세로형) + 우측 정보(제목·게시일·내용), 사진 클릭 시 전체화면 */
            const baCard = (ver, p, editable) => {
                const thumb = p.photoSrc
                    ? '<button type="button" class="post-thumb" onclick="PG.boardPhotoView(\'' + ver + '\',\'' + p.id + '\')" aria-label="사진 확대 보기"><img src="' + p.photoSrc + '" alt="게시 사진"><span class="post-thumb-zoom">확대</span></button>'
                    : '<div class="post-thumb empty"><span class="pt-tx">' + V.esc(p.photo || '게시 사진') + '</span></div>';
                return '<div class="ba-card"><div class="post-row">' + thumb +
                    '<div class="post-info">' +
                    '<div class="post-info-head"><span class="post-title">' + V.esc(p.loc) + '</span>' +
                    '<span style="display:flex; gap:6px; align-items:center;"><span class="chip-status ' + (p.status === '게시완료' ? 'success' : 'neutral') + '">' + p.status + '</span>' +
                    (editable ? '<button type="button" class="ba-del" onclick="PG.boardLocDel(\'' + ver + '\',\'' + p.id + '\')" aria-label="삭제">×</button>' : '') + '</span></div>' +
                    '<div class="post-meta"><span class="post-meta-k">게시일</span>' + (p.date || '-') + '</div>' +
                    '<div class="post-meta post-meta-note"><span class="post-meta-k">내용</span>' + (p.note ? V.esc(p.note) : '<span class="post-empty">-</span>') + '</div>' +
                    '</div></div></div>';
            };
            /* 게시 사진 전체화면 보기 (라이트박스) */
            PG.boardPhotoClose = () => V.closeModal();
            /* 사진 확대 — 공용 모달 'lightbox' 변형(자작 오버레이 폐지). */
            PG.boardPhotoView = (ver, id) => {
                const v = S.VERSIONS.find(x => x.ver === ver); const p = v && (v.postings || []).find(x => x.id === id);
                if (!p || !p.photoSrc) return;
                V.openModal(V.esc(p.loc) + ' — 게시 사진',
                    '<img src="' + p.photoSrc + '" alt="게시 사진 — ' + V.esc(p.loc) + '">',
                    V.esc(p.loc) + ' · 게시일 ' + (p.date || '-'),
                    { variant: 'lightbox' });
            };

            /* 사진 업로드 영역 — 빈 상태 / 미리보기 상태 */
            const boardPhotoEmpty = () =>
                '<div class="board-up-title">게시된 경영방침 사진을 첨부하세요</div>' +
                '<div class="board-up-sub">이곳을 <b>클릭</b>하거나 파일을 <b>끌어다 놓으세요</b> · JPG · PNG</div>' +
                '<button type="button" class="btn btn-primary board-up-btn" onclick="event.stopPropagation(); PG.boardPhotoPick()">사진 파일 첨부</button>';
            const boardPhotoPreview = p =>
                '<div class="board-up-preview"><img src="' + p.src + '" alt="게시 사진 미리보기"></div>' +
                '<div class="board-up-fname">' + V.esc(p.name) + '</div>' +
                '<div class="board-up-actions"><button type="button" class="btn btn-sm btn-outline" onclick="event.stopPropagation(); PG.boardPhotoPick()">다시 선택</button>' +
                '<button type="button" class="btn btn-sm btn-outline" onclick="event.stopPropagation(); PG.boardPhotoClear()">제거</button></div>';
            PG._boardPhoto = null;
            PG.boardPhotoPick = () => { const i = document.getElementById('board-photo-input'); if (i) i.click(); };
            PG.boardPhotoFile = file => {
                if (!file) return;
                /* 이미지 칸 프로필(jpg·jpeg·png·gif · 10MB — `_규칙` §5)을 따른다. 종전 «image/*» 는
                   webp 등 규칙 밖 형식까지 받았다(기획확인 4차 · 확장자 확정, 2026-10-06). */
                const IP = (V.FILE_PROFILES && V.FILE_PROFILES.image) || { extensions: ['jpg', 'jpeg', 'png', 'gif'], maxMB: 10 };
                const ext = (String(file.name || '').split('.').pop() || '').toLowerCase();
                if (IP.extensions.indexOf(ext) === -1) { V.toast('이미지는 JPG·PNG·GIF만 올릴 수 있습니다'); return; }
                if (file.size > IP.maxMB * 1024 * 1024) { V.toast('이미지는 파일당 ' + IP.maxMB + 'MB까지 올릴 수 있습니다'); return; }
                const reader = new FileReader();
                reader.onload = e => {
                    PG._boardPhoto = { name: file.name, src: e.target.result };
                    const z = document.getElementById('board-photo-zone');
                    if (z) { z.classList.add('has-photo'); z.innerHTML = boardPhotoPreview(PG._boardPhoto); }
                };
                reader.readAsDataURL(file);
            };
            PG.boardPhotoChange = inp => PG.boardPhotoFile(inp.files && inp.files[0]);
            PG.boardPhotoDrop = ev => { ev.preventDefault(); const z = document.getElementById('board-photo-zone'); if (z) z.classList.remove('drag'); PG.boardPhotoFile(ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0]); };
            PG.boardPhotoClear = () => { PG._boardPhoto = null; const z = document.getElementById('board-photo-zone'); if (z) { z.classList.remove('has-photo'); z.innerHTML = boardPhotoEmpty(); } };
            PG.boardLocAdd = ver => { PG._boardPhoto = null; PG._stackOpen('게시 등록',
                '<div class="board-up">' +
                '<input type="file" id="board-photo-input" accept=".jpg,.jpeg,.png,.gif" style="display:none" onchange="PG.boardPhotoChange(this)">' +
                '<div id="board-photo-zone" class="board-up-zone" onclick="PG.boardPhotoPick()" ondragover="event.preventDefault(); this.classList.add(\'drag\')" ondragleave="this.classList.remove(\'drag\')" ondrop="PG.boardPhotoDrop(event)">' + boardPhotoEmpty() + '</div>' +
                '</div>' +
                '<div class="preset-form-grid" style="margin-top:16px;">' +
                '<span class="k">게시 위치 <span class="req">필수</span></span><input id="board-add-loc" type="text" placeholder="예: 군청 본관 1층 게시판">' +
                '<span class="k">게시일 <span class="req">필수</span></span><input id="board-add-date" type="date">' +
                '<span class="k">게시 내용 <span class="opt">선택</span></span><textarea id="board-add-note" rows="2" style="width:100%; resize:vertical;" placeholder="게시 관련 메모 (선택)"></textarea>' +
                '</div>',
                '<button class="btn btn-secondary" onclick="PG._stackClose()">취소</button>' +
                '<button class="btn btn-primary" onclick="PG.boardLocSave(\'' + ver + '\')">등록</button>'); };
            PG.boardLocSave = ver => {
                const v = S.VERSIONS.find(x => x.ver === ver); if (!v) return;
                const locEl = document.getElementById('board-add-loc');
                const dateEl = document.getElementById('board-add-date');
                [locEl, dateEl].forEach(el => el && el.classList.remove('field-invalid'));
                const loc = ((locEl || {}).value || '').trim();
                const date = (dateEl || {}).value || '';
                if (!loc) { V.toast('게시 위치를 입력하세요'); if (locEl) { locEl.classList.add('field-invalid'); locEl.focus(); } return; }
                if (!date) { V.toast('게시일을 선택하세요'); if (dateEl) { dateEl.classList.add('field-invalid'); dateEl.focus(); } return; }
                const note = ((document.getElementById('board-add-note') || {}).value || '').trim();
                const ph = PG._boardPhoto;
                v.postings = v.postings || [];
                v.postings.push({ id: 'L' + (v.postings.length + 1) + '-' + v.postings.length, loc, photo: ph ? ph.name : '게시 사진', photoSrc: ph ? ph.src : '', note, date, status: '게시완료' });
                v.postedDate = date; PG._boardPhoto = null;
                PG._stackClose(); render(); V.toast('게시 항목이 등록되었습니다');
            };
            PG.boardLocDel = (ver, id) => { const v = S.VERSIONS.find(x => x.ver === ver); if (v) v.postings = (v.postings || []).filter(p => p.id !== id); render(); V.toast('게시 항목이 삭제되었습니다'); };
            PG.evidenceAdd = ver => polGate('증빙 추가') ? null : PG._stackOpen('증빙 추가',
                '<div class="preset-form-grid">' +
                '<span class="k">구분</span><select id="evi-add-kind"><option>본문</option><option>의견수렴</option><option>기타</option></select>' +
                '<span class="k">파일</span>' + DYV2.uploadDrop('증빙 파일 첨부', null, { style: 'padding:14px;' }) +
                '<span class="k">파일명</span><input id="evi-add-name" type="text" placeholder="예: 의견수렴결과.xlsx"></div>',
                '<button class="btn btn-secondary" onclick="PG._stackClose()">취소</button>' +
                '<button class="btn btn-primary" onclick="PG.evidenceSave(\'' + ver + '\')">등록</button>');
            PG.evidenceSave = ver => {
                if (polGate('증빙 추가')) return;
                const v = S.VERSIONS.find(x => x.ver === ver); if (!v) return;
                const kind = (document.getElementById('evi-add-kind') || {}).value || '기타';
                const name = ((document.getElementById('evi-add-name') || {}).value || '').trim() || '증빙_' + ((v.evidence || []).length + 1);
                v.evidence = v.evidence || [];
                v.evidence.push({ id: 'E' + (v.evidence.length + 1) + '-' + v.evidence.length, name, kind });
                PG._stackClose(); render(); V.toast('증빙이 추가되었습니다');
            };
            PG.evidenceDel = (ver, id) => { if (polGate('증빙 삭제')) return; const v = S.VERSIONS.find(x => x.ver === ver); if (v) v.evidence = (v.evidence || []).filter(e => e.id !== id); render(); V.toast('증빙이 삭제되었습니다'); };

            /* 이행점검 (F5) */
            PG.polCheckWrite = ver => {
                if (polGate('경영방침 이행 점검 작성')) return;
                const v = S.VERSIONS.find(x => x.ver === ver) || POL.active(); if (!v) return;
                if (!POL.isActive(v)) { V.toast('현행(결재 승인완료) 방침만 이행 점검을 작성할 수 있습니다'); return; }
                E.openForm({ id: 'EDOC-경영방침점검-' + v.ver, title: '경영방침 수립·이행 점검표 (v' + v.ver + ')', form: 'F5',
                    ctx: { menuLabel: '경영방침 · 반기', checklist: T.CHECKLIST_PRESETS.policy, attachList: [{ name: '반기점검_현장사진.jpg', desc: '점검 현장 사진', date: '2026-06-22' }] },
                    fields: { owner: v.inspector || '' }, onChange: render });
            };
            /* 완료된 이행 점검표 읽기 뷰어 (안전나우 패턴: 영역별 섹션 + 적합/부적합 요약 + 인쇄/PDF) */
            PG.checkSheet = (ver, idx) => {
                const v = S.VERSIONS.find(x => x.ver === ver); const ins = v && v.inspections && v.inspections[idx]; if (!ins) return;
                const items = (T.CHECKLIST_PRESETS && T.CHECKLIST_PRESETS.policy) || [];
                const xWant = ins.result === '부적합' ? 2 : ins.result === '보완 필요' ? 1 : 0;
                let xUsed = 0;
                const rows = items.map((it, i) => {
                    if (it.type === '텍스트') return { area: it.area, item: it.item, basis: it.basis, kind: 'text', text: (i % 2 ? '법령 개정사항을 방침에 반영 완료 — 추가 조치 없음.' : '안전점검 실시율 87%(목표 100%) 미달 — 미시행 부서 독려 필요.') };
                    let res = 'O';
                    if (xUsed < xWant) { res = 'X'; xUsed++; }
                    return { area: it.area, item: it.item, basis: it.basis, kind: 'ox', res };
                });
                const fit = rows.filter(r => r.kind === 'ox' && r.res === 'O').length;
                const unfit = rows.filter(r => r.kind === 'ox' && r.res === 'X').length;
                const txt = rows.filter(r => r.kind === 'text').length;
                const areas = [];
                rows.forEach(r => { let g = areas.find(a => a.area === r.area); if (!g) { g = { area: r.area, items: [] }; areas.push(g); } g.items.push(r); });
                const body =
                    '<div class="sheet-meta"><span>점검일 <b>' + ins.date + '</b></span><span>점검자 <b>' + (ins.inspector || '-') + '</b></span><span>종합 결과 ' + resultChip(ins.result) + '</span></div>' +
                    '<div class="sheet-summary"><span class="sheet-sum ok"><b>' + fit + '</b> 적합</span><span class="sheet-sum bad"><b>' + unfit + '</b> 부적합</span><span class="sheet-sum txt"><b>' + txt + '</b> 텍스트</span></div>' +
                    areas.map(g => '<div class="sheet-area"><div class="sheet-area-head">' + g.area + '</div>' +
                        g.items.map(r => '<div class="sheet-item">' +
                            '<div class="sheet-item-q"><span class="sheet-q-text">' + V.esc(r.item) + '</span>' +
                            EDOC.lawTag(r.basis) + '</div>' +
                            (r.kind === 'ox'
                                ? '<div class="sheet-item-r">' + (r.res === 'O' ? '<span class="chip-status success">O · 적합</span>' : '<span class="chip-status danger">X · 부적합</span>') + '</div>'
                                : '<div class="sheet-item-r"><span class="chip-mini wt-elec">텍스트</span><div class="sheet-text">' + V.esc(r.text) + '</div></div>') +
                            '</div>').join('') + '</div>').join('') +
                    (unfit ? '<p style="font-size:12px; color:var(--status-danger-fg); margin-top:12px;">부적합 ' + unfit + '건은 개선조치(IMP)로 자동 등록되었습니다.</p>' : '');
                V.openModal('이행 점검표 — v' + ver + ' · ' + ins.half, body,
                    '<button class="btn btn-secondary" onclick="DYV2.closeModal()">닫기</button>' +
                    '<button class="btn btn-outline" onclick="window.print()">인쇄</button>' +
                    '<button class="btn btn-primary" onclick="DYV2.notReady(\'PDF 내려받기\', \'문서 출력 연계\')">PDF 다운로드</button>');
            };

            /* ===== 서브탭 바 ===== */
            const subtabs = '<div class="psub-tabs">' +
                [['policy', '경영방침'], ['check', '이행 점검'], ['board', '게시 현황']].map(t => '<button type="button" class="psub-tab' + (S.tab === t[0] ? ' is-active' : '') + '" onclick="PG.polTab(\'' + t[0] + '\')">' + t[1] + '</button>').join('') +
                '</div>';

            /* ===== 뷰 빌더 ===== */
            function renderListPolicy() {
                if (!S.VERSIONS.length) return subtabs + sectionCard('경영방침', '<div style="text-align:center; padding:44px 20px; color:var(--text-gray);">등록된 경영방침이 없습니다.' + (polCan() ? '<br><br><button class="btn btn-primary" onclick="PG.polNew()">최초 등록</button>' : '') + '</div>', '');
                const body = '<div style="overflow-x:auto;"><table class="table-figma"><thead><tr><th>버전</th><th>상태</th><th>방침명</th><th>반기 점검</th><th>온나라 결재 상태</th></tr></thead><tbody>' +
                    S.VERSIONS.map(v => '<tr style="cursor:pointer;" onclick="PG.polOpen(\'' + v.ver + '\')"><td><b>v' + v.ver + '</b> ' + typeChip(v.type) + '</td><td>' + stateChip(v) + '</td><td>' + V.esc(v.title) + '</td><td>' + checkChip(v) + '</td><td>' + apprChip(v.appr) + '</td></tr>').join('') +
                    '</tbody></table></div>';
                return subtabs + sectionCard('경영방침 (' + S.VERSIONS.length + '건)', body, polCan() ? '<button class="btn btn-sm btn-primary" onclick="PG.polNew()">+ 등록</button>' : '');
            }
            function renderListCheck() {
                const act = POL.active();
                const notice = '<div class="check-notice">이행 점검은 <b>현행본</b>(결재완료)에서 작성합니다.' +
                    (act ? ' 현행본: <b>v' + act.ver + '</b>' : ' 현행본이 없습니다 — 작성중인 방침을 상신해 결재를 받으면 점검할 수 있습니다.') + '</div>';
                const body = notice + '<div style="overflow-x:auto;"><table class="table-figma"><thead><tr><th>버전</th><th>상태</th><th>방침명</th><th>점검 여부</th><th>점검일</th><th>점검 결과</th><th>점검표</th></tr></thead><tbody>' +
                    S.VERSIONS.map(v => {
                        const i = POL.lastInspection(v); const idx = i ? v.inspections.length - 1 : -1;
                        const isAct = POL.isActive(v);
                        const action = i
                            ? '<button class="btn btn-sm btn-outline" onclick="event.stopPropagation(); PG.checkSheet(\'' + v.ver + '\',' + idx + ')">점검표 보기</button>'
                            : ((isAct && polCan())
                                ? '<button class="btn btn-sm btn-primary" onclick="event.stopPropagation(); PG.polCheckWrite(\'' + v.ver + '\')">점검 작성</button>'
                                : '<span style="font-size:12px; color:var(--text-gray);">' + (isAct ? '미점검' : '이력 없음') + '</span>');
                        return '<tr style="cursor:pointer;" onclick="PG.polOpen(\'' + v.ver + '\')"><td><b>v' + v.ver + '</b></td><td>' + stateChip(v) + '</td><td>' + V.esc(v.title) + '</td><td>' + checkChip(v) + '</td><td>' + (i ? i.date : '-') + '</td><td>' + (i ? resultChip(i.result) : '-') + '</td><td>' + action + '</td></tr>';
                    }).join('') +
                    '</tbody></table></div>';
                const foot = (act && polCan()) ? '<button class="btn btn-sm btn-outline" onclick="PG.polChkBasis(\'' + act.ver + '\')">점검표 근거 설정</button><button class="btn btn-sm btn-primary" onclick="PG.polCheckWrite(\'' + act.ver + '\')">현행본 이행점검 작성</button>' : '';
                return subtabs + sectionCard('이행 점검 (반기)', body, foot);
            }
            /* 게시 현황 — 2026-07-30 회의로 **기준 단위를 버전에서 부서로** 바꿨다.
             * 종전에는 버전별 게시 건수(1~2건)만 셌는데, 실제 의무는 전 부서·사업장이
             * 각자 게시하는 것이라 그 수를 세는 건 의미가 없었다.
             *   참석자1 "모든 부서를 다 적으셔야 돼요 … 그 부서에 사업장이 있어요.
             *            그 사업장마다 다 붙여야 돼요."
             *   참석자4 "과 쭈르륵 사업소 쭈르륵 해가지고 돼 있는지 안 돼 있는지 체크리스트"
             * 부서 축 표는 의무 이행점검과 같은 엔진(DEPTCHK)을 쓴다 — 회의 결론이
             * "경영방침 원본은 계획에서, 게시 여부는 이행점검에서 확인"이라 축이 같기 때문이다. */
            /* 회차 축 — 게시 확인은 연 단위다(dept-check.js v3 주석 참고) */
            /* 게시 확인의 **회차 축은 방침 버전**이다 (dept-check.js v3 주석과 같은 근거).
             * 연도만 넣으면 방침을 개정해도 옛 방침 게시 기록이 그대로 '게시함'으로 남아,
             * 새 방침을 아직 안 붙인 부서가 완료로 보인다. 방침이 바뀌면 다시 붙여야 하므로
             * 현행본 버전이 바뀌는 순간 게시 현황도 처음부터 다시 받는 것이 맞다.
             * 현행본이 없으면(승인 0건) 게시를 물을 대상 자체가 없다. */
            const BOARD_KEY = (function () {
                const a = POL.active && POL.active();
                return 'policy-post|v' + (a ? a.ver : '-');
            })();
            const boardOpts = () => ({
                ns: 'PG.POLCHK', title: '경영방침 게시 확인',
                labels: { DONE: '게시', TODO: '미게시', NA: '해당없음' }, statusLabel: '게시 여부', rateLabel: '게시율',
                placeLabel: '게시 위치', placePlaceholder: '예: 군청 본관 1층 게시판 / 내부망 전자게시',
                evidenceLabel: '게시 사진', uploadProfile: 'image', onChange: render,
            });
            PG.POLCHK = {
                open: (id) => DEPTCHK.open(BOARD_KEY, id, boardOpts()),
                setStatus: (v) => DEPTCHK.setStatus(v),
                addPhoto: (files) => DEPTCHK.addPhoto(files),
                mDelPhoto: (i) => DEPTCHK.mDelPhoto(i),
                save: () => DEPTCHK.save(),
                delPhoto: (id, i) => { DEPTCHK.delPhoto(BOARD_KEY, id, i); render(); },
                remind: (id) => DEPTCHK.remind(BOARD_KEY, id),
            };
            function renderListBoard() {
                const act = POL.active();
                const body =
                    '<p style="font-size:var(--fs-12); color:var(--text-gray); margin-bottom:10px;">' +
                        '현행 경영방침 <b>v' + (act ? act.ver : '-') + '</b>' + (act ? ' · ' + V.esc(act.title) : '') +
                        ' 을 <b>전 부서·사업장이 게시</b>했는지 확인합니다. ' +
                        '게시로 등록하려면 <b>게시 위치와 게시 사진</b>이 있어야 합니다.</p>' +
                    DEPTCHK.render(Object.assign({ key: BOARD_KEY }, boardOpts()));
                return subtabs + sectionCard('부서별 게시 현황', body, '');
            }
            function renderDetail(v) {
                if (!v) return renderListPolicy();
                const editable = POL.isActive(v) && polCan();
                const draft = isDraft(v);
                const infoGrid = '<div class="preset-form-grid">' +
                    '<span class="k">버전</span><div><b>v' + v.ver + '</b> ' + typeChip(v.type) + ' ' + stateChip(v) + '</div>' +
                    '<span class="k">방침 제호</span><div>' + V.esc(v.title) + '</div>' +
                    '<span class="k">시행일</span><div>' + (v.effDate || '-') + '</div>' +
                    '<span class="k">목표</span><div style="font-weight:700; color:var(--main-dark2);">' + V.esc(v.goal) + '</div>' +
                    '<span class="k">세부 방침</span><ol style="margin:0; padding-left:18px;">' + (v.details || []).map(d => '<li>' + V.esc(d) + '</li>').join('') + '</ol>' +
                    '<span class="k">점검자</span><div>' + V.esc(v.inspector || '-') + '</div>' +
                    '<span class="k">반기 점검</span><div>' + checkChip(v) + '</div>' +
                    '<span class="k">온나라 결재</span><div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">' + apprChip(v.appr) + '<button class="btn btn-sm btn-outline" onclick="PG.polApprHistory(\'' + v.ver + '\')">이력</button>' +
                        (v.prodNo ? '<span class="file-hint">생산등록번호 ' + esc(v.prodNo) + ' · 결재일 ' + esc(v.apprDate || '-') + '</span>' : '') + '</div>' +
                    '</div>' +
                    '<div class="pol-badges" style="margin-top:14px;">' +
                    '<button type="button" class="pol-badge" onclick="PG.policyGuide()">ⓘ 작성 가이드</button>' +
                    '</div>';
                const pdfPanel = '<div class="pol-pdf-wrap"><div class="pol-pdf-tools"><span style="font-size:12px; font-weight:700; color:var(--text-gray);">PDF 미리보기</span><span style="display:flex; gap:6px;"><button class="btn btn-sm btn-outline" onclick="PG.polPdfFull(\'' + v.ver + '\')">전체화면</button><button class="btn btn-sm btn-primary" onclick="PG.polPdfDownload()">PDF 다운로드</button></span></div>' + pdfPaper(v) + '</div>';
                const checkSec = sectionCard('반기 이행 점검' + ((POL.isActive(v) || draft) ? '' : ' 이력'),
                    (v.inspections && v.inspections.length ? '<div style="overflow-x:auto;"><table class="table-figma"><thead><tr><th>회차</th><th>점검일</th><th>점검자</th><th>결과</th><th></th></tr></thead><tbody>' + v.inspections.map((i, idx) => '<tr><td>' + i.half + '</td><td>' + i.date + '</td><td>' + (i.inspector || '-') + '</td><td>' + resultChip(i.result) + '</td><td><button class="btn btn-sm btn-outline" onclick="PG.checkSheet(\'' + v.ver + '\',' + idx + ')">점검표 보기</button></td></tr>').join('') + '</tbody></table></div>' : '<p style="color:var(--text-gray); font-size:13px;">점검 이력이 없습니다.</p>') +
                    (POL.isActive(v) ? '' : (draft
                        ? '<p class="lock-note">' + (v.appr === '결재중'
                            ? '결재중인 방침입니다 — 결재가 끝나면 현행본이 되고, 그때부터 점검·게시를 합니다.'
                            : '작성중인 방침입니다 — 상신해 결재를 받으면 현행본이 되고, 그때부터 점검·게시를 합니다.') + '</p>'
                        : '<p class="lock-note">이력 버전입니다 — 점검 이력만 볼 수 있습니다.</p>')),
                    editable ? '<button class="btn btn-sm btn-outline" onclick="PG.polChkBasis(\'' + v.ver + '\')">점검표 근거 설정</button><button class="btn btn-sm btn-primary" onclick="PG.polCheckWrite(\'' + v.ver + '\')">이행점검 작성</button>' : '');
                /* 게시 여부는 **부서 전수 체크리스트([게시 현황] 탭)** 가 단일 출처다(2026-07-30 회의).
                   버전별 게시 카드를 여기 남겨 두면 같은 화면에서 '게시율 0%'와 '게시완료 2건'이
                   동시에 보인다 — 구 카드를 지우고 그 탭으로 보낸다. */
                const boardSec = sectionCard('게시 현황',
                    '<div class="pol-board-moved">게시 여부는 <b>부서별 전수 점검</b>으로 관리합니다 — ' +
                        '상단 <b>[게시 현황]</b> 탭에서 과·사업소별 게시 여부·위치·게시사진을 확인·등록하세요.' +
                        '<button class="btn btn-sm btn-outline" style="margin-left:10px;" onclick="PG.polGoBoard()">게시 현황 탭 열기</button></div>' +
                    '<div class="attach-list" style="margin-top:16px;"><div class="attach-list-head">관련 증빙 (방침 본문·의견수렴 등)</div><div style="overflow-x:auto;"><table class="table-figma"><thead><tr><th>파일명</th><th>구분</th>' + (editable ? '<th></th>' : '') + '</tr></thead><tbody>' + (v.evidence || []).map(e => '<tr><td>' + V.esc(e.name) + '</td><td><span class="chip-mini wt">' + e.kind + '</span></td>' + (editable ? '<td><button class="btn btn-sm btn-outline" onclick="PG.evidenceDel(\'' + v.ver + '\',\'' + e.id + '\')">삭제</button></td>' : '') + '</tr>').join('') + '</tbody></table></div>' + (editable ? '<button class="btn btn-sm btn-outline" style="margin-top:8px;" onclick="PG.evidenceAdd(\'' + v.ver + '\')">+ 증빙 추가</button>' : '') + '</div>',
                    '');
                /* 버튼은 할 수 있는 사람에게만 낸다 — 등록·수정·상신은 재난안전과 담당자(polCan).
                   작성중이면 [수정]·[상신], 작성중이 없으면 [개정]·[제정](새 판을 만든다). */
                const hasDraft = !!draftOf();
                let acts = '';
                if (polCan()) {
                    if (canEditVer(v)) acts += '<button class="btn btn-sm btn-outline" onclick="PG.polEdit(\'' + v.ver + '\')">수정</button>' +
                        '<button class="btn btn-sm btn-primary" onclick="PG.polOnnara(\'' + v.ver + '\')">온나라 결재 상신</button>';
                    else if (!hasDraft) acts += '<button class="btn btn-sm btn-outline" onclick="PG.polRevise()">개정</button><button class="btn btn-sm btn-outline" onclick="PG.polEnact()">제정</button>';
                } else {
                    acts = '<span class="opn-muted" style="font-size:var(--fs-12); align-self:center;">' + polDeny('경영방침 등록·수정·상신') + '</span>';
                }
                const header = '<div class="pol-detail-top"><button class="btn btn-sm btn-outline" onclick="PG.polBack()">‹ 목록</button>' +
                    '<div class="pol-detail-actions">' + acts + '</div></div>';
                const main = sectionCard('경영방침 v' + v.ver + ' 상세', '<div class="pol-detail-grid"><div class="pol-detail-info">' + infoGrid + '</div>' + pdfPanel + '</div>', '');
                return subtabs + header + main + checkSec + boardSec;
            }
            function renderForm() {
                const ed = S.editVer ? S.VERSIONS.find(x => x.ver === S.editVer) : null;
                const goals = ed && ed.details && ed.details.length ? ed.details.map(goalEditRow).join('') : goalEditRow('');
                const body = '<div class="pol-detail-top"><button class="btn btn-sm btn-outline" onclick="PG.polBack()">‹ 취소</button><div style="font-weight:700;">경영방침 ' + (ed ? '수정' : S.draftType + ' 등록') + ' · <span class="chip-mini wt-elec">v' + S.draftVer + '</span></div></div>' +
                    '<div class="preset-form-grid" style="margin-top:8px;">' +
                    '<span class="k">목표 <span class="req">*</span></span><input id="pol-form-goal" type="text" value="' + V.esc(ed ? ed.goal : '') + '" placeholder="경영방침 목표(슬로건)를 입력하세요">' +
                    '<span class="k">세부 방침 <span class="req">*</span></span><div><div id="pol-form-goals" class="goal-list">' + goals + '</div><button type="button" class="btn btn-sm btn-outline" style="margin-top:8px;" onclick="PG.polGoalAdd()">+ 세부 방침 추가</button></div>' +
                    '<span class="k">시행일 <span class="req">*</span></span><input id="pol-form-eff" type="date" value="' + V.esc(ed ? (ed.effDate || '') : V.today()) + '">' +
                    '<span class="k">점검자</span><div class="orgpick-field"><div style="display:flex; gap:8px; align-items:center;"><input id="pol-form-inspector" type="text" value="' + V.esc(ed ? (ed.inspector || '') : '재난안전과 · 재난안전과장 / 홍길동') + '" readonly style="flex:1;"><button type="button" class="btn btn-sm btn-outline" onclick="PG.polPickInspector()">조직도</button></div></div>' +
                    '</div>' +
                    '<div style="display:flex; justify-content:flex-end; gap:8px; margin-top:18px;"><button class="btn btn-outline" onclick="PG.polBack()">취소</button><button class="btn btn-primary" onclick="PG.polSave()">저장</button></div>';
                return subtabs + sectionCard(ed ? '경영방침 수정' : '경영방침 등록', body, '');
            }

            /* ===== 디스패치 ===== */
            const cur = POL.cur();
            if (S.tab === 'policy') return S.view === 'form' ? renderForm() : S.view === 'detail' ? renderDetail(cur) : renderListPolicy();
            if (S.tab === 'check') return S.view === 'detail' ? renderDetail(cur) : renderListCheck();
            return S.view === 'detail' ? renderDetail(cur) : renderListBoard();
        },

        /* ── 조직 [SFR-006·009·010]: 선임 등록 → 수행평가(F6) → 후속조치(F7) ── */
        org() {
            /* 공사 목록은 도급관리와 **같은 원장**(DYCON)에서 온다 — 점검 유형이 «공사»이고 아직 끝나지 않은 계약(2026-10-15).
               종전에는 이 화면이 자기 배열(ORG_CONSTRUCTION_STATE)을 따로 들고 있어 같은 공사의 금액·기간이 두 화면에서
               갈릴 수 있었다(조직 정의서 §6 «연계 범위는 도급관리와 같은 원장을 쓴다»). */
            const C = window.DYCON;
            const OC = PG._orgC || (PG._orgC = { page: 1 });
            const dutyRank = { required: 0, unknown: 1, none: 2 };
            const construction = C.rows()
                .filter(r => r.cat === '공사' && r.cancel !== 'Y' && !C.ended(r))
                .sort((a, b) => (dutyRank[C.mgrDuty(a)] - dutyRank[C.mgrDuty(b)]) || String(C.startOf(a)).localeCompare(String(C.startOf(b))));
            /* 선임 현황도 공사 목록과 같이 상태 배열로 둔다 — 종전에는 표가 하드코딩이라
               [선임 등록]을 눌러 저장해도 표가 그대로였고 «선임 등록 완료» 알림만 떴다.
               선임 공백은 그 자체가 법정 의무 미이행이라, 등록했는데 반영되지 않으면
               담당자는 선임이 끝난 줄 알고 공백을 그대로 둔다. */
            if (!window.ORG_APPOINT_STATE) {
                /* 예시 자료(2026-11-13 기준) — 조직도 실인물. 공공시설사업소 관리감독자는 10-30 인사발령으로 공석이라 미선임 */
                window.ORG_APPOINT_STATE = [
                    { kind: '안전관리자', name: '김안전', date: '2025-03-02', cert: '산업안전기사', paper: true },
                    { kind: '보건관리자', name: '최보건', date: '2025-03-02', cert: '간호사', paper: true },
                    { kind: '안전보건관리책임자', name: '홍길동', date: '2025-01-02', cert: '재난안전과장', paper: true },
                    { kind: '관리감독자 (건설과)', name: '정안전', date: '2026-01-02', cert: '안전관리팀장', paper: true },
                    { kind: '관리감독자 (물순환사업소)', name: '문정수', date: '2026-01-02', cert: '정수팀장', paper: true },
                    { kind: '관리감독자 (환경과)', name: '조환경', date: '2026-07-06', cert: '환경지도팀장', paper: false },
                    { kind: '관리감독자 (공공시설사업소)', name: '', date: '', cert: '', paper: false },
                ];
            }
            const appoint = window.ORG_APPOINT_STATE;
            const staffing = [
                { role: '안전관리자', required: 1, note: '예시 기준값' },
                { role: '보건관리자', required: 1, note: '예시 기준값' },
                { role: '산업보건의', required: null, note: '법령 배치 기준 미등록' },
            ];
            /* 현재 선임 인원은 선임 현황에서 센다 — 상수로 두면 선임을 등록해도 배치 점검이
               움직이지 않아, 같은 화면의 두 표가 서로 다른 현황을 주장한다. 판정(미달·완료)이
               그 수치에 걸려 있으므로 어긋나면 «미달인데 완료»가 생긴다. */
            staffing.forEach(x => {
                x.current = appoint.filter(a => a.name && a.kind.indexOf(x.role) === 0).length;
            });
            const staffShort = staffing.filter(x => x.required != null && x.current < x.required).length;
            const staffPending = staffing.filter(x => x.required == null).length;
            /* 담당자는 이 화면의 명단이 아니라 조직도(DYV2.ORG 단일 출처)에서 고른다 — 직접 입력하면
               같은 사람이 여러 표기로 쌓여 부서별 집계가 어긋난다(조직 화면 정의서 §6). 종전에는
               placeholder 만 「조직도에서 선택」이라 적어 두고 실제로는 자유 입력이라, 없는 동작을
               문구로 약속하고 있었다.
               ※ 트리는 모달 본문 안 인라인 패널(.org-inline)로 펼친다 — 새 모달을 쌓지 않는다.
                 menu.html 은 js/org-pick.js 를 싣지 않아 ORGPICK 전역이 없는 페이지이므로, 같은
                 DYV2.orgFlat() 파생·같은 트리 마크업을 쓰는 EDOC.openOrgTree 로 떨어진다. 없는
                 전역을 부르면 버튼이 조용히 죽어 «조직도에서 선택»이 다시 빈 약속이 된다. */
            PG.orgPickName = () => {
                if (window.ORGPICK) ORGPICK.toggle('org-ap-field', 'member', 'PG.orgAppointPick');
                else E.openOrgTree('org-ap-name');
            };
            /* 프로토타입은 파일 실물을 저장하지 않는다 — 첨부했다는 «사실»만 잡는다.
               DOM 클래스로 판정하면 그 클래스가 실재하는지에 기대게 되고, 없으면 조용히
               항상 미첨부가 된다(CLAUDE.md §7-1 — 없는 클래스는 오류 없이 그냥 넘어간다). */
            PG.orgApPaper = () => {
                PG._apPaper = true;
                const box = document.getElementById('org-ap-paper');
                if (box) box.innerHTML = '<span class="chip-status success chip-sm">선임계 첨부됨</span>' +
                    ' <span class="rl-ro-none">파일 실물은 파일관리 연계 후 보관됩니다</span>';
                V.toast('선임계를 첨부했습니다 — 파일 실물은 연계 후 보관됩니다.');
            };
            PG.orgAppointPick = label => { const el = document.getElementById('org-ap-name'); if (el) el.value = label; };
            /* 안전관리자·보건관리자는 **위탁기관 인원**일 수 있다 (운영 E11, 2026-11-04).
               담양군 안전·보건관리자는 위탁이라(이행 관리 IND-06-01 문서 «… 위탁 용역 계약의뢰») 조직도에 없다.
               조직도에서만 고르게 하면 선임 현황이 영영 «미선임»이고 인력 평가 대상도 0명이 된다.
               위탁이면 성명·위탁기관명·위탁 계약 기간을 받고 선임계 자리에 위탁 계약서를 받는다. */
            const AP_OUTSOURCE = ['안전관리자', '보건관리자'];
            PG.orgApKind = () => {
                const kind = ((document.getElementById('org-ap-kind') || {}).value || '');
                const can = AP_OUTSOURCE.indexOf(kind) >= 0;
                const src = document.getElementById('org-ap-src-row'), srcK = document.getElementById('org-ap-src-row-k');
                if (src) src.style.display = can ? 'flex' : 'none';
                if (srcK) srcK.style.display = can ? '' : 'none';
                if (!can) { const r = document.querySelector('input[name="org-ap-src"][value="org"]'); if (r) r.checked = true; }
                PG.orgApSrc();
            };
            PG.orgApSrc = () => {
                const el = document.querySelector('input[name="org-ap-src"]:checked');
                const out = !!el && el.value === 'out';
                document.querySelectorAll('.org-ap-org').forEach(n => { n.style.display = out ? 'none' : ''; });
                document.querySelectorAll('.org-ap-out').forEach(n => { n.style.display = out ? (n.getAttribute('data-disp') || '') : 'none'; });
                const hint = document.getElementById('org-ap-paper-label');
                if (hint) hint.textContent = out ? '위탁 계약서 (선임계)' : '선임계 첨부';
            };
            /* 버튼만 감추면 전역 호출로 뚫린다 — 저장 경로에도 같은 가드를 둔다(CLAUDE.md §12). */
            PG.orgAppoint = (kind) => {
                if (actGate('선임 등록')) return;
                const today = DYV2.today();
                PG._apKind = kind || '';
                PG._apPaper = false;
                const kinds = ['안전관리자', '보건관리자', '안전보건관리책임자', '관리감독자'];
                const pre = kinds.find(k => String(kind || '').indexOf(k) === 0) || '';
                V.openModal('안전·보건관리자 선임 등록',
                    '<div class="preset-form-grid">' +
                    '<span class="k">구분 <span class="req">*</span></span><select class="form-select" id="org-ap-kind" onchange="PG.orgApKind()"><option value="">선택하세요</option>' +
                        kinds.map(k => '<option' + (k === pre ? ' selected' : '') + '>' + k + '</option>').join('') + '</select>' +
                    '<span class="k" id="org-ap-src-row-k">선임 형태</span>' +
                    '<div id="org-ap-src-row" style="display:flex; gap:14px; flex-wrap:wrap;">' +
                        '<label style="display:inline-flex; gap:6px; align-items:center;"><input type="radio" name="org-ap-src" value="org" checked onchange="PG.orgApSrc()">조직도 인원</label>' +
                        '<label style="display:inline-flex; gap:6px; align-items:center;"><input type="radio" name="org-ap-src" value="out" onchange="PG.orgApSrc()">위탁기관 인원</label>' +
                    '</div>' +
                    '<span class="k org-ap-org">성명 <span class="req">*</span></span>' +
                    '<div class="orgpick-field org-ap-org" id="org-ap-field"><div style="display:flex; gap:8px; align-items:center;">' +
                        '<input type="text" id="org-ap-name" readonly placeholder="[조직도]에서 대상자를 고르세요" style="flex:1; background:var(--surface-alt);">' +
                        '<button type="button" class="btn btn-sm btn-outline" onclick="PG.orgPickName()">조직도</button>' +
                    '</div></div>' +
                    '<span class="k org-ap-out" style="display:none;">성명 <span class="req">*</span></span><input class="org-ap-out" type="text" id="org-ap-out-name" style="display:none;" placeholder="위탁기관에서 선임한 사람">' +
                    '<span class="k org-ap-out" style="display:none;">위탁기관명 <span class="req">*</span></span><input class="org-ap-out" type="text" id="org-ap-agency" style="display:none;" placeholder="위탁 계약 상대 기관">' +
                    '<span class="k org-ap-out" style="display:none;">위탁 계약 기간 <span class="req">*</span></span>' +
                    '<div class="org-ap-out" data-disp="flex" style="display:none; gap:6px;"><input type="date" id="org-ap-cfrom" aria-label="위탁 계약 시작일"><input type="date" id="org-ap-cto" aria-label="위탁 계약 종료일"></div>' +
                    /* 선임일 기본값을 특정 날짜로 박아 두면 기준일이 움직일 때 미래 날짜가 기본이 된다. */
                    '<span class="k">선임일 <span class="req">*</span></span><input type="date" id="org-ap-date" value="' + today + '" max="' + today + '">' +
                    '<span class="k">자격</span><input type="text" id="org-ap-cert" placeholder="예: 산업안전기사">' +
                    '<span class="k" id="org-ap-paper-label">선임계 첨부</span>' +
                    '<div><div id="org-ap-paper">' +
                    DYV2.uploadDrop('선임 신고서·자격증 사본 또는 위탁 계약서 첨부', 'PG.orgApPaper()', { style: 'padding:14px;' }) +
                    '</div></div></div>',
                    '<button class="btn btn-secondary" onclick="DYV2.closeModal()">취소</button>' +
                    '<button class="btn btn-primary" onclick="PG.orgAppointSave()">등록</button>');
                PG.orgApKind();
            };
            /* 필수값 검증 — 종전에는 [등록]이 곧바로 «선임 등록 완료» 알림을 띄워, 아무것도 고르지 않아도
               선임을 마친 것처럼 말했다. 선임 공백은 그 자체가 법정 의무 미이행이라 빈 등록이 그것을 덮는다. */
            PG.orgAppointSave = () => {
                if (actGate('선임 등록')) return;
                const val = k => ((document.getElementById(k) || {}).value || '').trim();
                const kind = val('org-ap-kind'), date = val('org-ap-date');
                const srcEl = document.querySelector('input[name="org-ap-src"]:checked');
                const out = AP_OUTSOURCE.indexOf(kind) >= 0 && !!srcEl && srcEl.value === 'out';
                const name = out ? val('org-ap-out-name') : val('org-ap-name');
                const agency = out ? val('org-ap-agency') : '';
                const cfrom = out ? val('org-ap-cfrom') : '', cto = out ? val('org-ap-cto') : '';
                if (!kind) { V.toast('구분을 고르세요.'); return; }
                if (!name) { V.toast(out ? '위탁기관에서 선임한 사람의 성명을 입력하세요.' : '조직도에서 대상자를 고르세요.'); return; }
                if (out && !agency) { V.toast('위탁기관명을 입력하세요.'); return; }
                if (out && (!cfrom || !cto)) { V.toast('위탁 계약 기간을 입력하세요 — 시작일과 종료일을 모두 넣습니다.'); return; }
                if (out && cfrom > cto) { V.toast('위탁 계약 종료일이 시작일보다 앞섭니다.'); return; }
                if (!date) { V.toast('선임일을 입력하세요.'); return; }
                /* 아직 오지 않은 날로 선임할 수 없다 — 미래 선임을 허용하면 «지금 선임돼 있다»가 거짓이 된다. */
                if (date > DYV2.today()) { V.toast('아직 오지 않은 날로 선임할 수 없습니다.'); return; }
                if (out && cto < DYV2.today()) { V.toast('위탁 계약이 이미 끝났습니다 — 지금 유효한 계약 기간을 넣으세요.'); return; }
                /* 현황에 반영하고 나서 알린다 — 알림만 내고 표가 그대로면 «등록했다»가 거짓이 된다
                   (조직 화면 정의서 §4-2 «현황에 반영하고 신고 안내를 낸다»). */
                const slot = appoint.find(a => a.kind === kind) || appoint.find(a => !a.name && a.kind.indexOf(kind) === 0);
                /* 선임계는 파일 연계 전이라 실물을 보관하지 않는다 — 첨부했다는 사실만 남기고
                   미첨부는 현황에 그대로 드러낸다. 첨부 여부를 안 남기면 «미첨부»가 영원히 미첨부다. */
                const paper = !!PG._apPaper;
                const rec = { name: name, date: date, cert: val('org-ap-cert'), paper: paper,
                    mode: out ? '위탁' : '', agency: agency, contract: out ? (cfrom + ' ~ ' + cto) : '' };
                if (slot) Object.assign(slot, rec);
                else appoint.push(Object.assign({ kind: kind }, rec));
                V.closeModal();
                E.notify('선임 등록 완료 — 고용노동부 선임 신고 안내');
                render();
            };
            /* [수행평가 작성]은 **인력 평가 화면으로 넘어간다** — 평가를 두 화면에서 만들면 같은 사람의
               점수가 둘이 된다(조직 정의서 §6 «실제 평가는 인력 평가 화면이 한다» · 11-05 회신 1-3).
               이 화면에서 다른 메뉴로 넘어가는 것은 이 버튼 하나다. */
            PG.orgEval = () => { if (actGate('수행평가 작성')) return; location.href = 'evl-eval.html'; };
            /* [후속조치 등록] — 같은 화면에서 **F7 조치보고 서식**이 열린다 (11-05 회신 1-1).
               시행령 §4제5호나목의 «평가·관리» 중 «관리»의 증빙이다(포상·인사 반영·지원 보완).
               개선조치로 보내지 않고, 평가 결과로 자동으로 만들지 않는다 — 필요한지는 사람이 판단한다.
               결재는 기안·검토·결재 3단계(F7 서식의 결재선)이고 결재 결과를 옮겨 적는 수단은 두지 않는다.
               회차는 오늘이 속한 반기다 — 시드에 박지 않는다(§11). */
            const halfId = (function () { const t = V.today(); return t.slice(0, 4) + (+t.slice(5, 7) <= 6 ? 'H1' : 'H2'); })();
            const halfLabel = halfId.slice(0, 4) + ' ' + (halfId.slice(4) === 'H1' ? '상반기' : '하반기');
            PG.orgFollow = () => actGate('후속조치 등록') ? null : E.openForm({
                id: 'EDOC-후속조치-' + halfId, title: '수행평가 후속 조치 — 포상·인사 반영 등 (' + halfLabel + ')', form: 'F7',
                ctx: { menuLabel: '조직 · 반기' },
                fields: { source: halfLabel + ' 안전보건관리책임자등 수행평가' }, onChange: render,
            });
            PG.orgStaffComplete = () => {
                if (actGate('선임 현황 점검 완료')) return;
                if (staffShort) { V.toast('법정 배치 기준 미달 ' + staffShort + '건으로 선임 현황 점검을 완료할 수 없습니다.'); return; }
                if (staffPending) { V.toast('배치 기준 미등록 ' + staffPending + '건이 있어 완료 확정할 수 없습니다.'); return; }
                V.toast('선임 현황 점검을 완료했습니다.');
            };
            /* 수정 — e호조·옮겨 적은 계약은 **안전관리자만** 고친다(공사명·기간·금액은 원장 값 — 다음 반입에 덮인다).
               직접 등록한 공사는 전부 고친다. 새 공사는 같은 원장에 직접 등록분으로 들어가 도급관리에도 보인다. */
            PG.orgConstForm = id => {
                if (actGate('공사 등록·수정')) return;
                const row = id ? C.get(id) : null;
                const ro = row && row.src !== 'manual';
                const amt = row && typeof row.amount === 'number' ? String(row.amount) : '';
                V.openModal(row ? '공사별 안전관리자 현황 수정' : '공사 직접 등록',
                    (ro ? '<div class="edoc-linkcard">e호조에서 받은 공사는 <b>안전관리자만</b> 입력합니다. 공사명·기간·금액이 틀렸다면 e호조에서 바로잡은 뒤 계약대장 파일을 다시 올리면 반영됩니다. 착공일은 도급관리에서 넣습니다.</div>'
                        : (row ? '' : '<div class="edoc-linkcard">e호조에 없는 공사를 등록합니다. 등록한 공사는 도급관리 목록에도 나타납니다.</div>')) +
                    '<div class="preset-form-grid">' +
                    '<span class="k">발주처</span>' + (ro ? '<div>' + esc(row.owner) + '</div>' : '<input id="org-c-owner" type="text" value="' + esc(row ? row.owner : '담양군') + '">') +
                    '<span class="k">공사명 <span class="req">*</span></span>' + (ro ? '<div>' + esc(row.name) + '</div>' : '<input id="org-c-name" type="text" value="' + esc(row ? row.name : '') + '">') +
                    '<span class="k">공사기간 <span class="req">*</span></span>' + (ro ? '<div>' + esc(C.startOf(row) + ' ~ ' + (row.end || '?')) + '</div>'
                        : '<div style="display:flex;gap:6px;"><input id="org-c-from" type="date" value="' + esc(row ? row.start : DYV2.today()) + '"><input id="org-c-to" type="date" value="' + esc(row ? row.end : '') + '"></div>') +
                    '<span class="k">공사금액</span>' + (ro ? '<div>' + (amt ? Number(amt).toLocaleString('ko-KR') + '원' : '-') + '</div>'
                        : '<input id="org-c-amount" type="text" inputmode="numeric" value="' + esc(amt) + '" placeholder="예: 520000000 (원 단위 숫자)">') +
                    '<span class="k">안전관리자</span><input id="org-c-manager" type="text" value="' + esc(row ? row.mgr : '') + '" placeholder="시공사가 선임한 안전관리자">' +
                    '</div>' +
                    '<p style="font-size:var(--fs-12); color:var(--text-gray); margin-top:8px;">안전관리자 선임은 <b>공사금액 50억원 이상</b> 공사에서 <b>시공사</b>가 합니다(산업안전보건법 시행령 별표3). 담양군은 선임 여부를 확인합니다.</p>',
                    '<button class="btn btn-secondary" onclick="DYV2.closeModal()">취소</button>' +
                    '<button class="btn btn-primary" onclick="PG.orgConstSave(\'' + (id || '') + '\')">저장</button>');
            };
            PG.orgConstSave = id => {
                if (actGate('공사 등록·수정')) return;
                const val = key => ((document.getElementById(key) || {}).value || '').trim();
                const row = id ? C.get(id) : null;
                if (row && row.src !== 'manual') {
                    C.setMgr(id, val('org-c-manager'));
                    V.closeModal(); V.toast('안전관리자를 저장했습니다.'); render(); return;
                }
                const name = val('org-c-name'), from = val('org-c-from'), to = val('org-c-to'), amt = val('org-c-amount').replace(/,/g, '');
                if (!name) { V.toast('공사명을 입력하세요.'); return; }
                if (!from || !to || from > to) { V.toast('공사기간을 확인하세요.'); return; }
                if (amt && (!/^\d+$/.test(amt) || Number(amt) <= 0)) { V.toast('공사금액을 원 단위 숫자로 입력하세요.'); return; }
                const data = { owner: val('org-c-owner') || '담양군', name: name, signed: from, start: from, end: to, amount: amt ? Number(amt) : '', mgr: val('org-c-manager') };
                if (row) C.updateManual(id, data);
                else C.addManual(Object.assign({ cat: '공사', kind: '공사' }, data));
                V.closeModal(); V.toast(row ? '공사 현황을 수정했습니다.' : '공사를 직접 등록했습니다 — 도급관리 목록에도 함께 나타납니다.'); render();
            };
            /* 완료 차단은 선임 의무가 있는 공사(50억 이상)에서만 — 의무가 없는 공사를 «미선임»으로 막지 않는다(조직 정의서 §4-5). */
            PG.orgConstCheck = id => {
                if (actGate('공사 점검')) return;
                const row = C.get(id); if (!row) return;
                if (row.mgrSt === '미시행') { C.setMgr(id, null, '진행'); V.toast('공사별 선임 점검을 시작했습니다.'); render(); return; }
                if (row.mgrSt === '진행' && C.mgrDuty(row) === 'required' && !row.mgr) { V.toast('안전관리자가 미선임이므로 점검을 완료할 수 없습니다.'); return; }
                if (row.mgrSt === '진행') { C.setMgr(id, null, '완료'); V.toast('공사별 선임 점검을 완료했습니다.'); render(); return; }
                V.toast('이미 완료된 점검입니다.');
            };
            PG.orgConstPage = p => { OC.page = p; render(); };
            const OCP = 15, ocPages = Math.max(1, Math.ceil(construction.length / OCP));
            if (OC.page > ocPages) OC.page = ocPages;
            const ocRows = construction.slice((OC.page - 1) * OCP, OC.page * OCP);
            const mgrCell = x => {
                const d = C.mgrDuty(x);
                if (d === 'required') return x.mgr ? esc(x.mgr) : '<span class="badge-unassigned">미선임</span>';
                if (d === 'unknown') return '<span class="chip-status warning chip-sm">판정 불가 — 금액 확인 필요</span>' + (x.mgr ? '<div>' + esc(x.mgr) + '</div>' : '');
                return (x.mgr ? esc(x.mgr) + ' ' : '') + '<span class="rl-ro-none">선임 의무 없음 (50억 미만)</span>';
            };
            const ocSrc = x => x.src === 'ehojo' ? 'e호조 ' + esc(x.mngNo) : x.src === 'gyeyak' ? '계약정보시스템 ' + esc(x.srcNo) : '직접 등록';
            const ocReq = construction.filter(x => C.mgrDuty(x) === 'required');
            const team = (name, n) => '<div style="border:1px solid var(--card-line); border-radius:var(--radius-md); padding:10px 14px; text-align:center; background:var(--surface);"><div style="font-size:12px; font-weight:700;">' + name + '</div><div style="font-size:12px; color:var(--text-gray);">' + n + '명</div></div>';
            /* 조직도 요약 — 단일 출처(DYV2.ORG) 파생 실인원 · 조회 전용 */
            const jjtN = (V.orgCount ? V.orgCount('jjt', false) : 0);
            const mayorN = (V.orgCount ? V.orgCount('n_mayor', false) : 1);
            const deptCards = (V.orgFlat ? V.orgFlat() : [])
                .map(d => team(d.dept, d.members.length)).join('');
            /* [조직도 동기화] 버튼을 제거했다 — 일어나지 않은 동기화를 알리지 않는다.
               조직도 출처·연계 설명 문단도 지웠다(운영 T01 · 11-05 회신 1-2 «출처 이름을 화면에 쓰지 않는다»).
               사용자가 알 필요가 없는 정보이고, 대체 문구도 두지 않는다. 부서 명단 갭은 이행점검·게시 현황 표가 밝힌다. */
            return sectionCard('조직도 현황',
                '<div style="display:flex; flex-direction:column; align-items:center; gap:10px;">' +
                team('군수 (경영책임자)', mayorN) +
                '<div style="width:1px; height:14px; background:var(--card-line);"></div>' +
                team('재난안전과 중대재해팀 (전담조직)', jjtN) +
                '<div style="display:grid; grid-template-columns:repeat(auto-fit,minmax(130px,1fr)); gap:10px; width:100%; margin-top:4px;">' +
                deptCards + '</div></div>') +
            sectionCard('안전관리자·보건관리자 선임 현황',
                tbl(['구분', '성명', '자격', '선임일', '선임계', '상태'], appoint.map(x => [
                    esc(x.kind),
                    x.name ? esc(x.name) + (x.mode === '위탁'
                        ? '<div style="font-size:var(--fs-12); color:var(--text-gray);">위탁 · ' + esc(x.agency || '') + (x.contract ? ' · ' + esc(x.contract) : '') + '</div>' : '')
                        : '<span class="badge-unassigned">미선임</span>',
                    x.cert ? esc(x.cert) : '-', x.date || '-',
                    /* 첨부 없는 선임을 그대로 드러낸다 — 감추면 서류가 영영 오지 않는다(정의서 §6). */
                    /* 표준 배지(chip-status + toneOf)를 직접 쓴다 — 이 화면이 두루 쓰는 ST()는
                       완료/진행/그 밖 셋만 아는 옛 헬퍼라 첨부와 미첨부가 같은 색으로 나온다.
                       서류 공백을 색으로 구분하지 못하면 열을 만든 이유가 없어진다. */
                    !x.name ? '-' : (function (lb) {
                        return '<span class="chip-status ' + DYV2.toneOf(lb) + ' chip-sm">' + lb + '</span>';
                    })(x.paper ? '첨부' : '미첨부'),
                    x.name ? ST('완료')
                        : (canAct() ? '<button class="btn btn-sm btn-primary" onclick="PG.orgAppoint(\'' + x.kind + '\')">선임 등록</button>'
                                    : '<span class="rl-ro-none">조회</span>'),
                ])),
                canAct() ? '' : '<p class="rl-ro-none">' + DYROLE.readOnlyNote('선임 등록') + '</p>') +
            sectionCard('법정 배치인원 자동 점검',
                '<div class="check-notice" style="margin-bottom:10px;">법령 배치 기준과 현재 선임 인원을 직역별로 비교합니다.</div>' +
                tbl(['직역', '법정 기준', '현재 선임', '판정', '기준 출처'], staffing.map(x => [
                    x.role,
                    x.required == null ? '<span class="chip-mini wt">미등록</span>' : x.required + '명',
                    x.current + '명',
                    x.required == null ? '<span class="chip-status warning">판정 대기</span>' : (x.current >= x.required ? ST('완료') : '<span class="chip-status danger">미달</span>'),
                    x.note,
                ])),
                (!canAct() ? '' : '<button class="btn btn-sm btn-primary" onclick="PG.orgStaffComplete()"' + ((staffShort || staffPending) ? ' disabled title="미달·기준 미등록을 해소한 뒤 완료할 수 있습니다"' : '') + '>점검 완료 확정</button>')) +
            sectionCard('공사별 안전관리자 선임 현황',
                '<div class="check-notice" style="margin-bottom:10px;">진행 중인 공사 ' + construction.length.toLocaleString() + '건의 안전관리자 선임을 확인합니다. ' +
                    '선임 의무는 <b>공사금액 50억원 이상</b> 공사에만 있어(시공사 의무 · 산업안전보건법 시행령 별표3) 그 공사만 «미선임»으로 표시됩니다 — 지금 ' + ocReq.length + '건입니다. ' +
                    '안전관리자는 [수정]으로 입력합니다(현장대리인·감독공무원은 넣지 않습니다).</div>' +
                (construction.length
                    ? tbl(['발주처', '공사명', '공사기간', '공사금액', '안전관리자', '점검', '관리'], ocRows.map(x => [
                        esc(x.owner || '담양군'),
                        esc(x.name) + '<div style="font-size:var(--fs-12); color:var(--text-gray);">' + (x.dept ? esc(x.dept) + ' · ' : '') + ocSrc(x) + '</div>',
                        esc(C.startOf(x) || '?') + '<br>~ ' + esc(x.end || '?') + (x.startFix ? '' : (x.src === 'ehojo' ? '<div style="font-size:var(--fs-12); color:var(--text-gray);">계약일 기준</div>' : '')),
                        typeof x.amount === 'number' && x.amount > 0 ? x.amount.toLocaleString('ko-KR') + '원' : '-',
                        mgrCell(x),
                        ST(x.mgrSt),
                        (canAct()
                            ? '<button class="btn btn-sm btn-outline" onclick="PG.orgConstForm(\'' + x.id + '\')">수정</button> ' +
                              '<button class="btn btn-sm btn-primary" onclick="PG.orgConstCheck(\'' + x.id + '\')">' + (x.mgrSt === '미시행' ? '점검 시작' : x.mgrSt === '진행' ? '완료' : '확인') + '</button>'
                            : '<span class="rl-ro-none">조회</span>'),
                    ])) + V.pager({ page: OC.page, pages: ocPages, total: construction.length, fn: 'PG.orgConstPage', label: '공사 목록 페이지' })
                    : '<div class="v2-empty">진행 중인 공사가 없습니다.<br><span style="font-size:var(--fs-12);">도급관리에서 e호조 계약대장을 반입하거나 공사를 직접 등록하면 여기에 나타납니다.</span></div>'),
                (canAct() ? '<button class="btn btn-sm btn-primary" onclick="PG.orgConstForm()">+ 공사 직접 등록</button>' : '')) +
            sectionCard('수행평가 · 후속조치 (' + halfLabel + ') <span style="font-size:var(--fs-12); font-weight:var(--fw-regular); color:var(--text-gray);">후속조치</span> ' + docStChip('EDOC-후속조치-' + halfId),
                '<p style="font-size:12px; color:var(--text-gray);">[수행평가 작성]은 인력 평가 화면으로 이어집니다.</p>',
                (canAct()
                    ? '<div style="display:flex; gap:6px;">' +
                      '<button class="btn btn-sm btn-primary" onclick="PG.orgEval()">수행평가 작성</button>' +
                      '<button class="btn btn-sm btn-outline" onclick="PG.orgFollow()">후속조치 등록</button></div>'
                    : '<p class="rl-ro-none">' + DYROLE.readOnlyNote('수행평가·후속조치 작성') + '</p>'));
        },

        /* ── 의견청취 [SFR-011]: 1메뉴 3탭(의견청취·건의함 / 산업안전보건위원회 / 협의체·점검표) — 기획 v0.1 + RFP 보완(접수경로·부서별·안건이행·점검결과지 CRUD) ── */
        opinion() {
            /* ===== 시각/이력 헬퍼 ===== */
            const PROTO_TODAY = DYV2.today();  /* 오늘 단일 출처 (구 '2026-07-02' 하드코딩 제거) */
            const pad2 = n => String(n).padStart(2, '0');
            const nowStamp = () => { const d = new Date(); return PROTO_TODAY + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()); };
            const addDays = (dateStr, n) => { const dt = new Date((dateStr || PROTO_TODAY) + 'T00:00:00Z'); if (isNaN(dt.getTime())) return '2026-07-31'; dt.setUTCDate(dt.getUTCDate() + n); return dt.toISOString().slice(0, 10); };
            /* 이력·처리자·제출자는 **로그인 계정**이다 — '박안전'·'김대표' 고정이면 누가 처리했든 같은 이름이 남는다 */
            const me = () => (window.DYROLE && DYROLE.current) ? DYROLE.current() : { name: '담당자', deptId: '', deptName: '', tier: 'staff' };
            const actorName = () => me().name || '담당자';
            const pushHist = (o, stage, text) => { o.history = o.history || []; o.history.push({ stage: stage, actor: actorName(), text: text || '', at: nowStamp() }); };
            /* 레거시 레코드(status:'처리중', plan/progress/result) → 5단계 상태 + history[] 마이그레이션 (최초 1회) */
            function migrateVoice(o) {
                if (o.status === '처리중') o.status = '조치중';
                if (!o.history) {
                    const h = [{ stage: '접수', actor: '박안전', text: '의견 접수 — ' + (o.via || '온라인') + ' 경로', at: (o.date || PROTO_TODAY) + ' 09:00' }];
                    if (o.plan) h.push({ stage: '조치 진행', actor: '박안전', text: o.plan, at: (o.date || PROTO_TODAY) + ' 10:00' });
                    (o.progress || []).forEach(p => h.push({ stage: '경과', actor: '박안전', text: p.text, at: (p.date || o.date || PROTO_TODAY) + ' 11:00' }));
                    if (o.status === '완료' && o.result) h.push({ stage: '완료', actor: '박안전', text: o.result, at: (o.date || PROTO_TODAY) + ' 15:00' });
                    if (o.status === '반려' && o.rejectReason) h.push({ stage: '반려', actor: '박안전', text: o.rejectReason, at: (o.date || PROTO_TODAY) + ' 15:00' });
                    o.history = h;
                }
                if (o.status === '완료') { o.completedAt = o.completedAt || ((o.date || PROTO_TODAY) + ' 15:00'); o.completedBy = o.completedBy || '박안전'; }
            }
            /* ===== SSOT (window.OPINION_STATE) ===== */
            if (!window.OPINION_STATE) {
                /* 예시 자료 — 2026-01~11 접수된 의견(2026-11-13 기준). 작성자·담당부서는 조직도 실인물·실부서.
                   지난 건은 처리가 끝났고(완료·반려), 11월 접수분만 접수대기·조치중이다. 완료 건의 증빙 파일은 예시 파일명이다. */
                const H = (stage, at, text, actor) => ({ stage: stage, actor: actor || '박안전', text: text, at: at });
                const V0 = (o) => Object.assign({ via: '온라인', location: '-', owner: '', action: null, files: [], plan: '', progress: [], result: '' }, o);
                /* 완료 건 — 접수 → 조치 → 완료 이력을 날짜대로 */
                const done = (o, how, doneAt, result) => {
                    const files = [{ name: o.id + '_조치결과_' + (o.owner || '재난안전과') + '.pdf', size: 412000 }];
                    const fin = H('완료', doneAt + ' 16:30', result + ' · 증빙 1건'); fin.files = files;
                    return V0(Object.assign(o, { status: '완료', result: result, completedAt: doneAt, completedBy: '박안전', files: files,
                        action: { deptId: V.deptIdOf(o.owner || ''), dept: o.owner || '', plan: (how.text || '').replace(/^조치 부서 [^ ]+ · /, '').replace(/ · 예정 [0-9-]+$/, '') || '', due: '', startedAt: (how.at || '').slice(0, 10), doneAt: doneAt },
                        history: [H('접수', o.date + ' 09:10', '의견 접수 — ' + (o.via || '온라인') + ' 경로'), how, fin] }));
                };
                const seed = [
                    V0({ id: 'OPN-24', cat: '아차사고', title: '정수장 약품 투입실 바닥 미끄럼 — 작업자 넘어질 뻔함', author: '서한별', date: '2026-11-12', status: '접수대기', location: '담양정수장 약품 투입실',
                         content: '응집제 보충 중 바닥에 흘린 약품 때문에 미끄러질 뻔했습니다. 미끄럼 방지 매트와 바닥 배수 정비가 필요합니다.',
                         history: [H('접수', '2026-11-12 08:52', '의견 접수 — 온라인 경로')] }),
                    V0({ id: 'OPN-23', cat: '위험신고', title: '담양종합체육관 관람석 계단 손잡이 고정 풀림', author: '오세영', date: '2026-11-10', status: '조치중', location: '담양종합체육관 2층 관람석',
                         content: '관람석 B구역 계단 손잡이 2곳의 고정볼트가 풀려 흔들립니다. 주말 대회 전에 점검이 필요합니다.', owner: '문화체육과',
                         action: { deptId: 'culture', dept: '문화체육과', plan: '11/17 현장 특별점검 후 손잡이 고정볼트 재시공 — 주말 대회 전 마무리', due: '2026-11-21', startedAt: '2026-11-11', startedBy: '박안전' },
                         history: [H('접수', '2026-11-10 10:05', '의견 접수 — 온라인 경로'), H('조치 진행', '2026-11-11 09:30', '조치 부서 문화체육과 · 11/17 현장 특별점검 후 손잡이 고정볼트 재시공 — 주말 대회 전 마무리 · 예정 2026-11-21')] }),
                    V0({ id: 'OPN-22', cat: '안전제안', title: '도로 보수 현장 야간 작업 경광등 추가 배치 제안', author: '박서준', date: '2026-11-05', status: '조치중', via: '오프라인', location: '군도 5호선 보수 구간',
                         content: '해가 빨리 져 17시 이후 작업 구간 진입 차량이 작업자를 늦게 봅니다. 구간 시작·끝에 경광등을 1대씩 더 두면 좋겠습니다.', owner: '건설과',
                         action: { deptId: 'construct', dept: '건설과', plan: '도로 보수 현장 야간 작업 구간 시작·끝에 경광등 1대씩 추가 배치 — 건설과에 공문으로 요청', due: '2026-11-27', startedAt: '2026-11-06', startedBy: '박안전' },
                         history: [H('접수', '2026-11-05 14:20', '의견 접수 — 오프라인 경로(담당자 대리 등록)'), H('조치 진행', '2026-11-06 10:10', '조치 부서 건설과 · 도로 보수 현장 야간 작업 구간 시작·끝에 경광등 1대씩 추가 배치 — 건설과에 공문으로 요청 · 예정 2026-11-27')] }),
                    V0({ id: 'OPN-21', cat: '청취조사', title: '하반기 의견청취 — 동절기 방한 보호구 지급 시기', author: '곽문석', date: '2026-10-29', status: '조치중', via: '오프라인',
                         content: '현장 근무자 방한장갑·방한화 지급이 매년 12월 중순이라 늦습니다. 11월 중 지급을 요청합니다.', owner: '재난안전과',
                         action: { deptId: 'safety', dept: '재난안전과', plan: '동절기 방한 보호구(방한장갑·방한화) 11월 중 지급', due: '2026-11-20', startedAt: '2026-10-30', startedBy: '박안전' },
                         history: [H('접수', '2026-10-29 15:00', '의견 접수 — 오프라인 경로(하반기 의견청취 간담회)'), H('조치 진행', '2026-10-30 09:40', '조치 부서 재난안전과 · 동절기 방한 보호구(방한장갑·방한화) 11월 중 지급 · 예정 2026-11-20'),
                                   H('경과', '2026-11-09 11:20', '방한 보호구 구매 요청 완료 — 11-18 납품 예정'),
                                   H('경과', '2026-11-14 10:20', '방한장갑·방한화 11-18 납품 확정 — 현장 근무자 64명 부서별 배부 계획 수립')] }),
                    done({ id: 'OPN-20', cat: '위험신고', title: '하수처리장 맨홀 뚜껑 잠금장치 파손', author: '오수질', date: '2026-10-21', location: '담양공공하수처리시설 유입동',
                           content: '유입동 앞 맨홀 뚜껑 잠금장치가 부서져 열린 채로 있습니다. 추락 위험이 있습니다.', owner: '물순환사업소' },
                         H('조치 진행', '2026-10-21 13:40', '조치 부서 물순환사업소 · 부서에 조치 요청(공문) · 예정 2026-10-28'), '2026-10-24',
                         '잠금장치 교체 완료(10-24) · 같은 형식 맨홀 6개소 일제 점검, 추가 이상 없음'),
                    done({ id: 'OPN-19', cat: '아차사고', title: '예초기 작업 중 비산물에 보행자 맞을 뻔', author: '민설비', date: '2026-10-14', via: '오프라인', location: '관방제림 산책로',
                           content: '산책로 옆 예초 작업 중 돌이 튀어 지나가던 주민이 맞을 뻔했습니다.', owner: '공공시설사업소' },
                         H('조치 진행', '2026-10-15 09:20', '조치 부서 공공시설사업소 · 현장 특별점검 후 조치 · 예정 2026-10-17'), '2026-10-20',
                         '비산 방지망 사용 · 작업 구간 통제 인원 1명 배치를 예초 작업 기준에 반영(10-20)'),
                    done({ id: 'OPN-18', cat: '안전제안', title: '쓰레기 수거차량 후방카메라 설치 제안', author: '김지도', date: '2026-09-30', location: '자원순환센터',
                           content: '수거차량 후진 시 뒤에서 작업하는 상차원이 보이지 않습니다. 후방카메라와 후진 경보음 설치를 제안합니다.', owner: '환경과' },
                         H('조치 진행', '2026-10-02 10:00', '조치 부서 환경과 · 부서에 조치 요청(공문) · 예정 2026-10-31'), '2026-10-28',
                         '수거차량 7대 후방카메라·후진 경보음 설치 완료(10-28)'),
                    done({ id: 'OPN-17', cat: '청취조사', title: '체육시설 위탁 운영 종사자 간담회 — 야간 혼자 문단속', author: '한지훈', date: '2026-09-16', via: '오프라인', location: '담양종합체육관',
                           content: '상반기 점검 미이행 조치로 연 위탁 운영 종사자 간담회 의견입니다. 야간 마감을 혼자 해 사고가 나도 알릴 사람이 없습니다.', owner: '문화체육과' },
                         H('조치 진행', '2026-09-17 11:00', '조치 부서 문화체육과 · 부서에 조치 요청(공문) · 예정 2026-09-30'), '2026-09-29',
                         '10월부터 야간 마감 2인 1조 근무 적용 · 위탁 운영사와 근무표 변경 합의(09-29)'),
                    done({ id: 'OPN-16', cat: '위험신고', title: '정수장 염소 저장실 환기팬 가동 불량', author: '하정수', date: '2026-09-03', location: '담양정수장 염소 저장실',
                           content: '환기팬에서 소음이 나고 가끔 멈춥니다. 염소가스 누출 시 환기가 되지 않을 수 있습니다.', owner: '물순환사업소' },
                         H('조치 진행', '2026-09-03 15:10', '조치 부서 물순환사업소 · 부서에 조치 요청(공문) · 예정 2026-09-12'), '2026-09-10',
                         '환기팬 교체(09-10) · 가스누출 경보기 작동 시험 정상'),
                    done({ id: 'OPN-15', cat: '아차사고', title: '폭염 중 도로 포장 작업자 어지럼증 호소', author: '이준호', date: '2026-08-19', via: '오프라인', location: '창평면 도로 보수 현장',
                           content: '오후 2시 포장 작업 중 작업자 1명이 어지럼증을 호소해 쉬게 했습니다.', owner: '건설과' },
                         H('조치 진행', '2026-08-19 16:00', '조치 부서 건설과 · 현장 특별점검 후 조치 · 예정 2026-08-20'), '2026-08-20',
                         '폭염특보 시 14~17시 옥외작업 중지 · 현장 그늘막·생수·이온음료 비치(08-20)'),
                    done({ id: 'OPN-14', cat: '안전제안', title: '행정복지센터 민원실 소화기 위치 표지 개선', author: '배주민', date: '2026-08-05', location: '담양읍 행정복지센터 1층',
                           content: '민원실 소화기가 기둥 뒤에 있어 찾기 어렵습니다. 눈에 띄는 표지가 필요합니다.', owner: '담양읍' },
                         H('조치 진행', '2026-08-06 09:30', '조치 부서 담양읍 · 부서에 조치 요청(공문) · 예정 2026-08-14'), '2026-08-12',
                         '축광 소화기 표지 4곳 부착(08-12)'),
                    done({ id: 'OPN-13', cat: '위험신고', title: '보건소 옥상 출입문 상시 개방', author: '백지영', date: '2026-07-22', location: '보건소 옥상',
                           content: '옥상 출입문이 늘 열려 있고 난간이 낮습니다. 추락 위험이 있습니다.', owner: '보건소' },
                         H('조치 진행', '2026-07-23 10:20', '조치 부서 보건소 · 부서에 조치 요청(공문) · 예정 2026-07-31'), '2026-07-29',
                         '옥상 출입문 잠금장치 설치 · 열쇠는 시설 담당 관리(07-29)'),
                    done({ id: 'OPN-12', cat: '청취조사', title: '장마철 배수로 정비 작업 우천 중지 기준 문의', author: '박현장', date: '2026-07-08', via: '오프라인',
                           content: '비가 올 때 작업을 언제 멈춰야 하는지 현장마다 판단이 다릅니다.', owner: '건설과' },
                         H('경과', '2026-07-09 10:00', '건설과·재난안전과 협의 — 우천 작업 중지 기준 마련'), '2026-07-10',
                         '시간당 강우 10mm 이상 또는 호우특보 시 작업 중지 기준을 전 현장에 공지(07-10)'),
                    V0({ id: 'OPN-11', cat: '안전제안', title: '청사 주차장 보행자 통로 도색', author: '강세무', date: '2026-06-24', status: '반려', location: '군청 주차장',
                         content: '주차장에 보행 통로 표시가 없어 차량과 보행자가 섞입니다.', owner: '재무과',
                         rejectReason: '청사 주차장 재포장 공사(8월 시행)에 보행 통로 도색이 포함되어 있어 별도 조치와 중복 — 공사 일정 회신',
                         history: [H('접수', '2026-06-24 11:30', '의견 접수 — 온라인 경로'), H('반려', '2026-06-26 14:00', '청사 주차장 재포장 공사(8월 시행)에 보행 통로 도색이 포함되어 있어 별도 조치와 중복 — 공사 일정 회신')] }),
                    done({ id: 'OPN-10', cat: '아차사고', title: '사다리 작업 중 미끄러짐', author: '한운영', date: '2026-06-10', via: '오프라인', location: '공공시설사업소 자재창고',
                           content: '선반 위 자재를 꺼내다 사다리 다리가 미끄러졌습니다. 다친 사람은 없습니다.', owner: '공공시설사업소' },
                         H('조치 진행', '2026-06-11 09:00', '조치 부서 공공시설사업소 · 부서에 조치 요청(공문) · 예정 2026-06-19'), '2026-06-17',
                         'A형 사다리 미끄럼 방지 고무·아웃트리거 부착 · 2인 1조 작업 지침 배포(06-17)'),
                    done({ id: 'OPN-09', cat: '위험신고', title: '담양천 산책로 안전난간 부식', author: '서담당', date: '2026-05-27', location: '담양천 산책로',
                           content: '산책로 안전난간 하부가 부식돼 기대면 흔들립니다.', owner: '물순환사업소' },
                         H('조치 진행', '2026-05-28 10:00', '조치 부서 물순환사업소 · 부서에 조치 요청(공문) · 예정 2026-06-15'), '2026-06-12',
                         '부식 난간 32m 교체(06-12)'),
                    done({ id: 'OPN-08', cat: '청취조사', title: '집합교육 일정 사전 공지 요청', author: '김도현', date: '2026-05-13', owner: '재난안전과',
                           content: '집합교육 공지가 1주 전에 와서 현장 일정을 빼기 어렵습니다.' },
                         H('경과', '2026-05-14 09:30', '교육 일정 공지 시점 검토'), '2026-05-20',
                         '집합교육은 3주 전 공지를 원칙으로 정하고 교육 화면에 미리 등록(05-20)'),
                    done({ id: 'OPN-07', cat: '안전제안', title: '분진 작업 방진마스크 규격 상향', author: '정수빈', date: '2026-04-22', location: '자원순환센터 선별장',
                           content: '선별장 분진이 심해 지금 마스크로는 부족합니다.', owner: '환경과' },
                         H('조치 진행', '2026-04-23 10:40', '조치 부서 환경과 · 부서에 조치 요청(공문) · 예정 2026-05-08'), '2026-05-06',
                         '특급 방진마스크로 교체 지급(05-06) · 작업환경측정 시 분진 항목 추가'),
                    done({ id: 'OPN-06', cat: '위험신고', title: '체육관 지하 기계실 누수', author: '오세영', date: '2026-04-08', location: '담양종합체육관 지하 기계실',
                           content: '기계실 천장에서 물이 떨어져 분전반 근처가 젖어 있습니다.', owner: '문화체육과' },
                         H('조치 진행', '2026-04-08 15:30', '조치 부서 문화체육과 · 부서에 조치 요청(공문) · 예정 2026-04-17'), '2026-04-15',
                         '배관 누수 보수 · 분전반 방수 커버 설치(04-15)'),
                    done({ id: 'OPN-05', cat: '아차사고', title: '수거차량 상차 중 손 끼임 위험', author: '김지도', date: '2026-03-25', via: '오프라인', location: '자원순환센터',
                           content: '압축 장치 작동 중 손이 들어갈 뻔했습니다.', owner: '환경과' },
                         H('조치 진행', '2026-03-26 09:10', '조치 부서 환경과 · 부서에 조치 요청(공문) · 예정 2026-04-10'), '2026-04-07',
                         '압축 장치 양손 조작 버튼 점검 · 상차원 안전교육 실시(04-07)'),
                    done({ id: 'OPN-04', cat: '청취조사', title: '해빙기 절개지 점검 요청', author: '박현장', date: '2026-03-11', via: '오프라인', owner: '건설과',
                           content: '해빙기 낙석 우려 절개지 점검을 요청합니다.' },
                         H('조치 진행', '2026-03-12 09:00', '조치 부서 건설과 · 현장 정기점검 후 조치 · 예정 2026-03-18'), '2026-03-19',
                         '절개지 5개소 점검 · 1개소 낙석 방지망 보수(03-19)'),
                    done({ id: 'OPN-03', cat: '안전제안', title: '전기실 절연매트 추가 비치', author: '민설비', date: '2026-02-24', location: '군청 본관 전기실',
                           content: '수배전반 앞 절연매트가 낡아 갈라졌습니다.', owner: '공공시설사업소' },
                         H('조치 진행', '2026-02-25 10:00', '조치 부서 공공시설사업소 · 부서에 조치 요청(공문) · 예정 2026-03-06'), '2026-03-04',
                         '절연매트 교체(03-04)'),
                    V0({ id: 'OPN-02', cat: '위험신고', title: '시가지 빙판길 제설함 부족', author: '배주민', date: '2026-02-10', status: '반려', location: '담양읍 시가지', owner: '담양읍',
                         content: '읍 시가지 이면도로에 제설함이 부족해 빙판길 미끄럼 사고가 우려됩니다.',
                         rejectReason: '제설함 설치·관리는 건설과 소관 — 건설과 제설 대책(02-12 제설함 12개소 추가)으로 처리되어 종결',
                         history: [H('접수', '2026-02-10 09:40', '의견 접수 — 온라인 경로'), H('반려', '2026-02-12 15:20', '제설함 설치·관리는 건설과 소관 — 건설과 제설 대책(02-12 제설함 12개소 추가)으로 처리되어 종결')] }),
                    done({ id: 'OPN-01', cat: '청취조사', title: '동절기 현장 근무 보호구 의견', author: '곽문석', date: '2026-01-20', via: '오프라인', owner: '재난안전과',
                           content: '한파 때 현장 근무자 방한 보호구가 부족합니다.' },
                         H('조치 진행', '2026-01-21 10:00', '조치 부서 재난안전과 · 부서에 조치 요청(공문) · 예정 2026-01-30'), '2026-01-28',
                         '방한장갑·방한화 추가 지급(01-28)'),
                ];
                window.OPINION_STATE = {
                    tab: 'voice', view: 'list', id: null, page: 1, fcat: '', fstatus: '', fdept: '',
                    VOICES: seed,
                    /* 예시 자료(2026-11-13 기준) — 위원·참석자는 조직도 실인물. 분기 정기회의는 3분기(09-24)까지 확정,
                       11-06 수시회의는 회의록 작성 중. 4분기 정기회의는 12월 예정이라 아직 없다. */
                    COMMITTEE: {
                        members: [
                            { role: '위원장(사용자대표)', dept: '재난안전과', position: '재난안전과장', name: '홍길동' },
                            { role: '사용자위원', dept: '회계과', position: '회계과장', name: '조회계' },
                            { role: '사용자위원', dept: '건설과', position: '건설과장', name: '이건설' },
                            { role: '근로자대표', dept: '물순환사업소', position: '주무관', name: '하정수' },
                            { role: '근로자위원', dept: '환경과', position: '주무관', name: '정수빈' },
                            { role: '근로자위원', dept: '공공시설사업소', position: '주무관', name: '한운영' },
                            { role: '간사', dept: '재난안전과', position: '중대재해팀장', name: '김중대' },
                        ],
                        meetings: (function () {
                            const A = (list) => list.map(x => ({ dept: x[0], position: x[1], name: x[2] }));
                            const ALL = [['재난안전과', '재난안전과장', '홍길동'], ['회계과', '회계과장', '조회계'], ['건설과', '건설과장', '이건설'],
                                ['물순환사업소', '주무관', '하정수'], ['환경과', '주무관', '정수빈'], ['공공시설사업소', '주무관', '한운영'], ['재난안전과', '중대재해팀장', '김중대']];
                            return [
                                { round: '2026 수시', type: '수시', date: '2026-11-06', place: '군청 상황실', attendeeList: A(ALL.slice(0, 2).concat(ALL.slice(3))),
                                  agenda: '동절기(12~2월) 안전보건 대책 · 2027 안전보건 예산안 사전 협의',
                                  decisions: ['동절기 방한 보호구 11월 중 지급', '2027 안전보건 예산안 12월 정기회의에 상정'], status: '작성' },
                                { round: '2026 3분기', type: '정기', date: '2026-09-24', place: '군청 상황실', attendeeList: A(ALL),
                                  agenda: '상반기 의무이행 점검 결과 보고 · 폭염 대응 결과 · 하반기 정기 위험성평가 일정',
                                  decisions: ['상반기 일부 미이행 3개 부서 조치계획 이행 확인', '폭염특보 시 옥외작업 중지 기준 상시화', '하반기 위험성평가 10~11월 실시'], status: '확정' },
                                { round: '2026 2분기', type: '정기', date: '2026-06-25', place: '군청 상황실', attendeeList: A(ALL.slice(0, 5).concat([ALL[6]])),
                                  agenda: '정기 위험성평가 결과 공유 · 의견청취 처리 현황 · 하절기 온열질환 예방대책',
                                  decisions: ['위험성평가 개선조치 기한 경과 건 부서별 조치 지시', '하절기 그늘막·생수 현장 비치'], status: '확정' },
                                { round: '2026 1분기', type: '정기', date: '2026-03-19', place: '군청 대회의실', attendeeList: A(ALL),
                                  agenda: '2026 안전보건 목표(경영방침 v2.0) 공유 · 2026 안전보건 예산 집행계획',
                                  decisions: ['2026 안전보건 목표 공유', '안전보건 예산 집행계획 의결'], status: '확정' },
                                { round: '2025 4분기', type: '정기', date: '2025-12-18', place: '군청 상황실', attendeeList: A(ALL.slice(0, 4).concat([ALL[6]])),
                                  agenda: '2025 안전보건 실적 보고 · 경영방침 v2.0 제정안 심의',
                                  decisions: ['2025 실적 보고 채택', '경영방침 v2.0 제정안 원안 의결'], status: '확정' },
                            ];
                        })(),
                        agendaItems: [
                            { agenda: '동절기 방한 보호구 11월 중 지급', dept: '재난안전과', due: '2026-11-20', status: '진행' },
                            { agenda: '2027 안전보건 예산안 정기회의 상정', dept: '기획예산실', due: '2026-12-17', status: '진행' },
                            { agenda: '하반기 정기 위험성평가 실시(10~11월)', dept: '재난안전과', due: '2026-11-30', status: '진행' },
                            { agenda: '상반기 일부 미이행 조치계획 이행 확인', dept: '건설과', due: '2026-07-31', status: '완료' },
                            { agenda: '체육시설 위탁 종사자 의견청취 실시', dept: '문화체육과', due: '2026-09-30', status: '완료' },
                            { agenda: '공중화장실 안전점검 계획 수립', dept: '환경과', due: '2026-08-31', status: '완료' },
                            { agenda: '폭염특보 시 옥외작업 중지 기준 상시화', dept: '건설과', due: '2026-10-15', status: '지연' },
                            { agenda: '하절기 그늘막·생수 현장 비치', dept: '공공시설사업소', due: '2026-07-15', status: '완료' },
                        ],
                    },
                    /* 도급인·수급인 안전보건 협의체(매월) — 수급인 측은 계약 원장의 업체(현장대리인) */
                    COUNCIL: {
                        cycle: '월간',
                        members: [
                            { role: '협의체 의장', dept: '재난안전과', position: '중대재해팀장', name: '김중대' },
                            { role: '도급인 측', dept: '회계과', position: '계약·도급 담당 주무관', name: '최회계' },
                            { role: '도급인 측', dept: '물순환사업소', position: '시설 담당', name: '서담당' },
                            { role: '수급인 측', dept: '(주)태성기술개발', position: '현장대리인', name: '정태성' },
                            { role: '수급인 측', dept: '주식회사 길성이앤시', position: '현장대리인', name: '김길성' },
                            { role: '수급인 측', dept: '(주)대림환경', position: '현장소장', name: '이대림' },
                        ],
                        results: [
                            { round: '2026-11', date: '2026-11-12', content: '10월 합동순회점검 결과 공유 · 동절기 동파·결빙 작업 안전대책 논의', result: '하수처리시설 점검 용역 현장 결빙 구간 미끄럼 방지 조치 — 다음 회의에서 이행 확인', status: '진행중' },
                            { round: '2026-10', date: '2026-10-15', content: '9월 협의체 결과 이행 확인 · 정밀안전점검 용역 착수 현장 안전교육', result: '수급인 신규 투입자 8명 안전교육 실시 완료', status: '완료' },
                            { round: '2026-09', date: '2026-09-10', content: '추석 연휴 전 현장 정리정돈 · 밀폐공간(맨홀) 작업 허가 절차 공유', result: '밀폐공간 작업 허가서 양식 통일, 전 수급인 적용', status: '완료' },
                            { round: '2026-08', date: '2026-08-13', content: '폭염 대응 현장 점검 결과 · 휴게시간 보장 확인', result: '폭염특보 시 휴게 15분/시간 보장 확인 완료', status: '완료' },
                            { round: '2026-07', date: '2026-07-16', content: '하반기 신규 용역(기술진단·정기안전점검) 수급인 합류 · 순회점검 일정 조정', result: '합동순회점검 월 2회 일정 확정', status: '완료' },
                            { round: '2026-06', date: '2026-06-11', content: '5월 합동순회점검 결과 공유 · 하절기 온열질환 예방대책', result: '그늘막·아이스조끼 현장 배치 완료', status: '완료' },
                        ],
                        /* 점검결과지 — 하반기분은 10~11월 작성. 지난 반기분은 온나라 결재 결과(연계 회신)가 반영된 상태 */
                        checklists: [
                            { id: 'CHK-08', cat: '용역', date: '2026-11-11', inspector: '김안전', result: '미흡', appr: '미상신', items: [
                                { q: '도급 시 안전·보건 협의체를 구성·운영하였는가', r: '확인' },
                                { q: '작업장 합동 순회점검(2일 1회)을 실시하였는가', r: '미흡', note: '10월 셋째 주 1회 누락 — 11월부터 점검표에 일자 기록', owner: '물순환사업소', plan: '11월부터 합동 순회점검 일자를 점검표에 기록 — 물순환사업소 회신 공문으로 확인',
                                  action: { deptId: 'water', dept: '물순환사업소', plan: '11월부터 합동 순회점검 일자를 점검표에 기록 — 물순환사업소 회신 공문으로 확인', state: 'OPEN', result: '', doneAt: '', doneBy: '', files: [] } },
                                { q: '수급인에게 안전·보건 정보를 사전 제공하였는가', r: '확인' },
                                { q: '종사자 의견청취를 실시하고 결과를 반영하였는가', r: '확인' },
                            ] },
                            { id: 'CHK-07', cat: '위탁사업', date: '2026-10-28', inspector: '김안전', result: '적합', appr: '결재중', items: [
                                { q: '위탁 종사자 안전교육 이수를 확인하였는가', r: '확인' },
                                { q: '위탁 시설 비상연락체계를 공유하였는가', r: '확인' },
                            ] },
                            { id: 'CHK-06', cat: '용역', date: '2026-06-19', inspector: '김안전', result: '미흡', appr: '승인완료', items: [
                                { q: '도급 시 안전·보건 협의체를 구성·운영하였는가', r: '확인' },
                                { q: '작업장 합동 순회점검(2일 1회)을 실시하였는가', r: '미흡', note: '6월 1회 누락 — 7월 일정 확정으로 조치' },
                                { q: '수급인에게 안전·보건 정보를 사전 제공하였는가', r: '확인' },
                                { q: '종사자 의견청취를 실시하고 결과를 반영하였는가', r: '확인' },
                            ] },
                            { id: 'CHK-05', cat: '구매설치', date: '2026-06-17', inspector: '김안전', result: '적합', appr: '승인완료', items: [
                                { q: '설치 작업 위험성평가를 실시하였는가', r: '확인' },
                                { q: '안전작업 절차서를 공유하였는가', r: '확인' },
                            ] },
                            { id: 'CHK-04', cat: '위탁사업', date: '2026-05-29', inspector: '김안전', result: '적합', appr: '승인완료', items: [
                                { q: '위탁 종사자 안전교육 이수를 확인하였는가', r: '확인' },
                            ] },
                            { id: 'CHK-03', cat: '기타', date: '2026-05-14', inspector: '김안전', result: '미흡', appr: '반려', items: [
                                { q: '안전보건 협의체 결과를 게시·공유하였는가', r: '미흡', note: '게시 누락' },
                            ] },
                            { id: 'CHK-02', cat: '용역', date: '2025-12-10', inspector: '김안전', result: '적합', appr: '승인완료', items: [
                                { q: '도급 시 안전·보건 협의체를 구성·운영하였는가', r: '확인' },
                                { q: '작업장 합동 순회점검(2일 1회)을 실시하였는가', r: '확인' },
                            ] },
                            { id: 'CHK-01', cat: '구매설치', date: '2025-11-26', inspector: '김안전', result: '적합', appr: '승인완료', items: [
                                { q: '설치 작업 위험성평가를 실시하였는가', r: '확인' },
                            ] },
                        ],
                    },
                };
            }
            const S = window.OPINION_STATE;
            /* 시드 점검결과지의 결재선도 예시 값이다 — 없으면 이력이 통째로 빈다(§15) */
            (S.COUNCIL && S.COUNCIL.checklists ? S.COUNCIL.checklists : []).forEach(c => {
                if (c.appr !== '미상신' && !c.approval) { c.approval = sampleLine(); c.apprAt = (c.date || V.today()) + ' 14:10'; }
            });
            if (!S._migrated) { S.VOICES.forEach(migrateVoice); S._migrated = true; }
            /* SNB(sub 파라미터)가 곧 현재 탭 — 탭 간 이동은 SNB 페이지 이동으로 일어남 */
            if (OPN_SUB) S.tab = OPN_SUB;
            const PER = 8;
            const CATS = ['아차사고', '안전제안', '위험신고', '청취조사'];
            /* 담당부서 필터 — 조직도 부서(DYV2.ORG 파생) + 미배정. 조직도에 없는 부서를 박아 두지 않는다 */
            const DEPTS = (V.deptNames ? V.deptNames() : ['재난안전과']).concat(['미배정']);
            const CHK_CATS = ['용역', '구매설치', '위탁사업', '기타'];
            const CHK_QS = ['도급 시 안전·보건 협의체를 구성·운영하였는가', '작업장 합동 순회점검을 주기적으로 실시하였는가', '수급인에게 안전·보건 정보를 사전 제공하였는가', '종사자 의견청취를 실시하고 결과를 반영하였는가', '안전보건 협의체 결과를 게시·공유하였는가'];
            /* 상태 (2026-11-18): 접수대기 → 조치중 → 완료 (+반려). 종전 점검중·개선조치중은 조치중으로 합쳤다 */
            const ST_ORDER = ['접수대기', '조치중', '완료', '반려'];
            const ST_COLOR = { '접수대기': 'neutral', '조치중': 'warning', '완료': 'success', '반려': 'danger' };
            const catChip = c => '<span class="chip-status ' + ({ '아차사고': 'warning', '안전제안': 'info', '위험신고': 'purple', '청취조사': 'success' }[c] || 'neutral') + '">' + c + '</span>';
            const stChip = st => '<span class="chip-status ' + (ST_COLOR[st] || 'neutral') + '">' + st + '</span>';
            /* 옛 저장분 → 조치중 하나로(2026-11-18). 현장점검(inspect)·개선조치 연계(link)·조치 요청(action.state)은
               «조치 부서 + 조치 계획»으로 옮긴다 — 다른 메뉴에 남는 건이 없다. */
            S.VOICES.forEach(o => {
                if (o.status === '점검중' || o.status === '개선조치중' || o.status === '처리중') o.status = '조치중';
                if (!o.action && (o.inspect || o.link) && o.owner) {
                    const ins = o.inspect || {};
                    o.action = { deptId: V.deptIdOf(o.owner), dept: o.owner, plan: o.inspect ? (ins.kind || '현장점검') + ' 후 조치' + (ins.date ? '(점검 ' + ins.date + ')' : '') : o.title, due: '', startedAt: o.date };
                }
                if (o.action && o.action.state) {
                    const x = o.action;
                    o.action = { deptId: x.deptId || V.deptIdOf(x.dept), dept: x.dept, plan: x.plan || x.desc || o.title, due: x.due || '', startedAt: (x.requestedAt || o.date || '').slice(0, 10) };
                }
                delete o.link; delete o.inspect; delete o.inspectLink;
            });
            /* 점검결과지 미흡 문항 — 옛 조치 요청(REQ·SUBMIT·RETURNED) → 조치중(OPEN), 확인 완료(DONE) → 완료 */
            (S.COUNCIL.checklists || []).forEach(c => (c.items || []).forEach(it => {
                const x = it.action; if (!x || x.state === 'OPEN' || (x.state === 'DONE' && x.plan !== undefined)) return;
                it.action = { deptId: x.deptId || V.deptIdOf(x.dept), dept: x.dept, plan: it.plan || x.desc || it.q, state: x.state === 'DONE' ? 'DONE' : 'OPEN', result: x.result || '', doneAt: (x.confirmAt || '').slice(0, 10), doneBy: x.confirmBy || '', files: x.files || [] };
                it.plan = it.action.plan;
            }));
            const apprColor = a => ({ '미상신': 'neutral', '결재중': 'info', '승인완료': 'success', '반려': 'danger' }[a] || 'neutral');
            const apprChip = a => '<span class="chip-status ' + apprColor(a) + '">' + (a || '미상신') + '</span>';
            const chkResultChip = r => (r === '미흡' ? '<span class="chip-status danger">미흡</span>' : '<span class="chip-status success">적합</span>');
            const chkItemChip = r => (r === '확인' ? '<span class="chip-status success">확인</span>' : r === '미흡' ? '<span class="chip-status danger">미흡</span>' : '<span class="chip-status neutral">해당없음</span>');
            const chkPdfPaper = c => '<div class="pdf-paper">' +
                '<div class="pdf-head"><span>담양군 의견청취·협의체 점검결과지</span><span>문서번호 ' + c.id + '</span></div>' +
                '<div class="pdf-title">' + V.esc(c.cat) + ' 점검결과지</div>' +
                '<div class="pdf-slogan">점검일 ' + c.date + ' · 점검자 ' + V.esc(c.inspector) + ' · 종합결과 ' + c.result + '</div>' +
                '<div class="pdf-sec">점검 항목</div><ol class="pdf-list">' + c.items.map(it => '<li>' + V.esc(it.q) + ' — <b>' + it.r + '</b>' + (it.note ? ' (' + V.esc(it.note) + ')' : '') + '</li>').join('') + '</ol>' +
                '<div class="pdf-sign">시행일 ' + c.date + '<br><br><b>담양군수</b> (직인)</div>' +
                '</div>';
            /* 조치중 건은 상태 칩 옆에 «n일째»(조치 진행을 저장한 날부터) — 알림은 보내지 않는다 */
            const ageNote = o => (o.status === '조치중' && o.action && o.action.startedAt) ? ' <span class="opn-muted" style="font-size:var(--fs-12); white-space:nowrap;">' + (Math.max(0, -V.daysTo(o.action.startedAt)) + 1) + '일째</span>' : '';
            const find = id => S.VOICES.find(x => x.id === id);

            /* ===== 권한 (CLAUDE.md §12 · 정의서 §6) — 2026-11-18 단순화 =====
               · 의견 등록(온라인)  — 전 직원
               · 처리 일체(처리 선택·조치 완료·계획 수정·경과·반려·재처리)·오프라인 대리 등록 — 재난안전과 담당자
               · 위원회·협의체 기록·점검결과지·미흡 문항 조치 완료 — 재난안전과 담당자
               부서 담당자는 등록·조회만 한다(조치 결과는 공문·메신저로 회신). 관리·감독 계층은 조회만.
               진입 함수에도 같은 판정을 건다 — 버튼만 숨기면 전역 호출로 뚫린다. */
            const OWNER = (window.DYROLE && DYROLE.OWNER_DEPT) || 'safety';
            const staffIn = id => !window.DYROLE || (!!id && me().tier === 'staff' && me().deptId === id);
            const canProcess = () => staffIn(OWNER);
            const canManage = () => staffIn(OWNER);
            const MSG_PROC = '의견 처리는 재난안전과 담당자가 합니다';
            const MSG_MANAGE = '위원회·협의체 기록과 점검결과지는 재난안전과 담당자가 관리합니다';
            const gate = (ok, msg) => { if (ok) return false; V.toast(msg); return true; };
            const manageNote = () => canManage() ? '' : '<p class="file-hint" style="margin:0 0 12px;">' + MSG_MANAGE + ' — 이 화면은 조회만 합니다.</p>';
            const mgTh = () => canManage() ? '<th>관리</th>' : '';
            const mgTd = h => canManage() ? '<td>' + h + '</td>' : '';
            const mgBtn = h => canManage() ? h : '';
            /* 조회 범위 — 신고자 실명이 남의 부서에 보이지 않게 한다(OPN-05). 전 부서 범위가 아니면
               우리 부서가 담당한 건과 내가 낸 건만 보인다. */
            const visible = o => {
                if (!window.DYROLE || DYROLE.scope() === 'all') return true;
                const id = V.deptIdOf(o.owner || '');
                return (!!id && DYROLE.inScope(id)) || o.author === actorName();
            };
            const nextNum = arr => { let m = 0; arr.forEach(x => { const g = /(\d+)$/.exec(x.id || ''); if (g && +g[1] > m) m = +g[1]; }); return m + 1; };

            /* ===== 라우터 ===== */
            PG.opnGo = (tab, view, id) => { if (tab) S.tab = tab; if (view) S.view = view; if (id !== undefined) S.id = id; render(); };
            PG.opnTab = name => PG.opnGo(name, 'list', null);
            PG.opnOpen = id => { const o = find(id); if (o && !visible(o)) { V.toast('조회 범위 밖의 의견입니다'); return; } S.pickFiles = []; PG.opnGo(S.tab, 'detail', id); };
            PG.opnBack = () => PG.opnGo(S.tab, 'list', null);
            PG.opnNew = () => PG.opnGo('voice', 'form', null);
            PG.opnPage = p => { S.page = p < 1 ? 1 : p; render(); };
            PG.opnSetKw = v => { S.fkw = v; S.page = 1; render(); };
            PG.opnSetCat = v => { S.fcat = v; S.page = 1; render(); };
            PG.opnSetStatus = v => { S.fstatus = v; S.page = 1; render(); };
            PG.opnSetDept = v => { S.fdept = v; S.page = 1; render(); };
            PG.opnVia = via => {
                const author = document.getElementById('opn-author');
                if (!author) return;
                const online = via === '온라인';
                author.readOnly = online;
                author.value = online ? actorName() : '';
                author.placeholder = online ? 'SSO 로그인 사용자 자동 입력' : '서면·구두 의견 제출자명 입력';
            };
            /* 화면 내 2차 탭 (위원회 3탭 / 협의체 2탭) — 탭 상태는 페이지 내 유지 */
            PG.opnCmtTab = t => { S.cmtTab = t; render(); };
            PG.opnCnlTab = t => { S.cnlTab = t; render(); };

            /* ===== 의견 등록 (온라인 / 오프라인 담당자 대리 입력) ===== */
            PG.opnSave = () => {
                const cat = (document.getElementById('opn-cat') || {}).value || '';
                const via = (document.getElementById('opn-via') || {}).value || '온라인';
                const author = ((document.getElementById('opn-author') || {}).value || '').trim();
                const title = ((document.getElementById('opn-title') || {}).value || '').trim();
                const loc = ((document.getElementById('opn-loc') || {}).value || '').trim();
                const content = ((document.getElementById('opn-content') || {}).value || '').trim();
                if (!cat) { V.toast('분류를 선택하세요'); return; }
                if (via === '오프라인' && !canProcess()) { V.toast('오프라인(서면·구두) 의견은 재난안전과 담당자가 대리 등록합니다'); return; }
                if (via === '오프라인' && !author) { V.toast('오프라인 의견 제출자명을 입력하세요'); return; }
                if (!title) { V.toast('제목을 입력하세요'); return; }
                if (!content) { V.toast('상세내용을 입력하세요'); return; }
                const writer = via === '온라인' ? actorName() : author;
                const rec = { id: 'OPN-' + nextNum(S.VOICES), cat: cat, title: title, location: loc || '-', content: content, author: writer, date: PROTO_TODAY, status: '접수대기', via: via, owner: '', action: null, files: [], result: '', history: [] };
                pushHist(rec, '접수', '의견 접수 — ' + via + ' 경로');
                S.VOICES.unshift(rec);
                S.page = 1; PG.opnGo('voice', 'list', null);
                E.notify('의견 접수 알림 — "' + title + '" (' + via + ' 접수, 의견청취 담당)');
                V.toast('의견이 등록되었습니다' + (via === '오프라인' ? ' (담당자 대리 등록)' : ''));
            };

            /* ===== 처리 (2026-11-18 단순화 — 전달-개발-의견청취-조치처리단순화) =====
               조치 진행 / 바로 완료 / 반려. 안전점검·개선조치를 따로 만들지 않는다(개선조치는 위험성평가 소관).
               재난안전과 담당자가 조치 부서·계획을 적고, 끝나면 조치 결과 + 증빙 파일(필수)로 이 의견 안에서 닫는다.
               부서와 주고받는 일은 공문·메신저로 하고, 그 결과(회신 공문·사진)를 파일로 남긴다. */
            const valOf = elId => ((document.getElementById(elId) || {}).value || '').trim();
            /* 라디오 선택 시: 카드 강조 토글 + 인라인 폼 펼침 + 저장 버튼 활성화 */
            PG.opnActSel = radio => {
                document.querySelectorAll('.opn-act-opt').forEach(opt => {
                    const on = opt.getAttribute('data-act') === radio.value;
                    opt.classList.toggle('on', on);
                    const form = opt.querySelector('.opn-act-form'); if (form) form.hidden = !on;
                });
                const btn = document.getElementById('opn-act-save'); if (btn) btn.disabled = false;
            };
            /* 조직도(부서) 선택 콜백 — ORGPICK 'dept' 는 부서명을 준다 */
            const setVal = (elId, v) => { const el = document.getElementById(elId); if (el) el.value = v; };
            PG.opnPickPDept = v => setVal('opn-p-dept', v);
            PG.opnPickQDept = v => setVal('opn-q-dept', v);
            PG.opnPickEDept = v => setVal('opn-e-dept', v);
            const deptField = (fid, inputId, cb, val, ph) => '<span class="orgpick-field" id="' + fid + '" style="display:flex; flex-direction:column; gap:6px;">' +
                '<span style="display:flex; gap:6px; align-items:center;"><input id="' + inputId + '" type="text" readonly placeholder="' + (ph || '조직도에서 선택') + '" value="' + V.esc(val || '') + '" style="flex:1; min-width:0;">' +
                '<button type="button" class="btn btn-sm btn-outline" onclick="ORGPICK.toggle(\'' + fid + '\',\'dept\',\'' + cb + '\')">조직도</button></span></span>';

            /* ── 증빙 파일 — 공용 업로드 칸(일반 증빙 프로필). 고른 파일은 창이 닫힐 때까지 S.pickFiles 에 둔다 ── */
            const fmtSize = n => !n ? '' : n >= 1048576 ? (n / 1048576).toFixed(1) + 'MB' : Math.max(1, Math.round(n / 1024)) + 'KB';
            const pickedHtml = () => (S.pickFiles || []).length
                ? (S.pickFiles || []).map((f, i) => '<span class="att-chip">' + V.esc(f.name) + ' <span class="att-sub">' + fmtSize(f.size) + '</span><button type="button" class="att-chip-x" onclick="PG.opnFileRm(' + i + ')" aria-label="' + V.esc(f.name) + ' 빼기">&times;</button></span>').join('')
                : '<span class="opn-muted" style="font-size:var(--fs-12);">올린 파일이 없습니다</span>';
            const drawPicked = () => { const el = document.getElementById('opn-files-list'); if (el) el.innerHTML = pickedHtml(); };
            PG.opnFilesPicked = items => {
                const max = (V.FILE_LIMITS && V.FILE_LIMITS.maxCount) || 10;
                const all = (S.pickFiles || []).concat(items || []);
                if (all.length > max) V.toast('파일은 최대 ' + max + '개까지 올립니다');
                S.pickFiles = all.slice(0, max); drawPicked();
            };
            PG.opnFileRm = i => { (S.pickFiles || []).splice(i, 1); drawPicked(); };
            const fileDrop = label => V.uploadDrop('<div class="dz-title">' + label + '</div>', null, { pick: 'PG.opnFilesPicked', multiple: true, hint: true, profile: 'general' }) +
                '<div id="opn-files-list" style="display:flex; flex-wrap:wrap; gap:6px; margin-top:6px;">' + pickedHtml() + '</div>';
            /* 올린 파일 내려받기 — key 로 파일 묶음을 찾는다(v:의견 · h:의견:이력 · c:점검결과지:문항) */
            function filesOf(key) {
                const p = String(key || '').split(':');
                if (p[0] === 'v') { const o = find(p[1]); return o && o.files; }
                if (p[0] === 'h') { const o = find(p[1]); const h = o && (o.history || [])[+p[2]]; return h && h.files; }
                if (p[0] === 'c') { const c = S.COUNCIL.checklists.find(x => x.id === p[1]); const it = c && c.items[+p[2]]; return it && it.action && it.action.files; }
                return null;
            }
            PG.opnDl = (key, j) => {
                const f = (filesOf(key) || [])[j]; if (!f) return;
                if (!f.file) { V.notReady('예시 파일 내려받기', '문서관리 연계'); return; }
                const u = URL.createObjectURL(f.file); const a = document.createElement('a');
                a.href = u; a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000);
            };
            const fileLinks = (files, key) => (files || []).length
                ? '<div style="display:flex; flex-wrap:wrap; gap:6px;">' + files.map((f, j) => '<button type="button" class="btn btn-sm btn-outline" onclick="PG.opnDl(\'' + key + '\',' + j + ')">' + V.esc(f.name) + (f.size ? ' <span class="opn-muted">' + fmtSize(f.size) + '</span>' : '') + '</button>').join('') + '</div>'
                : '<span class="opn-muted">-</span>';
            /* 조치 결과 입력 칸(결과·완료일·증빙) — 바로 완료·조치 완료·미흡 문항 완료 공용 */
            const doneFieldsHtml = (pre, resultVal) =>
                '<label class="opn-inl-full">조치 결과 <span class="req">*</span><textarea id="' + pre + '-result" placeholder="무엇을 언제 어떻게 조치했는지 입력하세요">' + V.esc(resultVal || '') + '</textarea></label>' +
                '<div class="opn-inl-grid"><label><span>완료일 <span class="req">*</span></span><input type="date" id="' + pre + '-date" max="' + PROTO_TODAY + '" value="' + PROTO_TODAY + '"></label></div>' +
                '<div class="opn-inl-full"><div class="opn-flabel" style="margin-bottom:6px;">증빙 파일 <span class="req">*</span> <span class="opn-muted" style="font-weight:400;">부서 회신 공문 · 조치 전후 사진 · 점검 기록 등</span></div>' +
                fileDrop('증빙 파일을 끌어다 놓거나 눌러서 선택하세요') + '</div>';
            /* 검사 — 통과하면 {result, date, files} */
            function readDone(pre) {
                const result = valOf(pre + '-result');
                const date = valOf(pre + '-date');
                const files = (S.pickFiles || []).slice();
                if (!result) { V.toast('조치 결과를 입력하세요'); return null; }
                if (!date || date > PROTO_TODAY) { V.toast('완료일은 오늘 이전으로 정하세요'); return null; }
                if (!files.length) { V.toast('증빙 파일을 1개 이상 올리세요'); return null; }
                return { result: result, date: date, files: files };
            }
            function finishVoice(o, d) {
                o.status = '완료'; o.result = d.result; o.completedAt = d.date; o.completedBy = actorName(); o.files = d.files;
                if (o.action) { o.action.doneAt = d.date; }
                pushHist(o, '완료', d.result + ' · 증빙 ' + d.files.length + '건');
                o.history[o.history.length - 1].files = d.files;
                S.pickFiles = [];
                E.notify('의견 처리 결과 회신 — "' + o.title + '" (' + o.author + ')');
            }
            const notifyDept = (o, dept) => E.notify('조치 부서 지정 안내 — "' + o.title + '" (' + dept + ' · 조치 결과는 재난안전과에 회신)');

            PG.opnActSave = id => {
                if (gate(canProcess(), MSG_PROC)) return;
                const o = find(id); if (!o) return;
                if (o.status !== '접수대기') { V.toast('접수대기 상태에서만 처리 방법을 정합니다'); return; }
                const act = (document.querySelector('input[name=opn-act]:checked') || {}).value;
                if (!act) { V.toast('처리 방법을 선택하세요'); return; }
                if (act === 'plan') {
                    const dept = valOf('opn-p-dept'), plan = valOf('opn-p-plan'), due = valOf('opn-p-due');
                    if (!dept || !V.deptIdOf(dept)) { V.toast('조치 부서를 조직도에서 고르세요'); return; }
                    if (!plan) { V.toast('조치 계획을 입력하세요'); return; }
                    if (due && due < PROTO_TODAY) { V.toast('조치 예정일은 오늘 이후로 정하세요'); return; }
                    o.status = '조치중'; o.owner = dept;
                    o.action = { deptId: V.deptIdOf(dept), dept: dept, plan: plan, due: due, startedAt: PROTO_TODAY, startedBy: actorName() };
                    pushHist(o, '조치 진행', '조치 부서 ' + dept + ' · ' + plan + (due ? ' · 예정 ' + due : ''));
                    notifyDept(o, dept);
                    render(); V.toast('조치 진행으로 저장했습니다 — 끝나면 결과와 증빙 파일로 완료합니다');
                } else if (act === 'done') {
                    const dept = valOf('opn-q-dept');
                    if (dept && !V.deptIdOf(dept)) { V.toast('조치 부서를 조직도에서 다시 고르세요'); return; }
                    const d = readDone('opn-q'); if (!d) return;
                    if (dept) { o.owner = dept; o.action = { deptId: V.deptIdOf(dept), dept: dept, plan: '', due: '', startedAt: d.date, startedBy: actorName() }; }
                    finishVoice(o, d);
                    render(); V.toast('완료 처리되었습니다 — 작성자에게 결과 회신');
                } else if (act === 'reject') {
                    const reason = valOf('opn-r-reason');
                    if (!reason) { V.toast('반려 사유를 입력하세요'); return; }
                    if (!window.confirm('반려 처리하시겠습니까? 되돌리려면 재처리해야 합니다.')) return;
                    o.status = '반려'; o.rejectReason = reason;
                    pushHist(o, '반려', reason);
                    E.notify('의견 반려 안내 — "' + o.title + '" (' + o.author + ') · 사유: ' + reason);
                    render(); V.toast('반려 처리되었습니다 — 작성자에게 사유 안내');
                }
            };
            /* 조치 완료 — 조치중 건. 결과 + 증빙 파일(필수) */
            PG.opnDone = id => {
                if (gate(canProcess(), MSG_PROC)) return;
                const o = find(id); if (!o || o.status !== '조치중') return;
                S.pickFiles = [];
                V.openModal('조치 완료 — ' + V.esc(o.title),
                    '<div class="preset-form-grid" style="margin-bottom:12px;"><span class="k">조치 부서</span><div>' + V.esc((o.action && o.action.dept) || o.owner || '-') + '</div>' +
                    '<span class="k">조치 계획</span><div>' + V.esc((o.action && o.action.plan) || '-') + '</div></div>' +
                    '<div class="opn-act-form">' + doneFieldsHtml('opn-d') + '</div>',
                    '<button class="btn btn-secondary" onclick="DYV2.closeModal()">취소</button><button class="btn btn-primary" id="opn-done-save">조치 완료</button>');
                document.getElementById('opn-done-save').addEventListener('click', () => {
                    if (gate(canProcess(), MSG_PROC)) return;
                    const d = readDone('opn-d'); if (!d) return;
                    finishVoice(o, d);
                    V.closeModal(); render(); V.toast('완료 처리되었습니다 — 작성자에게 결과 회신');
                });
            };
            PG.opnComplete = PG.opnDone;  /* 옛 진입점 — 같은 판정 */
            /* 계획 수정 — 조치 부서·계획·예정일. 바꾸기 전 값은 이력에 남는다 */
            PG.opnPlanEdit = id => {
                if (gate(canProcess(), MSG_PROC)) return;
                const o = find(id); if (!o || o.status !== '조치중') return;
                const a = o.action || {};
                V.openModal('계획 수정 — ' + V.esc(o.title),
                    '<div class="opn-act-form"><div class="opn-inl-grid">' +
                    '<label><span>조치 부서 <span class="req">*</span></span>' + deptField('opn-e-deptfield', 'opn-e-dept', 'PG.opnPickEDept', a.dept || o.owner) + '</label>' +
                    '<label>조치 예정일<input type="date" id="opn-e-due" min="' + PROTO_TODAY + '" value="' + (a.due || '') + '"></label></div>' +
                    '<label class="opn-inl-full">조치 계획 <span class="req">*</span><textarea id="opn-e-plan">' + V.esc(a.plan || '') + '</textarea></label></div>',
                    '<button class="btn btn-secondary" onclick="DYV2.closeModal()">취소</button><button class="btn btn-primary" id="opn-plan-save">저장</button>');
                document.getElementById('opn-plan-save').addEventListener('click', () => {
                    if (gate(canProcess(), MSG_PROC)) return;
                    const dept = valOf('opn-e-dept'), plan = valOf('opn-e-plan'), due = valOf('opn-e-due');
                    if (!dept || !V.deptIdOf(dept)) { V.toast('조치 부서를 조직도에서 고르세요'); return; }
                    if (!plan) { V.toast('조치 계획을 입력하세요'); return; }
                    if (due && due < PROTO_TODAY && due !== a.due) { V.toast('조치 예정일은 오늘 이후로 정하세요'); return; }
                    const before = '이전: ' + (a.dept || '-') + ' · ' + (a.plan || '-') + (a.due ? ' · 예정 ' + a.due : '');
                    const moved = dept !== a.dept;
                    o.action = Object.assign({}, a, { deptId: V.deptIdOf(dept), dept: dept, plan: plan, due: due });
                    o.owner = dept;
                    pushHist(o, '계획 수정', '조치 부서 ' + dept + ' · ' + plan + (due ? ' · 예정 ' + due : '') + ' (' + before + ')');
                    if (moved) notifyDept(o, dept);
                    V.closeModal(); render(); V.toast('조치 계획을 고쳤습니다' + (moved ? ' — ' + dept + '에 안내 알림' : ''));
                });
            };
            /* 경과 추가 — 중간에 받은 회신·사진을 남기는 자리(파일 선택) */
            PG.opnProgress = id => {
                if (gate(canProcess(), MSG_PROC)) return;
                const o = find(id); if (!o || o.status !== '조치중') return;
                S.pickFiles = [];
                V.openModal('경과 추가 — ' + V.esc(o.title),
                    '<div class="opn-act-form"><label class="opn-inl-full">경과 내용 <span class="req">*</span><textarea id="opn-prog" placeholder="진행 상황을 입력하세요"></textarea></label>' +
                    '<div class="opn-inl-full"><div class="opn-flabel" style="margin-bottom:6px;">파일 <span class="opn-muted" style="font-weight:400;">(선택)</span></div>' + fileDrop('받은 회신·사진이 있으면 끌어다 놓거나 눌러서 선택하세요') + '</div></div>',
                    '<button class="btn btn-secondary" onclick="DYV2.closeModal()">취소</button><button class="btn btn-primary" id="opn-prog-save">추가</button>');
                document.getElementById('opn-prog-save').addEventListener('click', () => {
                    const t = valOf('opn-prog');
                    if (!t) { V.toast('경과 내용을 입력하세요'); return; }
                    const files = (S.pickFiles || []).slice();
                    pushHist(o, '경과', t + (files.length ? ' · 파일 ' + files.length + '건' : ''));
                    if (files.length) o.history[o.history.length - 1].files = files;
                    S.pickFiles = [];
                    V.closeModal(); render(); V.toast('경과가 추가되었습니다');
                });
            };
            /* 재처리 — 완료/반려를 접수대기로 되돌림. 지난 계획·결과·파일은 이력에 남는다 */
            PG.opnReopen = id => {
                if (gate(canProcess(), MSG_PROC)) return;
                const o = find(id); if (!o || (o.status !== '완료' && o.status !== '반려')) return;
                if (!window.confirm('처리를 취소하고 접수대기 상태로 되돌리시겠습니까? 지난 처리 내용은 이력에 남습니다.')) return;
                o.status = '접수대기'; o.action = null; o.files = []; o.rejectReason = ''; o.result = ''; o.completedAt = null; o.completedBy = null; o.owner = '';
                pushHist(o, '재처리', '처리를 취소하고 접수대기로 되돌림');
                render(); V.toast('접수대기로 되돌렸습니다');
            };

            /* ===== 위원회 회의록 (목록 클릭 → 상세 페이지) / 협의체 공유 ===== */
            PG.opnMeetingOpen = round => PG.opnGo('committee', 'mdetail', round);
            /* 회의록 작성/편집 — 참석자는 작성 시에만 조직도에서 클릭 즉시 토글 */
            PG.opnMtgFormOpen = round => { if (gate(canManage(), MSG_MANAGE)) return; S.mtgDraft = null; PG.opnGo('committee', 'mform', (round == null ? '__new__' : round)); };
            PG.opnMtgFormCancel = () => { S.mtgDraft = null; PG.opnGo('committee', 'list', null); };
            function attChipsHtml() {
                return (S.mtgDraft && S.mtgDraft.attendees.length) ? S.mtgDraft.attendees.map((a, ix) => '<span class="att-chip">' + V.esc(a.name) + ' <span class="att-sub">' + V.esc(a.dept) + (a.position ? (' ' + V.esc(a.position)) : '') + '</span><button type="button" class="att-chip-x" onclick="PG.opnMtgRemAtt(' + ix + ')" aria-label="참석자 제외">&times;</button></span>').join('') : '<span class="att-empty">아래 조직도에서 참석자를 클릭해 추가하세요.</span>';
            }
            function syncAtt() {
                const chips = document.getElementById('mtg-att-chips'); if (chips) chips.innerHTML = attChipsHtml();
                const cnt = document.getElementById('mtg-att-count'); if (cnt) cnt.textContent = (S.mtgDraft ? S.mtgDraft.attendees.length : 0);
                document.querySelectorAll('.org-inline .otr-member').forEach(b => b.classList.toggle('on', !!(S.mtgDraft && S.mtgDraft.attendees.some(a => a.dept === b.dataset.dept && a.name === b.dataset.name))));
            }
            PG.opnMtgTogAtt = (btn, dept, role, name) => {
                if (!S.mtgDraft) return;
                const i = S.mtgDraft.attendees.findIndex(a => a.dept === dept && a.name === name);
                if (i >= 0) S.mtgDraft.attendees.splice(i, 1); else S.mtgDraft.attendees.push({ dept: dept, position: role, name: name });
                syncAtt();
            };
            PG.opnMtgRemAtt = ix => { if (!S.mtgDraft) return; S.mtgDraft.attendees.splice(ix, 1); syncAtt(); };
            /* 의결사항 — 세부 방침(goalEditRow)과 동일한 행 추가/삭제 패턴, 저장 시점에 DOM에서 직접 수집 */
            const decisionRow = val => '<div class="goal-row"><input type="text" class="mf-decision" value="' + V.esc(val) + '" placeholder="의결사항을 입력하세요"><button type="button" class="goal-del" onclick="this.closest(\'.goal-row\').remove()" aria-label="삭제">×</button></div>';
            PG.opnMtgDecisionAdd = () => { const l = document.getElementById('mf-decisions'); if (!l) return; l.insertAdjacentHTML('beforeend', decisionRow('')); const ii = l.querySelectorAll('input'); if (ii.length) ii[ii.length - 1].focus(); };
            PG.opnMtgFormSave = () => {
                if (gate(canManage(), MSG_MANAGE)) return;
                const round = ((document.getElementById('mf-round') || {}).value || '').trim();
                if (!round) { V.toast('회차를 입력하세요'); return; }
                const editing = S.mtgDraft && S.mtgDraft.key !== '__new__';
                const decisions = Array.prototype.slice.call(document.querySelectorAll('#mf-decisions .mf-decision')).map(i => i.value.trim()).filter(Boolean);
                const linkAgenda = !!(document.getElementById('mf-link-agenda') || {}).checked;
                const rec = { round: round, type: (document.getElementById('mf-type') || {}).value || '정기', date: (document.getElementById('mf-date') || {}).value || '-', place: ((document.getElementById('mf-place') || {}).value || '').trim() || '-', attendeeList: (S.mtgDraft ? S.mtgDraft.attendees.slice() : []), agenda: ((document.getElementById('mf-agenda') || {}).value || '').trim() || '-', decisions: decisions, status: '작성' };
                if (editing) { const ix = S.COMMITTEE.meetings.findIndex(x => x.round === S.mtgDraft.key); if (ix >= 0) { rec.status = S.COMMITTEE.meetings[ix].status || '작성'; S.COMMITTEE.meetings[ix] = rec; } else S.COMMITTEE.meetings.unshift(rec); }
                else { S.COMMITTEE.meetings.unshift(rec); }
                S.mtgDraft = null;
                if (linkAgenda && decisions.length) {
                    const due = addDays(rec.date, 30);
                    decisions.forEach(d => S.COMMITTEE.agendaItems.push({ agenda: d, dept: '재난안전과', due: due, status: '진행' }));
                }
                PG.opnGo('committee', 'mdetail', rec.round);
                V.toast('회의록이 ' + (editing ? '수정' : '작성') + '되었습니다' + (linkAgenda && decisions.length ? ' — 의결사항 ' + decisions.length + '건이 안건 부서이행 현황에 등록되었습니다' : ''));
            };
            PG.opnMtgConfirm = round => {
                if (gate(canManage(), MSG_MANAGE)) return;
                const mt = (S.COMMITTEE.meetings || []).find(x => x.round === round); if (!mt) return;
                if (!window.confirm('이 회의록을 확정하시겠습니까? 확정 후에는 편집할 수 없습니다.')) return;
                mt.status = '확정'; render(); V.toast('회의록이 확정되었습니다');
            };

            /* ===== 위원 구성 / 안건 부서이행 / 협의체 운영 — 관리(CRUD) ===== */
            function memberModal(scope, i) {
                if (gate(canManage(), MSG_MANAGE)) return;
                const isCouncil = scope === 'council';
                const list = isCouncil ? S.COUNCIL.members : S.COMMITTEE.members;
                const ex = i >= 0 ? list[i] : null;
                const roles = isCouncil ? ['협의체 의장', '도급인 측', '수급인 측', '근로자대표', '기타'] : ['위원장(사용자대표)', '사용자위원', '근로자대표', '근로자위원', '간사'];
                const roleOpts = roles.map(rr => '<option' + (ex && ex.role === rr ? ' selected' : '') + '>' + rr + '</option>').join('');
                const memOrgVal = ex ? (ex.dept + ' · ' + ex.position + ' / ' + ex.name) : '';
                V.openModal((ex ? '위원 수정' : '위원 추가') + ' — ' + (isCouncil ? '안전보건 협의체' : '산업안전보건위원회'),
                    '<div class="preset-form-grid">' +
                    '<span class="k">구분</span><select id="mem-role">' + roleOpts + '</select>' +
                    '<span class="k">위원(조직도)</span><div class="orgpick-field"><div style="display:flex; gap:8px; align-items:center;"><input id="mem-org" type="text" readonly value="' + V.esc(memOrgVal) + '" placeholder="조직도에서 위원을 선택하세요" style="flex:1;"><button type="button" class="btn btn-sm btn-outline" onclick="EDOC.openOrgTree(\'mem-org\')">조직도</button></div></div>' +
                    '</div>' +
                    '<p style="font-size:var(--fs-12); color:var(--text-gray); margin:10px 0 0;">조직도에서 위원을 선택하면 부서·직책·성명이 자동 입력됩니다.</p>',
                    '<button class="btn btn-secondary" onclick="DYV2.closeModal()">취소</button><button class="btn btn-primary" id="mem-save">저장</button>');
                document.getElementById('mem-save').addEventListener('click', () => {
                    const picked = ((document.getElementById('mem-org') || {}).value || '').trim();
                    if (!picked) { V.toast('조직도에서 위원을 선택하세요'); return; }
                    const parts = picked.split(' · ');
                    const rest = (parts[1] || '').split(' / ');
                    const dept = (parts[0] || '').trim() || '-';
                    const position = (rest[0] || '').trim() || '-';
                    const name = (rest[1] || '').trim();
                    if (!name) { V.toast('조직도에서 위원을 선택하세요'); return; }
                    const rec = { role: (document.getElementById('mem-role') || {}).value, dept: dept, position: position, name: name };
                    if (ex) list[i] = rec; else list.push(rec);
                    V.closeModal(); render(); V.toast('위원이 ' + (ex ? '수정' : '추가') + '되었습니다');
                    if (!isCouncil) { const emp = list.filter(m => /근로자/.test(m.role)).length, usr = list.filter(m => /사용자|위원장/.test(m.role)).length; if (emp !== usr) setTimeout(() => V.toast('참고: 근로자(' + emp + ')·사용자(' + usr + ') 위원 수가 다릅니다 (산안법 §24 노사 동수 권고)'), 900); }
                });
            }
            PG.opnMemberAdd = scope => memberModal(scope, -1);
            PG.opnMemberEdit = (scope, i) => memberModal(scope, i);
            PG.opnMemberDel = (scope, i) => { if (gate(canManage(), MSG_MANAGE)) return; const list = scope === 'council' ? S.COUNCIL.members : S.COMMITTEE.members; if (!window.confirm('이 위원을 삭제하시겠습니까?')) return; list.splice(i, 1); render(); V.toast('위원이 삭제되었습니다'); };
            function agendaModal(i) {
                if (gate(canManage(), MSG_MANAGE)) return;
                const list = S.COMMITTEE.agendaItems; const ex = i >= 0 ? list[i] : null;
                const stOpts = ['진행', '완료', '지연'].map(s => '<option' + (ex && ex.status === s ? ' selected' : '') + '>' + s + '</option>').join('');
                V.openModal((ex ? '안건 이행 수정' : '안건 추가') + ' — 산업안전보건위원회',
                    '<div class="preset-form-grid">' +
                    '<span class="k">의결 안건</span><input id="ag-agenda" type="text" value="' + V.esc(ex ? ex.agenda : '') + '" placeholder="위원회 의결 안건">' +
                    '<span class="k">담당부서(조직도)</span><div class="orgpick-field"><div style="display:flex; gap:8px; align-items:center;"><input id="ag-dept" type="text" readonly value="' + V.esc(ex ? ex.dept : '') + '" placeholder="조직도에서 담당부서를 선택하세요" style="flex:1;"><button type="button" class="btn btn-sm btn-outline" onclick="EDOC.openOrgTree(\'ag-dept\')">조직도</button></div></div>' +
                    '<span class="k">이행기한</span><input id="ag-due" type="date" value="' + (ex ? ex.due : '2026-07-31') + '">' +
                    '<span class="k">이행상태</span><select id="ag-status">' + stOpts + '</select></div>' +
                    '<p style="font-size:var(--fs-12); color:var(--text-gray); margin:10px 0 0;">조직도에서 담당자를 선택하면 소속 부서가 담당부서로 지정됩니다.</p>',
                    '<button class="btn btn-secondary" onclick="DYV2.closeModal()">취소</button><button class="btn btn-primary" id="ag-save">저장</button>');
                document.getElementById('ag-save').addEventListener('click', () => {
                    const agenda = ((document.getElementById('ag-agenda') || {}).value || '').trim();
                    if (!agenda) { V.toast('의결 안건을 입력하세요'); return; }
                    const deptRaw = ((document.getElementById('ag-dept') || {}).value || '').trim();
                    if (!deptRaw) { V.toast('조직도에서 담당부서를 선택하세요'); return; }
                    const dept = (deptRaw.split(' · ')[0] || deptRaw).trim();
                    const rec = { agenda: agenda, dept: dept, due: (document.getElementById('ag-due') || {}).value || '-', status: (document.getElementById('ag-status') || {}).value };
                    if (ex) list[i] = rec; else list.push(rec);
                    V.closeModal(); render(); V.toast('안건 이행 현황이 ' + (ex ? '수정' : '추가') + '되었습니다');
                });
            }
            PG.opnAgendaAdd = () => agendaModal(-1);
            PG.opnAgendaEdit = i => agendaModal(i);
            PG.opnAgendaDel = i => { if (gate(canManage(), MSG_MANAGE)) return; if (!window.confirm('이 안건을 삭제하시겠습니까?')) return; S.COMMITTEE.agendaItems.splice(i, 1); render(); V.toast('안건이 삭제되었습니다'); };
            PG.opnCouncilCycle = () => {
                if (gate(canManage(), MSG_MANAGE)) return;
                V.openModal('협의체 운영 주기 변경',
                    '<div class="preset-form-grid"><span class="k">운영 주기</span><select id="co-cycle">' + ['월간', '분기', '반기', '수시'].map(c => '<option' + (S.COUNCIL.cycle === c ? ' selected' : '') + '>' + c + '</option>').join('') + '</select></div>',
                    '<button class="btn btn-secondary" onclick="DYV2.closeModal()">취소</button><button class="btn btn-primary" id="co-cycle-save">저장</button>');
                document.getElementById('co-cycle-save').addEventListener('click', () => { S.COUNCIL.cycle = (document.getElementById('co-cycle') || {}).value; V.closeModal(); render(); V.toast('운영 주기가 변경되었습니다'); });
            };

            /* ===== 협의체 운영 결과 기록 — 단일 모달 CRUD (라이트, 회의록만큼 무겁게 만들지 않음) ===== */
            function councilResultModal(i) {
                if (gate(canManage(), MSG_MANAGE)) return;
                const list = S.COUNCIL.results || (S.COUNCIL.results = []);
                const ex = i >= 0 ? list[i] : null;
                const stOpts = ['진행중', '완료'].map(s => '<option' + (ex && ex.status === s ? ' selected' : '') + '>' + s + '</option>').join('');
                V.openModal((ex ? '운영 결과 수정' : '운영 결과 등록') + ' — 안전보건 협의체',
                    '<div class="preset-form-grid">' +
                    '<span class="k">회차</span><input id="cr-round" type="text" value="' + V.esc(ex ? ex.round : '') + '" placeholder="예: 2026-07">' +
                    '<span class="k">일자</span><input id="cr-date" type="date" value="' + (ex ? ex.date : '2026-06-30') + '">' +
                    '<span class="k">참석·논의 내용</span><textarea id="cr-content" placeholder="참석 현황 및 논의 내용을 입력하세요">' + V.esc(ex ? ex.content : '') + '</textarea>' +
                    '<span class="k">결과 요약</span><textarea id="cr-result" placeholder="협의 결과를 입력하세요">' + V.esc(ex ? ex.result : '') + '</textarea>' +
                    '<span class="k">상태</span><select id="cr-status">' + stOpts + '</select>' +
                    '</div>',
                    '<button class="btn btn-secondary" onclick="DYV2.closeModal()">취소</button><button class="btn btn-primary" id="cr-save">저장</button>');
                document.getElementById('cr-save').addEventListener('click', () => {
                    const round = ((document.getElementById('cr-round') || {}).value || '').trim();
                    if (!round) { V.toast('회차를 입력하세요'); return; }
                    const rec = { round: round, date: (document.getElementById('cr-date') || {}).value || '-', content: ((document.getElementById('cr-content') || {}).value || '').trim(), result: ((document.getElementById('cr-result') || {}).value || '').trim(), status: (document.getElementById('cr-status') || {}).value };
                    if (ex) list[i] = rec; else list.unshift(rec);
                    V.closeModal(); render(); V.toast('협의체 운영 결과가 ' + (ex ? '수정' : '등록') + '되었습니다');
                });
            }
            PG.opnResultAdd = () => councilResultModal(-1);
            PG.opnResultEdit = i => councilResultModal(i);
            PG.opnResultDel = i => { if (gate(canManage(), MSG_MANAGE)) return; if (!window.confirm('이 운영 결과를 삭제하시겠습니까?')) return; S.COUNCIL.results.splice(i, 1); render(); V.toast('운영 결과가 삭제되었습니다'); };

            /* ===== 점검결과지 (협의체 점검표) — 생성·수정·조회(상세)·삭제 + 온나라 결재 + PDF ===== */
            function opnChkModal(ex) {
                if (gate(canManage(), MSG_MANAGE)) return;
                const isEdit = !!ex;
                /* 문항별 담당부서 선택 콜백 — ORGPICK 은 전역 함수 경로 문자열을 부르므로 문항마다 진입점을 둔다 */
                CHK_QS.forEach((q, i) => { PG['opnChkOwnerPick' + i] = name => { const el = document.getElementById('opn-chk-owner-' + i); if (el) el.value = name; }; });
                const catOpts = CHK_CATS.map(c => '<option' + (ex && ex.cat === c ? ' selected' : '') + '>' + c + '</option>').join('');
                const itemsHtml = CHK_QS.map((q, i) => {
                    const saved = (ex && ex.items[i]) ? ex.items[i].r : '확인';
                    const savedOwner = (ex && ex.items[i] && ex.items[i].owner) || '';
                    const savedPlan = (ex && ex.items[i] && (ex.items[i].plan || (ex.items[i].action && ex.items[i].action.plan))) || '';
                    return '<div class="opn-chk-row" style="flex-direction:column; align-items:stretch; gap:8px;">' +
                        '<div style="display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap;">' +
                        '<div class="opn-chk-q">' + (i + 1) + '. ' + q + '</div><div class="opn-chk-opts">' +
                        ['확인', '미흡', '해당없음'].map(r => '<label><input type="radio" name="opn-chk-' + i + '" value="' + r + '" onchange="PG.opnChkToggleFix(' + i + ',this.value)"' + (r === saved ? ' checked' : '') + '> ' + r + '</label>').join('') + '</div></div>' +
                        '<div id="opn-chk-fix-' + i + '" style="display:' + (saved === '미흡' ? 'flex' : 'none') + '; align-items:flex-start; gap:8px; padding-top:8px; border-top:1px dashed var(--gray-200); flex-wrap:wrap;">' +
                        '<span style="font-size:var(--fs-12); color:var(--text-gray);">조치 부서</span>' +
                        /* 담당부서는 공용 조직도(ORGPICK)에서 고른다 — 종전에는 화면이 자체 부서 4개를
                           박아 두고 드롭다운으로 골랐다(CLAUDE.md §3 위반 · 기획확인 4차 «부서 선택», 2026-10-06) */
                        '<span class="orgpick-field" id="opn-chk-ownerfield-' + i + '" style="display:inline-flex;flex-direction:column;gap:6px;flex:0 1 auto;min-width:0;">' +
                            '<span style="display:inline-flex;gap:6px;align-items:center;">' +
                                '<input id="opn-chk-owner-' + i + '" type="text" class="opn-filter" readonly placeholder="조직도에서 선택" value="' + savedOwner + '">' +
                                '<button type="button" class="btn btn-sm btn-outline" onclick="ORGPICK.toggle(\'opn-chk-ownerfield-' + i + '\',\'dept\',\'PG.opnChkOwnerPick' + i + '\')">조직도</button>' +
                            '</span></span>' +
                        '<span style="font-size:var(--fs-12); color:var(--text-gray);">조치 계획</span>' +
                        '<input id="opn-chk-plan-' + i + '" type="text" class="opn-filter" style="flex:1 1 220px; min-width:0;" placeholder="무엇을 어떻게 고칠지" value="' + V.esc(savedPlan) + '">' +
                        '</div>' +
                        '</div>';
                }).join('');
                V.openModal((isEdit ? '점검결과지 수정' : '점검결과지 생성') + ' — 의견청취·협의체 점검표',
                    '<div class="preset-form-grid"><span class="k">점검 구분</span><select id="opn-chk-cat">' + catOpts + '</select>' +
                    '<span class="k">점검일</span><input id="opn-chk-date" type="date" value="' + (ex ? ex.date : '2026-06-30') + '"></div>' +
                    '<div style="margin-top:12px; font-size:var(--fs-12); color:var(--text-gray);">문항별로 확인 / 미흡 / 해당없음을 선택하세요. 미흡을 고르면 조치 부서와 조치 계획을 적습니다. 조치가 끝나면 이 점검결과지 상세의 [미흡 문항 조치 완료]에서 결과와 증빙 파일로 닫습니다.</div>' +
                    '<div style="margin-top:10px; display:flex; flex-direction:column; gap:8px;">' + itemsHtml + '</div>',
                    '<button class="btn btn-secondary" onclick="DYV2.closeModal()">취소</button><button class="btn btn-primary" id="opn-chk-save">' + (isEdit ? '수정 저장' : '점검결과지 등록') + '</button>');
                document.getElementById('opn-chk-save').addEventListener('click', () => {
                    const cat = (document.getElementById('opn-chk-cat') || {}).value;
                    const date = (document.getElementById('opn-chk-date') || {}).value || '2026-06-30';
                    const newItems = CHK_QS.map((q, i) => {
                        const r = (document.querySelector('input[name=opn-chk-' + i + ']:checked') || {}).value || '확인';
                        const it = { q: q, r: r };
                        if (r === '미흡') {
                            it.owner = (document.getElementById('opn-chk-owner-' + i) || {}).value || '';
                            it.plan = ((document.getElementById('opn-chk-plan-' + i) || {}).value || '').trim();
                        }
                        return it;
                    });
                    const unfit = newItems.filter(x => x.r === '미흡').length;
                    const noOwner = newItems.findIndex(x => x.r === '미흡' && (!x.owner || !V.deptIdOf(x.owner)));
                    if (noOwner !== -1) { V.toast((noOwner + 1) + '번 문항(미흡)의 조치 부서를 조직도에서 고르세요'); return; }
                    const noPlan = newItems.findIndex(x => x.r === '미흡' && !x.plan);
                    if (noPlan !== -1) { V.toast((noPlan + 1) + '번 문항(미흡)의 조치 계획을 입력하세요'); return; }
                    /* 조치를 완료한 문항은 미흡·조치 부서를 바꿀 수 없다(OPN-11) — 올린 결과·증빙이 소리 없이 사라지지 않게 */
                    if (isEdit) {
                        for (let i = 0; i < newItems.length; i++) {
                            const old = ex.items[i] && ex.items[i].action;
                            if (!old || old.state !== 'DONE') continue;
                            if (newItems[i].r !== '미흡' || newItems[i].owner !== old.dept) { V.toast((i + 1) + '번 문항은 조치를 완료해 미흡·조치 부서를 바꿀 수 없습니다'); return; }
                        }
                    }
                    /* 미흡 문항은 개선조치를 만들지 않는다(개선조치는 위험성평가 소관) — 조치 부서·계획을 문항에 두고 여기서 닫는다 */
                    let asked = 0;
                    newItems.forEach((it, i) => {
                        if (it.r !== '미흡') return;
                        const prev = isEdit && ex.items[i] ? ex.items[i] : null;
                        const old = prev && prev.action;
                        if (prev && prev.note) it.note = prev.note;
                        if (old && old.state === 'DONE') { it.action = old; it.plan = old.plan; return; }
                        it.action = { deptId: V.deptIdOf(it.owner), dept: it.owner, plan: it.plan, state: 'OPEN', result: '', doneAt: '', doneBy: '', files: [] };
                        if (!old || old.dept !== it.owner) { asked++; E.notify('조치 부서 지정 안내 — 점검결과지 ' + (i + 1) + '번 문항 (' + it.owner + ' · 조치 결과는 재난안전과에 회신)'); }
                    });
                    if (isEdit) {
                        ex.cat = cat; ex.date = date; ex.items = newItems; ex.result = unfit ? '미흡' : '적합';
                        V.closeModal(); render(); V.toast('점검결과지가 수정되었습니다' + (asked ? ' — 조치 부서 안내 ' + asked + '건' : ''));
                    } else {
                        S.COUNCIL.checklists.unshift({ id: 'CHK-' + String(nextNum(S.COUNCIL.checklists)).padStart(2, '0'), cat: cat, date: date, inspector: actorName(), result: unfit ? '미흡' : '적합', appr: '미상신', items: newItems });
                        V.closeModal(); render(); V.toast('점검결과지가 등록되었습니다' + (unfit ? ' — 미흡 ' + unfit + '건 조치중' : ''));
                    }
                });
            }
            /* 미흡 문항 조치 완료 — 끝나지 않은 문항을 골라 결과 + 증빙 파일로 한 번에 닫는다(한 회신 공문으로 여러 문항이 끝나는 경우).
               점검결과지 결재 상태와 별개로 진행한다. */
            PG.opnChkFixDone = id => {
                if (gate(canManage(), MSG_MANAGE)) return;
                const c = S.COUNCIL.checklists.find(x => x.id === id); if (!c) return;
                const open = c.items.map((it, i) => ({ it: it, i: i })).filter(x => x.it.r === '미흡' && x.it.action && x.it.action.state !== 'DONE');
                if (!open.length) { V.toast('조치중인 미흡 문항이 없습니다'); return; }
                S.pickFiles = [];
                V.openModal('미흡 문항 조치 완료 — ' + V.esc(c.id),
                    '<div class="opn-flabel" style="margin-bottom:6px;">완료할 문항 <span class="req">*</span></div>' +
                    '<div style="display:flex; flex-direction:column; gap:6px; margin-bottom:12px;">' + open.map(x =>
                        '<label style="display:flex; gap:8px; align-items:flex-start;"><input type="checkbox" class="opn-fix-ck" value="' + x.i + '"' + (open.length === 1 ? ' checked' : '') + '><span><b>' + (x.i + 1) + '. ' + V.esc(x.it.q) + '</b><br><span class="opn-muted" style="font-size:var(--fs-12);">' + V.esc(x.it.action.dept || '-') + ' · ' + V.esc(x.it.action.plan || '-') + '</span></span></label>').join('') + '</div>' +
                    '<div class="opn-act-form">' + doneFieldsHtml('opn-cf') + '</div>',
                    '<button class="btn btn-secondary" onclick="DYV2.closeModal()">취소</button><button class="btn btn-primary" id="opn-cf-save">조치 완료</button>');
                document.getElementById('opn-cf-save').addEventListener('click', () => {
                    if (gate(canManage(), MSG_MANAGE)) return;
                    const picked = Array.prototype.slice.call(document.querySelectorAll('.opn-fix-ck:checked')).map(el => +el.value);
                    if (!picked.length) { V.toast('완료할 문항을 고르세요'); return; }
                    const d = readDone('opn-cf'); if (!d) return;
                    picked.forEach(i => { const a = c.items[i].action; a.state = 'DONE'; a.result = d.result; a.doneAt = d.date; a.doneBy = actorName(); a.files = d.files.slice(); });
                    S.pickFiles = [];
                    V.closeModal(); render(); V.toast('미흡 문항 ' + picked.length + '건 조치 완료');
                });
            };
            PG.opnChkToggleFix = (i, val) => { const el = document.getElementById('opn-chk-fix-' + i); if (el) el.style.display = val === '미흡' ? 'flex' : 'none'; };
            PG.opnChkNew = () => opnChkModal(null);
            PG.opnChkEdit = id => {
                const c = S.COUNCIL.checklists.find(x => x.id === id); if (!c) return;
                if (c.appr === '결재중' || c.appr === '승인완료') { V.toast('결재중·승인완료된 점검결과지는 수정할 수 없습니다'); return; }
                opnChkModal(c);
            };
            PG.opnChkOpen = id => PG.opnGo('council', 'cdetail', id);
            PG.opnChkDel = id => {
                if (gate(canManage(), MSG_MANAGE)) return;
                const c = S.COUNCIL.checklists.find(x => x.id === id); if (!c) return;
                if (c.appr === '결재중' || c.appr === '승인완료') { V.toast('결재중·승인완료된 점검결과지는 삭제할 수 없습니다'); return; }
                if (!window.confirm('이 점검결과지를 삭제하시겠습니까? 삭제 후 되돌릴 수 없습니다.')) return;
                S.COUNCIL.checklists = S.COUNCIL.checklists.filter(x => x.id !== id); PG.opnGo('council', 'list', null); V.toast('점검결과지가 삭제되었습니다');
            };
            /* 상신 전에 **결재선을 지정한다** — 종전에는 누르는 즉시 결재중이 됐다. */
            PG.opnChkOnnara = id => {
                if (gate(canManage(), MSG_MANAGE)) return;
                const c = S.COUNCIL.checklists.find(x => x.id === id); if (!c) return;
                apprSubmit('의견청취 점검결과지 ' + id, snap => {
                    c.appr = '결재중';
                    c.apprAt = (c.date || V.today()) + ' 14:10';
                    c.approval = snap;
                    c.docNo = E.onnaraPopup('의견청취 점검결과지 ' + id, '', snap);
                    render();
                });
            };
            /* 결재 이력 — **저장된 결재선에서 파생한다.** 종전에는 '중대재해팀장'·'부군수'를
               고정으로 찍었는데 그 사람들은 이 문서의 결재선이 아니었다. */
            PG.opnChkApprHistory = id => {
                const c = S.COUNCIL.checklists.find(x => x.id === id);
                const rows = c ? apprRows(c.appr, c.approval, c.apprAt || ((c.date || V.today()) + ' 14:10')) : [];
                if (c && c.appr === '반려' && c.rejectReason && rows.length > 1) rows[rows.length - 1][3] = c.rejectReason;
                const body = rows.length
                    ? '<div style="overflow-x:auto;"><table class="table-figma"><thead><tr><th>일시</th><th>처리</th><th>처리자</th><th>비고</th></tr></thead><tbody>' +
                      rows.map(r => '<tr><td>' + esc(r[0]) + '</td><td>' + esc(r[1]) + '</td><td>' + esc(r[2]) + '</td><td>' + esc(r[3]) + '</td></tr>').join('') +
                      '</tbody></table></div>' +
                      ((c && c.approval && c.approval.sample) ? '<p style="margin-top:8px;">' + V.sampleChip('지난 점검결과지의 결재선은 예시 값입니다') + '</p>' : '') +
                      '<p class="file-hint" style="margin-top:10px;">결재 완료·반려는 <b>온나라에서 회신</b>됩니다 — 진행 상황은 온나라에서 확인하세요.</p>'
                    : '<div class="v2-empty">결재 이력이 없습니다 — 상신하면 이력이 기록됩니다.</div>';
                V.openModal('온나라 결재 이력' + (c ? ' — ' + c.id + (c.docNo ? ' · ' + c.docNo : '') : ''), body,
                    '<button class="btn btn-primary" onclick="DYV2.closeModal()">확인</button>');
            };
            PG.opnChkPdfDownload = () => V.notReady('PDF 내려받기', '문서 출력 연계');
            PG.opnChkPdfClose = () => V.closeModal();
            /* 문서 미리보기 — polPdfFull 과 동일 패턴(2-4: 미리보기 UI 1패턴 통일). */
            PG.opnChkPdfFull = id => {
                const c = S.COUNCIL.checklists.find(x => x.id === id); if (!c) return;
                V.openModal('점검결과지 ' + c.id + ' 문서 미리보기', chkPdfPaper(c), '', {
                    variant: 'wide',
                    headHtml: '<button class="btn btn-sm btn-outline" onclick="PG.opnChkPdfDownload()">PDF 다운로드</button>',
                });
            };

            /* ===== 페이지별 상단 통계 ===== */
            /* 탭① 의견청취·건의함 — 상태별 카운트 바 (클릭 시 목록 필터, 전체=해제) */
            function voiceCountBar() {
                const VIS = S.VOICES.filter(visible);
                const cnt = st => VIS.filter(o => o.status === st).length;
                const segs = [
                    ['', '전체', VIS.length],
                    ['접수대기', '접수대기', cnt('접수대기')],
                    ['조치중', '조치중', cnt('조치중')],
                    ['완료', '완료', cnt('완료')],
                ];
                return '<div class="opn-countbar">' + segs.map(s =>
                    '<button type="button" class="opn-count' + (S.fstatus === s[0] ? ' is-active' : '') + '" onclick="PG.opnSetStatus(\'' + s[0] + '\')">' +
                    '<span class="opn-count-n">' + s[2] + '</span><span class="opn-count-l">' + s[1] + '</span></button>').join('') + '</div>';
            }
            /* 탭② 위원회 — 미니 지표 */
            function committeeStat() {
                const C = S.COMMITTEE;
                const meetN = (C.meetings || []).length;
                const ag = C.agendaItems || [];
                const agDone = ag.filter(a => a.status === '완료').length;
                const agLate = ag.filter(a => a.status === '지연').length;
                return statboxes([['info', meetN + '회', '올해 회의 개최'], ['success', agDone + '/' + ag.length + '건', '안건 이행'], ['danger', agLate + '건', '이행 지연']]);
            }
            /* 탭③ 협의체·점검표 — 미니 지표 */
            function councilStat() {
                const cl = S.COUNCIL.checklists || [];
                const unfit = cl.filter(c => c.result === '미흡').length;
                const wait = cl.filter(c => c.appr === '결재중').length;
                return statboxes([['info', cl.length + '건', '점검결과지'], ['danger', unfit + '건', '미흡'], ['warning', wait + '건', '결재 대기']]);
            }

            /* ===== 탭1: 의견청취·건의함 목록 ===== */
            function renderVoiceList() {
                let list = S.VOICES.filter(visible);
                if (S.fkw && S.fkw.trim()) { const kw = S.fkw.trim(); list = list.filter(o => (o.title || '').indexOf(kw) !== -1 || (o.author || '').indexOf(kw) !== -1); }
                if (S.fcat) list = list.filter(o => o.cat === S.fcat);
                if (S.fstatus) list = list.filter(o => o.status === S.fstatus);
                if (S.fdept) list = list.filter(o => (o.owner || '미배정') === S.fdept);
                const tot = list.length;
                const pages = Math.max(1, Math.ceil(tot / PER));
                if (S.page > pages) S.page = pages;
                const start = (S.page - 1) * PER;
                const pageRows = list.slice(start, start + PER);
                const kwSearch = '<input type="text" class="opn-filter" style="width:170px;" placeholder="제목, 작성자 검색" value="' + V.esc(S.fkw || '') + '" onchange="PG.opnSetKw(this.value)" onkeydown="if(event.key===\'Enter\')PG.opnSetKw(this.value)">';
                const catFilter = '<select onchange="PG.opnSetCat(this.value)" class="opn-filter" style="margin-left:6px;"><option value="">전체 분류</option>' + CATS.map(c => '<option' + (S.fcat === c ? ' selected' : '') + '>' + c + '</option>').join('') + '</select>';
                const stFilter = '<select onchange="PG.opnSetStatus(this.value)" class="opn-filter" style="margin-left:6px;"><option value="">전체 상태</option>' + ST_ORDER.map(s => '<option' + (S.fstatus === s ? ' selected' : '') + '>' + s + '</option>').join('') + '</select>';
                const deptFilter = '<select onchange="PG.opnSetDept(this.value)" class="opn-filter" style="margin-left:6px;"><option value="">전체 부서</option>' + DEPTS.map(d => '<option' + (S.fdept === d ? ' selected' : '') + '>' + d + '</option>').join('') + '</select>';
                const body = pageRows.length ? pageRows.map(o => '<tr style="cursor:pointer;" onclick="PG.opnOpen(\'' + o.id + '\')"><td>' + catChip(o.cat) + '</td><td><b>' + V.esc(o.title) + '</b>' + '</td><td>' + V.esc(o.author) + '</td><td class="opn-hide-sm">' + (o.owner ? V.esc(o.owner) : '<span class="opn-muted">-</span>') + '</td><td>' + o.date + '</td><td>' + stChip(o.status) + ageNote(o) + '</td></tr>').join('') : '<tr><td colspan="6" style="text-align:center; color:var(--text-gray); padding:30px;">해당 조건의 의견이 없습니다.</td></tr>';
                let pager = '';
                if (tot > 0) {
                    let btns = '';
                    for (let p = 1; p <= pages; p++) btns += '<button class="opn-page-btn' + (p === S.page ? ' is-active' : '') + '" onclick="PG.opnPage(' + p + ')">' + p + '</button>';
                    pager = '<div class="opn-pager"><span class="opn-pager-info">총 ' + tot + '건 중 ' + (start + 1) + '-' + (start + pageRows.length) + '건</span><span class="opn-pager-btns">' + (S.page > 1 ? '<button class="opn-page-btn" onclick="PG.opnPage(' + (S.page - 1) + ')">‹</button>' : '') + btns + (S.page < pages ? '<button class="opn-page-btn" onclick="PG.opnPage(' + (S.page + 1) + ')">›</button>' : '') + '</span></div>';
                }
                const actions = '<span style="display:flex; align-items:center; gap:0; flex-wrap:wrap;">' + kwSearch + catFilter + stFilter + deptFilter + '<button class="btn btn-sm btn-primary" style="margin-left:8px;" onclick="PG.opnNew()">+ 의견 등록</button></span>';
                return sectionCard('의견청취 · 건의함', '<div style="overflow-x:auto;"><table class="table-figma"><thead><tr><th>분류</th><th>제목</th><th>작성자</th><th class="opn-hide-sm">조치 부서</th><th>등록일</th><th>상태</th></tr></thead><tbody>' + body + '</tbody></table></div>' + pager, actions);
            }

            /* ===== 탭1: 의견 등록 폼 (온·오프라인 병행) ===== */
            function renderVoiceForm() {
                const head = '<div class="opn-form-head"><button class="btn btn-sm btn-outline" onclick="PG.opnBack()">‹ 목록</button><h2>의견 등록</h2></div>';
                const writer = sectionCard('등록자 정보',
                    '<div class="opn-form-grid">' +
                    '<div class="opn-field"><label class="opn-flabel">등록 담당자</label><div class="opn-readonly">' + V.esc(actorName()) + '</div></div>' +
                    '<div class="opn-field"><label class="opn-flabel">소속 부서</label><div class="opn-readonly">' + V.esc(me().deptName || '-') + '</div></div>' +
                    '</div>', '');
                const info = sectionCard('의견 정보',
                    '<div class="opn-form-grid">' +
                    '<div class="opn-field"><label class="opn-flabel" for="opn-cat">분류 <span class="req">*</span></label><select id="opn-cat" class="opn-select"><option value="">선택하세요</option>' + CATS.map(c => '<option>' + c + '</option>').join('') + '</select></div>' +
                    '<div class="opn-field"><label class="opn-flabel" for="opn-via">접수경로</label><select id="opn-via" class="opn-select" onchange="PG.opnVia(this.value)"><option value="온라인">온라인(본인 등록)</option>' + (canProcess() ? '<option value="오프라인">오프라인(담당자 대리)</option>' : '') + '</select></div>' +
                    '<div class="opn-field"><label class="opn-flabel" for="opn-author">제출자</label><input id="opn-author" class="opn-input" type="text" value="' + V.esc(actorName()) + '" readonly placeholder="SSO 로그인 사용자 자동 입력"></div>' +
                    '<div class="opn-field"><label class="opn-flabel" for="opn-loc">발생장소</label><input id="opn-loc" class="opn-input" type="text" maxlength="50" placeholder="발생 장소를 입력하세요" oninput="var c=document.getElementById(\'cnt-loc\');if(c)c.textContent=this.value.length+\'/50\';"><div class="opn-counter" id="cnt-loc">0/50</div></div>' +
                    '<div class="opn-field full"><label class="opn-flabel" for="opn-title">제목 <span class="req">*</span></label><input id="opn-title" class="opn-input" type="text" maxlength="50" placeholder="제목을 입력하세요" oninput="var c=document.getElementById(\'cnt-title\');if(c)c.textContent=this.value.length+\'/50\';"><div class="opn-counter" id="cnt-title">0/50</div></div>' +
                    '</div>', '');
                const detail = sectionCard('상세 내용 <span class="req">*</span>',
                    '<div class="opn-field"><textarea id="opn-content" class="opn-textarea" maxlength="500" placeholder="상세 내용을 입력하세요" oninput="var c=document.getElementById(\'cnt-content\');if(c)c.textContent=this.value.length+\'/500\';"></textarea><div class="opn-counter" id="cnt-content">0/500</div></div>' +
                    '<p style="font-size:var(--fs-12); color:var(--text-gray); margin:10px 0 0;">근로자는 온라인으로 직접 등록하며, 오프라인(서면·구두) 접수는 담당자가 대리 등록합니다.</p>', '');
                const CLOUD = '<svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 14.9A7 7 0 1 1 15.7 8h1.8a4.5 4.5 0 0 1 2.5 8.2"/><path d="M12 12v9"/><path d="m16 16-4-4-4 4"/></svg>';
                const photo = sectionCard('사진 첨부',
                    /* 드롭존은 DYV2.uploadDrop() 로만 렌더 — role/tabindex/Enter·Space 활성화 배선(§2). */
                    /* 안내 문구는 이미지 칸 프로필에서 낸다(문구를 화면에 직접 쓰지 않는다 — §2). 칸 안에
                       버튼을 또 두지 않는다 — 칸 전체가 이미 버튼이라 겹친 버튼은 키보드로 두 번 멈춘다. */
                    V.uploadDrop(CLOUD +
                        '<div class="dz-title">첨부할 사진을 여기에 끌어다 놓거나 눌러서 선택하세요</div>',
                        "DYV2.notReady('사진 첨부', '문서관리 연계')", { hint: true, profile: 'image' }), '');
                const bar = '<div class="opn-formbar"><button class="btn btn-outline" onclick="PG.opnBack()">취소</button><button class="btn btn-primary" onclick="PG.opnSave()">등록하기</button></div>';
                return head + writer + info + detail + photo + bar;
            }

            /* ===== 탭1: 상세 — 2:1 레이아웃 + 상태별 처리 카드 (민원처리형) ===== */
            const HIST_DOT = { '접수': 'neutral', '조치 진행': 'warning', '계획 수정': 'neutral', '경과': 'info', '완료': 'success', '반려': 'danger', '재처리': 'neutral' };
            function renderVoiceDetail(o) {
                if (!o || !visible(o)) return renderVoiceList();
                /* ① 의견 정보 */
                const infoCard = sectionCard(o.id + ' · 의견 상세',
                    '<div class="preset-form-grid">' +
                    '<span class="k">분류 / 상태</span><div style="display:flex; gap:6px; align-items:center;">' + catChip(o.cat) + stChip(o.status) + '</div>' +
                    '<span class="k">제목</span><div style="font-weight:var(--fw-bold);">' + V.esc(o.title) + '</div>' +
                    '<span class="k">작성자 / 경로</span><div>' + V.esc(o.author) + ' · ' + V.esc(o.via || '온라인') + '</div>' +
                    '<span class="k">작성일</span><div>' + o.date + '</div>' +
                    '<span class="k">조치 부서</span><div>' + (o.owner ? V.esc(o.owner) : '<span class="opn-muted">처리 전</span>') + '</div>' +
                    '<span class="k">발생장소</span><div>' + V.esc(o.location || '-') + '</div>' +
                    '<span class="k">상세내용</span><div>' + V.esc(o.content || '-') + '</div>' +
                    '<span class="k">첨부 사진</span><div><span class="opn-muted">첨부된 사진이 없습니다</span></div>' +
                    '</div>', '');
                /* ② 처리 카드 (상태별) — 누가 무엇을 하는지는 버튼 유무와 한 줄 안내로 말한다 */
                const procHead = '<div class="opn-proc-head"><span class="opn-proc-title">처리</span><span class="opn-proc-status">현재 상태 ' + stChip(o.status) + '</span></div>';
                const waitNote = t => '<span class="opn-muted" style="font-size:var(--fs-12); align-self:center;">' + t + '</span>';
                const myDept = !!(o.action && o.action.deptId) && window.DYROLE && me().deptId === o.action.deptId && o.action.deptId !== OWNER;
                const procNote = waitNote(myDept ? '처리는 재난안전과 담당자가 합니다 — 조치 결과는 공문·메신저로 재난안전과에 회신해 주세요' : '처리는 재난안전과 담당자가 합니다');
                const reopenFoot = canProcess() ? '<div class="opn-proc-foot"><button class="btn btn-outline" onclick="PG.opnReopen(\'' + o.id + '\')">재처리</button></div>' : '';
                let procBody;
                if (o.status === '접수대기') {
                    if (!canProcess()) {
                        procBody = '<div class="opn-banner warn">접수 대기 중 — 재난안전과 담당자가 검토해 처리합니다.</div>';
                    } else {
                        const opt = (val, name, desc, form) =>
                            '<div class="opn-act-opt" data-act="' + val + '">' +
                            '<label class="opn-act-head"><input type="radio" name="opn-act" value="' + val + '" onchange="PG.opnActSel(this)"><span class="opn-act-name">' + name + '</span><span class="opn-act-desc">' + desc + '</span></label>' +
                            '<div class="opn-act-form" id="opn-actf-' + val + '" hidden>' + form + '</div></div>';
                        const planForm = '<div class="opn-inl-grid">' +
                            '<label><span>조치 부서 <span class="req">*</span></span>' + deptField('opn-p-deptfield', 'opn-p-dept', 'PG.opnPickPDept', '') + '</label>' +
                            '<label>조치 예정일<input type="date" id="opn-p-due" min="' + PROTO_TODAY + '"></label></div>' +
                            '<label class="opn-inl-full">조치 계획 <span class="req">*</span><textarea id="opn-p-plan" placeholder="예: 11/25 현장 합동점검 후 미끄럼방지 패드 교체 요청">' + V.esc(o.title || '') + '</textarea></label>';
                        const doneForm = '<div class="opn-inl-grid"><label>조치 부서' + deptField('opn-q-deptfield', 'opn-q-dept', 'PG.opnPickQDept', '', '선택 — 조직도에서 선택') + '</label></div>' +
                            doneFieldsHtml('opn-q');
                        const rejectForm = '<label class="opn-inl-full">반려 사유 <span class="req">*</span><textarea id="opn-r-reason" placeholder="조치가 필요 없다고 본 이유를 입력하세요"></textarea></label>' +
                            '<div class="opn-banner danger" style="margin-top:8px;">반려 사유가 기록되며, 되돌리려면 재처리해야 합니다.</div>';
                        procBody = '<div class="opn-banner warn">접수 대기 중 — 의견을 검토하고 처리 방법을 선택하세요.</div>' +
                            '<div class="opn-act-list">' +
                            opt('plan', '조치 진행', '조치 부서와 계획을 기록합니다. 부서와는 공문·메신저로 주고받고, 끝나면 결과와 증빙 파일로 완료합니다.', planForm) +
                            opt('done', '바로 완료', '이미 조치했거나 답변으로 끝나는 건 — 결과와 증빙 파일을 올리면 바로 완료됩니다.', doneForm) +
                            opt('reject', '반려', '조치가 필요 없다고 본 이유를 기록하고 종결합니다.', rejectForm) +
                            '</div>' +
                            '<div class="opn-proc-foot"><button class="btn btn-primary" id="opn-act-save" disabled onclick="PG.opnActSave(\'' + o.id + '\')">저장</button></div>';
                    }
                } else if (o.status === '조치중') {
                    const a = o.action || { dept: o.owner };
                    const days = a.startedAt ? Math.max(0, -V.daysTo(a.startedAt)) + 1 : 0;
                    procBody = '<div class="opn-banner info">조치 진행 중 — ' + V.esc(a.dept || '조치 부서') + V.josa(a.dept || '조치 부서', '과', '와') + ' 공문·메신저로 처리하고, 끝나면 결과와 증빙 파일을 올려 완료합니다.</div>' +
                        '<div class="opn-linkcard"><div class="preset-form-grid">' +
                        '<span class="k">조치 부서</span><div>' + V.esc(a.dept || '-') + '</div>' +
                        '<span class="k">조치 계획</span><div>' + V.esc(a.plan || '-') + '</div>' +
                        '<span class="k">조치 예정일</span><div>' + (a.due || '-') + (a.due && V.daysTo(a.due) < 0 ? ' <span class="chip-status danger">예정일 지남</span>' : '') + '</div>' +
                        '<span class="k">진행</span><div>' + (a.startedAt ? a.startedAt + ' 시작 · ' + days + '일째' : '-') + '</div>' +
                        '</div></div>' +
                        '<div class="opn-proc-foot">' + (canProcess()
                            ? '<button class="btn btn-outline" onclick="PG.opnProgress(\'' + o.id + '\')">경과 추가</button><button class="btn btn-outline" onclick="PG.opnPlanEdit(\'' + o.id + '\')">계획 수정</button><button class="btn btn-primary" onclick="PG.opnDone(\'' + o.id + '\')">조치 완료</button>'
                            : procNote) + '</div>';
                } else if (o.status === '완료') {
                    procBody = '<div class="opn-banner success">처리 완료 — 조치 결과와 증빙이 기록되었습니다.</div>' +
                        '<div class="opn-done-summary"><div><span class="opn-done-k">완료일</span><b>' + (o.completedAt || '-') + '</b></div><div><span class="opn-done-k">처리자</span><b>' + V.esc(o.completedBy || '-') + '</b></div><div><span class="opn-done-k">조치 부서</span><b>' + V.esc((o.action && o.action.dept) || o.owner || '-') + '</b></div></div>' +
                        (o.result ? '<div class="opn-proc-note">' + V.esc(o.result) + '</div>' : '') +
                        '<div style="margin-top:8px;"><div class="opn-flabel" style="margin-bottom:6px;">증빙 파일</div>' + fileLinks(o.files, 'v:' + o.id) + '</div>' +
                        reopenFoot;
                } else { /* 반려 */
                    procBody = '<div class="opn-banner danger">반려 처리됨 — 반려 사유가 기록되었습니다.</div>' +
                        '<div class="opn-proc-note">' + V.esc(o.rejectReason || '-') + '</div>' + reopenFoot;
                }
                const procCard = '<div class="card opn-proc-card"><div class="card-body">' + procHead + procBody + '</div></div>';
                /* ③ 처리 이력 */
                const hist = (o.history || []);
                const histCard = sectionCard('처리 이력',
                    hist.length
                        ? '<ul class="opn-hist">' + hist.map((h, hi) => '<li class="opn-hist-item"><span class="opn-hist-dot ' + (HIST_DOT[h.stage] || 'neutral') + '"></span><div class="opn-hist-body"><div class="opn-hist-head"><span class="opn-hist-stage">' + V.esc(h.stage) + '</span><span class="opn-hist-at">' + V.esc(h.at) + '</span></div>' + (h.text ? '<div class="opn-hist-text">' + V.esc(h.text) + '</div>' : '') + ((h.files || []).length ? '<div style="margin-top:4px;">' + fileLinks(h.files, 'h:' + o.id + ':' + hi) + '</div>' : '') + '<div class="opn-hist-actor">' + V.esc(h.actor) + '</div></div></li>').join('') + '</ul>'
                        : '<p class="opn-muted" style="font-size:var(--fs-13);">처리 이력이 없습니다.</p>', '');
                /* ④ 조치 정보 — 다른 메뉴로 가는 링크는 두지 않는다 */
                let linkInner;
                if (!o.action) {
                    linkInner = '<div class="opn-linkempty"><span>처리 방법을 정하면 표시됩니다</span></div>';
                } else {
                    const a = o.action;
                    linkInner = '<div class="preset-form-grid">' +
                        '<span class="k">조치 부서</span><div>' + V.esc(a.dept || '-') + '</div>' +
                        (a.plan ? '<span class="k">조치 계획</span><div>' + V.esc(a.plan) + '</div>' : '') +
                        (a.due ? '<span class="k">예정일</span><div>' + a.due + '</div>' : '') +
                        (o.status === '완료' ? '<span class="k">조치 결과</span><div>' + V.esc(o.result || '-') + '</div><span class="k">증빙</span><div>' + (o.files || []).length + '건</div>' : '') +
                        '</div>';
                }
                const linkCard = sectionCard('조치 정보', linkInner, '');
                const header = '<div class="pol-detail-top"><button class="btn btn-sm btn-outline" onclick="PG.opnBack()">‹ 목록</button></div>';
                return header + '<div class="opn-detail-grid"><div class="opn-detail-main">' + infoCard + procCard + '</div><div class="opn-detail-side">' + histCard + linkCard + '</div></div>';
            }

            /* ===== 탭2: 산업안전보건위원회 운영 ===== */
            function renderCommittee() {
                const C = S.COMMITTEE;
                const memRows = C.members.map((m, i) => '<tr><td>' + V.esc(m.role) + '</td><td>' + V.esc(m.dept) + '</td><td>' + V.esc(m.position) + '</td><td>' + V.esc(m.name) + '</td>' + mgTd('<button class="btn btn-sm btn-outline" onclick="PG.opnMemberEdit(\'committee\',' + i + ')">수정</button> <button class="btn btn-sm btn-outline" onclick="PG.opnMemberDel(\'committee\',' + i + ')">삭제</button>') + '</tr>').join('');
                const memCard = sectionCard('위원 구성 현황 <span class="chip-mini wt" style="margin-left:6px;">산안법 §24</span>',
                    '<div style="overflow-x:auto;"><table class="table-figma"><thead><tr><th>구분</th><th>부서</th><th>직책</th><th>성명</th>' + mgTh() + '</tr></thead><tbody>' + memRows + '</tbody></table></div><p style="font-size:var(--fs-12); color:var(--text-gray); margin:8px 0 0;">근로자·사용자 대표 동수 구성 (산안법 §24)</p>',
                    mgBtn('<button class="btn btn-sm btn-primary" onclick="PG.opnMemberAdd(\'committee\')">+ 위원 추가</button>'));
                const agStChip = s => '<span class="chip-status ' + (s === '완료' ? 'success' : s === '지연' ? 'danger' : 'info') + '">' + s + '</span>';
                const agRows = (C.agendaItems || []).map((a, i) => '<tr><td>' + V.esc(a.agenda) + '</td><td>' + V.esc(a.dept) + '</td><td>' + a.due + '</td><td>' + agStChip(a.status) + '</td>' + mgTd('<button class="btn btn-sm btn-outline" onclick="PG.opnAgendaEdit(' + i + ')">수정</button> <button class="btn btn-sm btn-outline" onclick="PG.opnAgendaDel(' + i + ')">삭제</button>') + '</tr>').join('');
                const agendaCard = sectionCard('안건 부서이행 현황 <span class="chip-mini wt" style="margin-left:6px;">산안법 §24</span>',
                    '<div style="overflow-x:auto;"><table class="table-figma"><thead><tr><th>의결 안건</th><th>담당부서</th><th>이행기한</th><th>이행상태</th>' + mgTh() + '</tr></thead><tbody>' + agRows + '</tbody></table></div>',
                    mgBtn('<button class="btn btn-sm btn-primary" onclick="PG.opnAgendaAdd()">+ 안건 추가</button>'));
                const meetHead = '<tr><th>회차</th><th>유형</th><th>일시</th><th>참석</th><th>주요 안건</th><th>상태</th></tr>';
                const meetBody = C.meetings.map(mt => '<tr style="cursor:pointer;" onclick="PG.opnMeetingOpen(\'' + mt.round + '\')"><td><b>' + mt.round + '</b></td><td><span class="chip-mini wt-elec">' + mt.type + '</span></td><td>' + mt.date + '</td><td>' + (mt.attendeeList || []).length + '명</td><td><span class="opn-agenda">' + V.esc(mt.agenda) + '</span></td><td><span class="chip-status ' + (mt.status === '확정' ? 'success' : 'info') + '">' + (mt.status || '작성') + '</span></td></tr>').join('');
                const meetCard = sectionCard('회의록 (정기·수시) <span class="opn-muted" style="font-size:var(--fs-12); font-weight:400;">— 행 클릭 시 상세 보기</span>', '<div style="overflow-x:auto;"><table class="table-figma"><thead>' + meetHead + '</thead><tbody>' + meetBody + '</tbody></table></div>', mgBtn('<button class="btn btn-sm btn-primary" onclick="PG.opnMtgFormOpen(null)">회의록 작성</button>'));
                const cmtTab = S.cmtTab || 'member';
                const tabBar = '<div class="psub-tabs opn-inpage-tabs">' + [['member', '위원 구성'], ['agenda', '안건 부서이행'], ['meeting', '회의록']].map(t => '<button type="button" class="psub-tab' + (cmtTab === t[0] ? ' is-active' : '') + '" onclick="PG.opnCmtTab(\'' + t[0] + '\')">' + t[1] + '</button>').join('') + '</div>';
                const pane = cmtTab === 'agenda' ? agendaCard : cmtTab === 'meeting' ? meetCard : memCard;
                return manageNote() + tabBar + pane;
            }

            /* ===== 탭2: 회의록 상세 보기 페이지 ===== */
            function renderMeetingDetail(round) {
                const mt = (S.COMMITTEE.meetings || []).find(x => x.round === round);
                if (!mt) return renderCommittee();
                const isFixed = mt.status === '확정';
                const info = '<div class="preset-form-grid">' +
                    '<span class="k">회차</span><div><b>' + mt.round + '</b> <span class="chip-mini wt-elec">' + mt.type + '</span></div>' +
                    '<span class="k">일시</span><div>' + mt.date + '</div>' +
                    '<span class="k">장소</span><div>' + V.esc(mt.place || '-') + '</div>' +
                    '<span class="k">참석자 (' + (mt.attendeeList || []).length + '명)</span><div class="att-list">' + ((mt.attendeeList || []).length ? (mt.attendeeList).map(a => '<span class="att-chip att-chip-ro">' + V.esc(a.name) + ' <span class="att-sub">' + V.esc(a.dept) + (a.position ? (' ' + V.esc(a.position)) : '') + '</span></span>').join('') : '<span class="att-empty">등록된 참석자가 없습니다.</span>') + '</div>' +
                    '<span class="k">주요 안건</span><div>' + V.esc(mt.agenda) + '</div>' +
                    '<span class="k">의결사항</span>' + ((mt.decisions && mt.decisions.length) ? '<ol style="margin:0; padding-left:18px;">' + mt.decisions.map(d => '<li>' + V.esc(d) + '</li>').join('') + '</ol>' : '<div class="opn-muted" style="font-size:var(--fs-13);">등록된 의결사항이 없습니다.</div>') +
                    '<span class="k">상태</span><div><span class="chip-status ' + (isFixed ? 'success' : 'info') + '">' + (mt.status || '작성') + '</span></div>' +
                    '</div>';
                const acts = (!isFixed && !canManage()) ? '<span class="opn-muted" style="font-size:var(--fs-12); align-self:center;">' + MSG_MANAGE + '</span>' : isFixed
                    ? '<span class="opn-muted" style="font-size:var(--fs-12); align-self:center;">확정된 회의록입니다 — 편집할 수 없습니다.</span>'
                    : '<button class="btn btn-sm btn-outline" onclick="PG.opnMtgFormOpen(\'' + mt.round + '\')">편집</button>' +
                      '<button class="btn btn-sm btn-primary" onclick="PG.opnMtgConfirm(\'' + mt.round + '\')">확정 처리</button>';
                const header = '<div class="pol-detail-top"><button class="btn btn-sm btn-outline" onclick="PG.opnGo(\'committee\',\'list\',null)">‹ 목록</button>' +
                    '<div class="pol-detail-actions">' + acts + '</div></div>';
                return header + sectionCard(mt.round + ' 산업안전보건위원회 회의록', info, '');
            }

            /* ===== 탭2: 회의록 작성/편집 폼 — 참석자는 조직도 클릭 즉시 토글 ===== */
            function renderMeetingForm(round) {
                const editing = round != null && round !== '__new__';
                const mt = editing ? (S.COMMITTEE.meetings || []).find(x => x.round === round) : null;
                const dkey = editing ? round : '__new__';
                if (!S.mtgDraft || S.mtgDraft.key !== dkey) S.mtgDraft = { key: dkey, attendees: mt ? (mt.attendeeList || []).slice() : [] };
                const orgHtml = (window.EDOC.ORG_TREE || []).map(d => { const open = d.members.some(m => S.mtgDraft.attendees.some(a => a.dept === d.dept && a.name === m[1])); return '<div class="otr-dept" data-dept="' + V.esc(d.dept) + '"><button type="button" class="otr-deptbtn" onclick="EDOC._orgToggle(this)"><span class="otr-arrow">' + (open ? '▾' : '▸') + '</span> ' + V.esc(d.dept) + ' <span class="otr-count">' + d.members.length + '명</span></button><div class="otr-members" style="display:' + (open ? 'block' : 'none') + ';">' + d.members.map(m => { const on = S.mtgDraft.attendees.some(a => a.dept === d.dept && a.name === m[1]); return '<button type="button" class="otr-member' + (on ? ' on' : '') + '" data-dept="' + V.esc(d.dept) + '" data-name="' + V.esc(m[1]) + '" onclick="PG.opnMtgTogAtt(this,\'' + V.esc(d.dept) + '\',\'' + V.esc(m[0]) + '\',\'' + V.esc(m[1]) + '\')"><span class="otr-role">' + V.esc(m[0]) + '</span><span class="otr-name">' + V.esc(m[1]) + '</span></button>'; }).join('') + '</div></div>'; }).join('');
                const body =
                    '<div class="opn-form-grid">' +
                    '<div class="opn-field"><label class="opn-flabel" for="mf-round">회차 <span class="req">*</span></label><input id="mf-round" class="opn-input" type="text" value="' + V.esc(mt ? mt.round : '2026 3분기') + '" placeholder="예: 2026 3분기"></div>' +
                    '<div class="opn-field"><label class="opn-flabel" for="mf-type">유형</label><select id="mf-type" class="opn-select"><option' + (mt && mt.type === '정기' ? ' selected' : '') + '>정기</option><option' + (mt && mt.type === '수시' ? ' selected' : '') + '>수시</option></select></div>' +
                    '<div class="opn-field"><label class="opn-flabel" for="mf-date">일시</label><input id="mf-date" class="opn-input" type="date" value="' + (mt ? mt.date : '2026-06-30') + '"></div>' +
                    '<div class="opn-field"><label class="opn-flabel" for="mf-place">장소</label><input id="mf-place" class="opn-input" type="text" value="' + V.esc(mt ? mt.place : '') + '" placeholder="회의 장소"></div>' +
                    '<div class="opn-field full"><label class="opn-flabel" for="mf-agenda">주요 안건</label><input id="mf-agenda" class="opn-input" type="text" value="' + V.esc(mt ? mt.agenda : '') + '" placeholder="주요 안건"></div>' +
                    '</div>' +
                    '<div style="margin-top:16px;"><label class="opn-flabel">참석자 (<span id="mtg-att-count">' + S.mtgDraft.attendees.length + '</span>명)</label>' +
                    '<div id="mtg-att-chips" class="att-list" style="margin:8px 0;">' + attChipsHtml() + '</div>' +
                    '<div class="org-inline"><div class="org-inline-search"><input type="text" placeholder="부서·이름 검색" oninput="EDOC._orgFilter(this)"></div><div class="org-inline-body">' + orgHtml + '</div></div>' +
                    '<p style="font-size:var(--fs-12); color:var(--text-gray); margin:8px 0 0;">조직도에서 이름을 클릭하면 즉시 추가되고, 다시 누르거나 칩의 ×로 제외됩니다.</p></div>' +
                    '<div style="margin-top:16px;"><label class="opn-flabel">의결사항</label>' +
                    '<div id="mf-decisions" class="goal-list" style="margin-top:8px;">' + ((mt && mt.decisions && mt.decisions.length) ? mt.decisions.map(decisionRow).join('') : decisionRow('')) + '</div>' +
                    '<button type="button" class="btn btn-sm btn-outline" style="margin-top:8px;" onclick="PG.opnMtgDecisionAdd()">+ 의결사항 추가</button>' +
                    '<label style="display:flex; align-items:center; gap:8px; margin-top:14px; font-size:var(--fs-13); color:var(--text-black); cursor:pointer;"><input type="checkbox" id="mf-link-agenda"> 의결사항을 안건 부서이행 현황에 등록</label>' +
                    '</div>';
                const header = '<div class="opn-form-head"><button class="btn btn-sm btn-outline" onclick="PG.opnMtgFormCancel()">‹ 취소</button><h2>' + (editing ? '회의록 편집' : '회의록 작성') + '</h2></div>';
                const bar = '<div class="opn-formbar"><button class="btn btn-outline" onclick="PG.opnMtgFormCancel()">취소</button><button class="btn btn-primary" onclick="PG.opnMtgFormSave()">' + (editing ? '저장' : '작성 완료') + '</button></div>';
                return header + sectionCard(editing ? '회의록 편집' : '회의록 작성', body, '') + bar;
            }

            /* ===== 탭3: 안전보건 협의체 · 점검표 ===== */
            function renderCouncil() {
                const C = S.COUNCIL;
                const coRows = C.members.map((m, i) => '<tr><td>' + V.esc(m.role) + '</td><td>' + V.esc(m.dept) + '</td><td>' + V.esc(m.position) + '</td><td>' + V.esc(m.name) + '</td>' + mgTd('<button class="btn btn-sm btn-outline" onclick="PG.opnMemberEdit(\'council\',' + i + ')">수정</button> <button class="btn btn-sm btn-outline" onclick="PG.opnMemberDel(\'council\',' + i + ')">삭제</button>') + '</tr>').join('');
                const memCard = sectionCard('안전보건 협의체 운영 <span class="chip-mini wt" style="margin-left:6px;">산안법 §64</span>',
                    '<div class="preset-form-grid" style="margin-bottom:12px;"><span class="k">운영 주기</span><div style="display:flex; gap:8px; align-items:center;">' + C.cycle + mgBtn(' <button class="btn btn-sm btn-outline" onclick="PG.opnCouncilCycle()">주기 변경</button>') + '</div></div>' +
                    '<div style="overflow-x:auto;"><table class="table-figma"><thead><tr><th>구분</th><th>부서/소속</th><th>직책</th><th>성명</th>' + mgTh() + '</tr></thead><tbody>' + coRows + '</tbody></table></div>',
                    mgBtn('<button class="btn btn-sm btn-primary" onclick="PG.opnMemberAdd(\'council\')">+ 위원 추가</button>'));
                const resRows = (C.results || []).map((r, i) => '<tr><td>' + V.esc(r.round) + '</td><td>' + r.date + '</td><td>' + V.esc(r.content) + '</td><td>' + V.esc(r.result) + '</td><td><span class="chip-status ' + (r.status === '완료' ? 'success' : 'info') + '">' + r.status + '</span></td>' + mgTd('<button class="btn btn-sm btn-outline" onclick="PG.opnResultEdit(' + i + ')">수정</button> <button class="btn btn-sm btn-outline" onclick="PG.opnResultDel(' + i + ')">삭제</button>') + '</tr>').join('');
                const resultCard = sectionCard('협의체 운영 결과 <span class="chip-mini wt" style="margin-left:6px;">산안법 §64</span>',
                    '<div style="overflow-x:auto;"><table class="table-figma"><thead><tr><th>회차</th><th>일자</th><th>참석·논의 내용</th><th>결과 요약</th><th>상태</th>' + mgTh() + '</tr></thead><tbody>' + (resRows || '<tr><td colspan="6" style="text-align:center; color:var(--text-gray); padding:20px;">등록된 운영 결과가 없습니다.</td></tr>') + '</tbody></table></div>',
                    mgBtn('<button class="btn btn-sm btn-primary" onclick="PG.opnResultAdd()">+ 운영 결과 등록</button>'));
                const chkRows = C.checklists.map(c => {
                    const editableRow = (c.appr === '미상신' || c.appr === '반려') && canManage();
                    const acts = '<button class="btn btn-sm btn-outline" onclick="PG.opnChkOpen(\'' + c.id + '\')">조회</button>' +
                        (editableRow ? ' <button class="btn btn-sm btn-outline" onclick="PG.opnChkEdit(\'' + c.id + '\')">수정</button> <button class="btn btn-sm btn-outline" onclick="PG.opnChkDel(\'' + c.id + '\')">삭제</button>' : '');
                    return [c.cat, c.date, c.inspector, (c.result === '미흡' ? '<span class="chip-status danger">미흡 ' + c.items.filter(i => i.r === '미흡').length + '건</span>' : '<span class="chip-status success">적합</span>'), apprChip(c.appr), acts];
                });
                const chkCard = sectionCard('의견청취 점검표 <span class="chip-mini wt" style="margin-left:6px;">용역·구매설치·위탁사업·기타</span>', tbl(['점검 구분', '점검일', '점검자', '결과', '온나라 결재', ''], chkRows), mgBtn('<button class="btn btn-sm btn-primary" onclick="PG.opnChkNew()">+ 점검결과지 생성</button>'));
                const cnlTab = S.cnlTab || 'council';
                const tabBar = '<div class="psub-tabs opn-inpage-tabs">' + [['council', '협의체 운영'], ['check', '점검표']].map(t => '<button type="button" class="psub-tab' + (cnlTab === t[0] ? ' is-active' : '') + '" onclick="PG.opnCnlTab(\'' + t[0] + '\')">' + t[1] + '</button>').join('') + '</div>';
                const pane = cnlTab === 'check' ? chkCard : (memCard + resultCard);
                return manageNote() + tabBar + pane;
            }

            /* ===== 탭3: 점검결과지 상세 (온나라 결재 + PDF 미리보기) — 다른 메뉴와 동일 패턴 ===== */
            function renderCouncilDetail(id) {
                const c = S.COUNCIL.checklists.find(x => x.id === id);
                if (!c) return renderCouncil();
                const editable = (c.appr === '미상신' || c.appr === '반려');
                const info = '<div class="preset-form-grid">' +
                    '<span class="k">점검 구분</span><div><b>' + V.esc(c.cat) + '</b></div>' +
                    '<span class="k">점검일</span><div>' + c.date + '</div>' +
                    '<span class="k">점검자</span><div>' + V.esc(c.inspector) + '</div>' +
                    '<span class="k">종합 결과</span><div>' + chkResultChip(c.result) + '</div>' +
                    '<span class="k">온나라 결재</span><div style="display:flex; gap:8px; align-items:center;">' + apprChip(c.appr) + '<button class="btn btn-sm btn-outline" onclick="PG.opnChkApprHistory(\'' + c.id + '\')">이력</button></div>' +
                    '<span class="k">점검 항목</span><div>' + c.items.map((it, i) => '<div class="opn-chk-row" style="margin-bottom:6px;"><div class="opn-chk-q">' + (i + 1) + '. ' + V.esc(it.q) + (it.note ? ' <span style="color:var(--status-danger-fg); font-size:var(--fs-12);">(' + V.esc(it.note) + ')</span>' : '') + '</div><div>' + chkItemChip(it.r) + '</div></div>').join('') + '</div>' +
                    '</div>';
                const pdfPanel = '<div class="pol-pdf-wrap"><div class="pol-pdf-tools"><span style="font-size:var(--fs-12); font-weight:700; color:var(--text-gray);">PDF 미리보기</span><span style="display:flex; gap:6px;"><button class="btn btn-sm btn-outline" onclick="PG.opnChkPdfFull(\'' + c.id + '\')">전체화면</button><button class="btn btn-sm btn-primary" onclick="PG.opnChkPdfDownload()">PDF 다운로드</button></span></div>' + chkPdfPaper(c) + '</div>';
                let acts = '<div class="pol-detail-actions">';
                if (!canManage()) {
                    acts += '<span class="opn-muted" style="font-size:var(--fs-12); align-self:center;">' + MSG_MANAGE + '</span>';
                } else if (editable) {
                    acts += '<button class="btn btn-sm btn-outline" onclick="PG.opnChkEdit(\'' + c.id + '\')">수정</button>';
                    acts += canAct()
                        ? '<button class="btn btn-sm btn-primary" onclick="PG.opnChkOnnara(\'' + c.id + '\')">온나라 결재 상신</button>'
                        : '<span class="opn-muted" style="font-size:var(--fs-12); align-self:center;">상신은 <b>담당자</b>가 합니다 — 관리·감독 계층은 조회만 합니다.</span>';
                } else {
                    acts += '<span class="opn-muted" style="font-size:var(--fs-12); align-self:center;">' + (c.appr === '승인완료' ? '결재 승인 완료' : '결재 진행 중') + ' — 수정하려면 반려 후 진행하세요.</span>';
                }
                acts += '</div>';
                const header = '<div class="pol-detail-top"><button class="btn btn-sm btn-outline" onclick="PG.opnGo(\'council\',\'list\',null)">‹ 목록</button>' + acts + '</div>';
                const main = sectionCard('점검결과지 ' + c.id + ' · ' + V.esc(c.cat), '<div class="pol-detail-grid"><div class="pol-detail-info">' + info + '</div>' + pdfPanel + '</div>', '');
                /* 미흡 문항 조치 — 조치 부서·계획을 문항에 두고, 재난안전과가 결과 + 증빙 파일로 닫는다(여러 문항을 한 번에) */
                const fixRows = c.items.map((it, i) => {
                    if (it.r !== '미흡') return '';
                    const a = it.action;
                    if (!a) return '<div class="opn-linkcard" style="margin-top:8px;">' + (i + 1) + '. ' + V.esc(it.q) + ' <span class="opn-muted" style="font-size:var(--fs-12);">— 조치 기록 없음(이전 점검결과지)</span></div>';
                    const done = a.state === 'DONE';
                    return '<div class="opn-linkcard" style="margin-top:8px;"><div style="font-weight:var(--fw-bold); margin-bottom:6px; display:flex; gap:8px; align-items:center; flex-wrap:wrap;">' + (i + 1) + '. ' + V.esc(it.q) + ' ' + stChip(done ? '완료' : '조치중') + '</div>' +
                        '<div class="preset-form-grid"><span class="k">조치 부서</span><div>' + V.esc(a.dept || '-') + '</div>' +
                        '<span class="k">조치 계획</span><div>' + V.esc(a.plan || '-') + '</div>' +
                        (done ? '<span class="k">조치 결과</span><div>' + V.esc(a.result || '-') + '<div class="opn-muted" style="font-size:var(--fs-12);">완료 ' + V.esc(a.doneAt || '-') + (a.doneBy ? ' · ' + V.esc(a.doneBy) : '') + '</div></div>' +
                            '<span class="k">증빙 파일</span><div>' + fileLinks(a.files, 'c:' + c.id + ':' + i) + '</div>' : '') +
                        '</div></div>';
                }).join('');
                const openN = c.items.filter(it => it.r === '미흡' && it.action && it.action.state !== 'DONE').length;
                const fixAct = !openN ? '' : canManage()
                    ? '<button class="btn btn-sm btn-primary" onclick="PG.opnChkFixDone(\'' + c.id + '\')">미흡 문항 조치 완료</button>'
                    : '<span class="opn-muted" style="font-size:var(--fs-12);">조치 완료는 재난안전과 담당자가 합니다</span>';
                return header + main + (fixRows ? sectionCard('미흡 문항 조치' + (openN ? ' <span class="opn-muted" style="font-size:var(--fs-12); font-weight:400;">— 조치중 ' + openN + '건</span>' : ''), fixRows, fixAct) : '');
            }

            /* ===== 디스패치 (탭 전환은 SNB 페이지 이동으로 일어남) ===== */
            if (S.tab === 'committee') return committeeStat() + (S.view === 'mform' ? renderMeetingForm(S.id) : S.view === 'mdetail' ? renderMeetingDetail(S.id) : renderCommittee());
            if (S.tab === 'council') return councilStat() + (S.view === 'cdetail' ? renderCouncilDetail(S.id) : renderCouncil());
            /* 기본: voice */
            if (S.view === 'form') return renderVoiceForm();
            if (S.view === 'detail') return renderVoiceDetail(find(S.id));
            return voiceCountBar() + renderVoiceList();
        },

        /* ── 도급관리 [SFR-007·013]: e호조 계약대장 반입·직접 등록 → 법정 의무 자동 판정(구분·금액) → 감독부서가 «했음/안 함» 체크 ──
           확인할 계약이 생기면 감독부서에 알림·내 할일(DYCON.notifyNew·deptTodo) — 2026-11-26.
           계약 원장은 DYCON(js/contract-ledger.js) 하나다 — 조직 › 공사별 안전관리자 선임 현황도 같은 원장을 읽는다.
           근거: 도급관리 정의서 §4·§5·§6, docs/planning/전달-개발-e호조계약대장-회신-20261015-v1.md */
        contract() {
            const C = window.DYCON;
            const rd = C.roundOf();
            const all = C.rows();
            /* «법정 의무 이행 현황표» (2026-11-25 · 11-20 팀장 보고 14:45 «점검표 작성 이거 평가 확인 이런 것도 다 빼버리고
               … 산업안전보건 관리비 계상이 돼 있냐 기술지도 지도하고 있냐 안전보건대장 … 이것만»).
               목록은 사업 기본정보 + 법정 3항목 «했음/안 함» 체크다. 11-25 에 화면에서만 숨겼던 판정·반기 점검표·위험성평가 확인·
               서약서·수급인 평가·착공일 입력은 2026-11-26 에 코드까지 걷었다 — 반기 도급 점검(시행령 §4제9호)은 반기 의무이행
               자체점검표의 도급 항목이 맡는다(기획-도급관리-할일·알림-레거시정리-20261126 §6). */
            const TAB_ST = { '확인 남음': 'todo', '안 함': 'no', '모두 했음': 'done', '해당 없음': 'na' };
            /* «법정 의무 대상» = 해당 없음(공사 아님·기준 금액 미만)을 뺀 전부 — 관리할 줄만. 기본 탭이다(2026-11-25 검수 §3-2) */
            const TAB_DUE = '법정 의무 대상';
            const TABS = [TAB_DUE, '확인 남음', '안 함', '모두 했음', '해당 없음', '전체'];
            /* «확인 남음»에는 «값 바뀜 — 다시 확인»이 붙은 계약도 넣는다 — 내 할일 카드가 그 계약을 세는데(DYCON.pendingOf)
               카드가 보내는 탭에 없으면 누르고 와서 찾을 수 없다(2026-11-26 권한별 검수). 그 계약은 «안 함»·«모두 했음»에도 함께 보인다. */
            const inTab = (r, t) => t === '전체' ? true : t === TAB_DUE ? C.checkState(r) !== 'na'
                : t === '확인 남음' ? (!C.beforeBase(r) && (C.checkState(r) === 'todo' || !!C.pendingOf(r))) : C.checkState(r) === TAB_ST[t];
            /* 조건 상태 — 2026-11-25 채용 사이트형 상세 조건으로 바꿨다(11-20 회의자료 6번 «공사·용역 금액별 구분»).
               구분·금액 구간·감독부서·법정 적용은 여러 개를 고르고(같은 줄 안은 «또는», 줄 사이는 «그리고»),
               금액은 구간 칩 또는 직접 입력(만원) 중 하나다. 정렬은 S.sort 하나 — 위 정렬 상자와 표 머리가 같은 값을 본다. */
            const S = PG._con || (PG._con = { tab: '', q: '', cats: [], bands: [], depts: [], legals: [], min: null, max: null,
                flag: false, fixOnly: false, wide: false, sort: 'start-desc', open: '', page: 1,
                pane: '', draft: null, ask: false, start: false });
            ['cats', 'bands', 'depts', 'legals'].forEach(k => { if (!Array.isArray(S[k])) S[k] = []; });
            /* 내 할일·알림에서 온 주소 — tab · dept(부서 id) · fix=1(재난안전과 정리 필요). 처음 한 번만 읽고 조건 칩으로 보인다
               (그 자리에서 풀 수 있다 — CLAUDE.md §17 «목적지가 화면에 보여야 한다»). 2026-11-26 */
            if (!PG._conUrlRead) {
                PG._conUrlRead = true;
                const q = new URLSearchParams(location.search);
                const t = q.get('tab'); if (t && TABS.indexOf(t) >= 0) S.tab = t;
                const dp = q.get('dept'), dn = dp && V.orgNode ? (V.orgNode(dp) || {}).name : '';
                if (dn) { S.depts = [dn]; S.page = 1; }
                if (q.get('fix') === '1' && C.canManage()) { S.fixOnly = true; S.page = 1; }
                /* start=1 — 내 할일·알림에서 왔다: [확인 시작]과 같이 첫 공사의 확인 패널을 펼친다(2026-11-26 UX 재설계) */
                if (q.get('start') === '1') S.start = true;   /* 체크할 수 있는 공사(myPending)가 있을 때만 패널이 열린다 — 조회 계층은 목록만 본다 */
            }
            /* 기본 탭은 «법정 의무 대상» — 해당 없음(공사 아님·기준 금액 미만)을 뺀, 관리할 줄만 */
            if (!S.tab || TABS.indexOf(S.tab) < 0) S.tab = TAB_DUE;
            const PAGE = 25;
            /* 반입은 주관부서 담당자, 법정 의무 체크는 그 계약 감독부서 담당자(C.canCheck) — 버튼과 저장 양쪽에 건다. */
            const manageGate = what => {
                if (C.canManage()) return false;
                V.toast(what + V.josa(what, '은', '는') + ' 주관부서(재난안전과) 담당자가 합니다 — ' + (canAct() ? '감독부서는 목록에서 법정 의무를 체크합니다.' : '관리감독자는 조회만 합니다.'));
                return true;
            };
            /* ── 조건 ── skip 에 준 축 하나는 빼고 본다 — 칩 옆 건수가 «이 칩을 더 누르면 몇 건이 되나»를 말하게(채용 사이트의 조건별 건수와 같다) */
            const legalKeys = r => { const L = C.legal(r); return L.state === 'unknown' ? ['unknown'] : (L.state === 'none' ? ['none'] : L.items.map(i => i.k)); };
            const match = (r, skip) => {
                if (skip !== 'tab' && S.tab !== '전체' && !inTab(r, S.tab)) return false;
                if (S.q) {
                    const q = S.q.toLowerCase();
                    if (![r.name, r.co, r.mngNo, r.srcNo, C.deptOf(r)].some(x => String(x || '').toLowerCase().indexOf(q) >= 0)) return false;
                }
                if (skip !== 'cats' && S.cats.length && S.cats.indexOf(r.cat) < 0) return false;
                if (skip !== 'bands') {
                    if (S.bands.length && S.bands.indexOf(C.bandOf(r)) < 0) return false;
                    if (S.min != null || S.max != null) {
                        if (!C.amountOk(r)) return false;
                        if (S.min != null && r.amount < S.min) return false;
                        if (S.max != null && r.amount > S.max) return false;
                    }
                }
                if (skip !== 'depts' && S.depts.length && S.depts.indexOf(C.deptOf(r)) < 0) return false;
                if (skip !== 'legals' && S.legals.length && !legalKeys(r).some(k => S.legals.indexOf(k) >= 0)) return false;
                if (S.flag && !(C.flagged(r) || r.missing)) return false;
                /* 재난안전과 정리 필요 — 감독부서를 조직도에서 못 찾았거나 금액·기간이 비어 법정 의무를 판정할 수 없는 계약(C.needsFix) */
                if (S.fixOnly && C.canManage() && !C.needsFix(r)) return false;
                /* 기본 보기는 이번 회차와 기간이 겹치는 계약 — 기간이 뒤집혀 판정할 수 없는 계약은 빼지 않는다(숨기면 고칠 기회가 없다) */
                /* 단, «확인 남음»·«안 함» 계약은 회차와 무관하게 남긴다 — 법정 의무는 계약마다 한 번이라
                   지난 회차에 놓친 계약을 회차로 거르면 조용히 묻힌다(2026-11-25 시나리오 점검 #1) */
                if (!S.wide && C.inRound(r, rd) === false && !(!C.beforeBase(r) && (['todo', 'no'].indexOf(C.checkState(r)) >= 0 || C.pendingOf(r)))) return false;
                return true;
            };
            /* ── 정렬 ── 값이 없는 계약(금액 없음·기간 미확인)은 방향과 무관하게 맨 뒤 — 앞에 오면 «가장 큰/작은 계약»이 빈 줄로 가려진다 */
            const SORTS = [['start-desc', '계약 시작 최신순'], ['start-asc', '계약 시작 오래된순'], ['amt-desc', '계약금액 높은순'], ['amt-asc', '계약금액 낮은순'], ['end-asc', '준공예정 빠른순']];
            if (!SORTS.some(x => x[0] === S.sort)) S.sort = 'start-desc';
            const sortVal = (r, key) => key === 'amt' ? (C.amountOk(r) ? r.amount : null) : (key === 'end' ? (r.end || null) : (C.startOf(r) || null));
            const cmp = (a, b) => {
                const key = S.sort.split('-')[0], sg = S.sort.split('-')[1] === 'asc' ? 1 : -1;
                const va = sortVal(a, key), vb = sortVal(b, key);
                if (va != null || vb != null) {
                    if (va == null) return 1;
                    if (vb == null) return -1;
                    if (va < vb) return -sg;
                    if (va > vb) return sg;
                }
                return String(a.name).localeCompare(String(b.name), 'ko');
            };
            const base = all.filter(r => match(r, 'tab'));
            const list = base.filter(r => match(r)).sort(cmp);
            /* 확인 패널 — 입력은 여기 한 곳(2026-11-26 UX 재설계). 그 계약 감독부서 담당자에게만, 걸린 항목이 있을 때만 */
            const canPane = r => !!r && r.cancel !== 'Y' && C.canCheck(r) && C.checkItems(r).length > 0;
            const myPending = r => canPane(r) && !!C.pendingOf(r);
            if (S.start) {
                S.start = false;
                const first = list.find(myPending);
                if (first) { S.pane = first.id; S.draft = null; S.ask = false; S.page = Math.floor(list.indexOf(first) / PAGE) + 1; S.scroll = true; }
            }
            if (S.pane && !canPane(C.get(S.pane))) { S.pane = ''; S.draft = null; }
            /* 좁은 화면에서 표는 가로로 굴러간다 — 패널이 표 너비(853px)를 따라가면 글이 잘린다. 보이는 폭에 맞추고 왼쪽에 붙인다 */
            /* 폭은 표가 실제로 가로로 넘칠 때만 맞춘다 · 아직 그려지지 않아 폭이 0이면 다음 프레임에 다시 잰다
               (주소로 들어온 첫 그리기에서 0px 로 고정돼 글자가 한 줄에 한 자씩 쌓였다 — 2026-11-26 배포본 점검) */
            const fitPane = (tries) => {
                const el = S.pane && document.getElementById('cn-pane-' + S.pane), tb = el && el.closest('table'), wrap = tb && tb.parentElement;
                if (!el || !wrap) return;
                const w = wrap.clientWidth;
                if (w < 120) { if ((tries || 0) < 20) requestAnimationFrame(() => fitPane((tries || 0) + 1)); return; }
                el.style.maxWidth = wrap.scrollWidth > w + 1 ? w + 'px' : '';
            };
            if (S.pane) setTimeout(() => fitPane(0), 0);
            if (!PG._conFitBound) { PG._conFitBound = true; window.addEventListener('resize', () => { if (PG._con && PG._con.pane) fitPane(0); }); }
            if (S.scroll) {
                S.scroll = false;
                setTimeout(() => {
                    const el = document.getElementById('cn-pane-' + S.pane); if (!el) return;
                    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
                    const b = el.querySelector('.con-seg [aria-checked="true"]'); if (b) b.focus({ preventScroll: true });
                }, 150);   /* 주소로 들어온 첫 그리기에서는 머리·사이드바가 붙은 뒤에 굴려야 자리가 맞는다 */
            }
            const sumAmt = list.reduce((t, r) => t + (C.amountOk(r) ? r.amount : 0), 0);
            const pages = Math.max(1, Math.ceil(list.length / PAGE));
            if (S.page > pages) S.page = pages;
            const pageRows = list.slice((S.page - 1) * PAGE, S.page * PAGE);
            const reRender = () => { render(); };
            PG.conTab = t => { S.tab = t; S.page = 1; reRender(); };
            /* 탭 목록 키보드 — ←→ · Home · End 로 옮기며 고른다(WAI-ARIA tabs). 선택된 탭만 Tab 순서에 든다 */
            PG.conTabKey = (ev, t) => {
                const i = TABS.indexOf(t); if (i < 0) return;
                const j = ev.key === 'ArrowRight' ? (i + 1) % TABS.length : ev.key === 'ArrowLeft' ? (i + TABS.length - 1) % TABS.length : ev.key === 'Home' ? 0 : ev.key === 'End' ? TABS.length - 1 : -1;
                if (j < 0) return;
                ev.preventDefault(); PG.conTab(TABS[j]);
                setTimeout(() => { const b = document.querySelector('.con-tabs [aria-selected="true"]'); if (b) b.focus(); }, 0);
            };
            PG.conSet = (k, v) => { S[k] = v; S.page = 1; reRender(); };
            PG.conQ = el => { S.q = el.value; S.page = 1; const pos = el.selectionStart; reRender(); const n = document.getElementById('cn-q'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) { /* 무시 */ } } };
            PG.conReset = () => { Object.assign(S, { q: '', cats: [], bands: [], depts: [], legals: [], min: null, max: null, flag: false, fixOnly: false, wide: false, page: 1 }); reRender(); };
            /* 칩 하나 켜고 끄기 — 금액 구간을 고르면 직접 입력 범위는 비운다(둘이 함께 걸리면 «왜 0건이지»가 된다) */
            PG.conToggle = (k, v) => {
                const a = S[k]; if (!Array.isArray(a)) return;
                const i = a.indexOf(v); if (i >= 0) a.splice(i, 1); else a.push(v);
                if (k === 'bands' && i < 0) { S.min = null; S.max = null; }
                S.page = 1; reRender();
            };
            PG.conToggleDept = ix => { const d = (PG._conDepts || [])[ix]; if (d != null) PG.conToggle('depts', d); };
            PG.conSort = v => { S.sort = v; S.page = 1; reRender(); };
            /* 표 머리 — 누를 때마다 높은순(최신순) ↔ 낮은순(오래된순) */
            PG.conSortCol = col => { S.sort = S.sort === col + '-desc' ? col + '-asc' : col + '-desc'; S.page = 1; reRender(); };
            /* 조건 드롭다운 — 한 번에 하나만 연다. 고르는 즉시 거른다(결과가 바로 나오는 목록이라 [적용]을 두지 않는다 — Maersk·Primer).
               통째로 다시 그리는 화면이라 고른 칸에 초점을 되돌린다. Esc·바깥 누르기로 닫고 초점은 그 버튼으로. */
            PG.conFocus = id => setTimeout(() => { const el = document.getElementById(id); if (el) el.focus(); }, 0);
            PG.conOpen = k => {
                S.open = S.open === k ? '' : k; reRender();
                if (S.open) setTimeout(() => { const el = document.querySelector('#cn-fp-' + k + ' input'); if (el) el.focus(); }, 0);
                else PG.conFocus('cn-fb-' + k);
            };
            PG.conClose = () => { const k = S.open; if (!k) return; S.open = ''; reRender(); PG.conFocus('cn-fb-' + k); };
            PG.conPopKey = e => { if (e.key === 'Escape') { e.preventDefault(); PG.conClose(); } };
            PG.conClear = k => {
                if (k === 'bands') { S.bands = []; S.min = null; S.max = null; }
                else if (k === 'etc') { S.flag = false; S.fixOnly = false; }
                else S[k] = [];
                S.page = 1; reRender(); PG.conFocus('cn-fb-' + k);
            };
            PG._conRerender = reRender;
            if (!PG._conDocBound) {
                PG._conDocBound = true;
                document.addEventListener('mousedown', e => {
                    const st = PG._con; if (!st || !st.open || !document.querySelector('.dy-fbar')) return;
                    if (e.target.closest && e.target.closest('.dy-fwrap')) return;
                    st.open = ''; PG._conRerender && PG._conRerender();
                });
            }
            /* 금액 직접 입력 — 만원 단위. 한쪽만 넣어도 된다(«1억 이상»). 고르면 구간 칩은 푼다. */
            PG.conRange = () => {
                const num = id => { const v = ((document.getElementById(id) || {}).value || '').replace(/[,\s]/g, ''); if (!v) return null; return /^\d+$/.test(v) ? Number(v) * 1e4 : NaN; };
                const lo = num('cn-min'), hi = num('cn-max');
                if ((lo != null && isNaN(lo)) || (hi != null && isNaN(hi))) { V.toast('금액은 만원 단위 숫자로 입력하세요 — 예: 1억원이면 10000'); return; }
                if (lo != null && hi != null && lo > hi) { V.toast('최소 금액이 최대 금액보다 큽니다.'); return; }
                S.min = lo; S.max = hi;
                if (lo != null || hi != null) S.bands = [];
                S.page = 1; reRender();
            };
            PG.conRangeKey = e => { if (e.key === 'Enter') { e.preventDefault(); PG.conRange(); } };
            PG.conRangeClear = () => { S.min = null; S.max = null; S.page = 1; reRender(); };
            PG.conPage = p => { S.page = p; reRender(); };
            /* ── e호조 계약대장 파일 반입 (정의서 §5-4·§6) ── */
            PG.conImport = () => {
                if (manageGate('e호조 계약대장 반입')) return;
                PG._conFile = null;
                V.openModal('e호조 계약대장 올리기',
                    '<div class="edoc-linkcard">e호조에서 내려받은 <b>계약대장 엑셀</b>을 올립니다. 같은 계약대장관리번호는 같은 계약으로 보고 값만 바꿉니다 — 계약이 두 번 쌓이지 않습니다.</div>' +
                    V.uploadDrop('계약대장 엑셀을 끌어다 놓거나 클릭해 고르세요', null, { pick: 'PG.conImportPick', profile: 'bulk', hint: true, style: 'padding:18px;' }) +
                    '<div id="cn-imp-file" style="margin:8px 0; font-size:var(--fs-12); color:var(--text-gray);">고른 파일 없음</div>' +
                    '<div class="preset-form-grid">' +
                        '<label class="k" for="cn-imp-date">추출 기준일 <span class="req">*</span></label><input type="date" id="cn-imp-date" max="' + V.today() + '">' +
                    '</div>' +
                    '<ul style="font-size:var(--fs-12); color:var(--text-gray); margin:10px 0 0; padding-left:18px; line-height:1.7;">' +
                        '<li>받는 칸 — ' + Object.values(C.COLS).join(' · ') + ' (하나라도 없으면 파일 전체를 받지 않습니다)</li>' +
                        '<li>받아 두는 칸 — ' + Object.values(C.KEEP).join(' · ') + ' · 재무 집행 칸(지급·선급 등)은 받지 않습니다</li>' +
                        '<li>공사는 계약금액으로 법정 의무가 자동으로 붙고, 감독부서가 항목마다 «했음 / 안 함»을 고릅니다 — 확인할 계약이 생긴 감독부서에는 알림과 내 할일이 갑니다</li>' +
                        '<li>그 해 계약 전부를 그대로 올리면 됩니다 — 준공예정일이 ' + C.TODO_FROM + ' 전인 지난 계약은 시스템이 할 일·알림에서 빼고 목록에 기록으로 둡니다</li>' +
                        '<li>이번 파일의 계약 연도인데 파일에 없는 계약은 지우지 않고 «최근 파일에 없음»으로 둡니다(다른 연도 계약은 건드리지 않습니다) · 구분·감독부서 고침·법정 의무 체크 등 이 화면에서 정한 값은 덮지 않습니다</li>' +
                    '</ul>',
                    '<button class="btn btn-secondary" onclick="DYV2.closeModal()">취소</button>' +
                    '<button class="btn btn-primary" id="cn-imp-run" onclick="PG.conImportRun()">반입</button>');
            };
            PG.conImportPick = files => {
                const f = files && files[0]; if (!f) return;
                PG._conFile = f.file || null;
                const box = document.getElementById('cn-imp-file');
                if (box) box.innerHTML = '고른 파일 — <b>' + esc(f.name) + '</b> (' + Math.max(1, Math.round(f.size / 1024)).toLocaleString() + 'KB)';
                /* 추출 기준일 기본값은 파일 저장일 — 오늘보다 늦으면 오늘로 붙인다 */
                const el = document.getElementById('cn-imp-date');
                if (el && !el.value && PG._conFile && PG._conFile.lastModified) {
                    const d = new Date(PG._conFile.lastModified - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
                    el.value = d > V.today() ? V.today() : d;
                }
            };
            PG.conImportRun = () => {
                if (manageGate('e호조 계약대장 반입')) return;
                const f = PG._conFile;
                const date = ((document.getElementById('cn-imp-date') || {}).value || '').trim();
                if (!f) { V.toast('계약대장 엑셀 파일을 고르세요.'); return; }
                if (!date) { bad('cn-imp-date', '추출 기준일을 입력하세요 — 목록이 언제 기준인지 밝히는 값입니다.'); return; }
                if (date > V.today()) { bad('cn-imp-date', '추출 기준일은 오늘 이후일 수 없습니다.'); return; }
                if (!window.DYXLSX) { V.toast('엑셀 읽기 모듈이 없어 반입할 수 없습니다.'); return; }
                const btn = document.getElementById('cn-imp-run');
                if (btn) { btn.disabled = true; btn.textContent = '읽는 중…'; }
                DYXLSX.read(f).then(t => {
                    const P = C.parse(t.rows);
                    if (P.error) { V.toast(P.error); if (btn) { btn.disabled = false; btn.textContent = '반입'; } return; }
                    const before = C.snapTodo();
                    const imp = C.applyImport(P.list, { file: f.name, extracted: date, skipped: P.skipped });
                    /* 감독부서마다 «새 계약 a건 · 값 바뀜 b건» 한 건씩 알린다(저장 한 번 × 부서 하나 — 기획 §4-1) */
                    /* 새로 들어온 계약 · 체크가 있었는데 값이 바뀐 계약 · 체크가 없었는데 값이 바뀌어 법정 의무가 새로 걸린 계약을 가른다
                       (뒤 둘을 «새 계약»으로 부르면 이미 있던 계약을 처음 보는 것으로 읽는다 — 2026-11-26 검수) */
                    const sent = C.notifyNew(before, fresh => {
                        const isNew = r => imp.added.indexOf(r.id) >= 0, isRc = r => !isNew(r) && r.recheck && r.recheck.at === imp.at;
                        const nw = fresh.filter(isNew).length, rc = fresh.filter(isRc).length, up = fresh.length - nw - rc;
                        return [nw ? '새 계약 ' + nw + '건' : '', rc ? '값 바뀜 ' + rc + '건' : '', up ? '값이 바뀌어 의무가 새로 걸린 계약 ' + up + '건' : '']
                            .filter(Boolean).join(' · ') + '(e호조 반입)';
                    });
                    PG._conSent = { id: imp.id, sent: sent };
                    C.markImportNtf(imp.id, sent.map(x => x.nid));
                    S.tab = '확인 남음'; S.page = 1;
                    PG.conImportResult(imp.id);
                    render();
                }).catch(err => {
                    V.toast('파일을 읽지 못했습니다 — ' + (err && err.message ? err.message : '형식을 확인하세요'));
                    if (btn) { btn.disabled = false; btn.textContent = '반입'; }
                });
            };
            /* 반입·등록 순간 법정 의무 안내 (R13 — 12:17·16:32 «법적 이런 사항들만 자동으로 그냥 안내»). 할 일을 만들지 않고 알리기만 한다. */
            /* 기준일(C.TODO_FROM) 전에 준공된 계약은 할 일·알림에서 뺀다 — 셈도 나눠 밝힌다(2026-11-26 «가져온 뒤 시스템이 거른다») */
            const legalSummary = (rows, what) => {
                const n = {}; let hit = 0, old = 0;
                rows.forEach(r => { const items = C.checkItems(r); if (!items.length) return; if (C.beforeBase(r)) { old++; return; } hit++; items.forEach(i => { n[i.k] = (n[i.k] || 0) + 1; }); });
                if (!rows.length) return '';
                return '<p class="file-hint" style="margin:0 0 10px;">' + what + ' ' + rows.length.toLocaleString() + '건 중 법정 의무 대상 <b>' + hit.toLocaleString() + '건</b>' +
                    (hit ? ' — ' + C.LEGAL.filter(L => n[L.k]).map(L => L.act + ' ' + n[L.k]).join(' · ') + '. 감독부서가 목록에서 했는지 체크합니다.' : '.') +
                    (old ? ' 준공예정일이 ' + C.TODO_FROM + ' 전인 지난 계약 ' + old.toLocaleString() + '건은 할 일·알림에서 뺐습니다 — 목록에 기록으로 남고 필요하면 체크할 수 있습니다.' : '') + '</p>';
            };
            /* 누구에게 알렸나 — 반입·등록·고침 뒤에 밝힌다. 받는 사람이 없는 부서는 «받는 사람 없음»(보냈다고 가장하지 않는다) */
            const sentHtml = sent => {
                if (!sent || !sent.length) return '';
                const nm = id => (V.orgNode && V.orgNode(id) || {}).name || id;
                return '<p class="file-hint" style="margin:0 0 10px;">확인 요청 알림 — ' + sent.map(x => esc(nm(x.deptId)) + ' ' + x.n + '건' +
                    (x.to ? ' → ' + esc(x.to) : ' (받는 사람 없음 — 담당자·부서장 미등록)')).join(' · ') + ' · 그 부서 내 할일에도 «도급 계약 법정 의무 확인» 카드가 생깁니다.</p>';
            };
            const sentToast = sent => {
                if (!sent || !sent.length) return '';
                const nm = id => (V.orgNode && V.orgNode(id) || {}).name || id;
                const ok = sent.filter(x => x.to), none = sent.filter(x => !x.to);
                return (ok.length ? ' · ' + ok.map(x => nm(x.deptId)).join('·') + '에 확인 요청을 알렸습니다' : '') +
                    (none.length ? ' · ' + none.map(x => nm(x.deptId)).join('·') + V.josa(nm(none[none.length - 1].deptId), '은', '는') + ' 받는 사람(담당자·부서장)이 없어 알리지 못했습니다 — 내 할일 카드는 생깁니다' : '');
            };
            PG.conImportResult = id => {
                const imp = C.state().imports.find(x => x.id === id); if (!imp) return;
                /* 이 반입 파일에 든 계약 전부(신규·변경·그대로) — 다시 올린 같은 파일에서도 자료 확인 필요가 0으로 보이지 않게 */
                const touched = C.rows().filter(r => r.src === 'ehojo' && r.importId === imp.id);
                const dayN = r => { const s = r.start || r.signed; return (s && r.end) ? Math.round((new Date(r.end) - new Date(s)) / 86400000) : null; };
                const longest = touched.filter(r => dayN(r) != null).sort((a, b) => dayN(b) - dayN(a)).slice(0, 5);
                const flaggedRows = touched.filter(C.flagged);
                const fixRows = touched.filter(C.needsFix);
                V.openModal('e호조 계약대장 반입 결과',
                    /* .con-imp-res — 창을 넓힌다(아래 CSS). 기본 500px 이면 숫자 상자 5개가 4+1 로 접히고 «기간이 긴 순» 표의 날짜가 «2026-│08-01»로 끊겼다(2026-11-26 PC 점검) */
                    '<div class="con-imp-res">' + statboxes([
                        ['info', imp.total.toLocaleString(), '파일의 계약'],
                        ['success', imp.added.length.toLocaleString(), '신규'],
                        ['neutral', imp.changed.length.toLocaleString(), '변경'],
                        ['neutral', imp.missingSet.length.toLocaleString(), '최근 파일에 없음'],
                        [flaggedRows.length ? 'danger' : 'success', flaggedRows.length.toLocaleString(), '자료 확인 필요'],
                    ]) + '</div>' +
                    '<p style="font-size:var(--fs-12); color:var(--text-gray); margin:0 0 10px;">' + esc(imp.file) + ' · 추출 기준일 ' + esc(imp.extracted) + ' · ' + esc(imp.by) + ' ' + esc(imp.at) +
                        (imp.skipped.length ? ' · <b>받지 않은 행 ' + imp.skipped.length + '건</b> — ' + imp.skipped.slice(0, 3).map(s => s.row + '행 ' + esc(s.why)).join(', ') + (imp.skipped.length > 3 ? ' 외' : '') : '') + '</p>' +
                    legalSummary(imp.added.map(C.get).filter(Boolean), '새 계약') +
                    '<p class="file-hint" style="margin:0 0 10px;">목록은 기본으로 ' + esc(rd.label) + '와 기간이 겹치는 계약만 보입니다 — 올린 계약 전부는 목록의 [모든 기간 보기]로 봅니다.</p>' +
                    sentHtml(PG._conSent && PG._conSent.id === imp.id ? PG._conSent.sent : null) +
                    /* 감독부서가 조직도에 없거나 금액을 알 수 없는 계약은 알림이 갈 곳이 없다 — 재난안전과가 정리할 몫임을 밝힌다(2026-11-26 QA) */
                    (fixRows.length ? '<p class="check-notice" style="margin-bottom:10px;">재난안전과 정리 필요 ' + fixRows.length + '건 — ' +
                        fixRows.slice(0, 3).map(r => '«' + esc(r.name) + '»(' + (C.deptIdOf(r) ? (C.periodBad(r) ? '기간 확인' : '금액 확인') : (C.deptOf(r) ? '감독부서 «' + esc(C.deptOf(r)) + '» 조직도 부서와 맞지 않음' : '감독부서 없음')) + ')').join(', ') + (fixRows.length > 3 ? ' 외' : '') +
                        '. 이 계약은 알림이 가지 않습니다 — [수정]으로 감독부서를 조직도 부서로 고르면 그 부서에 확인 요청이 갑니다(내 할일 «도급 계약 정리»).</p>' : '') +
                    (flaggedRows.length ? '<p class="check-notice" style="margin-bottom:10px;">자료 확인 필요 ' + flaggedRows.length + '건 — 준공예정일이 계약일보다 이르거나 계약금액이 0원입니다. e호조에서 바로잡은 뒤 계약대장 파일을 다시 올리면 반영됩니다.</p>' : '') +
                    (longest.length
                        ? '<p style="font-weight:var(--fw-semibold); margin:6px 0;">기간이 긴 순 (상위 ' + longest.length + '건)</p>' +
                          tbl(['계약명', '계약일', '준공예정', '기간'], longest.map(r => [esc(r.name), '<span class="con-nw">' + esc(r.start || r.signed) + '</span>', '<span class="con-nw">' + esc(r.end) + '</span>', '<span class="con-nw">' + dayN(r).toLocaleString() + '일</span>']))
                        : ''),
                    '<button class="btn btn-secondary" onclick="DYV2.closeModal()">닫기</button>' +
                    '<button class="btn btn-primary" onclick="DYV2.closeModal(); PG.conTab(\'확인 남음\')">확인 남은 계약 보기</button>');
            };
            PG.conImportUndo = id => {
                if (manageGate('반입 되돌리기')) return;
                const imp = C.state().imports.find(x => x.id === id); if (!imp) return;
                V.openModal('반입 되돌리기',
                    '<p>' + esc(imp.at) + ' 반입(' + esc(imp.file) + ')을 되돌립니다.</p>' +
                    '<ul style="line-height:1.8; padding-left:18px;"><li>새로 들어온 계약 <b>' + imp.added.length + '건</b>을 지웁니다</li>' +
                    '<li>값이 바뀐 계약 <b>' + imp.changed.length + '건</b>을 반입 전 값으로 돌립니다</li>' +
                    '<li>«최근 파일에 없음»으로 바뀐 계약 <b>' + imp.missingSet.length + '건</b>의 표시를 지웁니다</li>' +
                    ((imp.ntfIds || []).length ? '<li>이 반입이 보낸 확인 요청 알림 <b>' + imp.ntfIds.length + '건</b>을 거둡니다</li>' : '') + '</ul>' +
                    '<p style="font-size:var(--fs-12); color:var(--text-gray);">이 반입으로 들어온 계약에 착공일·법정 의무 체크·수정 기록이 있거나, 값이 바뀐 계약에 반입 뒤 남긴 체크·수정 기록이 있으면 되돌릴 수 없습니다 — 되돌리면 그 기록이 함께 사라집니다.</p>',
                    '<button class="btn btn-secondary" onclick="DYV2.closeModal()">취소</button>' +
                    '<button class="btn btn-primary" onclick="PG.conImportUndoDo(\'' + id + '\')">되돌리기</button>');
            };
            PG.conImportUndoDo = id => {
                if (manageGate('반입 되돌리기')) return;
                const res = C.undoImport(id);
                if (!res.ok) { V.toast(res.why); return; }
                V.closeModal(); V.toast('반입을 되돌렸습니다 — 신규 ' + res.imp.added.length + '건 삭제 · 변경 ' + res.imp.changed.length + '건 복원' + ((res.imp.ntfIds || []).length ? ' · 이 반입이 보낸 확인 요청 알림 ' + res.imp.ntfIds.length + '건도 거뒀습니다' : '')); render();
            };

            /* ── 직접 등록 — e호조에 없는 계약 ── */
            PG.conAdd = () => {
                if (actGate('도급사업 등록')) return;
                V.openModal('도급·용역·위탁 사업 직접 등록',
                    '<div class="edoc-linkcard"><b>e호조에 없는 계약</b>(민간위탁 협약 등)을 등록합니다. ' +
                        '사업명·기간·금액·업체만 넣으면 공사의 법정 의무를 자동으로 알려 줍니다.</div>' +
                    '<div class="preset-form-grid" onkeydown="PG.conEnter(event, \'add\')">' +
                    '<label class="k" for="cn-name">사업명 <span class="req">*</span></label><input type="text" id="cn-name" placeholder="계약 건명 그대로 입력">' +
                    /* 구분 기본값을 «공사»로 열어 두면 아무것도 고르지 않은 사람의 사업이 조용히 공사가 된다 — 고르게 하고 비면 막는다. */
                    '<label class="k" for="cn-cat">구분 <span class="req">*</span></label><select class="form-select" id="cn-cat" onchange="PG.conAddHint()"><option value="">선택하세요</option>' + C.CATS.map(c => '<option>' + c + '</option>').join('') + '</select>' +
                    '<span class="k">계약기간 <span class="req">*</span></span><div style="display:flex; gap:6px;"><input type="date" id="cn-from" aria-label="계약 시작일" onchange="PG.conAddHint()"><input type="date" id="cn-to" aria-label="계약 종료일" onchange="PG.conAddHint()"></div>' +
                    '<label class="k" for="cn-amt">계약금액 <span class="req">*</span></label><div class="form-field-top"><input type="text" id="cn-amt" inputmode="numeric" placeholder="예: 520000000 (원 단위 숫자)" oninput="PG.conAddHint()" aria-describedby="cn-amt-read">' +
                        /* 원 단위 숫자는 0 하나를 더 치거나 빼도 눈에 안 띈다 — 읽는 단위로 바로 보여 준다(2026-11-26 QA) */
                        '<span id="cn-amt-read" class="file-hint" aria-live="polite" style="display:block; margin-top:4px;"></span></div>' +
                    '<label class="k" for="cn-co">수급업체 <span class="req">*</span></label><input type="text" id="cn-co" placeholder="계약 상대자">' +
                    /* 감독부서 — 이 계약의 법정 의무를 체크할 부서. 비우면 아무도 체크하지 못한다(2026-11-25 점검 · 11-26 체크는 감독부서만).
                       부서 담당자는 소속 부서로 고정, 재난안전과 담당자는 공용 조직도(ORGPICK)에서 고른다(CLAUDE.md §3). */
                    '<label class="k" for="cn-dept">감독부서 <span class="req">*</span></label>' + (C.canManage()
                        ? '<div class="orgpick-field" id="cn-dept-field"><div style="display:flex; gap:6px;"><input type="text" id="cn-dept" readonly placeholder="조직도에서 부서 선택" style="flex:1;">' +
                            '<button type="button" class="btn btn-outline" onclick="ORGPICK.toggle(\'cn-dept-field\', \'dept\', \'PG.conPickDept\')">조직도</button></div></div>'
                        : '<div><input type="text" id="cn-dept" readonly value="' + esc(myDeptName()) + '" style="width:100%;"><p class="file-hint" style="margin:4px 0 0;">소속 부서로 등록합니다.</p></div>') +
                    '<label class="k" for="cn-brn">사업자등록번호 <span class="opt">선택</span></label><input type="text" id="cn-brn" inputmode="numeric" placeholder="숫자 10자리 — 있으면 같은 업체를 번호로 묶습니다">' +
                    /* 건축허가 대상 — 공사·1억원 미만일 때만 보인다(수정 창과 같은 칸). 등록하고 수정으로 다시 들어가지 않게 (2026-11-26 QA) */
                    '<span class="k" id="cn-permit-k" hidden>건축허가 대상</span><label id="cn-permit-l" class="con-permit-l" hidden><input type="checkbox" id="cn-permit" onchange="PG.conAddHint()">건축허가 대상 공사 — 금액과 무관하게 기술지도 계약 대상</label></div>' +
                    '<p id="cn-legal-hint" class="file-hint" aria-live="polite" style="margin-top:10px;">구분과 계약금액을 넣으면 이 계약의 법정 의무를 알려 드립니다.</p>',
                    '<button class="btn btn-secondary" onclick="DYV2.closeModal()">취소</button>' +
                    '<button class="btn btn-primary" onclick="PG.conSave()">등록</button>');
            };
            /* 입력하는 순간 법정 의무 안내 — 목록과 같은 판정(C.legal)을 쓴다 */
            const legalHintText = d => {
                if (!d.cat) return '구분과 계약금액을 넣으면 이 계약의 법정 의무를 알려 드립니다.';
                const L = C.legal({ cat: d.cat, amount: d.amount, start: d.from, signed: d.from, end: d.to, permit: !!d.permit });
                if (L.state === 'na') return '공사가 아니라 금액 기준 법정 의무(산업안전보건관리비 계상·기술지도·안전보건대장)가 없습니다.';
                if (L.state === 'unknown') return '계약금액을 넣으면 법정 의무를 알려 드립니다.';
                if (L.state === 'none') return '기준 금액(2천만원) 미만이라 금액 기준 법정 의무가 없습니다.';
                const ok = L.items.filter(i => !i.hold), hold = L.items.filter(i => i.hold);
                return (ok.length ? '이 공사는 <b>' + ok.map(i => C.actOf(i.k)).join(' · ') + '</b> 대상입니다 — 등록하면 감독부서가 목록에서 했는지 체크합니다.' : '') +
                    (hold.length ? ' ' + hold.map(i => esc(i.label)).join(' · ') + '.' : '');
            };
            PG.conAddHint = () => {
                const el = document.getElementById('cn-legal-hint'); if (!el) return;
                const val = k => ((document.getElementById(k) || {}).value || '').trim();
                const amt = val('cn-amt').replace(/,/g, '');
                const n = /^\d+$/.test(amt) && Number(amt) > 0 ? Number(amt) : '';
                const rd2 = document.getElementById('cn-amt-read'); if (rd2) rd2.textContent = amtRead(amt);
                const pOn = permitAsk(val('cn-cat'), n);
                ['cn-permit-k', 'cn-permit-l'].forEach(k => { const e = document.getElementById(k); if (e) e.hidden = !pOn; });
                const pm = document.getElementById('cn-permit');
                el.innerHTML = legalHintText({ cat: val('cn-cat'), amount: n, from: val('cn-from'), to: val('cn-to'), permit: pOn && pm && pm.checked });
            };
            /* 건축허가 대상을 묻는 때 — 공사이고 1억원 미만(금액을 모르면 묻지 않는다). 수정 창과 같은 조건 */
            const amtRead = a => !a ? '' : (/^\d+$/.test(a) && Number(a) > 0 ? '= ' + (Number(a) % 1e4 ? '약 ' : '') + C.wonShort(Number(a)) : '원 단위 숫자만 넣으세요(쉼표는 괜찮습니다)');
            /* 건축허가 대상은 금액과 무관하게 기술지도가 걸린다(시행령 §59①) — 묻는 것은 금액만으로 걸리지 않는 1억 미만 · 120억 이상 공사뿐 */
            const permitAsk = (cat, amount) => cat === '공사' && amount !== '' && (amount < 1e8 || amount >= 1.2e10);
            /* 입력 오류는 토스트만으로 끝내지 않는다 — 그 칸에 초점을 주고 빨간 테두리(aria-invalid)로 어디를 고칠지 보인다.
               고치기 시작하면 표시를 푼다(2026-11-26 사용성 점검: 종전에는 1.8초 토스트만 떠서 어느 칸인지 찾아야 했다) */
            const bad = (id, msg) => {
                V.toast(msg);
                const el = document.getElementById(id); if (!el) return;
                el.setAttribute('aria-invalid', 'true');
                const clear = () => el.removeAttribute('aria-invalid');
                el.addEventListener('input', clear, { once: true }); el.addEventListener('change', clear, { once: true });
                try { el.focus(); } catch (e) { /* 무시 */ }
            };
            const myDeptName = () => { const p = window.DYROLE && DYROLE.current && DYROLE.current(); return (p && p.deptName) || ''; };
            PG.conPickDept = name => { const el = document.getElementById('cn-dept'); if (el) el.value = name; };
            const NAME_MAX = 100;
            PG.conSave = () => conSaveDo(false);
            /* 입력 칸에서 Enter = 저장(등록·수정 창) — 체크 상자·조직도 검색 칸은 빼고 */
            PG.conEnter = (ev, mode) => {
                const t = ev.target;
                if (ev.key !== 'Enter' || ev.isComposing || !t || t.tagName !== 'INPUT' || t.type === 'checkbox' || t.closest('.org-inline')) return;
                ev.preventDefault();
                if (mode === 'add') PG.conSave(); else PG.conFixSave(mode);
            };
            PG.conSaveForce = () => conSaveDo(true);
            PG.conDupClose = () => { const p = document.getElementById('cn-dup'); if (p) p.remove(); };
            function conSaveDo(force) {
                if (actGate('도급사업 등록')) return;
                PG.conDupClose();
                const val = k => ((document.getElementById(k) || {}).value || '').trim();
                const name = val('cn-name'), cat = val('cn-cat'), co = val('cn-co'), brn = val('cn-brn').replace(/\D/g, '');
                const from = val('cn-from'), to = val('cn-to'), amt = val('cn-amt').replace(/,/g, '');
                if (!name) { bad('cn-name', '사업명을 입력하세요.'); return; }
                if (name.length > NAME_MAX) { bad('cn-name', '사업명은 ' + NAME_MAX + '자 이내로 입력하세요.'); return; }
                if (!cat) { bad('cn-cat', '사업 구분을 고르세요.'); return; }
                if (!co) { bad('cn-co', '수급업체명을 입력하세요.'); return; }
                const dept = C.canManage() ? val('cn-dept') : myDeptName();
                if (!dept) { bad('cn-dept', '감독부서를 고르세요 — [조직도]에서 부서를 고르면 그 부서가 법정 의무를 체크합니다.'); return; }
                if (co.length > NAME_MAX) { bad('cn-co', '수급업체명은 ' + NAME_MAX + '자 이내로 입력하세요.'); return; }
                if (brn && brn.length !== 10) { bad('cn-brn', '사업자등록번호 10자리를 확인하세요.'); return; }
                if (!from || !to) { bad(!from ? 'cn-from' : 'cn-to', '계약 기간을 확인하세요 — 시작일과 종료일을 모두 입력하세요.'); return; }
                if (from > to) { bad('cn-to', '종료일이 시작일보다 앞섭니다.'); return; }
                if (!amt) { bad('cn-amt', '계약금액을 입력하세요 — 금액으로 법정 의무를 판정합니다.'); return; }
                if (amt && !/^\d+$/.test(amt)) { bad('cn-amt', '계약금액을 원 단위 숫자로 입력하세요.'); return; }
                if (amt && Number(amt) <= 0) { bad('cn-amt', '계약금액은 0보다 커야 합니다.'); return; }
                /* 중복은 막지 않고 확인을 받는다 — 판정 축은 «사업명·수급업체·기간» 셋이다(정의서 §5-1). */
                if (!force && all.some(b => b.name === name && b.co === co && C.startOf(b) === from && b.end === to)) { conDupAsk(); return; }
                const before = C.snapTodo();
                const pmEl = document.getElementById('cn-permit');
                const permit = permitAsk(cat, Number(amt)) && !!(pmEl && pmEl.checked);
                const row = C.addManual({ name: name, cat: cat, co: co, brn: brn, dept: dept, signed: from, start: from, end: to, amount: amt ? Number(amt) : '', permit: permit });
                /* 재난안전과가 다른 부서 명의로 등록하면 그 부서에 알린다 — 자기 부서 계약은 알리지 않는다(C.notifyNew 가 거른다) */
                const sent = C.notifyNew(before, '«' + name + '» 직접 등록');
                const its = C.checkItems(row);
                V.closeModal();
                /* 기본 보기 밖(지난 회차에 끝났고 할 일도 없는 계약)이면 등록하고도 목록에서 안 보인다 — 어디서 보는지 밝힌다 */
                const hidden = !S.wide && C.inRound(row, C.roundOf()) === false && !(!C.beforeBase(row) && C.pendingOf(row));
                V.toast('사업을 등록했습니다 — ' + (its.length ? its.map(i => C.actOf(i.k)).join(' · ') + ' 대상입니다. ' + (C.beforeBase(row) ? '준공예정일이 ' + C.TODO_FROM + ' 전이라 할 일·알림은 생기지 않습니다' : C.canCheck(row) ? '목록에서 했는지 체크하세요' : C.deptOf(row) + V.josa(C.deptOf(row), '이', '가') + ' 체크합니다') : '금액 기준 법정 의무는 없습니다') + sentToast(sent) +
                    (hidden ? ' · 기간이 지난 계약이라 «모든 기간 보기»에서 보입니다' : ''));
                render();
            }
            /* 확인은 새 모달이 아니라 등록 모달 본문 안 인라인 패널이다(단일 모달 규칙). */
            function conDupAsk() {
                const host = document.querySelector('#v2-modal .modal-body');
                if (!host) { conSaveDo(true); return; }
                const panel = document.createElement('div');
                panel.id = 'cn-dup'; panel.className = 'stack-inline';
                panel.innerHTML =
                    '<div class="stack-inline-head"><span>같은 사업이 이미 등록되어 있습니다</span>' +
                    '<button type="button" class="modal-close" onclick="PG.conDupClose()" aria-label="닫기">&times;</button></div>' +
                    '<div class="stack-inline-body">사업명·수급업체·계약기간이 모두 같은 사업이 이미 목록에 있습니다. 그대로 등록할까요?' +
                        '<p style="font-size:var(--fs-12); color:var(--text-gray); margin:8px 0 0;">직접 등록한 계약은 관리번호가 없어 같은 계약이 두 번 들어와도 시스템이 가려낼 수 없습니다. 실제로 두 건이면 그대로 등록하고, 아니면 취소하고 기간·업체를 확인하세요.</p></div>' +
                    '<div class="stack-inline-foot"><button class="btn btn-sm btn-secondary" onclick="PG.conDupClose()">취소</button>' +
                        '<button class="btn btn-sm btn-primary" onclick="PG.conSaveForce()">그대로 등록</button></div>';
                host.appendChild(panel);
                panel.scrollIntoView({ block: 'nearest' });
            }

            /* ── 계약 고치기 (2026-11-25 시나리오 점검 #3·#4·#6) ──
               직접 등록: 그 부서 담당자·재난안전과가 값 전부를 고치고 지운다(CLAUDE.md §4 «회수 경로»).
               반입분: 원장 값(e호조)은 그대로 두고 재난안전과가 **구분**·**감독부서**·**건축허가 대상**만 사유와 함께 고친다 —
               «물품»으로 온 설치 공사는 구분이 틀려 법정 의무가 빠지고, 조직도에 없는 감독부서는 그 부서가 체크하지 못한다. */
            PG.conFix = id => {
                const r = C.get(id); if (!r) return;
                if (!canFix(r)) { V.toast(r.src === 'manual' ? (C.deptOf(r) || '감독부서') + ' 담당자가 수정합니다' : '구분·감독부서 수정은 재난안전과 담당자가 합니다'); return; }
                const manual = r.src === 'manual';
                PG._conFixRow = id;
                const catSel = '<select class="form-select" id="cf-cat" onchange="PG.conFixPermit()">' + C.CATS.map(c => '<option' + (c === r.cat ? ' selected' : '') + '>' + c + '</option>').join('') + '</select>';
                const deptCtl = C.canManage()
                    ? '<div class="orgpick-field" id="cn-dept-field"><div style="display:flex; gap:6px;"><input type="text" id="cn-dept" readonly value="' + esc(C.deptOf(r)) + '" placeholder="조직도에서 부서 선택" style="flex:1;">' +
                        '<button type="button" class="btn btn-outline" onclick="ORGPICK.toggle(\'cn-dept-field\', \'dept\', \'PG.conPickDept\')">조직도</button></div></div>'
                    : '<div><input type="text" id="cn-dept" readonly value="' + esc(C.deptOf(r)) + '" style="width:100%;"></div>';
                const log = (r.fixLog || []).slice().reverse();
                /* 건축허가 대상 — 1억 미만 공사라도 기술지도가 걸린다(시행령 §59). 받던 자리(판정 창)를 걷어 여기로 옮겼다(2026-11-26) */
                /* 건축허가 대상 칸은 늘 그리고 «공사·1억원 미만»일 때만 보인다 — 창 안에서 금액·구분을 바꾸면 바로 따라간다(2026-11-26 QA) */
                const pOn0 = permitAsk(r.cat, C.amountOk(r) ? r.amount : '');
                const permitRow = '<span class="k" id="cf-permit-k"' + (pOn0 ? '' : ' hidden') + '>건축허가 대상</span><label id="cf-permit-l" class="con-permit-l"' + (pOn0 ? '' : ' hidden') + '><input type="checkbox" id="cf-permit"' + (r.permit ? ' checked' : '') + '>건축허가 대상 공사 — 금액과 무관하게 기술지도 계약 대상</label>';
                const body =
                    (manual ? '' : '<div class="edoc-linkcard">e호조 원장 값은 바꾸지 않습니다 — 계약종류 «' + esc(r.kind || '-') + '» · 감독부서 «' + esc(r.dept || '-') + '». 여기서 고친 구분·감독부서로 법정 의무와 체크할 부서를 정합니다.</div>') +
                    '<div class="preset-form-grid" onkeydown="PG.conEnter(event, \'' + id + '\')">' +
                    (manual
                        ? '<label class="k" for="cf-name">사업명 <span class="req">*</span></label><input type="text" id="cf-name" value="' + esc(r.name) + '">' +
                          '<label class="k" for="cf-cat">구분 <span class="req">*</span></label>' + catSel +
                          '<span class="k">계약기간 <span class="req">*</span></span><div style="display:flex; gap:6px;"><input type="date" id="cf-from" value="' + esc(r.start || r.signed || '') + '" aria-label="계약 시작일"><input type="date" id="cf-to" value="' + esc(r.end || '') + '" aria-label="계약 종료일"></div>' +
                          '<label class="k" for="cf-amt">계약금액 <span class="req">*</span></label><div class="form-field-top"><input type="text" id="cf-amt" inputmode="numeric" value="' + (C.amountOk(r) ? r.amount : '') + '" oninput="PG.conFixPermit()" aria-describedby="cf-amt-read">' +
                            '<span id="cf-amt-read" class="file-hint" aria-live="polite" style="display:block; margin-top:4px;">' + amtRead(C.amountOk(r) ? String(r.amount) : '') + '</span></div>' +
                          '<label class="k" for="cf-co">수급업체 <span class="req">*</span></label><input type="text" id="cf-co" value="' + esc(r.co || '') + '">' +
                          '<label class="k" for="cn-dept">감독부서 <span class="req">*</span></label>' + deptCtl +
                          '<label class="k" for="cf-brn">사업자등록번호 <span class="opt">선택</span></label><input type="text" id="cf-brn" inputmode="numeric" value="' + esc(r.brn || '') + '">' + permitRow +
                          '<label class="k" for="cf-why">수정 사유 <span class="opt">선택</span></label><input type="text" id="cf-why" placeholder="예: 금액 오기 정정">'
                        : '<label class="k" for="cf-cat">구분 <span class="req">*</span></label>' + catSel +
                          '<label class="k" for="cn-dept">감독부서 <span class="req">*</span></label>' + deptCtl + permitRow +
                          '<label class="k" for="cf-why">수정 사유 <span class="req">*</span></label><input type="text" id="cf-why" placeholder="예: 실제로는 정수장 안 설치 공사 / 조직도상 물순환사업소">') +
                    '</div>' +
                    (log.length ? '<div class="con-fixlog"><b>수정 이력 ' + log.length + '건</b><ol>' + log.map(e =>
                        '<li>' + esc(e.field) + ' ' + esc(e.from || '-') + ' → ' + esc(e.to) + ' <span class="file-hint">' + esc(e.by) + ' · ' + esc(e.at) + (e.reason ? ' · ' + esc(e.reason) : '') + '</span></li>').join('') + '</ol></div>' : '');
                V.openModal('계약 수정 — ' + esc(r.name), body,
                    (manual ? '<button class="btn btn-outline con-del" onclick="PG.conDelAsk(\'' + id + '\')">삭제</button>' : '') +
                    '<button class="btn btn-secondary" onclick="DYV2.closeModal()">취소</button>' +
                    '<button class="btn btn-primary" onclick="PG.conFixSave(\'' + id + '\')">저장</button>');
            };
            PG.conFixPermit = () => {
                const v = k => ((document.getElementById(k) || {}).value || '').trim();
                const el = document.getElementById('cf-amt');
                const r0 = PG._conFixRow ? C.get(PG._conFixRow) : null;
                const a = el ? v('cf-amt').replace(/,/g, '') : (r0 && C.amountOk(r0) ? String(r0.amount) : '');
                const on = permitAsk(v('cf-cat'), /^\d+$/.test(a) && Number(a) > 0 ? Number(a) : '');
                const rd3 = document.getElementById('cf-amt-read'); if (rd3 && el) rd3.textContent = amtRead(a);
                ['cf-permit-k', 'cf-permit-l'].forEach(k => { const e = document.getElementById(k); if (e) e.hidden = !on; });
            };
            PG.conFixSave = id => {
                const r = C.get(id); if (!r) return;
                const val = k => ((document.getElementById(k) || {}).value || '').trim();
                const d = { cat: val('cf-cat'), dept: val('cn-dept') };
                /* 칸이 숨어 있으면(공사 아님·1억원 이상) 건축허가 대상을 지운다 — 남겨 두면 금액을 올린 뒤에도 표시가 남는다 */
                const pm = document.getElementById('cf-permit'), pl = document.getElementById('cf-permit-l');
                if (pm) d.permit = !(pl && pl.hidden) && pm.checked;
                if (!d.dept) { bad('cn-dept', '감독부서를 고르세요 — 그 부서가 법정 의무를 체크합니다.'); return; }
                if (r.src === 'manual') {
                    const amt = val('cf-amt').replace(/,/g, ''), from = val('cf-from'), to = val('cf-to');
                    d.name = val('cf-name'); d.co = val('cf-co'); d.brn = val('cf-brn').replace(/\D/g, '');
                    if (!d.name) { bad('cf-name', '사업명을 입력하세요.'); return; }
                    if (d.name.length > NAME_MAX) { bad('cf-name', '사업명은 ' + NAME_MAX + '자 이내로 입력하세요.'); return; }
                    if (!d.co) { bad('cf-co', '수급업체명을 입력하세요.'); return; }
                    if (d.co.length > NAME_MAX) { bad('cf-co', '수급업체명은 ' + NAME_MAX + '자 이내로 입력하세요.'); return; }
                    if (d.brn && d.brn.length !== 10) { bad('cf-brn', '사업자등록번호 10자리를 확인하세요.'); return; }
                    if (!from || !to) { bad(!from ? 'cf-from' : 'cf-to', '계약 기간을 확인하세요 — 시작일과 종료일을 모두 입력하세요.'); return; }
                    if (from > to) { bad('cf-to', '종료일이 시작일보다 앞섭니다.'); return; }
                    if (!/^\d+$/.test(amt) || Number(amt) <= 0) { bad('cf-amt', '계약금액을 원 단위 숫자로 입력하세요.'); return; }
                    d.start = from; d.end = to; d.amount = Number(amt);
                }
                const before = C.snapTodo();
                const res = C.fixRow(id, d, val('cf-why'));
                if (!res.ok) { if (/사유/.test(res.why)) bad('cf-why', res.why); else V.toast(res.why); return; }
                V.closeModal();
                if (res.same) { V.toast('바뀐 값이 없습니다'); return; }
                /* 감독부서·구분·건축허가 대상이 바뀌어 어떤 부서에 확인할 항목이 새로 생기면 그 부서에 알린다 */
                const sent = C.notifyNew(before, '«' + res.row.name + '» 계약 정보가 바뀌어 확인할 항목이 생겼습니다');
                const its = C.checkItems(res.row);
                V.toast('수정했습니다(' + res.n + '건) — ' + (its.length ? '법정 의무: ' + its.map(i => C.actOf(i.k)).join(' · ') : '금액 기준 법정 의무 없음') + sentToast(sent));
                render();
            };
            /* 삭제 확인은 새 모달이 아니라 수정 창 안 인라인 패널(단일 모달 규칙). 무엇이 사라지는지 수로 밝힌다 */
            PG.conDelAsk = id => {
                const r = C.get(id); if (!r) return;
                const host = document.querySelector('#v2-modal .modal-body'); if (!host) return;
                const old = document.getElementById('cf-del'); if (old) { old.remove(); return; }
                const chkN = Object.keys(r.chk || {}).length, logN = (r.chkLog || []).length;
                const panel = document.createElement('div');
                panel.id = 'cf-del'; panel.className = 'stack-inline';
                panel.innerHTML =
                    '<div class="stack-inline-head"><span>이 계약을 삭제합니다</span><button type="button" class="modal-close" onclick="PG.conDelAsk(\'' + id + '\')" aria-label="닫기">&times;</button></div>' +
                    '<div class="stack-inline-body">목록에서 빠집니다' + (chkN || logN ? ' — 법정 의무 체크 ' + chkN + '건과 체크 기록 ' + logN + '건도 목록에서 사라집니다(삭제 기록에는 남습니다)' : '') + '.' +
                        '<div style="margin-top:8px;"><label class="form-label" for="cf-del-why">삭제 사유 <span class="req">*</span></label><input type="text" id="cf-del-why" class="form-input" placeholder="예: 같은 계약을 두 번 등록함"></div></div>' +
                    '<div class="stack-inline-foot"><button class="btn btn-sm btn-secondary" onclick="PG.conDelAsk(\'' + id + '\')">취소</button>' +
                        '<button class="btn btn-sm con-del-do" onclick="PG.conDelDo(\'' + id + '\')">삭제</button></div>';
                host.appendChild(panel); panel.scrollIntoView({ block: 'nearest' });
                PG.conFocus('cf-del-why');
            };
            PG.conDelDo = id => {
                const res = C.removeManual(id, ((document.getElementById('cf-del-why') || {}).value || '').trim());
                if (!res.ok) { if (/사유/.test(res.why)) bad('cf-del-why', res.why); else V.toast(res.why); return; }
                V.closeModal(); V.toast('계약을 삭제했습니다 — 삭제 기록에 남았습니다'); render();
            };

            /* ── 표시 조각 ── */
            const amtText = r => {
                /* 같은 금액을 원·억 두 줄로 쓰지 않는다 — 읽기 쉬운 억·만 하나만, 원 단위는 툴팁·엑셀에(2026-11-25 PC 목록 정리).
                   만원 아래가 있는 금액은 반올림이라 «약»을 붙인다. */
                if (typeof r.amount === 'number' && r.amount > 0) return '<div class="con-amt" title="' + r.amount.toLocaleString('ko-KR') + '원">' +
                    (r.amount % 1e4 ? '약 ' : '') + C.wonShort(r.amount) + '</div>';
                /* 짧게 — 긴 칩이 금액 칸을 넓혀 1280px 에서 «관리» 칸이 화면 밖으로 밀렸다(2026-11-26 PC 점검). 뜻은 툴팁에 */
                if (r.src === 'ehojo') return '<span class="chip-status danger chip-sm con-amt0" title="계약금액이 0원이거나 비어 있습니다 — e호조에서 바로잡아 다시 올려 주세요">0원 · 확인</span>';
                return '<span class="rl-ro-none">-</span>';
            };
            function srcText(r) {
                if (r.src === 'ehojo') {
                    const imp = C.state().imports.find(x => x.id === r.importId);
                    return 'e호조 ' + esc(r.mngNo) + (imp && imp.extracted ? ' · ' + esc(imp.extracted) + ' 추출' : '');
                }
                if (r.src === 'gyeyak') return '계약정보시스템 ' + esc(r.srcNo) + ' (옮겨 적음) ' + V.sampleChip('계약정보시스템 공개 목록에서 옮겨 적은 예시 자료입니다.');
                return '직접 등록';
            }
            /* 목록용 출처 — 시스템 이름만. 관리번호·추출 기준일은 툴팁과 엑셀에(줄마다 «4173 (옮겨 적음)»을 되풀이하면 사업명이 세 줄이 된다) */
            const srcShort = r => {
                const full = srcText(r).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
                const name = r.src === 'ehojo' ? 'e호조' : r.src === 'gyeyak' ? '계약정보시스템' : '직접 등록';
                return '<span title="' + esc(full) + '">' + name + '</span>' + (r.src === 'gyeyak' ? ' ' + V.sampleChip('계약정보시스템 공개 목록에서 옮겨 적은 예시 자료입니다.') : '');
            };
            /* «값 바뀜» 문구의 원 단위 금액을 억·만 표기로 — 원 단위 아홉 자리 둘이 줄을 넘쳐 사업명 칸이 다섯 줄이 됐다(2026-11-26 PC 점검) */
            const recheckText = w => String(w || '').replace(/([\d,]{5,})원/g, (m, n) => { const v = Number(n.replace(/,/g, '')); return v > 0 && C.wonShort ? C.wonShort(v) : m; });
            const chip = (tone, t, title) => '<span class="chip-status ' + tone + ' chip-sm"' + (title ? ' title="' + esc(title) + '"' : '') + '>' + t + '</span>';
            const nameCell = r => {
                const tags = [];
                if (r.missing) tags.push(chip('neutral', '최근 파일에 없음', '가장 최근 반입 파일에 이 계약이 없습니다 — 지우지 않고 남깁니다'));
                if (C.periodBad(r)) tags.push(chip('danger', '기간 확인 필요', '준공예정일이 계약일보다 이릅니다 — e호조에서 정정'));
                if (r.cancel === 'Y') tags.push(chip('neutral', '해지', '해지된 계약 — 법정 의무 체크 대상이 아닙니다'));
                /* 다시 확인은 확인 패널의 [그대로 맞음] 한 곳 — 사업명 아래 [확인함]을 함께 두면 같은 일을 하는 버튼이 둘이 된다(2026-11-26 PC 점검) */
                if (r.recheck) tags.push(chip('warning', '값 바뀜 — 다시 확인', (r.recheck.by || '반입') + ' ' + r.recheck.at + ' · ' + recheckText(r.recheck.what) + ' — [확인하기]에서 다시 고르거나 [그대로 맞음]을 누르면 풀립니다'));
                if (!C.deptOf(r)) tags.push(chip('warning', '감독부서 미기재', '감독부서가 비어 있어 체크할 부서가 없습니다 — 재난안전과가 [수정]으로 부서를 정하면 그 부서가 체크합니다'));
                /* «조직도에 없는 부서»라고 쓰지 않는다 — 운영 조직도는 군 전체를 연계해 받으므로 대개 «있는 부서인데 이름이 다른» 경우다
                   (읍사무소/읍 · 개편 전 옛 이름 · 팀 이름 붙음). 진짜 없는 부서(폐지·외부 기관)도 같은 자리에서 정리한다(2026-11-26). */
                else if (!C.deptIdOf(r)) tags.push(chip('warning', '감독부서 확인 필요', (r.src === 'ehojo' ? 'e호조 ' : '') + '감독부서 «' + C.deptOf(r) + '»' + V.josa(C.deptOf(r), '을', '를') + ' 조직도 부서와 맞추지 못해 체크할 부서가 없습니다 — 재난안전과가 [수정]으로 조직도 부서를 고르면 그 부서가 체크합니다'));
                if (C.beforeBase(r) && C.checkItems(r).length) tags.push(chip('neutral', '기준일 전 준공 — 할 일 아님', '준공예정일이 ' + C.TODO_FROM + ' 전인 지난 계약이라 할 일·알림에서 뺐습니다 — 필요하면 체크할 수 있습니다'));
                if (r.permit && r.cat === '공사' && C.amountOk(r) && (r.amount < 1e8 || r.amount >= 1.2e10)) tags.push(chip('info', '건축허가 대상', '건축허가 대상 공사라 금액과 무관하게 기술지도 계약 대상입니다(시행령 §59①)'));
                if (r.term === '장기') tags.push('<span class="chip-mini wt">장기계속</span>');
                /* 점검 유형은 사업명 아래 첫 표지로 붙인다 — 칸 하나를 줄여 1280px 에서 판정·점검 칸이 화면 안에 들어오게(2026-11-25) */
                return '<div class="con-name" data-row="' + r.id + '"><b>' + esc(r.name) + '</b>' + (tags.length ? ' ' + tags.join(' ') : '') +
                    '<div class="con-name-meta">' + catCell(r) + (C.deptOf(r) ? esc(C.deptOf(r)) + ' · ' : '') + srcShort(r) + '</div>' +
                    /* 무엇이 바뀌었는지는 툴팁만이 아니라 줄에 보인다 — 다시 확인할 사람이 그것을 보고 고른다(2026-11-26 QA) */
                    (r.recheck ? '<div class="con-sub con-recheck">바뀐 값 — ' + esc(recheckText(r.recheck.what)) + '</div>' : '') +
                    histHtml(r) + fixLink(r) + '</div>';
            };
            function catCell(r) {
                return '<span class="chip-mini pdca" title="점검 유형' + (r.src === 'ehojo' && r.kind && r.kind !== r.cat ? ' — e호조 원값 ' + esc(r.kind) : '') + '">' + esc(r.cat) + '</span>' +
                    (r.src === 'ehojo' && r.kind && r.kind !== r.cat ? '(원값 ' + esc(r.kind) + ') ' : '');
            }
            const periodCell = r => {
                const s = C.startOf(r), e = r.end;
                let h;
                if (!s && !e) h = '<span class="rl-ro-none">기간 미확인</span>';
                else h = '<div class="con-period">' + (s ? esc(s) : '<span class="con-lna">시작 미상</span>') + ' ~<br>' + (e ? esc(e) : '<span class="con-lna">종료 미상</span>') + '</div>';
                /* «계약일 기준 / 착공일 기준»은 줄마다 쓰지 않고 마우스를 올리면 보인다(2026-11-26 화면 덜어내기) */
                const basis = r.startFix ? '시작일 = 착공일' : (r.src === 'ehojo' ? '시작일 = 계약일(e호조 계약대장)' : (!r.start && r.signed ? '시작일 = 계약일' : ''));
                return basis ? h.replace('<div class="con-period">', '<div class="con-period" title="' + basis + '">') : h;
            };
            /* 법정 3항목 «확인 전 / 했음 / 안 함» — 그 계약 감독부서 담당자만 고른다(C.canCheck — 재난안전과도 자기 부서 계약만, 2026-11-26). */
            /* 그 항목이 왜 걸리지 않나 — 기술지도는 금액 말고 공사기간(1개월 미만)으로도 빠진다 */
            const whyNot = (r, Lg) => {
                if (Lg.k === 'tech' && ((r.amount >= Lg.min && r.amount < Lg.max) || (r.amount < Lg.min && r.permit))) return '공사기간 1개월 미만';
                if (Lg.k === 'tech' && r.amount >= 1.5e10) return '150억원 이상(120억~150억은 판정 보류)';
                if (Lg.max && r.amount >= Lg.max) return (Lg.max / 1e8).toLocaleString() + '억원 이상';
                return (Lg.min / 1e8 >= 1 ? (Lg.min / 1e8).toLocaleString() + '억원' : (Lg.min / 1e4).toLocaleString() + '만원') + ' 미만';
            };
            /* [수정] — 직접 등록은 그 부서 담당자·재난안전과가 값 전부(+삭제), 반입분은 재난안전과가 구분·감독부서만 */
            const canFix = r => r.src === 'manual' ? (C.canActRow(r) || C.canManage()) : C.canManage();
            /* 수정 이력 건수만 사업명 아래에 남긴다 — [수정] 버튼은 줄 오른쪽 끝 «관리» 칸으로 옮겼다(2026-11-26 사용자 지시:
               사업명 아래 밑줄 글자 «고치기»는 눌러야 할 것으로 안 읽힌다). */
            const fixLink = () => '';   /* 수정 이력은 «이력 N건» 펼침으로 합쳤다(histHtml) */
            /* 줄 오른쪽 끝 [수정] — 연필 아이콘 + 글자. 고칠 수 있는 줄에만 낸다 */
            const ICON_EDIT = '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>';
            /* [확인하기] — 그 계약 감독부서 담당자에게, 걸린 항목이 있을 때. 확인 남은 줄은 채운 버튼으로 눈에 띄게 */
            const editCell = r => '<div class="con-acts">' +
                (canPane(r) ? '<button type="button" id="cn-pane-btn-' + r.id + '" class="btn btn-sm ' + (C.pendingOf(r) ? 'btn-primary' : 'btn-outline') + ' con-edit" aria-expanded="' + (S.pane === r.id ? 'true' : 'false') + '" aria-controls="cn-pane-' + r.id + '" aria-label="' + esc(r.name) + ' — 법정 의무 ' + (S.pane === r.id ? '확인 닫기' : '확인하기') + '" onclick="PG.conPane(\'' + r.id + '\')">' + (S.pane === r.id ? '닫기' : '확인하기') + '</button>' : '') +
                (canFix(r) ? '<button type="button" class="btn btn-sm btn-outline con-edit" onclick="PG.conFix(\'' + r.id + '\')" aria-label="' + esc(r.name) + ' 수정">' + ICON_EDIT + '<span>수정</span></button>' : '') +
                '</div>';
            const legalCols = r => {
                const L = C.legal(r);
                const dash = why => '<span class="con-lna" title="' + why + '">—</span>';
                if (r.cancel === 'Y') return C.LEGAL.map(() => dash('해당 없음 — 해지된 계약'));
                if (L.state === 'na') return C.LEGAL.map(() => dash('해당 없음 — 공사 아님'));
                if (L.state === 'none') return C.LEGAL.map(() => dash('해당 없음 — 기준 금액 미만'));
                if (L.state === 'unknown') return [chip('warning', '금액 확인 필요', '계약금액이 없어 법정 의무를 판정할 수 없습니다 — 재난안전과가 e호조에서 바로잡아 다시 올리면 판정합니다'), dash('금액을 알 수 없음'), dash('금액을 알 수 없음')];
                const c = r.chk || {};
                return C.LEGAL.map(Lg => {
                    const i = L.items.find(x => x.k === Lg.k);
                    if (!i) return dash('해당 없음 — ' + whyNot(r, Lg));
                    if (i.hold) return chip('warning', i.hold === 'period' ? '기간 확인 필요' : '판정 보류', i.hold === 'period' ? '준공예정일이 시작일보다 이릅니다 — e호조에서 바로잡아 다시 올리면 판정합니다' : '토목공사업이면 150억원 미만까지 기술지도 대상인데 업종이 자료에 없어 판정하지 않습니다 — 할 일로 내지 않습니다');
                    /* 칸은 결과만 보인다 — 입력은 줄 아래 확인 패널 한 곳(2026-11-26 UX 재설계: 칸마다 선택 상자면 근거를 적을 자리가 없고
                       입력 자리가 둘이 된다). 근거가 있으면 칩 아래 «근거» 표시 — 마우스를 올리면 근거·고른 사람·시각 */
                    const e = c[i.k], cur = e ? e.v : '';
                    const tip = e ? C.checkText(cur) + ' — ' + e.by + ' · ' + e.at + (e.note ? '\n' + (cur === 'Y' ? '근거' : '사유') + ': ' + e.note : '') : '아직 고르지 않았습니다';
                    /* «해당 없음(법정 제외)»은 칸이 좁아 «해당 없음»으로 줄이고 제외 사유는 툴팁·«사유» 표시로 */
                    return '<span class="con-lres">' + chip(cur === 'Y' ? 'success' : cur === 'N' ? 'danger' : cur === 'X' ? 'info' : 'neutral', cur === 'X' ? '해당 없음' : C.checkText(cur), tip) +
                        (e && e.note ? '<span class="con-lnote" title="' + esc(tip) + '">' + (cur === 'Y' ? '근거' : '사유') + '</span>' : '') + '</span>';
                });
            };
            /* 변경 이력 — 값을 바꾸면 덮이지 않고 쌓인다. 한 번이라도 바꾼 계약에만 «변경 이력 N건»을 낸다.
               «시스템 기록만»(11-20 회의 42:39)이 성립하려면 «누가 했음을 안 함으로 바꿨나»가 남아야 한다. */
            /* 이력 하나로 — 체크 변경 이력과 계약 수정 이력을 «이력 N건» 펼침 하나에 시각순으로(2026-11-26 화면 덜어내기: 둘이 따로 붙어 줄이 무거웠다).
               체크를 처음 고른 기록뿐이고 수정도 없으면 내지 않는다 — 그 사람·시각은 칩 툴팁에 있다 */
            const fixVal = (f, v) => (f === '계약금액' && /^\d+$/.test(String(v || '')) && C.wonShort) ? C.wonShort(Number(v)) : v;
            const histHtml = r => {
                const chk = C.checkLog(r), fix = r.fixLog || [];
                if (!chk.some(e => e.from || e.k === 'recheck') && !fix.length) return '';
                const items = chk.map(e => ({ at: e.at, h: '<b>' + esc(C.actOf(e.k)) + '</b> ' + (e.k === 'recheck' ? esc(recheckText(e.what || '')) + ' — 확인함' : C.checkText(e.from) + ' → ' + C.checkText(e.to) + (e.note ? ' · ' + esc(e.note) : '')) + ' <span class="con-pane-sub">' + esc(e.by) + ' · ' + esc(e.at) + '</span>' }))
                    .concat(fix.map(e => ({ at: e.at, h: '<b>수정</b> ' + esc(e.field) + ' ' + esc(fixVal(e.field, e.from) || '-') + ' → ' + esc(fixVal(e.field, e.to)) + ' <span class="con-pane-sub">' + esc(e.by) + ' · ' + esc(e.at) + (e.reason ? ' · ' + esc(e.reason) : '') + '</span>' })))
                    .sort((a, b) => String(b.at).localeCompare(String(a.at)));
                return '<details class="con-lhist"><summary>이력 ' + items.length + '건</summary><ol>' + items.map(x => '<li>' + x.h + '</li>').join('') + '</ol></details>';
            };
            PG.conRecheckOk = id => { const res = C.clearRecheck(id); if (!res.ok) { V.toast(res.why); return; } V.toast('값이 바뀐 계약을 확인했습니다 — 이력에 남았습니다'); reRender(); };
            /* ── 요약 — 전부 아래 목록(원장)에서 센다 ── */
            const flagN = all.filter(C.flagged).length;
            const fixN = all.filter(C.needsFix).length;
            const imps = C.state().imports, liveImp = C.lastImport();

            /* ── 필터 바 — 채용 사이트형 상세 조건 ──
               검색·정렬 한 줄 → 상세 조건(줄마다 칩 + 건수) → 선택한 조건 칩 줄(하나씩 ✕ · 전체 해제) + 결과 건수·합계.
               건수가 0인 칩은 그리지 않는다(고르면 0건이 되는 선택지는 «있는데 안 보여준다»로 읽힌다) — 단 이미 고른 칩은 남긴다. */
            const won = n => n.toLocaleString('ko-KR') + '원';
            const manText = n => C.wonShort(n) || '0원';
            const facetN = (k, pred) => all.filter(r => match(r, k) && pred(r)).length;
            /* 엑셀 내려받기 — 지금 조건(탭·검색·드롭다운)에 맞는 **전건**(쪽 나눔과 무관), 정렬 그대로. 11-20 회의 05:46 «점검할 때 출력».
               공용 DYV2.tableFile(UTF-8 BOM CSV · 수식 인젝션 방어). 법정 의무는 항목마다 값 + 고른 사람·시각, 꼬리말에 조건·건수. */
            PG.conExport = () => {
                const cell = (r, k) => {
                    const L = C.legal(r);
                    if (L.state === 'na') return '해당 없음(공사 아님)';
                    if (L.state === 'none') return '해당 없음(기준 금액 미만)';
                    if (L.state === 'unknown') return '금액 확인 필요';
                    const it = L.items.find(i => i.k === k);
                    if (!it) return '해당 없음';
                    if (it.hold) return it.label;
                    const c = (r.chk || {})[k];
                    return c ? C.checkText(c.v) + ' (' + c.by + ' ' + c.at + ')' + (c.note ? ' · ' + (c.v === 'Y' ? '근거' : '사유') + ': ' + c.note : '') : '확인 전';
                };
                const head = ['사업명', '구분', '감독부서', '수급업체', '사업자등록번호', '계약 시작', '계약 종료', '계약금액(원)', '출처']
                    .concat(C.LEGAL.map(L => L.act)).concat(['체크 기록(건)']);
                const rows = list.map(r => [r.name, r.cat, C.deptOf(r), r.co || '', r.brn || '', C.startOf(r), r.end || '', C.amountOk(r) ? r.amount : '',
                    r.src === 'ehojo' ? 'e호조 ' + (r.mngNo || '') : r.src === 'gyeyak' ? '계약정보시스템 ' + (r.srcNo || '') + '(예시 자료)' : '직접 등록']
                    .concat(C.LEGAL.map(L => cell(r, L.k))).concat([C.checkLog(r).length]));
                const cond = picked.length ? picked.map(h => h.replace(/<[^>]+>|✕/g, '').trim()).join(' · ') : '조건 없음';
                V.tableFile(['도급관리', '계약목록', S.tab], head, rows, [
                    ['화면', '안전보건관리체계 › 도급관리 · 계약 목록'], ['탭', S.tab], ['조건', cond],
                    ['범위', S.wide ? '모든 기간' : rd.label + '와 기간이 겹치는 계약 · 지난 회차의 확인 남음·안 함 포함'], ['정렬', (SORTS.find(x => x[0] === S.sort) || [])[1] || ''],
                    ['행 수', String(rows.length)], ['기준일', V.today()],
                    ['법정 의무', '공사만 · 계약금액 기준 자동(산업안전보건관리비 2천만원 이상 · 기술지도 1억~120억 · 안전보건대장 50억 이상)'],
                ]);
            };
            /* 조건 드롭다운 한 칸 — 버튼(고른 개수 배지) + 열면 그 아래 체크 목록. 한 드롭다운에는 한 축만 넣는다(Carbon). */
            const fdd = (key, label, n, body) => {
                const open = S.open === key;
                return '<div class="dy-fwrap">' +
                    '<button type="button" id="cn-fb-' + key + '" class="dy-fbtn' + (n ? ' is-set' : '') + '" aria-expanded="' + open + '" aria-controls="cn-fp-' + key + '"' +
                        ' aria-label="' + label + (n ? ' — ' + n + '개 고름' : '') + '" onclick="PG.conOpen(\'' + key + '\')">' + label +
                        (n ? '<span class="dy-fbtn-n" aria-hidden="true">' + n + '</span>' : '') + '<span class="dy-fbtn-c" aria-hidden="true">▾</span></button>' +
                    (open ? '<div class="dy-fpop" id="cn-fp-' + key + '" role="group" aria-label="' + label + ' 조건" onkeydown="PG.conPopKey(event)">' + body +
                        (n ? '<div class="dy-fpop-foot"><button type="button" class="btn btn-sm btn-outline" onclick="PG.conClear(\'' + key + '\')">이 조건 풀기</button></div>' : '') +
                    '</div>' : '') +
                '</div>';
            };
            /* 체크 한 줄 — 옆 숫자는 «이것도 고르면 몇 건»(그 축만 빼고 센 값). 0건인 값은 그리지 않는다(이미 고른 값은 남긴다). */
            const fopt = (key, ix, on, label, n, onchange, title) => (!n && !on) ? '' :
                '<label class="dy-fopt"' + (title ? ' title="' + esc(title) + '"' : '') + '><input type="checkbox" id="cn-o-' + key + '-' + ix + '"' + (on ? ' checked' : '') +
                ' onchange="' + onchange + '; PG.conFocus(\'cn-o-' + key + '-' + ix + '\')"><span>' + esc(label) + '</span><span class="dy-fopt-n">' + n.toLocaleString() + '건</span></label>';
            const fempty = html => html || '<p class="file-hint" style="margin:0;">지금 조건에 해당하는 값이 없습니다</p>';
            const catBody = fempty(C.CATS.map((c, ix) => fopt('cats', ix, S.cats.indexOf(c) >= 0, c, facetN('cats', r => r.cat === c), "PG.conToggle('cats', '" + c + "')")).join(''));
            const rangeOn = S.min != null || S.max != null;
            const bandBody = fempty(C.BANDS.map((b, ix) => fopt('bands', ix, S.bands.indexOf(b.k) >= 0, b.label, facetN('bands', r => C.bandOf(r) === b.k), "PG.conToggle('bands', '" + b.k + "')", b.hint)).join('')) +
                '<div class="dy-fpop-sec">직접 입력 <span class="file-hint">만원 · 한쪽만 넣어도 됩니다</span></div>' +
                '<div class="dy-facet-range" role="group" aria-label="계약금액 직접 입력(만원)">' +
                    '<input type="text" inputmode="numeric" id="cn-min" class="form-input dy-facet-num" aria-label="최소 금액(만원)" placeholder="최소" value="' + (S.min != null ? S.min / 1e4 : '') + '" onkeydown="PG.conRangeKey(event)">' +
                    '<span>~</span>' +
                    '<input type="text" inputmode="numeric" id="cn-max" class="form-input dy-facet-num" aria-label="최대 금액(만원)" placeholder="최대" value="' + (S.max != null ? S.max / 1e4 : '') + '" onkeydown="PG.conRangeKey(event)">' +
                    '<button type="button" class="btn btn-sm btn-outline" onclick="PG.conRange()">적용</button></div>';
            /* 감독부서 — 많이 걸린 순. 길면 목록 안에서만 스크롤한다 */
            const deptCount = {};
            all.filter(r => match(r, 'depts')).forEach(r => { const d = C.deptOf(r); deptCount[d] = (deptCount[d] || 0) + 1; });
            S.depts.forEach(d => { if (!(d in deptCount)) deptCount[d] = 0; });
            const deptAll = Object.keys(deptCount).sort((a, b) => deptCount[b] - deptCount[a] || a.localeCompare(b, 'ko'));
            PG._conDepts = deptAll;
            const deptBody = '<div class="dy-fpop-list">' + fempty(deptAll.map((d, ix) => fopt('depts', ix, S.depts.indexOf(d) >= 0, d || '부서 미기재', deptCount[d], 'PG.conToggleDept(' + ix + ')')).join('')) + '</div>';
            const legalOpts = C.LEGAL.map(L => [L.k, L.act, L.basis]).concat([['none', '해당 없음(공사)', '공사이지만 금액이 법정 기준에 닿지 않습니다'], ['unknown', '금액 확인 필요', '공사인데 계약금액이 비었습니다']]);
            const legalBody = fempty(legalOpts.map((o, ix) => fopt('legals', ix, S.legals.indexOf(o[0]) >= 0, o[1], facetN('legals', r => legalKeys(r).indexOf(o[0]) >= 0), "PG.conToggle('legals', '" + o[0] + "')", o[2])).join(''));
            const etcBody =
                '<label class="dy-fopt" title="e호조 자료 자체를 바로잡아야 하는 계약 — 준공예정일이 시작일보다 이르거나, 반입 계약인데 금액이 0원·빈 값"><input type="checkbox" id="cn-o-etc-0"' + (S.flag ? ' checked' : '') + ' onchange="PG.conSet(\'flag\', this.checked); PG.conFocus(\'cn-o-etc-0\')"><span>자료 확인이 필요한 계약만</span></label>' +
                /* 재난안전과 정리 필요 — 내 할일 «도급 계약 정리» 카드의 목적지(기획 §5). 걸리는 계약이 있거나 이미 켰을 때만 */
                 (C.canManage() && (fixN || S.fixOnly) ? '<label class="dy-fopt" title="재난안전과가 정리할 계약 — 법정 의무가 걸리는데 감독부서를 조직도 부서와 맞추지 못했거나, e호조 공사인데 금액이 0원·빈 값이거나 기간이 뒤집힌 계약(기준일 전 준공 제외)"><input type="checkbox" id="cn-o-etc-2"' + (S.fixOnly ? ' checked' : '') + ' onchange="PG.conSet(\'fixOnly\', this.checked); PG.conFocus(\'cn-o-etc-2\')"><span>재난안전과 정리 필요만</span><span class="dy-fopt-n">' + fixN.toLocaleString() + '건</span></label>' : '') +
                /* 기간 범위는 결과 줄 [모든 기간 보기]와 «… 밖 포함 ✕» 칩 한 곳에서만 묻는다 — 같은 축을 두 컨트롤로 묻지 않는다(2026-11-27 검토) */
                '';
            /* 적용한 조건 — «축: 값» 칩으로, 하나씩 ✕ 또는 전체 해제 */
            const picked = [];
            const pick = (label, fn) => picked.push('<span class="dyp-chip">' + esc(label) + '<button type="button" aria-label="' + esc(label) + ' 조건 풀기" onclick="' + fn + '">✕</button></span>');
            if (S.q) pick('검색: ' + S.q, "PG.conSet('q', '')");
            S.cats.forEach(c => pick('구분: ' + c, "PG.conToggle('cats', '" + c + "')"));
            S.bands.forEach(k => { const b = C.BANDS.find(x => x.k === k); if (b) pick('금액: ' + b.label, "PG.conToggle('bands', '" + k + "')"); });
            if (rangeOn) pick('금액: ' + (S.min != null && S.max != null ? manText(S.min) + ' ~ ' + manText(S.max) : (S.min != null ? manText(S.min) + ' 이상' : manText(S.max) + ' 이하')), 'PG.conRangeClear()');
            S.depts.forEach(d => pick('부서: ' + (d || '부서 미기재'), 'PG.conToggleDept(' + deptAll.indexOf(d) + ')'));
            S.legals.forEach(k => { const o = legalOpts.find(x => x[0] === k); if (o) pick('법정 의무: ' + o[1], "PG.conToggle('legals', '" + k + "')"); });
            if (S.flag) pick('자료 확인 필요만', "PG.conSet('flag', false)");
            if (S.fixOnly && C.canManage()) pick('재난안전과 정리 필요만', "PG.conSet('fixOnly', false)");
            if (S.wide) pick(rd.label + ' 밖 포함', "PG.conSet('wide', false)");
            const condN = picked.length;
            const tabN = t => t === '전체' ? base.length : base.filter(r => inTab(r, t)).length;
            const filterBar =
                '<div class="tabs con-tabs" role="tablist" style="margin-bottom:10px;">' + TABS.map(t =>
                    '<button type="button" role="tab" class="tab' + (S.tab === t ? ' active' : '') + '" aria-selected="' + (S.tab === t) + '" tabindex="' + (S.tab === t ? '0' : '-1') + '" onclick="PG.conTab(\'' + t + '\')" onkeydown="PG.conTabKey(event, \'' + t + '\')">' + t + ' ' + tabN(t).toLocaleString() + '</button>').join('') + '</div>' +
                /* 한 줄 — 검색(왼쪽) · 조건 드롭다운 5개 · 정렬(오른쪽). GitLab Pajamas «search left … sorting right-aligned», 드롭다운 3~5개 */
                '<div class="dy-fbar">' +
                    '<input type="search" id="cn-q" class="form-input" placeholder="사업명·업체·관리번호·부서 검색" aria-label="검색" value="' + esc(S.q) + '" oninput="PG.conQ(this)">' +
                    '<div class="dy-fbar-dd">' +
                        fdd('cats', '구분', S.cats.length, catBody) +
                        fdd('bands', '계약금액', S.bands.length + (rangeOn ? 1 : 0), bandBody) +
                        fdd('depts', '감독부서', S.depts.length, deptBody) +
                        fdd('legals', '법정 의무', S.legals.length, legalBody) +
                        fdd('etc', '기타', (S.flag ? 1 : 0) + (S.fixOnly && C.canManage() ? 1 : 0), etcBody) +
                    '</div>' +
                    '<label class="dy-facet-sort"><span>정렬</span><select class="form-select" aria-label="정렬" onchange="PG.conSort(this.value)">' +
                        SORTS.map(x => '<option value="' + x[0] + '"' + (x[0] === S.sort ? ' selected' : '') + '>' + x[1] + '</option>').join('') + '</select></label>' +
                '</div>' +
                /* 결과 줄 — 건 조건이 있으면 칩, 없으면 지금 보는 범위. 오른쪽에 건수·합계 */
                '<div class="dy-facet-picked" aria-live="polite">' +
                    (condN ? picked.join('') + '<button type="button" class="dy-facet-more" onclick="PG.conReset()">전체 해제</button>'
                        : '<span class="dy-facet-picked-k">' + (S.wide ? '모든 기간의 계약' : '<span title="' + esc(rd.label) + '와 기간이 겹치는 계약만 보입니다 — 지난 회차라도 확인 남음·안 함 계약은 함께 보입니다">' + esc(rd.label) + ' 계약</span>') + '</span>' +
                          /* 기본 보기가 있다는 것과 넓히는 길을 같은 줄에 둔다 — «다 올렸는데 왜 몇 건뿐이지»를 막는다(2026-11-26 QA) */
                          (S.wide ? '' : '<button type="button" class="dy-facet-more" onclick="PG.conSet(\'wide\', true)">모든 기간 보기</button>')) +
                    /* 요약 상자를 걷으며 «자료 확인 필요»가 묻히지 않게 — 있을 때만 한 줄로 */
                    (flagN && !S.flag ? '<button type="button" class="dy-facet-more dy-facet-flag" onclick="PG.conSet(\'flag\', true)">자료 확인 필요 ' + flagN.toLocaleString() + '건 보기</button>' : '') +
                    /* 건수는 탭이 이미 말한다 — 여기서는 금액 합계만 */
                    (sumAmt ? '<span class="dy-facet-total">계약금액 합계 <b title="' + won(sumAmt) + '">' + manText(sumAmt) + '</b></span>' : '') +
                '</div>' +
                '';

            const opsSkin = document.documentElement.getAttribute('data-skin') === 'ops';
            /* 정렬 머리 — 지금 정렬이 이 칸이면 화살표로 방향을 보인다(색만으로 말하지 않는다) */
            const sortHead = (col, label, hi, lo) => {
                const on = S.sort.split('-')[0] === col, asc = S.sort === col + '-asc';
                return '<button type="button" class="dy-sorth' + (on ? ' is-on' : '') + '" onclick="PG.conSortCol(\'' + col + '\')" aria-label="' + label + ' 정렬 — 지금 ' +
                    (on ? (asc ? lo : hi) : '정렬 안 함') + ', 누르면 ' + (on && !asc ? lo : hi) + '">' + label + ' <span aria-hidden="true">' + (on ? (asc ? '▲' : '▼') : '↕') + '</span></button>';
            };
            /* ── 확인 패널 (2026-11-26 UX 재설계) ──
               줄 바로 아래 펼침 · 한 번에 하나. 걸린 항목마다 «무엇을 묻는가» 한 줄 + [확인 전|했음|안 함] + 근거(선택).
               저장 전 값은 S.draft 에 둔다 — 다시 그릴 때 입력 중인 근거를 잃지 않게 그리기 전에 늘 거둔다(captureDraft). */
            const draftOf = r => {
                if (!S.draft || S.draft.id !== r.id) {
                    const d = { id: r.id, items: {} };
                    C.checkItems(r).forEach(i => { const e = (r.chk || {})[i.k]; d.items[i.k] = { v: e ? e.v : '', note: e ? (e.note || '') : '' }; });
                    S.draft = d;
                }
                return S.draft;
            };
            const captureDraft = () => {
                if (!S.draft) return;
                Object.keys(S.draft.items).forEach(k => { const el = document.getElementById('cn-note-' + k); if (el) S.draft.items[k].note = el.value; });
            };
            const draftDirty = r => {
                if (!S.draft || !r) return false;
                return Object.keys(S.draft.items).some(k => {
                    const e = (r.chk || {})[k], d = S.draft.items[k];
                    return (e ? e.v : '') !== d.v || (d.v && (e ? (e.note || '') : '') !== String(d.note || '').trim());
                });
            };
            const H = C.ITEM_HELP || {};
            const paneHtml = r => {
                if (!r) return '';
                const d = draftOf(r), its = C.checkItems(r);
                const left = list.filter(x => x.id !== r.id && myPending(x)).length;
                return '<div class="con-pane" id="cn-pane-' + r.id + '" role="region" aria-label="' + esc(r.name) + ' 법정 의무 확인" onkeydown="PG.conPaneKey(event)">' +
                    '<div class="con-pane-h"><b>법정 의무 확인</b> <span class="con-pane-sub">시스템이 공사 금액으로 걸린 항목을 골랐습니다 — 했는지 고르고, 근거를 한 줄 남겨 주세요(선택 · 첨부는 받지 않습니다).</span></div>' +
                    (r.recheck ? '<div class="con-pane-recheck">금액·기간이 바뀌었습니다 — ' + esc(recheckText(r.recheck.what)) + '. 바뀐 값을 보고 다시 고르거나 ' +
                        '<button type="button" class="btn btn-sm btn-outline" onclick="PG.conRecheckOk(\'' + r.id + '\')">그대로 맞음</button></div>' : '') +
                    its.map((i, n) => {
                        const h = H[i.k] || {}, cur = d.items[i.k] || { v: '', note: '' }, e = (r.chk || {})[i.k];
                        const LBL = { '': '확인 전', Y: '했음', N: '안 함', X: '해당 없음' };
                        const seg = C.valuesOf(i.k).map(v => [v, LBL[v]]).map(o =>
                            '<button type="button" role="radio" aria-checked="' + (cur.v === o[0] ? 'true' : 'false') + '" tabindex="' + (cur.v === o[0] ? '0' : '-1') + '"' +
                            ' class="con-seg-btn' + (cur.v === o[0] ? ' is-on' + (o[0] === 'Y' ? ' is-y' : o[0] === 'N' ? ' is-n' : '') : '') + '"' + (o[0] === 'X' ? ' title="법정 제외 — ' + esc(h.exempt || '') + '"' : '') +
                            ' onclick="PG.conPaneSet(\'' + i.k + '\', \'' + o[0] + '\')" onkeydown="PG.conSegKey(event, \'' + i.k + '\')">' + o[1] + '</button>').join('');
                        return '<div class="con-pane-item">' +
                            '<div class="con-pane-q"><span class="con-pane-no">' + (n + 1) + '</span><div><b>' + esc(C.actOf(i.k)) + '</b>' +
                                '<div class="con-pane-ask">' + esc(h.ask || '') + '</div>' +
                                '<div class="con-pane-sub">«했음» 기준: ' + esc(h.yes || '') + ' · ' + esc(h.ref || i.basis || '') + '</div>' +
                                (h.exempt ? '<div class="con-pane-sub">«해당 없음»(법정 제외): ' + esc(h.exempt) + ' — 사유 필수</div>' : '') + '</div></div>' +
                            '<div class="con-pane-in">' +
                                '<div class="con-seg" role="radiogroup" aria-label="' + esc(C.actOf(i.k)) + '">' + seg + '</div>' +
                                (cur.v ? '<input type="text" id="cn-note-' + i.k + '" class="form-input con-pane-note" maxlength="' + (C.NOTE_MAX || 100) + '" value="' + esc(cur.note || '') + '"' +
                                    ' placeholder="' + (cur.v === 'X' ? '제외 사유(필수) — ' + esc(h.egX || '') : cur.v === 'N' ? '사유(선택) — ' + esc(h.egNo || '') : '근거(선택) — ' + esc(h.eg || '')) + '" aria-label="' + esc(C.actOf(i.k)) + ' ' + (cur.v === 'X' ? '제외 사유(필수)' : cur.v === 'N' ? '사유' : '근거') + '"' + (cur.v === 'X' ? ' aria-required="true"' : '') + '>' : '') +
                                (e ? '<div class="con-pane-sub">지금 기록: ' + C.checkText(e.v) + ' · ' + esc(e.by) + ' · ' + esc(e.at) + '</div>' : '') +
                            '</div></div>';
                    }).join('') +
                    (S.ask ? '<div class="con-pane-ask-close">저장하지 않은 선택이 있습니다. 닫을까요? <button type="button" class="btn btn-sm btn-outline" onclick="PG.conPaneClose(true)">저장하지 않고 닫기</button> <button type="button" class="btn btn-sm btn-primary" onclick="PG.conPaneSave(false)">저장</button></div>' : '') +
                    '<div class="con-pane-foot">' +
                        '<button type="button" class="btn btn-sm btn-secondary" onclick="PG.conPaneClose()">닫기</button>' +
                        '<button type="button" class="btn btn-sm btn-outline" onclick="PG.conPaneSave(false)">저장</button>' +
                        (left ? '<button type="button" class="btn btn-sm btn-primary" onclick="PG.conPaneSave(true)">저장하고 다음 공사 →</button>' : '') +
                    '</div>' +
                '</div>';
            };
            PG.conPane = id => {
                const r = C.get(id); if (!r) return;
                if (!canPane(r)) { V.toast(C.canCheck(r) ? '이 계약에는 확인할 법정 의무가 없습니다' : C.checkDenyMsg(r)); return; }
                if (S.pane === id) { PG.conPaneClose(); return; }
                captureDraft();
                if (S.pane && draftDirty(C.get(S.pane))) { S.ask = true; reRender(); V.toast('먼저 펼친 공사의 선택을 저장하거나 닫아 주세요'); return; }
                S.pane = id; S.draft = null; S.ask = false; S.scroll = true; reRender();
            };
            /* Esc = 닫기(저장 안 한 선택이 있으면 «닫을까요?») · 근거 칸에서 Enter = 저장 — 창(모달)과 같은 손버릇이 통하게 */
            PG.conPaneKey = ev => {
                if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); PG.conPaneClose(); return; }
                if (ev.key === 'Enter' && !ev.isComposing && ev.target && ev.target.classList && ev.target.classList.contains('con-pane-note')) { ev.preventDefault(); PG.conPaneSave(false); }
            };
            PG.conPaneSet = (k, v) => {
                const r = C.get(S.pane); if (!r) return;
                captureDraft(); const d = draftOf(r); if (!d.items[k]) return;
                d.items[k].v = v; if (!v) d.items[k].note = '';
                S.ask = false; reRender();
                setTimeout(() => { const b = document.querySelector('#cn-pane-' + r.id + ' .con-seg[aria-label="' + C.actOf(k) + '"] [aria-checked="true"]'); if (b) b.focus(); }, 0);
            };
            /* 라디오 그룹 키보드 — ←→ 로 옮기며 고른다(WAI-ARIA radiogroup) */
            PG.conSegKey = (ev, k) => {
                if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].indexOf(ev.key) < 0) return;
                ev.preventDefault();
                const order = C.valuesOf(k), d = S.draft && S.draft.items[k]; if (!d) return;
                const n = order.length, i = order.indexOf(d.v), j = (i + (ev.key === 'ArrowLeft' || ev.key === 'ArrowUp' ? n - 1 : 1)) % n;
                PG.conPaneSet(k, order[j]);
            };
            PG.conPaneClose = force => {
                const r = C.get(S.pane); captureDraft();
                if (!force && draftDirty(r)) { S.ask = true; reRender(); return; }
                const id = S.pane; S.pane = ''; S.draft = null; S.ask = false; reRender();
                setTimeout(() => { const b = document.getElementById('cn-pane-btn-' + id); if (b) b.focus(); }, 0);
            };
            PG.conPaneSave = next => {
                const r = C.get(S.pane); if (!r) return;
                captureDraft();
                const d = draftOf(r), before = C.checkState(r);
                /* 먼저 전부 검사한다 — 둘째 항목에서 막히면 첫째만 저장되는 반쪽 저장이 생긴다 */
                const MAXN = C.NOTE_MAX || 100;
                const bad = Object.keys(d.items).find(k => d.items[k].v && String(d.items[k].note || '').trim().length > MAXN);
                if (bad) { V.toast(C.actOf(bad) + ' — 근거(사유)는 ' + MAXN + '자 이내로 적어 주세요'); const n = document.getElementById('cn-note-' + bad); if (n) n.focus(); return; }
                /* «해당 없음(법정 제외)»은 사유가 있어야 한다 — 어느 호(3호·4호)로 빠졌는지 남지 않으면 «안 함»을 숨긴 것과 구별되지 않는다 */
                const noWhy = Object.keys(d.items).find(k => d.items[k].v === 'X' && !String(d.items[k].note || '').trim());
                if (noWhy) { V.toast(C.actOf(noWhy) + ' — «해당 없음»은 제외 사유를 적어 주세요(시행령 §59① 3호 · 4호)'); const n = document.getElementById('cn-note-' + noWhy); if (n) { n.setAttribute('aria-invalid', 'true'); n.focus(); } return; }
                /* 아무것도 바꾸지 않은 [저장] — «저장했습니다»라고 하지 않는다. [저장하고 다음 공사]면 그대로 다음 공사로 */
                if (!draftDirty(r)) {
                    const nx0 = next ? list.find(x => x.id !== r.id && myPending(x)) : null;
                    S.draft = null; S.ask = false;
                    if (nx0) { S.pane = nx0.id; S.page = Math.floor(list.indexOf(nx0) / PAGE) + 1; S.scroll = true; V.toast('바뀐 값이 없습니다 · 다음 공사: ' + nx0.name); reRender(); return; }
                    V.toast('바뀐 값이 없습니다'); return;
                }
                for (const k of Object.keys(d.items)) {
                    const res = C.setCheck(r.id, k, d.items[k].v, d.items[k].note);
                    if (!res.ok) { V.toast(res.why); return; }
                }
                const after = C.checkState(r);
                const moved = (S.tab !== '전체' && S.tab !== TAB_DUE && before !== after) ? Object.keys(TAB_ST).find(t => TAB_ST[t] === after) : '';
                S.draft = null; S.ask = false;
                const nx = next ? list.find(x => x.id !== r.id && myPending(x)) : null;
                if (nx) {
                    S.pane = nx.id; S.page = Math.floor(list.indexOf(nx) / PAGE) + 1; S.scroll = true;
                    V.toast('저장했습니다' + (moved ? ' — «' + moved + '»' + V.josa(moved, '으로', '로') + ' 옮겼습니다' : '') + ' · 다음 공사: ' + nx.name);
                } else {
                    const id = S.pane; S.pane = '';
                    const leftN = list.filter(x => x.id !== r.id && myPending(x)).length;
                    V.toast('저장했습니다' + (moved ? ' — «' + moved + '»' + V.josa(moved, '으로', '로') + ' 옮겼습니다' : '') + (!leftN && !list.some(x => x.id !== r.id && myPending(x)) && !C.pendingOf(r) ? ' · 우리 부서가 확인할 공사를 모두 마쳤습니다' : ''));
                    setTimeout(() => { const b = document.getElementById('cn-pane-btn-' + id); if (b) b.focus(); }, 0);
                }
                reRender();
            };
            /* 법정 3항목은 항목마다 칸 하나 — 줄마다 «산업안전보건관리비 계상»을 되풀이하지 않고 머리에 한 번만 쓴다(2026-11-25 PC 목록 정리) */
            const heads = ['<span class="con-th-name">사업명</span>', '수급업체', sortHead('start', '계약기간', '최신순', '오래된순'),
                   '<span class="con-th-num">' + sortHead('amt', '계약금액', '높은순', '낮은순') + '</span>']
                    /* «산업안전보건관리비»는 한 낱말이라 줄이 안 바뀌어 칸이 넓어진다 — 머리만 «산업안전보건 / 관리비 계상»으로 끊는다(2026-11-26 PC 점검: 1280px 에서 «관리» 칸이 밖으로 밀림) */
                    .concat(C.LEGAL.map(L => '<span class="con-th-legal" title="' + esc(L.act + ' — ' + L.basis) + '">' + (L.k === 'oshcost' ? '산업안전보건<br>관리비 계상' : esc(L.act).replace(' ', '<br>')) + '</span>'))
                    /* 고칠 수 있는 줄이 하나라도 있을 때만 «관리» 칸 — 조회만 하는 사람에게 빈 칸을 내지 않는다 */
                    .concat(pageRows.some(r => canFix(r) || canPane(r)) ? ['<span class="con-th-act">관리</span>'] : []);
            const hasAct = pageRows.some(r => canFix(r) || canPane(r));
            const tableRaw = pageRows.length
                ? tbl(heads, pageRows.map(r => [
                    nameCell(r),
                    /* «(주)·(사)» 같은 머리 뒤에서만 줄을 바꾼다 — 띄어쓰기 없는 업체명이 음절 중간에서 잘리지 않게 */
                    '<div class="con-co">' + (r.co ? esc(r.co).replace(/^(\([^)]{1,4}\))/, '$1<wbr>') : '<span class="con-lna" title="업체 정보 없음">—</span>') + '</div>',
                    periodCell(r), amtText(r)].concat(legalCols(r)).concat(hasAct ? [editCell(r)] : [])
                )).replace('class="table-figma"', 'class="table-figma table-compact con-table"') + (pages > 1 ? V.pager({ page: S.page, pages: pages, total: list.length, fn: 'PG.conPage', label: '계약 목록 페이지' }) : '')
                : '';
            /* 펼친 계약 줄 바로 아래에 확인 패널 줄을 끼운다 — 공용 표 헬퍼(tbl)는 줄 사이 끼우기를 모르므로 줄 표시로 찾아 넣는다 */
            const withPane = h => {
                if (!S.pane || !h) return h;
                const at = h.indexOf('data-row="' + S.pane + '"'); if (at < 0) return h;
                const end = h.indexOf('</tr>', at); if (end < 0) return h;
                return h.slice(0, end + 5) + '<tr class="con-pane-tr"><td colspan="' + heads.length + '">' + paneHtml(C.get(S.pane)) + '</td></tr>' + h.slice(end + 5);
            };
            const table = pageRows.length ? withPane(tableRaw)
                : '<div class="v2-empty">' + (all.length ? (S.tab === '확인 남음' ? '확인할 계약이 없습니다 — 고른 기록은 «모두 했음»·«안 함» 탭에 있습니다.' : '조건에 맞는 계약이 없습니다.') : '아직 올리거나 등록한 계약이 없습니다.' +
                    '<br><span class="file-hint">' + (C.canManage() ? '[e호조 파일 올리기]로 계약대장을 올리면 목록이 만들어집니다.'
                        : '재난안전과가 e호조 계약대장을 올리면 목록이 만들어집니다. e호조에 없는 계약은 [＋ 사업 직접 등록]으로 넣습니다.') + '</span>') + '</div>';

            /* ── «지금 할 일» 칸 (2026-11-26 UX 재설계 — «뭐부터 해야 하는지 페이지 내에서 바로 알 수 있도록») ──
               역할마다 다르다: 감독부서 담당자 = 우리 부서 확인 · 재난안전과 담당자 = ①반입 ②정리 ③부서 현황 · 과장·소장·읍면장 = 우리 부서 현황 · 군수 = 부서 현황.
               할 일이 있는 첫 버튼에 위험성평가와 같은 «지금 할 일» 강조(.dy-now). */
            const me = (window.DYROLE && DYROLE.current && DYROLE.current()) || {};
            const OWNER_ID = (window.DYROLE && DYROLE.OWNER_DEPT) || 'safety';
            const deptName = id => ((V.orgNode && V.orgNode(id)) || {}).name || id;
            PG.conStart = () => {
                S.tab = '확인 남음'; S.depts = me.deptId ? [deptName(me.deptId)] : []; S.wide = false; S.fixOnly = false; S.q = '';
                S.cats = []; S.bands = []; S.legals = []; S.min = null; S.max = null; S.flag = false;
                S.start = true; S.page = 1; reRender();
            };
            PG.conGoFix = () => { S.tab = '전체'; S.fixOnly = true; S.page = 1; reRender(); };
            PG.conGoDepts = () => { S.tab = '확인 남음'; S.depts = []; S.page = 1; S.open = 'depts'; reRender(); };
            PG.conGoTab = (t, dept) => { S.tab = t; S.depts = dept ? [deptName(dept)] : []; S.page = 1; reRender(); };
            const nowBtn = (label, fn, on) => '<button type="button" class="btn btn-sm ' + (on ? 'btn-primary dy-now' : 'btn-outline') + '" onclick="' + fn + '">' + label + '</button>';
            const deptCounts = id => {
                const rs = all.filter(r => C.deptIdOf(r) === id && r.cancel !== 'Y');
                /* «확인 남음» 건수는 탭 건수와 같게 센다 — [확인 남음 보기]를 누른 뒤 보이는 수와 같아야 한다(2026-11-27 개발 확인 1 · 금액 미상 공사 포함) */
                return { todo: rs.filter(r => inTab(r, '확인 남음')).length, no: rs.filter(r => C.checkState(r) === 'no').length, done: rs.filter(r => C.checkState(r) === 'done').length };
            };
            const nowHtml = () => {
                if (opsSkin) return '';
                const wrap = (title, body, act, done, label) => '<div class="con-now' + (done ? ' is-done' : '') + '" role="region" aria-label="' + (label || '지금 할 일') + '">' +
                    '<div class="con-now-main"><div class="con-now-k">' + (label || (done ? '할 일 없음' : '지금 할 일')) + '</div><div class="con-now-t">' + title + '</div>' + (body ? '<div class="con-now-s">' + body + '</div>' : '') + '</div>' +
                    (act ? '<div class="con-now-act">' + act + '</div>' : '') + '</div>';
                const myLine = () => {
                    const t = C.deptTodo(me.deptId);
                    if (!t.n) return null;
                    return { t: '우리 부서(' + esc(deptName(me.deptId)) + ')가 확인할 공사 <b>' + t.n + '건</b>', s: '공사마다 법정 의무를 했는지 고르고 근거를 한 줄 남깁니다' + (t.recheck ? ' · 금액·기간이 바뀐 공사 ' + t.recheck + '건 포함' : '') + '.' };
                };
                if (me.tier === 'staff' && me.deptId && me.deptId !== OWNER_ID) {
                    const m = myLine();
                    if (m) return wrap(m.t, m.s, nowBtn('확인 시작 →', 'PG.conStart()', true));
                    return wrap('우리 부서(' + esc(deptName(me.deptId)) + ')가 확인할 공사가 없습니다', '확인한 기록은 «모두 했음 · 안 함» 탭에 있습니다. e호조에 없는 공사·위탁이 있으면 [＋ 사업 직접 등록]으로 넣습니다.',
                        nowBtn('모두 했음 보기', "PG.conGoTab('모두 했음', '" + me.deptId + "')", false), true);
                }
                if (C.canManage()) {
                    const li = C.lastImport(), days = li ? V.daysTo ? -V.daysTo(String(li.at).slice(0, 10)) : null : null;
                    const step1 = !li || days == null || days > 30;
                    const fixN = C.ownerTodo().n;
                    const byDept = {};
                    all.forEach(r => { const id = C.deptIdOf(r); if (id && C.pendingOf(r)) byDept[id] = (byDept[id] || 0) + 1; });
                    const ds = Object.keys(byDept).sort((a, b) => byDept[b] - byDept[a]);
                    const mine = myLine();
                    const first = step1 ? 1 : fixN ? 2 : mine ? 4 : ds.length ? 3 : 0;
                    const row = (n, on, t, act, ok) => '<li class="con-now-step' + (ok ? ' is-ok' : '') + '"><span class="con-now-no">' + (ok ? '✓' : n) + '</span><span class="con-now-st">' + t + '</span>' + act + '</li>';
                    const steps = '<ol class="con-now-steps">' +
                        row('①', first === 1, '<b>e호조 계약대장 올리기</b><span class="con-now-d" title="반기 시작 전과 매월 1회 올립니다">' + (li ? '마지막 ' + esc(String(li.at).slice(5, 10)) + (days != null ? '(' + (days <= 0 ? '오늘' : days + '일 전') + ')' : '') : '아직 올린 적 없음') + ' · 매월</span>', nowBtn('e호조 파일 올리기', 'PG.conImport()', first === 1), !step1) +
                        row('②', first === 2, '<b>감독부서 정리 ' + fixN + '건</b><span class="con-now-d" title="감독부서를 조직도와 맞추지 못했거나 금액을 알 수 없는 공사">부서·금액을 알 수 없는 공사</span>', fixN ? nowBtn('정리하기', 'PG.conGoFix()', first === 2) : '', !fixN) +
                        row('③', first === 3, '<b>부서 확인 현황' + (ds.length ? ' — ' + ds.length + '곳 남음' : '') + '</b><span class="con-now-d" title="' + esc(ds.map(id => deptName(id) + ' ' + byDept[id]).join(' · ')) + ' — 알림·내 할일은 자동으로 갑니다">' + (ds.length ? ds.slice(0, 2).map(id => esc(deptName(id)) + ' ' + byDept[id]).join(' · ') + (ds.length > 2 ? ' 외' : '') : '확인 남은 부서 없음') + '</span>', ds.length ? nowBtn('부서별로 보기', 'PG.conGoDepts()', first === 3) : '', !ds.length) +
                        (mine ? row('④', first === 4, mine.t + '<span class="con-now-d">재난안전과 공사도 감독부서로서 고릅니다</span>', nowBtn('확인 시작 →', 'PG.conStart()', first === 4), false) : '') +
                        '</ol>';
                    return '<div class="con-now con-now-owner" role="region" aria-label="지금 할 일"><div class="con-now-main"><div class="con-now-k">' + (first ? '지금 할 일' : '할 일 없음') + '</div>' + steps + '</div></div>';
                }
                if (me.tier === 'super' && me.deptId) {
                    const c = deptCounts(me.deptId);
                    return wrap('우리 부서(' + esc(deptName(me.deptId)) + ') 공사 확인 현황 — 확인 남음 <b>' + c.todo + '</b> · 안 함 ' + c.no + ' · 모두 했음 ' + c.done,
                        '체크는 부서 담당자가 합니다. 이 화면에서는 현황만 봅니다.', c.todo ? nowBtn('확인 남음 보기', "PG.conGoTab('확인 남음', '" + me.deptId + "')", false) : '', true, '우리 부서 현황');
                }
                const byDept = {}; all.forEach(r => { const id = C.deptIdOf(r); if (id && C.pendingOf(r)) byDept[id] = (byDept[id] || 0) + 1; });
                const ds = Object.keys(byDept).sort((a, b) => byDept[b] - byDept[a]);
                const noN = all.filter(r => C.checkState(r) === 'no').length;
                return wrap('부서 확인 현황 — 확인 남은 부서 <b>' + ds.length + '곳</b>' + (ds.length ? ': ' + ds.slice(0, 3).map(id => esc(deptName(id)) + ' ' + byDept[id]).join(' · ') + (ds.length > 3 ? ' 외' : '') : '') + ' · «안 함» 남긴 공사 ' + noN + '건',
                    '체크는 각 감독부서 담당자가 합니다. 이 화면에서는 현황만 봅니다.', noN ? nowBtn('안 함 보기', "PG.conGoTab('안 함')", false) : '', true, '현황');
            };
            /* «이 화면은 무엇을 하나요» 안내 줄은 걷었다 — 세 항목 설명은 [사용법](DYHELP 'sbm-contract')으로 옮겼다(2026-11-26 화면 덜어내기) */

            /* 요약 상자는 두지 않는다 — 탭 숫자(확인 남음·안 함·모두 했음·해당 없음)가 같은 말을 한다(§14-12) */
            /* 운영 화면 스킨(캡처용)에서는 운영과 같은 제목·버튼을 쓴다 — 기본 화면은 그대로다. */
            return sectionCard(opsSkin ? '도급·용역·위탁 사업 목록' : '도급·용역·위탁 계약 목록',
                /* 운영 T09 — 목록 위 안내는 할 일만 말한다. 반입 건수·추출 기준일은 출처 줄과 반입 이력이 이미 보인다. */
                nowHtml() + filterBar + table,
                (opsSkin
                    ? (canAct() ? '<button class="btn btn-sm btn-primary" onclick="PG.conAdd()">＋ 사업 등록</button>' : '')
                    : '<div style="display:flex; gap:6px; flex-wrap:wrap;">' +
                        /* 사용법 — 역할별 순서(DYHELP). «이 메뉴를 어떻게 써야 하는지»를 화면에서 바로 찾게 (2026-11-26) */
                        (window.DYHELP && DYHELP.has && DYHELP.has('sbm-contract') ? '<button class="btn btn-sm btn-outline" onclick="DYHELP.open(\'sbm-contract\')">사용법</button>' : '') +
                        '<button class="btn btn-sm btn-outline" onclick="PG.conExport()" title="지금 조건의 계약 전부 · CSV(엑셀에서 열림)">엑셀 내려받기</button>' +
                        /* 채운 버튼은 «지금 할 일» 칸의 강조 버튼 하나만 — 머리 버튼까지 채우면 같은 일을 하는 주 버튼이 둘이 된다(2026-11-27 UI 점검) */
                        (C.canManage() ? '<button class="btn btn-sm btn-outline" onclick="PG.conImport()">e호조 파일 올리기</button>' : '') +
                        (canAct() ? '<button class="btn btn-sm btn-outline" onclick="PG.conAdd()">＋ 사업 직접 등록</button>' : '') +
                      '</div>')) +
            /* 반입 이력은 재난안전과 담당자만 — 감독부서·과장·군수에게는 할 일이 없는 표다(2026-11-26 화면 덜어내기) */
            (imps.length && C.canManage()
                ? sectionCard('반입 이력',
                    tbl(['일시', '올린 사람', '파일', '추출 기준일', '파일의 계약', '신규', '변경', '최근 파일에 없음', '자료 확인 필요', ''], imps.slice().reverse().map(m => [
                        esc(m.at), esc(m.by), esc(m.file), esc(m.extracted), m.total.toLocaleString(), m.added.length.toLocaleString(), m.changed.length.toLocaleString(), m.missingSet.length.toLocaleString(), m.flagged.toLocaleString(),
                        m.undone ? '<span class="rl-ro-none">되돌림</span>'
                            : (m === liveImp && C.canManage() ? '<button class="btn btn-sm btn-outline" onclick="PG.conImportResult(\'' + m.id + '\')">결과</button> <button class="btn btn-sm btn-outline" onclick="PG.conImportUndo(\'' + m.id + '\')">되돌리기</button>'
                                : '<button class="btn btn-sm btn-outline" onclick="PG.conImportResult(\'' + m.id + '\')">결과</button>'),
                    ])).replace('class="table-figma"', 'class="table-figma table-compact con-imp-table"'))
                : '');
        },

        /* ── 개선조치 [SFR-003]: 전 메뉴 자동 유입 → 담당 지정 → 계획 → 완료 보고 → 확인 → 종결 ── */
        improve() {
            const dyn = E.improvements();
            const aDocs = V.docs().filter(d => d.pdca === 'A');

            PG.impNext = id => {
                const imp = E.improvements().find(x => x.id === id);
                if (!imp) return;
                if (imp.status === '접수') {
                    E.openForm({
                        id: 'EDOC-' + id, title: '조치 계획 — ' + imp.title, form: 'F7',
                        ctx: { menuLabel: '개선조치' }, source: '발생원: ' + imp.sourceMenu + (imp.sourceDoc ? ' · ' + imp.sourceDoc : ''),
                        fields: { source: imp.sourceMenu + ' — ' + imp.title, due: imp.due, owner: imp.owner },
                        onChange: () => { E.advanceImprovement(id); render(); },
                    });
                } else if (imp.status === '진행') {
                    V.openModal('조치 완료 보고 — ' + esc(imp.title),
                        '<div class="preset-form-grid">' +
                        '<span class="k">조치 결과</span><textarea placeholder="완료된 조치 내용"></textarea>' +
                        '<span class="k">완료 사진</span>' + DYV2.uploadDrop('조치 전·후 사진 첨부', null, { style: 'padding:14px;' }) + '</div>',
                        '<button class="btn btn-secondary" onclick="DYV2.closeModal()">취소</button>' +
                        '<button class="btn btn-primary" onclick="DYV2.closeModal(); EDOC.advanceImprovement(\'' + id + '\'); PG._r(); DYV2.toast(\'완료 보고 — 확인자 검토 대기\')">완료 보고</button>');
                } else {
                    E.advanceImprovement(id); render();
                    if (E.improvements().find(x => x.id === id).status === '종결') E.notify('개선조치 종결 — ' + imp.title + ' (확인자 검토 완료)');
                }
            };
            PG._r = render;
            PG.impPrevent = () => E.openForm({
                id: 'EDOC-재발방지-' + (dyn.length + 1), title: '재발방지대책 등록', form: 'F7',
                ctx: { menuLabel: '개선조치' }, onChange: render,
            });

            const NEXT_LABEL = { '접수': '조치 계획 등록', '계획': '진행 처리', '진행': '완료 보고', '완료확인': '확인·종결' };
            const dynRows = dyn.map(i => [
                '<b>' + esc(i.title) + '</b>',
                '<span class="chip-mini pdca">' + esc(i.sourceMenu) + '</span>',
                i.owner, i.due || '-',
                stepper(E.IMP_FLOW, i.status),
                i.status === '종결' ? '<span class="chip-mini st-done">종결</span>'
                    : '<button class="btn btn-sm btn-primary" onclick="PG.impNext(\'' + i.id + '\')">' + NEXT_LABEL[i.status] + '</button>',
            ]);
            return statboxes([
                ['danger', dyn.filter(i => i.status !== '종결').length, '처리 중 (실시간)'],
                ['success', dyn.filter(i => i.status === '종결').length, '종결 (실시간)'],
                ['neutral', aDocs.length, '조치 문서 마스터'],
                ['info', aDocs.filter(d => d.status === '완료').length, '마스터 완료'],
            ]) +
            sectionCard('개선조치 처리 목록 — 전 메뉴 자동 유입 (실시간)',
                (dynRows.length
                    ? tbl(['조치 사항', '발생원', '담당', '기한', '처리 단계', ''], dynRows)
                    : '<div class="v2-empty">아직 유입된 개선조치가 없습니다.<br><span style="font-size:12px;">위험성평가 X 판정 · 점검표 X 항목 · 의견청취 조치 분기에서 자동 생성됩니다 — 직접 만들어 보세요.</span></div>') +
                '<p style="font-size:12px; color:var(--text-gray); margin-top:8px;">유입 경로: 위험성평가 부적정(X) · 각 메뉴 점검표 X 항목 · 의견청취/신고 "개선조치 생성" 분기 · 수행평가 미흡</p>',
                '<button class="btn btn-sm btn-primary" onclick="PG.impPrevent()">+ 재발방지대책 등록</button>') +
            sectionCard('조치 문서 마스터 (엑셀 분류본 ' + aDocs.length + '건)',
                tbl(['문서명', '발생 메뉴', '주기', '상태'],
                    aDocs.slice(0, 8).map(d => [esc(d.name), d.daemenu === '확인필요' ? V.unassignedBadge() : '<span class="chip-mini pdca">' + esc(d.daemenu) + '</span>', esc(d.cycle), ST(d.status)])) +
                /* 2026-09-03 — «업무문서 > 이행문서»는 대메뉴도 화면도 없는 이름이었다.
                   지금 전체를 보는 자리는 업무 관리 > 문서 목록이다. */
                '<p style="font-size:12px; color:var(--text-gray); margin-top:8px;">외 ' + (aDocs.length - 8) + '건 — <a href="cmp-docs.html" style="color:var(--main-dark);">업무 관리 &gt; 문서 목록</a>에서 전체 조회</p>');
        },

        /* ── 의무 이행점검 [SFR-008·014] ──────────────────────────────────
         * 2026-07-30 회의: 이 화면의 본질은 "부서·사업장이 실제로 했는지 훑는 것"이다.
         *   참석자1 "안전보건 관리 체계 안에 산업 시민 재해 이행 점검을 넣어야 돼요.
         *            그 안에 경영 방침도 있고 교육도 있고 다 있어요. 그걸 연계시키게끔"
         * 그래서 §4/§5 조문 축(기존) 위에 **부서 전수 축(신규)** 을 얹는다.
         * 중대재해처벌법은 중대산업재해(§4·§5)와 중대시민재해(§9·시행령 §10·§11) 두 축이고
         * 담양군은 양쪽 다 적용 대상이라 부서 점검도 두 축으로 나눈다(CLAUDE.md §10 검증 6문 ④).
         * 관계 법령 목록이 오기 전에는 확인된 공통 항목만 쓰고 목록 미완결을 표시한다. */
        comply() {
            /* 배포·검토 화면 진입·마감은 **재난안전과 담당자** 일이다 — canAct()(부서 미지정)는 부서 담당자도
               통과시켜 운영에서 부서 계정에 [반기 마감]이 뜨던 것과 같은 구멍이 된다(운영 재검수 2-1). */
            const ownerOK = () => !window.DYROLE || DYROLE.canAct(DYROLE.OWNER_DEPT);
            const ownerGate = (what) => { if (ownerOK()) return false; V.toast(what + (V.josa ? V.josa(what, '은', '는') : '은(는)') + ' 재난안전과 담당자가 합니다.'); return true; };
            /* 반기 마감 보고 상신 — **결재선을 묻고 검사한 뒤** 올린다.
             * 종전에는 이 버튼이 결재선을 묻지도 검사하지도 않고 곧바로 안내 팝업을 띄웠고,
             * 팝업은 **검증되지 않은 기본 결재선**을 「상신 완료」로 인쇄했다 — 재난안전과장이
             * 누르면 「기안 홍길동 → 검토 김중대 → **결재 홍길동**」처럼 기안자와 결재자가
             * 같은 결재선이 올라간 것처럼 보였다(2026-08-28 검수 B-1).
             * 회차도 '2026 상반기' 로 박혀 있어 다른 반기를 골라도 그대로였다.
             *
             * 이행점검은 **결재 결과를 받지 않는 도메인**이다(공통 §7-4) — 결재 결과가
             * 후속 업무를 열지 않으므로 `결재중` 하나만 만들고 진행은 온나라에서 확인한다. */
            /* 상신 기록은 회차별로 **저장소에** 남긴다 — 화면 메모리에만 두면 다시 들어올 때 «상신 전»으로
               보여 같은 회차를 또 올릴 수 있었다. 상신하면 그 회차(두 축)를 잠근다 — 군수에게 올라간 보고와
               시스템 값이 갈리면 안 된다. 반려·반송 회신이 오면 풀린다(연계 회신 몫). */
            const closedOf = (per) => (window.DEPTCHK && DEPTCHK.flow) ? DEPTCHK.flow.closed(per) : null;
            const lockOf = (per) => { const c = closedOf(per); return c && (c.status === '기안함 전송' || c.status === '결재중' || c.status === '결재완료') ? c.status : ''; };
            PG.cmpClose = () => {
                if (ownerGate('반기 마감 보고')) return;
                const per = periodLabel(S.period);
                if (lockOf(S.period)) { V.toast(per + ' 마감 보고는 이미 온나라로 보냈습니다.'); return; }
                const ax = Object.keys(AXES).map(k => {
                    const key = AXES[k].key + '|' + S.period, d = DEPTCHK.flow.dist(key);
                    return { k, label: AXES[k].label, dist: d, s: d ? DEPTCHK.summary(key, { dist: d }) : null };
                });
                if (!ax.some(a => a.dist)) { V.toast('배포한 점검이 없는 회차입니다 — 점검표를 먼저 배포하세요.'); return; }
                /* 상신을 막지는 않는다(전 부서 제출을 게이트로 걸면 보고가 갇힌다, CLAUDE.md §14-9) —
                   대신 무엇이 빠진 채 올라가는지 밝힌다. 미제출과 미이행은 따로 센다. */
                const line = a => a.dist
                    ? '<li><b>' + esc(a.label) + '</b> — 대상 ' + a.s.total + ' · 제출 ' + a.s.submitted + ' · 확인 완료 ' + a.s.ok +
                      ' · <b>미제출 ' + a.s.none + '</b> · 확인 대기 ' + a.s.wait + ' · 반려 ' + a.s.returned + ' · 일부 미이행 ' + a.s.todo + '</li>'
                    : '<li><b>' + esc(a.label) + '</b> — 배포하지 않음</li>';
                /* 보고서 미리보기 — 무엇을 올리는지 보고 상신한다(기안 → 미리보기 → 상신, CLAUDE.md §7-1 의 순서).
                   지면은 화면 값을 그대로 옮긴다(정의서 SCR-SBM-006 §6 «반기 마감 보고의 지면»):
                   회차·배포 내용 · 축별 요약 · 부서별 표(대상 부서만) · 일부 미이행과 조치계획 · 미제출 부서. */
                const FL = DEPTCHK.FLOW_LABELS;
                const progLbl = { NONE: '미제출', WAIT: '미확인', RETURNED: '반려', OK: '확인 완료' };
                const sec = a => {
                    if (!a.dist) return '<h4 style="margin:16px 0 6px;">' + esc(a.label) + '</h4><p class="file-hint">이 회차는 배포하지 않았습니다.</p>';
                    const key = AXES[a.k].key + '|' + S.period;
                    const tg = DEPTCHK.depts().filter(d => DEPTCHK.isTarget({ dist: a.dist }, d.id));
                    const rowsAll = tg.map(d => ({ d, p: DEPTCHK.progressOf(key, d.id, { dist: a.dist }), st: DEPTCHK.stateOf(key, d.id) }));
                    const miss = rowsAll.filter(r => r.st.exists && r.st.status === 'TODO');
                    const none = rowsAll.filter(r => r.p === 'NONE');
                    return '<h4 style="margin:16px 0 6px;">' + esc(a.label) + '</h4>' +
                        '<p style="font-size:var(--fs-12);">배포 ' + esc(a.dist.at) + ' · 기한 ' + esc(a.dist.due) + ' · 양식 제' + (a.dist.ver || 1) + '판 · ' +
                        '대상 ' + a.s.total + ' · 제출 ' + a.s.submitted + ' · 확인 완료 ' + a.s.ok + ' · 전 항목 이행 ' + a.s.done + ' · 일부 미이행 ' + a.s.todo + ' · 해당없음 ' + a.s.na + ' · 미제출 ' + a.s.none + '</p>' +
                        tbl(['부서', '진행', '결과', '해당없음 사유', '제출일'], rowsAll.map(r => [esc(r.d.name), progLbl[r.p] || '-',
                            r.st.exists ? FL[r.st.status] : '-', r.st.exists && r.st.status === 'NA' ? esc(r.st.naReason || '사유 미기재') : '',
                            r.st.exists ? esc(r.st.submittedAt || '') + (a.dist.due && (r.st.submittedAt || '') > a.dist.due ? ' (지연)' : '') : '-'])) +
                        '<p style="font-size:var(--fs-13); font-weight:700; margin:10px 0 4px;">일부 미이행 사항과 조치계획</p>' +
                        (miss.length ? tbl(['부서', '미이행 내용', '조치계획', '예정일'], miss.map(r => [esc(r.d.name), esc(r.st.missText || ''), esc(r.st.plan || ''), esc(r.st.planDue || '')]))
                                     : '<p class="file-hint">없음</p>') +
                        (() => {
                            /* 지난 반기 미이행의 조치 결과 — 시행령 §5②2 «필요한 조치»가 실제로 되었는지 보고하는 자리 */
                            const cs = DEPTCHK.carrySummary(key, { dist: a.dist });
                            if (!cs.total) return '';
                            return '<p style="font-size:var(--fs-13); font-weight:700; margin:10px 0 4px;">지난 반기 미이행 조치 결과 (' + cs.done + ' / ' + cs.total + '곳 조치 완료)</p>' +
                                tbl(['부서', '지난 반기 미이행', '조치계획(예정일)', '조치 결과'], cs.list.map(x => [esc(x.dept.name), esc(x.carry.missText), esc(x.carry.plan) + ' (' + esc(x.carry.planDue) + ')',
                                    x.action ? esc(DEPTCHK.CARRY_LABEL[x.action.state] || '') + ' — ' + esc(x.action.text || '') : '보고 없음']));
                        })() +
                        '<p style="font-size:var(--fs-13); font-weight:700; margin:10px 0 4px;">미제출 부서</p>' +
                        '<p style="font-size:var(--fs-12);">' + (none.length ? none.map(r => { const n = DEPTCHK.remindLog(key, r.d.id).length; return esc(r.d.name) + (n ? ' (독촉 ' + n + '회)' : ''); }).join(' · ') : '없음') + '</p>';
                };
                const unconfirmed = ax.reduce((n, a) => n + (a.s ? a.s.wait + a.s.returned : 0), 0);
                V.openModal(per + ' 의무이행 점검 마감 보고 — 문서 미리보기',
                    '<div class="pdf-noprint check-notice" style="margin-bottom:10px;">군수께 올라갈 보고 내용입니다. 이 지면은 <b>PDF로 만들어 붙임 1</b>로 보내고 본문은 «붙임 문서를 결재 요청합니다.» 한 줄입니다. <b>[온나라로 보내기]</b>를 누르면 온나라 기안함으로 가고 이 회차는 잠깁니다. 검토·결재는 온나라에서 지정합니다.' +
                        (unconfirmed ? '<br><b>확인되지 않은 줄 ' + unconfirmed + '건</b>은 «미확인»·«반려»로 그대로 올라갑니다.' : '') + '</div>' +
                    '<div class="cmp-report" style="border:1px solid var(--card-line); border-radius:var(--radius-card); padding:16px 18px; max-height:56vh; overflow:auto;">' +
                        '<h3 style="text-align:center; margin:0 0 4px;">' + esc(per) + ' 중대재해 예방을 위한 안전·보건 확보의무 이행점검 결과 보고</h3>' +
                        ax.map(sec).join('') +
                    '</div>',
                    '<button class="btn btn-secondary" onclick="DYV2.closeModal()">취소</button>' +
                    '<button class="btn btn-primary" onclick="PG._cmpCloseGo()">온나라로 보내기</button>');
                /* 마감 보고도 **온나라로 기안까지만 보낸다**(운영 결정 2026-11-06 — 시달 공문과 같은 방식).
                   결재선을 받지 않고 연계기안함으로 보낸 뒤, 담당자가 온나라에서 검토·결재를 지정해 상신한다.
                   보내는 순간 그 회차(두 축)를 잠근다 — 군수 보고로 올라간 값과 시스템 값이 갈리면 안 된다. */
                PG._cmpCloseGo = () => {
                    if (ownerGate('반기 마감 보고')) return;
                    /* 마감 보고 차례 전(전 부서 확인 완료도, 기한 경과도 아님)에는 막지 않되(정의서 §1-9 — 전 부서 제출을
                       게이트로 걸면 보고가 갇힌다) 무엇이 끝나지 않았는지 숫자로 경고한다. 잠그면 남은 부서는 제출할 수 없다. */
                    const notNone = ax.reduce((n, a) => n + (a.s ? a.s.none : 0), 0);
                    const notOk = ax.reduce((n, a) => n + (a.s ? a.s.wait + a.s.returned : 0), 0);
                    const early = !(DEPTCHK.closeReady && DEPTCHK.closeReady(S.period));
                    const dues = ax.filter(a => a.dist).map(a => a.dist.due).sort();
                    const warnEarly = early && (notNone || notOk)
                        ? '<div class="rskdoc-lock-warn" style="margin-bottom:8px;"><b>아직 ' + (notNone ? notNone + '개 부서 미제출' : '') + (notNone && notOk ? ' · ' : '') + (notOk ? notOk + '개 부서 미확인' : '') +
                          '</b> — 지금 보내면 이 회차가 잠겨 남은 부서는 결과를 낼 수 없고 되돌릴 수 없습니다.' +
                          (dues.length ? ' 제출 기한은 ' + esc(dues[dues.length - 1]) + '입니다.' : '') +
                          ' 보통은 전 부서 확인을 마치거나 기한이 지난 뒤(«마감 보고 차례») 보냅니다.</div>'
                        : '';
                    V.openModal('온나라로 보내면 되돌릴 수 없습니다',
                        '<div class="rskdoc-send">' + warnEarly + '<div class="rskdoc-lock-warn"><b>보내는 순간 ' + esc(per) + ' 이행점검(두 축)이 잠깁니다 — 제출·검토·배포 수정이 모두 막힙니다.</b><br>' +
                        '<span class="file-hint">보고 공문은 온나라 연계기안함에 들어갑니다. 검토·결재를 지정해 상신하는 것은 온나라에서 합니다. 반려·반송되면 다시 열립니다.</span></div></div>',
                        '<button class="btn btn-secondary" onclick="PG.cmpClose()">← 미리보기</button>' +
                        '<button class="btn btn-primary" onclick="PG._cmpCloseSend()">보내기</button>');
                };
                PG._cmpCloseSend = () => {
                    if (ownerGate('반기 마감 보고')) return;
                    if (lockOf(S.period)) { V.closeModal(); return; }
                    const p = (window.DYROLE && DYROLE.current()) || {};
                    let n = 4680; try { n = (+sessionStorage.getItem('dy-cmpclose-seq') || 4680) + 1; sessionStorage.setItem('dy-cmpclose-seq', String(n)); } catch (e) {}
                    const rec = { at: V.today(), status: '기안함 전송', by: p.name || '', byUid: p.uid || '', docNo: '재난안전과-' + n, title: per + ' 의무이행 점검 결과 보고' };
                    DEPTCHK.flow.setClosed(S.period, rec);
                    V.openModal('온나라 기안함에 보냈습니다',
                        DYDOC.sentHtml({
                            lead: '마감 보고 공문을 온나라 연계기안함에 보냈고, ' + per + ' 이행점검을 잠갔습니다.',
                            status: '기안함 전송',
                            rows: [
                                ['문서', rec.title],
                                ['연계 번호', rec.docNo, '문서번호는 결재가 끝나면 온나라가 부여합니다.'],
                                ['붙임', '1. ' + rec.title + '(PDF)', '본문은 «붙임 문서를 결재 요청합니다.» 한 줄입니다.'],
                                ['다음 할 일', '온나라 기안함에서 검토·결재를 지정해 상신하세요.', '온나라에서 반려·반송되면 이 회차가 다시 열립니다.']
                            ]
                        }),
                        '<button class="btn btn-primary" onclick="DYV2.closeModal()">확인</button>');
                    render();
                };
            };
            /* ── 부서별 이행 현황 (전수) ── */
            if (!window.COMPLY_STATE) {
                /* 딥링크 — 내 할일 «확인 대기» 카드가 그 축·회차로 곧바로 연다 */
                const q = new URLSearchParams(location.search);
                window.COMPLY_STATE = { axis: q.get('axis') === 'citizen' ? 'citizen' : 'industrial' };
                if (/^\d{4}-H[12]$/.test(q.get('period') || '')) window.COMPLY_STATE.period = q.get('period');
            }
            const S = window.COMPLY_STATE;
            S.axis = S.axis || 'industrial';
            /* 회차 축 — 이행점검은 **반기**다. key 에 회차가 없으면 상·하반기가
               한 행을 공유해 5월에 찍은 이행이 11월 업무를 완료로 만든다.
               기본값은 오늘이 속한 반기(DYV2.today() 파생 — 시드에 박지 않는다). */
            const _t = DYV2.today();
            S.period = S.period || (_t.slice(0, 4) + (+_t.slice(5, 7) <= 6 ? '-H1' : '-H2'));
            PG.cmpPeriod = (v) => { S.period = v; render(); };
            /* 회차 표기는 한 곳에서 — 상신 제목·버튼 문구가 갈리지 않게 한다 */
            const periodLabel = (v) => String(v || '').replace(/^(\d{4})-H([12])$/, (m, y, h) => y + ' ' + (h === '1' ? '상반기' : '하반기'));
            const periodOpts = [];
            [+_t.slice(0, 4), +_t.slice(0, 4) - 1].forEach(y => {
                periodOpts.push({ v: y + '-H2', label: y + '년 하반기' });
                periodOpts.push({ v: y + '-H1', label: y + '년 상반기' });
            });
            /* 회차 선택지에 그 회차 상태를 붙인다 — 열기 전에 «배포 전 / 진행 중 / 기한 경과 / 마감 보고됨»을 안다 */
            const periodState = (v, axKey) => {
                if (window.DEPTCHK && DEPTCHK.flow) {
                    const c = DEPTCHK.flow.closed(v);
                    if (c && (c.status === '기안함 전송' || c.status === '결재중' || c.status === '결재완료')) return '마감 보고됨';
                    const d = DEPTCHK.flow.dist(axKey + '|' + v);
                    if (!d) return '배포 전';
                    return V.today() > d.due ? '기한 경과' : '진행 중';
                }
                return '';
            };
            const AXES = {
                industrial: { key: 'comply-industrial', label: '중대산업재해 이행점검',
                              note: '종사자 안전·보건 확보의무(중처법 §4·§5) 이행 여부를 부서·사업장 단위로 점검합니다.' },
                citizen:    { key: 'comply-citizen',    label: '중대시민재해 이행점검',
                              note: '공중이용시설·원료제조물 이용자 안전 확보의무(중처법 §9 · 시행령 §10·§11) 이행 여부를 점검합니다.' },
            };
            const axis = AXES[S.axis];
            const cmpKey = axis.key + '|' + S.period;
            PG.cmpAxis = (a) => { S.axis = a; render(); };
            /* DEPTCHK 위임 래퍼 — 표의 버튼이 부르는 전역 진입점 */
            /* ── 시달 공문 — 점검 배포는 «각 부서에 보내는 온나라 공문의 상신»과 한 행위다(2026-11-12 사용자 지시) ──
             * 골격은 공용 DYDOC(기안 → 미리보기 → 상신, CLAUDE.md §7-1) 위에 얹는다. 본문은 자동 생성하지 않고
             * 삽입 칩만 건넨다. 수신은 «수신자 참조 · 대상 부서», 붙임은 배포할 점검표 양식(미리 고른 채)과
             * 별지 «점검 대상 부서». 상신하는 순간 기안 중이던 배포 내용이 배포가 되고 대상 부서에 알림이 간다.
             * 이행점검 시달 공문은 결재 결과를 사람이 옮겨 적지 않는다(공통 §7-4 — 연계 회신만 반영). */
            if (window.DYDOC && !window.CMPDOC) {
                const keyLbl = (key) => {
                    const ax = /citizen/.test(key) ? '중대시민재해' : '중대산업재해', per = key.split('|')[1] || '';
                    return { ax, per, perLbl: per.replace(/^(\d{4})-H([12])$/, (m, y, h) => y + '년 ' + (h === '1' ? '상반기' : '하반기')) };
                };
                const dn = (id) => (DEPTCHK.depts().filter(d => d.id === id)[0] || {}).name || id;
                DYDOC.define({
                    /* 단순 기안 — 결재선을 받지 않고(운영 결정 2026-11-06), 문서 종류·수신·붙임은 고정해 보여만 준다 */
                    ns: 'CMPDOC', lkey: 'dy-cmpdoc-apprline-v1', simple: true, attachSource: () => '[기안 버리기] 뒤 [점검 배포]에서 점검 양식을 ' + PG.cmpFormMax() + '개 이하로 다시 올리세요.',
                    targetOf: (key) => {
                        const pend = DEPTCHK.flow.pending(key), dist = DEPTCHK.flow.dist(key);
                        const src = pend || dist; if (!src) return null;
                        return Object.assign({ key, pend, dist }, keyLbl(key), { src });
                    },
                    subjectOf: (t) => t.perLbl + ' ' + t.ax + ' 이행사항 자체점검 실시 통보',
                    titleOf: (t) => t.perLbl + ' 중대(' + (t.ax === '중대시민재해' ? '시민' : '산업') + ')재해 이행사항 자체점검 실시 통보',
                    initOf: () => ({ docType: '외부발송', to: '수신자 참조' }),
                    /* 수신처 — 기본값은 배포 대상 부서 전부, 공용 조직도로 더하거나 뺀다(2026-11-12).
                       수신처는 «공문이 가는 곳», 배포 대상은 «시스템 할 일이 가는 곳»이라 서로 바꾸지 않는다 —
                       갈리면 그 사실만 알린다. 지면 표기는 부서장 직위(«○○과장»). */
                    recipientsDefault: (t) => (t.src.targets || []).slice(),
                    recipientsDefaultLabel: '이 회차 점검 대상 부서 전부',
                    recipientName: (id) => dn(id) + '장',
                    recipientWarn: (t, ids) => {
                        const tg = t.src.targets || [];
                        const noDoc = tg.filter(id => ids.indexOf(id) === -1), extra = ids.filter(id => tg.indexOf(id) === -1);
                        return [
                            noDoc.length ? '공문을 받지 않는 점검 대상 ' + noDoc.length + '곳(' + esc(noDoc.map(dn).join(', ')) + ') — 시스템 할 일·알림만 받습니다' : '',
                            extra.length ? '점검 대상이 아닌 수신처 ' + extra.length + '곳(' + esc(extra.map(dn).join(', ')) + ') — 공문만 받고 결과 제출 대상은 아닙니다' : '',
                        ].filter(Boolean).join('<br>');
                    },
                    canDraft: () => ownerOK() ? { ok: true } : { ok: false, why: '점검 배포(시달 공문)는 재난안전과 담당자가 합니다.' },
                    ready: (t) => t.pend ? { ok: true } : { ok: false, why: '이미 배포된 회차입니다.' },
                    chips: (t) => [
                        { label: '실시 안내', text: '1. ' + t.perLbl + ' ' + t.ax + ' 예방을 위한 안전·보건 확보의무 이행사항 자체점검을 아래와 같이 실시하오니, 부서별로 점검표를 작성하여 기한 내 제출하여 주시기 바랍니다.' },
                        { label: '점검 개요', text: '  가. 점검 대상: 붙임 별지의 ' + (t.src.targets || []).length + '개 부서\n  나. 제출 기한: ' + t.src.due + '\n  다. 제출 방법: 중대재해 통합관리시스템 › 안전보건관리체계 › 이행점검에서 점검표를 내려받아 작성(부서장 확인)한 뒤 [결과 제출]' },
                        { label: '미이행 작성 안내', text: '  라. 일부 항목이 이행되지 않은 경우 미이행 내용과 조치계획·조치 예정일을 함께 적어 제출' },
                    ].concat(t.src.note ? [{ label: '배포 안내 문구', text: '  마. ' + t.src.note }] : []),
                    attachOf: (t) => (t.src.forms || []).map(f => ({ label: f.name, meta: '점검표 양식', size: f.size, on: true })),
                    /* 보낸 공문의 별지는 **보낼 때의 대상 부서**(doc.targets) — 배포 뒤 대상을 고쳐도 이미 보낸 시달 공문은 그대로다 */
                    annexes: (t, d) => [{ title: '점검 대상 부서', html: tbl(['연번', '부서', '받는 사람'], ((d && d.targets) || t.src.targets || []).map((id, i) => [String(i + 1), esc(dn(id)), esc(DEPTCHK.workText ? DEPTCHK.workText(id) : (window.DYADM && DYADM.contactText ? DYADM.contactText(id) : '부서 담당자'))])) }],
                    lockNote: '보내는 순간 대상 부서에 점검이 배포됩니다(할 일·알림). 배포를 취소할 수 없습니다.',
                    sentNote: '시달 공문을 온나라 연계기안함에 보냈고, 대상 부서에 점검이 배포되었습니다.',
                    /* 연계 번호(임시 채번) — 교육 공문과 같은 «처리과-일련» 모양. 문서번호는 결재가 끝나면 온나라가 준다 */
                    nextNo: () => { let n = 4580; try { n = (+sessionStorage.getItem('dy-cmpdoc-seq') || 4580) + 1; sessionStorage.setItem('dy-cmpdoc-seq', String(n)); } catch (e) {} return '재난안전과-' + n; },
                    docsFor: (t) => (t.dist && t.dist.docs) || [],
                    save: (t, doc) => {
                        const p = t.pend; if (!p) return;
                        doc.targets = (p.targets || []).slice();
                        DEPTCHK.flow.setDist(t.key, Object.assign({}, p, { at: V.today(), ver: 1, changedAt: '', docs: [doc] }));
                        DEPTCHK.flow.setPending(t.key, null);
                        /* 대상 부서에 알림 — 받는 사람이 할 일이 있다(결과 제출) */
                        /* 받는 사람 = 할 수 있는 사람 — 지정 담당자, 없으면 그 부서 실무자 전원(DEPTCHK.notify) */
                        (p.targets || []).forEach(id => DEPTCHK.notify({ kind: 'dist', key: t.key, deptId: id, due: p.due }));
                    },
                });
                window.CMPDOC.registerRefresh(render);
            }
            /* 배포 흐름(2026-11-12) — 재난안전과 배포 → 부서 [결과 제출] → 재난안전과 [확인]/[보완 요청] → 마감 보고·잠금 */
            const curDist = () => DEPTCHK.flow.dist(cmpKey);
            const cmpOpts = () => ({
                ns: 'PG.CMPCHK', title: axis.label + ' 결과 제출', periodLabel: periodLabel(S.period) + ' ' + axis.label,
                flow: { dist: curDist(), locked: lockOf(S.period), period: S.period },
                formDl: 'PG.cmpDl',
                onChange: render,
            });
            PG.CMPCHK = {
                open: (id) => DEPTCHK.open(cmpKey, id, cmpOpts()),
                setStatus: (v) => DEPTCHK.setStatus(v),
                addPhoto: (files) => DEPTCHK.addPhoto(files),
                mDelPhoto: (i) => DEPTCHK.mDelPhoto(i),
                save: () => DEPTCHK.save(),
                delPhoto: (id, i) => { DEPTCHK.delPhoto(cmpKey, id, i); render(); },
                remind: (id) => DEPTCHK.remind(cmpKey, id, cmpOpts()),
                remindAll: () => DEPTCHK.remindAll(cmpKey, cmpOpts()),
                doRemindAll: () => DEPTCHK.doRemindAll(cmpKey, cmpOpts()),
                unsubmit: (id) => DEPTCHK.unsubmit(cmpKey, id, cmpOpts()),
                doUnsubmit: (id) => DEPTCHK.doUnsubmit(cmpKey, id, cmpOpts()),
                review: (id) => DEPTCHK.review(cmpKey, id, cmpOpts()),
                doConfirm: (id) => DEPTCHK.doConfirm(cmpKey, id, cmpOpts()),
                doReturn: (id) => DEPTCHK.doReturn(cmpKey, id, cmpOpts()),
                uncfm: (id) => DEPTCHK.uncfm(cmpKey, id, cmpOpts()),
                doUncfm: (id) => DEPTCHK.doUncfm(cmpKey, id, cmpOpts()),
                dl: (id, i) => DEPTCHK.download(cmpKey, id, i),
                setCarry: (v) => DEPTCHK.setCarry(v),
            };

            /* ── 점검 배포 (재난안전과) ──────────────────────────────────────
             * 회차마다 «무엇을(양식) · 누구에게(대상 부서) · 언제까지(기한)» 내려보냈는지가 남아야
             * 그 반기에 무엇을 점검했는지 증명할 수 있다. 배포하면 대상 부서 내 할일에 «결과 제출»이 뜬다. */
            const prevPeriod = (p) => { const y = +p.slice(0, 4), h = p.slice(-1); return h === '2' ? y + '-H1' : (y - 1) + '-H2'; };
            const periodEnd = (p) => p.slice(0, 4) + (p.slice(-1) === '1' ? '-06-30' : '-12-31');
            const submittedIds = () => DEPTCHK.depts().filter(d => DEPTCHK.stateOf(cmpKey, d.id).exists).map(d => d.id);
            PG._distSel = () => (PG._DF ? PG._DF.sel : {});
            PG._distTog = (id, on) => {
                if (!PG._DF) return;
                if (!on && PG._DF.edit && submittedIds().indexOf(id) !== -1) {
                    V.toast('이미 제출한 부서는 대상에서 뺄 수 없습니다.'); PG._DF.sel[id] = true;
                    if (window.ORGPICK) ORGPICK.refreshDepts('cmp-dist-depts'); return;
                }
                if (on) PG._DF.sel[id] = true; else delete PG._DF.sel[id];
            };
            PG.cmpDistOpen = () => {
                if (ownerGate('점검 배포')) return;
                if (lockOf(S.period)) { V.toast('마감 보고된 회차는 바꿀 수 없습니다.'); return; }
                const cur = curDist();
                const prev = DEPTCHK.flow.dist(axis.key + '|' + prevPeriod(S.period));
                const tg = cur ? cur.targets : (S.axis === 'citizen' ? DEPTCHK.flow.civilDefaultTargets() : DEPTCHK.depts().map(d => d.id));
                PG._DF = { edit: !!cur, forms: cur ? cur.forms.slice() : [], formsChanged: false, note: cur ? cur.note : (prev ? prev.note : ''),
                    due: cur ? cur.due : periodEnd(S.period), sel: tg.reduce((m, id) => { m[id] = true; return m; }, {}), prev };
                PG._cmpDistRender();
            };
            /* 배포 양식은 시달 공문의 붙임으로 그대로 간다 — 공문 붙임 한도(별지 «점검 대상 부서» 1개 포함) 안에서만 받는다.
               공문 화면에는 붙임을 빼는 수단이 없어, 여기서 막지 않으면 보낼 수 없는 공문이 된다(기획-공문미리보기 §7). */
            PG.cmpFormMax = () => Math.max(1, ((window.DYDOC && DYDOC.ATTACH_LIMIT && DYDOC.ATTACH_LIMIT.count) || 5) - 1);
            PG.cmpDistAdd = (files) => { PG._cmpDistCap(); const mx = PG._DF.edit ? 10 : PG.cmpFormMax(); const all = PG._DF.forms.concat(files || []); if (all.length > mx) V.toast('점검표 양식은 ' + mx + '개까지 붙일 수 있습니다 — 공문 붙임 한도(별지 포함 ' + (mx + 1) + '개)'); PG._DF.forms = all.slice(0, mx); PG._DF.formsChanged = true; PG._cmpDistRender(); };
            PG.cmpDistDel = (i) => { PG._cmpDistCap(); PG._DF.forms.splice(i, 1); PG._DF.formsChanged = true; PG._cmpDistRender(); };
            /* 지난 회차 양식 이어받기 — 이름에 박힌 회차(«2026년_상반기»)를 이번 회차로 바꾸고 판 표기를 뗀다.
               상반기 이름 그대로 하반기에 배포하면 부서가 «지난번 양식을 잘못 받았다»고 읽는다(2026-11-13 실습 점검).
               내용은 바뀌지 않으므로 화면이 그 사실을 밝힌다 — 항목이 바뀌었으면 새 양식을 올린다. */
            PG.cmpDistPrev = () => {
                PG._cmpDistCap();
                const y = S.period.slice(0, 4), h = S.period.slice(-1) === '1' ? '상반기' : '하반기';
                PG._DF.forms = (PG._DF.prev.forms || []).map(f => {
                    const nm = String(f.name || '').replace(/\d{4}년_(상|하)반기/, y + '년_' + h).replace(/\(제\d+판\)/, '');
                    return Object.assign({}, f, { name: nm, inheritedFrom: nm !== f.name ? f.name : '' });
                });
                PG._DF.formsChanged = true; PG._cmpDistRender();
            };
            PG._cmpDistCap = () => {
                const n = document.getElementById('cmp-dist-note'), d = document.getElementById('cmp-dist-due');
                if (n) PG._DF.note = n.value.trim(); if (d) PG._DF.due = d.value;
            };
            PG._cmpDistRender = () => {
                const F = PG._DF, cur = curDist();
                V.openModal(periodLabel(S.period) + ' ' + axis.label + ' — ' + (F.edit ? '배포 내용 고치기' : '점검 배포'),
                    '<div class="dchk-mrow"><label class="form-label">점검 양식 <span style="color:var(--status-danger-fg)">*</span></label>' +
                        V.uploadDrop('<b>부서가 내려받을 점검표</b> <span style="font-size:var(--fs-12);color:var(--text-gray);">클릭 또는 끌어놓기</span>',
                            null, { hint: true, multiple: true, pick: 'PG.cmpDistAdd', style: 'padding:12px;' }) +
                        (F.edit ? '<p class="file-hint">점검표 양식 ' + F.forms.length + '개 — 이미 보낸 시달 공문의 붙임은 바뀌지 않습니다</p>'
                            : '<p class="file-hint">점검표 양식 ' + F.forms.length + ' / ' + PG.cmpFormMax() + '개 — 시달 공문에 별지 «점검 대상 부서»와 함께 붙습니다(붙임 ' + (PG.cmpFormMax() + 1) + '개까지)</p>') +
                        (F.forms.length ? '<ul class="dchk-shots">' + F.forms.map((f, i) =>
                            '<li><span class="dchk-shot is-plain">파일</span><span class="dchk-shot-n">' + esc(f.name) + '</span>' +
                            '<button type="button" class="edu-attach-del" onclick="PG.cmpDistDel(' + i + ')" aria-label="' + esc(f.name) + ' 빼기">×</button></li>').join('') + '</ul>' : '') +
                        (F.forms.some(f => f.inheritedFrom)
                            ? '<p class="file-hint" style="color:var(--status-warning-fg);">지난 회차 양식(«' + esc(F.forms.filter(f => f.inheritedFrom)[0].inheritedFrom) + '»)을 <b>이름만 이번 회차로 바꿔</b> 이어받았습니다. 점검 항목이 바뀌었으면 ×로 빼고 하반기 양식을 새로 올리세요.</p>' : '') +
                        (F.prev && (F.prev.forms || []).length && !F.forms.length
                            ? '<button type="button" class="btn btn-sm btn-outline" style="margin-top:6px;" onclick="PG.cmpDistPrev()">지난 회차 양식 이어받기 (' + esc(F.prev.forms[0].name) + ')</button>' : '') +
                        (F.edit ? '<p class="file-hint">양식을 바꾸면 판 번호가 올라갑니다. 이미 제출한 부서의 제출은 그대로 둡니다.</p>' : '') +
                    '</div>' +
                    '<div class="dchk-mrow"><label class="form-label" for="cmp-dist-note">안내</label>' +
                        '<textarea class="form-textarea" id="cmp-dist-note" rows="2" placeholder="예: 부서장 서명 후 스캔본을 올려 주세요">' + esc(F.note) + '</textarea></div>' +
                    '<div class="dchk-mrow"><label class="form-label" for="cmp-dist-due">제출 기한 <span style="color:var(--status-danger-fg)">*</span></label>' +
                        '<input type="date" class="form-input" id="cmp-dist-due" value="' + esc(F.due) + '" style="max-width:200px;">' +
                        (F.edit ? '<p class="file-hint">기한은 늘릴 수만 있습니다.</p>' : '') + '</div>' +
                    '<div class="dchk-mrow"><label class="form-label">대상 부서 <span style="color:var(--status-danger-fg)">*</span></label>' +
                        '<p class="file-hint">' + (S.axis === 'citizen' ? '기본값은 시설물 대장의 관리부서(공중이용시설을 관리하는 부서)입니다.' : '기본값은 전 부서입니다.') +
                        (F.edit ? ' 이미 제출한 부서는 뺄 수 없습니다.' : '') + '</p>' +
                        (S.axis === 'citizen' && DEPTCHK.civilFacilityNames().missing.length
                            ? '<p class="file-hint" style="color:var(--status-warning-fg);">시설물 대장 관리부서 중 조직도에서 찾지 못한 이름 ' + DEPTCHK.civilFacilityNames().missing.length + '개(' +
                              esc(DEPTCHK.civilFacilityNames().missing.join('·')) + ') — 대상에 넣을 부서를 직접 고르세요.</p>' : '') +
                        (window.ORGPICK ? ORGPICK.deptsPanel('cmp-dist-depts', { selectedPath: 'PG._distSel', onToggle: 'PG._distTog' }) : '') +
                    '</div>',
                    '<button class="btn btn-secondary" onclick="DYV2.closeModal()">취소</button>' +
                    (F.edit && cur && !submittedIds().length && !(cur.docs || []).length ? '<button class="btn btn-outline" onclick="PG.cmpDistCancel()">배포 취소</button>' : '') +
                    /* 새 배포는 **시달 공문을 기안해 상신하는 순간** 배포된다 — 여기서는 공문 기안으로 넘어간다.
                       배포 뒤 고치기(기한 연장·대상 조정·양식 교체)는 시스템 안에서 하고 대상 부서에 알림으로 알린다. */
                    (F.edit
                        ? '<button class="btn btn-primary" onclick="PG.cmpDistSave()">저장</button>'
                        : '<span class="rskdoc-foot-note">다음 단계에서 각 부서에 보낼 <b>시달 공문</b>(제목·본문)을 작성해 온나라로 보냅니다. 보내는 순간 배포됩니다.</span>' +
                          '<button class="btn btn-primary" onclick="PG.cmpDistDraft()">공문 기안 →</button>'));
            };
            /* 배포 내용 검사 — 새 배포(공문 기안으로 넘어가기 전)와 배포 고치기가 같은 검사를 지난다 */
            const distIssue = (F, cur, targets) => {
                if (!F.forms.length) return '부서가 내려받을 점검표를 올려 주세요.';
                if (!F.due) return '제출 기한을 정하세요.';
                if (!targets.length) return '대상 부서를 1개 이상 고르세요.';
                if (!cur && F.due < V.today()) return '기한은 오늘 이후로 정하세요.';
                if (cur && F.due < cur.due) return '기한은 늘릴 수만 있습니다.';
                if (cur && submittedIds().some(id => targets.indexOf(id) === -1)) return '이미 제출한 부서는 대상에서 뺄 수 없습니다.';
                return '';
            };
            /* 새 배포 → 시달 공문 기안. 배포 내용은 «기안 중»으로 붙들어 두고, 상신하는 순간 배포가 된다 */
            PG.cmpDistDraft = () => {
                if (ownerGate('점검 배포')) return;
                if (lockOf(S.period) || curDist()) { V.closeModal(); return; }
                PG._cmpDistCap();
                const F = PG._DF;
                const targets = Object.keys(F.sel).filter(k => F.sel[k]);
                const why = distIssue(F, null, targets);
                if (why) { V.toast(why); return; }
                DEPTCHK.flow.setPending(cmpKey, {
                    due: F.due, note: F.note, targets,
                    forms: F.forms.map(f => ({ name: f.name, size: f.size })),
                    by: ((window.DYROLE && DYROLE.current()) || {}).name || '재난안전과',
                });
                PG._distFiles = PG._distFiles || {};
                F.forms.forEach((f, i) => { PG._distFiles[cmpKey + '#' + i] = f; });
                window.CMPDOC.open(cmpKey);
            };
            PG.cmpDraftResume = () => { if (ownerGate('점검 배포')) return; window.CMPDOC.open(cmpKey); };
            PG.cmpDraftDrop = () => {
                if (ownerGate('점검 배포')) return;
                DEPTCHK.flow.setPending(cmpKey, null); V.toast('기안 중이던 배포를 버렸습니다 — 아무 데도 보내지 않았습니다'); render();
            };
            PG.cmpDocView = (sid) => window.CMPDOC.openDoc(cmpKey, sid);
            PG.cmpDistSave = () => {
                if (ownerGate('점검 배포')) return;
                if (lockOf(S.period)) { V.closeModal(); return; }
                PG._cmpDistCap();
                const F = PG._DF, cur = curDist();
                if (!cur) { PG.cmpDistDraft(); return; }
                const targets = Object.keys(F.sel).filter(k => F.sel[k]);
                if (!F.forms.length) { V.toast('부서가 내려받을 점검표를 올려 주세요.'); return; }
                if (!F.due) { V.toast('제출 기한을 정하세요.'); return; }
                if (!targets.length) { V.toast('대상 부서를 1개 이상 고르세요.'); return; }
                if (!cur && F.due < V.today()) { V.toast('기한은 오늘 이후로 정하세요.'); return; }
                if (cur && F.due < cur.due) { V.toast('기한은 늘릴 수만 있습니다.'); return; }
                const lost = cur ? submittedIds().filter(id => targets.indexOf(id) === -1) : [];
                if (lost.length) { V.toast('이미 제출한 부서는 대상에서 뺄 수 없습니다.'); return; }
                const saved = DEPTCHK.flow.setDist(cmpKey, {
                    at: cur ? cur.at : V.today(), by: cur ? cur.by : ((window.DYROLE && DYROLE.current()) || {}).name || '재난안전과',
                    docs: cur ? (cur.docs || []) : [],
                    due: F.due, note: F.note, targets,
                    forms: F.forms.map(f => ({ name: f.name, size: f.size })),
                    ver: cur ? (cur.ver || 1) + (F.formsChanged ? 1 : 0) : 1,
                    changedAt: cur ? V.today() : '',
                });
                PG._distFiles = PG._distFiles || {};
                F.forms.forEach((f, i) => { PG._distFiles[cmpKey + '#' + i] = f; });
                /* 배포 뒤 고치기 알림 — 새로 넣은 부서에는 배포 알림, 기한을 늘렸으면 미제출 대상 부서에 기한 변경 알림 */
                const added = targets.filter(id => (cur.targets || []).indexOf(id) === -1);
                added.forEach(id => DEPTCHK.notify({ kind: 'dist', key: cmpKey, deptId: id, due: F.due }));
                const dueMoved = F.due !== cur.due;
                if (dueMoved) targets.filter(id => added.indexOf(id) === -1 && !DEPTCHK.submitted(cmpKey, id))
                    .forEach(id => DEPTCHK.notify({ kind: 'due', key: cmpKey, deptId: id, from: cur.due, due: F.due }));
                V.closeModal();
                V.toast('배포 내용을 고쳤습니다' + (F.formsChanged ? ' — 양식 제' + saved.ver + '판' : '') +
                        (added.length ? ' · 새 대상 ' + added.length + '개 부서에 배포 알림' : '') +
                        (dueMoved ? ' · 미제출 부서에 기한 변경 알림' : ''));
                render();
            };
            PG.cmpDistCancel = () => {
                if (ownerGate('배포 취소')) return;
                if (submittedIds().length) { V.toast('제출한 부서가 있어 배포를 취소할 수 없습니다.'); return; }
                if ((curDist() || {}).docs && curDist().docs.length) { V.toast('시달 공문을 이미 온나라로 보내 배포를 취소할 수 없습니다 — 반려·반송되면 같은 회차 공문을 다시 보냅니다.'); return; }
                DEPTCHK.flow.removeDist(cmpKey); V.closeModal(); V.toast('배포를 취소했습니다 — 대상 부서 할 일이 회수됩니다'); render();
            };
            /* 점검표 내려받기 — 이 화면에서 방금 올린 파일만 내려받을 수 있다(저장소에는 파일명만 남는다) */
            /* 예시 양식 — 예시 이력에 실린 양식(파일명만 저장)과 그것을 이어받은 양식은 실제 파일이 없다.
               «내려받아 작성» 단계가 막히지 않게 그 자리에서 점검 항목을 적은 텍스트 파일을 만들어 준다.
               실제 양식(hwpx)인 척하지 않도록 파일 이름 앞에 «예시자료_»를 붙이고 .txt 로 낸다. */
            const sampleForm = (f) => {
                const civil = S.axis === 'citizen';
                const items = civil
                    ? ['공중이용시설 안전·보건 관리 담당자 지정', '공중화장실 등 관리 시설 안전점검 계획 수립', '공중이용시설 정기점검 결과 보고',
                       '시설 결함·위험요인 발견 시 보수·보강 조치', '이용자 안전 안내(표지·안내문) 게시', '재해 발생 시 비상 연락·대피 체계 점검']
                    : ['안전·보건 경영방침 부서 게시', '부서 안전보건 담당자 지정', '종사자 안전보건교육 실시(정기·채용시)', '관리 시설 안전점검 결과 기록',
                       '보호구 지급·착용 지도', '종사자 의견청취 결과 반영', '유해·위험요인 개선조치 이행', '위험성평가 개선조치 기한 내 완료',
                       '도급·용역 수급인 안전보건 수준 평가', '안전보건 예산 편성·집행 내역'];
                const txt = '\uFEFF[예시 자료] ' + periodLabel(S.period) + ' ' + axis.label + ' 자체점검표\r\n' +
                    '이 파일은 시스템이 만든 예시 양식입니다 — 실제 양식은 재난안전과가 배포한 파일입니다.\r\n\r\n' +
                    '부서명: \r\n점검일: \r\n점검자: \r\n\r\n번호\t점검 항목\t이행(○/×/해당없음)\t비고\r\n' +
                    items.map((t, i) => (i + 1) + '\t' + t + '\t\t').join('\r\n') +
                    '\r\n\r\n미이행 항목: 미이행 내용 · 조치계획 · 조치 예정일을 적습니다.\r\n부서장 확인(서명): \r\n';
                const a = document.createElement('a');
                a.href = URL.createObjectURL(new Blob([txt], { type: 'text/plain;charset=utf-8' }));
                a.download = '예시자료_' + String(f.name || '자체점검표').replace(/\.[^.]+$/, '') + '.txt';
                document.body.appendChild(a); a.click(); a.remove();
                V.toast('예시 양식을 내려받았습니다(텍스트) — 실제 양식은 재난안전과가 올린 파일입니다');
            };
            PG.cmpDl = (i) => {
                const f = (PG._distFiles || {})[cmpKey + '#' + i];
                if (f && f.file) { const a = document.createElement('a'); a.href = URL.createObjectURL(f.file); a.download = f.name; a.click(); return; }
                const d = curDist(), meta = d && (d.forms || [])[i];
                if (meta) { sampleForm(meta); return; }
                V.notReady('점검표 내려받기', '첨부 저장 연계');
            };
            const distHead = () => {
                const d = curDist(), locked = lockOf(S.period), own = ownerOK();
                const pend = !d && DEPTCHK.flow.pending(cmpKey);
                if (pend) {
                    return '<div class="cmp-dist"><div class="cmp-dist-h">' +
                        '<span class="chip-status chip-sm ' + V.toneOf('작성중') + '">시달 공문 기안 중</span> ' + esc(periodLabel(S.period) + ' ' + axis.label) +
                        '<span style="font-weight:var(--fw-regular); color:var(--text-gray);">· 기한 ' + esc(pend.due) + ' · 대상 ' + pend.targets.length + '개 부서</span></div>' +
                        '<p class="file-hint" style="margin:4px 0 0;">아직 배포되지 않았습니다 — 시달 공문을 온나라로 보내는 순간 대상 부서에 할 일·알림이 가고, 공문은 온나라 결재 후 각 부서로 시행됩니다.</p>' +
                        (own && !locked
                            ? '<div class="cmp-dist-act"><button class="btn btn-sm btn-primary" onclick="PG.cmpDraftResume()">공문 기안 이어 하기</button>' +
                              '<button class="btn btn-sm btn-outline" onclick="PG.cmpDraftDrop()">기안 버리기</button></div>'
                            : '') +
                        '</div>';
                }
                if (!d) {
                    return '<div class="cmp-dist"><div class="cmp-dist-h">' +
                        '<span class="chip-status chip-sm ' + V.toneOf('배포 전') + '">배포 전</span> ' + esc(periodLabel(S.period) + ' ' + axis.label) + '</div>' +
                        (own && !locked
                            ? '<div class="cmp-dist-act"><button class="btn btn-sm btn-primary" onclick="PG.cmpDistOpen()">점검 배포</button>' +
                              '<span class="file-hint" style="align-self:center;">점검표 양식 · 안내 · 기한 · 대상 부서를 정하고 시달 공문을 온나라로 보내면 배포됩니다.</span></div>'
                            : '<p class="file-hint" style="margin:4px 0 0;">재난안전과가 점검표를 배포하면 이 화면에서 내려받아 작성한 뒤 결과를 제출합니다.</p>') +
                        '</div>';
                }
                const left = V.daysTo(d.due);
                const st = locked ? '마감 보고됨' : left < 0 ? '기한 경과' : '진행 중';
                return '<div class="cmp-dist"><div class="cmp-dist-h">' +
                        '<span class="chip-status chip-sm ' + V.toneOf(st) + '">' + st + '</span> ' +
                        esc(periodLabel(S.period) + ' ' + axis.label) +
                        '<span style="font-weight:var(--fw-regular); color:var(--text-gray);">· 배포 ' + esc(d.at) + ' · 기한 ' + esc(d.due) +
                        (locked ? '' : left >= 0 ? ' (D-' + left + ')' : ' (D+' + (-left) + ')') + ' · 대상 ' + d.targets.length + '개 부서</span></div>' +
                        (d.note ? '<div>' + esc(d.note) + '</div>' : '') +
                        /* 시달 공문 — 배포는 공문 상신과 한 행위다. 결재 진행은 온나라 회신으로만 바뀐다 */
                        ((d.docs || []).length
                            ? '<div class="file-hint" style="margin-top:4px;">시달 공문 ' + d.docs.map(doc =>
                                '<span class="chip-status chip-sm ' + V.toneOf(doc.status) + '">' + esc(doc.status) + '</span> ' + esc(doc.at) + ' 보냄 · ' +
                                /* 결재가 끝난 공문은 생산등록번호로 부른다 — «연계 번호»는 상신 때 받은 값이다 */
                                (doc.status === '결재완료' && doc.prodNo ? '생산등록번호 ' + esc(doc.prodNo) + ' · 결재일 ' + esc(doc.apprDate || '-') : '연계 번호 ' + esc(doc.no)) +
                                ' <button class="btn btn-sm btn-outline" onclick="PG.cmpDocView(\'' + esc(doc.sid) + '\')">공문 보기</button>').join(' ') +
                              (own && d.docs[d.docs.length - 1].status === '기안함 전송'
                                  ? ' · <b>온나라 기안함에서 검토·결재를 지정해 상신하세요</b> — 결재가 끝나면 각 부서로 시행됩니다'
                                  : ' · 결재 진행은 온나라에서 확인합니다') + '</div>'
                            : '<div class="file-hint" style="margin-top:4px;">시달 공문 기록 없음(시스템 도입 전 배포)</div>') +
                        '<div class="cmp-dist-act">' +
                            d.forms.map((f, i) => '<button class="btn btn-sm btn-outline" onclick="PG.cmpDl(' + i + ')">⬇ ' + esc(f.name) + '</button>').join('') +
                            '<span class="file-hint" style="align-self:center;">제' + (d.ver || 1) + '판' + (d.changedAt ? ' · ' + esc(d.changedAt) + ' 고침' : '') + '</span>' +
                            (own && !locked ? '<button class="btn btn-sm btn-outline" onclick="PG.cmpDistOpen()">배포 내용 고치기</button>' : '') +
                        '</div></div>';
            };
            const axisTabs =
                '<div class="tabs" style="margin-bottom:12px;">' +
                    Object.keys(AXES).map(k =>
                        '<button type="button" class="tab' + (S.axis === k ? ' is-active' : '') +
                        '" onclick="PG.cmpAxis(\'' + k + '\')">' + AXES[k].label + '</button>').join('') +
                '</div>' +
                '<div style="display:flex; align-items:center; gap:8px; margin-bottom:10px;">' +
                    '<span style="font-size:var(--fs-12); font-weight:700; color:var(--text-gray);">점검 회차</span>' +
                    '<select class="form-select" style="width:auto; min-width:150px;" onchange="PG.cmpPeriod(this.value)">' +
                    periodOpts.map(o => '<option value="' + o.v + '"' + (S.period === o.v ? ' selected' : '') + '>' + o.label + ' · ' + periodState(o.v, axis.key) + '</option>').join('') +
                    '</select>' +
                '</div>';

            /* 이 화면은 **반기 이행점검표 하나**만 다룬다(2026-11-12 사용자 지시 «이행점검표 문서를 처리하는
               직관적인 메뉴»). 종전의 체계 점검(F5)·매뉴얼 점검·관계 법령 점검·예산 요약 네 영역은 걷었다 —
               각자 정본 화면이 따로 있고(경영방침·위험성평가·평가·의견청취·이행 관리·예산 총괄표),
               이 화면에 두면 «배포 → 제출 → 검토 → 마감» 흐름이 그 아래 묻힌다. 마감 상신만 이 카드로 옮겼다. */
            /* 마감 보고 차례 — 배포한 축이 있고, 배포한 축 전부가 «대상 부서 모두 확인 완료» 이거나 기한이 지났을 때.
               내 할일 카드(재난안전과 담당자)와 같은 판정이다. */
            const closeDue = (per) => DEPTCHK.closeReady ? DEPTCHK.closeReady(per) : '';
            const closeCtl = closedOf(S.period)
                ? '<span class="opn-muted" style="font-size:var(--fs-12); align-self:center;">' +
                    periodLabel(S.period) + ' 마감 보고 <b>' + esc(closedOf(S.period).status || '보냄') + '</b>' +
                    (closedOf(S.period).docNo
                        ? (closedOf(S.period).status === '결재완료' && closedOf(S.period).apprDate
                            ? ' · 생산등록번호 ' + esc(closedOf(S.period).docNo) + ' · 결재일 ' + esc(closedOf(S.period).apprDate)
                            : ' · 연계 번호 ' + esc(closedOf(S.period).docNo))
                        : '') +
                    ' · 이 회차는 잠겼습니다' + (closedOf(S.period).status === '기안함 전송' && ownerOK() ? ' · 온나라 기안함에서 상신하세요' : '') + '</span>'
                : (ownerOK() ? (closeDue(S.period) ? '<span class="chip-status chip-sm ' + V.toneOf('마감 보고 차례') + '" style="align-self:center;">' + esc(closeDue(S.period)) + '</span> ' : '') +
                    '<button class="btn btn-sm ' + (closeDue(S.period) ? 'btn-primary' : 'btn-outline') + '" onclick="PG.cmpClose()">반기 마감 · 군수 보고</button>' : '');
            return sectionCard('반기 이행점검표',
                axisTabs +
                '<p style="font-size:var(--fs-12); color:var(--text-gray); margin-bottom:10px;">' + axis.note +
                ' 재난안전과가 점검표를 배포하면 부서가 내려받아 작성해 <b>결과를 제출</b>하고, 재난안전과가 <b>검토</b>합니다.</p>' +
                distHead() +
                DEPTCHK.render(Object.assign({ key: cmpKey }, cmpOpts())),
                closeCtl);
        },
    };

    /* ── 문서 탭: 세트 단위 그룹 테이블 (setlist.js 공통 컴포넌트 · 해당 메뉴 고정) ── */
    (function renderDocs() {
        const pane = document.getElementById('pane-docs');
        if (!pane) return; /* 문서 탭 제거됨 — 업무문서 메뉴에서 통합 조회 */
        window.DYSETLIST.render(pane, { menuKey: KEY, hideTabs: true });
        pane.insertAdjacentHTML('beforeend',
            '<p style="font-size:12px; color:var(--text-gray); margin-top:4px;">' +
                '전 메뉴 통합 보기는 <a href="cmp-docs.html?menu=' + KEY + '" style="color:var(--main-dark); font-weight:700;">업무 관리 &gt; 문서 목록</a>에서.' +
            '</p>');
    })();

    function render() {
        const pane = document.getElementById('pane-program');
        pane.innerHTML = PROGRAM[KEY] ? PROGRAM[KEY]() : '<div class="v2-empty">전용 기능 정의 없음</div>';
    }
    render();
})();
