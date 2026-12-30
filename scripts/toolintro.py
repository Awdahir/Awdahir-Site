"""Plain-language "Description" and "Usage" for every Insights tool page.

One file feeds every tool page (and the three views inside mood-meter.html), so the
wording stays consistent. scripts/build-tools.py renders each entry into its page between
<!--tool-intro:start--> and <!--tool-intro:end-->.

Inline markup in the strings: **bold**, *italic*, [text](href). Nothing else.
Rules for the copy: plain words, every piece of jargon defined where it first appears,
no disclaimers, no em dashes, no "moreover".
"""
import html
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import riskflag  # noqa: E402  (the one-line trading risk warning)

# key -> page. ma200 and honesty are two views of one page (ma200.html, switched by its #hash).
PAGES = {
    "halal": "halal-screen.html",
    "mi": "market-intelligence.html",
    "bands": "two-ma-bands.html",
    "p2v": "bitcoin-p2v-model.html",
    "mood": "mood-meter.html",
    "ma200": "ma200.html",
    "honesty": "ma200.html",
    "sim": "investment-simulator.html",
    "risk": "risk-lab.html",
    "zakat": "zakat-calculator.html",
    "list": "halal-list.html",
    "method": "halal-methodology.html",
    "btc4h": "btc-4h-trend-ensemble.html",
    "qqqw": "qqq-weekly-stage-2.html",
}

# Tools that someone could use to trade. Each of their pages opens with the trading risk warning (scripts/riskflag.py).
# The same list as the "Market Intelligence Tools" group in scripts/siteframe.py, plus the Honesty Lab view of the 200D MA page.
TRADING = {"mi", "bands", "p2v", "mood", "ma200", "honesty", "btc4h", "qqqw"}

