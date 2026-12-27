import { describe, expect, it } from "vitest";
import { Allotment, countPlaced, type Goal, type Plan, type Problem, search, SETTLED, type Wish } from "../src/modules/allotment/allot";

// Steps are half hours. Unless a test says otherwise, there is one room, free for 6 hours.
const wish = (extra: Partial<Wish> = {}): Wish => ({
  requester: Math.random().toString(),
  headcount: 10,
  min: 4,
  max: 4,
  from: 0,
  to: 12,
  choices: [],
  anyRoom: true,
  askedAt: 0,
  ...extra,
});
const problem = (wishes: Wish[], extra: Partial<Problem> = {}): Problem => ({
  rooms: [{ capacity: 100 }],
  steps: 12,
  taken: [],
  wishes: wishes.map((one, i) => ({ ...one, askedAt: i })),
  ...extra,
});
const run = async (given: Problem, goal: Goal = "most", milliseconds = 60) =>
  (await search(given, { order: "first", goal, milliseconds })).plan;
const spans = (plan: Plan) => plan.map((place) => place && [place.start, place.start + place.length]);

// The same "random" numbers on every run, so a failing test can be repeated.
function numbers(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return state / 2_147_483_648;
  };
}

// Everything that must hold for any plan, whatever the requests were.
function expectValid({ rooms, steps, taken, wishes }: Problem, plan: Plan) {
  const used = new Set<string>();
  for (const { room, from, to } of taken) for (let i = from; i < to; i++) used.add(`${room} ${i}`);
  plan.forEach((place, i) => {
    const asked = wishes[i];
    if (!place || !asked) return;
    const { room, start, length, rank } = place;
    expect(length).toBeGreaterThanOrEqual(asked.min);
    expect(length).toBeLessThanOrEqual(asked.max);
    expect(start).toBeGreaterThanOrEqual(Math.max(asked.from, 0));
    expect(start + length).toBeLessThanOrEqual(Math.min(asked.to, steps));
    expect(rooms[room]?.capacity).toBeGreaterThanOrEqual(asked.headcount);
    if (asked.only?.room !== undefined) expect(room).toBe(asked.only.room);
    if (asked.only?.start !== undefined) expect(start).toBe(asked.only.start);
    const choice = asked.choices[rank];
    if (choice) {
      expect(choice.room).toBe(room);
      if (choice.start !== null) expect(choice.start).toBe(start);
    } else expect(asked.anyRoom).toBe(true);
    for (let step = start; step < start + length; step++) {
      expect(used.has(`${room} ${step}`)).toBe(false);
      used.add(`${room} ${step}`);
    }
  });
}

function randomProblem(seed: number, levels = false): Problem {
  const random = numbers(seed);
  const pick = (from: number, to: number) => from + Math.floor(random() * (to - from + 1));
  const rooms = Array.from({ length: 4 }, () => ({ capacity: pick(2, 10) * 10 }));
  const steps = 40;
  const wishes = Array.from({ length: 30 }, (_, i) => {
    const min = pick(1, 6);
    const from = pick(0, steps - min);
    return wish({
      requester: `club ${pick(1, 12)}`,
      headcount: pick(1, 100),
      min,
      max: min + pick(0, 6),
      from,
      to: Math.min(steps, from + min + pick(0, 20)),
      choices: Array.from({ length: pick(0, 3) }, () => ({ room: pick(0, 3), start: random() < 0.5 ? null : pick(from, from + 5) })),
      anyRoom: random() < 0.7,
      askedAt: i,
      ...(levels && random() < 0.5 ? { level: pick(1, 3), only: { room: random() < 0.3 ? pick(0, 3) : undefined, start: random() < 0.3 ? from : undefined } } : {}),
    });
  });
  return { rooms, steps, wishes, taken: [{ room: 0, from: 5, to: 9 }, { room: 2, from: 30, to: 40 }] };
}

