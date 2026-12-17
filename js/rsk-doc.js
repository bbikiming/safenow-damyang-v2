/* =====================================================================
   rsk-doc.js · 위험성평가 공문 기안 → 문서 미리보기 → 온나라 이관 (전역 DYRSKDOC)
   근거: docs/planning/기획-위험성평가-공문-온나라이관-v1.md

   순서가 이 모듈의 존재 이유다 —
     발주처가 교육의 [결재 상신]을 지우라고 한 이유는 기능이 아니라 **순서**였다.
     "왜 갑자기 뜬금없이 결재 상신이 있지" / "결재 상신을 눌러요. 그럼 공문 내용이
      있을 거 아니에요? **작성을 하고** … 붙임 파일에 넣어놨었잖아요."
     그래서 1차 진입점은 [공문 기안]이고, [상신]은 **미리보기 화면에만** 있다.
     기안 폼에서 곧바로 상신할 수 없다.

   본문은 자동 생성하지 않는다 —
     "이게 다 직접 타이핑 하셔야 돼. 이거는 자동으로 못 만들어드리고"(녹취 822).
     자동 연결에 합의된 것은 **붙임파일뿐**이다. 시스템은 붙임을 엮고 수치를 세어
     '삽입' 칩으로 건네줄 뿐, 문장은 사람이 친다.

   2026-12-14 사용자 지시 — 이 평가에서 온나라로 가는 공문은 **이 결과 공문 한 번뿐**이다
     (설문조사표·조치 요청 공문은 걷었다). 결재선 없이 온나라 연계기안함으로 보낸다(11-06 운영 결정,
     이행점검 마감 보고와 같은 모양) — 검토·결재는 담당자가 온나라에서 지정한다. 결재선 편집기는
     기안 폼에서 뺐다(함수는 옛 데이터 표시용으로 남는다). 상태: 기안함 전송 → 결재중 → 결재완료/반려/반송.
     반려·반송이면 같은 평가에서 다시 보낸다. 동결 해제는 이 사용자 지시에 따른 것이다.

   표준 준수 — 모달은 DYV2.openModal 하나(§1) · 지면은 .pdf-paper.pdf-doc(§7) ·
     결재자 선택은 ORGPICK memberUid(§3 — uid 로 저장한다) · 근거는 DYLAW 조문 키(§10) · 토큰만(§6).
   ===================================================================== */
