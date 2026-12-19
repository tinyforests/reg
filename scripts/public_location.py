"""Public garden snapshots must never contain a household point or boundary.

The nearest park's point is withheld too: with the published park distance
and a street-named garden it would place the household on a known ring.
The park name and distance stay public; the point stays in the private record
for the steward-gated precise map."""


def strip_household_locations(record):
    connectivity = record.get('connectivity') or {}
    neighbours = connectivity.get('adjacent_registered_gardens') or []
    for item in [record, connectivity, *neighbours]:
        for key in ('lat', 'lng', 'lon', 'latitude', 'longitude', 'display_lat',
                    'display_lng', 'address', 'garden_address', 'street_address',
                    'garden_extent_geojson', 'park_lat', 'park_lng'):
            item.pop(key, None)
    for neighbour in neighbours:
        neighbour.pop('distance_m', None)
        neighbour.pop('direction', None)
    existing = (record.get('canopy') or {}).get('existing') or {}
    existing.pop('garden_extent_geojson', None)
    return record
