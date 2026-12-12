# Store setup: going live with payments

The Book page (`modern-money.html`) is finished and works today. Every buy button already points somewhere safe: books and the money library bundle go to your Payhip storefront, and coaching and the upcoming audio bundle open an email request. To turn them into real one-click checkout, you create the products in Payhip and paste each product's key into one file. You never edit the page itself.

All prices are in **Canadian dollars (CAD)**. The page labels every price "CAD".

## How the money moves

The site is static, so it never touches a payment or a paid file. A static page cannot send a PDF to a buyer safely, so the checkout lives on a service that can. That service is Payhip. It takes the payment, emails the buyer a download link and pays you out.

| Route | What it does | Best for |
|---|---|---|
| **Payhip** (main button) | Card and PayPal checkout, automatic delivery of the file. Opens as an overlay on your own page. | The books, the guides and both bundles. |
| **PayPal link** ("Or buy through: PayPal") | Opens your PayPal payment link. You get paid, but PayPal does not send a file. | Coaching sessions. For a PDF you would have to email it yourself. |
| **Amazon** and **Shopify** links | Take the buyer to your listing there. | Modern Money, and any product you list on either. |

The "PayPal link" above is the PayPal button you asked for. It is a link, not a pasted PayPal script, so there is nothing third-party running on your page. For books, the better way to offer PayPal is inside Payhip (step 0), because then the file is delivered automatically.

**None of the PayPal, Amazon or Shopify links exist yet.** I have no access to your accounts. The code is ready and shows each link the moment you paste it in `assets/store-config.js`. Until then nothing about them appears on the page.

## Step 0: set up Payhip

1. In Payhip, connect **Stripe** (cards, Apple Pay, Google Pay) and **PayPal**. Payhip lists both as connection options in every supported business location, and you need at least one. Which methods a buyer sees depends on the gateways you connect and on where they live.
2. Set the store currency to **CAD**.
3. Write a refund policy. The page has none, and Payhip needs one.

The line "Pay by card or PayPal." under the buy buttons comes from `paymentMethods` in `assets/store-config.js`. It appears only after at least one product has a Payhip key, so the page never promises a method before checkout is live. Keep only the methods you actually connected.

## Step 1: create the products in Payhip

Use these exact prices. The page shows them as `$` amounts labelled CAD, so Payhip must match.

The store has three cohorts: the flagship (Modern Money), the Trading Systems Series (four short books) and the money guides (three short PDFs). Eight books in all.

| Product | Price (CAD) | Notes |
|---|---|---|
| Modern Money (PDF) | $39 | Flagship. Upload the final v5 PDF after the proofreading edits are applied. |
| Trading System Architecture (PDF) | $19.99 | Series book 1. 50 pages. Product id `trading-system-architecture`. |
| FOMO (PDF) | $14.99 | Series book 2. 49 pages. Product id `fomo`. |
| The Path to Success in Trading (PDF) | $14.99 | Series book 3. 49 pages. Product id `path-to-success`. |
| The Psychology of Trading (PDF) | $14.99 | Series book 4. 45 pages. Product id `psychology-of-trading`. |
| The Awdahir Money Reset (PDF) | $12.99 | 86 pages |
| Debt-Free Blueprint (PDF + payoff tracker .xlsx) | $12.99 | 78 pages. Upload both files in one product. |
| Investing Basics Workbook (PDF) | $12.99 | 64 pages |
| **Bundle 1: the money library** | $60 | A Payhip bundle of Modern Money and the three money guides: Money Reset, Debt-Free Blueprint and Investing Basics. The page says "Bought separately: $77.97, save $17.97", which is 39 + 3 x 12.99. The Payhip bundle is named "The money library", is published, and its key is `kj5PI`. Payhip gives a bundle a page link but no pop-up Buy button, so the site button opens the bundle page: the link `https://payhip.com/b/kj5PI` is in the `url` field, and `payhipKey` stays empty. An all-eight-books bundle is a separate product you can add later once the prices are set. |
| **Bundle 2: Modern Money ebook and audiobook** | $50 | Do not create it until the audiobook exists. See "The audio bundle" below. The page says "Bought separately: $78, save $28", which is 39 + 39. |
| Coaching, 1 hour | $90 | Payhip coaching product, any booking link, or a PayPal link. |
| Coaching, 2 hours | $120 | Same. This is the one the page recommends for a first session. |

The audiobook on its own ($39) is a placeholder: "Upcoming", button disabled. Do not create a product for it until it exists.

Modern Money, the three guides, the four trading books and the money library are on sale: each has its Payhip key (the bundle its page link) in `assets/store-config.js` and a live Buy button in `modern-money.html`. Only the audiobook still shows a disabled "Not available yet" button. A product switches on in two steps: create it in Payhip and make it Visible, then paste its key into `assets/store-config.js` (step 2) and swap the disabled button in `modern-money.html` for the live one. Copy the markup from the Modern Money buy button and change the product id, the name and the "Buy now" label.

