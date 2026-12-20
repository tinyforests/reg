"""Verify public garden files, neighbour records and embedded fallback data."""
import json
import re
from pathlib import Path
from sync_registry import _sanitise_connectivity

root = Path(__file__).resolve().parents[1]
forbidden = {'lat', 'lng', 'latitude', 'longitude', 'lon', 'display_lat',
             'display_lng', 'garden_extent_geojson', 'street_address', 'garden_address',
             'park_lat', 'park_lng'}
# A park point with the published park distance places a household on a ring.
# Coordinates must not reappear inside free text either.
coordinate_text = re.compile(r'-(?:1\d|[2-4]\d)\.\d{3,}|\b1[1-5]\d\.\d{3,}')


def verify(value):
    if isinstance(value, dict):
        assert not forbidden.intersection(value), 'Household location field in public record'
        for item in value.get('adjacent_registered_gardens') or []:
            assert not {'direction', 'distance_m'}.intersection(item)
        for item in value.values():
            verify(item)
    elif isinstance(value, list):
        for item in value:
            verify(item)
    elif isinstance(value, str):
        assert not coordinate_text.search(value), 'Coordinate in public text'


fixture = dict(connectivity=dict(lat=1, lng=2, display_lat=1, display_lng=2,
    park_distance_m=70, park_name='Test Reserve', park_lat=-37.8, park_lng=145.1, adjacent_registered_gardens=[dict(id='test', lat=3, lng=4,
    distance_m=40, direction='west', verified=True, display_lat=3, display_lng=4)]),
    canopy=dict(existing=dict(garden_extent_geojson={'type':'Polygon'})))
clean = _sanitise_connectivity(fixture)
verify(clean)
assert clean['connectivity']['park_distance_m'] == 70
assert clean['connectivity']['park_name'] == 'Test Reserve'
for leak in ('-37.814201', '145.10662', 'park_lat -37.8265'):
    try:
        verify({'notes': leak})
    except AssertionError:
        continue
    raise AssertionError('Coordinate text was not detected: ' + leak)
verify({'notes': 'Planted 39 plants across 5.5 m; score 42.5; 2026-12-19'})
assert clean['connectivity']['adjacent_registered_gardens'] == [dict(id='test', verified=True)]
assert json.loads((root/'data/garden-locations.json').read_text()) == []
for path in (root/'data').glob('*.json'):
    record = json.loads(path.read_text())
    if isinstance(record, dict) and ('garden_id' in record or 'gardens' in record):
        verify(record)
for path in (root/'decks/infrastructure-victoria').glob('*.html'):
    for block in re.findall(r'const FALLBACK = (.*);', path.read_text()):
        verify(json.loads(block))
for council in ('boroondara', 'whitehorse'):
    page = (root/'decks'/council/'dashboard.html').read_text()
    records = (page.split('  gardens:[', 1)[1].split('/* Discovery', 1)[0]
               if council == 'boroondara' else page.split('const TODAY = [', 1)[1].split('];', 1)[0])
    assert 'ER-AU-' in records
    assert not re.search(r"""\b(?:lat|lng|display_lat|display_lng)\b["']?\s*:""", records)
for row in json.loads((root/'data/registry.json').read_text())['gardens']:
    html = (root/row['profile_url'].lstrip('/')).read_text()
    assert 'display_lat' not in html and 'display_lng' not in html
print('Public location checks passed')


# Keep the withdrawn activity out of both profiles and derived updates.
import hashlib
def check_activity(value):
    if isinstance(value, dict):
        if value.get('withheld') or value.get('public') is False:
            assert not any(value.get(k) for k in ('title', 'notes', 'body', 'photo', 'note_url')), 'Hidden activity in public data'
        for child in value.values():
            check_activity(child)
    elif isinstance(value, list):
        for child in value:
            check_activity(child)
    elif isinstance(value, str):
        assert hashlib.sha256(value.strip().encode()).hexdigest() != '6a80d03713bb2417a3028ffb0d1855f90f6ab2acba863f2c0023888cb7b19aaf', 'Withheld activity in public data'

for asset in (root / 'data').glob('*.json'):
    check_activity(json.loads(asset.read_text()))
