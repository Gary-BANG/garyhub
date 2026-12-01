"""v2.4.5.1: the Go computer's normal and smart levels play with a KataGo network (Calendar go-net.js, run in a worker
thread by go-think.js; the CC0 g170 b6c96 model ships in calendar-app/go-net/), counting suggests dead stones from the
network's view; the room loop asks a computer again when its move is due (play-rooms.js, {wait} while a worker is
still thinking). The focus timer sets focus and break lengths under the dial (+5 minutes once running) and puts white
noise beside the controls, playing as soon as it is picked.

Reuses the v2.4.5.0 adapter and through it every earlier check. Builds FROM the running image. No new table, route,
dependency or file route; the model file is read only by the worker, from inside the application folder. Rollback to
v2.4.5.0 leaves nothing behind but the release notes.
"""
import importlib.util
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CONFIG = json.loads((ROOT/'release-config.json').read_text(encoding='utf-8'))
source = ROOT/'prior_0450.py'
if not source.exists():
    source = ROOT.parent/'v2.4.5.0'/'deploy.py'
spec = importlib.util.spec_from_file_location('go_network_previous', source)
prior = importlib.util.module_from_spec(spec)
spec.loader.exec_module(prior)
runtime = prior.runtime
# The earlier modules configured themselves from the file next to them; point everything at this release.
module = prior
while module is not None:
    module.CONFIG = CONFIG
    if getattr(module, 'checks', None) is not None:
        module.checks.CONFIG = CONFIG
    module = getattr(module, 'prior', None)
# Caddy is still only read (v2.4.3.0's phase-1 check); nothing is written or restored.
prepare_caddy = runtime.HOOKS['prepare']
runtime.configure(ROOT, CONFIG)
runtime.HOOKS.update(prepare=prepare_caddy)

MODEL = {'file': '/app/go-net/g170-b6c96-s175395328-d26788732.bin.gz', 'sha256': 'f57fddf4672364d385d6ab177364ab819810d1123e229cb2649c4f337a2160b1'}
RUNNING = {'calendar-app': {'/app/go-net.js': "function think(net, job", '/app/go-think.js': 'g170-b6c96-s175395328-d26788732.bin.gz',
                            '/app/play-stones.js': "require('./go-think')", '/app/play-rooms.js': 'fire: true',
                            '/app/go-net/README.md': 'f57fddf4672364d385d6ab177364ab819810d1123e229cb2649c4f337a2160b1', '/app/releases/garyhub-2.4.5.1.json': '围棋电脑换成神经网络'},
           'garyhub-lab': {'/lab/public/focus/focus.js': 'fx-len-focus', '/lab/public/focus/index.html': 'id="fx-lengths"',
                           '/lab/public/games/play/stones.js': 'KataGo'}}


def verify():
    prior.verify()
    code = ("const fs=require('fs');"
            "for(const [file,text] of Object.entries(JSON.parse(process.argv[1])))"
            "if(!fs.readFileSync(file,'utf8').includes(text))throw Error('Release change missing: '+file)")
    for service, expected in RUNNING.items():
        if runtime.run(['docker', 'exec', service, 'node', '-e', code, json.dumps(expected)], False).returncode:
            raise RuntimeError('Release change missing in running container: '+service)
    # The network file is the reviewed one, byte for byte.
    model = ("const h=require('crypto').createHash('sha256').update(require('fs').readFileSync(process.argv[1])).digest('hex');"
             "if(h!==process.argv[2])throw Error('Go network differs: '+h)")
    if runtime.run(['docker', 'exec', 'calendar-app', 'node', '-e', model, MODEL['file'], MODEL['sha256']], False).returncode:
        raise RuntimeError('Go network file missing or changed in the running Calendar container')


runtime.verify_https = verify
if __name__ == '__main__':
    try:
        runtime.main()
    except Exception as error:
        runtime.say('STOPPED: '+str(error))
        sys.exit(1)
