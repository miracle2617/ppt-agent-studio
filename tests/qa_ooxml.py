#!/usr/bin/env python3
"""SNAPDECK STUDIO — PPTX 실물 검증 (ZIP 무결성 + ISO/IEC 29500 XSD + OPC + 도형 감사 + python-pptx 교차 열기).

  1) ZIP crc 무결성
  2) 모든 XML 파트의 XSD 유효성 (pml · dml-main · dml-chart · sml(임베디드 워크북) · OPC)
  3) [Content_Types]·rels 정합성, rId 중복·누락
  4) 슬라이드 도형 감사:
     - 모든 도형·그래픽프레임이 슬라이드 경계(13.333in × 7.5in) 안에 있는지
     - 텍스트가 있는 도형/표/차트끼리 서로 겹치지 않는지
     - 슬라이드 안 도형 id 중복이 없는지
     - 빈 텍스트상자(a:p 없음) 없는지
  5) python-pptx 로 교차 열기 — 슬라이드 수, 텍스트·표·차트 네이티브 객체 수 확인
  6) 발표자 노트 — ppt/notesSlides/notesSlideN.xml 이 슬라이드마다 있고,
     python-pptx slide.notes_slide.notes_text_frame.text 로 노트·지침이 실제 읽히는지 확인

사용: python3 tests/qa_ooxml.py [파일들...]   (없으면 tests/out/pptx/*.pptx)
종료코드 0 = 위반 0건
"""
import glob
import os
import posixpath
import re
import sys
import zipfile

from lxml import etree

HERE = os.path.dirname(os.path.abspath(__file__))
SCHEMA = os.path.join(HERE, 'ooxml-schema')
ISO = os.path.join(SCHEMA, 'ISO-IEC29500-4_2016')
OPC = os.path.join(SCHEMA, 'ECMA-376-2_2021')
OUT_DIR = os.path.join(HERE, 'out', 'pptx')

NS = {
    'a': 'http://schemas.openxmlformats.org/drawingml/2006/main',
    'p': 'http://schemas.openxmlformats.org/presentationml/2006/main',
    'c': 'http://schemas.openxmlformats.org/drawingml/2006/chart',
    's': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main',
    'ep': 'http://schemas.openxmlformats.org/officeDocument/2006/extended-properties',
    'cp': 'http://schemas.openxmlformats.org/package/2006/metadata/core-properties',
    'ct': 'http://schemas.openxmlformats.org/package/2006/content-types',
    'pr': 'http://schemas.openxmlformats.org/package/2006/relationships',
}
EMU = 914400
SW = int(13.333 * EMU)
SH = int(7.5 * EMU)

_cache = {}


def schema(path):
    if path not in _cache:
        _cache[path] = etree.XMLSchema(etree.parse(path))
    return _cache[path]


def schema_for(root):
    ns = etree.QName(root).namespace or ''
    if ns == NS['p']:
        return os.path.join(ISO, 'pml.xsd')
    if ns == NS['a']:
        return os.path.join(ISO, 'dml-main.xsd')
    if ns == NS['c']:
        return os.path.join(ISO, 'dml-chart.xsd')
    if ns == NS['s']:
        return os.path.join(ISO, 'sml.xsd')
    if ns == NS['ep']:
        return os.path.join(ISO, 'shared-documentPropertiesExtended.xsd')
    if ns == NS['cp']:
        return os.path.join(OPC, 'opc-coreProperties.xsd')
    if ns == NS['ct']:
        return os.path.join(OPC, 'opc-contentTypes.xsd')
    if ns == NS['pr']:
        return os.path.join(OPC, 'opc-relationships.xsd')
    return None


def resolve(part, target):
    if target.startswith('/'):
        return target.lstrip('/')
    return posixpath.normpath(posixpath.join(posixpath.dirname(part), target))


FOREIGN = (
    'http://schemas.microsoft.com/office/word/2010/wordml',
    'http://schemas.microsoft.com/office/word/2012/wordml',
    'http://schemas.microsoft.com/office/drawing/2014/chartex',
    'http://schemas.microsoft.com/office/drawing/2010/main',
)