INTRO = {
    "halal": {
        "eyebrow": "Insights · Check a stock",
        "title": "Halal Stock Screener",
        "description": [
            "**A Quantitative Shariah Permissibility & Balance-Sheet Audit.** This tool will help you in Shariah Compliance & Permissibility Audit research: type a ticker and see how the company, read from its SEC filings, measures against five halal rulebooks (AAOIFI, S&P Shariah, Dow Jones Islamic, MSCI Islamic and FTSE Shariah). It gives one Current Permissibility Status: Compliant, Purification required, Doubtful or Non-compliant.",
        ],
        "usage": [
            "Type a ticker or a company name in the box above and press Search. The stock’s page opens: its Current Permissibility Status, every rulebook’s tests, a financial snapshot and a short profile.",
            "Read the Current Permissibility Status first. Then tap the rulebook your own scholar follows to see each figure against its limit. Not sure which one that is? Many readers start with AAOIFI, the best-known standard-setting body.",
            "A tick means passes, an exclamation mark means doubtful and a cross means fails. The [rulebook notes](halal-methodology.html) list every limit and how the status is decided.",
        ],
    },
    "mi": {
        "eyebrow": "Insights · Read the market",
        "title": "Market Intelligence",
        "description": [
            "**A daily reading of the trend in Bitcoin and Ether: Up, Down or Inconclusive.** Under each day’s close it lines up a ribbon of moving averages (average prices over different numbers of days): when the lines fan out in order, fastest on top, the trend is Up, in the opposite order it is Down, and anything else is Inconclusive.",
        ],
        "usage": [
            "Read the two cards at the top: each gives today’s state and how many days it has lasted. The reading describes the trend now and does not forecast.",
            "In the chart, switch between Bitcoin and Ether. Gold means Up, blue means Down and gray means Inconclusive, and the log lists every change.",
            "Read the record last: it shows what following the rule would have done, next to buy and hold.",
        ],
    },
    "bands": {
        "eyebrow": "Insights · Read the market",
        "title": "The Two MA Bands",
        "description": [
            "**A chart that shows where Bitcoin or the Nasdaq QQQ trades between two bands.** Both bands follow the 20-week moving average (the average of the last 20 weekly closes) and narrow as the asset ages, so they show whether price is stretched or cheap against its own history.",
        ],
        "usage": [
            "Pick Bitcoin or Nasdaq QQQ and start with “Price + upper / lower bands”: price near the upper band is stretched, and near the lower band it is cheap against its own history. The bands show where price sits, not where it turns.",
            "Switch the metric to “Price ÷ upper band” or “Price ÷ lower band” to compare highs and lows on one scale. For Bitcoin I watch the upper ratio above 0.6 and 0.8 and the lower ratio near 1.0, as rules of thumb, not tested signals.",
            "Use the history and scale menus to zoom out; the log scale keeps the early years readable. Scroll or pinch to zoom the chart, and drag to pan.",
        ],
    },
    "p2v": {
        "eyebrow": "Insights · Read the market",
        "title": "Bitcoin P2V Model",
        "description": [
            "**A live 0 to 100 reading of how stretched Bitcoin is.** It measures how far price sits above its long-run average and how far it has fallen from its all-time high, scales both by how widely Bitcoin's price swings (its volatility), and ranks today against every hour since 2011. Blue marks the bottom of the scale and red marks the top.",
        ],
        "usage": [
            "Read the percentile first. Near 0 means Bitcoin looks washed out against its own history. Near 100 means it looks overheated. The colours in between show how far along it is.",
            "Use it for context, not timing. A low reading can stay low for weeks and a high one can run higher. It shows where Bitcoin sits in its cycle, not what happens next.",
            "The price and the reading update live. Use the range buttons to zoom from the full history to the last 90 days, and hover over the chart to see any date.",
        ],
    },
    "mood": {
        "eyebrow": "Insights · Read the market",
        "title": "Mr. Market Mood Meter",
        "description": [
            "**One number from 0 to 100 that says how nervous or confident the stock market feels today.** It blends six readings, including the trend of US stocks, breadth (how many stocks join a rally) and fear in options prices (the VIX), into five moods from Despondent to Manic, named for Benjamin Graham’s moody business partner, Mr. Market.",
        ],
        "usage": [
            "Read the needle and the label: under 40 means Gloomy or Despondent, and over 60 means Cheerful or Manic.",
            "In the table, see which of the six readings pull the score up or down, with the date of each one. Drag a weight slider to give one reading more say.",
            "Compare today with the last 12 months on the chart. Use the mood as context for your own plan, not as a trigger. The crypto cards do not count in the score.",
        ],
    },
    "ma200": {
        "eyebrow": "Insights · Read the market",
        "title": "The 200D MA",
        "description": [
            "**A trend line that tells you whether an asset trades above or below its 200-day average.** The 200-day moving average (200D MA) is the average of the last 200 daily closes, and the state flips only when price closes more than 2% past the line, so small wiggles do not raise false alarms.",
        ],
        "usage": [
            "Choose SPY (the S&P 500), QQQ (the Nasdaq-100) or BTC (Bitcoin) and a chart range, then read the state at the top: Above the line or Below the line.",
            "Check the chart: green shading is Above, red shading is Below, and the thin lines mark the 2% band. “What would flip it” shows the price where the state changes.",
            "Read the record, a simple rule (hold while Above, hold cash while Below) against buy and hold, then stress-test it in the [Honesty Lab](ma200.html#honesty).",
        ],
    },
    "honesty": {
        "eyebrow": "Insights · Read the market",
        "title": "The 200D MA Honesty Lab",
        "description": [
            "**A stress test for the 200D MA rule: did following it beat buy and hold, or did it only look good at one lucky setting?** The lab replays the rule on past prices (hold the asset while price is above its 200-day line, hold cash while it is below), charges you for every switch, then re-runs it on nearby line lengths and bands to see whether the result holds.",
        ],
        "usage": [
            "Pick the asset and the time window, then set the cost of each switch and what your cash earns while you are out. The cautious defaults are 10 basis points per switch (0.1%) and 0% on cash, and a higher cash return flatters the rule.",
            "Read “The result in plain words”, then the scorecard.",
            "Check how many nearby settings still beat buy and hold. If only a few do, the headline result was luck. Back to the live reading: [the 200D MA](ma200.html).",
        ],
    },
    "sim": {
        "eyebrow": "Insights · Plan your money",
        "title": "Household Investment Simulator",
        "description": [
            "**See how regular saving could grow under assumptions you choose.** Enter a starting amount, a monthly deposit, a yearly return, the number of years, inflation and how fast your deposits grow, and the page shows the balance year by year in dollars (nominal) and in what those dollars will buy (real, meaning after inflation).",
        ],
        "usage": [
            "Change any box and the results update as you type. Read three numbers first: the nominal balance, the real balance and your total deposits.",
            "The return is one fixed rate, so the line is smooth and real markets are not. Try a weak return, such as 3% or 4%: a plan that only works at a high return is a hope, not a plan.",
            "Open the year-by-year table, or download it as a spreadsheet file. Saving for a child? The [letter to immigrant parents](articles/letter-to-immigrant-parents.html) opens a birth-to-18 example here. Nothing you type leaves your device.",
        ],
    },
    "risk": {
        "eyebrow": "Insights · Plan your money",
        "title": "Household Risk Lab",
        "description": [
            "**Work out the most you could lose on a position before you buy it.** You enter the loss you can afford, your entry price and the price at which you would admit you were wrong (the invalidation price), and it returns the largest position that keeps the loss inside your budget and inside a cap you set.",
        ],
        "usage": [
            "Enter your portfolio size, the dollar loss you can afford on this one idea, your entry price and your invalidation price. The wider the gap between the last two, the smaller the position.",
            "Set a position cap (a percent of your portfolio) and a stress gap (the sudden fall you want to test), then read the working ceiling.",
            "Tick the five household gates honestly: Household, Thesis, Loss, Time and Behavior. One unchecked gate means stop, and the right answer can be zero. The [shared risk rules](risk-language.html) explain each gate. Nothing you type leaves your device.",
        ],
    },
    "zakat": {
        "eyebrow": "Insights · Plan your money",
        "title": "Zakat Calculator for Canada",
        "description": [
            "**Work out your zakat in Canadian dollars.** Zakat is 2.5% of your zakatable wealth (what you own minus the debts due now) once that wealth reaches the nisab, the threshold of 595 grams of silver or 85 grams of gold, and you have held it for a full lunar year.",
        ],
        "usage": [
            "Choose silver or gold for the threshold and type today’s price per gram. The page does not fetch prices, so use a bullion dealer or your zakat body’s figure.",
            "Fill in what you own (cash, gold, silver, shares and funds, business stock and money owed to you) and what you owe now, in Canadian dollars. Tick the lunar-year box only if you have held at least the threshold for a full year.",
            "Read three numbers: Zakat due, Zakatable wealth and the Threshold. Scholars differ on a few items, such as worn jewellery and retirement accounts, so ask a scholar you trust when your case is not simple. Nothing you type leaves your device.",
        ],
    },
    "btc4h": {
        "eyebrow": "Insights · Read the market",
        "title": "BTC 4-Hour Trend Ensemble",
        "description": [
            "**A trend reading for Bitcoin that says In or Out, and how much.** Every four hours, four separate trend checks each cast a vote, and the votes set the position size: 0%, 25%, 50%, 75% or 100% of a full position. A daily safety line sits above them. When Bitcoin closes a day below it, the rule holds no Bitcoin, whatever the votes say.",
            "It is a systematic tool. It takes the feelings out of the decision. It does not predict the next move.",
        ],
        "usage": [
            "Read the card: In or Out, the position size, and the entry or exit level. The reading can change only when a 4-hour candle closes, every four hours from midnight UTC.",
            "Read the chart. Green means the rule is in the market, red means it is out, and the arrows mark every entry and exit. Size your full position first with the [Risk Lab](risk-lab.html).",
            "Check the backtest below the chart before you trust it. Then follow it every time or not at all: the edge comes from sitting out long falls, and it is gone the day you skip an exit.",
        ],
    },
    "qqqw": {
        "eyebrow": "Insights · Read the market",
        "title": "QQQ Weekly Stage-2",
        "description": [
            "**A slow, weekly trend reading for the Nasdaq-100 (the QQQ fund): In when the weekly uptrend is confirmed, Out when it breaks.** Stage 2 is the rising stage of a market's four-stage cycle. The tool reads completed weeks only, so one bad Tuesday cannot flip it. When daily swings get wild, it trims the position in steps of 25%.",
            "Want more exposure than QQQ gives? You can follow the same reading with a fund that moves more. Halal investors often look at SPUS or SPTE, two Shariah-screened funds that move closely with QQQ, and sometimes by more in both directions.",
        ],
        "usage": [
            "Read the card: In or Out, the position size, and the entry or exit level. Check it once a week, after the Friday close.",
            "Read the chart. Green means the rule is in the market, red means it is out, the dashed line is the weekly entry and exit level, and the arrows mark every switch.",
            "Check the backtest below the chart to see what the rule did in years it never saw. Before you buy any fund, check it in the [Halal Stock Screener](halal-screen.html).",
        ],
    },
    "list": {
        "eyebrow": "Insights · Check a stock",
        "title": "Halal List",
        "description": [
            "**Companies already screened, so you do not have to find their numbers.** Each one, the Nasdaq-100 plus smaller AI, quantum computing, energy, blockchain and biotech names, shows its Current Permissibility Status (Compliant, Purification required, Doubtful or Non-compliant) under five halal rulebooks, using the numbers in its latest SEC filing.",
        ],
        "usage": [
            "Press a filter (Compliant, Purification required, Doubtful, Non-compliant or Not screened), or type a ticker or a name in the search box, such as NVDA.",
            "Read the row: the status first, then one chip per rulebook (✓ passes, ? doubtful, ✗ fails). It is arithmetic against published rulebooks, not a religious ruling, so ask your scholar about a close call.",
            "Open a row for the numbers, the source filing and how much of a dividend to give away. Company not here? Use the [Halal Stock Screener](halal-screen.html).",
        ],
    },
    "method": {
        "eyebrow": "Insights · Check a stock",
        "title": "The Five Rulebooks",
        "description": [
            "**Who stands behind each halal rulebook, and where their limits differ.** AAOIFI, S&P Shariah, Dow Jones Islamic, MSCI Islamic and FTSE Shariah each come from a different body of scholars, and every limit is a share of either the company’s market value or its total assets.",
        ],
        "usage": [
            "Read the table first: it puts the limits of all five rulebooks side by side.",
            "Open a rulebook to see who stands behind it and how it measures debt, cash and income. Open Purification for how much of a dividend to give away, and How the status is decided for what Compliant, Purification required, Doubtful and Non-compliant mean.",
            "The [Halal Stock Screener](halal-screen.html) and the [Halal List](halal-list.html) use these limits and nothing else. Reading them is arithmetic, not a religious ruling, and none of these bodies is a government regulator.",
        ],
    },
}


