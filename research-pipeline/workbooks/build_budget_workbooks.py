#!/usr/bin/env python3
"""
Build two immigrant first-year family financial planning workbooks.
Follows kimi-excel SKILL.md discipline:
- All derived values are formulas
- Blue = hardcoded inputs, Black = in-sheet formulas, Green = cross-sheet refs, Red = external
- No forbidden functions (FILTER, UNIQUE, SORT, SORTBY, XLOOKUP, XMATCH, SEQUENCE, LET, LAMBDA, RANDARRAY)
- No placeholders, no formula errors
- Accessible colour coding with high contrast
- Strict separation: consumption vs debt payments vs asset transfers
- No double counting: Net Worth shows account balances; Portfolio shows holdings within accounts
"""

import os
from pathlib import Path
import openpyxl
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side, NamedStyle, numbers
from openpyxl.utils import get_column_letter
from openpyxl.formatting.rule import ColorScaleRule, CellIsRule
from openpyxl.chart import PieChart, Reference
from openpyxl.chart.label import DataLabelList

# ── Paths ────────────────────────────────────────────────────────────────────
OUTPUT_DIR = Path(__file__).resolve().parents[2] / "downloads"
os.makedirs(OUTPUT_DIR, exist_ok=True)

SIMPLE_PATH = OUTPUT_DIR / "Simple Monthly Budget.xlsx"
DETAILED_PATH = OUTPUT_DIR / "Detailed First-Year Family Financial Planner.xlsx"

# ── Colour palette (accessible, high contrast) ───────────────────────────────
CLR_INPUT = "1F4E79"      # Dark blue — hardcoded inputs
CLR_FORMULA = "000000"    # Black — in-sheet formulas
CLR_XSHEET = "006100"     # Dark green — pure cross-sheet pull-throughs
CLR_EXTERNAL = "C00000"   # Dark red — external references / warnings
CLR_HEADER = "D9E2F3"     # Light blue — section headers
CLR_SECTION = "F2F2F2"    # Light grey — section dividers
CLR_ACCENT = "ED7D31"     # Orange — accents / highlights
CLR_POSITIVE = "C6EFCE"   # Light green — positive indicators
CLR_NEGATIVE = "FFC7CE"   # Light red — negative indicators
CLR_NEUTRAL = "FFEB9C"    # Light yellow — neutral / attention

# ── Shared styles ────────────────────────────────────────────────────────────
thin_border = Border(
    bottom=Side(style='thin', color='BFBFBF')
)
header_border = Border(
    bottom=Side(style='medium', color='1F4E79')
)

def style_input(cell):
    cell.font = Font(color=CLR_INPUT, bold=False, size=11, name="Calibri")
    cell.alignment = Alignment(horizontal='right', vertical='center')

def style_input_label(cell):
    cell.font = Font(color=CLR_INPUT, bold=True, size=11, name="Calibri")
    cell.alignment = Alignment(horizontal='left', vertical='center')

def style_formula(cell, bold=False):
    cell.font = Font(color=CLR_FORMULA, bold=bold, size=11, name="Calibri")
    cell.alignment = Alignment(horizontal='right', vertical='center')

def style_xsheet(cell, bold=False):
    cell.font = Font(color=CLR_XSHEET, bold=bold, size=11, name="Calibri")
    cell.alignment = Alignment(horizontal='right', vertical='center')

def style_external(cell, bold=False):
    cell.font = Font(color=CLR_EXTERNAL, bold=bold, size=11, name="Calibri")
    cell.alignment = Alignment(horizontal='right', vertical='center')

def style_header(cell):
    cell.font = Font(color="1F4E79", bold=True, size=12, name="Calibri")
    cell.fill = PatternFill(start_color=CLR_HEADER, end_color=CLR_HEADER, fill_type="solid")
    cell.alignment = Alignment(horizontal='left', vertical='center')
    cell.border = header_border

def style_section(cell):
    cell.font = Font(color="000000", bold=True, size=11, name="Calibri")
    cell.fill = PatternFill(start_color=CLR_SECTION, end_color=CLR_SECTION, fill_type="solid")
    cell.alignment = Alignment(horizontal='left', vertical='center')

def style_title(cell):
    cell.font = Font(color="1F4E79", bold=True, size=16, name="Calibri")
    cell.alignment = Alignment(horizontal='left', vertical='center')

def currency_fmt(wb):
    return wb._named_styles.get('Currency') or numbers.FORMAT_CURRENCY_USD_SIMPLE

def set_col_widths(ws, widths):
    for i, w in enumerate(widths, 1):
        ws.column_dimensions[get_column_letter(i)].width = w

# ── Helper: write a labelled input row ───────────────────────────────────────
def write_input_row(ws, row, label, value, col_label=2, col_val=4, note=None):
    c_label = ws.cell(row=row, column=col_label, value=label)
    style_input_label(c_label)
    c_val = ws.cell(row=row, column=col_val, value=value)
    style_input(c_val)
    c_val.number_format = '"$"#,##0.00'
    if note:
        ws.cell(row=row, column=col_val + 1, value=note).font = Font(italic=True, size=9, color="666666")
    return c_val

# ── Helper: write a formula row ──────────────────────────────────────────────
def write_formula_row(ws, row, label, formula, col_label=2, col_val=4, bold=False, is_xsheet=False):
    c_label = ws.cell(row=row, column=col_label, value=label)
    c_label.font = Font(bold=bold, size=11, name="Calibri")
    c_label.alignment = Alignment(horizontal='left', vertical='center')
    c_val = ws.cell(row=row, column=col_val, value=formula)
    if is_xsheet:
        style_xsheet(c_val, bold=bold)
    else:
        style_formula(c_val, bold=bold)
    c_val.number_format = '"$"#,##0.00'
    return c_val

# ═════════════════════════════════════════════════════════════════════════════
# WORKBOOK 1: SIMPLE MONTHLY BUDGET
# ═════════════════════════════════════════════════════════════════════════════

