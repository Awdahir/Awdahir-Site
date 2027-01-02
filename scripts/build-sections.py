#!/usr/bin/env python3
"""Write the section pages of the site: Home, About, the three Book pages, the Blog and its shelves, and the Insights landing.

Pages this script owns (every other page keeps its own file):
    index.html            Home
    about.html            About (my story, contact)
    modern-money.html     Book: the flagship, with the buy button
    inside-the-book.html  Book: what is inside Modern Money
    books.html            Book: the Trading books and the Money Basics guides
    blog.html             Blog: the four shelves
    investment-101.html   Blog shelf: Investment 101 Basics
    library.html          Blog shelf: Other Book Summaries
    mental-models.html    Blog shelf: Mental Models
    ami.html              Insights: the eleven tools, in two groups

Economics 101 (the third Blog shelf) is written by scripts/build-economics-101.py.

Where the words live
    - The map of the site and the one-line blurbs: scripts/siteframe.py (SECTIONS, TOOLS).
    - Which essay is on which shelf, and in what order: SHELVES below. Each essay's own "section" in
      content-manifest.json must match; this script stops if an essay is missing from a shelf or listed twice.
    - Titles, descriptions, topics and reading times of essays: content-manifest.json.

Usage (standard library only; safe to run twice)
    python3 scripts/build-sections.py            # write the pages
    python3 scripts/build-sections.py --check    # compare the <main> of each page with the file; exit 1 if any differ

Then run, in this order: build-site-frame.py, build-seo.py, build-substack.py, stamp-assets.py (see docs/REORG.md).
"""
import argparse
import html
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import e101parts  # noqa: E402  (the two parts of Economics 101)
import siteframe as F  # noqa: E402
import discovery as D  # noqa: E402
import riskflag  # noqa: E402  (the one-line trading risk warning)
import checklist as CL  # noqa: E402
import seotext as T  # noqa: E402

ROOT = F.ROOT
NAME = "Immigrant Economist"
AUTHOR = F.AUTHOR
EMAIL = "awdahir@immigranteconomist.com"
SUBSTACK = "https://immigranteconomist.substack.com/"
PATREON = "https://patreon.com/awdahir"
PAYHIP = "https://payhip.com/ImmigrantEconomist"


def esc(s):
    return html.escape(s, quote=True)


# ---------------------------------------------------------------- the Blog shelves
# Order matters: it is the order a newcomer should read in. Each slug appears once on one shelf.
SHELVES = {
    "basics": {
        "page": "investment-101.html", "title": "Investment 101 Basics", "short": "Investment 101 Basics",
        "lead": "Start here if money is new in this country. Forty essays in four groups: the money basics in order, your first years in Canada, halal money, and investing and trading step by step.",
        "groups": [("start", "Start with the money basics",
             "Thirteen short essays, in order: what money is, a first budget, an emergency fund, debt, scams, registered accounts and your first index fund.", [
            "what-is-money-history", "first-budget-framework", "survival-budget", "pay-yourself-first",
            "emergency-fund-that-survives", "debt-snowball-vs-avalanche", "avoiding-predators",
            "financial-infrastructure-crash-course", "index-funds-explained", "employee-to-investor",
            "side-hustle-to-main-hustle", "generational-wealth-new-country", "letter-to-immigrant-parents"]),
            ("newcomers", "Your first years in Canada",
             "The pay stub, the first tax return, the apartment, the car, child care, insurance, a layoff, and the pension a late arrival can expect.", [
                "read-your-canadian-pay-stub", "first-tax-return-canada-newcomer-arrival-date", "first-apartment-canada-what-landlords-can-ask",
                "what-a-car-really-costs-newcomers-canada", "insure-immigrant-family-without-whole-life-pitch", "child-care-alberta-second-paycheck",
                "gig-work-taxes-canada-set-aside", "laid-off-canada-severance-ei-first-30-days", "house-back-home-taxes-math-risks",
                "arrived-in-canada-as-an-adult-oas-cpp-retirement"]),
            ("halal-money", "Halal money",
             "Cards, savings circles, safe money, a home, property, family business, zakat, Hajj and wills. I report what the scholars say and where they differ.", [
                "is-cashback-halal-credit-cards-canada", "ayuuto-savings-circle-canada", "halal-alternatives-to-gics-and-bonds-canada",
                "halal-mortgage-canada-real-cost", "halal-real-estate-investing-without-being-a-landlord", "invest-in-relatives-business-halal-canada",
                "zakat-sadaqah-canada-charity-tax-credit-shares", "pay-for-hajj-from-canada-without-debt", "islamic-will-canada-provincial-law",
                "halal-trading-app-margin-shorting-options"]),
            ("investing", "Investing and trading, step by step",
             "From your first order to the right account for each fund. Start at the top if you have never bought a share.", [
                "what-happens-when-you-press-buy", "buy-us-stocks-from-canada-currency-costs", "how-dividends-work-in-canada",
                "halal-asset-location-rebalancing-tfsa-rrsp-fhsa", "buy-hold-bitcoin-safely-canada-etf-platform-wallet",
                "how-to-read-a-stock-chart-for-beginners", "day-trading-taxes-canada-capital-gains-or-business-income"])],
    },
    "summaries": {
        "page": "library.html", "title": "Other Book Summaries", "short": "Other Book Summaries",
        "lead": "What I took from nine books on money and investing, and what a newcomer can use from each. Read the summary first. Buy the book if it earns a place on your shelf.",
        "groups": [(None, None, None, [
            "psychology-of-money-lessons", "wealthy-barber-lessons", "meet-the-frugalwoods-lessons",
            "newcomers-money-routine", "simple-path-to-wealth-explained", "investing-101-graham-felix",
            "antifragile-stronger-from-storm", "antifragile-barbell-strategy", "antifragile-25-lessons"])],
    },
    "models": {
        "page": "mental-models.html", "title": "Mental Models", "short": "Mental Models",
        "lead": "Ways to think about money, markets and attention. Twelve essays on how I read the economy and the companies in it, and nine on how habits, family and focus shape what you do with money.",
        "groups": [
            ("reading", "Reading markets and the economy",
             "The few numbers I watch, in markets and in company statements, and what they say about trend, concentration and risk.", [
                 "how-to-read-financial-statements", "dcf-valuation-step-by-step-adobe", "rank-halal-stocks-momentum-relative-strength",
                 "trading-earnings-season-shares-only", "two-numbers-i-watch", "reading-trend-shifts", "concentration-risk", "hard-assets-bid",
                 "205-trillion-mirage", "illusion-of-the-average-balance-sheet", "snake-eating-its-tail",
                 "bitcoin-bottom-is-in-or-weeks-away"]),
            ("thinking", "Thinking about money, family and attention",
             "How habits, family and focus decide what happens to your money.", [
                 "six-mental-models-for-immigrant-wealth", "psychology-of-spending", "immigrant-money-mindset",
                 "gottman-marriage-and-money", "knowledge-is-good-higher-education-immigrants",
                 "take-back-your-attention-read-instead-of-scroll",
                 "why-reading-is-the-ultimate-human-experience", "the-printing-press-humanitys-greatest-invention",
                 "one-light-day"]),
        ],
    },
}

# ---------------------------------------------------------------- the eleven tools: what you see, when to use it
TOOL_SUMMARY = {
    "halal": ("A box for a ticker. It opens a page for that stock with its Current Permissibility Status (Compliant, Purification required, Doubtful or Non-compliant) and the result under each of five halal rulebooks.",
              "You are checking one stock before you buy it."),
    "mi": ("A reading for Bitcoin and Ether: Up, Down or Inconclusive, a price chart and a dated log of every change.",
           "You want to know whether the trend is on your side before you add to a position or sell it."),
    "bands": ("Bitcoin or QQQ with two bands drawn around its slow, 20-week average.",
              "You hold for years and want to know whether price is stretched or cheap against its own history."),
    "p2v": ("A live 0 to 100 reading of how stretched Bitcoin is against its own history, drawn as a chart from blue at the bottom to red at the top.",
            "You want to know where Bitcoin sits in its cycle today, next to every cycle high and low since 2011."),
    "mood": ("A gauge from 0 to 100 built from six market inputs, with the chart behind it.",
             "Fear or greed is pulling at you and you want a calm second opinion."),
    "ma200": ("SPY, QQQ or Bitcoin against its 200-day average, and a test of how that rule would have done.",
              "You want a simple trend rule, and want to see what it cost and what it saved in past crashes."),
    "sim": ("A year-by-year table and chart of your savings growing, before and after inflation.",
            "You are deciding how much to put away each month."),
    "risk": ("A calculator that turns the loss you can afford into a position size, and five gates to pass.",
             "You are about to put money into something that can lose value."),
    "zakat": ("A form for cash, gold, silver, shares, business stock and debts, and the zakat due in Canadian dollars.",
              "Your zakat date has come round."),
    "btc4h": ("Bitcoin's 4-hour trend as In or Out, with an exposure level from 0% to 100% and the time of the last reading.",
              "You hold Bitcoin and want a rule, not your feelings, to say when the trend is with you."),
    "qqqw": ("The Nasdaq-100 (QQQ) weekly trend as In or Out, with the position size the rule allows and the date of the last reading.",
             "You invest in the Nasdaq-100 and want a slow, weekly rule that keeps you out of long downtrends."),
}

# a pointer on one card: the Halal List is a page of the Halal Stock Screener, not a ninth tool
TOOL_EXTRA = {
    "halal": '<p class="sx-tool-line"><b>Look up</b><span>The Nasdaq-100 names are already screened. Find them in the <a href="halal-list.html">Halal List</a>.</span></p>',
}


# ---------------------------------------------------------------- data
def load_manifest():
    return json.loads((ROOT / "content-manifest.json").read_text(encoding="utf-8"))


