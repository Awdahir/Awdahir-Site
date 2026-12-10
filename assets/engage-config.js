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
       placement       Where the form appears: 'home', 'blog', 'essays', 'book'.

  2. AD MEASUREMENT (assets/consent.js)
     The banner, the "Privacy choices" link and every tracker stay OFF until you fill in an ID below.
     Even then, nothing loads until a visitor clicks Accept. A Global Privacy Control signal counts as Decline.
       metaPixelId     Your Meta (Facebook) pixel ID. Digits only.
       googleTagId     Your Google tag ID: G-XXXXXXXX (Analytics) or AW-XXXXXXXXX (Ads).

  After you add an ID or an email tool, update privacy.html so it names the tool, then run:
    python3 scripts/stamp-assets.py
*/
window.ENGAGE_CONFIG = {
  signup: {
    action: '',
    emailField: 'email',
    hidden: {},
    list: '',
    headline: 'Get the next essay by email',
    mailingAddress: '',
    doubleOptIn: true,
    placement: ['home', 'blog', 'essays', 'book']
  },
  tracking: {
    metaPixelId: '',
    googleTagId: ''
  }
};
