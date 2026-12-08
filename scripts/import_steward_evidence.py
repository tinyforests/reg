#!/usr/bin/env python3
"""Preview or privately upload recorded garden photographs to the admin inbox.

The default is a local check. --upload requires ER_ADMIN_TOKEN in the environment.
Only image filenames already listed in the selected canonical evidence_log are
accepted, and every source must remain within the supplied private directory.
No public garden data, scores or sharing permissions are changed.
"""

import argparse
import base64
import hashlib
import json
import os
from pathlib import Path
import re
import sys
import urllib.error
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
MAX_BYTES = 4 * 1024 * 1024


def prepare(record_path, evidence_dir):
    record = json.loads(record_path.read_text())
    garden_id = record.get('garden_id', '')
    if not re.fullmatch(r'ER-[A-Za-z0-9-]{3,80}', garden_id):
        raise ValueError('The canonical record needs a valid garden_id.')
    directory = evidence_dir.resolve(strict=True)
    if not directory.is_dir():
        raise ValueError('The evidence directory must be a directory.')
    prepared, seen = [], set()
    for entry in record.get('evidence_log', []):
        filename = entry.get('filename', '')
        if not re.search(r'\.(?:jpe?g|png|webp)$', filename, re.I):
            continue
        if filename in seen:
            continue
        seen.add(filename)
        if Path(filename).name != filename:
            raise ValueError('Evidence filenames must not contain directory paths.')
        source = (directory / filename).resolve(strict=True)
        if directory not in source.parents or not source.is_file():
            raise ValueError('A photograph points outside the evidence directory.')
        data = source.read_bytes()
        if not data or len(data) > MAX_BYTES:
            raise ValueError('Each photograph must be between 1 byte and 4 MB.')
        if data.startswith(b'\xff\xd8\xff'):
            mime = 'image/jpeg'
        elif data.startswith(b'\x89PNG\r\n\x1a\n'):
            mime = 'image/png'
        elif data[:4] == b'RIFF' and data[8:12] == b'WEBP':
            mime = 'image/webp'
        else:
            raise ValueError('An evidence file is not a supported JPEG, PNG or WebP image.')
        received = entry.get('received', '')
        if not re.fullmatch(r'\d{4}-\d{2}-\d{2}', received):
            raise ValueError('Each photograph needs a recorded received date (YYYY-MM-DD).')
        digest = hashlib.sha256((garden_id + '\0' + filename + '\0' + received).encode() + data).hexdigest()
        prepared.append({
            'submission_type': 'steward_admin', 'action': 'upload_evidence',
            'garden_id': garden_id, 'request_id': 'evidence-' + digest[:32],
            'filename': filename, 'data_url': 'data:' + mime + ';base64,' + base64.b64encode(data).decode(),
            'received_at': received, 'caption': str(entry.get('kind') or 'Garden photograph'),
        })
    if not prepared:
        raise ValueError('No recorded photograph files were found to import.')
    return garden_id, prepared


def endpoint():
    source = (ROOT / 'js/reg-identity.js').read_text()
    match = re.search(r"var ENDPOINT\s*=\s*'([^']+)'", source)
    if not match or not match[1].startswith('https://script.google.com/macros/s/'):
        raise ValueError('The Registry endpoint could not be resolved from reg-identity.js.')
    return match[1]


def upload(url, payload, token):
    request = urllib.request.Request(url,
        data=json.dumps(dict(payload, admin_token=token)).encode(),
        headers={'Content-Type': 'text/plain;charset=utf-8'})
    try:
        with urllib.request.urlopen(request, timeout=60) as response:
            result = json.load(response)
    except (urllib.error.URLError, ValueError):
        # Do not print request bodies, credential-bearing data or raw server errors.
        raise RuntimeError('Upload response unavailable; retry safely with the same files.') from None
    if result.get('ok') is not True:
        raise RuntimeError('The Registry rejected the upload. Check admin access and deployment.')
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--record', type=Path, required=True)
    parser.add_argument('--directory', type=Path, required=True)
    parser.add_argument('--source', choices=('email', 'studio', 'steward'), default='email')
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--check', action='store_true', help='Check local evidence without network access (default).')
    mode.add_argument('--upload', action='store_true', help='Upload evidence privately using ER_ADMIN_TOKEN.')
    args = parser.parse_args()
    try:
        garden_id, records = prepare(args.record, args.directory)
        print(str(len(records)) + ' recorded photographs ready for ' + garden_id + '.')
        if not args.upload:
            print('Local check only. Nothing uploaded or published.')
            return 0
        token = os.environ.get('ER_ADMIN_TOKEN', '').strip()
        if not token:
            raise ValueError('Set ER_ADMIN_TOKEN in the environment before uploading; never pass it as an argument.')
        url = endpoint()
        for entry in records:
            entry['source'] = args.source
            result = upload(url, entry, token)
            print(entry['filename'] + (': already present.' if result.get('duplicate') else ': saved privately.'))
        return 0
    except (ValueError, RuntimeError, OSError) as error:
        print(str(error), file=sys.stderr)
        return 1


if __name__ == '__main__':
    sys.exit(main())
