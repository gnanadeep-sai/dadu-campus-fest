// Gives rooms to many flexible requests at once. This file knows nothing about the database:
// requests go in, a plan comes out. See docs/flexible-booking.md.
//
// Time is counted in steps of half an hour from the start of the fest, so "from 4 to 8" means
// that the steps 4, 5, 6 and 7 are used.

export interface Room {
  capacity: number;
}
export interface Wish {
  requester: string;
  headcount: number;
  min: number; // shortest and longest useful time, in steps
  max: number;
  from: number; // the club can use the room between these two
  to: number;
  choices: { room: number; start: number | null }[]; // the best first; null means any time
  anyRoom: boolean; // any other room that is big enough is fine too
  askedAt: number; // only compared with other requests, for first come first served
  // What the coordinator decided by hand. A fixed duration is simply min = max.
  only?: { room?: number; start?: number };
  level?: number; // SETTLED, then 1, 2, ... and without a level at the end
}
export interface Problem {
  rooms: Room[];
  steps: number;
  taken: { room: number; from: number; to: number }[]; // booked or blocked already, never moves
  wishes: Wish[];
}
export interface Place {
  room: number;
  start: number;
  length: number;
  rank: number; // 0 is the first choice
}
export type Plan = (Place | null)[]; // one for each wish, null if there was no room

export type Order = "first" | "largest" | "fewest" | "random";
// most: fit as many requests as possible. order: nobody loses out to help someone later in the order.
export type Goal = "most" | "order";

interface Option {
  room: number;
  start: number;
  rank: number;
}

export const SETTLED = 0; // the coordinator set both room and start, so this goes first and never moves
const NO_LEVEL = 1000;

const FREE = -1;
const TAKEN = -2;
const EFFORT = 20_000; // options looked at, at most, while making room for one request

type Random = () => number;

export class Allotment {
  private readonly rooms: Room[];
  private readonly wishes: Wish[];
  private readonly steps: number;
  private readonly start: Int16Array; // who has each half hour of each room, before allotting
  readonly options: Option[][]; // for each wish, everything it could get, the best first
  private readonly levels: number[]; // the levels in use, the highest first

  constructor({ rooms, steps, taken, wishes }: Problem) {
    this.rooms = rooms;
    this.wishes = wishes;
    this.steps = steps;
    this.start = new Int16Array(rooms.length * steps).fill(FREE);
    for (const { room, from, to } of taken) {
      this.start.fill(TAKEN, room * steps + Math.max(from, 0), room * steps + Math.max(0, Math.min(to, steps)));
    }
    this.options = wishes.map((wish) => this.optionsOf(wish));
    this.levels = [...new Set(wishes.map(({ level }) => level ?? NO_LEVEL))].filter((level) => level !== NO_LEVEL).sort((a, b) => a - b);
  }

  private levelOf(who: number): number {
    return this.wishes[who]?.level ?? NO_LEVEL;
  }

  // Keeps the order inside each level.
  byLevel(order: number[]): number[] {
    return [...order].sort((a, b) => this.levelOf(a) - this.levelOf(b));
  }

  private optionsOf(wish: Wish): Option[] {
    const { min, headcount, choices, anyRoom, only } = wish;
    const from = Math.max(wish.from, 0);
    const last = Math.min(wish.to, this.steps) - min; // the latest possible start
    const found: Option[] = [];
    const seen = new Set<number>();
    const add = (room: number, start: number, rank: number) => {
      const cell = room * this.steps + start;
      if (start < from || start > last || seen.has(cell)) return;
      if (room !== (only?.room ?? room) || start !== (only?.start ?? start)) return;
      for (let i = cell; i < cell + min; i++) if (this.start[i] !== FREE) return;
      seen.add(cell);
      found.push({ room, start, rank });
    };

    choices.forEach(({ room, start }, rank) => {
      if ((this.rooms[room]?.capacity ?? 0) < headcount) return;
      if (start !== null) add(room, start, rank);
      else for (let any = from; any <= last; any++) add(room, any, rank);
    });
    if (anyRoom) {
      // Small rooms first, so a small group does not use up a big hall.
      const bigEnough = this.rooms
        .map(({ capacity }, room) => ({ capacity, room }))
        .filter(({ capacity }) => capacity >= headcount)
        .sort((a, b) => a.capacity - b.capacity);
      for (const { room } of bigEnough) for (let any = from; any <= last; any++) add(room, any, choices.length);
    }
    return found;
  }

