"""v2.4.5.0: course deadlines imported from calendar links (Calendar course-feeds.js and /deadlines/), the focus timer
(Tools /focus/, records in Calendar focus-api.js, shown in Study Hub and on the homepage), and two room games:
棋类对弈 (play-stones.js: gomoku, go, reversi with computer players) and 双人迷宫 (play-maze.js, per-seat frames).

Reuses the v2.4.4.4 adapter and through it every earlier check (read-only Caddy check, the room-socket gates through
Caddy, the car and Treasure Dash files compared between the two containers, the board-game files, the navigator
pages). Builds FROM the running image. Three new tables (course_feeds, course_feed_items, focus_sessions) without
foreign keys, created by the app at start and listed for account deletion; no new file route outside the existing
static folders, no new dependency. The course-feed worker fetches only https addresses on port 443 that resolve to
public addresses, every six hours.

Rollback to v2.4.4.4 keeps the new tables and the tasks they created; rooms of the two new games cannot be opened by
v2.4.4.4 and are cleared by its hourly sweep (lobbies after 30 minutes, games after 7 days).
"""
import importlib.util
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CONFIG = json.loads((ROOT/'release-config.json').read_text(encoding='utf-8'))
source = ROOT/'prior_0444.py'
if not source.exists():
    source = ROOT.parent/'v2.4.4.4'/'deploy.py'
spec = importlib.util.spec_from_file_location('study_boards_previous', source)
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

RUNNING = {'calendar-app': {'/app/course-feeds.js': 'function checkedUrl(input)', '/app/focus-api.js': "app.post('/api/hub/focus/sessions'",
                            '/app/play-stones.js': "id: 'stones'", '/app/play-maze.js': 'perSeat: true', '/app/play-rooms.js': 'game.realtime.perSeat',
                            '/app/extras.js': 'courseFeeds.start(db);', '/app/account-admin.js': "'course_feed_items','course_feeds','focus_sessions'",
                            '/app/public/deadlines/deadlines.js': '/api/course-feeds/preview', '/app/releases/garyhub-2.4.5.0.json': '专注计时'},
           'garyhub-lab': {'/lab/hub-extras.cjs': "'/api/hub/focus'", '/lab/server.cjs': 'focus\\/sessions', '/lab/public/focus/focus.js': '/api/hub/focus/sessions',
                           '/lab/public/games/play/stones.js': "window.Play.register('stones'", '/lab/public/games/play/maze.js': "window.Play.register('maze'",
                           '/lab/games-host.cjs': 'treasure-maps\\.js|stones\\.js|maze\\.js'}}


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
