"""v2.4.4.4: 骰子抢宝箱 (Treasure Dash) moves — a player may pick the walk (and the server's own walk goes round spikes
while carrying a chest on a map), an item that does not fit waits for the player to swap it in or leave it, and two
players on one tile may rob each other before or after rolling, one attack a turn.

Reuses the v2.4.4.3 adapter and through it every earlier check (read-only Caddy check, the room-socket gates through
Caddy, the car file and the Treasure Dash maps file compared between the two containers, the board-game files, the
navigator pages). Builds FROM the running image. No new table, file route or dependency: the change lives in the
Treasure Dash rules, its page script and the room stylesheet; the new fields sit in the game state inside play_rooms.
"""
import importlib.util
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CONFIG = json.loads((ROOT/'release-config.json').read_text(encoding='utf-8'))
source = ROOT/'prior_0443.py'
if not source.exists():
    source = ROOT.parent/'v2.4.4.3'/'deploy.py'
spec = importlib.util.spec_from_file_location('treasure_moves_previous', source)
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

RUNNING = {'calendar-app': {'/app/play-treasure.js': 'function checkWalk(', '/app/releases/garyhub-2.4.4.4.json': '骰子抢宝箱'},
           'garyhub-lab': {'/lab/public/games/play/treasure.js': 'function offerBox()', '/lab/public/games/play/play.css': '.tr-offer{'}}


def verify():
    prior.verify()
    code = ("const fs=require('fs');"
            "for(const [file,text] of Object.entries(JSON.parse(process.argv[1])))"
            "if(!fs.readFileSync(file,'utf8').includes(text))throw Error('Release change missing: '+file)")
    for service, expected in RUNNING.items():
        if runtime.run(['docker', 'exec', service, 'node', '-e', code, json.dumps(expected)], False).returncode:
            raise RuntimeError('Release change missing in running container: '+service)


runtime.verify_https = verify
if __name__ == '__main__':
    try:
        runtime.main()
    except Exception as error:
        runtime.say('STOPPED: '+str(error))
        sys.exit(1)