  // The positions of the wishes, in the order they are served: by level, and inside a level by what
  // the coordinator chose. Everyone's first request comes
  // before anyone's second, so asking many times does not help.
  sorted(order: Order, random: Random): number[] {
    const luck = this.wishes.map(random);
    const value = (i: number) => {
      const wish = this.wishes[i];
      if (!wish || order === "random") return luck[i] ?? 0;
      if (order === "largest") return -wish.headcount;
      if (order === "fewest") return this.options[i]?.length ?? 0;
      return wish.askedAt;
    };
    const asked = (i: number) => this.wishes[i]?.askedAt ?? 0;
    const list = this.wishes.map((_, i) => i).sort((a, b) => value(a) - value(b) || asked(a) - asked(b) || a - b);

    const turns = new Map<string, number>();
    const turn = new Map<number, number>();
    for (const i of list) {
      const requester = this.wishes[i]?.requester ?? "";
      const count = turns.get(requester) ?? 0;
      turn.set(i, count);
      turns.set(requester, count + 1);
    }
    list.sort((a, b) => (turn.get(a) ?? 0) - (turn.get(b) ?? 0)); // sort keeps equals in place
    return this.byLevel(list);
  }

  // The requests with a level from one order, and the rest from the other.
  keepRest(levels: number[], rest: number[]): number[] {
    return [...levels.filter((who) => this.levelOf(who) !== NO_LEVEL), ...rest.filter((who) => this.levelOf(who) === NO_LEVEL)];
  }