describe("one plan", () => {
  it("moves a request out of the way of one that has no other time", async () => {
    const plan = await run(problem([wish(), wish({ to: 4 })]));
    expect(spans(plan)[1]).toEqual([0, 4]);
    expect(countPlaced(plan)).toBe(2);
  });

  it("moves several requests in a chain", () => {
    const allotment = new Allotment(problem([wish({ to: 8 }), wish({ from: 4 }), wish({ to: 4 })]));
    expect(spans(allotment.build([0, 1, 2], "most"))).toEqual([[4, 8], [8, 12], [0, 4]]);
    expect(countPlaced(allotment.firstComeFirstServed())).toBe(2);
  });

  it("puts everything back if a chain does not work out", () => {
    const allotment = new Allotment(problem([wish({ to: 8 }), wish({ from: 4, to: 8 }), wish({ to: 4 })]));
    expect(spans(allotment.build([0, 1, 2], "most"))).toEqual([[0, 4], [4, 8], null]);
  });

  it("gives everyone the minimum before anyone gets more", async () => {
    const plan = await run(problem([wish({ max: 12 }), wish({ max: 12 })]));
    expect(countPlaced(plan)).toBe(2);
    // Two turns of 2 hours, and the 2 hours left are shared or given to the one next to them.
    expect(plan.reduce((total, place) => total + (place?.length ?? 0), 0)).toBeGreaterThan(8);
  });

  it("stops extending at the maximum, the latest end and the next booking", async () => {
    expect(spans(await run(problem([wish({ max: 6 })])))).toEqual([[0, 6]]);
    expect(spans(await run(problem([wish({ max: 12, to: 7 })])))).toEqual([[0, 7]]);
    const taken = [{ room: 0, from: 5, to: 12 }];
    expect(spans(await run(problem([wish({ max: 12, choices: [{ room: 0, start: 0 }] })], { taken })))).toEqual([[0, 5]]);
  });

  it("follows the ranked choices, then any big enough room", async () => {
    const rooms = [{ capacity: 100 }, { capacity: 50 }, { capacity: 5 }];
    const choices = [{ room: 0, start: 2 }, { room: 0, start: null }];
    const taken = [{ room: 0, from: 3, to: 6 }];
    const second = await run(problem([wish({ choices })], { rooms, taken }));
    expect(second[0]).toMatchObject({ room: 0, rank: 1 });
    const full = [{ room: 0, from: 0, to: 12 }];
    expect((await run(problem([wish({ choices })], { rooms, taken: full })))[0]).toMatchObject({ room: 1, rank: 2 });
    expect((await run(problem([wish({ choices, anyRoom: false })], { rooms, taken: full })))[0]).toBeNull();
  });

  it("prefers the smallest room that is big enough", async () => {
    const plan = await run(problem([wish({ headcount: 40 })], { rooms: [{ capacity: 900 }, { capacity: 30 }, { capacity: 60 }] }));
    expect(plan[0]?.room).toBe(2);
  });
});

describe("the order and the goal", () => {
  // The first request needs the whole room; the two after it fit side by side.
  const big = problem([wish({ min: 12, max: 12 }), wish(), wish()]);

  it("fits the most requests, or respects the order", async () => {
    expect((await run(big, "most")).map(Boolean)).toEqual([false, true, true]);
    expect((await run(big, "order")).map(Boolean)).toEqual([true, false, false]);
  });

  it("never gives someone earlier a worse choice in order to help someone later", async () => {
    const rooms = [{ capacity: 100 }, { capacity: 100 }];
    const first = wish({ to: 4, choices: [{ room: 0, start: 0 }] });
    const second = wish({ to: 4, choices: [{ room: 0, start: 0 }], anyRoom: false });
    expect((await run(problem([first, second], { rooms }), "order")).map((place) => place?.rank)).toEqual([0, undefined]);
    expect((await run(problem([first, second], { rooms }), "most")).map((place) => place?.rank)).toEqual([1, 0]);
  });

  it("sorts by what the coordinator chose, one request per club at a time", () => {
    const allotment = new Allotment(
      problem([
        wish({ requester: "A", headcount: 10 }),
        wish({ requester: "A", headcount: 90 }),
        wish({ requester: "B", headcount: 50, to: 5 }),
        wish({ requester: "C", headcount: 70 }),
      ]),
    );
    expect(allotment.sorted("first", Math.random)).toEqual([0, 2, 3, 1]);
    expect(allotment.sorted("largest", Math.random)).toEqual([1, 3, 2, 0]);
    expect(allotment.sorted("fewest", Math.random)[0]).toBe(2);
    expect(allotment.sorted("random", Math.random).sort()).toEqual([0, 1, 2, 3]);
  });
});

