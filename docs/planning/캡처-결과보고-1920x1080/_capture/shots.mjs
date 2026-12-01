// 결과보고(약식) 덱 캡처 — 현재 예시 데이터(2026-11 운영 예시) 그대로, 데이터 주입 없음.
// 실행: (프로토타입 루트에서 demo 서버 8785 기동 후)
//   node docs/planning/캡처-결과보고-1920x1080/_capture/shoot.mjs docs/planning/캡처-결과보고-1920x1080/_capture/shots.mjs docs/planning/캡처-결과보고-1920x1080
const B = 'http://localhost:8785/';
const as = role => `
  localStorage.setItem('dy-skin','ops');
  localStorage.setItem('dy-role-sim-v1','${role}');
  try { Object.keys((window.DYLAW && DYLAW.MAP) || {}).forEach(k => localStorage.setItem('dy-help-seen:' + k, '1')); } catch (e) {}
  ['index','my-work','sbm-policy','sbm-comply','sbm-contract','rsk-list','rsk-occ','edu-reg','edu-status','edu-workers','sbm-workenv','sbm-health',
   'opn-voice','evl-eval','bgt-main','cmp-status','cmp-docs','fac-list','stats','admin-integration','admin-law'].forEach(k => localStorage.setItem('dy-help-seen:' + k, '1'));`;
const P = (name, role, path, extra = {}) => ({ name, pre: as(role), preUrl: B + 'index.html', url: B + path, wait: 1200, ...extra });

export default [
  P('S14-01-대시보드(군수)', 'mayor', 'index.html'),
  P('S14-02-내할일(부서담당자)', 'wat', 'my-work.html'),
  P('S12-03-전체메뉴', 'staff', 'index.html', { after: `DYLayout.openSitemap();` }),
  P('S15-04-경영방침', 'staff', 'menu.html?m=policy', { wait: 3000 }),
  P('S15-05-이행점검', 'staff', 'menu.html?m=comply&period=2026-H1', { wait: 2000 }),
  P('S15-06-도급관리', 'staff', 'menu.html?m=contract'),
  P('S16-07-정기위험성평가', 'staff', 'rsk-list.html?year=2025', { wait: 2000 }),
  P('S16-08-수시위험성평가', 'staff', 'rsk-occ.html'),
  P('S17-09-정기교육', 'staff', 'edu-reg.html'),
  P('S17-10-교육이수현황', 'staff', 'edu-status.html'),
  P('S17-11-현업근로자명단', 'staff', 'edu-workers.html'),
  P('S18-12-작업환경측정', 'staff', 'work-env.html'),
  P('S18-13-건강검진', 'staff', 'health-exam.html'),
  P('S18-14-의견청취', 'staff', 'menu.html?m=opinion&sub=voice'),
  P('S18-15-인력평가', 'staff', 'evl-eval.html'),
  P('S18-16-예산총괄표', 'staff', 'bgt-main.html'),
  P('S19-17-이행관리', 'staff', 'cmp-status.html'),
  P('S19-18-문서목록', 'staff', 'cmp-docs.html'),
  P('S20-19-시설물대장', 'staff', 'fac-list.html'),
  P('S20-20-현황통계', 'staff', 'stats.html'),
  P('S21-21-연계관리', 'staff', 'admin-integration.html'),
  P('S22-22-법령관리', 'staff', 'admin-law.html'),
  P('S22-23-법령근거펼침', 'staff', 'rsk-list.html?year=2025', { after: `const c = document.querySelector('.law-basis-chip'); if (c) { c.click(); } return c ? 'chip' : 'no chip';` }),
];
