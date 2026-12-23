"""The plain-language landing text under each Insights tool.

One entry per tool (plus the Honesty Lab view of the 200D MA page). scripts/build-tools.py renders each entry into its
page between <!--tool-about:start--> and <!--tool-about:end-->, so the wording lives here and nowhere else.

Every block follows one pattern: who it is for, how it works, an example (always labelled as made up),
what it does not do, three questions, and where to go next. Aim: 300 to 500 words a page, enough for a
search engine and a first-time reader to understand the tool before they touch it.

Inline markup in the strings: **bold**, *italic*, [text](href). Same rules as toolintro.py:
plain words, jargon defined where it first appears, no em dashes, no "moreover".
"""
import html
import json
import os
import re
import sys
from urllib.parse import quote

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import discovery as D  # noqa: E402
from toolintro import inline  # noqa: E402

ABOUT = {
    "halal": dict(
        title="About the Halal Stock Screener",
        who="Anyone who wants to know whether one company passes a halal screen before buying its shares, without paying for a subscription to find out. You do not need a finance background. If you can open the company’s latest annual report, you can use it. **First visit? Start with one stock you already own.**",
        how=[
            "Say what the company mainly does. A business built on alcohol, tobacco, pork, gambling, adult entertainment or interest-based banking or insurance fails at once.",
            "Type the numbers from the latest annual report: revenue, interest income, total assets, interest-bearing debt, cash and the company’s market value (what all its shares are worth). Use one unit for every amount.",
            "Choose the rulebook you follow. The screener tests the company against all five (AAOIFI, S&P Shariah, Dow Jones Islamic, MSCI Islamic and FTSE Shariah) and gives one Current Permissibility Status: Compliant, Purification required, Doubtful or Non-compliant.",
        ],
        example_label="A made-up example",
        example="A software company earns $1,000 million and $20 million of that is interest on its cash, so 2% of its income is impure. Its debt and cash are far below 30% of its value. At least one rulebook passes it, but some income is impermissible, so the status reads **Purification required**. The company passes, and the share of any dividend to give away is 2%.",
        limits="It does not give a religious ruling, and it does not fetch company data: you type the numbers, so the answer is only as good as what you enter. A status is a snapshot, because debt, cash and market value change every quarter. Passing the screen also does not make a stock a good buy.",
        faqs=[
            ("Is this a fatwa?", "No. It is arithmetic against five published rulebooks. A close call, such as a Doubtful status, goes to a scholar you trust."),
            ("Which rulebook should I use?", "The one your own scholar or community follows. If you do not know yet, AAOIFI is the best-known standard-setting body, so many readers start there. The screener shows all five side by side, so you can see where they disagree."),
            ("Why can the status change from one quarter to the next?", "The inputs move. A company that sits near a limit can cross it when its debt, cash or share price changes, so check again when a new report comes out."),
        ],
    ),
    "mi": dict(
        title="About Market Intelligence",
        who="Investors who hold, or are thinking about holding, Bitcoin or Ether and want a calm, rule-based answer to one question: is the trend up, down or unclear today? It suits people who would rather read a rule than a headline.",
        how=[
            "Each day, the page takes the closing price and builds a ribbon of fourteen exponential moving averages (averages that weigh recent days more), with lengths from 32 to 58 days.",
            "If the lines fan out in order with the fastest on top, the state is **Up**. In the opposite order it is **Down**. Anything else is **Inconclusive**.",
            "The top cards show today’s state and how many days it has lasted. Below them, the chart, the log of every change and the record against buy and hold.",
        ],
        example_label="A made-up example",
        example="Suppose the card says Bitcoin has been Up for 41 days. That tells you the ribbon has been in order for 41 days, not that the price will rise tomorrow. If the state then turns Inconclusive, the lines have tangled and the trend is no longer clear.",
        limits="It describes the trend now. It does not forecast, give targets or tell you what to buy. Crypto prices can fall sharply inside an Up trend, and a rule that reads daily closes will always be a little late at turns. The record shows what following the rule would have done in the past, which is no promise about the future.",
        faqs=[
            ("What is a moving average?", "The average of the last so many closing prices, recalculated each day. Because it smooths out daily noise, it shows direction better than a single day’s price does."),
            ("Why Bitcoin and Ether only?", "Those are the two assets this reading is built for. A trend rule needs years of clean daily prices to be tested honestly, and these two have them."),
            ("How often does it update?", "Daily. It reads daily closing prices, and each reading shows the date it was taken."),
        ],
    ),
    "bands": dict(
        title="About The Two MA Bands",
        who="Anyone who wants to see whether Bitcoin or the Nasdaq QQQ is priced high or low against its own long-run average, on one chart, without reading a dozen indicators.",
        how=[
            "Pick Bitcoin or Nasdaq QQQ.",
            "Both bands follow the 20-week moving average (the average of the last 20 weekly closes). They sit above and below it and narrow as the asset ages.",
            "Price near the upper band means stretched. Price near the lower band means cheap against its own history. Switch the metric to Price ÷ upper band or Price ÷ lower band to compare past highs and lows on one scale.",
        ],
        example_label="A made-up example",
        example="Say price sits close to the upper band and the ratio of price to the upper band is high. History on this chart shows what happened after similar moments, so you can judge how stretched things are. It does not say the top is in. Price can stay stretched for months.",
        limits="The bands show where price sits, not where it turns. The ratio levels I mention on the page are rules of thumb, not tested signals. The tool gives no entry or exit price.",
        faqs=[
            ("What is a 20-week moving average?", "The average of the last 20 weekly closing prices. It smooths out the noise in a single week, and both bands are built around it."),
            ("How do I read the ratios?", "A ratio near 1.0 means price is at that band. Ratios put every year on one scale, so you can compare a high from one cycle with a high from another."),
            ("Can I use it on other assets?", "Only Bitcoin and Nasdaq QQQ are set up here."),
        ],
    ),
    "mood": dict(
        title="About the Mr. Market Mood Meter",
        who="Investors who find it hard to stay calm when markets move, and anyone who wants one number for how nervous or confident the stock market feels today. It is a mirror for your own temper as much as a market gauge.",
        how=[
            "The meter blends six readings into one score from 0 to 100. They include the trend of US stocks, breadth (how many stocks join a rally) and fear in options prices, known as the VIX.",
            "The score maps to five moods: Despondent, Gloomy, Even-tempered, Cheerful and Manic. They are named for Mr. Market, the moody business partner in Benjamin Graham’s teaching.",
            "The table shows which readings push the score up or down, with the date of each. You can give one reading more weight with a slider and watch the score move.",
        ],
        example_label="A made-up example",
        example="If the needle sits at 28 and the label says Gloomy, most of the six readings are weak at once. Mr. Market is offering low prices because he is frightened. That is a prompt to review your plan, not a command to buy.",
        limits="The mood is context. It does not time the market, and the crypto cards do not count in the score. A very low or very high reading can last for weeks.",
        faqs=[
            ("Who is Mr. Market?", "A character Benjamin Graham invented: a business partner who offers to buy or sell you his share every day at a price that swings with his moods. You can ignore him on a bad day."),
            ("Is a Manic reading a sell signal?", "No. It says the crowd is confident. Use it to ask whether your own plan still fits, not to trade."),
            ("What is the VIX?", "A measure, built from options prices, of how much movement investors expect in US stocks. A high VIX means fear."),
        ],
    ),
    "ma200": dict(
        title="About the 200D MA",
        who="Long-term investors who want a simple rule to compare with their own plan: is price above or below its 200-day average, and would following that rule have beaten holding?",
        how=[
            "Choose SPY (the S&P 500), QQQ (the Nasdaq-100) or BTC (Bitcoin) and a chart range.",
            "The line is the average of the last 200 daily closes. The state flips to Above or Below only when price closes more than 2% past the line, so small wiggles do not set off false alarms.",
            "“What would flip it” shows the price where the state changes. The record compares holding while Above and sitting in cash while Below with plain buy and hold.",
        ],
        example_label="A made-up example",
        example="Say an index trades at 5,000 and its 200-day line sits at 4,800. Price is 4.2% above the line, so the state is Above. If it closes below 4,704, which is 2% under the line, the state flips to Below. A close at 4,790 would not flip it.",
        limits="It is a rule, not a forecast. The rule sits out some falls and misses some rallies, and every switch has a cost. The 200-day length and the 2% band are round conventions that were not tuned on this data. The Honesty Lab tests how fragile the result is.",
        faqs=[
            ("What does Above or Below mean for me?", "Above means the trend has been up lately. Below means it has been down. It is context for your own plan, not an order to buy or sell."),
            ("Why a 2% band?", "Without a band, price crossing the line by a hair would flip the state back and forth. The band asks for a clear move first."),
            ("Where is the backtest?", "In the Honesty Lab, one click away on this page. It charges you for every switch and tests nearby settings to see whether the result is luck."),
        ],
    ),
    "honesty": dict(
        title="About the 200D MA Honesty Lab",
        who="Anyone who has seen a chart that says a simple rule beat the market and wants to know whether to believe it.",
        how=[
            "Pick the asset and the time window, and set what each switch costs and what your cash earns while you are out.",
            "The lab replays the rule on past prices, holding while price is above its 200-day line and holding cash while it is below, and charges you for every switch.",
            "It then re-runs the rule on nearby line lengths and bands. If only a few settings beat buy and hold, the headline result was luck.",
        ],
        example_label="",
        example="",
        limits="A backtest looks backward. A rule that worked in the past can fail in the future, and the lab shows the evidence against the rule as well as for it.",
        faqs=[
            ("Why charge for each switch?", "Real switching has costs. A rule that looks good before costs and bad after them is not a rule you can use."),
            ("What does a higher cash return do?", "It flatters the rule, because the time out of the market earns more. The lab starts at 0% to stay cautious."),
            ("Does a good result mean I should follow the rule?", "No. It means the rule held up in that test. Decide with your own plan and time horizon."),
        ],
    ),
    "sim": dict(
        title="About the Household Investment Simulator",
        who="Families who want to see what regular saving could become, and newcomers deciding whether a monthly habit is worth starting. It is built for people who do not want to open a spreadsheet.",
        how=[
            "Enter a starting amount, a monthly deposit, a yearly return, the number of years, inflation and how fast your deposits grow. Or press one of the example buttons.",
            "The page shows the balance year by year, in dollars (nominal) and in what those dollars will buy (real, meaning after inflation).",
            "Read three numbers first: the nominal balance, the real balance and your total deposits. The gap between deposits and balance is what growth added.",
        ],
        example_label="Example, with an assumed 7% return",
        example="Saving $200 a month for 20 years puts in $48,000. At a steady 7% a year, the balance reaches about $101,507, which is about $61,947 in today’s prices after 2.5% inflation. Try 3% or 4% too. A plan that only works at a high return is a hope, not a plan.",
        limits="It uses one fixed return, so the line is smooth and real markets are not. It does not know about taxes, fees, your TFSA or RRSP room or your emergency fund. The return is an assumption you choose, not a prediction.",
        faqs=[
            ("What return should I enter?", "There is no right answer, so test a cautious one and a hopeful one. Seeing both is the point."),
            ("What is the real balance?", "The nominal balance reduced by the inflation rate you entered, so you can see what the money could buy in today’s prices."),
            ("Does my data leave my device?", "No. The numbers you type stay in your browser."),
        ],
    ),
    "risk": dict(
        title="About the Household Risk Lab",
        who="Anyone about to put money into a stock, fund or crypto position who wants to decide the most they can lose first. It suits careful beginners and experienced investors who want a cooler head.",
        how=[
            "Enter your portfolio size, the dollar loss you can afford on this one idea, your entry price and the price at which you would admit you were wrong (the invalidation price).",
            "The lab returns the largest position that keeps the loss inside your budget and inside a cap you set, plus a stress test for a sudden gap down.",
            "The five household gates are yes-or-no checks: Household, Thesis, Loss, Time and Behavior. If even one is unticked, the answer is to stop.",
        ],
        example_label="A made-up example",
        example="With a $50,000 portfolio, a $250 loss budget, an entry at $100 and an invalidation at $90, the price can fall 10% before you admit you were wrong. $250 divided by 10% gives a ceiling of $2,500, which is 25 units. At exactly $90 you lose $250. If the price gaps down 20% overnight, the loss is $500.",
        limits="It does not tell you what to buy or when. A price can gap past your invalidation price, so the real loss can exceed the budget. A calculated ceiling is no reason to skip a gate, and no trade can be the right decision.",
        faqs=[
            ("What is an invalidation price?", "The price at which your reason for buying is proved wrong. You decide it before you buy, so a falling price does not talk you out of it."),
            ("Why a position cap?", "A cap stops one idea from becoming too large a share of your portfolio, even when the loss budget would allow more."),
            ("Does my data leave my device?", "No. The numbers you type stay in your browser."),
        ],
    ),
    "zakat": dict(
        title="About the Zakat Calculator for Canada",
        who="Muslims in Canada who want a clear, step-by-step way to work out their zakat in Canadian dollars, including savings, shares, TFSA and RRSP balances. It is written for households, not accountants.",
        how=[
            "Choose silver or gold for the threshold (the nisab) and type today’s price per gram. The page does not fetch prices.",
            "Fill in what you own: cash, gold, silver, shares and funds, business stock and money owed to you. Then fill in the debts you owe now.",
            "Tick the lunar-year box only if you have held at least the threshold for a full year. If your zakatable wealth is at or above the threshold, zakat is 2.5% of it.",
        ],
        example_label="A made-up example, with an invented silver price",
        example="At $2 a gram, the silver threshold of 595 grams is $1,190. Say you hold $9,000 in cash, $20,000 in funds and $1,000 owed to you, and you owe $4,000 in bills due now. Your zakatable wealth is $26,000, which is above the threshold, so zakat is 2.5% of it: $650.",
        limits="Scholars differ on a few items, such as worn jewellery, retirement accounts and how to count a mortgage, so the page says where and lets you choose. It does not give a ruling. If your case is not simple, ask a scholar you trust.",
        faqs=[
            ("Silver or gold for the threshold?", "Silver is the lower threshold, so more people pay and more goes to the poor. The National Zakat Foundation Canada recommends it. Follow the scholar you trust."),
            ("Do I count my TFSA and RRSP?", "Include the balances you can withdraw. Some scholars count only your share of the companies’ zakatable assets, and if you follow that view, enter the smaller figure."),
            ("Does my data leave my device?", "No. The numbers you type stay in your browser."),
        ],
    ),
    "btc4h": dict(
        title="About the BTC 4-Hour Trend Ensemble",
        who="People who hold Bitcoin and want a rule, not their mood, to decide when the trend is with them. It suits someone who checks a few times a day and will follow the same rule through good and bad weeks. **It is not for someone who needs that money in the next few years.**",
        how=[
            "Every four hours, when a Bitcoin candle closes, four separate trend checks look at the price. Each one votes In or Out.",
            "The votes set the exposure level: no votes is 0%, one vote is 25%, and all four is 100% of a full position.",
            "A daily safety gate sits on top. When Bitcoin's daily trend is weak, the level is 0%, whatever the votes say. The page shows the result, the time of the candle it used and every change in the log.",
        ],
        example_label="A made-up example",
        example="Suppose your full Bitcoin position, sized in advance, is $2,000. The card reads In, 75%. Following the rule means holding about $1,500 of Bitcoin. Four hours later it reads 50%, so you would trim to about $1,000. A day later the daily gate closes and the card reads Out, 0%, so you would hold none until it turns back In.",
        limits="It does not predict prices or pick tops and bottoms. It will be late at every turn, and in a choppy market it can switch several times and lose a little each time. In my test on years it was never tuned on (2022 to December 2026), after trading costs, it ended with about 2.6 times the money of buying and holding Bitcoin, and its worst fall was about 34% against about 67%. Read that number with care: Bitcoin itself ended those years roughly flat, so most of the edge came from sitting out the 2022 bear market. Past results do not promise future ones.",
        faqs=[
            ("Why not show the settings?", "The page shows what the rule says, not how it is built. The method is my own research. What matters for you is the reading, its time and the record of changes, which are all here."),
            ("How often does it update?", "Every four hours, after each 4-hour candle closes, starting at midnight UTC. The status card shows the time of the candle it used. If that time is more than a day old, the card says the reading is late."),
            ("Can I use it for Ether or other coins?", "No. It was built and tested on Bitcoin only. A rule tested on one market says nothing about another."),
        ],
    ),
    "qqqw": dict(
        title="About the QQQ Weekly Stage-2",
        who="Long-term investors in the Nasdaq-100 who want a slow, weekly rule that keeps them out of long downtrends, and who will check it once a week. **It suits patient people. It is not built for day trading.**",
        how=[
            "Once a week, after the Friday close, the tool checks whether the Nasdaq-100 (QQQ) is in Stage 2, the rising stage of a market's four-stage cycle. If the uptrend is confirmed, the state is In. When the uptrend breaks, it is Out.",
            "Between those two signals it holds its last state, so a single bad week does not flip it.",
            "Each trading day it also measures how wildly prices swing, and steps the position size down in 25% steps when swings are big. The sizes are set for TQQQ, the 3x fund the rule was tested with.",
        ],
        example_label="A made-up example",
        example="Suppose the card reads In, with a size of 50%. In the rule as tested, that means holding half of a full TQQQ position. If you hold plain QQQ or a halal Nasdaq fund instead, the reading you use is In: stay invested. If the card turns Out after a Friday close, the rule says move to cash until it turns back In.",
        limits="It does not forecast and it will be late at every turn: it waits for a week to close. TQQQ is a leveraged fund. It can fall far faster than QQQ, it loses value in choppy markets, and it uses borrowing and swaps that most halal screens reject. In my test on 2013 to December 2026, years the rule was never tuned on, after trading costs and using a simulated 3x fund, it ended with about 1.3 times the money of holding TQQQ the whole time. Against plain QQQ the multiple looks far bigger, but the leverage did most of that work, and leverage also makes the falls deeper. Past results do not promise future ones.",
        faqs=[
            ("Can I follow it with plain QQQ?", "Yes. Use the In and Out state and hold QQQ, or a halal Nasdaq fund, while it reads In. The size steps are tuned for a 3x fund, so you can ignore them."),
            ("Why weekly and not daily?", "Weekly closes ignore most of the day-to-day noise. You get fewer false signals and fewer trades, at the price of being later at the turns."),
            ("When does it update?", "The trend state updates after each Friday close. The size updates after each US trading day, once the closing prices are in."),
        ],
    ),
}

