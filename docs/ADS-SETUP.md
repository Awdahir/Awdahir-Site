# Ads and affiliate links: setup

Everything is built and switched off. Nothing changes on the live site until you fill in the settings below.
(This folder is not published on immigranteconomist.com.)

## What the code does

- `assets/revenue.js` shows Google AdSense ads **on essays only** (`/articles/`). It never runs on the book, store,
  coaching, thank-you, privacy, terms or disclosures pages, so buyers are never distracted.
- Ads load only after a visitor clicks **Accept** on the consent banner. Setting an AdSense ID turns the banner on by
  itself and adds a sentence about Google ads to it. A Global Privacy Control signal counts as Decline.
- With ad unit IDs, each long essay gets two labelled slots (after the third paragraph, and at the end before your
  author note and book callout). Space is reserved so the page does not jump. Slots fill only when a reader scrolls near them.
- `scripts/build-seo.py` writes `ads.txt` for you once the publisher ID is set.
- Any link marked `data-affiliate` is tagged `rel="sponsored nofollow"` and gets a disclosure note **above** the first
  such link, which is what Canada's Competition Bureau expects.

## Turn on AdSense (about 20 minutes, then Google's review)

1. Apply at adsense.google.com with your own Google account. Add the site `immigranteconomist.com`.
2. Copy your publisher ID (`ca-pub-` and 16 digits) into `assets/engage-config.js`:
   ```js
   ads: {
     adsenseClient: 'ca-pub-0000000000000000',
     slots: { inArticle: '', endOfArticle: '' },   // optional, see step 5
     places: ['essays'],
     beforeConsent: 'none'
   },
   ```
3. Run, from the repository folder:
   ```
   python3 scripts/build-seo.py
   python3 scripts/stamp-assets.py
   ```
   This creates `ads.txt` with your ID. Commit and push. Google's site check reads `ads.txt` and the ad script.
   Google's reviewer has to see the ad code, so open one essay and click Accept once yourself to confirm it loads.
4. Add the privacy text below to `privacy.html`, section "Cookies and ad measurement".
5. Once approved, in AdSense: **Ads > By ad unit > Display ads**, make two responsive units ("Essay inline",
   "Essay end") and paste their numeric IDs into `slots`. If you leave `slots` empty, turn on **Auto ads** instead and add
   page exclusions for `/modern-money.html`, `/store/`, `/book-coaching.html` and `/thank-you.html`.
6. **Block ads that clash with the brand** (AdSense > Brand safety > Blocking controls):
   - Sensitive categories: block Dating, Get rich quick, Astrology & esoteric, Reference to sex, Significant skin
     exposure, Social casino games, Weight loss, Sensationalism. (Gambling and Alcohol are blocked by default; keep them off.)
   - General categories: block Unsecured Credit & Lending, Payday & Emergency Loans, Title Loans, Home Refinancing Loans,
     Interest Only Mortgages, Credit Cards, Personal Loans, and crypto trading/exchanges if you prefer.
   - Blocking is "best effort" in Google's words, so check what shows up in the first weeks and block advertiser URLs as needed.
7. Optional: `beforeConsent: 'non-personalized'` shows ads that do not use browsing history to visitors who have not
   accepted. It earns more but means some ad cookies load before a choice. The default `'none'` is the stricter choice
   and fits Quebec's Law 25.

### Privacy text to add (edit to taste)

> **Ads on essays.** Essays show ads served by Google AdSense. If you click Accept, Google can use cookies to choose ads
> based on your visits to this and other sites. If you decline, no ad loads [or: you may see ads that do not use your
> browsing history]. Ads never appear on the book, store or coaching pages. See how Google uses information from sites that
> use its services: https://policies.google.com/technologies/partner-sites . You can change your choice at any time with
> "Privacy choices" in the footer.

## When traffic grows

| Network | What it asks for (their own pages, Dec 2026) | Then |
|---|---|---|
| Journey by Mediavine | 5,000 sessions a month from US/UK/Canada/AU and similar; domain 4+ months old | Apply, replace AdSense |
| Raptive | 25,000 pageviews a month, half from US/UK/Canada/NZ/AU; domain 6+ months old | Apply |
| Mediavine | $5,000 a year in ad revenue | Apply |
| Muslim Ad Network | No stated minimum; vetted; halal-only ads | Worth applying now, alongside or instead of AdSense |

Those networks install their own script: put it where `revenue.js` loads AdSense, keep the same consent check, and replace `ads.txt`
with the file they give you (build-seo.py only writes the Google line).

## Affiliate links

1. Join the programme with your own account (e.g. Zoya, Wise, Wealthsimple via Impact, Kobo, Amazon.ca Associates).
2. In the essay, mark the link: `<a href="https://..." data-affiliate>Wise</a>`. The site does the rest.
3. Update `disclosures.html` section 2 ("How this site earns money"): it currently says no link earns a commission.
4. Canadian securities rules (CSA/CIRO Staff Notice 31-369, Dec 2025): if a **dealer or adviser** (Wealthsimple, Questrade,
   Interactive Brokers) pays you, that can be a "referral arrangement", and you must disclose any holding in a security
   you name. Link to account-opening or product pages only, never to "buy this now" pages. Consider a quick check with
   the Alberta Securities Commission or a lawyer before your first paid investing link.
