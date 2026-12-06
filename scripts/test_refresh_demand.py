"""Offline regression tests for the public date/EVC export; synthetic values only."""
import contextlib
import io
import json
import os
from pathlib import Path
import sys
import tempfile
import types
import unittest
from unittest.mock import MagicMock, patch

sys.path.insert(0, os.path.dirname(__file__))
import refresh_demand as demand


class DemandExportTests(unittest.TestCase):
    def test_parse_dates_and_only_approved_fields(self):
        rows, skipped = demand.parse_rows([
            ['12/6/2026 09:15:00', '055', 'Example woodland', 'unapproved trailing value'],
            ['2/29/2024 00:00:00', '55', '55'],
            ['2/29/2026 00:00:00', '55', 'Example woodland'],
            ['missing columns'],
            ['bad date', '55', 'Example woodland'],
            ['12/6/2026 09:15:00', '', ''],
        ])
        self.assertEqual(skipped, 3)
        self.assertEqual(rows, [
            {'date': '2026-12-06', 'evc_code': 55, 'evc_name': 'Example woodland'},
            {'date': '2024-02-29', 'evc_code': 55, 'evc_name': ''},
            {'date': '2026-12-06', 'evc_code': '', 'evc_name': ''},
        ])

    def test_counts_match_records_and_private_fields_are_dropped(self):
        rows = [
            {'date': '2026-12-06', 'evc_code': 55, 'evc_name': 'Example woodland',
             'address': 'Synthetic private field', 'lat': 'withheld', 'lng': 'withheld'},
            {'date': '2026-11-30', 'evc_code': 55, 'evc_name': 'Example woodland'},
            {'date': '2026-12-01', 'evc_code': 'unresolved', 'evc_name': ''},
        ]
        snapshot = demand.build_snapshot(rows, generated='2026-12-06')
        self.assertEqual(snapshot['total'], 3)
        self.assertEqual(snapshot['date_from'], '2026-11-30')
        self.assertEqual(snapshot['date_to'], '2026-12-06')
        self.assertEqual(snapshot['by_evc'], [
            {'evc_code': 55, 'evc_name': 'Example woodland', 'count': 2},
            {'evc_code': 'unresolved', 'evc_name': '', 'count': 1},
        ])
        self.assertEqual(snapshot['by_month'], [
            {'month': '2026-11', 'count': 1}, {'month': '2026-12', 'count': 2},
        ])
        for row in snapshot['lookups']:
            self.assertEqual(set(row), {'date', 'evc_code', 'evc_name'})
        self.assertNotIn('Synthetic private field', json.dumps(snapshot))
        self.assertNotIn('withheld', json.dumps(snapshot))

    def test_empty_snapshot(self):
        snapshot = demand.build_snapshot([], generated='2026-12-06')
        self.assertEqual(snapshot['total'], 0)
        self.assertEqual(snapshot['lookups'], [])
        self.assertEqual(snapshot['by_evc'], [])
        self.assertEqual(snapshot['by_month'], [])
        self.assertEqual(snapshot['date_from'], '')
        self.assertEqual(snapshot['date_to'], '')

    def test_fetch_requests_no_personal_columns_and_keeps_row_alignment(self):
        service = MagicMock()
        service.spreadsheets().values().batchGet().execute.return_value = {'valueRanges': [
            {'values': [['12/6/2026 09:15:00'], [], ['12/6/2026 10:15:00']]},
            {'values': [['55', 'Example woodland'], ['175', 'Example grassland']]},
        ]}
        build = MagicMock(return_value=service)
        discovery = types.ModuleType('googleapiclient.discovery')
        discovery.build = build
        modules = {'googleapiclient': types.ModuleType('googleapiclient'),
                   'googleapiclient.discovery': discovery}
        with patch.dict(sys.modules, modules), patch.object(demand, 'get_credentials', return_value='fake'):
            rows = demand.fetch_rows('synthetic-sheet-id')
        self.assertEqual(rows, [
            ['12/6/2026 09:15:00', '55', 'Example woodland'],
            ['', '175', 'Example grassland'],
            ['12/6/2026 10:15:00', '', ''],
        ])
        service.spreadsheets().values().batchGet.assert_called_with(
            spreadsheetId='synthetic-sheet-id', ranges=['Sheet1!A2:A', 'Sheet1!E2:F'],
            majorDimension='ROWS', valueRenderOption='FORMATTED_VALUE')
        build.assert_called_once_with('sheets', 'v4', credentials='fake', cache_discovery=False)

    def test_failed_atomic_replace_keeps_previous_file(self):
        with tempfile.TemporaryDirectory() as folder:
            output = Path(folder) / 'snapshot.json'
            output.write_text('previous snapshot')
            with patch.object(demand.os, 'replace', side_effect=OSError('synthetic failure')):
                with self.assertRaises(OSError):
                    demand.write_snapshot({'lookups': []}, str(output))
            self.assertEqual(output.read_text(), 'previous snapshot')
            self.assertEqual([p.name for p in Path(folder).iterdir()], ['snapshot.json'])

    def test_missing_configuration_retains_existing_snapshot(self):
        stderr = io.StringIO()
        with patch.dict(os.environ, {}, clear=True), contextlib.redirect_stderr(stderr), \
                patch.object(demand, 'fetch_rows') as fetch, patch.object(demand, 'write_snapshot') as write:
            self.assertEqual(demand.main(), 1)
        fetch.assert_not_called()
        write.assert_not_called()
        self.assertIn('EVC_LOOKUP_SHEET_ID', stderr.getvalue())

    def test_remote_error_details_are_never_printed(self):
        stderr = io.StringIO()
        with patch.dict(os.environ, {'EVC_LOOKUP_SHEET_ID': 'synthetic-sheet-id'}), \
                patch.object(demand, 'fetch_rows', side_effect=RuntimeError('private-request-sentinel')), \
                patch.object(demand, 'write_snapshot') as write, contextlib.redirect_stderr(stderr):
            self.assertEqual(demand.main(), 1)
        write.assert_not_called()
        self.assertNotIn('private-request-sentinel', stderr.getvalue())
        self.assertNotIn('synthetic-sheet-id', stderr.getvalue())
        self.assertIn('unchanged', stderr.getvalue())

    def test_invalid_source_does_not_replace_snapshot(self):
        with patch.dict(os.environ, {'EVC_LOOKUP_SHEET_ID': 'synthetic-sheet-id'}), \
                patch.object(demand, 'fetch_rows', return_value=[['bad date', '55', 'Example woodland']]), \
                patch.object(demand, 'write_snapshot') as write, contextlib.redirect_stderr(io.StringIO()):
            self.assertEqual(demand.main(), 1)
        write.assert_not_called()

    def test_success_writes_ascii_snapshot_without_logging_records(self):
        with tempfile.TemporaryDirectory() as folder:
            output = Path(folder) / 'snapshot.json'
            stdout = io.StringIO()
            with patch.dict(os.environ, {'EVC_LOOKUP_SHEET_ID': 'synthetic-sheet-id'}), \
                    patch.object(demand, 'fetch_rows', return_value=[['12/6/2026 09:15:00', '55', 'Exämple woodland']]), \
                    patch.object(demand, 'OUT_PATH', str(output)), contextlib.redirect_stdout(stdout):
                self.assertEqual(demand.main(), 0)
            snapshot = json.loads(output.read_text(encoding='ascii'))
            self.assertEqual(snapshot['total'], 1)
            self.assertEqual(snapshot['by_evc'][0]['count'], 1)
            self.assertNotIn('woodland', stdout.getvalue())
            self.assertNotIn('2026-12-06', stdout.getvalue())


if __name__ == '__main__':
    unittest.main()
