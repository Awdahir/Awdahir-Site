# Automatic screen of the index universe, 23 Dec 2026

This job reads the latest annual or quarterly report of every S&P 500 company that is not on the hand-checked Halal List, using the SEC’s structured data and closing prices. Nothing here was read by a person. The site marks every one of these results as an automatic reading.

## What it produced

- Companies read this run: **406** (the universe was last listed on 2026-12-23)
- Share prices to: 2026-12-21
- Compliant: 37 · Purification required: 175 · Doubtful: 30 · Non-compliant: 121 · Not read: 43

## Not read (43)

The page tells a reader that these could not be read, and offers the form.

- **LNT** Alliant Energy: its latest report (10-Q, filed 30 Oct 2026) is not in the SEC’s structured data yet
- **AEE** Ameren: its latest report (10-Q, filed 6 Nov 2026) is not in the SEC’s structured data yet
- **APA** APA Corporation: no revenue for a period of 2 to 12 months was found in the structured data
- **BXP** BXP, Inc.: its latest report (10-Q, filed 6 Nov 2026) is not in the SEC’s structured data yet
- **CNP** CenterPoint Energy: its latest report (10-Q, filed 27 Oct 2026) is not in the SEC’s structured data yet
- **CME** CME Group: the company pays interest (116.5) but no debt line was found
- **CMS** CMS Energy: its latest report (10-Q, filed 27 Oct 2026) is not in the SEC’s structured data yet
- **DLR** Digital Realty: its latest report (10-Q, filed 30 Oct 2026) is not in the SEC’s structured data yet
- **D** Dominion Energy: its latest report (10-Q, filed 30 Oct 2026) is not in the SEC’s structured data yet
- **DPZ** Domino's: debt reads larger than total assets
- **DTE** DTE Energy: its latest report (10-Q, filed 5 Nov 2026) is not in the SEC’s structured data yet
- **DUK** Duke Energy: its latest report (10-Q, filed 5 Nov 2026) is not in the SEC’s structured data yet
- **ETR** Entergy: its latest report (10-Q, filed 2 Nov 2026) is not in the SEC’s structured data yet
- **ESS** Essex Property Trust: its latest report (10-Q, filed 28 Oct 2026) is not in the SEC’s structured data yet
- **EVRG** Evergy: its latest report (10-Q, filed 5 Nov 2026) is not in the SEC’s structured data yet
- **ES** Eversource Energy: its latest report (10-Q, filed 6 Nov 2026) is not in the SEC’s structured data yet
- **FICO** Fair Isaac: debt reads larger than total assets
- **FRT** Federal Realty Investment Trust: its latest report (10-Q, filed 30 Oct 2026) is not in the SEC’s structured data yet
- **FE** FirstEnergy: its latest report (10-Q, filed 28 Oct 2026) is not in the SEC’s structured data yet
- **F** Ford Motor Company: the company pays interest (1,092) but no debt line was found
- **HSY** Hershey Company (The): no share count was found in the structured data
- **KIM** Kimco Realty: its latest report (10-Q, filed 29 Oct 2026) is not in the SEC’s structured data yet
- **MAA** Mid-America Apartment Communities: its latest report (10-Q, filed 29 Oct 2026) is not in the SEC’s structured data yet
- **MSCI** MSCI: debt reads larger than total assets
- **NEE** NextEra Energy: its latest report (10-Q, filed 21 Oct 2026) is not in the SEC’s structured data yet
- **NVR** NVR, Inc.: the company pays interest (15.55) but no debt line was found
- **PCG** PG&E Corporation: its latest report (10-Q, filed 22 Oct 2026) is not in the SEC’s structured data yet
- **PPL** PPL Corporation: its latest report (10-Q, filed 6 Nov 2026) is not in the SEC’s structured data yet
- **PLD** Prologis: its latest report (10-Q, filed 28 Oct 2026) is not in the SEC’s structured data yet
- **PEG** Public Service Enterprise Group: its latest report (10-Q, filed 2 Nov 2026) is not in the SEC’s structured data yet
- **REG** Regency Centers: its latest report (10-Q, filed 6 Nov 2026) is not in the SEC’s structured data yet
- **SBAC** SBA Communications: debt reads larger than total assets
- **SRE** Sempra: its latest report (10-Q, filed 5 Nov 2026) is not in the SEC’s structured data yet
- **SO** Southern Company: its latest report (10-Q, filed 5 Nov 2026) is not in the SEC’s structured data yet
- **TPL** Texas Pacific Land Corporation: the company pays interest (2.95) but no debt line was found
- **TT** Trane Technologies: no cash line was found in the structured data
- **TDG** TransDigm Group: debt reads larger than total assets
- **TSN** Tyson Foods: no share count was found in the structured data
- **VRSN** Verisign: the company pays interest (59.3) but no debt line was found
- **V** Visa Inc.: no share count was found in the structured data
- **VMRK** Vivmark Residential: its latest report (10-Q, filed 9 Nov 2026) is not in the SEC’s structured data yet
- **WMB** Williams Companies: its latest report (10-Q, filed 2 Nov 2026) is not in the SEC’s structured data yet
- **YUM** Yum! Brands: debt reads larger than total assets

