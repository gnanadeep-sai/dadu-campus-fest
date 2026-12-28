import type { RoomState } from "@fest/shared";

// How far an event is with its room, in words.
export const roomTexts: Record<RoomState["state"], string> = {
  none: "No room requested yet",
  waiting: "Waiting for a room",
  booked: "Room confirmed",
  rejected: "Room request rejected",
  late: "Room request not decided in time",
  cancelled: "Room taken back by an admin",
};
