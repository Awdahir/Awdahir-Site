/* Shared QA fixtures for the store tests. */
const PRODUCTS = {
  'money-reset':         { name: 'The Awdahir Money Reset',   label: 'Buy now' },
  'debt-free-blueprint': { name: 'Debt-Free Blueprint',       label: 'Buy now' },
  'investing-basics':    { name: 'Investing Basics Workbook', label: 'Buy now' },
  'trading-system-architecture': { name: 'Trading System Architecture',   label: 'Buy now' },
  'fomo':                { name: 'FOMO',                      label: 'Buy now' },
  'path-to-success':     { name: 'The Path to Success in Trading', label: 'Buy now' },
  'psychology-of-trading': { name: 'The Psychology of Trading', label: 'Buy now' },
  'bundle':              { name: 'The money library',         label: 'Buy the bundle' }
};

/*
  modern-money.html shows a disabled "Not available yet" button for each product whose PDF is not for sale yet. It is plain HTML
  on purpose, so it is true without JavaScript. Switching a product on is an edit to that page.
  Several tests exercise assets/store.js for every product, so they load the page as it will look once all products are on: each
  disabled button is swapped for its buy link before the page reaches the browser. `target` is a Playwright page or context.
*/
async function enableAllProducts(target) {
  await target.route('**/modern-money.html', async (route) => {
    const res = await route.fetch();
    let html = await res.text();
    for (const [id, p] of Object.entries(PRODUCTS)) {
      const escaped = p.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp('<button class="button st-disabled"[^>]*aria-label="' + escaped + ' is not available yet">Not available yet</button>');
      html = html.replace(re, '<a class="button st-buy-btn" data-buy="' + id + '" data-name="' + p.name + '" data-live-label="' + p.label + '" href="https://payhip.com/ImmigrantEconomist" target="_blank" rel="noopener noreferrer" aria-label="Buy ' + p.name + '">Buy on Payhip</a>');
    }
    await route.fulfill({ status: res.status(), contentType: 'text/html; charset=utf-8', body: html });
  });
}

module.exports = { enableAllProducts, PRODUCTS };
