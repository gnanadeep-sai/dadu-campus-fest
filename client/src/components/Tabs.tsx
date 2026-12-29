import type { CurrentUser } from "@fest/shared";
import { NavLink } from "react-router";
import { isOpen, type SectionTab, sectionsFor } from "../lib/sections";

// How every tab in the app looks, whether it is a link or a button.
export const tabLook = (active: boolean) =>
  `flex h-11 shrink-0 items-center whitespace-nowrap border-b-2 -outline-offset-2 ${active ? "border-brand-ink text-brand-ink" : "border-transparent text-ink-soft hover:text-ink"}`;
// Around the tabs. They slide sideways if there are more than fit.
export const tabRow = "flex shrink-0 gap-4 sm:gap-6 overflow-x-auto border-b text-sm font-medium [scrollbar-width:none]";

// "inPanel" is for the lists inside one box; without it, these are the pages of a section.
export function LinkTabs({ label, tabs, inPanel = false }: { label: string; tabs: SectionTab[]; inPanel?: boolean }) {
  return (
    <nav aria-label={label} className={`${tabRow} ${inPanel ? "border-line px-4" : "mb-4 border-line-strong"}`}>
      {tabs.map(({ to, label, end = false, isCurrent = false }) => (
        <NavLink key={to} to={to} end={end} className={({ isActive }) => tabLook(isActive || isCurrent)}>
          {label}
        </NavLink>
      ))}
    </nav>
  );
}

// The pages of one section of the menu, below its title. Nothing if there is only one.
export function SectionTabs({ user, of }: { user: CurrentUser; of: string }) {
  const section = sectionsFor(user).find((one) => isOpen(one, `/${of}`));
  if (!section || section.tabs.length < 2) return null;
  return <LinkTabs label={`Pages of ${section.label}`} tabs={section.tabs} />;
}