# A tool can put its main control straight under the page title, above Description and Usage, so a reader on a phone
# reaches it first. Halal Stock Screener: the search box. assets/tools/halal-lookup.js fills in the list of matches under
# the box and the result page below it (header card, rulebook tabs, financial snapshot, profile).
# The search box is the whole tool. The form for typing a company's numbers was removed on 29 Dec 2026 (the author:
# most readers cannot find those numbers), so no sentence on any page should send a reader to a form.
LEAD = {
    "halal": (
        '<section class="halal-lookup" id="lookup" aria-labelledby="lookup-h">\n'
        '<h2 id="lookup-h">Check a stock by its ticker</h2>\n'
        '<form id="lookup-form" class="lk-form" role="search" novalidate data-src="data/halal/screened.json" data-auto="data/halal/auto-index.json" data-profiles="data/halal/profiles.json">\n'
        '<label for="lookup-q" class="halal-vh">Ticker or company name</label>\n'
        '<div class="lk-box"><svg class="lk-glass" viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" focusable="false"><circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M13 13l4.5 4.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'
        '<input id="lookup-q" name="t" type="search" role="combobox" aria-expanded="false" aria-controls="lookup-list" aria-autocomplete="list" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" maxlength="40" placeholder="NVDA or Microsoft" enterkeyhint="search">'
        '<button class="lk-go" type="submit">Search</button></div>\n'
        '<ul id="lookup-list" class="lk-list" role="listbox" aria-label="Companies that match" hidden></ul>\n'
        '<p class="lk-try">Try one: <button type="button" class="lk-pick" data-ticker="AAPL">AAPL</button> <button type="button" class="lk-pick" data-ticker="MSFT">MSFT</button> <button type="button" class="lk-pick" data-ticker="NVDA">NVDA</button> <button type="button" class="lk-pick" data-ticker="AMZN">AMZN</button> <button type="button" class="lk-pick" data-ticker="GOOG">GOOG</button> <button type="button" class="lk-pick" data-ticker="TSLA">TSLA</button> <button type="button" class="lk-pick" data-ticker="COST">COST</button></p>\n'
        '</form>\n'
        '<p class="lk-lead">Type a ticker or a company name. The S&amp;P 500 and the Nasdaq-100 are covered: <span data-lookup-count>135</span> companies checked by hand against their SEC filings, and <span data-lookup-auto>389</span> more read automatically and marked as such. You do not need to find any numbers.</p>\n'
        '<p id="lookup-status" class="halal-vh" role="status"></p>\n'
        '<div id="lookup-result" class="lk-result"></div>\n'
        '<noscript><p class="lk-lead">The search needs JavaScript. Without it, the <a href="halal-list.html">Halal List</a> shows the companies checked by hand, and the <a href="halal-methodology.html">rulebook notes</a> list every limit.</p></noscript>\n'
        '</section>\n'
    ),
}


