"""
promote_submission.py
Bridge a verified self-enrolment submission into the registry — the codified
version of the manual steps used for the first self-enrolment (Harry Street).

Given a submission_id, it reads the public Submissions CSV, maps the (now
site-verified) enrolment answers into the registry's canonical input fields,
assigns a garden_id, and writes:
  - data/private/coords.json   (precise coords + address — PII, git-ignored)
  - data/<slug>.json           (canonical record; band-derived values flagged)
  - data/registry.json         (new entry; sync recomputes derived fields)
  - gardens/<slug>/index.html  (profile page from the template)

then runs sync_registry.py so the EVC/ecological-context/score are resolved.

Guardrails:
  - Refuses unless review_status == 'verified' (use --allow-provisional to
    register a provisional/self-reported entry instead).
  - Refuses if consent_record is not TRUE, or if consent_public_score is not
    TRUE (score would be public) unless --no-public-score.
  - Never writes steward email / street address into the public repo.

The ramp answers are POINTS per question, not raw figures, so several canonical
values are mid-band approximations — every approximated field is listed in the
record's `notes` as TO CONFIRM. Confirm against the site visit before relying
on the score.

Usage:
  python scripts/promote_submission.py SUB-... --suburb Thornbury
  python scripts/promote_submission.py SUB-... --check          # dry run
  python scripts/promote_submission.py --self-test              # verify mapping
"""

import json
import hashlib
import os
import re
import subprocess
import sys
import time
import urllib.parse
import urllib.request

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REGISTRY = os.path.join(REPO_ROOT, 'data', 'registry.json')
COORDS = os.path.join(REPO_ROOT, 'data', 'private', 'coords.json')
GARDENS_DIR = os.path.join(REPO_ROOT, 'gardens')
PROFILE_TEMPLATE = os.path.join(GARDENS_DIR, 'g-95a9948e6de3', 'index.html')

PROV_CSV = (
    'https://docs.google.com/spreadsheets/d/e/'
    '2PACX-1vS-v90MASzlma0rqxLApLTlMqi1NVHXgfg8AmKy80yXOlogICKA-JGSDxrS_'
    'EqnWSCb_QziixcPJHlW/pub?gid=0&single=true&output=csv'
)

C = {  # column indices, mirror Code.gs appendRow
    'timestamp': 0, 'submission_id': 1, 'steward_name': 2, 'steward_email': 3,
    'garden_address': 4, 'bio_q1': 5, 'bio_q2': 6, 'bio_q3': 7, 'bio_q4': 8,
    'soil_q1': 9, 'soil_q2': 10, 'soil_q3': 11, 'hab_q1': 12, 'hab_q2': 13,
    'hab_q3': 14, 'conn_q1': 15, 'evid_q1': 16, 'score': 17, 'tier': 18,
    'consent_record': 19, 'consent_public_score': 20, 'review_status': 23,
    'published_garden_id': 25, 'evc_code': 26, 'evc_name': 27, 'country': 28,
    'region': 29, 'garden_name': 30, 'garden_suburb': 31, 'garden_lat': 32,
    'garden_lng': 33, 'area_sqm': 38,
    # Additive AQ/AR (29 Nov 2026): needs the Apps Script change in
    # docs/establishment-and-measurement.md. Blank on older rows.
    'planting_stage': 42, 'planted_month': 43,
    # Additive AU..BD (1 Dec 2026): designer-attested enrolment. Blank on older rows.
    'enroller_role': 46, 'designer_practice': 47, 'designer_slug': 48,
    'designer_attested': 51, 'works_completed': 52, 'owner_consent': 53,
    'owner_consent_at': 54,
}

# From this date the ramp asks soil and water as counts of five field checks
# (docs/establishment-and-measurement.md). Only soil 5 points changed meaning.
RAMP_FIELD_CHECKS_FROM = '2026-11-29'
SOIL_CHECK_KEYS = ('drainage', 'crumb', 'life', 'mulch_breaking_down', 'roots')
WATER_CHECK_KEYS = ('no_runoff', 'hard_surface_directed', 'basin_empties_24h',
                    'covered_90pct', 'no_summer_watering_4wk')


# ---- ramp answer (points) -> canonical field mapping ------------------------
# Point values come from the ramp option tables in
# docs/self-enrolment-ramp-prototype.html. Where an answer is a band, we take
# the mid-band; where it is a multi-select the decomposition is best-effort.

