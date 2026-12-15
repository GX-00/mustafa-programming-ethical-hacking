const menuToggle = document.querySelector(".menu-toggle");
const navLinks = document.querySelector("#nav-links");

document.querySelectorAll(".video-frame iframe[data-src]").forEach((frame) => {
  frame.src = frame.dataset.src;
  delete frame.dataset.src;
});

if (menuToggle && navLinks) {
  menuToggle.addEventListener("click", () => {
    const isOpen = navLinks.classList.toggle("open");
    menuToggle.setAttribute("aria-expanded", String(isOpen));
  });

  navLinks.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      navLinks.classList.remove("open");
      menuToggle.setAttribute("aria-expanded", "false");
    });
  });
}