# The page each key lives on, and how a page with several views is split.
VIEW_KEYS = {
    "halal-screen.html": ["halal"],
    "market-intelligence.html": ["mi"],
    "two-ma-bands.html": ["bands"],
    "mood-meter.html": ["mood"],
    "ma200.html": ["ma200", "honesty"],
    "investment-simulator.html": ["sim"],
    "risk-lab.html": ["risk"],
    "zakat-calculator.html": ["zakat"],
    "btc-4h-trend-ensemble.html": ["btc4h"],
    "qqq-weekly-stage-2.html": ["qqqw"],
}

_PDF = D.CHECKLIST_PDF.replace(" ", "%20")


def _manifest():
    with open(os.path.join(ROOT, "content-manifest.json"), encoding="utf-8") as f:
        return json.load(f)


def _related_key(key):
    return "ma200" if key == "honesty" else key


def block(key, hidden=False):
    a = ABOUT[key]
    by = {x["slug"]: x for x in _manifest()["articles"]}
    rel = D.TOOL_RELATED[_related_key(key)]
    parts = ['<section class="tp-about" data-tool="%s" aria-labelledby="about-%s"%s>' % (key, key, " hidden" if hidden else "")]
    parts.append('<h2 id="about-%s">%s</h2>' % (key, html.escape(a["title"], quote=False)))
    parts.append("<h3>Who it is for</h3><p>%s</p>" % inline(a["who"]))
    parts.append("<h3>How it works</h3><ol>%s</ol>" % "".join("<li>%s</li>" % inline(x) for x in a["how"]))
    if a["example"]:
        parts.append("<h3>%s</h3><p>%s</p>" % (html.escape(a["example_label"], quote=False), inline(a["example"])))
    parts.append("<h3>What it does not do</h3><p>%s</p>" % inline(a["limits"]))
    parts.append("<h3>Questions people ask</h3>")
    for q, ans in a["faqs"]:
        parts.append("<details><summary>%s</summary><p>%s</p></details>" % (html.escape(q, quote=False), inline(ans)))
    essays = "".join(
        '<li><a href="articles/%s.html">%s</a></li>' % (s, html.escape(by[s]["title"], quote=False)) for s in rel["essays"]
    )
    tools = "".join(
        '<li><a href="%s">%s</a></li>' % (D.lookup_tool(k)[1], html.escape(D.lookup_tool(k)[0], quote=False)) for k in rel["tools"]
    )
    parts.append(
        '<h3>Keep going</h3><div class="tp-next"><div><p class="tp-next-h">Read the idea behind it</p><ul>%s</ul></div>'
        '<div><p class="tp-next-h">Try next</p><ul>%s</ul></div></div>' % (essays, tools)
    )
    parts.append(
        '<p class="tp-cta">New to Canada? <a href="%s">Start here</a>, or <a data-email-gate data-gate-noun="checklist" href="%s" download>get the free first-month checklist</a>.</p>'
        % (D.START_PAGE, _PDF)
    )
    parts.append("</section>")
    return "".join(parts)


def block_for_page(page):
    keys = VIEW_KEYS[page]
    return "".join(block(k, hidden=(i > 0)) for i, k in enumerate(keys))


def words(page):
    """Rough word count of what a page's about block says, for the build report."""
    out = {}
    for k in VIEW_KEYS[page]:
        text = re.sub(r"<[^>]+>", " ", block(k))
        out[k] = len(re.findall(r"[A-Za-z0-9’'$%.,-]+", html.unescape(text)))
    return out
