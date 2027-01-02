"""Search-result text for the pages people land on from Google: the <title> and the meta description.

Written for search intent: the words a newcomer types, first; the brand last or left off.
Rules: a title is at most 60 characters as shown, a description is 100 to 160, no em dashes, and no two pages share a title.

  ESSAY_META  the same for the essays and lessons whose own title or description does not fit the limits.
  META     hand-written titles and descriptions, by page. build-sections.py uses them for the pages it writes and
           build-seo.py applies them to every other page listed here. Change a line here and rebuild.
  fit()    the rule for every page NOT listed (the essays and lessons): keep " · Immigrant Economist" only when the whole
           title fits in 60 characters, and cut an over-long description at the last full sentence that fits in 160.
  check()  returns a list of problems; build-seo.py stops if there is one.
"""
BRAND = "Immigrant Economist"
SUFFIX = " · " + BRAND
TITLE_MAX = 60
DESC_MAX = 160
DESC_MIN = 70

META = {
    "index.html": (
        "Immigrant Economist · Money guidance for immigrant families",
        "Plain-English money guidance for immigrant families. Start with your first month in Canada, paying off debt or halal investing. Free tools, essays and a book."),
    "start-here.html": (
        "Start Here: Money Basics for Newcomers to Canada",
        "A five-step path for your first months in Canada: SIN and banking, a first budget, scams, an emergency fund and your first investment. Free, and in order."),
    "newcomer-checklist.html": (
        "Newcomer First-Month Financial Checklist (Canada)",
        "A free 30-day money checklist for newcomers to Canada: SIN, bank accounts, credit, taxes, benefits and first investing steps, with the official page for each."),
    "search.html": (
        "Search the site · Immigrant Economist",
        "Search every essay, lesson and free tool on Immigrant Economist, by topic or by the word you know, such as SIN, TFSA, credit score or zakat."),
    "blog.html": (
        "The Blog: Money Essays for Immigrant Families",
        "Plain-English essays on budgeting, debt and halal investing for immigrant families, plus a free Economics 101 course. New here? Start with the five-step path."),
    "ami.html": (
        "Free Finance Tools: Zakat, Halal Screener, Simulator",
        "Eleven free tools in two groups: a halal stock screener, Canadian zakat calculator, simulator and risk lab, and seven market trend readings."),
    "about.html": (
        "About Awdahir: Economist, Investor and Author",
        "Awdahir grew up in a refugee camp in Kenya and arrived in Canada in 2010 on a scholarship. He is an economist, investor and the author of Modern Money."),
    "books.html": (
        "Trading Books and Money Guides · Immigrant Economist",
        "Four short books on trading with rules, three practical money guides for budgeting, debt and investing, a bundle, and two free Excel workbooks."),
    "modern-money.html": (
        "Modern Money by Awdahir: A Money Guide for Immigrants",
        "Modern Money is a plain guide to money for immigrants: how money is created, why savings lose value and how to own assets, not just earn wages. PDF, $39 CAD."),
    "economics-101.html": (
        "Economics 101: A Free 15-Lesson Crash Course",
        "Fifteen short lessons on how people choose, work, save, trade and cooperate, with slides, notes and practice. Start with one essay on time preference."),
    "investment-101.html": (
        "Investment 101 Basics: Thirteen Essays in Order",
        "Start here if money is new in this country: thirteen short essays, in order, from a first budget and an emergency fund to scams and your first index fund."),
    "library.html": (
        "Other Book Summaries · Immigrant Economist",
        "What I took from nine books on money and investing, and what a newcomer can use from each. Read the summary first, then buy the book if it earns a place."),
    "mental-models.html": (
        "Mental Models for Money, Markets and Attention",
        "Ways to think about money, markets and attention: nine essays on reading the economy and companies, and nine on how habits, family and focus shape your money."),
    "halal-screen.html": (
        "Halal Stock Screener: Check One Stock Against 5 Rulebooks",
        "A free halal stock screener. Type a ticker and see the company's status under AAOIFI, S&P Shariah, Dow Jones Islamic, MSCI Islamic and FTSE Shariah."),
    "halal-list.html": (
        "Halal List: Nasdaq-100 and Thematic Stocks Screened",
        "Which Nasdaq-100 and thematic stocks pass AAOIFI, S&P Shariah, Dow Jones Islamic, MSCI Islamic or FTSE Shariah rules, with the SEC filing behind each status."),
    "halal-methodology.html": (
        "Halal Screening Methodology: Five Rulebooks Explained",
        "The limits, dates and sources behind the Halal Stock Screener: AAOIFI, S&P, Dow Jones Islamic, MSCI Islamic and FTSE Shariah, and what the screen leaves out."),
    "btc-4h-trend-ensemble.html": (
        "BTC 4-Hour Trend Ensemble: Bitcoin In or Out",
        "A free Bitcoin trend reading, updated every four hours: In or Out, an exposure level from 0% to 100%, and a dated log of every change. Rules, not hype."),
    "qqq-weekly-stage-2.html": (
        "QQQ Weekly Stage-2: Nasdaq-100 Weekly Trend",
        "A free weekly trend reading for the Nasdaq-100 (QQQ): In or Out, the position size the rule allows, and a dated log of every change. Rules, not hype."),
    "market-intelligence.html": (
        "Market Intelligence: Bitcoin and Ether Daily Trend",
        "Market Intelligence reads the daily trend of Bitcoin and Ether as Up, Down or Inconclusive. It commits only when the trend is clear, and every reading is dated."),
    "two-ma-bands.html": (
        "The Two MA Bands: Is Bitcoin or QQQ Stretched?",
        "See Bitcoin and Nasdaq QQQ plotted against bands around their 20-week average, with the price-to-band ratios and the dated data behind every reading."),
    "bitcoin-p2v-model.html": (
        "Bitcoin P2V Model: Live 0 to 100 Cycle Reading",
        "A live 0 to 100 reading of how stretched Bitcoin is against its own history, ranked against every hour since 2011. Blue marks the bottom, red the top."),
    "mood-meter.html": (
        "Market Mood Meter: A 0 to 100 Fear and Greed Gauge",
        "A free gauge from 0 to 100 of how nervous or confident the market feels, built from six market inputs, with the chart behind the reading."),
    "ma200.html": (
        "200-Day Moving Average Test: SPY, QQQ and Bitcoin",
        "Check whether SPY, QQQ or Bitcoin trades above its 200-day average, and how following that rule compared with buy and hold. Includes the Honesty Lab."),
    "investment-simulator.html": (
        "Investment Simulator: What Could Your Savings Grow To?",
        "A free calculator that shows how regular monthly deposits could grow over the years, in dollars and after inflation, under assumptions you choose."),
    "risk-lab.html": (
        "Household Risk Lab: Position Size From What You Can Lose",
        "A free calculator that turns the loss you can afford into a position size, then tests it against a price gap and five household gates before you invest."),
    "zakat-calculator.html": (
        "Zakat Calculator for Canada (CAD, Gold or Silver Nisab)",
        "A free zakat calculator in Canadian dollars. Enter what you own and owe, choose gold or silver as the threshold and see the zakat due at 2.5%."),
}


