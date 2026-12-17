/* =====================================================================
   edu-sup.js · 관리감독자 정기교육 전용 조각 (EDUSUP)
   ---------------------------------------------------------------------
   정본: docs/planning/기획-관리감독자정기교육-우편교육·이수증·이수현황연계-20261201-v1.md
   목록(EDUR)·상세(EDURD)가 관리감독자 교육일 때 쓴다: 작년 산업재해 줄 · 사람 고르기 · 우편교육 탭 ·
   집합교육 이수증 등록(= 종료 · 정정, 이수증 파일 + 참석자) · 사람별 이수증 등록. 판정·저장은 전부 DYEDU(supStatus 등) 한 곳이다.
   로드: edu-data → edu-filter → edu-form → edu-sup → 화면 모듈
   ===================================================================== */
(function (global) {
    'use strict';
    var V = function () { return global.DYV2; };
    var E = function () { return global.DYEDU; };
    var FORM = function () { return global.EDUFORM; };
    function esc(s) { return V().esc(String(s == null ? '' : s)); }
    function toast(m) { V().toast(m); }
    function chip(label) { return '<span class="chip-status chip-sm ' + V().toneOf(label) + '">' + esc(label) + '</span>'; }
    function actor() { return global.DYROLE && global.DYROLE.actorLabel ? global.DYROLE.actorLabel() : '재난안전과'; }
    function curYear() { return +E().today().slice(0, 4); }
    function yearOf(c) { return +String(c && c.date || E().today()).slice(0, 4); }
    var onSaved = null;
    function refresh() { if (onSaved) onSaved(); }
    function closeFoot(label, fn) {
        return '<button type="button" class="btn btn-secondary" onclick="DYV2.closeModal()">취소</button>' +
            '<button type="button" class="btn btn-primary" onclick="' + fn + '">' + label + '</button>';
    }

    /* ===== 작년 산업재해 — 연도별 있음/없음 하나 ===== */
    /* 조회 계정 안내 — 본인 이수증은 조회 계정(과장·소장·팀장)도 직접 올린다 */
    function roNote() {
        var p = me(); if (!p || E().isOwnerStaff()) return '';
        var self = E().supervisorWorkers().some(function (w) { return E().isSelf(w); });
        /* 누가 하는지는 화면 부제가 말한다 — 올릴 것이 있는 본인에게만 한 줄(2026-12-01 덜어내기) */
        return self ? '<div class="dy-readonly" role="note"><b>내 이수증은 내가 올립니다.</b></div>' : '';
    }
    function yearLine() {
        var y = curYear(), v = E().supYear(y), set = v && typeof v.accident === 'boolean';
        var txt = '<b>' + y + '년</b> · 작년 산업재해 <b>' + (set ? (v.accident ? '있음' : '없음') : '정하지 않음') + '</b> · 필요 <b>' + E().supNeed(y) + '시간</b>' + (E().supNeed(y) === 16 ? '(집합 8 + 우편 8)' : '(집합교육)');
        var owner = E().isOwnerStaff();
        return '<div class="check-notice" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:12px;"><span>' + txt +
            (!set && owner ? ' — 작년 산업재해 여부를 정하세요.' : '') + '</span>' +
            (owner ? '<button type="button" class="btn btn-outline btn-sm" onclick="EDUSUP.openYear()">' + (set ? '변경' : '정하기') + '</button>' : '') + '</div>';
    }
    var Y = null;
    function openYear() {
        if (!E().isOwnerStaff()) { toast('작년 산업재해 여부는 재난안전과 담당자가 정합니다.'); return; }
        var v = E().supYear(curYear());
        Y = { val: v ? v.accident : null }; renderYear();
    }
    function yearPick(b) { Y.val = !!b; renderYear(); }
    function changed(val) {
        /* 바뀌는 사람 — 저장하지 않고 값만 바꿔 세고 되돌린다 */
        var y = curYear(), d = E().load(), all = E().supervisorWorkers(), keep = d.supYears ? d.supYears[y] : undefined;
        var a = all.map(function (w) { return E().supStatus(w, y).state; });
        d.supYears = d.supYears || {}; d.supYears[y] = { accident: val };
        var b = all.map(function (w) { return E().supStatus(w, y).state; });
        if (keep === undefined) delete d.supYears[y]; else d.supYears[y] = keep;
        var m = {}; a.forEach(function (s, i) { if (s !== b[i]) m[s + ' → ' + b[i]] = (m[s + ' → ' + b[i]] || 0) + 1; });
        return Object.keys(m).map(function (k) { return k + ' ' + m[k] + '명'; });
    }
    function renderYear() {
        var y = curYear(), ch = Y.val == null ? [] : changed(Y.val);
        var opt = function (v, t) { return '<label class="rskdoc-ck"><input type="radio" name="es-acc"' + (Y.val === v ? ' checked' : '') + ' onchange="EDUSUP.yearPick(' + (v ? 1 : 0) + ')"><span>' + t + '</span></label>'; };
        V().openModal(y + '년 관리감독자 정기교육 시간',
            '<div class="edu-modal-row"><span class="form-label">' + (y - 1) + '년에 산업재해가 있었나요?</span>' + opt(true, '있음 — 16시간(집합 8 + 우편 8)') + opt(false, '없음 — 8시간(집합 8)') + '</div>' +
            (ch.length ? '<div class="check-notice">바뀌는 사람 — ' + esc(ch.join(' · ')) + '. 교육 기록은 지우지 않습니다.</div>' : ''),
            closeFoot('저장', 'EDUSUP.saveYear()'));
    }
    function saveYear() {
        if (!Y || Y.val == null) { toast('있음·없음을 고르세요.'); return; }
        var y = curYear(), sup = E().supervisorWorkers(), was = sup.map(function (w) { return E().supStatus(w, y).action; });
        if (!E().setSupYear(curYear(), Y.val, actor())) { toast('작년 산업재해 여부는 재난안전과 담당자가 정합니다.'); return; }
        /* 바뀌어서 올릴 이수증이 새로 생긴 사람에게만 알린다 */
        sup.forEach(function (w, i) {
            var a = E().supStatus(w, y).action; if (!a || a === was[i]) return;
            tellPerson(w, y + '년 관리감독자 정기교육이 ' + E().supNeed(y) + '시간으로 바뀌었습니다 · ' + (a === 'MAIL' ? '우편교육' : '집합교육') + ' 이수증 등록', a === 'MAIL' ? mailHref(y) : 'my-work.html');
        });
        V().closeModal(); toast('필요 시간 ' + E().supNeed(curYear()) + '시간으로 저장했습니다.'); refresh();
    }

    /* ===== 사람 고르기 — 집합교육 등록 창 =====
     * 막지 않고 상태만 보인다(날짜 변경 · 나눠 듣기 · 우편 불합격자 재교육을 한 번에 덮는다). */
    var P = null;
    function pickHtml(F) {
        P = F; F.targets = F.targets || {};
        var y = +String(F.sessions[0].date || E().today()).slice(0, 4);
        var other = {};
        E().courses({ kind: 'SUP_REG' }).forEach(function (c) { if (c.id !== F.edit && c.status === 'OPEN') (c.targets || []).forEach(function (id) { other[id] = String(c.date).slice(5); }); });
        var all = E().supervisorWorkers(), leads = all.filter(E().isDeptLead), rest = all.filter(function (w) { return !E().isDeptLead(w); });
        var row = function (w) {
            var st = E().supStatus(w, y);
            return '<label class="edu-tg-member" data-sup-q="' + esc(w.name + ' ' + w.role + ' ' + E().deptName(w.deptId)) + '"><input type="checkbox" data-sup-id="' + esc(w.id) + '"' + (F.targets[w.id] ? ' checked' : '') +
                ' onchange="EDUSUP.pick(\'' + esc(w.id) + '\',this.checked)"><span>' + esc(w.name) + ' <span class="file-hint">' + esc(w.role) + '</span></span>' +
                '<span class="file-hint">' + (other[w.id] ? esc(other[w.id]) + ' 교육에 선택됨' : st.group ? (st.credit >= st.need ? '올해 이수' : st.group >= 8 ? '집합교육 들음' : '집합교육 ' + st.group + 'h') : '') + '</span></label>';
        };
        return '<div class="edu-modal-row" id="es-pick"><span class="form-label">교육받을 관리감독자 <span style="color:var(--status-danger-fg)">*</span> <span class="file-hint" id="es-pick-n">' + pickCount(all.length) + '</span></span>' +
            '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:6px;"><input type="search" class="form-input" style="flex:1 1 180px;" placeholder="부서·이름 검색" aria-label="부서·이름 검색" oninput="EDUSUP.pickFilter(this.value)">' +
            '<button type="button" class="btn btn-outline btn-sm" style="white-space:nowrap;" onclick="EDUSUP.pickLeads()">부서장 전체 선택</button><button type="button" class="btn btn-outline btn-sm" style="white-space:nowrap;" onclick="EDUSUP.pickTodo()">아직 안 들은 사람 선택</button></div>' +
            '<div class="edu-tg-body" style="grid-template-columns:repeat(auto-fill,minmax(220px,1fr));">' + leads.map(row).join('') + '</div>' +
            (rest.length ? '<details style="margin-top:6px;"' + (rest.some(function (w) { return F.targets[w.id]; }) ? ' open' : '') + '><summary style="cursor:pointer;font-size:var(--fs-13);">다른 관리감독자 보기 (' + rest.length + '명)</summary>' +
                '<div class="edu-tg-body" style="grid-template-columns:repeat(auto-fill,minmax(220px,1fr));">' + rest.map(row).join('') + '</div></details>' : '') + '</div>';
    }
    function pickCount(n) { return '(' + pickIds().length + ' / ' + (n || E().supervisorWorkers().length) + '명 선택)'; }
    function pickIds() { return P ? Object.keys(P.targets || {}).filter(function (k) { return P.targets[k]; }) : []; }
    function syncCount() { var el = document.getElementById('es-pick-n'); if (el) el.textContent = pickCount(); }
    function pick(id, on) { if (!P) return; if (on) P.targets[id] = true; else delete P.targets[id]; syncCount(); }
    function pickLeads() {
        E().supervisorWorkers().filter(E().isDeptLead).forEach(function (w) { P.targets[w.id] = true; });
        Array.prototype.forEach.call(document.querySelectorAll('#es-pick [data-sup-id]'), function (x) { x.checked = !!P.targets[x.getAttribute('data-sup-id')]; });
        syncCount();
    }
    /* 올해 대상인데 집합 시간이 모자라고, 다른 예정 교육에도 고르지 않은 사람 — 안 온 사람도 여기 다시 나온다 */
    function pickTodo() {
        if (!P) return;
        var y = +String(P.sessions[0].date || E().today()).slice(0, 4), other = {};
        E().courses({ kind: 'SUP_REG' }).forEach(function (c) { if (c.id !== P.edit && c.status === 'OPEN' && yearOf(c) === y) (c.targets || []).forEach(function (id) { other[id] = 1; }); });
        var l = E().supervisorWorkers().filter(function (w) { return E().supTarget(w, y) && E().supStatus(w, y).group < 8 && !other[w.id]; });
        if (!l.length) { toast('집합교육을 들어야 하는 사람이 모두 다른 예정 교육에 선택됐거나 이미 들었습니다.'); return; }
        P.targets = {}; l.forEach(function (w) { P.targets[w.id] = true; });
        Array.prototype.forEach.call(document.querySelectorAll('#es-pick [data-sup-id]'), function (x) { x.checked = !!P.targets[x.getAttribute('data-sup-id')]; });
        var d = document.querySelector('#es-pick details'); if (d && l.some(function (w) { return !E().isDeptLead(w); })) d.open = true;
        syncCount(); toast(y + '년에 아직 안 들은 ' + l.length + '명을 골랐습니다.');
    }
    function pickFilter(v) {
        v = String(v || '').trim();
        Array.prototype.forEach.call(document.querySelectorAll('#es-pick [data-sup-q]'), function (x) { x.style.display = !v || x.getAttribute('data-sup-q').indexOf(v) !== -1 ? '' : 'none'; });
        var d = document.querySelector('#es-pick details'); if (d && v) d.open = true;
    }

    /* ===== 이수증 — 줄의 버튼과 파일 ===== */
    function certCell(w, courseId, kind, viewOnly) {
        var x = E().certOf(courseId, w.id, kind);
        if (x) {
            var see = E().canSeeCert(w);
            return (see ? FORM().fileLink({ name: x.file, fid: x.fid }) : '<span class="file-hint">등록됨</span>') + (x.proxy ? ' <span class="file-hint">재난안전과 대신 등록</span>' : '') +
                (!viewOnly && E().canActCert(x) ? ' <button type="button" class="edu-cancel-link" onclick="EDUSUP.openReplace(\'' + x.id + '\')">다시 올리기</button> <button type="button" class="edu-cancel-link" onclick="EDUSUP.confirmCancel(\'' + x.id + '\')">등록 취소</button>' : '');
        }
        return '';
    }
    function me() { return global.DYROLE && global.DYROLE.current ? global.DYROLE.current() : null; }
    /* 내가 올릴 우편교육 이수증 — 본인 것 · 부서 담당자는 자기 부서 · 재난안전과 담당자는 전체(탭의 수와 처음 연도가 이것을 본다) */
    function pendingYears() {
        var y = curYear(), out = [];
        E().supervisorWorkers().filter(E().canCert).forEach(function (w) { [y, y - 1].forEach(function (v) { if (E().supStatus(w, v).action === 'MAIL') out.push(v); }); });
        return out;
    }
    function mailPending() { return pendingYears().length; }
    /* 올해 것이 없고 작년 것만 남았으면 작년을 연다 */
    function mailYear() { var l = pendingYears(); return l.length && l.indexOf(curYear()) === -1 ? l[0] : curYear(); }
    /* 버튼 이름은 어느 이수증인지 말한다 — 집합교육 이수증은 집합교육에서, 우편교육 이수증은 우편교육 탭에서만 올린다 */
    function certName(st) { return (st.action === 'MAIL' ? '우편교육' : '집합교육') + ' 이수증 등록'; }
    /* 집합교육 안의 우편교육 안내 — 조회 범위 안에서 이 교육에 딸린 우편교육 */
    function mailLine(c) {
        if (c.status !== 'DONE') return '';
        var y = yearOf(c), n = 0, d = 0;
        E().supRoster(c).forEach(function (id) {
            var w = E().workerOf(id); if (!w || !E().canSeePerson(w.deptId)) return;
            var x = E().certOf(c.id, id, 'MAIL'), st = E().supStatus(w, y);
            if (x) { n++; d++; } else if (st.action === 'MAIL' && st.parentId === c.id) n++;
        });
        return n ? '<span>우편교육 대상 <b>' + n + '명</b> · 이수증 <b>' + d + '/' + n + '</b> <a class="edu-cancel-link" href="' + mailHref(y, c.id) + '">우편교육 보기</a></span>' : '';
    }
    function certBtn(w, y, st, cls) {
        /* 본인 · 부서 담당자는 주 버튼 · 재난안전과가 대신 올리는 줄은 보조 버튼 */
        return st.action && E().canCert(w)
            ? '<button type="button" class="btn ' + (cls || (!E().certProxy(w) ? 'btn-primary' : 'btn-outline')) + ' btn-sm" onclick="EDUSUP.openCert(\'' + esc(w.id) + '\',' + y + ')" aria-label="' + esc(w.name) + ' ' + certName(st) + '">' + certName(st) + '</button>' : '';
    }
    var C = null;
    function openCert(id, y) {
        var w = E().workerOf(id); y = +y || curYear();
        if (!w) return;
        if (!E().canCert(w)) { toast(E().CERT_DENY); return; }
        var st = E().supStatus(w, y);
        if (!st.action) { toast(st.complete ? w.name + ' — 이미 완료했습니다.' : '집합교육 8시간을 마친 뒤 이수증을 등록합니다.'); return; }
        C = { workerId: id, year: y, kind: st.action, file: '', fid: '', size: null, doneAt: '', why: '' }; renderCert();
    }
    function openReplace(id) {
        var x = E().certById(id); if (!x) return;
        if (!E().canActCert(x)) { toast(E().CERT_DENY); return; }
        C = { replace: id, workerId: x.workerId, year: x.year, kind: x.kind, file: '', fid: '', size: null, why: '' }; renderCert();
    }
    function certCap() { var el = document.getElementById('es-doneat'); if (el && C) C.doneAt = el.value; }
    function renderCert() {
        var w = E().workerOf(C.workerId), st = E().supStatus(w, C.year);
        var pc = E().courseOf(C.replace ? E().certById(C.replace).courseId : st.parentId);
        var late = !C.replace && curYear() > C.year;
        V().openModal((C.replace ? '이수증 다시 올리기' : (C.kind === 'MAIL' ? '우편교육' : '집합교육') + ' 이수증 등록') + ' · ' + esc(w.name),
            '<p style="font-size:var(--fs-13);margin:0 0 8px;"><b>' + esc(pc ? pc.desc : '') + '</b><br>' + esc(E().deptName(w.deptId)) + ' ' + esc(w.role) + ' ' + esc(w.name) +
                (C.replace ? '' : C.kind === 'MAIL' ? ' · 등록하면 우편교육 <b>8시간</b>이 인정됩니다' : ' · 집합교육 ' + st.group + '시간') + '</p>' +
            (!E().certProxy(w) ? '' : '<p class="file-hint">부서 대신 등록합니다. 본인과 부서 담당자에게 알림이 갑니다.</p>') +
            '<div class="edu-modal-row"><span class="form-label">이수증 <span style="color:var(--status-danger-fg)">*</span> <span class="file-hint">교육기관이 준 이수증(교육 실시확인서)</span></span>' +
                (C.file ? FORM().fileLink({ name: C.file, fid: C.fid }) + ' <button type="button" class="btn btn-sm btn-outline" onclick="EDUSUP.certClear()" aria-label="파일 지우기">×</button>'
                    : FORM().oneFile(V().uploadDrop('<b>이수증을 끌어다 놓거나 눌러서 선택</b>', null, { hint: true, pick: 'EDUSUP.certPick' }))) + '</div>' +
            (late ? '<div class="edu-modal-row"><label class="form-label" for="es-doneat">교육을 마친 날 <span style="color:var(--status-danger-fg)">*</span></label><input type="date" class="form-input" id="es-doneat" min="' + esc(st.parentDate) + '" max="' + C.year + '-12-31" value="' + esc(C.doneAt || '') + '">' +
                '<p class="file-hint">' + C.year + '년에 마친 교육만 ' + C.year + '년 시간으로 인정됩니다.</p></div>' : '') +
            (C.why ? '<div class="check-notice" role="alert">' + esc(C.why) + '</div>' : ''),
            closeFoot('등록', 'EDUSUP.saveCert()'));
    }
    function certPick(items) { certCap(); var k = items && items[0] ? FORM().keep(items[0]) : null; if (k && C) { C.file = k.name; C.fid = k.fid; C.size = k.size; C.why = ''; } renderCert(); }
    function certClear() { certCap(); C.file = ''; C.fid = ''; renderCert(); }
    function saveCert() {
        certCap(); if (!C) return;
        if (!C.file) { C.why = '이수증 파일을 올려 주세요.'; renderCert(); return; }
        if (C.replace) {
            if (!E().replaceCert(C.replace, { file: C.file, fid: C.fid, size: C.size, by: actor() })) { toast('이수증을 바꾸지 못했습니다.'); return; }
            tellPerson(E().workerOf(C.workerId), who(E().workerOf(C.workerId)) + ' 이수증 파일을 바꿨습니다', mailHref(C.year));
            V().closeModal(); toast('이수증을 바꿨습니다.'); refresh(); return;
        }
        var o = { workerId: C.workerId, year: C.year, kind: C.kind, file: C.file, fid: C.fid, size: C.size, doneAt: C.doneAt, by: actor() };
        var why = E().certIssue(o);
        if (why) { C.why = why; renderCert(); return; }
        if (!E().addCert(o)) { toast('이수증을 저장하지 못했습니다.'); return; }
        var w = E().workerOf(C.workerId), st = E().supStatus(w, C.year); C = null;
        tellPerson(w, who(w) + ' 이수증을 등록했습니다', mailHref(st.year));
        V().closeModal(); toast(w.name + ' — 이수증을 등록했습니다 · ' + st.credit + '/' + st.need + '시간 ' + st.state); refresh();
    }
    function confirmCancel(id) {
        var x = E().certById(id); if (!x) return;
        if (!E().canActCert(x)) { toast(E().CERT_DENY); return; }
        V().openModal('이수증 등록 취소', '<p style="font-size:var(--fs-13);"><b>' + esc(E().workerOf(x.workerId).name) + '</b> · ' + esc(x.file) + '</p><div class="check-notice">' +
            (x.kind === 'MAIL' ? '우편교육 <b>8시간</b>이 빠집니다. 집합교육 시간은 그대로입니다.' : '이수증만 지웁니다. 집합교육 시간은 그대로입니다.') + '</div>',
            '<button type="button" class="btn btn-secondary" onclick="DYV2.closeModal()">닫기</button><button type="button" class="btn btn-primary" onclick="EDUSUP.doCancel(\'' + id + '\')">등록 취소</button>');
    }
    function doCancel(id) {
        var x = E().certById(id), r = E().cancelCert(id, actor()); V().closeModal();
        if (r && x) tellPerson(E().workerOf(x.workerId), who(E().workerOf(x.workerId)) + ' 이수증 등록을 취소했습니다 · 다시 올려 주세요', mailHref(x.year));
        toast(r ? '이수증 등록을 취소했습니다' + (r.hours ? ' · 우편교육 ' + r.hours + '시간 제외' : '') : '취소할 수 없습니다.'); refresh();
    }

    /* ===== 우편교육 탭 — 등록이 없다. 집합을 마친 사람이 저절로 나온다 ===== */
    var M = { year: 0, dept: '', q: '', st: '' };
    function setM(k, v) { M[k] = k === 'year' ? (+v || curYear()) : v; global.EDUFILTER.rerender(refresh); }
    function resetM() { M.year = curYear(); M.course = ''; M.dept = ''; M.q = ''; M.st = ''; refresh(); }
    function mailRows(y) {
        return E().supervisorWorkers().filter(function (w) { return E().canSeePerson(w.deptId); }).map(function (w) {
            var x = E().supCerts({ workerId: w.id, kind: 'MAIL' }).filter(function (z) { return z.year === y; })[0] || null;
            return { w: w, st: E().supStatus(w, y), cert: x };
        }).filter(function (r) { return r.cert || r.st.action === 'MAIL'; });
    }
    function mailTab() {
        M.year = M.year || mailYear();
        var y = M.year, all = mailRows(y), depts = {};
        all.forEach(function (r) { depts[r.w.deptId] = E().deptName(r.w.deptId); });
        var list = all.filter(function (r) {
            if (M.course && (r.cert ? r.cert.courseId : r.st.parentId) !== M.course) return false;
            if (M.dept && r.w.deptId !== M.dept) return false;
            if (M.st && (r.cert ? 'done' : 'todo') !== M.st) return false;
            return global.EDUFILTER.match(M.q, [r.w.name, r.w.role, E().deptName(r.w.deptId)]);
        });
        var mine = me() ? me().deptId : '';
        var rank = function (r) { return E().isSelf(r.w) ? 0 : r.w.deptId === mine ? 1 : 2; };
        list = [0, 1, 2].reduce(function (a, k) { return a.concat(list.filter(function (r) { return rank(r) === k; })); }, []);
        var years = [curYear(), curYear() - 1];
        var fields = [{ type: 'search', id: 'esm-q', value: M.q, placeholder: '부서·이름 검색', on: "EDUSUP.setM('q', this.value)" },
            { type: 'select', id: 'esm-st', value: M.st, label: '이수증', options: [['', '이수증 전체'], ['todo', '등록 전'], ['done', '등록함']], on: "EDUSUP.setM('st', this.value)" },
            { type: 'select', id: 'esm-y', value: y === curYear() ? '' : String(y), label: '연도', options: years.map(function (v, i) { return [i ? String(v) : '', v + '년']; }), on: "EDUSUP.setM('year', this.value)" }];
        if (Object.keys(depts).length > 1) fields.push({ type: 'select', id: 'esm-d', value: M.dept, label: '부서', options: [['', '부서 전체']].concat(Object.keys(depts).map(function (d) { return [d, depts[d]]; })), on: "EDUSUP.setM('dept', this.value)" });
        var bar = global.EDUFILTER.bar(fields, { count: list.length, unit: '명', reset: 'EDUSUP.resetM()' });
        var note = E().supNeed(y) === 8 ? '<p class="file-hint" style="margin:0 0 10px;">' + y + '년은 8시간이라 우편교육이 없습니다.</p>'
            : '<p class="file-hint" style="margin:0 0 10px;">집합교육 8시간을 마친 사람이 나옵니다.' + (E().isOwnerStaff() ? ' 이수증은 재난안전과가 대신 올릴 수 있습니다.' : '') + '</p>';
        var by = {};
        list.forEach(function (r) { var k = r.cert ? r.cert.courseId : r.st.parentId; (by[k] = by[k] || []).push(r); });
        var html = Object.keys(by).map(function (k) {
            var c = E().courseOf(k);
            return '<div class="edu-card"><div class="edu-card-title">' + esc(c ? c.desc : '집합교육') + ' <span class="file-hint">집합 ' + esc(c ? c.date : '') + '</span></div><div class="edu-scroll"><table class="table-figma table-compact table-nowrap"><thead><tr>' +
                '<th>이름</th><th>부서</th><th>이수증</th><th>상태</th><th></th></tr></thead><tbody>' +
                by[k].map(function (r) {
                    return '<tr' + (r.st.complete ? '' : ' class="row-short"') + '><td class="edu-name">' + esc(r.w.name) + ' <span class="file-hint">' + esc(r.w.role) + '</span></td><td>' + esc(E().deptName(r.w.deptId)) + '</td>' +
                        '<td>' + (r.cert ? certCell(r.w, r.cert.courseId, 'MAIL') : '-') + '</td><td>' + chip(r.st.state) + '</td><td class="col-action">' + (certBtn(r.w, y, r.st) || (r.st.action ? '<span class="file-hint">' + '부서에서 등록' + '</span>' : '')) + '</td></tr>';
                }).join('') + '</tbody></table></div></div>';
        }).join('');
        /* 등록 현황 · 미등록자 독촉 — 이수현황과 같은 독촉 창을 쓴다. 독촉은 올해 것만(독촉 기록이 올해 주기를 본다) */
        var dn = list.filter(function (r) { return r.cert; }).length, rem = remindable(list);
        var sum = list.length ? '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 10px;"><span>이수증 등록 <b>' + dn + ' / ' + list.length + '명</b></span>' +
            (rem.length ? '<button type="button" class="btn btn-outline btn-sm" onclick="EDUSUP.remindMail()">미등록자 독촉 (' + rem.length + '명)</button>' : '') + '</div>' : '';
        var only = M.course && E().courseOf(M.course) ? '<p style="margin:0 0 10px;">' + esc(E().courseOf(M.course).desc) + ' 대상만 봅니다 <button type="button" class="edu-cancel-link" onclick="EDUSUP.clearCourse()">전체 보기</button></p>' : '';
        M.last = list;
        return bar + note + only + sum + (html || '<div class="edu-card"><div class="v2-empty">' + (all.length ? '조건에 맞는 사람이 없습니다.' : '우편교육 대상이 없습니다.') + '</div></div>');
    }

    function remindable(list) {
        return global.EDUS && M.year === curYear() ? list.filter(function (r) { return r.st.action === 'MAIL' && global.EDUS.canRemindWorker(r.w); }) : [];
    }
    function remindMail() {
        var l = remindable(M.last || []);
        if (!l.length) { toast('독촉할 사람이 없습니다.'); return; }
        global.EDUS.remindFor(l.map(function (r) { return r.w.id; }), refresh);
    }
    function clearCourse() { M.course = ''; refresh(); }
    function mailHref(y, courseId) { return 'edu-sup.html?tab=mail&year=' + y + (courseId ? '&course=' + encodeURIComponent(courseId) : ''); }

    /* ===== 집합교육 이수증 등록 — 종료 · 정정 ===== */
    var A = null;
    function openAttend(cid) {
        var c = E().courseOf(cid), why = c ? E().supAttendIssue(c, []) : '교육을 찾을 수 없습니다.';
        /* 빈 목록으로 묻는 것은 사람·때 판정만 — 이수증 검사는 저장할 때 본다 */
        if (why && !/이수증이 있습니다/.test(why)) { toast(why); return; }
        var legacy = {}; E().enrolls(cid).forEach(function (e) { e.workerIds.forEach(function (w) { legacy[w] = 1; }); });
        var gc = c.groupCert && c.groupCert.file ? { file: c.groupCert.file, fid: c.groupCert.fid || '', size: c.groupCert.size || null, saved: true } : null;
        A = { cid: cid, done: c.status === 'DONE', reason: '', why: '', cert: gc, rows: E().supRoster(c).map(function (id) {
            var w = E().workerOf(id), gone = !w || !w.active;
            return { id: id, name: w ? w.name : id, dept: w ? E().deptName(w.deptId) : '', gone: gone,
                     on: !gone && (c.status === 'DONE' ? !!legacy[id] : true), h: legacy[id] ? E().supAttendHours(c, id) : c.hours };
        }) };
        renderAttend();
    }
    function attCap() {
        if (!A) return;
        A.rows.forEach(function (r, i) { var k = document.getElementById('esa-k' + i), h = document.getElementById('esa-h' + i); if (k) r.on = k.checked; if (h) r.h = h.value; });
        var t = document.getElementById('esa-reason'); if (t) A.reason = t.value.trim();
    }
    function attSync() { attCap(); var n = A.rows.filter(function (r) { return r.on; }).length, el = document.getElementById('esa-n'); if (el) el.innerHTML = attText(n); }
    function attText(n) { return '참석 <b>' + n + '명</b>에게 집합교육 시간을 인정합니다' + (A.rows.length - n ? ' · 불참 <b>' + (A.rows.length - n) + '명</b>은 다음 집합교육에서 다시 고릅니다.' : '.'); }
    /* 집합교육 이수증 등록 = 종료(2026-12-15 2차 통화 — «참석 확인 버튼을 이름을 집합교육 이수증 등록으로 … 첨부 파일 첨부해놓고 … 참석자 등록까지»).
       이수증 파일 하나 + 참석자 표를 한 창에서 받는다. 참석자 표를 지우지 않는 이유 — 참석한 사람이 정해져야 우편교육 대상이 나온다 */
    function attPick(items) { attCap(); var k = items && items[0] ? FORM().keep(items[0]) : null; if (k && A) { A.cert = { file: k.name, fid: k.fid, size: k.size }; A.why = ''; } renderAttend(); }
    function attClear() { attCap(); if (A) A.cert = null; renderAttend(); }
    function renderAttend() {
        var c = E().courseOf(A.cid), n = A.rows.filter(function (r) { return r.on; }).length;
        /* 파일이 없다는 안내는 파일 칸 바로 밑에 — 맨 아래 안내 상자와 같은 모양이면 눈에 띄지 않는다(2026-12-15 사용성 점검) */
        var fileWhy = A.why && /이수증 파일/.test(A.why) ? A.why : '';
        var certRow = '<div class="edu-modal-row" id="esa-cert"><span class="form-label">집합교육 이수증 ' + (A.done ? '<span class="file-hint">(바꿀 때만)</span>' : '<span style="color:var(--status-danger-fg)">*</span>') + '</span>' +
            (A.cert ? '<div style="font-size:var(--fs-12);margin-bottom:6px;">' + FORM().fileLink({ name: A.cert.file, fid: A.cert.fid, size: A.cert.size }) +
                (A.cert.saved ? ' <span class="file-hint">등록된 파일</span>' : '') +
                ' <button type="button" class="btn btn-sm btn-outline" onclick="EDUSUP.attClear()" aria-label="이수증 파일 빼기">×</button></div>'
                : V().uploadDrop('<b>집합교육 이수증을 끌어다 놓거나 눌러서 선택</b>', null, { hint: true, pick: 'EDUSUP.attPick' })) +
            (fileWhy ? '<p class="edu-sess-warn" role="alert" style="margin:4px 0 0;">' + esc(fileWhy) + '</p>' : '') +
            '<p class="file-hint">교육기관이 준 집합교육 이수증 파일 하나를 올립니다. 우편교육 이수증은 우편교육 탭에서 따로 올립니다.</p></div>';
        V().openModal(A.done ? '집합교육 이수증 · 참석 정정' : '집합교육 이수증 등록',
            '<p style="font-size:var(--fs-13);margin:0 0 8px;"><b>' + esc(c.desc) + '</b> · ' + esc(E().courseDateTime(c)) + ' · ' + c.hours + 'h</p>' +
            certRow +
            '<div class="edu-modal-row"><span class="form-label">참석자 <span style="color:var(--status-danger-fg)">*</span></span>' +
            '<p class="file-hint" style="margin:0 0 8px;">안 온 사람은 체크를 풀고, 일찍 나간 사람만 시간을 고칩니다.</p>' +
            '<div class="edu-scroll" style="max-height:320px;overflow-y:auto;"><table class="table-figma table-compact table-nowrap"><thead><tr><th>참석</th><th>이름</th><th>부서</th><th>참석시간</th></tr></thead><tbody>' +
            A.rows.map(function (r, i) {
                return '<tr><td><input type="checkbox" id="esa-k' + i + '"' + (r.on ? ' checked' : '') + (r.gone ? ' disabled' : '') + ' onchange="EDUSUP.attSync()" aria-label="' + esc(r.name) + ' 참석"></td><td class="edu-name">' + esc(r.name) + (r.gone ? ' <span class="file-hint">퇴직·제외</span>' : '') + '</td><td>' + esc(r.dept) + '</td>' +
                    '<td><input type="number" class="form-input" id="esa-h' + i + '" min="0.1" step="0.1" max="' + c.hours + '" value="' + esc(r.h) + '" style="width:90px;" aria-label="' + esc(r.name) + ' 참석시간"></td></tr>';
            }).join('') + '</tbody></table></div>' +
            '<div class="check-notice" id="esa-n" style="margin-top:8px;">' + attText(n) + '</div></div>' +
            (c.signSheet && c.signSheet.file ? '' : '<p class="file-hint">서명부를 아직 올리지 않았습니다 — 종료한 뒤에도 할 일로 남습니다.</p>') +
            (A.done ? '<div class="edu-modal-row"><label class="form-label" for="esa-reason">정정 사유 <span style="color:var(--status-danger-fg)">*</span></label><textarea class="form-textarea" id="esa-reason" rows="2">' + esc(A.reason) + '</textarea></div>' : '') +
            (A.why && !fileWhy ? '<div class="check-notice" role="alert">' + esc(A.why) + '</div>' : ''),
            closeFoot(A.done ? '정정' : '등록', 'EDUSUP.saveAttend()'));
        if (fileWhy) { var dz = document.querySelector('#esa-cert .upload-drop'); if (dz) dz.focus(); }
    }
    function saveAttend() {
        attCap(); if (!A) return;
        var c = E().courseOf(A.cid), list = A.rows.filter(function (r) { return r.on; }).map(function (r) { return { id: r.id, hours: +r.h }; });
        var cert = A.cert && !A.cert.saved ? A.cert : null;
        A.why = E().supAttendIssue(c, list, A.done ? cert : (A.cert || null)) || (A.done && !A.reason ? '정정 사유를 입력하세요.' : '');
        if (A.why) { renderAttend(); return; }
        var done = A.done, r = E().supAttend(A.cid, list, actor(), A.reason, cert);
        if (!r) { A.why = '저장하지 못했습니다.'; renderAttend(); return; }
        E().pushCourseHistory(A.cid, { type: 'STATUS', by: actor(), memo: (done ? '집합교육 이수증 · 참석 정정 · 사유 ' + A.reason : '집합교육 이수증 등록(교육 종료)') +
            (cert ? ' · 이수증 ' + cert.file : '') + ' · 참석 ' + r.present + '명 · 불참 ' + r.absent + '명' });
        if (!done) notifyCert(c, list);
        A = null; V().closeModal();
        toast(done ? '집합교육 이수증 · 참석을 정정했습니다.' : '집합교육 이수증을 등록했습니다 · 참석 ' + r.present + '명 · 불참 ' + r.absent + '명'); refresh();
        if (!done && global.EDUTOUR) global.EDUTOUR.onEvent('closed');
    }
    /* 이수증을 올릴 사람에게 — 할 일이 생긴 사람에게만 */
    function notifyCert(c, list) {
        var y = yearOf(c), mail = E().supNeed(y) === 16;
        list.forEach(function (x) {
            var w = E().workerOf(x.id); if (!E().supStatus(w, y).action) return;
            tellPerson(w, mail ? '우편교육을 마치면 이수증을 올려 주세요' : '집합교육 이수증을 올려 주세요', mail ? mailHref(y) : 'edu-reg-detail.html?id=' + encodeURIComponent(c.id));
        });
    }
    function who(w) { return E().isSelf(w) ? '본인이' : E().certProxy(w) ? '재난안전과가' : '부서 담당자가'; }
    /* 알림은 올릴 수 있는 사람에게 — 본인과 그 부서 담당자. 자기가 한 일은 자기에게 알리지 않는다 */
    function tellPerson(w, title, href) {
        if (!w) return;
        var p = me(), D = global.DYADM, to = [w.id.replace(/^w_/, '')].concat(D && D.deptContacts ? D.deptContacts(w.deptId).people.map(function (x) { return x.uid; }) : [])
            .filter(function (u, i, a) { return u && a.indexOf(u) === i && !(p && u === p.uid); });
        if (!to.length) return;
        try { global.DYLayout.ntfPush({ cat: 'edu', catLabel: '교육', toUids: to, title: title + ' — ' + w.name, href: href, work: 'my-work.html', basis: 'osh-29' }); } catch (e) {}
    }

    /* ===== 상세 — 사람 표 · 버튼 ===== */
    function detailActions(c, open) {
        if (!E().isOwnerStaff() || !E().isGroupCourse(c)) return '';
        if (c.status === 'OPEN' && open) return ' <button type="button" class="btn btn-primary" onclick="EDUSUP.openAttend(\'' + c.id + '\')">집합교육 이수증 등록</button>';
        if (c.status === 'DONE') return ' <button type="button" class="btn btn-outline" onclick="EDUSUP.openAttend(\'' + c.id + '\')">이수증 · 참석 정정</button>';
        return '';
    }
    function detailTable(c) {
        var y = yearOf(c), need16 = E().supNeed(y) === 16;
        var ids = E().supRoster(c).filter(function (id) { var w = E().workerOf(id); return w && E().canSeePerson(w.deptId); });
        /* 사람별 집합 이수증 열 — 재난안전과가 교육에 집합교육 이수증을 올렸으면(2026-12-15) 사람별로 받지 않는다. 남아 있는 것이 있을 때만 열을 둔다 */
        var gcert = c.groupCert && c.groupCert.file;
        var showG = (!need16 && !gcert) || ids.some(function (id) { return E().certOf(c.id, id, 'GROUP'); });
        var rows = ids.map(function (id) {
            var w = E().workerOf(id), st = E().supStatus(w, y), h = E().supAttendHours(c, id);
            var here = st.parentId === c.id;
            var gc = certCell(w, c.id, 'GROUP'), mc = certCell(w, c.id, 'MAIL', true);
            return '<tr><td>' + esc(E().deptName(w.deptId)) + '</td><td class="edu-name">' + esc(w.name) + ' <span class="file-hint">' + esc(w.role) + '</span></td>' +
                '<td>' + (c.status === 'DONE' ? (h ? h + 'h' : '<span class="chip-status chip-sm neutral">불참</span>') : '-') + '</td>' +
                (showG ? '<td>' + (gc || '-') + '</td>' : '') + (need16 ? '<td>' + (mc || '-') + '</td>' : '') +
                '<td>' + chip(st.state) + '</td><td class="col-action">' + (here && st.action === 'GROUP' ? certBtn(w, y, st) : '') + '</td></tr>';
        }).join('');
        /* 교육에 올린 집합교육 이수증 — 사람별 이수증과 같은 열람 규칙(canSeeCert): 보이는 참석자의 이수증을 열 수 있으면 연다.
           부서에도 열지 막을지는 개발 확인 질문으로 남겼다(2026-12-16 — 통화 근거 없이 막아 두었던 것을 되돌림) */
        var seeAll = ids.some(function (id) { var w = E().workerOf(id); return w && E().canSeeCert(w); }) || (global.DYROLE && global.DYROLE.scope && global.DYROLE.scope() === 'all');
        var gline = gcert ? '<p style="font-size:var(--fs-13);margin:0 0 10px;">집합교육 이수증 ' + (seeAll ? FORM().fileLink({ name: c.groupCert.file, fid: c.groupCert.fid, size: c.groupCert.size }) : '<b>등록됨</b>') +
            ' <span class="file-hint">' + esc(c.groupCert.by || '') + ' · ' + esc(String(c.groupCert.at || '').slice(0, 10)) + '</span></p>' : '';
        return '<div class="edu-card"><div class="edu-card-title">참석자 (' + ids.length + '명)</div>' + gline + (mailLine(c) ? '<p class="file-hint" style="margin:0 0 10px;">' + mailLine(c) + '</p>' : '') + '<div class="edu-scroll"><table class="table-figma table-compact table-nowrap"><thead><tr><th>부서</th><th>이름</th><th>집합교육</th>' + (showG ? '<th>집합 이수증</th>' : '') +
            (need16 ? '<th>우편 이수증</th>' : '') + '<th>' + y + '년 상태</th><th></th></tr></thead><tbody>' +
            (rows || '<tr><td colspan="' + (5 + (showG ? 1 : 0) + (need16 ? 1 : 0)) + '"><div class="v2-empty">우리 부서 참석자가 없습니다.</div></td></tr>') + '</tbody></table></div></div>';
    }
    /* 목록 카드 — 본인 · 부서 담당자는 자기 부서(재난안전과는 전원): 올릴 집합교육 이수증이 있는 사람(8시간인 해) */
    function cardCertBtn(c) {
        var p = global.DYROLE && global.DYROLE.current ? global.DYROLE.current() : null;
        if (!p) return '';
        var y = yearOf(c), l = E().supRoster(c).map(E().workerOf).filter(function (w) { if (!w || !E().canCert(w)) return false; var s = E().supStatus(w, y); return s.action === 'GROUP' && s.parentId === c.id; });
        if (!l.length) return '';
        return l.length === 1 ? certBtn(l[0], y, E().supStatus(l[0], y), 'btn-outline') + ' '
            : '<a class="btn btn-outline btn-sm" href="edu-reg-detail.html?id=' + encodeURIComponent(c.id) + '">집합교육 이수증 등록 (' + l.length + '명)</a> ';
    }
    /* 목록 카드 — 재난안전과: 교육이 끝났으면 [집합교육 이수증 등록](종료 · 2026-12-15 2차 통화) */
    function cardOwnerBtns(c) {
        return (c.status === 'OPEN' && E().isOwnerStaff() && E().enrollOpen(c) ? '<button type="button" class="btn btn-primary btn-sm" onclick="EDUSUP.openAttend(\'' + c.id + '\')">집합교육 이수증 등록</button> ' : '') + cardCertBtn(c);
    }
    function init(fn) {
        onSaved = fn; M.year = M.year || mailYear();
        var qs = new URLSearchParams(location.search), id = qs.get('cert');
        if (qs.get('tab') === 'mail' && +qs.get('year') >= curYear() - 1 && +qs.get('year') <= curYear()) M.year = +qs.get('year');
        if (qs.get('course')) M.course = qs.get('course');
        if (qs.get('set') === 'year' && E().isOwnerStaff()) setTimeout(openYear, 0);
        var cw = id && E().workerOf(id);
        /* 조회만 하는 계정에는 등록 창을 열지 않는다 — 목록만 보인다 */
        if (cw && E().canCert(cw)) setTimeout(function () { openCert(id, qs.get('year')); }, 0);
    }
    global.EDUSUP = {
        init: init, yearLine: yearLine, openYear: openYear, yearPick: yearPick, saveYear: saveYear,
        pickHtml: pickHtml, pick: pick, pickLeads: pickLeads, pickTodo: pickTodo, remindMail: remindMail, clearCourse: clearCourse, pickFilter: pickFilter, pickIds: pickIds,
        mailPending: mailPending, roNote: roNote, mailTab: mailTab, setM: setM, resetM: resetM,
        openCert: openCert, openReplace: openReplace, certPick: certPick, certClear: certClear, saveCert: saveCert, confirmCancel: confirmCancel, doCancel: doCancel,
        openAttend: openAttend, attSync: attSync, saveAttend: saveAttend, attPick: attPick, attClear: attClear,
        detailActions: detailActions, detailTable: detailTable, cardCertBtn: cardCertBtn, cardOwnerBtns: cardOwnerBtns, mailLine: mailLine
    };
})(window);
