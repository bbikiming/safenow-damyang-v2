#!/usr/bin/env python3
"""점검표 문항 원문(JSON) → js/survey-templates.js (전역 DYSVT).

온라인 이행점검(sbm-survey)의 전달 양식이다. 문장·근거·주기를 손으로 고치지 않는다 —
양식이 바뀌면 docx 에서 JSON 을 다시 뽑고 이 스크립트를 다시 돌린다.
JSON 의 자기 집계(itemCount)와 실제 문항 수가 다르면 파일을 쓰지 않는다.
  python3 tools/build-survey-templates.py            쓰기
  python3 tools/build-survey-templates.py --check    대조만
"""
import json, os, sys, unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PLAN = os.path.join(ROOT, 'docs', 'planning')
NFC = lambda s: unicodedata.normalize('NFC', s)


def find(folder, name):
    for x in os.listdir(folder):
        if NFC(x) == name:
            return os.path.join(folder, x)
    sys.exit('찾지 못함: %s' % name)


src = find(find(PLAN, '반기점검표-주무관최종전달-20261201'), '점검표-문항-원문.json')
data = json.load(open(src, encoding='utf-8'))
ids = set()
for p in data['parts']:
    n = 0
    for s in p['sections']:
        if s['scale'] not in (['이행', '미이행', '해당없음'], ['양호', '보통', '미흡']):
            sys.exit('모르는 응답 방식: %s %s' % (p['code'], s['scale']))
        for it in s['items']:
            n += 1
            if it['id'] in ids:
                sys.exit('문항 id 중복: %s' % it['id'])
            ids.add(it['id'])
    if n != p['itemCount']:
        sys.exit('%s 문항 수 %d ≠ itemCount %d' % (p['code'], n, p['itemCount']))

out = os.path.join(ROOT, 'js', 'survey-templates.js')
text = ('/* =====================================================================\n'
        '   survey-templates.js · 온라인 이행점검 전달 양식 (전역 DYSVT) — 생성물\n'
        '   원본: docs/planning/반기점검표-주무관최종전달-20261201/점검표-문항-원문.json\n'
        '   손으로 고치지 않는다 — tools/build-survey-templates.py 로 다시 만든다.\n'
        '   ===================================================================== */\n'
        'window.DYSVT = ' + json.dumps(data, ensure_ascii=False, indent=1) + ';\n')
if '--check' in sys.argv:
    ok = os.path.exists(out) and open(out, encoding='utf-8').read() == text
    print('일치' if ok else '원본과 다름'); sys.exit(0 if ok else 1)
open(out, 'w', encoding='utf-8').write(text)
print('js/survey-templates.js — 서식 %d · 문항 %d' % (len(data['parts']), len(ids)))