  // Builds one plan. The order has to go from the highest level to the lowest. With `random`, ties are broken differently each time.
  build(order: number[], goal: Goal, random?: Random): Plan {
    const { steps, wishes, options } = this;
    const cells = this.start.slice();
    const plan: Plan = wishes.map(() => null);
    const lengthOf = (i: number) => wishes[i]?.min ?? 0;

    // Everything done is written down, so a failed attempt can be undone step by step.
    const history: { who: number; before: Place | null }[] = [];
    const fill = (place: Place, who: number) =>
      cells.fill(who, place.room * steps + place.start, place.room * steps + place.start + place.length);
    const set = (who: number, place: Place | null) => {
      const before = plan[who] ?? null;
      if (before) fill(before, FREE);
      if (place) fill(place, who);
      plan[who] = place;
      return before;
    };
    const change = (who: number, place: Place | null) => history.push({ who, before: set(who, place) });
    const undoTo = (length: number) => {
      while (history.length > length) {
        const last = history.pop();
        if (last) set(last.who, last.before);
      }
    };

    // The options of one wish, the best first. Equally good ones start at a random one.
    const ordered = options.map((all) => {
      if (!random) return all;
      const result: Option[] = [];
      for (let from = 0; from < all.length; ) {
        let to = from;
        while (to < all.length && all[to]?.rank === all[from]?.rank) to++;
        const middle = random() < 0.5 ? from : from + Math.floor(random() * (to - from));
        for (let i = middle; i < to; i++) result.push(all[i] as Option);
        for (let i = from; i < middle; i++) result.push(all[i] as Option);
        from = to;
      }
      return result;
    });

    let effort = 0;
    const isFree = ({ room, start }: Option, length: number) => {
      const from = room * steps + start;
      for (let i = from; i < from + length; i++) if (cells[i] !== FREE) return false;
      return true;
    };
    const placeFreely = (who: number, worst: number) => {
      for (const option of ordered[who] ?? []) {
        if (option.rank > worst) return false;
        effort--;
        if (isFree(option, lengthOf(who))) {
          change(who, { ...option, length: lengthOf(who) });
          return true;
        }
      }
      return false;
    };

    // Puts `who` somewhere by moving the requests in the way, which may move others in turn.
    // `settled` holds the ones already placed by this attempt: they stay where they are.
    // `level` belongs to the request that all this is for.
    const makeRoom = (who: number, worst: number, settled: Set<number>, level: number): boolean => {
      for (const option of ordered[who] ?? []) {
        if (option.rank > worst || --effort < 0) return false;
        const from = option.room * steps + option.start;
        const inTheWay = new Set<number>();
        for (let i = from; i < from + lengthOf(who); i++) if (cells[i] !== FREE) inTheWay.add(cells[i] as number);
        if ([...inTheWay].some((other) => settled.has(other))) continue;

        const start = history.length;
        const nowSettled = new Set(settled).add(who);
        // A request of a higher level may not end up with a worse choice than it had. In "order",
        // nobody without a level may either. Requests that share a level give way to each other.
        const keepsChoice = (other: number) => this.levelOf(other) < level || (level === NO_LEVEL && goal === "order");
        const limits = [...inTheWay].map((other) => ({
          other,
          worst: keepsChoice(other) ? (plan[other]?.rank ?? 0) : Number.POSITIVE_INFINITY,
        }));
        for (const { other } of limits) change(other, null);
        change(who, { ...option, length: lengthOf(who) });
        const allMoved = limits.every(({ other, worst }) => {
          if (!placeFreely(other, worst) && !makeRoom(other, worst, nowSettled, level)) return false;
          nowSettled.add(other);
          return true;
        });
        if (allMoved) return true;
        undoTo(start);
      }
      return false;
    };

    // First everyone gets the shortest time they can use ...
    for (const who of order) {
      effort = Number.POSITIVE_INFINITY;
      if (placeFreely(who, Number.POSITIVE_INFINITY)) continue;
      effort = EFFORT;
      makeRoom(who, Number.POSITIVE_INFINITY, new Set(), this.levelOf(who));
    }

    // ... and then the time that is left is given out, half an hour at a time.
    for (let changed = true; changed; ) {
      changed = false;
      for (const who of order) {
        const place = plan[who];
        const wish = wishes[who];
        if (!place || !wish) continue;
        const end = place.start + place.length;
        if (place.length >= wish.max || end >= Math.min(wish.to, steps) || cells[place.room * steps + end] !== FREE) continue;
        cells[place.room * steps + end] = who;
        plan[who] = { ...place, length: place.length + 1 };
        changed = true;
      }
    }
    return plan;
  }

  // What would happen without all this: whoever asked first takes the longest time that is free
  // at the best choice left, and nobody moves. Only used to compare.
  firstComeFirstServed(): Plan {
    const cells = this.start.slice();
    const plan: Plan = this.wishes.map(() => null);
    const order = this.wishes.map((_, i) => i).sort((a, b) => (this.wishes[a]?.askedAt ?? 0) - (this.wishes[b]?.askedAt ?? 0));
    for (const who of order) {
      const wish = this.wishes[who];
      if (!wish) continue;
      for (const { room, start, rank } of this.options[who] ?? []) {
        const longest = Math.min(wish.max, Math.min(wish.to, this.steps) - start);
        let length = 0;
        while (length < longest && cells[room * this.steps + start + length] === FREE) length++;
        if (length < wish.min) continue;
        cells.fill(who, room * this.steps + start, room * this.steps + start + length);
        plan[who] = { room, start, length, rank };
        break;
      }
    }
    return plan;
  }