# ---------------------------------------------------------------- one-sentence takeaways for the essay cards
# Each card shows the title, one sentence, the read time and "Read essay". The sentences are cut down from the essay's own description in
# content-manifest.json, which stays as it is for search results and Substack. Every essay needs one, and it must be one sentence.
TAKEAWAY = {
    # Investment 101 Basics
    "what-is-money-history": "How money is created today, why inflation shrinks cash, and what a newcomer can own instead.",
    "first-budget-framework": "A budget that works uses three numbers and a ten-minute weekly check, with room left for what you did not plan.",
    "survival-budget": "How to run a household in an expensive city on a newcomer’s wage: control the three biggest expenses, fix what you send home and keep one weekly habit.",
    "pay-yourself-first": "Most people save what is left after spending, and an automatic transfer reverses that order.",
    "emergency-fund-that-survives": "How to size an emergency fund, where to keep it and how to protect it from yourself.",
    "debt-snowball-vs-avalanche": "One method saves more money on paper and the other works better in practice, so choose by whether you push through or drift when you cannot see results.",
    "avoiding-predators": "How payday loans, multi-level marketing, credit repair, forex mentors and fake immigration services work on newcomers, and five rules that stop nearly all of them.",
    "financial-infrastructure-crash-course": "How your SIN or SSN, credit score, bank accounts, taxes and benefits work in Canada and the US, in plain language.",
    "index-funds-explained": "How an index fund works, why the dull choice usually wins, and how to buy a halal one and leave it alone.",
    "employee-to-investor": "The account is only a container, so here is what goes inside it and the steps, in order, that turn a paycheck into owned assets.",
    "side-hustle-to-main-hustle": "How to start small, use the skills you already have, handle a regulated profession and grow a side income into something you own.",
    "generational-wealth-new-country": "How immigrant families build wealth that outlives them without an inherited head start.",
    "letter-to-immigrant-parents": "Open an account when your child is born, save steadily until they turn eighteen and let them see what patient saving can do.",
    # Economics 101
    "time-preference-generational-wealth-immigrant-families": "A plain-English guide to delayed gratification, early saving, low-fee index funds, consumerism and generational wealth for immigrant families.",
    # Mental Models
    "psychology-of-spending": "Willpower is the wrong tool for spending less, because spending follows what is around you, so make it harder to spend.",
    "immigrant-money-mindset": "The scarcity instincts, guilt about wanting wealth and family obligations that immigrants carry from back home, and how to update each one for life in the West.",
    "hard-assets-bid": "What the demand for gold and Bitcoin says about trust in paper money, and where each fits in a halal portfolio.",
    "two-numbers-i-watch": "Rates get the headlines, but liquidity and breadth tell me when to add risk and when to step back.",
    "concentration-risk": "A few giants now make up a large share of the index fund, which changes what “safe” means, and here is what I check as a halal investor.",
    "reading-trend-shifts": "Big shifts in the market trend rarely announce themselves, so these are the three things I watch to see a change before the headlines.",
    "205-trillion-mirage": "The national totals say households are in great shape, and this note shows where the wealth and debt sit and what that means for how I invest.",
    "illusion-of-the-average-balance-sheet": "An average hides who owns the $205.6 trillion in American household assets, so I show how it splits, how Canada compares and how to put our children on the ownership side.",
    "the-printing-press-humanitys-greatest-invention": "I vote for the printing press as the greatest invention, and I explain why with the three tests I use to judge any invention.",
    "why-reading-is-the-ultimate-human-experience": "Research links reading to a bigger vocabulary and a lower risk of dying, and here is how to get back to books if scrolling took your time.",
    "take-back-your-attention-read-instead-of-scroll": "A finished page beats an endless feed, and this is a practical plan to make room for books and the people beside you.",
    "six-mental-models-for-immigrant-wealth": "Hard work got us here but will not close the wealth gap on its own, so I borrowed six decision tools from investors to improve your odds.",
    "snake-eating-its-tail": "How interest can push government debt higher, why the picture of a snake eating its tail can mislead, and what the official U.S. numbers show.",
    "one-light-day": "Voyager 1 keeps running on shrinking power a light-day from Earth, and that says something about saving a little at a time.",
    "gottman-marriage-and-money": "A four-minute video by Dr. John Gottman changed how I see marriage and money, and here is what his research means for an immigrant household.",
    "knowledge-is-good-higher-education-immigrants": "A university degree remains one of the highest-returning assets available to immigrants in Canada and the United States, but returns vary so widely by field, cost and debt that every program needs its own audit.",
    "bitcoin-bottom-is-in-or-weeks-away": "Weekly RSI, December’s volume washout and Cowen’s risk metric suggest Bitcoin’s low is in or close, and I give the evidence, the odds and what would prove me wrong.",
    "how-to-read-financial-statements": "Five numbers and four red flags show how a company is really doing, and I use them on Apple and then on seven stocks from my Halal List.",
    # Other Book Summaries
    "psychology-of-money-lessons": "Why a janitor died with over $8 million while a Harvard-educated executive went bankrupt, and why that matters more if you grew up in an unstable economy.",
    "meet-the-frugalwoods-lessons": "Liz Thames and her husband saved over 70 percent of their income at their peak, and this review says which parts a newcomer can use.",
    "wealthy-barber-lessons": "A barber in Sarnia becomes wealthy on a barber’s income by following a system that starts with saving 10 percent before you spend anything.",
    "newcomers-money-routine": "A routine built from three books: The Psychology of Money for risk, Meet the Frugalwoods for your savings rate and The Wealthy Barber for automatic saving.",
    "investing-101-graham-felix": "A starting plan built from Benjamin Graham’s 1949 classic and Ben Felix’s tests of its lessons against the data.",
    "antifragile-25-lessons": "The 25 ideas from Taleb’s Antifragile that I use myself, in plain words with a real-life example for each, across money, work, health and relationships.",
    "antifragile-barbell-strategy": "Taleb says danger hides in the middle, at medium risk and medium reward, and I show how a newcomer can use his barbell instead.",
    "antifragile-stronger-from-storm": "Some things get stronger from shocks, and I explain why Taleb’s idea fits the immigrant story and what I like and dislike about the book.",
    "simple-path-to-wealth-explained": "JL Collins wrote the clearest investing book I know, and this essay takes you through every big idea in it, in plain words and with charts.",
    # --- Economics 101: the great economists readings (begin)
    "how-great-economists-would-solve-todays-problems": "The twelve left powerful mechanisms but few portable prescriptions, so use them as lenses, check the conditions each answer assumed and test every answer against current data.",
    "adam-smith-should-government-rebalance-the-economy": "Smith would have opposed picking winning industries but backed the open trade, fair competition and basic public services that let an economy reshape itself.",
    "ricardo-do-trade-deficits-matter": "Ricardo’s theory explains why countries trade but not why their trade accounts stay unbalanced, so a deficit is a clue about saving, money and investment, not a verdict on competitiveness.",
    "marx-can-china-become-rich": "Marx showed why owners chase profit and what that does to workers, but China grew by leaving his program behind, so the lessons that matter are about prices, incentives and the hard rebalancing still ahead.",
    "marshall-is-inequality-inevitable": "Marshall showed that scarcity and skills set pay and that schooling and measured taxes can narrow gaps, but five countries facing the same technology ended up with different Gini coefficients, so policy choices help decide how unequal a rich country becomes.",
    "fisher-are-we-repeating-the-1930s": "Fisher showed how falling prices make debts heavier and turn a fall into a spiral, but the record says the spiral needs heavy private debt, falling asset prices and falling goods prices together, so credit and property deserve more watching than prices alone.",
    "keynes-to-invest-or-not-to-invest": "Keynes was right that fear can starve an economy of spending and that public investment can help while rates are low and workers idle, but his own rule was to save in the boom, and today’s higher rates make every project earn its keep.",
    "schumpeter-what-drives-innovation": "Schumpeter was right that innovation comes from entrepreneurs who disrupt old firms, but the record shows weakening start-up rates, a large public role and a payoff that arrives in bursts, so the engine needs open entry, public research and room to fail, not just heroes.",
    "hayek-what-can-we-learn-from-financial-crises": "Hayek was right that credit booms plant the seeds of busts, but the record does not show that cheap policy rates alone cause them, and letting everything liquidate has a bad history, so the lesson is to restrain credit booms and keep failure orderly.",
    "joan-robinson-why-are-wages-so-low": "Robinson was right that employers can pay less than workers add, but half the productivity-pay gap is a price effect and most of labor’s real loss came after 2000, so target concentrated labor markets and test every remedy against the data.",
    "friedman-are-central-banks-doing-too-much": "Friedman was right that a collapsing money supply deepens a slump, but quantitative easing moved bond yields more clearly than prices or growth and his money-growth rule failed, so judge each central bank tool on its own evidence.",
    "north-why-are-so-few-countries-prosperous": "North was right that rules shape who gets rich, but the evidence cannot yet say which rules matter most or how a country changes them, so treat institutions as a question to test and not a recipe to copy.",
    "solow-do-we-face-a-slow-growth-future": "Solow was right that machines alone cannot lift incomes for good, but the slowdown has several causes and his model cannot say where new ideas come from, so distrust any forecast built on one growth rate.",
    # --- Economics 101: the great economists readings (end)
    # --- January 2027 essays (begin)
    "halal-mortgage-canada-real-cost": "Plan for 20% down and a payment $660 to $854 a month higher on $600,000, and let two FHSAs carry most of the down payment.",
    "halal-alternatives-to-gics-and-bonds-canada": "Keep money you need soon in insured cash that pays no interest, and use a sukuk fund only for money that can wait out a year like 2022, when it lost 8.5%.",
    "islamic-will-canada-provincial-law": "Your will controls only one of four ways wealth passes, so match every beneficiary form to your fara’id plan and have a lawyer in your province read the will.",
    "ayuuto-savings-circle-canada": "Waiting for the last pot costs about $45, but one member walking away can cost the group $4,500, so write the circle down before the first payment.",
    "halal-trading-app-margin-shorting-options": "The main rulebooks accept cash trades in screened shares and reject interest margin, short sales and options, while scholars split on day trading, futures and staking.",
    "house-back-home-taxes-math-risks": "Once your property abroad has cost you more than $100,000, Canada wants a form every year, and a 10% rent yield can shrink to about 4.6% before the currency moves.",
    "what-a-car-really-costs-newcomers-canada": "Work out the full monthly cost of the car before you look at the payment, keep any loan to 60 months or less, and get the insurance quote before you buy.",
    "read-your-canadian-pay-stub": "Compare your year-to-date totals with the 2027 maximums, claim the full employer match, and find out which fund your workplace money sits in.",
    "insure-immigrant-family-without-whole-life-pitch": "Insure the paycheque and the breadwinner’s life with simple cover first, and leave cash-value policies until your TFSA and RRSP are full.",
    "arrived-in-canada-as-an-adult-oas-cpp-retirement": "Land in Canada at 45 and you are on track for about half of OAS and half of a full-career CPP, so save early and favour a TFSA if GIS is likely.",
    "is-cashback-halal-credit-cards-canada": "Scholars differ on cards and cashback, but every view that allows them rests on paying the full statement on time, every single month.",
    "halal-real-estate-investing-without-being-a-landlord": "Screen the debt before the building, hold a US-listed halal REIT fund in your RRSP first, and treat every private property deal as a stranger until it answers your questions in writing.",
    "invest-in-relatives-business-halal-canada": "Pick one on purpose, a loan that only returns your money or a stake that can lose it, and put the contract, the loss rule and the exit in writing before you pay.",
    "zakat-sadaqah-canada-charity-tax-credit-shares": "Give zakat through a registered charity with a written zakat policy, keep the receipt, and in Alberta $2,500 given in 2026 takes about $1,298 off your tax bill.",
    "pay-for-hajj-from-canada-without-debt": "Plan for about $16,500 a person at 2027 prices, have it ready in January rather than May, and pay nobody outside Nusuk.",
    "first-tax-return-canada-newcomer-arrival-date": "Write down the day you became a resident, apply for benefits now instead of waiting for April, and file your 2026 return by April 30, 2027.",
    "gig-work-taxes-canada-set-aside": "With a job in Alberta and a gig on the side, move 30 to 40 cents of every dollar of gig profit into a separate account the day it lands.",
    "first-apartment-canada-what-landlords-can-ask": "Know your province’s deposit cap, leave the SIN box blank, and offer proof of savings or a guarantor before you ever offer months of prepaid rent.",
    "child-care-alberta-second-paycheck": "Run the whole sum before you decide: pay, tax, every child care bill, smaller benefits and the spousal credit your partner loses when you go back to work.",
    "laid-off-canada-severance-ei-first-30-days": "Apply for EI within a week, do not sign a release on the spot, and decide where the severance goes before payroll sends it.",
    "buy-us-stocks-from-canada-currency-costs": "Converting $10,000 to US dollars can cost $170 or $3 depending on the broker, so find the fee, convert once in one batch and leave the money on the US side.",
    "how-dividends-work-in-canada": "Outside a TFSA, $1,000 of eligible dividends costs a $55,000 Alberta family with two kids almost no tax but about $186 in Canada Child Benefit, so the TFSA is the first home for dividend payers.",
    "buy-hold-bitcoin-safely-canada-etf-platform-wallet": "An ETF protects you best from a failed firm and from your own mistakes, your own wallet protects you from middlemen, and nothing protects you from the price.",
    "what-happens-when-you-press-buy": "Impatience has a price, and a limit order placed in a quiet hour on a busy fund means you pay almost none of it.",
    "how-to-read-a-stock-chart-for-beginners": "Use a chart to describe what buyers and sellers did and to plan where you would be wrong, not to predict the next price.",
    "dcf-valuation-step-by-step-adobe": "A DCF gives a range and not a price, so the useful step is to run it backwards and ask whether you believe what the market is assuming.",
    "halal-asset-location-rebalancing-tfsa-rrsp-fhsa": "On $50,000, a sukuk fund in a taxable account loses about $684 a year to tax while a US Shariah equity fund in a TFSA loses about $78, so shelter the sukuk first.",
    "rank-halal-stocks-momentum-relative-strength": "Screen for halal first and rank by 12-1 momentum second, then keep the sleeve small, because a buyer who cannot short keeps only about half of the effect.",
    "day-trading-taxes-canada-capital-gains-or-business-income": "On a $10,000 trading profit in 2026, an Alberta worker earning $85,000 pays about $1,525 if it is a capital gain and about $3,050 if the CRA treats it as business income.",
    "trading-earnings-season-shares-only": "Decide before the report whether to exit, reduce or hold, and size for a gap of twice the implied move, because your stop does not work overnight.",
    # --- January 2027 essays (end)
}