describe("what the coordinator decides by hand", () => {
  it("keeps a room, a start and a duration that were set", async () => {
    const rooms = [{ capacity: 100 }, { capacity: 100 }];
    const favourite = [{ room: 0, start: 0 }];
    const roomOnly = await run(problem([wish({ choices: favourite, only: { room: 1 }, level: 1 })], { rooms }));
    expect(roomOnly[0]).toMatchObject({ room: 1 });
    const startOnly = await run(problem([wish({ choices: favourite, only: { start: 5 }, level: 1 })], { rooms }));
    expect(startOnly[0]).toMatchObject({ start: 5 });
    const settled = wish({ only: { room: 0, start: 4 }, level: SETTLED });
    expect((await run(problem([wish(), wish(), settled])))[2]).toMatchObject({ room: 0, start: 4 });
  });

  it("puts a higher level first, even if that places fewer requests", async () => {
    const big = wish({ min: 12, max: 12, level: 1 });
    expect((await run(problem([wish(), wish(), big]))).map(Boolean)).toEqual([false, false, true]);
    expect((await run(problem([wish({ level: 2 }), wish({ level: 2 }), big]))).map(Boolean)).toEqual([false, false, true]);
  });

  it("fits the most requests that share a level, with either goal", async () => {
    const shared = problem([wish({ min: 12, max: 12, level: 1 }), wish({ level: 1 }), wish({ level: 1 })]);
    for (const goal of ["most", "order"] as const) expect((await run(shared, goal)).map(Boolean)).toEqual([false, true, true]);
  });

  it("finds the best choices for a shared level as a whole", async () => {
    const rooms = [{ capacity: 100 }, { capacity: 100 }];
    // The first loses 1 step without room 0, the second loses 2.
    const first = wish({ to: 4, choices: [{ room: 0, start: 0 }], level: 1 });
    const second = wish({ to: 4, choices: [{ room: 0, start: 0 }, { room: 0, start: null }], level: 1 });
    expect((await run(problem([first, second], { rooms }))).map((place) => place?.rank)).toEqual([1, 0]);
  });

  it("never worsens the choice of a higher level to help a lower one", async () => {
    const rooms = [{ capacity: 100 }, { capacity: 100 }];
    const important = wish({ to: 4, choices: [{ room: 0, start: 0 }], level: 1 });
    const stubborn = wish({ to: 4, choices: [{ room: 0, start: 0 }], anyRoom: false });
    for (const lower of [stubborn, { ...stubborn, level: 2 }]) {
      expect((await run(problem([lower, important], { rooms }))).map((place) => place?.rank)).toEqual([undefined, 0]);
    }
  });
});

describe("many made-up fests", () => {
  const seeds = Array.from({ length: 40 }, (_, i) => i + 1);

  it("always gives a valid plan", () => {
    for (const seed of seeds) {
      const given = randomProblem(seed);
      const allotment = new Allotment(given);
      const random = numbers(seed);
      for (const goal of ["most", "order"] as const) {
        const order = allotment.sorted("first", random);
        expectValid(given, allotment.build(order, goal));
        for (let i = 0; i < 5; i++) expectValid(given, allotment.build(order, goal, random));
      }
      expectValid(given, allotment.firstComeFirstServed());
    }
  });

  it("always gives a valid plan with levels, and the top level does as well as it would alone", async () => {
    for (const seed of seeds.slice(0, 20)) {
      const given = randomProblem(seed, true);
      const { plan } = await search(given, { order: "first", goal: "most", milliseconds: 40, random: numbers(seed) });
      expectValid(given, plan);
      const top = given.wishes.map(({ level }) => level === 1);
      const alone = new Allotment({ ...given, wishes: given.wishes.filter((_, i) => top[i]) });
      const order = alone.sorted("first", numbers(seed));
      expect(plan.filter((place, i) => place && top[i]).length).toBeGreaterThanOrEqual(countPlaced(alone.build(order, "most")));
    }
  });

  it("places more requests than first come first served", async () => {
    let ours = 0;
    let simple = 0;
    for (const seed of seeds.slice(0, 20)) {
      const given = randomProblem(seed);
      const { plan } = await search(given, { order: "first", goal: "most", milliseconds: 40, random: numbers(seed) });
      const without = countPlaced(new Allotment(given).firstComeFirstServed());
      expect(countPlaced(plan)).toBeGreaterThanOrEqual(without);
      ours += countPlaced(plan);
      simple += without;
    }
    expect(ours).toBeGreaterThan(simple);
  });
});

describe("the search", () => {
  it("stops early when nothing can be better, and when told to", async () => {
    const started = Date.now();
    const easy = await search(problem([wish()]), { order: "first", goal: "most", milliseconds: 5000 });
    expect(easy.plans).toBe(1);
    // Set by hand to a room that is not the first choice: there is nothing better to look for.
    const byHand = wish({ choices: [{ room: 0, start: 0 }], only: { start: 5 }, level: 1 });
    expect((await search(problem([byHand]), { order: "first", goal: "most", milliseconds: 5000 })).plans).toBe(1);
    await search(randomProblem(1), { order: "first", goal: "most", milliseconds: 5000, isStopped: () => true });
    expect(Date.now() - started).toBeLessThan(1000);
  });

  it("lets other work happen while it runs", async () => {
    let ticks = 0;
    const timer = setInterval(() => ticks++, 5);
    await search(randomProblem(3), { order: "first", goal: "most", milliseconds: 200 });
    clearInterval(timer);
    expect(ticks).toBeGreaterThan(5);
  });

  it("copes with no requests at all", async () => {
    expect(await run(problem([]))).toEqual([]);
  });
});
