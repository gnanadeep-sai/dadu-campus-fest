import { LIMITS } from "@fest/shared";
import { field } from "./styles";

interface PhoneFieldsProps {
  label: string;
  hint: string;
  most: number;
  phones: string[];
  onChange: (phones: string[]) => void;
}

// Shows the numbers there are and one empty box, until there are as many as allowed.
export function PhoneFields({ label, hint, most, phones, onChange }: PhoneFieldsProps) {
  const filled = phones.filter((phone, i) => phone !== "" || i < phones.length - 1);
  const boxes = filled.length < most ? [...filled, ""] : filled;
  return (
    <fieldset>
      <legend className="font-medium">
        {label} <span className="font-normal text-ink-soft">{hint}</span>
      </legend>
      {boxes.map((phone, i) => (
        <input
          key={i}
          type="tel"
          aria-label={`${label} ${i + 1}`}
          autoComplete="tel"
          maxLength={LIMITS.phone}
          placeholder={i === 0 ? "+91 98765 43210" : "Another number"}
          value={phone}
          onChange={(event) => onChange(boxes.map((old, j) => (j === i ? event.target.value : old)))}
          className={i === 0 ? field : `${field} mt-2`}
        />
      ))}
    </fieldset>
  );
}
