# ZING! — Counter-Match Card Game

A desktop-first web app for **ZING!**, with **188 custom cards**, **6 suit colors**, **one-way Counter matching**, **twin-name matching**, **stackable +2/+4 toggle**, **ZING! / Catch! penalty**, **Quick Play vs AI Bots**, and **Online Multiplayer Rooms + AI Bots**.

## Quick Start

```powershell
cd f:\Downloads\Zing\app
npm run dev
```

- Client: `http://localhost:5173`
- Multiplayer WebSocket Server: `http://localhost:3001` (proxied at `/ws`)

## Production Build & Single-Port Server

```powershell
npm run build
npm start
```

Serves both the built frontend and WebSocket server on `http://localhost:3001` (or `$PORT`).

## Run Game Engine Tests

```powershell
npm run test:engine
```

## Card Data Audit Notes

- All **6 suit colors** are balanced with **2 × Draw +2**, **2 × Skip**, and **2 × Reverse** each, plus **6 Wild** and **6 Wild +4** cards (**188 total**).
- The 4 Orange Skip/Reverse cards from `../New-Cards/` (`163.png`–`166.png`) were imported as IDs **185–188** to avoid filename collisions with existing `Cards/163.png`–`166.png`.
- Card **#64 (`HAUNTED HOUSE`)** has its 5th `"COUNTERED BY"` circle left blank on the PNG (`cards.json` stores the 4 visible counters).
