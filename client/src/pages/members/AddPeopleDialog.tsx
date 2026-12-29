import type { Role } from "@fest/shared";
import { useState } from "react";
import { Dialog } from "../../components/Dialog";
import { field, plainButton } from "../../components/styles";
import { AddMembersForm } from "../roles/MembersTab";

// Which role, then the emails. It stays open afterwards, to show who was added and who was not.
export function AddPeopleDialog({ roles, onClose }: { roles: Role[]; onClose: () => void }) {
  const [roleId, setRoleId] = useState(roles[0]?.id);
  const [saved, setSaved] = useState(false);
  const role = roles.find(({ id }) => id === roleId);
  return (
    <Dialog title="Add people" nothingToLose={saved} onClose={onClose}>
      {(_close, cancel) => (
        <>
          <label className="mt-4 block text-sm font-medium">
            Role
            <select value={roleId} onChange={(event) => setRoleId(event.target.value)} className={`${field} font-normal`}>
              {roles.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <div className="-mx-4" onInput={() => setSaved(false)}>
            {role && <AddMembersForm role={role} onAdded={() => setSaved(true)} />}
          </div>
          <div className="mt-4 flex justify-end">
            <button type="button" onClick={cancel} className={plainButton}>
              Close
            </button>
          </div>
        </>
      )}
    </Dialog>
  );
}
