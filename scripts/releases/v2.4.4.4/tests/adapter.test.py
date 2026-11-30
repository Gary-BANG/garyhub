import difflib,hashlib,importlib.util,json,re,subprocess,unittest
from pathlib import Path
try:import fcntl
except ImportError:fcntl=None
ROOT=Path(__file__).resolve().parents[4]
HERE=ROOT/'scripts/releases/v2.4.4.4'
PRIOR=ROOT/'scripts/releases/v2.4.4.3'
CONFIG=json.loads((HERE/'release-config.json').read_text(encoding='utf-8'))
BASE=CONFIG['reviewed_base_commit']
git=lambda *args:subprocess.check_output(['git',*args],cwd=ROOT)
# Read what Git stores (the index): a CRLF checkout of an unchanged text file is not a different release.
stored=lambda path:git('show',':'+Path(path).relative_to(ROOT).as_posix())
text=lambda path:stored(path).decode()
SHARED=['brand.css','hub-nav.js','hub-search.js','hub-search.css','hub-prefs.js','auth-redirect.js','favicon.svg','icons/icon-192.png','tools-catalog.js']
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
  m=json.loads((ROOT/'releases/2.4.4.4.json').read_text(encoding='utf-8'))
  self.assertEqual(CONFIG['version'],'2.4.4.4');self.assertEqual(CONFIG['requires_release'],'2.4.4.3');self.assertEqual(m['requires_release'],'2.4.4.3')
  self.assertEqual(CONFIG['baseline_adapter'],'scripts/releases/v2.4.4.3')
  self.assertEqual(BASE,m['reviewed_base_commit']);self.assertEqual(BASE,'577b523246b3838a9d6adaf9bf1cff42132ff7b6');self.assertFalse(m['production_verified'])
  self.assertIn("BASE = '"+BASE+"'",(HERE/'build-package.py').read_text())
  # The reviewed base is the merged v2.4.4.3 (PR #58); its tree is the v2.4.4.3 release commit, so no installed-tree patch is needed.
  self.assertEqual(git('rev-parse',BASE+'^{tree}'),git('rev-parse','44f45d1^{tree}'))
  for key in ['installed_baseline_tree','support_installed_source_checkpoint']:self.assertNotIn(key,CONFIG);self.assertNotIn(key,m)
  self.assertEqual(CONFIG['installer_build'],'v2.4.4.4-r1');self.assertEqual(m['installer_revision'],'r1')
  previous=json.loads((ROOT/'releases/2.4.4.3.json').read_text(encoding='utf-8'))['protections']
  self.assertEqual(m['protections'][:len(previous)],previous)
  self.assertEqual(m['protections'][len(previous):],['treasure_walk_checked_on_server','treasure_item_offer_seen_only_by_its_finder','treasure_one_attack_a_turn','treasure_robbery_only_on_the_same_tile'])
  self.assertEqual(json.loads((ROOT/'releases/current.json').read_text())['manifest'],'releases/2.4.4.4.json')
 def test_runtime_and_asset_hashes(self):
  for group in ['asset_checksums','protected_asset_checksums','admin_asset_checksums','sites_asset_checksums','games_asset_checksums']:
   for a in CONFIG[group]:
    with self.subTest(host=a['host'],route=a['route']):self.assertEqual(hashlib.sha256(stored(container(a['file']) if 'file' in a else local(a))).hexdigest(),a['sha256'])
  for a in CONFIG['games_page_checksums']:
   self.assertEqual(a['file'],'/lab/public/games'+a['route']);self.assertEqual(hashlib.sha256(stored(container(a['file']))).hexdigest(),a['sha256'])
  previous=json.loads((PRIOR/'release-config.json').read_text(encoding='utf-8'))
  for group in ['games_page_checksums','games_asset_checksums','asset_checksums','protected_asset_checksums','admin_asset_checksums','sites_asset_checksums']:
   self.assertEqual([a['route'] for a in CONFIG[group]],[a['route'] for a in previous[group]],group)
  old={a['route']:a['sha256'] for a in previous['games_asset_checksums']}
  self.assertEqual([a['route'] for a in CONFIG['games_asset_checksums'] if old.get(a['route'])!=a['sha256']],['/play/play.css','/play/treasure.js'])
  for name,expected in CONFIG['stock_asset_sha256'].items():self.assertEqual(hashlib.sha256(stored(ROOT/'calendar-app/stocks'/name)).hexdigest(),expected)
 def test_shipped_files_keep_stored_line_endings(self):
  changed=[p for p in git('diff','--name-only',BASE,'--','calendar-app','lab-service').decode().split() if (ROOT/p).is_file()]
  for required in ['calendar-app/play-treasure.js','calendar-app/test/treasure-moves.test.js','calendar-app/test/treasure-maps.test.js','calendar-app/releases/garyhub-2.4.4.4.json',
                   'lab-service/public/games/play/treasure.js','lab-service/public/games/play/play.css','lab-service/public/games/play/index.html']:self.assertIn(required,changed)
  # The maps file, the room host, the board, Tycoon, the platform script and the asset list stay as they are.
  for unchanged in ['calendar-app/play-treasure-maps.js','lab-service/public/games/play/treasure-maps.js','calendar-app/play-rooms.js','calendar-app/play-monopoly.js','lab-service/public/games/play/board.js',
                    'lab-service/public/games/play/monopoly.js','lab-service/public/games/play/play.js','lab-service/games-host.cjs','calendar-app/test/treasure.test.js']:self.assertNotIn(unchanged,changed)
  for path in changed+['scripts/releases/v2.4.4.4/variant-overrides/1.3.4.1/'+rel for rel in ['calendar-app/app.js','lab-service/server.cjs']]:
   with self.subTest(path=path):self.assertEqual((ROOT/path).read_bytes(),stored(ROOT/path))
 def test_capability_variant_matches_the_main_change(self):
  # Only the version lines change in app.js and server.cjs this time.
  for rel in ['calendar-app/app.js','lab-service/server.cjs']:
   main=strip(delta(git('show',BASE+':'+rel).decode(),text(ROOT/rel)))
   variant=strip(delta(git('show',BASE+':scripts/releases/v2.4.4.3/variant-overrides/1.3.4.1/'+rel).decode(),text(HERE/'variant-overrides/1.3.4.1'/rel)))
   self.assertEqual(main,variant,rel);self.assertEqual(len(main),2,rel);self.assertTrue(all('2.4.4' in l for l in main),rel)
  self.assertIn('hubVersion:"2.4.4.4"',text(ROOT/'lab-service/server.cjs'));self.assertIn('hubVersion: "2.4.4.4"',text(ROOT/'calendar-app/app.js'))
 def test_shared_copies_and_one_asset_version(self):
  for name in SHARED:
   with self.subTest(name=name):self.assertEqual(stored(ROOT/'calendar-app/public'/name),stored(ROOT/'lab-service/public'/name))
  for name in ['knowledge.js','panel.js','panel.css','pet.js','boot.js']:
   self.assertEqual(stored(ROOT/'calendar-app/public/companion'/name),stored(ROOT/'lab-service/public/companion'/name))
  self.assertEqual(stored(ROOT/'calendar-app/play-car-sim.js'),stored(ROOT/'lab-service/public/games/play/car-sim.js'))
  self.assertEqual(stored(ROOT/'calendar-app/play-treasure-maps.js'),stored(ROOT/'lab-service/public/games/play/treasure-maps.js'))
  for line in [l for l in git('grep','-n','-F','2.4.4.3','--','calendar-app','lab-service').decode().splitlines() if not l.startswith('calendar-app/releases/')]:
   self.assertNotRegex(line,r'\?v=2\.4\.4\.3|hubVersion|"version"|RELEASE=',line)
  self.assertIn("RELEASE='v2.4.4.4'",text(ROOT/'lab-service/academic.cjs'));self.assertEqual(json.loads(text(ROOT/'lab-service/public/academic/release.json'))['version'],'v2.4.4.4')
  for page in ['lab-service/public/games/index.html','lab-service/public/games/dream/index.html','lab-service/public/games/play/index.html']:
   self.assertNotIn('style=',text(ROOT/page));self.assertNotRegex(text(ROOT/page),r'<script>(?!</)')
   for ref in re.findall(r'(?:src|href)="(/[^"?]+\.(?:js|css))\?v=([\d.]+)"',text(ROOT/page)):self.assertEqual(ref[1],'2.4.4.4',page+' '+ref[0])
  # Only the version moved in the room page.
  page=strip(delta(git('show',BASE+':lab-service/public/games/play/index.html').decode(),text(ROOT/'lab-service/public/games/play/index.html')))
  self.assertTrue(page and all('2.4.4' in l for l in page))
 def test_treasure_entry_points(self):
  t=text(ROOT/'calendar-app/play-treasure.js');page=text(ROOT/'lab-service/public/games/play/treasure.js')
  # The v2.4.4.3 markers its adapter and tests look for are still there.
  for marker in ["const {MAPS, ITEMS: SPEC, POOLS, CAPACITY} = require('./play-treasure-maps');","function placeOrFinish(state, me, config, ctx) {",
                 "if (state.maxRounds && state.round > state.maxRounds) { state.round = state.maxRounds; return finish(state, ctx, 'rounds'); }",
                 "const rule = Object.hasOwn(ACTIONS, action) ? ACTIONS[action] : null;","if (state.map) return botV2(state, seat, level, rng);",
                 # v2.4.4.4: the walk is checked on the server; old rooms keep their own walk without a path.
                 "function checkWalk(g, from, walk, steps) {","if (!walk) throw fail(400, '走不了这条路线');",
                 "walk = routeOn(g, me.pos, to, state.steps, !!(state.map && me.carry));",
                 "if (state.offer) { state.phase = 'offer'; return; }","if (state.phase !== 'offer' || !state.offer) throw fail(409, '现在没有待选的道具');",
                 "if (drop.some(i => me.items[i].id === 'backpack')) throw fail(400, '背包不能丢');",
                 "if (others.length && !stayed && !(state.map && state.attacked)) {",
                 "if (hand ? !['roll', 'move'].includes(state.phase) : state.phase !== 'roll') throw fail(409, hand ? '现在不能抢夺' : '武器要在掷骰子前使用');",
                 "if (state.map) { state.attacked = false; state.scooter = false; state.offer = null; }"]:
   self.assertIn(marker,t)
  shown=t[t.index('function view(state, seat)'):t.index('// ---- Computer player')]
  # Older checks compare `targets` whole: the robbery on a tile and the offer are fields of their own; only the finder sees the offer.
  self.assertIn("targets: mine && state.phase === 'roll' && !state.attacked ? (({sword, bow}) => ({sword, bow}))(targets(state, me)) : {sword: [], bow: []},",shown)
  self.assertIn("offer: state.offer && state.offer.seat === seat ? {id: state.offer.id, uses: state.offer.uses} : null",shown)
  self.assertNotIn('value',shown.replace("// What a chest holds stays secret until it is opened at a base.",'').replace('chests: state.chests.map(c => ({pos: c.pos, type: c.type}))',''))
  computer=t[t.index('function botV2('):t.index('const botKey')]
  self.assertNotRegex(computer,r'r(?:ival)?\.items\.(?!length)|p\.items\.(?!length)|\.carry\.value',"the computer uses only other players' item counts and chest types")
  for marker in ['function offerBox()','function routes(w, from, steps, avoid, seen, start)',"ui.api.act('move', {path: walk})","ui.api.act('swap', {drop:","ui.api.act('pass')",
                 "api.act('attack', {with: 'hand', seat})","api.act('attack', {with: 'sword', seat})","api.act('attack', {with: 'bow', seat})",'function stepsText(s)','function picker()']:
   self.assertIn(marker,page)
  self.assertEqual(json.loads(text(ROOT/'calendar-app/package.json'))['dependencies'],json.loads(git('show',BASE+':calendar-app/package.json').decode())['dependencies'])
 def test_isolation_inputs(self):
  previous=json.loads((PRIOR/'release-config.json').read_text(encoding='utf-8'))
  self.assertEqual(CONFIG['isolation_checks'],previous['isolation_checks']+['treasure-moves-http.cjs'])
  self.assertEqual(CONFIG['test_inputs']['treasure-moves-http.cjs'],'scripts/releases/v2.4.4.4/tests/treasure-moves-http.cjs')
  self.assertEqual(CONFIG['test_inputs']['asset-checks.json'],'scripts/releases/v2.4.4.4/release-config.json')
  self.assertEqual({k:v for k,v in CONFIG['test_inputs'].items() if k not in ['treasure-moves-http.cjs','asset-checks.json']},{k:v for k,v in previous['test_inputs'].items() if k!='asset-checks.json'})
  for path in list(CONFIG['test_inputs'].values())+list(CONFIG['support_files'].values()):self.assertTrue((ROOT/path).is_file(),path)
  self.assertEqual(CONFIG['support_files'],{**previous['support_files'],'prior_0443.py':'scripts/releases/v2.4.4.3/deploy.py'})
  suite=text(HERE/'tests/treasure-moves-http.cjs')
  for ip in ["'192.0.2.243'","'192.0.2.244'"]:
   self.assertIn(ip,suite)
   for other in [p for p in CONFIG['test_inputs'].values() if p.endswith('.cjs') and 'treasure-moves-http' not in p]:self.assertNotIn(ip,text(ROOT/other),other)
  self.assertIn('TREASURE MOVES HTTP PASS',suite)
  self.assertEqual(git('diff','--name-only',BASE,'--','scripts/updater','scripts/releases/v2.4.4.3','scripts/releases/v2.4.4.2','scripts/releases/v2.4.3.4','scripts/releases/v2.4.3.2').decode().strip(),'')
 @unittest.skipUnless(fcntl,'deploy_runtime.py needs Linux')
 def test_deploy_reuses_prior_checks(self):
  deploy=self.load()
  self.assertIs(deploy.runtime.verify_https,deploy.verify);self.assertEqual(deploy.runtime.VERSION,'2.4.4.4');self.assertEqual(deploy.runtime.REQUIRES,'2.4.4.3')
  self.assertEqual(sorted(deploy.runtime.HOOKS),['prepare'],'Caddy is still only read')
  module=deploy.prior
  while module is not None:self.assertEqual(module.CONFIG['version'],'2.4.4.4');module=getattr(module,'prior',None)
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
  spec=importlib.util.spec_from_file_location('deploy_0444_under_test',HERE/'deploy.py');deploy=importlib.util.module_from_spec(spec);spec.loader.exec_module(deploy)
  return deploy
 def test_installer_version_placeholders_and_completion(self):
  s=(HERE/'Install-GaryHub.template.ps1').read_text(encoding='utf-8-sig')
  for key in ['RELEASE_VERSION','REQUIRES_VERSION','PACKAGE_SHA256','INSTALLER_BUILD_ID']:self.assertIn(key,s)
  self.assertIn('Treasure Dash now lets players pick their walk, choose what to do with an item that does not fit, and rob someone on the same tile at https://games.garyhub.uk/play/.',s)
  # v2.4.3.4-r1 wrote an apostrophe inside this single-quoted PowerShell string and the installer did not parse.
  done=re.search(r"Write-Host \('COMPLETE v'\+\$version\+'(.*)'\)\}?",s);self.assertIsNotNone(done);self.assertNotIn("'",done.group(1).replace("''",''))
  for stale in ['four maps','site-navigator','Tycoon','GLM']:self.assertNotIn(stale,s)
  prior=(PRIOR/'Install-GaryHub.template.ps1').read_text(encoding='utf-8-sig').replace('\r\n','\n')
  self.assertEqual(len(delta(prior,s.replace('\r\n','\n'))),2)
 def test_release_notice(self):
  r=json.loads((ROOT/'calendar-app/releases/garyhub-2.4.4.4.json').read_text(encoding='utf-8'));self.assertEqual(r['version'],'garyhub-2.4.4.4');self.assertEqual(r['date'],'2026-11-29')
  self.assertEqual([n['scope'] for n in r['notes']],['home'])
  self.assertIn('骰子抢宝箱',r['notes'][0]['title'])
  for words in ['选路线','绕开地刺','带宝箱 −1','放不下','弹窗','换上','不要','同一格','掷骰前后','每回合只能攻击一次','宝剑','弓箭','旧规则房间']:self.assertIn(words,r['notes'][0]['body'])
if __name__=='__main__':unittest.main()
