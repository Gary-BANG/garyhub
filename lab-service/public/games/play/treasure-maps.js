/* GaryHub Games (v2.4.4.3): the maps and items of "骰子抢宝箱 / Treasure Dash", shared by the rules on the server
   (Calendar play-treasure.js) and the room page, which loads a byte-identical copy (games/play/treasure-maps.js) to draw
   the map cards and to explain the items. Every map is mirrored left-right and top-bottom, so the four corner bases
   see the same ground.
   Tiles: B base, . floor, # rock, ~ water (neither can be crossed), = bridge, ^ hill (two steps to climb onto),
   g grass (arrows cannot reach you there), q quicksand (stops a walk), x spikes (knock a carried chest off),
   o portal (stepping in comes out of the portal opposite it through the centre), ? item tile, c chest spot,
   C centre chest spot (richer chests). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TreasureMaps = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var MAPS = {
    starter: {name: ['新手草原', 'Starter Meadow'], goal: 15, chests: {2: 2, 3: 3, 4: 3}, pool: 'basic',
      about: ['原来的 7×7 地图，适合熟悉规则。只出现疾风靴、暗夹、护盾和回城卷轴。', 'The original 7×7 map for learning the rules. Only boots, traps, shields and recall scrolls appear.'],
      rows: ['B..?..B', '.#c.c#.', '.c.x.c.', '?.qCq.?', '.c.x.c.', '.#c.c#.', 'B..?..B']},
    canyon: {name: ['翡翠峡谷', 'Emerald Canyon'], goal: 25, chests: {2: 3, 3: 4, 4: 4}, pool: 'full',
      about: ['中央小岛四面环水，只有 4 座桥能上去；外圈是峡谷岩壁、山地和流沙。', 'A centre island ringed by water with four bridges; canyon walls, hills and quicksand around it.'],
      rows: [
        'B..^?.?^..B',
        '.#.g#c#g.#.',
        '.^c#...#c^.',
        '?.#~~=~~#.?',
        '.#q~x.x~q#.',
        '.c.=.C.=.c.',
        '.#q~x.x~q#.',
        '?.#~~=~~#.?',
        '.^c#...#c^.',
        '.#.g#c#g.#.',
        'B..^?.?^..B']},
    jungle: {name: ['迷雾雨林', 'Misty Jungle'], goal: 25, chests: {2: 3, 3: 4, 4: 5}, pool: 'full',
      about: ['迷宫一样的林道和大片草丛。四扇传送门被流沙围着，跳进去会出现在对角。', 'Maze-like trails and wide grass. Four portals sit in quicksand; step in and come out in the opposite corner.'],
      rows: [
        'B.gg.?.?.gg.B',
        '.##.#.g.#.##.',
        'g.c.qq.qq.c.g',
        'g#.#.#c#.#.#g',
        '..qo.g.g.oq..',
        '?#q.#...#.q#?',
        '.g.c..C..c.g.',
        '?#q.#...#.q#?',
        '..qo.g.g.oq..',
        'g#.#.#c#.#.#g',
        'g.c.qq.qq.c.g',
        '.##.#.g.#.##.',
        'B.gg.?.?.gg.B']},
    isles: {name: ['熔岩群岛', 'Lava Isles'], goal: 25, chests: {2: 4, 3: 5, 4: 6}, pool: 'full',
      about: ['大海隔开九座岛，十二座窄桥是必争之路。火山岛的入口要么踩地刺，要么翻山。', 'Nine islands split by the sea, joined by twelve narrow bridges. Reach the volcano over spikes or across the hills.'],
      rows: [
        'B..^.~~.~~.^..B',
        '.?#..~c.c~..#?.',
        '.#c.^=...=^.c#.',
        '^..x.~~=~~.x..^',
        '..^.o~...~o.^..',
        '~~=~~~?.?~~~=~~',
        '~c.~.g^x^g.~.c~',
        '...=.x.C.x.=...',
        '~c.~.g^x^g.~.c~',
        '~~=~~~?.?~~~=~~',
        '..^.o~...~o.^..',
        '^..x.~~=~~.x..^',
        '.#c.^=...=^.c#.',
        '.?#..~c.c~..#?.',
        'B..^.~~.~~.^..B']}
  };
  // How many of the three item slots (six with a backpack) an item takes, and how many times it works before it is used
  // up. Weights say how often a "?" tile hands it out; only items that still fit in your slots are drawn.
  var ITEMS = {
    boots: {slots: 1, uses: 2, steps: 5, weight: 3},
    trap: {slots: 1, uses: 1, weight: 3},
    shield: {slots: 1, uses: 1, weight: 3},
    recall: {slots: 1, uses: 1, weight: 2},
    knife: {slots: 1, uses: 2, bonus: 2, weight: 3},
    sword: {slots: 2, uses: 3, bonus: 2, reach: 1, weight: 2},
    bow: {slots: 2, uses: 3, range: 5, hit: 5, weight: 2},
    scooter: {slots: 3, uses: 5, steps: 3, weight: 2},
    buckler: {slots: 3, uses: 3, weight: 2},
    backpack: {slots: 0, uses: 1, capacity: 6, weight: 1}
  };
  var POOLS = {basic: ['boots', 'trap', 'shield', 'recall'], full: Object.keys(ITEMS)};
  return {MAPS: MAPS, ITEMS: ITEMS, POOLS: POOLS, ORDER: ['starter', 'canyon', 'jungle', 'isles'], CAPACITY: 3};
});
