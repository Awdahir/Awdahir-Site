# Coaching bookings: how they work and how to switch them on

The questionnaire lives on `book-coaching.html`. The client picks a session, subjects, experience (brand new, 2 to 3 years, advanced) and education, enters name and email, then sees their payment and scheduling links.

A static site cannot store or email anything by itself. Two settings in `assets/store-config.js` connect it:

1. `BOOKING_CONFIG.endpoint`: where each completed questionnaire goes.
   - **Formspree (simplest).** Create a free form at formspree.io with awdahir@immigranteconomist.com as the recipient, paste its URL (`https://formspree.io/f/xxxx`). Every request lands in your inbox and in Formspree's submissions list, which you can export.
   - **Google Sheet (best for tracking).** Set `transport: 'sheet'` and paste a Google Apps Script web-app URL. The script below adds one row per booking and emails you.
2. `BOOKING_CONFIG.scheduleUrl`: a Cal.com, Calendly or Google appointment link. Optional.
3. Payment: paste links into `coaching-1h` and `coaching-2h` (`url` for Payhip or any checkout, `paypal` for a PayPal.Me link).

Until the endpoint is set, the page falls back to an email draft with a copy button and says so.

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
