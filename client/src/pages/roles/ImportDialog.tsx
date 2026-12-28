import { MAX_PEOPLE } from "@fest/shared";
import { useState } from "react";
import { CsvDialog } from "../../components/CsvDialog";
import { useImportMembers } from "../../lib/roles";

// The button and the popup it opens. Used on the Roles and Members pages.
export function ImportButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="shrink-0 rounded-md border border-line-strong bg-surface px-3 py-2 text-sm font-medium hover:bg-subtle"
      >
        Upload people (CSV)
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
      hint={`One person per line, up to ${MAX_PEOPLE}. People who already have a role get the one in the file.`}
      example={"mail,role\nstall@example.com,vendor\ndance@example.com,club"}
      totals={[
        { label: "Added", status: "added" },
        { label: "Changed role", status: "moved" },
        { label: "Already correct", status: "unchanged" },
      ]}
      upload={{ ...upload, data: upload.data?.map(({ email, ...result }) => ({ ...result, name: email })) }}
      onClose={onClose}
    />
  );
}
