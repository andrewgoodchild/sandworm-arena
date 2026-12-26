// Coordinates match the north-up radar. Direction 0 is north, then clockwise.
const Rules = (() => {
  // Royale: one random side of the safe area is lost every 25 turns, and a
  // move that ends in the storm costs 14 health on top of the usual 1.
  const stormEvery = 25,
    stormDamage = 14;
  // Only squares on the board can be hazards. Beyond them is the boundary.
  const inStorm = (b, p) =>
    !!b.storm &&
    inside(p) &&
    (p.x < b.storm[0] || p.x > b.storm[1] || p.y < b.storm[2] || p.y > b.storm[3]);
  const dirs = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ];
  const point = (x, y) => ({ x, y });
  const key = (p) => p.y * 11 + p.x;
  const same = (p, q) => p.x === q.x && p.y === q.y;
  const inside = (p) => p.x >= 0 && p.y >= 0 && p.x < 11 && p.y < 11;
  const move = (p, d) => point(p.x + dirs[d][0], p.y + dirs[d][1]);
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const live = (b) => b.sandworms.filter((s) => !s.death);
  function names() {
    const first = [
      'Delta',
      'Alpha',
      'Grit',
      'Pixel',
      'Turbo',
      'Sand',
      'Quake',
      'Byte',
      'Omega',
      'Dust',
      'Rust',
      'Solar',
      'Sandy',
      'Void',
      'Neon',
      'Zig',
    ];
    const last = [
      'Borer',
      'Digger',
      'Noodle',
      'Fang',
      'Maw',
      'Rumble',
      'Slither',
      'Wiggle',
      'Wyrm',
      'Crawler',
      'Worm',
      'Grub',
      'Lurker',
      'Driller',
      'Coil',
    ];
    const result = ['You'];
    for (let i = 0; i < 3; i++) {
      const a = first.splice(Math.floor(Math.random() * first.length), 1)[0];
      const b = pick(last.filter((x) => x !== a));
      result.push(
        pick([
          a + b,
          a + ' ' + b,
          (a + '_' + b).toLowerCase(),
          a + b + pick(['7', '42', '99', ' v2']),
        ]),
      );
    }
    return result;
  }
  function create(roster = names(), corners = Math.random() < 0.5, mode = 'standard') {
    const starts = corners
      ? [
          [1, 9],
          [1, 1],
          [9, 1],
          [9, 9],
        ]
      : [
          [5, 9],
          [1, 5],
          [5, 1],
          [9, 5],
        ];
    // Keep the board oriented with the rider facing north, and randomize
    // which opponent occupies each of the other Standard starting squares.
    const slots = [0, 1, 2, 3];
    for (let i = 3; i > 1; i--) {
      const j = 1 + Math.floor(Math.random() * i);
      [slots[i], slots[j]] = [slots[j], slots[i]];
    }
    const food = [point(5, 5)];
    const sandworms = slots.slice(0, mode === 'duels' ? 2 : 4).map((dir, id) => {
      const [x, y] = starts[dir];
      const choices = [];
      for (const dx of [-1, 1])
        for (const dy of [-1, 1]) {
          const p = point(x + dx, y + dy);
          if ((dx * (x - 5) > 0 || dy * (y - 5) > 0) && !(p.x % 10 === 0 && p.y % 10 === 0))
            choices.push(p);
        }
      food.push(pick(choices));
      return { id, name: roster[id], dir, body: Array(3).fill(point(x, y)), health: 100, eaten: 0 };
    });
    const board = { sandworms, food: mode === 'constrictor' ? [] : food, turn: 0, mode };
    if (mode === 'royale') board.storm = [0, 10, 0, 10];
    return board;
  }
  const cells = Array.from({ length: 121 }, (_, i) => point(i % 11, Math.floor(i / 11)));
  const neighbors = cells.map((p) =>
    dirs.map((_, d) => {
      const q = move(p, d);
      return inside(q) ? key(q) : -1;
    }),
  );
  function spawn(board) {
    // Match the strict comparison in maps/standard.go for spawn setting 15.
    if (board.food.length && 100 - Math.floor(Math.random() * 100) >= 15) return;
    const taken = new Set(board.food.map(key));
    for (const s of live(board)) {
      s.body.forEach((p) => taken.add(key(p)));
      dirs.forEach((_, i) => {
        const p = move(s.body[0], i);
        if (inside(p)) taken.add(key(p));
      });
    }
    const free = [];
    for (let n = 0; n < 121; n++) if (!taken.has(n)) free.push(cells[n]);
    if (free.length) board.food.push({ ...pick(free) });
  }
  // Resolve from one immutable snapshot. In particular a meal duplicates the
  // NEW tail, and all sandworms sharing the meal grow before comparing lengths.
  function step(board, moves) {
    const next = {
      ...board,
      turn: board.turn + 1,
      food: board.food.slice(),
      sandworms: board.sandworms.map((s) => {
        if (s.death) return s;
        const requested = moves?.[s.id];
        const dir = Number.isInteger(requested) && dirs[requested] ? requested : s.dir;
        const p = move(s.body[0], dir);
        const body = [p, ...s.body.slice(0, -1)];
        const ate = board.food.some((f) => same(f, p));
        if (ate) body.push(body.at(-1));
        return {
          ...s,
          dir,
          body,
          health: ate ? 100 : Math.max(0, s.health - 1 - (inStorm(board, p) ? stormDamage : 0)),
          eaten: s.eaten + Number(ate),
        };
      }),
    };
    const moved = live(next);
    next.food = next.food.filter((p) => !moved.some((s) => same(s.body[0], p)));
    for (const s of moved) {
      if (s.health <= 0)
        s.death = inStorm(board, s.body[0]) ? 'Lost in the sandstorm' : 'Ran out of health';
      else if (!inside(s.body[0])) s.death = 'Crossed the arena boundary';
    }
    // Freeze this set before resolving collisions. Even a sandworm killed in
    // a head-to-head still has a solid body for the rest of this turn.
    const contenders = live(next).sort((a, b) => b.body.length - a.body.length);
    for (const s of contenders) {
      const head = s.body[0];
      const hit = (t) => t.body.some((p, i) => i > 0 && same(p, head));
      const other = contenders.find((t) => t !== s && hit(t));
      const rival = contenders.find(
        (t) => t !== s && same(head, t.body[0]) && t.body.length >= s.body.length,
      );
      if (hit(s)) s.death = 'Hit your own ' + (same(head, s.body.at(-1)) ? 'tail' : 'body');
      else if (other) {
        const part = same(head, other.body.at(-1)) ? 'tail' : 'body';
        s.hit = { id: other.id, part };
        s.death = 'Hit ' + (other.id === 0 ? 'your' : other.name + '’s') + ' ' + part;
      } else if (rival) {
        s.death =
          'Head-to-head with ' +
          rival.name +
          (rival.body.length === s.body.length ? ' (equal lengths)' : ' (longer opponent)');
      }
    }
    if (board.mode === 'constrictor') {
      // Every survivor grows each turn, so no trail ever opens up again.
      for (const s of live(next)) {
        s.health = 100;
        if (!same(s.body.at(-1), s.body.at(-2))) s.body.push(s.body.at(-1));
      }
    } else spawn(next);
    if (board.storm && next.turn % stormEvery === 0) {
      // The storm moves after damage, so it never hurts on the turn it lands.
      const side = Math.floor(Math.random() * 4);
      next.storm = board.storm.slice();
      next.storm[side] += side % 2 ? -1 : 1;
    }
    return next;
  }

  // One synchronous search at a time. Reuse board-sized storage and mark
  // visited cells by move index, with 255 reserved for impassable bodies.
  const seen = new Uint8Array(121),
    dangers = new Uint8Array(121),
    food = new Uint8Array(121);
  const queue = new Uint8Array(121),
    distance = new Uint8Array(121);
  function choose(board, s) {
    seen.fill(0);
    dangers.fill(0);
    food.fill(0);
    for (const f of board.food) food[key(f)] = 1;
    for (const t of board.sandworms) {
      if (t.death) continue;
      for (let i = 0; i < t.body.length - 1; i++) seen[key(t.body[i])] = 255;
      if (t === s) continue;
      for (const k of neighbors[key(t.body[0])]) {
        if (k >= 0) dangers[k] = Math.max(dangers[k], t.body.length);
      }
    }
    let best = -Infinity,
      choice = s.dir;
    const moves = neighbors[key(s.body[0])];
    for (let d = 0; d < 4; d++) {
      const dest = moves[d],
        mark = d + 1;
      if (dest < 0 || seen[dest] === 255) continue;
      let meal = 25,
        exits = 0,
        count = 1,
        open = 0,
        shelter = -1;
      queue[0] = dest;
      seen[dest] = mark;
      for (let i = 0; i < count; i++) {
        const cell = queue[i],
          adjacent = neighbors[cell];
        if (shelter < 0 && board.storm && !inStorm(board, cells[cell])) shelter = distance[i];
        if (food[cell]) meal = Math.min(meal, distance[i]);
        for (let j = 0; j < 4; j++) {
          const k = adjacent[j];
          if (k < 0 || seen[k] === 255 || seen[k] === mark) continue;
          if (i === 0) {
            open++;
            if (dangers[k] < s.body.length) exits++;
          }
          seen[k] = mark;
          distance[count] = distance[i] + 1;
          queue[count++] = k;
        }
      }
      const threat = dangers[dest];
      const room = count - s.body.length;
      let score = Math.min(room, 0) * 12 + Math.min(room, 16) * 0.2;
      score += (exits ? Math.min(exits, 2) * 1.3 : -9) - meal * (s.health < 30 ? 5 : 1.2);
      if (board.mode === 'constrictor') {
        // Keep the largest region reachable and pack turns tightly inside it.
        score = count * 3 - open * 1.4 + (exits ? 0 : -9);
      }
      if (board.storm && inStorm(board, cells[dest]) && meal) {
        if (s.health <= stormDamage + 1) score -= 60;
        score -= shelter < 0 ? 0 : 6 + shelter * (s.health < 50 ? 12 : 5);
      }
      if (!meal) score += 9;
      if (threat) score += threat >= s.body.length ? -52 : s.id === 1 ? 15 : 6;
      score += Math.random() * (s.id === 3 ? 4 : 2);
      if (score > best) {
        best = score;
        choice = d;
      }
    }
    return choice;
  }
  return { stormEvery, inStorm, create, step, choose, names, live, move, inside, same, dirs };
})();
if (typeof module !== 'undefined') module.exports = Rules;
