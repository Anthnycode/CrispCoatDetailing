# Crisp Coat: hosted site with real booking, texts and staff login

Everything here is built and tested against stand-ins (Nov 22, 2026). Going live needs the accounts below.

## What's in here
| Path | What it does |
|---|---|
| `site/index.html` | The public site. Booking reads open times from `/api/slots` and books with `/api/book`. Made from `../index.html` by `make_hosted.py`. |
| `site/staff.html` + `site/staff/*.js` | Staff login and dashboard at `/staff`: Appointments (+ New appointment, repeat visits), Customers (vehicles + history), Maps (day's route, mileage log, fuel), Inventory (chemicals, per-package usage, cost per job), Analytics (income vs chemicals + fuel, per detail), Availability. |
| `site/js/vehicle-picker.js` | Year / make / model / trim picker used by the booking form and the staff page. |
| `site/js/select.js` | Styled dropdown menus on computers (phones keep the native picker). The real `<select>` stays in the page, so forms work unchanged. |
| `netlify/functions/vehicles.js` | Vehicle data (EPA fueleconomy.gov + NHTSA vPIC, free, no keys), cached at Netlify's edge. |
| `netlify/functions/geo.js` | Staff-only address lookup (US Census, OpenStreetMap backup) and routing (OSRM). Free, no keys. |
| `site/js/catalog.js` | The service menu: Christopher's built-in categories, packages and add-ons, plus the price and naming rules shared by the public page and the staff page. |
| `netlify/functions/prices.js` | Public `GET /api/prices`: the menu saved on the staff Packages tab (settings key `catalog`). Until the first save, the page uses the menu built into `catalog.js`. The older `packages` and `prices` settings are no longer read. |
| `netlify/functions/instagram.js` | Public `GET /api/instagram`: the newest Instagram posts for the Recent work row (edge-cached 15 min; last good list kept in settings `ig_posts`). Without `INSTAGRAM_TOKEN` the page keeps its own photos. `instagram-refresh.js` runs daily to keep the token alive. |
| `netlify/functions/notify.js` | Staff-only `POST /api/notify`: texts a customer (booked, moved, started, finished, receipt) and records it on the booking. Message wording is in `_texts.js`. |
| `netlify/functions/series-topup.js` | Runs daily: keeps repeat bookings on the calendar about 6 months ahead. |
| `supabase/migrations/` | Database updates to run after `schema.sql`, in date order. |
| `site/config.js` | Supabase URL + public anon key for the staff page (fill in at go-live). |
| `netlify/functions/book.js` | Checks the time is still open, saves the booking, texts the customer and the shop. |
| `netlify/functions/slots.js` | Open start times for the next 21 days. Never returns customer details. |
| `supabase/schema.sql` | Tables, one-booking-per-time rule, and the staff-only security rules. |

## Who can see what
- Customers never log in. They can only ask for open times and send a booking.
- Only emails listed in the `staff` table can open the dashboard. A login that isn't on the list is signed straight back out.
- Public sign-up is turned OFF in Supabase, so nobody can make their own account. Staff accounts are added by the owner.

## Go-live checklist
1. **GitHub**: create an empty repo (e.g. `crisp-coat-site`) and attach it to this Claude project. Claude pushes this folder plus the site's videos and images.
2. **Supabase** (free): new project. In SQL editor run `supabase/schema.sql`.
   - Authentication > Providers > Email: turn OFF "Allow new users to sign up".
   - Authentication > Users > Add user, for each staff member (email + password).
   - Table `staff`: add a row per staff email (role `owner` for Anthny).
   - Settings > API: copy the Project URL, the `anon` key (goes in `site/config.js`, it is public by design) and the `service_role` key (secret, goes in Netlify only).
3. **Texting, easiest (Textbelt)**: at https://textbelt.com click "Create API key", pick US, buy a text pack with a card. No account, number or verification. Put the key in Netlify as `TEXTBELT_KEY`. Texts come from Textbelt's shared numbers; links in texts need Textbelt's whitelist (ours have none).
   **Texting, cheapest per text (Telnyx)**: in Telnyx buy a toll-free number (about $1.10/month), create a Messaging Profile and attach the number, then submit Toll-Free Verification (free, a few days). Copy an API key and the number. Twilio still works instead (`TWILIO_*` below) if you'd rather.
4. **Netlify** (free): import the GitHub repo. Site settings > Environment variables:
   - `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`
   - `TEXTBELT_KEY` (Textbelt; used first when set)
   - or `TELNYX_API_KEY`, `TELNYX_FROM` (the Telnyx number, like +18885550000), optional `TELNYX_PROFILE_ID`
   - or `TWILIO_SID`, `TWILIO_TOKEN`, `TWILIO_FROM` for Twilio. Telnyx wins when both are set.
   - `OWNER_PHONES` (the phone(s) that get a text for every booking, comma separated)
   - `TZ_NAME` = `America/Los_Angeles`
5. **Domain**: point the domain at Netlify (Domain settings). HTTPS is automatic.
6. **Test** one booking with your own phone, check both texts arrive and it shows in `/staff`, then cancel it there.

Never paste the `service_role` key, the Telnyx API key or the Twilio token into the site files or a chat message: they go only in Netlify's environment variables.

## Instagram feed (Recent work)

Free, through Meta's Instagram API with Instagram Login. The account must be a Business or Creator account (Instagram app > Settings > Account type and tools; free, takes a minute).

1. At https://developers.facebook.com sign in, then My Apps > Create app > use case "Manage messaging & content on Instagram" (type Business). No review is needed when only your own account uses it.
2. In the app: Instagram > API setup with Instagram login > Generate access tokens > Add account > log in as @crispcoatdetailing > Generate token. Copy the token (it lasts 60 days; the site refreshes it by itself after that).
3. Netlify > Site configuration > Environment variables > add `INSTAGRAM_TOKEN` = that token (mark it secret), then Deploys > Trigger deploy.

The newest 12 posts show within 15 minutes of posting. Reels show their cover image with a play mark. If a new token is ever pasted into Netlify, the site switches to it.

## Editing the public page
Since go-live, `site/index.html` is edited directly (it has the hosted booking, vehicle picker and repeat visits). `make_hosted.py` / `assemble.sh` only rebuild the old artifact version and would overwrite those changes.

## Free map + vehicle services
The Maps tab and vehicle picker use free public services with no accounts: OpenStreetMap tiles, the US Census geocoder, the OSRM demo router, EPA fueleconomy.gov and NHTSA vPIC. They're fine for one shop's daily use. If routing ever gets slow or rate-limited, set `OSRM_API` / `GEOCODER_API` in Netlify to a paid provider.

## Booking alerts on Chris's phone (push)
Texts to the shop number can be filtered by the phone company, so every booking also sends a push alert through the free **ntfy** app (no account). The topic name lives in Supabase `settings` key `alerts` as `{"ntfy_topic": "..."}` (or env `NTFY_TOPIC`). On the phone: install ntfy (App Store / Google Play), tap +, enter the topic, Subscribe. Keep the topic private: anyone who knows it can read the alerts. If the app can't be installed, add `"email": "crispcoatdetailing@gmail.com"` to that setting and ntfy also emails every alert (free ntfy.sh has a small daily email limit).