def mc_prepare(root):
    for el in list(root.iter()):
        for name in list(el.attrib):
            if name.startswith('{http://schemas.openxmlformats.org/markup-compatibility/2006}'):
                del el.attrib[name]
        ns = etree.QName(el).namespace
        if ns in FOREIGN:
            parent = el.getparent()
            if parent is not None:
                parent.remove(el)
    return root


def shape_box(el):
    """p:sp / p:graphicFrame 의 (x, y, cx, cy) EMU"""
    xfrm = el.find('./p:spPr/a:xfrm', NS)
    if xfrm is None:
        xfrm = el.find('./p:xfrm', NS)
    if xfrm is None:
        xfrm = el.find('./p:grpSpPr/a:xfrm', NS)
    if xfrm is None:
        return None
    off, ext = xfrm.find('a:off', NS), xfrm.find('a:ext', NS)
    if off is None or ext is None:
        return None
    return int(off.get('x')), int(off.get('y')), int(ext.get('cx')), int(ext.get('cy'))


def has_text(el):
    if el.tag.endswith('}graphicFrame'):
        return True  # 표·차트
    tb = el.find('./p:txBody', NS)
    if tb is None:
        return False
    return any((t.text or '').strip() for t in tb.iter('{%s}t' % NS['a']))


def audit_slide(data, name, part):
    issues = []
    stats = {'shapes': 0, 'text': 0, 'tables': 0, 'charts': 0}
    root = etree.fromstring(data)
    sp_tree = root.find('.//p:cSld/p:spTree', NS)
    if sp_tree is None:
        return ['%s: %s spTree 없음' % (name, part)], stats
    ids = []
    content = []
    for el in sp_tree:
        local = etree.QName(el).localname
        if local not in ('sp', 'graphicFrame', 'pic', 'grpSp', 'cxnSp'):
            continue
        stats['shapes'] += 1
        c = el.find('.//p:cNvPr', NS)
        if c is not None and c.get('id') not in ('', None, '1'):
            cid = c.get('id')
            if cid in ids:
                issues.append('%s: %s 도형 id 중복 %s' % (name, part, cid))
            ids.append(cid)
        box = shape_box(el)
        if box is None:
            continue
        x, y, w, h = box
        if x < -1 or y < -1 or x + w > SW + 1 or y + h > SH + 1:
            issues.append('%s: %s 경계 이탈 (%.2f, %.2f, %.2f×%.2f in)' % (name, part, x / EMU, y / EMU, w / EMU, h / EMU))
        if local == 'graphicFrame':
            if el.find('.//a:tbl', NS) is not None:
                stats['tables'] += 1
            if el.find('.//c:chart', NS) is not None:
                stats['charts'] += 1
        if has_text(el):
            if local == 'sp':
                stats['text'] += 1
                bodies = el.findall('./p:txBody', NS)
                for body in bodies:
                    if body.findall('./a:p', NS) == []:
                        issues.append('%s: %s 빈 텍스트상자(a:p 없음)' % (name, part))
            content.append((local, box, c.get('name') if c is not None else ''))
    # 텍스트·표·차트 콘텐츠 서로 겹침 검사 (장식 도형 제외)
    eps = int(0.02 * EMU)
    for i in range(len(content)):
        for j in range(i + 1, len(content)):
            la, a, na = content[i]
            lb, b, nb = content[j]
            ax, ay, aw, ah = a
            bx, by, bw, bh = b
            if ax + eps < bx + bw and bx + eps < ax + aw and ay + eps < by + bh and by + eps < ay + ah:
                issues.append('%s: %s 콘텐츠 겹침 "%s" ↔ "%s" (%.2f,%.2f vs %.2f,%.2f in)' % (
                    name, part, na, nb, ax / EMU, ay / EMU, bx / EMU, by / EMU))
    return issues, stats


