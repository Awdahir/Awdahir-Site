# Stripe and Cloudflare setup: payment, download and email

What you are building: a visitor clicks Buy, pays on Stripe in Canadian dollars, and lands on a page with their download. The same payment emails them the download link and emails you the sale. Coaching clients answer the questionnaire, pay, then get your calendar link, and you get every answer by email.

Everything runs in one small program (the Worker) that lives in the `worker/` folder of your website repo. You do not install anything. Cloudflare reads the folder from GitHub and runs it.

Work in Stripe **test mode** until Part 9. Test mode moves no real money.

## What it costs

| Item | Cost |
|---|---|
| Cloudflare Workers Free plan | Free. Enough to take payments and show the download on screen. |
| Workers Paid plan | US$5 a month. Needed so the Worker can email **buyers**. On Free it can only email addresses you have verified (you). |
| R2 storage for the PDFs | Free up to 10 GB. Cloudflare asks for a card on file. |
| Stripe | Their normal card fee. Currency is CAD, so no conversion fee. |

## Before you start: check two things

1. **Is immigranteconomist.com on Cloudflare?** In the Cloudflare dashboard, open **Websites** (or **Domains**). If the domain is listed and says Active, you are set. If it is not there, tell me. Cloudflare email needs the domain's DNS on Cloudflare. Without it we send email through Resend instead, which is a small change.
2. **Does awdahir@immigranteconomist.com receive mail?** Sale and booking emails go there.

## Part 1. Make the private storage (R2)

1. In Cloudflare, left menu, open **R2 Object Storage**. Add a payment card if it asks.
2. Select **Create bucket**. Name it exactly `ie-books`. Leave the location on Automatic. Select **Create bucket**.
3. Open the bucket, select **Objects**, then **Upload**. Upload your four PDFs, renamed to exactly these names:
   - `modern-money.pdf`
   - `money-reset.pdf`
   - `debt-free-blueprint.pdf`
   - `investing-basics.pdf`
4. Leave the bucket private. Do not turn on "Public access" or the r2.dev address. Buyers get expiring links, never the file itself.

You can start with `modern-money.pdf` alone. Checkout refuses any product whose PDF is not in the bucket, so nobody is charged for a file that cannot be delivered. Add the other three when they are ready.

You should see four files in the bucket.

## Part 2. Put the Worker on Cloudflare

The `worker/` folder is already in your GitHub repo (`Awdahir/Awdahir-Site`).

1. In Cloudflare, open **Workers & Pages**, select **Create application**, then **Import a repository** (Git).
2. Connect your GitHub account and choose the `Awdahir-Site` repository.
3. Set the project name to exactly `ie-payments`.
4. Set **Root directory** to `worker`. Leave the build command empty. Leave the deploy command as `npx wrangler deploy`. Production branch: `main`.
5. If you see **Build watch paths**, set the include path to `worker/*`, so your market-data updates do not trigger rebuilds.
6. Select **Save and deploy**.

When the build finishes you get an address like `https://ie-payments.yourname.workers.dev`. Copy it. This is your **Worker address**.

If the build fails, copy the error text to me. The usual causes are a bucket name that is not `ie-books`, or the Email setting in Part 6.

## Part 3. Add the secrets

Secrets live only in Cloudflare. Never paste a key into this chat, a file, or GitHub.

In Cloudflare open your `ie-payments` Worker, then **Settings**, then **Variables and Secrets**, then **Add**. Set each type to **Secret**.

1. `STRIPE_SECRET_KEY`: in Stripe (test mode), open **Developers**, then **API keys**, then reveal the **Secret key** (starts with `sk_test_`). Paste it here.
2. `LINK_SECRET`: any long random text of 40 or more characters. Use your password manager's generator. Nobody needs to see it again.

Select **Deploy** if Cloudflare offers it.

## Part 4. Add the Stripe webhook

The webhook is how Stripe tells your Worker that a payment worked.

1. In Stripe (test mode), open **Developers**, then **Webhooks**, then **Add endpoint** (some accounts call it **Add destination**, then choose **Webhook endpoint**).
2. Endpoint URL: your Worker address followed by `/api/stripe-webhook`, for example `https://ie-payments.yourname.workers.dev/api/stripe-webhook`.
3. Select these two events: `checkout.session.completed` and `checkout.session.async_payment_succeeded`.
4. Save. Open the endpoint and reveal the **Signing secret** (starts with `whsec_`).
5. Back in Cloudflare, add a secret named `STRIPE_WEBHOOK_SECRET` with that value.

