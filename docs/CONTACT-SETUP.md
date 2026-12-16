# Contact form: how it works and how to switch it on

The About page (`about.html`, section "Write to me.") has a form with three boxes: name, email and message. When a visitor presses **Send message**, the text is emailed to awdahir@immigranteconomist.com and the visitor sees a thank-you on the page. Their own email app never opens. Press Reply in your inbox and the answer goes to the visitor, because the message carries their address as Reply-To.

The coaching questionnaire (`book-coaching.html`) uses the same mailer. Its answers arrive as one email with the subject "Coaching request from <name>" and the same Reply-To rule. See "The coaching questionnaire" below.

A static site cannot send email by itself, so the form hands each message to a small service. Until that service's address is set, the form stays hidden and the page shows the old plain "Ask me a question" email link. That way nobody ever meets a form that cannot send.

## The switch

`window.CONTACT_CONFIG.endpoint` in `assets/store-config.js`. Empty means hidden form. An address means live form. Then run `python3 scripts/stamp-assets.py` so browsers fetch the new file.

The form looks for a destination in this order:

1. `CONTACT_CONFIG.endpoint`: the Google script below (`https://script.google.com/macros/s/.../exec`), or a Formspree-style address (set `transport: 'json'`).
2. The Cloudflare Worker, when `PAYMENTS_CONFIG.api` is set for payments (it posts to `/api/question`; see `docs/CLOUDFLARE-SETUP.md`). The Worker accepts the form's `message` field.
3. The older `BOOKING_CONFIG.endpoint`, when its transport is not `sheet`.

## Option A: Google Apps Script (no new account, no cost)

The script is `docs/contact-mailer.gs`. It runs inside your Google account and sends the email as you through Gmail.

1. Open script.google.com and choose **New project**. Name it "Contact form mailer".
2. Delete the sample code, paste in all of `docs/contact-mailer.gs`, and press Save. Check the `OWNER` address on the first lines.
3. Choose **Deploy**, then **New deployment**. Under the gear, choose **Web app**. Set **Execute as: Me** and **Who has access: Anyone**. Choose **Deploy**.
4. Google asks you to authorize the script. It needs one permission: sending email as you. Review it and allow it. (If a "Google hasn't verified this app" notice shows, choose Advanced, then continue to the project. It is your own script.)
5. Copy the **Web app URL** (it ends in `/exec`) into `CONTACT_CONFIG.endpoint`.
6. Test: open the Web app URL in a browser. It should show `{"ok":true,...}`. Then send one message from the About page and check your inbox.

If you change the script later, choose **Deploy**, then **Manage deployments**, edit the deployment and pick **New version**. Saving alone does not update the live web app.

### Current setup

Live since December 15, 2026. The project is named "Contact form mailer" and sits in the site owner's personal Google account (not in this repository). It is deployed as a web app, Execute as the owner, Who has access: Anyone. Version 3 (December 15, 10:23 PM) added the "Coaching request from" subject for the questionnaire; earlier versions handled the About page form only. Its address never changed and is already in `CONTACT_CONFIG.endpoint`.

### The coaching questionnaire

`assets/booking.js` sends the answers to this mailer when all of these hold: `PAYMENTS_CONFIG.api` is empty (Stripe checkout, when switched on, takes over and sends the answers its own way), `BOOKING_CONFIG.endpoint` is empty (an older booking endpoint, when set, still wins), and `CONTACT_CONFIG.endpoint` is a `script.google.com` address with no other `transport`. The last button then reads "Send my answers". The request is a plain-text POST with `kind: "coaching"`, the client's name and email, and the full answers as the message. The client sees the thank-you, the pay buttons and the schedule link. If Google cannot be reached or refuses, the client sees the old email draft and copy button, with a line saying the inbox could not be reached. The same checks and limits as the About page apply (valid email, 3,000 characters, 20 per 10 minutes, repeated text ignored within an hour).

### Things to know

- **Spam folder.** The message is sent from your own Gmail to your own domain address, which can make a mail filter suspicious. In Gmail, search `subject:("Reader message from" OR "Coaching request from")`, open one, and choose **Filter messages like this**, then **Never send it to Spam**. Do this once for each subject, or paste both into one filter.
- **Limits.** A free Google account can send about 100 recipients a day through a script. The script accepts at most 20 messages per 10 minutes and ignores an identical message repeated within an hour. A visitor who hits the limit sees a plain "try again in a few minutes" message and their text stays in the box.
- **If sending fails**, the visitor's message stays in the box, and the page shows a "Copy my message" button and your address. Nothing is lost and no email app is forced open.
- **Where the address lives.** The web app URL is public by nature (it sits in the page's script). It can only do one thing: email you a message that passes the checks.
- **Changing where mail arrives.** Edit `OWNER` in the script and deploy a new version.

## Option B: Cloudflare Worker

If the payments Worker is deployed (`docs/CLOUDFLARE-SETUP.md`), it already has the `/api/question` route and emails you through Cloudflare Email Service. Leave `CONTACT_CONFIG.endpoint` empty and the form uses it. Be aware that `PAYMENTS_CONFIG.api` also switches every book button to Stripe Checkout, so use this option only when you want both.

## Option C: Formspree or a similar form service

Create a form that sends to your address, set `endpoint` to its URL and `transport` to `'json'`. The form sends `name`, `email`, `message`, plus `_replyto` and `_subject`.

## What the form checks

- Name, a valid email address and a message are all required. Problems show beside the box, and focus moves to it.
- A hidden field catches bots. If it is filled, the message is quietly dropped and the bot sees success.
- Messages are limited to 3,000 characters.
- A half-written message survives an accidental refresh in the same tab (it is kept in the browser's session storage and cleared after sending).

## Tests

- `node qa/test-contact-mailer.js` runs the Google script against stand-ins for Google's services.
- `cd worker && node test/worker.test.mjs` covers the Worker route.
- `qa/qa-about.js` drives the real page in a browser (hidden state, validation, success, failures, no email app).

Privacy: `privacy.html` says what happens to a message. Update it if you change the service.
