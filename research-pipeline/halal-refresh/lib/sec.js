'use strict';
/* Small client for the SEC's free data API (data.sec.gov). The SEC asks every script to declare who it is in the User-Agent
 * header and to stay under 10 requests a second. This one waits 200 ms between requests and backs off when told to slow down. */

const pad10 = cik => String(cik).padStart(10, '0');
const sleep = ms => new Promise(r => setTimeout(r, ms));

class SecClient {
  constructor({ userAgent, fetchImpl, minIntervalMs = 200, retries = 4, backoffMs = 4000, log = () => {} }) {
    if (!userAgent || !/@/.test(userAgent)) throw new Error('The SEC wants a User-Agent that names a contact address.');
    this.ua = userAgent; this.fetch = fetchImpl || fetch; this.gap = minIntervalMs; this.retries = retries; this.backoff = backoffMs; this.log = log;
    this.last = 0; this.count = 0;
  }
  async getJson(url) {
    let lastErr;
    for (let attempt = 0; attempt <= this.retries; attempt++) {
      const wait = this.last + this.gap - Date.now();
      if (wait > 0) await sleep(wait);
      this.last = Date.now(); this.count++;
      let res;
      try { res = await this.fetch(url, { headers: { 'User-Agent': this.ua, 'Accept-Encoding': 'gzip, deflate', Accept: 'application/json' } }); }
      catch (e) { lastErr = e; await sleep(this.backoff * (attempt + 1)); continue; }
      if (res.ok) return res.json();
      lastErr = new Error('SEC answered ' + res.status + ' for ' + url);
      if ([403, 429, 500, 502, 503, 504].includes(res.status)) { await sleep(this.backoff * (attempt + 1)); continue; }
      break;
    }
    throw lastErr;
  }
  submissions(cik) { return this.getJson('https://data.sec.gov/submissions/CIK' + pad10(cik) + '.json'); }
  facts(cik) { return this.getJson('https://data.sec.gov/api/xbrl/companyfacts/CIK' + pad10(cik) + '.json'); }
}

/* The periodic reports in a submissions file, newest first. `forms` limits which kinds count. */
function periodicList(sub, forms) {
  const r = sub && sub.filings && sub.filings.recent;
  const out = [];
  if (!r || !r.form) return out;
  for (let i = 0; i < r.form.length; i++) {
    if (!forms.includes(r.form[i])) continue;
    out.push({ form: r.form[i], accession: r.accessionNumber[i], filed: r.filingDate[i], reportDate: r.reportDate[i], primaryDocument: r.primaryDocument[i] });
  }
  return out.sort((a, b) => (a.filed < b.filed ? 1 : a.filed > b.filed ? -1 : 0));
}
const latestPeriodic = (sub, forms) => periodicList(sub, forms)[0] || null;
const accNo = accession => accession.replace(/-/g, '');
const docUrl = (cik, f) => 'https://www.sec.gov/Archives/edgar/data/' + cik + '/' + accNo(f.accession) + '/' + f.primaryDocument;
const indexUrl = (cik, f) => 'https://www.sec.gov/Archives/edgar/data/' + cik + '/' + accNo(f.accession) + '/' + f.accession + '-index.htm';

module.exports = { SecClient, periodicList, latestPeriodic, pad10, docUrl, indexUrl, accNo };