## Part 5. Check the setup

Open `YOUR-WORKER-ADDRESS/api/health` in your browser. You should see:

`stripeKey: true, stripeMode: "test", webhookSecret: true, linkSecret: true, storage: true`

`email` and `calendarLink` may still say false. That is fine for now. Anything that says false is the thing to fix. Send me the page text if you are unsure.

## Part 6. Turn on email

1. In Cloudflare open **Compute**, then **Email Service**, then **Email Sending**, then **Onboard Domain**. Pick `immigranteconomist.com`. Cloudflare adds its own email records. Wait 5 to 15 minutes.
2. To email buyers, switch the account to the **Workers Paid** plan (US$5 a month): **Workers & Pages**, then **Plans**.
3. Open `/api/health` again. `email` should say true.

Emails come from `orders@immigranteconomist.com`. That address does not need a mailbox. When a buyer replies, the reply goes to your real address.

If you would rather use Resend, tell me. You add one more secret (`RESEND_API_KEY`) and verify the domain in Resend.

## Part 7. Your calendar link

Coaching clients get this link after they pay. Use a free scheduler: Google Calendar (appointment schedule), Cal.com or Calendly. Make a 1 hour and a 2 hour booking page, or one page that lets the client pick the length. Send me the link and I add it to the Worker file.

## Part 8. Connect the website

Send me your Worker address. I put it in one line of `assets/store-config.js` (`PAYMENTS_CONFIG.api`) and push. From then on:

- every book and bundle button opens Stripe Checkout
- the coaching questionnaire ends in Stripe Checkout
- the About page contact form emails you through the Worker (unless `CONTACT_CONFIG.endpoint` is set, which takes priority; see `docs/CONTACT-SETUP.md`)

**Test it with Stripe's test card:** number `4242 4242 4242 4242`, any future date, any 3 digit code, any postal code.

1. Buy Modern Money. You should land on a page with a Download button, receive a download email, and you should receive a "Sale" email.
2. Book a 1 hour coaching session with your own second email address. You should receive every answer, and the client address should receive your calendar link.
3. Send yourself a question from the About page.
4. In Stripe, open **Payments**. Both test payments should be there.

## Part 9. Go live

1. Finish Stripe's account activation (business details and bank account) if it is not done.
2. In Stripe, switch off test mode. Copy the **live** Secret key. In Cloudflare, replace `STRIPE_SECRET_KEY` with it.
3. In Stripe live mode, add the same webhook again (Part 4). Replace `STRIPE_WEBHOOK_SECRET` in Cloudflare with the new live signing secret.
4. Open `/api/health`. `stripeMode` should say `live`.
5. Make one real purchase of the cheapest product, check everything arrives, then refund yourself in Stripe.
6. Decide what happens to Payhip. The buttons stop using it once the Worker address is set. The PayPal button cannot deliver PDFs, so tell me whether to keep or remove it.

Tell me if you charge GST or HST. Stripe can add it at checkout.

## Where things are

| What | Where |
|---|---|
| Prices and what each product includes | `worker/src/worker.js`, top of the file (`CATALOG`). Keep equal to the prices on the Book page. |
| Booking answers and payment status | Cloudflare R2, bucket `ie-books`, folder `bookings/`. You also get each one by email. |
| Order records | R2, folder `orders/` |
| Payments, refunds, receipts | Stripe dashboard |
| Download links | Valid 7 days. A buyer can reopen their order page for a fresh link. |

## If something goes wrong

| Symptom | Check |
|---|---|
| Buy button says "Checkout could not open" | `/api/health`: is `stripeKey` true? Is the Worker address in `store-config.js` exactly right, with no slash at the end? |
| Payment works but no emails | `/api/health` `email` false. Finish Part 6. The download page still works. |
| Payment works but the webhook did not run | Stripe, Developers, Webhooks, your endpoint, **Event deliveries**. A red 400 usually means the wrong `STRIPE_WEBHOOK_SECRET` (test and live have different ones). |
| Download link says "not available yet" | The PDF is missing or misnamed in R2. Use the four exact names in Part 1. |
| Download link says "expired" | Open the order page from the receipt email for a fresh link. |
