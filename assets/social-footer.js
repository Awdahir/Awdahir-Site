/* Single source of truth for public social links.
   Add a profile only after its real URL is verified. Empty values never render.
   Verified Dec 2026: X, Substack and Payhip were each opened and confirmed as this author's own pages.
   X is @ModernMoney_AA (changed 17 Dec 2026). The earlier @immigrantecnmst and @Awdahir31 addresses return 404 and do not redirect.
   Patreon is left out until the new account exists. */
window.IMMIGRANT_ECONOMIST_SOCIAL = Object.freeze({
  email: 'mailto:awdahir@immigranteconomist.com',
  payhip: 'https://payhip.com/ImmigrantEconomist',
  substack: 'https://immigranteconomist.substack.com',
  x: 'https://x.com/ModernMoney_AA',
  linkedin: '',
  instagram: '',
  tiktok: '',
  youtube: ''
});