def map_answers(a, field_checks=False):
    """a: dict of the 12 integer point values. Returns canonical sub-blocks.
    field_checks: submission made on/after RAMP_FIELD_CHECKS_FROM, where soil and
    water are counts of five checks (points 0/2/3/5/6/8 and 0/1/3/4/6/7)."""
    g = a.get
    indi = {0: 0, 2: 3, 4: 8, 6: 15, 8: 24, 10: 30}.get(g('bio_q1', 0), 0)
    canopy = {0: 2, 1: 10, 2: 20, 4: 40, 5: 60}.get(g('bio_q4', 0), 0)
    if field_checks:
        soil = {0: 0, 2: 1, 3: 2, 5: 3, 6: 4, 8: 5}.get(g('soil_q1', 0), 0)
        water = {0: 0, 1: 1, 3: 2, 4: 3, 6: 4, 7: 5}.get(g('soil_q2', 0), 0)
    else:
        soil = {2: 1, 3: 2, 5: 4, 8: 5}.get(g('soil_q1', 0), 0)
        water = {1: 1, 3: 2, 6: 4, 7: 5}.get(g('soil_q2', 0), 0)
    nodes = {0: 0, 2: 2, 4: 3, 6: 5}.get(g('hab_q1', 0), 0)
    swf = g('soil_q3', 0)
    hf = g('hab_q2', 0)
    park = g('conn_q1', 0)

    biodiversity = {
        'indigenous_species_current': indi,
        'indigenous_dominant': g('bio_q2', 0) >= 4,
        'structural_layers_current': min(g('bio_q3', 0), 5),
        'canopy_cover_pct_current': canopy,
    }
    soil_water = {
        'soil_health_score': soil,
        'water_function_score': water,
        'has_rainwater_system': swf >= 2,
        'has_moisture_basin': swf >= 4,
        'has_swale': swf in (1, 3, 5),
        'mulch_depth_mm': 75 if g('soil_q1', 0) >= 5 else 0,
    }
    habitat = {
        'habitat_nodes': nodes,
        'has_embedded_logs': hf >= 10 or hf == 3 or hf >= 6,
        'has_rock_refuges': hf >= 10 or hf == 2 or hf >= 5,
        'has_water_feature': hf >= 10 or hf >= 6,
        'has_nest_boxes': hf >= 10 or hf == 2 or hf in (4, 7, 9),
    }
    connectivity = {
        'adjacent_park': park >= 2,
        'park_distance_m': {2: 300, 4: 150, 6: 50}.get(park, 0),
    }
    return biodiversity, soil_water, habitat, connectivity


def self_test():
    # Harry Street's verified answers must reproduce the committed canonical values.
    a = {'bio_q1': 4, 'bio_q2': 4, 'bio_q3': 4, 'bio_q4': 2, 'soil_q1': 8,
         'soil_q2': 7, 'soil_q3': 0, 'hab_q1': 4, 'hab_q2': 10, 'hab_q3': 2,
         'conn_q1': 0, 'evid_q1': 2}
    bio, sw, hab, conn = map_answers(a)
    assert bio['indigenous_species_current'] == 8, bio
    assert bio['indigenous_dominant'] is True
    assert bio['structural_layers_current'] == 4
    assert bio['canopy_cover_pct_current'] == 20
    assert sw['soil_health_score'] == 5 and sw['water_function_score'] == 5
    assert not any([sw['has_rainwater_system'], sw['has_moisture_basin'], sw['has_swale']])
    assert sw['mulch_depth_mm'] == 75
    assert hab['habitat_nodes'] == 3
    assert all([hab['has_embedded_logs'], hab['has_rock_refuges'],
                hab['has_water_feature'], hab['has_nest_boxes']])
    assert conn['adjacent_park'] is False
    # Field-check era: 3 of 5 soil checks (5 pts) is soil 3, not the old 4.
    _, sw2, _, _ = map_answers(dict(a, soil_q1=5, soil_q2=4), field_checks=True)
    assert sw2['soil_health_score'] == 3 and sw2['water_function_score'] == 3, sw2
    est = build_establishment({'stage': 'newly_planted', 'planted_date': '2026-11',
                               'plants_planted': 40, 'area_sqm': 10,
                               'soil_checks': dict.fromkeys(SOIL_CHECK_KEYS, True)}, '2026-11-29')
    assert est['newly_planted'] and est['density_per_sqm'] == 4.0, est
    assert est['observations'][0]['type'] == 'baseline'
    print('self-test OK — Harry Street answers reproduce committed canonical values; '
          'field-check mapping and establishment baseline OK.')


# ---- helpers ----------------------------------------------------------------

def fetch_row(submission_id):
    import csv
    import io
    # ER_SUBMISSIONS_CSV: a local export of the Submissions sheet (keep it under
    # data/private/, it holds steward PII) for shells that cannot reach Google.
    local = os.environ.get('ER_SUBMISSIONS_CSV', '').strip()
    if local:
        with open(local, newline='', encoding='utf-8-sig') as f:
            rows = list(csv.reader(f))
    else:
        req = urllib.request.Request(PROV_CSV, headers={'User-Agent': 'promote/1.0',
                                                        'Cache-Control': 'no-cache'})
        with urllib.request.urlopen(req, timeout=60) as resp:
            rows = list(csv.reader(io.StringIO(resp.read().decode('utf-8'))))
    for row in rows[1:]:
        if len(row) > C['submission_id'] and row[C['submission_id']].strip() == submission_id:
            return row
    return None


def cell(row, key):
    i = C[key]
    return row[i].strip() if i < len(row) and row[i] else ''


def geocode(address, suburb, region):
    q = ', '.join(x for x in [address, suburb, region, 'Australia'] if x)
    url = 'https://nominatim.openstreetmap.org/search?format=json&limit=1&q=' + \
        urllib.parse.quote(q)
    req = urllib.request.Request(url, headers={
        'User-Agent': 'gardener-and-son-registry/1.0 (hello@gardenerandson.com)'})
    with urllib.request.urlopen(req, timeout=25) as resp:
        data = json.loads(resp.read())
    if not data:
        return None
    return float(data[0]['lat']), float(data[0]['lon'])


def slugify(name):
    return re.sub(r'[^a-z0-9]', '', name.lower())


