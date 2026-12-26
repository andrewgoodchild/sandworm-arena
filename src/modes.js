// The names and instructions players see for each game mode. The rules
// themselves live in rules.js.
const steering =
  '<p><strong>A / D</strong> or <strong>← / →</strong> turn left or right relative to your worm. Tap once for each 90° turn. All sandworms advance together every beat.</p><p>Move the mouse sideways or hold <strong>Q / E</strong> to look without steering. The view returns to centre when you stop.</p>';
const eating =
  '<p>Each move costs 1 health. Blue food crystals refill health and add one segment. Avoid the boundary and all bodies, including your own.</p>';
const clashes = '<p>In a head-on clash the longer worm wins. Equal lengths both fall.</p>';
const modes = {
  standard: {
    name: 'Standard',
    goal: 'Last rider standing wins',
    intro: 'Outlast three computer riders on the 11 × 11 grid.',
    rules: eating + clashes,
  },
  royale: {
    name: 'Royale',
    goal: 'Stay ahead of the storm',
    intro: 'Outlast three computer riders while a sandstorm closes in.',
    rules:
      '<p>Every 25 turns the storm takes one more row or column. A move inside it costs 15 health instead of 1, but food there still refills you.</p>' +
      eating +
      clashes,
  },
  duels: {
    name: 'Duels',
    goal: 'One rival. One survivor.',
    intro: 'Face a single computer rider. Standard rules apply.',
    rules: eating + clashes,
  },
  constrictor: {
    name: 'Constrictor',
    goal: 'Don’t get boxed in',
    intro: 'Outlast three computer riders as the arena fills up.',
    rules:
      '<p>There is no food and health never drops. Every worm grows as it moves, so trails stay solid until their rider falls. Claim space and avoid the boundary.</p>' +
      clashes,
  },
};
function instructions(ruleset) {
  const m = modes[ruleset];
  return (
    '<p><strong>' +
    m.name +
    '.</strong> ' +
    m.intro +
    '</p>' +
    steering +
    m.rules +
    '<p><strong>Space</strong> starts or pauses. <strong>M</strong> toggles sound. North is up on the map.</p>'
  );
}
