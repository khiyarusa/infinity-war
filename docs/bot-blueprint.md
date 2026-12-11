# Infinity War — Product & Build Blueprint

> **Status:** interview paused while `@Newbiefirst1` is offline.
> Confirmed answers are marked ✅. Open items are marked ❓.
> The current TypeScript bot implements an older five-round battle game; the target
> described below is a **draft/duel card economy** and requires a deliberate rebuild.
>
> **Last three questions sent to @Newbiefirst1:**
>
> 1. Where does a player's starter collection come from?
> 2. What should `/profile`, `/rank`, and `/history` show for Draft and Duel?
> 3. Which wallet, card, market, and shop controls belong in the admin panel?

---

## 1. Product summary

| Item            | Value                                                    |
| --------------- | -------------------------------------------------------- |
| Name            | **Infinity War**                                         |
| Bot             | `@InfinityWarbot`                                        |
| Player UI       | English (❓ final language confirmation)                 |
| Admin UI        | Persian                                                  |
| Core fantasy    | competition, luck in card appearance, knowledge/strategy |
| Main modes      | **Draft** and **Duel** — separate modes                  |
| Match cards     | match-only, not added to collection                      |
| Permanent cards | owned in collection, used in Duel, upgradeable           |
| Combat value    | one **overall number** per card                          |
| Removed stats   | Power / Stamina / Agility are **removed entirely**       |

---

## 2. Modes

### 2.1 Draft

- Start: reply `/draft` to the opponent in a group.
- Opponent sees **Accept** / **Decline** buttons.
- Each player starts with **100 Nova Points**.
- The 100 points are **match-only** and unrelated to the persistent wallet.
- Unspent points disappear at the end.
- Each player ends with **4 cards**; both players together collect **8 cards**.
- Cards appear **randomly**, one at a time.
- Card display: **image + overall number + card code + tier**.
- Each card has a **2-minute timer**.
- A bid does **not** reset the timer.
- If the timer expires with no resolution, the card is replaced/skipped.
- Buttons: **`+1 Point`**, **`Skip`**, **`Pass`**.
- Bidding is auction-style; highest bid wins the card and pays the bid.
- Both players **Skip** → the card is replaced by another random card.
- Only one player **Skip** → nothing happens.
- First **Pass** → the opponent receives the card; the opponent cannot Pass afterward.
  - If the opponent had a bid, that amount is deducted.
  - If the opponent had no bid, they get the card for 0.
- After both players have 4 cards, the bot sums the four overall numbers.
- Higher sum wins: **+10 Nova Points to the wallet**.
- Equal sums: both players receive **+5 Nova Points to the wallet**.
- No separate battle phase after Draft.

### 2.2 Duel

- Start: reply `/duel` to the opponent in a group.
- Opponent sees **Accept** / **Decline** buttons.
- Duel uses **permanent cards** from the player's collection.
- Entry requirement: at least **3 mid-tier** and **10 low-tier** cards.
- One random character is selected from each player's collection.
- The two **overall numbers** are compared.
- Higher overall number wins: **+10 Nova Points to the wallet**.
- Equal overall numbers: both receive **+5 Nova Points to the wallet**.
- Duel entry is free; the wallet is not charged to enter.
- Cards are not consumed or lost.

---

## 3. Cards

### 3.1 Card fields

| Field                     | Status                              |
| ------------------------- | ----------------------------------- |
| Name                      | ✅                                  |
| Image                     | ✅                                  |
| Tier                      | ✅ selected at upload               |
| Overall number            | ✅ entered at upload                |
| Permanent numeric code    | ✅ auto, starts at 1 by upload date |
| Power / Stamina / Agility | ❌ removed completely               |
| Owner / collection        | ✅ permanent cards only             |
| Duplicate detection       | ✅ name and image                   |

### 3.2 Tier ladder

Ordered from lowest to highest:

| #   | Tier     | Label |
| --- | -------- | ----- |
| 1   | Dynamic  | 🌸    |
| 2   | Dragon   | 🐉    |
| 3   | Solar    | ✨    |
| 4   | Galactic | 🪐    |
| 5   | Cosmic   | 💎    |
| 6   | Supreme  | ⚜️    |
| 7   | Complex  | 🔱    |
| 8   | Hyper    | 🧿    |
| 9   | Extra    | 🔮    |
| 10  | Unbound  | 🥇    |

- **Low:** Dynamic, Dragon, Solar
- **Mid:** Galactic, Cosmic, Supreme
- **High:** Complex, Hyper, Extra, Unbound
- Persian tier names are for uploaders/admin only; players see the English labels.

### 3.3 Card codes

- Every card has a permanent numeric code.
- Codes start at **1** and increase by upload date.
- `/buy [Code]` buys the exact card by code.
- ❓ Code behavior after upgrade/sale still to confirm.

---

## 4. Economy