def name3(street):
    letters = re.sub(r'[^A-Za-z]', '', street.split()[0] if street else '')
    return (letters[:3] or 'GDN').upper()


def make_garden_id(suburb, street, existing, state):
    loc = re.sub(r'[^A-Za-z]', '', suburb)[:3].upper() or state
    nm = name3(street)
    n = 1
    while True:
        gid = 'ER-AU-%s-%s-%s-%03d' % (state, loc, nm, n)
        if gid not in existing:
            return gid
        n += 1


def build_profile(slug, garden_id, data_file, check_only, garden_name=''):
    dest_dir = os.path.join(GARDENS_DIR, slug)
    dest = os.path.join(dest_dir, 'index.html')
    if check_only:
        return dest
    os.makedirs(dest_dir, exist_ok=True)
    with open(PROFILE_TEMPLATE) as f:
        html = f.read()
    html = re.sub(r'<title>Ecological Registry - [^<]*</title>',
                  '<title>Ecological Registry - %s</title>' % (garden_name or slug.title()), html, count=1)
    html = re.sub(r"var _GARDEN_ID  = '[^']*';", "var _GARDEN_ID  = '%s';" % garden_id, html)
    html = re.sub(r"var _staticJson = '[^']*';", "var _staticJson = '/%s';" % data_file, html)
    html = html.replace('/data/montalbert.json', '/' + data_file)
    with open(dest, 'w') as f:
        f.write(html)
    return dest



# ---- reviewer assessment (one file drives the whole verification) ------------
# See docs/verification-runbook.md and docs/templates/assessment.example.json.
# The assessment replaces ramp-band guesses with what the reviewer actually saw,
# records which photo supports which input, and generates the private outputs
# (sheet note, private field note bundle, steward email paragraph) in one pass.

FIELD_RECORDS_URL = ('https://script.google.com/macros/s/'
                     'AKfycbwGIau58khBRKYgq5SYwu0QjCWPa5h2dKyz4nPoeU9YMKlPN5BRXUz0LmzF7jZrqrRC/exec')
EXCLUDED_PARK_TYPES = ('sports_ground', 'oval')
METHODS = {
    'photo': ('photo_verified', 'Photo Verified',
              'Gardener & Son (remote review of steward photographs)'),
    'site_visit': ('gardener_and_son_verified', 'G&S Verified', 'Gardener & Son'),
}
STATE_NAMES = {'VIC': 'Victoria', 'NSW': 'New South Wales', 'QLD': 'Queensland',
               'WA': 'Western Australia', 'SA': 'South Australia', 'TAS': 'Tasmania',
               'NT': 'Northern Territory', 'ACT': 'Australian Capital Territory'}


def read_species_file(path):
    """Distinct species names from a .csv/.txt (first column or a 'species'
    column) or .xlsx (first sheet, same rule). Blank and 'unknown' rows skipped."""
    rows = []
    if path.lower().endswith('.xlsx'):
        import openpyxl
        ws = openpyxl.load_workbook(path, read_only=True, data_only=True).worksheets[0]
        rows = [[('' if c is None else str(c)) for c in r] for r in ws.iter_rows(values_only=True)]
    else:
        import csv
        with open(path, newline='', encoding='utf-8-sig') as f:
            rows = list(csv.reader(f))
    if not rows:
        return []
    header = [h.strip().lower() for h in rows[0]]
    col = next((i for i, h in enumerate(header) if 'species' in h or h in ('name', 'botanical name')), None)
    body = rows[1:] if col is not None else rows
    col = col or 0
    return [r[col].strip() for r in body if len(r) > col and r[col].strip()]


def clean_species(names):
    out, seen = [], set()
    for n in names:
        key = ' '.join(n.split()).lower()
        if not key or key.startswith('unknown') or key in seen:
            continue
        seen.add(key)
        out.append(' '.join(n.split()))
    return out


def set_path(record, dotted, value):
    node = record
    parts = dotted.split('.')
    for k in parts[:-1]:
        node = node.setdefault(k, {})
    node[parts[-1]] = value


def get_path(record, dotted):
    node = record
    for k in dotted.split('.'):
        if not isinstance(node, dict) or k not in node:
            return None
        node = node[k]
    return node


def load_assessment(path):
    with open(path) as f:
        a = json.load(f)
    if a.get('method') not in METHODS:
        sys.exit('assessment.method must be one of %s' % ', '.join(METHODS))
    if a.get('species_list_file'):
        f = a['species_list_file']
        f = f if os.path.isabs(f) else os.path.join(os.path.dirname(os.path.abspath(path)), f)
        a['species_list'] = read_species_file(f)
    a['species_list'] = clean_species(a.get('species_list') or [])
    for ph in a.get('photos') or []:
        for key in ph.get('supports') or []:
            if '.' not in key:
                sys.exit('photo %s: supports entry %r must be a dotted input path' % (ph.get('file'), key))
    return a


