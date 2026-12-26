# Check against the Telegraph Cascade requirements

26 December 2026. This covers our own part only: grid price, price shock, supply events, and storm and fire. It does not judge the whole Cascade app.
Checked by reading the code against the brief and running `npm test` (168 tests, offline, on saved or labelled synthetic data). Live endpoints were not called again on this date.

## Found and fixed

| Problem | Requirement | Fix |
|---|---|---|
| Supply events could use a notice AEMO published after the moment being replayed, so a replay could show an outage before anyone had been told. Example: South Australia, 12 Nov 2026, lost supply at 04:22 UTC, first notice at 05:48 | 4.8 Replay: no information that was unavailable at the selected time | New `as_of` parameter: only notices published by then are used. The Cascade app does not send it to us yet |
| A window still in progress was described as if it had finished | 4.7 Uncertainty must be shown | `window.complete`, `window.covered_to`, and "the position so far" in the answer |
| Our pages still said the price miner had not passed | Definition of a successful Miner | Status corrected, including that its new answers are not graded yet |

## Where each part stands

| Requirement | Status | Why |
|---|---|---|
| 4.2 Consequences beyond the first organisation | Partly met | Price shock gives the cost by state and industry. It does not name companies, because the public data does not |
| 4.3 Shared infrastructure | Partly met | In New South Wales, the distance from each fire to the nearest line, substation and power station. Near is never reported as damaged |
| 4.4 Best and worst case | Not met | We return measured prices and one forecast, not three scenarios |
| 4.5 Follow the money | Partly met | The size of the shock at spot prices, labelled as not what any business paid |
| 4.6 Continuous updates | Partly met | Every call reads current data. We do not yet push an alert when something changes |
| 4.7 Sources and uncertainty | Met | Every answer names its source file or notice and lists what is unknown |
| 4.8 Replay | Met for price, price shock and supply events. Not met for storm | We do not keep past forecasts, so a storm answer cannot be replayed |
| 4.9 Accuracy over time | Not met for storm and price shock | No scored history of storm forecasts yet. The daily accuracy check covers the Part 1 grid miner |
| 4.11 For agents | Partly met | Every endpoint returns structured JSON with no key. No webhooks |
| Supplied through Telegraph | Partly met | Price (#6895) and storm (#7066) are live Miners. **Price shock and supply events are called directly**, because no Intent fits them |

4.1 (map) and 4.10 (My Footprint) belong to the app. We supply graph nodes and links it can draw.

## Known limits

- Power data covers the National Electricity Market: New South Wales, Queensland, Victoria, South Australia and Tasmania, not Western Australia or the Northern Territory.
- Fires and power lines: New South Wales and the ACT only.
- AEMO keeps market notices for about two months, so older supply events cannot be read, except one saved example.
- No real AEMO notice has yet stated when lost supply came back. That step is tested on a synthetic notice, labelled as such.
