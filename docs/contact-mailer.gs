/**
 * An Immigrant Economist: contact form mailer (Google Apps Script).
 *
 * The About page form and the coaching questionnaire post name, email and message here. This script emails them to
 * the owner, with Reply-To set to the visitor, so pressing Reply in Gmail answers the reader.
 * The coaching questionnaire sends kind "coaching", which only changes the subject line to "Coaching request from ...".
 * Setup and testing: docs/CONTACT-SETUP.md. Local test: node qa/test-contact-mailer.js
 *
 * Deploy as a web app: Execute as "Me", Who has access "Anyone".
 */

var OWNER = 'awdahir@immigranteconomist.com';   // where the messages arrive
var SENDER_NAME = 'An Immigrant Economist website';
var MAX_PER_WINDOW = 20;                        // messages accepted per 10 minutes, all visitors together
var WINDOW_MS = 10 * 60 * 1000;
var EMAIL_RE = /^[^\s@,;<>()\[\]\\":]+@[^\s@,;<>()\[\]\\":]+\.[^\s@,;<>()\[\]\\":]{2,}$/;

function clip_(v, n) { return String(v == null ? '' : v).replace(/\u0000/g, '').trim().slice(0, n); }
function oneLine_(v, n) { return clip_(v, n).replace(/[\r\n\u2028\u2029]+/g, ' '); }
function esc_(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function reply_(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }

// Opening the web app address in a browser shows this, so you can tell it is deployed.
function doGet() { return reply_({ ok: true, service: 'An Immigrant Economist contact form' }); }

function doPost(e) {
  try {
    var raw = e && e.postData && e.postData.contents ? String(e.postData.contents) : '';
    if (raw.length > 16000) return reply_({ ok: false, error: 'That message is too long.' });
    var b;
    try { b = JSON.parse(raw); } catch (x) { return reply_({ ok: false, error: 'Send JSON.' }); }
    if (!b || typeof b !== 'object') return reply_({ ok: false, error: 'Send JSON.' });

    if (clip_(b.website, 50)) return reply_({ ok: true });   // hidden field: only bots fill it in

    var name = oneLine_(b.name, 120), email = oneLine_(b.email, 200), message = clip_(b.message, 3000);
    if (!name) return reply_({ ok: false, error: 'Enter your name.' });
    if (!EMAIL_RE.test(email)) return reply_({ ok: false, error: 'Enter a valid email address so I can reply.' });
    if (!message) return reply_({ ok: false, error: 'Write your message first.' });

    // A brake, not a wall: at most MAX_PER_WINDOW messages per 10 minutes, and a repeat of the same message within an hour is ignored.
    var cache = CacheService.getScriptCache();
    var slot = 'w' + Math.floor(Date.now() / WINDOW_MS);
    var count = Number(cache.get(slot) || 0);
    if (count >= MAX_PER_WINDOW) return reply_({ ok: false, error: 'Too many messages are coming in right now. Please try again in a few minutes.' });
    var key = 'd' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, email.toLowerCase() + '\n' + message));
    if (cache.get(key)) return reply_({ ok: true });

    var coaching = oneLine_(b.kind, 20) === 'coaching';
    var page = oneLine_(b.page, 200), sent = oneLine_(b.submitted, 40);
    var text = 'From: ' + name + ' <' + email + '>\n' + (page ? 'Page: ' + page + '\n' : '') + (sent ? 'Sent: ' + sent + '\n' : '') + '\n' + message + '\n\n' + 'Press Reply to answer ' + name + '.';
    var html = '<p><strong>' + (coaching ? 'Coaching request' : 'Reader message') + '</strong></p>'
      + '<p>From: ' + esc_(name) + ' &lt;' + esc_(email) + '&gt;<br>' + (page ? 'Page: ' + esc_(page) + '<br>' : '') + (sent ? 'Sent: ' + esc_(sent) : '') + '</p>'
      + '<p style="white-space:pre-wrap">' + esc_(message) + '</p>'
      + '<p style="color:#667">Press Reply to answer ' + esc_(name) + '.</p>';

    MailApp.sendEmail({ to: OWNER, subject: (coaching ? 'Coaching request from ' : 'Reader message from ') + name, body: text, htmlBody: html, replyTo: email, name: SENDER_NAME });

    cache.put(slot, String(count + 1), 700);
    cache.put(key, '1', 3600);
    return reply_({ ok: true });
  } catch (err) {
    return reply_({ ok: false, error: 'The message could not be sent just now.' });
  }
}
