"""The Newcomer First-Month Financial Checklist (Canada edition): the words, once.

Read by build-sections.py (the page newcomer-checklist.html), by make-checklist-pdf.py (the printable PDF in downloads/)
and by build-search.py. Edit the wording here, then run the build steps in docs/REORG.md and scripts/make-checklist-pdf.py.

Where each claim comes from
  - The advice on banking, credit, taxes, benefits and scams is from the essays on this site:
    financial-infrastructure-crash-course, first-budget-framework, emergency-fund-that-survives, pay-yourself-first,
    survival-budget, avoiding-predators and employee-to-investor.
  - Rules, form numbers and names are from the Canada.ca pages listed in SOURCES, last checked in December 2026:
    a SIN is free; a first tax return is filed the spring after the year of arrival; form RC66 is the Canada Child Benefit
    application; form RC151 applies for the GST/HST credit, now the Canada Groceries and Essentials Benefit (since July 2026),
    without a first return; TFSA room starts in the year you become a resident.
Rules, form names and benefit names change. Recheck the sources before each print run.
"""
import html

LAST_CHECKED = "December 2026"

SIN = "https://www.canada.ca/en/employment-social-development/services/sin/apply.html"
CRA_SCAM = "https://www.canada.ca/en/revenue-agency/corporate/scams-fraud/recognize-scam.html"
FCAC_DEPOSIT = "https://www.canada.ca/en/financial-consumer-agency/services/banking/deposit-insurance"
FCAC_CREDIT = "https://www.canada.ca/en/financial-consumer-agency/services/credit-reports-score/credit-report-score-basics"
FCAC_ERRORS = "https://www.canada.ca/en/financial-consumer-agency/services/credit-reports-score/check-errors"
CRA_NEWCOMERS = "https://www.canada.ca/en/revenue-agency/services/tax/international-non-residents/individuals-leaving-entering-canada-non-residents/newcomers-canada-immigrants.html"
CVITP = "https://www.canada.ca/en/revenue-agency/services/tax/individuals/community-volunteer-income-tax-program.html"
CCB = "https://www.canada.ca/en/revenue-agency/services/child-family-benefits/canada-child-benefit-overview.html"
CGEB = "https://www.canada.ca/en/revenue-agency/services/child-family-benefits/canada-groceries-essentials-benefit.html"
TFSA = "https://www.canada.ca/en/revenue-agency/services/tax/individuals/topics/tax-free-savings-account/opening.html"
NEWCOMER_SERVICES = "https://www.canada.ca/en/immigration-refugees-citizenship/campaigns/newcomer-services.html"

# (label, url) pairs shown at the end of the checklist. Every one is a Canada.ca page.
SOURCES = [
    ("Service Canada: apply for a Social Insurance Number", SIN),
    ("Canada Revenue Agency: recognize a scam", CRA_SCAM),
    ("Financial Consumer Agency of Canada: deposit insurance", FCAC_DEPOSIT),
    ("Financial Consumer Agency of Canada: credit report and score basics", FCAC_CREDIT),
    ("Financial Consumer Agency of Canada: checking your credit report for errors and fraud", FCAC_ERRORS),
    ("Canada Revenue Agency: newcomers to Canada", CRA_NEWCOMERS),
    ("Canada Revenue Agency: free tax clinics (Community Volunteer Income Tax Program)", CVITP),
    ("Canada Revenue Agency: Canada child benefit", CCB),
    ("Canada Revenue Agency: Canada Groceries and Essentials Benefit (formerly the GST/HST credit)", CGEB),
    ("Canada Revenue Agency: opening a TFSA", TFSA),
    ("Immigration, Refugees and Citizenship Canada: newcomer services", NEWCOMER_SERVICES),
]

