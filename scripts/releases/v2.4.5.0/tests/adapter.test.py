import difflib,hashlib,importlib.util,json,re,subprocess,unittest
from pathlib import Path
try:import fcntl
except ImportError:fcntl=None
ROOT=Path(__file__).resolve().parents[4]
HERE=ROOT/'scripts/releases/v2.4.5.0'
PRIOR=ROOT/'scripts/releases/v2.4.4.4'
CONFIG=json.loads((HERE/'release-config.json').read_text(encoding='utf-8'))
BASE=CONFIG['reviewed_base_commit']
git=lambda *args:subprocess.check_output(['git',*args],cwd=ROOT)
# Read what Git stores (the index): a CRLF checkout of an unchanged text file is not a different release.
stored=lambda path:git('show',':'+Path(path).relative_to(ROOT).as_posix())
text=lambda path:stored(path).decode()
SHARED=['brand.css','hub-nav.js','hub-search.js','hub-search.css','hub-prefs.js','auth-redirect.js','favicon.svg','icons/icon-192.png','tools-catalog.js']
NEW_ASSETS=['/deadlines/index.html','/deadlines/deadlines.js','/deadlines/deadlines.css','/focus/index.html','/focus/focus.js','/focus/focus.css','/focus/sound.js','/academic/focus-week.js']
SUITES=['focus-deadlines-http.cjs','stones-maze-http.cjs']
def local(a):
 base=ROOT/('calendar-app/public' if a['host']=='calendar.garyhub.uk' else 'lab-service/public')
 if a['host']=='sites.garyhub.uk':base=base/'sites'
 if a['host']=='games.garyhub.uk':base=base/'games'
 route=a['route']
 rel=('homepage.html' if a['host']=='garyhub.uk' else 'index.html') if route=='/' else route.lstrip('/')+'index.html' if route.endswith('/') else route.lstrip('/')
 return base/('admin.html' if rel=='admin/index.html' else rel)