def validate(path):
    issues = []
    name = os.path.basename(path)
    if not zipfile.is_zipfile(path):
        return ['%s: ZIP 파일이 아닙니다' % name], {}
    with zipfile.ZipFile(path) as z:
        bad = z.testzip()
        if bad:
            issues.append('%s: ZIP CRC 손상 — %s' % (name, bad))
        parts = {n: z.read(n) for n in z.namelist() if not n.endswith('/')}

    ct = parts.get('[Content_Types].xml')
    if ct is None:
        return ['%s: [Content_Types].xml 없음' % name], {}
    try:
        ct_root = etree.fromstring(ct)
    except Exception as e:
        return ['%s: [Content_Types].xml 파싱 실패 %s' % (name, e)], {}
    if not schema(os.path.join(OPC, 'opc-contentTypes.xsd')).validate(ct_root):
        for err in list(schema(os.path.join(OPC, 'opc-contentTypes.xsd')).error_log)[:3]:
            issues.append('%s: [Content_Types] %s' % (name, err.message[:150]))
    defaults, overrides = set(), set()
    for el in ct_root:
        tag = etree.QName(el).localname
        if tag == 'Default':
            defaults.add((el.get('Extension') or '').lower())
        elif tag == 'Override':
            overrides.add((el.get('PartName') or '').lstrip('/'))
    for part in parts:
        if part == '[Content_Types].xml':
            continue
        ext = part.rsplit('.', 1)[-1].lower() if '.' in part else ''
        if part not in overrides and ext not in defaults:
            issues.append('%s: 형식 미등록 파트 %s' % (name, part))

    # XSD
    for part in sorted(parts):
        if not part.endswith('.xml'):
            continue
        try:
            root = etree.fromstring(parts[part])
        except Exception as e:
            issues.append('%s: %s XML 파싱 실패 %s' % (name, part, e))
            continue
        sch_path = schema_for(root)
        if not sch_path:
            continue
        root = mc_prepare(root)
        sch = schema(sch_path)
        if not sch.validate(root):
            for err in list(sch.error_log)[:3]:
                issues.append('%s: %s — %s' % (name, part, err.message[:170]))

    # rels
    for part in sorted(parts):
        if not part.endswith('.rels'):
            continue
        try:
            root = etree.fromstring(parts[part])
        except Exception as e:
            issues.append('%s: %s 파싱 실패 %s' % (name, part, e))
            continue
        if not schema(os.path.join(OPC, 'opc-relationships.xsd')).validate(root):
            issues.append('%s: %s rels 스키마 위반' % (name, part))
        d, f = posixpath.split(part)
        src = posixpath.join(posixpath.dirname(d), f[:-5]) if d.endswith('_rels') else ''
        ids = [r.get('Id') for r in root]
        for rid in set(ids):
            if ids.count(rid) > 1:
                issues.append('%s: %s rId 중복 %s' % (name, part, rid))
        for rel in root:
            if rel.get('TargetMode') == 'External':
                continue
            target = resolve(src, rel.get('Target') or '')
            if target and target not in parts:
                issues.append('%s: %s → 없는 파트 %s' % (name, part, target))

    # 슬라이드 감사
    totals = {'slides': 0, 'shapes': 0, 'text': 0, 'tables': 0, 'charts': 0, 'charts_xml': 0, 'media_xlsx': 0, 'notes_slides': 0, 'pptx_notes': 0}
    for part in sorted(parts):
        if re.match(r'ppt/slides/slide\d+\.xml$', part):
            iss, st = audit_slide(parts[part], name, part)
            issues.extend(iss)
            totals['slides'] += 1
            for k in ('shapes', 'text', 'tables', 'charts'):
                totals[k] += st[k]
        if re.match(r'ppt/charts/chart\d+\.xml$', part):
            totals['charts_xml'] += 1
        if re.match(r'ppt/embeddings/.*\.xlsx$', part):
            totals['media_xlsx'] += 1
        if re.match(r'ppt/notesSlides/notesSlide\d+\.xml$', part):
            totals['notes_slides'] += 1

    # python-pptx 교차 열기
    try:
        from pptx import Presentation
        prs = Presentation(path)
        totals['pptx_slides'] = len(prs.slides)
        pptx_tables = pptx_charts = pptx_text = 0
        for sl in prs.slides:
            for sh in sl.shapes:
                if sh.has_table:
                    pptx_tables += 1
                if getattr(sh, 'has_chart', False):
                    pptx_charts += 1
                if sh.has_text_frame and sh.text_frame.text.strip():
                    pptx_text += 1
        totals['pptx_tables'] = pptx_tables
        totals['pptx_charts'] = pptx_charts
        totals['pptx_text_shapes'] = pptx_text
        if len(prs.slides) != totals['slides']:
            issues.append('%s: python-pptx 슬라이드 수 불일치 %d != %d' % (name, len(prs.slides), totals['slides']))
        if pptx_tables != totals['tables']:
            issues.append('%s: python-pptx 표 수 불일치 %d != %d' % (name, pptx_tables, totals['tables']))
        if pptx_charts != totals['charts']:
            issues.append('%s: python-pptx 차트 수 불일치 %d != %d' % (name, pptx_charts, totals['charts']))
        # 발표자 노트: 모든 슬라이드에서 python-pptx 로 노트·지침 텍스트가 읽혀야 한다
        pptx_notes = 0
        note_bad = []
        for idx in range(len(prs.slides)):
            try:
                sl = prs.slides[idx]
                ntf = sl.notes_slide.notes_text_frame
                ntxt = (ntf.text or '').strip() if ntf is not None else ''
            except Exception as e:
                ntxt = ''
            if ntxt and '발표자 노트' in ntxt and len(ntxt) >= 30:
                if '발표 지침' not in ntxt:
                    note_bad.append(idx + 1)
                pptx_notes += 1
            else:
                note_bad.append(idx + 1)
        totals['pptx_notes'] = pptx_notes
        if totals['notes_slides'] < totals['slides']:
            issues.append('%s: notesSlide 파트 부족 %d < 슬라이드 %d' % (name, totals['notes_slides'], totals['slides']))
        if pptx_notes != totals['slides']:
            issues.append('%s: python-pptx 발표자 노트 누락 %d/%d (슬라이드 %s)' % (name, pptx_notes, totals['slides'], note_bad[:8]))
        elif note_bad:
            issues.append('%s: 발표 지침 문단 누락 %s' % (name, note_bad[:8]))
    except Exception as e:
        issues.append('%s: python-pptx 열기 실패 — %s: %s' % (name, type(e).__name__, str(e)[:160]))

    return issues, totals


