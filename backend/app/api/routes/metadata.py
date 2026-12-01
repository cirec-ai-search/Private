from fastapi import APIRouter, HTTPException
from typing import Optional

router = APIRouter()

# ---------------------------------------------------------
# 1. Load your production, export, and history datasets
# ---------------------------------------------------------

production_data = {
    "central federal district": {
        2026: {
            "Jan": 131.299,
            "Feb": 117.118,
            "Mar": 125.000
        }
    }
}

export_data = {
    "gazprom methanol": {
        2026: {
            "Jan": 48.555,
            "Feb": 28.153
        }
    }
}

history_totals = {
    "central federal district": {
        2020: 930.437,
        2021: 861.216,
        2022: 900.000
    }
}

# ---------------------------------------------------------
# 2. Metadata endpoint
# ---------------------------------------------------------

@router.get("/")   # ⭐ THIS IS THE FIX
def get_metadata(
    name: str,
    year: int,
    month: str
):
    name_lower = name.lower()
    month = month.capitalize()

    # Handle annual rows
    if month.lower() == "annual":
        annual_total = history_totals.get(name_lower, {}).get(year)
        text = (
            f"{name} annual summary for {year}: "
            f"{annual_total if annual_total else 'No data'} kt."
        )
        return {
            "text": text,
            "production": None,
            "exports": None,
            "history": history_totals.get(name_lower)
        }

    # Production
    production = None
    if name_lower in production_data:
        if year in production_data[name_lower]:
            production = production_data[name_lower][year]

    # Exports
    exports = None
    if name_lower in export_data:
        if year in export_data[name_lower]:
            exports = export_data[name_lower][year]

    # History
    history = history_totals.get(name_lower)

    summary_parts = []

    if production and month in production:
        summary_parts.append(
            f"{name} produced {production[month]} kt in {month} {year}."
        )

    if exports and month in exports:
        summary_parts.append(
            f"{name} exported {exports[month]} kt in {month} {year}."
        )

    if not summary_parts:
        summary_parts.append(
            f"No detailed production or export data found for {name} in {month} {year}."
        )

    return {
        "text": " ".join(summary_parts),
        "production": production,
        "exports": exports,
        "history": history
    }
