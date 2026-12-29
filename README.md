# Homeward

A personal travel agent for Sol and Kit, a fictional couple leaving Galway. Four invented quotes compete for a long weekend. The agent plans the ground legs, rejects impossible choices and checks how a delay changes the result. It never books anything.

**Try it.** Open Homeward.html in a modern desktop browser. It works offline. Select **Home by midnight** to trade €11 for a return 5 hours 50 minutes earlier. Reset, choose **Coach**, then **+40 min**. Paris replaces Porto when the Knock connection disappears. Reset again and try the €112 Knock fare. Expand each route to see its cost breakdown and alternative transport.

**Choose before booking.** With Coach selected and the flight on time, turn on **Allow for 40 more min**. Porto at €834 has 25 minutes to spare. The same coach would be gone after a 40-minute delay. Paris at €876 survives both scenarios. The €42 difference buys a feasible return in this example. There is no assumption that you can change flights after landing. Try setting the budget to €875 and see why the agent advises waiting.

**Compare a new quote.** Try the sample fare after a reset. A €44 drop on the two Knock tickets saves €33 against the previous best plan from Dublin. The before and after panel reruns both sets of prices with your current choices. With a midnight deadline it shows the full €44 saving instead. Imported reports keep their own fares and hide the sample update button.

**Watch.** Homeward.mp4 is a silent 30-second data-driven demo. The video shows selected results from six engine runs with fictional inputs. The last scene simulates an update. All prices and schedules are invented, including the airport fees.

## Run locally

Node 20+ with full ICU. No package install, API key or model account required. From the extracted Homeward directory run these commands.

```sh
node --test
node agent.js
node agent.js --example
```

The first command runs local tests. The next rebuilds Homeward.html. The final one simulates a new quote and writes example.html. Optional independent verification uses Python 3.11+ with Irish time zone data and an English locale. Run `python3 verify.py`. The optional movie renderer `python3 movie.py` uses Pillow, FFmpeg with libx264 and DejaVu Sans. Use only the bundled fixtures for the demo captions and independent checks.

## How it works

The decision engine enumerates coach and car plans, checks time and cost constraints, and minimises cash outlay with earlier arrival as a tie-breaker. It reruns the whole search under a 40-minute delay. If no trip works it tries one change at a time and explains a possible fix without applying it. All decisions are deterministic. No language model runs at inference time.

- quotes.json holds prices in euro cents. Fare is per person for the return. Bag is per shared return bag. Stay, meals and foreign ground transfers are totals for both. All other charges are added by the engine.
- The example assumes a direct outbound ride timed for arrival two hours before takeoff. The inbound coach is the last quoted departure. Allow 40 minutes after landing. Prearranged cross-airport transfers from the arrival airport to the parked car take 165 minutes and cost €148. No transfer is needed if both journeys use coaches.
- Parking rounds up in 24-hour periods, from airport arrival until collection. Care covers each local midnight away. UTC timestamps are converted to Europe/Dublin. A weekday overlapping 09:00 to 17:00 uses one leave day each. The sole holiday modelled is 25 October 2027. Leave is constrained separately from cost. An overnight return before work may still be tiring.
- This tightly scoped weekend model assumes the local transport, foreign transfers, connection gaps and accommodation supplied are accurate. There is no live fare search. It does not evaluate safe driving or fatigue.

## Sprite 2 and GitHub

On a free Sprite 2 with an authorised Custom API connector for the public GitHub REST API, run the following from the project directory. The repository must already contain the sample file. Replace OWNER with the repository owner.

```sh
HOMEWARD_REPO=OWNER/homeward node agent.js --github
```

The program discovers the Custom API gateway by its upstream hostname, api.github.com, inside the Sprite. It makes one GET for the bundled `box-update.json` on the default branch and does not follow download links. Both connectors use the same file format. It validates the returned quote and writes a private github-result.html with the comparison. The expected change is from €820 via Dublin to €787 via Knock. If access or validation fails the command exits unsuccessfully. Never use an old report as evidence of success. Local tests use a mock service.

**Verified live on 29 December 2026:** a real Fly Sprite 2 ran the tests and the public agent CLI, read the fictional quote patch through the Custom API gateway, and generated a report. The initial €820 Dublin plan (home Tuesday 02:10, four nights of pet care) changed to the €787 Knock plan (home Monday 20:20, three nights). The published video is a separate local simulation with fictional quotes. Neither result represents live airfare search.

The public-only connector uses base https://api.github.com and the non-secret custom header X-GitHub-Api-Version: 2026-03-10. No GitHub token is required for public contents. Restrict its access to the dedicated Sprite prefix. The agent only reads the bundled synthetic file. Check permissions and never put keys or tokens in the code.

## Alternative connector on Sprite 2 with Box

The [Fly Box connector](https://fly.io/sprites/ecosystem/) requires a broad read/write grant even for reads. Prefer a dedicated demo account containing only synthetic data. This program only performs one GET, never requests permissions and refuses ambiguous matches. Its metadata limit is 16 KiB.

Only run on an authorised free Sprite with an already connected, intended Box account. Stop if payment, account approval or extra permissions are required. No credentials belong in the repository or on the Sprite.

1. Prepare one dedicated synthetic Box quote file, with the contents of box-update.json pasted into the **Description** field in Box. File contents are never downloaded. The description maps known quote IDs to updated per-person fares in cents.
2. In the Sprite, check `sprite-env connectors find box` privately. Confirm the intended account, connected status, gateway base and permitted GET path for file metadata. If the connector is restricted or ambiguous, stop. Never share raw discovery output.
3. Copy the application source into the private Sprite. In that directory run the following in a Bash terminal. Enter only the numeric ID of that dedicated file when prompted.

```sh
node --test
node agent.js
read -r -s -p 'Box sample file ID > ' BOX_FILE_ID
BOX_FILE_ID="$BOX_FILE_ID" node agent.js --box
unset BOX_FILE_ID
```

The agent discovers the Box gateway with sprite-env, requests only id and description, verifies the ID and validates every updated fare. It uses no Authorization header and follows no redirects. A rejected request exits with a failure code. Disregard any older reports after a failure. On success it prints both choices and writes box-result.html. With the supplied patch, expect €820 via Dublin to become €787 via Knock. A local simulation cannot demonstrate a live connector call.

- [Fly Sprites 2 connector discovery](https://docs.fly.io/sprites/sprites-2/connectors)
- [Fly connector catalogue](https://fly.io/sprites/ecosystem/)
- [Box file metadata](https://developer.box.com/reference/get-files-id)
