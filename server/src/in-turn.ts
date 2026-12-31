const lines = new Map<string, Promise<unknown>>();

// Runs tasks with the same key one after the other, in the order they came. A task that waits here
// does not hold a database connection, so a rush on one event leaves the others free for everyone
// else. This is only for speed: the locks in PostgreSQL are what keeps the data right.
export function inTurn<T>(key: string, task: () => Promise<T>): Promise<T> {
  const turn = (lines.get(key) ?? Promise.resolve()).then(task, task);
  lines.set(key, turn);
  const leave = () => {
    if (lines.get(key) === turn) lines.delete(key); // nobody came after it
  };
  turn.then(leave, leave);
  return turn;
}
