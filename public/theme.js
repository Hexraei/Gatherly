// Runs before first paint so the saved theme never flashes. Kept external because the CSP forbids inline scripts.
try {
  var t = localStorage.getItem("gatherly-theme");
  if (t === "dark" || t === "light") document.documentElement.setAttribute("data-theme", t);
} catch (e) {
  /* storage blocked: follow the system setting */
}