# links are ("ext", label, url) for an official page, or ("essay", slug) / ("page", label, href) for this site.
WEEKS = [
    dict(
        key="w1", days="Days 1 to 7", title="Get your identity and your cash in order",
        lead="Everything else depends on these. Do them in this order.",
        items=[
            dict(id="sin", title="Apply for your Social Insurance Number (SIN)",
                 why="You need a SIN to work, to be paid and to file taxes. It is free, and applying online is the quickest way. Never pay anyone to apply for you.",
                 links=[("ext", "Service Canada: apply for a SIN", SIN)]),
            dict(id="sin-safe", title="Memorize your SIN and keep the paper at home",
                 why="Identity thieves want this number. A caller who demands it, or who demands payment by gift card, crypto or wire transfer, is running a scam.",
                 links=[("ext", "CRA: recognize a scam", CRA_SCAM)]),
            dict(id="accounts", title="Open a chequing account and a savings account",
                 why="Two accounts are enough to start: one for money moving in and out, and one for your emergency fund. Ask each bank or credit union about its newcomer package, because nobody volunteers it, and compare monthly fees. Check that your deposits are insured.",
                 links=[("ext", "FCAC: deposit insurance", FCAC_DEPOSIT)]),
            dict(id="overdraft", title="Say no to overdraft, or keep a buffer",
                 why="Overdraft fees hit people who are already stretched. Decline overdraft coverage, or keep a small cushion in the account."),
            dict(id="deposit", title="Set up direct deposit for your pay in your first week at a job",
                 why="Automating payday is where every good money system begins. Direct deposit and e-transfers are how money moves in daily life here."),
            dict(id="health", title="Apply for provincial health coverage, and ask when it starts",
                 why="Some provinces make new residents wait up to three months for coverage. Apply as soon as you arrive, and ask what covers you until it begins, so one clinic visit does not become a surprise bill."),
        ],
        note=("For readers who avoid interest (riba)",
              "Choose a no-interest account, or plan to give away any interest it pays. Deposit insurance covers only eligible deposits at member institutions, so check that a halal profit-sharing product is covered before you trust it with your emergency money."),
    ),
    dict(
        key="w2", days="Days 8 to 14", title="Know your numbers",
        lead="A budget that survives real life is simple.",
        items=[
            dict(id="three", title="Write down your three numbers",
                 why="Take-home income, fixed bills, and what is left to decide on. A reasonable first split of what is left is 60 percent to living, 30 percent to your future and 10 percent to a buffer. Change it to fit your life.",
                 links=[("essay", "first-budget-framework"), ("page", "Free Family Financial Planner (Excel)", "family-financial-planner.html")]),
            dict(id="survival", title="Work out your survival number",
                 why="The least you would spend in a month if your income stopped tomorrow: rent or mortgage, utilities, food, transport, insurance and minimum debt payments. It sets the size of your emergency fund.",
                 links=[("essay", "emergency-fund-that-survives")]),
            dict(id="auto", title="Set an automatic transfer to savings for the morning after payday",
                 why="Treat it like rent. Start smaller than you think you can manage, then raise it every quarter.",
                 links=[("essay", "pay-yourself-first")]),
            dict(id="home", title="Decide what you send home as a fixed monthly amount",
                 why="Family obligations are real, and they can quietly eat your savings. A set amount, planned first, protects both. Compare the fee and the exchange rate before you pick a service.",
                 links=[("essay", "survival-budget")]),
        ],
    ),
    dict(
        key="w3", days="Days 15 to 21", title="Start your credit history, safely",
        lead="In Canada your financial reputation is a number. You start with none.",
        items=[
            dict(id="score", title="Learn how a Canadian credit score works",
                 why="Scores run from 300 to 900. Credit history from another country usually does not follow you, so you start with a blank record. Landlords, lenders and some employers look at it.",
                 links=[("ext", "FCAC: credit report and score basics", FCAC_CREDIT)]),
            dict(id="card", title="Get one beginner credit card and use it lightly",
                 why="Choose a secured card (your own deposit backs the limit) or a newcomer card from a major bank. Make small purchases well under the limit, and pay the full balance every month, on time. Avoid sending many applications at once, because each one leaves a mark.",
                 links=[("essay", "financial-infrastructure-crash-course")]),
            dict(id="scams", title="Learn the five scam rules before you need them",
                 why="Payday loans, credit repair companies, forex mentors and fake immigration services all target newcomers. Five rules stop nearly all of them.",
                 links=[("essay", "avoiding-predators")]),
            dict(id="report", title="Check your credit report after a few months of use",
                 why="Look for errors and for accounts you did not open. A mistake fixed early costs less than one fixed late.",
                 links=[("ext", "FCAC: check your report for errors", FCAC_ERRORS)]),
        ],
        note=("For readers who avoid interest (riba)",
              "A credit card charges interest only on a balance carried past the due date. Many readers pay the full balance every month so that none is charged. For your own case, ask a scholar you trust."),
    ),
    dict(
        key="w4", days="Days 22 to 30", title="Taxes, benefits and your first investing steps",
        lead="Filing and applying are what unlock the money you may be owed.",
        items=[
            dict(id="taxdate", title="Put your first tax-filing date in your calendar",
                 why="You file a return in the spring after the year you arrive, usually by April 30, even if your income was low or zero. Filing unlocks most benefits.",
                 links=[("ext", "CRA: newcomers to Canada", CRA_NEWCOMERS)]),
            dict(id="taxhelp", title="Use free help if your taxes are simple",
                 why="Community volunteers file simple returns for free if your income is modest.",
                 links=[("ext", "CRA: free tax clinics", CVITP)]),
            dict(id="benefits", title="Apply for the benefits you may be owed",
                 why="With children, apply for the Canada Child Benefit (form RC66). Also apply for the Canada Groceries and Essentials Benefit, which replaced the GST/HST credit in July 2026 (form RC151). You can apply for it without filing a first return. Eligibility depends on your status.",
                 links=[("ext", "CRA: Canada child benefit", CCB), ("ext", "CRA: Canada Groceries and Essentials Benefit", CGEB)]),
            dict(id="tfsa", title="Learn what a TFSA is, and when your room starts",
                 why="If you are 18 or older and have a SIN, you can open a TFSA from the day you become a resident. Your room starts building in the year you became a resident, not before. An account is only a container: what you put inside it is the investment.",
                 links=[("ext", "CRA: opening a TFSA", TFSA), ("essay", "employee-to-investor")]),
            dict(id="order", title="Learn the order before you invest",
                 why="A one-month cushion first. Then any employer match. Then debt that costs twenty percent or more. Then your tax-free account, filled automatically on payday.",
                 links=[("essay", "employee-to-investor#what-to-do-in-order")]),
            dict(id="agency", title="Find your local settlement agency",
                 why="Free help with forms, benefits, language and jobs, if you are eligible. Use it without embarrassment.",
                 links=[("ext", "IRCC: newcomer services", NEWCOMER_SERVICES)]),
        ],
    ),
]

