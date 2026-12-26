const { create, step, choose, live, inside, same, inStorm } = require('../src/rules.js');
const test = require('node:test');
const assert = require('node:assert/strict');
const p = (x, y) => ({ x, y });
const sandworm = (id, x, y, n = 3, health = 100) => ({
  id,
  dir: 0,
  health,
  body: Array(n).fill(p(x, y)),
  eaten: 0,
});
function match(sandworms, food = []) {
  return { turn: 0, sandworms, food };
}

test('standard opening has five food cells and coiled length-three sandworms', () => {
  for (let i = 0; i < 100; i++) {
    const b = create();
    assert.equal(b.sandworms.length, 4);
    assert.equal(new Set(b.sandworms.map((s) => s.name)).size, 4);
    assert.equal(b.food.length, 5);
    assert.deepEqual(b.food[0], p(5, 5));
    b.sandworms.forEach((s, i) => {
      assert.equal(s.health, 100);
      const h = s.body[0],
        f = b.food[i + 1];
      assert.deepEqual(s.body, [h, h, h]);
      assert.equal(Math.abs(h.x - f.x), 1);
      assert.equal(Math.abs(h.y - f.y), 1);
      assert.ok(!(f.x % 10 === 0 && f.y % 10 === 0));
    });
  }
});
test('last health point can eat, new tail doubles, old tail vacates', () => {
  const s = sandworm(0, 4, 4, 3, 1);
  s.body = [p(4, 4), p(4, 5), p(4, 6)];
  const result = step(match([s, sandworm(1, 3, 6)], [p(4, 3)]), [0, 1]);
  assert.equal(live(result).length, 2);
  assert.equal(result.sandworms[0].health, 100);
  assert.deepEqual(result.sandworms[0].body, [p(4, 3), p(4, 4), p(4, 5), p(4, 5)]);
  assert.equal(result.sandworms[1].health, 99);
  assert.ok(result.food.length);
  assert.equal(s.health, 1);
});
test('boundary, starvation and reversal kill', () => {
  const s = sandworm(2, 4, 4);
  s.body = [p(4, 4), p(4, 5), p(4, 6)];
  const result = step(match([sandworm(0, 0, 0), sandworm(1, 1, 1, 3, 1), s]), [3, 0, 2]);
  assert.equal(live(result).length, 0);
});
test('head ties, shared food, and three-way length comparisons', () => {
  const tied = step(match([sandworm(0, 2, 3), sandworm(1, 4, 3)], [p(3, 3)]), [1, 3]);
  assert.equal(live(tied).length, 0);
  assert.deepEqual(
    tied.sandworms.map((s) => s.body.length),
    [4, 4],
  );
  const result = step(
    match([sandworm(0, 2, 3), sandworm(1, 4, 3, 4), sandworm(2, 3, 4)]),
    [1, 3, 0],
  );
  assert.deepEqual(
    live(result).map((s) => s.id),
    [1],
  );
});
test('swapping head positions kills both riders', () => {
  assert.equal(live(step(match([sandworm(0, 2, 3), sandworm(1, 3, 3)]), [1, 3])).length, 0);
});
test('AI avoids certain death and finds adjacent food', () => {
  const b = match([sandworm(0, 0, 0), sandworm(1, 2, 0, 6)], [p(0, 1)]);
  assert.equal(choose(b, b.sandworms[0]), 2);
});
test('complete computer matches preserve legal boards', () => {
  for (let i = 0; i < 20; i++) {
    let b = create();
    while (live(b).length > 1 && b.turn < 1000) {
      b = step(
        b,
        b.sandworms.map((s) => (s.death ? 0 : choose(b, s))),
      );
      const used = new Set();
      for (const s of live(b)) {
        assert.ok(inside(s.body[0]));
        assert.equal(s.body.length, s.eaten + 3);
        assert.ok(s.health > 0 && s.health <= 100);
        for (const p of s.body) {
          const k = p.y * 11 + p.x;
          assert.ok(!used.has(k));
          assert.ok(!b.food.some((f) => same(p, f)));
        }
        s.body.forEach((p) => used.add(p.y * 11 + p.x));
      }
    }
    assert.ok(live(b).length <= 1);
  }
});

