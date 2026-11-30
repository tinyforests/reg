"""
inat_sightings.py
Pull a garden's wildlife sightings from iNaturalist into its Registry record.

    python3 scripts/inat_sightings.py ER-AU-VIC-BRU-GAL-001 --user=<inat_login> --check
    python3 scripts/inat_sightings.py ER-AU-VIC-BRU-GAL-001            # uses saved settings
    python3 scripts/sync_registry.py                                     # then rescore

What it does
  - Searches iNaturalist's public API for animal observations within --radius
    metres (default 75) of the garden's precise private position
    (data/private/coords.json), optionally only by one observer (--user).
  - Research-grade observations become `verified: true` sightings, the
    preferred evidence under docs/establishment-and-measurement.md. Anything
    else is kept as `verified: false` ("pending ID") and scores nothing.
  - Sets `evidence.has_fauna_record` once there is at least one verified
    iNaturalist sighting (an actual record, so the Fauna Record badge applies).
  - Re-runs are idempotent: iNaturalist sightings are matched on
    `source_id` (inat:<id>) and refreshed; hand-entered sightings are kept.

Privacy
  - Nothing location-bearing is written to the public record: no observation
    coordinates, no place names, no observer login, no photos. Each sighting
    keeps species, date, quality grade and a link to the observation.
  - The observer login and radius are saved per garden in
    data/private/inat.json (git-ignored). Ask the steward before using theirs.

Ask the steward before searching by radius alone: in a park or along a creek
it also catches neighbours' observations (Galada Hill: 504 within 250 m).
"""

import json
import os
import sys
import time
import urllib.parse
import urllib.request

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REGISTRY = os.path.join(REPO_ROOT, 'data', 'registry.json')
COORDS = os.path.join(REPO_ROOT, 'data', 'private', 'coords.json')
SETTINGS = os.path.join(REPO_ROOT, 'data', 'private', 'inat.json')

API = 'https://api.inaturalist.org/v1/observations'
FAUNA_TAXA = ['Aves', 'Amphibia', 'Reptilia', 'Mammalia', 'Insecta', 'Arachnida',
              'Mollusca', 'Actinopterygii', 'Animalia']
DEFAULT_RADIUS_M = 75
MAX_PAGES = 10
KEEP_MAX = 60          # most recent iNaturalist sightings kept on the record


def arg(name, default=None):
    for a in sys.argv[1:]:
        if a.startswith('--%s=' % name):
            return a.split('=', 1)[1]
    return default


def load_json(path, default):
    try:
        with open(path) as f:
            return json.load(f)
    except FileNotFoundError:
        return default


def fetch(lat, lng, radius_m, user_login=None, since=None):
    """All matching observations, newest first, via the public API."""
    out = []
    for page in range(1, MAX_PAGES + 1):
        q = {'lat': '%.6f' % lat, 'lng': '%.6f' % lng, 'radius': '%.3f' % (radius_m / 1000.0),
             'iconic_taxa': ','.join(FAUNA_TAXA), 'per_page': 200, 'page': page,
             'order_by': 'observed_on', 'order': 'desc'}
        if user_login:
            q['user_login'] = user_login
        if since:
            q['d1'] = since
        req = urllib.request.Request(API + '?' + urllib.parse.urlencode(q),
                                     headers={'User-Agent': 'EcologicalRegistry/1.0 (ecologicalregistry.org)'})
        with urllib.request.urlopen(req, timeout=60) as resp:
            body = json.loads(resp.read())
        results = body.get('results') or []
        out.extend(results)
        if len(out) >= body.get('total_results', 0) or not results:
            break
        time.sleep(1)   # iNaturalist asks for no more than ~1 request a second
    return out


def to_sighting(o):
    """One observation -> one public sighting. No coordinates, place or observer."""
    t = o.get('taxon') or {}
    sci, common = t.get('name') or '', t.get('preferred_common_name') or ''
    if common and sci:
        label = '%s (%s)' % (common[:1].upper() + common[1:], sci)
    else:
        label = common or sci or 'Unidentified animal'
    research = o.get('quality_grade') == 'research'
    identified = bool(sci) and t.get('rank') not in (None, 'kingdom', 'phylum', 'class')
    return {
        'species': label,
        'date': o.get('observed_on') or '',
        'verified': bool(research and identified),
        'group': t.get('iconic_taxon_name') or '',
        'source': 'iNaturalist',
        'source_id': 'inat:%s' % o['id'],
        'quality_grade': o.get('quality_grade') or '',
        'url': 'https://www.inaturalist.org/observations/%s' % o['id'],
        'notes': 'iNaturalist research-grade observation' if research
                 else 'iNaturalist observation, awaiting community ID',
    }


def merge(record, observations, settings_used):
    """Refresh iNaturalist sightings on the record; keep everything else."""
    hab = record.setdefault('habitat', {})
    existing = hab.get('fauna_sightings') or []
    manual = [s for s in existing if not str(s.get('source_id', '')).startswith('inat:')]
    inat = [to_sighting(o) for o in observations if o.get('id')]
    inat.sort(key=lambda s: s['date'], reverse=True)
    # verified first so the cap never drops a scoring sighting in favour of a pending one
    inat = ([s for s in inat if s['verified']] + [s for s in inat if not s['verified']])[:KEEP_MAX]
    inat.sort(key=lambda s: s['date'], reverse=True)
    hab['fauna_sightings'] = manual + inat
    verified = sum(1 for s in inat if s['verified'])
    ev = record.setdefault('evidence', {})
    if verified:
        ev['has_fauna_record'] = True
    record['fauna_sources'] = {'inaturalist': {
        'last_synced': time.strftime('%Y-%m-%d'),
        'observations': len(inat), 'research_grade': verified,
        'radius_m': settings_used['radius_m'],
        'scope': 'steward observations' if settings_used.get('user_login') else 'all observers',
    }}
    return len(inat), verified


