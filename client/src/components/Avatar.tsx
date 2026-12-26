interface AvatarProps {
  displayName: string;
  pictureUrl: string | null;
}

// Without a picture, shows the first letter of the display name.
export function Avatar({ displayName, pictureUrl }: AvatarProps) {
  if (pictureUrl) return <img src={pictureUrl} alt="" className="size-9 shrink-0 rounded-full object-cover" />;
  return (
    <span
      aria-hidden="true"
      className="flex size-9 shrink-0 items-center justify-center rounded-full bg-indigo-600 font-medium text-white"
    >
      {[...displayName.trim()][0]?.toUpperCase()}
    </span>
  );
}