def essays_by_slug(m):
    return {a["slug"]: a for a in m["articles"]}


def check_shelves(m):
    by = essays_by_slug(m)
    for slug in by:
        t = TAKEAWAY.get(slug)
        if not t:
            sys.exit("build-sections: %s has no one-sentence takeaway in TAKEAWAY" % slug)
        if len(re.findall(r"[.!?](?=\s+[A-Z“])", t.replace("Dr. ", "Dr ").replace("U.S.", "US"))) or not t.endswith("."):
            sys.exit("build-sections: the takeaway for %s must be one sentence ending in a full stop" % slug)
    for slug in TAKEAWAY:
        if slug not in by:
            sys.exit("build-sections: TAKEAWAY has %s, which is not an essay in content-manifest.json" % slug)
    seen = {}
    for key, sh in SHELVES.items():
        for _, _, _, slugs in sh["groups"]:
            for s in slugs:
                if s not in by:
                    sys.exit("build-sections: %s is on the %s shelf but not in content-manifest.json" % (s, key))
                if s in seen:
                    sys.exit("build-sections: %s is listed twice (%s and %s). An essay lives in one place." % (s, seen[s], key))
                if by[s].get("section") != key:
                    sys.exit("build-sections: %s says section %r in content-manifest.json but sits on the %s shelf" % (s, by[s].get("section"), key))
                seen[s] = key
    for a in m["articles"]:
        if a.get("section") in SHELVES and a["slug"] not in seen:
            sys.exit("build-sections: %s has section %r but is missing from that shelf" % (a["slug"], a["section"]))


# ---------------------------------------------------------------- page shell
FAVICONS = ('<link rel="icon" href="favicon.ico" sizes="48x48"><link rel="icon" type="image/png" sizes="32x32" href="assets/favicon/favicon-32.png">'
            '<link rel="icon" type="image/png" sizes="16x16" href="assets/favicon/favicon-16.png"><link rel="apple-touch-icon" href="assets/favicon/apple-touch-icon.png">'
            '<link rel="manifest" href="assets/favicon/site.webmanifest">')


def shell(rel, title, desc, main, css=(), js=(), body_class="", robots=None):
    """A whole page: head, frozen header and bar, <main>, back link, footer, scripts.
    The title and description printed come from scripts/seotext.py (META for pages it lists, the length rules for the rest).
    build-seo.py adds the canonical and social tags, the legal row and the consent scripts afterwards."""
    full_title, desc = T.fit(rel, "%s · %s" % (title, NAME), desc)
    sheets = "".join('<link rel="stylesheet" href="assets/%s">\n' % c for c in ("style.css",) + tuple(css) + ("sections.css", "frame.css"))
    scripts = "".join('<script src="assets/%s"></script>\n' % j for j in ("social-footer.js", "site.js") + tuple(js))
    robots_tag = ('<meta name="robots" content="%s">\n' % robots) if robots else ""
    return (
        '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n'
        '<meta name="viewport" content="width=device-width, initial-scale=1">\n'
        '<meta name="description" content="%s">\n%s<title>%s</title>\n%s\n%s'
        "<script>document.documentElement.classList.add('js')</script>\n</head>\n"
        '<body%s>\n<a class="skip" href="#main">Skip to content</a>\n%s\n<main id="main" class="sx">\n%s</main>\n'
        '<!--frame:end-->%s<!--/frame:end-->\n%s\n%s'
        '<script src="assets/frame.js" defer></script>\n</body>\n</html>\n'
        % (esc(desc), robots_tag, esc(full_title), FAVICONS, sheets, (' class="%s"' % body_class) if body_class else "",
           F.header_html(rel), main, F.end_html(rel), F.footer_html(rel), scripts)
    )


def head(eyebrow, h1, lead, meta=""):
    return (
        '<header class="sx-head"><div class="sx-wrap">\n'
        '  <p class="sx-eyebrow">%s</p>\n  <h1>%s</h1>\n  <p class="sx-lead">%s</p>%s\n</div></header>\n' % (eyebrow, h1, lead, meta)
    )


def picture(base, alt, sizes, width, height, small=True, eager=False):
    """A cover: WebP with a JPEG fallback, two sizes."""
    sm = base + "-sm" if small else base
    return (
        '<picture><source type="image/webp" srcset="assets/store/%(sm)s.webp 420w, assets/store/%(b)s.webp 900w" sizes="%(sz)s">'
        '<img src="assets/store/%(sm)s.jpg" srcset="assets/store/%(sm)s.jpg 420w, assets/store/%(b)s.jpg 900w" sizes="%(sz)s" '
        'width="%(w)d" height="%(h)d" alt="%(alt)s"%(ld)s decoding="async"></picture>'
        % {"sm": sm, "b": base, "sz": sizes, "w": width, "h": height, "alt": esc(alt), "ld": "" if eager else ' loading="lazy"'}
    )


