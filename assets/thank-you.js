/* thank-you.html: shown after Stripe Checkout. Asks the Worker whether the session was paid, then shows the download links
   (books) or the calendar link (coaching). Nothing is stored in the browser. Bookmark the page to get fresh links later. */
(() => {
  'use strict';
  const box = document.getElementById('ty'), title = document.getElementById('ty-title');
  if (!box) return;
  const api = (() => { try { const u = new URL(String((window.PAYMENTS_CONFIG || {}).api || '').trim()); return u.protocol === 'https:' ? u.origin : ''; } catch (e) { return ''; } })();
  const contact = (window.BOOKING_CONFIG || {}).email || 'awdahir@immigranteconomist.com';
  const sid = new URLSearchParams(location.search).get('session_id') || '';
  const mk = (tag, text, cls) => { const n = document.createElement(tag); if (text) n.textContent = text; if (cls) n.className = cls; return n; };
  const link = (text, href, cls, dl) => { const a = document.createElement('a'); a.className = cls || 'button'; a.textContent = text; a.href = href; if (dl) a.setAttribute('download', ''); else { a.target = '_blank'; a.rel = 'noopener noreferrer'; } return a; };
  const show = (heading, ...nodes) => { title.textContent = heading; box.textContent = ''; nodes.forEach((n) => box.append(n)); };
  const problem = (msg) => show('We could not confirm your order', mk('p', msg), mk('p', 'If you paid, your receipt email has everything you need, and I will fix any problem fast. Write to ' + contact + '.', 'bk-note'));

  // Payhip sends buyers here only if "redirect after purchase" is switched on in Payhip, with ?src=payhip on the address.
  // Payhip emails the download link itself, so this page only confirms and records the sale (once, and only with consent).
  if (new URLSearchParams(location.search).get('src') === 'payhip') {
    show('Thank you. Your purchase is complete.',
      mk('p', 'Payhip is emailing your receipt and download link now. It usually arrives within a few minutes. If you cannot find it, check your spam folder, then write to ' + contact + ' and I will send the file myself.'),
      mk('p', 'Save the file somewhere safe. The book is general education, not personal financial advice.', 'bk-note'));
    try { if (!sessionStorage.getItem('ie.purchase') && typeof window.IE_TRACK === 'function') { sessionStorage.setItem('ie.purchase', '1'); setTimeout(() => window.IE_TRACK('Purchase', { currency: 'CAD', content_type: 'product' }), 1500); } } catch (e) { /* ignore */ }
    box.focus({ preventScroll: true });
    return;
  }
  if (!api || !/^cs_(test|live)_[A-Za-z0-9]{10,200}$/.test(sid)) { problem('This page needs the link from your receipt, which includes your order reference.'); return; }

  let tries = 0;
  async function check() {
    let j;
    try {
      const r = await fetch(api + '/api/order?session_id=' + encodeURIComponent(sid), { headers: { Accept: 'application/json' } });
      j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'HTTP ' + r.status);
    } catch (e) { problem('The order service could not be reached just now. Refresh this page in a minute.'); return; }
    if (j.status === 'pending' && tries++ < 12) { show('Confirming your payment…', mk('p', 'Your bank is still confirming the payment. This page updates by itself.')); setTimeout(check, 3000); return; }
    if (j.status === 'expired') { problem('This checkout expired before payment went through. No money was taken.'); return; }
    if (j.status !== 'paid') { problem('The payment has not been confirmed yet. Refresh this page in a minute.'); return; }
    const sent = j.email ? mk('p', 'A confirmation went to ' + j.email + '. If it does not arrive, check your spam folder.', 'bk-note') : null;
    if (j.kind === 'coaching') {
      const nodes = [mk('p', 'Your coaching session (' + j.session + ') is paid, and I have your answers.')];
      if (j.scheduleUrl) { nodes.push(mk('h3', 'Pick a time')); const act = mk('div', '', 'bk-actions'); act.append(link('Pick a time', j.scheduleUrl)); nodes.push(act); }
      else nodes.push(mk('p', 'I will email you a few times to choose from within one business day.'));
      if (sent) nodes.push(sent);
      show('Thank you. Your session is booked.', ...nodes);
      return;
    }
    const act = mk('div', '', 'bk-actions');
    (j.items || []).forEach((it, i) => act.append(link('Download ' + it.name.replace(/\.pdf$/i, ''), it.url, i ? 'button secondary' : 'button', true)));
    const nodes = [mk('p', 'Your order of ' + j.product + ' is paid. Save the file' + ((j.items || []).length > 1 ? 's' : '') + ' somewhere safe.'), act,
      mk('p', 'These links work for 7 days. Bookmark this page and you can come back for fresh ones.', 'bk-note')];
    if (sent) nodes.push(sent);
    show('Thank you. Your download is ready.', ...nodes);
    box.focus({ preventScroll: true });
  }
  check();
})();
