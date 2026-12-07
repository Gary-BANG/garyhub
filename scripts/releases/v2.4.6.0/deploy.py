"""Strict v2.4.5.1 upgrade. Carry forward game-host, model, backup and rollback checks."""
import importlib.util
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent
CONFIG = json.loads((ROOT/'release-config.json').read_text())
source = ROOT/'prior_0451.py'
if not source.exists():
    source = ROOT.parent/'v2.4.5.1'/'deploy.py'
spec = importlib.util.spec_from_file_location('ferry_previous', source)
prior = importlib.util.module_from_spec(spec)
spec.loader.exec_module(prior)
runtime = prior.runtime
prepare = runtime.HOOKS['prepare']
module = prior
while module is not None:
    module.CONFIG = CONFIG
    checks = getattr(module, 'checks', None)
    if checks is not None:
        checks.CONFIG = CONFIG
    for paths in getattr(module,'RUNNING',{}).values():
        for path in list(paths):
            if path.endswith('/public/auth-redirect.js'):
                paths[path] = "'https://games.garyhub.uk':['/','/dream/','/play/','/ferry/']"
    module = getattr(module, 'prior', None)
runtime.configure(ROOT, CONFIG)
runtime.HOOKS.update(prepare=prepare)

def verify():
    prior.verify()
    result = runtime.run(['docker','exec','calendar-app','node','-e',
        "const a=require('/app/ferry-api'), e=require('/app/ferry-engine');if(typeof a.service!=='function'||typeof e.frame!=='function')process.exit(1)"],False)
    if result.returncode:
        raise RuntimeError('Ferry service or simulation did not load')
runtime.verify_https = verify
if __name__ == '__main__':
    try:
        runtime.main()
    except Exception as exc:
        runtime.say('STOPPED: '+str(exc))
        sys.exit(1)