def inline(text):
    """Escape, then apply the three bits of inline markup."""
    s = html.escape(text, quote=False)
    s = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", s)
    s = re.sub(r"(?<![*\w])\*(?!\*)(.+?)(?<!\*)\*(?![*\w])", r"<em>\1</em>", s)
    s = re.sub(r"\[([^\]]+)\]\(([^)]+)\)", r'<a href="\2">\1</a>', s)
    return s


def head_html(key, hidden=False):
    t = INTRO[key]
    desc = "".join(
        '<p class="tp-first">%s</p>' % inline(p) if i == 0 else "<p>%s</p>" % inline(p)
        for i, p in enumerate(t["description"])
    )
    steps = "".join("<li>%s</li>" % inline(x) for x in t["usage"])
    return (
        '<header class="tp-head" data-tool="%(k)s"%(h)s>'
        '<p class="tp-eyebrow">%(e)s</p><h1>%(t)s</h1>%(flag)s%(lead)s'
        '<div class="tp-cols">'
        '<section class="tp-col tp-desc" aria-labelledby="tp-%(k)s-d"><h2 id="tp-%(k)s-d">Description</h2>%(d)s</section>'
        '<section class="tp-col tp-use" aria-labelledby="tp-%(k)s-u"><h2 id="tp-%(k)s-u">Usage</h2><ol>%(s)s</ol></section>'
        "</div></header>"
    ) % {"k": key, "h": " hidden" if hidden else "", "e": html.escape(t["eyebrow"], quote=False),
         "flag": riskflag.flag_html() if key in TRADING else "",
         "lead": LEAD.get(key, ""),
         "t": html.escape(t["title"], quote=False), "d": desc, "s": steps}


def block_for_page(page):
    keys = [k for k, p in PAGES.items() if p == page]
    return "".join(head_html(k, hidden=(i > 0)) for i, k in enumerate(keys))
