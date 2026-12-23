# Automatic screen of the index universe, 23 Dec 2026

This job reads the latest annual or quarterly report of every S&P 500 company that is not on the hand-checked Halal List, using the SEC’s structured data and closing prices. Nothing here was read by a person. The site marks every one of these results as an automatic reading.

## What it produced

- Companies read this run: **406** (the universe was last listed on 2026-12-23)
- Share prices to: 2026-12-21
- Compliant: 0 · Purification required: 208 · Doubtful: 34 · Non-compliant: 147 · Not read: 17

## Not read (17)

The page tells a reader that these could not be read, and offers the form.

- **ALGN** Align Technology: it made 71.87 of loans to customers in the period, but the debt that funds them was not found
- **APA** APA Corporation: no revenue for a period of 2 to 12 months was found in the structured data
- **BAX** Baxter International: the company pays interest (256.31 a year) but no debt line was found
- **XYZ** Block, Inc.: it made 24,997 of loans to customers in the period, but the debt that funds them was not found
- **CAT** Caterpillar Inc.: it made 13,123 of loans to customers in the period, but the debt that funds them was not found
- **CVX** Chevron Corporation: the interest it pays (1,345 a year) is too large for the debt that was read (731)
- **ED** Consolidated Edison: the interest it pays (1,269 a year) is too large for the debt that was read (642)
- **DE** Deere & Company: it made 25,989 of loans to customers in the period, but the debt that funds them was not found
- **F** Ford Motor Company: the company pays interest (1,465 a year) but no debt line was found; it made 38,728 of loans to customers in the period, but the debt that funds them was not found
- **HSY** Hershey Company (The): no share count was found in the structured data
- **JKHY** Jack Henry & Associates: it borrowed 188 more than it repaid in the period, but only 85 of debt was read
- **LEN** Lennar: its balance sheet is reported by segment, and the structured data does not give the totals
- **NVR** NVR, Inc.: its balance sheet is reported by segment, and the structured data does not give the totals
- **ORCL** Oracle Corporation: the interest it pays (5,934 a year) is too large for the debt that was read (19,875)
- **TXT** Textron: its balance sheet is reported by segment, and the structured data does not give the totals; the company pays interest (132.85 a year) but no debt line was found
- **V** Visa Inc.: no share count was found in the structured data
- **VMRK** Vivmark Residential: no revenue for a period of 2 to 12 months was found in the structured data

## How well the automatic reading agrees with the hand-checked list

The same method was run on the filings of the hand-checked companies, and its answers were compared with the numbers a person read from those filings.

- Companies compared: **118** (6 of them the automatic method refused to read, 4 skipped)
- Same Current Permissibility Status: **99 of 112** (88%)
- Same result under all five rulebooks: 99 of 112 (88%)
- Automatic status **kinder** than the hand-checked one (the dangerous direction): **1** (COIN)
- Automatic status stricter than the hand-checked one: 5 (NFLX, REGN, U, FIG, PYPL)
- Single rulebook results: 0 kinder, 19 stricter, out of 560
- Numbers more than 2% away from the hand-checked ones, by field: totalAssets 0, debt 17, cash 29, receivables 11, revenue 4, interest 43

### Where they differ

| Ticker | Hand-checked | Automatic | Numbers that differ (automatic / hand-checked, USD millions) |
|---|---|---|---|
| LITE | purify | purify | debt 2,760 / 1,400; receivables 100 / 625.7; interest 24.41 / 12.9 |
| PAYX | purify | purify | cash 5,245 / 934.2; revenue 1,631 / 1,581; interest 49.8 / 60.7 |
| GEHC | purify | purify | cash 3,209 / 2,826; receivables 4,111 / 3,925; interest 14 / 78 |
| AVGO | purify | purify | debt 61,079 / 59,419; interest 893.32 / 649 |
| NFLX | purify | noncompliant | debt 17,607 / 15,132; cash 16,421 / 8,223; interest 2,947 / 129 |
| KLAC | purify | purify | debt 5,950 / 5,723; cash 3,513 / 4,741; receivables 3,339 / 3,072; interest 43.79 / 30.34 |
| REGN | purify | noncompliant | interest 702.67 / 548.6 |
| MDLN | purify | purify | none above 2% |
| WDAY | purify | purify | cash 6,456 / 5,643 |
| U | purify | noncompliant | interest 98.61 / 45.7 |
| FIG | purify | noncompliant | cash 2,236 / 1,720; interest 83.3 / 44.8 |
| PYPL | doubtful | noncompliant | cash 29,679 / 15,065; interest 336 / 0 |
| COIN | noncompliant | doubtful **(kinder)** | revenue 3,849 / 3,646 |

