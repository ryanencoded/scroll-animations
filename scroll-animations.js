
/**
 * Custom Scroll Animate using animate.css.
 * Add .scroll-animations to the root wrapper (recommended: main).
 * Set the viewport threshold below to control when animations trigger.
 *
 * Individual elements:
 *   data-animate="fadeInUp"       Animate.css effect (required)
 *   data-animate-duration="800"   Duration in milliseconds
 *   data-animate-delay="200"      Delay in milliseconds
 *   data-animate-repeat="2"       Repeat count or "infinite"
 *   data-animate-position="1"     Position within a sequence (starts at 1)
 *
 * Sequence parent (cannot also have data-animate):
 *   data-animate-sequence="forward"  "forward", "reverse", or empty for forward
 *   data-animate-interval="150"     Milliseconds between starts; omitted/0
 *                                   waits for the previous animation to finish
 *
 * Example:
 *   <div data-animate-sequence="forward" data-animate-interval="150">
 *     <div data-animate="fadeInUp">First</div>
 *     <div data-animate="zoomIn" data-animate-duration="500">Second</div>
 *   </div>
 *
 * Sequence children always animate once; repeat settings are ignored.
 * Sequence-only attributes have no effect outside a sequence.
 * Explicit data settings override conflicting CSS animation timing.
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

    // Apply optional settings without changing existing CSS defaults.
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

    // Preserve the original class-based animation trigger.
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

      // Zero-duration animations do not fire animationend.
      if (done) {
        const style = window.getComputedStyle(element);
        const durations = style.animationDuration.split(",");

        if (style.animationName === "none" ||
            durations.every((duration) => parseFloat(duration) === 0)) {
          element.dispatchEvent(new Event("animationcancel"));
        }
      }
    }

    // Resolve sequence positions, then optionally reverse the order.
    function sequenceChildren(parent) {
      const children = Array.from(parent.querySelectorAll("[data-animate]"))
        .filter((element) => element.closest("[data-animate-sequence]") === parent);

      const slots = Array(children.length).fill(null);
      const positioned = [];
      const unpositioned = [];

      children.forEach((element) => {
        const raw = element.dataset.animatePosition;
        const position = Number(raw);

        if (raw && Number.isInteger(position) &&
            position >= 1 && position <= children.length) {
          positioned.push({ element, position });
        } else {
          unpositioned.push(element);
        }
      });

      // Explicit positions take priority; duplicates use the next free slot.
      positioned.sort((a, b) => a.position - b.position);

      positioned.forEach(({ element, position }) => {
        let index = position - 1;

        while (index < slots.length && slots[index]) index++;
        if (index === slots.length) {
          index = slots.findIndex((slot) => !slot);
        }

        slots[index] = element;
      });

      slots.forEach((element, index) => {
        if (!element) slots[index] = unpositioned.shift();
      });

      if (parent.dataset.animateSequence === "reverse") {
        slots.reverse();
      }

      return slots;
    }

    // Play sequence using either completion or interval timing.
    function playSequence(parent) {
      const children = sequenceChildren(parent);
      const raw = parent.dataset.animateInterval;

      const interval = raw !== undefined &&
        Number.isFinite(Number(raw)) && Number(raw) > 0
          ? Number(raw)
          : 0;

      if (interval > 0) {
        children.forEach((element, index) => {
          window.setTimeout(() => animate(element, true), index * interval);
        });
      } else {
        let index = 0;

        function next() {
          if (index < children.length) {
            animate(children[index++], true, next);
          }
        }

        next();
      }
    }

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;

        const element = entry.target;

        if (element.hasAttribute("data-animate-sequence")) {
          playSequence(element);
        } else {
          animate(element);
        }

        observer.unobserve(element);
      });
    }, {
      threshold
    });

    // Observe standalone elements as before.
    elements.forEach((element) => {
      if (!element.closest("[data-animate-sequence]")) {
        observer.observe(element);
      }
    });

    // Sequence parents trigger their children instead.
    wrapper.querySelectorAll("[data-animate-sequence]").forEach((parent) => {
      if (!parent.hasAttribute("data-animate") && sequenceChildren(parent).length) {
        observer.observe(parent);
      }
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
