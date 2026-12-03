# 🏏 IPL Auction Room

A free multiplayer IPL auction game that runs in the browser. One person creates a room, friends join with the room code from their phones or laptops, everyone picks a franchise and you bid live on real auction players with their real base prices – including the full **IPL 2025 mega auction** list in its real sets, with RTM cards and overseas limits. After the auction every team picks a playing XI and the winner is decided on real-stats fantasy points. There is voice chat and text chat in every room.

**Play:** https://venu200723.github.io/ipl-auction/

## How to play
1. The host opens the site, enters a name, picks the player pool and taps **Create room**.
2. The host shares the 5-letter room code or the invite link. Friends open it, enter their name and tap **Join room**.
3. Everyone taps a franchise (CSK, MI, RCB, KKR, SRH, RR, DC, PBKS, LSG, GT). The host taps **Start auction**.
4. Players come up set by set (the set code and name, e.g. **M1 · Marquee 1**, is shown above the player; the **Sets** tab lists the rest of the current set and every set still to come). Tap **Bid** to raise. The timer resets after every bid; when it runs out the player is sold to the highest bidder, or goes unsold if nobody bid.
5. When the host ends the auction, everyone picks a **playing XI** with a captain and vice-captain (and optionally an impact player). The host taps **Reveal results** to show the fantasy leaderboard and the winner, and can **Simulate a season** for fun.

The host can pause, sell now, skip a player, go to the next player, run an **accelerated round** of unsold players they pick (Sets tab), use the **Host tools** tab, and end the auction.

### Voice and text chat
Tap the round **🎙💬** button (bottom right) in any room, then **Join voice**. Your browser asks for microphone permission the first time – allow it. Everyone in voice is connected directly to everyone else (WebRTC mesh); a green dot lights up next to whoever is speaking. **Mute** turns your mic off; **Leave voice** hangs up. If you deny the microphone you still join to listen. The same panel has a text chat for the room. Use headphones to avoid echo. Voice works best for up to about 6–8 people (each person sends their audio to everyone).

### If the host leaves
The room does not depend on the host. Every player's browser keeps a full copy of the game (and saves it on the device), so if the host closes the tab, loses network or their phone dies:
- within about 5 seconds the remaining players automatically pick a new host – the player who joined earliest and is still connected, so nobody has to vote – and everyone reconnects to them under the same room code;
- the auction continues from exactly where it was (same player on the block, same top bid, purses and squads). The bid timer pauses during the switch and resumes about 3 seconds later. Everyone sees "<name> is now the host" and the host controls appear for the new host;
- voice chat keeps working: everyone's audio goes directly between players, so only the leaving host's voice stops.

When the original host comes back (open the room link again, or **Rejoin room** on the home screen) they rejoin as a normal player with their franchise, and the current host gets a **Transfer host** button to hand host back. The host can also hand over at any time with **Make host** in the bar at the top. Reloading the page in a room (anyone, including the host) rejoins automatically. If everyone left, the first person to come back with **Rejoin room** reopens the room from their saved copy.

### Where rooms are stored / privacy
There is no server and no account. A room exists only while players have it open: the host's browser runs it, and the game data travels directly between players' browsers (WebRTC). The free PeerJS signalling server only helps browsers find each other by room code; it never sees the game.

So that the room survives the host leaving or a page reload, **each player's browser keeps a copy of the room in its own localStorage** (only on that device). Everything the app stores is under the `iplauc:` prefix:

| Key | What it holds | When it is deleted |
|---|---|---|
| `iplauc:room` | your copy of the room you are in (players, teams, purses, squads, log, chat) | when the room is closed or deleted, 30 minutes after the results are revealed, or when it is more than 24 hours old |
| `iplauc:device` | a random id for your seat in a room | replaced by a new random id whenever a room closes |
| `iplauc:name` | the name you typed last time | kept, so you don't retype it (clear site data to remove it) |
| `iplauc:closed` | the codes of rooms closed in the last 24 hours (no game data) | after 24 hours |

**Finishing a room:** after the fantasy results are revealed, every player can **Save results** as a text file or JSON (leaderboard, playing XIs, squads with prices, purses left, season simulation). Then the host taps **Close & delete room for everyone**. If nobody does, the host's browser closes the room automatically 30 minutes after the results. Every connected player's copy is deleted, voice and connections are shut down, and everyone goes back to the home screen ("Room closed and deleted"). The host can also **🗑 Delete room** at any time, even mid-auction, from the bar at the top (with a confirmation).