DAY30 = [
    "A SIN that you keep private, and two accounts with direct deposit",
    "Your three numbers and your survival number, written down",
    "An automatic transfer to savings on payday",
    "One beginner credit card, paid in full each month",
    "Your first tax-filing date in the calendar, and the benefit forms sent",
    "The order for your first investment: cushion, match, debt, then the tax-free account",
]

FINE = ("General education, not financial, tax or legal advice. Rules, forms and benefit names change, and some differ by province and by "
        "immigration status, so check each official page before you act. Last checked %s." % LAST_CHECKED)

TITLE = "Newcomer First-Month Financial Checklist"
SUBTITLE = "Canada edition"


def count():
    return sum(len(w["items"]) for w in WEEKS)


def _e(s):
    return html.escape(s, quote=True)


def render_links(item, essays, prefix=""):
    """essays: slug -> manifest entry. Returns the links paragraph for one item, or ''."""
    out = []
    for link in item.get("links", []):
        kind = link[0]
        if kind == "ext":
            out.append('<a href="%s" target="_blank" rel="noopener noreferrer">%s <span class="sr-only">(official page, opens in a new tab)</span><span aria-hidden="true">↗</span></a>' % (_e(link[2]), _e(link[1])))
        elif kind == "essay":
            slug, _, anchor = link[1].partition("#")
            e = essays[slug]
            out.append('<a href="%s%s%s">%s</a>' % (prefix, _e(e["canonical"]), ("#" + anchor) if anchor else "", _e(e["title"])))
        else:
            out.append('<a href="%s%s">%s</a>' % (prefix, _e(link[2]), _e(link[1])))
    return '<span class="sx-item-links">%s</span>' % "".join(out) if out else ""


def render_weeks(essays, prefix=""):
    parts = []
    n = 0
    for w in WEEKS:
        rows = []
        for it in w["items"]:
            n += 1
            rows.append(
                '<li class="sx-item" data-item="%(id)s"><label class="sx-item-box"><input type="checkbox" data-check="%(id)s">'
                '<span class="sr-only">Mark done: %(t)s</span></label>'
                '<div><span class="sx-item-title">%(n)d. %(t)s</span><span class="sx-item-why">%(why)s</span>%(links)s</div></li>'
                % {"id": it["id"], "n": n, "t": _e(it["title"]), "why": _e(it["why"]), "links": render_links(it, essays, prefix)}
            )
        note = ""
        if w.get("note"):
            note = '<p class="sx-note-box"><b>%s.</b> %s</p>' % (_e(w["note"][0]), _e(w["note"][1]))
        parts.append(
            '<section class="sx-week" id="%(k)s" aria-labelledby="%(k)s-h"><h2 id="%(k)s-h"><small>%(d)s</small>%(t)s</h2><p>%(lead)s</p>'
            '%(note)s<ol class="sx-items" start="%(start)d">%(rows)s</ol></section>'
            % {"k": w["key"], "d": _e(w["days"]), "t": _e(w["title"]), "lead": _e(w["lead"]), "rows": "".join(rows), "note": note,
               "start": n - len(w["items"]) + 1}
        )
    return "\n".join(parts)
