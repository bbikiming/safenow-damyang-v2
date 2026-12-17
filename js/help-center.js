/* =====================================================================
   help-center.js · 화면 도움말 (전역 DYHELP)
   ---------------------------------------------------------------------
   "이 화면에서 무엇을 하는가"를 한 자리에서 답한다. 종전에는 도메인마다
   화면 최상단에 상시 안내 바가 붙어 있었는데, 도움말은 **필요할 때 부르는
   것**이지 매일 보는 것이 아니다(CLAUDE.md §14-12 — 첫 데이터까지의 거리).

   진입점 3층
     ① 헤더 [?] 버튼            — 전 화면 상시 (layout.js 가 렌더)
     ② 첫 방문 배너             — 그 화면 최초 1회, 닫으면 기억
     ③ 화면 제목 줄 [사용법]    — 화면 모듈이 원할 때
   셋 다 이 파일의 open(pageId) 하나로 모인다.

   원칙
   · MAP 에 없는 화면에는 **버튼을 내지 않는다** — 열어 봐야 "준비 중"이라고
     말하는 버튼은 도달할 수 없는 수단이다.
   · 법령은 저장하지 않고 DYLAW.MAP 을 그 자리에서 읽는다 (근거 단일 출처 §10).
   · '자주 하는 일'의 바로가기는 **이미 있는 진입점**만 가리킨다. 도움말 때문에
     새 동작을 만들지 않는다.
   · 단계별 안내(DYTOUR)는 있으면 붙이고 없으면 자리 자체가 없다.

   로드 순서: layout.js → common.js → law-map.js → help-center.js → 화면 모듈
   ===================================================================== */
