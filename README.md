# Tracket Calorie: Calorie & Nutrient Tracker

[![CI](https://github.com/NoT-Guerra/Tracket_calorie/actions/workflows/ci.yml/badge.svg)](https://github.com/NoT-Guerra/Tracket_calorie/actions/workflows/ci.yml)

A full-stack web app (installable as a PWA) for logging daily meals and tracking calories, macronutrients and fiber against personal goals.

What makes it different from a basic calorie counter is that it models **how food is cooked**: every entry stores the raw weight, the cooking method and the condiment used (e.g. oil when pan-frying or deep-frying), with an optional *drained* flag that counts 40% less absorbed fat. Food data comes from a local database of ~200 generic Italian foods plus live search on **Open Food Facts**, with results cached locally.

## Screenshots

| Daily diary | Adding a food (pan-fried, oil drained) | Mobile |
|---|---|---|
| ![Daily diary](docs/screenshots/diary.png) | ![Food detail](docs/screenshots/food-detail.png) | ![Mobile view](docs/screenshots/mobile.png) |

## Features

- **Daily diary** organised by meal (breakfast, lunch, snack, dinner), with day-by-day navigation and a date picker.
- **Progress bars** for calories, protein, carbs, fat and fiber against daily targets.
- **Cooking method and condiments**: condiment macros are added to the food's macros, with the optional 40% "drained" reduction.
- **Edit or delete entries** directly from the diary (raw grams and condiment grams).
- **Goals and multiple user profiles**: custom daily targets for each profile, switchable from the navigation bar.
- **Food database**: ~200 generic foods (values per 100 g raw, based on CREA tables), Open Food Facts search with local caching, and custom foods with a photo upload.
- **PDF export** of the daily diary, using the same nutrient calculation as the UI.

## Tech stack

| Layer | Technologies |
|---|---|
| Frontend | React 18, Vite, React Router, Axios, `vite-plugin-pwa` |
| Backend | Node.js, Express (REST API), Multer (image upload), pdfmake (PDF), csv-parser |
| Database | MySQL / MariaDB via `mysql2` (connection pool) |
| External data | Open Food Facts API (Italy) |
| DevOps | Docker Compose (MariaDB, API, nginx), GitHub Actions |

## Project structure

```
backend/
  server.js              Express entry point (port 3001)
  routes/api.js          REST endpoints (users, foods, condiments, meals, diary, PDF)
  services/nutrition.js  Nutrient calculation, condiments included
  services/diaryService.js  Builds the daily diary and totals
  test/                  Unit tests (node:test)
  controllers/pdfController.js  Diary PDF generation
  database/schema.sql    Tables: utenti, alimenti, condimenti, pasti, pasto_alimenti
  init-db.js             Creates the database, tables and default data
  seed.js                Imports alimenti_base.json (+ optional Open Food Facts CSV dump)
frontend/
  src/pages/             Diary, Search, FoodDetail, CustomFood, Goals
  src/components/        ProgressBar
  vite.config.js         PWA config and proxy to the backend
```

## Getting started

### Quick start with Docker

```bash
docker compose up --build
```

Then open <http://localhost:8080>. Compose starts MariaDB, the API (which creates the schema and loads the base foods on startup) and the frontend served by nginx, which forwards `/api` and `/public` to the API. Data and uploaded images are kept in Docker volumes.

### Manual setup

#### Prerequisites

- Node.js 18+ and npm
- A local MySQL or MariaDB server (e.g. XAMPP)

#### 1. Backend and database

```bash
cd backend
npm install
cp .env.example .env      # set DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME
npm run db:init           # creates the calorie_tracker DB, tables, default data and seeds the foods
npm run dev               # API on http://localhost:3001
```

`npm run db:init` runs `init-db.js` (schema, default condiments, first user) and then `seed.js` (generic foods). If you put an `openfoodfacts-products.csv` dump in `backend/`, `seed.js` also imports the Italian products from it. You don't need the dump, because foods missing from the local database are fetched from the Open Food Facts API and cached on the fly.

#### 2. Frontend

```bash
cd frontend
npm install
npm run dev               # http://localhost:5173
```

Vite proxies `/api` and uploaded images to the backend, so no extra configuration is needed.

### Tests

```bash
cd backend
npm test
```

GitHub Actions runs the tests, builds the frontend and starts the whole stack with Docker Compose on every push and pull request. The tests cover the nutrient calculation (scaling by raw weight, condiments and the 40% drained reduction) and use the built-in Node.js test runner.

## Security notes

This is a **personal app meant to run locally**: the API has no authentication, so don't expose the backend on a public network as it is.

### Why there is no login

Login was left out on purpose. Tracket Calorie is designed to run on your own machine (via Docker or the manual setup) and is not meant to be deployed online, so there is no one to protect the data from: the database lives on the same computer as the app. Users are therefore picked from a selector in the header, the frontend sends the chosen `utente_id` with each request and the backend trusts it.

If the app were ever hosted publicly, it would first need real authentication (for example hashed passwords with sessions or JWT), with the backend deriving the user from the session instead of accepting `utente_id` from the client.

### Other measures


- Image uploads accept only JPEG, PNG, WebP and GIF up to 5 MB, and the file extension is set by the server.
- Uploaded files are served with `X-Content-Type-Options: nosniff`.
- CORS is limited to the origins in `CORS_ORIGIN` (default `http://localhost:5173`).
- All SQL queries use parameterised statements.

## API overview

| Method | Endpoint | Description |
|---|---|---|
| GET / POST | `/api/utenti` | List or create user profiles |
| GET | `/api/utenti/:id` | Get a profile |
| PUT | `/api/utenti/:id/obiettivi` | Update daily goals |
| GET | `/api/alimenti` | Search foods (local DB, then Open Food Facts) |
| GET | `/api/alimenti/:id` | Food details |
| POST | `/api/alimenti` | Create a custom food (multipart, with image) |
| GET | `/api/condimenti` | List condiments |
| POST | `/api/pasti` | Create a meal |
| POST | `/api/pasti/:id/alimenti` | Add a food to a meal |
| PUT / DELETE | `/api/pasto_alimenti/:id` | Edit or remove a diary entry |
| PUT | `/api/pasto_alimenti/:id/pasto` | Move a diary entry to another meal of the same day (`{ "tipo": "cena" }`) |
| GET | `/api/diario` | Daily diary with per-item and total nutrients |
| GET | `/api/diario/pdf` | Daily diary as PDF |

## Author

Nicholas Guerra ([@NoT-Guerra](https://github.com/NoT-Guerra))
