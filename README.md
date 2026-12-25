# Carolina Atlas 🗺️

> Transparent civic data for North Carolina communities — crime, education, demographics, and public insight.

Carolina Atlas is a modern civic-tech platform that brings public government data to life. Built for residents, journalists, researchers, and public officials who want to explore and understand the data that shapes their North Carolina communities.

---

## ✨ Features

- **Crime Explorer** — Browse Raleigh Police Department incidents (last 14 months, refreshed daily) with search, filters, card & table views
- **Schools Dashboard** *(coming soon)* — NC school ratings and performance metrics
- **Demographics** *(coming soon)* — Census and ACS data for every NC county
- **Community Reports** *(coming soon)* — Automated transparency reports combining multiple datasets

---

## 🛠 Tech Stack

| Layer | Technology |
|---|---|
| Framework | [Next.js 16](https://nextjs.org/) (App Router) |
| Language | TypeScript |
| Styling | Tailwind CSS v4 |
| Fonts | Poppins (headings) + Inter (body) via Google Fonts |
| Data | City of Raleigh ArcGIS FeatureServer (public API) |
| Deployment | AWS Amplify Hosting |

---

## 🚀 Getting Started

### Prerequisites

- Node.js 20.9.0+ (LTS recommended)
- npm 10+

### Installation

```bash
# Clone the repository
git clone https://github.com/liljoker919/carolina-atlas.git
cd carolina-atlas

# Install dependencies
npm install

# Copy environment variables
cp .env.example .env.local
```

### Development

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Production Build

```bash
npm run build
npm start
```

### Lint

```bash
npm run lint
```

### Unit Tests

```bash
npm run test
```

### Development Workflow

Use this workflow when contributing:

1. Create a feature branch from the latest default branch
2. Make focused changes and keep commits small
3. Run local quality checks before opening a PR:
   ```bash
   npm run lint
   npm run test
   npm run build
   ```
4. Open a pull request — CI runs the same verification steps automatically

### CI

GitHub Actions runs lint, unit tests, and a production build verification on every pull request.

---

## 🏗️ Architecture Overview

Carolina Atlas uses Next.js App Router with clear separation between UI, API routes, and data logic:

- `app/` — Route segments and pages (UI entry points)
- `app/api/` — Server API endpoints for schools and demographics
- `components/` — Reusable UI pieces grouped by feature area
- `lib/api/` — External data-fetching and transformation logic
- `lib/incidents/` — Incident snapshot builder logic and the browser-side snapshot reader
- `scripts/` — Data parsers and the daily incident snapshot builder
- `public/data/incidents/` — Generated incident snapshot (one JSON file per month plus `index.json`)
- `lib/validation/` — Shared validation/sanitization utilities for API inputs
- `types/` — Shared TypeScript types used across app, API, and components

This keeps route handlers thin while centralizing API integration and validation logic in `lib/`.

---

## 📁 Project Structure

```
carolina-atlas/
├── app/                        # Next.js App Router pages
│   ├── layout.tsx              # Root layout (Navbar + Footer)
│   ├── page.tsx                # Homepage
│   ├── crime/
│   │   ├── page.tsx            # Crime Explorer page
│   │   └── CrimeExplorer.tsx   # Client-side explorer component
│   ├── schools/page.tsx
│   ├── demographics/page.tsx
│   ├── community-reports/page.tsx
│   ├── about/page.tsx
│   └── api/                    # Schools and demographics routes
├── components/
│   ├── layout/
│   │   ├── Navbar.tsx          # Responsive sticky navigation
│   │   └── Footer.tsx          # Footer with transparency messaging
│   ├── dashboard/
│   │   ├── StatCard.tsx        # KPI metric card
│   │   ├── IncidentCard.tsx    # Single incident card
│   │   └── IncidentTable.tsx   # Incidents data table
│   ├── charts/
│   │   └── ChartPlaceholder.tsx  # Placeholder for future charts
│   ├── maps/
│   │   └── MapPlaceholder.tsx  # Placeholder for interactive map
│   └── ui/
│       ├── LoadingSpinner.tsx
│       ├── ErrorMessage.tsx
│       ├── PageHeader.tsx
│       └── ComingSoon.tsx
├── lib/
│   ├── incidents/
│   │   ├── snapshot.ts         # Fetch/normalize/bucket logic for the snapshot
│   │   └── client.ts           # Browser-side snapshot loading and filtering
│   ├── validation/
│   │   └── index.ts            # Input validation and sanitization helpers
│   └── utils/
│       ├── index.ts
│       └── validation.ts       # Backward-compatible validation re-exports
├── types/
│   └── index.ts                # TypeScript interfaces
├── .github/workflows/ci.yml    # PR CI: lint + test + build
├── amplify.yml                 # AWS Amplify build configuration
└── .env.example                # Environment variable template
```

---

## 🌐 Data Sources

| Dataset | Source | Status |
|---|---|---|
| Raleigh Police Incidents (14-month history) | City of Raleigh — ArcGIS FeatureServer | ✅ Daily snapshot |
| NC School Performance | NCDPI | 🚧 Coming Soon |
| Demographics / Census | US Census Bureau / ACS | 🚧 Coming Soon |
| Statewide Crime | NC SBI | 🚧 Coming Soon |

**Raleigh incidents: daily snapshot**

Crime Explorer does not call ArcGIS from the browser. A script reads the
`Police_Incidents` layer (the full history; `Daily_Police_Incidents` only holds
yesterday's records) and writes static JSON that the page loads:

```
https://services.arcgis.com/v400IkDOw1ad7Yad/arcgis/rest/services/Police_Incidents/FeatureServer/0/query
```

```bash
npm run build:incidents   # writes public/data/incidents/
```

- `public/data/incidents/YYYY-MM.json` — one file per month, current month plus the 13 before it, newest first
- `public/data/incidents/index.json` — months and record counts, crime types, districts, newest `reported_date`, generation time
- Each record has only `case_number`, `crime_category`, `crime_type`, `crime_description`, `reported_block_address`, `district`, `reported_date`, `reported_hour`, `reported_dayofwk`. Latitude and longitude are never requested or stored.
- Missing or `NULL` values are written as `null` (shown as "Unknown" or a dash). Malformed records (no valid `reported_date`) are skipped and counted in the log.
- If the upstream request fails, returns an ArcGIS error body, or returns no records, the script exits non-zero and leaves the existing files untouched.
- The `Incidents snapshot` GitHub Actions workflow runs the script daily (and on demand) and commits changed files to `main`.

---

## 🔒 Privacy & Data Ethics

- **Block-level addresses only** — no full street addresses or precise coordinates
- **No personal information** — no names, ages, or other PII displayed
- **Public data only** — all data sourced from openly available government databases
- **Transparent methodology** — data collection and filtering is documented

---

## ☁️ AWS Amplify Deployment

The project includes an `amplify.yml` configuration file. To deploy:

1. Connect the GitHub repository to AWS Amplify Console
2. Amplify will automatically detect the `amplify.yml` build spec
3. Set environment variables in the Amplify Console if needed
4. Deploy — Amplify handles build, deploy, and CDN distribution

**Recommended Amplify settings:**
- Framework: Next.js - SSR
- Build command: `npm run build`
- Build output directory: `.next`
- Node.js version: 20.9.0 or higher

---

## 🗺️ Roadmap

- [ ] Statewide NC crime data integration
- [ ] Interactive map (Leaflet / Mapbox) for incident geolocation
- [ ] Analytics charts (crime type distribution, district trends)
- [ ] School ratings and education metrics
- [ ] Census and demographic datasets
- [ ] Community trend reporting
- [ ] Public transparency PDF reports
- [ ] Geographic visualizations by county

---

## 📄 License

MIT — see [LICENSE](./LICENSE)

---

*Built for North Carolina communities. Public data, public good.*
