(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

  const menuButton = $('[data-menu-toggle]');
  const primaryNav = $('[data-primary-nav]');
  const dropdown = $('[data-dropdown]');
  const dropdownButton = dropdown ? $('[data-dropdown-toggle]', dropdown) : null;

  function setMenu(open) {
    if (!menuButton || !primaryNav) return;
    primaryNav.dataset.open = String(open);
    menuButton.setAttribute('aria-expanded', String(open));
    menuButton.setAttribute('aria-label', open ? 'Close navigation menu' : 'Open navigation menu');
    const label = $('[data-menu-label]', menuButton);
    if (label) label.textContent = open ? 'Close' : 'Menu';
    if (!open && dropdown) setDropdown(false);
  }

  function setDropdown(open, focusFirst = false) {
    if (!dropdown || !dropdownButton) return;
    dropdown.dataset.open = String(open);
    dropdownButton.setAttribute('aria-expanded', String(open));
    if (open && focusFirst) {
      const first = $('a', dropdown);
      if (first) requestAnimationFrame(() => requestAnimationFrame(() => first.focus({ preventScroll: true })));
    }
  }

  if (menuButton && primaryNav) {
    menuButton.addEventListener('click', () => setMenu(primaryNav.dataset.open !== 'true'));
  }

  if (dropdown && dropdownButton) {
    dropdownButton.addEventListener('click', () => setDropdown(dropdown.dataset.open !== 'true'));
    dropdownButton.addEventListener('keydown', event => {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setDropdown(true, true);
      }
    });
    dropdown.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        setDropdown(false);
        dropdownButton.focus();
      }
    });
    dropdown.addEventListener('focusout', event => {
      if (!dropdown.contains(event.relatedTarget)) setDropdown(false);
    });
    dropdown.addEventListener('mouseenter', () => {
      if (window.matchMedia('(min-width: 901px)').matches) setDropdown(true);
    });
    dropdown.addEventListener('mouseleave', () => {
      if (window.matchMedia('(min-width: 901px)').matches && !dropdown.contains(document.activeElement)) setDropdown(false);
    });
  }

  document.addEventListener('click', event => {
    if (dropdown && !dropdown.contains(event.target)) setDropdown(false);
    if (primaryNav && menuButton && primaryNav.dataset.open === 'true' && !primaryNav.contains(event.target) && !menuButton.contains(event.target)) setMenu(false);
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && primaryNav && primaryNav.dataset.open === 'true') {
      setMenu(false);
      if (menuButton) menuButton.focus();
    }
  });

  window.addEventListener('resize', () => {
    if (window.innerWidth > 900 && primaryNav) setMenu(false);
  });

  $$('[data-tabs]').forEach(tablist => {
    const tabs = $$('[role="tab"]', tablist);
    function activate(tab, moveFocus = false) {
      tabs.forEach(item => {
        const selected = item === tab;
        item.setAttribute('aria-selected', String(selected));
        item.tabIndex = selected ? 0 : -1;
        const panel = document.getElementById(item.getAttribute('aria-controls'));
        if (panel) panel.hidden = !selected;
      });
      if (moveFocus) tab.focus();
    }
    tabs.forEach((tab, index) => {
      tab.addEventListener('click', () => activate(tab));
      tab.addEventListener('keydown', event => {
        let next = null;
        if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
        if (event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
        if (event.key === 'Home') next = 0;
        if (event.key === 'End') next = tabs.length - 1;
        if (next !== null) {
          event.preventDefault();
          activate(tabs[next], true);
        }
      });
    });
  });

  $$('[data-topic-ribbon]').forEach(ribbon => {
    const button = $('[data-topic-toggle]', ribbon);
    if (!button) return;
    button.addEventListener('click', () => {
      const paused = ribbon.classList.toggle('is-paused');
      button.setAttribute('aria-pressed', String(paused));
      button.textContent = paused ? 'Play topics' : 'Pause topics';
    });
  });

  const revealItems = $$('.reveal');
  if ('IntersectionObserver' in window && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          observer.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
    revealItems.forEach(item => observer.observe(item));
  } else {
    revealItems.forEach(item => item.classList.add('visible'));
  }

  const icons = {
    email: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="1"/><path d="m3 7 9 6 9-6"/></svg>',
    payhip: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M3.8 8h16.4l-1.4 12.6H5.2L3.8 8Z"/><path d="M8.2 8V6.6a3.8 3.8 0 0 1 7.6 0V8"/></svg>',
    substack: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M22.54 8.24H1.46V5.4h21.08v2.84ZM1.46 10.81V24L12 18.11 22.54 24V10.81H1.46ZM22.54 0H1.46v2.84h21.08V0Z"/></svg>',
    linkedin: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M5.2 7.9H2.1V21h3.1V7.9ZM3.65 3A1.85 1.85 0 1 0 3.65 6.7 1.85 1.85 0 0 0 3.65 3ZM21.9 13.6c0-3.95-2.1-5.8-4.92-5.8-2.27 0-3.28 1.25-3.85 2.12V7.9H10V21h3.13v-7.2c0-1.9.36-3.74 2.72-3.74 2.32 0 2.35 2.17 2.35 3.86V21h3.7v-7.4Z"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.9 2H22l-6.77 7.74L23.2 22h-6.24l-4.89-6.39L6.48 22H3.35l7.24-8.28L2.97 2h6.4l4.42 5.84L18.9 2Zm-1.1 17.84h1.73L8.46 4.05H6.6L17.8 19.84Z"/></svg>',
    instagram: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.4" cy="6.6" r=".8" fill="currentColor" stroke="none"/></svg>',
    tiktok: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M15.7 2c.35 2.13 1.6 3.43 3.8 3.58v3.14a8.7 8.7 0 0 1-3.73-1.05v6.5a6.35 6.35 0 1 1-6.34-6.35c.35 0 .7.03 1.03.1v3.25a3.2 3.2 0 1 0 2.23 3.05V2h3.01Z"/></svg>',
    youtube: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M23.5 6.2a3 3 0 0 0-2.12-2.13C19.5 3.58 12 3.58 12 3.58s-7.5 0-9.38.5A3 3 0 0 0 .5 6.2 31.3 31.3 0 0 0 0 12a31.3 31.3 0 0 0 .5 5.8 3 3 0 0 0 2.12 2.13c1.88.5 9.38.5 9.38.5s7.5 0 9.38-.5a3 3 0 0 0 2.12-2.13A31.3 31.3 0 0 0 24 12a31.3 31.3 0 0 0-.5-5.8ZM9.6 15.6V8.4L15.83 12 9.6 15.6Z"/></svg>'
  };
  const labels = { email: 'Email Immigrant Economist', payhip: 'Payhip store', substack: 'Substack', x: 'X', linkedin: 'LinkedIn', instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube' };
  $$('[data-social-links]').forEach(container => {
    const config = window.IMMIGRANT_ECONOMIST_SOCIAL || {};
    container.innerHTML = '';
    Object.keys(labels).forEach(key => {
      const url = typeof config[key] === 'string' ? config[key].trim() : '';
      if (!url || !icons[key]) return;
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('aria-label', labels[key]);
      link.title = labels[key];
      if (!url.startsWith('mailto:')) {
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
      }
      link.innerHTML = icons[key];
      container.appendChild(link);
    });
  });

  // Footer copyright runs from the start year in data-start to the current year,
  // so the range grows on its own every January. Before the start year it shows the start year alone.
  $$('[data-copyright-years]').forEach(node => {
    const now = new Date().getFullYear();
    const start = parseInt(node.getAttribute('data-start'), 10) || now;
    node.textContent = now > start ? start + '\u2013' + now : String(start);
  });
})();
