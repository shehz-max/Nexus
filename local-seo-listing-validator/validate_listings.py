#!/usr/bin/env python3
"""Validate a bulk business-listing dataset before aggregator submission.

Stdlib only. Usage:
    python3 validate_listings.py listings.csv [--qa-out qa_report.csv]

Checks: required fields, E.164 phone, email/URL format, US postal code,
opening-hours format, latitude/longitude ranges, known category mapping,
and duplicate detection on name+postal, phone, and address+postal.
Exit code 0 = all rows pass, 1 = at least one row failed.
"""
import csv
import re
import sys
from collections import Counter

REQUIRED = [
    "business_name", "primary_category", "address_line_1", "city", "state",
    "postal_code", "country", "phone_e164", "website_url", "hours",
    "latitude", "longitude",
]

# Illustrative mapping to a generic aggregator-style taxonomy.
# Final codes are confirmed against the chosen aggregator's taxonomy at pilot.
CATEGORY_MAP = {
    "Plumber": "Home Services > Plumbing",
    "HVAC Contractor": "Home Services > Heating & Air Conditioning",
    "Electrician": "Home Services > Electricians",
    "Roofing Contractor": "Home Services > Roofing",
    "Dentist": "Health > Dentists",
    "Bakery": "Food > Bakeries",
    "Cafe": "Food > Coffee Shops",
    "Auto Repair": "Automotive > Auto Repair",
    "Hair Salon": "Beauty > Hair Salons",
    "Law Firm": "Professional Services > Lawyers",
    "Cleaning Service": "Home Services > Cleaning",
    "Landscaper": "Home Services > Landscaping",
    "Pest Control": "Home Services > Pest Control",
    "Real Estate Agency": "Real Estate > Agencies",
    "Gym": "Fitness > Gyms",
}

PHONE_RE = re.compile(r"^\+[1-9]\d{7,14}$")
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
URL_RE = re.compile(r"^https://[^\s/$.?#].[^\s]*$", re.I)
US_POSTAL_RE = re.compile(r"^\d{5}(-\d{4})?$")
HOURS_RE = re.compile(r"\b([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-3]):[0-5]\d\b")


def norm(text):
    return re.sub(r"[^a-z0-9]", "", (text or "").lower())


def validate(rows):
    results = []
    name_keys = Counter(norm(r.get("business_name")) + norm(r.get("postal_code")) for r in rows)
    phone_keys = Counter(norm(r.get("phone_e164")) for r in rows)
    addr_keys = Counter(norm(r.get("address_line_1")) + norm(r.get("postal_code")) for r in rows)

    for i, r in enumerate(rows, start=1):
        errors = []
        for field in REQUIRED:
            if not str(r.get(field) or "").strip():
                errors.append(f"missing {field}")
        if r.get("phone_e164") and not PHONE_RE.match(r["phone_e164"].strip()):
            errors.append("phone not E.164 (e.g. +15550100101)")
        if r.get("email") and not EMAIL_RE.match(r["email"].strip()):
            errors.append("email format invalid")
        for field in ("website_url", "logo_url", "cover_image_url"):
            if r.get(field) and not URL_RE.match(r[field].strip()):
                errors.append(f"{field} must be a valid https URL")
        if (r.get("country") or "").upper() in ("US", "USA") and r.get("postal_code"):
            if not US_POSTAL_RE.match(r["postal_code"].strip()):
                errors.append("US postal code invalid")
        if r.get("hours") and not HOURS_RE.search(r["hours"]):
            errors.append("hours must contain HH:MM-HH:MM ranges")
        try:
            lat = float(r.get("latitude") or "")
            if not -90 <= lat <= 90:
                errors.append("latitude out of range")
        except ValueError:
            errors.append("latitude not numeric")
        try:
            lng = float(r.get("longitude") or "")
            if not -180 <= lng <= 180:
                errors.append("longitude out of range")
        except ValueError:
            errors.append("longitude not numeric")
        if r.get("primary_category") and r["primary_category"] not in CATEGORY_MAP:
            errors.append(f"category '{r['primary_category']}' has no aggregator mapping")
        if name_keys[norm(r.get("business_name")) + norm(r.get("postal_code"))] > 1:
            errors.append("duplicate business_name + postal_code")
        if phone_keys[norm(r.get("phone_e164"))] > 1:
            errors.append("duplicate phone number")
        if addr_keys[norm(r.get("address_line_1")) + norm(r.get("postal_code"))] > 1:
            errors.append("duplicate address + postal_code")

        results.append({
            "row": i,
            "business_name": r.get("business_name", ""),
            "status": "PASS" if not errors else "FAIL",
            "aggregator_category": CATEGORY_MAP.get(r.get("primary_category", ""), ""),
            "errors": "; ".join(errors),
        })
    return results


def main(argv):
    if len(argv) < 2:
        print(__doc__)
        return 2
    qa_out = None
    if "--qa-out" in argv:
        qa_out = argv[argv.index("--qa-out") + 1]
    with open(argv[1], newline="", encoding="utf-8") as fh:
        rows = list(csv.DictReader(fh))
    results = validate(rows)
    passed = sum(1 for r in results if r["status"] == "PASS")
    for r in results:
        line = f"Row {r['row']:>3}  {r['status']}  {r['business_name']}"
        if r["errors"]:
            line += f"  ->  {r['errors']}"
        print(line)
    print(f"\n{passed}/{len(results)} rows passed validation.")
    if qa_out:
        with open(qa_out, "w", newline="", encoding="utf-8") as fh:
            writer = csv.DictWriter(fh, fieldnames=list(results[0].keys()))
            writer.writeheader()
            writer.writerows(results)
        print(f"QA report written to {qa_out}")
    return 0 if passed == len(results) else 1


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
