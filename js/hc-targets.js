/* =====================================================================
   hc-targets.js · 건강검진 대상자 명단 편집 (전역 HCT) — 2026-12-15 3차 통화
   · 계획 등록 창(HEX)과 상세의 [대상자 명단](HEXD)이 같은 편집기를 쓴다.
   · 명단은 [작업공정별 유해인자]에서 «특수검진: 대상»으로 확인된 공정의 취급 인원을 사람 단위로 불러온다
     (확인 전 = 후보 줄 · 비대상 = 불러오지 않음 — 판정은 DYSH.hcMergeCandidates 한 곳).
   · 담당자가 빼고(이번 제외 · 사유 필수) 더한다(부서 인원 명단 · 이름). 대상자 수는 명단에서 센다.
   · 저장은 호출하는 화면이 한다 — 이 모듈은 그리기·입력 읽기·줄 조작만 한다.
   · 호스트: HCT.use({ get: function (did) → { dept, types, targets }, redraw: function (did) })
   ===================================================================== */
(function (global) {
    'use strict';

    var V = function () { return global.DYV2; };
    var S = function () { return global.DYSH; };
    function esc(s) { return V().esc(String(s == null ? '' : s)); }
    var HOST = null;
    function use(h) { HOST = h; }
    function box(did) { return HOST ? HOST.get(did) : null; }
    function has(types, t) { return (types || []).indexOf(t) >= 0; }

    /* 부서 인원 — 현업근로자 명단만이 아니라 관리감독자(팀장 등)까지(건강진단은 관리감독자도 대상이다 — 법 §129·§130) */
    function roster(dept) {
        var E = global.DYEDU, did = V().deptIdOf(dept);
        var all = E && E.workers ? E.workers() : (E && E.rosterWorkers ? E.rosterWorkers() : []);
        return all.filter(function (w) { return w.deptId === did; });
    }
    function key(t) { return t.wid ? t.wid : 'n:' + t.name; }
    var SRC = { hz: '유해인자 확인', hzname: '명단 밖', roster: '명단에서 추가', name: '명단 밖' };
    function srcChip(t) {
        var lb = SRC[t.src] || '';
        return lb ? ' <span class="chip-status chip-sm ' + (t.src === 'hz' ? 'info' : t.src === 'roster' ? 'neutral' : 'warning') + '">' + lb + '</span>' : '';
    }
    function procText(t) {
        var p = (t.procs || []).join(', '), h = (t.hazards || []).join(', ');
        if (!p && !h) return '<span style="color:var(--text-gray)">-</span>';
        return esc(p) + (h ? '<br><span class="file-hint">' + esc(h) + '</span>' : '');
    }
    function countLine(targets, types) {
        var c = S().hcCount(targets), parts = [];
        if (has(types, '일반건강검진')) parts.push('일반 ' + c.general);
        if (has(types, '특수건강진단')) parts.push('특수 ' + c.special);
        return '대상 <b>' + c.in + '</b>명' + (parts.length ? ' (' + parts.join(' · ') + ')' : '') +
            (c.out ? ' · 이번 제외 ' + c.out + '명' : '') + (c.cand ? ' · 후보 ' + c.cand + '명' : '');
    }

    /* ── 편집기 ── */
    /* opts.noNote — 여러 부서를 한 창에 그릴 때 «이번 제외» 안내를 부서마다 되풀이하지 않는다(창 아래 한 번, 2026-12-15 검수) */
    var OUT_NOTE = '뺀 사람은 지우지 않고 «이번 제외»로 남깁니다 — 건강진단은 받아야 하는 것이라(법 §133) 다음 검진 때 챙길 사람입니다.';
    function card(did, opts) {
        opts = opts || {};
        var b = box(did); if (!b) return '';
        var types = b.types, g = has(types, '일반건강검진'), sp = has(types, '특수건강진단');
        var id = function (i, k) { return 'hct-' + did + '-' + i + '-' + k; };
        var rows = b.targets.map(function (t, i) {
            var cells, act;
            if (t.st === 'in') {
                cells = (g ? '<td style="text-align:center;"><input type="checkbox" id="' + id(i, 'g') + '"' + (t.general ? ' checked' : '') + ' aria-label="' + esc(t.name) + ' 일반건강검진"></td>' : '') +
                    (sp ? '<td style="text-align:center;"><input type="checkbox" id="' + id(i, 's') + '"' + (t.special ? ' checked' : '') + ' aria-label="' + esc(t.name) + ' 특수건강진단"></td>' : '') +
                    '<td><span class="chip-status chip-sm success">대상</span></td>';
                act = '<button type="button" class="btn btn-sm btn-outline" onclick="HCT.act(\'' + did + '\',\'out\',' + i + ')">이번 제외</button>' +
                    (t.src === 'roster' || t.src === 'name' ? ' <button type="button" class="btn btn-sm btn-outline" onclick="HCT.act(\'' + did + '\',\'del\',' + i + ')">빼기</button>' : '');
            } else if (t.st === 'cand') {
                cells = (g ? '<td></td>' : '') + (sp ? '<td></td>' : '') +
                    '<td><span class="chip-status chip-sm purple">후보</span><br><span class="file-hint">재난안전과 확인 전</span></td>';
                act = '<button type="button" class="btn btn-sm btn-outline" onclick="HCT.act(\'' + did + '\',\'take\',' + i + ')">대상에 넣기</button>';
            } else {
                cells = (g ? '<td></td>' : '') + (sp ? '<td></td>' : '') +
                    '<td><span class="chip-status chip-sm neutral">이번 제외</span>' +
                        '<div style="display:flex;flex-direction:column;gap:var(--sp-1);margin-top:var(--sp-1);">' +
                        '<select class="form-select" id="' + id(i, 'r') + '" aria-label="' + esc(t.name) + ' 제외 사유" style="min-width:180px;">' +
                            '<option value="">사유 선택</option>' +
                            S().HC_OUT_REASONS.map(function (x) { return '<option' + (t.reason === x ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</select>' +
                        '<input type="text" class="form-input" id="' + id(i, 'm') + '" value="' + esc(t.note || '') + '" placeholder="메모 («그 밖»이면 필수)" aria-label="' + esc(t.name) + ' 제외 메모"></div></td>';
                act = '<button type="button" class="btn btn-sm btn-outline" onclick="HCT.act(\'' + did + '\',\'back\',' + i + ')">되돌리기</button>';
            }
            return '<tr><td><b>' + esc(t.name) + '</b>' + srcChip(t) + '</td><td>' + procText(t) + '</td>' + cells + '<td style="white-space:nowrap;">' + act + '</td></tr>';
        }).join('');
        var cols = 4 + (g ? 1 : 0) + (sp ? 1 : 0);
        var inList = {};
        b.targets.forEach(function (t) { inList[key(t)] = 1; });
        var pool = roster(b.dept).filter(function (w) { return !inList[w.id]; });
        var empty = '<tr><td colspan="' + cols + '" class="sh-empty">' +
            (sp ? b.dept + '에 «특수검진: 대상»으로 확인된 작업공정이 없습니다 — 아래에서 사람을 더하거나 [작업공정별 유해인자]에서 확인 결과를 먼저 받으세요.'
                : '일반건강검진은 유해인자와 상관없이 받습니다 — 아래에서 사람을 더하세요.') + '</td></tr>';
        return '<div id="hct-' + did + '">' +
            '<p style="margin:0 0 var(--sp-2);">' + countLine(b.targets, types) + '</p>' +
            '<div class="sh-wrap"><table class="table-figma table-compact"><thead><tr><th>이름</th><th>작업 공정 · 유해인자</th>' +
                (g ? '<th style="text-align:center;">일반</th>' : '') + (sp ? '<th style="text-align:center;">특수</th>' : '') +
                '<th>상태</th><th></th></tr></thead><tbody>' + (rows || empty) + '</tbody></table></div>' +
            '<div style="display:flex;flex-wrap:wrap;gap:var(--sp-2);align-items:center;margin-top:var(--sp-2);">' +
                (pool.length
                    ? '<select class="form-select" id="hct-' + did + '-pick" aria-label="' + esc(b.dept) + ' 인원에서 더하기" style="width:auto;min-width:160px;">' +
                        '<option value="">명단에서 고르기</option>' + pool.map(function (w) { return '<option value="' + esc(w.id) + '">' + esc(w.name) + (w.role ? ' · ' + esc(w.role) : '') + '</option>'; }).join('') + '</select>' +
                      '<button type="button" class="btn btn-sm btn-outline" onclick="HCT.act(\'' + did + '\',\'add\')">더하기</button>'
                    : '') +
                '<input type="text" class="form-input" id="hct-' + did + '-nm" style="width:160px;" placeholder="명단에 없는 사람 이름" onkeydown="if(event.key===\'Enter\'){event.preventDefault();HCT.act(\'' + did + '\',\'addName\');}">' +
                '<button type="button" class="btn btn-sm btn-outline" onclick="HCT.act(\'' + did + '\',\'addName\')">이름으로 더하기</button>' +
                (g && pool.length ? '<button type="button" class="btn btn-sm btn-outline" onclick="HCT.act(\'' + did + '\',\'all\')">명단 전원 넣기 (' + pool.length + '명)</button>' : '') +
                (sp ? '<button type="button" class="btn btn-sm btn-outline" onclick="HCT.act(\'' + did + '\',\'reload\')">작업공정 다시 불러오기</button>' : '') +
            '</div>' +
            (opts.noNote ? '' : '<p class="file-hint" style="margin-top:var(--sp-1);">' + OUT_NOTE + '</p>') +
        '</div>';
    }
    /* 화면의 체크·사유를 명단에 옮긴다 — 다시 그리기 전에 반드시 부른다 */
    function capture(did) {
        var b = box(did); if (!b) return;
        var g = function (x) { return document.getElementById(x); };
        b.targets.forEach(function (t, i) {
            var p = 'hct-' + did + '-' + i + '-';
            if (t.st === 'in') {
                if (g(p + 'g')) t.general = g(p + 'g').checked;
                if (g(p + 's')) t.special = g(p + 's').checked;
            } else if (t.st === 'out') {
                if (g(p + 'r')) t.reason = g(p + 'r').value;
                if (g(p + 'm')) t.note = g(p + 'm').value;
            }
        });
    }
    function act(did, op, i) {
        var b = box(did); if (!b) return;
        capture(did);
        var types = b.types, hg = has(types, '일반건강검진'), hs = has(types, '특수건강진단');
        var t = i != null ? b.targets[i] : null;
        var newRow = function (wid, name, src) {
            return { key: wid || 'n:' + name, wid: wid || '', name: name, procs: [], hazards: [], src: src,
                general: hg, special: !hg && hs, st: 'in', reason: '', note: '' };
        };
        var exists = function (k) { return b.targets.some(function (x) { return key(x) === k; }); };
        if (op === 'out' && t) { t.st = 'out'; }
        else if (op === 'back' && t) { t.st = 'in'; t.reason = ''; t.note = ''; if (!t.general && !t.special) { t.general = hg; t.special = !hg && hs; } }
        else if (op === 'take' && t) { t.st = 'in'; t.special = hs; t.general = hg; }
        else if (op === 'del' && t) { b.targets.splice(i, 1); }
        else if (op === 'add') {
            var sel = document.getElementById('hct-' + did + '-pick'), wid = sel ? sel.value : '';
            if (!wid) { V().toast('더할 사람을 고르세요.'); return; }
            var w = roster(b.dept).filter(function (x) { return x.id === wid; })[0];
            if (w && !exists(w.id)) b.targets.push(newRow(w.id, w.name, 'roster'));
        } else if (op === 'addName') {
            var inp = document.getElementById('hct-' + did + '-nm'), nm = inp ? String(inp.value || '').trim() : '';
            if (!nm) { V().toast('이름을 적으세요.'); return; }
            /* 명단에 있는 이름이면 명단 사람으로 잇는다 — 이름으로만 두면 다음 회차·사후관리와 이어지지 않는다 */
            var hit = roster(b.dept).filter(function (x) { return x.name === nm; });
            if (hit.length === 1) { if (!exists(hit[0].id)) b.targets.push(newRow(hit[0].id, hit[0].name, 'roster')); }
            else if (exists('n:' + nm)) { V().toast(nm + V().josa(nm, '은', '는') + ' 이미 명단에 있습니다.'); return; }
            else b.targets.push(newRow('', nm, 'name'));
        } else if (op === 'all') {
            roster(b.dept).forEach(function (w) { if (!exists(w.id)) b.targets.push(newRow(w.id, w.name, 'roster')); });
        } else if (op === 'reload') {
            var m = S().hcMergeCandidates(b.dept, b.targets, types);
            b.targets = m.targets;
            V().toast('작업공정에서 다시 불러왔습니다' + (m.added || m.dropped ? ' — 새로 ' + m.added + '명' + (m.dropped ? ' · 공정에서 빠진 ' + m.dropped + '명 제외' : '') : ' — 바뀐 사람이 없습니다') + '.');
        }
        if (HOST && HOST.redraw) HOST.redraw(did);
    }
    /* 유형이 바뀌면 — 더한 유형은 대상 줄 모두에 켜고, 뺀 유형은 끈다. 특수를 새로 고르면 작업공정에서 불러온다 */
    function retype(did, before, after) {
        var b = box(did); if (!b) return;
        var addG = !has(before, '일반건강검진') && has(after, '일반건강검진');
        var addS = !has(before, '특수건강진단') && has(after, '특수건강진단');
        b.types = after;
        b.targets.forEach(function (t) {
            if (!has(after, '일반건강검진')) t.general = false; else if (addG && t.st === 'in') t.general = true;
            if (!has(after, '특수건강진단')) t.special = false;
        });
        if (addS) b.targets = S().hcMergeCandidates(b.dept, b.targets, after).targets;
        if (!has(after, '특수건강진단')) b.targets = b.targets.filter(function (t) { return t.st !== 'cand'; });
    }
    /* ── 읽기 전용 표 (조회 계층 · 결과 등록 뒤) ── */
    function view(targets, types, done) {
        var g = has(types, '일반건강검진'), sp = has(types, '특수건강진단');
        var ck = function (on) { return on ? '●' : '<span style="color:var(--text-gray)">-</span>'; };
        var rows = (targets || []).map(function (t) {
            var st = t.st === 'in' ? '<span class="chip-status chip-sm success">대상</span>'
                : t.st === 'cand' ? '<span class="chip-status chip-sm purple">후보</span>'
                : '<span class="chip-status chip-sm neutral">이번 제외</span> <span class="file-hint">' + esc(t.reason + (t.note ? ' — ' + t.note : '')) + '</span>';
            if (done && t.st === 'in') st = t.examined ? '<span class="chip-status chip-sm success">수검</span>' : '<span class="chip-status chip-sm warning">미검진</span>';
            return '<tr><td><b>' + esc(t.name) + '</b>' + srcChip(t) + '</td><td>' + procText(t) + '</td>' +
                (g ? '<td style="text-align:center;">' + (t.st === 'in' ? ck(t.general) : '') + '</td>' : '') +
                (sp ? '<td style="text-align:center;">' + (t.st === 'in' ? ck(t.special) : '') + '</td>' : '') + '<td>' + st + '</td></tr>';
        }).join('');
        return '<p style="margin:0 0 var(--sp-2);">' + countLine(targets, types) + '</p>' +
            '<div class="sh-wrap"><table class="table-figma table-compact"><thead><tr><th>이름</th><th>작업 공정 · 유해인자</th>' +
            (g ? '<th style="text-align:center;">일반</th>' : '') + (sp ? '<th style="text-align:center;">특수</th>' : '') +
            '<th>상태</th></tr></thead><tbody>' + (rows || '<tr><td colspan="5" class="sh-empty">명단이 없습니다.</td></tr>') + '</tbody></table></div>';
    }

    /* ── 사람별 수검 체크 (결과 등록 · 결과 수정 · 추가검진 — 2026-12-15 2단계) ──
       대상(in) 줄만 보인다. opts.lockDone 이면 이미 받은 사람은 잠근다(추가검진은 늘리기만 한다).
       opts.all 이면 처음에 전원을 체크한다(결과 등록 — 대개 다 받는다). */
    function examHtml(prefix, targets, opts) {
        opts = opts || {};
        var rows = (targets || []).map(function (t, i) {
            if (t.st !== 'in') return '';
            var on = opts.all ? true : !!t.examined, lock = opts.lockDone && t.examined;
            return '<label style="min-width:130px;"><input type="checkbox" id="' + prefix + '-' + i + '"' + (on ? ' checked' : '') + (lock ? ' disabled' : '') +
                (opts.onchange ? ' onchange="' + opts.onchange + '"' : '') + '> ' +
                esc(t.name) + (t.special && t.general ? ' <span class="file-hint">일반·특수</span>' : t.special ? ' <span class="file-hint">특수</span>' : '') + '</label>';
        }).join('');
        return '<div style="display:flex;flex-wrap:wrap;gap:var(--sp-1) var(--sp-3);max-height:180px;overflow:auto;border:1px solid var(--card-line);border-radius:var(--radius-sm);padding:var(--sp-2) var(--sp-3);">' +
            (rows || '<span class="file-hint">대상자가 없습니다.</span>') + '</div>';
    }
    function examKeys(prefix, targets) {
        var out = [];
        (targets || []).forEach(function (t, i) {
            var el = document.getElementById(prefix + '-' + i);
            if (t.st === 'in' && el && el.checked) out.push(t.key);
        });
        return out;
    }

    /* ── §210 소견 (결과 등록 · 결과 수정 — 2026-12-15 3단계) ──
       특수 계열 기록의 대상(in) 줄마다 네 소견을 체크한다. 받지 않은 사람(수검 체크 해제)의 소견은 저장 때 버린다.
       opts.lock 이면 고칠 수 없다(보고 공문을 보낸 뒤). opts.onchange — 체크할 때 부를 인라인 JS(받은 날 칸 토글 등) */
    function findHtml(prefix, targets, opts) {
        opts = opts || {};
        var F = (global.DYSH && global.DYSH.HC_FINDINGS) || [];
        var rows = (targets || []).map(function (t, i) {
            if (t.st !== 'in') return '';
            var cur = t.findings || [];
            /* 받지 않은 사람 줄은 처음부터 잠근다 — 고른 뒤 저장에서 거절하지 않는다(2026-12-15 GUI 검수) */
            var off = opts.byExam && t.examined === false;
            return '<tr data-row="' + i + '"' + (off ? ' class="is-off"' : '') + '><td><b>' + esc(t.name) + '</b>' + (off ? ' <span class="file-hint">미검진</span>' : '') + '</td>' + F.map(function (f, j) {
                return '<td style="text-align:center;"><input type="checkbox" id="' + prefix + '-' + i + '-' + j + '" aria-label="' + esc(t.name + ' ' + f) + '"' +
                    (cur.indexOf(f) >= 0 && !off ? ' checked' : '') + (opts.lock || off ? ' disabled' : '') + (opts.onchange ? ' onchange="' + opts.onchange + '"' : '') + '></td>';
            }).join('') + '</tr>';
        }).join('');
        return '<div style="overflow-x:auto;"><table class="table-figma table-compact hct-find"' + (opts.lock ? ' data-lock="1"' : '') + '><thead><tr><th>이름</th>' +
            F.map(function (f) { return '<th style="text-align:center;">' + esc(f) + '</th>'; }).join('') + '</tr></thead><tbody>' + rows + '</tbody></table></div>';
    }
    function findRead(prefix, targets) {
        var F = (global.DYSH && global.DYSH.HC_FINDINGS) || [], map = {};
        (targets || []).forEach(function (t, i) {
            if (t.st !== 'in') return;
            var f = F.filter(function (x, j) { var el = document.getElementById(prefix + '-' + i + '-' + j); return el && el.checked; });
            if (f.length) map[t.key] = f;
        });
        return map;
    }
    /* 받은 사람 체크가 바뀌면 그 줄의 소견 칸을 열고 닫는다(다시 그리지 않는 창 — 결과 등록·수정 상세) */
    function findSync(examPrefix, findPrefix) {
        var F = (global.DYSH && global.DYSH.HC_FINDINGS) || [];
        var first = document.getElementById(findPrefix + '-0-0') || document.querySelector('input[id^="' + findPrefix + '-"]');
        var tb = first && first.closest('table'); if (!tb) return;
        var lock = tb.getAttribute('data-lock') === '1';
        Array.prototype.forEach.call(tb.querySelectorAll('tr[data-row]'), function (tr) {
            var i = tr.getAttribute('data-row'), ex = document.getElementById(examPrefix + '-' + i);
            var off = !!ex && !ex.checked;
            tr.classList.toggle('is-off', off);
            var tag = tr.querySelector('td .file-hint');
            if (off && !tag) tr.cells[0].insertAdjacentHTML('beforeend', ' <span class="file-hint">미검진</span>');
            if (!off && tag) tag.parentNode.removeChild(tag);
            F.forEach(function (f, j) {
                var el = document.getElementById(findPrefix + '-' + i + '-' + j); if (!el) return;
                if (off) el.checked = false;
                el.disabled = lock || off;
            });
        });
    }
    function findAny(prefix) {
        return !!document.querySelector('input[id^="' + prefix + '-"]:checked');
    }

    global.HCT = { use: use, card: card, capture: capture, act: act, retype: retype, view: view, countLine: countLine, roster: roster,
        examHtml: examHtml, examKeys: examKeys, findHtml: findHtml, findRead: findRead, findAny: findAny, findSync: findSync };
})(window);
