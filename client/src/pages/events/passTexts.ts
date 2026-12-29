import type { ScheduleItem } from "@fest/shared";

type Limits = Pick<ScheduleItem, "visibility" | "passesOpen" | "passesLeft">;

// Why nobody can get a new pass right now, if so.
export const noPasses = ({ visibility, passesOpen, passesLeft }: Limits) =>
  visibility === "private" ? null : passesLeft === 0 ? "Sold out" : passesOpen ? null : "Passes stopped";

export const passNote = (event: Limits) => noPasses(event) ?? (event.passesLeft === null ? null : `${event.passesLeft} left`);

// The words on the two buttons: get passes, and show the ones you have.
export function passWords({ myPasses, pricePaise }: Pick<ScheduleItem, "myPasses" | "pricePaise">) {
  const word = pricePaise > 0 ? "Buy" : "Get";
  return { more: myPasses > 0 ? `${word} more` : `${word} passes`, show: myPasses > 1 ? `Show ${myPasses} passes` : "Show pass" };
}