### Every number more than 2% away

A lower automatic number for debt, cash, receivables or interest is the direction that could let a company pass when it should not.

| Ticker | Number | Automatic | Hand-checked | Automatic is | Tags the automatic reading used |
|---|---|---|---|---|---|
| MSFT | debt | 41,269 | 35,481 | higher | DebtInstrumentCarryingAmount |
| MSFT | cash | 102,317 | 64,509 | higher | CashCashEquivalentsAndShortTermInvestments + LongTermInvestments |
| MSFT | receivables | 67,684 | 62,084 | higher | AccountsReceivableNetCurrent + AccountsReceivableNetNoncurrent |
| NVDA | cash | 65,289 | 53,512 | higher | CashAndCashEquivalentsAtCarryingValue + AvailableForSaleSecuritiesDebtSecurities |
| AMZN | cash | 201,983 | 114,226 | higher | CashAndCashEquivalentsAtCarryingValue + AvailableForSaleSecuritiesDebtSecurities |
| META | interest | 3,072 | 2,538 | higher | estimate |
| TSLA | debt | 9,284 | 9,523 | **lower** | DebtInstrumentCarryingAmount |
| AMD | cash | 21,511 | 15,776 | higher | CashAndCashEquivalentsAtCarryingValue + AvailableForSaleSecuritiesDebtSecurities |
| CSCO | receivables | 11,046 | 5,928 | higher | AccountsReceivableNetCurrent + NotesAndLoansReceivableNetNoncurrent |
| PANW | cash | 9,555 | 9,135 | higher | CashAndCashEquivalentsAtCarryingValue + DebtSecuritiesAvailableForSaleExcludingAccruedInterest |
| PANW | receivables | 2,836 | 2,045 | higher | AccountsReceivableNetCurrent + NotesAndLoansReceivableNetNoncurrent |
| INTC | cash | 61,369 | 54,005 | higher | CashAndCashEquivalentsAtCarryingValue + AvailableForSaleSecuritiesDebtSecurities |
| ADI | debt | 12,768 | 11,427 | higher | LongTermDebtNoncurrent + LongTermDebtCurrent + ShortTermBorrowings |
| ADI | cash | 6,004 | 5,198 | higher | CashAndCashEquivalentsAtCarryingValue + AvailableForSaleSecuritiesDebtSecurities + CashEquivalentsAtCarryingValue |
| MRVL | interest | 146.13 | 0 | higher | estimate |
| CDNS | debt | 2,633 | 2,483 | higher | LongTermDebt + LinesOfCreditCurrent |
| CDNS | cash | 1,597 | 1,452 | higher | CashAndCashEquivalentsAtCarryingValue + LongTermInvestments |
| ADBE | interest | 210.11 | 157 | higher | estimate |
| MPWR | interest | 40.66 | 23.32 | higher | estimate |
| IDXX | debt | 848.88 | 374.88 | higher | LongTermDebtNoncurrent + LongTermDebtCurrent + LinesOfCreditCurrent |
| LITE | debt | 2,760 | 1,400 | higher | LongTermDebtNoncurrent + LongTermDebtCurrent + ShortTermBorrowings |
| LITE | receivables | 100 | 625.7 | **lower** | AccountsReceivableNetCurrent |
| LITE | interest | 24.41 | 12.9 | higher | estimate |
| COHR | interest | 21.85 | 27.2 | **lower** | estimate |
| FANG | interest | 20.79 | 0 | higher | estimate |
| ROP | interest | 11.59 | 0 | higher | estimate |
| PAYX | cash | 5,245 | 934.2 | higher | CashAndCashEquivalentsAtCarryingValue + AvailableForSaleSecuritiesDebtSecurities |
| PAYX | revenue | 1,631 | 1,581 | higher | Revenues |
| PAYX | interest | 49.8 | 60.7 | **lower** | InterestIncomeOperating |
| GEHC | cash | 3,209 | 2,826 | higher | CashAndCashEquivalentsAtCarryingValue + LongTermInvestments |
| GEHC | receivables | 4,111 | 3,925 | higher | AccountsAndOtherReceivablesNetCurrent + NotesAndLoansReceivableNetNoncurrent |
| GEHC | interest | 14 | 78 | **lower** | InvestmentIncomeNet |
| TER | cash | 556.43 | 624.87 | **lower** | CashAndCashEquivalentsAtCarryingValue + AvailableForSaleSecuritiesDebtSecurities |
| ODFL | debt | 40 | 20 | higher | SeniorNotes + LongTermDebtCurrent |
| CPRT | cash | 2,123 | 1,478 | higher | CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents + AvailableForSaleSecuritiesDebtSecurities + CashEquivalentsAtCarryingValue |
| CRDO | interest | 14.9 | 30 | **lower** | InterestIncomeOperating |
| AAPL | interest | 6,809 | 1,174 | higher | estimate |
| AVGO | debt | 61,079 | 59,419 | higher | DebtLongtermAndShorttermCombinedAmount |
| AVGO | interest | 893.32 | 649 | higher | estimate |
| AMGN | cash | 25,811 | 13,190 | higher | CashAndCashEquivalentsAtCarryingValue + AvailableForSaleSecuritiesDebtSecurities |
| NFLX | debt | 17,607 | 15,132 | higher | NotesPayable + ShortTermBorrowings |
| NFLX | cash | 16,421 | 8,223 | higher | CashAndCashEquivalentsAtCarryingValue + AvailableForSaleSecuritiesDebtSecurities |
| NFLX | interest | 2,947 | 129 | higher | NonoperatingIncomeExpense |
| TXN | interest | 303.93 | 188 | higher | estimate |
| AMAT | debt | 7,732 | 6,532 | higher | LongTermDebtNoncurrent + LongTermDebtCurrent + ShortTermBorrowings |
| CRWD | receivables | 1,312 | 1,064 | higher | AccountsReceivableNetCurrent + NotesAndLoansReceivableNetNoncurrent |
| LIN | interest | 147.07 | 0 | higher | estimate |
| GILD | interest | 181 | 492 | **lower** | InvestmentIncomeNonoperating |
| KLAC | debt | 5,950 | 5,723 | higher | DebtInstrumentCarryingAmount |
| KLAC | cash | 3,513 | 4,741 | **lower** | CashAndCashEquivalentsAtCarryingValue + AvailableForSaleSecuritiesDebtSecurities + CashEquivalentsAtCarryingValue |
| KLAC | receivables | 3,339 | 3,072 | higher | AccountsReceivableNetCurrent + AccountsReceivableNetNoncurrent |
| KLAC | interest | 43.79 | 30.34 | higher | estimate |
| PEP | interest | 383.82 | 0 | higher | estimate |
| ISRG | cash | 7,250 | 6,800 | higher | CashAndCashEquivalentsAtCarryingValue + AvailableForSaleSecuritiesDebtSecurities |
| ISRG | interest | 270.13 | 243.6 | higher | estimate |
| BKNG | cash | 16,249 | 15,814 | higher | CashAndCashEquivalentsAtCarryingValue + LongTermInvestments |
| ABNB | debt | 2,500 | 2,371 | higher | DebtInstrumentCarryingAmount |
| REGN | interest | 702.67 | 548.6 | higher | estimate |
| MAR | interest | 18 | 38 | **lower** | OtherNonoperatingIncomeExpense |
| MNST | interest | 172.56 | 82.78 | higher | estimate |
| HLT | interest | 28.84 | 23 | higher | estimate |
| NXPI | debt | 12,978 | 10,978 | higher | LongTermDebtAndCapitalLeaseObligations + LongTermDebtAndCapitalLeaseObligationsCurrent + CommercialPaper |
| HONA | interest | 57.2 | 0 | higher | estimate |
| ADSK | interest | 70.83 | 24 | higher | estimate |
| BKR | interest | 534 | 0 | higher | OtherNonoperatingIncomeExpense |
| WDAY | cash | 6,456 | 5,643 | higher | CashAndCashEquivalentsAtCarryingValue + DebtSecuritiesAvailableForSaleExcludingAccruedInterest |
| CIEN | cash | 3,138 | 2,636 | higher | CashAndCashEquivalentsAtCarryingValue + AvailableForSaleSecuritiesDebtSecurities |
| CIEN | interest | 156.04 | 71.7 | higher | estimate |
| DXCM | cash | 1,902 | 1,818 | higher | CashAndCashEquivalentsAtCarryingValue + DebtSecuritiesAvailableForSaleExcludingAccruedInterestCurrent + LongTermInvestments |
| U | interest | 98.61 | 45.7 | higher | estimate |
| FIG | cash | 2,236 | 1,720 | higher | CashCashEquivalentsAndShortTermInvestments + AvailableForSaleSecuritiesDebtSecuritiesNoncurrent |
| FIG | interest | 83.3 | 44.8 | higher | estimate |
| HIMS | interest | 26.54 | 6.6 | higher | estimate |
| ENPH | cash | 1,002 | 932 | higher | CashAndCashEquivalentsAtCarryingValue + DebtSecuritiesAvailableForSaleExcludingAccruedInterest |
| ENPH | receivables | 321.58 | 250 | higher | AccountsReceivableNetCurrent + AccountsReceivableNetNoncurrent |
| NLST | interest | 11.84 | 0.9 | higher | estimate |
| PYPL | cash | 29,679 | 15,065 | higher | CashAndCashEquivalentsAtCarryingValue + DebtSecuritiesAvailableForSaleExcludingAccruedInterest |
| PYPL | interest | 336 | 0 | higher | InvestmentIncomeNonoperating |
| KDP | interest | 48.07 | 0 | higher | estimate |
| TTWO | interest | 41.73 | 0 | higher | estimate |
| ADP | cash | 40,849 | 3,277 | higher | CashAndCashEquivalentsAtCarryingValue + AvailableForSaleSecuritiesDebtSecurities |
| ADP | revenue | 5,491 | 5,161 | higher | RevenueFromContractWithCustomerExcludingAssessedTax |
| ADP | interest | 133.7 | 329.3 | **lower** | InvestmentIncomeInterest |
| MRNA | debt | 2,958 | 3,549 | **lower** | ConvertibleLongTermNotesPayable |
| CMCSA | cash | 15,471 | 7,596 | higher | CashAndCashEquivalentsAtCarryingValue + ShortTermInvestments + LongTermInvestments |
| CMCSA | receivables | 15,909 | 13,542 | higher | AccountsReceivableNetCurrent + AccountsReceivableNetNoncurrent |
| CMCSA | interest | 576.45 | 283 | higher | estimate |
| MELI | cash | 8,831 | 7,375 | higher | CashAndCashEquivalentsAtCarryingValue + ShortTermInvestments + LongTermInvestments |
| MELI | receivables | 1,028 | 439 | higher | AccountsReceivableNetCurrent + NotesAndLoansReceivableNetNoncurrent |
| HOOD | revenue | 3,799 | 2,636 | higher | Revenues |
| HOOD | interest | 217.19 | 1,163 | **lower** | estimate |
| XEL | interest | 121 | 0 | higher | OtherNonoperatingIncomeExpense |
| RKLB | debt | 1.72 | 3.01 | **lower** | LongTermDebtNoncurrent |
| COIN | revenue | 3,849 | 3,646 | higher | Revenues |
| CRWV | interest | 162 | 0 | higher | OtherNonoperatingIncomeExpense |
| IONQ | cash | 1,879 | 1,662 | higher | CashAndCashEquivalentsAtCarryingValue + AvailableForSaleSecuritiesDebtSecurities |
| IONQ | interest | 70.03 | 80.1 | **lower** | estimate |
| ABCL | receivables | 38.29 | 18 | higher | ReceivablesNetCurrent |
| ABCL | interest | 28.48 | 10.5 | higher | estimate |
| ONDS | debt | 11.29 | 6.1 | higher | NotesPayable + ConvertibleDebtCurrent |
| ONDS | cash | 838.01 | 789 | higher | CashAndCashEquivalentsAtCarryingValue + ShortTermInvestments + LongTermInvestments |
| AXTI | debt | 88 | 72.5 | higher | LongTermDebtNoncurrent + LongTermDebtCurrent + ShortTermBorrowings |
| AXTI | cash | 1,102 | 785 | higher | CashCashEquivalentsAndShortTermInvestments + LongTermInvestments |
| INFQ | interest | 23.28 | 13.5 | higher | OtherNonoperatingIncomeExpense |

### Refused by the automatic method

- SHOP: it made 4,300 of loans to customers in the period, but the debt that funds them was not found; it earns interest by lending (271), but the debt that funds the lending was not found
- ALNY: the interest it pays (316.3 a year) is too large for the debt that was read (1,013)
- TMUS: the interest it pays (4,185 a year) is too large for the debt that was read (6,343)
- GM: it made 28,505 of loans to customers in the period, but the debt that funds them was not found; it earns interest by lending (6,034), but the debt that funds the lending was not found
- PCAR: its balance sheet is reported by segment, and the structured data does not give the totals; it made 4,110 of loans to customers in the period, but the debt that funds them was not found
- WLTH: the interest it pays (13.16 a year) is too large for the debt that was read (2.63)

