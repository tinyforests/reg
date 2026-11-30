"""Offline test for inat_sightings.merge / to_sighting using real iNaturalist results."""
import json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
import inat_sightings as m

obs = json.load(open(os.path.join(os.path.dirname(__file__), 'fixtures', 'inat_sample.json')))['results']
rec = {'habitat': {'fauna_sightings': [
    {'species': 'Skink', 'date': '2026-03', 'verified': True},                        # hand-entered, kept
    {'species': 'old', 'date': '2020', 'verified': True, 'source_id': 'inat:1'}]},    # stale iNat, replaced
       'evidence': {'has_fauna_record': False}}
n, v = m.merge(rec, obs, {'radius_m': 75, 'user_login': 'someone'})
s = rec['habitat']['fauna_sightings']
assert (n, v) == (10, 4), (n, v)
assert s[0]['species'] == 'Skink' and not any(x.get('source_id') == 'inat:1' for x in s)
assert rec['evidence']['has_fauna_record'] is True
bogong = next(x for x in s if x.get('source_id') == 'inat:412896682')
assert bogong['verified'] and bogong['species'] == 'Bogong Moth (Agrotis infusa)'
skink = next(x for x in s if x.get('source_id') == 'inat:415510147')
assert skink['verified'] is False                       # needs_id never scores
for x in s:
    assert not set(x) & {'lat', 'lng', 'location', 'place_guess', 'user', 'observer', 'photo'}
assert 'someone' not in json.dumps(rec)                  # observer login never public
assert rec['fauna_sources']['inaturalist']['scope'] == 'steward observations'
# idempotent: a second run gives the same sightings
again = json.loads(json.dumps(rec)); m.merge(again, obs, {'radius_m': 75, 'user_login': 'someone'})
assert again['habitat']['fauna_sightings'] == rec['habitat']['fauna_sightings']
# no verified sightings: fauna record left as it was
rec2 = {'habitat': {}, 'evidence': {'has_fauna_record': False}}
m.merge(rec2, [o for o in obs if o['quality_grade'] != 'research'], {'radius_m': 75})
assert rec2['evidence']['has_fauna_record'] is False
print('PASS inat_sightings: research grade only scores, hand records kept, no location or observer published, idempotent')
