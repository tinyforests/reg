"""Checks safe, repeatable backfill preparation without contacting the backend."""
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

spec = importlib.util.spec_from_file_location('evidence_import', Path(__file__).with_name('import_steward_evidence.py'))
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class EvidenceImportTests(unittest.TestCase):
    def test_recorded_images_only_and_repeatable_ids(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            photo = root / 'photo.jpg'
            photo.write_bytes(b'\xff\xd8\xff' + b'fixture')
            (root / 'unrelated.jpg').write_bytes(b'\xff\xd8\xff' + b'not selected')
            record = root / 'record.json'
            data = {'garden_id': 'ER-AU-TEST-001', 'evidence_log': [
                {'filename': 'photo.jpg', 'received': '2026-12-01'},
                {'filename': 'photo.jpg', 'received': '2026-12-01'},
                {'filename': 'plants.xlsx', 'received': '2026-12-01'}]}
            record.write_text(json.dumps(data))
            before = record.read_bytes()
            first = module.prepare(record, root)[1]
            second = module.prepare(record, root)[1]
            self.assertEqual(len(first), 1)
            self.assertEqual(first[0]['request_id'], second[0]['request_id'])
            self.assertEqual(first[0]['received_at'], '2026-12-01')
            self.assertNotIn('admin_token', first[0])
            self.assertEqual(record.read_bytes(), before)
            photo.write_bytes(b'\xff\xd8\xff' + b'changed')
            self.assertNotEqual(first[0]['request_id'], module.prepare(record, root)[1][0]['request_id'])

    def test_rejects_paths_and_symlink_escape(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            private = root / 'private'
            private.mkdir()
            outside = root / 'outside.jpg'
            outside.write_bytes(b'\xff\xd8\xfffixture')
            record = root / 'record.json'
            for name in ['../outside.jpg', str(outside)]:
                record.write_text(json.dumps({'garden_id': 'ER-AU-TEST-001', 'evidence_log': [
                    {'filename': name, 'received': '2026-12-01'}]}))
                with self.assertRaises(ValueError):
                    module.prepare(record, private)
            (private / 'linked.jpg').symlink_to(outside)
            record.write_text(json.dumps({'garden_id': 'ER-AU-TEST-001', 'evidence_log': [
                {'filename': 'linked.jpg', 'received': '2026-12-01'}]}))
            with self.assertRaises(ValueError):
                module.prepare(record, private)

    def test_rejects_disguised_image(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / 'image.jpg').write_text('<svg onload="alert(1)"></svg>')
            record = root / 'record.json'
            record.write_text(json.dumps({'garden_id': 'ER-AU-TEST-001', 'evidence_log': [
                {'filename': 'image.jpg', 'received': '2026-12-01'}]}))
            with self.assertRaises(ValueError):
                module.prepare(record, root)


if __name__ == '__main__':
    unittest.main()