# Essays and lessons whose own <title> runs past 60 characters or whose description falls outside 70 to 160.
# The text is the essay's own idea, written the way a newcomer would search for it. The H1 on the page is unchanged.
# 29 Dec 2026: 21 essays were retitled so the reader's question comes first (docs/HANDOFF.md). Their lines here are the
# same question in 60 characters or fewer, with the word a newcomer would search for (snowball, pay yourself first) kept.
# A description of None keeps the page's own (it already fits). Pages not listed here use fit().
ESSAY_META = {
    "articles/psychology-of-spending.html": ("Why Willpower Won’t Cut Your Spending, and What Will", None),
    "articles/meet-the-frugalwoods-lessons.html": ("Meet the Frugalwoods: What Newcomers Can Copy or Skip", None),
    "articles/wealthy-barber-lessons.html": ("How Much of Your Pay to Save: The Wealthy Barber’s 10%", None),
    "articles/antifragile-25-lessons.html": ("25 Lessons From Taleb’s Antifragile for Money and Life",
        "The 25 ideas from Taleb’s Antifragile that I use myself, in plain words, with a real-life example for each across money, work, health and relationships."),
    "articles/antifragile-barbell-strategy.html": ("How Much Money Should Be Safe or at Risk? Taleb’s Barbell", None),
    "articles/antifragile-stronger-from-storm.html": ("Can Hard Times Make You Stronger? Taleb’s Antifragile",
        "Taleb argues that some things get stronger from shocks. The idea in plain words, why it fits the immigrant story, and what I like and dislike about the book."),
    "articles/avoiding-predators.html": ("Newcomer Scams and Predatory Loans: 5 Rules to Stay Safe",
        "How payday loans, MLMs, credit repair, forex mentors and fake immigration services target newcomers, and five rules that stop nearly all of them."),
    "articles/employee-to-investor.html": ("TFSA, RRSP, 401(k) or IRA: Which to Fill First",
        "The account is only a container. What goes inside it, why immigrants fear the stock market, and the steps, in order, that turn a paycheck into owned assets."),
    "articles/immigrant-money-mindset.html": ("Immigrant Money Mindset: 3 Habits From Back Home", None),
    "articles/financial-infrastructure-crash-course.html": ("Money Basics for Newcomers: 5 Systems Nobody Explains",
        "How your SIN or SSN, credit score, bank accounts, taxes and benefits work in Canada and the US, in plain language for newcomers who never got a manual."),
    "articles/survival-budget.html": ("How to Live in an Expensive City on an Entry-Level Wage", None),
    "articles/hard-assets-bid.html": ("Gold and Bitcoin Moving Together: A Halal Portfolio View",
        "When gold and Bitcoin move the same way, I pay attention. What demand for hard assets says about trust in paper money, and where each fits in a halal portfolio."),
    "articles/concentration-risk.html": ("Are Index Funds Really Diversified? Concentration Risk",
        "Buying the whole market spreads your money across hundreds of companies, but a few giants now fill much of the fund. What I check, as a halal investor."),
    "articles/letter-to-immigrant-parents.html": ("Letter to Immigrant Parents: Start Saving at Birth", None),
    "articles/reading-trend-shifts.html": ("Is the Market Trend Turning? 3 Signs Before the Headlines", None),
    "articles/205-trillion-mirage.html": ("Are US Households as Strong as $205 Trillion Suggests?", None),
    "articles/simple-path-to-wealth-explained.html": ("The Simplest Way to Build Wealth? The Simple Path to Wealth",
        "JL Collins wrote the clearest investing book I know. Every big idea in it, in plain words and with charts, for newcomers who were never handed a manual."),
    "articles/one-light-day.html": ("Do Small Savings Add Up? What Voyager 1 Teaches", None),
    "articles/gottman-marriage-and-money.html": ("How Couples Stop Fighting About Money: Gottman’s Research", None),
    "articles/knowledge-is-good-higher-education-immigrants.html": ("Is a Degree Worth It for Immigrants? Knowledge Is Good",
        "A university degree still pays for immigrants in Canada and the US, but returns vary widely by field, tuition and debt. The data, and a five-point action plan."),
    "articles/time-preference-generational-wealth-immigrant-families.html": ("Why Waiting Builds Wealth: Time Preference for Immigrants", None),
    "articles/debt-snowball-vs-avalanche.html": ("Which Debt to Pay Off First: Snowball or Avalanche?",
        "One debt method saves more on paper and the other works better in practice. Choose by whether you push through or drift when you cannot see results."),
    "articles/two-numbers-i-watch.html": (None,
        "Rates get the headlines, but liquidity does the real work. Breadth shows whether a move is real. Together they tell me when to add risk and when to step back."),
    "articles/generational-wealth-new-country.html": (None,
        "How immigrant families build wealth that outlives them without an inherited head start: housing, education savings, estate planning and helping family abroad."),
    "articles/take-back-your-attention-read-instead-of-scroll.html": (None,
        "Your attention is limited. The case for a finished page over an endless feed, and a practical plan to make room for books and the people beside you."),
    "articles/pay-yourself-first.html": ("How to Start Saving Money: Pay Yourself First", None),
    "articles/snake-eating-its-tail.html": ("Can Government Debt Spiral Out of Control?", None),
    "articles/bitcoin-bottom-is-in-or-weeks-away.html": ("Has Bitcoin Hit Bottom? The Evidence and the Odds", None),
    "articles/illusion-of-the-average-balance-sheet.html": ("Who Owns America’s $205 Trillion in Household Wealth?", None),
    "articles/the-printing-press-humanitys-greatest-invention.html": ("The Greatest Invention in History? The Printing Press", None),
    "articles/six-mental-models-for-immigrant-wealth.html": ("Why Hard Work Is Not Enough: 6 Tools for Immigrant Wealth", None),
    "articles/psychology-of-money-lessons.html": ("Which Money Book to Read First: The Psychology of Money", None),
    "economics-101/lesson-01-why-do-people-act.html": ("Why Do People Act? Purpose, Choice and Scarcity", None),
    "economics-101/lesson-02-why-people-value-things-differently.html": ("Why People Value the Same Thing Differently", None),
    "economics-101/lesson-04-work-leisure-and-production.html": ("Work, Leisure and Production: What Labor Does", None),
    "economics-101/lesson-05-why-property-and-ownership-matter.html": (None,
        "Property is control over scarce goods. How ownership shapes planning, why a laptop can be two kinds of good, and where the case is contested. Lesson 5 of 15."),
    "economics-101/lesson-06-saving-today-capital.html": ("Saving Today to Produce More Tomorrow: Capital", None),
    "economics-101/lesson-12-saving-the-future-and-civilization.html": (None,
        "Saving keeps options open, and investment commits them to a plan. The difference, why time preference shifts, and the link to civilization. Lesson 12 of 15."),
    "economics-101/lesson-15-voluntary-exchange-defense-and-civilization.html": ("Voluntary Exchange, Defense and Civilization", None),
    # --- January 2027 essays (begin)
    "articles/halal-mortgage-canada-real-cost.html": ("Halal mortgage Canada: real cost, providers and 20% down", None),
    "articles/halal-alternatives-to-gics-and-bonds-canada.html": ("Halal alternatives to GICs and bonds in Canada (2027)", None),
    "articles/islamic-will-canada-provincial-law.html": ("Islamic will in Canada: can provincial law override it?", None),
    "articles/ayuuto-savings-circle-canada.html": ("Ayuuto in Canada: halal savings circle rules and math", None),
    "articles/halal-trading-app-margin-shorting-options.html": ("Is margin, short selling or options trading halal?", None),
    "articles/house-back-home-taxes-math-risks.html": ("House back home from Canada: T1135, rent tax and real costs", None),
    "articles/what-a-car-really-costs-newcomers-canada.html": ("Cost of owning a car in Canada for newcomers (2027)", None),
    "articles/read-your-canadian-pay-stub.html": ("How to read a Canadian pay stub in 2027: CPP, EI, TD1", None),
    "articles/insure-immigrant-family-without-whole-life-pitch.html": ("Term vs whole life insurance for newcomers in Canada", None),
    "articles/arrived-in-canada-as-an-adult-oas-cpp-retirement.html": ("OAS and CPP if you came to Canada as an adult (2027)", None),
    "articles/is-cashback-halal-credit-cards-canada.html": ("Is cashback halal? Credit cards and riba in Canada", None),
    "articles/halal-real-estate-investing-without-being-a-landlord.html": ("Halal REITs and real estate investing in Canada (2027)", None),
    "articles/invest-in-relatives-business-halal-canada.html": ("Invest in family business: halal loan, partner or shares?", None),
    "articles/zakat-sadaqah-canada-charity-tax-credit-shares.html": ("Zakat tax receipt in Canada: how to claim the credit", None),
    "articles/pay-for-hajj-from-canada-without-debt.html": ("Hajj 2027 cost from Canada: Nusuk prices and savings plan", None),
    "articles/first-tax-return-canada-newcomer-arrival-date.html": ("First tax return in Canada for newcomers: arrival date rules", None),
    "articles/gig-work-taxes-canada-set-aside.html": ("Gig work taxes in Canada: how much to set aside in 2027", None),
    "articles/first-apartment-canada-what-landlords-can-ask.html": ("Renting in Canada as a newcomer: what landlords can ask", None),
    "articles/child-care-alberta-second-paycheck.html": ("Child care cost in Alberta 2027: is a second job worth it?", None),
    "articles/laid-off-canada-severance-ei-first-30-days.html": ("Laid off in Canada: severance, EI and taxes (2027)", None),
    "articles/buy-us-stocks-from-canada-currency-costs.html": ("Buy US stocks in Canada: FX fees and Norbert’s gambit", None),
    "articles/how-dividends-work-in-canada.html": ("How dividends work in Canada: dates, DRIPs and tax", None),
    "articles/buy-hold-bitcoin-safely-canada-etf-platform-wallet.html": ("Safest way to hold Bitcoin in Canada: ETF or wallet?", None),
    "articles/what-happens-when-you-press-buy.html": ("Market order vs limit order in Canada: what Buy really does", None),
    "articles/how-to-read-a-stock-chart-for-beginners.html": ("How to read a stock chart for beginners: candles and volume", None),
    "articles/dcf-valuation-step-by-step-adobe.html": ("DCF valuation step by step: a worked Adobe example", None),
    "articles/halal-asset-location-rebalancing-tfsa-rrsp-fhsa.html": ("Halal ETFs in a TFSA, RRSP or FHSA: where each one goes", None),
    "articles/rank-halal-stocks-momentum-relative-strength.html": ("How to rank halal stocks by momentum (12-1 formula)", None),
    "articles/day-trading-taxes-canada-capital-gains-or-business-income.html": ("Day trading taxes in Canada: capital gains or business?", None),
    "articles/trading-earnings-season-shares-only.html": ("How to trade earnings season with shares only", None),
    # --- January 2027 essays (end)
}