def buy_button(pid, name, label, live, price, href=PAYHIP, cls="button st-buy-btn", extra="", what=None):
    # The accessible name starts with the words on the button (assets/store.js swaps them for the live label and
    # rewrites the name the same way), so a screen-reader user hears what a sighted reader sees, then what it buys.
    ctx = "%s, CA$%s" % (name, price)
    return ('<a class="%s" data-buy="%s" data-name="%s" data-live-label="%s" data-ctx="%s" href="%s" target="_blank" rel="noopener noreferrer" '
            'aria-label="%s: %s"%s>%s</a>' % (cls, pid, esc(name), esc(live), esc(ctx), href, esc(label), esc(ctx), extra, esc(label)))


# ---------------------------------------------------------------- Home
# The three-card guide under the book band (it replaced the slate strip under the menu). The one-line descriptions are the menu panels' own.
GUIDE = (
    '<section class="sx-guide" aria-labelledby="guide-head"><div class="sx-wrap">\n'
    '  <h2 class="sx-guide-head" id="guide-head">How this site works</h2>\n'
    '  <div class="sx-guide-grid">\n'
    '    <article class="sx-guide-card is-blog"><h3><a href="blog.html">Blog <span aria-hidden="true">→</span></a></h3>'
    '<p class="sx-guide-lead">Explains the ideas.</p><p>Essays and a lecture series, in four categories.</p></article>\n'
    '    <article class="sx-guide-card is-insights"><h3><a href="ami.html">Insights <span aria-hidden="true">→</span></a></h3>'
    '<p class="sx-guide-lead">Shows the numbers.</p><p>Eleven free tools in two groups. Each one says what you are looking at.</p></article>\n'
    '    <article class="sx-guide-card is-books"><h3><a href="modern-money.html">Books <span aria-hidden="true">→</span></a></h3>'
    '<p class="sx-guide-lead">Cover the complete system.</p><p>Modern Money, and the shorter books beside it.</p></article>\n'
    '  </div>\n'
    '</div></section>\n'
)

PDF_HREF = D.CHECKLIST_PDF.replace(" ", "%20")


def gate_button(label="Get the free checklist (PDF)", cls="button"):
    """The checklist download. The email step is assets/download-gate.js, which finds the data-email-gate attribute."""
    return ('<a class="%s" data-email-gate data-gate-noun="checklist" href="%s" download>%s</a>' % (cls, PDF_HREF, esc(label)))


def problem_card(p):
    """A short answer and one next step. The essays behind it are one click away on Start Here, so the home page does not list them."""
    return (
        '<article class="sx-problem" data-k="%s"><span class="sx-problem-n" aria-hidden="true">%d</span>'
        '<h3>%s</h3><p class="sx-problem-answer">%s</p>'
        '<a class="button" href="%s">%s</a></article>\n'
        % (p["key"], p["n"], esc(p["question"]), esc(p["answer"]), esc(p["cta"][1]), esc(p["cta"][0])))


def proof_band():
    """Social proof. Shows only what data/social-proof.json holds. With nothing in it, the band is left out. Never a made-up number."""
    pr = D.proof()
    facts = []
    if pr["readers"]:
        facts.append('<p><span class="sx-proof-count">%s readers</span> get the Sunday letter.</p>' % format(int(pr["readers"]), ","))
    if pr["households"]:
        facts.append('<p><span class="sx-proof-count">%s households</span> have downloaded the family planner.</p>' % format(int(pr["households"]), ","))
    quotes = "".join('<figure class="sx-quote"><blockquote><p>%s</p></blockquote><figcaption>%s</figcaption></figure>' % (esc(q["quote"]), esc(q["name"])) for q in pr["quotes"])
    ask = '<a class="sx-link" href="about.html#contact">Send me a note <span aria-hidden="true">→</span></a>'
    if not facts and not quotes:
        return ""   # nothing to show yet, and an empty proof band is worse than none (23 Dec 2026)
    body = '<div class="sx-proof-row">%s%s</div>' % ("".join(facts), ask)
    if quotes:
        body += '<div class="sx-quotes">%s</div>' % quotes
    return '<section class="sx-proof" aria-label="What readers say"><div class="sx-wrap">%s</div></section>\n' % body


def note_section():
    """"A note from Awdahir". It lives at the end of the Modern Money page, not on the home page."""
    return (
        '<section class="sx-notesec" aria-label="A note from Awdahir"><div class="sx-wrap sx-note" id="note">\n'
        '  <div class="sx-note-copy">\n'
        '    <p class="sx-eyebrow">A note from Awdahir</p>\n'
        '    <blockquote>\u201cI started Immigrant Economist because the best money advice I ever got fit on an index card. '
        'Everything here aims to be that useful.\u201d</blockquote>\n'
        '    <a class="sx-link" href="about.html">My story <span aria-hidden="true">\u2192</span></a>\n'
        '  </div>\n'
        '  <figure><img src="assets/awdahir-avatar-2026.jpg" alt="Awdahir, author of Modern Money" width="486" height="486" loading="lazy" decoding="async">'
        '<figcaption>Awdahir - Author of Modern Money</figcaption></figure>\n'
        '</div></section>\n')


def hook_aside(label_id, label, text):
    """The dark author-story panel: the 15-second story, the name, and a link to the full story."""
    return (
        '<aside class="sx-hook" aria-labelledby="%s">\n'
        '    <p class="sx-hook-label" id="%s">%s</p>\n'
        '    <blockquote><p>%s</p></blockquote>\n'
        '    <div class="sx-hook-by"><img src="assets/awdahir-avatar-2026.jpg" alt="" width="486" height="486" decoding="async">'
        '<div><strong>Awdahir</strong><span>Economist, investor and author of Modern Money</span></div>'
        '<a class="sx-link" href="about.html">My story <span aria-hidden="true">→</span></a></div>\n'
        '  </aside>\n' % (label_id, label_id, esc(label), esc(text)))


def page_home(m):
    """Home is kept short on purpose: who this is, three starting points, the book, how the site is laid out, the Sunday letter.
    The free checklist has its own page (one link in the hero), the note from Awdahir sits on the Modern Money page, and anything
    that already has a section of its own is reached from the menu, not repeated here."""
    problems = "".join(problem_card(p) for p in D.PROBLEMS)
    main = (
        '<section class="sx-hero sx-hero-home" aria-labelledby="home-h1"><div class="sx-wrap sx-hero-grid">\n'
        '  <div class="sx-hero-copy">\n'
        '    <p class="sx-eyebrow">Immigrant Economist</p>\n'
        '    <h1 id="home-h1">Money lessons for <em>immigrant families</em>.</h1>\n'
        '    <p class="sx-deck">I explain saving, debt and investing to people who are building a life in a new country.</p>\n'
        '    <div class="sx-actions"><a class="button" href="%(start)s">Start here</a>'
        '<a class="sx-link" href="%(page)s">Get the free first-month checklist <span aria-hidden="true">\u2192</span></a></div>\n'
        '  </div>\n'
        '  %(hook_aside)s'
        '</div></section>\n'
        '<section class="sx-start" id="start" aria-labelledby="start-h"><div class="sx-wrap">\n'
        '  <p class="sx-eyebrow">Start with your situation</p>\n'
        '  <h2 id="start-h">Which of these sounds like you?</h2>\n'
        '  <div class="sx-problems">\n%(problems)s  </div>\n'
        '</div></section>\n'
        '%(proof)s'
        '<section class="sx-bookband" id="book" aria-labelledby="book-h"><div class="sx-wrap sx-bookband-grid">\n'
        '  <figure>%(cover)s</figure>\n'
        '  <div class="sx-bookband-copy">\n'
        '    <p class="sx-eyebrow">The book</p>\n'
        '    <h2 id="book-h">Modern Money: the whole system in one book</h2>\n'
        '    <p><strong>Written by an immigrant, for immigrants.</strong> All of financial literacy in one book: how money is created, '
        'why cash loses value, and how to move from earning wages to owning assets.</p>\n'
        '    <div class="sx-actions">%(buy)s<a class="sx-link" href="inside-the-book.html">See what\u2019s inside <span aria-hidden="true">\u2192</span></a>'
        '<a class="sx-link" href="books.html">See all books <span aria-hidden="true">\u2192</span></a></div>\n'
        '  </div>\n'
        '</div></section>\n'
        '%(guide)s'
        '<section class="sx-letterband" id="letter" aria-labelledby="letter-h"><div class="sx-wrap sx-letterband-grid">\n'
        '  <div>\n'
        '    <p class="sx-eyebrow">The Awdahir Letter</p>\n'
        '    <h2 id="letter-h">One money idea, every Sunday.</h2>\n'
        '    <p>I write a short essay on Substack with one practical idea about spending, saving or investing, readable in under five minutes. It is free.</p>\n'
        '  </div>\n'
        '  <div class="sx-actions" data-signup-slot><a class="button" href="%(substack)s" target="_blank" rel="noopener noreferrer">Subscribe on Substack</a></div>\n'
        '</div></section>\n'
    ) % {
        "start": D.START_PAGE, "page": D.CHECKLIST_PAGE, "hook_aside": hook_aside("hook-label", "Why I built this site", D.HOOK),
        "problems": problems, "proof": proof_band(),
        "buy": buy_button("modern-money", "Modern Money", "Buy the Flagship Book", "Buy the Flagship Book", "39", what="the flagship book, Modern Money,"),
        "cover": picture("modern-money", "Cover of Modern Money: Intelligent Financial Literacy to Escape the Debt Trap, by %s" % AUTHOR,
                         "(min-width: 1000px) 250px, 58vw", 900, 1354),
        "guide": GUIDE, "substack": SUBSTACK, "patreon": PATREON,
    }
    return shell("index.html", "Money lessons for immigrant families",
                 "I explain saving, debt and investing to people who are building a life in a new country.",
                 main, js=("store-config.js", "store.js"), body_class="sx-home")