A player who was offline when the room closed still has an old copy. When they open the room again, nobody is hosting it, so the copy is treated as gone and deleted. Only the host's own copy, saved in the last 2 minutes, can reopen a room (for a host who is alone and reloads the page). A closed room carries a "closed" marker, so it is never elected a new host or reopened. On every start the app also deletes room copies older than 24 hours, finished or closed rooms, and any leftover keys from older versions.

### Host tools
The host's **Host tools** tab can: set any team's purse (and RTM cards); add any not-yet-sold player to any team at a chosen price (optionally deducting it from the purse); remove a player (bought or retained) from a team with an optional refund – a removed bought player goes back into the unsold pool; reassign a sold player to another team (optionally moving the money too); change a not-yet-sold player's base price or set (he moves to that set in the order); and undo the last sale (money refunded, RTM card restored, and the player comes back on the block next). Every change is synced to everyone instantly and written to the Log tab as "🛠 Host: …".

## Rules used
- Bid increments as in the real IPL auction: ₹5 lakh up to ₹1 crore, ₹10 lakh from ₹1–2 crore (₹1.25 crore goes to ₹1.30 crore), ₹20 lakh from ₹2–5 crore, ₹25 lakh above ₹5 crore. The opening bid is the base price.
- Squad limits: at most 25 players and **at most 8 overseas players** per team, checked when you bid: once a team has 8 overseas players its Bid button is disabled for overseas players (and the host rejects the bid). Every team shows an ✈︎ overseas count badge (e.g. ✈︎ 6/8). The Squads tab flags teams below the 18-player minimum.
- You cannot bid more than your remaining purse.
- Players are called in the official set order (M1, M2, BA1, AL1, WK1, FA1, SP1, UBA1 … for the mega auction) and drawn at random within each set, as in the real auction. Unsold players can be brought back in accelerated rounds, which the host picks.
- **Right to Match (IPL 2025 mega auction, real mode only):** when bidding ends, the player's 2024 franchise (from the official "Franchise RTM" column) may use an RTM card. If it does, the highest bidder gets **one final raise**; the RTM team then either matches that amount and gets the player, or declines and the highest bidder gets him at the raised price. If the highest bidder doesn't raise, the RTM team gets him at the last bid. RTM cards: PBKS 4, RCB 3, DC 2, CSK/GT/LSG/MI/SRH 1, KKR/RR 0; MI's and SRH's cards can only be used on uncapped players (they retained five capped players). RTM only triggers when the RTM team is being played by someone. There is no RTM in the 2026 and 2027 mini-auctions.

## Player pools
### IPL 2025 mega auction (Jeddah, 24–25 Nov 2024), 577 players – default
The official BCCI final list "TATA IPL 2025 Auction List with RTM – 19.11.24": the 574 players announced on 15 Nov 2024 plus 3 late additions (Jofra Archer, Saurabh Netravalkar, Hardik Tamore), in 79 official sets from M1 and M2 (marquee) through BA, AL, WK, FA, SP and the uncapped sets UBA, UAL, UWK, UFA, USP up to UAL15, with the exact reserve prices (₹2 Cr for 82 players down to ₹30 L), country, role, batting/bowling style, capped/uncapped/associate status, 2024 IPL team and the franchise that held an RTM option for each player. (The list contains Tejasvi Dahiya twice, as "Tejasvi Singh" and "Tejasvi Dahiya", exactly as BCCI published it.)
- **Fresh mega mode** (default): every team starts empty with the real 2025 auction purse of ₹120 Cr.
- **Real post-retention mode**: the 46 players retained on 31 Oct 2024 with their retention prices, the real remaining purses (PBKS ₹110.5 Cr, RCB ₹83 Cr, DC ₹73 Cr, GT and LSG ₹69 Cr, CSK ₹55 Cr, KKR ₹51 Cr, MI and SRH ₹45 Cr, RR ₹41 Cr) and the RTM cards above.