### 4.1 Persistent wallet

- Currency: **Nova Points**.
- `/balance` shows the wallet.
- `/daily` gives **1–30 Nova Points** per day.
- ✅ Starting wallet exists; exact amount to be decided later.
- ✅ `/daily` gives 1–30 points on a 24-hour cycle.
- ❓ Any wallet cap.

### 4.2 Rewards

| Event      |  Reward |
| ---------- | ------: |
| Draft win  |     +10 |
| Draft draw | +5 each |
| Duel win   |     +10 |
| Duel draw  | +5 each |

All rewards go to the **persistent wallet**.

### 4.3 Spending

- Buying permanent cards from `/market`.
- Buying cards from other players in `/shop`.
- Upgrading permanent cards.
- Duel entry is free.
- ❓ Shop listing fee / sale commission.
- ❓ Upgrade cost formula.

---

## 5. Shop and market

### 5.1 `/market` — bot market

- The bot sells cards.
- Random list of characters, from high level to low level.
- Players do not sell here.
- Price formula: deferred by the interviewee; do not block the build on it.
- ❓ Stock size and refresh interval.
- ❓ Purchase limit.

### 5.2 `/shop` — player-to-player

- Players list cards for sale.
- Players buy from each other.
- Search button by name or code.
- `/buy [Code]` buys a specific listing.
- Sell command: `/sell [Code] [Price]`.
- ❓ Whether the seller must own the card in `/collection`.
- Seller sets the price according to the agreed pricing rules.
- ❓ Listing duration, cancel, and fee.
- ❓ What happens if the seller sells while the card is in a Duel.

### 5.3 Collection

- `/collection` shows the player's permanent cards.
- ❓ Pagination, filters, sorting.
- ❓ Whether duplicates are grouped or shown separately.

### 5.4 Upgrade / evolution

- Cost: money + a duplicate card.
- Example: two Super Saiyan Goku → Super Saiyan 2 Goku.
- Result is stronger; level/tier/ranking increases.
- ❓ Whether both copies are consumed.
- ❓ Exact price.
- ❓ Whether the upgraded card keeps the same code.
- ❓ Whether the new form can be sold.

---

## 6. Commands

### Player commands

| Command                | Purpose                          | Status       |
| ---------------------- | -------------------------------- | ------------ |
| `/start`               | Register and open menu           | ✅ existing  |
| `/draft`               | Reply to opponent to start Draft | ✅ confirmed |
| `/duel`                | Reply to opponent to start Duel  | ✅ confirmed |
| `/daily`               | Claim 1–30 Nova Points           | ✅ confirmed |
| `/balance`             | Show wallet                      | ✅ confirmed |
| `/collection`          | Show permanent cards             | ✅ confirmed |
| `/market`              | Bot card market                  | ✅ confirmed |
| `/shop`                | P2P listings                     | ✅ confirmed |
| `/sell [code] [price]` | List a card                      | ✅ confirmed |
| `/buy [code]`          | Buy a listing                    | ✅ confirmed |
| `/profile`             | Player profile                   | ❓           |
| `/rank`                | Leaderboard                      | ❓           |
| `/history`             | Match history                    | ❓           |
| `/help`                | Guide                            | ❓           |

### Admin commands

| Command  | Purpose                           |
| -------- | --------------------------------- |
| `/admin` | Private Persian admin panel       |
| `/ucard` | Upload a card in the upload group |

---

## 7. Admin panel and upload

### 7.1 Upload wizard

- Uploader sends a photo in the upload group.
- `/ucard` starts the wizard.
- Fields: **name, tier, overall number**.
- Image is archived in the database channel.
- Card code is assigned automatically.
- Duplicate name/image requires explicit confirmation.
- Archive caption shows card image, code, tier, overall number, and a clickable uploader name.

### 7.2 Admin panel

Current implemented sections:

- Dashboard with stats
- Cards: list, search, detail, activate/deactivate, edit
- Uploaders: add by numeric ID/username, card counts, cards, role removal, safe purge
- Admins: owner-only add/remove
- Match history
- Action logs
- Dynamic settings: upload group, archive channel, membership, support
- Owner-only database reset with typed `RESET`

❓ Additional admin features needed for the new economy:

- Edit player wallet
- Grant/remove permanent cards
- Create/delete cards outside the upload wizard
- Control `/market` stock and prices
- Moderate `/shop` listings
- Seasons / resets
- Card upgrade rules

---

## 8. Groups and channels

| Item            | Value                       |
| --------------- | --------------------------- |
| Upload group    | `♾️ Infinity War · Upload`  |
| Archive channel | `♾️ Infinity War · Archive` |
| Bot             | `@InfinityWarbot`           |

- Upload group description: card upload instructions with `/ucard`.
- Archive channel description: official card archive.
- ❓ Mandatory membership channel for players.
- ❓ Whether Draft/Duel are group-only or also private.

