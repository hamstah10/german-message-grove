## Rules for this folder

- **Motion.** Public-page animation is CSS only, through the utilities at the end of `src/styles.css` (`hero-stage`, `stagger`, `swap-in`, `reveal`, `lift`); `reveal` is gated by `@supports (animation-timeline: view())` and everything stops under `prefers-reduced-motion`. Why: content must never stay hidden without JavaScript or scroll-timeline support.
