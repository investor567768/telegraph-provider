# Australian grid intelligence for Telegraph Cascade

Keyless endpoints that connect a physical event on the Australian power grid to its economic
consequences: what the price did, and which industries in that state carry the cost.
Built by Chrysolite (investor567768) for Telegraph Cascade and Telegraph Hackathon Season II Part 2.

| Endpoint | What it answers | Telegraph |
|---|---|---|
| `/api/aemo-price` | The AEMO 5-minute price for one NEM region at one interval, in USD and AUD | Miner #6895 on `GRID_POWER_PRICE_GENERAL` (live since 26 Dec; no graded answers yet) |
| `/api/aemo-exposure` | How far prices moved above normal over a window, and the extra cost that puts on each industry in that state | Live; not registered, because no Intent fits it. Called directly |
| `/api/aemo-events` | Whether AEMO reported that power was actually lost in a region and window, when, how much, for how long, and why | Live; built for outage and SLA calculations (e.g. Go Hard Sensei's #7040) |
| `/api/storm-grid` | Storm risk for any place, and in New South Wales the live fires nearby and their distance to power lines, substations and power stations | Miner #7066 on `STORM_ALERT_GENERAL` (live since 24 Dec) |

Base URL: `https://telegraph-provider.vercel.app`. No key, no sign-in. CORS open.

## Grid disruption exposure: `/api/aemo-exposure`

### Ask it

```
GET /api/aemo-exposure?node_or_zone=VIC1&interval_start=2026-12-22T07:00:00Z&window_hours=3
```

| Parameter | Required | Meaning |
|---|---|---|
| `node_or_zone` | yes | A NEM region: `NSW1`, `QLD1`, `VIC1`, `SA1`, `TAS1`, or the state name (`Victoria`, `South Australia`...). WA and NT are not in the NEM and are refused. |
| `interval_start` | no | Start of the window, ISO 8601 in UTC. Leave it out, or send `latest`, for the newest window AEMO has published (no need to guess the publishing lag). |
| `window_hours` | no | 0.25 to 168. Default 3 for the latest window, 1 when you give `interval_start`. |
| `baseline_days` | no | 7 to 56, default 14. "Normal" is the average price at the same times of day over these previous days. |

### What comes back (real answer, 23 Dec 2026, shortened)

```json
{
  "lmp_usd_per_mwh": 254.21,
  "node_or_zone": "VIC1",
  "region": "VIC1",
  "start_utc": "2026-12-22T07:00:00Z",
  "supply_lost": null,
  "outage_hours": null,
  "window": { "start": "2026-12-22T07:00:00Z", "end": "2026-12-22T10:00:00Z", "hours": 3,
              "intervals_expected": 36, "intervals_found": 36, "coverage_pct": 100 },
  "price_aud_per_mwh": { "window_average": 391.37, "window_peak": 2783.1,
                         "normal_same_times_of_day": 110.94, "change_vs_normal": 280.43,
                         "change_vs_normal_pct": 252.78, "intervals_above_300": 11,
                         "baseline_days": 14, "baseline_intervals": 504 },
  "demand_mw_window_average": 9470.92,
  "exposure": {
    "state": "VIC", "year": "2024-25",
    "total_spot_cost_change_aud": 5016969, "total_spot_cost_change_usd": 3258682.62,
    "sectors": [
      { "sector": "Households", "anzsic": "RES", "share_of_state_pct": 30.28, "window_use_mwh": 5417, "spot_cost_change_aud": 1518974 },
      { "sector": "Commercial and services (retail, wholesale, offices, hospitality, health, education, government)", "anzsic": "F-H,J-S", "share_of_state_pct": 28.89, "spot_cost_change_aud": 1449159 },
      { "sector": "Manufacturing", "anzsic": "C", "share_of_state_pct": 18.97, "spot_cost_change_aud": 951656 }
    ],
    "largest_subsectors": [
      { "sector": "Food, beverage and tobacco manufacturing", "share_of_state_pct": 3.35, "spot_cost_change_aud": 168066 },
      { "sector": "Rail transport", "share_of_state_pct": 2.69, "spot_cost_change_aud": 134907 }
    ]
  },
  "unknowns": [
    "What any business actually paid: most buy electricity on fixed contracts or hedges, so the spot figures show the size of the price shock, not their bills.",
    "Whether supply was interrupted: a price move is not an outage. AEMO market notices or network outage reports are needed for that.",
    "When each sector actually uses electricity: the figures assume use is spread evenly over the year, so night-time or seasonal users are approximate.",
    "Named companies: the data is by sector and state, not by business."
  ],
  "usd_per_aud": 0.649532, "fx_rate_date": "2026-12-22",
  "verdict": "found", "confidence": 1,
  "reason": "In Victoria (VIC1) the AEMO price averaged A$391.37/MWh over the 3 h from 2026-12-22T07:00:00Z, A$280.43/MWh above the normal A$110.94/MWh at the same times of day over the previous 14 days (peak A$2783.1). At spot prices that adds about A$5,016,969 across all electricity used in VIC; ...",
  "checked_at": "2026-12-23T13:42:32.233Z"
}
```

The full answer lists all nine sectors (they add up to the state total), the eight largest
industries outside the power sector, and every AEMO file it read in `sources.prices`.

### Ready for a graph

`map.nodes` and `map.links` hold the same answer as a graph: one `grid:VIC1` node (`live_telemetry`) linked to
`industry:VIC:C`-style nodes (`scenario_projection`: calculated, not measured). There are no links to named companies, because the data is by
industry and state. If an app adds one, it should be labelled as the app's own link.

### When AEMO is slow

Complete answers are kept at the edge for 5 minutes, so repeat calls return at once. `checked_at` says when it was worked out.
Each file is tried twice. One that still fails is skipped and counted in `window.downloads_failed`; gaps in the
window lower `coverage_pct` and `confidence`. Only losing the whole window or the baseline is an error (502).

### How it is worked out

1. **Prices.** AEMO's published daily price files (`PUBLIC_PRICES`, NEMweb) for the window and the
   baseline days, topped up from the 5-minute dispatch files for today. Each interval is the
   regional reference price (RRP) of the non-intervention run.
2. **Normal.** The average over the same 5-minute times of day across the baseline days, so an
   evening spike is compared with ordinary evenings, not with the whole day.
3. **Who uses the electricity.** Australian Energy Statistics 2026, Table F (DCCEEW), financial year
   2024-25: electricity used in each state by ANZSIC industry, in petajoules.
4. **Exposure.** Each sector's yearly use, spread evenly over the year, times the hours covered,
   times the change in price. Sectors add up to the state total.
5. **USD.** ECB reference rates (USD and AUD against the euro), latest day on or before the window.

### Use it correctly

- **This is the value of the price move at spot prices, not what anyone paid.** Most buyers are on
  fixed contracts or hedges. Show it as "size of the price shock", never as a loss.
- **A price spike is not a blackout.** `supply_lost` and `outage_hours` are always `null` here
  (unknown, not "the power stayed on"). Never feed `window.hours` into an outage or SLA
  calculation; ask `/api/aemo-events` for that.
- **Sector, not company.** It says how exposed Victorian food manufacturing is, not Woolworths.
- `confidence` equals the share of 5-minute intervals found. Below 1 means some prices were missing.

### Errors

| Status | When |
|---|---|
| 400 | Unknown region, WA or NT, bad date, window or baseline out of range |
| 404 | No prices published for that window yet, or not enough history for a baseline |
| 502 | AEMO or the ECB could not be reached; try again |

## Grid supply events: `/api/aemo-events`

A price spike is not a blackout. This endpoint answers the other question: did the grid actually lose
supply? It reads AEMO's own market notices, where every grid emergency gets a POWER SYSTEM EVENTS
notice stating whether AEMO instructed load shedding and whether bulk electrical load was disconnected.

```
GET /api/aemo-events?node_or_zone=TAS1&interval_start=2026-12-12T00:00:00Z&window_hours=24
```

`node_or_zone` and `interval_start` as above; `window_hours` 0.25 to 168, default 24. Several regions can be asked at once
(`node_or_zone=NSW1,VIC1,SA1`): the reply then has one full answer per region in `regions[]`, from one reading of the notices. AEMO keeps about
two months of notices on NEMweb; older windows are refused with 404.

**Replay:** add `as_of=2026-12-12T10:00:00Z` to get only what AEMO had published by that moment. Later notices are ignored,
so an answer about the morning never uses a notice from the evening. On 12 Nov 2026, South Australia lost supply at 04:22 UTC and AEMO's first notice came at 05:48: a replay at 05:00 does not know about it yet. A bare date (`as_of=2026-12-12`) means everything published by the end of that day, UTC.
`window.complete` is `false` when the window had not ended yet, `window.covered_to` says how far the answer reaches, and
`reason` says it is the position so far. The share of the region affected is left out of a replay, because AEMO publishes the demand it needs afterwards.

Main fields (made for contract and SLA calculators):

| Field | Meaning |
|---|---|
| `supply_lost` | `true` if AEMO reported load shedding or disconnection of load; `false` if AEMO reported none; `null` if a notice exists but does not say, or a notice could not be read (`notices_unread`) |
| `outage_hours` / `lasts_hours` | From the event to AEMO's stated restoration of supply. `null` when AEMO does not state it (never guessed) |
| `load_lost_mw` | Megawatts of load AEMO said were lost |
| `load_lost_pct_of_region` | That load as a share of the region's demand in the same 5-minute interval (AEMO TOTALDEMAND); `null` for the current market day |
| `site_affected` | Always `null`: AEMO does not say which sites lost power. Show region-wide losses as "if this site was affected" |
| `region`, `start_utc`, `cause`, `source_url` | As named; `source_url` is the AEMO notice itself |
| `saved_copy`, `saved_note` | Present only on the kept example of 12 Nov 2026: a saved copy of the live answer, because AEMO removes notices after about two months |
| `events[]` | Each grid event with its notices, AEMO's own sentence about supply (`aemo_says`), event time, line or unit restoration time |

Scope: grid-level events only. Local blackouts from distribution faults (one suburb, one feeder) are
published by the distributors, not AEMO. `supply_lost=false` means AEMO reported no grid-level loss of
supply, not that no customer anywhere lost power. Every answer says this in `scope`.

## Grid price: `/api/aemo-price`

```
GET /api/aemo-price?node_or_zone=SA1&interval_start=2026-12-22T07:00:00Z
```

Returns `lmp_usd_per_mwh`, `price_aud_per_mwh`, `usd_per_aud`, `fx_rate_date`, `price_status`
(FIRM or not; confidence 0.9 when not firm), the AEMO file it came from, and attribution.
Registered as Miner #6895 for `GRID_POWER_PRICE_GENERAL`.

The Intent covers power grids anywhere, so a question that names a US grid (CAISO, NYISO, MISO) is answered from that
operator's own file with the same code as our US miner #6129, and `answered_with` says so. European zones are answered with the
day-ahead auction price from SMARD.de, the German regulator's platform, in euros and dollars (15 zones; the others are refused, because we found no open source). Telegraph reads the short form
of every answer at `/api/power-price`: one plain sentence, then the scored fields.
The exposure and events endpoints stay Australia-only.

## Storm, fire and the power grid: `/api/storm-grid`

| Input | Required | Notes |
|---|---|---|
| `location` | yes | A town with its state or country (`Miami, FL`), a state (`Florida`), a New South Wales power station or substation (`Bayswater power station`), a storm region (`US Midwest`), a sea, an airport, or coordinates (`-31.39,148.52`). If a small place is not known, the answer covers its state or country and says so |
| `window_hours` | no | 1 to 240, default 24. "3 days" and "72h" work too; anything longer is cut to 240 and the answer says so |

Try it: `https://telegraph-provider.vercel.app/api/storm-grid?location=Gilgandra%20NSW&window_hours=24`

**Short version:** `/api/storm-alert` takes the same inputs and gives the plain answer first, then the storm fields. It says which official US warnings are in force, or that none is. This is the one Telegraph calls.

**Storm fields, for any place:** `risk_score` (0 to 1), `risk_level`, `peak_gust_kmh`, `precipitation_mm`, `window`.
Wind, rain and thunder are each scored 0 to 1 and combined as `1 - (1-wind)(1-rain)(1-thunder)`. Gusts of 90 km/h score 0.5 and
125 km/h score 0.75: the Bureau of Meteorology calls these damaging and destructive. An official US storm alert sets a floor.
LOW is under 0.25, MODERATE from 0.25, HIGH from 0.5, SEVERE from 0.75. `how_scored` shows the parts in every answer.

**Fire and power fields, New South Wales and the ACT:**

- `nearby_fires`: incidents the NSW Rural Fire Service lists within 50 km, with its own alert level and status. For the five closest, the nearest line, substation and power station within 25 km. Distances run from the mapped edge of the fire when the feed has one, otherwise from its marker; `measured_from` says which.
- `power_network`: what stands within 25 km of the place.
- `map`: the same as a graph, in the node and link format Anthony's desk reads.

**Use it correctly**

- Near does not mean damaged. `supply_lost` is always `null` here; `follow_up` links to `/api/aemo-events` for that.
- Fires never change the storm score.
- `count: null` means the fires could not be read or are not covered. Only `0` means none are listed.
- `peak_gust_basis` says where the gust came from: the US National Weather Service in the United States, MET Norway in the Nordic area, and NOAA's Global Forecast System (GFS) everywhere else, blended from the four grid points around the place. It reads every third hour, or the 12 windiest of those hours in long windows, so a short peak in between can be missed. If no gust forecast can be read, the gust is estimated as MET Norway's strongest 10-minute wind times 1.52, the coastal factor in [Harper, Kepert and Ginger](https://ams.confex.com/ams/pdfpapers/138064.pdf), and labelled so.
- Official storm warnings are read for the United States only.
- `cyclones_and_floods` lists the current tropical cyclones within 500 km and floods within 150 km from GDACS, worldwide. The colour is the expected impact of the whole event, so it never changes the storm score. `checked: false` means GDACS could not be read in time, not that there is nothing.

**Replay a past day: `/api/storm-history?location=Sydney%20NSW&date=2026-11-02`**

Takes a place and a UTC date from 2000 on. Returns the strongest gust or wind measured at the nearest airport within 100 km, the time it was reported, whether thunder was reported, and any cyclone or flood GDACS lists for that day. These are measurements, not a forecast. Rain and past bushfires are not included, and a missing record is `null`, never zero. It is a free link beside miner #7066, not what the miner serves through Telegraph.

**Corrections to the power data:** the source still lists Liddell (closed 28 April 2023) and Wallerawang C as operating, two aluminium smelters as power stations, and the wrong energy source for Crudine Ridge and White Rock Solar. `tools/build-storm-data.py` fixes these when it builds `lib/nsw-grid.json`.

## Sources and licence

- Prices: Australian Energy Market Operator (AEMO), NEMweb. AEMO material may be used with attribution.
- Industry use: Australian Energy Statistics 2026, Table F, Department of Climate Change, Energy, the Environment and Water.
- European day-ahead prices: Bundesnetzagentur | SMARD.de, CC BY 4.0. Converted to USD and averaged by us.
- Exchange rates: European Central Bank reference rates.
- Weather forecast: [MET Norway](https://api.met.no/), CC BY 4.0, commercial use allowed with credit. US gusts and alerts: US National Weather Service. Gusts elsewhere: NOAA GFS, public domain.
- Cyclones and floods: [GDACS](https://www.gdacs.org), run by the United Nations and the European Commission. Its alerts are automatic and do not replace national warnings.
- Past wind: airport reports kept by the [Iowa Environmental Mesonet](https://mesonet.agron.iastate.edu), Iowa State University.
- Fires: NSW Rural Fire Service major incidents feed, CC BY 4.0.
- Power network: Geoscience Australia, Electricity Infrastructure (2026), CC BY 4.0, adapted; names and voltages partly from OpenStreetMap contributors.
- Place names: GeoNames, CC BY 4.0, through the npm packages `all-the-cities` and `cities.json`.

## Tests

`npm test` runs offline against saved AEMO and ECB files: region names, NEM time (UTC+10,
interval-end stamps, market day 04:05 to 04:00), the baseline, sectors adding up to the state
total, the power sector left out of the largest-users list, `supply_lost` staying null on the price
endpoint, and AEMO notice wording read correctly (real wording for no loss; a labelled synthetic notice for a loss).
The storm endpoint is tested on made-up weather, with the marker of a real fire listed on 23 Dec 2026 (Armatree) and synthetic fire edges.

## Used by other builders

| Date | Who | What | Receipt |
|---|---|---|---|
| 24 Dec 2026 | Asuran, [Telegraph Cascade](https://telegraph-cascade.vercel.app) | Merged our power grid route, which reads `/api/aemo-events` directly. No Telegraph receipt, because that endpoint was not registered | none |
| 25 Dec 2026, 03:42 UTC | NFT KING | Asked miner #7066 through Telegraph for the storm risk at Gilgandra, NSW over 24 hours: LOW (0.062). A swap: we asked his miner #7083 | `0xc0cd30b9a295157a1f8c68790ce956025621c6108a76e1a583f7e83196fa346f` |
| 25 Dec 2026 | Anthony, [Countersign Cascade](https://countersign.ink/cascade.html) | Shows our grid price shock for up to two states per case, read from `/api/aemo-exposure` ([code](https://github.com/ANThonyRix/countersign-miners/blob/main/src/miners/supply-chain.ts)). Read directly | none |
| 27 Dec 2026, 16:45 UTC | Anthony, [Countersign Cascade](https://countersign.ink/cascade.html) | Asked miner #6895 through Telegraph for the New South Wales price at 12:00 UTC: 101.96 Australian dollars, 66.44 US dollars per MWh. Paid $0.01 | `0x9d776c11966914e447999f018b1c07aa8eba922474ea38540d3e82a39aa30c23` |
| 27 Dec 2026, 16:45 UTC | Anthony, the same app | Asked miner #7066 through Telegraph for the storm risk in Sydney over 48 hours: LOW (0.185), one bushfire listed within 50 km. Paid $0.01 | `0x07dcc960801a96002fe9265688a33331d3b932e8805317e3aec34e8ec0d6237e` |
| 24 Dec 2026 | Rita, [AdversarialEval](https://github.com/Ritapossible/AdversarialEval) | Shows the storm answer as a card in My Footprint, read directly from our site | none |
