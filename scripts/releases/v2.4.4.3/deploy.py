"""v2.4.4.3: 骰子抢宝箱 (Treasure Dash) maps — four maps chosen when a room is made (the old 7×7 as the starter map and
three larger ones with water, bridges, hills, grass and portals), item slots with uses, knife, sword, bow, scooter,
buckler and backpack, and places instead of a round limit. Rooms made before keep the old rules.

Reuses the v2.4.4.2 adapter and through it every earlier check (read-only Caddy check, the room-socket gates through
Caddy, the car file compared between the two containers, the board-game files, the navigator pages). Builds FROM the
running image. No new table and no new dependency: the change lives in the Treasure Dash game state inside play_rooms.
The maps are one file used by both services: Calendar runs play-treasure-maps.js and the page loads a byte-identical
copy (public/games/play/treasure-maps.js); verification compares the two in the running containers.
"""
import importlib.util
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CONFIG = json.loads((ROOT/'release-config.json').read_text(encoding='utf-8'))
source = ROOT/'prior_0442.py'
if not source.exists():
    source = ROOT.parent/'v2.4.4.2'/'deploy.py'
spec = importlib.util.spec_from_file_location('treasure_previous', source)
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

MAPS = {'calendar-app': '/app/play-treasure-maps.js', 'garyhub-lab': '/lab/public/games/play/treasure-maps.js'}
RUNNING = {'calendar-app': {'/app/play-treasure.js': 'function placeOrFinish(', '/app/play-treasure-maps.js': 'root.TreasureMaps = factory();',
                            '/app/releases/garyhub-2.4.4.3.json': '骰子抢宝箱'},
           'garyhub-lab': {'/lab/public/games/play/treasure.js': 'function picker()', '/lab/public/games/play/treasure-maps.js': 'root.TreasureMaps = factory();',
                           '/lab/public/games/play/play.js': 'field.preview', '/lab/games-host.cjs': 'monopoly\\.js|treasure-maps\\.js'}}


def verify():
    prior.verify()
    code = ("const fs=require('fs');"
            "for(const [file,text] of Object.entries(JSON.parse(process.argv[1])))"
            "if(!fs.readFileSync(file,'utf8').includes(text))throw Error('Release change missing: '+file)")
    for service, expected in RUNNING.items():
        if runtime.run(['docker', 'exec', service, 'node', '-e', code, json.dumps(expected)], False).returncode:
            raise RuntimeError('Release change missing in running container: '+service)
    # The server and the page use the same maps file.
    digest = "process.stdout.write(require('crypto').createHash('sha256').update(require('fs').readFileSync(process.argv[1])).digest('hex'))"
    sums = set()
    for service, path in MAPS.items():
        p = runtime.run(['docker', 'exec', service, 'node', '-e', digest, path], False)
        if p.returncode or len(p.stdout.strip()) != 64:
            raise RuntimeError('Treasure Dash maps file missing in '+service)
        sums.add(p.stdout.strip())
    if len(sums) != 1:
        raise RuntimeError('Treasure Dash maps differ between Calendar and the page')


runtime.verify_https = verify
if __name__ == '__main__':
    try:
        runtime.main()
    except Exception as error:
        runtime.say('STOPPED: '+str(error))
        sys.exit(1)
