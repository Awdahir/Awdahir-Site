"""The one source for everything that helps a first-time visitor find their way.

Read by build-sections.py (Home, Start Here, the Blog pinned card, the Insights hub, the checklist page, search),
by build-seo.py (the "Keep reading" block under every essay) and by build-search.py (the search index).
Change a link or a sentence here and rebuild: it changes on every page that shows it.

Rules for the words: plain, first person where the site is first person, no em dashes, no "moreover".
Every claim about the author comes from about.html. Every claim about money comes from an essay on this site,
or from a Canada.ca page named on the checklist.
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# ---------------------------------------------------------------- the author hook (15 seconds)
# The author's own words, December 17 2026. The facts match about.html (refugee camp in Kenya, Canada in 2010, economist, investor, author).
HOOK = (
    "I grew up in a refugee camp in Kenya. When I arrived in Canada in 2010, I did not know what a TFSA, credit score, "
    "or index fund was. Today I am an economist, investor, and author. This site is the resource I wish I had on day one."
)

# ---------------------------------------------------------------- where things live
CHECKLIST_PAGE = "newcomer-checklist.html"
CHECKLIST_PDF = "downloads/Newcomer First-Month Financial Checklist.pdf"
CHECKLIST_NAME = "Newcomer First-Month Financial Checklist"
START_PAGE = "start-here.html"
SEARCH_PAGE = "search.html"

TOOL_PAGES = {
    "halal": ("Halal Stock Screener", "halal-screen.html"),
    "mi": ("Market Intelligence", "market-intelligence.html"),
    "bands": ("The Two MA Bands", "two-ma-bands.html"),
    "p2v": ("Bitcoin P2V Model", "bitcoin-p2v-model.html"),
    "mood": ("Mr. Market Mood Meter", "mood-meter.html"),
    "ma200": ("The 200D MA + Honesty Lab", "ma200.html"),
    "sim": ("Household Investment Simulator", "investment-simulator.html"),
    "risk": ("Household Risk Lab", "risk-lab.html"),
    "zakat": ("Zakat Calculator for Canada", "zakat-calculator.html"),
    "btc4h": ("BTC 4-Hour Trend Ensemble", "btc-4h-trend-ensemble.html"),
    "qqqw": ("QQQ Weekly Stage-2", "qqq-weekly-stage-2.html"),
}
EXTRA_PAGES = {
    "planner": ("Free Family Financial Planner (Excel)", "family-financial-planner.html"),
    "halal-list": ("Halal List: Nasdaq-100 names already screened", "halal-list.html"),
    "halal-method": ("How the halal screen works: five rulebooks", "halal-methodology.html"),
    "book": ("Modern Money, the book", "modern-money.html"),
}

# The two groups on the Insights hub, in the author's words (December 2026): "Halal & Risk Management" and
# "Market Intelligence Tools". The keys and the order come from TOOL_GROUPS in scripts/siteframe.py, so the hub, the
# section bar and the hover box always agree. The two old anchors on the hub (#family, #market) still land on the right group.
TOOL_GROUP_TEXT = {
    "halal-risk": "For your own household and your own conscience: check a stock against five halal rulebooks, size the most you could lose, see what your savings could grow to, and work out the zakat you owe.",
    "market-tools": "For reading markets: trend, cycle and mood readings for Bitcoin, Ether and the Nasdaq-100. Each one shows its current status, dated. They describe the market. They do not tell you what to buy or sell.",
}
OLD_GROUP_ANCHORS = {"halal-risk": "family", "market-tools": "market"}

# ---------------------------------------------------------------- the three problems a visitor arrives with
# The questions are the author's own words. A card on the home page shows the question, the answer and one button (cta), and the
# button goes to a page that exists. The essays behind each answer are on Start Here, so the home page does not list them.
PROBLEMS = [
    dict(
        key="arrived", n=1,
        question="I just arrived. What should I do first?",
        answer="Get your SIN, open two accounts, start your credit history, and learn the tax and benefit rules, in the order that protects you.",
        cta=("Follow the first-month path", START_PAGE + "#arrived"),
    ),
    dict(
        key="debt", n=2,
        question="I have debt. Should I repay or invest?",
        answer="My order: a one-month cushion first, then any employer match, then debt that costs twenty percent or more, then investing.",
        cta=("See the order, step by step", "articles/employee-to-investor.html#what-to-do-in-order"),
    ),
    dict(
        key="halal", n=3,
        question="I want halal investing. Where do I start?",
        answer="Start by checking one stock you already own. Then learn how a halal index fund works and how to work out your zakat.",
        cta=("Check a stock you own", "halal-screen.html"),
    ),
]

# ---------------------------------------------------------------- Start Here: the five steps, in order
START_INTRO = "If you arrived in Canada less than two years ago, start with this sequence."
START_STEPS = [
    dict(key="systems", title="Learn the five money systems",
         why="Your SIN, your credit score, your bank accounts, your taxes and your benefits. Nobody hands you a manual, so this is the manual.",
         slug="financial-infrastructure-crash-course"),
    dict(key="budget", title="Make your first budget",
         why="Three numbers and a ten-minute weekly check. Then use the free planner to fill in your first-year costs.",
         slug="first-budget-framework", also=[("planner", "Free Family Financial Planner (Excel)")]),
    dict(key="scams", title="Protect yourself from scams and predatory lenders",
         why="Payday loans, credit repair, fake immigration services and forex mentors work on newcomers. Five rules stop nearly all of them.",
         slug="avoiding-predators"),
    dict(key="cushion", title="Build a starter emergency fund",
         why="Even one month of expenses changes how you sleep, and it keeps the first car repair off your credit card.",
         slug="emergency-fund-that-survives", also_essays=["pay-yourself-first"]),
    dict(key="invest", title="Put your first dollars to work",
         why="An account is only a container. Learn what goes inside it and the steps, in order, that turn a paycheque into owned assets.",
         slug="employee-to-investor", also_essays=["index-funds-explained"], also=[("sim", "Household Investment Simulator")]),
]

# After the five steps: where to go next, by situation.
START_BRANCHES = [
    ("debt", "I have debt",
     "Pick a method you will still be using in month nine, then follow the order: cushion, match, debt, investing.",
     ["debt-snowball-vs-avalanche", "pay-yourself-first", "employee-to-investor"]),
    ("halal", "I want halal investing",
     "Check one stock, learn the five rulebooks behind the screen, buy a broad halal fund and work out your zakat.",
     ["index-funds-explained", "halal-alternatives-to-gics-and-bonds-canada", "halal-asset-location-rebalancing-tfsa-rrsp-fhsa", "concentration-risk"]),
    ("family", "I am building for my family",
     "Money that outlives you comes from small, early, automatic habits and from how a household talks about money.",
     ["generational-wealth-new-country", "letter-to-immigrant-parents", "immigrant-money-mindset"]),
    ("income", "I want to earn more",
     "Turn the skills you already have into a second income, and keep what you earn.",
     ["side-hustle-to-main-hustle", "gig-work-taxes-canada-set-aside", "read-your-canadian-pay-stub", "newcomers-money-routine"]),
]

# Tools worth a click from Start Here, with one line on what each does for a newcomer.
START_TOOLS = [
    ("halal", "Check one stock you own against five halal rulebooks."),
    ("zakat", "Work out the zakat you owe, in Canadian dollars."),
    ("sim", "See what your monthly savings could grow to, before and after inflation."),
    ("risk", "Turn the loss you can afford into a position size."),
    ("planner", "Put your household numbers on one page, in a free Excel file."),
]

# ---------------------------------------------------------------- social proof (renders only what is real)
def proof():
    p = ROOT / "data" / "social-proof.json"
    try:
        d = json.loads(p.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        d = {}
    quotes = [q for q in d.get("testimonials", []) if q.get("quote") and q.get("name")]
    return dict(readers=d.get("readers"), households=d.get("households"), quotes=quotes)


# ---------------------------------------------------------------- what each essay points to next
# tools: keys in TOOL_PAGES (or EXTRA_PAGES) worth trying after this essay; essays: slugs worth reading next.
# Every essay has at least one tool and two essays. The build fails if one is missing.
RELATED = {
    # Investment 101 Basics
    "what-is-money-history": dict(tools=["sim"], essays=["psychology-of-money-lessons", "index-funds-explained", "time-preference-generational-wealth-immigrant-families"]),
    "first-budget-framework": dict(tools=["planner", "sim"], essays=["survival-budget", "pay-yourself-first", "emergency-fund-that-survives"]),
    "survival-budget": dict(tools=["planner"], essays=["first-budget-framework", "avoiding-predators", "emergency-fund-that-survives"]),
    "pay-yourself-first": dict(tools=["sim"], essays=["emergency-fund-that-survives", "wealthy-barber-lessons", "employee-to-investor"]),
    "emergency-fund-that-survives": dict(tools=["planner", "sim"], essays=["pay-yourself-first", "first-budget-framework", "debt-snowball-vs-avalanche"]),
    "debt-snowball-vs-avalanche": dict(tools=["planner", "sim"], essays=["employee-to-investor", "avoiding-predators", "pay-yourself-first"]),
    "avoiding-predators": dict(tools=["planner", "risk"], essays=["financial-infrastructure-crash-course", "debt-snowball-vs-avalanche", "first-budget-framework"]),
    "financial-infrastructure-crash-course": dict(tools=["planner", "zakat"], essays=["first-budget-framework", "avoiding-predators", "employee-to-investor"]),
    "index-funds-explained": dict(tools=["halal", "sim"], essays=["employee-to-investor", "simple-path-to-wealth-explained", "concentration-risk"]),
    "employee-to-investor": dict(tools=["sim", "halal"], essays=["index-funds-explained", "pay-yourself-first", "debt-snowball-vs-avalanche"]),
    "side-hustle-to-main-hustle": dict(tools=["planner", "risk"], essays=["survival-budget", "generational-wealth-new-country", "employee-to-investor"]),
    "generational-wealth-new-country": dict(tools=["sim"], essays=["letter-to-immigrant-parents", "time-preference-generational-wealth-immigrant-families", "immigrant-money-mindset"]),
    "letter-to-immigrant-parents": dict(tools=["sim"], essays=["generational-wealth-new-country", "pay-yourself-first", "time-preference-generational-wealth-immigrant-families"]),
    # Economics 101
    "time-preference-generational-wealth-immigrant-families": dict(tools=["sim"], essays=["generational-wealth-new-country", "letter-to-immigrant-parents", "what-is-money-history"]),
    # Mental Models
    "psychology-of-spending": dict(tools=["planner"], essays=["pay-yourself-first", "first-budget-framework", "take-back-your-attention-read-instead-of-scroll"]),
    "immigrant-money-mindset": dict(tools=["planner", "sim"], essays=["six-mental-models-for-immigrant-wealth", "gottman-marriage-and-money", "generational-wealth-new-country"]),
    "hard-assets-bid": dict(tools=["mi", "ma200"], essays=["two-numbers-i-watch", "reading-trend-shifts", "205-trillion-mirage"]),
    "two-numbers-i-watch": dict(tools=["mood", "mi"], essays=["reading-trend-shifts", "hard-assets-bid", "concentration-risk"]),
    "concentration-risk": dict(tools=["halal", "risk"], essays=["index-funds-explained", "two-numbers-i-watch", "illusion-of-the-average-balance-sheet"]),
    "reading-trend-shifts": dict(tools=["ma200", "mi", "bands"], essays=["two-numbers-i-watch", "hard-assets-bid", "bitcoin-bottom-is-in-or-weeks-away"]),
    "205-trillion-mirage": dict(tools=["sim"], essays=["illusion-of-the-average-balance-sheet", "snake-eating-its-tail", "hard-assets-bid"]),
    "illusion-of-the-average-balance-sheet": dict(tools=["sim"], essays=["205-trillion-mirage", "generational-wealth-new-country", "snake-eating-its-tail"]),
    "the-printing-press-humanitys-greatest-invention": dict(tools=["planner"], essays=["why-reading-is-the-ultimate-human-experience", "take-back-your-attention-read-instead-of-scroll", "one-light-day"]),
    "why-reading-is-the-ultimate-human-experience": dict(tools=["planner"], essays=["take-back-your-attention-read-instead-of-scroll", "the-printing-press-humanitys-greatest-invention", "psychology-of-money-lessons"]),
    "take-back-your-attention-read-instead-of-scroll": dict(tools=["planner"], essays=["why-reading-is-the-ultimate-human-experience", "psychology-of-spending", "the-printing-press-humanitys-greatest-invention"]),
    "six-mental-models-for-immigrant-wealth": dict(tools=["sim", "risk"], essays=["immigrant-money-mindset", "generational-wealth-new-country", "psychology-of-money-lessons"]),
    "snake-eating-its-tail": dict(tools=["sim"], essays=["205-trillion-mirage", "hard-assets-bid", "illusion-of-the-average-balance-sheet"]),
    "one-light-day": dict(tools=["sim"], essays=["pay-yourself-first", "time-preference-generational-wealth-immigrant-families", "emergency-fund-that-survives"]),
    "gottman-marriage-and-money": dict(tools=["planner"], essays=["immigrant-money-mindset", "first-budget-framework", "generational-wealth-new-country"]),
    "knowledge-is-good-higher-education-immigrants": dict(tools=["sim", "planner"], essays=["generational-wealth-new-country", "side-hustle-to-main-hustle", "six-mental-models-for-immigrant-wealth"]),
    "bitcoin-bottom-is-in-or-weeks-away": dict(tools=["mi", "bands", "ma200"], essays=["reading-trend-shifts", "two-numbers-i-watch", "hard-assets-bid"]),
    "how-to-read-financial-statements": dict(tools=["halal-list", "halal"], essays=["two-numbers-i-watch", "concentration-risk", "illusion-of-the-average-balance-sheet"]),
    # Other Book Summaries
    "psychology-of-money-lessons": dict(tools=["risk", "sim"], essays=["newcomers-money-routine", "immigrant-money-mindset", "what-is-money-history"]),
    "meet-the-frugalwoods-lessons": dict(tools=["planner", "sim"], essays=["newcomers-money-routine", "survival-budget", "pay-yourself-first"]),
    "wealthy-barber-lessons": dict(tools=["sim"], essays=["pay-yourself-first", "newcomers-money-routine", "meet-the-frugalwoods-lessons"]),
    "newcomers-money-routine": dict(tools=["planner", "sim"], essays=["wealthy-barber-lessons", "psychology-of-money-lessons", "meet-the-frugalwoods-lessons"]),
    "investing-101-graham-felix": dict(tools=["halal", "sim"], essays=["index-funds-explained", "simple-path-to-wealth-explained", "employee-to-investor"]),
    "antifragile-25-lessons": dict(tools=["risk"], essays=["antifragile-barbell-strategy", "antifragile-stronger-from-storm", "six-mental-models-for-immigrant-wealth"]),
    "antifragile-barbell-strategy": dict(tools=["risk", "sim"], essays=["antifragile-25-lessons", "antifragile-stronger-from-storm", "concentration-risk"]),
    "antifragile-stronger-from-storm": dict(tools=["risk"], essays=["antifragile-25-lessons", "antifragile-barbell-strategy", "emergency-fund-that-survives"]),
    "simple-path-to-wealth-explained": dict(tools=["sim", "halal"], essays=["index-funds-explained", "investing-101-graham-felix", "employee-to-investor"]),
    # --- Economics 101: the great economists readings (begin)
    "how-great-economists-would-solve-todays-problems": dict(tools=["risk", "planner"], essays=["adam-smith-should-government-rebalance-the-economy", "time-preference-generational-wealth-immigrant-families", "what-is-money-history"]),
    "adam-smith-should-government-rebalance-the-economy": dict(tools=["sim"], essays=["ricardo-do-trade-deficits-matter", "how-great-economists-would-solve-todays-problems", "time-preference-generational-wealth-immigrant-families"]),
    "ricardo-do-trade-deficits-matter": dict(tools=["risk", "sim"], essays=["marx-can-china-become-rich", "adam-smith-should-government-rebalance-the-economy", "time-preference-generational-wealth-immigrant-families"]),
    "marx-can-china-become-rich": dict(tools=["mood", "sim"], essays=["marshall-is-inequality-inevitable", "ricardo-do-trade-deficits-matter", "time-preference-generational-wealth-immigrant-families"]),
    "marshall-is-inequality-inevitable": dict(tools=["planner", "sim"], essays=["fisher-are-we-repeating-the-1930s", "marx-can-china-become-rich", "time-preference-generational-wealth-immigrant-families"]),
    "fisher-are-we-repeating-the-1930s": dict(tools=["risk", "sim"], essays=["keynes-to-invest-or-not-to-invest", "marshall-is-inequality-inevitable", "time-preference-generational-wealth-immigrant-families"]),
    "keynes-to-invest-or-not-to-invest": dict(tools=["planner", "sim"], essays=["schumpeter-what-drives-innovation", "fisher-are-we-repeating-the-1930s", "time-preference-generational-wealth-immigrant-families"]),
    "schumpeter-what-drives-innovation": dict(tools=["ma200", "sim"], essays=["hayek-what-can-we-learn-from-financial-crises", "keynes-to-invest-or-not-to-invest", "time-preference-generational-wealth-immigrant-families"]),
    "hayek-what-can-we-learn-from-financial-crises": dict(tools=["mood", "risk"], essays=["joan-robinson-why-are-wages-so-low", "schumpeter-what-drives-innovation", "time-preference-generational-wealth-immigrant-families"]),
    "joan-robinson-why-are-wages-so-low": dict(tools=["planner", "sim"], essays=["friedman-are-central-banks-doing-too-much", "hayek-what-can-we-learn-from-financial-crises", "time-preference-generational-wealth-immigrant-families"]),
    "friedman-are-central-banks-doing-too-much": dict(tools=["planner", "sim"], essays=["north-why-are-so-few-countries-prosperous", "joan-robinson-why-are-wages-so-low", "time-preference-generational-wealth-immigrant-families"]),
    "north-why-are-so-few-countries-prosperous": dict(tools=["risk", "sim"], essays=["solow-do-we-face-a-slow-growth-future", "friedman-are-central-banks-doing-too-much", "time-preference-generational-wealth-immigrant-families"]),
    "solow-do-we-face-a-slow-growth-future": dict(tools=["planner", "sim"], essays=["north-why-are-so-few-countries-prosperous", "time-preference-generational-wealth-immigrant-families", "what-is-money-history"]),
    # --- Economics 101: the great economists readings (end)
    # --- January 2027 essays (begin)
    "halal-mortgage-canada-real-cost": dict(tools=["planner", "zakat"], essays=["generational-wealth-new-country", "halal-alternatives-to-gics-and-bonds-canada", "halal-asset-location-rebalancing-tfsa-rrsp-fhsa"]),
    "halal-alternatives-to-gics-and-bonds-canada": dict(tools=["risk", "zakat"], essays=["emergency-fund-that-survives", "halal-asset-location-rebalancing-tfsa-rrsp-fhsa", "halal-mortgage-canada-real-cost"]),
    "islamic-will-canada-provincial-law": dict(tools=["zakat", "planner"], essays=["generational-wealth-new-country", "zakat-sadaqah-canada-charity-tax-credit-shares", "insure-immigrant-family-without-whole-life-pitch"]),
    "ayuuto-savings-circle-canada": dict(tools=["zakat", "planner"], essays=["islamic-will-canada-provincial-law", "invest-in-relatives-business-halal-canada", "halal-alternatives-to-gics-and-bonds-canada"]),
    "halal-trading-app-margin-shorting-options": dict(tools=["halal", "risk"], essays=["day-trading-taxes-canada-capital-gains-or-business-income", "halal-alternatives-to-gics-and-bonds-canada", "what-happens-when-you-press-buy"]),
    "house-back-home-taxes-math-risks": dict(tools=["planner", "sim"], essays=["first-tax-return-canada-newcomer-arrival-date", "survival-budget", "invest-in-relatives-business-halal-canada"]),
    "what-a-car-really-costs-newcomers-canada": dict(tools=["risk", "planner"], essays=["survival-budget", "halal-mortgage-canada-real-cost", "insure-immigrant-family-without-whole-life-pitch"]),
    "read-your-canadian-pay-stub": dict(tools=["planner", "halal"], essays=["gig-work-taxes-canada-set-aside", "laid-off-canada-severance-ei-first-30-days", "employee-to-investor"]),
    "insure-immigrant-family-without-whole-life-pitch": dict(tools=["planner", "risk"], essays=["islamic-will-canada-provincial-law", "emergency-fund-that-survives", "avoiding-predators"]),
    "arrived-in-canada-as-an-adult-oas-cpp-retirement": dict(tools=["sim", "planner"], essays=["first-tax-return-canada-newcomer-arrival-date", "employee-to-investor", "house-back-home-taxes-math-risks"]),
    "is-cashback-halal-credit-cards-canada": dict(tools=["zakat", "planner"], essays=["ayuuto-savings-circle-canada", "debt-snowball-vs-avalanche", "halal-mortgage-canada-real-cost"]),
    "halal-real-estate-investing-without-being-a-landlord": dict(tools=["halal", "zakat"], essays=["halal-asset-location-rebalancing-tfsa-rrsp-fhsa", "halal-mortgage-canada-real-cost", "concentration-risk"]),
    "invest-in-relatives-business-halal-canada": dict(tools=["risk", "zakat"], essays=["side-hustle-to-main-hustle", "ayuuto-savings-circle-canada", "immigrant-money-mindset"]),
    "zakat-sadaqah-canada-charity-tax-credit-shares": dict(tools=["zakat", "halal"], essays=["first-tax-return-canada-newcomer-arrival-date", "islamic-will-canada-provincial-law", "pay-for-hajj-from-canada-without-debt"]),
    "pay-for-hajj-from-canada-without-debt": dict(tools=["zakat", "planner"], essays=["halal-alternatives-to-gics-and-bonds-canada", "ayuuto-savings-circle-canada", "pay-yourself-first"]),
    "first-tax-return-canada-newcomer-arrival-date": dict(tools=["planner"], essays=["read-your-canadian-pay-stub", "financial-infrastructure-crash-course", "child-care-alberta-second-paycheck"]),
    "gig-work-taxes-canada-set-aside": dict(tools=["planner"], essays=["side-hustle-to-main-hustle", "read-your-canadian-pay-stub", "emergency-fund-that-survives"]),
    "first-apartment-canada-what-landlords-can-ask": dict(tools=["planner"], essays=["survival-budget", "insure-immigrant-family-without-whole-life-pitch", "avoiding-predators"]),
    "child-care-alberta-second-paycheck": dict(tools=["planner"], essays=["first-tax-return-canada-newcomer-arrival-date", "read-your-canadian-pay-stub", "gottman-marriage-and-money"]),
    "laid-off-canada-severance-ei-first-30-days": dict(tools=["planner"], essays=["emergency-fund-that-survives", "read-your-canadian-pay-stub", "survival-budget"]),
    "buy-us-stocks-from-canada-currency-costs": dict(tools=["halal", "sim"], essays=["halal-asset-location-rebalancing-tfsa-rrsp-fhsa", "what-happens-when-you-press-buy", "index-funds-explained"]),
    "how-dividends-work-in-canada": dict(tools=["sim", "halal"], essays=["halal-asset-location-rebalancing-tfsa-rrsp-fhsa", "index-funds-explained", "how-to-read-financial-statements"]),
    "buy-hold-bitcoin-safely-canada-etf-platform-wallet": dict(tools=["risk", "zakat"], essays=["hard-assets-bid", "halal-trading-app-margin-shorting-options", "avoiding-predators"]),
    "what-happens-when-you-press-buy": dict(tools=["risk", "halal"], essays=["buy-us-stocks-from-canada-currency-costs", "how-to-read-a-stock-chart-for-beginners", "index-funds-explained"]),
    "how-to-read-a-stock-chart-for-beginners": dict(tools=["ma200", "risk"], essays=["what-happens-when-you-press-buy", "rank-halal-stocks-momentum-relative-strength", "two-numbers-i-watch"]),
    "dcf-valuation-step-by-step-adobe": dict(tools=["halal", "risk"], essays=["how-to-read-financial-statements", "trading-earnings-season-shares-only", "rank-halal-stocks-momentum-relative-strength"]),
    "halal-asset-location-rebalancing-tfsa-rrsp-fhsa": dict(tools=["sim", "zakat"], essays=["employee-to-investor", "buy-us-stocks-from-canada-currency-costs", "how-dividends-work-in-canada"]),
    "rank-halal-stocks-momentum-relative-strength": dict(tools=["halal", "ma200"], essays=["halal-trading-app-margin-shorting-options", "concentration-risk", "trading-earnings-season-shares-only"]),
    "day-trading-taxes-canada-capital-gains-or-business-income": dict(tools=["risk", "zakat"], essays=["halal-trading-app-margin-shorting-options", "halal-asset-location-rebalancing-tfsa-rrsp-fhsa", "buy-hold-bitcoin-safely-canada-etf-platform-wallet"]),
    "trading-earnings-season-shares-only": dict(tools=["halal", "risk"], essays=["how-to-read-financial-statements", "what-happens-when-you-press-buy", "halal-trading-app-margin-shorting-options"]),
    # --- January 2027 essays (end)
}

# What each tool page points to: the essays that explain the idea behind it, and the tools to try next.
TOOL_RELATED = {
    "halal": dict(essays=["index-funds-explained", "employee-to-investor", "concentration-risk"], tools=["halal-list", "halal-method", "zakat"]),
    "mi": dict(essays=["reading-trend-shifts", "two-numbers-i-watch", "bitcoin-bottom-is-in-or-weeks-away"], tools=["ma200", "bands", "mood"]),
    "bands": dict(essays=["bitcoin-bottom-is-in-or-weeks-away", "reading-trend-shifts", "hard-assets-bid"], tools=["mi", "ma200", "mood"]),
    "p2v": dict(essays=["bitcoin-bottom-is-in-or-weeks-away", "reading-trend-shifts", "two-numbers-i-watch"], tools=["bands", "ma200", "mi"]),
    "mood": dict(essays=["two-numbers-i-watch", "psychology-of-money-lessons", "reading-trend-shifts"], tools=["ma200", "mi", "risk"]),
    "ma200": dict(essays=["reading-trend-shifts", "two-numbers-i-watch", "simple-path-to-wealth-explained"], tools=["mood", "bands", "mi"]),
    "sim": dict(essays=["pay-yourself-first", "index-funds-explained", "time-preference-generational-wealth-immigrant-families"], tools=["risk", "planner", "zakat"]),
    "risk": dict(essays=["antifragile-barbell-strategy", "concentration-risk", "avoiding-predators"], tools=["sim", "halal", "mi"]),
    "zakat": dict(essays=["zakat-sadaqah-canada-charity-tax-credit-shares", "pay-for-hajj-from-canada-without-debt", "employee-to-investor"], tools=["halal", "sim", "planner"]),
    "btc4h": dict(essays=["reading-trend-shifts", "bitcoin-bottom-is-in-or-weeks-away", "two-numbers-i-watch"], tools=["mi", "p2v", "risk"]),
    "qqqw": dict(essays=["reading-trend-shifts", "concentration-risk", "index-funds-explained"], tools=["ma200", "mood", "risk"]),
}


def lookup_tool(key):
    """(label, href) for a key in TOOL_PAGES or EXTRA_PAGES."""
    return TOOL_PAGES.get(key) or EXTRA_PAGES[key]


def check(manifest):
    """Fail the build if a slug is unknown, an essay has no tool or fewer than two related essays, or a tool has no essay."""
    by = {a["slug"]: a for a in manifest["articles"]}
    problems = []
    for slug, r in RELATED.items():
        if slug not in by:
            problems.append("RELATED names %s, which is not an essay" % slug)
    for slug in by:
        r = RELATED.get(slug)
        if not r:
            problems.append("%s has no entry in RELATED" % slug)
            continue
        if len(r["tools"]) < 1:
            problems.append("%s needs at least one tool" % slug)
        if len(r["essays"]) < 2:
            problems.append("%s needs at least two related essays" % slug)
        if slug in r["essays"]:
            problems.append("%s lists itself as related" % slug)
        for s in r["essays"]:
            if s not in by:
                problems.append("%s -> %s is not an essay" % (slug, s))
        for t in r["tools"]:
            if t not in TOOL_PAGES and t not in EXTRA_PAGES:
                problems.append("%s -> unknown tool %s" % (slug, t))
    for key, r in TOOL_RELATED.items():
        for s in r["essays"]:
            if s not in by:
                problems.append("tool %s -> %s is not an essay" % (key, s))
        for t in r["tools"]:
            if t not in TOOL_PAGES and t not in EXTRA_PAGES:
                problems.append("tool %s -> unknown tool %s" % (key, t))
    for step in START_STEPS:
        if step["slug"] not in by:
            problems.append("Start Here step %s is not an essay" % step["slug"])
        for s in step.get("also_essays", []):
            if s not in by:
                problems.append("Start Here step %s -> %s is not an essay" % (step["key"], s))
    for _, _, _, slugs in START_BRANCHES:
        for s in slugs:
            if s not in by:
                problems.append("Start Here branch -> %s is not an essay" % s)
    for p in PROBLEMS:
        for _, href in [p["cta"]]:
            page, _, anchor = href.partition("#")
            target = ROOT / page
            if page not in (START_PAGE, CHECKLIST_PAGE) and not target.exists():
                problems.append("problem %s links to %s, which does not exist" % (p["key"], href))
            elif anchor and page not in (START_PAGE, CHECKLIST_PAGE) and ('id="%s"' % anchor) not in target.read_text(encoding="utf-8"):
                problems.append("problem %s links to %s, but that page has no id=%r" % (p["key"], href, anchor))
    if problems:
        raise SystemExit("discovery.py: " + "\n  ".join(problems))