test('a longer opponent hitting the new tail dies, the owner survives', () => {
  const you = sandworm(0, 4, 4);
  you.body = [p(4, 4), p(4, 5), p(4, 6)];
  const b = step(match([you, sandworm(1, 3, 5, 8)]), [0, 1]);
  assert.deepEqual(
    live(b).map((s) => s.id),
    [0],
  );
  assert.deepEqual(b.sandworms[1].hit, { id: 0, part: 'tail' });
  assert.equal(b.sandworms[1].death, 'Hit your tail');
});

test('the same collision rule applies if the human runs into a rival tail', () => {
  const bot = sandworm(1, 4, 4);
  bot.body = [p(4, 4), p(4, 5), p(4, 6)];
  const b = step(match([sandworm(0, 3, 5, 8), bot]), [1, 0]);
  assert.deepEqual(
    live(b).map((s) => s.id),
    [1],
  );
  assert.deepEqual(b.sandworms[0].hit, { id: 1, part: 'tail' });
});

test('an ordinary tail vacates, a stacked tail after a meal stays occupied', () => {
  const you = sandworm(0, 4, 4);
  you.body = [p(4, 4), p(4, 5), p(4, 6)];
  const bot = sandworm(1, 3, 6);
  const open = step(match([you, bot]), [0, 1]);
  assert.equal(live(open).length, 2);
  const fed = step(match([you, sandworm(1, 2, 5)], [p(4, 3)]), [0, 1]);
  const blocked = step(fed, [0, 1]);
  assert.deepEqual(
    live(blocked).map((s) => s.id),
    [0],
  );
  assert.equal(blocked.sandworms[1].hit.part, 'tail');
});

test('a rider can follow its own moving tail but cannot enter its stacked tail', () => {
  const you = sandworm(0, 5, 5);
  you.body = [p(5, 5), p(5, 6), p(4, 6), p(4, 5)];
  const b = match([you, sandworm(1, 8, 8)]);
  assert.equal(live(step(b, [3, 0])).length, 2);
  you.body.push(p(4, 5));
  assert.equal(step(b, [3, 0]).sandworms[0].death, 'Hit your own tail');
});

test('a simultaneous head clash and tail hit are separate eliminations', () => {
  const you = sandworm(0, 4, 4);
  you.body = [p(4, 4), p(4, 5), p(4, 6)];
  const b = step(match([you, sandworm(1, 3, 5), sandworm(2, 4, 2)]), [0, 1, 2]);
  assert.equal(live(b).length, 0);
  assert.match(b.sandworms[0].death, /Head-to-head/);
  assert.deepEqual(b.sandworms[1].hit, { id: 0, part: 'tail' });
  assert.match(b.sandworms[2].death, /Head-to-head/);
});

test('wall and health eliminations precede body collisions', () => {
  for (const [y, health] of [
    [0, 100],
    [3, 1],
  ]) {
    const you = sandworm(0, 4, y, 3, health);
    const b = step(match([you, sandworm(1, 3, y)]), [0, 1]);
    assert.deepEqual(
      live(b).map((s) => s.id),
      [1],
    );
    assert.match(b.sandworms[0].death, health === 1 ? /health/ : /boundary/);
  }
});

test('a body remains solid on the turn of a collision but disappears on the next', () => {
  const first = step(
    match([sandworm(0, 3, 5), sandworm(1, 4, 5), sandworm(2, 6, 5), sandworm(3, 4, 7)]),
    [1, 1, 3, 0],
  );
  assert.equal(first.sandworms[0].hit.id, 1);
  assert.equal(live(first).length, 1);
  const next = step(
    match([sandworm(0, 8, 5), sandworm(1, 4, 5), sandworm(2, 6, 5), sandworm(3, 4, 7)]),
    [0, 1, 3, 0],
  );
  assert.equal(live(step(next, [0, 0, 0, 0])).length, 2);
});

test('food never spawns in bodies, existing food, or immediate next moves', (t) => {
  const b = match([sandworm(0, 4, 4), sandworm(1, 7, 7)], [p(5, 5)]);
  const random = t.mock.method(Math, 'random', () => 0.85);
  assert.equal(step(b, [0, 2]).food.length, 1);
  random.mock.mockImplementation(() => 0.86);
  const fed = step(b, [0, 2]);
  assert.equal(fed.food.length, 2);
  const f = fed.food[1];
  assert.ok(!same(f, b.food[0]));
  for (const s of live(fed)) {
    const h = s.body[0];
    assert.ok(Math.abs(h.x - f.x) + Math.abs(h.y - f.y) > 1);
    assert.ok(!s.body.some((q) => same(f, q)));
  }
  random.mock.mockImplementation(() => 0);
  assert.equal(step(match(b.sandworms), [0, 2]).food.length, 1);
});