def fit_title(title):
    """Keep the brand suffix only when the whole title fits."""
    if title.endswith(SUFFIX) and len(title) > TITLE_MAX:
        return title[: -len(SUFFIX)]
    return title


def fit_desc(desc):
    """Cut a long description at the last full sentence that fits. A description with no such cut is returned unchanged, and check() reports it."""
    d = " ".join(desc.split())
    if len(d) <= DESC_MAX:
        return d
    best = -1
    for i, ch in enumerate(d[:DESC_MAX]):
        if ch in ".?!" and (i + 1 == len(d) or d[i + 1] == " ") and i >= 60:
            best = i
    return d[: best + 1] if best >= 0 else d


def fit(rel, title, desc):
    """(title, description) to print for a page."""
    if rel in META:
        return META[rel]
    t, d = fit_title(title), fit_desc(desc)
    if rel in ESSAY_META:
        t = ESSAY_META[rel][0] or t
        d = ESSAY_META[rel][1] or d
    return t, d


def check(pages):
    """pages: {rel: (title, description)} as they will be printed. Returns a list of problems.
    Every page is held to the length limits. When a new essay's own title or description does not fit,
    the message says to add it to ESSAY_META above."""
    problems, seen = [], {}
    for rel, (t, d) in sorted(pages.items()):
        hint = " (add a line for it to ESSAY_META in scripts/seotext.py)" if rel.startswith(("articles/", "economics-101/")) else ""
        if len(t) > TITLE_MAX:
            problems.append("%s: title is %d characters (max %d): %s%s" % (rel, len(t), TITLE_MAX, t, hint))
        if len(d) > DESC_MAX:
            problems.append("%s: description is %d characters (max %d)%s" % (rel, len(d), DESC_MAX, hint))
        if len(d) < DESC_MIN:
            problems.append("%s: description is only %d characters (min %d)%s" % (rel, len(d), DESC_MIN, hint))
        if "\u2014" in t or "\u2014" in d:
            problems.append("%s: has an em dash" % rel)
        if t in seen:
            problems.append("%s and %s share the title %r" % (rel, seen[t], t))
        seen[t] = rel
    return problems
