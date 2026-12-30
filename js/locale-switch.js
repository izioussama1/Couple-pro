(function () {
  // Why: switching language through the ClientRouter swaps <main>, which used
  // to feel like a page restart: scroll jumped to the top and every reveal
  // animation replayed. This script marks a same-page locale switch so
  // lenis.js restores the reading position and motion.js skips the entrance
  // animation. Loaded once (no data-astro-rerun) so listeners survive swaps.
  if (window.__coupleProdLocaleSwitchBooted) return;
  window.__coupleProdLocaleSwitchBooted = true;

  var SWITCH_KEY = '__coupleProdLocaleSwitch';
  var STALE_AFTER_MS = 5000;
  var clearTimer = 0;

  function getState() {
    return window[SWITCH_KEY] || null;
  }

  function setState(state) {
    window[SWITCH_KEY] = state;
  }

  function closestLocaleLink(target) {
    return target && typeof target.closest === 'function'
      ? target.closest('a[data-locale-link]')
      : null;
  }

  function captureAnchor() {
    var y = window.scrollY || window.pageYOffset || 0;
    var best = null;
    var sections = document.querySelectorAll('[data-motion-section][id], footer[id]');
    sections.forEach(function (section) {
      var rect = section.getBoundingClientRect();
      var top = rect.top + y;
      if (top <= y + 4 && top + rect.height > y) {
        best = { id: section.id, offset: y - top };
      }
    });
    return { y: y, id: best ? best.id : null, offset: best ? best.offset : 0 };
  }

  // Fallback for reduced motion / pages where Lenis is not running.
  function restoreScrollFallback(anchor) {
    var y = anchor && typeof anchor.y === 'number' ? anchor.y : 0;
    if (anchor && anchor.id) {
      var element = document.getElementById(anchor.id);
      if (element) {
        y = element.getBoundingClientRect().top + window.scrollY + (anchor.offset || 0);
      }
    }
    var maxY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    window.scrollTo({ top: Math.min(Math.max(0, y), maxY), left: 0, behavior: 'instant' });
  }

  document.addEventListener('click', function (event) {
    var link = closestLocaleLink(event.target);
    if (!link) {
      setState(null);
      return;
    }
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (link.target && link.target !== '_self') return;

    setState(link.hasAttribute('data-locale-same-page')
      ? {
          at: Date.now(),
          anchor: captureAnchor(),
          locale: link.getAttribute('data-locale') || '',
        }
      : null);
  }, true);

  // Keyboard activation (Enter) also fires click, so no extra key handler is needed.
  document.addEventListener('astro:before-preparation', function () {
    var state = getState();
    if (state && Date.now() - state.at > STALE_AFTER_MS) setState(null);
  });

  document.addEventListener('astro:after-swap', function () {
    var state = getState();
    if (!state) return;

    var root = document.documentElement;
    root.setAttribute('data-locale-switching', '');
    // lenis.js handles scroll ownership when Lenis is active; this covers the rest.
    if (!window.__lenis && state.anchor) restoreScrollFallback(state.anchor);

    if (clearTimer) clearTimeout(clearTimer);
    clearTimer = setTimeout(function () {
      root.removeAttribute('data-locale-switching');
      setState(null);
      clearTimer = 0;
    }, 450);
  });
})();