# ---------------------------------------------------------------- Start Here
def minutes(e):
    mm = re.search(r"(\d+)", e.get("readTime", "") or "")
    return int(mm.group(1)) if mm else 0


def page_start(m):
    by = essays_by_slug(m)
    total = sum(minutes(by[s["slug"]]) for s in D.START_STEPS)
    steps = []
    for i, s in enumerate(D.START_STEPS, 1):
        e = by[s["slug"]]
        also = ['<a href="%s">%s</a>' % (esc(D.lookup_tool(k)[1]), esc(label)) for k, label in s.get("also", [])]
        also += ['<a href="%s" data-slug="%s">%s</a>' % (esc(by[x]["canonical"]), x, esc(by[x]["title"])) for x in s.get("also_essays", [])]
        also_html = ('<p class="sx-pstep-also">Also: %s</p>' % " · ".join(also)) if also else ""
        steps.append(
            '<li class="sx-pstep" data-slug="%(slug)s"><label class="sx-pstep-check"><input type="checkbox" data-step="%(slug)s">'
            '<span class="sr-only">Mark step %(i)d as read: %(t)s</span></label>'
            '<div><h3><span class="sx-pstep-n">Step %(i)d</span><a href="%(href)s" data-slug="%(slug)s">%(t)s</a></h3>'
            '<p>%(why)s</p><p class="sx-pstep-meta">%(time)s · Essay: %(etitle)s</p>%(also)s</div></li>\n'
            % {"slug": s["slug"], "i": i, "t": esc(s["title"]), "href": esc(e["canonical"]), "why": esc(s["why"]),
               "time": esc(e.get("readTime", "")), "etitle": esc(e["title"]), "also": also_html})
    branches = ""
    for key, title, blurb, slugs in D.START_BRANCHES:
        lis = "".join('<li><a href="%s" data-slug="%s">%s</a></li>' % (esc(by[x]["canonical"]), x, esc(by[x]["title"])) for x in slugs)
        branches += '<article class="sx-branch" id="%s"><h3>%s</h3><p>%s</p><ul>%s</ul></article>\n' % (key, esc(title), esc(blurb), lis)
    chips = "".join(
        '<a class="sx-toolchip" href="%s"><strong>%s</strong><span>%s</span></a>' % (esc(D.lookup_tool(k)[1]), esc(D.lookup_tool(k)[0]), esc(line))
        for k, line in D.START_TOOLS)
    head_html = head(
        "Start here", "Money basics for newcomers to Canada",
        esc(D.START_INTRO) + " Five steps, in order. About %d minutes of reading in all, and you can stop after any step." % total)
    main = head_html + (
        '<section class="sx-path" id="arrived" aria-labelledby="path-h"><div class="sx-wrap">\n'
        '  <p class="sx-eyebrow">The first-month path</p>\n'
        '  <h2 id="path-h">Five steps, in this order</h2>\n'
        '  <div class="sx-progress" data-path-progress><span class="sx-progress-text" aria-live="polite"><span data-done>0</span> of %(n)d steps read</span>'
        '<div class="sx-progress-bar" aria-hidden="true"><span></span></div></div>\n'
        '  <ol class="sx-psteps">\n%(steps)s  </ol>\n'
        '  <p class="sx-fine">Your progress is saved in this browser only. Nothing is sent anywhere. <button type="button" class="sx-link" data-clear-read>Clear my progress</button></p>\n'
        '</div></section>\n'
        '<section class="sx-branches-wrap" id="next" aria-labelledby="next-h"><div class="sx-wrap">\n'
        '  <p class="sx-eyebrow">After the five steps</p>\n'
        '  <h2 id="next-h">Where to go next</h2>\n'
        '  <div class="sx-branches">\n%(branches)s  </div>\n'
        '</div></section>\n'
        '<section class="sx-tools-row" id="tools" aria-labelledby="tools-h"><div class="sx-wrap">\n'
        '  <p class="sx-eyebrow">Free tools</p>\n'
        '  <h2 id="tools-h">Use these along the way</h2>\n'
        '  <div class="sx-toolchips">%(chips)s</div>\n'
        '</div></section>\n'
        '<div class="sx-wrap"><section class="sx-cta-band" aria-labelledby="cta-h">\n'
        '  <div><h2 id="cta-h">Take the first month with you</h2>'
        '<p>The checklist puts the whole path on one page, week by week, with the official Canadian page for each step.</p></div>\n'
        '  <div class="sx-actions">%(gate)s<a class="sx-link" href="%(page)s" style="color:#fff">Read it online <span aria-hidden="true">→</span></a></div>\n'
        '</section>\n'
        '<p class="sx-fine">Written by <a href="about.html">Awdahir</a>, who grew up in a refugee camp in Kenya and arrived in Canada in 2010. '
        'This is general education, not financial, tax or legal advice.</p></div>\n'
    ) % {"n": len(D.START_STEPS), "steps": "".join(steps), "branches": branches, "chips": chips,
         "gate": gate_button(), "page": D.CHECKLIST_PAGE}
    return shell("start-here.html", "Start Here: Money Basics for Newcomers to Canada",
                 "A five-step path for your first months in Canada.", main)


# ---------------------------------------------------------------- the checklist page
def page_checklist(m):
    by = essays_by_slug(m)
    n = CL.count()
    sources = "".join('<li><a href="%s" target="_blank" rel="noopener noreferrer">%s <span class="sr-only">(opens in a new tab)</span><span aria-hidden="true">↗</span></a></li>'
                      % (esc(u), esc(t)) for t, u in CL.SOURCES)
    day30 = "".join("<li>%s</li>" % esc(x) for x in CL.DAY30)
    main = head("Free checklist · %s" % CL.SUBTITLE, esc(CL.TITLE),
                "Thirty days, four weeks, in order. Each step says why it matters and links to the official page. Tick them off as you go: "
                "your ticks stay in this browser only.") + (
        '<div class="sx-wrap sx-body">\n'
        '<div class="sx-check-top"><div class="sx-progress" data-check-progress><span class="sx-progress-text" aria-live="polite"><span data-done>0</span> of %(n)d done</span>'
        '<div class="sx-progress-bar" aria-hidden="true"><span></span></div></div>'
        '<div class="sx-check-actions">%(gate)s<button type="button" class="sx-link" data-print>Print this page</button>'
        '<button type="button" class="sx-link" data-reset-checks>Start over</button></div></div>\n'
        '%(weeks)s\n'
        '<section class="sx-day30" aria-labelledby="day30-h"><h2 id="day30-h">By day 30 you should have</h2><ul>%(day30)s</ul></section>\n'
        '<p class="sx-note-box"><b>Next.</b> The <a href="%(start)s">Start Here path</a> goes deeper on each step. '
        'The <a href="family-financial-planner.html">free family planner</a> puts your numbers on one page.</p>\n'
        '<section class="sx-sources" aria-labelledby="src-h"><h2 id="src-h">Official sources</h2><ul>%(sources)s</ul></section>\n'
        '<p class="sx-fine">%(fine)s</p>\n'
        '</div>\n'
    ) % {"n": n, "gate": gate_button("Download the PDF", "button"), "weeks": CL.render_weeks(by), "day30": day30, "start": D.START_PAGE,
         "sources": sources, "fine": esc(CL.FINE)}
    return shell("newcomer-checklist.html", CL.TITLE, "A free 30-day money checklist for newcomers to Canada.", main,
                 js=("store-config.js",), body_class="sx-checklist")


# ---------------------------------------------------------------- search
SEARCH_SUGGEST = ["SIN", "TFSA", "Credit score", "Emergency fund", "Zakat", "Halal", "Index fund", "Debt", "Budget", "Scams", "Remittances", "Gold"]


def search_form(fid="q", big=False, value=""):
    return (
        '<form class="sx-search%s" role="search" action="%s" method="get">'
        '<label for="%s">Search every essay, lesson and tool</label>'
        '<div class="sx-search-row"><input id="%s" type="search" name="q" value="%s" placeholder="Try SIN, TFSA, credit score or zakat" autocomplete="off" enterkeyhint="search">'
        '<button type="submit">Search</button></div></form>'
        % (" sx-search-big" if big else "", D.SEARCH_PAGE, fid, fid, esc(value)))


def page_search(m):
    chips = "".join('<li><a href="%s?q=%s">%s</a></li>' % (D.SEARCH_PAGE, esc(s.replace(" ", "+")), esc(s)) for s in SEARCH_SUGGEST)
    main = head("Search", "Find anything on the site",
                "Every essay, lesson and free tool, in one search. Type a word you know, such as SIN, TFSA or zakat.") + (
        '<div class="sx-wrap sx-body">\n'
        '%(form)s\n'
        '<p class="sx-search-status" role="status" aria-live="polite" data-search-status></p>\n'
        '<div class="sx-results" data-search-results></div>\n'
        '<section class="sx-suggest" data-search-suggest><h2>Popular searches</h2><ul class="sx-chips">%(chips)s</ul></section>\n'
        '<noscript><p class="sx-note-box">Search needs JavaScript. You can still browse: the <a href="blog.html">Blog</a> has every essay, '
        '<a href="ami.html">Insights</a> has every tool, and <a href="start-here.html">Start Here</a> has the first-month path.</p></noscript>\n'
        '</div>\n'
    ) % {"form": search_form("q", big=True), "chips": chips}
    return shell("search.html", "Search the site", "Search every essay, lesson and free tool.", main,
                 js=("search.js",), body_class="sx-searchpage", robots="noindex, follow")


