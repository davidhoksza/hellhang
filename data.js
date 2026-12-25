// Built-in content. All boards and workouts here are original and generic.
// GUESS: hold sizes, layouts and workout parameters are reasonable defaults, to be tuned.

const H = (id, label, type, x, y, w, h, depth) => ({ id, label, type, x, y, w, h, depth });


// David's board: 2Climb Onsight 2.0 (565 x 160 x 48 mm). Layout from the maker's drawing on
// 2climb.cz/hangboardy/onsight. Hold list from the same page: 4F 20/30/40, 3F 25/40, 2F 25/45, 1F 30,
// slopers 20° and 30°. Depth per hold confirmed by David (2026-12-12).
// `n` = hold number used in HangTime exports; a mirrored pair shares one number.
// GUESS: the HangTime numbering is not known; chosen so David's imported workouts land on sensible holds.
const O = (id, label, type, x, y, w, h, n, depth) => ({ id, label, type, x, y, w, h, n, depth });
export const HOLD_ALIASES = { t30L: 'w30L', t30R: 'w30R', d30L: 'd25L', d30R: 'd25R', e35L: 'e40L', e35R: 'e40R', m45L: 'm30L', m45R: 'm30R', m30L: 'm30L', m30R: 'm30R', c45: 'pkL' };
const ONSIGHT = {
  id: 'onsight', name: '2Climb Onsight', builtin: true,
  // Shipped photo, lined up with the holds below. A photo the user adds replaces it.
  photo: { data: 'onsight.webp', x: 5, y: 4, w: 990, h: 290 },
  holds: [
    O('s30L', 'Sloper 30°', 'sloper', 160, 10, 159, 52, 0), O('s20', 'Sloper 20°', 'sloper', 319, 10, 362, 34, 1),
    O('s30R', 'Sloper 30°', 'sloper', 681, 10, 159, 52, 0),
    O('pkL', '3F 40', 'pocket', 371, 74, 116, 40, 3, 40), O('pkR', '3F 40', 'pocket', 511, 74, 116, 40, 3, 40),
    O('e20L', '4F 20', 'edge', 27, 90, 191, 88, 4, 20), O('e20R', '4F 20', 'edge', 783, 90, 191, 88, 4, 20),
    O('w30L', '4F 40', 'pocket', 222, 138, 133, 40, 5, 40), O('d25L', '2F 45', 'pocket', 383, 138, 80, 40, 6, 45),
    O('d25R', '2F 45', 'pocket', 537, 138, 80, 40, 6, 45), O('w30R', '4F 40', 'pocket', 643, 138, 133, 40, 5, 40),
    O('e40L', '4F 30', 'pocket', 27, 222, 144, 40, 7, 30), O('d45L', '2F 25', 'pocket', 196, 222, 82, 40, 8, 25),
    O('m30L', '1F 30', 'pocket', 305, 222, 40, 40, 2, 30), O('t40L', '3F 25', 'pocket', 371, 222, 116, 40, 9, 25),
    O('t40R', '3F 25', 'pocket', 511, 222, 116, 40, 9, 25), O('m30R', '1F 30', 'pocket', 658, 222, 40, 40, 2, 30),
    O('d45R', '2F 25', 'pocket', 722, 222, 82, 40, 8, 25), O('e40R', '4F 30', 'pocket', 830, 222, 144, 40, 7, 30),
  ],
};

