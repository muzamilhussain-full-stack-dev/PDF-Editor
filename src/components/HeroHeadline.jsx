"use client";

import { useRef } from "react";

const HERO_WORDS = ["Free", "PDF", "Tools", "Online", "Right", "in", "Your", "Browser"];

/*
 * Hero headline with a one-shot letter effect: entering a letter plays a
 * single colour cycle (colour appears, holds, then fades back to the
 * resting ink colour) with a bounce, and its neighbours lift slightly.
 * The effect is triggered on mouseenter only, so while the cursor stays
 * on one letter nothing retriggers — a new cycle needs the cursor to
 * leave and come back. Moving across letters triggers each newly
 * entered letter once.
 */
export default function HeroHeadline() {
  const rootRef = useRef(null);

  const play = (el, className) => {
    if (!el) return;
    // A neighbour lift must never replace a letter's own ~2s active
    // cycle — that would cut its colour short and kill the fading
    // trail behind the cursor.
    if (
      className === "dp-letter-neighbour" &&
      el.classList.contains("dp-letter-active")
    ) {
      return;
    }
    el.classList.remove("dp-letter-active", "dp-letter-neighbour", "dp-letter-spent");
    if (className === "dp-letter-active") {
      // Fresh random colour each entry, like the reference site.
      el.style.setProperty("--hue", String(Math.floor(Math.random() * 360)));
    }
    // Restart the animation even if the class was already present.
    void el.offsetWidth;
    el.classList.add(className);
  };

  const handleEnter = (event) => {
    const letter = event.currentTarget;
    const letters = rootRef.current?.querySelectorAll(".dp-hero-letter");
    if (!letters) return;
    const index = Array.prototype.indexOf.call(letters, letter);
    play(letters[index - 1], "dp-letter-neighbour");
    play(letters[index + 1], "dp-letter-neighbour");
    play(letter, "dp-letter-active");
  };

  const handleAnimationEnd = (event) => {
    event.currentTarget.classList.remove(
      "dp-letter-active",
      "dp-letter-neighbour"
    );
    // Block the CSS :hover fallback from starting a second cycle while
    // the cursor is still on this letter; cleared on mouseleave.
    if (event.animationName === "dp-letter-hover") {
      event.currentTarget.classList.add("dp-letter-spent");
    }
  };

  const handleLeave = (event) => {
    event.currentTarget.classList.remove("dp-letter-spent");
  };

  let letterIndex = -1;

  return (
    <h1
      ref={rootRef}
      className="mt-5 text-[2.55rem] font-extrabold leading-[1.1] sm:mt-6 tracking-tight text-ink sm:text-6xl lg:text-7xl"
      aria-label="Free PDF Tools Online Right in Your Browser"
    >
      <span aria-hidden="true">
        {HERO_WORDS.map((word, wi) => (
          <span key={wi} className="inline-block whitespace-nowrap">
            {word.split("").map((ch, ci) => {
              letterIndex += 1;
              return (
                <span
                  key={ci}
                  className="dp-hero-letter"
                  style={{ "--i": letterIndex }}
                  onMouseEnter={handleEnter}
                  onMouseLeave={handleLeave}
                  onAnimationEnd={handleAnimationEnd}
                >
                  {ch}
                </span>
              );
            })}
            {wi < HERO_WORDS.length - 1 ? "\u00A0" : ""}
          </span>
        ))}
      </span>
    </h1>
  );
}
