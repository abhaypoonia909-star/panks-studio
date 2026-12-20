// Apply the saved theme before the page paints. Default is light.
(function () {
  var theme = "light";
  try {
    theme = localStorage.getItem("panks-theme") || "light";
  } catch (error) {}
  if (theme !== "dark") theme = "light";
  document.documentElement.setAttribute("data-theme", theme);
})();
