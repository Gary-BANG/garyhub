import hashlib
import importlib.util
import json
from pathlib import Path
import unittest

HERE = Path(__file__).resolve().parent.parent
ROOT = HERE.parents[2]
CONFIG = json.loads((HERE/'release-config.json').read_text())

class ReleaseTests(unittest.TestCase):
    def test_prior_gates_and_inputs(self):
        previous = json.loads((ROOT/CONFIG['baseline_adapter']/'release-config.json').read_text())
        self.assertEqual(CONFIG['requires_release'], previous['version'])
        self.assertEqual(CONFIG['isolation_checks'], previous['isolation_checks'] + ['ferry-http.cjs'])
        self.assertEqual(CONFIG['test_inputs']['asset-checks.json'], str(HERE.relative_to(ROOT)/'release-config.json'))
        for source in (*CONFIG['support_files'].values(), *CONFIG['test_inputs'].values()):
            self.assertTrue((ROOT/source).is_file(), source)

    def test_both_capabilities(self):
        for prefix in (ROOT, HERE/'variant-overrides/1.3.4.1'):
            self.assertIn('hubVersion: "2.4.6.0"', (prefix/'calendar-app/app.js').read_text())
            server = (prefix/'lab-service/server.cjs').read_text()
            self.assertIn('hubVersion:"2.4.6.0"', server)
            self.assertIn('|play|ferry|focus', server)
        spec = importlib.util.spec_from_file_location('ferry_release_test', HERE/'deploy.py')
        release = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(release)
        self.assertEqual(release.runtime.CONFIG['requires_release'], '2.4.5.1')
        self.assertIs(release.runtime.verify_https, release.verify)

    def test_game_files(self):
        for a in CONFIG['games_page_checksums'] + CONFIG['games_asset_checksums']:
            path = ROOT/'lab-service/public/games'/a['route'].lstrip('/')
            self.assertEqual(hashlib.sha256(path.read_bytes()).hexdigest(), a['sha256'], str(path))
        for app in ['calendar-app', 'lab-service']:
            self.assertIn("'/ferry/'", (ROOT/app/'public/auth-redirect.js').read_text())
        self.assertTrue((ROOT/'games/ferry/src/assets/martial.webp').is_file())

if __name__ == '__main__':
    unittest.main()