# ---------------------------------------------------------------- About
def page_about():
    main = (
        '<section class="sx-wrap sx-about-grid" id="story">\n'
        '  <figure class="sx-portrait"><img src="assets/awdahir-portrait-2026.jpg" alt="Awdahir, economist and author of Modern Money" width="1024" height="1280">'
        '<figcaption>Awdahir - Economist &amp; Author of Modern Money</figcaption></figure>\n'
        '  <div class="sx-story">\n'
        '    <p class="sx-eyebrow">About the author</p>\n'
        '    <h1>I make money <em>make sense.</em></h1>\n'
        '    <p class="sx-lead">Awdahir is an economist, investor and writer. Modern Money is the book he wished someone had given him when he arrived in Canada in 2010.</p>\n'
        '    <p>He grew up in a refugee camp in Kenya and spent twenty years there. In 2010 a scholarship brought him to Canada. He was the first in his family to leave the camp, and the first to go to university.</p>\n'
        '    <p>He earned a Bachelor of Science in economics at the University of Victoria while working at the university and at Walmart. A Master of Arts in economics at the University of Winnipeg followed. He spent five years in the Canadian public service. Since 2017 he has invested in, and studied, the stock and cryptocurrency markets.</p>\n'
        '    <p>He reads more than twelve books a year, mostly on investing, behavioral economics, Islamic finance, history and philosophy. For years he listened to immigrants in his community describe their money decisions. Many went wrong for lack of information. That is why he wrote Modern Money.</p>\n'
        '    <p>He lives in Canada with his wife and their children.</p>\n'
        '  </div>\n'
        '</section>\n'
        '<section class="sx-duo"><div class="sx-wrap sx-duo-grid">\n'
        '  <div>\n'
        '    <p class="sx-eyebrow">Three money rules I keep coming back to</p>\n'
        '    <ol class="sx-rules">\n'
        '      <li>If a money strategy needs a flowchart, it won’t survive a busy month. The best systems are boring enough to run for decades.</li>\n'
        '      <li>Willpower wears out, so automate the good decisions and add friction to the bad ones.</li>\n'
        '      <li>I measure money by the life it makes possible: real choices, less worry and room for the things I love.</li>\n'
        '    </ol>\n'
        '  </div>\n'
        '  <div>\n'
        '    <p class="sx-eyebrow">What this site is for</p>\n'
        '    <h2>Why I started this site</h2>\n'
        '    <p>I started Immigrant Economist because immigrant families deserve better than simple rules that ignore their lives, or confident market talk. '
        'My work is to explain economic ideas in plain words, test them against the data and keep your family in view.</p>\n'
        '  </div>\n'
        '</div></section>\n'
        '<section class="sx-contact" id="contact"><div class="sx-wrap">\n'
        '  <p class="sx-eyebrow">Contact</p>\n'
        '  <h2>Write to me.</h2>\n'
        '  <p class="sx-lead">My favorite part of this work is answering reader questions. If you have one, send it over.</p>\n'
        '  <div class="sx-contact-grid">\n'
        '    <div class="sx-contact-item sx-contact-form" id="ask"><b>Ask a question</b>'
        '<span id="cf-lede">Send me your question by email and I will reply.</span>\n'
        '      <form class="cf" id="contact-form" novalidate hidden>\n'
        '        <div class="cf-row">\n'
        '          <label class="bk-field" for="cf-name">Your name<input id="cf-name" name="name" type="text" autocomplete="name" maxlength="120" required placeholder="A first name is fine"></label>\n'
        '          <label class="bk-field" for="cf-email">Your email<input id="cf-email" name="email" type="email" inputmode="email" autocomplete="email" maxlength="200" required placeholder="So I can reply"></label>\n'
        '        </div>\n'
        '        <label class="bk-field" for="cf-message">Your message<textarea id="cf-message" name="message" rows="6" maxlength="3000" required placeholder="Ask your question or share your feedback"></textarea></label>\n'
        '        <div class="cf-trap" aria-hidden="true"><label>Leave this field empty<input type="text" name="cf_trap" tabindex="-1" autocomplete="off"></label></div>\n'
        '        <p class="bk-error" id="cf-error" role="alert" hidden></p>\n'
        '        <div class="cf-actions"><button class="button" type="submit">Send message</button><button class="button secondary" type="button" id="cf-copy" hidden>Copy my message</button></div>\n'
        '        <p class="cf-note">I use your email only to reply to you. <a href="privacy.html">Privacy</a></p>\n'
        '      </form>\n'
        '      <div class="cf-done" id="cf-done" tabindex="-1" role="status" hidden></div>\n'
        '      <a class="sx-link" id="contact-plain" href="mailto:%(email)s?subject=Reader%%20question">Ask me a question</a>'
        '<span class="cf-alt">Or write to <a href="mailto:%(email)s">%(email)s</a></span></div>\n'
        '    <div class="sx-contact-item"><b>One-to-one coaching</b>'
        '<span>One hour is $90 CAD and two hours are $120 CAD. Pick investment basics, TradingView, technical analysis, trading, operational security or crypto.</span>'
        '<a class="sx-link" href="book-coaching.html">Book a session</a></div>\n'
        '  </div>\n'
        '</div></section>\n'
    ) % {"email": EMAIL}
    return shell("about.html", "About " + AUTHOR,
                 "Awdahir is an economist, investor and writer. He grew up in a refugee camp in Kenya, and in 2010 a scholarship brought him to Canada.",
                 main, css=("booking.css",), js=("store-config.js", "contact.js"))


# ---------------------------------------------------------------- Book
SCOPE = ["Credit and debt", "Income", "A home", "Investing", "Sending money home", "Passing wealth on", "Islamic finance principles"]


def page_modern_money():
    chips = "".join("<li>%s</li>" % esc(s) for s in SCOPE)
    main = (
        '<section class="sx-wrap sx-product-grid" id="modern-money">\n'
        '  <figure class="sx-cover">%(cover)s</figure>\n'
        '  <div class="sx-product-info">\n'
        '    <p class="sx-eyebrow">The flagship book</p>\n'
        '    <h1>Modern Money</h1>\n'
        '    <p class="sx-subtitle">Intelligent Financial Literacy to Escape the Debt Trap</p>\n'
        '    <p class="sx-lead"><strong>Written by an immigrant, for immigrants.</strong> I wrote this for immigrants in North America and beyond, and for their children. '
        'It explains how money is created, why your savings lose value, and why people who own assets pull ahead of people who only earn wages. '
        'Then it shows you how to move to the owning side.</p>\n'
        '    <ul class="sx-chips" aria-label="What the book covers">%(chips)s</ul>\n'
        '    <div class="sx-buy">\n'
        '      <p class="sx-price"><strong>$39 CAD</strong> PDF ebook · digital download</p>\n'
        '      <div class="sx-actions">%(buy)s<a class="sx-link" href="inside-the-book.html">Read more about the book <span aria-hidden="true">→</span></a></div>\n'
        '      <p class="sx-buy-note">Secure checkout by Payhip, in Canadian dollars. Your download link arrives by email right after payment. '
        'Not what you expected? Email me within 14 days for a full refund (<a href="terms.html#refunds">refund terms</a>).</p>\n'
        '      <dl class="sx-facts">'
        '<div><dt>Format</dt><dd>PDF, readable on a phone or in print</dd></div>'
        '<div><dt>Length</dt><dd>More than 300 pages</dd></div>'
        '<div id="buyer-bonuses"><dt>Buyer bonuses</dt><dd><a href="mailto:%(email)s?subject=Modern%%20Money%%20buyer%%20bonuses">Email your receipt to request them</a></dd></div>'
        '</dl>\n'
        '    </div>\n'
        '  </div>\n'
        '</section>\n'
        '<section class="sx-wrap sx-bookhook" aria-label="About the author">  %(hook_aside)s</section>\n'
        '<section class="sx-formats" id="audiobook"><div class="sx-wrap">\n'
        '  <h2>Prefer to listen?</h2>\n'
        '  <div class="sx-format-grid">\n'
        '    <article class="sx-format">%(audio_img)s<div><h3>The audiobook</h3><p>One MP3 file, more than eight hours. Listen on your phone or any other device.</p></div>'
        '<div class="sx-format-buy"><strong>$39 CAD</strong>%(audio_btn)s</div></article>\n'
        '    <article class="sx-format" id="bundle-audio">%(bundle_img)s<div><h3>Ebook and audiobook</h3><p>Both in one purchase. Bought separately: $78.</p></div>'
        '<div class="sx-format-buy"><strong>$50 CAD</strong>%(bundle_btn)s</div></article>\n'
        '  </div>\n'
        '</div></section>\n'
        '%(note)s'
    ) % {
        "note": note_section(),
        "cover": picture("modern-money", "Cover of Modern Money: Intelligent Financial Literacy to Escape the Debt Trap", "(min-width: 1000px) 340px, 70vw", 900, 1354, eager=True),
        "chips": chips, "email": EMAIL,
        "hook_aside": hook_aside("book-hook-label", "Why I wrote this book", D.HOOK.replace("This site is", "This book is")),
        "buy": buy_button("modern-money", "Modern Money", "Buy on Payhip", "Buy now", "39", extra=' id="buy"'),
        "audio_img": '<img src="assets/store/modern-money-sm.jpg" width="420" height="632" alt="Cover of the Modern Money audiobook" loading="lazy" decoding="async">',
        "bundle_img": '<img src="assets/store/modern-money-sm.jpg" width="420" height="632" alt="" loading="lazy" decoding="async">',
        "audio_btn": buy_button("audiobook", "Modern Money audiobook", "Buy the audiobook", "Buy now", "39", href="https://payhip.com/b/8cMJy"),
        "bundle_btn": buy_button("bundle-audio", "Modern Money ebook and audiobook bundle", "Buy the bundle", "Buy the bundle", "50", href="https://payhip.com/b/F9K1s"),
    }
    return shell("modern-money.html", "Modern Money, by " + AUTHOR,
                 "Modern Money is a plain guide to money for immigrants: how money is created, why savings lose value, and how to move from earning wages to owning assets. PDF ebook, $39 CAD.",
                 main, css=("store.css",), js=("store-config.js", "store.js"))


