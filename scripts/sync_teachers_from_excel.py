"""
Đọc Excel cột Tên + SĐT (giữ nguyên chuỗi, có số 0 đầu khi ô là text).
Cập nhật src/data/teachersSeed.json và supabase/seed_teachers_pisa.sql

Chạy: python scripts/sync_teachers_from_excel.py [đường_dẫn_file.xlsx]
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

try:
    import openpyxl
except ImportError:
    raise SystemExit("Cần: pip install openpyxl")

ROOT = Path(__file__).resolve().parents[1]
JSON_OUT = ROOT / "src/data/teachersSeed.json"
SQL_OUT = ROOT / "supabase/seed_teachers_pisa.sql"


def cell_str(v) -> str:
    if v is None:
        return ""
    s = str(v).strip()
    if s.lower() == "nan":
        return ""
    return s


def esc_sql(s: str) -> str:
    return s.replace("'", "''")


def normalize_phone_cell(v) -> str:
    if v is None:
        return ""
    if isinstance(v, str):
        return v.strip()
    if isinstance(v, (int, float)):
        # Ô lưu dạng số: không còn số 0 đầu trong file — chỉ chuỗi hóa
        if isinstance(v, float) and v == int(v):
            return str(int(v))
        return str(int(v)) if isinstance(v, float) else str(v)
    return str(v).strip()


def main() -> None:
    default = Path.home() / "Downloads" / "danh_sach_final (1).xlsx"
    xlsx = Path(sys.argv[1]) if len(sys.argv) > 1 else default
    if not xlsx.is_file():
        raise SystemExit(f"Không thấy file: {xlsx}")

    wb = openpyxl.load_workbook(xlsx, data_only=True)
    ws = wb.active

    rows: list[dict[str, str]] = []
    for r in range(2, ws.max_row + 1):
        name = cell_str(ws.cell(r, 2).value)
        if not name:
            continue
        phone = normalize_phone_cell(ws.cell(r, 3).value)
        tid = f"gv-{len(rows) + 1:03d}"
        rows.append({"id": tid, "name": name, "phone": phone})

    JSON_OUT.write_text(json.dumps(rows, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    sql_lines = [
        "-- Seed danh sách giáo viên (PISA) — sinh bởi scripts/sync_teachers_from_excel.py",
        "-- CẢNH BÁO: Xóa teachers sẽ CASCADE xóa bookings tham chiếu.",
        "BEGIN;",
        "DELETE FROM public.bookings;",
        "DELETE FROM public.teachers;",
    ]
    for item in rows:
        name, phone = esc_sql(item["name"]), esc_sql(item["phone"])
        sql_lines.append(
            f"INSERT INTO public.teachers (id, name, phone) VALUES ('{item['id']}', '{name}', '{phone}');"
        )
    sql_lines.append("COMMIT;")
    SQL_OUT.write_text("\n".join(sql_lines) + "\n", encoding="utf-8")

    print(f"OK: {len(rows)} giáo viên → {JSON_OUT.relative_to(ROOT)} và {SQL_OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