(function (global) {
    'use strict';

    var V = function () { return global.DYV2; };
    var D = function () { return global.DYRSK; };
    function esc(s) { return V().esc(String(s == null ? '' : s)); }
    function toast(m) { V().toast(m); }
    function nl2br(s) { return esc(s).replace(/\n/g, '<br>'); }

    /* 결재선 저장 키는 **도메인 중립**이다 — 교육(dy-edu-apprline-v1)과 합칠 때
       이 키로 수렴시킨다. 지금 EDUAPV 를 건드리지 않는 대가로 두 벌이 공존한다. */
    var LKEY = 'dy-apprline-v1';
    var MAX_STEP = 3;
    /* 최소 2단계 = 검토 + 결재. 「검토 없이 결재만」을 막는다(2026-08-27 3단계 확정).
       MAX_STEP 3 은 골격(4)보다 하나 적지만 규칙(≤4) 안이라 그대로 둔다 — 동결 화면이다. */
    var MIN_STEP = 2;

    /* 기안 폼 상태 — 모달 재렌더 사이에 유지된다 */
    var F = null;
    var LINE = null;
    var editIdx = -1;

    /* ===================== 사람·부서 ===================== */
    function persona() {
        var p = global.DYROLE && global.DYROLE.current ? global.DYROLE.current() : null;
        return p || { name: '박안전', role: '안전관리 주무관', org: '담양군청 · 재난안전과', deptName: '재난안전과' };
    }
    function myDeptName() { return persona().deptName || '재난안전과'; }
    /* 결과 공문을 쓰고 보내고 회신을 옮겨 적는 사람 — 주관부서(재난안전과) 담당자(RSKLIST.canManage 와 같은 식).
       종전에는 판정이 없어 부서 담당자가 전역 호출로 결재 회신을 기록할 수 있었다(2026-09-28 실측). */
    function canDoc() {
        var R = global.DYROLE; if (!R || !R.canAct) return true;
        return R.canAct(R.OWNER_DEPT || 'safety');
    }
    function docDeny() {
        if (canDoc()) return false;
        /* 거절 문구는 누가 눌렀는지에 맞춘다 — 다른 부서 담당자에게 «관리·감독 계층»이라고 하면 틀린 말이다 */
        var p = global.DYROLE && global.DYROLE.current ? global.DYROLE.current() : null;
        toast('결과 공문은 주관부서(재난안전과) 담당자가 보냅니다' + (p && p.tier !== 'staff' ? ' — 관리·감독 계층은 조회만 합니다.' : '.'));
        return true;
    }

    /* ===================== 결재선 ===================== */
    /* 단계 라벨은 골격 한 곳에서 온다(DYDOC.stepLabel) — 규칙이 갈리지 않게 한다 */
    function stepLabel(i, len) {
        return (global.DYDOC && global.DYDOC.stepLabel) ? global.DYDOC.stepLabel(i, len) : (i === len - 1 ? '결재' : '검토');
    }
    function defaultLine() {
        /* **uid 를 함께 담는다**(2026-08-27) — 온나라 결재선은 계정 식별자 배열이라
           이름만으로는 넘길 값을 만들 수 없고, '기안자 ≠ 검토자 ≠ 결재자' 판정도
           이름으로 하면 동명이인에서 조용히 틀린다. 종전에는 orgFlat() 을 써서
           uid 가 버려졌다. **행 수·표시 문자열은 지금 그대로 둔다**(동결 화면). */
        var dn = myDeptName();
        var did = (persona().deptId) || (V().deptIdOf ? V().deptIdOf(dn) : '');
        var ms = (V().orgMembers && did) ? V().orgMembers(did) : [];
        var me = persona().uid;
        var team = null, head = null;
        ms.forEach(function (m) {
            /* 기안자 본인은 건너뛴다 — 안 그러면 관리감독자가 기안할 때 기본 결재선에
               자기가 들어가 상신이 막히고 무엇을 고쳐야 하는지 알 수 없다(검수 C-3). */
            if (me && m.uid === me) return;
            if (!team && /팀장/.test(m.role || '')) team = m;
            if (!head && /(과장|소장|실장|국장|읍장|면장)$/.test(m.role || '')) head = m;
        });
        /* **언제나 2행**(검토 + 결재)을 돌려준다 — 골격(js/doc-flow.js defaultLine)과 같다.
           종전에는 팀장을 못 찾으면 검토 행 자체가 사라져 「검토 없이 결재만」인 1단계가
           됐고, 부서장을 못 찾으면 없는 직위('과장')를 지어냈다. 못 찾은 자리는
           **비워 드러낸다** — 담당자가 조직도에서 고르면 된다(2026-08-28 검수 C-3·D5-06). */
        var row = function (m) {
            return m ? { uid: m.uid, dept: dn, role: m.role, name: m.name }
                     : { uid: '', dept: dn, role: '', name: '' };
        };
        return [row(team), row(head)];
    }
    function line() {
        if (LINE) return LINE;
        try {
            var raw = global.sessionStorage.getItem(LKEY);
            if (raw) {
                var v = JSON.parse(raw);
                /* 옛 저장분은 `{dept,role,name}` 만 있고 uid 가 없다. **이름으로 uid 를
                   추정하지 않는다** — 동명이인에서 엉뚱한 계정으로 상신된다. */
                var stale = v && v.some(function (x) { return x && x.name && !x.uid; });
                if (v && v.length && !stale) { LINE = v; return v; }
            }
        } catch (e) {}
        LINE = defaultLine();
        return LINE;
    }
    function saveLine() { try { global.sessionStorage.setItem(LKEY, JSON.stringify(LINE || [])); } catch (e) {} }
    /* by: 저장된 기안자 이름. 주면 그걸 쓴다(검수 C-2). */
    function lineText(L, by) {
        L = L || line();
        return ['기안 ' + (by || persona().name)].concat(L.map(function (s, i) {
            return stepLabel(i, L.length) + ' ' + (s.name || '(미지정)');
        })).join(' → ');
    }
    /* ── 중복 금지 — 규칙·문구는 공용 골격(DYDOC.approvalLine)과 같아야 한다 ──
     * 상신은 결재선 전체를 한 번에 온나라로 넘기므로(호출기안) 기안·검토·결재가
     * 서로 다른 계정이어야 한다. 이 화면은 동결이라 골격으로 이관하지 않았고,
     * **규칙만** 같은 형태로 심는다(2026-08-27). 규칙이 갈리면 같은 시스템에서
     * 도메인마다 다른 결재선이 통과하게 된다. */
    function lineIssues(L) {
        L = L || line();
        var out = [], me = persona();
        if (L.length < MIN_STEP) out.push('결재선은 최소 ' + MIN_STEP + '단계입니다 — 지금은 ' + L.length + '단계입니다.');
        var miss = L.filter(function (s) { return !s.uid; }).length;
        if (miss) out.push('결재선에 지정하지 않은 단계가 ' + miss + '건 있습니다 — 조직도에서 결재자를 고르세요.');
        var seen = {};
        L.forEach(function (s, i) {
            if (!s.uid) return;
            if (me.uid && s.uid === me.uid) {
                out.push(stepLabel(i, L.length) + ' 단계에 기안자(' + me.name + ')가 지정돼 있습니다 — 기안·검토·결재는 서로 다른 사람이어야 합니다.');
            }
            if (seen[s.uid]) out.push(s.name + ' 님이 두 단계에 지정돼 있습니다 — 한 사람이 두 번 결재할 수 없습니다.');
            seen[s.uid] = true;
        });
        return out;
    }
    function lineReady(L) { var i = lineIssues(L); return i.length ? { ok: false, why: i[0] } : { ok: true }; }
    function lineDenied() { var r = lineReady(); if (r.ok) return false; toast(r.why); return true; }

    /* 이미 쓴 사람은 **고르는 자리에서** 막는다 — 상신 직전에야 거절하면 조직도를
       다시 열어야 한다. 지휘부(군수·부군수·국장)를 여는 이유는 위임전결규칙상
       그 사람들이 결재권자로 서는 문서가 있기 때문이다. */
    function pickBlocked(i) {
        var out = {}, me = persona(), L = line();
        if (me.uid) out[me.uid] = '기안자';
        L.forEach(function (s, j) { if (j !== i && s.uid) out[s.uid] = stepLabel(j, L.length) + ' 지정됨'; });
        return out;
    }
    /* **한 번에 한 패널만 연다** — 두 패널이 동시에 열리면 editIdx 가 마지막으로 연
       것으로 덮여 먼저 연 패널에서 고른 사람이 다른 단계에 들어간다(검수 C-1). */
    function closeOtherPicks(i) {
        var L = line();
        for (var j = 0; j < L.length; j++) {
            if (j === i) continue;
            var f = global.document.getElementById('rskdoc-ln-' + j);
            var open = f && f.querySelector('.org-inline');
            if (open) open.remove();
        }
    }
    function pickOpen(i) {
        closeOtherPicks(i);
        editIdx = i;
        global.ORGPICK.toggle('rskdoc-ln-' + i, 'memberUid', 'DYRSKDOC.pickApprover',
            { leadership: true, disabled: pickBlocked(i) });
    }
    function pickApprover(uid, name, role, team, m) {
        var L = line();
        if (editIdx < 0 || !L[editIdx]) return;
        capture();
        L[editIdx] = { uid: uid, dept: (m && m.deptName) || '', role: role, name: name };
        saveLine(); renderDraft();
    }
    function addStep() {
        var L = line();
        if (L.length >= MAX_STEP) { toast('결재 단계는 최대 ' + MAX_STEP + '단계입니다.'); return; }
        capture();
        L.splice(L.length - 1, 0, { dept: '', role: '검토자', name: '' }); saveLine(); renderDraft();
    }
    function delStep(i) {
        var L = line();
        if (L.length <= MIN_STEP) { toast('결재선은 최소 ' + MIN_STEP + '단계입니다 — 검토 없이 결재만 올릴 수 없습니다.'); return; }
        capture();
        L.splice(i, 1); saveLine(); renderDraft();
    }
    function resetLine() { capture(); LINE = defaultLine(); saveLine(); renderDraft(); toast('기본 결재선으로 되돌렸습니다.'); }

    function lineEditorHtml() {
        var L = line();
        var rows = L.map(function (s, i) {
            var val = s.name ? [s.dept, s.role].filter(Boolean).join(' · ') + ' / ' + s.name : '';
            return '<div class="rskdoc-ln-row">' +
                '<span class="rskdoc-ln-step">' + stepLabel(i, L.length) + '</span>' +
                '<div class="orgpick-field" id="rskdoc-ln-' + i + '">' +
                    '<div class="rskdoc-ln-pick">' +
                        '<input type="text" class="form-input" readonly value="' + esc(val) + '"' +
                            ' placeholder="조직도에서 결재자 선택" aria-label="' + stepLabel(i, L.length) + ' 결재자">' +
                        '<button type="button" class="btn btn-outline btn-sm" onclick="DYRSKDOC.pickOpen(' + i + ')">조직도</button>' +
                        (L.length > MIN_STEP ? '<button type="button" class="btn btn-outline btn-sm" onclick="DYRSKDOC.delStep(' + i + ')"' +
                            ' aria-label="' + stepLabel(i, L.length) + ' 단계 삭제">×</button>' : '') +
                    '</div>' +
                '</div></div>';
        }).join('');
        return '<div class="rskdoc-line">' +
            '<div class="rskdoc-line-head"><b>결재선</b>' +
                '<span class="pdf-note">기본값은 조직도의 팀장 → 부서장. 결재권자는 담양군 위임전결규칙 소관이라 코드에 고정하지 않습니다.</span>' +
                '<span class="rskdoc-line-btns">' +
                    '<button type="button" class="btn btn-outline btn-sm" onclick="DYRSKDOC.addStep()">＋ 단계</button>' +
                    '<button type="button" class="btn btn-outline btn-sm" onclick="DYRSKDOC.resetLine()">기본값</button>' +
                '</span>' +
            '</div>' + rows +
        '</div>';
    }

    /* ===================== 대상 데이터 ===================== */
    function assess(aid) { return D().assessmentOf(aid); }

    /* ── 동결 예외 (2026-11-13 · 답신-개발-위험성평가·교육-확인요청-20261113-v1 §2-7) ──
     * 이 모듈은 발주처 지시로 동결이다. **이 갈래만** 예외로 고쳤다 — 개선조치 0건으로 끝난 평가
     * (평가 종결 · 요청받은 부서 모두 0건 입력 완료)의 «조치 대상 없음» 결과 공문이다.
     *   · 본문 삽입 칩 = 답신의 한 줄(종결 사유 포함) 하나
     *   · 붙임 없음 — 확인 결과표·사진철은 내용이 없고, 용역 통합 보고서는 온나라 붙임 한도(파일당 10MB)를 넘는다
     *   · 지면에 별지(확인 결과표 · «확인 진행 중»)를 그리지 않는다 — 고른 관련 근거만 본문 아래에 찍는다
     * 개선조치가 1건이라도 있는 평가(정상 갈래)는 한 글자도 바꾸지 않았다. 결재 회신 수동 기록도 그대로다(답신 1-3). */
    function noAct(a) { return !!(a && D().noActionClosed && D().noActionClosed(a)); }
    function noActSentence(a) {
        /* 평가 종결(조치 요청 전) — 답신 2-7 의 문장 그대로 */
        if (a && a.noAction) return '용역 보고서 검토 결과 개선이 필요한 부서가 없어 조치 요청 없이 평가를 마칩니다(종결 사유: ' + (a.noAction.reason || '') + ').';
        /* 조치 요청을 보냈고 요청받은 부서가 모두 0건으로 입력 완료한 경우 — «조치 요청 없이»는 사실과 다르다 */
        return '조치 요청을 받은 부서가 모두 조치할 것이 없다고 입력해 개선조치 없이 평가를 마칩니다.';
    }
    function noActBasisHtml(src) {
        var keys = (src && src.basis) || [];
        if (!keys.length || !global.DYLAW) return '';
        return '<div class="pdf-gm-annex-sub">관련 근거</div><ul class="pdf-list">' +
            keys.map(function (k) {
                var art = DYLAW.ARTICLES[k];
                return '<li><b>' + esc(DYLAW.shortRef ? DYLAW.shortRef(k) : k) + '</b> ' + esc(art ? art.title : '') + '</li>';
            }).join('') + '</ul>';
    }
    function targetKey(aid) { return 'A|' + aid; }

    /* 부서별 확인 결과 — 문서 표·수치의 단일 출처. 결재용 별도 시드를 만들지 않는다. */
    function deptRows(a) {
        return (a.depts || []).map(function (dp) {
            var c = D().confirmCount(a.id, dp.deptId);
            if (!c.total) return null;
            var ms = D().improvementsFor(a.id, dp.deptId);
            var lastAt = '';
            ms.forEach(function (m) {
                var cf = D().confirmOf(m);
                if (cf.state === 'OK' && cf.at > lastAt) lastAt = cf.at;
            });
            var reRound = ms.some(function (m) { return (D().confirmOf(m).round || 1) > 1; });
            return {
                deptId: dp.deptId, name: D().deptName(dp.deptId),
                total: c.total, done: c.done, ok: c.ok, returned: c.returned,
                due: dp.dueDate || '', confirmedAt: lastAt, reRound: reRound
            };
        }).filter(Boolean);
    }
    function totals(a) {
        var rows = deptRows(a);
        var t = { depts: rows.length, total: 0, done: 0, ok: 0, returned: 0, re: 0 };
        rows.forEach(function (r) {
            t.total += r.total; t.done += r.done; t.ok += r.ok; t.returned += r.returned;
            if (r.reRound) t.re++;
        });
        return t;
    }

    /* ===================== 기안 폼 ===================== */
    function open(aid) {
        var a = assess(aid); if (!a) return;
        if (docDeny()) return;
        /* 한 번만 — 기안함에 들어간 뒤(결재중·결재완료 포함)에는 다시 열지 않는다. 반려·반송이면 다시 보낸다 */
        var lk = lockOf(aid); if (lk) { toast('결과 공문을 이미 보냈습니다 (' + lk + ') — 반려·반송될 때만 다시 보냅니다.'); return; }
        if (!D().docReady(aid)) {
            var c = D().confirmCount(aid);
            /* 조치를 요청받은 부서가 아직 입력 완료 전이면 그 사실을 먼저 말한다(반려 뒤 추가 조치 요청 등, 2026-12-15) */
            var writing = (a.depts || []).filter(function (dp) { return dp.request && !dp.inputDone; }).length;
            toast(writing
                ? '조치를 요청한 부서 ' + writing + '곳이 아직 입력을 마치지 않았습니다 — 입력 완료와 확인이 끝나면 기안합니다.'
                : '전 건 확인 완료 후 기안할 수 있습니다 — 확인 대기 ' + c.wait + '건 · 반려 ' + c.returned + '건');
            return;
        }
        var t = totals(a);
        if (!F || F.aid !== aid) {
            F = {
                aid: aid, docType: '내부결재',
                title: '', to: '', body: '',
                basis: [], attach: noAct(a) ? [] : [   /* 조치 대상 없음 — 붙임 없음(답신 2-7) */
                    { label: '부서별 개선조치 확인 결과표', auto: true, on: true },
                    { label: '개선 전·후 증빙 사진철', auto: true, on: true }
                ],
                files: []
            };
            /* 반려·반송 뒤 다시 보낼 때는 보냈던 내용에서 시작한다 — 처음부터 다시 쓰게 하면
               «고쳐서 다시 보낸다»가 아니라 «새로 쓴다»가 된다 */
            var prev = D().latestDoc(targetKey(aid));
            if (prev && (prev.status === '반려' || prev.status === '반송')) {
                F.docType = prev.docType || F.docType;
                F.title = prev.title || ''; F.to = prev.to || ''; F.body = prev.body || '';
                F.basis = (prev.basis || []).slice();
                F.files = (prev.files || []).map(function (x) { return Object.assign({}, x); });
                if (prev.attach) {
                    var had = prev.attach.map(function (x) { return x.label; });
                    F.attach.forEach(function (x) { if (x.auto) x.on = had.indexOf(x.label) >= 0; });
                }
            }
        }
        F.t = t;
        renderDraft();
    }
    function capture() {
        var el = function (id) { return document.getElementById(id); };
        if (!F) return;
        if (el('rskdoc-title')) F.title = el('rskdoc-title').value;
        if (el('rskdoc-to')) F.to = el('rskdoc-to').value;
        if (el('rskdoc-body')) F.body = el('rskdoc-body').value;
        if (el('rskdoc-type')) F.docType = el('rskdoc-type').value;
    }
    function setType(v) { capture(); F.docType = v; renderDraft(); }
    function setBasis(key, on) { capture();
        var i = F.basis.indexOf(key);
        if (on && i < 0) F.basis.push(key);
        if (!on && i >= 0) F.basis.splice(i, 1);
    }
    function setAttach(i, on) { capture(); if (F.attach[i]) F.attach[i].on = !!on; }
    function delFile(i) { capture(); F.files.splice(i, 1); renderDraft(); }
    function onPickAttach(files) {
        capture();
        F.files = F.files.concat(files).slice(0, V().FILE_LIMITS.maxCount);
        renderDraft(); toast('붙임 ' + files.length + '건 추가');
    }
    /* 진행 경과 한 줄 — 평가 기록에서만 센다(설문조사표 요청 · 조치 요청 · 추가 조치 요청 · 평가 종결 · 부서 입력 완료).
       기록이 하나도 없으면 빈 문자열(조각을 내지 않는다). */
    function progressText(a) {
        if (!a) return '';
        var parts = [];
        var nDept = (a.depts || []).length;
        if (a.surveyReq && a.surveyReq.at) parts.push('설문조사표 요청 ' + a.surveyReq.at + '(대상 ' + nDept + '개 부서' + (a.surveyDue ? ' · 제출 기한 ' + a.surveyDue : '') + ')');
        if (a.noAction && a.noAction.at) parts.push('평가 종결(조치 대상 없음) ' + a.noAction.at);
        if (a.actionReq && a.actionReq.at) parts.push('조치 요청 ' + a.actionReq.at + '(' + ((a.actionReq.depts || []).length) + '개 부서)');
        if (a.actionReq && a.actionReq.more && a.actionReq.more.at) parts.push('추가 조치 요청 ' + a.actionReq.more.at + '(' + ((a.actionReq.more.depts || []).length) + '개 부서)');
        var asked = (a.depts || []).filter(function (dp) { return dp.request; });
        var done = asked.filter(function (dp) { return dp.inputDone && dp.inputDone.at; });
        if (asked.length) {
            var last = done.map(function (dp) { return dp.inputDone.at; }).sort().pop();
            parts.push('부서 입력 완료 ' + done.length + ' / ' + asked.length + '곳' + (last ? '(마지막 ' + last + ')' : ''));
        }
        return parts.length ? '진행 경과: ' + parts.join(' → ') : '';
    }
    /* 수치 삽입 — 문장은 사람이 치되, 숫자는 DYRSK 파생이라 화면과 어긋나지 않는다 */
    function insert(text) {
        var el = document.getElementById('rskdoc-body'); if (!el) return;
        var s = el.selectionStart == null ? el.value.length : el.selectionStart;
        var e = el.selectionEnd == null ? s : el.selectionEnd;
        el.value = el.value.slice(0, s) + text + el.value.slice(e);
        el.focus();
        el.selectionStart = el.selectionEnd = s + text.length;
        F.body = el.value;
    }

    function basisPickerHtml() {
        if (!global.DYLAW || !DYLAW.MAP) return '';
        var keys = (DYLAW.MAP['rsk-list'] || []).slice();
        if (!keys.length) return '';
        var items = keys.map(function (k) {
            var art = DYLAW.ARTICLES[k];
            var on = F.basis.indexOf(k) >= 0;
            return '<label class="rskdoc-ck"><input type="checkbox"' + (on ? ' checked' : '') +
                ' onchange="DYRSKDOC.setBasis(\'' + esc(k) + '\',this.checked)">' +
                '<span><b>' + esc(DYLAW.shortRef ? DYLAW.shortRef(k) : k) + '</b> ' +
                esc(art ? art.title : '') + '</span></label>';
        }).join('');
        return '<div class="rskdoc-block"><label class="form-label">관련 근거 <span class="pdf-note">(고른 것만 지면에 찍힙니다 — 안 골라도 됩니다)</span></label>' +
            '<div class="rskdoc-cks">' + items + '</div>' +
            '<p class="file-hint">산업안전보건법 시행규칙 제37조의4에 따라 실시 시기·담당자, 참여자, 유해·위험요인, 위험성 결정 내용, 감소대책과 실시 결과를 기록하고 <b>3년간 보존</b>합니다.</p></div>';
    }
    function attachHtml() {
        /* 조치 대상 없음 — 붙임 없이 보낸다(답신 2-7) */
        if (noAct(assess(F.aid))) {
            return '<div class="rskdoc-block"><label class="form-label">붙임</label>' +
                '<p class="file-hint"><b>붙임 없이 보냅니다.</b> 확인 결과표·전후 사진철은 내용이 없고, ' +
                    '용역 통합 보고서는 온나라 붙임 한도(파일당 10MB)를 넘어 붙이지 않습니다.</p></div>';
        }
        var auto = F.attach.map(function (x, i) {
            return '<label class="rskdoc-ck"><input type="checkbox"' + (x.on ? ' checked' : '') +
                ' onchange="DYRSKDOC.setAttach(' + i + ',this.checked)">' +
                '<span>' + esc(x.label) + ' <span class="pdf-note">자동 연결</span></span></label>';
        }).join('');
        var files = F.files.length
            ? '<ul class="rskdoc-files">' + F.files.map(function (f, i) {
                  return '<li><span>' + esc(f.name) + '</span>' +
                      '<button type="button" class="rskdoc-file-del" onclick="DYRSKDOC.delFile(' + i + ')"' +
                      ' aria-label="' + esc(f.name) + ' 제외">×</button></li>';
              }).join('') + '</ul>'
            : '';
        return '<div class="rskdoc-block"><label class="form-label">붙임</label>' +
            '<div class="rskdoc-cks">' + auto + '</div>' + files +
            V().uploadDrop('<b>붙임 파일 추가</b> <span style="font-size:var(--fs-12);color:var(--text-gray);">클릭 또는 끌어놓기</span>',
                null, { pick: 'DYRSKDOC.onPickAttach', multiple: true, style: 'padding:10px;margin-top:6px;' }) +
            '<p class="file-hint">회의에서 자동 연결에 합의된 것은 <b>붙임파일</b>입니다. 본문 문장은 자동으로 만들지 않습니다.</p></div>';
    }

    function renderDraft() {
        var a = assess(F.aid); if (!a) return;
        var t = totals(a);
        var na = noAct(a);
        var chips = (na
            /* 조치 대상 없음 — 답신 2-7 의 한 줄. 종결 사유는 사람이 친 값이라 JS 문자열로 한 번 더 막는다 */
            ? [['조치 대상 없음 문장', noActSentence(a).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\r?\n/g, ' ')]]
            : [
            ['대상 부서 ' + t.depts + '개', '대상 부서 ' + t.depts + '개'],
            ['개선조치 ' + t.total + '건', '개선조치 ' + t.total + '건'],
            ['확인 완료 ' + t.ok + '건', '확인 완료 ' + t.ok + '건'],
            ['재제출 ' + t.re + '개 부서', '재제출 ' + t.re + '개 부서']
        ]).map(function (c) {
            return '<button type="button" class="rskdoc-ins" onclick="DYRSKDOC.insert(\'' + esc(c[1]) + '\')"' +
                (na ? ' title="' + esc(noActSentence(a)) + '"' : '') + '>' +
                '＋ ' + esc(c[0]) + '</button>';
        }).join('');

        var orgN = 0; try { orgN = (D().deptCandidates() || []).length; } catch (e) {}
        /* 진행 경과 — 요청 공문 3종을 걷어(2026-12-14) 온나라에는 이 결과 공문만 남는다. 요청·입력 날짜를
           기록에서 세어 «삽입 조각»으로 건넨다(2026-12-15 사용자 결정). 누르기 전에는 본문에 들어가지 않는다. */
        var prog = progressText(a);
        var progChip = prog
            ? '<div class="rskdoc-inslist"><span class="rskdoc-inslead">진행 경과</span>' +
                '<button type="button" class="rskdoc-ins" title="' + esc(prog) + '" onclick="DYRSKDOC.insert(\'' +
                    esc(prog.replace(/\\/g, '\\\\').replace(/'/g, "\\'")) + '\')">＋ 진행 경과</button></div>' +
              '<p class="file-hint">' + esc(prog) + '</p>'
            : '';

        var body =
            '<div class="rskdoc-draft">' +
              '<div class="rskdoc-warn">' +
                '<b>이 평가에서 온나라로 가는 공문은 이것 한 번입니다.</b> 작성한 공문은 결재선 없이 <b>온나라 연계기안함</b>으로 들어가고, ' +
                '검토·결재는 온나라에서 지정해 올립니다. 표준 공문 서식(기안문·시행문)을 따릅니다.' +
              '</div>' +

              '<div class="rskdoc-block"><label class="form-label" for="rskdoc-type">문서 유형</label>' +
                '<select class="form-select" id="rskdoc-type" style="max-width:200px;" onchange="DYRSKDOC.setType(this.value)">' +
                  ['내부결재', '외부발송'].map(function (v) {
                      return '<option value="' + v + '"' + (F.docType === v ? ' selected' : '') + '>' + v + '</option>';
                  }).join('') +
                '</select>' +
                '<p class="file-hint"><b>내부결재</b>는 수신란에 \'내부결재\'만 쓰고 발신명의·관인·접수란이 없습니다. ' +
                    '<b>외부발송</b>은 수신자를 지정하고 발신명의(담 양 군 수)·관인·시행/접수·기관정보가 붙습니다 — 지면이 실제로 달라집니다.</p></div>' +

              '<div class="rskdoc-block"><label class="form-label" for="rskdoc-title">제목 <span class="rskdoc-req">*</span></label>' +
                '<input type="text" class="form-input" id="rskdoc-title" value="' + esc(F.title) + '"' +
                  ' placeholder="예: 2026년 하반기 정기 위험성평가 개선조치 완료 확인 결과 통보">' +
                '<p class="file-hint">제목·본문은 <b>직접 입력</b>합니다. 시스템이 문장을 만들지 않습니다.</p></div>' +

              '<div class="rskdoc-block"><label class="form-label" for="rskdoc-to">수신</label>' +
                '<input type="text" class="form-input" id="rskdoc-to" value="' + esc(F.to) + '"' +
                  ' placeholder="예: 수신자 참조">' +
                '<p class="file-hint">부서 명단 <b>' + orgN + ' / 39개 등록</b> · 나머지 ' + Math.max(0, 39 - orgN) + '개 명단 미확보</p></div>' +

              '<div class="rskdoc-block"><label class="form-label" for="rskdoc-body">본문 <span class="rskdoc-req">*</span></label>' +
                '<textarea class="form-textarea" id="rskdoc-body" rows="7" placeholder="공문 본문을 직접 입력하세요.">' + esc(F.body) + '</textarea>' +
                '<div class="rskdoc-inslist"><span class="rskdoc-inslead">항목</span>' +
                    [['1.', '\n1. '], ['가.', '\n  가. '], ['1)', '\n    1) '],
                     ['관련', '1. 관련: ']].map(function (x) {
                        return '<button type="button" class="rskdoc-ins is-item" onclick="DYRSKDOC.insert(\'' +
                            x[1].replace(/\n/g, '\\n') + '\')">' + x[0] + '</button>';
                     }).join('') +
                '</div>' +
                '<div class="rskdoc-inslist"><span class="rskdoc-inslead">' + (na ? '문장 삽입' : '수치 삽입') + '</span>' + chips + '</div>' +
                (na ? '<p class="file-hint">' + esc(noActSentence(a)) + '</p>' : '') +
                progChip +
                '<p class="file-hint">표준 항목 체계는 <b>1. → 가. → 1) → 가)</b> 순이고 상위 항목보다 두 칸씩 들여 씁니다. ' +
                    '문서 끝의 <b>끝.</b> 표시는 붙임 유무에 따라 지면에서 자동으로 붙습니다.</p></div>' +

              basisPickerHtml() +
              attachHtml() +
            '</div>';

        V().openModal('결과 공문 기안 — ' + esc(a.title),
            body,
            '<span class="rskdoc-foot-note">작성 → <b>문서 미리보기</b> → 온나라로 보내기 순서입니다. 여기서는 보내지 않습니다.</span>' +
            '<button type="button" class="btn btn-secondary" onclick="DYV2.closeModal()">닫기</button>' +
            '<button type="button" class="btn btn-primary" onclick="DYRSKDOC.preview()">문서 미리보기 →</button>',
            { variant: 'wide' });
    }

    /* ===================== 문서 지면 (미리보기) ===================== */
    /* ===================== 문서 지면 (표준 공문 서식) =====================
     * 「행정업무의 운영 및 혁신에 관한 규정 시행규칙」 별지 제1호서식(기안문/시행문)
     * 구조를 따른다 — 전 행정기관 공통 서식이라 담양군 고유 양식이 따로 있지 않다.
     * 다만 **이 규정을 근거 칩으로 인용하지는 않는다** — DYLAW 스냅샷에 없기 때문이다(§10).
     * 서식을 따르는 것과 조문을 인용하는 것은 다른 문제다.
     *
     * 내부결재 / 외부발송(시행문)은 지면이 실제로 다르다 —
     *   내부결재: 수신 '내부결재' · 발신명의·관인·접수란·기관정보 없음
     *   외부발송: 수신자 지정 · 발신명의 '담 양 군 수' + 관인 · 시행/접수 · 기관정보
     * 보고서 서식(Ⅰ/Ⅱ/Ⅲ 절, KPI 카드)은 공문이 아니므로 쓰지 않는다.
     * 표는 본문에 넣지 않고 **붙임 별지**로 뺀다. */

    /* 하단 서명란 — 표준 시행문은 결재란이 상단이 아니라 하단의
       '기안자 / 검토자 / 결재권자 직위(직급) 서명' 줄이다. */
    /* **기안자는 저장값에서 읽는다**(2026-08-28 검수 C-2) — 저장된 문서를 다른 계정으로
       열면 지면의 기안자가 그 계정으로 바뀌던 결함이 있었다. doc 이 있으면 상신 당시
       사람, 없으면 기안 중이므로 지금 사람이다. 직위는 uid 로 조직도에서 되찾는다. */
    function drafterOf(doc) {
        if (!doc) { var p = persona(); return { name: p.name, role: p.role || '담당' }; }
        var m = (doc.byUid && V().orgMemberByUid) ? V().orgMemberByUid(doc.byUid) : null;
        return { name: doc.by || (m && m.name) || '', role: (m && m.role) || '' };
    }
    function signLineHtml(L, doc) {
        var p = drafterOf(doc);
        /* 결재선 없이 보낸 공문(2026-12-14~) — 검토·결재 자리는 온나라가 채운다 */
        if (!L || !L.length) return '<div class="pdf-gm-sign">' +
            '<span class="pdf-gm-sign-i"><b>기안자</b> ' + esc(p.role || '담당') + ' ' + esc(p.name || '') + '</span>' +
            '<span class="pdf-gm-sign-i"><b>검토·결재</b> <span class="pdf-dash">온나라에서 지정</span></span></div>';
        var cols = [{ t: '기안자', r: p.role || '담당', n: p.name }].concat(L.map(function (s, i) {
            return { t: i === L.length - 1 ? '결재권자' : '검토자', r: s.role || '', n: s.name || '' };
        }));
        return '<div class="pdf-gm-sign">' + cols.map(function (c) {
            return '<span class="pdf-gm-sign-i"><b>' + esc(c.t) + '</b> ' +
                esc(c.r) + ' ' + esc(c.n || '(미지정)') + '</span>';
        }).join('') + '</div>';
    }

    /* 본문 — 사람이 친 문장을 그대로 낸다. 항목 들여쓰기는 표준 체계(1. 가. 1) 가))를
       그대로 살리기 위해 공백을 보존한다. */
    function bodyHtml(text) {
        var s = String(text || '');
        if (!s.trim()) return '<p class="pdf-gm-empty">(본문 미입력)</p>';
        return '<div class="pdf-gm-body">' + esc(s).replace(/\n/g, '<br>') + '</div>';
    }
    /* 붙임 표기 — 표준은 `붙임  1. ○○ 1부.` 이고 마지막에 두 칸 띄우고 `끝.` 이다.
       붙임이 없으면 본문 마지막에 `끝.` 이 온다. */
    function attachHtmlDoc(list) {
        if (!list.length) return '<p class="pdf-gm-end">끝.</p>';
        return '<div class="pdf-gm-attach">' +
            '<span class="pdf-gm-attach-k">붙임</span>' +
            '<span class="pdf-gm-attach-v">' + list.map(function (n, i) {
                return (i + 1) + '. ' + esc(n) + ' 1부.' + (i === list.length - 1 ? '<span class="pdf-gm-endmark">끝.</span>' : '');
            }).join('<br>') + '</span>' +
        '</div>';
    }

    function attachNames(doc) {
        return (doc ? doc.attach : F.attach.filter(function (x) { return x.on; }))
            .map(function (x) { return x.label; })
            .concat((doc ? (doc.files || []) : F.files).map(function (f) { return f.name; }));
    }

    /* 본문 지면 1장 */
    function paperMain(a, doc) {
        var src = doc || F;
        var L = doc ? (doc.line || []) : [];
        var p = persona();
        var out = src.docType === '외부발송';
        var no = doc && doc.no ? doc.no : '';
        /* 번호 칸 — 결재완료 기록 뒤에는 문서번호(생산등록번호)·결재일, 그 전에는 연계 번호(2026-12-15 «임시 채번» 걷음).
           결재 상태 창과 같은 말을 쓴다. */
        var noCell = (doc && doc.regNo)
            ? esc(doc.regNo) + (doc.approvedAt ? '(' + esc(doc.approvedAt) + ')' : '')
            : no
                ? '연계 번호 ' + esc(no) + ' <span class="pdf-note">(문서번호는 결재 후 온나라가 부여)</span>'
                : '<span class="pdf-dash">(결재 후 온나라가 부여)</span>';

        return '<div class="pdf-paper pdf-doc pdf-gm">' +
            /* ① 행정기관명 */
            '<div class="pdf-gm-org">담 양 군</div>' +

            /* ② 수신 / 경유 / 제목 */
            '<div class="pdf-gm-head">' +
                '<div class="pdf-gm-row"><span class="k">수신</span>' +
                    '<span class="v">' + (out
                        ? (esc(src.to || '') || '<span class="pdf-dash">(수신자 미지정)</span>') +
                          '<span class="pdf-gm-via">(경유)</span>'
                        : '내부결재') + '</span></div>' +
                '<div class="pdf-gm-row"><span class="k">제목</span>' +
                    '<span class="v"><b>' + (esc(src.title || '') || '<span class="pdf-dash">(제목 미입력)</span>') + '</b></span></div>' +
            '</div>' +

            /* ③ 본문 + ④ 붙임 */
            bodyHtml(src.body) +
            (noAct(a) ? noActBasisHtml(src) : '') +   /* 조치 대상 없음 — 별지가 없어 고른 근거를 본문 아래에(답신 2-7) */
            attachHtmlDoc(attachNames(doc)) +

            /* ⑤ 발신명의 — 외부발송만 */
            (out
                ? '<div class="pdf-gm-issuer">담 양 군 수<span class="pdf-doc-seal">관인</span></div>'
                : '') +

            /* ⑥ 서명란 · 시행/접수 · 기관정보 */
            '<div class="pdf-gm-foot">' +
                signLineHtml(L, doc) +
                '<div class="pdf-gm-frow"><span class="k">협조자</span><span class="v"><span class="pdf-dash">-</span></span></div>' +
                '<div class="pdf-gm-frow"><span class="k">시행</span><span class="v">' + noCell + '</span>' +
                    (out ? '<span class="k">접수</span><span class="v"><span class="pdf-dash">-</span></span>' : '') + '</div>' +
                (out
                    ? '<div class="pdf-gm-frow2">우 <span class="pdf-dash">우편번호 미등록</span> ' +
                          '<span class="pdf-dash">전남 담양군 담양읍 (주소 미등록)</span> / www.damyang.go.kr</div>' +
                      '<div class="pdf-gm-frow2">전화 <span class="pdf-dash">미등록</span> / ' +
                          '팩스 <span class="pdf-dash">미등록</span> / ' +
                          '<span class="pdf-dash">담당자 전자우편 미등록</span> / ' +
                          '공개구분 <span class="pdf-dash">미확정</span></div>'
                    : '') +
            '</div>' +
        '</div>';
    }

    /* 붙임 별지 — 부서별 조치 확인 결과표.
       표준 공문 본문에 큰 표를 넣지 않는다. 별지로 뺀다. */
    function paperAnnex(a, doc) {
        var rows = deptRows(a);
        var t = totals(a);
        var src = doc || F;
        var tbody = rows.map(function (r, i) {
            return '<tr' + (r.reRound ? ' class="pdf-warn"' : '') + '>' +
                '<td class="c">' + (i + 1) + '</td><td>' + esc(r.name) + '</td>' +
                '<td class="c">' + r.total + '</td><td class="c">' + r.ok + '</td>' +
                '<td class="c">' + esc(r.due || '-') + '</td>' +
                '<td class="c">' + esc(r.confirmedAt || '-') + '</td>' +
                '<td class="c">' + (r.reRound ? '재제출 후 확인' : '확인 완료') + '</td></tr>';
        }).join('');
        /* 관련 근거 — 담당자가 고른 조문만. 안 골랐으면 절 자체가 없다. */
        var basisKeys = src.basis || [];
        var basisBlock = '';
        if (basisKeys.length && global.DYLAW) {
            basisBlock = '<div class="pdf-gm-annex-sub">관련 근거</div><ul class="pdf-list">' +
                basisKeys.map(function (k) {
                    var art = DYLAW.ARTICLES[k];
                    return '<li><b>' + esc(DYLAW.shortRef ? DYLAW.shortRef(k) : k) + '</b> ' + esc(art ? art.title : '') + '</li>';
                }).join('') + '</ul>';
        }
        return '<div class="pdf-paper pdf-doc pdf-gm pdf-gm-annex">' +
            '<div class="pdf-gm-annex-h">[붙임 1]</div>' +
            '<h3 class="pdf-gm-annex-t">부서별 개선조치 확인 결과표</h3>' +
            '<p class="pdf-gm-annex-m">' + esc(a.title) + ' · 대상 부서 ' + t.depts + '개 · 개선조치 ' + t.total + '건</p>' +
            '<div class="pdf-tablewrap"><table class="table-figma table-doc"><thead><tr>' +
                '<th class="c" style="width:38px;">연번</th><th>부서</th>' +
                '<th class="c" style="width:56px;">개선</th><th class="c" style="width:56px;">확인</th>' +
                '<th class="c" style="width:92px;">조치기한</th><th class="c" style="width:92px;">확인일</th>' +
                '<th class="c" style="width:96px;">비고</th>' +
            '</tr></thead><tbody>' + (tbody ||
                '<tr><td class="c" colspan="7"><span class="pdf-dash">대상 없음</span></td></tr>') +
                '<tr class="pdf-total"><td class="c" colspan="2">합계</td>' +
                    '<td class="c">' + t.total + '</td><td class="c">' + t.ok + '</td>' +
                    '<td class="c" colspan="3">' + (t.total && t.ok === t.total ? '전 부서 확인 완료' : '확인 진행 중') + '</td></tr>' +
            '</tbody></table></div>' +
            basisBlock +
            '<p class="pdf-gm-annex-note">시스템 확인 기록은 로그인 사용자·처리시각·변경 이력으로 남깁니다. ' +
                '온나라 결재 서명이 공식 승인 기록이며, 이 시스템은 관인·전자관인을 대신 찍지 않습니다.</p>' +
        '</div>';
    }

    function paperHtml(a, doc) {
        /* 조치 대상 없음 — 확인 결과표 별지를 그리지 않는다(«확인 진행 중»이 찍히던 자리 · 답신 2-7) */
        if (noAct(a)) return paperMain(a, doc);
        return paperMain(a, doc) + paperAnnex(a, doc);
    }

    function preview() {
        capture();
        if (!String(F.title || '').trim()) { toast('제목을 입력하세요.'); var el = document.getElementById('rskdoc-title'); if (el) el.focus(); return; }
        if (!String(F.body || '').trim()) { toast('본문을 입력하세요 — 시스템이 문장을 만들지 않습니다.'); return; }
        var a = assess(F.aid); if (!a) return;
        V().openModal('문서 미리보기 — ' + esc(F.title),
            '<div class="rskdoc-wrap">' +
                '<div class="rskdoc-warn pdf-noprint">표준 공문 서식(기안문·시행문) · ' +
                    (F.docType === '외부발송' ? '<b>외부발송</b> — 발신명의·관인·시행/접수·기관정보 포함'
                                              : '<b>내부결재</b> — 발신명의·관인·접수란 없음') +
                    ' · 검토·결재 서명과 시행번호는 온나라가 채웁니다. ' +
                    '<span class="pdf-note">(이 안내는 인쇄물에 찍히지 않습니다)</span></div>' +
                paperHtml(a, null) +
            '</div>',
            '<span class="rskdoc-foot-note">결재선 없이 온나라 연계기안함으로 보냅니다</span>' +
            '<button type="button" class="btn btn-secondary" onclick="DYRSKDOC.back()">← 수정</button>' +
            '<button type="button" class="btn btn-primary" onclick="DYRSKDOC.confirmSend()">온나라로 보내기</button>',
            { variant: 'wide',
              headHtml: '<button type="button" class="btn btn-sm btn-outline" onclick="DYRSKDOC.print()">PDF 저장 / 인쇄</button>' });
    }
    function back() { renderDraft(); }
    function print() { global.print(); }

    /* ===================== 온나라로 보내기 (결재선 없음 · 1회) ===================== */
    function confirmSend() {
        if (docDeny()) return;
        var a = assess(F.aid); if (!a) return;
        if (lockOf(F.aid)) { toast('결과 공문을 이미 보냈습니다.'); return; }
        var t = totals(a);
        var attachOn = F.attach.filter(function (x) { return x.on; }).length + F.files.length;
        /* 미리보기 모달이 닫히고 확인 모달이 뜨므로 적층이 아니다(§1).
           확인 단계는 새 정보만 낸다 — 되돌릴 수 없다는 사실과 결재가 어디서 이뤄지는가. */
        V().openModal('온나라로 보내기 확인',
            '<div class="rskdoc-send">' +
                '<table class="table-figma table-doc pdf-meta"><tbody>' +
                    '<tr><td class="k">문서</td><td><b>' + esc(F.title) + '</b></td></tr>' +
                    '<tr><td class="k">유형</td><td>' + esc(F.docType) + '</td></tr>' +
                    '<tr><td class="k">대상</td><td>' + (noAct(a)
                        ? '조치 대상 없음 — ' + (a.depts || []).length + '개 부서 모두 지적사항 없음'
                        : t.depts + '개 부서 · 개선조치 ' + t.total + '건 (확인 완료 ' + t.ok + '건)') + '</td></tr>' +
                    '<tr><td class="k">붙임</td><td>' + attachOn + '건</td></tr>' +
                    '<tr><td class="k">보내는 곳</td><td>온나라 연계기안함 — 검토·결재는 온나라에서 지정해 올립니다</td></tr>' +
                '</tbody></table>' +
                '<div class="rskdoc-lock-warn">보낸 뒤에는 이 평가의 <b>완료 확인 결과와 증빙을 수정할 수 없습니다.</b> ' +
                    '이 평가에서 온나라로 보내는 공문은 이것 한 번이며, 반려·반송될 때만 다시 보냅니다.</div>' +
            '</div>',
            '<button type="button" class="btn btn-secondary" onclick="DYRSKDOC.preview()">← 미리보기</button>' +
            '<button type="button" class="btn btn-primary" onclick="DYRSKDOC.send()">보내기</button>');
    }
    function send() {
        var a = assess(F && F.aid); if (!a) return;
        /* 확인 단계를 건너뛰고 전역 호출로 들어오는 경로까지 막는다 — 버튼만 잠그면 뚫린다 */
        if (docDeny()) return;
        if (lockOf(F.aid)) { toast('결과 공문을 이미 보냈습니다.'); return; }
        if (!D().docReady(F.aid)) { toast('전 건 확인이 끝나야 보낼 수 있습니다.'); return; }
        var p = persona();
        var no = myDeptName() + '-' + (100 + D().docs().length + 1);
        var doc = D().pushDoc({
            kind: 'assessment', target: targetKey(F.aid), aid: F.aid,
            no: no, title: F.title, to: F.to, body: F.body, docType: F.docType,
            basis: F.basis.slice(),
            attach: F.attach.filter(function (x) { return x.on; }).map(function (x) { return { label: x.label, auto: x.auto }; }),
            files: F.files.map(function (f) { return { name: f.name }; }),
            line: [], status: '기안함 전송', by: p.name, byUid: p.uid || ''
        });
        D().pushHistory(F.aid, { type: 'DISPATCH', by: p.name,
            memo: '결과 공문 온나라 기안함 전송 — ' + F.title + ' (연계 번호 ' + no + ')' });
        V().closeModal();
        F = null;
        sentPopup(doc);
        refresh();
    }
    function sentPopup(doc) {
        var box = (global.DYDOC && DYDOC.sentHtml)
            ? DYDOC.sentHtml({ lead: '온나라 연계기안함에 넣었습니다', status: doc.status, rows: [
                ['문서', doc.title],
                ['연계 번호', doc.no, '문서번호(생산등록번호)는 결재가 끝나면 온나라가 부여합니다'],
                ['다음 할 일', '온나라 기안함에서 검토·결재를 지정해 올리세요', '결재 결과는 이 평가의 [결재 상태]에 반영됩니다']
            ] })
            : '<p>' + esc(doc.title) + ' — ' + esc(doc.no) + '</p>';
        V().openModal('온나라로 보냈습니다', box,
            '<button type="button" class="btn btn-primary" onclick="DYV2.closeModal()">확인</button>');
    }

    /* ===================== 상태 · 회신 ===================== */
    function openStatus(aid) {
        var docsFor = D().docsFor(targetKey(aid));
        if (!docsFor.length) return;
        var doc = docsFor[docsFor.length - 1];
        renderStatus(doc.sid);
    }
    function openDocSid(sid) {
        var doc = D().docs().filter(function (x) { return x.sid === sid; })[0];
        if (!doc) return;
        var a = assess(doc.aid); if (!a) return;
        V().openModal('공문 — ' + esc(doc.title),
            '<div class="rskdoc-wrap">' + paperHtml(a, doc) + '</div>',
            '<span class="rskdoc-foot-note">' + esc(doc.no) + ' · ' + esc(doc.status) + '</span>' +
            '<button type="button" class="btn btn-primary" onclick="DYV2.closeModal()">닫기</button>',
            { variant: 'wide',
              headHtml: '<button type="button" class="btn btn-sm btn-outline" onclick="DYRSKDOC.print()">PDF 저장 / 인쇄</button>' });
    }
    function renderStatus(sid) {
        var doc = D().docs().filter(function (x) { return x.sid === sid; })[0];
        if (!doc) return;
        var isLatest = D().latestDoc(doc.target) === doc;
        var logRows = (doc.log || []).map(function (l) {
            return '<div class="edu-hist-row"><span class="edu-hist-at">' + esc(l.at) + '</span>' +
                '<span class="edu-hist-type">' + esc(l.st) + '</span>' +
                '<span class="edu-hist-body">' + esc(l.memo || '') + '</span></div>';
        }).join('');
        var open = doc.status === '기안함 전송' || doc.status === '결재중';
        var demo = isLatest && open && canDoc()
            ? '<div class="rskdoc-demo"><b>결재 결과 수신 — 연계 전 수동 기록</b>' +
                '<p class="pdf-note">시스템이 스스로 결재하지 않습니다 — 온나라가 보낸 결과를 받는 자리입니다.</p>' +
                '<div class="rskdoc-demo-btns">' +
                    (doc.status === '기안함 전송' ? '<button type="button" class="btn btn-outline btn-sm" onclick="DYRSKDOC.receive(\'' + esc(sid) + '\',\'결재중\',\'온나라에서 상신\')">결재중 반영</button>' : '') +
                    '<button type="button" class="btn btn-primary btn-sm" onclick="DYRSKDOC.receiveForm(\'' + esc(sid) + '\',\'결재완료\')">결재 완료</button>' +
                    '<button type="button" class="btn btn-outline btn-sm" onclick="DYRSKDOC.receiveForm(\'' + esc(sid) + '\',\'반려\')">반려</button>' +
                    '<button type="button" class="btn btn-outline btn-sm" onclick="DYRSKDOC.receiveForm(\'' + esc(sid) + '\',\'반송\')">반송</button>' +
                '</div></div>'
            : (!isLatest ? '<p class="pdf-note-p">다시 보내 최신 건이 아닙니다 — 상태를 바꿀 수 없습니다.</p>' : '');
        var redraft = (isLatest && (doc.status === '반려' || doc.status === '반송') && canDoc())
            ? '<button type="button" class="btn btn-primary" onclick="DYV2.closeModal();DYRSKDOC.open(\'' + esc(doc.aid) + '\')">다시 보내기</button>'
            : '';
        V().openModal('결재 상태 — ' + esc(doc.title),
            '<div class="rskdoc-status">' +
                '<table class="table-figma table-doc pdf-meta"><tbody>' +
                    '<tr><td class="k">' + (doc.regNo ? '문서번호' : '연계 번호') + '</td><td><b>' + esc(doc.regNo || doc.no) + '</b>' +
                        (doc.regNo ? (doc.approvedAt ? ' · 결재일 ' + esc(doc.approvedAt) : '') : ' <span class="pdf-note">(문서번호는 결재 후 온나라가 부여)</span>') + '</td></tr>' +
                    '<tr><td class="k">보낸 일시</td><td>' + esc(doc.at) + '</td></tr>' +
                    '<tr><td class="k">결재선</td><td>' + ((doc.line && doc.line.length) ? esc(lineText(doc.line, doc.by)) : '기안 ' + esc(doc.by || '') + ' · 검토·결재는 온나라에서 지정') + '</td></tr>' +
                    '<tr><td class="k">상태</td><td><span class="chip-status ' + V().toneOf(doc.status) + ' chip-sm">' + esc(doc.status) + '</span>' +
                        (doc.sample ? ' ' + V().sampleChip('지난 공문은 예시 자료입니다') : '') + '</td></tr>' +
                '</tbody></table>' +
                '<div class="rskdoc-log">' + logRows + '</div>' + demo +
            '</div>',
            '<button type="button" class="btn btn-outline" onclick="DYRSKDOC.openDocSid(\'' + esc(sid) + '\')">문서 보기</button>' +
            redraft +
            '<button type="button" class="btn btn-secondary" onclick="DYV2.closeModal()">닫기</button>');
    }
    function receive(sid, status, memo, extra) {
        if (docDeny()) return;
        var r = D().receiveDoc(sid, status, memo || '', extra);
        if (r && r.error) { toast(r.error); return; }
        toast('온나라 결재 결과 반영 — ' + status);
        renderStatus(sid);
        refresh();
    }
    /* 회신 필수값(2026-11-05 회신 #6) — 결재완료 = 생산등록번호·결재일 · 반려 = 반려일·사유 · 반송 = 사유 */
    function receiveForm(sid, status) {
        if (docDeny()) return;
        var doc = D().docs().filter(function (x) { return x.sid === sid; })[0]; if (!doc) return;
        var today = D().today();
        /* 결재일·반려일은 보낸 날 ~ 오늘 사이다 — 보내기 전 날짜로 결재될 수 없다 */
        var sentOn = String(doc.at || '').slice(0, 10);
        var range = ' max="' + esc(today) + '"' + (sentOn ? ' min="' + esc(sentOn) + '"' : '');
        var body = status === '결재완료'
            ? '<div class="rskdoc-block"><label class="form-label" for="rskdoc-rn">생산등록번호 <span class="rskdoc-req">*</span></label>' +
                '<input type="text" class="form-input" id="rskdoc-rn" placeholder="예: 재난안전과-4521"></div>' +
              '<div class="rskdoc-block"><label class="form-label" for="rskdoc-rd">결재일 <span class="rskdoc-req">*</span></label>' +
                '<input type="date" class="form-input" id="rskdoc-rd" value="' + esc(today) + '"' + range + ' style="max-width:200px;"></div>'
            : (status === '반려'
                ? '<div class="rskdoc-block"><label class="form-label" for="rskdoc-rd">반려일 <span class="rskdoc-req">*</span></label>' +
                    '<input type="date" class="form-input" id="rskdoc-rd" value="' + esc(today) + '"' + range + ' style="max-width:200px;"></div>'
                : '') +
              '<div class="rskdoc-block"><label class="form-label" for="rskdoc-rj">' + status + ' 사유 <span class="rskdoc-req">*</span></label>' +
                '<textarea class="form-textarea" id="rskdoc-rj" rows="3" placeholder="온나라가 보낸 ' + status + ' 사유"></textarea></div>';
        V().openModal(status + ' — 연계 전 수동 기록', body,
            '<button type="button" class="btn btn-secondary" onclick="DYRSKDOC.renderStatus(\'' + esc(sid) + '\')">취소</button>' +
            '<button type="button" class="btn btn-primary" onclick="DYRSKDOC.doReceive(\'' + esc(sid) + '\',\'' + status + '\')">기록</button>');
    }
    function doReceive(sid, status) {
        var v = function (id) { var el = document.getElementById(id); return ((el && el.value) || '').trim(); };
        var sd = D().docs().filter(function (x) { return x.sid === sid; })[0];
        var sentOn = sd ? String(sd.at || '').slice(0, 10) : '';
        var rdv = v('rskdoc-rd');
        if (rdv && ((sentOn && rdv < sentOn) || rdv > D().today())) { toast('날짜는 보낸 날(' + sentOn + ')부터 오늘 사이로 적습니다.'); return; }
        if (status === '결재완료') {
            var rn = v('rskdoc-rn'), rd = v('rskdoc-rd');
            if (!rn || !rd) { toast('생산등록번호와 결재일을 모두 입력하세요.'); return; }
            receive(sid, '결재완료', '문서번호 ' + rn + ' · 결재일 ' + rd, { regNo: rn, approvedAt: rd });
            return;
        }
        var why = v('rskdoc-rj');
        if (status === '반려') {
            var dd = v('rskdoc-rd');
            if (!dd || !why) { toast('반려일과 사유를 모두 입력하세요.'); return; }
            receive(sid, '반려', why + ' (반려일 ' + dd + ')', { rejectedAt: dd });
            return;
        }
        if (!why) { toast('반송 사유를 입력하세요.'); return; }
        receive(sid, '반송', why);
    }
    /* 옛 진입점 — 반려 회신 */
    function receiveReject(sid) { receiveForm(sid, '반려'); }
    function doReject(sid) { doReceive(sid, '반려'); }

    /* ===================== 잠금 =====================
     * 상신된 평가의 확인 결과·증빙은 고칠 수 없다.
     * **모듈 전역 state 를 읽지 않는다** — EDUAPV 는 state.year 가 target 키까지 좌우해
     * 이력 화면에서 과거 문서를 한 번 열면 잠금이 조용히 풀리는 결함이 있다. 인자만 쓴다. */
    function lockOf(aid) {
        if (!aid) return null;
        var doc = D().latestDoc(targetKey(aid));
        if (!doc) return null;
        return (doc.status === '기안함 전송' || doc.status === '결재중' || doc.status === '결재완료') ? doc.status : null;
    }

    /* 화면 자동 갱신 — 소비처가 render 를 등록한다 */
    var REFRESH = [];
    function registerRefresh(fn) { if (typeof fn === 'function' && REFRESH.indexOf(fn) < 0) REFRESH.push(fn); }
    function refresh() { REFRESH.forEach(function (fn) { try { fn(); } catch (e) {} }); }

    global.DYRSKDOC = {
        open: open, preview: preview, back: back, print: print,
        confirmSend: confirmSend, send: send,
        capture: capture, insert: insert, setType: setType, setBasis: setBasis, setAttach: setAttach,
        onPickAttach: onPickAttach, delFile: delFile,
        pickOpen: pickOpen, pickApprover: pickApprover, addStep: addStep, delStep: delStep, resetLine: resetLine,
        openStatus: openStatus, openDocSid: openDocSid, renderStatus: renderStatus,
        receive: receive, receiveForm: receiveForm, doReceive: doReceive, receiveReject: receiveReject, doReject: doReject,
        lockOf: lockOf, registerRefresh: registerRefresh, lineText: lineText
    };
})(window);
