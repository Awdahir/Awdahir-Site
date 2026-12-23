"""The one-line trading risk warning, in one place.

It sits at the top of the Trading Systems Series shelf (books.html#trading), at the top of every Market Intelligence tool
page (scripts/toolintro.py) and above the Market Intelligence Tools group on the Insights hub (scripts/build-sections.py).

The figure is from Chague, De-Losso and Giovannetti, "Day Trading for a Living?" (2019): of the people in Brazil who day
traded index futures for 300 days or more (2013 to 2015), 97% lost money and 0.4% earned more than a bank teller. The
same study is in The Path to Success in Trading. Do not swap in "90% of traders lose": that number has no known source.
Styles: .risk-flag in assets/sections.css.
"""
import html

SOURCE = "https://ideas.repec.org/p/fgv/eesptd/525.html"
TEXT = ("Most people who trade lose money. In a study of everyone in Brazil who day traded for 300 days or more, "
        "97% lost money and only 0.4% earned more than a bank teller.")


def flag_html(extra_class=""):
    return ('<p class="risk-flag%s" role="note"><span class="risk-flag-icon" aria-hidden="true">⚑</span>'
            '<span><strong>Trading risk.</strong> %s <a href="%s" target="_blank" rel="noopener noreferrer">See the study</a></span></p>'
            % ((" " + extra_class) if extra_class else "", html.escape(TEXT, quote=False), SOURCE))