def main():
    files = sys.argv[1:]
    if not files:
        files = sorted(glob.glob(os.path.join(OUT_DIR, '*.pptx')))
    if not files:
        print('검증할 .pptx 가 없습니다. 먼저 tests/export_pptx.py 를 실행하세요.')
        return 2
    total = failed = 0
    for f in files:
        issues, totals = validate(f)
        total += 1
        status = 'OK · 위반 0' if not issues else '위반 %d' % len(issues)
        info = ''
        if totals:
            info = ' | 슬라이드 %d · 도형 %d · 텍스트 %d · 표 %d · 차트 %d · 임베디드 xlsx %d · 발표자 노트 %d/%d · python-pptx 열기 OK' % (
                totals.get('slides', 0), totals.get('shapes', 0), totals.get('text', 0),
                totals.get('tables', 0), totals.get('charts', 0), totals.get('media_xlsx', 0),
                totals.get('pptx_notes', 0), totals.get('slides', 0))
        print('%-46s %7.1f KB  %s%s' % (os.path.basename(f), os.path.getsize(f) / 1024, status, info))
        for i in issues[:10]:
            print('   -', i)
        if issues:
            failed += 1
    print('\n검사 %d개 · 위반 파일 %d개 · 총 위반 %s' % (total, failed, '0건' if failed == 0 else '있음'))
    return 0 if failed == 0 else 1


if __name__ == '__main__':
    sys.exit(main())
