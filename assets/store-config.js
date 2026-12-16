/*
  STORE CONFIGURATION: edit this file only (see docs/STORE-SETUP.md).

  All prices are in Canadian dollars (CAD). They are written in modern-money.html and must match
  the prices and the currency you set in Payhip (and in PayPal, Amazon and Shopify).

  How the main button on each product behaves:
    1. payhipKey filled   -> the button opens Payhip's checkout as an overlay, on this page.
                             (The key is the code at the end of the product link: payhip.com/b/XXXXX)
    2. url filled         -> the button links to that page (new tab). Works for any checkout or booking link.
    3. both empty         -> books and bundles link to the Payhip storefront; coaching opens an
                             email request.

  Other ways to buy (all optional, any product): paste a full https:// link and a small
  "Or buy through: PayPal / Amazon / Shopify" row appears under that product's button.
  Leave a field empty and nothing is shown.
    paypal   a PayPal payment link or PayPal.Me link (host must be paypal.com or paypal.me).
             PayPal alone cannot send a PDF, so use it for coaching, or deliver the file yourself.
    amazon   the product page on Amazon.
    shopify  the product page on your Shopify store.

  paymentMethods: the sentence "Pay by card or PayPal." under the buy buttons. Keep only the
  methods you have switched on in Payhip. The sentence appears once at least one product has a
  payhipKey. An empty list hides it.
*/
/*
  PayPal hosted buttons (the "Pay with PayPal" button PayPal makes for you). One button = one fixed price.
    clientId  your PayPal client id (public, safe to keep here).
    buttons   product id -> hosted button id, e.g. 'modern-money': 'FH9DXHG7WVJCA'.
  PayPal does not send the PDF. After a PayPal payment you deliver the file yourself, or use Payhip for automatic delivery.
*/
/*
  PAYMENTS (Stripe through the Cloudflare Worker). See docs/CLOUDFLARE-SETUP.md.
    api   the address of your Worker, for example 'https://ie-payments.yourname.workers.dev' (no slash at the end).
          Empty: the site keeps using Payhip, PayPal and the email fallbacks exactly as before.
          Filled: every book and bundle button opens Stripe Checkout (in CAD) and the buyer gets the download on screen
          and by email. The coaching questionnaire ends in Stripe Checkout. The About page question form posts to the Worker.
*/
window.PAYMENTS_CONFIG = {
  api: ''
};

window.STORE_CONFIG = {
  storefront: 'https://payhip.com/ImmigrantEconomist',
  paypalHosted: {
    clientId: 'BAAZI3BdiA7tWv-zfQBJtpAHeHNgCldk5x9bRL-GKYG1UjzN1LQoeY95xAqLc1dpKbQNqR8F2Q0cHbLYOE',
    // Switched off while Payhip checkout is live: Payhip takes PayPal and sends the PDF, this button does not.
    // To bring it back, set buttons to { 'modern-money': 'FH9DXHG7WVJCA' }.
    buttons: {}
  },
  paymentMethods: ['card', 'PayPal'],
  products: {
    'modern-money':                { payhipKey: 'UqEDt', url: '', paypal: '', amazon: '', shopify: '' },
    'audiobook':                   { payhipKey: '8cMJy', url: '', paypal: '', amazon: '', shopify: '' },
    'money-reset':                 { payhipKey: 'pXJUm', url: '', paypal: '', amazon: '', shopify: '' },
    'debt-free-blueprint':         { payhipKey: 'VCHAo', url: '', paypal: '', amazon: '', shopify: '' },
    'investing-basics':            { payhipKey: 'IZXcw', url: '', paypal: '', amazon: '', shopify: '' },
    'trading-system-architecture': { payhipKey: 'XJHvC', url: '', paypal: '', amazon: '', shopify: '' },
    'fomo':                        { payhipKey: '0DYh2', url: '', paypal: '', amazon: '', shopify: '' },
    'path-to-success':             { payhipKey: 'Sl1M3', url: '', paypal: '', amazon: '', shopify: '' },
    'psychology-of-trading':       { payhipKey: 'OPsLA', url: '', paypal: '', amazon: '', shopify: '' },
    'bundle':                      { payhipKey: '', url: 'https://payhip.com/b/kj5PI', paypal: '', amazon: '', shopify: '' },   // a Payhip bundle has a page link, not an overlay button
    'bundle-audio':                { payhipKey: '', url: 'https://payhip.com/b/F9K1s', paypal: '', amazon: '', shopify: '' },   // a Payhip bundle has a page link, not an overlay button
    // Coaching: Payhip checkout links for each plan (the questionnaire's last screen shows them). Both products are Unlisted on Payhip, so they are reachable only from this site.
    'coaching-1h':                 { url: 'https://payhip.com/order?link=rD5tg&pricing_plan=yZGjQEj9BN', paypal: '' },
    'coaching-2h':                 { url: 'https://payhip.com/order?link=W7XcE&pricing_plan=91zwZ3QJWL', paypal: '' }
  }
};

/*
  COACHING BOOKING (book-coaching.html). See docs/BOOKING-SETUP.md.
    endpoint     the address that receives each completed questionnaire and emails it to you
                 (a Formspree form URL, or a Google Apps Script web-app URL that writes to a sheet).
                 Empty: the page falls back to an email draft and a copy button.
    transport    'formspree' (default) or 'sheet' (Google Apps Script)
    scheduleUrl  your calendar link (Cal.com, Calendly, Google appointment page). Optional.
  Payment links come from the coaching-1h and coaching-2h entries above (url, paypal).
*/
window.BOOKING_CONFIG = {
  email: 'awdahir@immigranteconomist.com',
  endpoint: '',
  transport: 'formspree',
  scheduleUrl: ''
};

/*
  CONTACT FORM (About page, "Write to me"). See docs/CONTACT-SETUP.md.
    endpoint    where each message goes: the web-app address of the Google Apps Script in docs/CONTACT-SETUP.md
                (https://script.google.com/macros/s/.../exec), the address of the Worker's /api/question, or a Formspree form address.
                Empty: the form stays hidden and the page shows a plain "write to me" email link, so nobody meets a form that cannot send.
    transport   'apps-script' (the default for script.google.com addresses), 'worker' (the Cloudflare Worker) or 'json' (Formspree and similar).
    email       the address readers are told to write to if the form ever fails. Default: BOOKING_CONFIG.email.
*/
window.CONTACT_CONFIG = {
  endpoint: 'https://script.google.com/macros/s/AKfycbz-CSnmCSDIE53Xc5wyHZwL_f67VhLVYbgsOaRmPd_eiipAy9yEPTufBsmkYVWulRyr/exec',
  transport: ''
};