def build_establishment(p, date):
    """Establishment block from an assessment's `planting` section (or the ramp's
    planting stage). Baseline observation only; later visits append."""
    soil = {k: (p.get('soil_checks') or {}).get(k) for k in SOIL_CHECK_KEYS}
    water = {k: (p.get('water_checks') or {}).get(k) for k in WATER_CHECK_KEYS}
    planted, area = p.get('plants_planted'), p.get('area_sqm')
    return {
        'stage': p.get('stage', ''),
        'newly_planted': p.get('stage') in ('newly_planted', 'mixed'),
        'planted_date': p.get('planted_date', ''),
        'area_sqm': area,
        'plants_planted': planted,
        'density_per_sqm': round(planted / float(area), 1) if planted and area else None,
        'planting': p.get('planting') or [],
        'site_envelope': p.get('site_envelope') or {},
        'observations': [{
            'date': date, 'type': 'baseline', 'label': 'Baseline at planting'
            if p.get('stage') == 'newly_planted' else 'Baseline at registration',
            'plants_alive': p.get('plants_alive', planted),
            'cover_pct': p.get('cover_pct') or {'canopy': None, 'shrub': None, 'ground': None, 'bare': None},
            'soil_checks': soil, 'water_checks': water,
            'self_sown': p.get('self_sown') or [], 'photo': p.get('photo'), 'notes': p.get('notes', ''),
            'measurements': p.get('measurements') or [],
            'rooting_volume_m3': p.get('rooting_volume_m3'), 'organic_matter': p.get('organic_matter'),
            'chemical_free': p.get('chemical_free'),
        }],
    }


def apply_field_checks(record, a):
    """Soil and water scores are the count of passed field checks, never set by hand
    alongside them (docs/establishment-and-measurement.md)."""
    fc = a.get('field_checks') or {}
    inputs = a.get('inputs') or {}
    for block, keys, path in (('soil', SOIL_CHECK_KEYS, 'soil_water.soil_health_score'),
                              ('water', WATER_CHECK_KEYS, 'soil_water.water_function_score')):
        checks = fc.get(block)
        if checks is None:
            continue
        if path in inputs:
            sys.exit('%s is set both directly and by field_checks.%s; use the checks only.' % (path, block))
        unknown = set(checks) - set(keys)
        if unknown:
            sys.exit('field_checks.%s has unknown checks: %s' % (block, ', '.join(sorted(unknown))))
        set_path(record, path, sum(1 for k in keys if checks.get(k) is True))


def apply_assessment(record, entry, a):
    """Overlay the reviewer's assessment on the ramp-derived scaffold. Returns
    the list of inputs still TO CONFIRM (as human sentences)."""
    level, label, assessor = METHODS[a['method']]
    month = a.get('reviewed') or time.strftime('%Y-%m')

    if a['species_list']:
        set_path(record, 'biodiversity.species_list', a['species_list'])
        set_path(record, 'biodiversity.indigenous_species_current', len(a['species_list']))
        record['evidence']['has_species_list'] = True

    for key, value in (a.get('inputs') or {}).items():
        set_path(record, key, value)
    apply_field_checks(record, a)
    for s_ in (record.get('habitat') or {}).get('fauna_sightings') or []:
        if s_.get('identified') is False:
            s_['verified'] = False   # unidentified sightings never count
    if a.get('planting'):
        p = dict(a['planting'], soil_checks=(a.get('field_checks') or {}).get('soil'),
                 water_checks=(a.get('field_checks') or {}).get('water'))
        p.setdefault('area_sqm', record.get('area_sqm'))
        prior = record.get('establishment') or {}
        p.setdefault('stage', prior.get('stage', ''))
        p.setdefault('planted_date', prior.get('planted_date', ''))
        record['establishment'] = build_establishment(p, a.get('evidence_received') or time.strftime('%Y-%m-%d'))
        if record['establishment']['newly_planted']:
            record['trajectory'] = 'Newly Planted'

    park = a.get('park')
    if park:
        c = record['connectivity']
        c.update({'adjacent_park': True, 'park_name': park.get('name', ''),
                  'park_distance_m': park.get('distance_m'), 'park_type': park.get('type', '')})
        if c['park_type'] in EXCLUDED_PARK_TYPES:
            c['park_note'] = 'Sports ground / oval: recorded but not scored for connectivity.'
    elif park is not None:
        record['connectivity'].update({'adjacent_park': False, 'park_distance_m': None})

    notes, log = {}, []
    explicit = set((a.get('inputs') or {}).keys())
    for ph in a.get('photos') or []:
        log.append({'filename': ph['file'], 'received': a.get('evidence_received', ''),
                    'held': 'private', 'published': False, 'kind': ph.get('kind', 'garden photograph')})
        for key in ph.get('supports') or []:
            if key not in explicit and get_path(record, key) in (None, False, 0):
                set_path(record, key, True)
            notes.setdefault(key, []).append(ph)
    for f in a.get('other_files') or []:
        log.append({'filename': f['file'], 'received': a.get('evidence_received', ''),
                    'held': 'private', 'published': False, 'kind': f.get('kind', 'document')})
    for key in a.get('not_seen') or []:
        set_path(record, key, [] if key.endswith('fauna_sightings') else None)

    record['photo_assessment_notes'] = [
        {'input': key, 'note': '%s evidence (%s): %s — %s' % (
            'photo' if a['method'] == 'photo' else 'site', month,
            ', '.join(p['file'] for p in phs),
            '; '.join(dict.fromkeys(s for p in phs for s in p.get('seen') or [])))}
        for key, phs in notes.items()]
    record['evidence_log'] = log
    ev = record['evidence']
    ev.update({'has_photos': bool(a.get('photos')) or ev.get('has_photos', False),
               'has_field_notes': True,
               'has_professional_assessment': a['method'] == 'site_visit',
               'verification_level': level, 'verification_label': label, 'assessor': assessor,
               'method': 'remote' if a['method'] == 'photo' else 'site_visit',
               'review_date': month, 'source_date': a.get('evidence_received', ''),
               'public_photo_consent': bool(a.get('public_photo_consent'))})
    record['verifier'] = 'Gardener & Son'
    if a['method'] == 'photo':
        record['description'] = record['description'].replace(
            'verified by a Gardener & Son site visit',
            'reviewed remotely from steward photographs')
        record['milestones'] = [m for m in record['milestones']
                                if 'verification visit' not in m['title']]
        record['milestones'].insert(1, {'title': 'Remote photograph review', 'date':
                                        time.strftime('%b %Y'), 'complete': True})
    entry.update({'verification_level': level, 'verification_label': label})

    to_confirm = ['%s: %s' % (k, why) for k, why in (a.get('to_confirm') or {}).items()]
    to_confirm += ['%s: not seen in the evidence (steward can add it)' % k
                   for k in a.get('not_seen') or []]
    record['notes'] = ('%s (%s). Inputs set from the reviewer assessment, '
                       'not ramp bands; see photo_assessment_notes for which evidence '
                       'supports each input. %s Steward identity and street address held '
                       'privately.' % (label, month, ('TO CONFIRM — ' + '; '.join(to_confirm) + '.')
                                       if to_confirm else 'Nothing outstanding.'))
    return to_confirm