---

## 9. Copy and tone

- Player-facing copy: concise, competitive, no filler.
- Admin copy: Persian, direct, operational.
- No mention of how the bot was built.
- No player-irrelevant technical text.
- ❓ Final player language: English or Persian.

---

## 10. Suggested build modules

| Module       | Responsibility                                                             |
| ------------ | -------------------------------------------------------------------------- |
| `users`      | Telegram identity, profile, wallet                                         |
| `cards`      | catalog, tiers, overall numbers, codes                                     |
| `collection` | permanent ownership, duplicates, upgrades                                  |
| `draft`      | match state, 100-point balances, random card queue, timer, bids, skip/pass |
| `duel`       | challenge, accept/decline, random collection pick, comparison              |
| `economy`    | wallet ledger, daily reward, rewards                                       |
| `market`     | bot stock, pricing, purchase                                               |
| `shop`       | P2P listings, search, buy, sell                                            |
| `admin`      | upload wizard, card management, users, reset, settings                     |
| `archive`    | channel captions and uploader attribution                                  |

---

## 11. Open questions

1. Are bids always `+1`, or can a player enter a custom amount?
2. Can the trailing player keep outbidding until the 2-minute timer ends?
3. Starting wallet balance?
4. `/daily` cooldown/streak details?
5. `/market` price formula, stock size, refresh interval?
6. `/shop` listing duration, cancel, fee?
7. Upgrade cost and whether both duplicate cards are consumed?
8. Does an upgraded card keep its code?
9. Are Draft and Duel group-only?
10. Is mandatory channel membership required?
11. Player UI language: English or Persian?
12. Do `/profile`, `/rank`, `/history` remain, and what stats do they show for Draft/Duel?
13. How many active cards are needed at launch?
14. What happens if a player has fewer than 3 mid + 10 low cards when trying `/duel`?
15. What happens if one player reaches 4 Draft cards before the other?
16. Are duplicate cards allowed in the Draft pool?
17. Can a card be sold while it is selected for a Duel?
18. Should the bot show separate ratings for Draft and Duel?

---

## 12. Interview log

### 2026-12-11

- **Q:** Describe the game in one sentence and the feeling the player should get.
- **A:** competition, luck/fortune, and knowledge/strategy.
- **Q:** Where should luck live?
- **A:** **A** — luck in draft/card appearance; combat deterministic.
- **Q:** Walk through `/start` to the first result.
- **A:** 4 cards each / 8 total; 100 Nova Points each; random cards; `+1 Point` auction; Skip/Pass; sum card numbers; higher sum wins draft and gets 10 points; `/Daily` 1–30; `/Balance` wallet.
- **Q:** Is there a battle after the draft?
- **A:** No. The draft is the match; the sum decides it.
- **Q:** Do draft cards stay?
- **A:** No, match-only.
- **Q:** Is the 100-point balance per-match or wallet?
- **A:** Per-match only, separate from the persistent wallet.
- **Q:** What is the card number?
- **A:** One separate overall number entered at upload; Power/Stamina/Agility are not used.
- **Q:** What is the wallet for?
- **A:** Buying permanent cards; the 10-point reward goes to the wallet.
- **Q:** What is a permanent card?
- **A:** Bought with wallet, stays with the player, used in Duel; Duel is separate from Draft.
- **Q:** Duel details?
- **A:** One random card from each collection; minimum 3 mid + 10 low; higher overall wins; win +10, tie +5.
- **Q:** Shop vs market?
- **A:** `/market` = bot sells random cards; `/shop` = players list/buy; search + `/buy [Code]`; `/sell [Code] [Price]`.
- **Q:** Tiers?
- **A:** Dynamic, Dragon, Solar, Galactic, Cosmic, Supreme, Complex, Hyper, Extra, Unbound.
- **Q:** Low/mid/high?
- **A:** Low = Dynamic/Dragon/Solar; mid = Galactic/Cosmic/Supreme; high = Complex/Hyper/Extra/Unbound.
- **Q:** Draft timer?
- **A:** 2 minutes per card; no bid reset; expiry replaces the card.
- **Q:** Pass/Skip?
- **A:** First Pass resolves; opponent cannot Pass. Both Skip replaces. One Skip does nothing.
- **Q:** Card display?
- **A:** Image + overall number + code + tier.
- **Q:** Card code?
- **A:** Permanent numeric code from 1 upward by upload date.
- **Q:** Upload fields?
- **A:** Name, image, tier, overall number. Power/Stamina/Agility removed.
- **Q:** Draft start?
- **A:** Reply `/draft` in the group; opponent accepts/declines.
- **Q:** Duel start?
- **A:** Reply `/duel`; winner +10, tie +5.
- **Q:** Collection command?
- **A:** `/collection`.
- **Q:** Tie rules?
- **A:** Draft tie +5 each; Duel tie +5 each.
