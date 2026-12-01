/* =====================================================================
   edu-form.js · 교육 등록 폼 공용 조립 블록 (EDUFORM)
   ---------------------------------------------------------------------
   자체교육(EDUR)·채용시교육(EDUH)이 '동일한 팝업 구성'을 공유하도록,
   회차(일자 탭)·첨부파일·교육 사진 UI 와 그 캡처·검증을 단일 출처로 제공한다.
   부서 실시 교육(자체·채용시·기타)의 등록 줄(«등록 {사람} · {날짜}» + [등록 취소])도 여기 한 곳이다(2026-11-23).
   화면 모듈은 자기 F(폼 객체)와 네임스페이스 문자열(inline onclick 위임용)만 넘긴다.

   폼 객체 규약: F.sessions:[{date,start,end}] · F.sIdx · F.files:[{name}] · F.photos:[{name}]
   입력 id 는 두 화면이 공유(동시에 열리는 모달은 1개 — 단일 모달 규칙):
     회차 eduf-s-date / eduf-s-start / eduf-s-end
   로드 순서: common.js → edu-data.js → edu-filter.js → edu-form.js → 화면 모듈
   전역: EDUFORM.*
   ===================================================================== */
(function (global) {
    'use strict';
    var V = function () { return global.DYV2; };
    var E = function () { return global.DYEDU; };
    function esc(s) { return V().esc(String(s == null ? '' : s)); }

    var MAX_SESSIONS = 5;

    /* ===== 회차(일자 탭) ===== */
    function sessHours(s) { return E().sessionHours(s); }
    function totalHours(F) { return E().sumSessionHours(F.sessions); }
    function addDays(iso, n) {
        var p = String(iso || '').split('-');
        if (p.length !== 3) return iso;
        var d = new Date(+p[0], +p[1] - 1, +p[2] + n);
        var mm = d.getMonth() + 1, dd = d.getDate();
        return d.getFullYear() + '-' + (mm < 10 ? '0' : '') + mm + '-' + (dd < 10 ? '0' : '') + dd;
    }
    function mdLabel(iso) {
        var p = String(iso || '').split('-');
        return p.length === 3 ? p[1] + '/' + p[2] : '일자 미정';
    }
    /* ===== 강사 안내 — 부서 실시 교육(자체·채용시·기타)의 강사 칸 바로 밑 (2026-11-30 임영준 주무관 통화) =====
     * «그 강사 밑에다가 꼭 관리감독자 교육해야 된다 … 직원들이 봤을 때 아 관리감독자인 우리 부서장님이 해야 되는구나».
     * 담양군 운영 기준이라 법령 근거 칩을 달지 않고, 강사 이름을 조직도로 막지도 않는다(직접 입력 그대로).
     * 집합교육에는 두지 않는다(재난안전과 주관 · 외부 강사). 관리감독자 교육 3화면도 주무관이 따로 정한다고 해 두지 않는다. */
    function instructorNote(supMode, id) {
        return supMode ? '' : '<p class="file-hint" id="' + id + '-note"><b>꼭 관리감독자(실·과·단·사업소장, 읍·면장)가 교육해야 합니다.</b> 교육한 관리감독자의 직위와 이름을 적으세요.</p>';
    }
    function instructorAria(supMode, id) { return supMode ? '' : ' aria-describedby="' + id + '-note"'; }
    /* 기본 회차 1건 */
    function newSession(o) {
        o = o || {};
        return { date: o.date || E().today(), start: o.start || '14:00', end: o.end || '17:00' };
    }

    /* 회차 탭 + 활성 회차 입력 + 자동 산정 총 교육시간.
     * ns = 'EDUR' | 'EDUH' — 각 화면 모듈이 sessTab/sessAdd/sessDel/sessSync 위임 래퍼를 노출한다. */
    function renderSessions(F, ns, opts) {
        opts = opts || {};
        /* 합계 캡션 — 자체·집합은 '교육 시간'(=이수 인정), 채용시는 '행사 진행 시간'(인정은 필요시간 별도) */
        var totalCaption = opts.totalCaption || '교육 시간';
        var n = F.sessions.length;
        var idx = Math.min(F.sIdx, n - 1);
        var cur = F.sessions[idx];
        var total = totalHours(F);
        var curH = sessHours(cur);
        var invalid = cur.start && cur.end && curH === 0;

        var tabs = F.sessions.map(function (s, i) {
            var h = sessHours(s);
            return '<button type="button" class="edu-sess-tab' + (i === idx ? ' active' : '') + '"' +
                ' aria-pressed="' + (i === idx ? 'true' : 'false') + '"' +
                ' onclick="' + ns + '.sessTab(' + i + ')">' +
                '<b>' + (i + 1) + '회차</b> <span>' + esc(mdLabel(s.date)) + (h ? ' · ' + h + 'h' : '') + '</span>' +
            '</button>';
        }).join('');
        var addBtn = n < MAX_SESSIONS
            ? '<button type="button" class="edu-sess-add" onclick="' + ns + '.sessAdd()">＋ 일자 추가</button>'
            : '<span class="edu-sess-max">최대 ' + MAX_SESSIONS + '일</span>';

        return '<div class="edu-modal-row">' +
            '<label class="form-label">교육 일자 · 시간 <span style="color:var(--status-danger-fg)">*</span> ' +
                '<span style="color:var(--text-gray);font-weight:var(--fw-regular);">(일자별로 탭을 추가 · 최대 ' + MAX_SESSIONS + '일)</span></label>' +
            '<div class="edu-sess-tabs" role="group" aria-label="교육 회차">' + tabs + addBtn + '</div>' +
            '<div class="edu-sess-panel">' +
                '<div class="edu-sess-grid">' +
                    '<div><label class="form-label" for="eduf-s-date">일자</label>' +
                        '<input type="date" class="form-input" id="eduf-s-date"' + (opts.done ? ' max="' + E().today() + '"' : '') + ' value="' + esc(cur.date || '') + '" onchange="' + ns + '.sessSync()"></div>' +
                    '<div><label class="form-label" for="eduf-s-start">시작 시각</label>' +
                        '<input type="time" class="form-input" id="eduf-s-start" value="' + esc(cur.start || '') + '" onchange="' + ns + '.sessSync()"></div>' +
                    '<div><label class="form-label" for="eduf-s-end">종료 시각</label>' +
                        '<input type="time" class="form-input" id="eduf-s-end" value="' + esc(cur.end || '') + '" onchange="' + ns + '.sessSync()"></div>' +
                '</div>' +
                '<div class="edu-sess-foot">' +
                    (invalid
                        ? '<span class="edu-sess-warn" role="alert">종료 시각이 시작 시각보다 빠르거나 같습니다 — 이 회차는 0h로 계산됩니다.</span>'
                        : '<span class="edu-sess-calc">이 회차 <b>' + curH + 'h</b> 자동 산정</span>') +
                    (n > 1
                        ? '<button type="button" class="edu-sess-del" onclick="' + ns + '.sessDel(' + idx + ')">이 일자 삭제</button>'
                        : '') +
                '</div>' +
            '</div>' +
            /* simple — 회차가 하나면 위의 «이 회차 nh»와 같은 말이라 합계를 두 번 보이지 않는다 */
            (opts.simple && n === 1 ? '' : '<div class="edu-sess-total">' + totalCaption + ' 합계 <b>' + total + 'h</b> ' +
                '<span>(' + n + '일 · 회차 시간 자동 합산)</span></div>') +
        '</div>';
    }
    /* 재렌더 전 활성 회차 입력 보존 */
    function captureSessions(F) {
        var el = document.getElementById('eduf-s-date');
        if (!el) return;
        var idx = Math.min(F.sIdx, F.sessions.length - 1);
        var cur = F.sessions[idx];
        if (!cur) return;
        cur.date = el.value;
        cur.start = (document.getElementById('eduf-s-start') || {}).value || '';
        cur.end = (document.getElementById('eduf-s-end') || {}).value || '';
    }
    function sessAdd(F, done) {
        if (F.sessions.length >= MAX_SESSIONS) return false;
        var last = F.sessions[F.sessions.length - 1];
        /* 다음 날 같은 시간대를 기본값으로 — 연속 일정이 가장 흔하다 */
        /* 이미 실시한 교육을 적는 창이면 다음 날이 앞날일 때 첫 회차 전날을 앞에 넣는다 — 추가하자마자 저장이 막히지 않게 */
        if (done && addDays(last.date, 1) > E().today()) {
            var first = F.sessions.reduce(function (m, s) { return s.date && s.date < m ? s.date : m; }, last.date);
            if (first > E().today()) first = E().today();
            F.sessions.unshift({ date: addDays(first, -1), start: last.start, end: last.end });
            F.sIdx = 0;
            return true;
        }
        F.sessions.push({ date: addDays(last.date, 1), start: last.start, end: last.end });
        F.sIdx = F.sessions.length - 1;
        return true;
    }
    function sessDel(F, i) {
        if (F.sessions.length <= 1) return;
        F.sessions.splice(i, 1);
        F.sIdx = Math.max(0, Math.min(F.sIdx, F.sessions.length - 1));
    }
    /* 저장 대표값(date·time·endTime·hours)은 회차에서만 파생 — 검증 후 payload 반환.
     * 반환: {ok:false, badIdx, msg} 또는 {ok:true, payload:{sessions,date,time,endTime,hours}} */
    /* done = 저장하면 바로 이수되는 교육(자체·채용시) — 앞날 회차를 받지 않는다(판정은 DYEDU.doneDateIssue) */
    function sessionPayload(F, done) {
        for (var i = 0; i < F.sessions.length; i++) {
            var s = F.sessions[i];
            if (!s.date || !s.start || !s.end || sessHours(s) <= 0) {
                return { ok: false, badIdx: i, msg: (i + 1) + '회차의 일자·시작·종료 시각을 확인하세요 (종료가 시작보다 뒤여야 합니다).' };
            }
            var why = done ? E().doneDateIssue(s.date) : '';
            if (why) return { ok: false, badIdx: i, msg: (F.sessions.length > 1 ? (i + 1) + '회차 ' : '') + why };
        }
        var ss = F.sessions.slice().sort(function (a, b) { return (a.date + a.start).localeCompare(b.date + b.start); });
        return { ok: true, payload: { sessions: ss, date: ss[0].date, time: ss[0].start, endTime: ss[0].end, hours: E().sumSessionHours(ss) } };
    }

    /* ===== 첨부파일 — 교육 형식별 슬롯 프로필 (2026-07-30 회의 반영) =====
     * 'group' 집합교육 : 등록 시점에는 교육이 아직 실시 전이므로 **참석자 명단·교육 자료 2칸만** 둔다.
     *                    교육 사진은 실시 후에 생기므로 등록 단계에서 요구하지 않는다.
     *                    ("계획서·교재" 라는 표현도 쓰지 않는다 — 발주처가 직접 금지)
     * 'done'  자체·채용시·기타 : 실시한 뒤 기록하는 형식이라 증빙이 **한 파일로** 올라온다.
     *                    "교육일지 및 교육사진 등" 한 칸으로 합친다 — 칸을 쪼개면 어디에 넣을지 헷갈린다.
     * 저장 스키마는 그대로 F.files[] 이고, 어느 칸에서 올렸는지만 file.slot 으로 함께 남긴다.
     * 드롭존은 접근성 렌더러 DYV2.uploadDrop 만 사용(CLAUDE.md §2). */
    var ATTACH_SLOTS = {
        group: [
            /* 드롭 칸 굵은 글씨는 칸마다 «파일 첨부»로 같다(운영 화면과 같음 — 위 라벨이 칸 이름이다).
             * 참석자 명단(서명 포함) — 운영 화면과 같은 이름으로 맞춘다(2026-11-13 사용자 지시, 종전 «서명부 양식»).
             * 교육 때 쓸 참석자 명단·출석부(서명란 포함)를 붙인다. 교육 뒤 부서가 서명받은 스캔본을 등록부로 올린다. */
            { key: 'roster',   label: '참석자 명단', note: '서명 포함', drop: '파일 첨부', sub: '참석자 명단·출석부' },
            { key: 'material', label: '교육 자료',   sub: '교육에 사용할 자료' }
        ],
        /* 관리감독자 집합교육 — 참석자는 명단에서 고르므로 참석자 명단 칸이 없다(2026-12-01) */
        supgroup: [
            { key: 'material', label: '교육 자료',   sub: '교육에 사용할 자료' }
        ],
        done: [
            { key: 'log', label: '교육일지 및 교육사진 등', sub: '교육일지·교육사진 등 실시 증빙' }
        ]
    };
    var SLOT_FILENAME = { roster: '참석자명단', material: '교육자료', log: '교육일지_교육사진' };
    /* slot 이 없는 파일(슬롯 도입 전에 저장된 것)은 **그 프로필의 첫 칸**에 보여준다.
     * 무조건 'log' 로 보면 집합교육(roster·material) 수정 화면에서 기존 첨부가 통째로
     * 사라져 보이는데, 데이터에는 남아 있어 화면과 저장값이 어긋난다. */
    function slotOf(f, slots) {
        if (f && f.slot) return f.slot;
        return (slots && slots[0] && slots[0].key) || 'log';
    }

    function fileListHtml(files, ns, slotKey, slots) {
        var rows = (files || []).map(function (f, i) { return { f: f, i: i }; })
            .filter(function (x) { return slotOf(x.f, slots) === slotKey; });
        if (!rows.length) return '';
        return '<ul class="edu-attach-list">' + rows.map(function (x) {
            return '<li><span class="edu-attach-name">' + fileLink(x.f) + '</span>' +
                '<button type="button" class="edu-attach-del" onclick="' + ns + '.delFile(' + x.i + ')" aria-label="' + esc(x.f.name) + ' 삭제">×</button></li>';
        }).join('') + '</ul>';
    }
    /* profile: 'group' | 'done'(기본) */
    function renderAttach(F, ns, profile) {
        var slots = ATTACH_SLOTS[profile] || ATTACH_SLOTS.done;
        return slots.map(function (s) {
            return '<div class="edu-modal-row"><label class="form-label">' + s.label +
                    (s.note ? ' <span class="edu-drop-sub">(' + s.note + ')</span>' : '') + '</label>' +
                V().uploadDrop(
                    '<b>' + (s.drop || '파일 첨부') + '</b> <span class="edu-drop-sub">' + s.sub + ' (클릭 또는 끌어놓기)</span>',
                    null, { hint: true, multiple: true, style: 'padding:12px;',
                        pick: pickPath(ns + '_' + s.key, function (items) { var m = global[ns]; if (m && m.addFile) m.addFile(s.key, items); }) }) +
                fileListHtml(F.files, ns, s.key, slots) +
            '</div>';
        }).join('');
    }
    /* ===== 교육 기록 파일 — 올린 파일을 실제로 받아 두고, 이름을 누르면 내려받는다 (2026-11-24) =====
     * 교육 기록의 정본은 이 시스템이다 — 기록으로 남긴 파일(교육 첨부 · 서명부 · 출장 결과 보고서 · 부서 실시 교육 증빙)은
     * 다시 열 수 있어야 한다. 파일은 메모리에 두고, 1MB 이하는 이 브라우저 세션에도 남긴다(이행점검 제출 파일과 같은 방식).
     * 저장 레코드에는 이름 · 크기 · 파일 번호(fid)만 싣는다. 파일 번호가 없는 것은 예시 자료라 내려받을 파일이 없다 — 받은 척하지 않는다. */
    var FKEY = 'dy-edu-files-v1', FMEM = {}, KEEP_MAX = 1024 * 1024;
    function fstore() { try { return JSON.parse(global.sessionStorage.getItem(FKEY) || '{}'); } catch (e) { return {}; } }
    function keep(it) {
        var id = 'EF' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
        var f = it && it.file;
        if (f) {
            FMEM[id] = f;
            if (f.size <= KEEP_MAX && global.FileReader) {
                var r = new FileReader();
                r.onload = function () { try { var s = fstore(); s[id] = r.result; global.sessionStorage.setItem(FKEY, JSON.stringify(s)); } catch (e) { /* 용량 초과 — 메모리로만 */ } };
                r.readAsDataURL(f);
            }
        }
        return { name: it.name, size: it.size || null, fid: f ? id : '' };
    }
    function openFile(fid, name) {
        if (!fid) { V().toast('예시 자료라 내려받을 파일이 없습니다.'); return; }
        var f = FMEM[fid];
        if (f) { V().download(name || f.name, f); return; }
        var d = fstore()[fid];
        if (!d) { V().toast('이 브라우저에 파일이 남아 있지 않습니다 — 1MB가 넘는 파일은 다시 올려야 내려받을 수 있습니다.'); return; }
        fetch(d).then(function (r) { return r.blob(); }).then(function (b) { V().download(name || 'file', b); })
            .catch(function () { V().toast('파일을 열지 못했습니다.'); });
    }
    /* 파일 이름 링크 — 누르면 내려받는다. icon 은 «📎»(기본) · «📷» · «✍» */
    function fileLink(f, icon) {
        if (!f || !f.name) return '';
        return '<button type="button" class="edu-file-link" onclick="EDUFORM.openFile(\'' + q(f.fid || '') + '\',\'' + q(f.name) + '\')" title="' + q(f.name) + ' 내려받기">' +
            (icon == null ? '📎 ' : icon ? icon + ' ' : '') + esc(f.name) + '</button>';
    }
    function fileLinks(arr, icon) { return (arr || []).filter(function (f) { return f && f.name; }).map(function (f) { return fileLink(f, icon); }).join(' '); }
    /* 업로드 칸이 고른 파일을 받을 전역 경로 — DYV2.uploadDrop({pick}) 은 경로 문자열로 콜백을 찾는다 */
    var PICK = {};
    function pickPath(key, fn) { PICK[key] = fn; return 'EDUFORM.PICK.' + key; }
    function addFile(F, slotKey, items) {
        F.files = F.files || [];
        var key = slotKey || 'log', max = V().FILE_LIMITS.maxCount;
        (items || []).forEach(function (it) {
            if (F.files.length >= max) { V().toast('첨부는 최대 ' + max + '개까지 가능합니다.'); return; }
            var k = keep(it); k.slot = key; F.files.push(k);
        });
    }
    function delFile(F, i) { if (F.files) F.files.splice(i, 1); }

    /* ===== 참석자 등록부 — 실제 참석시간 (2026-11-13) =====
     * 집합교육의 인정시간은 등록부의 **사람별** 실제 참석시간이다(CLAUDE.md §4 · SCR-EDU-004 §6).
     * 대부분은 전원이 같은 시간이므로 «모두에게 같은 시간» 한 칸을 기본으로 두고(비우면 전 회차),
     * 일찍 나간 사람만 사람별 칸에 적는다(비우면 위 시간). 부서 등록(목록·상세)과 일괄 등록이 같은 블록을 쓴다.
     * 폼 객체 규약: H.actualHours(문자열|숫자, '' = 전 회차) · H.hoursBy{workerId: 문자열} · H.hoursOpen
     * 입력 id: eduf-h-all · eduf-h-<workerId> (동시에 열리는 모달은 1개라 겹치지 않는다) */
    function hoursBlockHtml(H, people, courseHours, ns) {
        H.hoursBy = H.hoursBy || {};
        var diff = people.filter(function (w) { var v = H.hoursBy[w.id]; return v != null && v !== ''; }).length;
        var all = H.actualHours == null ? '' : H.actualHours;
        return '<div class="edu-modal-row"><label class="form-label" for="eduf-h-all">실제 참석시간 — 모두에게 같은 시간</label>' +
            '<input type="number" class="form-input" id="eduf-h-all" min="0.1" max="' + courseHours + '" step="0.1" value="' + esc(all) + '" placeholder="전 회차 ' + courseHours + 'h" style="max-width:160px;">' +
            '<p class="file-hint" style="margin:4px 0 0;">비우면 전 회차 참석(' + courseHours + 'h)입니다. 교육 시간 ' + courseHours + 'h를 넘을 수 없습니다.</p>' +
            (people.length
                ? '<details style="margin-top:6px;"' + (H.hoursOpen ? ' open' : '') + ' ontoggle="' + ns + '.hoursOpen(this.open)">' +
                    '<summary style="cursor:pointer;font-size:var(--fs-13);">사람별로 다르게 적기 <span class="file-hint">(선택 ' + people.length + '명' + (diff ? ' · 따로 적은 ' + diff + '명' : '') + ')</span></summary>' +
                    '<p class="file-hint" style="margin:6px 0;">일찍 나가거나 늦게 온 사람만 적습니다. 비우면 위 시간을 씁니다.</p>' +
                    '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:var(--sp-1-5, 6px) var(--sp-3, 12px);">' +
                    people.map(function (w) {
                        var v = H.hoursBy[w.id];
                        return '<label style="display:flex;align-items:center;gap:6px;font-size:var(--fs-13);"><span style="flex:1;">' + esc(w.name) +
                            (w.deptLabel ? ' <span class="file-hint">' + esc(w.deptLabel) + '</span>' : '') + '</span>' +
                            '<input type="number" class="form-input" id="eduf-h-' + esc(w.id) + '" min="0.1" max="' + courseHours + '" step="0.1" value="' + esc(v == null ? '' : v) + '" placeholder="같은 시간" style="width:96px;" aria-label="' + esc(w.name) + ' 실제 참석시간"></label>';
                    }).join('') + '</div></details>'
                : '') +
            '</div>';
    }
    function captureHours(H) {
        var d = global.document;
        var a = d.getElementById('eduf-h-all');
        if (a) H.actualHours = a.value;
        H.hoursBy = H.hoursBy || {};
        Array.prototype.forEach.call(d.querySelectorAll('input[id^="eduf-h-"]'), function (el) {
            if (el.id === 'eduf-h-all') return;
            H.hoursBy[el.id.slice(7)] = el.value;
        });
    }
    /* 저장 값 — { ok, why, actualHours(숫자|null), hoursBy({id:숫자}) }. 공통값과 같은 사람별 값은 담지 않는다 */
    function hoursPayload(H, ids, courseHours) {
        var bad = function (v) { return !(+v > 0 && +v <= courseHours); };
        var all = (H.actualHours == null || H.actualHours === '') ? null : +H.actualHours;
        if (all != null && bad(all)) return { ok: false, why: '실제 참석시간은 0보다 크고 교육 시간(' + courseHours + 'h) 이하로 적습니다.' };
        var base = all == null ? courseHours : all, by = {}, n = 0;
        for (var i = 0; i < ids.length; i++) {
            var v = (H.hoursBy || {})[ids[i]];
            if (v == null || v === '') continue;
            if (bad(v)) return { ok: false, why: '사람별 실제 참석시간은 0보다 크고 교육 시간(' + courseHours + 'h) 이하로 적습니다.' };
            if (+v !== base) { by[ids[i]] = +v; n++; }
        }
        return { ok: true, actualHours: all, hoursBy: n ? by : null, exceptions: n };
    }
    /* 서명부는 한 파일이다 — 공용 안내(DYV2.fileHint)의 개수만 «1개»로 바꿔 쓴다(업로드 칸 모양은 그대로, §2) */
    function oneFile(html) { return String(html || '').replace(/(<b>최대<\/b> )\d+개/, function (m, p) { return p + '1개'; }); }

    /* ===== 부서 실시 교육(자체 · 채용시 · 기타)의 등록 줄 — 공문 대신 «누가 언제 올렸나» (2026-11-23) =====
     * 교육 공문은 걷었다(기획-안전보건교육-온나라공문제거-20261123-v1). 기록의 출처는 등록한 사람·날짜다.
     * 고치는 길은 «등록 취소 → 다시 등록» 하나 — 언제든, 그 부서 담당자만(D-1). 화면 셋이 이 한 곳을 쓴다. */
    var R = function () { return global.DYROLE; };
    function q(s) { return esc(s).replace(/'/g, '&#39;'); }
    var REFRESH = [];
    function registerRefresh(fn) { if (typeof fn === 'function' && REFRESH.indexOf(fn) === -1) REFRESH.push(fn); }
    function refresh() { REFRESH.forEach(function (fn) { try { fn(); } catch (e) {} }); }
    function regInfo(c) {
        var h = (c && c.history || []).filter(function (x) { return x.type === 'CREATE'; })[0];
        var by = (h && h.by) || (c && c.createdBy) || '';
        var at = (c && c.regAt) || (h && String(h.at || '').slice(0, 10)) || (c && c.date) || '';
        return { by: by, at: at };
    }
    function regLine(c) {
        var ri = regInfo(c);
        if (!ri.by && !ri.at) return '';
        var files = (c && c.files || []).concat(c && c.photos || []);
        return '<span class="file-hint">등록 ' + esc(ri.by || '') + (ri.at ? ' · ' + esc(String(ri.at).slice(5)) : '') + '</span>' +
            (files.length ? ' ' + fileLinks(files) : '');
    }
    /* 부서 실시 교육만 — 집합교육은 이 길로 지우지 않는다(DYEDU.cancelRun 도 같은 판정) */
    function canCancelRun(c) { return !!c && E().isDeptRun(c) && !c.imported && c.kind !== 'HIRE' && c.kind !== 'SUP_HIRE' && E().canActOwnDept(E().reportDeptOf(c)); }
    function runLine(c) {
        if (!c) return '';
        var cancel = canCancelRun(c)
            ? ' <button type="button" class="edu-cancel-link" onclick="EDUFORM.confirmCancelRun(\'' + q(E().batchOf(c)) + '\')">등록 취소</button>' : '';
        return regLine(c) + cancel;
    }
    function batchTitle(list) {
        var c = list[0] || {};
        var base = c.batchTitle || String(c.desc || '').replace(/\s·\s[^·]+$/, '');
        return base + (list.length > 1 ? ' (' + list.length + '건)' : '');
    }
    /* 등록 취소 — 묶음 전체(한 번 저장으로 생긴 교육 건) · 회수되는 이수시간·인원을 수로 밝힌다(§4 «CRUD 는 회수 경로까지») */
    function confirmCancelRun(batchId) {
        var list = E().batchCourses(batchId);
        if (!list.length) return;
        if (!E().isDeptRun(list[0])) { V().toast('집합교육은 교육 카드의 [삭제]로 지웁니다.'); return; }
        if (!canCancelRun(list[0])) { V().toast(E().ownDenyMsg(E().reportDeptOf(list[0]))); return; }
        var recList = E().records().filter(function (r) { return list.some(function (c) { return c.id === r.courseId; }); });
        var people = {}; recList.forEach(function (r) { people[r.workerId] = 1; });
        var hrs = Math.round(recList.reduce(function (n, r) { return n + (+r.hours || 0); }, 0) * 10) / 10;
        V().openModal('등록 취소',
            '<p style="font-size:var(--fs-13);margin:0 0 8px;"><b>' + esc(batchTitle(list)) + '</b></p>' +
            '<div class="check-notice">이 등록' + (list.length > 1 ? '(교육 ' + list.length + '건 — 한 번에 등록한 묶음)' : '') + '과 이수기록 <b>' + recList.length + '건</b>(' + Object.keys(people).length + '명 · 이수시간 합계 <b>' + hrs + 'h</b>)을 지웁니다. 그 사람들은 다시 미이수로 보입니다. 바른 내용으로 다시 등록하세요. 되돌릴 수 없습니다.</div>',
            '<button type="button" class="btn btn-secondary" onclick="DYV2.closeModal()">닫기</button>' +
            '<button type="button" class="btn btn-primary" onclick="EDUFORM.doCancelRun(\'' + q(batchId) + '\')">등록 취소</button>');
    }
    function doCancelRun(batchId) {
        var list = E().batchCourses(batchId);
        if (!list.length || !canCancelRun(list[0])) { V().closeModal(); return; }
        var c0 = list[0], recs = E().records().filter(function (r) { return list.some(function (c) { return c.id === r.courseId; }); });
        var r = E().cancelRun(batchId);
        if (r) E().logCancel({ by: global.DYROLE && global.DYROLE.actorLabel ? global.DYROLE.actorLabel() : '', deptId: E().reportDeptOf(c0), what: E().kindLabel(c0.kind) + ' 등록 취소',
            title: batchTitle(list), courses: r.courses, records: r.records, hours: Math.round(recs.reduce(function (n, x) { return n + (+x.hours || 0); }, 0) * 10) / 10 });
        V().closeModal();
        V().toast(r ? '등록을 취소했습니다 · 교육 ' + r.courses + '건 · 이수기록 ' + r.records + '건 회수' : '등록을 찾지 못했습니다.');
        refresh();
    }

    global.EDUFORM = {
        MAX_SESSIONS: MAX_SESSIONS, newSession: newSession, instructorNote: instructorNote, instructorAria: instructorAria,
        renderSessions: renderSessions, captureSessions: captureSessions,
        sessAdd: sessAdd, sessDel: sessDel, sessionPayload: sessionPayload, totalHours: totalHours,
        ATTACH_SLOTS: ATTACH_SLOTS,
        renderAttach: renderAttach, addFile: addFile, delFile: delFile,
        /* 교육 기록 파일 — 받아 두기 · 내려받기 · 이름 링크 (2026-11-24) */
        keep: keep, openFile: openFile, fileLink: fileLink, fileLinks: fileLinks, PICK: PICK, pickPath: pickPath,
        hoursBlockHtml: hoursBlockHtml, captureHours: captureHours, hoursPayload: hoursPayload, oneFile: oneFile,
        /* 부서 실시 교육 등록 줄 · 등록 취소 (2026-11-23) */
        regInfo: regInfo, regLine: regLine, runLine: runLine, canCancelRun: canCancelRun,
        confirmCancelRun: confirmCancelRun, doCancelRun: doCancelRun, registerRefresh: registerRefresh, refresh: refresh
    };
})(window);
