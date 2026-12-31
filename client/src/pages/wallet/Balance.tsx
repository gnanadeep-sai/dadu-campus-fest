import { formatRupees, type WalletLine } from "@fest/shared";
import { useState } from "react";
import { Link } from "react-router";
import { MenuIcon } from "../../components/icons";
import { BuyCouponDialog } from "./BuyCouponDialog";
import { lineTitle, signedAmount } from "./lineTexts";
import { PayDialog } from "./PayDialog";

// On the coloured card the usual buttons would not stand out, so it has its own two. In the narrow box
// on a phone's home page they are smaller and without icons, to fit beside the amount.
const cardButton = "inline-flex shrink-0 items-center justify-center gap-2 rounded-md border px-4 py-2 font-semibold @max-md:px-3 @max-md:text-sm @max-md:[&>svg]:hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";
const first = `${cardButton} border-transparent bg-white text-brand hover:bg-white/90`;
const second = `${cardButton} border-white/50 text-white hover:bg-black/10`;

// What is in the wallet, with the buttons to fill and to use it.
export function Balance({ balancePaise }: { balancePaise: number }) {
  return (
    <div className="mb-4 flex shrink-0 flex-wrap items-center justify-between gap-4 rounded-xl bg-brand p-4 text-white">
      <Amount balancePaise={balancePaise} />
      <Buttons balancePaise={balancePaise} />
    </div>
  );
}

const LAKH_PAISE = 1_00_000_00;
const MOST_LINES = 6; // that many fit when they have one line each, such as coupons

// The same for the home page, where it is as tall as the box beside it. The last transactions are shown
// wherever there is space for them: on the right in a wide box, below in a tall one. A box that is
// neither ("squat") leaves them out. The words are explained in index.css.
export function WalletBox({ balancePaise, lines }: { balancePaise: number; lines: WalletLine[] }) {
  const hasLines = lines.length > 0;
  return (
    // Alone in its row, it takes the whole row
    <div className={`relative flex min-w-0 rounded-xl bg-brand text-white md:odd:last:col-span-2 ${hasLines ? "md:min-h-41" : ""}`}>
      {/* CSS can only ask for the height of something whose height does not depend on what is in it.
          So from tablets up this fills the box, and the box has a height of its own. */}
      <div className={`@container flex min-w-0 flex-1 p-4 ${hasLines ? "md:absolute md:inset-0 md:[container-type:size]" : ""}`}>
        <div className="flex min-w-0 flex-1 tall:flex-col">
          <div className={`flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-4 gap-y-3 ${hasLines ? besideList : alone} ${balancePaise >= LAKH_PAISE ? "tall:[&_.amount]:text-2xl" : ""}`}>
            <Amount balancePaise={balancePaise} />
            <Buttons balancePaise={balancePaise} />
          </div>
          {hasLines && <LastLines lines={lines} />}
        </div>
      </div>
    </div>
  );
}

// The buttons are on the right of the amount, or below it where that leaves less empty space.
const alone = "md:@max-lg:flex-col md:@max-lg:flex-nowrap md:@max-lg:items-stretch md:@max-lg:justify-center md:@max-lg:gap-y-5 md:@max-lg:[&_.amount]:text-4xl";
const besideList =
  "tall:flex-none tall:flex-nowrap " +
  "squat:flex-col squat:flex-nowrap squat:items-stretch squat:justify-center squat:gap-y-5 squat:[&_.amount]:text-4xl " +
  // In a very wide box the two halves are equal, like the boxes above it
  "@lg:flex-none @lg:flex-col @lg:flex-nowrap @lg:items-stretch @lg:justify-center @lg:gap-y-5 @lg:[&_.amount]:text-5xl @4xl:flex-1";

function LastLines({ lines }: { lines: WalletLine[] }) {
  return (
    <section className="hidden min-w-0 flex-1 flex-col border-white/25 @lg:ml-5 @lg:flex @lg:border-l @lg:pl-5 tall:mt-3 tall:flex tall:border-t tall:pt-3">
      <div className="flex items-center justify-between gap-3 text-sm">
        <h2 className="text-white/85">Last transactions</h2>
        <Link to="/wallet?tab=history" aria-label="More transactions" className="-my-1.5 shrink-0 py-1.5 font-medium hover:underline focus-visible:outline-2 focus-visible:outline-white">
          More
        </Link>
      </div>
      {/* Shows only the lines that fit: the others wrap into a second column, which is cut off.
          So a long list never makes the box taller. */}
      <div className="relative mt-1 min-h-10 flex-1">
        <ul className="absolute inset-0 flex flex-col flex-wrap content-start gap-y-2 overflow-hidden">
          {lines.slice(0, MOST_LINES).map((line) => (
            <li key={line.id} className="flex w-full items-center justify-between gap-3 py-0.5 text-sm">
              <span className="min-w-0">
                <span className="block truncate font-medium">{lineTitle(line)}</span>
                {line.note && <span className="block truncate text-white/85">{line.note}</span>}
              </span>
              <span className="shrink-0 font-medium tabular-nums">{signedAmount(line)}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Amount({ balancePaise }: { balancePaise: number }) {
  return (
    <div>
      <p className="text-sm text-white/85">Balance</p>
      <p className="amount text-3xl font-bold tabular-nums">{formatRupees(balancePaise)}</p>
    </div>
  );
}

function Buttons({ balancePaise }: { balancePaise: number }) {
  const [open, setOpen] = useState<"buy" | "pay" | null>(null);
  return (
    <>
      <div className="flex gap-2 md:@max-lg:*:grow">
        <button type="button" onClick={() => setOpen("buy")} className={balancePaise > 0 ? second : first}>
          <MenuIcon name="plus" />
          Buy coupons
        </button>
        <button type="button" onClick={() => setOpen("pay")} className={balancePaise > 0 ? first : second}>
          <MenuIcon name="scan" />
          Pay
        </button>
      </div>
      {open === "buy" && <BuyCouponDialog onClose={() => setOpen(null)} />}
      {open === "pay" && <PayDialog balancePaise={balancePaise} onClose={() => setOpen(null)} />}
    </>
  );
}
