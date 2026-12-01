import difflib,hashlib,importlib.util,json,re,subprocess,unittest
from pathlib import Path
try:import fcntl
except ImportError:fcntl=None
ROOT=Path(__file__).resolve().parents[4]
HERE=ROOT/'scripts/releases/v2.4.5.1'
PRIOR=ROOT/'scripts/releases/v2.4.5.0'
CONFIG=json.loads((HERE/'release-config.json').read_text(encoding='utf-8'))
BASE=CONFIG['reviewed_base_commit']
MODEL='calendar-app/go-net/g170-b6c96-s175395328-d26788732.bin.gz'
MODEL_SHA='f57fddf4672364d385d6ab177364ab819810d1123e229cb2649c4f337a2160b1'
git=lambda *args:subprocess.check_output(['git',*args],cwd=ROOT)
# Read what Git stores (the index): a CRLF checkout of an unchanged text file is not a different release.
stored=lambda path:git('show',':'+Path(path).relative_to(ROOT).as_posix())
text=lambda path:stored(path).decode()
SHARED=['brand.css','hub-nav.js','hub-search.js','hub-search.css','hub-prefs.js','auth-redirect.js','favicon.svg','icons/icon-192.png','tools-catalog.js']
SUITES=['go-focus-http.cjs']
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
  m=json.loads((ROOT/'releases/2.4.5.1.json').read_text(encoding='utf-8'))
  self.assertEqual(CONFIG['version'],'2.4.5.1');self.assertEqual(CONFIG['requires_release'],'2.4.5.0');self.assertEqual(m['requires_release'],'2.4.5.0')
  self.assertEqual(CONFIG['baseline_adapter'],'scripts/releases/v2.4.5.0')
  self.assertEqual(BASE,m['reviewed_base_commit']);self.assertEqual(BASE,'209636b20c3e62039ecca8b584dd03b5197e1632');self.assertFalse(m['production_verified'])
  self.assertIn("BASE = '"+BASE+"'",(HERE/'build-package.py').read_text())
  # The reviewed base is the merged v2.4.5.0 (PR #60); its tree is the v2.4.5.0 release commit, so no installed-tree patch is needed.
  self.assertEqual(git('rev-parse',BASE+'^{tree}'),git('rev-parse','c291dd7^{tree}'))
  for key in ['installed_baseline_tree','support_installed_source_checkpoint']:self.assertNotIn(key,CONFIG);self.assertNotIn(key,m)
  self.assertEqual(CONFIG['installer_build'],'v2.4.5.1-r1');self.assertEqual(m['installer_revision'],'r1')
  previous=json.loads((ROOT/'releases/2.4.5.0.json').read_text(encoding='utf-8'))['protections']
  self.assertEqual(m['protections'][:len(previous)],previous)
  self.assertEqual(m['protections'][len(previous):],['go_network_runs_in_a_worker_thread','go_network_file_checksum_pinned','go_computer_falls_back_when_busy_or_failed',
   'go_computer_still_uses_only_the_board','focus_lengths_clamped_in_the_page'])
  self.assertEqual(json.loads((ROOT/'releases/current.json').read_text())['manifest'],'releases/2.4.5.1.json')
 def test_runtime_and_asset_hashes(self):
  for group in ['asset_checksums','protected_asset_checksums','admin_asset_checksums','sites_asset_checksums','games_asset_checksums']:
   for a in CONFIG[group]:
    with self.subTest(host=a['host'],route=a['route']):self.assertEqual(hashlib.sha256(stored(container(a['file']) if 'file' in a else local(a))).hexdigest(),a['sha256'])
  for a in CONFIG['games_page_checksums']:
   self.assertEqual(a['file'],'/lab/public/games'+a['route']);self.assertEqual(hashlib.sha256(stored(container(a['file']))).hexdigest(),a['sha256'])
  previous=json.loads((PRIOR/'release-config.json').read_text(encoding='utf-8'))
  # No new page or script: every group keeps its routes in order.
  for group in ['asset_checksums','games_asset_checksums','games_page_checksums','protected_asset_checksums','admin_asset_checksums','sites_asset_checksums']:
   self.assertEqual([(a['host'],a['route']) for a in CONFIG[group]],[(a['host'],a['route']) for a in previous[group]],group)
  old={a['route']:a['sha256'] for a in previous['games_asset_checksums']}
  self.assertEqual([a['route'] for a in CONFIG['games_asset_checksums'] if old.get(a['route'])!=a['sha256']],['/play/stones.js'])
  focus={a['route']:a['sha256'] for a in previous['asset_checksums'] if a['host']=='tools.garyhub.uk'}
  self.assertEqual(sorted(r for r in ['/focus/index.html','/focus/focus.js','/focus/focus.css','/focus/sound.js'] if focus[r]!=next(a['sha256'] for a in CONFIG['asset_checksums'] if a['host']=='tools.garyhub.uk' and a['route']==r)),
                   ['/focus/focus.css','/focus/focus.js','/focus/index.html'],'sound.js is unchanged')
  for a in CONFIG['asset_checksums']:self.assertNotIn(a['route'],['/personalize/index.html','/lab/index.html','/admin/index.html'])
  for name,expected in CONFIG['stock_asset_sha256'].items():self.assertEqual(hashlib.sha256(stored(ROOT/'calendar-app/stocks'/name)).hexdigest(),expected)
 def test_shipped_files_keep_stored_line_endings(self):
  changed=[p for p in git('diff','--name-only',BASE,'--','calendar-app','lab-service').decode().split() if (ROOT/p).is_file()]
  for required in ['calendar-app/go-net.js','calendar-app/go-think.js',MODEL,'calendar-app/go-net/README.md','calendar-app/play-stones.js','calendar-app/play-rooms.js',
                   'calendar-app/releases/garyhub-2.4.5.1.json','calendar-app/test/go-net.test.js','lab-service/public/focus/focus.js','lab-service/public/focus/index.html',
                   'lab-service/public/focus/focus.css','lab-service/public/games/play/stones.js']:self.assertIn(required,changed)
  # The deadlines, the focus records, the maze, the sounds and the other games stay as they are.
  for unchanged in ['calendar-app/course-feeds.js','calendar-app/focus-api.js','calendar-app/play-maze.js','calendar-app/play-treasure.js','calendar-app/play-monopoly.js','calendar-app/play-car.js',
                    'lab-service/public/focus/sound.js','lab-service/public/games/play/maze.js','lab-service/public/games/play/treasure.js','lab-service/public/games/play/play.js',
                    'calendar-app/public/deadlines/deadlines.js','calendar-app/tasks-api.js','calendar-app/package.json','lab-service/hub-extras.cjs','lab-service/games-host.cjs']:self.assertNotIn(unchanged,changed)
  for path in changed+['scripts/releases/v2.4.5.1/variant-overrides/1.3.4.1/'+rel for rel in ['calendar-app/app.js','lab-service/server.cjs']]:
   with self.subTest(path=path):self.assertEqual((ROOT/path).read_bytes(),stored(ROOT/path))
 def test_the_network_file(self):
  data=stored(ROOT/MODEL)
  self.assertEqual((len(data),hashlib.sha256(data).hexdigest()),(3827339,MODEL_SHA))
  self.assertIn(MODEL_SHA,text(ROOT/'calendar-app/go-net/README.md'));self.assertIn('CC0',text(ROOT/'calendar-app/go-net/README.md'))
  self.assertIn("'g170-b6c96-s175395328-d26788732.bin.gz'",text(ROOT/'calendar-app/go-think.js'))
  self.assertIn(MODEL_SHA,(HERE/'deploy.py').read_text(encoding='utf-8'))
  self.assertEqual(git('check-attr','binary','--',MODEL).decode().strip(),MODEL+': binary: set')
 def test_capability_variant_matches_the_main_change(self):
  for rel in ['calendar-app/app.js','lab-service/server.cjs']:
   main=strip(delta(git('show',BASE+':'+rel).decode(),text(ROOT/rel)))
   variant=strip(delta(git('show',BASE+':scripts/releases/v2.4.5.0/variant-overrides/1.3.4.1/'+rel).decode(),text(HERE/'variant-overrides/1.3.4.1'/rel)))
   self.assertEqual(main,variant,rel)
   # Only the version moves in both.
   self.assertEqual(len(main),2,rel);self.assertTrue(all('2.4.5.' in l for l in main),rel)
  self.assertIn('hubVersion:"2.4.5.1"',text(ROOT/'lab-service/server.cjs'));self.assertIn('hubVersion: "2.4.5.1"',text(ROOT/'calendar-app/app.js'))
 def test_shared_copies_and_one_asset_version(self):
  for name in SHARED:
   with self.subTest(name=name):self.assertEqual(stored(ROOT/'calendar-app/public'/name),stored(ROOT/'lab-service/public'/name))
  for name in ['knowledge.js','panel.js','panel.css','pet.js','boot.js']:
   self.assertEqual(stored(ROOT/'calendar-app/public/companion'/name),stored(ROOT/'lab-service/public/companion'/name))
  self.assertEqual(stored(ROOT/'calendar-app/play-car-sim.js'),stored(ROOT/'lab-service/public/games/play/car-sim.js'))
  self.assertEqual(stored(ROOT/'calendar-app/play-treasure-maps.js'),stored(ROOT/'lab-service/public/games/play/treasure-maps.js'))
  for line in [l for l in git('grep','-n','-F','2.4.5.0','--','calendar-app','lab-service').decode().splitlines() if not l.startswith('calendar-app/releases/')]:
   self.assertNotRegex(line,r'\?v=2\.4\.5\.0|hubVersion|"version"|RELEASE=',line)
  self.assertIn("RELEASE='v2.4.5.1'",text(ROOT/'lab-service/academic.cjs'));self.assertEqual(json.loads(text(ROOT/'lab-service/public/academic/release.json'))['version'],'v2.4.5.1')
  for page in ['lab-service/public/games/play/index.html','lab-service/public/focus/index.html','calendar-app/public/deadlines/index.html']:
   self.assertNotIn('style=',text(ROOT/page));self.assertNotRegex(text(ROOT/page),r'<script>(?!</)')
   for ref in re.findall(r'(?:src|href)="(/[^"?]+\.(?:js|css))\?v=([\d.]+)"',text(ROOT/page)):self.assertEqual(ref[1],'2.4.5.1',page+' '+ref[0])
 def test_new_entry_points(self):
  net=text(ROOT/'calendar-app/go-net.js')
  for marker in ["if (version !== 8 || inputs !== SPATIAL || globals !== GLOBAL) throw Error(","if (at !== buffer.length) throw Error('model: unexpected data after the value head');",
                 "const continuing = pos => ({n: pos.n, komi: pos.komi, cells: pos.cells, pla: pos.pla, ko: -1, moves: [], prev: [], passes: 0});",
                 "if (job.board && job.board !== [...pos.cells].map(c => '.bw'[c]).join('')) throw Error('position does not match the board');"]:self.assertIn(marker,net)
  self.assertNotRegex(net,r"require\('(?!fs'|zlib')")
  think=text(ROOT/'calendar-app/go-think.js')
  for marker in ['const MAX_WAITING = 6, IDLE = 10 * 60_000, LIMIT = 60_000, REST = 60_000;',"resourceLimits: {maxOldGenerationSizeMb: 256}",'worker.ref();','    worker.unref();',
                 "if (waiting.size >= MAX_WAITING) { stats.busy++; return Promise.reject(Error('the Go network is busy')); }"]:self.assertIn(marker,think)
  stones=text(ROOT/'calendar-app/play-stones.js')
  for marker in ["if (state.variant === 'go' && level !== 'easy' && goThink.available()) return netMove(state, level, rng, ctx);",
                 "const p = job.failed ? goMove(state, level, rng) : job.p, ai = job.failed ? 'mc' : 'net';",
                 "if (ctx.bot && state.variant === 'go' && (data.ai === 'net' || data.ai === 'mc')) state.moves[state.moves.length - 1].ai = data.ai;",
                 "state.phase = 'score'; state.dead = own ? deadByOwnership(state, own) : estimateDead(state, 'normal');",
                 "if (state.colors[seat] !== state.turn) throw fail(409, '还没轮到你');","// No random noise here: a move cut off by the search returns a bound"]:self.assertIn(marker,stones)
  # The computer still sees only the board and the moves, which are public anyway.
  position=stones[stones.index('const netPosition'):stones.index('function prefetchOwnership')]
  self.assertEqual(re.findall(r'state\.(\w+)',position),['size','board','moves'])
  rooms=text(ROOT/'calendar-app/play-rooms.js')
  self.assertIn('if (now.wait) { room.botPlan = {key}; room.botTimer = setTimeout(fire, now.wait); room.botTimer.unref?.(); return; }',rooms)
  self.assertIn('const now = game.bot(room.state, seat, lv, rng, {auto: !room.seats[seat]?.bot, fire: true});',rooms)
  focus=text(ROOT/'lab-service/public/focus/focus.js')
  for marker in ["const LIMITS = {focus: [1, 180], short: [1, 60], long: [1, 90], every: [2, 8]};","if (untouched() || run.total + 5 * MINUTE > 4 * 60 * MINUTE) return;",
                 "const want = settings.sound !== 'off' && (run.running ? run.phase === 'focus' || settings.breakSound : listening);",
                 "['off', 'white', 'pink', 'brown', 'rain', 'waves', 'fire']"]:self.assertIn(marker,focus)
  self.assertEqual(json.loads(text(ROOT/'calendar-app/package.json'))['dependencies'],json.loads(git('show',BASE+':calendar-app/package.json').decode())['dependencies'])
  # No audio file and nothing else new under the focus page.
  self.assertEqual([p for p in git('diff','--name-only',BASE,'--','lab-service/public/focus').decode().split() if not p.endswith(('.js','.css','.html'))],[])
 def test_isolation_inputs(self):
  previous=json.loads((PRIOR/'release-config.json').read_text(encoding='utf-8'))
  self.assertEqual(CONFIG['isolation_checks'],previous['isolation_checks']+SUITES)
  for suite in SUITES:self.assertEqual(CONFIG['test_inputs'][suite],'scripts/releases/v2.4.5.1/tests/'+suite)
  self.assertEqual(CONFIG['test_inputs']['asset-checks.json'],'scripts/releases/v2.4.5.1/release-config.json')
  self.assertEqual({k:v for k,v in CONFIG['test_inputs'].items() if k not in SUITES+['asset-checks.json']},{k:v for k,v in previous['test_inputs'].items() if k!='asset-checks.json'})
  for path in list(CONFIG['test_inputs'].values())+list(CONFIG['support_files'].values()):self.assertTrue((ROOT/path).is_file(),path)
  self.assertEqual(CONFIG['support_files'],{**previous['support_files'],'prior_0450.py':'scripts/releases/v2.4.5.0/deploy.py'})
  # The new suite signs in from its own documentation addresses, so the shared login limit is untouched.
  body=text(HERE/'tests/go-focus-http.cjs')
  for ip in ["'192.0.2.202'","'192.0.2.203'"]:
   self.assertIn(ip,body)
   for other in [p for p in CONFIG['test_inputs'].values() if p.endswith('.cjs') and not p.endswith('go-focus-http.cjs')]:self.assertNotIn(ip,text(ROOT/other),other)
  self.assertIn('GO FOCUS HTTP PASS',body)
  self.assertEqual(git('diff','--name-only',BASE,'--','scripts/updater','scripts/releases/v2.4.5.0','scripts/releases/v2.4.4.4').decode().strip(),'')
 @unittest.skipUnless(fcntl,'deploy_runtime.py needs Linux')
 def test_deploy_reuses_prior_checks(self):
  deploy=self.load()
  self.assertIs(deploy.runtime.verify_https,deploy.verify);self.assertEqual(deploy.runtime.VERSION,'2.4.5.1');self.assertEqual(deploy.runtime.REQUIRES,'2.4.5.0')
  self.assertEqual(sorted(deploy.runtime.HOOKS),['prepare'],'Caddy is still only read')
  module=deploy.prior
  while module is not None:self.assertEqual(module.CONFIG['version'],'2.4.5.1');module=getattr(module,'prior',None)
  # Every adapter in the chain still finds its marker in this release's files.
  module=deploy
  while module is not None:
   for service,expected in getattr(module,'RUNNING',{}).items():
    for path,marker in expected.items():
     with self.subTest(adapter=module.__name__,path=path):self.assertIn(marker,text(container(path)))
   module=getattr(module,'prior',None)
  self.assertEqual(deploy.MODEL,{'file':'/app/'+MODEL[len('calendar-app/'):],'sha256':MODEL_SHA})
  calls=[]
  class Done:returncode=0;stdout='a'*64
  class Failed:returncode=1;stdout=''
  deploy.prior.verify=lambda:calls.append('older')
  deploy.runtime.run=lambda args,check=True:(calls.append(args[2]),Done())[1]
  deploy.verify()
  self.assertEqual(calls,['older','calendar-app','garyhub-lab','calendar-app'])
  deploy.runtime.run=lambda args,check=True:Failed() if args[2]=='garyhub-lab' else Done()
  with self.assertRaisesRegex(RuntimeError,'Release change missing in running container: garyhub-lab'):deploy.verify()
  deploy.runtime.run=lambda args,check=True:Failed() if MODEL_SHA in args else Done()
  with self.assertRaisesRegex(RuntimeError,'Go network file missing or changed'):deploy.verify()
 def load(self):
  spec=importlib.util.spec_from_file_location('deploy_0451_under_test',HERE/'deploy.py');deploy=importlib.util.module_from_spec(spec);spec.loader.exec_module(deploy)
  return deploy
 def test_installer_version_placeholders_and_completion(self):
  s=(HERE/'Install-GaryHub.template.ps1').read_text(encoding='utf-8-sig')
  for key in ['RELEASE_VERSION','REQUIRES_VERSION','PACKAGE_SHA256','INSTALLER_BUILD_ID']:self.assertIn(key,s)
  self.assertIn('The Go computer now plays with a KataGo network at https://games.garyhub.uk/play/, and the focus timer at https://tools.garyhub.uk/focus/ sets its lengths under the dial with white noise beside the controls.',s)
  # v2.4.3.4-r1 wrote an apostrophe inside this single-quoted PowerShell string and the installer did not parse.
  done=re.search(r"Write-Host \('COMPLETE v'\+\$version\+'(.*)'\)\}?",s);self.assertIsNotNone(done);self.assertNotIn("'",done.group(1).replace("''",''))
  for stale in ['Course deadlines','Maze Duo','Treasure Dash','Tycoon']:self.assertNotIn(stale,s)
  prior=(PRIOR/'Install-GaryHub.template.ps1').read_text(encoding='utf-8-sig').replace('\r\n','\n')
  self.assertEqual(len(delta(prior,s.replace('\r\n','\n'))),2)
 def test_release_notice(self):
  r=json.loads((ROOT/'calendar-app/releases/garyhub-2.4.5.1.json').read_text(encoding='utf-8'));self.assertEqual(r['version'],'garyhub-2.4.5.1');self.assertEqual(r['date'],'2026-12-01')
  self.assertEqual([n['scope'] for n in r['notes']],['home','tools'])
  self.assertIn('围棋',r['notes'][0]['title']);self.assertIn('专注计时',r['notes'][1]['title'])
  for words in ['KataGo','AlphaGo Zero','9、13、19 路','普通','精明','新手','数子','死子','五子棋和黑白棋的电脑不变']:self.assertIn(words,r['notes'][0]['body'])
  for words in ['tools.garyhub.uk/focus/','− / +','1～180','1～60','+5 分钟','更多设置','白噪声','点一下就开始播放','休息时也播放']:self.assertIn(words,r['notes'][1]['body'])
if __name__=='__main__':unittest.main()
