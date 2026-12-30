(function () {
  // Why: videos page shows Instagram-story style vertical clips. They autoplay
  // muted only while visible (saves bandwidth/battery), loop forever, and the
  // overlay buttons let visitors pause or turn sound on for one clip.
  // The homepage "Our work" section uses the same idea for its reels strip
  // ([data-reel-video]): muted, looping, and only playing while on screen.
  // Loaded with data-astro-rerun, so clean up the observer from the previous page.
  if (window.__coupleProdVideosCleanup) {
    window.__coupleProdVideosCleanup();
    window.__coupleProdVideosCleanup = null;
  }

  var cleanups = [];

  function safePlay(video) {
    var promise;
    try {
      promise = video.play();
    } catch (error) {
      return;
    }
    if (promise && typeof promise.catch === 'function') {
      promise.catch(function () {});
    }
  }

  // ---------------------------------------------------------------------
  // /videos/ — full grid with sound and play/pause controls
  // ---------------------------------------------------------------------
  function initStories() {
    var root = document.querySelector('[data-videos-page]');
    if (!root) return null;

    var videos = Array.prototype.slice.call(root.querySelectorAll('[data-story-video]'));
    if (videos.length === 0) return null;

    function cardOf(video) {
      return video.closest('[data-story-card]');
    }

    function setLabel(btn, key, value) {
      if (btn && value) btn.setAttribute(key, value);
    }

    function syncSound(video) {
      var card = cardOf(video);
      if (!card) return;
      var btn = card.querySelector('[data-story-sound]');
      if (!btn) return;
      var muted = video.muted;
      card.setAttribute('data-muted', muted ? 'true' : 'false');
      btn.setAttribute('aria-pressed', muted ? 'false' : 'true');
      setLabel(btn, 'aria-label', muted ? btn.getAttribute('data-label-muted') : btn.getAttribute('data-label-unmuted'));
      toggleIcon(btn, 'muted', muted);
      toggleIcon(btn, 'sound', !muted);
    }

    function toggleIcon(btn, name, visible) {
      var icon = btn.querySelector('[data-icon="' + name + '"]');
      if (!icon) return;
      if (visible) icon.removeAttribute('data-hidden');
      else icon.setAttribute('data-hidden', '');
    }

    function syncPlay(video) {
      var card = cardOf(video);
      if (!card) return;
      var btn = card.querySelector('[data-story-play]');
      if (!btn) return;
      var paused = video.paused;
      setLabel(btn, 'aria-label', paused ? btn.getAttribute('data-label-play') : btn.getAttribute('data-label-pause'));
      toggleIcon(btn, 'play', paused);
      toggleIcon(btn, 'pause', !paused);
    }

    function playStory(video) {
      var promise;
      try {
        promise = video.play();
      } catch (error) {
        syncPlay(video);
        return;
      }
      if (promise && typeof promise.catch === 'function') {
        promise.catch(function () {
          // Autoplay can be blocked (e.g. data saver); keep the pause button in sync.
          syncPlay(video);
        });
      }
    }

    function prepare(video) {
      // Properties as well as attributes: some browsers ignore the muted attribute
      // for autoplay policy checks unless the property is true before play().
      video.muted = true;
      video.defaultMuted = true;
      video.loop = true;
      video.playsInline = true;
      // Assign the URL only now: a src parsed by the client router during a swap
      // is rejected by Chromium's media URL safety check.
      var src = video.getAttribute('data-src');
      if (src && video.getAttribute('src') !== src) video.src = src;
      syncSound(video);
      syncPlay(video);
    }

    videos.forEach(prepare);

    // Media events do not bubble, but they can be captured on the section.
    function onMediaEvent(event) {
      var video = event.target;
      if (!video || !video.matches || !video.matches('[data-story-video]')) return;
      if (event.type === 'volumechange') {
        syncSound(video);
        return;
      }
      if (event.type === 'play') {
        // Off-screen stories stay paused even if the browser autoplays them.
        var card = cardOf(video);
        if (card && card.getAttribute('data-inview') === 'false') {
          video.pause();
          return;
        }
      }
      syncPlay(video);
    }

    root.addEventListener('play', onMediaEvent, true);
    root.addEventListener('pause', onMediaEvent, true);
    root.addEventListener('volumechange', onMediaEvent, true);

    function onClick(event) {
      var target = event.target;
      if (!target || typeof target.closest !== 'function') return;

      var soundBtn = target.closest('[data-story-sound]');
      if (soundBtn) {
        var soundCard = soundBtn.closest('[data-story-card]');
        var soundVideo = soundCard && soundCard.querySelector('[data-story-video]');
        if (!soundVideo) return;
        var willUnmute = soundVideo.muted;
        // Only one clip plays sound at a time.
        videos.forEach(function (other) {
          if (other !== soundVideo && !other.muted) other.muted = true;
        });
        soundVideo.muted = !willUnmute;
        if (willUnmute && soundVideo.paused) playStory(soundVideo);
        syncSound(soundVideo);
        return;
      }

      var playBtn = target.closest('[data-story-play]');
      var videoTarget = target.closest('[data-story-video]');
      if (!playBtn && !videoTarget) return;

      var video = videoTarget || playBtn.closest('[data-story-card]').querySelector('[data-story-video]');
      if (!video) return;
      if (video.paused) playStory(video);
      else video.pause();
    }

    root.addEventListener('click', onClick);

    if ('IntersectionObserver' in window) {
      var observer = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          var video = entry.target;
          var card = cardOf(video);
          if (card) card.setAttribute('data-inview', entry.isIntersecting ? 'true' : 'false');
          if (entry.isIntersecting) {
            playStory(video);
          } else if (!video.paused) {
            video.pause();
          }
        });
      }, { threshold: 0.35 });

      videos.forEach(function (video) { observer.observe(video); });
      return function () { observer.disconnect(); };
    }

    videos.forEach(playStory);
    return null;
  }

  // ---------------------------------------------------------------------
  // Homepage "Our work" — muted looping reels that play only when visible
  // ---------------------------------------------------------------------
  function initReels() {
    var reels = Array.prototype.slice.call(document.querySelectorAll('[data-reel-video]'));
    if (reels.length === 0) return null;

    var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    reels.forEach(function (video) {
      // Properties as well as attributes: some browsers ignore the muted
      // attribute for autoplay checks unless the property is true before play().
      video.muted = true;
      video.defaultMuted = true;
      video.loop = true;
      video.playsInline = true;
      // Assign the URL only now: a src parsed by the client router during a swap
      // is rejected by Chromium's media URL safety check.
      var src = video.getAttribute('data-src');
      if (src && video.getAttribute('src') !== src) video.src = src;
    });

    // Reduced motion: never start the clips, the poster area stays a still frame.
    if (reduceMotion) return null;

    if (!('IntersectionObserver' in window)) {
      reels.forEach(safePlay);
      return null;
    }

    var reelObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        var video = entry.target;
        if (entry.isIntersecting) {
          safePlay(video);
        } else if (!video.paused) {
          video.pause();
        }
      });
    }, { threshold: 0.25, rootMargin: '120px 0px' });

    reels.forEach(function (video) { reelObserver.observe(video); });
    return function () { reelObserver.disconnect(); };
  }

  var storiesCleanup = initStories();
  if (storiesCleanup) cleanups.push(storiesCleanup);
  var reelsCleanup = initReels();
  if (reelsCleanup) cleanups.push(reelsCleanup);

  if (cleanups.length > 0) {
    window.__coupleProdVideosCleanup = function () {
      cleanups.forEach(function (fn) { fn(); });
      cleanups = [];
    };
  }
})();