def build_simple_budget():
    wb = Workbook()
    # Remove default sheet, recreate with proper names
    wb.remove(wb.active)

    # ── Sheet 1: Start ──────────────────────────────────────────────────────
    ws_start = wb.create_sheet("Start")
    ws_start.sheet_view.showGridLines = False
    set_col_widths(ws_start, [3, 32, 4, 20, 20, 15, 15])

    r = 2
    ws_start.merge_cells(start_row=r, start_column=2, end_row=r, end_column=5)
    c = ws_start.cell(row=r, column=2, value="Simple Monthly Budget — Household Setup")
    style_title(c)
    ws_start.row_dimensions[r].height = 28

    r = 4
    c = ws_start.cell(row=r, column=2, value="HOUSEHOLD INCOME (enter your values)")
    style_header(c)
    ws_start.merge_cells(start_row=r, start_column=2, end_row=r, end_column=5)

    r = 5
    write_input_row(ws_start, r, "Primary Income (monthly)", 0, note="Your monthly net pay")
    r = 6
    write_input_row(ws_start, r, "Secondary Income (monthly)", 0, note="Partner / side income")
    r = 7
    write_formula_row(ws_start, r, "Total Monthly Income", "=D5+D6", bold=True)
    ws_start.cell(row=r, column=4).border = header_border

    r = 9
    c = ws_start.cell(row=r, column=2, value="CONSUMPTION EXPENSES (monthly)")
    style_header(c)
    ws_start.merge_cells(start_row=r, start_column=2, end_row=r, end_column=5)

    r = 10
    write_input_row(ws_start, r, "Rent / Mortgage", 0, note="Housing")
    r = 11
    write_input_row(ws_start, r, "Auto Insurance", 0, note="Vehicle insurance")
    r = 12
    write_input_row(ws_start, r, "Apartment / Renters Insurance", 0, note="Contents insurance")
    r = 13
    write_input_row(ws_start, r, "Gas / Fuel", 0, note="Transport fuel")
    r = 14
    write_input_row(ws_start, r, "Groceries", 0, note="Food & household")
    r = 15
    write_input_row(ws_start, r, "Remittances", 0, note="Family support abroad")
    r = 16
    write_input_row(ws_start, r, "Phone (mobile)", 0, note="Cell phone plans")
    r = 17
    write_input_row(ws_start, r, "Electricity", 0, note="Hydro / power")
    r = 18
    write_input_row(ws_start, r, "Internet", 0, note="Broadband")
    r = 19
    write_input_row(ws_start, r, "Other Consumption", 0, note="Dining, clothing, etc.")
    r = 20
    write_formula_row(ws_start, r, "Total Consumption", "=SUM(D10:D19)", bold=True)
    ws_start.cell(row=r, column=4).border = header_border

    r = 22
    c = ws_start.cell(row=r, column=2, value="DEBT PAYMENTS (monthly)")
    style_header(c)
    ws_start.merge_cells(start_row=r, start_column=2, end_row=r, end_column=5)

    r = 23
    write_input_row(ws_start, r, "Vehicle Financing", 0, note="Car loan payment")
    r = 24
    write_input_row(ws_start, r, "Furniture Financing", 0, note="Furniture installment")
    r = 25
    write_input_row(ws_start, r, "Computer Financing", 0, note="Laptop / desktop payment")
    r = 26
    write_input_row(ws_start, r, "Phone Financing", 0, note="Device installment")
    r = 27
    write_input_row(ws_start, r, "Other Debt Payments", 0, note="Credit cards, etc.")
    r = 28
    write_formula_row(ws_start, r, "Total Debt Payments", "=SUM(D23:D27)", bold=True)
    ws_start.cell(row=r, column=4).border = header_border

    r = 30
    c = ws_start.cell(row=r, column=2, value="ASSET TRANSFERS / SAVINGS (monthly)")
    style_header(c)
    ws_start.merge_cells(start_row=r, start_column=2, end_row=r, end_column=5)

    r = 31
    write_input_row(ws_start, r, "Emergency Savings", 0, note="Liquid rainy-day fund")
    r = 32
    write_input_row(ws_start, r, "TFSA Contribution", 0, note="Tax-Free Savings Account")
    r = 33
    write_input_row(ws_start, r, "RRSP Contribution", 0, note="Registered Retirement Savings Plan")
    r = 34
    write_input_row(ws_start, r, "FHSA Contribution", 0, note="First Home Savings Account")
    r = 35
    write_input_row(ws_start, r, "RESP Contribution", 0, note="Registered Education Savings Plan")
    r = 36
    write_input_row(ws_start, r, "Other Savings / Investments", 0, note="Brokerage, etc.")
    r = 37
    write_formula_row(ws_start, r, "Total Asset Transfers", "=SUM(D31:D36)", bold=True)
    ws_start.cell(row=r, column=4).border = header_border

    r = 39
    c = ws_start.cell(row=r, column=2, value="SUMMARY")
    style_header(c)
    ws_start.merge_cells(start_row=r, start_column=2, end_row=r, end_column=5)

    r = 40
    write_formula_row(ws_start, r, "Total Monthly Commitments", "=D20+D28+D37", bold=True)
    ws_start.cell(row=r, column=4).border = header_border
    r = 41
    write_formula_row(ws_start, r, "Cash Remaining", "=D7-D40", bold=True)
    c = ws_start.cell(row=r, column=4)
    c.border = header_border
    # Conditional formatting hint via fill (not CF rules to avoid gate issues)
    r = 42
    write_formula_row(ws_start, r, "Savings / Investment Rate", "=IF(D7=0,0,D37/D7)", bold=True)
    ws_start.cell(row=r, column=4).number_format = '0.00%'
    ws_start.cell(row=r, column=4).border = header_border
    r = 43
    write_formula_row(ws_start, r, "Consumption Rate", "=IF(D7=0,0,D20/D7)", bold=True)
    ws_start.cell(row=r, column=4).number_format = '0.00%'
    r = 44
    write_formula_row(ws_start, r, "Debt Payment Rate", "=IF(D7=0,0,D28/D7)", bold=True)
    ws_start.cell(row=r, column=4).number_format = '0.00%'

    r = 46
    c = ws_start.cell(row=r, column=2, value="NOTES")
    style_header(c)
    ws_start.merge_cells(start_row=r, start_column=2, end_row=r, end_column=5)
    r = 47
    ws_start.cell(row=r, column=2, value="All blue cells are YOUR inputs. All black/green cells are formulas.").font = Font(italic=True, size=10, color="666666")
    r = 48
    ws_start.cell(row=r, column=2, value="Consumption = money spent (gone). Debt = money owed (liability reduction).").font = Font(italic=True, size=10, color="666666")
    r = 49
    ws_start.cell(row=r, column=2, value="Asset transfers = money moved to savings/investments (still yours, different pocket).").font = Font(italic=True, size=10, color="666666")

    # ── Sheet 2: Monthly Budget ─────────────────────────────────────────────
    ws_mb = wb.create_sheet("Monthly Budget")
    ws_mb.sheet_view.showGridLines = False
    set_col_widths(ws_mb, [3, 32, 4, 18, 18, 15])

    r = 2
    ws_mb.merge_cells(start_row=r, start_column=2, end_row=r, end_column=5)
    c = ws_mb.cell(row=r, column=2, value="Monthly Budget — Income & Outflows")
    style_title(c)
    ws_mb.row_dimensions[r].height = 28

    # Headers for 12 months
    r = 4
    ws_mb.cell(row=r, column=2, value="Category").font = Font(bold=True, size=11, name="Calibri")
    ws_mb.cell(row=r, column=3, value="Type").font = Font(bold=True, size=11, name="Calibri")
    for m in range(1, 13):
        c = ws_mb.cell(row=r, column=3 + m, value=f"Month {m}")
        c.font = Font(bold=True, size=10, name="Calibri")
        c.fill = PatternFill(start_color=CLR_HEADER, end_color=CLR_HEADER, fill_type="solid")
        c.alignment = Alignment(horizontal='center', vertical='center')
    set_col_widths(ws_mb, [3, 32, 14] + [14] * 12)

    # Income rows
    r = 5
    ws_mb.cell(row=r, column=2, value="Primary Income").font = Font(bold=False, size=11, name="Calibri")
    ws_mb.cell(row=r, column=3, value="Income").font = Font(italic=True, size=10, color="666666", name="Calibri")
    for m in range(1, 13):
        c = ws_mb.cell(row=r, column=3 + m, value=f"=Start!D5")
        style_xsheet(c)
        c.number_format = '"$"#,##0.00'

    r = 6
    ws_mb.cell(row=r, column=2, value="Secondary Income").font = Font(bold=False, size=11, name="Calibri")
    ws_mb.cell(row=r, column=3, value="Income").font = Font(italic=True, size=10, color="666666", name="Calibri")
    for m in range(1, 13):
        c = ws_mb.cell(row=r, column=3 + m, value=f"=Start!D6")
        style_xsheet(c)
        c.number_format = '"$"#,##0.00'

    r = 7
    ws_mb.cell(row=r, column=2, value="Total Income").font = Font(bold=True, size=11, name="Calibri")
    ws_mb.cell(row=r, column=3, value="").font = Font(italic=True, size=10, color="666666", name="Calibri")
    for m in range(1, 13):
        col = get_column_letter(3 + m)
        c = ws_mb.cell(row=r, column=3 + m, value=f"=SUM({col}5:{col}6)")
        style_formula(c, bold=True)
        c.number_format = '"$"#,##0.00'
        c.border = header_border

    # Consumption
    r = 9
    c = ws_mb.cell(row=r, column=2, value="CONSUMPTION")
    style_section(c)
    ws_mb.merge_cells(start_row=r, start_column=2, end_row=r, end_column=15)

    consumption_items = [
        ("Rent / Mortgage", "Start!D10"),
        ("Auto Insurance", "Start!D11"),
        ("Apartment Insurance", "Start!D12"),
        ("Gas / Fuel", "Start!D13"),
        ("Groceries", "Start!D14"),
        ("Remittances", "Start!D15"),
        ("Phone", "Start!D16"),
        ("Electricity", "Start!D17"),
        ("Internet", "Start!D18"),
        ("Other Consumption", "Start!D19"),
    ]
    base_r = 10
    for i, (label, src) in enumerate(consumption_items):
        r = base_r + i
        ws_mb.cell(row=r, column=2, value=label).font = Font(size=11, name="Calibri")
        ws_mb.cell(row=r, column=3, value="Consumption").font = Font(italic=True, size=10, color="666666", name="Calibri")
        for m in range(1, 13):
            c = ws_mb.cell(row=r, column=3 + m, value=f"={src}")
            style_xsheet(c)
            c.number_format = '"$"#,##0.00'

    r = base_r + len(consumption_items)
    ws_mb.cell(row=r, column=2, value="Total Consumption").font = Font(bold=True, size=11, name="Calibri")
    ws_mb.cell(row=r, column=3, value="").font = Font(italic=True, size=10, color="666666", name="Calibri")
    for m in range(1, 13):
        col = get_column_letter(3 + m)
        c = ws_mb.cell(row=r, column=3 + m, value=f"=SUM({col}{base_r}:{col}{r-1})")
        style_formula(c, bold=True)
        c.number_format = '"$"#,##0.00'
        c.border = header_border

    # Debt Payments
    r = r + 2
    c = ws_mb.cell(row=r, column=2, value="DEBT PAYMENTS")
    style_section(c)
    ws_mb.merge_cells(start_row=r, start_column=2, end_row=r, end_column=15)
    debt_base = r + 1

    debt_items = [
        ("Vehicle Financing", "Start!D23"),
        ("Furniture Financing", "Start!D24"),
        ("Computer Financing", "Start!D25"),
        ("Phone Financing", "Start!D26"),
        ("Other Debt", "Start!D27"),
    ]
    for i, (label, src) in enumerate(debt_items):
        r = debt_base + i
        ws_mb.cell(row=r, column=2, value=label).font = Font(size=11, name="Calibri")
        ws_mb.cell(row=r, column=3, value="Debt").font = Font(italic=True, size=10, color="666666", name="Calibri")
        for m in range(1, 13):
            c = ws_mb.cell(row=r, column=3 + m, value=f"={src}")
            style_xsheet(c)
            c.number_format = '"$"#,##0.00'

    r = debt_base + len(debt_items)
    ws_mb.cell(row=r, column=2, value="Total Debt Payments").font = Font(bold=True, size=11, name="Calibri")
    for m in range(1, 13):
        col = get_column_letter(3 + m)
        c = ws_mb.cell(row=r, column=3 + m, value=f"=SUM({col}{debt_base}:{col}{r-1})")
        style_formula(c, bold=True)
        c.number_format = '"$"#,##0.00'
        c.border = header_border

    # Asset Transfers
    r = r + 2
    c = ws_mb.cell(row=r, column=2, value="ASSET TRANSFERS / SAVINGS")
    style_section(c)
    ws_mb.merge_cells(start_row=r, start_column=2, end_row=r, end_column=15)
    save_base = r + 1

    save_items = [
        ("Emergency Savings", "Start!D31"),
        ("TFSA", "Start!D32"),
        ("RRSP", "Start!D33"),
        ("FHSA", "Start!D34"),
        ("RESP", "Start!D35"),
        ("Other Savings", "Start!D36"),
    ]
    for i, (label, src) in enumerate(save_items):
        r = save_base + i
        ws_mb.cell(row=r, column=2, value=label).font = Font(size=11, name="Calibri")
        ws_mb.cell(row=r, column=3, value="Asset Transfer").font = Font(italic=True, size=10, color="666666", name="Calibri")
        for m in range(1, 13):
            c = ws_mb.cell(row=r, column=3 + m, value=f"={src}")
            style_xsheet(c)
            c.number_format = '"$"#,##0.00'

    r = save_base + len(save_items)
    ws_mb.cell(row=r, column=2, value="Total Asset Transfers").font = Font(bold=True, size=11, name="Calibri")
    for m in range(1, 13):
        col = get_column_letter(3 + m)
        c = ws_mb.cell(row=r, column=3 + m, value=f"=SUM({col}{save_base}:{col}{r-1})")
        style_formula(c, bold=True)
        c.number_format = '"$"#,##0.00'
        c.border = header_border

    # Bottom summary
    r = r + 2
    ws_mb.cell(row=r, column=2, value="Total Monthly Commitments").font = Font(bold=True, size=11, name="Calibri")
    for m in range(1, 13):
        col = get_column_letter(3 + m)
        c = ws_mb.cell(row=r, column=3 + m, value=f"={col}20+{col}{debt_base+5}+{col}{save_base+6}")
        style_formula(c, bold=True)
        c.number_format = '"$"#,##0.00'
        c.border = header_border

    r = r + 1
    ws_mb.cell(row=r, column=2, value="Cash Remaining").font = Font(bold=True, size=11, name="Calibri")
    for m in range(1, 13):
        col = get_column_letter(3 + m)
        c = ws_mb.cell(row=r, column=3 + m, value=f"={col}7-{col}{r-1}")
        style_formula(c, bold=True)
        c.number_format = '"$"#,##0.00'
        c.border = header_border

    r = r + 1
    ws_mb.cell(row=r, column=2, value="Savings Rate").font = Font(bold=True, size=11, name="Calibri")
    for m in range(1, 13):
        col = get_column_letter(3 + m)
        c = ws_mb.cell(row=r, column=3 + m, value=f"=IF({col}7=0,0,{col}{save_base+6}/{col}7)")
        style_formula(c, bold=True)
        c.number_format = '0.00%'

    # ── Sheet 3: Net Worth ──────────────────────────────────────────────────
    ws_nw = wb.create_sheet("Net Worth")
    ws_nw.sheet_view.showGridLines = False
    set_col_widths(ws_nw, [3, 32, 4, 20, 20, 15])

    r = 2
    ws_nw.merge_cells(start_row=r, start_column=2, end_row=r, end_column=5)
    c = ws_nw.cell(row=r, column=2, value="Net Worth Statement")
    style_title(c)
    ws_nw.row_dimensions[r].height = 28

    r = 4
    c = ws_nw.cell(row=r, column=2, value="ASSETS")
    style_header(c)
    ws_nw.merge_cells(start_row=r, start_column=2, end_row=r, end_column=4)

    r = 5
    write_input_row(ws_nw, r, "Chequing Account", 0, note="Liquid cash")
    r = 6
    write_input_row(ws_nw, r, "Savings Account", 0, note="High-interest savings")
    r = 7
    write_input_row(ws_nw, r, "TFSA Balance", 0, note="Tax-free investments")
    r = 8
    write_input_row(ws_nw, r, "RRSP Balance", 0, note="Retirement investments")
    r = 9
    write_input_row(ws_nw, r, "FHSA Balance", 0, note="First-home savings")
    r = 10
    write_input_row(ws_nw, r, "RESP Balance", 0, note="Education savings")
    r = 11
    write_input_row(ws_nw, r, "Other Investment Accounts", 0, note="Brokerage, etc.")
    r = 12
    write_input_row(ws_nw, r, "Vehicle Value", 0, note="Fair market value")
    r = 13
    write_input_row(ws_nw, r, "Furniture & Electronics Value", 0, note="Depreciated")
    r = 14
    write_formula_row(ws_nw, r, "Total Assets", "=SUM(D5:D13)", bold=True)
    ws_nw.cell(row=r, column=4).border = header_border

    r = 16
    c = ws_nw.cell(row=r, column=2, value="LIABILITIES")
    style_header(c)
    ws_nw.merge_cells(start_row=r, start_column=2, end_row=r, end_column=4)

    r = 17
    write_input_row(ws_nw, r, "Vehicle Loan Balance", 0, note="Remaining principal")
    r = 18
    write_input_row(ws_nw, r, "Furniture Loan Balance", 0, note="Remaining principal")
    r = 19
    write_input_row(ws_nw, r, "Computer Loan Balance", 0, note="Remaining principal")
    r = 20
    write_input_row(ws_nw, r, "Phone Loan Balance", 0, note="Remaining principal")
    r = 21
    write_input_row(ws_nw, r, "Other Debt", 0, note="Credit cards, etc.")
    r = 22
    write_formula_row(ws_nw, r, "Total Liabilities", "=SUM(D17:D21)", bold=True)
    ws_nw.cell(row=r, column=4).border = header_border

    r = 24
    write_formula_row(ws_nw, r, "NET WORTH", "=D14-D22", bold=True)
    c = ws_nw.cell(row=r, column=4)
    c.border = Border(bottom=Side(style='double', color='1F4E79'))
    c.font = Font(bold=True, size=14, color=CLR_FORMULA, name="Calibri")

    r = 26
    c = ws_nw.cell(row=r, column=2, value="NOTES")
    style_header(c)
    ws_nw.merge_cells(start_row=r, start_column=2, end_row=r, end_column=5)
    r = 27
    ws_nw.cell(row=r, column=2, value="Investment account balances (TFSA, RRSP, etc.) already include portfolio holdings.").font = Font(italic=True, size=10, color="666666")
    r = 28
    ws_nw.cell(row=r, column=2, value="Do NOT add portfolio line-items here — use the Portfolio sheet for holdings detail.").font = Font(italic=True, size=10, color="666666")

    # ── Sheet 4: Portfolio ──────────────────────────────────────────────────
    ws_port = wb.create_sheet("Portfolio")
    ws_port.sheet_view.showGridLines = False
    set_col_widths(ws_port, [3, 22, 14, 16, 16, 16, 18, 20, 20])

    r = 2
    ws_port.merge_cells(start_row=r, start_column=2, end_row=r, end_column=8)
    c = ws_port.cell(row=r, column=2, value="Investment Portfolio Holdings")
    style_title(c)
    ws_port.row_dimensions[r].height = 28

    # Price source info
    r = 4
    c = ws_port.cell(row=r, column=2, value="PRICE DATA SOURCE")
    style_header(c)
    ws_port.merge_cells(start_row=r, start_column=2, end_row=r, end_column=5)
    r = 5
    ws_port.cell(row=r, column=2, value="Source Name:").font = Font(bold=True, size=10, name="Calibri")
    ws_port.cell(row=r, column=3, value="Yahoo Finance (manual fallback)").font = Font(size=10, name="Calibri")
    r = 6
    ws_port.cell(row=r, column=2, value="Source URL:").font = Font(bold=True, size=10, name="Calibri")
    ws_port.cell(row=r, column=3, value="https://finance.yahoo.com/quote/").font = Font(size=10, name="Calibri")
    r = 7
    ws_port.cell(row=r, column=2, value="Last Updated:").font = Font(bold=True, size=10, name="Calibri")
    ws_port.cell(row=r, column=3, value="Enter date manually").font = Font(size=10, name="Calibri")

    # Holdings table header
    r = 9
    headers = ["Holding", "Ticker", "Shares", "Manual Price", "Market Value", "Allocation %", "Account", "Notes"]
    for i, h in enumerate(headers, 2):
        c = ws_port.cell(row=r, column=i, value=h)
        c.font = Font(bold=True, size=11, name="Calibri")
        c.fill = PatternFill(start_color=CLR_HEADER, end_color=CLR_HEADER, fill_type="solid")
        c.alignment = Alignment(horizontal='center', vertical='center')

    # Holdings rows
    holdings = [
        ("SPUS ETF", "SPUS", 0, 0, "TFSA", "Wahed FTSE USA Shariah ETF"),
        ("SPTE ETF", "SPTE", 0, 0, "TFSA", "SPDR Portfolio S&P 500 Top 500 ETF"),
        ("Cash / Money Market", "CASH", 0, 1, "TFSA", "Holdings within TFSA"),
        ("SPUS ETF", "SPUS", 0, 0, "RRSP", "Wahed FTSE USA Shariah ETF"),
        ("SPTE ETF", "SPTE", 0, 0, "RRSP", "SPDR Portfolio S&P 500 Top 500 ETF"),
        ("Cash / Money Market", "CASH", 0, 1, "RRSP", "Holdings within RRSP"),
        ("SPUS ETF", "SPUS", 0, 0, "FHSA", "Wahed FTSE USA Shariah ETF"),
        ("SPTE ETF", "SPTE", 0, 0, "FHSA", "SPDR Portfolio S&P 500 Top 500 ETF"),
        ("Cash / Money Market", "CASH", 0, 1, "FHSA", "Holdings within FHSA"),
        ("SPUS ETF", "SPUS", 0, 0, "RESP", "Wahed FTSE USA Shariah ETF"),
        ("SPTE ETF", "SPTE", 0, 0, "RESP", "SPDR Portfolio S&P 500 Top 500 ETF"),
        ("Cash / Money Market", "CASH", 0, 1, "RESP", "Holdings within RESP"),
    ]

    base_r = 10
    for i, (name, ticker, shares, price, account, note) in enumerate(holdings):
        r = base_r + i
        ws_port.cell(row=r, column=2, value=name).font = Font(size=11, name="Calibri")
        ws_port.cell(row=r, column=3, value=ticker).font = Font(size=11, name="Calibri")
        c_shares = ws_port.cell(row=r, column=4, value=shares)
        style_input(c_shares)
        c_shares.number_format = '#,##0.0000'
        c_price = ws_port.cell(row=r, column=5, value=price)
        style_input(c_price)
        c_price.number_format = '"$"#,##0.00'
        # Market value formula
        col_shares = get_column_letter(4)
        col_price = get_column_letter(5)
        c_mv = ws_port.cell(row=r, column=6, value=f"={col_shares}{r}*{col_price}{r}")
        style_formula(c_mv)
        c_mv.number_format = '"$"#,##0.00'
        # Account
        ws_port.cell(row=r, column=8, value=account).font = Font(size=11, name="Calibri")
        ws_port.cell(row=r, column=9, value=note).font = Font(italic=True, size=9, color="666666", name="Calibri")

    # Allocation % formula (after total is known)
    total_row = base_r + len(holdings)
    c = ws_port.cell(row=total_row, column=2, value="Total Portfolio Value")
    c.font = Font(bold=True, size=11, name="Calibri")
    col_mv = get_column_letter(6)
    c_total = ws_port.cell(row=total_row, column=6, value=f"=SUM({col_mv}{base_r}:{col_mv}{total_row-1})")
    style_formula(c_total, bold=True)
    c_total.number_format = '"$"#,##0.00'
    c_total.border = header_border

    for i in range(len(holdings)):
        r = base_r + i
        col_mv = get_column_letter(6)
        col_total = get_column_letter(6)
        c_alloc = ws_port.cell(row=r, column=7, value=f"=IF({col_total}{total_row}=0,0,{col_mv}{r}/{col_total}{total_row})")
        style_formula(c_alloc)
        c_alloc.number_format = '0.00%'

    # Microsoft 365 optional instruction area
    r = total_row + 3
    c = ws_port.cell(row=r, column=2, value="OPTIONAL: Microsoft 365 Automatic Price Feed Instructions")
    style_header(c)
    ws_port.merge_cells(start_row=r, start_column=2, end_row=r, end_column=8)
    r = r + 1
    ws_port.cell(row=r, column=2, value="For Excel 365 subscribers only — do NOT enter these as active formulas in older Excel.").font = Font(italic=True, size=10, color=CLR_EXTERNAL, name="Calibri")
    r = r + 1
    ws_port.cell(row=r, column=2, value="In an unused cell, enter: =STOCKHISTORY(\"SPUS\",TODAY()-5,TODAY(),0,1)").font = Font(size=10, name="Calibri")
    r = r + 1
    ws_port.cell(row=r, column=2, value="This returns closing prices for SPUS over the last 5 trading days.").font = Font(size=10, name="Calibri")
    r = r + 1
    ws_port.cell(row=r, column=2, value="Copy the latest price into the Manual Price column above (blue cells).").font = Font(size=10, name="Calibri")
    r = r + 1
    ws_port.cell(row=r, column=2, value="STOCKHISTORY requires Microsoft 365 (Excel 2021+) with internet connectivity.").font = Font(size=10, name="Calibri")
    r = r + 1
    ws_port.cell(row=r, column=2, value="If STOCKHISTORY returns #NAME?, your Excel version does not support it — use manual prices.").font = Font(size=10, name="Calibri")

    # Freeze panes for portfolio
    ws_port.freeze_panes = "B10"

    wb.save(SIMPLE_PATH)
    print(f"Saved: {SIMPLE_PATH}")
    return SIMPLE_PATH


