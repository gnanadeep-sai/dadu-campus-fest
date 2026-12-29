import type { GateMovement } from "@fest/shared";
import { Phones } from "../../components/Phones";

// Where a guest has to go, and whom to call.
export function WhereTo({ guest: { event, club, phones, room } }: { guest: NonNullable<GateMovement["guest"]> }) {
  return (
    <div className="text-sm wrap-break-word">
      <p>
        {event} · {room ?? "room to be announced"}
      </p>
      <p>
        {club}
        {phones.length > 0 && (
          <>
            {" · "}
            <Phones phones={phones} />
          </>
        )}
      </p>
    </div>
  );
}