## How well the automatic reading agrees with the hand-checked list

The same method was run on the filings of the hand-checked companies, and its answers were compared with the numbers a person read from those filings.

- Companies compared: **118** (3 of them the automatic method refused to read, 4 skipped)
- Same Current Permissibility Status: **105 of 115** (91%)
- Same result under all five rulebooks: 105 of 115 (91%)
- Automatic status **kinder** than the hand-checked one (the dangerous direction): **3** (TMUS, GM, COIN)
- Automatic status stricter than the hand-checked one: 3 (NFLX, REGN, PYPL)
- Single rulebook results: 7 kinder, 10 stricter, out of 575
- Numbers more than 2% away from the hand-checked ones, by field: totalAssets 0, debt 17, cash 29, receivables 12, revenue 4, interest 23

### Where they differ

| Ticker | Hand-checked | Automatic | Numbers that differ (automatic / hand-checked, USD millions) |
|---|---|---|---|
| LITE | purify | purify | debt 2,760 / 1,400; receivables 100 / 625.7 |
| PAYX | purify | purify | cash 5,245 / 934.2; revenue 1,631 / 1,581; interest 49.8 / 60.7 |
| AVGO | purify | purify | debt 61,079 / 59,419 |
| NFLX | purify | noncompliant | debt 17,607 / 15,132; cash 16,421 / 8,223; interest 2,947 / 129 |
| REGN | purify | noncompliant | interest 693 / 548.6 |
| WDAY | purify | purify | cash 6,456 / 5,643 |
| PYPL | doubtful | noncompliant | cash 29,679 / 15,065; interest 336 / 0 |
| TMUS | noncompliant | compliant **(kinder)** | debt 6,343 / 83,666; receivables 7,469 / 5,012 |
| GM | noncompliant | purify **(kinder)** | debt 0 / 128,743; cash 33,141 / 27,805 |
| COIN | noncompliant | doubtful **(kinder)** | revenue 3,849 / 3,646 |

### Every number more than 2% away

A lower automatic number for debt, cash, receivables or interest is the direction that could let a company pass when it should not.

