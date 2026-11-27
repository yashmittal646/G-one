// Runs before the page draws, so a light-mode visitor never sees a dark flash.
(function () {
  var theme = "dark";
  try {
    var choice = localStorage.getItem("g-one.theme") || "dark";
    theme = choice === "system" ? (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark") : choice;
  } catch (e) {}
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
})();