def write_private_outputs(gid, sub_id, a, record, result, to_confirm):
    """Sheet note, private field-note bundle and steward email paragraph — all
    under data/private/ (git-ignored). Never contains name, email or street."""
    out = os.path.join(REPO_ROOT, 'data', 'private', 'verification', gid)
    os.makedirs(out, exist_ok=True)
    label = METHODS[a['method']][1]
    files = [p['file'] for p in a.get('photos') or []] + [f['file'] for f in a.get('other_files') or []]
    lines = ['Evidence received %s: %s.' % (a.get('evidence_received', ''), ', '.join(files) or 'none'),
             'Files held by the studio; no assets attached.', '']
    for p in a.get('photos') or []:
        lines.append('%s: %s.' % (p['file'].rsplit('.', 1)[0], ', '.join(p.get('seen') or ['nothing scored'])))
    if a.get('park'):
        pk = a['park']
        lines.append('Park: %s, about %s m (%s)%s.' % (
            pk.get('name'), pk.get('distance_m'), pk.get('type') or 'type not recorded',
            '; not scored (sports ground)' if pk.get('type') in EXCLUDED_PARK_TYPES else ''))
    lines += ['', 'Result: %s, %s, %s.' % (result['total'], result['rating'], label)]
    if to_confirm:
        lines.append('To confirm: ' + '; '.join(to_confirm) + '.')
    body = '\n'.join(lines)
    title = '%s evidence — %s' % ('Photo verification' if a['method'] == 'photo' else 'Site visit',
                                  time.strftime('%b %Y'))
    source_id = hashlib.sha256(('%s|%s' % (gid, title)).encode()).hexdigest()[:32]
    bundle = {'format': 'gs-notion-text-v1', 'projects': [], 'entries': [{
        'source_id': source_id, 'source_type': 'studio', 'garden_id': gid, 'title': title,
        'created_at': time.strftime('%Y-%m-%d'), 'body': body, 'assets': [],
        'project_ids': [], 'visibility': 'private'}]}
    json.dump(bundle, open(os.path.join(out, 'field-note-bundle.json'), 'w'), indent=2, ensure_ascii=False)
    open(os.path.join(out, 'sheet-review-note.txt'), 'w').write(
        'review_status: verified\npublished_garden_id: %s\nreview_notes:\n%s %s\n' % (gid, sub_id, body))
    seen = [s for p in a.get('photos') or [] for s in p.get('seen') or []]
    open(os.path.join(out, 'email-paragraph.txt'), 'w').write(
        'Your garden now scores %s and is recorded as %s (%s). From your photos we could see %s, '
        'and we have counted these in the score. We have kept your photographs%s privately with '
        'your record, together with a note of what we saw in each; only you and we can see it. '
        'Nothing is shown publicly unless you choose to share it.\n' % (
            result['total'], 'an ' + result['rating'] if result['rating'][0] in 'AEIOU' else 'a ' + result['rating'],
            label, ', '.join(dict.fromkeys(seen)) or 'the garden',
            ' and planting list' if a.get('species_list') else ''))
    return out