delta=lambda a,b:[l for l in difflib.unified_diff(a.splitlines(),b.splitlines(),lineterm='',n=0) if l[:1] in '+-' and l[:3] not in ('+++','---')]
strip=lambda lines:[l[0]+l[1:].strip() for l in lines]
container=lambda path:ROOT/('calendar-app/'+path[len('/app/'):] if path.startswith('/app/') else 'lab-service/'+path[len('/lab/'):])
class ReleaseTests(unittest.TestCase):
 def test_manifest_and_strict_baseline(self):
  m=json.loads((ROOT/'releases/2.4.5.0.json').read_text(encoding='utf-8'))
  self.assertEqual(CONFIG['version'],'2.4.5.0');self.assertEqual(CONFIG['requires_release'],'2.4.4.4');self.assertEqual(m['requires_release'],'2.4.4.4')
  self.assertEqual(CONFIG['baseline_adapter'],'scripts/releases/v2.4.4.4')
  self.assertEqual(BASE,m['reviewed_base_commit']);self.assertEqual(BASE,'9e82c55998c8435f24e3523126faa573d2210f14');self.assertFalse(m['production_verified'])
  self.assertIn("BASE = '"+BASE+"'",(HERE/'build-package.py').read_text())
  # The reviewed base is the merged v2.4.4.4 (PR #59); its tree is the v2.4.4.4 release commit, so no installed-tree patch is needed.
  self.assertEqual(git('rev-parse',BASE+'^{tree}'),git('rev-parse','8011caa^{tree}'))
  for key in ['installed_baseline_tree','support_installed_source_checkpoint']:self.assertNotIn(key,CONFIG);self.assertNotIn(key,m)
  self.assertEqual(CONFIG['installer_build'],'v2.4.5.0-r1');self.assertEqual(m['installer_revision'],'r1')
  previous=json.loads((ROOT/'releases/2.4.4.4.json').read_text(encoding='utf-8'))['protections']
  self.assertEqual(m['protections'][:len(previous)],previous)
  self.assertEqual(m['protections'][len(previous):],['course_feed_https_public_addresses_only','course_feed_address_never_shown_to_pages','course_feed_edited_or_deleted_tasks_respected',
   'course_feed_tables_without_user_foreign_keys','focus_records_owner_only_and_idempotent','focus_timer_guest_local_only','stones_moves_checked_on_server','stones_take_back_needs_consent',
   'stones_computer_uses_only_the_board','maze_runner_receives_only_cells_in_sight','maze_beacons_guide_only','room_frames_per_seat'])
  self.assertEqual(json.loads((ROOT/'releases/current.json').read_text())['manifest'],'releases/2.4.5.0.json')
 def test_runtime_and_asset_hashes(self):
  for group in ['asset_checksums','protected_asset_checksums','admin_asset_checksums','sites_asset_checksums','games_asset_checksums']:
   for a in CONFIG[group]:
    with self.subTest(host=a['host'],route=a['route']):self.assertEqual(hashlib.sha256(stored(container(a['file']) if 'file' in a else local(a))).hexdigest(),a['sha256'])
  for a in CONFIG['games_page_checksums']:
   self.assertEqual(a['file'],'/lab/public/games'+a['route']);self.assertEqual(hashlib.sha256(stored(container(a['file']))).hexdigest(),a['sha256'])
  previous=json.loads((PRIOR/'release-config.json').read_text(encoding='utf-8'))
  for group in ['games_page_checksums','protected_asset_checksums','admin_asset_checksums','sites_asset_checksums']:
   self.assertEqual([a['route'] for a in CONFIG[group]],[a['route'] for a in previous[group]],group)
  # New public pages and scripts are added at the end of their groups; nothing earlier moves or disappears.
  self.assertEqual([a['route'] for a in CONFIG['asset_checksums']],[a['route'] for a in previous['asset_checksums']]+NEW_ASSETS)
  self.assertEqual([a['route'] for a in CONFIG['games_asset_checksums']],[a['route'] for a in previous['games_asset_checksums']]+['/play/stones.js','/play/maze.js'])
  old={a['route']:a['sha256'] for a in previous['games_asset_checksums']}
  self.assertEqual([a['route'] for a in CONFIG['games_asset_checksums'] if old.get(a['route'])!=a['sha256']],['/play/play.css','/play/play.js','/play/stones.js','/play/maze.js'])
  # Pages behind a sign-in are never in the public groups (the deadlines and focus pages check sign-in in the page).
  for a in CONFIG['asset_checksums']:self.assertNotIn(a['route'],['/personalize/index.html','/lab/index.html','/admin/index.html'])
  for name,expected in CONFIG['stock_asset_sha256'].items():self.assertEqual(hashlib.sha256(stored(ROOT/'calendar-app/stocks'/name)).hexdigest(),expected)
 def test_shipped_files_keep_stored_line_endings(self):
  changed=[p for p in git('diff','--name-only',BASE,'--','calendar-app','lab-service').decode().split() if (ROOT/p).is_file()]
  for required in ['calendar-app/course-feeds.js','calendar-app/focus-api.js','calendar-app/play-stones.js','calendar-app/play-maze.js','calendar-app/play-rooms.js','calendar-app/extras.js',
                   'calendar-app/today-api.js','calendar-app/account-admin.js','calendar-app/preferences-api.js','calendar-app/releases/garyhub-2.4.5.0.json','calendar-app/public/deadlines/index.html',
                   'lab-service/hub-extras.cjs','lab-service/server.cjs','lab-service/games-host.cjs','lab-service/public/focus/focus.js','lab-service/public/games/play/stones.js',
                   'lab-service/public/games/play/maze.js','lab-service/public/academic/focus-week.js']:self.assertIn(required,changed)
  # The Treasure Dash and Tycoon rules, the car and the maps stay as they are.
  for unchanged in ['calendar-app/play-treasure.js','calendar-app/play-treasure-maps.js','calendar-app/play-monopoly.js','calendar-app/play-car.js','calendar-app/play-car-sim.js',
                    'lab-service/public/games/play/treasure.js','lab-service/public/games/play/monopoly.js','lab-service/public/games/play/board.js','lab-service/public/games/play/car.js',
                    'calendar-app/tasks-api.js','calendar-app/notify-api.js','calendar-app/reminder-worker.js']:self.assertNotIn(unchanged,changed)
  for path in changed+['scripts/releases/v2.4.5.0/variant-overrides/1.3.4.1/'+rel for rel in ['calendar-app/app.js','lab-service/server.cjs']]:
   with self.subTest(path=path):self.assertEqual((ROOT/path).read_bytes(),stored(ROOT/path))
 def test_capability_variant_matches_the_main_change(self):
  for rel in ['calendar-app/app.js','lab-service/server.cjs']:
   main=strip(delta(git('show',BASE+':'+rel).decode(),text(ROOT/rel)))
   variant=strip(delta(git('show',BASE+':scripts/releases/v2.4.4.4/variant-overrides/1.3.4.1/'+rel).decode(),text(HERE/'variant-overrides/1.3.4.1'/rel)))
   self.assertEqual(main,variant,rel)
  # app.js: only the version; server.cjs: the version, the focus record route in the proxy list and the /focus address.
  app=strip(delta(git('show',BASE+':calendar-app/app.js').decode(),text(ROOT/'calendar-app/app.js')));self.assertEqual(len(app),2);self.assertTrue(all('2.4.' in l for l in app))
  server=text(ROOT/'lab-service/server.cjs')
  self.assertIn('hubVersion:"2.4.5.0"',server);self.assertIn('hubVersion: "2.4.5.0"',text(ROOT/'calendar-app/app.js'))
  self.assertIn('|play|focus\\/sessions(?:\\/[0-9a-f-]{36}\\/remove)?|admin\\/users(',server)
  self.assertIn("if(url.pathname==='/focus'){res.writeHead(302,{Location:'/focus/'+url.search});return res.end();}",server)
 def test_shared_copies_and_one_asset_version(self):
  for name in SHARED:
   with self.subTest(name=name):self.assertEqual(stored(ROOT/'calendar-app/public'/name),stored(ROOT/'lab-service/public'/name))
  for name in ['knowledge.js','panel.js','panel.css','pet.js','boot.js']:
   self.assertEqual(stored(ROOT/'calendar-app/public/companion'/name),stored(ROOT/'lab-service/public/companion'/name))
  self.assertEqual(stored(ROOT/'calendar-app/play-car-sim.js'),stored(ROOT/'lab-service/public/games/play/car-sim.js'))
  self.assertEqual(stored(ROOT/'calendar-app/play-treasure-maps.js'),stored(ROOT/'lab-service/public/games/play/treasure-maps.js'))
  for line in [l for l in git('grep','-n','-F','2.4.4.4','--','calendar-app','lab-service').decode().splitlines() if not l.startswith('calendar-app/releases/')]:
   self.assertNotRegex(line,r'\?v=2\.4\.4\.4|hubVersion|"version"|RELEASE=',line)
  self.assertIn("RELEASE='v2.4.5.0'",text(ROOT/'lab-service/academic.cjs'));self.assertEqual(json.loads(text(ROOT/'lab-service/public/academic/release.json'))['version'],'v2.4.5.0')
  for page in ['lab-service/public/games/index.html','lab-service/public/games/dream/index.html','lab-service/public/games/play/index.html','lab-service/public/focus/index.html','calendar-app/public/deadlines/index.html']:
   self.assertNotIn('style=',text(ROOT/page));self.assertNotRegex(text(ROOT/page),r'<script>(?!</)')
   for ref in re.findall(r'(?:src|href)="(/[^"?]+\.(?:js|css))\?v=([\d.]+)"',text(ROOT/page)):self.assertEqual(ref[1],'2.4.5.0',page+' '+ref[0])
  # The tool catalogue, the preferences list, the search map and the login return addresses know the new pages.
  self.assertIn("{id:'focus'",text(ROOT/'lab-service/public/tools-catalog.js'));self.assertIn("'pdf', 'navigator', 'focus'];",text(ROOT/'calendar-app/preferences-api.js'))
  self.assertIn("focus: 'https://tools.garyhub.uk/focus/'",text(ROOT/'lab-service/public/hub-search.js'))
  redirect=text(ROOT/'lab-service/public/auth-redirect.js');self.assertIn("'/reading/','/deadlines/']",redirect);self.assertIn("'/useful/site-navigator/','/focus/']",redirect)
  self.assertIn('<li data-tool="focus" data-guest><a class="tool-link" href="/focus/">',text(ROOT/'lab-service/public/index.html'))
 def test_new_entry_points(self):
  feeds=text(ROOT/'calendar-app/course-feeds.js')
  for marker in ["if (url.protocol !== 'https:') throw fail(400, '只支持 https:// 或 webcal:// 开头的地址');","if (url.port && url.port !== '443')",
                 "if (!list.length || list.some(entry => privateAddress(entry.address)))","url = checkedUrl(new URL(result.redirect, url).href);",
                 "const untouched = task.status !== 'done' && task.title === before.title","if (old.dismissed) { result.deleted++; continue; }",
                 "source: masked(row.url)","u.enabled=1 AND COALESCE(u.deletion_pending,0)=0"]:self.assertIn(marker,feeds)
  # The full address never goes to a page: only the masked one.
  self.assertNotRegex(feeds[feeds.index('async function publicFeed'):feeds.index('async function accountZone')],r'url: row\.url|\burl\b:\s*row')
  focus=text(ROOT/'calendar-app/focus-api.js')
  for marker in ["if (existing) { if (existing.user_id !== userId) throw fail(409, '记录编号冲突，请重试'); return {saved: false, repeat: true}; }",
                 "'DELETE FROM focus_sessions WHERE id=? AND user_id=?'","if (req.body?.accountId !== req.session.user.id)"]:self.assertIn(marker,focus)
  stones=text(ROOT/'calendar-app/play-stones.js')
  for marker in ["if (state.colors[seat] !== state.turn) throw fail(409, '还没轮到你');","if (state.undo) throw fail(409, '请先回应悔棋请求');",
                 "if (data.accept !== true) { state.lastUndo = {by, accepted: false}; return; }",
                 "if (!result) throw fail(400, p === state.ko ?","// No random noise here: a move cut off by the search returns a bound"]:self.assertIn(marker,stones)
  maze=text(ROOT/'calendar-app/play-maze.js')
  for marker in ["if (seat === state.guideSeat) return {...base, g: guardCells(state)};","maze: guide ? state.maze : null","if (seat !== state.guideSeat) throw fail(403, '只有导航员可以放信标');",
                 "if (!state || state.phase === 'finished' || seat !== runnerSeat(state)"]:self.assertIn(marker,maze)
  rooms=text(ROOT/'calendar-app/play-rooms.js')
  self.assertIn("conn.send(JSON.stringify({t: 'f', s: now, d: game.frame(room.state, seatOf(room, userId))}))",rooms)
  self.assertIn("stones: require('./play-stones'), maze: require('./play-maze')};",rooms)
  hosts=text(ROOT/'lab-service/games-host.cjs');self.assertIn('monopoly\\.js|treasure-maps\\.js|stones\\.js|maze\\.js))$/;',hosts)
  extras=text(ROOT/'lab-service/hub-extras.cjs');self.assertIn("const ROUTES = new Set(['/api/hub/today', '/api/hub/search', '/api/hub/focus']);",extras)
  self.assertIn("'site_permission_incidents','course_feed_items','course_feeds','focus_sessions'];",text(ROOT/'calendar-app/account-admin.js'))
  self.assertEqual(json.loads(text(ROOT/'calendar-app/package.json'))['dependencies'],json.loads(git('show',BASE+':calendar-app/package.json').decode())['dependencies'])
  # No audio file: the sounds are made in the page.
  self.assertEqual([p for p in git('diff','--name-only',BASE,'--','lab-service/public/focus').decode().split() if not p.endswith(('.js','.css','.html'))],[])
 def test_isolation_inputs(self):
  previous=json.loads((PRIOR/'release-config.json').read_text(encoding='utf-8'))
  self.assertEqual(CONFIG['isolation_checks'],previous['isolation_checks']+SUITES)
  for suite in SUITES:self.assertEqual(CONFIG['test_inputs'][suite],'scripts/releases/v2.4.5.0/tests/'+suite)
  self.assertEqual(CONFIG['test_inputs']['asset-checks.json'],'scripts/releases/v2.4.5.0/release-config.json')
  self.assertEqual({k:v for k,v in CONFIG['test_inputs'].items() if k not in SUITES+['asset-checks.json']},{k:v for k,v in previous['test_inputs'].items() if k!='asset-checks.json'})
  for path in list(CONFIG['test_inputs'].values())+list(CONFIG['support_files'].values()):self.assertTrue((ROOT/path).is_file(),path)
  self.assertEqual(CONFIG['support_files'],{**previous['support_files'],'prior_0444.py':'scripts/releases/v2.4.4.4/deploy.py'})
  # Each new suite signs in from its own documentation addresses, so the shared login limit is untouched.
  for suite,ips in [('focus-deadlines-http.cjs',["'192.0.2.245'","'192.0.2.246'"]),('stones-maze-http.cjs',["'192.0.2.247'","'192.0.2.248'"])]:
   body=text(HERE/'tests'/suite)
   for ip in ips:
    self.assertIn(ip,body)
    for other in [p for p in CONFIG['test_inputs'].values() if p.endswith('.cjs') and not p.endswith(suite)]:self.assertNotIn(ip,text(ROOT/other),other)
  self.assertIn('FOCUS DEADLINES HTTP PASS',text(HERE/'tests/focus-deadlines-http.cjs'));self.assertIn('STONES MAZE HTTP PASS',text(HERE/'tests/stones-maze-http.cjs'))
  self.assertEqual(git('diff','--name-only',BASE,'--','scripts/updater','scripts/releases/v2.4.4.4','scripts/releases/v2.4.4.3','scripts/releases/v2.4.3.2').decode().strip(),'')
 @unittest.skipUnless(fcntl,'deploy_runtime.py needs Linux')
 def test_deploy_reuses_prior_checks(self):
  deploy=self.load()
  self.assertIs(deploy.runtime.verify_https,deploy.verify);self.assertEqual(deploy.runtime.VERSION,'2.4.5.0');self.assertEqual(deploy.runtime.REQUIRES,'2.4.4.4')
  self.assertEqual(sorted(deploy.runtime.HOOKS),['prepare'],'Caddy is still only read')
  module=deploy.prior
  while module is not None:self.assertEqual(module.CONFIG['version'],'2.4.5.0');module=getattr(module,'prior',None)
  # Every adapter in the chain still finds its marker in this release's files.
  module=deploy
  while module is not None:
   for service,expected in getattr(module,'RUNNING',{}).items():
    for path,marker in expected.items():
     with self.subTest(adapter=module.__name__,path=path):self.assertIn(marker,text(container(path)))
   module=getattr(module,'prior',None)
  calls=[]
  class Done:returncode=0;stdout='a'*64
  class Failed:returncode=1;stdout=''
  deploy.prior.verify=lambda:calls.append('older')
  deploy.runtime.run=lambda args,check=True:(calls.append(args[2]),Done())[1]
  deploy.verify()
  self.assertEqual(calls,['older','calendar-app','garyhub-lab'])
  deploy.runtime.run=lambda args,check=True:Failed() if args[2]=='garyhub-lab' else Done()
  with self.assertRaisesRegex(RuntimeError,'Release change missing in running container: garyhub-lab'):deploy.verify()
 def load(self):
  spec=importlib.util.spec_from_file_location('deploy_0450_under_test',HERE/'deploy.py');deploy=importlib.util.module_from_spec(spec);spec.loader.exec_module(deploy)
  return deploy
 def test_installer_version_placeholders_and_completion(self):
  s=(HERE/'Install-GaryHub.template.ps1').read_text(encoding='utf-8-sig')
  for key in ['RELEASE_VERSION','REQUIRES_VERSION','PACKAGE_SHA256','INSTALLER_BUILD_ID']:self.assertIn(key,s)
  self.assertIn('Course deadlines import at https://calendar.garyhub.uk/deadlines/, the focus timer at https://tools.garyhub.uk/focus/, and Classic Boards and Maze Duo at https://games.garyhub.uk/play/ are live.',s)
  # v2.4.3.4-r1 wrote an apostrophe inside this single-quoted PowerShell string and the installer did not parse.
  done=re.search(r"Write-Host \('COMPLETE v'\+\$version\+'(.*)'\)\}?",s);self.assertIsNotNone(done);self.assertNotIn("'",done.group(1).replace("''",''))
  for stale in ['Treasure Dash','four maps','site-navigator','Tycoon','GLM']:self.assertNotIn(stale,s)
  prior=(PRIOR/'Install-GaryHub.template.ps1').read_text(encoding='utf-8-sig').replace('\r\n','\n')
  self.assertEqual(len(delta(prior,s.replace('\r\n','\n'))),2)
 def test_release_notice(self):
  r=json.loads((ROOT/'calendar-app/releases/garyhub-2.4.5.0.json').read_text(encoding='utf-8'));self.assertEqual(r['version'],'garyhub-2.4.5.0');self.assertEqual(r['date'],'2026-12-01')
  self.assertEqual([n['scope'] for n in r['notes']],['calendar','home'])
  self.assertIn('课程截止日期',r['notes'][0]['title']);self.assertIn('专注计时',r['notes'][1]['title'])
  for words in ['ICS','Canvas','预览','提醒','6 小时','立即同步','不会被覆盖','最多 5 个来源']:self.assertIn(words,r['notes'][0]['body'])
  for words in ['tools.garyhub.uk/focus/','白噪声','雨声','学习中心','games.garyhub.uk','棋类对弈','五子棋','围棋','黑白棋','悔棋','双人迷宫','导航员','探路者']:self.assertIn(words,r['notes'][1]['body'])
if __name__=='__main__':unittest.main()
