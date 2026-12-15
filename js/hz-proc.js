/* =====================================================================
   hz-proc.js · 작업공정별 유해인자 (HZP) — 2026-12-15 임영준 주무관 2차 통화
   ---------------------------------------------------------------------
   «특수건강검진이랑 작업환경측정 대상지가 맞는지 확인하려면 작업 공정별로 유해인자를 등록해야 되는데,
    MSDS 자료를 등록할 수 있는 버튼을 만들어 주셔야 돼요 … 그거를 다루는 인원까지 등록»
   · 작업환경측정·건강검진 목록 도구 줄의 버튼 하나 → 창 하나(단일 모달 — 목록 ↔ 등록 폼 ↔ 대상 확인 ↔ 삭제 확인을
     같은 창 본문 교체로). 새 메뉴·화면을 만들지 않는다(통화가 «버튼»이다).
   · 저장·판정은 DYSH(sh-data.js)의 procs 한 곳 — 이 모듈은 그리기와 파일 보관만 맡는다.
   · 취급 인원은 그 부서 인원 명단(DYEDU.workers — 현업근로자와 관리감독자, 2026-12-15 3차 통화: 건강진단은 관리감독자도
     대상이고 이 명단이 검진 계획 대상자로 이어진다)에서 고르고, 명단에 없는 사람은 이름을 적어 더한다.
   · MSDS 파일은 메모리 + 1MB 이하 세션에 받아 두고 이름을 누르면 내려받는다(재난안전과가 위탁 업체에 넘긴다).
   로드 순서: common.js → org-pick.js → adm-perm.js → sh-data.js → site-data.js → edu-data.js(있으면) → hz-proc.js
   ===================================================================== */