def import_field_note(gid):
    """Post the private field note once the garden is live in registry.json."""
    path = os.path.join(REPO_ROOT, 'data', 'private', 'verification', gid, 'field-note-bundle.json')
    token = os.environ.get('ER_ADMIN_TOKEN', '').strip()
    if not token:
        sys.exit('Set ER_ADMIN_TOKEN (source data/private/env.sh) first.')
    bundle = json.load(open(path))
    req = urllib.request.Request(FIELD_RECORDS_URL, data=json.dumps({
        'submission_type': 'field_record', 'op': 'import', 'admin_token': token,
        'entries': bundle['entries']}).encode(), headers={'Content-Type': 'text/plain'})
    out = json.loads(urllib.request.urlopen(req, timeout=60).read())
    if not out.get('ok'):
        sys.exit('Import failed: %s (is the garden live on the site yet?)' % out.get('error'))
    req = urllib.request.Request(FIELD_RECORDS_URL, data=json.dumps({
        'submission_type': 'field_record', 'op': 'list', 'garden_id': gid}).encode(),
        headers={'Content-Type': 'text/plain'})
    anon = json.loads(urllib.request.urlopen(req, timeout=60).read())
    ids = {e['source_id'] for e in bundle['entries']}
    leaked = [r for r in anon.get('records') or [] if r.get('source_id') in ids or
              any(r.get('body') == e['body'] for e in bundle['entries'])]
    print('Field note: imported %s, skipped %s; signed-out visitors see %s of it.' % (
        out.get('imported'), out.get('skipped'), 'NONE' if not leaked else 'SOME — CHECK NOW'))
    return 0 if not leaked else 1


# ---- main -------------------------------------------------------------------