def page_inside():
    built = [
        ("Exercises in every chapter", "Write your answers down, then come back in six months and see what changed."),
        ("Real data, with the sources named", "Every chart uses figures from government agencies, central banks or published research. The sources sit at the end of each chapter so you can check them."),
        ("Boxes that sort the ideas", "Separate boxes carry the key idea, what the research says, the Islamic lens, and warnings about traps."),
        ("Six appendices", "A glossary of financial and Islamic terms, a resource directory, Canada and the United States side by side, worksheets, Letters to My Children, and data sources and methods."),
    ]
    cards = "".join("<li><b>%s</b>%s</li>" % (esc(t), esc(d)) for t, d in built)
    main = head(
        "Modern Money", "Inside the book",
        "Four parts, eighteen chapters and six appendices. Read it straight through, or start with the financial foundation chapter and the Playbook if you need help today.",
        '\n<div class="sx-actions" style="margin-top:1.1rem"><a class="button" href="modern-money.html#buy">Buy Modern Money, $39 CAD</a></div>',
    ) + (
        '<div class="sx-wrap sx-inside-grid">\n'
        '  <div><h2>Built to be used</h2><ul class="sx-built">%s</ul></div>\n'
        '  <div class="sx-inside-side">\n'
        '    <div><h2>Who it is for</h2>'
        '<p>Every immigrant who crossed an ocean, a desert or a border to build a better life. And their children, who may be university educated but were never taught how money works at home.</p>'
        '<p>Muslim readers will find Islamic financial principles explained throughout. Readers of other faiths can use those sections as a second opinion on how to stay out of trouble.</p></div>\n'
        '    <div><h2>What it is not</h2>'
        '<p>It will not replace a financial advisor, an accountant, a lawyer or a scholar. And it will not pretend the system is fair.</p>'
        '<p>It is education, not personal financial advice.</p></div>\n'
        '  </div>\n'
        '</div>\n'
    ) % cards
    return shell("inside-the-book.html", "Inside Modern Money",
                 "Modern Money has four parts, eighteen chapters and six appendices. See how it is built, who it is for, and what it is not.", main, css=("store.css",))


TRADING = [
    ("trading-system-architecture", "Trading System Architecture", "Book 1 of 4", "How to build a rule-based trading strategy and edge from scratch.",
     "You learn to measure an edge in R, then write the filter, trigger, stop, exit and position size as rules, and you test them before you risk real money. The book ends with a one-page system, a pre-trade checklist and my own system and what failed when I tested it.",
     "50 pages · one-page system blueprint · PDF", "19.99", 1165,
     "Cover of Trading System Architecture: How to Build a Rule-Based Trading Strategy and Edge from Scratch, Book 1 of 4 in the Trading Systems Series"),
    ("fomo", "FOMO", "Book 2 of 4", "The thinking behind the irrational instinct of chasing prices.",
     "A rising price you do not own feels like pain. This book explains why, shows how the 2019 to 2025 boom was built to feed it, and gives you a weekly routine that says no before emotion gets a vote. A missed-trade ledger turns regret into data.",
     "49 pages · one-page playbook · PDF", "14.99", 1165,
     "Cover of FOMO: The Thinking behind the Irrational Instinct of Chasing Prices, Book 2 of 4 in the Trading Systems Series"),
    ("path-to-success", "The Path to Success in Trading", "Book 3 of 4", "From beginner to consistent: the five stages, and what to do at each one.",
     "Know your stage and you know your next job. You start with the real numbers on how most retail traders do, then climb five stages. Every chapter ends with actions to take before you turn the page, and a 24-month plan tells you when to go up, go back or stop.",
     "49 pages · journal, checklist and scorecard · PDF", "14.99", 1164,
     "Cover of The Path to Success in Trading: From beginner to consistent, the five stages and what to do at each one, Book 3 of 4 in the Trading Systems Series"),
    ("psychology-of-trading", "The Psychology of Trading", "Book 4 of 4", "Reshaping your beliefs through probabilistic thinking.",
     "You do not trade the market. You trade your beliefs. This book teaches expectancy, losing streaks and the loss machine in your head with computed tables, then drills you to accept the risk before you enter and to keep a journal that teaches you.",
     "45 pages · drills and rule boxes · PDF", "14.99", 1165,
     "Cover of The Psychology of Trading: Reshaping Your Beliefs Through Probabilistic Thinking, Book 4 of 4 in the Trading Systems Series"),
]
GUIDES = [
    ("money-reset", "Money Reset", "A 30-day system to take control of your money.",
     "You take one small action a day, 15 to 30 minutes each, and in four weeks you see where your money goes, build a budget, automate your saving and protect yourself from traps.",
     "86 pages · worksheets · PDF", "12.99", 1165, "Cover of Money Reset: A 30-Day System to Take Control of Your Money"),
    ("debt-free-blueprint", "Debt-Free Blueprint", "A step-by-step plan to eliminate what you owe.",
     "It walks you out of debt one chapter and one worksheet at a time, with a payoff tracker spreadsheet. It is written for Canada first, with notes for the United States.",
     "78 pages · Excel payoff tracker · PDF", "12.99", 1165, "Cover of Debt-Free Blueprint: A Step-by-Step Plan to Eliminate What You Owe"),
    ("investing-basics", "Investing Basics Workbook", "From zero to your first index fund.",
     "You write in this workbook as you go, and in about 12 months you have a plan on paper, an account open and automatic monthly purchases of a low-cost index fund. It uses plain English, covers Canada first with US notes, and keeps halal investing in mind.",
     "64 pages · worksheets · PDF", "12.99", 1165, "Cover of Investing Basics Workbook: From Zero to Your First Index Fund"),
]


def book_card(pid, title, no, tag, desc, meta, price, h, alt):
    top = '<div class="sx-book-top">%s<div>%s<h3>%s</h3><p class="sx-book-tag">%s</p></div></div>' % (
        picture(pid, alt, "92px", 900, h), ('<span class="sx-book-no">%s</span>' % esc(no)) if no else "", esc(title), esc(tag))
    return ('<li class="sx-book" id="%s">%s<div class="sx-book-body"><p>%s</p><p class="sx-book-meta">%s</p>'
            '<div class="sx-book-buy"><strong>$%s CAD</strong>%s</div></div></li>'
            % (pid, top, esc(desc), esc(meta), price, buy_button(pid, title, "Buy on Payhip", "Buy now", price)))


def page_books():
    trading = "".join(book_card(p, t, n, tg, d, m, pr, h, a) for p, t, n, tg, d, m, pr, h, a in TRADING)
    guides = "".join(book_card(p, t, "", tg, d, m, pr, h, a) for p, t, tg, d, m, pr, h, a in GUIDES)
    main = head("Books", "More books",
                "Four short trading books, three money guides and two free workbooks. The flagship, Modern Money, has its own page.") + (
        '<div class="sx-wrap">\n'
        '<section class="sx-shelf" id="trading">\n'
        '  %(riskflag)s\n'
        '  <div class="sx-shelf-head"><p class="sx-eyebrow">Trading Systems Series</p><h2>Four short books on trading with rules, not hype</h2>'
        '<p>For beginner, intermediate and advanced traders. Each book is a short PDF with the sources named and tools you can use the same week.</p></div>\n'
        '  <ul class="sx-books is-4">%(trading)s</ul>\n'
        '  <p class="sx-note-line">Education, not advice. These books teach method and mindset. They do not tell you what to buy or sell, and trading can lose money, including money you cannot afford to lose.</p>\n'
        '</section>\n'
        '<section class="sx-shelf" id="money-basics">\n'
        '  <div class="sx-shelf-head"><p class="sx-eyebrow">Money Basics Guides</p><h2>Three short guides for budgeting, debt and investing</h2>'
        '<p>Each guide is a PDF you can read on your phone or print, with worksheets you fill in. Each one costs $12.99 CAD.</p></div>\n'
        '  <ul class="sx-books is-3">%(guides)s</ul>\n'
        '  <article class="sx-bundle" id="bundle"><div><h3>The money library</h3>'
        '<p>Modern Money and the three money guides in one purchase. Bought separately: $77.97.</p></div>'
        '<div class="sx-bundle-buy"><strong>$60 CAD · save $17.97</strong>%(bundle)s</div></article>\n'
        '  <div class="sx-free" id="free-workbooks"><h3>Two free workbooks</h3>'
        '<div class="sx-free-links">'
        '<a href="downloads/Simple%%20Monthly%%20Budget.xlsx" download>Simple Monthly Budget <span aria-hidden="true">↓</span></a>'
        '<a href="downloads/Detailed%%20First-Year%%20Family%%20Financial%%20Planner.xlsx" download>Detailed First-Year Family Financial Planner <span aria-hidden="true">↓</span></a></div>'
        '<p>Both are Excel files with ordinary formulas and no macros. Download a copy before you enter household information. This website does not transmit anything you enter. The planner also has <a href="family-financial-planner.html">its own page</a>, with what is inside.</p></div>\n'
        '</section>\n'
        '</div>\n'
    ) % {"trading": trading, "guides": guides, "riskflag": riskflag.flag_html(),
         "bundle": buy_button("bundle", "The money library", "Buy the bundle", "Buy the bundle", "60", href=PAYHIP)}
    return shell("books.html", "Trading books and money guides",
                 "Four short books on trading with rules, three practical money guides for budgeting, debt and investing, a bundle, and two free workbooks.",
                 main, css=("store.css",), js=("store-config.js", "store.js"))


