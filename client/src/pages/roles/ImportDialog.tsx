import { MAX_PEOPLE } from "@fest/shared";
import { useState } from "react";
import { CsvDialog } from "../../components/CsvDialog";
import { plainButton } from "../../components/styles";
import { useImportMembers } from "../../lib/roles";
import { BroughtBack } from "./BroughtBack";

// The button and the popup it opens. Used on the Members page.
export function ImportButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`${plainButton} text-sm`}>
        Upload CSV
      </button>
      {open && <ImportDialog onClose={() => setOpen(false)} />}
    </>
  );
}

function ImportDialog({ onClose }: { onClose: () => void }) {
  const upload = useImportMembers();
  return (
    <CsvDialog
      title="Upload people"
      hint={`One person per line, up to ${MAX_PEOPLE}. People who already have a role get the one in the file. The entry times are only for attendees: leave them empty for no change.`}
      example={"mail,role,earliest entry,latest entry\nmeera@example.com,attendee,2026-12-30 09:00,2026-12-30 18:00\nstall@example.com,vendor,,"}
      totals={[
        { label: "Added", status: "added" },
        { label: "Changed", status: "moved" },
        { label: "Already correct", status: "unchanged" },
      ]}
      upload={{ ...upload, data: upload.data?.map(({ email, ...result }) => ({ ...result, name: email })) }}
      note={upload.data && <BroughtBack results={upload.data} />}
      onClose={onClose}
    />
  );
}
