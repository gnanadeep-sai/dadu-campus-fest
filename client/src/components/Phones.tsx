// Contact numbers that open the phone app when pressed.
export function Phones({ phones }: { phones: string[] }) {
  return phones.map((phone, i) => (
    <span key={phone}>
      {i > 0 && ", "}
      <a href={`tel:${phone.replace(/[^\d+]/g, "")}`} className="font-medium whitespace-nowrap text-brand-ink hover:underline">
        {phone}
      </a>
    </span>
  ));
}
