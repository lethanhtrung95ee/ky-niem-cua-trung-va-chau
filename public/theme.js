// Runs before anything is drawn, so a dark page never flashes white. src/lib/settings.ts keeps it up to date.
(function () {
  var theme = "auto", hour = new Date().getHours();
  try {
    theme = JSON.parse(localStorage.getItem("memories.settings") || "{}").theme || "auto";
  } catch (e) {}
  if (theme === "auto") theme = hour < 6 || hour >= 18 ? "dark" : "light";
  document.documentElement.dataset.theme = theme;
})();
