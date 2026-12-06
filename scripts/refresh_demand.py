"""Export date/EVC demand records and counts to data/evc-demand.json.

Usage:
  EVC_LOOKUP_SHEET_ID=<private-sheet-id> python3 scripts/refresh_demand.py

Requires google-auth and google-api-python-client. Authentication uses the existing
service account at secrets/sheets-service-account.json, falling back to Application
Default Credentials. The sheet ID comes only from the environment.

Only column A (timestamp) and columns E:F (EVC code/name) are requested. Address
and coordinate columns are never fetched. Counts describe recorded lookups, not
unique people, gardens or council demand. A failed refresh retains the snapshot.
"""

from collections import Counter
from datetime import datetime
import json
import os
import sys
import tempfile
from zoneinfo import ZoneInfo

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_PATH = os.path.join(REPO_ROOT, 'data', 'evc-demand.json')
RANGES = ['Sheet1!A2:A', 'Sheet1!E2:F']
SERVICE_ACCOUNT_FILE = os.path.join(REPO_ROOT, 'secrets', 'sheets-service-account.json')
SCOPES = ['https://www.googleapis.com/auth/spreadsheets.readonly']


def get_credentials():
    if os.path.exists(SERVICE_ACCOUNT_FILE):
        from google.oauth2 import service_account
        return service_account.Credentials.from_service_account_file(
            SERVICE_ACCOUNT_FILE, scopes=SCOPES)
    import google.auth
    creds, _ = google.auth.default(scopes=SCOPES)
    return creds


def fetch_rows(sheet_id):
    """Fetch only the approved columns, preserving their sheet row alignment."""
    from googleapiclient.discovery import build
    svc = build('sheets', 'v4', credentials=get_credentials(), cache_discovery=False)
    result = svc.spreadsheets().values().batchGet(
        spreadsheetId=sheet_id, ranges=RANGES,
        majorDimension='ROWS', valueRenderOption='FORMATTED_VALUE').execute()
    ranges = result.get('valueRanges', [])
    if len(ranges) != 2:
        raise ValueError('Expected both approved column ranges')
    timestamps = ranges[0].get('values', [])
    evcs = ranges[1].get('values', [])
    rows = []
    for i in range(max(len(timestamps), len(evcs))):
        timestamp = timestamps[i][0] if i < len(timestamps) and timestamps[i] else ''
        evc = evcs[i] if i < len(evcs) else []
        rows.append([timestamp, *(evc + ['', ''])[:2]])
    return rows


def parse_rows(raw_rows):
    """Reduce approved columns to date/EVC fields; never return source rows."""
    rows = []
    skipped = 0
    for parts in raw_rows:
        if not isinstance(parts, (list, tuple)) or len(parts) < 3:
            skipped += 1
            continue
        ts_str, evc_code, evc_name = parts[:3]
        try:
            dt = datetime.strptime(str(ts_str).strip(), '%m/%d/%Y %H:%M:%S')
        except ValueError:
            skipped += 1
            continue
        code = str(evc_code).strip()
        name = str(evc_name).strip()
        rows.append({
            'date': dt.date().isoformat(),
            'evc_code': int(code) if code.isascii() and code.isdigit() else code,
            'evc_name': name if name != code else '',
        })
    return rows, skipped


def build_snapshot(rows, generated=None):
    # Explicit allowlist also protects callers that pass additional fields.
    records = [{key: row[key] for key in ('date', 'evc_code', 'evc_name')} for row in rows]
    dates = sorted({row['date'] for row in records})
    evcs = Counter((row['evc_code'], row['evc_name']) for row in records)
    months = Counter(row['date'][:7] for row in records)
    return {
        'generated': generated or datetime.now(ZoneInfo('Australia/Melbourne')).strftime('%Y-%m-%d'),
        'source': 'fmeg/fmevc/fmnp EVC lookup log',
        'total': len(records),
        'date_from': dates[0] if dates else '',
        'date_to': dates[-1] if dates else '',
        'lookups': records,
        'by_evc': [
            {'evc_code': code, 'evc_name': name, 'count': count}
            for (code, name), count in sorted(
                evcs.items(), key=lambda item: (-item[1], str(item[0][0]), item[0][1]))
        ],
        'by_month': [{'month': month, 'count': count} for month, count in sorted(months.items())],
    }


def write_snapshot(snapshot, path):
    """Replace the public snapshot only after the whole export is written."""
    temporary_path = None
    try:
        with tempfile.NamedTemporaryFile(mode='w', encoding='ascii',
                                         dir=os.path.dirname(os.path.abspath(path)),
                                         prefix='.evc-demand-', suffix='.tmp', delete=False) as handle:
            temporary_path = handle.name
            json.dump(snapshot, handle, ensure_ascii=True, separators=(',', ':'))
            handle.write('\n')
        os.replace(temporary_path, path)
    finally:
        if temporary_path and os.path.exists(temporary_path):
            os.unlink(temporary_path)


def main():
    sheet_id = os.environ.get('EVC_LOOKUP_SHEET_ID', '').strip()
    if not sheet_id:
        print('Set EVC_LOOKUP_SHEET_ID in the environment; the existing snapshot is unchanged.', file=sys.stderr)
        return 1
    try:
        rows, skipped = parse_rows(fetch_rows(sheet_id))
        if skipped and not rows:
            raise ValueError('No valid dates in nonempty source')
        snapshot = build_snapshot(rows)
        write_snapshot(snapshot, OUT_PATH)
    except Exception:
        # API exception messages may contain private request URLs or response data.
        print('Demand refresh failed; the existing snapshot is unchanged. Check the dependencies, '
              'credentials, sheet access and timestamp format privately.', file=sys.stderr)
        return 1
    print(f'Saved date/EVC snapshot: {len(rows)} records; {skipped} invalid dates skipped.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
