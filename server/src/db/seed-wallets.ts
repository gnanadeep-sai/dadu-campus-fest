import { randomUUID } from "node:crypto";
import type { walletTransactions, wallets } from "./schema";

const menu: Record<string, [string, number][]> = {
  "Chai Junction": [["Masala chai", 20], ["Samosa", 25], ["Bun maska", 40]],
  "Dosa Point": [["Masala dosa", 80], ["Idli plate", 50], ["Filter coffee", 30]],
  "Momo Corner": [["Veg momos", 70], ["Paneer momos", 90]],
  "Frost Bites": [["Kulfi", 40], ["Ice cream cup", 60]],
  "Juice Lab": [["Lime soda", 40], ["Mango shake", 80]],
  "Roll Republic": [["Paneer roll", 90], ["Egg roll", 80]],
  "Campus Merch": [["Fest T-shirt", 350], ["Sticker pack", 50]],
};

interface Input {
  buyerIds: string[];
  sellers: Map<string, string>; // name to id
  now: Date;
}

// The last day at the stalls. Each person buys a coupon, then things that fit in the balance.
export function sampleWallets({ buyerIds, sellers, now }: Input) {
  const items = [...sellers].flatMap(([name, id]) => (menu[name] ?? []).map(([note, rupees]) => ({ sellerId: id, note, paise: rupees * 100 })));
  const accounts: (typeof wallets.$inferInsert)[] = [];
  const lines: (typeof walletTransactions.$inferInsert & { createdAt: Date })[] = [];
  if (items.length === 0) return { accounts, lines };

  buyerIds.forEach((userId, person) => {
    const coupon = [20000, 50000, 20000, 100000][person % 4] ?? 20000;
    // Spread over 20 hours, and always the same spread.
    let time = now.getTime() - (20 * 60 - ((person * 97) % (17 * 60))) * 60_000;
    let balance = coupon;
    lines.push({ userId, kind: "coupon", amountPaise: coupon, balanceAfterPaise: balance, requestKey: randomUUID(), createdAt: new Date(time) });
    for (let i = 0; i < 1 + (person % 5); i++) {
      const item = items[(person * 7 + i * 5) % items.length];
      if (!item || item.paise > balance) continue;
      time += (10 + ((person * 13 + i * 29) % 25)) * 60_000;
      balance -= item.paise;
      lines.push({
        userId,
        kind: "payment",
        amountPaise: -item.paise,
        balanceAfterPaise: balance,
        sellerId: item.sellerId,
        note: item.note,
        requestKey: randomUUID(),
        payCodeHash: `sample-${randomUUID()}`, // not a real hash, so no code can ever match it
        createdAt: new Date(time),
      });
    }
    accounts.push({ userId, balancePaise: balance });
  });
  // Saved in the order they happened, because the history is numbered as it is saved.
  lines.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  return { accounts, lines };
}