## Step 2: paste the keys and links

Each Payhip product has a link like `https://payhip.com/b/AbC12`. The key is the last part, `AbC12`. Open `assets/store-config.js` and fill in the products. Every product id on the page has a line there:

```js
paymentMethods: ['card', 'PayPal'],
products: {
  'modern-money':        { payhipKey: 'AbC12', url: '', paypal: '', amazon: 'https://www.amazon.com/dp/XXXXXXXXXX', shopify: 'https://yourshop.myshopify.com/products/modern-money' },
  'money-reset':         { payhipKey: 'Xy789', url: '', paypal: '', amazon: '', shopify: '' },
  'debt-free-blueprint': { payhipKey: '...',   url: '', paypal: '', amazon: '', shopify: '' },
  'investing-basics':    { payhipKey: '...',   url: '', paypal: '', amazon: '', shopify: '' },
  'trading-system-architecture': { payhipKey: '...', url: '', paypal: '', amazon: '', shopify: '' },
  'fomo':                { payhipKey: '...',   url: '', paypal: '', amazon: '', shopify: '' },
  'path-to-success':     { payhipKey: '...',   url: '', paypal: '', amazon: '', shopify: '' },
  'psychology-of-trading': { payhipKey: '...', url: '', paypal: '', amazon: '', shopify: '' },
  'bundle':              { payhipKey: '',      url: 'https://payhip.com/b/AbC12', paypal: '', amazon: '', shopify: '' },
  'bundle-audio':        { payhipKey: '',      url: '', paypal: '' },
  'coaching-1h':         { url: 'https://payhip.com/b/...', paypal: 'https://paypal.me/yourname/90CAD' },
  'coaching-2h':         { url: 'https://payhip.com/b/...', paypal: 'https://paypal.me/yourname/120CAD' }
}
```

What each field does:

| You fill in | What the page does |
|---|---|
| `payhipKey` | The main button opens Payhip's checkout over your page, and its label becomes "Buy now". |
| `url` (https only) | The main button links to that page in a new tab. Works for any checkout or booking tool. |
| Both empty | Books and bundle 1: link to your Payhip storefront. Coaching and bundle 2: open an email request. |
| `paypal` | A "PayPal" link appears under that product's button. Use a PayPal payment link (usually starts `https://www.paypal.com/ncp/payment/`) or a PayPal.Me link with the amount, for example `https://paypal.me/yourname/90CAD`. The host must be paypal.com or paypal.me, or the link is ignored. |
| `amazon` | An "Amazon" link appears under the button. Paste the full product page link. |
| `shopify` | A "Shopify" link appears under the button. Paste the full product page link. |

Anything that is not a valid key or an `https://` link is ignored, so a typo cannot break the page or send a buyer somewhere odd. Open the browser console (right-click, Inspect, Console) and a rejected link is named there.

Create one PayPal link per product, with that product's price fixed in CAD, so a buyer cannot change the amount.

## The audio bundle

Bundle 2 pairs the PDF ebook with the audiobook for $50. The audio is not released, so the button says **Notify me** and opens an email to you. Nothing can be bought.

When the audiobook is ready:

1. Create the bundle in Payhip: the Modern Money PDF plus the audiobook files, $50.
2. Paste its key into `'bundle-audio'`. The button becomes **Buy the bundle** and opens checkout.
3. Change the "Upcoming" badge and the sentence that says the bundle "opens when it is" released. Both are in `modern-money.html`, in the `bundle-audio` block.
4. Make the standalone audiobook card live the same way, or remove its "Not available yet" button.

Payhip has no dedicated pre-order feature. If you want to sell the bundle before the audio exists, Payhip documents a workaround (limit the number of sales and deliver the audio later). That is a promise to buyers and a refund question, so decide it first, and reword the page to say plainly what they get today.

The Notify me button and the FAQ answer "When can I get the audiobook?" promise that you will tell people when it is out. Keep a list of the people who write, or change the wording.

## Step 3: test before you announce

1. Open the page and press each buy button. Confirm the overlay shows the right product and price in CAD.
2. Buy one product yourself, using a 100% discount coupon or a small order you refund afterwards. Confirm the email arrives and the download opens.
3. Open bundle 1 (the money library) and confirm it delivers Modern Money and the three guides.
4. For each PayPal link, open it and check the amount, the currency (CAD) and your business name.
5. Press Notify me on bundle 2 and confirm the email opens addressed to you.

## PayPal hosted button (added Dec 7)
`assets/store-config.js` → `paypalHosted`: the client id and one hosted button per product. Modern Money ($39) is wired to button FH9DXHG7WVJCA and appears under the Payhip button. PayPal does not deliver the PDF: send the file yourself after each PayPal payment, or rely on Payhip for automatic delivery. The button shows only on a live connection (not in sandboxes that block paypal.com).
