(function () {
  'use strict';

  var doc = document;
  var root = doc.documentElement;

  /* ---------- 共通: 初回描画のあとに実行 ---------- */
  function afterLoadAndPaint(cb) {
    function afterPaint() {
      var called = false;
      function once() { if (!called) { called = true; setTimeout(cb, 0); } }
      try {
        if (performance.getEntriesByName('first-contentful-paint').length) return once();
        new PerformanceObserver(function (list, obs) {
          if (list.getEntriesByName('first-contentful-paint').length) { obs.disconnect(); once(); }
        }).observe({ type: 'paint', buffered: true });
      } catch (e) { once(); }
    }
    if (doc.readyState === 'complete') afterPaint();
    else addEventListener('load', afterPaint, { once: true });
  }

  /* ---------- 言語切替 ---------- */
  var metaDesc = doc.querySelector('meta[name="description"]');
  var ogTitle = doc.querySelector('meta[property="og:title"]');
  var ogDesc = doc.querySelector('meta[property="og:description"]');
  // 日本語のタイトル・説明文は HTML に書いたものをそのまま使う(二重管理で古い文に戻らないように)
  var META = {
    ja: {
      title: doc.title,
      desc: metaDesc ? metaDesc.getAttribute('content') : ''
    },
    en: {
      title: 'Shimogamo Betsuan | A new home in Shimogamo, Kyoto, 2 min from Demachiyanagi',
      desc: 'A newly built three-storey home on the Takano River in Shimogamo, Kyoto, a 2-minute walk from Demachiyanagi Station. Wooden construction, 3LDK, 129.82㎡, completed December 2026. Now accepting applications.'
    }
  };
  var langButtons = doc.querySelectorAll('[data-set-lang]');

  var lbLabelUpdate = null;  // 写真拡大の aria-label を言語に合わせて更新する
  var formLangUpdate = null;  // フォームの選択肢・入力例を言語に合わせて更新する
  function setLang(lang, save) {
    if (lang !== 'ja' && lang !== 'en') lang = 'ja';
    root.lang = lang;
    if (lbLabelUpdate) lbLabelUpdate();
    if (formLangUpdate) formLangUpdate();
    doc.title = META[lang].title;
    if (metaDesc) metaDesc.setAttribute('content', META[lang].desc);
    if (ogTitle) ogTitle.setAttribute('content', META[lang].title);
    if (ogDesc) ogDesc.setAttribute('content', META[lang].desc);
    for (var i = 0; i < langButtons.length; i++) {
      langButtons[i].setAttribute('aria-pressed', langButtons[i].getAttribute('data-set-lang') === lang ? 'true' : 'false');
    }
    if (save) { try { localStorage.setItem('lang', lang); } catch (e) {} }
  }

  // 言語は <head> のインラインスクリプトが描画前に決めて root.lang に入れてある
  setLang(root.lang, false);
  for (var i = 0; i < langButtons.length; i++) {
    langButtons[i].addEventListener('click', function (e) {
      setLang(e.currentTarget.getAttribute('data-set-lang'), true);
    });
  }

  /* ---------- ハンバーガーメニュー ---------- */
  var header = doc.getElementById('header');
  var burger = doc.querySelector('.l-header__burger');
  var menu = doc.getElementById('menu');
  function setMenu(open) {
    burger.setAttribute('aria-expanded', open ? 'true' : 'false');
    menu.classList.toggle('is-open', open);
    header.classList.toggle('is-menu-open', open);
    doc.body.style.overflow = open ? 'hidden' : '';
  }
  if (burger && menu) {
    burger.addEventListener('click', function () {
      setMenu(burger.getAttribute('aria-expanded') !== 'true');
    });
    menu.addEventListener('click', function (e) {
      if (e.target.closest('[data-menu-link]')) setMenu(false);
    });
    doc.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && burger.getAttribute('aria-expanded') === 'true') setMenu(false);
    });
    matchMedia('(min-width:1025px)').addEventListener('change', function (e) {
      if (e.matches) setMenu(false);
    });
  }

  /* ---------- IntersectionObserver: ヘッダー / 追従CTA / フェード ---------- */
  var fv = doc.querySelector('.p-fv');
  var contact = doc.getElementById('contact');
  var cta = doc.querySelector('.p-floating-cta');
  var pagetop = doc.querySelector('.p-pagetop');
  var fvVisible = true;
  var contactVisible = false;

  function updateCta() {
    if (cta) cta.classList.toggle('is-show', !fvVisible && !contactVisible);
    if (cta) cta.parentNode.classList.toggle('has-cta', !fvVisible && !contactVisible);  // SP: 帯が消えたら TOP を下へ
    if (pagetop) pagetop.classList.toggle('is-show', !fvVisible);  // ページトップは Contact でも出す
  }

  if ('IntersectionObserver' in window) {
    if (fv) {
      // ヘッダーの高さ(72px)より少し内側で判定する（アンカー移動でFVの下端がヘッダーに接したままになるのを防ぐ）
      new IntersectionObserver(function (entries) {
        fvVisible = entries[0].isIntersecting;
        header.classList.toggle('is-solid', !fvVisible);
        updateCta();
      }, { rootMargin: '-80px 0px 0px 0px' }).observe(fv);
    }
    if (contact) {
      new IntersectionObserver(function (entries) {
        contactVisible = entries[0].isIntersecting;
        updateCta();
      }).observe(contact);
    }

    // 画面に入る少し前に、画像の読み込みを始める(loading="lazy" のままだと、入ってから読み込むため遅れる)
    var eagerImgs = function (root) {
      var im = root.querySelectorAll('img');
      for (var e = 0; e < im.length; e++) im[e].loading = 'eager';
    };
    var preIO = new IntersectionObserver(function (entries, obs) {
      for (var p = 0; p < entries.length; p++) {
        if (!entries[p].isIntersecting) continue;
        eagerImgs(entries[p].target);
        obs.unobserve(entries[p].target);
      }
    }, { rootMargin: '800px 0px' });
    var preTargets = doc.querySelectorAll('.js-reveal, .p-marquee, [data-slider], .p-plans__thumbs');  // 流れるギャラリーとスライダーは、中の画像をすべて
    for (var pt = 0; pt < preTargets.length; pt++) preIO.observe(preTargets[pt]);

    var fades = doc.querySelectorAll('.js-fade');
    var fadeIO = new IntersectionObserver(function (entries, obs) {
      var show = function (el) { el.classList.add('is-visible'); };
      for (var j = 0; j < entries.length; j++) {
        if (!entries[j].isIntersecting) continue;
        var el = entries[j].target;
        obs.unobserve(el);
        var img = el.classList.contains('js-reveal') ? el.querySelector('img') : null;
        if (img && img.decode) {
          // 写真は decode が終わってから現れる(最大 600ms 待つ)
          (function (target, im) {
            var done = false;
            var go = function () { if (!done) { done = true; show(target); } };
            im.decode().then(go, go);
            setTimeout(go, 600);
          })(el, img);
        } else {
          show(el);
        }
      }
    }, { threshold: 0.15 });
    for (var k = 0; k < fades.length; k++) fadeIO.observe(fades[k]);
  } else {
    // 非対応ブラウザ: 最初から表示
    var all = doc.querySelectorAll('.js-fade');
    for (var m = 0; m < all.length; m++) all[m].classList.add('is-visible');
    if (cta) { cta.classList.add('is-show'); cta.parentNode.classList.add('has-cta'); }
    if (pagetop) pagetop.classList.add('is-show');
  }

  /* ---------- CONCEPT 写真の後読み ---------- */
  var lazyDone = false;
  function loadLazyPhotos() {
    if (lazyDone) return;
    lazyDone = true;
    var srcs = doc.querySelectorAll('[data-lsrcset]');
    for (var a = 0; a < srcs.length; a++) {
      srcs[a].setAttribute('srcset', srcs[a].getAttribute('data-lsrcset'));
      srcs[a].removeAttribute('data-lsrcset');
    }
    var imgs = doc.querySelectorAll('[data-lsrc]');
    for (var b = 0; b < imgs.length; b++) {
      imgs[b].setAttribute('src', imgs[b].getAttribute('data-lsrc'));
      imgs[b].removeAttribute('data-lsrc');
    }
  }
  addEventListener('scroll', loadLazyPhotos, { once: true, passive: true });
  afterLoadAndPaint(loadLazyPhotos);
  // FV のすぐ下のコラージュは、FV が表示されたあとに先読みする
  afterLoadAndPaint(function () {
    var cim = doc.querySelectorAll('.p-concept__collage img');
    for (var c = 0; c < cim.length; c++) cim[c].loading = 'eager';
  });

  /* ---------- 間取り図: ラベルの位置(data-x / data-y → --x / --y) ---------- */
  var planLabels = doc.querySelectorAll('.c-plan__label');
  for (var pl = 0; pl < planLabels.length; pl++) {
    planLabels[pl].style.setProperty('--x', planLabels[pl].getAttribute('data-x'));
    planLabels[pl].style.setProperty('--y', planLabels[pl].getAttribute('data-y'));
    planLabels[pl].classList.add('is-placed');
  }

  /* ---------- 間取りポップアップ ---------- */
  var planModal = doc.getElementById('planmodal');
  if (planModal && typeof planModal.showModal === 'function') {
    var planTabs = Array.prototype.slice.call(planModal.querySelectorAll('[role="tab"]'));
    var planOpener = null;

    // 図の画像は、そのタブを初めて開くときに読み込む
    var loadPlanImages = function (panel) {
      var srcs = panel.querySelectorAll('[data-srcset]');
      for (var i = 0; i < srcs.length; i++) {
        srcs[i].setAttribute('srcset', srcs[i].getAttribute('data-srcset'));
        srcs[i].removeAttribute('data-srcset');
      }
      var imgs = panel.querySelectorAll('img[data-src]');
      for (var j = 0; j < imgs.length; j++) {
        imgs[j].setAttribute('src', imgs[j].getAttribute('data-src'));
        imgs[j].removeAttribute('data-src');
      }
    };
    // PC・SP: 図の大きさを「縮小・拡大・全体」ボタンで変える(100%〜300%)。拡大・縮小しても見ている中心を保つ
    var PLAN_ZOOMS = [1, 1.5, 2, 2.5, 3];
    var planZoomI = 0;
    var zoomVal = planModal.querySelector('[data-plan-zoom-val]');
    var zoomHint = planModal.querySelector('[data-plan-hint]');
    var zoomOut = planModal.querySelector('[data-plan-zoom="-1"]');
    var zoomIn = planModal.querySelector('[data-plan-zoom="1"]');
    var visiblePlan = function () { var p = planModal.querySelector('.p-planmodal__panel:not([hidden]) .c-plan'); return p; };
    var setPlanZoom = function (i) {
      var sc = visiblePlan();
      var cx = 0.5, cy = 0.5;
      if (sc && sc.scrollWidth > sc.clientWidth) cx = (sc.scrollLeft + sc.clientWidth / 2) / sc.scrollWidth;
      if (sc && sc.scrollHeight > sc.clientHeight) cy = (sc.scrollTop + sc.clientHeight / 2) / sc.scrollHeight;
      planZoomI = Math.max(0, Math.min(PLAN_ZOOMS.length - 1, i));
      planModal.style.setProperty('--plan-zoom', PLAN_ZOOMS[planZoomI]);
      zoomVal.textContent = Math.round(PLAN_ZOOMS[planZoomI] * 100) + '%';
      zoomOut.disabled = planZoomI === 0;
      zoomIn.disabled = planZoomI === PLAN_ZOOMS.length - 1;
      zoomHint.hidden = planZoomI === 0;
      if (sc) requestAnimationFrame(function () {
        sc.scrollLeft = cx * sc.scrollWidth - sc.clientWidth / 2;
        sc.scrollTop = cy * sc.scrollHeight - sc.clientHeight / 2;
      });
    };
    planModal.querySelector('.p-planmodal__zoom').addEventListener('click', function (e) {
      var b = e.target.closest('[data-plan-zoom]');
      if (!b) return;
      var d = +b.getAttribute('data-plan-zoom');
      setPlanZoom(d === 0 ? 0 : planZoomI + d);
    });
    // PC(マウス): 拡大した図はドラッグでも動かせる
    Array.prototype.forEach.call(planModal.querySelectorAll('.p-planmodal__scroll .c-plan, .p-planmodal .c-plan'), function (sc) {
      var down = false, sx = 0, sy = 0, sl = 0, st = 0;
      var can = function () { return sc.scrollWidth > sc.clientWidth + 1 || sc.scrollHeight > sc.clientHeight + 1; };
      sc.addEventListener('pointerdown', function (e) {
        if (e.pointerType !== 'mouse' || e.button !== 0 || !can()) return;
        down = true; sx = e.clientX; sy = e.clientY; sl = sc.scrollLeft; st = sc.scrollTop;
        sc.classList.add('is-panning');
        try { sc.setPointerCapture(e.pointerId); } catch (err) {}
        e.preventDefault();
      });
      sc.addEventListener('pointermove', function (e) {
        if (down) { sc.scrollLeft = sl - (e.clientX - sx); sc.scrollTop = st - (e.clientY - sy); }
        else sc.classList.toggle('is-pannable', can());
      });
      var end = function () { down = false; sc.classList.remove('is-panning'); };
      sc.addEventListener('pointerup', end);
      sc.addEventListener('pointercancel', end);
      sc.addEventListener('dragstart', function (e) { e.preventDefault(); });
    });
    var centerPlan = function () {};  // 開いたときは全体表示(100%)から
    var selectPlanTab = function (tab, focus) {
      for (var i = 0; i < planTabs.length; i++) {
        var on = planTabs[i] === tab;
        planTabs[i].setAttribute('aria-selected', on ? 'true' : 'false');
        planTabs[i].tabIndex = on ? 0 : -1;
        var panel = doc.getElementById(planTabs[i].getAttribute('aria-controls'));
        panel.hidden = !on;
        if (on) { loadPlanImages(panel); if (planModal.open) centerPlan(panel); }
      }
      if (focus) tab.focus();
    };
    var openPlan = function (floor, opener) {
      planOpener = opener;
      var tab = doc.getElementById('plantab-' + floor) || planTabs[0];
      selectPlanTab(tab, false);
      setPlanZoom(0);
      planModal.showModal();
      centerPlan(doc.getElementById(tab.getAttribute('aria-controls')));
    };

    doc.addEventListener('click', function (e) {
      var o = e.target.closest('[data-plan-open]');
      if (o) { setMenu(false); openPlan(o.getAttribute('data-plan-open'), o); return; }
      var c = e.target.closest('[data-plan-close]');
      if (c) { if (c.tagName === 'A') planOpener = null; planModal.close(); }
    });
    // 背景(::backdrop)のクリックで閉じる
    planModal.addEventListener('click', function (e) {
      if (e.target === planModal) planModal.close();
    });
    planModal.addEventListener('close', function () {
      if (planOpener) { planOpener.focus(); planOpener = null; }
    });
    // タブ: 左右の矢印キー / Home / End
    planModal.querySelector('[role="tablist"]').addEventListener('keydown', function (e) {
      var i = planTabs.indexOf(doc.activeElement);
      if (i < 0) return;
      var n = null;
      if (e.key === 'ArrowRight') n = planTabs[(i + 1) % planTabs.length];
      else if (e.key === 'ArrowLeft') n = planTabs[(i + planTabs.length - 1) % planTabs.length];
      else if (e.key === 'Home') n = planTabs[0];
      else if (e.key === 'End') n = planTabs[planTabs.length - 1];
      if (n) { e.preventDefault(); selectPlanTab(n, true); }
    });
    for (var t = 0; t < planTabs.length; t++) {
      planTabs[t].addEventListener('click', function (e) { selectPlanTab(e.currentTarget, false); });
    }
  }

  /* ---------- ページトップ: 戻ったらヘッダーのロゴへフォーカス ---------- */
  if (pagetop) {
    pagetop.addEventListener('click', function () {
      var logo = doc.querySelector('.l-header__logo');
      var done = false;
      var focusLogo = function () {
        if (done) return;
        done = true;
        if (logo) logo.focus({ preventScroll: true });
      };
      addEventListener('scrollend', focusLogo, { once: true });
      setTimeout(focusLogo, 1500);
    });
  }

  /* ---------- Scenes: 流れるギャラリーの一時停止 / 画面外で停止 ---------- */
  var marquee = doc.querySelector('[data-marquee]');
  if (marquee) {
    var marqueeBtn = doc.querySelector('[data-marquee-toggle]');
    if (marqueeBtn) {
      marqueeBtn.addEventListener('click', function () {
        var paused = marqueeBtn.getAttribute('aria-pressed') !== 'true';
        marqueeBtn.setAttribute('aria-pressed', paused ? 'true' : 'false');
        marquee.classList.toggle('is-paused', paused);
      });
    }
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        marquee.classList.toggle('is-offscreen', !entries[0].isIntersecting);
      }).observe(marquee);
    }
  }

  /* ---------- Scenes: 流れるギャラリー(JS で流し、指やマウスで横に送れる) ---------- */
  // 写真は2回並べてあり、位置を「半分の幅」で折り返すので、どれだけ流しても送っても継ぎ目は出ない。
  // 止める: マウスを乗せている間 / フォーカス中 / 一時停止ボタン / 拡大表示中 / 画面外。送った直後のタップでは拡大を開かない
  var mqBox = doc.querySelector('[data-marquee]');
  var mqReduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (mqBox && !mqReduce) {  // 動きを減らす設定では、CSS のとおり止めて横スクロールで見せる
    var mqRowsArr = Array.prototype.slice.call(mqBox.querySelectorAll('.p-marquee__row'));
    var mqState = mqRowsArr.map(function (row) {
      var track = row.querySelector('.p-marquee__track');
      var rev = row.classList.contains('p-marquee__row--r');
      return { row: row, track: track, x: rev ? -1 : 0, half: 0, speed: rev ? 1 / 85 : -1 / 70, down: false, moved: false, sx: 0, sxPos: 0, pid: null };
    });
    var mqWrap = function (st) { if (!st.half) return; while (st.x > 0) st.x -= st.half; while (st.x <= -st.half) st.x += st.half; };
    var mqMeasure = function () { mqState.forEach(function (st) { st.half = st.track.scrollWidth / 2; if (st.x === -1) st.x = -st.half; mqWrap(st); st.track.style.transform = 'translateX(' + st.x + 'px)'; }); };
    mqBox.classList.add('is-js');
    mqMeasure();
    addEventListener('resize', mqMeasure);
    addEventListener('load', mqMeasure);
    var mqLast = 0, mqRaf = 0;
    var mqTick = function (t) {
      mqRaf = 0;
      var dt = mqLast ? Math.min(t - mqLast, 100) / 1000 : 0;
      mqLast = t;
      var stopAll = mqReduce || mqBox.classList.contains('is-paused') || mqBox.classList.contains('is-lightbox');
      mqState.forEach(function (st) {
        if (!st.half) st.half = st.track.scrollWidth / 2;
        var stop = stopAll || st.down || st.row.matches(':hover') || st.row.matches(':focus-within');
        if (!stop) { st.x += st.speed * st.half * dt; mqWrap(st); st.track.style.transform = 'translateX(' + st.x + 'px)'; }
      });
      if (!mqBox.classList.contains('is-offscreen')) mqRaf = requestAnimationFrame(mqTick);
      else mqLast = 0;
    };
    var mqStart = function () { if (!mqRaf) { mqLast = 0; mqRaf = requestAnimationFrame(mqTick); } };
    mqStart();
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) { if (entries[0].isIntersecting) mqStart(); }).observe(mqBox);
    }
    mqState.forEach(function (st) {
      var row = st.row;
      row.addEventListener('pointerdown', function (e) {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        st.down = true; st.moved = false; st.sx = e.clientX; st.sxPos = st.x; st.pid = e.pointerId;
      });
      row.addEventListener('pointermove', function (e) {
        if (!st.down || e.pointerId !== st.pid) return;
        var dx = e.clientX - st.sx;
        if (!st.moved && Math.abs(dx) > 6) { st.moved = true; row.classList.add('is-dragging'); try { row.setPointerCapture(st.pid); } catch (err) {} }
        if (st.moved) { st.x = st.sxPos + dx; mqWrap(st); st.track.style.transform = 'translateX(' + st.x + 'px)'; }
      });
      var end = function () {
        if (!st.down) return;
        st.down = false; row.classList.remove('is-dragging');
        try { row.releasePointerCapture(st.pid); } catch (err) {}
      };
      row.addEventListener('pointerup', end);
      row.addEventListener('pointercancel', end);
      row.addEventListener('click', function (e) { if (st.moved) { st.moved = false; e.preventDefault(); e.stopPropagation(); } }, true);
      row.addEventListener('dragstart', function (e) { e.preventDefault(); });
    });
  }

  /* ---------- Residence: 室内スライダー ---------- */
  var slider = doc.querySelector('[data-slider]');
  if (slider) {
    var vp = slider.querySelector('[data-slider-viewport]');
    var slides = slider.querySelectorAll('.p-slider__slide');
    var nowEl = slider.querySelector('[data-slider-now]');
    var playBtn = slider.querySelector('[data-slider-toggle]');
    var reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    var sIdx = 0, sVisible = false, sUserPaused = false, sHover = false, sFocus = false, sTouch = false;
    var sTimer = null, sTouchTimer = null, sTick = false;

    var canPlay = function () { return !reduceMotion && sVisible && !sUserPaused && !sHover && !sFocus && !sTouch && !doc.querySelector('.p-lightbox[open]'); };
    var goTo = function (i) {
      vp.scrollTo({ left: i * vp.clientWidth, behavior: reduceMotion ? 'auto' : 'smooth' });
    };
    var nextSlide = function () { goTo((sIdx + 1) % slides.length); };
    // 自動再生の予約(6秒ごと)。進み具合のバーは、クラスを切り替えて毎回やり直す
    var schedule = function () {
      clearTimeout(sTimer);
      slider.classList.remove('is-playing', 'tick-a', 'tick-b');
      if (!canPlay()) return;
      sTick = !sTick;
      slider.classList.add(sTick ? 'tick-a' : 'tick-b', 'is-playing');
      sTimer = setTimeout(nextSlide, 6000);
    };
    var setActive = function (i) {
      sIdx = i;
      for (var n = 0; n < slides.length; n++) slides[n].classList.toggle('is-active', n === i);
      nowEl.textContent = (i < 9 ? '0' : '') + (i + 1);
      schedule();
    };

    if ('IntersectionObserver' in window) {
      var slideIO = new IntersectionObserver(function (entries) {
        for (var e = 0; e < entries.length; e++) {
          if (entries[e].isIntersecting) setActive(Array.prototype.indexOf.call(slides, entries[e].target));
        }
      }, { root: vp, threshold: 0.6 });
      for (var n = 0; n < slides.length; n++) slideIO.observe(slides[n]);
      new IntersectionObserver(function (entries) {
        sVisible = entries[0].isIntersecting;
        schedule();
      }, { threshold: 0.3 }).observe(slider);
    } else {
      slides[0].classList.add('is-active');
    }

    slider.querySelector('[data-slider-prev]').addEventListener('click', function () { goTo((sIdx + slides.length - 1) % slides.length); });
    slider.querySelector('[data-slider-next]').addEventListener('click', function () { nextSlide(); });
    playBtn.addEventListener('click', function () {
      sUserPaused = !sUserPaused;
      playBtn.setAttribute('aria-pressed', sUserPaused ? 'true' : 'false');
      playBtn.setAttribute('aria-label', sUserPaused ? '再生 / Play' : '一時停止 / Pause');
      schedule();
    });
    vp.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') { e.preventDefault(); nextSlide(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); goTo((sIdx + slides.length - 1) % slides.length); }
    });
    // 写真拡大の開閉で、自動再生を止める / 戻す
    doc.addEventListener('lightboxchange', function () { schedule(); });
    slider.addEventListener('mouseenter', function () { sHover = true; schedule(); });
    slider.addEventListener('mouseleave', function () { sHover = false; schedule(); });
    slider.addEventListener('focusin', function () { sFocus = true; schedule(); });
    slider.addEventListener('focusout', function () { sFocus = false; schedule(); });
    // タッチ操作の直後は止める(8秒後に再開)
    slider.addEventListener('touchstart', function () {
      sTouch = true;
      clearTimeout(sTouchTimer);
      schedule();
      sTouchTimer = setTimeout(function () { sTouch = false; schedule(); }, 8000);
    }, { passive: true });
  }

  /* ---------- 写真の拡大ポップアップ ---------- */
  var lb = doc.getElementById('lightbox');
  if (lb && typeof lb.showModal === 'function') {
    var lbImg = lb.querySelector('[data-lb-img]');
    var lbCap = lb.querySelector('[data-lb-cap]');
    var lbStage = lb.querySelector('[data-lb-stage]');
    var lbNow = lb.querySelector('[data-lb-now]');
    var lbTotal = lb.querySelector('[data-lb-total]');
    var lbMarquee = doc.querySelector('[data-marquee]');
    var lbTriggers = Array.prototype.slice.call(doc.querySelectorAll('.p-concept__photo, .p-location__photo, .p-marquee__item figure, .p-slider__frame, .p-residence__card-photo, .p-craft__shot, .p-plans__thumb, .p-words__photo'));
    var lbGroups = {};
    var lbOrig = new Map();   // 各写真 -> 送りの中で使う本物の写真(マーキーの複製は元の写真へ)
    var lbGroup = null, lbIndex = 0, lbOpener = null, lbSwiped = false, lbToken = 0;

    // グループは、既定ではセクションごと。間取りの各階の写真は、その階の写真だけ(data-lb-group)
    var lbKey = function (t) {
      var g = t.closest('[data-lb-group]');
      return g ? g.getAttribute('data-lb-group') : t.closest('.l-sec').id;
    };
    // グループ(セクションごと)を作る。マーキーの2回目の複製は元の写真に対応づける
    lbTriggers.forEach(function (t) {
      var dup = t.closest('[aria-hidden="true"]') && t.closest('.p-marquee__item');
      if (dup) return;
      var id = lbKey(t);
      (lbGroups[id] = lbGroups[id] || []).push(t);
      lbOrig.set(t, t);
    });
    var rows = doc.querySelectorAll('.p-marquee__track');
    for (var ri = 0; ri < rows.length; ri++) {
      var its = rows[ri].children, half = its.length / 2;
      for (var di = half; di < its.length; di++) lbOrig.set(its[di].querySelector('figure'), its[di - half].querySelector('figure'));
    }

    var lbAlt = function (t) { var im = t.querySelector('img'); return (t._lbAlt || (im && im.getAttribute('alt')) || (lbOrig.get(t) && lbOrig.get(t).querySelector('img').getAttribute('alt')) || ''); };
    var lbLabel = function (alt) { return (root.lang === 'en' ? 'Enlarge: ' : '拡大して見る：') + alt; };
    lbLabelUpdate = function () {
      lbTriggers.forEach(function (t) {
        if (t.hasAttribute('data-lb-trigger') && t.hasAttribute('tabindex')) t.setAttribute('aria-label', lbLabel(lbAlt(lbOrig.get(t) || t)));
      });
    };
    // 開く側: キーボードで開けるようにする(複製はフォーカス対象にしない)
    lbTriggers.forEach(function (t) {
      t.setAttribute('data-lb-trigger', '');
      var dup = lbOrig.get(t) !== t;
      if (!dup) {
        t.setAttribute('tabindex', '0');
        t.setAttribute('role', 'button');
      }
    });
    lbLabelUpdate();

    // 大きい画像: media の付かない webp の srcset(なければ img の src)
    var lbBigSrc = function (t) {
      var src = t.querySelector('source[type="image/webp"]:not([media])');
      var im = t.querySelector('img');
      var v = (src && (src.getAttribute('srcset') || src.getAttribute('data-lsrcset'))) || (im && (im.getAttribute('src') || im.getAttribute('data-lsrc'))) || '';
      // 幅ちがいの候補(… 1000w, … 1600w)があれば、拡大表示の実際の大きさ(画面の画素)以上で最小のものを選ぶ。
      // 大きすぎる画像をブラウザが縮めると、壁の細かい縞などがモアレになるため
      var cands = v.split(',').map(function (c) { var p = c.trim().split(/\s+/); return { url: p[0], w: parseInt(p[1], 10) || 0 }; }).filter(function (c) { return c.url; });
      if (cands.length > 1 && cands.every(function (c) { return c.w; })) {
        var ratio = (im && im.getAttribute('width') && im.getAttribute('height')) ? im.getAttribute('width') / im.getAttribute('height') : 4 / 3;
        var narrow = window.innerWidth <= 768;
        var boxW = narrow ? window.innerWidth : window.innerWidth * .92;
        var boxH = window.innerHeight * (narrow ? .70 : .76);
        var need = Math.min(boxW, boxH * ratio) * (window.devicePixelRatio || 1);
        cands.sort(function (x, y) { return x.w - y.w; });
        for (var i = 0; i < cands.length; i++) { if (cands[i].w >= need) return cands[i].url; }
        return cands[cands.length - 1].url;
      }
      return v.split(' ')[0];
    };
    var lbCaption = function (t) {
      var own = t.getAttribute('data-lb-cap-' + root.lang);  // 撮影年月などを足した拡大用のキャプション
      if (own) {
        // 「写真名（説明）」は、写真名と説明の2段に分けて見せる(リンクなどを含むものはそのまま)
        var m = own.indexOf('<') < 0 && (own.match(/^(.+?)（(.+)）$/) || own.match(/^(.+?) \((.+)\)$/));
        if (m) return '<span class="p-lightbox__cap-title">' + m[1] + '</span><span class="p-lightbox__cap-desc">' + m[2] + '</span>';
        return own;
      }
      var fc = t.querySelector('figcaption') || t.querySelector('.p-residence__card-note') || (t.parentNode && t.parentNode.querySelector && t.closest('.p-slider__slide') && t.closest('.p-slider__slide').querySelector('figcaption'));
      var out = '';
      if (fc) {
        var c = fc.cloneNode(true);
        var hidden = c.querySelectorAll('[data-lang]:not([data-lang="' + root.lang + '"])');
        for (var i = 0; i < hidden.length; i++) hidden[i].parentNode.removeChild(hidden[i]);
        out = c.innerHTML;
      }
      return out || '';
    };
    var lbShow = function (i) {
      var t = lbGroup[(i + lbGroup.length) % lbGroup.length];
      lbIndex = (i + lbGroup.length) % lbGroup.length;
      var im = t.querySelector('img');
      var token = ++lbToken;
      var small = (im && (im.currentSrc || im.getAttribute('src'))) || '';
      lbImg.alt = lbAlt(t);
      if (small) lbImg.src = small;   // 先に今の小さい画像を出し、大きい画像が届いたら差し替える
      var big = lbBigSrc(t);
      if (big && big !== small) {
        var pre = new Image();
        pre.onload = function () { if (token === lbToken) lbImg.src = big; };
        pre.src = big;
      }
      var cap = lbCaption(t);
      lbCap.innerHTML = cap;  // 拡大表示の説明は専用の文(data-lb-cap-*・figcaption)だけ。alt は出さない
      lbCap.hidden = !lbCap.textContent;
      lbNow.textContent = lbIndex + 1;
      lbTotal.textContent = lbGroup.length;
    };
    var lbOpen = function (t) {
      if (doc.querySelector('.p-planmodal[open]')) return;
      var base = lbOrig.get(t) || t;
      lbGroup = lbGroups[lbKey(t)];
      lbOpener = base;
      lbShow(lbGroup.indexOf(base));
      if (lbMarquee) lbMarquee.classList.add('is-lightbox');
      lb.showModal();
      doc.dispatchEvent(new Event('lightboxchange'));
    };
    var lbClose = function () { lb.close(); };

    // 開く: クリック(ドラッグ後は開かない)と Enter / Space
    var lbDown = null;
    doc.addEventListener('pointerdown', function (e) { lbDown = { x: e.clientX, y: e.clientY }; });
    doc.addEventListener('click', function (e) {
      var t = e.target.closest('[data-lb-trigger]');
      if (!t) return;
      if (lbDown && Math.hypot(e.clientX - lbDown.x, e.clientY - lbDown.y) > 8) return;
      lbOpen(t);
    });
    doc.addEventListener('keydown', function (e) {
      if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('[data-lb-trigger][role="button"]')) {
        e.preventDefault();
        lbOpen(e.target);
      }
    });

    // 送る / 閉じる
    lb.querySelector('[data-lb-prev]').addEventListener('click', function () { lbShow(lbIndex - 1); });
    lb.querySelector('[data-lb-next]').addEventListener('click', function () { lbShow(lbIndex + 1); });
    lb.querySelector('[data-lb-close]').addEventListener('click', lbClose);
    lb.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') { e.preventDefault(); lbShow(lbIndex + 1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); lbShow(lbIndex - 1); }
    });
    // 写真の外(背景)のクリックで閉じる
    lb.addEventListener('click', function (e) {
      if (lbSwiped) { lbSwiped = false; return; }
      var t = e.target;
      if (t === lb || t.hasAttribute('data-lb-inner') || t === lbStage || t.hasAttribute('data-lb-fig')) lbClose();
    });
    // スワイプ(左右)
    var sx = null, sy = null;
    lbStage.addEventListener('pointerdown', function (e) { sx = e.clientX; sy = e.clientY; });
    lbStage.addEventListener('pointerup', function (e) {
      if (sx === null) return;
      var dx = e.clientX - sx, dy = e.clientY - sy;
      sx = null;
      if (Math.abs(dx) > 50 && Math.abs(dy) < 60) { lbSwiped = true; lbShow(lbIndex + (dx < 0 ? 1 : -1)); }
    });
    lbStage.addEventListener('pointercancel', function () { sx = null; });
    // 閉じたら、開く前の写真にフォーカスを戻す
    lb.addEventListener('close', function () {
      if (lbMarquee) lbMarquee.classList.remove('is-lightbox');
      doc.dispatchEvent(new Event('lightboxchange'));
      if (lbOpener) { lbOpener.focus({ preventScroll: true }); lbOpener = null; }
      lbImg.removeAttribute('src');
    });
  }

  /* ---------- 砂紋 SVG の後読み(初回描画・LCP を邪魔しない) ---------- */
  afterLoadAndPaint(function () {
    var uses = doc.querySelectorAll('.c-rake use[data-href]');
    for (var u = 0; u < uses.length; u++) {
      uses[u].setAttribute('href', uses[u].getAttribute('data-href'));
      uses[u].removeAttribute('data-href');
    }
  });

  /* ---------- Webフォント ---------- */
  afterLoadAndPaint(function () {
    var l = doc.createElement('link');
    l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=Shippori+Mincho:wght@400;500&family=EB+Garamond:ital@0;1&display=swap';
    doc.head.appendChild(l);
  });

  /* ---------- 漢字エンブレムの筆文字: Adobe Fonts「KSO黒龍爽」(Web プロジェクト noo7vnz、動的サブセット) ---------- */
  // Typekit の読み込みと文字の走査は重いので、初回描画のあとすぐには読まない。
  // 最初のスクロール・操作、または漢字が画面に近づいたときに1回だけ読む。
  // 読み込み中は html に wf-loading、完了で wf-active、3秒で来なければ wf-inactive が付く
  var kanjiFontDone = false;
  var loadKanjiFont = function () {
    if (kanjiFontDone) return;
    kanjiFontDone = true;
    var h = doc.documentElement;
    var tkTimer = setTimeout(function () {
      h.className = h.className.replace(/\bwf-loading\b/g, '') + ' wf-inactive';
    }, 3000);
    h.className += ' wf-loading';
    var tk = doc.createElement('script');
    tk.src = 'https://use.typekit.net/noo7vnz.js';
    tk.async = true;
    tk.onload = function () {
      clearTimeout(tkTimer);
      try { window.Typekit.load({ kitId: 'noo7vnz', scriptTimeout: 3000, async: true }); } catch (e) {}
    };
    tk.onerror = function () { clearTimeout(tkTimer); h.className = h.className.replace(/\bwf-loading\b/g, '') + ' wf-inactive'; };
    doc.head.appendChild(tk);
  };
  afterLoadAndPaint(function () {
    var evs = ['scroll', 'pointerdown', 'keydown', 'touchstart'];
    var onFirst = function () {
      for (var i = 0; i < evs.length; i++) removeEventListener(evs[i], onFirst, { passive: true });
      loadKanjiFont();
    };
    for (var i = 0; i < evs.length; i++) addEventListener(evs[i], onFirst, { passive: true });
    var firstEmblem = doc.querySelector('.c-emblem__kanji');
    if (firstEmblem && 'IntersectionObserver' in window) {
      var kio = new IntersectionObserver(function (entries) {
        if (entries[0].isIntersecting) { kio.disconnect(); loadKanjiFont(); }
      });
      kio.observe(firstEmblem);
    }
  });

  /* ---------- 動画(帯・Scenes の2本並び): 画面に近づいたら読み込んで再生、離れたら止める ---------- */
  var loopVideos = doc.querySelectorAll('.p-band__video, .p-clips__video');
  if (loopVideos.length && 'IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    var mqLoopSp = matchMedia('(max-width:767px)');
    var loopIO = new IntersectionObserver(function (entries) {
      for (var e = 0; e < entries.length; e++) {
        var v = entries[e].target.querySelector('video');
        if (!v) continue;
        if (entries[e].isIntersecting) {
          if (!v.getAttribute('src')) v.src = mqLoopSp.matches ? v.getAttribute('data-src-sp') : v.getAttribute('data-src-pc');
          var lp = v.play();
          if (lp && lp.catch) lp.catch(function () {});
        } else if (v.getAttribute('src')) {
          v.pause();
        }
      }
    }, { rootMargin: '200px 0px' });
    for (var lv = 0; lv < loopVideos.length; lv++) {
      loopVideos[lv].addEventListener('playing', function (ev) { ev.target.classList.add('is-playing'); }, { once: true });
      loopIO.observe(loopVideos[lv].closest('.p-band, .p-clips__item'));
    }
  }

  /* ---------- 写真の帯(VIEW・夕暮れ): 今の写真と桜の写真を、画面に入ってから2秒ごとにクロスフェード(フェード 2.1秒) ---------- */
  if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    Array.prototype.forEach.call(doc.querySelectorAll('[data-xfade]'), function (xfade) {
      var xfTimer = null;
      var xfStep = function () {
        xfade.classList.toggle('is-alt');
        xfTimer = setTimeout(xfStep, 2000 + 2100);  // 切り替わり終えてから2秒見せる
      };
      new IntersectionObserver(function (entries) {
        if (entries[0].isIntersecting) {
          if (!xfTimer) xfTimer = setTimeout(xfStep, 2000);
        } else {
          clearTimeout(xfTimer);
          xfTimer = null;
        }
      }, { threshold: 0.3 }).observe(xfade);
    });
  }

  /* ---------- FV 動画 ---------- */
  var video = doc.querySelector('.p-fv__video');
  if (video) {
    var mqSp = matchMedia('(max-width:767px)');
    var startVideo = function () {
      video.src = mqSp.matches ? video.getAttribute('data-src-sp') : video.getAttribute('data-src-pc');
      video.addEventListener('playing', function () { video.classList.add('is-playing'); }, { once: true });
      var p = video.play();
      if (p && p.catch) p.catch(function () {});
    };
    afterLoadAndPaint(function () {
      var go = function () { setTimeout(startVideo, 1200); };
      if (doc.visibilityState === 'visible') go();
      else {
        var onVis = function () {
          if (doc.visibilityState === 'visible') { doc.removeEventListener('visibilitychange', onVis); go(); }
        };
        doc.addEventListener('visibilitychange', onVis);
      }
    });
  }

  /* ---------- 間取りの「この階の写真」: 下のバーに加えて、写真そのものをドラッグ／スワイプして横に送れる ---------- */
  // タッチは横スクロールそのままで動く。マウスはドラッグで送り、ドラッグした直後のクリックでは拡大を開かない
  var dragStrips = doc.querySelectorAll('.p-plans__thumbs');
  for (var ds = 0; ds < dragStrips.length; ds++) (function (strip) {
    var startX = 0, startLeft = 0, down = false, moved = false;
    strip.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'mouse' || e.button !== 0 || strip.scrollWidth <= strip.clientWidth) return;
      down = true; moved = false; startX = e.clientX; startLeft = strip.scrollLeft;
    });
    strip.addEventListener('pointermove', function (e) {
      if (!down) return;
      var dx = e.clientX - startX;
      if (!moved && Math.abs(dx) > 5) { moved = true; strip.classList.add('is-dragging'); try { strip.setPointerCapture(e.pointerId); } catch (err) {} }
      if (moved) { strip.scrollLeft = startLeft - dx; e.preventDefault(); }
    });
    var end = function (e) {
      if (!down) return;
      down = false; strip.classList.remove('is-dragging');
      try { strip.releasePointerCapture(e.pointerId); } catch (err) {}
    };
    strip.addEventListener('pointerup', end);
    strip.addEventListener('pointercancel', end);
    strip.addEventListener('click', function (e) { if (moved) { moved = false; e.preventDefault(); e.stopPropagation(); } }, true);
    strip.addEventListener('dragstart', function (e) { e.preventDefault(); });
  })(dragStrips[ds]);

  /* ---------- 間の章: 背景の枯山水の揺れは、画面に入っている間だけ動かす ---------- */
  var maSec = doc.querySelector('.p-ma');
  if (maSec && 'IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      for (var mi = 0; mi < entries.length; mi++) entries[mi].target.classList.toggle('is-inview', entries[mi].isIntersecting);
    }, { threshold: 0.2 }).observe(maSec);
  } else if (maSec) {
    maSec.classList.add('is-inview');
  }

  /* ---------- 内覧予約・お問い合わせのフォーム(ポップアップ) ---------- */
  // 内覧の日取りの設定(他のLP=HASE と同じ決まり: 火・水定休、翌日〜12か月先まで)
  //   closed: 定休日の曜日(0=日 … 6=土)  maxMonths: 何か月先まで選べるか  phone: 当日のご予約の電話番号  replyDays: 返信までの営業日数
  //   closedPeriods: ご予約を受け付けない期間(会社の休業・臨時休業など)。from〜to('YYYY-MM-DD')の日は、定休日と同じくカレンダーで選べなくなる。
  //                  表示中の月にかかる期間は、カレンダー下の注意書きにも出る。過ぎた期間は自動で関係なくなる。1日だけなら from と to を同じ日に
  //                  23期年間カレンダー(2026年10月〜2027年9月、分譲事業部の欄)の休日から(2026-12-14)
  var VIEW = {
    closed: [2, 3], maxMonths: 12, phone: '0120-021-541', replyDays: 3,
    closedPeriods: [
      { from: '2026-12-26', to: '2027-01-03', ja: '冬期休業', en: 'winter holidays' },
      { from: '2027-05-04', to: '2027-05-09', ja: 'ゴールデンウィークの休業', en: 'Golden Week holidays' },
      { from: '2027-08-09', to: '2027-08-15', ja: '夏期休業', en: 'summer holidays' }
    ]
  };
  // 開く: 内覧予約・カタログ請求のボタン。1 入力 → 2 確認 → 3 完了(thanks.html)の順に進む。
  // 送信先: 本番(pr-h.jp)では同じフォルダの send.php がメールで担当者に知らせる(宛先はサーバーの send-config.php)。
  // それ以外(GitHub Pages の確認用など)では、どこにも送らずに完了ページへ進む
  var FORM_ENDPOINT = /(^|\.)pr-h\.jp$/.test(location.hostname) ? 'send.php' : '';
  var formModal = doc.getElementById('formmodal');
  if (formModal && typeof formModal.showModal === 'function') {
    var fForm = formModal.querySelector('form');
    var fViewing = fForm.querySelector('[data-form-viewing]');
    var fCountry = fForm.querySelector('[name="country"]');
    var fCountryOther = fForm.querySelector('[data-form-country-other]');
    var fEmail = fForm.querySelector('[name="email"]');
    var fEmail2 = fForm.querySelector('[data-form-email-confirm]');
    var fReview = fForm.querySelector('[data-form-review]');
    var en = function () { return root.lang === 'en'; };

    // ---- 内覧の希望日: カレンダーから日付、リストから時間 ----
    var DOW_JA = ['日', '月', '火', '水', '木', '金', '土'];
    var DOW_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    var DOW_EN_L = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    var MON_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    var MON_EN_L = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    var pad2 = function (n) { return (n < 10 ? '0' : '') + n; };
    var keyOf = function (y, m, d) { return y + '-' + pad2(m + 1) + '-' + pad2(d); };
    var parseKey = function (k) { var a = k.split('-'); return { y: +a[0], m: +a[1] - 1, d: +a[2] }; };
    // 「今日」は日本の日付(海外から開いても、日本時間の翌日以降を選べるように)
    var jpToday = function () {
      var n = new Date(), j = new Date(n.getTime() + (n.getTimezoneOffset() + 540) * 60000);
      return { y: j.getFullYear(), m: j.getMonth(), d: j.getDate() };
    };
    var dayInfo = function (y, m, d) {
      var t = jpToday();
      var diff = Math.round((Date.UTC(y, m, d) - Date.UTC(t.y, t.m, t.d)) / 86400000);
      var dow = new Date(y, m, d).getDay();
      var closed = VIEW.closed.indexOf(dow) > -1;
      var k = keyOf(y, m, d), special = null;  // 会社の休業期間など
      for (var pi = 0; pi < VIEW.closedPeriods.length; pi++) { var pp = VIEW.closedPeriods[pi]; if (k >= pp.from && k <= pp.to) { special = pp; break; } }
      return { dow: dow, closed: closed, special: special, today: diff === 0, off: diff < 1 || diff > maxDiff() || closed || special };
    };
    // 選べる最後の日 = 今日から maxMonths か月後の同じ日(今日からの日数)
    var maxDiff = function () { var t = jpToday(); return Math.round((Date.UTC(t.y, t.m + VIEW.maxMonths, t.d) - Date.UTC(t.y, t.m, t.d)) / 86400000); };
    var monthIndex = function (y, m) { return y * 12 + m; };
    var calMin = function () { var t = jpToday(); return monthIndex(t.y, t.m); };
    var calMax = function () { var t = jpToday(), x = new Date(Date.UTC(t.y, t.m, t.d + maxDiff())); return monthIndex(x.getUTCFullYear(), x.getUTCMonth()); };
    var firstFree = function () {
      var t = jpToday();
      for (var i = 1, mx = maxDiff(); i <= mx; i++) {
        var x = new Date(t.y, t.m, t.d + i);
        if (!dayInfo(x.getFullYear(), x.getMonth(), x.getDate()).off) return keyOf(x.getFullYear(), x.getMonth(), x.getDate());
      }
      return '';
    };
    var fmtDate = function (k) {
      var q = parseKey(k), dw = new Date(q.y, q.m, q.d).getDay();
      return en() ? DOW_EN[dw] + ', ' + q.d + ' ' + MON_EN[q.m] + ' ' + q.y : q.y + '年' + (q.m + 1) + '月' + q.d + '日（' + DOW_JA[dw] + '）';
    };
    var fmtLong = function (q) {
      var dw = new Date(q.y, q.m, q.d).getDay();
      return en() ? DOW_EN_L[dw] + ', ' + q.d + ' ' + MON_EN_L[q.m] + ' ' + q.y : q.y + '年' + (q.m + 1) + '月' + q.d + '日' + DOW_JA[dw] + '曜日';
    };
    // 定休日の曜日の文(VIEW.closed から作る): 火曜・水曜 / Tuesdays and Wednesdays
    var closedText = function (lang) {
      var a = VIEW.closed.map(function (d) { return lang === 'en' ? DOW_EN_L[d] + 's' : DOW_JA[d] + '曜'; });
      if (lang !== 'en') return a.join('・');
      return a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a.join('');
    };
    // カレンダー下の注意書き(HASE と同じ文): ※火曜・水曜は定休日のためご予約いただけません ＋ 表示中の月にかかる休業期間
    var calNote = function (vy, vm) {
      var lines = [];
      if (VIEW.closed.length) lines.push(en() ? '* <b>Closed on ' + closedText('en') + '</b>; no viewings on these days' : '※<b>' + closedText('ja') + 'は定休日</b>のためご予約いただけません');
      var mFirst = keyOf(vy, vm, 1), mLast = keyOf(vy, vm, new Date(vy, vm + 1, 0).getDate());
      var md = function (k) { var q = parseKey(k), dw = new Date(q.y, q.m, q.d).getDay(); return en() ? DOW_EN[dw] + ' ' + q.d + ' ' + MON_EN[q.m] : (q.m + 1) + '/' + q.d + '(' + DOW_JA[dw] + ')'; };
      VIEW.closedPeriods.forEach(function (p) {
        if (p.to < mFirst || p.from > mLast) return;
        var span = p.from === p.to ? md(p.from) : md(p.from) + (en() ? ' – ' : '〜') + md(p.to);
        lines.push(en() ? '* <b>' + span + '</b>: closed for ' + p.en : '※<b>' + span + '</b>は' + p.ja + 'のためご予約いただけません');
      });
      return lines.length ? '<p class="p-form__cal-note">' + lines.join('<br>') + '</p>' : '';
    };
    var ARROW = { '-1': '<path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="1.4"/>', '1': '<path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="1.4"/>' };

    var dateRows = [];
    Array.prototype.forEach.call(fForm.querySelectorAll('[data-form-datepick]'), function (row) {
      dateRows.push({
        row: row,
        btn: row.querySelector('[data-form-datebtn]'),
        txt: row.querySelector('[data-form-datetext]'),
        input: row.querySelector('input[type="hidden"]'),
        time: row.querySelector('select'),
        cal: row.querySelector('[data-form-cal]'),
        vy: 0, vm: 0, fk: ''
      });
    });
    var calOpen = null, calClosedAt = 0;

    var setBtnText = function (r) {
      var v = r.input.value;
      r.txt.textContent = v ? fmtDate(v) : (en() ? 'Select a date' : '日付を選択');
      r.btn.classList.toggle('is-placeholder', !v);
    };
    var renderCal = function (r) {
      var lo = calMin(), hi = calMax(), mi = monthIndex(r.vy, r.vm);
      var title = en() ? MON_EN_L[r.vm] + ' ' + r.vy : r.vy + '年' + (r.vm + 1) + '月';
      var nav = function (dir) {
        var off = dir < 0 ? mi <= lo : mi >= hi;
        var label = dir < 0 ? (en() ? 'Previous month' : '前の月') : (en() ? 'Next month' : '次の月');
        return '<button class="p-form__cal-nav" type="button" data-cal-nav="' + dir + '" aria-label="' + label + '"' + (off ? ' aria-disabled="true"' : '') + '><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">' + ARROW[dir] + '</svg></button>';
      };
      var h = '<div class="p-form__cal-head">' + nav(-1) + '<p class="p-form__cal-title" aria-live="polite">' + title + '</p>' + nav(1) + '</div><div class="p-form__cal-week" aria-hidden="true">';
      for (var w = 0; w < 7; w++) h += '<span>' + (en() ? DOW_EN[w] : DOW_JA[w]) + '</span>';
      h += '</div><div class="p-form__cal-grid">';
      var first = new Date(r.vy, r.vm, 1).getDay(), n = new Date(r.vy, r.vm + 1, 0).getDate();
      var sel = r.input.value, tab = '';
      var fk = r.fk && r.fk.indexOf(keyOf(r.vy, r.vm, 1).slice(0, 8)) === 0 ? r.fk : '';
      if (!fk && sel && sel.indexOf(keyOf(r.vy, r.vm, 1).slice(0, 8)) === 0) fk = sel;
      if (!fk) { for (var f = 1; f <= n; f++) { if (!dayInfo(r.vy, r.vm, f).off) { fk = keyOf(r.vy, r.vm, f); break; } } }
      tab = fk || keyOf(r.vy, r.vm, 1);
      for (var b = 0; b < first; b++) h += '<span></span>';
      for (var d = 1; d <= n; d++) {
        var info = dayInfo(r.vy, r.vm, d), key = keyOf(r.vy, r.vm, d);
        var cls = 'p-form__cal-day' + (info.off ? ' is-off' : '') + (info.closed ? ' is-closed' : '') + (info.today ? ' is-today' : '') + (key === sel ? ' is-sel' : '');
        var why = !info.off ? '' : info.special ? (en() ? 'Closed for ' + info.special.en : info.special.ja + 'のためご予約いただけません') : info.closed ? (en() ? 'Closed (' + closedText('en') + ')' : '定休日（' + closedText('ja') + '）') : (en() ? 'Not available' : '受付期間外');
        h += '<button class="' + cls + '" type="button" data-d="' + key + '" tabindex="' + (key === tab ? '0' : '-1') + '" aria-label="' + fmtLong({ y: r.vy, m: r.vm, d: d }) + (why ? (en() ? ' — ' : '　') + why : '') + '"' + (why ? ' title="' + why + '"' : '') + (info.off ? ' aria-disabled="true"' : '') + (key === sel ? ' aria-pressed="true"' : '') + '>' + d + '</button>';
      }
      h += '</div>';
      h += calNote(r.vy, r.vm);
      r.cal.innerHTML = h;
    };
    var focusDay = function (r, key) { var el = r.cal.querySelector('[data-d="' + key + '"]'); if (el) el.focus(); };
    var closeCal = function (refocus) {
      if (!calOpen) return;
      var r = calOpen;
      calOpen = null;
      calClosedAt = Date.now();
      r.cal.hidden = true;
      r.btn.setAttribute('aria-expanded', 'false');
      if (refocus) r.btn.focus();
    };
    var openCal = function (r) {
      closeCal(false);
      var start = r.input.value || firstFree();
      var q = start ? parseKey(start) : jpToday();
      r.vy = q.y; r.vm = q.m; r.fk = start;
      calOpen = r;
      renderCal(r);
      r.cal.hidden = false;
      r.btn.setAttribute('aria-expanded', 'true');
      var t = r.cal.querySelector('[tabindex="0"]');
      if (t) t.focus();
    };
    var pickDay = function (r, key) {
      r.input.value = key;
      setBtnText(r);
      mark(r.btn, true);
      closeCal(true);
    };
    dateRows.forEach(function (r) {
      r.btn.addEventListener('click', function () { if (calOpen === r) closeCal(true); else openCal(r); });
      r.cal.addEventListener('click', function (e) {
        var nv = e.target.closest('[data-cal-nav]');
        if (nv) {
          if (nv.getAttribute('aria-disabled') === 'true') return;
          var x = new Date(r.vy, r.vm + (+nv.getAttribute('data-cal-nav')), 1);
          r.vy = x.getFullYear(); r.vm = x.getMonth(); r.fk = '';
          renderCal(r);
          var again = r.cal.querySelector('[data-cal-nav="' + nv.getAttribute('data-cal-nav') + '"]');
          if (again) again.focus();
          return;
        }
        var dy = e.target.closest('[data-d]');
        if (dy && dy.getAttribute('aria-disabled') !== 'true') pickDay(r, dy.getAttribute('data-d'));
      });
      // 矢印キーで日付を移動(←→ 1日、↑↓ 1週間)
      r.cal.addEventListener('keydown', function (e) {
        var dy = e.target.closest ? e.target.closest('[data-d]') : null;
        var step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
        if (!dy || !step) return;
        e.preventDefault();
        var q = parseKey(dy.getAttribute('data-d')), x = new Date(q.y, q.m, q.d + step);
        var mi = monthIndex(x.getFullYear(), x.getMonth());
        if (mi < calMin() || mi > calMax()) return;
        var key = keyOf(x.getFullYear(), x.getMonth(), x.getDate());
        if (x.getMonth() !== r.vm || x.getFullYear() !== r.vy) { r.vy = x.getFullYear(); r.vm = x.getMonth(); r.fk = key; renderCal(r); }
        else {
          Array.prototype.forEach.call(r.cal.querySelectorAll('[data-d]'), function (b) { b.tabIndex = b.getAttribute('data-d') === key ? 0 : -1; });
        }
        focusDay(r, key);
      });
    });
    // カレンダーの外を押したら閉じる(日付ボタンを押し直したときは、そのボタン自身の処理に任せる)
    formModal.addEventListener('pointerdown', function (e) { if (calOpen && !calOpen.row.contains(e.target)) closeCal(false); });
    // Esc はカレンダーだけを閉じる(フォーム全体は閉じない)
    formModal.addEventListener('keydown', function (e) {
      if ((e.key === 'Escape' || e.key === 'Esc') && calOpen) { e.preventDefault(); e.stopPropagation(); closeCal(true); }
    });
    formModal.addEventListener('cancel', function (e) { if (calOpen || Date.now() - calClosedAt < 150) { e.preventDefault(); closeCal(true); } });
    formModal.addEventListener('close', function () { closeCal(false); });
    // 定休日・電話番号・返信までの日数は VIEW から入れる
    Array.prototype.forEach.call(fForm.querySelectorAll('[data-form-closedtxt]'), function (el) { el.textContent = closedText(el.getAttribute('data-form-closedtxt')); });
    Array.prototype.forEach.call(fForm.querySelectorAll('[data-form-closedli]'), function (el) { el.hidden = !VIEW.closed.length; });
    Array.prototype.forEach.call(fForm.querySelectorAll('[data-form-tel]'), function (el) { el.textContent = VIEW.phone; el.setAttribute('href', 'tel:' + VIEW.phone.replace(/[^0-9+]/g, '')); });
    Array.prototype.forEach.call(fForm.querySelectorAll('[data-form-replydays]'), function (el) { el.textContent = VIEW.replyDays; });
    var fKana = fForm.querySelector('[name="kana"]');

    // 言語: 選択肢の文字と入力例を切り替える
    formLangUpdate = function () {
      var k = en() ? 'data-en' : 'data-ja', kp = en() ? 'data-ph-en' : 'data-ph-ja';
      Array.prototype.forEach.call(fForm.querySelectorAll('option[data-ja]'), function (o) { o.textContent = o.getAttribute(k); });
      Array.prototype.forEach.call(fForm.querySelectorAll('[data-ph-ja]'), function (el) { el.setAttribute('placeholder', el.getAttribute(kp)); });
      fKana.disabled = en();  // ふりがなは日本語のときだけ(英語では送らない)
      dateRows.forEach(function (r) { setBtnText(r); if (calOpen === r) renderCal(r); });
    };
    formLangUpdate();

    var setStep = function (n) {
      fForm.setAttribute('data-form-step', String(n));
      Array.prototype.forEach.call(fForm.querySelectorAll('[data-form-panel]'), function (p) { p.hidden = p.getAttribute('data-form-panel') !== String(n); });
      closeCal(false);
      formModal.scrollTop = 0;
    };
    var openForm = function (type) {
      if (type) { var r = fForm.querySelector('input[name="type"][value="' + type + '"]'); if (r) r.checked = true; }
      syncForm();
      setStep(1);
      formModal.showModal();
    };
    // 内覧予約のボタン(ヘッダー・メニュー・追従・間取りポップアップ・お問い合わせ)は、どれもページを移動せずその場でフォームを開く
    Array.prototype.forEach.call(doc.querySelectorAll('[data-form-open]'), function (btn) {
      btn.setAttribute('aria-haspopup', 'dialog');
      btn.addEventListener('click', function (e) { e.preventDefault(); openForm(btn.getAttribute('data-form-open')); });
    });
    formModal.querySelector('[data-form-close]').addEventListener('click', function () { formModal.close(); });
    formModal.addEventListener('click', function (e) { if (e.target === formModal) formModal.close(); });  // シートの外を押したら閉じる

    // 希望日は「内覧予約」のときだけ / 国「その他」のときは入力欄を出す
    var syncForm = function () {
      var t = fForm.querySelector('input[name="type"]:checked');
      var type = t ? t.value : 'viewing';
      fViewing.hidden = type !== 'viewing';
      fCountryOther.hidden = fCountry.value !== 'OTHER';
      // 送信ボタンと、その下の「送信後の流れ」はご用件に合わせる
      Array.prototype.forEach.call(fForm.querySelectorAll('[data-form-for]'), function (el) { el.hidden = el.getAttribute('data-form-for') !== type; });
    };
    fForm.addEventListener('change', syncForm);

    // 入力の確認
    var mark = function (el, ok) {
      if (el.type === 'checkbox') el.closest('label').classList.toggle('is-invalid', !ok);
      else el.setAttribute('aria-invalid', ok ? 'false' : 'true');
      return ok;
    };
    var validate = function () {
      var bad = null;
      // 内覧予約のときは、第1希望の日付と時間が必須。第2・第3希望は任意
      if (!fViewing.hidden) {
        var r1 = dateRows[0];
        if (!mark(r1.btn, r1.input.value !== '') && !bad) bad = r1.btn;
        if (!mark(r1.time, r1.time.value !== '') && !bad) bad = r1.time;
      }
      Array.prototype.forEach.call(fForm.querySelectorAll('[data-form-panel="1"] [required]'), function (el) {
        var ok = el.type === 'checkbox' ? el.checked : (el.value.trim() !== '' && el.checkValidity());
        if (!mark(el, ok) && !bad) bad = el;
      });
      if (fEmail2.value && !mark(fEmail2, fEmail2.value.trim() === fEmail.value.trim()) && !bad) bad = fEmail2;
      return bad;
    };
    fForm.addEventListener('input', function (e) { if (e.target.getAttribute('aria-invalid') === 'true') mark(e.target, e.target.value.trim() !== ''); });

    // 確認画面の一覧を作る
    var esc = function (t) { var d = doc.createElement('div'); d.textContent = t; return d.innerHTML; };
    var optText = function (sel) { var o = sel.options[sel.selectedIndex]; return o && o.value ? o.textContent : ''; };
    var buildReview = function () {
      var rows = [];
      var add = function (ja, enl, v) { if (v) rows.push('<div><dt>' + (en() ? enl : ja) + '</dt><dd>' + esc(v) + '</dd></div>'); };
      var t = fForm.querySelector('input[name="type"]:checked');
      add('ご用件', 'Enquiry', t ? t.getAttribute(en() ? 'data-en' : 'data-ja') : '');
      if (!fViewing.hidden) {
        [1, 2, 3].forEach(function (n) {
          var r = dateRows[n - 1], d = r.input.value ? fmtDate(r.input.value) : '', tm = r.time.value;
          var v = d && tm ? d + (en() ? ', ' : '') + tm : d || tm;  // JA は 2026年12月5日（土）14:00 / EN は Sat, 5 Dec 2026, 14:00
          add('第' + n + '希望（日本時間）', ['1st', '2nd', '3rd'][n - 1] + ' choice (Japan time)', v);
        });
      }
      add('ご質問・ご要望', 'Message', fForm.querySelector('[name="message"]').value.trim());
      add('お名前', 'Name', (fForm.querySelector('[name="family"]').value + ' ' + fForm.querySelector('[name="given"]').value).trim());
      if (!en()) add('ふりがな', 'Furigana', fKana.value.trim());
      add('お住まいの国・地域', 'Country', fCountry.value === 'OTHER' ? fCountryOther.value.trim() : optText(fCountry));
      add('メールアドレス', 'Email', fEmail.value.trim());
      add('電話番号', 'Phone', fForm.querySelector('[name="tel"]').value.trim());
      fReview.innerHTML = rows.join('');
    };
    fForm.querySelector('[data-form-next]').addEventListener('click', function () {
      var bad = validate();
      if (bad) { bad.focus(); return; }
      buildReview();
      setStep(2);
    });
    fForm.querySelector('[data-form-back]').addEventListener('click', function () { setStep(1); });

    // 送信 → 完了ページ(thanks.html?type=…)。個人情報は URL に載せない
    var fSubmit = fForm.querySelector('[data-form-submit]');
    var fSending = fSubmit.querySelector('.p-form__sending');
    var fError = fForm.querySelector('[data-form-error]');
    fForm.querySelector('[data-form-testnote]').hidden = !!FORM_ENDPOINT;
    var sending = false;
    var setSending = function (on) {
      sending = on;
      fSubmit.disabled = on;
      fSending.hidden = !on;
      fSubmit.classList.toggle('is-sending', on);
    };
    var goThanks = function () {
      var t = fForm.querySelector('input[name="type"]:checked');
      try { sessionStorage.setItem('sgbLead', '1'); } catch (err) {}  // 完了ページで Meta の Lead を1回だけ送るための目印(直接開いた・再読み込みでは送らない)
      location.href = 'thanks.html?type=' + encodeURIComponent(t ? t.value : 'viewing') + '&lang=' + root.lang;
    };
    fForm.addEventListener('submit', function (e) {
      e.preventDefault();
      if (sending || fForm.getAttribute('data-form-step') !== '2') return;
      fError.hidden = true;
      if (!FORM_ENDPOINT) { goThanks(); return; }
      setSending(true);
      var data = new FormData(fForm);
      data.append('lang', root.lang);
      data.append('page', location.origin + location.pathname);
      data.append('country_label', optText(fCountry));  // 国・地域は表示名でも送る(メールで読みやすく)
      fetch(FORM_ENDPOINT, { method: 'POST', body: data, headers: { Accept: 'application/json' } })
        .then(function (res) { if (!res.ok) throw new Error(res.status); goThanks(); })
        .catch(function () { setSending(false); fError.hidden = false; });
    });
  }

  /* ---------- SP: iOS Safari の下のツールバーに追従 CTA が隠れないよう持ち上げる(pr-h.net/catalog/ と同じ方法) ---------- */
  // 見えている範囲(visualViewport)の下端と、ページの枠の下端との差を --vv-bottom に入れる。
  // 120px を超える差はキーボードなどなので持ち上げない
  if (window.visualViewport) {
    var vv = window.visualViewport, vvRaf = 0;
    var updateVv = function () {
      vvRaf = 0;
      var gap = 0;
      if (window.innerWidth <= 768) {
        gap = Math.round(doc.documentElement.clientHeight - (vv.offsetTop + vv.height));
        if (gap < 0 || gap > 120) gap = 0;
      }
      if (root.style.getPropertyValue('--vv-bottom') !== gap + 'px') root.style.setProperty('--vv-bottom', gap + 'px');
    };
    var queueVv = function () { if (!vvRaf) vvRaf = requestAnimationFrame(updateVv); };
    vv.addEventListener('resize', queueVv);
    vv.addEventListener('scroll', queueVv);
    addEventListener('scroll', queueVv, { passive: true });
    updateVv();
  }

  /* ---------- 操作の種類: キーボードのときだけフォーカスの枠を出す(タップ・クリック後に枠を残さない) ---------- */
  doc.addEventListener('keydown', function (e) { if (e.key === 'Tab') root.classList.add('is-kbd'); });
  doc.addEventListener('pointerdown', function () { root.classList.remove('is-kbd'); });

  /* ---------- 間取りの「この階の写真」: 常に見える進み具合のバーと、前後の矢印 ---------- */
  // 端末のスクロールバーは iPhone・Mac では普段見えないので、スライドできることが分かるよう自前で出す。
  // バーのつまみをドラッグ / バーを押す / 矢印 / 写真のスワイプ(ドラッグ) のどれでも送れる
  Array.prototype.forEach.call(doc.querySelectorAll('.p-plans__thumbs'), function (strip) {
    var ui = doc.createElement('div');
    ui.className = 'p-plans__strip-ui';
    var arrow = function (d) { return '<svg viewBox="0 0 8 14" aria-hidden="true" focusable="false"><path d="' + (d < 0 ? 'M7 1 1 7l6 6' : 'M1 1l6 6-6 6') + '" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>'; };
    ui.innerHTML = '<button class="p-plans__strip-btn" type="button" data-dir="-1" aria-label="前の写真 / Previous">' + arrow(-1) + '</button>' +
      '<div class="p-plans__strip-track" aria-hidden="true"><span class="p-plans__strip-thumb"></span></div>' +
      '<button class="p-plans__strip-btn" type="button" data-dir="1" aria-label="次の写真 / Next">' + arrow(1) + '</button>';
    strip.parentNode.insertBefore(ui, strip.nextSibling);
    var track = ui.querySelector('.p-plans__strip-track');
    var thumb = ui.querySelector('.p-plans__strip-thumb');
    var prev = ui.querySelector('[data-dir="-1"]');
    var next = ui.querySelector('[data-dir="1"]');
    var update = function () {
      var max = strip.scrollWidth - strip.clientWidth;
      ui.hidden = max <= 2;
      if (ui.hidden) return;
      var ratio = strip.clientWidth / strip.scrollWidth;
      // iPhone の端での跳ね返り中は scrollLeft が 0 未満・最大値超えになるので、0〜最大に収めてからつまみの位置を出す(バーの外へはみ出さない)
      var pos = Math.max(0, Math.min(max, strip.scrollLeft));
      thumb.style.width = (ratio * 100) + '%';
      thumb.style.left = ((pos / max) * (1 - ratio) * 100) + '%';
      prev.disabled = pos <= 2;
      next.disabled = pos >= max - 2;
    };
    strip.addEventListener('scroll', function () { requestAnimationFrame(update); }, { passive: true });
    addEventListener('resize', update);
    addEventListener('load', update);
    Array.prototype.forEach.call(strip.querySelectorAll('img'), function (im) { im.addEventListener('load', update); });
    update();
    ui.addEventListener('click', function (e) {
      var b = e.target.closest('[data-dir]');
      if (b) strip.scrollBy({ left: (+b.getAttribute('data-dir')) * strip.clientWidth * 0.8, behavior: 'smooth' });
    });
    // バー: 押した位置へ / つまみをドラッグ
    var dragging = false, grabX = 0;
    var moveTo = function (clientX) {
      var r = track.getBoundingClientRect();
      var tw = thumb.getBoundingClientRect().width;
      var x = Math.max(0, Math.min(r.width - tw, clientX - r.left - grabX));
      strip.style.scrollBehavior = 'auto';
      strip.scrollLeft = (x / (r.width - tw || 1)) * (strip.scrollWidth - strip.clientWidth);
      strip.style.scrollBehavior = '';
    };
    track.addEventListener('pointerdown', function (e) {
      var tr = thumb.getBoundingClientRect();
      grabX = (e.target === thumb) ? e.clientX - tr.left : tr.width / 2;
      dragging = true; track.classList.add('is-dragging');
      try { track.setPointerCapture(e.pointerId); } catch (err) {}
      moveTo(e.clientX);
      e.preventDefault();
    });
    track.addEventListener('pointermove', function (e) { if (dragging) moveTo(e.clientX); });
    var stop = function () { dragging = false; track.classList.remove('is-dragging'); };
    track.addEventListener('pointerup', stop);
    track.addEventListener('pointercancel', stop);
  });
})();
