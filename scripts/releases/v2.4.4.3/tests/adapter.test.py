import difflib,hashlib,importlib.util,json,re,subprocess,tempfile,unittest
from pathlib import Path
try:import fcntl
except ImportError:fcntl=None
ROOT=Path(__file__).resolve().parents[4]
HERE=ROOT/'scripts/releases/v2.4.4.3'
PRIOR=ROOT/'scripts/releases/v2.4.4.2'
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
  m=json.loads((ROOT/'releases/2.4.4.3.json').read_text(encoding='utf-8'))
  self.assertEqual(CONFIG['version'],'2.4.4.3');self.assertEqual(CONFIG['requires_release'],'2.4.4.2');self.assertEqual(m['requires_release'],'2.4.4.2')
  self.assertEqual(CONFIG['baseline_adapter'],'scripts/releases/v2.4.4.2')
  self.assertEqual(BASE,m['reviewed_base_commit']);self.assertEqual(BASE,'fddd4ceb01c3253acef7f7e55ff85bef58231243');self.assertFalse(m['production_verified'])
  self.assertIn("BASE = '"+BASE+"'",(HERE/'build-package.py').read_text())
  # The reviewed base is the merged v2.4.4.2 (PR #57); its tree is the v2.4.4.2 release commit, so no installed-tree patch is needed.
  self.assertEqual(git('rev-parse',BASE+'^{tree}'),git('rev-parse','b461658^{tree}'))
  for key in ['installed_baseline_tree','support_installed_source_checkpoint']:self.assertNotIn(key,CONFIG);self.assertNotIn(key,m)
  self.assertEqual(CONFIG['installer_build'],'v2.4.4.3-r1');self.assertEqual(m['installer_revision'],'r1')
  previous=json.loads((ROOT/'releases/2.4.4.2.json').read_text(encoding='utf-8'))['protections']
  self.assertEqual(m['protections'][:len(previous)],previous)
  for protection in ['treasure_old_rooms_keep_old_rules','treasure_maps_same_file_on_server_and_page','treasure_item_slots_and_uses_checked_on_server',
                     'treasure_attacks_before_rolling_once_a_turn','treasure_others_see_item_counts_only','treasure_places_without_round_limit','treasure_computer_uses_only_public_state']:
   self.assertIn(protection,m['protections'])
  self.assertEqual(json.loads((ROOT/'releases/current.json').read_text())['manifest'],'releases/2.4.4.3.json')
 def test_runtime_and_asset_hashes(self):
  for group in ['asset_checksums','protected_asset_checksums','admin_asset_checksums','sites_asset_checksums','games_asset_checksums']:
   for a in CONFIG[group]:
    with self.subTest(host=a['host'],route=a['route']):self.assertEqual(hashlib.sha256(stored(container(a['file']) if 'file' in a else local(a))).hexdigest(),a['sha256'])
  for a in CONFIG['games_page_checksums']:
   self.assertEqual(a['file'],'/lab/public/games'+a['route']);self.assertEqual(hashlib.sha256(stored(container(a['file']))).hexdigest(),a['sha256'])
  previous=json.loads((PRIOR/'release-config.json').read_text(encoding='utf-8'))
  for group in ['games_page_checksums','asset_checksums','protected_asset_checksums','admin_asset_checksums','sites_asset_checksums']:
   self.assertEqual([a['route'] for a in CONFIG[group]],[a['route'] for a in previous[group]],group)
  self.assertEqual([a['route'] for a in CONFIG['games_asset_checksums']],[a['route'] for a in previous['games_asset_checksums']]+['/play/treasure-maps.js'])
  old={a['route']:a['sha256'] for a in previous['games_asset_checksums']}
  self.assertEqual([a['route'] for a in CONFIG['games_asset_checksums'] if old.get(a['route'])!=a['sha256']],['/play/play.css','/play/play.js','/play/treasure.js','/play/treasure-maps.js'])
  for name,expected in CONFIG['stock_asset_sha256'].items():self.assertEqual(hashlib.sha256(stored(ROOT/'calendar-app/stocks'/name)).hexdigest(),expected)
 def test_shipped_files_keep_stored_line_endings(self):
  changed=[p for p in git('diff','--name-only',BASE,'--','calendar-app','lab-service').decode().split() if (ROOT/p).is_file()]
  for required in ['calendar-app/play-treasure.js','calendar-app/play-treasure-maps.js','calendar-app/test/treasure-maps.test.js','calendar-app/releases/garyhub-2.4.4.3.json',
                   'lab-service/public/games/play/treasure.js','lab-service/public/games/play/treasure-maps.js','lab-service/public/games/play/play.js','lab-service/public/games/play/play.css',
                   'lab-service/public/games/play/index.html','lab-service/games-host.cjs']:self.assertIn(required,changed)
  for unchanged in ['calendar-app/play-rooms.js','calendar-app/play-monopoly.js','lab-service/public/games/play/board.js','lab-service/public/games/play/monopoly.js','calendar-app/test/treasure.test.js']:self.assertNotIn(unchanged,changed)
  for path in changed+['scripts/releases/v2.4.4.3/variant-overrides/1.3.4.1/'+rel for rel in ['calendar-app/app.js','lab-service/server.cjs']]:
   with self.subTest(path=path):self.assertEqual((ROOT/path).read_bytes(),stored(ROOT/path))
 def test_capability_variant_matches_the_main_change(self):
  # Only the version lines change in app.js and server.cjs this time.
  for rel in ['calendar-app/app.js','lab-service/server.cjs']:
   main=strip(delta(git('show',BASE+':'+rel).decode(),text(ROOT/rel)))
   variant=strip(delta(git('show',BASE+':scripts/releases/v2.4.4.2/variant-overrides/1.3.4.1/'+rel).decode(),text(HERE/'variant-overrides/1.3.4.1'/rel)))
   self.assertEqual(main,variant,rel);self.assertEqual(len(main),2,rel);self.assertTrue(all('2.4.4' in l for l in main),rel)
  self.assertIn('hubVersion:"2.4.4.3"',text(ROOT/'lab-service/server.cjs'));self.assertIn('hubVersion: "2.4.4.3"',text(ROOT/'calendar-app/app.js'))
 def test_shared_copies_one_asset_version_and_one_maps_file(self):
  for name in SHARED:
   with self.subTest(name=name):self.assertEqual(stored(ROOT/'calendar-app/public'/name),stored(ROOT/'lab-service/public'/name))
  for name in ['knowledge.js','panel.js','panel.css','pet.js','boot.js']:
   self.assertEqual(stored(ROOT/'calendar-app/public/companion'/name),stored(ROOT/'lab-service/public/companion'/name))
  self.assertEqual(stored(ROOT/'calendar-app/play-car-sim.js'),stored(ROOT/'lab-service/public/games/play/car-sim.js'))
  self.assertEqual(stored(ROOT/'calendar-app/play-treasure-maps.js'),stored(ROOT/'lab-service/public/games/play/treasure-maps.js'))
  for line in [l for l in git('grep','-n','-F','2.4.4.2','--','calendar-app','lab-service').decode().splitlines() if not l.startswith('calendar-app/releases/')]:
   self.assertNotRegex(line,r'\?v=2\.4\.4\.2|hubVersion|"version"|RELEASE=',line)
  self.assertIn("RELEASE='v2.4.4.3'",text(ROOT/'lab-service/academic.cjs'));self.assertEqual(json.loads(text(ROOT/'lab-service/public/academic/release.json'))['version'],'v2.4.4.3')
  for page in ['lab-service/public/games/index.html','lab-service/public/games/dream/index.html','lab-service/public/games/play/index.html']:
   self.assertNotIn('style=',text(ROOT/page));self.assertNotRegex(text(ROOT/page),r'<script>(?!</)')
   for ref in re.findall(r'(?:src|href)="(/[^"?]+\.(?:js|css))\?v=([\d.]+)"',text(ROOT/page)):self.assertEqual(ref[1],'2.4.4.3',page+' '+ref[0])
  page=text(ROOT/'lab-service/public/games/play/index.html')
  self.assertLess(page.index('/play/board.js?v='),page.index('/play/treasure-maps.js?v='));self.assertLess(page.index('/play/treasure-maps.js?v='),page.index('/play/treasure.js?v='))
  self.assertIn('id="tMapPicker"',page);self.assertNotIn('name="trounds"',page)
  host=text(ROOT/'lab-service/games-host.cjs')
  # The v2.4.3.1 and v2.4.3.2 adapters look for these exact pieces of the asset list.
  for piece in ['car\\.js|car-sim\\.js','board\\.js|treasure\\.js|monopoly\\.js','monopoly\\.js|treasure-maps\\.js))$/']:self.assertIn(piece,host)
 def test_treasure_entry_points(self):
  t=text(ROOT/'calendar-app/play-treasure.js');page=text(ROOT/'lab-service/public/games/play/treasure.js');play=text(ROOT/'lab-service/public/games/play/play.js')
  for marker in ["const {MAPS, ITEMS: SPEC, POOLS, CAPACITY} = require('./play-treasure-maps');",
                 "if (typeof input.map !== 'string' || !Object.hasOwn(MAPS, input.map)) throw fail(400, '没有这张地图');",
                 "if (![8, 12, 16].includes(rounds)) throw fail(400, '回合数只能是 8、12 或 16');",
                 "Object.assign(state, {map: config.map, attacked: false, scooter: false, placed: 0});",
                 "function placeOrFinish(state, me, config, ctx) {",
                 "if (state.maxRounds && state.round > state.maxRounds) { state.round = state.maxRounds; return finish(state, ctx, 'rounds'); }",
                 "if (!state.map) throw fail(400, '未知操作');",
                 "const rule = Object.hasOwn(ACTIONS, action) ? ACTIONS[action] : null;",
                 "if (!me || me.out || me.place != null || state.phase === 'finished') return;",
                 "if (state.map) return botV2(state, seat, level, rng);"]:
   self.assertIn(marker,t)
  # Old rooms: the legacy view has no new fields; others never see item names.
  shown=t[t.index('function view(state, seat)'):t.index('// ---- Computer player')]
  self.assertIn("items: p.seat === seat ? p.items.map(it => typeof it === 'string' ? it : {id: it.id, uses: it.uses}) : p.items.length",shown)
  self.assertIn('if (state.map) {',shown);self.assertNotIn('value',shown.replace("// What a chest holds stays secret until it is opened at a base.",'').replace('chests: state.chests.map(c => ({pos: c.pos, type: c.type}))',''))
  computer=t[t.index('function botV2('):t.index('const botKey')]
  self.assertNotRegex(computer,r'r(?:ival)?\.items\.(?!length)|p\.items\.(?!length)|\.carry\.value',"the computer uses only other players' item counts and chest types")
  for marker in ['function picker()',"name: 'map', label: ['地图', 'Map'], show: s => s.map != null","name: 'rounds', label: ['回合数', 'Rounds'], show: s => s.map == null",
                 "ui.api.act('discard', {item: it.id})","api.act('attack', {with: 'sword', seat})","api.act('attack', {with: 'bow', seat})"]:self.assertIn(marker,page)
  self.assertIn("map: form.elements.tmap?.value || 'starter'",play);self.assertIn('game.rules(view.settings)',play);self.assertIn('field.preview ? field.preview(current, view.settings) : null',play)
  self.assertEqual(json.loads(text(ROOT/'calendar-app/package.json'))['dependencies'],json.loads(git('show',BASE+':calendar-app/package.json').decode())['dependencies'])
 def test_isolation_inputs(self):
  previous=json.loads((PRIOR/'release-config.json').read_text(encoding='utf-8'))
  self.assertEqual(CONFIG['isolation_checks'],previous['isolation_checks']+['treasure-maps-http.cjs'])
  self.assertEqual(CONFIG['test_inputs']['treasure-maps-http.cjs'],'scripts/releases/v2.4.4.3/tests/treasure-maps-http.cjs')
  self.assertEqual(CONFIG['test_inputs']['asset-checks.json'],'scripts/releases/v2.4.4.3/release-config.json')
  self.assertEqual({k:v for k,v in CONFIG['test_inputs'].items() if k not in ['treasure-maps-http.cjs','asset-checks.json']},{k:v for k,v in previous['test_inputs'].items() if k!='asset-checks.json'})
  for path in list(CONFIG['test_inputs'].values())+list(CONFIG['support_files'].values()):self.assertTrue((ROOT/path).is_file(),path)
  self.assertEqual(CONFIG['support_files'],{**previous['support_files'],'prior_0442.py':'scripts/releases/v2.4.4.2/deploy.py'})
  suite=text(HERE/'tests/treasure-maps-http.cjs')
  for ip in ["'192.0.2.239'","'192.0.2.240'"]:
   self.assertIn(ip,suite)
   for other in [p for p in CONFIG['test_inputs'].values() if p.endswith('.cjs') and 'treasure-maps-http' not in p]:self.assertNotIn(ip,text(ROOT/other),other)
  self.assertIn('TREASURE MAPS HTTP PASS',suite)
  self.assertEqual(git('diff','--name-only',BASE,'--','scripts/updater','scripts/releases/v2.4.4.2','scripts/releases/v2.4.4.1','scripts/releases/v2.4.3.4','scripts/releases/v2.4.3.2').decode().strip(),'')
 @unittest.skipUnless(fcntl,'deploy_runtime.py needs Linux')
 def test_caddy_is_only_read(self):
  deploy=self.load()
  self.assertEqual(sorted(deploy.runtime.HOOKS),['prepare'])
  module=deploy.prior
  while getattr(module,'prior',None) is not None and not hasattr(module,'SITE_BLOCK'):module=module.prior
  with tempfile.TemporaryDirectory() as tmp:
   backup=Path(tmp);base='garyhub.uk {\n    reverse_proxy garyhub-lab:3000\n}\n'
   (backup/'Caddyfile').write_text(base+'\n'+module.SITE_BLOCK)
   deploy.runtime.HOOKS['prepare']({},{},{},backup)
   (backup/'Caddyfile').write_text(base)
   with self.assertRaisesRegex(RuntimeError,'Nothing was changed'):deploy.runtime.HOOKS['prepare']({},{},{},backup)
 @unittest.skipUnless(fcntl,'deploy_runtime.py needs Linux')
 def test_deploy_reuses_prior_checks(self):
  deploy=self.load()
  self.assertIs(deploy.runtime.verify_https,deploy.verify);self.assertEqual(deploy.runtime.VERSION,'2.4.4.3');self.assertEqual(deploy.runtime.REQUIRES,'2.4.4.2')
  module=deploy.prior
  while module is not None:self.assertEqual(module.CONFIG['version'],'2.4.4.3');module=getattr(module,'prior',None)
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
  self.assertEqual(calls,['older','calendar-app','garyhub-lab','calendar-app','garyhub-lab'])
  deploy.runtime.run=lambda args,check=True:Failed() if args[2]=='garyhub-lab' else Done()
  with self.assertRaisesRegex(RuntimeError,'Release change missing in running container: garyhub-lab'):deploy.verify()
  class Other:returncode=0;stdout='b'*64
  deploy.runtime.run=lambda args,check=True:Other() if args[2]=='garyhub-lab' and 'crypto' in args[5] else Done()
  with self.assertRaisesRegex(RuntimeError,'maps differ'):deploy.verify()
 def load(self):
  spec=importlib.util.spec_from_file_location('deploy_0443_under_test',HERE/'deploy.py');deploy=importlib.util.module_from_spec(spec);spec.loader.exec_module(deploy)
  return deploy
 def test_installer_version_placeholders_and_completion(self):
  s=(HERE/'Install-GaryHub.template.ps1').read_text(encoding='utf-8-sig')
  for key in ['RELEASE_VERSION','REQUIRES_VERSION','PACKAGE_SHA256','INSTALLER_BUILD_ID']:self.assertIn(key,s)
  self.assertIn('Treasure Dash now has four maps, item slots, weapons and places without a round limit at https://games.garyhub.uk/play/. Rooms made before keep their rules.',s)
  # v2.4.3.4-r1 wrote an apostrophe inside this single-quoted PowerShell string and the installer did not parse.
  done=re.search(r"Write-Host \('COMPLETE v'\+\$version\+'(.*)'\)\}?",s);self.assertIsNotNone(done);self.assertNotIn("'",done.group(1).replace("''",''))
  for stale in ['site-navigator','local copies','Tycoon','GLM']:self.assertNotIn(stale,s)
  prior=(PRIOR/'Install-GaryHub.template.ps1').read_text(encoding='utf-8-sig').replace('\r\n','\n')
  self.assertEqual(len(delta(prior,s.replace('\r\n','\n'))),2)
 def test_release_notice(self):
  r=json.loads((ROOT/'calendar-app/releases/garyhub-2.4.4.3.json').read_text(encoding='utf-8'));self.assertEqual(r['version'],'garyhub-2.4.4.3');self.assertEqual(r['date'],'2026-11-29')
  self.assertEqual([n['scope'] for n in r['notes']],['home'])
  for words in ['新手草原','翡翠峡谷','迷雾雨林','熔岩群岛','缩略图','3 个格子','6 格','5 步','地刺','小刀','宝剑','弓箭','滑板车','盾牌','背包','第一名','15','25','旧规则']:self.assertIn(words,r['notes'][0]['body'])
if __name__=='__main__':unittest.main()
