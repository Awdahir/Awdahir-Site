/*
  ENGAGEMENT SETTINGS: edit this file only.

  1. EMAIL SIGN-UP (assets/signup.js)
     The form stays hidden until action, mailingAddress and list are all filled in.
       action          The form address your email tool gives you: an https:// URL that accepts a POST.
       emailField      The name of the email field that tool expects. Default 'email'.
       hidden          Extra fields the tool requires, written as { name: 'value' }.
       list            What people are signing up for, in plain words, e.g. 'one essay a week on money for newcomers'.
       headline        The heading above the form. Optional.
       mailingAddress  Your mailing address as it will appear in every email. A PO box works.
                       Canadian anti-spam law (CASL) requires it, so the form will not show without it.
       doubleOptIn     true if the tool emails a confirmation link before anyone is added. Keep this on.
       placement       Where the form appears: 'home' (inside the letter band), 'blog', 'essays', 'book', 'tools' (above the footer of each tool page).
       substack        Your Substack address. While action is empty, the site shows Substack's own
                       subscribe box instead (Substack handles confirmation and unsubscribe).
       gateDownloads   true asks for an email before the free spreadsheets download (assets/download-gate.js).
                       With action set, the email goes to that tool and the download starts. With only
                       substack set, Substack's box is shown with a download button, since the site
                       cannot check a Substack subscription. Readers are asked once per browser.

  2. AD MEASUREMENT (assets/consent.js)
     The banner, the "Privacy choices" link and every tracker stay OFF until you fill in an ID below.
     Even then, nothing loads until a visitor clicks Accept. A Global Privacy Control signal counts as Decline.
       metaPixelId     Your Meta (Facebook) pixel ID. Digits only.
       googleTagId     Your Google tag ID: G-XXXXXXXX (Analytics) or AW-XXXXXXXXX (Ads).
       xPixelId        Your X (Twitter) pixel ID from X Ads > Events Manager, e.g. 'o1abc'. Letters and digits only.
       xEvents         Optional X event IDs for conversions, e.g. { Lead: 'tw-o1abc-o1def', InitiateCheckout: 'tw-o1abc-o1xyz' }.
     Purchases happen on Payhip, so add the same Meta pixel and Google tag IDs in Payhip's own settings too,
     otherwise sales are not counted as conversions.

  3. ADS ON ESSAYS (assets/revenue.js). Full steps: docs/ADS-SETUP.md
     Dormant until adsenseClient is set. Never shown on the book, store, coaching or checkout pages.
       adsenseClient   Your AdSense publisher ID: 'ca-pub-' and 16 digits. Setting it also turns on the consent banner,
                       and scripts/build-seo.py then writes ads.txt for you.
       slots           Optional ad unit IDs (digits) from AdSense > Ads > By ad unit. Leave empty to use Auto ads.
       places          Page types that may show ads: 'essays' and/or 'blog'.
       beforeConsent   'none' (default): no ads until the visitor clicks Accept.
                       'non-personalized': visitors who have not accepted see ads that do not use their browsing history.

  4. AFFILIATE LINKS (assets/revenue.js)
     Add data-affiliate to any paid link in an essay. The site marks it sponsored and puts this note above the first one.
       disclosure      The note's wording.

  After you add an ID or an email tool, update privacy.html so it names the tool, then run:
    python3 scripts/stamp-assets.py
*/
window.ENGAGE_CONFIG = {
  signup: {
    action: '',
    emailField: 'email',
    hidden: {},
    list: 'One short money idea every Sunday, free. Unsubscribe any time.',
    headline: 'Get the next essay by email',
    mailingAddress: '',
    doubleOptIn: true,
    placement: ['home', 'blog', 'essays', 'book', 'tools'],
    substack: 'https://immigranteconomist.substack.com',
    gateDownloads: true
  },
  tracking: {
    metaPixelId: '',
    googleTagId: '',
    xPixelId: '',
    xEvents: {}
  },
  ads: {
    adsenseClient: '',
    slots: { inArticle: '', endOfArticle: '' },
    places: ['essays'],
    beforeConsent: 'none'
  },
  affiliate: {
    disclosure: 'This page has affiliate links. If you open an account or buy through one, I may earn a fee, at no extra cost to you. It never changes what I recommend.'
  }
};