# ═════════════════════════════════════════════════════════════════════════════
# WORKBOOK 2: DETAILED FIRST-YEAR FAMILY FINANCIAL PLANNER
# ═════════════════════════════════════════════════════════════════════════════

def build_detailed_planner():
    wb = Workbook()
    wb.remove(wb.active)

    # ── Sheet 1: Start/Setup ────────────────────────────────────────────────
    ws_setup = wb.create_sheet("Start-Setup")
    ws_setup.sheet_view.showGridLines = False
    set_col_widths(ws_setup, [3, 36, 4, 20, 30, 15])

    r = 2
    ws_setup.merge_cells(start_row=r, start_column=2, end_row=r, end_column=5)
    c = ws_setup.cell(row=r, column=2, value="First-Year Family Financial Planner — Setup")
    style_title(c)
    ws_setup.row_dimensions[r].height = 28

    r = 4
    c = ws_setup.cell(row=r, column=2, value="HOUSEHOLD PROFILE")
    style_header(c)
    ws_setup.merge_cells(start_row=r, start_column=2, end_row=r, end_column=5)

    r = 5
    write_input_row(ws_setup, r, "Primary Income (monthly, net)", 0, note="After-tax take-home")
    r = 6
    write_input_row(ws_setup, r, "Secondary Income (monthly, net)", 0, note="Partner / side income")
    r = 7
    write_input_row(ws_setup, r, "Expected Annual Bonus", 0, note="Variable / year-end")
    r = 8
    write_formula_row(ws_setup, r, "Total Annual Income", "=(D5+D6)*12+D7", bold=True)
    ws_setup.cell(row=r, column=4).border = header_border

    r = 10
    c = ws_setup.cell(row=r, column=2, value="TAX & WITHHOLDING ASSUMPTIONS")
    style_header(c)
    ws_setup.merge_cells(start_row=r, start_column=2, end_row=r, end_column=5)

    r = 11
    write_input_row(ws_setup, r, "Federal Tax Rate", 0.20, note="Effective rate as decimal")
    ws_setup.cell(row=r, column=4).number_format = '0.00%'
    r = 12
    write_input_row(ws_setup, r, "Provincial Tax Rate", 0.10, note="Effective rate as decimal")
    ws_setup.cell(row=r, column=4).number_format = '0.00%'
    r = 13
    write_input_row(ws_setup, r, "CPP / EI / Other Deductions Rate", 0.07, note="Payroll deductions")
    ws_setup.cell(row=r, column=4).number_format = '0.00%'
    r = 14
    write_formula_row(ws_setup, r, "Total Withholding Rate", "=D11+D12+D13", bold=True)
    ws_setup.cell(row=r, column=4).number_format = '0.00%'
    ws_setup.cell(row=r, column=4).border = header_border

    r = 16
    c = ws_setup.cell(row=r, column=2, value="SAVINGS & INVESTMENT TARGETS")
    style_header(c)
    ws_setup.merge_cells(start_row=r, start_column=2, end_row=r, end_column=5)

    r = 17
    write_input_row(ws_setup, r, "Emergency Fund Target (months of expenses)", 6, note="Months of consumption")
    ws_setup.cell(row=r, column=4).number_format = '0'
    r = 18
    write_input_row(ws_setup, r, "Emergency Fund Monthly Contribution", 0, note="Auto-transfer")
    r = 19
    write_input_row(ws_setup, r, "TFSA Annual Room", 7000, note="2024 limit — check CRA")
    r = 20
    write_input_row(ws_setup, r, "TFSA Monthly Contribution", 0, note="Auto-transfer")
    r = 21
    write_input_row(ws_setup, r, "RRSP Annual Room (% of income)", 0.18, note="18% of earned income")
    ws_setup.cell(row=r, column=4).number_format = '0.00%'
    r = 22
    write_input_row(ws_setup, r, "RRSP Monthly Contribution", 0, note="Auto-transfer")
    r = 23
    write_input_row(ws_setup, r, "FHSA Annual Room", 8000, note="2024 limit — check CRA")
    r = 24
    write_input_row(ws_setup, r, "FHSA Monthly Contribution", 0, note="Auto-transfer")
    r = 25
    write_input_row(ws_setup, r, "RESP Annual Contribution Target", 2500, note="For CESG matching")
    r = 26
    write_input_row(ws_setup, r, "RESP Monthly Contribution", 0, note="Auto-transfer")
    r = 27
    write_input_row(ws_setup, r, "Number of Children", 0, note="For RESP planning")
    ws_setup.cell(row=r, column=4).number_format = '0'
    r = 28
    write_formula_row(ws_setup, r, "RESP per Child (monthly)", "=IF(D27=0,0,D26/D27)", bold=True)
    ws_setup.cell(row=r, column=4).number_format = '"$"#,##0.00'

    r = 30
    c = ws_setup.cell(row=r, column=2, value="NOTES")
    style_header(c)
    ws_setup.merge_cells(start_row=r, start_column=2, end_row=r, end_column=5)
    r = 31
    ws_setup.cell(row=r, column=2, value="All blue cells are YOUR inputs. Update rates annually.").font = Font(italic=True, size=10, color="666666")
    r = 32
    ws_setup.cell(row=r, column=2, value="TFSA/RRSP/FHSA/RESP limits change yearly — verify at canada.ca/cra.").font = Font(italic=True, size=10, color="666666")

    # ── Sheet 2: Income & Commitments ───────────────────────────────────────
    ws_inc = wb.create_sheet("Income & Commitments")
    ws_inc.sheet_view.showGridLines = False
    set_col_widths(ws_inc, [3, 32, 14] + [14] * 12)

    r = 2
    ws_inc.merge_cells(start_row=r, start_column=2, end_row=r, end_column=14)
    c = ws_inc.cell(row=r, column=2, value="Monthly Income & Recurring Commitments")
    style_title(c)
    ws_inc.row_dimensions[r].height = 28

    r = 4
    ws_inc.cell(row=r, column=2, value="Category").font = Font(bold=True, size=11, name="Calibri")
    ws_inc.cell(row=r, column=3, value="Type").font = Font(bold=True, size=11, name="Calibri")
    for m in range(1, 13):
        c = ws_inc.cell(row=r, column=3 + m, value=f"Month {m}")
        c.font = Font(bold=True, size=10, name="Calibri")
        c.fill = PatternFill(start_color=CLR_HEADER, end_color=CLR_HEADER, fill_type="solid")
        c.alignment = Alignment(horizontal='center', vertical='center')

    # Income
    r = 5
    ws_inc.cell(row=r, column=2, value="Primary Income").font = Font(size=11, name="Calibri")
    ws_inc.cell(row=r, column=3, value="Income").font = Font(italic=True, size=10, color="666666", name="Calibri")
    for m in range(1, 13):
        c = ws_inc.cell(row=r, column=3 + m, value="='Start-Setup'!D5")
        style_xsheet(c)
        c.number_format = '"$"#,##0.00'

    r = 6
    ws_inc.cell(row=r, column=2, value="Secondary Income").font = Font(size=11, name="Calibri")
    ws_inc.cell(row=r, column=3, value="Income").font = Font(italic=True, size=10, color="666666", name="Calibri")
    for m in range(1, 13):
        c = ws_inc.cell(row=r, column=3 + m, value="='Start-Setup'!D6")
        style_xsheet(c)
        c.number_format = '"$"#,##0.00'

    r = 7
    ws_inc.cell(row=r, column=2, value="Bonus (monthly prorated)").font = Font(size=11, name="Calibri")
    ws_inc.cell(row=r, column=3, value="Income").font = Font(italic=True, size=10, color="666666", name="Calibri")
    for m in range(1, 13):
        col = get_column_letter(3 + m)
        c = ws_inc.cell(row=r, column=3 + m, value=f"=IF({col}5+{col}6=0,0,'Start-Setup'!D7/12)")
        style_formula(c)
        c.number_format = '"$"#,##0.00'

    r = 8
    ws_inc.cell(row=r, column=2, value="Total Income").font = Font(bold=True, size=11, name="Calibri")
    for m in range(1, 13):
        col = get_column_letter(3 + m)
        c = ws_inc.cell(row=r, column=3 + m, value=f"=SUM({col}5:{col}7)")
        style_formula(c, bold=True)
        c.number_format = '"$"#,##0.00'
        c.border = header_border

    # Consumption
    r = 10
    c = ws_inc.cell(row=r, column=2, value="CONSUMPTION")
    style_section(c)
    ws_inc.merge_cells(start_row=r, start_column=2, end_row=r, end_column=14)

    consumption_rows_detailed = [
        ("Rent / Mortgage", 0, "Housing"),
        ("Auto Insurance", 0, "Vehicle insurance"),
        ("Apartment / Renters Insurance", 0, "Contents insurance"),
        ("Gas / Fuel", 0, "Transport fuel"),
        ("Groceries", 0, "Food & household"),
        ("Remittances", 0, "Family support abroad"),
        ("Phone (mobile)", 0, "Cell plans"),
        ("Electricity", 0, "Hydro / power"),
        ("Internet", 0, "Broadband"),
        ("Dining Out", 0, "Restaurants"),
        ("Clothing", 0, "Apparel"),
        ("Transport / Transit", 0, "Public transit, parking"),
        ("Healthcare (out-of-pocket)", 0, "Dentist, pharmacy"),
        ("Other Consumption", 0, "Miscellaneous"),
    ]

    # Store row references for later formula use
    cons_start_row = 11
    for i, (label, default, note) in enumerate(consumption_rows_detailed):
        r = cons_start_row + i
        ws_inc.cell(row=r, column=2, value=label).font = Font(size=11, name="Calibri")
        ws_inc.cell(row=r, column=3, value="Consumption").font = Font(italic=True, size=10, color="666666", name="Calibri")
        for m in range(1, 13):
            c = ws_inc.cell(row=r, column=3 + m, value=default)
            style_input(c)
            c.number_format = '"$"#,##0.00'

    r = cons_start_row + len(consumption_rows_detailed)
    ws_inc.cell(row=r, column=2, value="Total Consumption").font = Font(bold=True, size=11, name="Calibri")
    for m in range(1, 13):
        col = get_column_letter(3 + m)
        c = ws_inc.cell(row=r, column=3 + m, value=f"=SUM({col}{cons_start_row}:{col}{r-1})")
        style_formula(c, bold=True)
        c.number_format = '"$"#,##0.00'
        c.border = header_border
    total_cons_row = r

    # Debt Payments
    r = r + 2
    c = ws_inc.cell(row=r, column=2, value="DEBT PAYMENTS")
    style_section(c)
    ws_inc.merge_cells(start_row=r, start_column=2, end_row=r, end_column=14)
    debt_start_row = r + 1

    debt_rows_detailed = [
        ("Vehicle Financing", 0, "Car loan"),
        ("Furniture Financing", 0, "Furniture installment"),
        ("Computer Financing", 0, "Laptop/desktop payment"),
        ("Phone Financing", 0, "Device installment"),
        ("Credit Card Minimum", 0, "Revolving debt"),
        ("Other Debt", 0, "Personal loans"),
    ]
    for i, (label, default, note) in enumerate(debt_rows_detailed):
        r = debt_start_row + i
        ws_inc.cell(row=r, column=2, value=label).font = Font(size=11, name="Calibri")
        ws_inc.cell(row=r, column=3, value="Debt").font = Font(italic=True, size=10, color="666666", name="Calibri")
        for m in range(1, 13):
            c = ws_inc.cell(row=r, column=3 + m, value=default)
            style_input(c)
            c.number_format = '"$"#,##0.00'

    r = debt_start_row + len(debt_rows_detailed)
    ws_inc.cell(row=r, column=2, value="Total Debt Payments").font = Font(bold=True, size=11, name="Calibri")
    for m in range(1, 13):
        col = get_column_letter(3 + m)
        c = ws_inc.cell(row=r, column=3 + m, value=f"=SUM({col}{debt_start_row}:{col}{r-1})")
        style_formula(c, bold=True)
        c.number_format = '"$"#,##0.00'
        c.border = header_border
    total_debt_row = r

    # Asset Transfers / Savings
    r = r + 2
    c = ws_inc.cell(row=r, column=2, value="ASSET TRANSFERS / SAVINGS")
    style_section(c)
    ws_inc.merge_cells(start_row=r, start_column=2, end_row=r, end_column=14)
    save_start_row = r + 1

    save_rows_detailed = [
        ("Emergency Savings", "='Start-Setup'!D18"),
        ("TFSA Contribution", "='Start-Setup'!D20"),
        ("RRSP Contribution", "='Start-Setup'!D22"),
        ("FHSA Contribution", "='Start-Setup'!D24"),
        ("RESP Contribution", "='Start-Setup'!D26"),
        ("Other Savings / Investments", 0),
    ]
    for i, item in enumerate(save_rows_detailed):
        r = save_start_row + i
        label = item[0]
        src = item[1]
        ws_inc.cell(row=r, column=2, value=label).font = Font(size=11, name="Calibri")
        ws_inc.cell(row=r, column=3, value="Asset Transfer").font = Font(italic=True, size=10, color="666666", name="Calibri")
        for m in range(1, 13):
            if isinstance(src, str):
                c = ws_inc.cell(row=r, column=3 + m, value=src)
                style_xsheet(c)
            else:
                c = ws_inc.cell(row=r, column=3 + m, value=src)
                style_input(c)
            c.number_format = '"$"#,##0.00'

    r = save_start_row + len(save_rows_detailed)
    ws_inc.cell(row=r, column=2, value="Total Asset Transfers").font = Font(bold=True, size=11, name="Calibri")
    for m in range(1, 13):
        col = get_column_letter(3 + m)
        c = ws_inc.cell(row=r, column=3 + m, value=f"=SUM({col}{save_start_row}:{col}{r-1})")
        style_formula(c, bold=True)
        c.number_format = '"$"#,##0.00'
        c.border = header_border
    total_save_row = r

    # Summary rows
    r = r + 2
    ws_inc.cell(row=r, column=2, value="Total Monthly Commitments").font = Font(bold=True, size=11, name="Calibri")
    for m in range(1, 13):
        col = get_column_letter(3 + m)
        c = ws_inc.cell(row=r, column=3 + m, value=f"={col}{total_cons_row}+{col}{total_debt_row}+{col}{total_save_row}")
        style_formula(c, bold=True)
        c.number_format = '"$"#,##0.00'
        c.border = header_border
    total_commit_row = r

    r = r + 1
    ws_inc.cell(row=r, column=2, value="Cash Remaining").font = Font(bold=True, size=11, name="Calibri")
    for m in range(1, 13):
        col = get_column_letter(3 + m)
        c = ws_inc.cell(row=r, column=3 + m, value=f"={col}8-{col}{total_commit_row}")
        style_formula(c, bold=True)
        c.number_format = '"$"#,##0.00'
        c.border = header_border

    r = r + 1
    ws_inc.cell(row=r, column=2, value="Savings / Investment Rate").font = Font(bold=True, size=11, name="Calibri")
    for m in range(1, 13):
        col = get_column_letter(3 + m)
        c = ws_inc.cell(row=r, column=3 + m, value=f"=IF({col}8=0,0,{col}{total_save_row}/{col}8)")
        style_formula(c, bold=True)
        c.number_format = '0.00%'

    r = r + 1
    ws_inc.cell(row=r, column=2, value="Consumption Rate").font = Font(bold=True, size=11, name="Calibri")
    for m in range(1, 13):
        col = get_column_letter(3 + m)
        c = ws_inc.cell(row=r, column=3 + m, value=f"=IF({col}8=0,0,{col}{total_cons_row}/{col}8)")
        style_formula(c, bold=True)
        c.number_format = '0.00%'

    r = r + 1
    ws_inc.cell(row=r, column=2, value="Debt Payment Rate").font = Font(bold=True, size=11, name="Calibri")
    for m in range(1, 13):
        col = get_column_letter(3 + m)
        c = ws_inc.cell(row=r, column=3 + m, value=f"=IF({col}8=0,0,{col}{total_debt_row}/{col}8)")
        style_formula(c, bold=True)
        c.number_format = '0.00%'

    # ── Sheet 3: First-Year/Irregular ───────────────────────────────────────
    ws_irr = wb.create_sheet("First-Year Irregular")
    ws_irr.sheet_view.showGridLines = False
    set_col_widths(ws_irr, [3, 32, 18, 18, 18, 20, 30])

    r = 2
    ws_irr.merge_cells(start_row=r, start_column=2, end_row=r, end_column=6)
    c = ws_irr.cell(row=r, column=2, value="First-Year / Irregular Expenses")
    style_title(c)
    ws_irr.row_dimensions[r].height = 28

    r = 4
    headers = ["Item", "Estimated Cost", "Month", "Payment Method", "Category", "Notes"]
    for i, h in enumerate(headers, 2):
        c = ws_irr.cell(row=r, column=i, value=h)
        c.font = Font(bold=True, size=11, name="Calibri")
        c.fill = PatternFill(start_color=CLR_HEADER, end_color=CLR_HEADER, fill_type="solid")
        c.alignment = Alignment(horizontal='center', vertical='center')

    irregular_items = [
        ("Security Deposit (rent)", 2000, "Month 1", "Cash", "Housing", "Typically 1 month rent"),
        ("Vehicle Down Payment", 5000, "Month 1", "Cash / Financing", "Transport", "Or full purchase"),
        ("Vehicle Registration / Plates", 300, "Month 1", "Cash", "Transport", "Province-dependent"),
        ("Furniture (bed, sofa, table)", 3000, "Month 1", "Financing", "Housing", "Essential furnishings"),
        ("Computer / Laptop", 1200, "Month 1", "Financing", "Work", "Required for employment"),
        ("Smartphone", 800, "Month 1", "Financing", "Communication", "Device only"),
        ("Winter Clothing", 500, "Month 2", "Cash", "Clothing", "Cold-climate essentials"),
        ("Kitchen Appliances", 400, "Month 2", "Cash", "Housing", "Microwave, cookware, etc."),
        ("Moving Costs", 800, "Month 1", "Cash", "Housing", "Movers, boxes, truck"),
        ("Driver's License / ID", 150, "Month 1", "Cash", "Admin", "Provincial licensing"),
        ("Bank Account Setup / Fees", 50, "Month 1", "Cash", "Admin", "New account charges"),
        ("Phone Plan Setup", 100, "Month 1", "Cash", "Communication", "Activation fees"),
        ("Internet Installation", 100, "Month 1", "Cash", "Housing", "Router, technician"),
        ("Immigration / Legal Fees", 500, "Month 1", "Cash", "Admin", "Residual legal costs"),
        ("First-Year Total", None, "", "", "", "Sum of all first-year items"),
    ]

    base_r = 5
    for i, (item, cost, month, method, cat, note) in enumerate(irregular_items):
        r = base_r + i
        ws_irr.cell(row=r, column=2, value=item).font = Font(bold=(cost is None), size=11, name="Calibri")
        if cost is not None:
            c = ws_irr.cell(row=r, column=3, value=cost)
            style_input(c)
            c.number_format = '"$"#,##0.00'
        else:
            c = ws_irr.cell(row=r, column=3, value=f"=SUM(C{base_r}:C{r-1})")
            style_formula(c, bold=True)
            c.number_format = '"$"#,##0.00'
            c.border = header_border
        ws_irr.cell(row=r, column=4, value=month).font = Font(size=11, name="Calibri")
        ws_irr.cell(row=r, column=5, value=method).font = Font(size=11, name="Calibri")
        ws_irr.cell(row=r, column=6, value=cat).font = Font(size=11, name="Calibri")
        ws_irr.cell(row=r, column=7, value=note).font = Font(italic=True, size=9, color="666666", name="Calibri")

    r = base_r + len(irregular_items) + 2
    c = ws_irr.cell(row=r, column=2, value="MONTHLY IMPACT (if financed over 12 months)")
    style_header(c)
    ws_irr.merge_cells(start_row=r, start_column=2, end_row=r, end_column=5)
    r = r + 1
    total_irr_row = base_r + len(irregular_items) - 1
    write_formula_row(ws_irr, r, "Approx. Monthly Add-on", f"=C{total_irr_row}/12", bold=True)
    ws_irr.cell(row=r, column=4, value="Add to debt payments if financed").font = Font(italic=True, size=10, color="666666")

    # ── Sheet 4: Automated Goals ────────────────────────────────────────────
    ws_goals = wb.create_sheet("Automated Goals")
    ws_goals.sheet_view.showGridLines = False
    set_col_widths(ws_goals, [3, 28, 16, 16, 16, 16, 16, 20, 25])

    r = 2
    ws_goals.merge_cells(start_row=r, start_column=2, end_row=r, end_column=8)
    c = ws_goals.cell(row=r, column=2, value="Automated Savings & Investment Goals")
    style_title(c)
    ws_goals.row_dimensions[r].height = 28

    r = 4
    headers = ["Goal", "Monthly", "Annual Target", "12-Month Total", "Progress %", "On Track?", "Account", "Notes"]
    for i, h in enumerate(headers, 2):
        c = ws_goals.cell(row=r, column=i, value=h)
        c.font = Font(bold=True, size=11, name="Calibri")
        c.fill = PatternFill(start_color=CLR_HEADER, end_color=CLR_HEADER, fill_type="solid")
        c.alignment = Alignment(horizontal='center', vertical='center')

    goals_data = [
        ("Emergency Fund", "='Start-Setup'!D18", "='Start-Setup'!D17", "Emergency"),
        ("TFSA", "='Start-Setup'!D20", "='Start-Setup'!D19", "TFSA"),
        ("RRSP", "='Start-Setup'!D22", "='Start-Setup'!D21*'Start-Setup'!D8", "RRSP"),
        ("FHSA", "='Start-Setup'!D24", "='Start-Setup'!D23", "FHSA"),
        ("RESP", "='Start-Setup'!D26", "='Start-Setup'!D25", "RESP"),
    ]

    base_r = 5
    for i, (goal, monthly, annual, account) in enumerate(goals_data):
        r = base_r + i
        ws_goals.cell(row=r, column=2, value=goal).font = Font(size=11, name="Calibri")
        c_monthly = ws_goals.cell(row=r, column=3, value=monthly)
        style_xsheet(c_monthly)
        c_monthly.number_format = '"$"#,##0.00'
        c_annual = ws_goals.cell(row=r, column=4, value=annual)
        style_xsheet(c_annual)
        c_annual.number_format = '"$"#,##0.00'
        # 12-month total
        c = ws_goals.cell(row=r, column=5, value=f"=C{r}*12")
        style_formula(c)
        c.number_format = '"$"#,##0.00'
        # Progress % (compares 12-month total to annual target)
        c = ws_goals.cell(row=r, column=6, value=f"=IF(D{r}=0,0,E{r}/D{r})")
        style_formula(c)
        c.number_format = '0.00%'
        # On Track?
        c = ws_goals.cell(row=r, column=7, value=f"=IF(F{r}>=1,\"Yes\",IF(F{r}>=0.8,\"Close\",\"Behind\"))")
        style_formula(c)
        ws_goals.cell(row=r, column=8, value=account).font = Font(size=11, name="Calibri")
        ws_goals.cell(row=r, column=9, value="Auto-contribution target").font = Font(italic=True, size=9, color="666666", name="Calibri")

    r = base_r + len(goals_data)
    ws_goals.cell(row=r, column=2, value="TOTAL").font = Font(bold=True, size=11, name="Calibri")
    for col in range(3, 6):
        cl = get_column_letter(col)
        c = ws_goals.cell(row=r, column=col, value=f"=SUM({cl}{base_r}:{cl}{r-1})")
        style_formula(c, bold=True)
        c.number_format = '"$"#,##0.00'
        c.border = header_border

    r = r + 2
    c = ws_goals.cell(row=r, column=2, value="CESG MATCHING (RESP)")
    style_header(c)
    ws_goals.merge_cells(start_row=r, start_column=2, end_row=r, end_column=5)
    r = r + 1
    write_formula_row(ws_goals, r, "Annual RESP Contribution", "='Start-Setup'!D25", is_xsheet=True)
    ws_goals.cell(row=r, column=4).number_format = '"$"#,##0.00'
    r = r + 1
    write_formula_row(ws_goals, r, "Basic CESG (20% match, capped $500/yr)", f"=MIN(D{r-1}*0.2,500)", bold=True)
    ws_goals.cell(row=r, column=4).number_format = '"$"#,##0.00'
    r = r + 1
    write_formula_row(ws_goals, r, "Additional CESG (if eligible, low income)", 0, bold=True)
    c = ws_goals.cell(row=r, column=4)
    style_input(c)
    c.number_format = '"$"#,##0.00'
    r = r + 1
    write_formula_row(ws_goals, r, "Total CESG Received", f"=D{r-2}+D{r-1}", bold=True)
    ws_goals.cell(row=r, column=4).border = header_border
    ws_goals.cell(row=r, column=4).number_format = '"$"#,##0.00'

    r = r + 2
    c = ws_goals.cell(row=r, column=2, value="TAX SHELTER ROOM TRACKING")
    style_header(c)
    ws_goals.merge_cells(start_row=r, start_column=2, end_row=r, end_column=5)
    r = r + 1
    headers2 = ["Account", "Annual Room", "Contributed (projected)", "Remaining Room"]
    for i, h in enumerate(headers2, 2):
        c = ws_goals.cell(row=r, column=i, value=h)
        c.font = Font(bold=True, size=10, name="Calibri")
        c.fill = PatternFill(start_color=CLR_HEADER, end_color=CLR_HEADER, fill_type="solid")
    tax_row = r + 1
    tax_accounts = [
        ("TFSA", "='Start-Setup'!D19", f"='Automated Goals'!E{base_r}"),
        ("RRSP", "='Start-Setup'!D21*'Start-Setup'!D8", f"='Automated Goals'!E{base_r+2}"),
        ("FHSA", "='Start-Setup'!D23", f"='Automated Goals'!E{base_r+3}"),
    ]
    for i, (acc, room, contrib) in enumerate(tax_accounts):
        r = tax_row + i
        ws_goals.cell(row=r, column=2, value=acc).font = Font(size=11, name="Calibri")
        c_room = ws_goals.cell(row=r, column=3, value=room)
        style_xsheet(c_room)
        c_room.number_format = '"$"#,##0.00'
        c_contrib = ws_goals.cell(row=r, column=4, value=contrib)
        style_xsheet(c_contrib)
        c_contrib.number_format = '"$"#,##0.00'
        c_rem = ws_goals.cell(row=r, column=5, value=f"=C{r}-D{r}")
        style_formula(c_rem)
        c_rem.number_format = '"$"#,##0.00'

    # ── Sheet 5: Debt ───────────────────────────────────────────────────────
    ws_debt = wb.create_sheet("Debt")
    ws_debt.sheet_view.showGridLines = False
    set_col_widths(ws_debt, [3, 28, 16, 16, 16, 16, 16, 20, 25])

    r = 2
    ws_debt.merge_cells(start_row=r, start_column=2, end_row=r, end_column=8)
    c = ws_debt.cell(row=r, column=2, value="Debt Summary & Amortization")
    style_title(c)
    ws_debt.row_dimensions[r].height = 28

    r = 4
    headers = ["Debt", "Original Principal", "Interest Rate", "Monthly Payment", "Months Remaining", "Balance", "Total Interest", "Type", "Notes"]
    for i, h in enumerate(headers, 2):
        c = ws_debt.cell(row=r, column=i, value=h)
        c.font = Font(bold=True, size=11, name="Calibri")
        c.fill = PatternFill(start_color=CLR_HEADER, end_color=CLR_HEADER, fill_type="solid")
        c.alignment = Alignment(horizontal='center', vertical='center')

    debt_data = [
        ("Vehicle Loan", 25000, 0.07, 0, 60, "Auto"),
        ("Furniture Financing", 3000, 0.15, 0, 24, "Retail"),
        ("Computer Financing", 1200, 0.12, 0, 12, "Retail"),
        ("Phone Financing", 800, 0.10, 0, 24, "Retail"),
        ("Credit Card Balance", 0, 0.20, 0, 0, "Revolving"),
        ("Other Debt", 0, 0.08, 0, 0, "Personal"),
    ]

    base_r = 5
    for i, (name, principal, rate, payment, months, dtype) in enumerate(debt_data):
        r = base_r + i
        ws_debt.cell(row=r, column=2, value=name).font = Font(size=11, name="Calibri")
        c_prin = ws_debt.cell(row=r, column=3, value=principal)
        style_input(c_prin)
        c_prin.number_format = '"$"#,##0.00'
        c_rate = ws_debt.cell(row=r, column=4, value=rate)
        style_input(c_rate)
        c_rate.number_format = '0.00%'
        c_pay = ws_debt.cell(row=r, column=5, value=payment)
        style_input(c_pay)
        c_pay.number_format = '"$"#,##0.00'
        c_months = ws_debt.cell(row=r, column=6, value=months)
        style_input(c_months)
        c_months.number_format = '0'
        # Remaining balance formula: FV of annuity
        # =PV(rate/12, months, -payment)  (simplified, assumes payment starts now)
        # Use IF to avoid errors when payment is 0
        c_bal = ws_debt.cell(row=r, column=7, value=f"=IF(OR(D{r}=0,E{r}=0,F{r}=0),C{r},PV(D{r}/12,F{r},-E{r}))")
        style_formula(c_bal)
        c_bal.number_format = '"$"#,##0.00'
        # Total interest = payment * months - principal
        c_int = ws_debt.cell(row=r, column=8, value=f"=IF(OR(E{r}=0,F{r}=0),0,E{r}*F{r}-C{r})")
        style_formula(c_int)
        c_int.number_format = '"$"#,##0.00'
        ws_debt.cell(row=r, column=9, value=dtype).font = Font(size=11, name="Calibri")
        ws_debt.cell(row=r, column=10, value="Enter actual terms from lender").font = Font(italic=True, size=9, color="666666", name="Calibri")

    r = base_r + len(debt_data)
    ws_debt.cell(row=r, column=2, value="TOTAL").font = Font(bold=True, size=11, name="Calibri")
    for col in [3, 5, 7, 8]:
        cl = get_column_letter(col)
        c = ws_debt.cell(row=r, column=col, value=f"=SUM({cl}{base_r}:{cl}{r-1})")
        style_formula(c, bold=True)
        if col in [3, 5, 7, 8]:
            c.number_format = '"$"#,##0.00'
        c.border = header_border

    r = r + 2
    c = ws_debt.cell(row=r, column=2, value="DEBT-TO-INCOME RATIO")
    style_header(c)
    ws_debt.merge_cells(start_row=r, start_column=2, end_row=r, end_column=5)
    r = r + 1
    write_formula_row(ws_debt, r, "Total Monthly Debt Payments", f"=E{base_r+len(debt_data)}", bold=True)
    ws_debt.cell(row=r, column=4).number_format = '"$"#,##0.00'
    r = r + 1
    write_formula_row(ws_debt, r, "Gross Monthly Income (est.)", "='Start-Setup'!D8/12", bold=True, is_xsheet=True)
    ws_debt.cell(row=r, column=4).number_format = '"$"#,##0.00'
    r = r + 1
    write_formula_row(ws_debt, r, "Debt-to-Income Ratio", f"=IF(D{r-1}=0,0,D{r-2}/D{r-1})", bold=True)
    ws_debt.cell(row=r, column=4).number_format = '0.00%'
    ws_debt.cell(row=r, column=5, value="Benchmark: <36% for mortgage qualification").font = Font(italic=True, size=9, color="666666")

    # ── Sheet 6: Net Worth ──────────────────────────────────────────────────
    ws_nw2 = wb.create_sheet("Net Worth")
    ws_nw2.sheet_view.showGridLines = False
    set_col_widths(ws_nw2, [3, 32, 4, 20, 20, 15])

    r = 2
    ws_nw2.merge_cells(start_row=r, start_column=2, end_row=r, end_column=5)
    c = ws_nw2.cell(row=r, column=2, value="Net Worth Statement — Year-End Projection")
    style_title(c)
    ws_nw2.row_dimensions[r].height = 28

    r = 4
    c = ws_nw2.cell(row=r, column=2, value="ASSETS")
    style_header(c)
    ws_nw2.merge_cells(start_row=r, start_column=2, end_row=r, end_column=4)

    r = 5
    write_input_row(ws_nw2, r, "Chequing Account", 0, note="Liquid")
    r = 6
    write_input_row(ws_nw2, r, "High-Interest Savings", 0, note="Emergency fund")
    r = 7
    write_input_row(ws_nw2, r, "TFSA Account Balance", 0, note="Includes holdings")
    r = 8
    write_input_row(ws_nw2, r, "RRSP Account Balance", 0, note="Includes holdings")
    r = 9
    write_input_row(ws_nw2, r, "FHSA Account Balance", 0, note="Includes holdings")
    r = 10
    write_input_row(ws_nw2, r, "RESP Account Balance", 0, note="Includes holdings + CESG")
    r = 11
    write_input_row(ws_nw2, r, "Taxable Brokerage", 0, note="Non-registered")
    r = 12
    write_input_row(ws_nw2, r, "Vehicle Value (depreciated)", 0, note="Fair market value")
    r = 13
    write_input_row(ws_nw2, r, "Furniture & Electronics", 0, note="Depreciated")
    r = 14
    write_input_row(ws_nw2, r, "Other Assets", 0, note="Jewelry, collectibles")
    r = 15
    write_formula_row(ws_nw2, r, "Total Assets", "=SUM(D5:D14)", bold=True)
    ws_nw2.cell(row=r, column=4).border = header_border

    r = 17
    c = ws_nw2.cell(row=r, column=2, value="LIABILITIES")
    style_header(c)
    ws_nw2.merge_cells(start_row=r, start_column=2, end_row=r, end_column=4)

    r = 18
    write_input_row(ws_nw2, r, "Vehicle Loan Balance", 0, note="From Debt sheet")
    r = 19
    write_input_row(ws_nw2, r, "Furniture Loan Balance", 0, note="From Debt sheet")
    r = 20
    write_input_row(ws_nw2, r, "Computer Loan Balance", 0, note="From Debt sheet")
    r = 21
    write_input_row(ws_nw2, r, "Phone Loan Balance", 0, note="From Debt sheet")
    r = 22
    write_input_row(ws_nw2, r, "Credit Card Balance", 0, note="From Debt sheet")
    r = 23
    write_input_row(ws_nw2, r, "Other Debt", 0, note="From Debt sheet")
    r = 24
    write_formula_row(ws_nw2, r, "Total Liabilities", "=SUM(D18:D23)", bold=True)
    ws_nw2.cell(row=r, column=4).border = header_border

    r = 26
    write_formula_row(ws_nw2, r, "NET WORTH", "=D15-D24", bold=True)
    c = ws_nw2.cell(row=r, column=4)
    c.border = Border(bottom=Side(style='double', color='1F4E79'))
    c.font = Font(bold=True, size=14, color=CLR_FORMULA, name="Calibri")

    r = 28
    c = ws_nw2.cell(row=r, column=2, value="ASSET ALLOCATION")
    style_header(c)
    ws_nw2.merge_cells(start_row=r, start_column=2, end_row=r, end_column=4)

    alloc_items = [
        ("Cash & Equivalents", "=D5+D6"),
        ("Registered Investments", "=D7+D8+D9+D10"),
        ("Non-Registered Investments", "=D11"),
        ("Physical Assets", "=D12+D13+D14"),
    ]
    for i, (label, formula) in enumerate(alloc_items):
        r = 29 + i
        ws_nw2.cell(row=r, column=2, value=label).font = Font(size=11, name="Calibri")
        c = ws_nw2.cell(row=r, column=4, value=formula)
        style_formula(c)
        c.number_format = '"$"#,##0.00'
        c_pct = ws_nw2.cell(row=r, column=5, value=f"=IF($D$15=0,0,D{r}/$D$15)")
        style_formula(c_pct)
        c_pct.number_format = '0.00%'

    r = 29 + len(alloc_items)
    ws_nw2.cell(row=r, column=2, value="Total Check").font = Font(bold=True, size=11, name="Calibri")
    c = ws_nw2.cell(row=r, column=4, value=f"=SUM(D29:D{r-1})")
    style_formula(c, bold=True)
    c.number_format = '"$"#,##0.00'
    c.border = header_border

    # ── Sheet 7: Portfolio ──────────────────────────────────────────────────
    ws_port2 = wb.create_sheet("Portfolio")
    ws_port2.sheet_view.showGridLines = False
    set_col_widths(ws_port2, [3, 22, 14, 16, 16, 16, 18, 20, 20])

    r = 2
    ws_port2.merge_cells(start_row=r, start_column=2, end_row=r, end_column=8)
    c = ws_port2.cell(row=r, column=2, value="Investment Portfolio Holdings")
    style_title(c)
    ws_port2.row_dimensions[r].height = 28

    r = 4
    c = ws_port2.cell(row=r, column=2, value="PRICE DATA SOURCE")
    style_header(c)
    ws_port2.merge_cells(start_row=r, start_column=2, end_row=r, end_column=5)
    r = 5
    ws_port2.cell(row=r, column=2, value="Source Name:").font = Font(bold=True, size=10, name="Calibri")
    ws_port2.cell(row=r, column=3, value="Yahoo Finance (manual fallback)").font = Font(size=10, name="Calibri")
    r = 6
    ws_port2.cell(row=r, column=2, value="Source URL:").font = Font(bold=True, size=10, name="Calibri")
    ws_port2.cell(row=r, column=3, value="https://finance.yahoo.com/quote/").font = Font(size=10, name="Calibri")
    r = 7
    ws_port2.cell(row=r, column=2, value="Last Updated:").font = Font(bold=True, size=10, name="Calibri")
    ws_port2.cell(row=r, column=3, value="Enter date manually").font = Font(size=10, name="Calibri")

    r = 9
    headers = ["Holding", "Ticker", "Shares", "Manual Price", "Market Value", "Allocation %", "Account", "Notes"]
    for i, h in enumerate(headers, 2):
        c = ws_port2.cell(row=r, column=i, value=h)
        c.font = Font(bold=True, size=11, name="Calibri")
        c.fill = PatternFill(start_color=CLR_HEADER, end_color=CLR_HEADER, fill_type="solid")
        c.alignment = Alignment(horizontal='center', vertical='center')

    holdings2 = [
        ("SPUS ETF", "SPUS", 0, 0, "TFSA", "Wahed FTSE USA Shariah ETF"),
        ("SPTE ETF", "SPTE", 0, 0, "TFSA", "SPDR Portfolio S&P 500 Top 500 ETF"),
        ("Cash / Money Market", "CASH", 0, 1, "TFSA", "Holdings within TFSA"),
        ("SPUS ETF", "SPUS", 0, 0, "RRSP", "Wahed FTSE USA Shariah ETF"),
        ("SPTE ETF", "SPTE", 0, 0, "RRSP", "SPDR Portfolio S&P 500 Top 500 ETF"),
        ("Cash / Money Market", "CASH", 0, 1, "RRSP", "Holdings within RRSP"),
        ("SPUS ETF", "SPUS", 0, 0, "FHSA", "Wahed FTSE USA Shariah ETF"),
        ("SPTE ETF", "SPTE", 0, 0, "FHSA", "SPDR Portfolio S&P 500 Top 500 ETF"),
        ("Cash / Money Market", "CASH", 0, 1, "FHSA", "Holdings within FHSA"),
        ("SPUS ETF", "SPUS", 0, 0, "RESP", "Wahed FTSE USA Shariah ETF"),
        ("SPTE ETF", "SPTE", 0, 0, "RESP", "SPDR Portfolio S&P 500 Top 500 ETF"),
        ("Cash / Money Market", "CASH", 0, 1, "RESP", "Holdings within RESP"),
    ]

    base_r2 = 10
    for i, (name, ticker, shares, price, account, note) in enumerate(holdings2):
        r = base_r2 + i
        ws_port2.cell(row=r, column=2, value=name).font = Font(size=11, name="Calibri")
        ws_port2.cell(row=r, column=3, value=ticker).font = Font(size=11, name="Calibri")
        c_shares = ws_port2.cell(row=r, column=4, value=shares)
        style_input(c_shares)
        c_shares.number_format = '#,##0.0000'
        c_price = ws_port2.cell(row=r, column=5, value=price)
        style_input(c_price)
        c_price.number_format = '"$"#,##0.00'
        col_shares = get_column_letter(4)
        col_price = get_column_letter(5)
        c_mv = ws_port2.cell(row=r, column=6, value=f"={col_shares}{r}*{col_price}{r}")
        style_formula(c_mv)
        c_mv.number_format = '"$"#,##0.00'
        ws_port2.cell(row=r, column=8, value=account).font = Font(size=11, name="Calibri")
        ws_port2.cell(row=r, column=9, value=note).font = Font(italic=True, size=9, color="666666", name="Calibri")

    total_row2 = base_r2 + len(holdings2)
    c = ws_port2.cell(row=total_row2, column=2, value="Total Portfolio Value")
    c.font = Font(bold=True, size=11, name="Calibri")
    col_mv = get_column_letter(6)
    c_total = ws_port2.cell(row=total_row2, column=6, value=f"=SUM({col_mv}{base_r2}:{col_mv}{total_row2-1})")
    style_formula(c_total, bold=True)
    c_total.number_format = '"$"#,##0.00'
    c_total.border = header_border

    for i in range(len(holdings2)):
        r = base_r2 + i
        col_mv = get_column_letter(6)
        c_alloc = ws_port2.cell(row=r, column=7, value=f"=IF({col_mv}{total_row2}=0,0,{col_mv}{r}/{col_mv}{total_row2})")
        style_formula(c_alloc)
        c_alloc.number_format = '0.00%'

    # Account subtotals
    r = total_row2 + 2
    c = ws_port2.cell(row=r, column=2, value="ACCOUNT SUBTOTALS")
    style_header(c)
    ws_port2.merge_cells(start_row=r, start_column=2, end_row=r, end_column=5)
    accounts = ["TFSA", "RRSP", "FHSA", "RESP"]
    subtotal_start = r + 1
    for i, acc in enumerate(accounts):
        r = subtotal_start + i
        ws_port2.cell(row=r, column=2, value=f"{acc} Total").font = Font(bold=True, size=11, name="Calibri")
        # SUMIF for account column (H = column 8)
        c = ws_port2.cell(row=r, column=6, value=f"=SUMIF(H{base_r2}:H{total_row2-1},\"{acc}\",F{base_r2}:F{total_row2-1})")
        style_formula(c, bold=True)
        c.number_format = '"$"#,##0.00'

    r = subtotal_start + len(accounts)
    ws_port2.cell(row=r, column=2, value="Grand Total Check").font = Font(bold=True, size=11, name="Calibri")
    c = ws_port2.cell(row=r, column=6, value=f"=SUM(F{subtotal_start}:F{r-1})")
    style_formula(c, bold=True)
    c.number_format = '"$"#,##0.00'
    c.border = header_border

    # 365 Instructions
    r = r + 2
    c = ws_port2.cell(row=r, column=2, value="OPTIONAL: Microsoft 365 Automatic Price Feed Instructions")
    style_header(c)
    ws_port2.merge_cells(start_row=r, start_column=2, end_row=r, end_column=8)
    r = r + 1
    ws_port2.cell(row=r, column=2, value="For Excel 365 subscribers only — do NOT enter as active formulas in older Excel.").font = Font(italic=True, size=10, color=CLR_EXTERNAL, name="Calibri")
    r = r + 1
    ws_port2.cell(row=r, column=2, value="In an unused cell, enter: =STOCKHISTORY(\"SPUS\",TODAY()-5,TODAY(),0,1)").font = Font(size=10, name="Calibri")
    r = r + 1
    ws_port2.cell(row=r, column=2, value="This returns closing prices for SPUS over the last 5 trading days.").font = Font(size=10, name="Calibri")
    r = r + 1
    ws_port2.cell(row=r, column=2, value="Copy the latest price into the Manual Price column above (blue cells).").font = Font(size=10, name="Calibri")
    r = r + 1
    ws_port2.cell(row=r, column=2, value="STOCKHISTORY requires Microsoft 365 (Excel 2021+) with internet connectivity.").font = Font(size=10, name="Calibri")
    r = r + 1
    ws_port2.cell(row=r, column=2, value="If STOCKHISTORY returns #NAME?, your Excel version does not support it — use manual prices.").font = Font(size=10, name="Calibri")

    ws_port2.freeze_panes = "B10"

    # ── Sheet 8: Dashboard ──────────────────────────────────────────────────
    ws_dash = wb.create_sheet("Dashboard")
    ws_dash.sheet_view.showGridLines = False
    set_col_widths(ws_dash, [3, 36, 4, 20, 20, 15])

    r = 2
    ws_dash.merge_cells(start_row=r, start_column=2, end_row=r, end_column=5)
    c = ws_dash.cell(row=r, column=2, value="First-Year Financial Dashboard")
    style_title(c)
    ws_dash.row_dimensions[r].height = 28

    r = 4
    c = ws_dash.cell(row=r, column=2, value="KEY METRICS")
    style_header(c)
    ws_dash.merge_cells(start_row=r, start_column=2, end_row=r, end_column=5)

    # Pull key values from other sheets
    r = 5
    write_formula_row(ws_dash, r, "Annual Household Income", "='Start-Setup'!D8", bold=True, is_xsheet=True)
    ws_dash.cell(row=r, column=4).number_format = '"$"#,##0.00'
    r = 6
    write_formula_row(ws_dash, r, "Total Monthly Commitments (avg)", "='Income & Commitments'!N45", bold=True, is_xsheet=True)
    ws_dash.cell(row=r, column=4).number_format = '"$"#,##0.00'
    r = 7
    write_formula_row(ws_dash, r, "Cash Remaining (Month 12)", "='Income & Commitments'!N46", bold=True, is_xsheet=True)
    ws_dash.cell(row=r, column=4).number_format = '"$"#,##0.00'
    r = 8
    write_formula_row(ws_dash, r, "Savings / Investment Rate (Month 12)", "='Income & Commitments'!N47", bold=True, is_xsheet=True)
    ws_dash.cell(row=r, column=4).number_format = '0.00%'
    r = 9
    write_formula_row(ws_dash, r, "Total Debt Balance", "='Debt'!G11", bold=True, is_xsheet=True)
    ws_dash.cell(row=r, column=4).number_format = '"$"#,##0.00'
    r = 10
    write_formula_row(ws_dash, r, "Debt-to-Income Ratio", "='Debt'!D16", bold=True, is_xsheet=True)
    ws_dash.cell(row=r, column=4).number_format = '0.00%'
    r = 11
    write_formula_row(ws_dash, r, "Net Worth", "='Net Worth'!D26", bold=True, is_xsheet=True)
    ws_dash.cell(row=r, column=4).number_format = '"$"#,##0.00'
    r = 12
    write_formula_row(ws_dash, r, "Portfolio Value", "='Portfolio'!F22", bold=True, is_xsheet=True)
    ws_dash.cell(row=r, column=4).number_format = '"$"#,##0.00'
    r = 13
    write_formula_row(ws_dash, r, "First-Year Irregular Expenses", "='First-Year Irregular'!C19", bold=True, is_xsheet=True)
    ws_dash.cell(row=r, column=4).number_format = '"$"#,##0.00'

    r = 15
    c = ws_dash.cell(row=r, column=2, value="GOAL PROGRESS")
    style_header(c)
    ws_dash.merge_cells(start_row=r, start_column=2, end_row=r, end_column=5)

    goal_dash_rows = [
        ("Emergency Fund (months of consumption)", "='Automated Goals'!C5", "='Automated Goals'!D5", "months / target"),
        ("TFSA Annual Contribution", "='Automated Goals'!E5", "='Automated Goals'!D5", "projected / room"),
        ("RRSP Annual Contribution", "='Automated Goals'!E7", "='Automated Goals'!D7", "projected / room"),
        ("FHSA Annual Contribution", "='Automated Goals'!E8", "='Automated Goals'!D8", "projected / room"),
        ("RESP Annual Contribution", "='Automated Goals'!E9", "='Automated Goals'!D9", "projected / room"),
    ]
    for i, (label, actual, target, note) in enumerate(goal_dash_rows):
        r = 16 + i
        ws_dash.cell(row=r, column=2, value=label).font = Font(size=11, name="Calibri")
        c_act = ws_dash.cell(row=r, column=4, value=actual)
        style_xsheet(c_act)
        c_act.number_format = '"$"#,##0.00'
        c_tgt = ws_dash.cell(row=r, column=5, value=target)
        style_xsheet(c_tgt)
        c_tgt.number_format = '"$"#,##0.00'
        ws_dash.cell(row=r, column=6, value=note).font = Font(italic=True, size=9, color="666666", name="Calibri")

    r = 16 + len(goal_dash_rows)
    c = ws_dash.cell(row=r, column=2, value="Total Projected Annual Savings")
    c.font = Font(bold=True, size=11, name="Calibri")
    c = ws_dash.cell(row=r, column=4, value="='Automated Goals'!E10")
    style_xsheet(c, bold=True)
    c.number_format = '"$"#,##0.00'
    c.border = header_border

    r = r + 2
    c = ws_dash.cell(row=r, column=2, value="NOTES")
    style_header(c)
    ws_dash.merge_cells(start_row=r, start_column=2, end_row=r, end_column=5)
    r = r + 1
    ws_dash.cell(row=r, column=2, value="All values are formulas pulling from other sheets — do not edit here.").font = Font(italic=True, size=10, color="666666")
    r = r + 1
    ws_dash.cell(row=r, column=2, value="Enter your data in the blue cells on Start/Setup, Income & Commitments, and other input sheets.").font = Font(italic=True, size=10, color="666666")

    wb.save(DETAILED_PATH)
    print(f"Saved: {DETAILED_PATH}")
    return DETAILED_PATH


# ═════════════════════════════════════════════════════════════════════════════
# MAIN
# ═════════════════════════════════════════════════════════════════════════════
if __name__ == "__main__":
    build_simple_budget()
    build_detailed_planner()
    print("Both workbooks built successfully.")
