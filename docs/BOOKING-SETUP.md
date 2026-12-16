# Coaching bookings: how they work and how to switch them on

The questionnaire lives on `book-coaching.html`. The client picks a session, subjects, experience (brand new, 2 to 3 years, advanced) and education, enters name and email, then sees their payment and scheduling links.

A static site cannot store or email anything by itself. Settings in `assets/store-config.js` connect it:

0. **The contact mailer (live since December 15, 2026).** With `BOOKING_CONFIG.endpoint` empty and `CONTACT_CONFIG.endpoint` set to the Google script from `docs/CONTACT-SETUP.md`, each completed questionnaire is emailed to awdahir@immigranteconomist.com with the subject "Coaching request from <name>" and Reply-To set to the client. The last button reads "Send my answers". Nothing else to configure. If Google cannot be reached, the client gets the email draft and copy button instead. Sections 1 to 3 below are for tracking in a Sheet or Formspree, or for the payment links.
1. `BOOKING_CONFIG.endpoint`: where each completed questionnaire goes, instead of the mailer.
   - **Formspree (simplest).** Create a free form at formspree.io with awdahir@immigranteconomist.com as the recipient, paste its URL (`https://formspree.io/f/xxxx`). Every request lands in your inbox and in Formspree's submissions list, which you can export.
   - **Google Sheet (best for tracking).** Set `transport: 'sheet'` and paste a Google Apps Script web-app URL. The script below adds one row per booking and emails you.
2. `BOOKING_CONFIG.scheduleUrl`: a Cal.com, Calendly or Google appointment link. Optional.
3. Payment: paste links into `coaching-1h` and `coaching-2h` (`url` for Payhip or any checkout, `paypal` for a PayPal.Me link). The last screen shows a button with the price the client chose ("Pay $90 CAD for 1 hour" or "Pay $120 CAD for 2 hours") that opens that link in a new tab.

Live setup (December 2026): two Payhip coaching products, "Coaching session: 1 hour" ($90 CAD) and "Coaching session: 2 hours" ($120 CAD), both set to Unlisted so every client comes through the questionnaire and its disclosures. The `url` values are each plan's direct checkout link (Payhip, Products, the product, Pricing tab, "Copy URL"). Payhip adds sales tax at checkout where it applies, and the page says so. A plan's price cannot be edited in Payhip: to change it, add a new plan, delete the old one and paste the new checkout link here.

With neither the mailer nor an endpoint set, the answers go by an email draft with a copy button, and the page says so. With no payment link set, the page says a payment link will be emailed after the answers are read.

## Tracking bookings
- Requests: the Google Sheet (or Formspree list) is your booking log. Add a Status column and fill it by hand (requested, paid, scheduled, done).
- Payments: Payhip or PayPal dashboards and the receipts they email you.
- Scheduled sessions: your calendar tool.
A built-in admin screen would need a server and a login. The Sheet gives you the same view with no extra hosting.

## Google Apps Script (paste into script.google.com, Deploy as web app, access: Anyone)
```js
function doPost(e) {
  var d = JSON.parse(e.postData.contents);
  var sh = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
  if (sh.getLastRow() === 0) sh.appendRow(['Received','Name','Email','Session','Subjects','Goal','Experience','Education','Times','Status']);
  sh.appendRow([new Date(), d.name, d.email, d.session, d.subjects, d.goal, d.experience, d.education, d.times, 'Requested']);
  MailApp.sendEmail('awdahir@immigranteconomist.com', 'Coaching booking: ' + d.name + ', ' + d.session,
    'Session: ' + d.session + '\nSubjects: ' + d.subjects + '\nGoal: ' + d.goal + '\nExperience: ' + d.experience +
    '\nEducation: ' + d.education + '\nName: ' + d.name + '\nEmail: ' + d.email + '\nTimes: ' + d.times);
  return ContentService.createTextOutput('ok');
}
```
Create the script from the Sheet (Extensions, Apps Script) so it is bound to it.