(function (global) {
    'use strict';

    var V = function () { return global.DYV2; };
    var S = function () { return global.DYSH; };
    function R() { return global.DYROLE; }
    function esc(s) { return V().esc(String(s == null ? '' : s)); }
    function q(s) { return String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/'/g, "\\'"); }
    function toast(m) { V().toast(m); }

    /* ===== MSDS 파일 보관 — 교육 기록 파일(EDUFORM.keep)과 같은 방식 ===== */
    var FKEY = 'dy-hz-files-v1', FMEM = {}, KEEP_MAX = 1024 * 1024;
    function fstore() { try { return JSON.parse(global.sessionStorage.getItem(FKEY) || '{}'); } catch (e) { return {}; } }
    function keep(it) {
        var id = 'HF' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
        var f = it && (it._f || it.file);
        if (f) {
            FMEM[id] = f;
            if (f.size <= KEEP_MAX && global.FileReader) {
                var rd = new FileReader();
                rd.onload = function () { try { var st = fstore(); st[id] = rd.result; global.sessionStorage.setItem(FKEY, JSON.stringify(st)); } catch (e) { /* 용량 초과 — 메모리로만 */ } };
                rd.readAsDataURL(f);
            }
        }
        return { name: it.name, size: it.size || null, fid: f ? id : '' };
    }
    function openFile(fid, name) {
        if (!fid) { toast('예시 자료라 내려받을 파일이 없습니다.'); return; }
        var f = FMEM[fid];
        if (f) { V().download(name || f.name, f); return; }
        var d = fstore()[fid];
        if (!d) { toast('이 브라우저에 파일이 남아 있지 않습니다 — 1MB가 넘는 파일은 다시 올려야 내려받을 수 있습니다.'); return; }
        fetch(d).then(function (r) { return r.blob(); }).then(function (b) { V().download(name || 'msds', b); })
            .catch(function () { toast('파일을 열지 못했습니다.'); });
    }
    function fileLink(f) {
        return '<button type="button" class="edu-file-link" style="display:inline-flex;align-items:flex-start;gap:var(--sp-1);text-align:left;" onclick="HZP.openFile(\'' + q(f.fid || '') + '\',\'' + q(f.name) + '\')" title="' + esc(f.name) + ' 내려받기">' + S().icon('file', 13) + '<span>' + esc(f.name) + '</span></button>';
    }

    /* ===== 권한·범위 — 판정은 DYSH 한 곳(procCanAct · procCanReview · procInScope) ===== */
    function me() { return R() && R().current ? R().current() : null; }
    function myDeptName() { var p = me(), n = p && p.deptId ? V().orgNode(p.deptId) : null; return n ? n.name : ''; }
    function isOwner() { return S().procCanReview(); }
    /* 등록 수단 — 재난안전과 담당자(전 부서) 또는 소속 부서를 바꿀 수 있는 부서 담당자 */
    function canRegister() { return isOwner() || (!!myDeptName() && S().procCanAct(myDeptName())); }
    function visible() { return S().procs().filter(S().procInScope); }

    function reviewChip(label, v) {
        /* «대상»은 잘못이 아니라 «챙길 일이 있다»다 — 빨강(오류)으로 칠하지 않는다. 확인 전만 주의 */
        var tone = v === '대상' ? 'info' : (v === '비대상' ? 'neutral' : 'warning');
        return '<span class="chip-status chip-sm ' + tone + '">' + esc(label + ' ' + v) + '</span>';
    }

    var ST = { mode: 'list', dept: '', F: null, rid: '' };

    /* ===== 도구 줄 버튼 — 두 화면이 같은 문구·같은 창을 쓴다 ===== */
    function button() {
        var n = visible().filter(S().procPending).length;
        return '<button type="button" class="btn btn-outline" onclick="HZP.open()">작업공정별 유해인자' +
            (isOwner() && n ? ' <span class="chip-status chip-sm warning">확인 전 ' + n + '</span>' : '') + '</button>';
    }

    function open(id) {
        ST = { mode: 'list', dept: '', F: null, rid: '' };
        if (id) {
            var p = S().procOf(id);
            if (p && S().procInScope(p)) ST.dept = p.dept;
        }
        render();
    }

    function render() {
        if (ST.mode === 'form') return renderForm();
        if (ST.mode === 'review') return renderReview();
        if (ST.mode === 'del') return renderDel();
        renderList();
    }

    /* ===== 목록 ===== */
    function renderList() {
        var all = visible();
        var depts = []; all.forEach(function (p) { if (depts.indexOf(p.dept) < 0) depts.push(p.dept); });
        if (ST.dept && depts.indexOf(ST.dept) < 0) ST.dept = '';
        var list = all.filter(function (p) { return !ST.dept || p.dept === ST.dept; });
        var owner = isOwner();
        /* 부서 조건은 목록 조회 조건이라 <select> 다(§3 예외) — 선택지가 하나뿐이면 두지 않는다(§12) */
        var filter = depts.length > 1
            ? '<select class="form-select" style="width:auto;" aria-label="부서" onchange="HZP.setDept(this.value)"><option value="">부서 전체</option>' +
                depts.map(function (d) { return '<option' + (ST.dept === d ? ' selected' : '') + '>' + esc(d) + '</option>'; }).join('') + '</select>'
            : '';
        var rows = list.map(function (p) {
            var rv = p.review || {}, can = S().procCanAct(p.dept);
            var acts = (can ? '<button type="button" class="btn btn-sm btn-outline" onclick="HZP.edit(\'' + p.id + '\')">수정</button> ' +
                    '<button type="button" class="btn btn-sm btn-outline" onclick="HZP.askDel(\'' + p.id + '\')">삭제</button> ' : '') +
                (owner ? '<button type="button" class="btn btn-sm ' + (S().procPending(p) ? 'btn-primary' : 'btn-outline') + '" onclick="HZP.review(\'' + p.id + '\')">대상 확인</button>' : '');
            return '<tr>' +
                '<td style="white-space:nowrap;">' + esc(p.dept) + '</td>' +
                '<td>' + (p.site ? '<span class="file-hint">' + esc(p.site) + '</span><br>' : '') + '<b>' + esc(p.proc) + '</b>' + (p.sample ? ' ' + V().sampleChip('예시 자료입니다.') : '') + '</td>' +
                '<td>' + esc(p.hazards.join(', ')) + '</td>' +
                '<td>' + (p.msds.length ? p.msds.map(function (f) { return '<div>' + fileLink(f) + '</div>'; }).join('') : '<span class="file-hint">없음</span>') + '</td>' +
                '<td><b>' + p.workers.length + '명</b><br><span class="file-hint">' + esc(p.workers.map(function (w) { return w.name; }).join(', ')) + '</span></td>' +
                '<td>' + reviewChip('측정', rv.we || '확인 전') + '<br>' + reviewChip('특수검진', rv.hc || '확인 전') +
                    (rv.note ? '<br><span class="file-hint">' + esc(rv.note) + '</span>' : '') + '</td>' +
                '<td style="white-space:nowrap;">' + (acts || '<span class="file-hint">조회</span>') + '</td></tr>';
        }).join('');
        var table = list.length
            ? '<div class="sh-wrap"><table class="table-figma table-compact"><thead><tr>' +
                '<th>부서</th><th>사업장 · 작업 공정</th><th>유해인자</th><th style="min-width:180px;">MSDS</th><th>취급 인원</th><th>대상 확인 (재난안전과)</th><th>관리</th>' +
              '</tr></thead><tbody>' + rows + '</tbody></table></div>'
            : '<div class="v2-empty">등록된 작업공정이 없습니다.' + (canRegister() ? ' [＋ 작업공정 등록]으로 시작합니다.' : '') + '</div>';
        /* wide 변형은 본문을 flex 로 늘어놓는다 — 한 덩어리로 감싸야 안내·도구 줄·표가 위에서부터 붙는다(2026-12-15 GUI 검수) */
        V().openModal('작업공정별 유해인자',
            '<div style="width:100%;">' +
            '<p class="file-hint" style="margin-bottom:var(--sp-3);">작업 공정마다 유해인자·MSDS·취급 인원을 올리면 재난안전과가 위탁 보건관리 업체에 보내 ' +
                '작업환경측정·특수건강진단 대상인지 확인합니다. 화학물질을 쓰지 않는 공정(소음·진동 등)은 MSDS 가 없어도 됩니다.</p>' +
            '<div style="display:flex;flex-wrap:wrap;gap:var(--sp-2);align-items:center;justify-content:space-between;margin-bottom:var(--sp-3);">' +
                '<div style="display:flex;gap:var(--sp-2);align-items:center;">' + filter +
                    '<span class="file-hint">' + list.length + '개 공정' + (owner ? ' · 확인 전 ' + list.filter(S().procPending).length + '개' : '') + '</span></div>' +
                (canRegister() ? '<button type="button" class="btn btn-primary" onclick="HZP.add()">＋ 작업공정 등록</button>' : '') +
            '</div>' + table + '</div>',
            '<button type="button" class="btn btn-secondary" onclick="DYV2.closeModal()">닫기</button>',
            { variant: 'wide' });
    }
    function setDept(v) { ST.dept = v; renderList(); }

    /* ===== 등록·수정 폼 ===== */
    function rosterOf(dept) {
        var E = global.DYEDU, did = V().deptIdOf(dept);
        var all = E && E.workers ? E.workers() : (E && E.rosterWorkers ? E.rosterWorkers() : []);
        return all.filter(function (w) { return w.deptId === did; });
    }
    function sitesOf(dept) { return global.DYSITE && global.DYSITE.sitesByDept ? global.DYSITE.sitesByDept(dept) : []; }
    function add() {
        if (!canRegister()) { toast('작업공정 등록은 그 부서 담당자 또는 재난안전과 담당자가 합니다.'); return; }
        ST.mode = 'form'; ST.rid = '';
        ST.F = { dept: isOwner() ? (ST.dept || '') : myDeptName(), siteId: '', proc: '', hazards: '', msds: [], workers: [], extra: '' };
        render();
    }
    function edit(id) {
        var p = S().procOf(id);
        if (!p || !S().procInScope(p)) return;
        if (!S().procCanAct(p.dept)) { toast('이 작업공정은 ' + p.dept + ' 담당자 또는 재난안전과 담당자가 고칩니다.'); return; }
        ST.mode = 'form'; ST.rid = id;
        ST.F = { dept: p.dept, siteId: p.siteId || '', proc: p.proc, hazards: p.hazards.join(', '), msds: p.msds.slice(),
            workers: p.workers.map(function (w) { return { wid: w.wid, name: w.name }; }), extra: '' };
        render();
    }
    function capture() {
        var F = ST.F; if (!F) return;
        var g = function (id) { return document.getElementById(id); };
        if (g('hz-f-site')) F.siteId = g('hz-f-site').value;
        if (g('hz-f-proc')) F.proc = g('hz-f-proc').value;
        if (g('hz-f-hz')) F.hazards = g('hz-f-hz').value;
        if (g('hz-f-extra')) F.extra = g('hz-f-extra').value;
        var picked = [];
        Array.prototype.forEach.call(document.querySelectorAll('[data-hz-wid]'), function (el) {
            if (el.checked) picked.push({ wid: el.getAttribute('data-hz-wid'), name: el.getAttribute('data-hz-name') });
        });
        if (document.querySelector('[data-hz-wid]')) {
            F.workers = picked.concat(F.workers.filter(function (w) { return !w.wid; }));
        }
    }
    function renderForm() {
        var F = ST.F, fixed = !isOwner();
        var sites = F.dept ? sitesOf(F.dept) : [];
        var roster = F.dept ? rosterOf(F.dept) : [];
        var has = function (wid) { return F.workers.some(function (w) { return w.wid === wid; }); };
        var extras = F.workers.filter(function (w) { return !w.wid; });
        var req = ' <span style="color:var(--status-danger-fg)">*</span>';
        var body =
            '<div style="margin-bottom:var(--sp-3);"><label class="form-label" for="hz-f-dept">부서' + req + '</label>' +
                '<div class="orgpick-field" id="hz-f-deptfield"><div style="display:flex;gap:var(--sp-2);">' +
                    '<input type="text" class="form-input" id="hz-f-dept" readonly style="flex:1;" placeholder="조직도에서 부서 선택" value="' + esc(F.dept) + '">' +
                    (fixed || ST.rid ? '' : '<button type="button" class="btn btn-outline" onclick="HZP.capture();ORGPICK.toggle(\'hz-f-deptfield\',\'dept\',\'HZP.pickDept\')">조직도</button>') +
                '</div>' + (fixed ? '<p class="file-hint">소속 부서 작업공정으로 등록합니다.</p>' : '') + '</div></div>' +
            '<div style="display:flex;flex-wrap:wrap;gap:var(--sp-3);margin-bottom:var(--sp-3);">' +
                '<div style="flex:1 1 220px;"><label class="form-label" for="hz-f-site">사업장</label>' +
                    '<select class="form-select" id="hz-f-site"' + (F.dept ? '' : ' disabled') + '><option value="">' + (sites.length ? '사업장 고르기 (없으면 비움)' : '등록된 사업장 없음') + '</option>' +
                    sites.map(function (s) { return '<option value="' + esc(s.id) + '"' + (F.siteId === s.id ? ' selected' : '') + '>' + esc(s.name) + '</option>'; }).join('') + '</select></div>' +
                '<div style="flex:1 1 220px;"><label class="form-label" for="hz-f-proc">작업 공정' + req + '</label>' +
                    '<input type="text" class="form-input" id="hz-f-proc" value="' + esc(F.proc) + '" placeholder="예: 염소 투입 · 슬러지 탈수 · 예초"></div>' +
            '</div>' +
            '<div style="margin-bottom:var(--sp-3);"><label class="form-label" for="hz-f-hz">유해인자' + req + '</label>' +
                '<input type="text" class="form-input" id="hz-f-hz" value="' + esc(F.hazards) + '" placeholder="쉼표로 나눕니다 — 예: 염소, 소음">' +
                '<p class="file-hint">이 공정에서 노출되는 화학물질·소음·분진 등을 적습니다.</p></div>' +
            '<div style="margin-bottom:var(--sp-3);"><label class="form-label">MSDS <span class="file-hint">선택 · 화학물질을 쓰는 공정만 — 재난안전과가 받아 위탁 보건관리 업체에 넘깁니다</span></label>' +
                (F.msds.length ? '<ul style="margin:0 0 var(--sp-2);padding:0;list-style:none;">' + F.msds.map(function (f, i) {
                    return '<li style="display:flex;gap:var(--sp-2);align-items:center;">' + fileLink(f) +
                        ' <button type="button" class="btn btn-sm btn-outline" onclick="HZP.delMsds(' + i + ')" aria-label="' + esc(f.name) + ' 빼기">빼기</button></li>';
                }).join('') + '</ul>' : '') +
                V().uploadDrop('MSDS 파일을 끌어다 놓거나 클릭하여 업로드', null, { hint: true, multiple: true, pick: 'HZP.addMsds' }) +
                '</div>' +
            '<div><label class="form-label">취급 인원' + req + ' <span class="file-hint">' + F.workers.length + '명</span></label>' +
                (!F.dept ? '<p class="file-hint">부서를 먼저 고르세요.</p>'
                    : (roster.length
                        ? '<div style="display:flex;flex-wrap:wrap;gap:var(--sp-1) var(--sp-3);max-height:180px;overflow:auto;border:1px solid var(--card-line);border-radius:var(--radius-sm);padding:var(--sp-2) var(--sp-3);">' +
                            roster.map(function (w) {
                                return '<label style="min-width:150px;"><input type="checkbox" data-hz-wid="' + esc(w.id) + '" data-hz-name="' + esc(w.name) + '"' + (has(w.id) ? ' checked' : '') + '> ' +
                                    esc(w.name) + (w.role ? ' <span class="file-hint">' + esc(w.role) + '</span>' : '') + '</label>';
                            }).join('') + '</div><p class="file-hint">' + esc(F.dept) + ' 인원 명단입니다(관리감독자 포함). 여기 고른 사람이 건강검진 계획의 대상자로 이어집니다.</p>'
                        : '<p class="file-hint">' + esc(F.dept) + ' 인원 명단이 비어 있습니다 — 아래에 이름을 적어 더합니다.</p>')) +
                (F.dept ? '<div style="display:flex;gap:var(--sp-2);margin-top:var(--sp-2);">' +
                    '<input type="text" class="form-input" id="hz-f-extra" style="flex:1;" value="' + esc(F.extra) + '" placeholder="명단에 없는 사람 이름" onkeydown="if(event.key===\'Enter\'){event.preventDefault();HZP.addExtra();}">' +
                    '<button type="button" class="btn btn-outline" onclick="HZP.addExtra()">더하기</button></div>' : '') +
                (extras.length ? '<div style="display:flex;flex-wrap:wrap;gap:var(--sp-2);margin-top:var(--sp-2);">' + extras.map(function (w) {
                    var i = F.workers.indexOf(w);
                    return '<span class="chip-status chip-sm neutral">' + esc(w.name) + ' <button type="button" class="btn btn-sm btn-outline" style="min-height:auto;padding:0 var(--sp-1);" onclick="HZP.delWorker(' + i + ')" aria-label="' + esc(w.name) + ' 빼기">×</button></span>';
                }).join('') + '</div>' : '') +
            '</div>' +
            (ST.rid && hadReview(ST.rid) ? '<p class="file-hint" style="margin-top:var(--sp-3);">내용을 바꾸면 재난안전과 대상 확인 결과는 «확인 전»으로 돌아가 다시 확인합니다.</p>' : '');
        V().openModal(ST.rid ? '작업공정 수정' : '작업공정 등록', body,
            '<button type="button" class="btn btn-secondary" onclick="HZP.back()">목록으로</button>' +
            '<button type="button" class="btn btn-primary" onclick="HZP.save()">' + (ST.rid ? '저장' : '등록') + '</button>');
    }
    function hadReview(id) { var p = S().procOf(id), v = (p && p.review) || {}; return v.we && (v.we !== '확인 전' || v.hc !== '확인 전'); }
    function pickDept(name) {
        if (!name) return;
        if (!S().procCanAct(name)) { toast(name + ' 작업공정은 그 부서 담당자 또는 재난안전과 담당자가 등록합니다.'); return; }
        capture();
        if (ST.F.dept !== name) { ST.F.siteId = ''; ST.F.workers = []; }   /* 다른 부서 사람·사업장을 들고 가지 않는다 */
        ST.F.dept = name; renderForm();
    }
    function addMsds(items) {
        capture();
        (items || []).forEach(function (it) {
            if (ST.F.msds.length >= 10) { toast('MSDS 는 최대 10개까지 올립니다.'); return; }
            ST.F.msds.push(keep(it));
        });
        renderForm();
    }
    function delMsds(i) { capture(); ST.F.msds.splice(i, 1); renderForm(); }
    function addExtra() {
        capture();
        var n = String(ST.F.extra || '').trim();
        if (!n) { toast('이름을 적으세요.'); return; }
        if (ST.F.workers.some(function (w) { return !w.wid && w.name === n; })) { toast('이미 더한 이름입니다.'); return; }
        ST.F.workers.push({ wid: '', name: n }); ST.F.extra = ''; renderForm();
    }
    function delWorker(i) { capture(); ST.F.workers.splice(i, 1); renderForm(); }
    function save() {
        capture();
        var F = ST.F, site = (sitesOf(F.dept).filter(function (s) { return s.id === F.siteId; })[0] || {});
        var o = { dept: F.dept, siteId: F.siteId, site: site.name || '', proc: F.proc, hazards: F.hazards, msds: F.msds, workers: F.workers };
        var issue = S().procIssue(o);
        if (issue) { toast(issue); return; }
        if (!S().procCanAct(F.dept)) { toast(F.dept + ' 작업공정은 그 부서 담당자 또는 재난안전과 담당자가 등록합니다.'); return; }
        var rec, before = ST.rid ? JSON.stringify(S().procOf(ST.rid)) : '';
        rec = ST.rid ? S().updateProc(ST.rid, o) : S().addProc(o);
        if (!rec) { toast('저장하지 못했습니다.'); return; }
        var changed = !ST.rid || JSON.stringify(rec) !== before;
        /* 재난안전과가 직접 등록·수정한 것은 알리지 않는다(본인 제외와 같은 이유 — 받는 사람이 자기 부서다) */
        var sent = changed && !isOwner() ? S().procAnnounce(rec, 'reg') : [];
        ST.mode = 'list'; ST.dept = rec.dept; ST.F = null; refreshHost(); renderList();
        toast(!changed ? '바뀐 내용이 없습니다.' :
            (ST.rid ? '작업공정을 고쳤습니다.' : '작업공정을 등록했습니다.') + (sent.length ? ' 재난안전과(' + sent.join('·') + ')에 대상 확인을 요청했습니다.' : ''));
        ST.rid = '';
    }
    function back() { ST.mode = 'list'; ST.F = null; ST.rid = ''; renderList(); }

    /* ===== 대상 확인 결과 — 재난안전과 담당자 ===== */
    function review(id) {
        var p = S().procOf(id);
        if (!p || !S().procInScope(p)) return;
        if (!isOwner()) { toast('대상 확인 결과는 재난안전과 담당자가 기록합니다.'); return; }
        ST.mode = 'review'; ST.rid = id; render();
    }
    function renderReview() {
        var p = S().procOf(ST.rid), rv = p.review || {};
        var sel = function (id, v) {
            return '<select class="form-select" id="' + id + '">' + S().REVIEW_STATES.map(function (x) { return '<option' + (x === v ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select>';
        };
        V().openModal('대상 확인 결과 — ' + esc(p.dept) + ' ' + esc(p.proc),
            '<dl class="sh-kv" style="margin-bottom:var(--sp-3);">' +
                '<dt>유해인자</dt><dd>' + esc(p.hazards.join(', ')) + '</dd>' +
                '<dt>MSDS</dt><dd>' + (p.msds.length ? p.msds.map(fileLink).join(' ') : '없음') + '</dd>' +
                '<dt>취급 인원</dt><dd>' + p.workers.length + '명 — ' + esc(p.workers.map(function (w) { return w.name; }).join(', ')) + '</dd>' +
            '</dl>' +
            '<p class="file-hint" style="margin-bottom:var(--sp-3);">위탁 보건관리 업체가 확인한 결과를 적습니다. 적으면 ' + esc(p.dept) + ' 담당자에게 알림이 갑니다. 측정·검진 계획을 자동으로 만들지는 않습니다.</p>' +
            '<div style="display:flex;flex-wrap:wrap;gap:var(--sp-3);margin-bottom:var(--sp-3);">' +
                '<div><label class="form-label" for="hz-r-we">작업환경측정 대상</label>' + sel('hz-r-we', rv.we || '확인 전') + '</div>' +
                '<div><label class="form-label" for="hz-r-hc">특수건강진단 대상</label>' + sel('hz-r-hc', rv.hc || '확인 전') + '</div>' +
            '</div>' +
            '<label class="form-label" for="hz-r-note">확인 내용 <span class="file-hint">대상·비대상을 고르면 필수</span></label>' +
            '<textarea class="form-textarea" id="hz-r-note" rows="3" placeholder="예: 위탁 보건관리 업체 검토 — 염소 취급, 측정·특수검진 대상">' + esc(rv.note || '') + '</textarea>',
            '<button type="button" class="btn btn-secondary" onclick="HZP.back()">목록으로</button>' +
            '<button type="button" class="btn btn-primary" onclick="HZP.saveReview()">저장</button>');
    }
    function saveReview() {
        if (!isOwner()) { toast('대상 확인 결과는 재난안전과 담당자가 기록합니다.'); return; }
        var we = document.getElementById('hz-r-we').value, hc = document.getElementById('hz-r-hc').value;
        var note = (document.getElementById('hz-r-note').value || '').trim();
        if ((we !== '확인 전' || hc !== '확인 전') && !note) { toast('확인 내용을 적으세요 — 예: 위탁 업체 검토 결과.'); return; }
        var p0 = S().procOf(ST.rid), sig0 = JSON.stringify(p0 && p0.review ? [p0.review.we, p0.review.hc, p0.review.note] : []);
        var p = S().setProcReview(ST.rid, { we: we, hc: hc, note: note });
        if (!p) { toast('저장하지 못했습니다.'); return; }
        var changed = JSON.stringify([we, hc, note]) !== sig0;
        var sent = changed ? S().procAnnounce(p, 'review') : [];
        ST.mode = 'list'; ST.rid = ''; refreshHost(); renderList();
        toast(!changed ? '바뀐 내용이 없습니다.' : '대상 확인 결과를 기록했습니다.' + (sent.length ? ' ' + sent.join('·') + '에게 알렸습니다.' : ''));
    }

    /* ===== 삭제 — 같은 창에서 확인 ===== */
    function askDel(id) {
        var p = S().procOf(id);
        if (!p || !S().procInScope(p)) return;
        if (!S().procCanAct(p.dept)) { toast('이 작업공정은 ' + p.dept + ' 담당자 또는 재난안전과 담당자가 지웁니다.'); return; }
        ST.mode = 'del'; ST.rid = id; render();
    }
    function renderDel() {
        var p = S().procOf(ST.rid);
        V().openModal('작업공정 삭제',
            '<p><b>' + esc(p.dept) + ' · ' + esc(p.proc) + '</b>' + V().josa(p.proc, '을', '를') + ' 지웁니다. 되돌릴 수 없습니다.</p>' +
            '<p class="file-hint">함께 사라지는 것: 유해인자 ' + p.hazards.length + '종 · MSDS ' + p.msds.length + '건 · 취급 인원 ' + p.workers.length + '명' +
                ((p.review || {}).we !== '확인 전' || (p.review || {}).hc !== '확인 전' ? ' · 재난안전과 대상 확인 결과' : '') + '</p>',
            '<button type="button" class="btn btn-secondary" onclick="HZP.back()">취소</button>' +
            '<button type="button" class="btn btn-primary" onclick="HZP.doDel()">삭제</button>');
    }
    function doDel() {
        var p = S().procOf(ST.rid);
        if (!p || !S().removeProc(ST.rid)) { toast('지우지 못했습니다.'); return; }
        ST.mode = 'list'; ST.rid = ''; refreshHost(); renderList(); toast('작업공정을 지웠습니다.');
    }

    /* 화면 도구 줄의 «확인 전 n» 배지를 맞춘다 — 각 화면이 등록해 둔 다시 그리기 */
    var HOST = null;
    function onChange(fn) { HOST = fn; }
    function refreshHost() { if (typeof HOST === 'function') { try { HOST(); } catch (e) {} } }

    /* 계획 등록 창의 참고 줄 — 그 사업장(없으면 그 부서)에 등록된 공정 · 막지 않는다 */
    function refLine(dept, siteId, kind) {
        if (!dept) return '';
        var rows = S().procs().filter(function (p) { return p.dept === dept && (!siteId || !p.siteId || p.siteId === siteId); });
        if (!rows.length) return '<p class="file-hint">' + esc(dept) + '에 등록된 작업공정이 없습니다 — 도구 줄 [작업공정별 유해인자]에서 부서가 등록합니다.</p>';
        var key = kind === 'hc' ? 'hc' : 'we', lab = kind === 'hc' ? '특수검진' : '측정';
        var ppl = {}; rows.forEach(function (p) { p.workers.forEach(function (w) { ppl[(w.wid || '') + '|' + w.name] = 1; }); });
        return '<p class="file-hint">등록된 작업공정 ' + rows.length + '개 · 취급 인원 ' + Object.keys(ppl).length + '명 — ' +
            rows.map(function (p) { return esc(p.proc) + '(' + esc(p.hazards.join('·')) + ' · ' + lab + ' ' + esc((p.review || {})[key] || '확인 전') + ')'; }).join(' / ') + '</p>';
    }

    global.HZP = {
        button: button, open: open, setDept: setDept, add: add, edit: edit, capture: capture, pickDept: pickDept,
        addMsds: addMsds, delMsds: delMsds, addExtra: addExtra, delWorker: delWorker, save: save, back: back,
        review: review, saveReview: saveReview, askDel: askDel, doDel: doDel, openFile: openFile,
        onChange: onChange, refLine: refLine
    };
})(window);