  // Is plan a better than plan b? The first difference decides, like comparing tuples in Python.
  // 1. For each level from the top: more requests placed, then better choices for the level as a whole.
  // 2. More requests placed, unless the goal is "order".
  // 3. Better choices, one request at a time: first those without a level, then those with one,
  //    because who asked first should not matter much between requests that share a level.
  // 4. More time.
  isBetter(a: Plan, b: Plan, order: number[], goal: Goal): boolean {
    for (const level of this.levels) {
      const [placedA, ranksA] = this.levelScore(a, level);
      const [placedB, ranksB] = this.levelScore(b, level);
      if (placedA !== placedB) return placedA > placedB;
      if (ranksA !== ranksB) return ranksA < ranksB;
    }
    if (goal === "most") {
      const difference = countPlaced(a) - countPlaced(b);
      if (difference !== 0) return difference > 0;
    }
    const without = order.filter((who) => this.levelOf(who) === NO_LEVEL);
    const withLevel = order.filter((who) => this.levelOf(who) !== NO_LEVEL);
    for (const who of [...without, ...withLevel]) {
      const difference = (b[who]?.rank ?? Number.MAX_SAFE_INTEGER) - (a[who]?.rank ?? Number.MAX_SAFE_INTEGER);
      if (difference !== 0) return difference > 0;
    }
    return totalLength(a) > totalLength(b);
  }

  private levelScore(plan: Plan, level: number): [placed: number, ranks: number] {
    let placed = 0;
    let ranks = 0;
    plan.forEach((place, who) => {
      if (!place || this.levelOf(who) !== level) return;
      placed++;
      ranks += place.rank;
    });
    return [placed, ranks];
  }

  // Nothing can beat this: everyone who can get a room has the best choice that is open to them
  // (a room set by hand may not be their first) for the longest time.
  isPerfect(plan: Plan): boolean {
    return plan.every((place, i) => {
      const best = this.options[i]?.[0];
      if (!best) return true;
      return place !== null && place.rank === best.rank && place.length === this.wishes[i]?.max;
    });
  }
}

export const countPlaced = (plan: Plan) => plan.reduce((total, place) => total + (place ? 1 : 0), 0);
const totalLength = (plan: Plan) => plan.reduce((total, place) => total + (place?.length ?? 0), 0);

export interface Progress {
  plans: number;
  placed: number;
}
interface SearchOptions {
  order: Order;
  goal: Goal;
  milliseconds: number;
  onProgress?: (progress: Progress) => void;
  isStopped?: () => boolean;
  random?: Random;
}

// Tries many plans and keeps the best one, until the time is up.
export async function search(problem: Problem, options: SearchOptions): Promise<{ plan: Plan; plans: number }> {
  const { order, goal, milliseconds, onProgress, isStopped, random = Math.random } = options;
  const deadline = Date.now() + milliseconds;
  const allotment = new Allotment(problem);
  const fixed = allotment.sorted(order, random);

  let best = allotment.build(fixed, goal);
  let plans = 1;
  let reported = 0;
  while (!allotment.isPerfect(best) && Date.now() < deadline && !isStopped?.()) {
    // Levels stay in place. In "order", only requests that share a level swap places.
    const mixed = allotment.byLevel(shuffled(fixed, random));
    const plan = allotment.build(goal === "most" ? mixed : allotment.keepRest(mixed, fixed), goal, random);
    plans++;
    if (allotment.isBetter(plan, best, fixed, goal)) best = plan;
    if (Date.now() - reported > 200) {
      reported = Date.now();
      onProgress?.({ plans, placed: countPlaced(best) });
    }
    // Lets the server answer other people before the next plan.
    await new Promise((resolve) => setImmediate(resolve));
  }
  return { plan: best, plans };
}

// Sometimes nearly the same order, sometimes a very different one.
function shuffled(order: number[], random: Random): number[] {
  const distance = random() * order.length;
  return order
    .map((who, position) => ({ who, key: position + random() * distance }))
    .sort((a, b) => a.key - b.key)
    .map(({ who }) => who);
}
