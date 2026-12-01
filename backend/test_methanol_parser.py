import pandas as pd

MONTHS = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
]


def normalise_months(df):
    df = df.replace("June", "Jun")
    return df


def find_sections(df):
    """
    Find Production / Exports / Domestic Sales / Product Balance
    dynamically from Column A.
    """

    sections = {}

    for idx in range(len(df)):
        cell = str(df.iloc[idx, 0]).strip().lower()

        if cell == "production":
            sections["production"] = idx

        elif cell == "exports":
            sections["exports"] = idx

        elif cell == "domestic sales":
            sections["domestic_sales"] = idx

        elif cell == "product balance":
            sections["product_balance"] = idx

    return sections


def extract_section(df_raw, start_row):
    """
    Extract a section beginning with:
      Production
      Producer Region Jan ...
      Akron ...
      ...
      Total ...
    """

    header_row = start_row + 1

    columns = [
        str(x).strip()
        for x in df_raw.iloc[header_row].tolist()
    ]

    section = df_raw.iloc[header_row + 1:].copy()
    section.columns = columns

    stop_row = None

    for idx, row in section.iterrows():

        producer = str(
            row.get("Producer", "")
        ).strip().lower()

        if producer == "total":
            stop_row = idx
            break

    if stop_row is not None:
        section = section.loc[:stop_row - 1]

    section = section.reset_index(drop=True)

    return section


def to_float(value):

    try:
        return float(value)
    except Exception:
        return 0.0


def parse_workbook(filepath):

    workbook = pd.ExcelFile(filepath)

    all_records = []

    for sheet_name in workbook.sheet_names:

        try:
            year = int(sheet_name)
        except ValueError:
            continue

        print(f"\n===== YEAR {year} =====")

        raw = pd.read_excel(
            filepath,
            sheet_name=sheet_name,
            header=None
        )

        raw = normalise_months(raw)

        sections = find_sections(raw)

        print("Sections found:", sections)

        if len(sections) < 4:
            print("WARNING - one or more sections missing")
            continue

        tables = {}
        
        for metric, row_num in sections.items():
            tables[metric] = extract_section(raw, row_num)

        records = {}

        for metric_name, table in tables.items():

            for _, row in table.iterrows():

                producer = str(
                    row.get("Producer", "")
                ).strip()

                region = str(
                    row.get("Region", "")
                ).strip()

                if not producer:
                    continue

                for month in MONTHS:

                    value = to_float(row.get(month, 0))

                    key = (
                        producer,
                        region,
                        year,
                        month
                    )

                    if key not in records:

                        records[key] = {
                            "producer": producer,
                            "region": region,
                            "year": year,
                            "month": month,
                            "production": 0.0,
                            "exports": 0.0,
                            "domestic_sales": 0.0,
                            "product_balance": 0.0,
                        }

                    records[key][metric_name] = value

        all_records.extend(records.values())

    return all_records


if __name__ == "__main__":

    filepath = r"C:\Projects\chem-platform\backend\uploads\russian_methanol\production_producer\producer_data.xlsx"

    records = parse_workbook(filepath)

    print("\n")
    print("=" * 80)
    print("FIRST 20 RECORDS")
    print("=" * 80)

    for row in records[:20]:
        print(row)

    print("\nTOTAL RECORDS:", len(records))