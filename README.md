# 🏏 IPL Auction Room

A free multiplayer IPL auction game that runs in the browser. One person creates a room, friends join with the room code from their phones or laptops, everyone picks a franchise and you bid live on real auction players with their real base prices.

**Play:** https://venu200723.github.io/ipl-auction/

## How to play
1. The host opens the site, enters a name, picks the player pool and taps **Create room**.
2. The host shares the 5-letter room code or the invite link. Friends open it, enter their name and tap **Join room**.
3. Everyone taps a franchise (CSK, MI, RCB, KKR, SRH, RR, DC, PBKS, LSG, GT). The host taps **Start auction**.
4. Players come up set by set. Tap **Bid** to raise. The timer resets after every bid; when it runs out the player is sold to the highest bidder, or goes unsold if nobody bid.

The host can pause, sell now, skip a player, go to the next player, bring back unsold players for another round, and end the auction.

## Rules used
- Bid increments as in the real IPL auction: ₹5 lakh up to ₹1 crore, ₹10 lakh from ₹1–2 crore (₹1.25 crore goes to ₹1.30 crore), ₹20 lakh from ₹2–5 crore, ₹25 lakh above ₹5 crore. The opening bid is the base price.
- Squad limits: at most 25 players and 8 overseas players per team; the Squads tab flags teams below the 18-player minimum.
- You cannot bid more than your remaining purse.
- Players are called in set order and drawn at random within each set, as in the real auction.
- There is no Right to Match card, because RTM was not used in the 2026 and 2027 mini-auctions.

## Player pools
### IPL 2027 auction (latest), 81 players
The official IPL 2027 auction list and sets are due on **4 December 2026**. Until then, this pool holds every player on the 1,220-name register whose base price has been reported in the media: everyone at ₹2 crore, ₹1.5 crore, ₹1.25 crore, ₹1 crore and ₹75 lakh, plus the 5 named ₹30-lakh players. Teams start with their real retained squads and official remaining purses.
- The base prices are **as reported** from the register sent to the franchises. They agree across the sources listed below, but the IPL has not yet published them itself. Each of these players shows a "Reported price" tag in the game.
- The sets are arranged by this app in IPL style (capped batters, all-rounders, wicketkeepers, fast bowlers and spinners, then uncapped players) because the official sets are not out yet.
- Roles come from the official IPL 2026 list where the player was in it, otherwise from public player profiles. Benjamin Ito-Davis (Japan) has no confirmed role.
- Scott Boland is left out: ipl.com and Cricket Addictor list him at ₹1 crore, but Sportstralia reports that he withdrew. ipl.com says 30 players registered at ₹2 crore but names only 29; this pool uses the 29 named players.
- Part-season availability as reported: Bevon Jacobs 10%, Jhye Richardson 50%, Lloyd Pope 50%, Sam Billings 80%.

Sources:
- Register size, salary cap available after retentions (MI updated to Rs 30.25 cr after a later trade): [IPL media advisory, 25 Nov 2026](https://www.iplt20.com/news/article/1-220-players-feature-on-auction-register-for-tata-ipl-2027-player-auction)
- Retained squads (names, overseas, traded): [IPL media advisory, 18 Nov 2026](https://www.iplt20.com/news/article/tata-ipl-2027-player-retentions-announced)
- Base prices of registered players (Rs 2 cr to Rs 30 lakh): [ipl.com (not the official IPL site), 29 Nov 2026](https://www.ipl.com/cricket/news/ipl-2027-auction-base-price-list-full-players-list-from-2-crore-to-30-lakh/)
- Base prices cross-check: [Cricket Addictor, 25 Nov 2026](https://cricketaddictor.com/cricket-news/ipl-2027-full-list-of-registered-players-ben-stokes-and-shai-hope-among-big-names-466419/)
- Capped Indian players and base prices cross-check: [Sportstar](https://sportstar.thehindu.com/cricket/ipl/ipl-auction-2027-player-register-capped-overseas-associate-full-list/article71741399.ece)
- Rs 2 cr list cross-check: [India Today, 24 Nov 2026](https://www.indiatoday.in/sports/cricket/story/ipl-2027-auction-ben-stokes-aaryavir-sehwag-david-warner-3046174-2026-11-24)

### IPL 2026 auction (official list), 369 players
This is the complete official BCCI list for the 16 December 2025 auction in Abu Dhabi, including the late additions: official sets, roles, capped or uncapped status and reserve prices. Teams start with the real purses left after the 2026 retentions.

Sources:
- Player list, sets, roles, capped status and reserve (base) prices: [Official BCCI/IPL auction list PDF (version 15.12.25, 369 players incl. late additions)](https://www.iplt20.com/cms/files/jot2qw8s50z1/6I7aEzrceYYpeUVi2qZm3/ce1814c9d6d5b2a8e112f45202804884/TATA-IPL-2026-Auction-List-8.12.25.pdf)
- Remaining purse, squad size and overseas count after retentions: [IPL media advisory, 15 Nov 2025](https://www.iplt20.com/news/article/tata-ipl-2026-player-retentions-announced)

### Fresh start
Either pool can also be played with empty squads and an equal purse that the host chooses.

## Photos
Player photos are stored in the repo as small WebP files in `assets/players/` so they load quickly and reliably on GitHub Pages. They come from these sources, tried in this order:
1. **Official IPL headshots** from iplt20.com. The site's squad data for every franchise from 2008 to 2026 gives each player's name, country and headshot. A pool player is matched on name plus country, with a careful first-name check for spelling variants. A few lookalike names were blocked by hand.
2. **Cricbuzz** player photos, matched by exact name. The player must also have appeared in a series that fits their country, for example Ranji Trophy, SMAT or the IPL for Indian players.
3. **Wikimedia Commons** through Wikipedia.

Coverage: 73 of the 81 players in the 2027 pool, 212 of the 369 in the 2026 pool, and all 184 retained 2027 players. The rest are mostly uncapped domestic players with no photo on any of these sources, and they get an initials avatar. `tools/photo_map.json` records the source page and match for every photo.

## How it works
It is a static site on GitHub Pages, with no backend. Realtime play is peer-to-peer over WebRTC using [PeerJS](https://peerjs.com) and its free public signalling server. The host's browser holds the game state and is the referee; every bid is checked there. Other players connect to the host with the room code.

### Limitations
- **The host must keep the tab open**, ideally on a laptop or a phone with the screen kept on. If the host closes the tab, the room pauses. Reopening the site on the same device offers **Resume my room**, which restores the auction under the same code.
- Some strict mobile networks or corporate Wi-Fi block peer-to-peer connections. If a friend can't join, they can try another network (for example, switch between Wi-Fi and mobile data). The game includes public STUN servers and a free public TURN relay as a fallback, but neither is guaranteed.
- There are no computer-controlled teams. Teams nobody picked stay out of the auction.

## Data build
`tools/` holds the scripts used to build `data/*.json`: they parse the official IPL PDF, build the 2027 list from the reported base prices, look up photos, and assemble the files.

Fan-made and not affiliated with the BCCI, the IPL or any franchise.