Sources:
- Player list, sets, set order, reserve prices, roles, capped status, 2024 team and RTM franchise: [Official BCCI/IPL "TATA IPL 2025 Auction List with RTM – 19.11.24" PDF](https://www.iplt20.com/cms/files/jot2qw8s50z1/6E2lO7kLr5D84oVOWK5ObY/528abc7f4c308e5454e22988a2081107/IPL_2025_Auction_List_Nov_19.pdf)
- Announcement (574 players, 366 Indian and 208 overseas, 204 slots of which 70 overseas, 81 players at ₹2 Cr): [IPL media advisory, 15 Nov 2024](https://www.iplt20.com/news/article/tata-ipl-2025-player-auction-list-announced)
- Retained players, retention prices and remaining purses: [Official IPL 2025 Retained Players PDF](https://www.iplt20.com/cms/files/jot2qw8s50z1/7a6GEXbjtPPPsKin7AJNcm/8aa5d3365eb6f019ab8226f42713095e/IPL-2025-Retained-Players.pdf) and [IPL media advisory, 1 Nov 2024](https://www.iplt20.com/news/article/tata-ipl-2025-player-retentions-list-announced)
- RTM cards per team (and the uncapped-only restriction for MI and SRH): [Times Now, 31 Oct 2024](https://www.timesnownews.com/sports/cricket/ipl-retentions-2025-purse-remaining-and-rtms-card-available-for-all-10-teams-in-mega-auction-article-114817137) and [News18](https://www.news18.com/cricket/ipl-player-retention-purse-remaining-csk-kkr-srh-mi-rcb-pbks-dc-rr-gt-lsg-9105566.html), which follow from the retention rules (six retention/RTM slots in total, at most five capped)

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

Real mode now also lists the 173 retained players by name (needed for the playing XI), from the same 15 Nov 2025 advisory.

Sources:
- Player list, sets, roles, capped status and reserve (base) prices: [Official BCCI/IPL auction list PDF (version 15.12.25, 369 players incl. late additions)](https://www.iplt20.com/cms/files/jot2qw8s50z1/6I7aEzrceYYpeUVi2qZm3/ce1814c9d6d5b2a8e112f45202804884/TATA-IPL-2026-Auction-List-8.12.25.pdf)
- Remaining purse, squad size and overseas count after retentions: [IPL media advisory, 15 Nov 2025](https://www.iplt20.com/news/article/tata-ipl-2026-player-retentions-announced)

### Fresh start
Every pool can also be played with empty squads and an equal purse that the host chooses (₹120 Cr by default).

## Photos
Player photos are stored in the repo as small WebP files in `assets/players/` so they load quickly and reliably on GitHub Pages. They come from these sources, tried in this order:
1. **Official IPL headshots** from iplt20.com. The site's squad data for every franchise from 2008 to 2026 gives each player's name, country and headshot. A pool player is matched on name plus country, with a careful first-name check for spelling variants. A few lookalike names were blocked by hand.
2. **Cricbuzz** player photos, matched by exact name. The player must also have appeared in a series that fits their country, for example Ranji Trophy, SMAT or the IPL for Indian players.
3. **Wikimedia Commons** through Wikipedia.

Coverage: **405 of the 577 players in the 2025 mega pool** (332 official IPL headshots, 73 Cricbuzz) and all 46 retained 2025 players; 73 of the 81 players in the 2027 pool, 212 of the 369 in the 2026 pool, 170 of the 173 retained 2026 players and all 184 retained 2027 players. Two Cricbuzz placeholder images and one same-name mix-up (the Arunachal wicketkeeper Akash Singh, not LSG's pacer) were removed by hand. The rest are mostly uncapped domestic players with no photo on any of these sources, and they get an initials avatar. `tools/photo_map.json` records the source page and match for every photo.

## Fantasy points
After the auction each team picks a playing XI: 11 players (or the whole squad if it has fewer), **at most 4 overseas**, at least 1 wicketkeeper, at least 3 batters including the keeper, and at least 5 bowling options (bowlers or all-rounders) – plus a **captain (2×)**, a **vice-captain (1.5×)** and an optional **impact player** from the bench (counted at 1×; he must be Indian if the XI already has 4 overseas, as in the IPL). **Auto-pick best XI** fills a valid XI for you. Team score = sum of the XI's points per match with the multipliers (+ the impact player). Highest score wins.

**Each player's points per match** are computed from real ball-by-ball data and are deterministic:
1. Every IPL 2024, 2025 and 2026 match the player played is scored with **Dream11-style T20 points**: +4 for playing; batting +1 per run, +4 per four, +6 per six, +4/+8/+12/+16 bonus at 25/50/75/100 runs, −2 for a duck (not bowlers), strike-rate bonus/penalty (min 10 balls: >170 +6, 150–170 +4, 130–150 +2, 60–70 −2, 50–60 −4, <50 −6); bowling +25 per wicket (not run-outs), +8 per bowled/LBW, +1 per dot ball, +12 per maiden, +4/+8/+12 for 3/4/5 wickets, economy bonus/penalty (min 2 overs: <5 +6, 5–6 +4, 6–7 +2, 10–11 −2, 11–12 −4, >12 −6); fielding +8 per catch (+4 for 3 catches), +12 per stumping, +12 direct run-out, +6 per player in a shared run-out.
2. The per-match points are averaged with **recent seasons weighted more** (IPL 2026 ×3, 2025 ×2, 2024 ×1). T20 internationals and the SA20, BBL, ILT20, CPL, T20 Blast and MLC from 2024–2026 count at half weight and 90% value, and Syed Mushtaq Ali Trophy matches at lower weight (75% value), so players without IPL games still get a real-stats number.
3. The average is pulled towards a role baseline by 8 "virtual matches" so that a player with 2 great games is not rated above a regular. The baseline is 60% of the median IPL 2024–26 regular for that role (batters 49.6, all-rounders 50.6, bowlers 43.2 points per match).
4. Players with no IPL/T20 data in 2024–26 get that role baseline and are shown with **≈ (estimate)**.

The breakdown table shows each player's matches and points per match per season. Data: [Cricsheet](https://cricsheet.org/downloads/) ball-by-ball JSON (IPL, T20Is and the leagues above), matched to the auction players by name, country and IPL team-season. Coverage for the 2025 mega pool + retained players (623): 296 with IPL 2024–26 data, 159 with only other T20 data, 168 estimates (mostly uncapped domestic players). Note: the ratings use the latest real stats (to 2026), also for the 2025 mega pool.

**Simulate a season** (host, after the results) plays 14 match days: on each day every XI player scores a random number drawn around his points per match with his real match-to-match spread (seeded, so everyone sees the same result). It shows the season champion, total points, top-scoring days and each team's MVP. It's for fun; the leaderboard above is the real-stats result.

## How it works
It is a static site on GitHub Pages, with no backend. Realtime play is peer-to-peer over WebRTC using [PeerJS](https://peerjs.com) and its free public signalling server. The host's browser is the referee (every bid is checked there) and sends the game state to everyone; every player keeps a copy, so any player can take over as host. The host of the room listens on a PeerJS id derived from the room code and a host number (the code itself, then code-h1, code-h2, … after each host change), and players look for the current one automatically. Each player also has a personal peer for voice, so voice calls go directly between players and do not pass through the host.

### Limitations
- The room survives the host leaving (see "If the host leaves"), but changes the host made in the last second or two before vanishing may be lost. If the host only lost network briefly and others already switched, the old host's browser notices the new host and rejoins as a player.
- Some strict mobile networks or corporate Wi-Fi block peer-to-peer connections. If a friend can't join, they can try another network (for example, switch between Wi-Fi and mobile data). The game includes public STUN servers and a free public TURN relay as a fallback, but neither is guaranteed.
- There are no computer-controlled teams. Teams nobody picked stay out of the auction (and an RTM card only triggers for a team someone is playing).
- Voice chat is a full mesh, so with many people (more than about 6–8) phones may struggle; some networks need the free public TURN relay, which is not guaranteed. iPhones need Safari 14.5+ (or any browser on iOS 14.5+) and the page must stay in the foreground for the mic to work.
- Fantasy points are a projection from each player's real stats, not results of real matches played by your XI.

## Data build
`tools/` holds the scripts used to build `data/*.json`: they parse the official IPL PDFs (`parse25.py`, `parse26.py`), build the 2027 list from the reported base prices, look up photos (`match_ipl.py`, `match_cb.py`, `imgpipe.py`), compute fantasy points from Cricsheet (`dream11.py`, `fstats.py`) and assemble the files (`build_v2.py`). `ret25.txt` and `ret26.txt` hold the official retention lists.

Fan-made and not affiliated with the BCCI, the IPL or any franchise.
