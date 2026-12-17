# Listing Distribution Validator — Demo

Working demo of a bulk business-listing validation pipeline for local SEO
distribution (Apple Maps, Yelp, Bing Places via data aggregators).

- `index.html` / `styles.css` / `app.js` — static web app. Validation runs
  entirely in the browser; uploads never leave the device.
- `demo-listings.csv` — 25 synthetic demo locations, every row labelled
  `DEMO - DO NOT SUBMIT`. No real businesses, nothing is submitted anywhere.
- `validate_listings.py` — the same validation rules as a stdlib-only
  Python CLI for the production pipeline:
  `python3 validate_listings.py demo-listings.csv --qa-out qa.csv`

Checks: required NAP fields, E.164 phone, email/URL format, US postal code,
opening-hours ranges, latitude/longitude bounds, aggregator category mapping,
and duplicate detection (name+postal, phone, address+postal).

Verified: clean demo 25/25 pass; error-injection demo 5/5 broken rows caught.

Built by Shehzad Akhtar — https://new-portfolio-hazel-eta.vercel.app/