(function (global) {
    'use strict';

    var V = function () { return global.DYV2; };
    var L = function () { return global.DYLAW; };
    function esc(s) { return V() ? V().esc(String(s == null ? '' : s)) : String(s == null ? '' : s); }

    var SEEN_KEY = 'dy-help-seen:';

    /* =====================================================================
       MAP — page id → 도움말.  key 는 DYLAW.pageId() 환원값이다
       (menu.html 계열은 ?m= 이 MENU_ALIAS 로 바뀐다 — 파일명이 아니다).
       도움말이 필요 없는 화면은 [] 로 명시한다 — selfCheck 가 오타를 잡는다.
       ===================================================================== */
    var MAP = {
        'index': {
            lead: '내 권한에서 지금 무엇이 밀려 있는지 한눈에 봅니다. 카드를 누르면 그 업무 화면으로 바로 갑니다.',
            tasks: [
                { t: '내가 할 일 확인하기', go: 'my-work.html' },
                { t: '부서별 이행 현황 보기', go: 'menu.html?m=comply' }
            ]
        },
        'my-work': {
            lead: '여러 업무에서 나에게 온 할 일이 한 곳에 모입니다. 처리 방식에 따라 이 화면에서 바로 끝내거나 담당 화면으로 이동합니다.',
            tasks: [{ t: '위험성평가 개선조치 처리', go: 'my-work.html?cat=improve' }],
            tour: ['RSKTOUR', 'OCCTOUR']
        },
        'rsk-list': {
            lead: '상반기·하반기마다 정기 위험성평가를 주관부서가 열고 시스템 요청으로 부서에 설문·조치를 요청합니다. 요청받은 부서가 개선조치를 적고 마치면 주관부서가 확인해 결과 공문(온나라 한 번)으로 마무리합니다.',
            tasks: [
                { t: '올해 평가 생성하기', go: "RSKLIST && RSKLIST.openWizard && RSKLIST.openWizard()" },
                { t: '평가 정보 고치기(설문조사표 요청 전)', go: "RSKLIST && RSKLIST.openEdit && RSKLIST.openEdit()" },
                { t: '부서별 제출 현황 보기', go: 'rsk-list.html' }
            ],
            tour: 'RSKTOUR', reset: 'RSKLIST'
        },
        'rsk-occ': {
            lead: '사고·설비 변경처럼 사유가 생겼을 때 부서가 올리는 수시 평가입니다. 양식(재난안전과 양식 또는 안전관리자가 작성한 파일)을 올리거나 시스템에서 직접 입력합니다. 주관부서가 안전관리자 검토를 붙입니다.',
            tasks: [{ t: '수시평가 등록하기', go: "RSKOCC && RSKOCC.openReasonGate && RSKOCC.openReasonGate()" },
                    { t: '수시평가 양식 올리기·바꾸기(재난안전과)', go: "RSKOCC && RSKOCC.openFormAdmin && RSKOCC.openFormAdmin()" }],
            tour: 'OCCTOUR', reset: 'RSKOCC'
        },
        'rsk-imp': {
            lead: '평가에서 나온 개선조치를 부서가 처리하고 주관부서가 완료를 확인합니다. 반려되면 사유와 함께 다시 올라옵니다.',
            tasks: []
        },
        'edu-reg': {
            lead: '집합교육은 재난안전과가 등록하면 대상 부서에 바로 보입니다. 교육이 끝나면 부서가 참석자 등록부를 올리고, 재난안전과는 출장 결과 보고서를 씁니다. 자체교육은 부서가 등록하면 끝납니다.',
            tasks: [
                { t: '교육 등록하기', go: "EDUR && EDUR.openCreate && EDUR.openCreate()" },
                { t: '이수 현황 보기', go: 'edu-status.html' }
            ],
            tour: 'EDUTOUR', reset: 'EDUTOUR'
        },
        'edu-status': {
            lead: '부서별·개인별 이수 상태를 봅니다. 정기교육은 현업근로자는 채용일부터 6개월, 관리감독자는 해마다 1~12월로 셉니다. 현업근로자는 2027년 1월 1일부터 상반기(1~6월)·하반기(7~12월) 단위로 바뀝니다. 관리감독자는 집합교육과 우편교육 시간을 더합니다. 완료율이 낮은 부서를 눌러 미이수자 명단으로 바로 들어갑니다.',
            tasks: [{ t: '미달 부서만 보기', go: 'edu-status.html?short=1' }],
            tour: 'EDUTOUR', reset: 'EDUTOUR'
        },
        'edu-workers': {
            lead: '현업근로자와 하는 업무(현업업무 — 고용노동부고시 제2020-62호 별표 1의 6가지)를 관리합니다. 이 명단이 안전보건교육 대상의 기준이고, 담당 업무가 바뀌면 [수정]에서 현업업무를 바꿉니다 — 작업내용 변경 이력에 남고 기타교육 «작업내용 변경 시 교육» 대상자로 올라갑니다.',
            tasks: [{ t: '현업업무 없는 사람 보기', go: 'edu-workers.html?duty=none' }, { t: '작업내용 변경 이력', go: 'worker-change.html' }],
            tour: 'EDUTOUR', reset: 'EDUTOUR'
        },
        'worker-change': {
            lead: '현업업무가 바뀐 기록과 그 뒤 작업내용 변경 시 교육을 받았는지 봅니다. 미이수 줄의 [기타 교육 등록]으로 바로 교육을 등록합니다.',
            tasks: [{ t: '교육 미이수만 보기', go: "WKCHG && WKCHG.setF('edu', 'todo')" }, { t: '현업근로자 명단', go: 'edu-workers.html' }]
        },
        'edu-hire': { lead: '채용 시 교육 대상자와 이수 상태를 봅니다. 기준일은 채용일과 지정일 중 늦은 쪽입니다. 부서가 등록하면 끝나고, 재난안전과는 결과를 봅니다.', tasks: [], tour: 'EDUTOUR', reset: 'EDUTOUR' },
        'edu-etc':  { lead: '작업내용 변경 시·특별교육 등 그 밖의 법정 교육을 기록합니다. 부서가 등록하면 끝나고, 재난안전과는 결과를 봅니다.', tasks: [], tour: 'EDUTOUR', reset: 'EDUTOUR' },
        /* 관리감독자 3화면 · 교육 상세 — 종전에는 항목이 없어 헤더 [?] 가 뜨지 않았다(2026-11-16) */
        'edu-sup': { lead: '관리감독자 정기교육입니다. 재난안전과가 사람을 골라 집합교육을 열고, 교육이 끝나면 [집합교육 이수증 등록]으로 이수증 파일과 참석자를 함께 올립니다. 우편교육 이수증은 본인이나 부서 담당자가 올리고 재난안전과 담당자가 대신 올릴 수 있습니다.', tasks: [{ t: '우편교육 이수증 등록', go: 'edu-sup.html?tab=mail' }, { t: '이수 현황 보기', go: 'edu-status.html?cat=SUPERVISOR' }], reset: 'EDUTOUR' },
        'edu-sup-hire': { lead: '관리감독자 채용 시 교육입니다. 기준일은 채용일과 지정일 중 늦은 쪽이고, 지정일이 없으면 판정하지 않습니다. 부서가 등록하면 끝나고, 재난안전과는 결과를 봅니다.', tasks: [], tour: 'EDUTOUR', reset: 'EDUTOUR' },
        'edu-sup-etc': { lead: '관리감독자의 작업내용 변경 시·특별교육을 기록합니다. 부서가 등록하면 끝나고, 재난안전과는 결과를 봅니다.', tasks: [], tour: 'EDUTOUR', reset: 'EDUTOUR' },
        /* 업무 관리(현행) — 2026-09-03 추가. 종전에는 도움말이 **은퇴 화면에만** 있어,
           살아 있는 이행 관리·문서 목록에는 [?] 버튼이 뜨지 않고 도달할 수 없는
           업무 목록·이행 목록에만 도움말이 남아 있었다. */
        'cmp-status': {
            lead: '법으로 해야 하는 일 하나하나에 서류가 갖춰졌는지 봅니다. 비어 있는 칸이 곧 해야 할 일입니다.',
            tasks: [{ t: '문서로 찾기', go: 'cmp-docs.html' }, { t: '내 할일 보기', go: 'my-work.html' }],
            tour: 'DOCTOUR'
        },
        'cmp-docs': {
            lead: '우리 부서가 주고받은 문서를 조건으로 좁혀 찾습니다. 어떤 할 일의 증빙인지도 함께 봅니다.',
            tasks: [{ t: '할 일별로 보기', go: 'cmp-status.html' }, { t: '내 할일 보기', go: 'my-work.html' }],
            tour: 'DOCTOUR'
        },
        /* 아래 둘은 메뉴에서 뺀 화면이다(주소로만 열린다). 도움말을 지우지 않는 이유는
           정의서를 남기는 이유와 같다 — 링크·즐겨찾기로 도착하는 사람이 있다.
           다만 **바로가기는 현행 화면을 가리킨다** — 은퇴 화면끼리 돌리지 않는다. */
        'docs-preset': {
            lead: '이전 버전 화면입니다. 지금 문서를 찾는 자리는 업무 관리 > 문서 목록입니다.',
            tasks: [{ t: '문서 목록으로', go: 'cmp-docs.html' }],
            tour: 'DOCTOUR'
        },
        'docs-exec': {
            lead: '이전 버전 화면입니다. 지금 할 일별 증빙을 보는 자리는 업무 관리 > 이행 관리입니다.',
            tasks: [{ t: '이행 관리로', go: 'cmp-status.html' }],
            tour: 'DOCTOUR'
        },
        'work-admin': {
            lead: '주기가 있는 업무는 시스템이 스스로 발행합니다. 대상 부서를 보정하고 회수율을 봅니다.',
            tasks: [], reset: 'WKADM'
        },
        'work-dept': { lead: '우리 부서로 발행된 업무를 담당자에게 배정하고 처리 상태를 봅니다.', tasks: [] },
        /* 관리대상(2026-09-03 개명·축소·복원) — 이 축의 화면에 도움말이 없었다 */
        'base-targets': {
            lead: '담양군이 다루는 원료·제조물 품목을 등록하고, 품목마다 안전자료를 갖고 있는지 확인합니다.',
            tasks: [{ t: '시설물 대장으로', go: 'fac-list.html' }]
        },
        'fac-list': {
            lead: 'FMS에서 받은 시설물 대장을 찾아보고, 위험성평가에 필요한데 대장에 없는 값을 채웁니다.',
            tasks: [{ t: '위험도 순으로 보기', go: 'fac-risk.html' }]
        },
        'fac-risk': {
            lead: '이용자 안전 관점에서 점검 순서를 정합니다. 값이 모자라 순위를 못 매긴 시설물은 보완입력으로 채웁니다.',
            tasks: [{ t: '시설물 대장으로', go: 'fac-list.html' }]
        },
        /* 이행점검·경영방침 게시 현황은 같은 스토어(DEPTCHK)라 되돌리기도 같은 함수다 — 확인 창이 둘 다 되돌아간다고 밝힌다 */
        'sbm-comply': { lead: '재난안전과가 반기 점검표를 배포하면 부서가 작성해 결과를 제출하고, 재난안전과가 검토한 뒤 반기 마감 보고를 온나라로 보냅니다.', tasks: [], reset: 'DEPTCHK' },
        'sbm-survey': { lead: '재난안전과가 점검표 문항을 정해 배포하면 부서가 문항마다 이행·미이행·해당없음을 골라 제출하고, 재난안전과가 검토한 뒤 반기 마감 보고를 온나라로 보냅니다.', tasks: [{ t: '점검표 목록 보기', go: 'sbm-survey.html' }, { t: '내가 할 점검 확인하기', go: 'my-work.html?cat=comply' }], reset: 'SVY' },
        /* 도급관리 — 2026-11-26 «이 메뉴를 어떻게 써야 하는지 모르겠다»(사용자). 역할마다 한 줄 순서로 */
        'sbm-contract': {
            lead: '공사 계약마다 <b>법정 의무 3가지</b>(산업안전보건관리비 계상 · 기술지도 계약 · 안전보건대장 작성)를 했는지 기록하는 곳입니다. 대상은 공사 금액으로 자동으로 정해지고, 그 공사의 <b>감독부서 담당자</b>가 «했음 / 안 함»만 고르면 됩니다.',
            steps: [
                '<b>감독부서 담당자</b> — 화면 맨 위 «지금 할 일»의 [확인 시작 →]을 누르면(알림·내 할일에서 와도 같습니다) 첫 공사 아래에 확인 패널이 펼쳐집니다. 항목마다 «했음 / 안 함»을 고르고 근거를 한 줄 남긴 뒤(선택) [저장하고 다음 공사 →]. 표의 [확인하기]로도 엽니다.',
                '<b>e호조에 없는 계약</b>(민간위탁 협약 등)은 [＋ 사업 직접 등록]으로 넣습니다. 금액을 넣는 순간 어떤 의무가 걸리는지 알려 줍니다.',
                '<b>재난안전과 담당자</b> — «지금 할 일» 순서대로: ① e호조 계약대장 올리기(반기 시작 전 · 매월) ② 감독부서 정리(줄 끝 [수정]으로 조직도 부서 지정) ③ 부서 확인 현황 보기. 알림·내 할일은 자동으로 갑니다.',
                '<b>과장·군수</b> — «지금 할 일» 칸의 현황과 탭(확인 남음 · 안 함 · 모두 했음)으로 보고 [엑셀 내려받기]로 받습니다.'
            ],
            note: '세 항목이 걸리는지는 엑셀 값이 아니라 <b>시스템이 «구분(공사)»과 «계약금액»으로 계산</b>합니다. 첨부는 받지 않고, «안 함»은 기록으로 끝납니다(따로 조치를 요구하지 않습니다). 기술지도는 법이 정한 제외 공사(안전관리자 전담 선임 · 유해위험방지계획서 제출)면 «해당 없음»을 고르고 사유를 적습니다. 반기 도급 점검은 이 화면이 아니라 이행점검표의 도급 항목에서 합니다.',
            /* 세 항목 설명 — 목록 위 안내 줄을 걷고 여기로 옮겼다(2026-11-26). 글은 원장의 ITEM_HELP 한 곳 */
            extra: function () {
                var C = global.DYCON; if (!C || !C.ITEM_HELP) return '';
                var H = C.ITEM_HELP;
                return '<h4 class="dy-help-h">세 항목</h4><div class="con-about-items">' + C.LEGAL.map(function (L) { var h = H[L.k] || {};
                    return '<div class="con-about-item"><b>' + esc(L.act) + '</b>' +
                        '<div><span class="con-about-k">걸리는 공사</span>' + esc(h.when || '') + '</div>' +
                        '<div><span class="con-about-k">법이 요구</span>' + esc(h.law || '') + '</div>' +
                        '<div><span class="con-about-k">«했음» 기준</span>' + esc(h.yes || '') + '</div>' +
                        (h.exempt ? '<div><span class="con-about-k">«해당 없음»</span>법정 제외 — ' + esc(h.exempt) + ' · 사유를 적는다</div>' : '') +
                        '<div class="con-pane-sub">' + esc(h.ref || '') + '</div></div>'; }).join('') + '</div>';
            },
            tasks: [
                { t: '확인할 계약 보기', go: "PG.conTab && PG.conTab('확인 남음')" },
                { t: '«안 함»으로 남긴 계약 보기', go: "PG.conTab && PG.conTab('안 함')" },
                { t: '지금 목록을 엑셀로 받기', go: "PG.conExport && PG.conExport()" }
            ]
        },
        'sbm-policy': { lead: '안전보건 경영방침을 등록하고 부서별 게시 여부를 확인합니다.', tasks: [], reset: 'DEPTCHK' },
        'admin-law': { lead: '화면에 붙는 법령 근거를 관리합니다. 조문 원문은 법제처 수집 결과이므로 이 화면에서 고치지 않습니다.', tasks: [] },
        'admin-integration': { lead: '외부 시스템 연계 상태와, 아직 받지 못한 자료·규격을 봅니다.', tasks: [] }
    };

    /* ── 현재 화면 ── */
    function pid() { return (L() && L().pageId) ? L().pageId() : (document.body.getAttribute('data-dy-page') || 'index'); }
    function entry(id) { var e = MAP[id || pid()]; return (e && e.lead) ? e : null; }
    function has(id) { return !!entry(id); }

    /* ── 투어 파사드 — 이름으로 찾는다(로드 안 된 화면도 있다) ── */
    function tourOf(e) {
        var names = !e.tour ? [] : (typeof e.tour === 'string' ? [e.tour] : e.tour);
        for (var i = 0; i < names.length; i++) { if (global[names[i]]) return { ns: names[i], api: global[names[i]] }; }
        return null;
    }
    /* 되돌리기 진입 — 모듈마다 이름이 다르다(resetDemo 가 확인 모달, WKADM 은 confirmReset).
       둘 다 없으면 자리 자체를 만들지 않는다. 권한 가드는 그 함수 안에 있다. */
    function resetOf(e) {
        var m = e.reset && global[e.reset]; if (!m) return '';
        if (typeof m.resetDemo === 'function') return e.reset + '.resetDemo()';
        if (typeof m.confirmReset === 'function') return e.reset + '.confirmReset()';
        return '';
    }

    /* ── 시트 ── */
    function open(id) {
        id = id || pid();
        var e = entry(id); if (!e || !V() || !V().openModal) return;
        var t = tourOf(e), rs = resetOf(e);
        var title = document.body.getAttribute('data-page-title') || document.title.split(' - ')[0];

        var tasks = (e.tasks || []).length
            ? '<h4 class="dy-help-h">자주 하는 일</h4><ul class="dy-help-tasks">' +
              e.tasks.map(function (x) {
                  var act = /^[a-z0-9-]+\.html/i.test(x.go)
                      ? "location.href='" + x.go + "'"
                      : x.go;
                  return '<li><span>' + esc(x.t) + '</span>' +
                      '<button type="button" class="btn btn-sm btn-outline" onclick="DYV2.closeModal(); ' +
                      esc(act).replace(/&#39;/g, "'") + ';">바로가기 →</button></li>';
              }).join('') + '</ul>'
            : '';

        var laws = '';
        if (L() && L().forPage) {
            var arts = L().forPage(id) || [];
            if (arts.length) {
                laws = '<h4 class="dy-help-h">관련 법령</h4><div class="dy-help-laws">' +
                    arts.map(function (a) { return '<span class="chip-mini wt">' + esc(L().shortRef(a.key)) + '</span>'; }).join(' ') +
                    '</div>';
            }
        }

        var reset = rs
            ? '<details class="dy-help-reset"><summary>예시 데이터 되돌리기</summary>' +
              '<p>이 화면의 예시 자료를 처음 상태로 되돌립니다. 실제 등록 자료가 있는 환경에서는 노출되지 않습니다.</p>' +
              '<button type="button" class="btn btn-sm btn-secondary" onclick="DYV2.closeModal(); ' + rs + ';">되돌리기</button>' +
              '</details>'
            : '';

        var foot = '';
        if (t) {
            var read = t.api.view && t.api.view() === 'read';
            foot = '<button type="button" class="btn btn-primary" onclick="DYV2.closeModal(); ' + t.ns + '.start();">' +
                (read ? '흐름 따라보기 →' : '단계별 안내 시작 →') + '</button>';
        }
        foot += '<button type="button" class="btn btn-secondary" onclick="DYV2.closeModal()">닫기</button>';

        V().openModal('도움말 — ' + esc(title),
            '<div class="dy-help-sheet">' +
                '<h4 class="dy-help-h">이 화면에서 하는 일</h4><p class="dy-help-lead">' + e.lead + '</p>' +
                /* 역할마다 순서가 다른 화면은 단계 목록을 둔다(steps · note — 둘 다 선택) */
                ((e.steps || []).length ? '<h4 class="dy-help-h">이렇게 씁니다</h4><ol class="dy-help-steps">' + e.steps.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ol>' : '') +
                (e.note ? '<p class="dy-help-lead">' + e.note + '</p>' : '') +
                (typeof e.extra === 'function' ? e.extra() : '') +
                tasks + laws + reset +
            '</div>', foot, { chrome: true });
        markSeen(id);
    }

    /* ── ② 첫 방문 배너 ── */
    function seen(id) { try { return localStorage.getItem(SEEN_KEY + id) === '1'; } catch (x) { return true; } }
    function markSeen(id) { try { localStorage.setItem(SEEN_KEY + (id || pid()), '1'); } catch (x) {} }
    function dismiss() {
        markSeen();
        var el = document.getElementById('dy-help-banner');
        if (el && el.parentNode) el.parentNode.removeChild(el);
    }
    /* 화면 모듈이 render 뒤에 부른다. 두 번 불러도 안전하다(idempotent). */
    function banner(text) {
        var id = pid(); if (!has(id) || seen(id)) return;
        if (document.getElementById('dy-help-banner')) return;
        var main = document.querySelector('main'); if (!main) return;
        var b = document.createElement('div');
        b.className = 'dy-demo-bar';           /* 기존 계열 재사용 (§7 계열 신설 금지) */
        b.id = 'dy-help-banner';
        b.innerHTML =
            '<div class="dy-demo-copy"><strong>처음이신가요?</strong>' +
            '<span>' + (text || esc(MAP[id].lead)) + '</span></div>' +
            '<div class="dy-demo-actions">' +
                '<button class="btn btn-primary" type="button" onclick="DYHELP.open()">사용법 보기</button>' +
                '<button class="btn btn-outline" type="button" onclick="DYHELP.dismiss()">닫기</button>' +
            '</div>';
        main.insertBefore(b, main.firstChild);
    }

    /* ── ③ 제목 줄 링크 마크업 ── */
    function link() { return has() ? '<button type="button" class="btn btn-sm btn-outline" onclick="DYHELP.open()">사용법</button>' : ''; }

    /* ── 매핑 오타 검사 — 증상이 "그 화면에서만 조용히 없음"이라 사람이 못 잡는다 ── */
    function selfCheck() {
        var lm = L() && L().MAP; if (!lm || !global.console) return;
        var bad = Object.keys(MAP).filter(function (k) { return !(k in lm); });
        if (bad.length) console.warn('[DYHELP] 존재하지 않는 화면 매핑: ' + bad.join(', '));
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', selfCheck);
    else selfCheck();

    global.DYHELP = { MAP: MAP, open: open, has: has, banner: banner, dismiss: dismiss, link: link,
        pageId: pid, seen: seen, markSeen: markSeen, selfCheck: selfCheck };
})(window);