| Ticker | Number | Automatic | Hand-checked | Automatic is | Tags the automatic reading used |
|---|---|---|---|---|---|
| MSFT | cash | 102,317 | 64,509 | higher | CashCashEquivalentsAndShortTermInvestments + LongTermInvestments |
| MSFT | receivables | 67,684 | 62,084 | higher | AccountsReceivableNetCurrent + AccountsReceivableNetNoncurrent |
| NVDA | cash | 65,289 | 53,512 | higher | CashAndCashEquivalentsAtCarryingValue + AvailableForSaleSecuritiesDebtSecurities |
| AMZN | cash | 201,983 | 114,226 | higher | CashAndCashEquivalentsAtCarryingValue + AvailableForSaleSecuritiesDebtSecurities |
| META | interest | 0 | 2,538 | **lower** | none |
| TSLA | debt | 9,267 | 9,523 | **lower** | LongTermDebt + DebtCurrent |
| AMD | cash | 21,511 | 15,776 | higher | CashAndCashEquivalentsAtCarryingValue + AvailableForSaleSecuritiesDebtSecurities |
| CSCO | receivables | 11,046 | 5,928 | higher | AccountsReceivableNetCurrent + NotesAndLoansReceivableNetNoncurrent |
| PANW | cash | 9,555 | 9,135 | higher | CashAndCashEquivalentsAtCarryingValue + DebtSecuritiesAvailableForSaleExcludingAccruedInterest |
| PANW | receivables | 2,836 | 2,045 | higher | AccountsReceivableNetCurrent + NotesAndLoansReceivableNetNoncurrent |
| INTC | cash | 61,369 | 54,005 | higher | CashAndCashEquivalentsAtCarryingValue + AvailableForSaleSecuritiesDebtSecurities |
| ADI | debt | 12,768 | 11,427 | higher | LongTermDebtNoncurrent + LongTermDebtCurrent + ShortTermBorrowings |
| ADI | cash | 7,900 | 5,198 | higher | CashAndCashEquivalentsAtCarryingValue + AvailableForSaleSecuritiesDebtSecurities |
| CDNS | debt | 2,633 | 2,483 | higher | LongTermDebt + LinesOfCreditCurrent |
| CDNS | cash | 1,597 | 1,452 | higher | CashAndCashEquivalentsAtCarryingValue + LongTermInvestments |
| MPWR | interest | 32.8 | 23.32 | higher | NonoperatingIncomeExpense |
| IDXX | debt | 848.88 | 374.88 | higher | LongTermDebtNoncurrent + LongTermDebtCurrent + LinesOfCreditCurrent |
| LITE | debt | 2,760 | 1,400 | higher | LongTermDebtNoncurrent + LongTermDebtCurrent + ShortTermBorrowings |
| LITE | receivables | 100 | 625.7 | **lower** | AccountsReceivableNetCurrent |
| COHR | interest | 0 | 27.2 | **lower** | none |
| FANG | interest | 8 | 0 | higher | OtherNonoperatingIncomeExpense |
| PAYX | cash | 5,245 | 934.2 | higher | CashAndCashEquivalentsAtCarryingValue + AvailableForSaleSecuritiesDebtSecurities |
| PAYX | revenue | 1,631 | 1,581 | higher | Revenues |
| PAYX | interest | 49.8 | 60.7 | **lower** | InterestIncomeOperating |
| GEHC | cash | 3,209 | 2,826 | higher | CashAndCashEquivalentsAtCarryingValue + LongTermInvestments |
| GEHC | receivables | 4,111 | 3,925 | higher | AccountsAndOtherReceivablesNetCurrent + NotesAndLoansReceivableNetNoncurrent |
| GEHC | interest | 14 | 78 | **lower** | InvestmentIncomeNet |
| TER | cash | 556.43 | 624.87 | **lower** | CashAndCashEquivalentsAtCarryingValue + AvailableForSaleSecuritiesDebtSecurities |
| ODFL | debt | 40 | 20 | higher | SeniorNotes + LongTermDebtCurrent |
| CPRT | cash | 2,252 | 1,478 | higher | CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents + AvailableForSaleSecuritiesDebtSecurities |
| CRDO | interest | 14.9 | 30 | **lower** | InterestIncomeOperating |
| AAOI | debt | 188.83 | 225 | **lower** | ConvertibleLongTermNotesPayable + LongTermDebtCurrent |
| AVGO | debt | 61,079 | 59,419 | higher | DebtLongtermAndShorttermCombinedAmount |
| AMGN | cash | 25,811 | 13,190 | higher | CashAndCashEquivalentsAtCarryingValue + AvailableForSaleSecuritiesDebtSecurities |
| NFLX | debt | 17,607 | 15,132 | higher | NotesPayable + ShortTermBorrowings |
| NFLX | cash | 16,421 | 8,223 | higher | CashAndCashEquivalentsAtCarryingValue + AvailableForSaleSecuritiesDebtSecurities |
| NFLX | interest | 2,947 | 129 | higher | NonoperatingIncomeExpense |
| AMAT | debt | 7,732 | 6,532 | higher | LongTermDebtNoncurrent + LongTermDebtCurrent + ShortTermBorrowings |
| CRWD | receivables | 1,312 | 1,064 | higher | AccountsReceivableNetCurrent + NotesAndLoansReceivableNetNoncurrent |
| SHOP | interest | 271 | 206 | higher | InterestAndFeeIncomeLoansAndLeases |
| GILD | interest | 181 | 492 | **lower** | InvestmentIncomeNonoperating |
| KLAC | receivables | 3,339 | 3,072 | higher | AccountsReceivableNetCurrent + AccountsReceivableNetNoncurrent |
| ISRG | cash | 7,250 | 6,800 | higher | CashAndCashEquivalentsAtCarryingValue + AvailableForSaleSecuritiesDebtSecurities |
| BKNG | cash | 16,249 | 15,814 | higher | CashAndCashEquivalentsAtCarryingValue + LongTermInvestments |
| REGN | interest | 693 | 548.6 | higher | OtherNonoperatingIncomeExpense |
| MAR | interest | 18 | 38 | **lower** | OtherNonoperatingIncomeExpense |
| NXPI | debt | 12,978 | 10,978 | higher | LongTermDebtAndCapitalLeaseObligations + LongTermDebtAndCapitalLeaseObligationsCurrent + CommercialPaper |
| BKR | interest | 534 | 0 | higher | OtherNonoperatingIncomeExpense |
| WDAY | cash | 6,456 | 5,643 | higher | CashAndCashEquivalentsAtCarryingValue + DebtSecuritiesAvailableForSaleExcludingAccruedInterest |
| CIEN | cash | 3,138 | 2,636 | higher | CashAndCashEquivalentsAtCarryingValue + AvailableForSaleSecuritiesDebtSecurities |
| DXCM | cash | 1,902 | 1,818 | higher | CashAndCashEquivalentsAtCarryingValue + DebtSecuritiesAvailableForSaleExcludingAccruedInterestCurrent + LongTermInvestments |
| FIG | cash | 2,236 | 1,720 | higher | CashCashEquivalentsAndShortTermInvestments + AvailableForSaleSecuritiesDebtSecuritiesNoncurrent |
| FIG | interest | 50.58 | 44.8 | higher | NonoperatingIncomeExpense |
| HIMS | interest | 3.11 | 6.6 | **lower** | OtherNonoperatingIncomeExpense |
| ENPH | cash | 1,002 | 932 | higher | CashAndCashEquivalentsAtCarryingValue + DebtSecuritiesAvailableForSaleExcludingAccruedInterest |
| ENPH | receivables | 321.58 | 250 | higher | AccountsReceivableNetCurrent + AccountsReceivableNetNoncurrent |
| PYPL | cash | 29,679 | 15,065 | higher | CashAndCashEquivalentsAtCarryingValue + DebtSecuritiesAvailableForSaleExcludingAccruedInterest |
| PYPL | interest | 336 | 0 | higher | InvestmentIncomeNonoperating |
| TTWO | interest | 10.3 | 0 | higher | OtherNonoperatingIncomeExpense |
| TMUS | debt | 6,343 | 83,666 | **lower** | ShortTermBorrowings |
| TMUS | receivables | 7,469 | 5,012 | higher | AccountsReceivableNetCurrent + NotesAndLoansReceivableNetNoncurrent |
| ADP | cash | 40,849 | 3,277 | higher | CashAndCashEquivalentsAtCarryingValue + AvailableForSaleSecuritiesDebtSecurities |
| ADP | revenue | 5,491 | 5,161 | higher | RevenueFromContractWithCustomerExcludingAssessedTax |
| ADP | interest | 133.7 | 329.3 | **lower** | InvestmentIncomeInterest |
| MRNA | debt | 2,958 | 3,549 | **lower** | ConvertibleLongTermNotesPayable |
| CMCSA | cash | 15,471 | 7,596 | higher | CashAndCashEquivalentsAtCarryingValue + ShortTermInvestments + LongTermInvestments |
| CMCSA | receivables | 15,909 | 13,542 | higher | AccountsReceivableNetCurrent + AccountsReceivableNetNoncurrent |
| CMCSA | interest | 325 | 283 | higher | OtherNonoperatingIncomeExpense |
| MELI | cash | 8,831 | 7,375 | higher | CashAndCashEquivalentsAtCarryingValue + ShortTermInvestments + LongTermInvestments |
| MELI | receivables | 1,028 | 439 | higher | AccountsReceivableNetCurrent + NotesAndLoansReceivableNetNoncurrent |
| GM | debt | 0 | 128,743 | **lower** | none |
| GM | cash | 33,141 | 27,805 | higher | CashAndCashEquivalentsAtCarryingValue + AvailableForSaleSecuritiesDebtSecurities |
| HOOD | revenue | 3,799 | 2,636 | higher | Revenues |
| XEL | interest | 121 | 0 | higher | OtherNonoperatingIncomeExpense |
| COIN | revenue | 3,849 | 3,646 | higher | Revenues |
| IONQ | cash | 1,879 | 1,662 | higher | CashAndCashEquivalentsAtCarryingValue + AvailableForSaleSecuritiesDebtSecurities |
| ABCL | receivables | 38.29 | 18 | higher | ReceivablesNetCurrent |
| ABCL | interest | 22.3 | 10.5 | higher | NonoperatingIncomeExpense |
| QBTS | debt | 40.07 | 42 | **lower** | LongTermDebtNoncurrent |
| ONDS | debt | 11.29 | 6.1 | higher | NotesPayable + ConvertibleDebtCurrent |
| ONDS | cash | 838.01 | 789 | higher | CashAndCashEquivalentsAtCarryingValue + ShortTermInvestments + LongTermInvestments |
| AXTI | debt | 88 | 72.5 | higher | LongTermDebtNoncurrent + LongTermDebtCurrent + ShortTermBorrowings |
| AXTI | cash | 1,102 | 785 | higher | CashCashEquivalentsAndShortTermInvestments + LongTermInvestments |
| INFQ | interest | 23.28 | 13.5 | higher | OtherNonoperatingIncomeExpense |
| WLTH | interest | 10.57 | 0 | higher | OtherNonoperatingIncomeExpense |

### Refused by the automatic method

- PCAR: no cash line was found in the structured data
- RKLB: cash reads larger than total assets
- CRWV: the company pays interest (1,754) but no debt line was found