def main():
    if '--self-test' in sys.argv:
        self_test()
        return 0

    for a in sys.argv:
        if a.startswith('--import-note='):
            return import_field_note(a.split('=', 1)[1])
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    assessment = None
    for a in sys.argv:
        if a.startswith('--assessment='):
            assessment = load_assessment(a.split('=', 1)[1])
    check_only = '--check' in sys.argv
    allow_prov = '--allow-provisional' in sys.argv
    no_public = '--no-public-score' in sys.argv
    suburb_override = None
    gid_override = None
    for a in sys.argv:
        if a.startswith('--suburb='):
            suburb_override = a.split('=', 1)[1]
        if a.startswith('--garden-id='):
            gid_override = a.split('=', 1)[1]
    if not args and assessment and assessment.get('submission_id'):
        args = [assessment['submission_id']]
    if not args:
        sys.exit('usage: promote_submission.py SUB-... [--suburb=X] [--check]')
    sub_id = args[0]

    row = fetch_row(sub_id)
    if not row:
        sys.exit('Submission %s not found in the CSV.' % sub_id)

    status = cell(row, 'review_status').lower()
    if assessment and status in ('', 'pending', 'verified'):
        status = 'verified'  # the assessment file is the review decision
    if status != 'verified' and not allow_prov:
        sys.exit('review_status is %r, not verified. Use --allow-provisional to '
                 'register a self-reported provisional entry.' % (status or '(blank)'))
    designer_row = cell(row, 'enroller_role') == 'designer'
    if designer_row and cell(row, 'owner_consent') != 'given':
        sys.exit('Added by a designer and the owner has not confirmed (owner_consent=%r). '
                 'Nothing is published until the owner says yes.' % (cell(row, 'owner_consent') or 'requested'))
    if cell(row, 'consent_record').upper() != 'TRUE':
        sys.exit('consent_record is not TRUE — cannot record this garden.')
    public_score = cell(row, 'consent_public_score').upper() == 'TRUE'
    if not public_score and not no_public:
        sys.exit('consent_public_score is not TRUE — steward did not consent to a '
                 'public score. Re-run with --no-public-score to register without one.')

    suburb = suburb_override or cell(row, 'garden_suburb')
    if not suburb:
        sys.exit('No suburb in the submission — pass --suburb=<suburb>.')
    address = cell(row, 'garden_address')
    street = ' '.join(w for w in address.split() if not w.isdigit()) if address else ''
    garden_name = cell(row, 'garden_name') or (street or suburb)

    states = {'victoria': 'VIC', 'new south wales': 'NSW', 'queensland': 'QLD',
              'western australia': 'WA', 'south australia': 'SA', 'tasmania': 'TAS',
              'northern territory': 'NT', 'australian capital territory': 'ACT',
              'jervis bay territory': 'ACT'}
    region = cell(row, 'region')
    state = states.get(region.lower(), region.upper())
    if state not in states.values():
        sys.exit('Confirm the submission state / region before registration; it is not assumed to be Victoria.')

    # coords: prefer the ramp-geocoded point, else geocode the address.
    lat = cell(row, 'garden_lat')
    lng = cell(row, 'garden_lng')
    if lat and lng:
        lat, lng = float(lat), float(lng)
    else:
        geo = geocode(address, suburb, region)
        if not geo:
            sys.exit('Could not geocode "%s, %s". Add coords manually.' % (address, suburb))
        lat, lng = geo

    with open(REGISTRY) as f:
        reg = json.load(f)
    existing = {g.get('garden_id') for g in reg['gardens']}
    if gid_override:
        gid = gid_override
    else:
        # reuse published_garden_id if the sheet already assigned one
        gid = cell(row, 'published_garden_id') or make_garden_id(suburb, street, existing, state)
    if gid in existing:
        sys.exit('%s already in registry.json — nothing to do.' % gid)

    slug = 'g-' + hashlib.sha256(gid.encode('utf-8')).hexdigest()[:12]
    data_file = 'data/%s.json' % slug
    if os.path.exists(os.path.join(REPO_ROOT, data_file)):
        sys.exit('%s already exists — this garden appears to be registered already '
                 '(or slug collision). Aborting to avoid overwrite; use --garden-id / '
                 'rename if this is genuinely new.' % data_file)

    a = {k: (int(cell(row, k)) if cell(row, k).lstrip('-').isdigit() else 0)
         for k in ('bio_q1', 'bio_q2', 'bio_q3', 'bio_q4', 'soil_q1', 'soil_q2',
                   'soil_q3', 'hab_q1', 'hab_q2', 'hab_q3', 'conn_q1', 'evid_q1')}
    bio, sw, hab, conn = map_answers(a, field_checks=cell(row, 'timestamp')[:10] >= RAMP_FIELD_CHECKS_FROM)
    stage = cell(row, 'planting_stage')

    area = cell(row, 'area_sqm')
    record = {
        'garden_id': gid, 'garden_name': garden_name,
        'garden_type': 'Ecological Home Garden', 'suburb': suburb, 'state': state,
        'assessment_date': time.strftime('%b %Y'), 'baseline_date': time.strftime('%Y'),
        'target_score': 75, 'stewards': cell(row, 'steward_name').split(' ')[0],
        'designer': 'Steward self-enrolled', 'designer_id': None,
        'enroller': 'Steward (self-enrolment)',
        'verifier': 'Gardener & Son' if status == 'verified' else None,
        'area_sqm': int(area) if area.isdigit() else 0,
        'description': 'A self-enrolled ecological garden in %s, %s via the Registry '
        'ramp.' % (suburb, 'verified by a Gardener & Son site visit'
                   if status == 'verified' else 'self-reported (provisional)'),
        'biodiversity': dict(bio, indigenous_species_baseline=0, indigenous_species_target=20,
                             structural_layers_baseline=0, canopy_cover_pct_baseline=0,
                             canopy_cover_pct_target=30, weed_pressure='',
                             weed_pressure_baseline='', species_list=[]),
        'soil_water': dict(sw, soil_health_baseline=0, soil_health_max=5,
                           water_function_baseline=0, water_function_max=5),
        'habitat': dict(hab, habitat_nodes_baseline=0,
                        planting_method='Self-enrolled ecological planting', fauna_sightings=[]),
        'connectivity': dict(conn, park_name='', adjacent_registered_gardens=[],
                             corridor_node_confirmed=False, effective_ecological_area_ha=0,
                             cluster_area_ha=0, cluster_name='',
                             cluster={'name': '', 'gardens': 0, 'area_ha': 0, 'status': ''}),
        'evidence': {
            'has_photos': False, 'has_field_notes': False,
            'has_professional_assessment': status == 'verified', 'has_fauna_record': False,
            'has_species_list': False,
            'verification_level': 'gardener_and_son_verified' if status == 'verified' else 'self_reported',
            'verification_label': 'G&S Verified' if status == 'verified' else 'Self-reported',
            'assessor': 'Gardener & Son' if status == 'verified' else 'Steward (self-reported)',
        },
        'milestones': [
            {'title': 'Garden self-enrolled via Registry ramp',
             'date': (cell(row, 'timestamp')[:7] or time.strftime('%Y')), 'complete': True},
        ] + ([{'title': 'Gardener & Son verification visit', 'date': time.strftime('%b %Y'),
               'complete': True},
              {'title': 'Registered on the Ecological Registry', 'date': time.strftime('%b %Y'),
               'complete': True}] if status == 'verified' else []),
        'activity_log': [],
        'notes': 'Imported from self-enrolment %s. Canonical inputs are DERIVED '
        'from ramp answer bands (points, not raw figures) using mid-band values -- '
        'TO CONFIRM against the site visit: indigenous species count, structural '
        'layers, canopy %%, habitat zones/features, water features, mulch, species '
        'list, fauna. Steward email and street address held privately (not in repo).'
        % sub_id,
        'typology': 'Urban Ecological Retrofit', 'registry_role': 'Performer',
        'trajectory': 'Emerging',
        'rating': {'current': 'Foundation Garden', 'next': 'Habitat Garden', 'points_to_next': 0},
        'upgrade_potential': 100, 'points_available': 100,
        'yield': {'eligible': False, 'status': 'Yield not active for this garden',
                  'estimated_annual': 0, 'potential_annual': 0, 'currency': 'AUD',
                  'formula_note': 'Score x area x connectivity x verification. Formula v1.',
                  'upgrades': []},
        'council': '', 'ward': '', 'lga': '',
    }

    if designer_row:
        practice = cell(row, 'designer_practice')
        slug_d = cell(row, 'designer_slug')
        try:
            sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
            from designer_registry import load_designers
            known = load_designers(REPO_ROOT)
        except Exception:
            known = {}
        record['designer'] = practice
        record['designer_id'] = slug_d if slug_d in known else None
        record['enroller'] = '%s (designer)' % practice
        record['description'] = ('A garden by %s in %s, added by the designer and confirmed by its owner; '
                                 'provisional until reviewed from photographs.' % (practice, suburb))
        record['designer_attestation'] = {
            'practice': practice,
            'designer_id': record['designer_id'],
            'attested': [a for a in cell(row, 'designer_attested').split(',') if a],
            'works_completed': cell(row, 'works_completed') or None,
            'attested_on': cell(row, 'timestamp')[:10],
            'owner_confirmed_on': cell(row, 'owner_consent_at')[:10],
            'note': 'Designer-attested: the practice confirms what it designed, planted or built. '
                    'This is provenance, not ecological verification.',
        }
        if not record['designer_id'] and slug_d:
            print('NOTE: designer slug %r is not in data/designers.json; credited by name only. '
                  'Add the practice there to link its portfolio.' % slug_d)

    if stage:
        record['establishment'] = build_establishment(
            {'stage': stage, 'planted_date': cell(row, 'planted_month'),
             'area_sqm': int(area) if area.isdigit() else None}, time.strftime('%Y-%m-%d'))
        if record['establishment']['newly_planted']:
            record['trajectory'] = 'Newly Planted'

    reg_entry = {
        'garden_id': gid, 'garden_name': garden_name, 'type': 'Ecological Home Garden',
        'suburb': suburb, 'state': state, 'score': 0,
        'rating': 'Provisional' if status != 'verified' else
        {'current': 'Foundation Garden', 'next': 'Habitat Garden', 'points_to_next': 0},
        'primary_evc': '', 'bioregion': '',
        'status': 'Active / Establishing' if status == 'verified' else 'Provisional',
        'verification_level': record['evidence']['verification_level'],
        'verification_label': record['evidence']['verification_label'],
        'last_verified': time.strftime('%b %Y'), 'badge_count': 0, 'badges': [],
        'profile_url': '/gardens/%s/index.html' % slug, 'data_file': data_file,
        'council': '', 'ward': '', 'lga': '',
    }

    to_confirm = apply_assessment(record, reg_entry, assessment) if assessment else []
    if assessment:
        bio, sw, hab = record['biodiversity'], record['soil_water'], record['habitat']

    print('Submission : %s (%s)' % (sub_id, status))
    print('Garden     : %s  ->  %s' % (garden_name, gid))
    print('Location   : %s, %s   (%.6f, %.6f)' % (address or '(no street#)', suburb, lat, lng))
    print('Public score consented: %s' % public_score)
    print('Derived score inputs: indi=%d dominant=%s layers=%d canopy=%d%% soil=%d water=%d '
          'nodes=%d habitat=%s' % (
              bio['indigenous_species_current'], bio['indigenous_dominant'],
              bio['structural_layers_current'], bio['canopy_cover_pct_current'],
              sw['soil_health_score'], sw['water_function_score'], hab['habitat_nodes'],
              [k for k in ('has_embedded_logs', 'has_rock_refuges', 'has_water_feature',
                           'has_nest_boxes') if hab.get(k)]))
    if assessment:
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        from reg_score import score_ecological_registry
        from sync_registry import rating_from_score
        result = score_ecological_registry(record)
        result['rating'] = rating_from_score(result['total'])
        print('Score      : %s (%s) — %s' % (result['total'], result['rating'],
                                             METHODS[assessment['method']][1]))
        for item in to_confirm:
            print('  TO CONFIRM  %s' % item)
    print('Files      : %s , gardens/%s/index.html , registry entry , private coords' %
          (data_file, slug))

    if check_only:
        print('\n--check: nothing written.')
        return 0

    coords = json.load(open(COORDS))
    coords[gid] = {'lat': lat, 'lng': lng,
                   'address': '%s, %s, %s' % (address, suburb, STATE_NAMES[state]) if address else
                   '%s, %s' % (suburb, STATE_NAMES[state])}
    json.dump(coords, open(COORDS, 'w'), indent=2)
    open(COORDS, 'a').write('\n')

    json.dump(record, open(os.path.join(REPO_ROOT, data_file), 'w'), indent=2, ensure_ascii=False)
    open(os.path.join(REPO_ROOT, data_file), 'a').write('\n')

    reg['gardens'].append(reg_entry)
    json.dump(reg, open(REGISTRY, 'w'), indent=2, ensure_ascii=False)
    open(REGISTRY, 'a').write('\n')

    build_profile(slug, gid, data_file, check_only=False, garden_name=record.get('garden_name', ''))

    if assessment:
        out = write_private_outputs(gid, sub_id, assessment, record, result, to_confirm)
        print('Private outputs (sheet note, field note, email paragraph): %s' % out)

    print('\nWritten. Now running sync_registry.py …')
    subprocess.run([sys.executable, os.path.join(REPO_ROOT, 'scripts', 'sync_registry.py')],
                   cwd=REPO_ROOT)
    # Close the loop on the sheet if we have an admin token (needs the
    # set_published_id handler deployed in Code.gs). Non-fatal if unavailable.
    token = os.environ.get('ER_ADMIN_TOKEN', '').strip()
    if token:
        try:
            # Same web-app deployment as pull_live_records.py — the one that
            # carries the set_published_id handler (verified live at V33).
            url = ('https://script.google.com/macros/s/'
                   'AKfycbwGIau58khBRKYgq5SYwu0QjCWPa5h2dKyz4nPoeU9YMKlPN5BRXUz0LmzF7jZrqrRC/exec'
                   '?' + urllib.parse.urlencode({'action': 'set_published_id',
                                                 'submission_id': sub_id, 'garden_id': gid,
                                                 'admin_token': token}))
            with urllib.request.urlopen(url, timeout=60) as resp:
                out = json.loads(resp.read())
            print('Sheet write-back: %s' % ('published_garden_id set' if out.get('ok')
                                            else out.get('error')))
        except Exception as e:
            print('Sheet write-back skipped (%s). Set published_garden_id=%s manually.' % (e, gid))
    else:
        print('No ER_ADMIN_TOKEN — write published_garden_id=%s back to the sheet manually.' % gid)

    print('\nDone. Review the record, confirm the TO CONFIRM figures, set council/ward, '
          'then commit.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