export const BUILTIN_BOARDS = [
  ONSIGHT,
  {
    id: 'classic',
    name: 'Classic Training Board',
    builtin: true,
    holds: [
      H('jl', 'Jug', 'jug', 40, 30, 150, 60), H('jr', 'Jug', 'jug', 810, 30, 150, 60),
      H('s1', 'Sloper 35°', 'sloper', 230, 30, 160, 60), H('s2', 'Sloper 20°', 'sloper', 420, 30, 160, 60),
      H('s3', 'Sloper 35°', 'sloper', 610, 30, 160, 60),
      H('e30l', '30mm', 'edge', 40, 120, 190, 44, 30), H('e25', '25mm', 'edge', 260, 120, 200, 44, 25),
      H('e25b', '25mm', 'edge', 540, 120, 200, 44, 25), H('e30r', '30mm', 'edge', 770, 120, 190, 44, 30),
      H('e20l', '20mm', 'edge', 40, 190, 210, 40, 20), H('p4l', '4F pocket', 'pocket', 280, 190, 120, 40),
      H('p4r', '4F pocket', 'pocket', 600, 190, 120, 40), H('e20r', '20mm', 'edge', 750, 190, 210, 40, 20),
      H('e15l', '15mm', 'edge', 40, 255, 180, 36, 15), H('p3l', '3F pocket', 'pocket', 250, 255, 100, 36),
      H('e10', '10mm', 'edge', 380, 255, 240, 36, 10), H('p3r', '3F pocket', 'pocket', 650, 255, 100, 36),
      H('e15r', '15mm', 'edge', 780, 255, 180, 36, 15),
      H('p2l', '2F', 'pocket', 120, 320, 90, 34), H('mono', 'Mono', 'pocket', 455, 320, 90, 34),
      H('p2r', '2F', 'pocket', 790, 320, 90, 34),
    ],
  },
  {
    id: 'beginner',
    name: 'Beginner Board',
    builtin: true,
    holds: [
      H('jl', 'Jug', 'jug', 40, 40, 200, 70), H('jr', 'Jug', 'jug', 760, 40, 200, 70),
      H('sl', 'Sloper', 'sloper', 300, 40, 400, 70),
      H('e35l', '35mm', 'edge', 40, 150, 260, 50, 35), H('e35r', '35mm', 'edge', 700, 150, 260, 50, 35),
      H('e25l', '25mm', 'edge', 40, 240, 260, 46, 25), H('pk', '4F pocket', 'pocket', 400, 160, 200, 50),
      H('e25r', '25mm', 'edge', 700, 240, 260, 46, 25), H('e20', '20mm', 'edge', 360, 250, 280, 40, 20),
    ],
  },
  {
    id: 'portable',
    name: 'Portable Edge Block',
    builtin: true,
    holds: [
      H('e20', '20mm', 'edge', 300, 60, 400, 60, 20), H('e15', '15mm', 'edge', 300, 160, 400, 60, 15),
      H('e10', '10mm', 'edge', 300, 260, 400, 60, 10),
    ],
  },
];

export const GRIPS = ['Open hand', 'Half crimp', 'Full crimp', 'Three-finger drag', 'Pinch', 'Sloper', 'Jug'];
export const FINGERS = ['Index', 'Middle', 'Ring', 'Pinky'];
const ALL4 = [true, true, true, true];

const ex = (o) => ({
  name: 'Hang', board: 'classic', left: null, right: null, grip: 'Half crimp', fingers: ALL4.slice(),
  hang: 10, rest: 5, reps: 1, sets: 3, setRest: 120, restAfter: 180, weight: 0, ...o,
});

export const BUILTIN_WORKOUTS = [
  {
    id: 'w-first-steps', builtin: true, name: 'First Steps', level: 'Beginner',
    desc: 'Short hangs on big holds to get your fingers used to the board.',
    exercises: [
      ex({ name: 'Jug warm-up', left: 'jl', right: 'jr', grip: 'Jug', hang: 10, rest: 10, reps: 3, sets: 1, restAfter: 60 }),
      ex({ name: 'Open-hand 30mm', left: 'e30l', right: 'e30r', grip: 'Open hand', hang: 7, rest: 13, reps: 4, sets: 2, setRest: 120 }),
      ex({ name: 'Sloper hangs', left: 's1', right: 's3', grip: 'Sloper', hang: 7, rest: 13, reps: 3, sets: 2, setRest: 120 }),
    ],
  },
  {
    id: 'w-repeaters', builtin: true, name: '7/3 Repeaters', level: 'Intermediate',
    desc: 'Six 7-second hangs with 3 seconds rest, repeated. Builds strength endurance.',
    exercises: [
      ex({ name: 'Warm-up 30mm', left: 'e30l', right: 'e30r', grip: 'Open hand', hang: 7, rest: 3, reps: 4, sets: 1, restAfter: 120 }),
      ex({ name: 'Half crimp 20mm', left: 'e20l', right: 'e20r', grip: 'Half crimp', hang: 7, rest: 3, reps: 6, sets: 3, setRest: 180 }),
      ex({ name: 'Open hand 4F pocket', left: 'p4l', right: 'p4r', grip: 'Open hand', hang: 7, rest: 3, reps: 6, sets: 3, setRest: 180 }),
    ],
  },
  {
    id: 'w-max-hangs', builtin: true, name: 'Max Hangs', level: 'Advanced',
    desc: 'Ten-second hangs at near-max load with long rests. Add weight until 10 s is hard.',
    exercises: [
      ex({ name: 'Warm-up 25mm', left: 'e25', right: 'e25b', grip: 'Half crimp', hang: 10, rest: 20, reps: 3, sets: 1, restAfter: 120 }),
      ex({ name: 'Max hang 20mm', left: 'e20l', right: 'e20r', grip: 'Half crimp', hang: 10, rest: 0, reps: 1, sets: 5, setRest: 180, weight: 10 }),
    ],
  },
  {
    id: 'w-density', builtin: true, name: 'Density Hangs', level: 'Intermediate',
    desc: 'Long, sub-max hangs for tendon conditioning.',
    exercises: [
      ex({ name: 'Density 20mm', left: 'e20l', right: 'e20r', grip: 'Half crimp', hang: 30, rest: 0, reps: 1, sets: 4, setRest: 90 }),
    ],
  },
];
