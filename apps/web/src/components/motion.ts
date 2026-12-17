import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

export function reveal(image: HTMLImageElement, motion: "slide" | "push") {
  gsap.registerPlugin(ScrollTrigger);
  const hero = image.closest(".scene");
  return gsap.context(() => {
    const timeline = gsap.timeline({
      defaults: { duration: 0.85, ease: "power3.out" },
    });
    timeline
      .from(image, motion === "push" ? { scale: 1.08 } : { xPercent: -5 })
      .from(".copy h1 span", { y: 16, opacity: 0.72 }, 0)
      .from(
        ".seal",
        { scale: 0.75, rotation: -28, ease: "back.out(1.6)" },
        0.12,
      );
    if (hero)
      gsap.to(image, {
        yPercent: 5,
        ease: "none",
        scrollTrigger: {
          trigger: hero,
          start: "top top",
          end: "bottom top",
          scrub: 0.4,
        },
      });
  }, hero as HTMLElement);
}
