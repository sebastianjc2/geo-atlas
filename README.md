# GeoAtlas

Interactive geography learning and quiz web app hosted on GitHub Pages.

**Live site:** https://sebastianjc2.github.io/geo-atlas/

## Features

- **Capitals Quiz**: Capital → Country, Country → Capital, or Mixed (multiple choice or typing), filterable by World, Continent, or Weak Spots.
- **Interactive World & Continent Maps**: Zoomable D3 cartographic maps with clickable helper markers for microstates & island nations, plus a 3-strike pulsing beacon hint.
- **States & Provinces (10 Countries)**: On-demand TopoJSON maps in both *Pinpoint* and *Fill-In* modes for the United States, Mexico, India, Canada, Brazil, Australia, China, Germany, Spain, and Japan.
- **World Flags**: All 197 sovereign nation flags rendered as crisp local SVGs — Flag → Country, Country → Flag, and Typing modes.
- **Naming Countries**: Real-time Map Fill-In (with common aliases like USA, UK, DRC, Ivory Coast, Czechia) and Name the Highlighted Country.
- **Country Silhouettes**: *Worldle*-style 6-guess compass & distance clues plus a quick multiple-choice mode.
- **Borders & Neighbors**: Click every country sharing a land border with a highlighted anchor nation.
- **Daily 10-Question Challenge**: Date-seeded mixed daily run with streak counter and shareable result grid.
- **Atlas Explorer & Mastery Tracking**: Click or search any country to study its capital, flag, area, and neighbors, with per-continent mastery and Weak Spots saved in `localStorage`.

## Local Development

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```