def run_one(gid, coords, s, registry, fixture=None, since=None, check=False):
    """Fetch and merge one garden. Returns True if its record changed."""
    entry = next((g for g in registry.get('gardens', []) if g['garden_id'] == gid), None)
    if not entry:
        raise SystemExit('%s is not in data/registry.json' % gid)
    if fixture:
        observations = load_json(fixture, {}).get('results', [])
    else:
        observations = fetch(coords['lat'], coords['lng'], s['radius_m'], s.get('user_login'), since)
    path = os.path.join(REPO_ROOT, entry['data_file'].lstrip('/'))
    record = load_json(path, None)
    before = json.dumps(record, sort_keys=True)
    n, verified = merge(record, observations, s)
    groups = {}
    for x in record['habitat']['fauna_sightings']:
        if x.get('source') == 'iNaturalist' and x['verified']:
            groups[x['group']] = groups.get(x['group'], 0) + 1
    print('%s: %d iNaturalist observations within %d m%s; %d research grade %s.' % (
        gid, n, s['radius_m'], ' by the steward' if s.get('user_login') else ' (all observers)',
        verified, json.dumps(groups) if groups else ''))
    # last_synced alone is not a change worth a commit
    after_cmp = json.loads(json.dumps(record))
    after_cmp.get('fauna_sources', {}).get('inaturalist', {}).pop('last_synced', None)
    before_cmp = json.loads(before)
    before_cmp.get('fauna_sources', {}).get('inaturalist', {}).pop('last_synced', None)
    changed = json.dumps(after_cmp, sort_keys=True) != json.dumps(before_cmp, sort_keys=True)
    if check or not changed:
        print('  %s' % ('--check: nothing written.' if check else 'no new sightings.'))
        return False
    with open(path, 'w') as f:
        json.dump(record, f, indent=2, ensure_ascii=False)
        f.write('\n')
    print('  written %s' % entry['data_file'])
    return True


def configured():
    """Gardens opted in to the scheduled sync: {garden_id: {lat, lng, radius_m, user_login}}.
    From ER_INAT_GARDENS (a GitHub Actions secret) or, on the studio Mac, from
    data/private/coords.json + data/private/inat.json. Only gardens whose
    steward has given an iNaturalist login are included."""
    raw = os.environ.get('ER_INAT_GARDENS', '').strip()
    if raw:
        cfg = json.loads(raw)
    else:
        coords, settings = load_json(COORDS, {}), load_json(SETTINGS, {})
        cfg = {}
        for gid, s in settings.items():
            if gid in coords:
                cfg[gid] = dict(s, lat=coords[gid]['lat'], lng=coords[gid]['lng'])
    return {gid: c for gid, c in cfg.items() if c.get('user_login') and c.get('lat') is not None}


def main():
    registry = load_json(REGISTRY, {})
    if '--print-config' in sys.argv:
        # For setting the Actions secret: python3 scripts/inat_sightings.py --print-config | gh secret set ER_INAT_GARDENS
        print(json.dumps(configured(), separators=(',', ':')))
        return 0
    if '--configured' in sys.argv:
        cfg = configured()
        if not cfg:
            print('No gardens opted in to the iNaturalist sync.')
            return 0
        changed = []
        for gid, c in sorted(cfg.items()):
            s = {'user_login': c['user_login'], 'radius_m': int(c.get('radius_m') or DEFAULT_RADIUS_M)}
            if run_one(gid, c, s, registry, check='--check' in sys.argv):
                changed.append(gid)
            time.sleep(1)
        out = arg('changed-file')
        if out:
            with open(out, 'w') as f:
                f.write(','.join(changed))
        print('Changed: %s' % (', '.join(changed) or 'none'))
        return 0

    ids = [a for a in sys.argv[1:] if not a.startswith('--')]
    if not ids:
        sys.exit(__doc__)
    gid, check = ids[0], '--check' in sys.argv
    coords = load_json(COORDS, {}).get(gid)
    if not coords:
        sys.exit('No private coordinates for %s in data/private/coords.json (run on the studio Mac).' % gid)
    settings = load_json(SETTINGS, {})
    s = dict(settings.get(gid) or {})
    if arg('user') is not None:
        s['user_login'] = arg('user') or None
    s['radius_m'] = int(arg('radius', s.get('radius_m') or DEFAULT_RADIUS_M))
    if not s.get('user_login') and '--all-observers' not in sys.argv:
        sys.exit('No observer set. Pass --user=<inat_login> (with the steward\'s OK), '
                 'or --all-observers to accept anyone within %s m.' % s['radius_m'])
    run_one(gid, coords, s, registry, fixture=arg('fixture'), since=arg('since'), check=check)
    if check:
        return 0
    settings[gid] = {k: v for k, v in s.items() if v is not None}
    os.makedirs(os.path.dirname(SETTINGS), exist_ok=True)
    with open(SETTINGS, 'w') as f:
        json.dump(settings, f, indent=2)
    print('Now run: python3 scripts/sync_registry.py')
    return 0

if __name__ == '__main__':
    sys.exit(main())
