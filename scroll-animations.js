
/**
 * Custom Scroll Animate using animate.css.
 * Add .scroll-animations once to the root wrapper (recommended: <main>).
 * Change threshold below to set how much of an element must be visible.
 *
 * Individual elements:
 *   data-animate="fadeInUp"         Animate.css effect (required)
 *   data-animate-duration="800"     Duration in milliseconds
 *   data-animate-delay="200"        Delay in milliseconds
 *   data-animate-repeat="2"         Repeat count or "infinite" (standalone only)
 *   data-animate-priority="1"       Reveal order among eligible sequence items
 *
 * Sequence parent (cannot also have data-animate):
 *   data-animate-sequence="forward"  "forward", "reverse", or empty for forward
 *   data-animate-interval="150"     Milliseconds between starts; omitted waits
 *                                    for completion; 0 starts eligible items together
 *
 * Example:
 *   <div data-animate-sequence="forward" data-animate-interval="150">
 *     <div data-animate="fadeInUp" data-animate-priority="2">First</div>
 *     <div data-animate="zoomIn" data-animate-priority="1">Second</div>
 *   </div>
 *
 * Sequence items animate once and only after reaching the viewport threshold.
 * Priority and interval only apply within a sequence; data settings override CSS.
 */
(function () {
  "use strict";

  const threshold = 0.4;

  function initScrollAnimations() {
    const wrapper = document.querySelector(".scroll-animations");
    if (!wrapper) return;

    const elements = wrapper.querySelectorAll("[data-animate]");
    if (!elements.length) return;

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    if (!("IntersectionObserver" in window)) return;

    // Check existing animate.css classes before adding our own.
    function warnClasses(element, inSequence) {
      const classes = Array.from(element.classList)
        .filter((name) => name.startsWith("animate__"));

      if (!classes.length) return;

      console.warn(
        "[ScrollAnimate] Use data attributes instead of animate.css classes:",
        element
      );

      const effect = element.dataset.animate;
      const utilities = /^(animated|infinite|repeat-[123]|fast|faster|slow|slower|delay-[1-5]s)$/;
      const existingEffect = classes.find(
        (name) => !utilities.test(name.slice(9))
      );

      if (existingEffect && existingEffect !== `animate__${effect}`) {
        console.warn(
          `[ScrollAnimate] ${existingEffect} conflicts with data-animate="${effect}".`,
          element
        );
        element.classList.remove(existingEffect);
      }

      const speeds = {
        faster: 500,
        fast: 800,
        slow: 2000,
        slower: 3000
      };

      const duration = element.dataset.animateDuration;
      const delay = element.dataset.animateDelay;
      const repeat = element.dataset.animateRepeat;

      classes.forEach((name) => {
        const utility = name.slice(9);

        if (duration !== undefined &&
            speeds[utility] !== undefined &&
            speeds[utility] !== Number(duration)) {
          console.warn(
            `[ScrollAnimate] ${name} conflicts with data-animate-duration="${duration}".`,
            element
          );
        }

        if (delay !== undefined &&
            /^delay-[1-5]s$/.test(utility) &&
            Number(utility[6]) * 1000 !== Number(delay)) {
          console.warn(
            `[ScrollAnimate] ${name} conflicts with data-animate-delay="${delay}".`,
            element
          );
        }

        if (utility === "infinite" || /^repeat-[123]$/.test(utility)) {
          const classRepeat = utility === "infinite"
            ? "infinite"
            : utility.slice(7);

          if (inSequence ||
              (repeat !== undefined && repeat !== classRepeat)) {
            console.warn(
              `[ScrollAnimate] ${name} conflicts with ${
                inSequence
                  ? "sequence repetition (always 1)"
                  : `data-animate-repeat="${repeat}"`
              }.`,
              element
            );
          }
        }
      });
    }

    function applyOptions(element, inSequence = false) {
      const { animateDuration, animateDelay, animateRepeat } = element.dataset;

      for (const [value, property] of [
        [animateDuration, "animation-duration"],
        [animateDelay, "animation-delay"]
      ]) {
        if (value !== undefined && value.trim() !== "" &&
            Number.isFinite(Number(value)) && Number(value) >= 0) {
          element.style.setProperty(property, `${Number(value)}ms`, "important");
        }
      }

      if (inSequence) {
        element.style.setProperty("animation-iteration-count", "1", "important");
      } else if (animateRepeat !== undefined) {
        const repeat = animateRepeat.trim().toLowerCase();

        if (repeat === "infinite" ||
            (Number.isInteger(Number(repeat)) && Number(repeat) > 0)) {
          element.style.setProperty("animation-iteration-count", repeat, "important");
        }
      }
    }

    function animate(element, inSequence = false, done) {
      const animation = element.dataset.animate;
      applyOptions(element, inSequence);

      if (done) {
        const finish = (event) => {
          if (event && event.target !== element) return;

          element.removeEventListener("animationend", finish);
          element.removeEventListener("animationcancel", finish);
          done();
        };

        element.addEventListener("animationend", finish);
        element.addEventListener("animationcancel", finish);
      }

      element.classList.add(
        "animate__animated",
        `animate__${animation}`
      );

      if (done) {
        const style = window.getComputedStyle(element);
        const durations = style.animationDuration.split(",");

        if (style.animationName === "none" ||
            durations.every((duration) => parseFloat(duration) === 0)) {
          element.dispatchEvent(new Event("animationcancel"));
        }
      }
    }

    // Each sequence maintains its own eligible queue and timing.
    const sequences = new Map();
    const membership = new Map();

    wrapper.querySelectorAll("[data-animate-sequence]").forEach((parent) => {
      if (parent.hasAttribute("data-animate")) return;

      const children = Array.from(parent.querySelectorAll("[data-animate]"))
        .filter((element) =>
          element.closest("[data-animate-sequence]") === parent
        );

      if (!children.length) return;

      const seen = new Map();

      children.forEach((element, index) => {
        membership.set(element, parent);

        const priority = element.dataset.animatePriority;
        if (priority === undefined || priority.trim() === "") return;

        const number = Number(priority);
        if (!Number.isInteger(number) || number < 1) return;

        if (seen.has(number)) {
          console.warn(
            `[ScrollAnimate] Duplicate priority ${number}; using DOM order to break ties.`,
            seen.get(number),
            element
          );
        } else {
          seen.set(number, element);
        }
      });

      const raw = parent.dataset.animateInterval;
      const interval = raw !== undefined && raw.trim() !== "" &&
        Number.isFinite(Number(raw)) && Number(raw) >= 0
          ? Number(raw)
          : null;

      sequences.set(parent, {
        pending: [],
        interval,
        reverse: parent.dataset.animateSequence === "reverse",
        order: new Map(children.map((element, index) => [element, index])),
        active: false,
        lastStart: null,
        timer: null
      });
    });

    function sequencePriority(element) {
      const raw = element.dataset.animatePriority;
      const number = Number(raw);

      return raw !== undefined && raw.trim() !== "" &&
        Number.isInteger(number) && number >= 1
          ? number
          : Infinity;
    }

    function playSequence(parent) {
      const state = sequences.get(parent);
      if (!state || !state.pending.length ||
          state.timer !== null || state.active) return;

      if (state.interval === 0) {
        while (state.pending.length) {
          animate(state.pending.shift(), true);
        }
        return;
      }

      if (state.interval !== null && state.lastStart !== null) {
        const remaining = state.interval - (performance.now() - state.lastStart);

        if (remaining > 0) {
          state.timer = window.setTimeout(() => {
            state.timer = null;
            playSequence(parent);
          }, remaining);
          return;
        }
      }

      const element = state.pending.shift();

      if (state.interval === null) {
        state.active = true;

        animate(element, true, () => {
          state.active = false;
          playSequence(parent);
        });
      } else {
        state.lastStart = performance.now();
        animate(element, true);
        playSequence(parent);
      }
    }

    const observer = new IntersectionObserver((entries) => {
      const ready = new Set();

      entries.forEach((entry) => {
        if (!entry.isIntersecting ||
            entry.intersectionRatio < threshold) return;

        const element = entry.target;
        const parent = membership.get(element);

        if (parent) {
          sequences.get(parent).pending.push(element);
          ready.add(parent);
        } else {
          animate(element);
        }

        observer.unobserve(element);
      });

      // Order newly eligible items before starting their sequence.
      ready.forEach((parent) => {
        const state = sequences.get(parent);

        state.pending.sort((a, b) => {
          const difference = sequencePriority(a) - sequencePriority(b);
          const order = Number.isNaN(difference) || difference === 0
            ? state.order.get(a) - state.order.get(b)
            : difference;

          return state.reverse ? -order : order;
        });

        playSequence(parent);
      });
    }, {
      threshold
    });

    elements.forEach((element) => {
      warnClasses(element, membership.has(element));
      observer.observe(element);
    });

    wrapper.classList.add("animations-ready");
  }

  function initialize() {
    initScrollAnimations();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialize, { once: true });
  } else {
    initialize();
  }
})();
