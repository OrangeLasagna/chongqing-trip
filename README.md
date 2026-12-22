# 重庆 Trip · Jason, Stephanie & Mum · 24–28 Feb 2027

Our Chongqing trip as a phone app, styled as **轻轨手账 Metro Zine**: each day is a coloured metro line, every stop is a station, and you tap **打卡** to stamp it when you've been there.

- **Today:** the day's line, the next station, food near you and the day's weather.
- **Map:** each day's line on the map, or all 147 wishlist places.
- **Explore:** browse by craving, area and filters; save places to ♡ Want to go or add them to a day.
- **Plan:** the five days by part of the day. Drag to reorder, move stops between days, undo a stamp.
- Amap directions and a big-text card to show taxi drivers.

## Install on your phone
- **iPhone (Safari):** open the site, tap **Share** → **Add to Home Screen** → **Add**.
- **Android (Chrome):** open the site, tap **⋮** → **Install app** (or **Add to Home screen**).

It opens full screen like an app and works offline once opened.

## Where the plan comes from
`itinerary.json` is exported from the **Itinerary** tab of the trip spreadsheet. When it changes, phones take the new plan the next time they open the app; stamps on stops that are still in the plan are kept. Moves, stamps and hearts sync between phones (see below).

"Near you" uses the phone's location (converted to Amap's coordinates); with location off or outside Chongqing it uses your last 打卡, then the hotel. Weather is the Open-Meteo forecast when the trip is within range, otherwise typical late-February weather.

Map outlines from DataV (阿里云) boundary data. Fonts: Overpass, Bagel Fat One and ZCOOL KuaiLe (SIL Open Font License), self-hosted.

## Trip sync (optional)

`api/sync.js` runs on Vercel and shares 打卡 stamps, plan changes and the ♡ list between phones. The app uses it only when `sync.json` holds its address. There is no sign-in: each phone picks a name once, and a name stays with that phone until it, or Jason's phone, unbinds it. Once both names are picked, no other phone can read or change the shared stamps, plan changes or ♡ list.

1. Import this repo in Vercel and add an environment variable `TRIP_CODE` (10+ characters; keep it out of this repo). Only Jason needs it, to move his name to a new phone.
2. In the project's Storage tab, create a free Upstash Redis database and connect it to the project, then redeploy.
3. Open `https://<project>.vercel.app/api/sync`: it should say `"database":true,"tripCode":"set"`.
4. Put `https://<project>.vercel.app/api/sync` in `sync.json`.
