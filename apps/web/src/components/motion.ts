export function reveal(image: HTMLImageElement, motion: "slide" | "push") {
  const transform = motion === "push" ? "scale(1.07)" : "translateY(5%)";
  return image.animate([{ transform }, { transform: "none" }], {
    duration: 1100,
    easing: "ease-out",
  });
}