# ---------------------------------------------------------------- Blog
def essay_row(e):
    """One essay card: the title, one sentence, the read time and a link. Nothing else."""
    return ('<li><a class="sx-row" data-slug="%s" href="%s"><span class="sx-row-title">%s</span><span class="sx-row-desc">%s</span>'
            '<span class="sx-row-foot"><span class="sx-row-time">%s</span><span class="sx-row-go">Read essay <span aria-hidden="true">→</span></span></span></a></li>'
            % (esc(e["slug"]), esc(e["canonical"]), esc(e["title"]), esc(TAKEAWAY[e["slug"]]), esc(e.get("readTime", ""))))


def pinned_start(m):
    """The pinned Start Here card at the top of the Blog."""
    by = essays_by_slug(m)
    steps = "".join('<li><a href="%s" data-slug="%s">%s</a></li>' % (esc(by[s["slug"]]["canonical"]), s["slug"], esc(by[s["slug"]]["title"])) for s in D.START_STEPS)
    pin = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 17v5"/><path d="M9 3h6l-1 7 4 3v2H6v-2l4-3z"/></svg>'
    return (
        '<section class="sx-pin" aria-labelledby="pin-h"><div class="sx-wrap"><div class="sx-pin-card">\n'
        '  <div><p class="sx-pin-tag">%s Pinned · Start here</p><h2 id="pin-h">New to Canada? Read these five, in order.</h2>'
        '<p>%s</p>'
        '<div class="sx-actions"><a class="button" href="%s">Open the full path</a>'
        '<a class="sx-link" href="%s">Get the free first-month checklist <span aria-hidden="true">→</span></a></div></div>\n'
        '  <ol class="sx-pin-steps">%s</ol>\n'
        '</div></div></section>\n' % (pin, esc(D.START_INTRO), D.START_PAGE, D.CHECKLIST_PAGE, steps)
    )


def page_shelf(key, m):
    sh = SHELVES[key]
    by = essays_by_slug(m)
    total = sum(len(g[3]) for g in sh["groups"])
    parts = []
    for gid, gtitle, gblurb, slugs in sh["groups"]:
        rows = "".join(essay_row(by[s]) for s in slugs)
        if gtitle:
            parts.append('<section class="sx-group" id="%s"><h2>%s</h2><p>%s</p><ul class="sx-list">%s</ul></section>' % (gid, esc(gtitle), esc(gblurb), rows))
        else:
            parts.append('<section class="sx-group"><ul class="sx-list">%s</ul></section>' % rows)
    # a long shelf gets a row of links to its groups, so nobody has to scroll past thirty cards
    jump = ""
    if len(sh["groups"]) > 2:
        jump = '\n  <nav class="sx-jump" aria-label="Groups on this page">%s</nav>' % "".join(
            '<a href="#%s">%s <span>%d</span></a>' % (gid, esc(t), len(sl)) for gid, t, _, sl in sh["groups"])
    main = head("The Blog", esc(sh["title"]), esc(sh["lead"]), '\n  <p class="sx-head-meta">%d essays</p>%s' % (total, jump)) + \
        '<div class="sx-wrap sx-body">\n%s\n</div>\n' % "\n".join(parts)
    desc = sh["lead"]
    return shell(sh["page"], sh["title"], desc, main)


# The Brilliant Minds readings of Economics 101 (listed in scripts/economics-101/parts.json, read through scripts/e101parts.py).
READINGS = [i for i in e101parts.part("brilliant-minds")["items"]]


def page_blog(m):
    by = essays_by_slug(m)
    lessons = [c for c in m["coursePages"] if c.get("type") == "lesson"]
    first = lambda key: by[SHELVES[key]["groups"][0][3][0]]
    cards = [
        ("basics", "Investment 101 Basics", "investment-101.html", "%d essays" % sum(len(g[3]) for g in SHELVES["basics"]["groups"]),
         "Start here if money is new in this country. Money basics in order, your first years in Canada, halal money, and investing and trading step by step.",
         (first("basics")["title"], first("basics")["canonical"])),
        ("econ101", "Economics 101", "economics-101.html", "%d lessons with slides, %d readings" % (len(lessons), len(READINGS)),
         "Two parts. Intro lectures: %s short lessons with slides, a glossary and an essay on time preference. Brilliant Minds: %s readings on how the great economists think."
         % (e101parts.words(len(lessons)), e101parts.words(len(READINGS))),
         (lessons[0]["title"], lessons[0]["canonical"])),
        ("models", "Mental Models", "mental-models.html", "%d essays" % sum(len(g[3]) for g in SHELVES["models"]["groups"]),
         "Ways to think about money, markets and attention. How I read the economy, and how habits, family and focus shape what you do with money.",
         (first("models")["title"], first("models")["canonical"])),
        ("summaries", "Other Book Summaries", "library.html", "%d essays" % sum(len(g[3]) for g in SHELVES["summaries"]["groups"]),
         "What I took from nine books on money and investing, and what a newcomer can use from each one.",
         (first("summaries")["title"], first("summaries")["canonical"])),
    ]
    items = "".join(
        '<li class="sx-card"><span class="sx-card-meta">%s</span><h2><a href="%s">%s</a></h2><p>%s</p>'
        '<p class="sx-card-start">Start with <a href="%s">%s</a></p></li>' % (esc(n), href, esc(t), esc(d), esc(sl[1]), esc(sl[0]))
        for _, t, href, n, d, sl in cards)
    main = head("The Blog", "Read the ideas.",
                "Plain-English essays on money, markets and decision-making. Choose a category above, or pick one below. Every essay sits in exactly one category.") + \
        pinned_start(m) + \
        '<div class="sx-wrap">%s</div>\n' % search_form("q-blog") + \
        '<div class="sx-wrap sx-body"><ul class="sx-cards">%s</ul></div>\n' % items
    return shell("blog.html", "The Blog",
                 "Essays and a lecture series on money for immigrant families, in four categories: Investment 101 Basics, Economics 101, Mental Models and Other Book Summaries.", main)


# ---------------------------------------------------------------- Insights landing
def page_insights():
    by_key = {t["key"]: t for t in F.TOOLS}
    n = [0]

    def card(key):
        t = by_key[key]
        n[0] += 1
        see, use = TOOL_SUMMARY[key]
        return ('<li class="sx-card sx-tool" id="tool-%s"><span class="sx-tool-n" aria-hidden="true">%d</span><h3><a href="%s">%s</a></h3>'
                '<p class="sx-tool-line"><b>You see</b>%s</p><p class="sx-tool-line"><b>Use it when</b>%s</p>%s'
                '<a class="sx-link sx-tool-open" href="%s" aria-label="Open the tool: %s">Open the tool <span aria-hidden="true">→</span></a></li>'
                % (key, n[0], esc(t["href"]), esc(t["name"]), esc(see), esc(use), TOOL_EXTRA.get(key, ""), esc(t["href"]), esc(t["name"])))

    start_row = "".join(
        '<li><a href="%s"><strong>%s</strong><span>%s</span></a></li>' % (esc(D.lookup_tool(k)[1]), esc(D.lookup_tool(k)[0]), esc(line))
        for k, line in D.START_TOOLS[:3])
    groups = ""
    for g in F.TOOL_GROUPS:
        gid = g["key"]
        old_anchor = '<span class="sx-anchor" id="%s" aria-hidden="true"></span>' % D.OLD_GROUP_ANCHORS[gid] if gid in D.OLD_GROUP_ANCHORS else ""
        flag = riskflag.flag_html() if gid == "market-tools" else ""
        groups += ('<section class="sx-toolgroup" id="%s" aria-labelledby="%s-h">%s<h2 id="%s-h">%s</h2><p>%s</p>%s<ul class="sx-cards">%s</ul></section>\n'
                   % (gid, gid, old_anchor, gid, esc(g["name"]), esc(D.TOOL_GROUP_TEXT[gid]), flag, "".join(card(k) for k in g["tools"])))
    main = head("Insights", "Tools that show the numbers.",
                "Free tools for your household and for the markets, in two groups: Halal &amp; Risk Management, and Market Intelligence Tools. Start with the three below, or open a group in the bar above.") + \
        '<div class="sx-wrap sx-body">\n' \
        '<section class="sx-startrow" aria-labelledby="start-with-h"><h2 id="start-with-h">Start with</h2><ul>%s</ul></section>\n%s</div>\n' % (start_row, groups)
    return shell("ami.html", "Insights: eleven free money and market tools",
                 "Eleven free tools for money and markets, in two groups: Halal & Risk Management, and Market Intelligence Tools.", main)


# ---------------------------------------------------------------- run
def pages():
    m = load_manifest()
    check_shelves(m)
    D.check(m)
    out = {
        "index.html": page_home(m),
        "about.html": page_about(),
        "modern-money.html": page_modern_money(),
        "inside-the-book.html": page_inside(),
        "books.html": page_books(),
        "blog.html": page_blog(m),
        "ami.html": page_insights(),
        D.START_PAGE: page_start(m),
        D.CHECKLIST_PAGE: page_checklist(m),
        D.SEARCH_PAGE: page_search(m),
    }
    for key in SHELVES:
        out[SHELVES[key]["page"]] = page_shelf(key, m)
    return out


MAIN = re.compile(r"<main\b.*?</main>", re.S)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--check", action="store_true", help="compare the <main> of each page with the file on disk, change nothing")
    args = ap.parse_args(argv)
    built = pages()
    stale = []
    for rel, text in built.items():
        path = ROOT / rel
        if args.check:
            have = path.read_text(encoding="utf-8") if path.exists() else ""
            a, b = MAIN.search(have), MAIN.search(text)
            if not a or not b or a.group(0) != b.group(0):
                stale.append(rel)
        else:
            path.write_text(text, encoding="utf-8")
            print("wrote", rel)
    if args.check:
        print("%d of %d section pages out of date%s" % (len(stale), len(built), (": " + ", ".join(stale)) if stale else ""))
        return 1 if stale else 0
    return 0


if __name__ == "__main__":
    sys.exit(main())