test('missing and invalid moves keep the prior direction', () => {
  const you = sandworm(0, 4, 4);
  you.dir = 3;
  const board = match([you, sandworm(1, 8, 7)]);
  for (const moves of [undefined, [], [9], [null, '3']]) {
    const b = step(board, moves);
    assert.deepEqual(
      b.sandworms.map((s) => s.body[0]),
      [p(3, 4), p(8, 6)],
    );
  }
});

test('duels are standard matches with one rival', () => {
  const b = create(undefined, undefined, 'duels');
  assert.equal(b.sandworms.length, 2);
  assert.equal(b.food.length, 3);
  assert.equal(step(b, [0, 0]).mode, 'duels');
});

test('royale loses one side every 25 turns and never hurts on arrival', (t) => {
  let b = {
    ...match([sandworm(0, 0, 5), sandworm(1, 8, 8)]),
    mode: 'royale',
    storm: [0, 10, 0, 10],
    turn: 23,
  };
  b = step(b, [0, 0]);
  assert.deepEqual(b.storm, [0, 10, 0, 10]);
  t.mock.method(Math, 'random', () => 0);
  const before = b.storm;
  b = step(b, [0, 0]);
  assert.deepEqual(b.storm, [1, 10, 0, 10]);
  assert.deepEqual(before, [0, 10, 0, 10]);
  assert.ok(inStorm(b, p(0, 3)) && !inStorm(b, p(1, 3)));
  assert.equal(b.sandworms[0].health, 98);
  b = step(b, [0, 0]);
  assert.equal(b.sandworms[0].health, 83);
  assert.equal(b.sandworms[1].health, 97);
});

test('storm damage kills at 15 health, but food in the storm refills it', () => {
  const storm = [2, 10, 0, 10],
    board = (food) => ({
      ...match([sandworm(0, 0, 5, 3, 15), sandworm(1, 8, 8)], food),
      mode: 'royale',
      storm,
    });
  assert.equal(step(board([]), [0, 0]).sandworms[0].death, 'Lost in the sandstorm');
  assert.equal(step(board([p(0, 4)]), [0, 0]).sandworms[0].health, 100);
});

test('constrictor has no food, holds health and leaves solid trails', () => {
  let b = create(undefined, false, 'constrictor');
  assert.equal(b.food.length, 0);
  const start = b.sandworms[0].body[0],
    heading = [0, 1, 2, 3];
  const lengths = [];
  for (let i = 0; i < 3; i++) {
    b = step(
      b,
      heading.map((_, id) => b.sandworms[id].dir),
    );
    lengths.push(b.sandworms[0].body.length);
    assert.equal(b.food.length, 0);
    assert.equal(b.sandworms[0].health, 100);
  }
  assert.deepEqual(lengths, [3, 4, 5]);
  assert.ok(b.sandworms[0].body.some((q) => same(q, start)));
});

test('computer riders leave the storm, and every mode finishes', () => {
  const lost = {
    ...match([sandworm(0, 1, 5, 3, 40), sandworm(1, 8, 8)]),
    mode: 'royale',
    storm: [2, 10, 0, 10],
  };
  assert.equal(choose(lost, lost.sandworms[0]), 1);
  for (const mode of ['royale', 'duels', 'constrictor'])
    for (let i = 0; i < 15; i++) {
      let b = create(undefined, undefined, mode);
      while (live(b).length > 1 && b.turn < 2000)
        b = step(
          b,
          b.sandworms.map((s) => (s.death ? 0 : choose(b, s))),
        );
      assert.ok(live(b).length <= 1, mode);
      if (mode === 'constrictor') assert.ok(b.turn < 121);
    }
});

test('leaving the board is never storm damage, and health stops at zero', () => {
  const b = step(
    {
      ...match([sandworm(0, 0, 5, 3, 10), sandworm(1, 1, 8, 3, 10), sandworm(2, 8, 8)]),
      mode: 'royale',
      storm: [2, 10, 0, 10],
    },
    [3, 0, 0],
  );
  assert.equal(b.sandworms[0].death, 'Crossed the arena boundary');
  assert.equal(b.sandworms[0].health, 9);
  assert.equal(b.sandworms[1].death, 'Lost in the sandstorm');
  assert.equal(b.sandworms[1].health, 0);
  assert.ok(!inStorm({ storm: [2, 10, 0, 10] }, p(-1, 5)));
});
