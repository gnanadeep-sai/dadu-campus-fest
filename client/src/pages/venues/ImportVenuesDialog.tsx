import { MAX_VENUES } from "@fest/shared";
import { CsvDialog } from "../../components/CsvDialog";
import { useImportVenues } from "../../lib/venues";

export function ImportVenuesDialog({ onClose }: { onClose: () => void }) {
  const upload = useImportVenues();
  return (
    <CsvDialog
      title="Upload venues"
      hint={`One venue per line, up to ${MAX_VENUES}, with how many people fit. Venues that already exist get the number in the file.`}
      example={"name,capacity\nSeminar Hall,120\nF105,60"}
      totals={[
        { label: "Added", status: "added" },
        { label: "Changed", status: "changed" },
        { label: "Already correct", status: "unchanged" },
      ]}
      upload={upload}
      onClose={onClose}
    />
  );
}
