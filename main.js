// ---------- SETTINGS: change these when the studio changes something ----------

const PHONE = "919368185929";

// Web app URL of the Google Sheet. Steps are in google-sheet-setup/SETUP.md.
// While this is empty, bookings are emailed to BOOKING_EMAIL.
const BOOKING_URL = "";
const BOOKING_EMAIL = "abhaypoonia902@gmail.com";
// FormSubmit hash from the activation email. Use this instead of the naked Gmail address.
const BOOKING_FORM = "3756fd70f3d00427f223c35271e5ffbb";

// 0 = Sunday. Use [] if the gym is open every day.
// Also update "Closed on Sunday" and the hours block in index.html.
const CLOSED_DAYS = [0];

// Minutes from midnight. Example: 17 * 60 + 30 is 5:30 pm.
const SESSIONS = [
  { start: 6 * 60, end: 10 * 60, opens: "6:00 am", closes: "10:00 am" },
  { start: 17 * 60 + 30, end: 22 * 60, opens: "5:30 pm", closes: "10:00 pm" }
];

// Studio photos. Entrance shots stay from the Google listing.
const PHOTOS = [
  { file: "studio-1.jpg", text: "Studio entrance on Lane 5" },
  { file: "studio-3.jpg", text: "Look Fit and Feel Fit" },
  { file: "strength-floor.jpg", text: "Strength floor" },
  { file: "strength-machines.jpg", text: "Strength machines" },
  { file: "strength-room.jpg", text: "Machine room" },
  { file: "strength-weights.jpg", text: "Free weights and benches" },
  { file: "strength-turf.jpg", text: "Strength stations" },
  { file: "cardio-floor.jpg", text: "Cardio floor" },
  { file: "zumba-hall.jpg", text: "Zumba and activity hall" }
];


// ---------- LIGHT / DARK MODE ----------

const themeButton = document.querySelector(".theme-toggle");

function showTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  if (!themeButton) return;
  const dark = theme === "dark";
  themeButton.setAttribute("aria-pressed", String(dark));
  themeButton.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
  const themeColor = document.querySelector('meta[name="theme-color"]');
  if (themeColor) themeColor.setAttribute("content", dark ? "#101816" : "#10201b");
}

showTheme(document.documentElement.getAttribute("data-theme") || "light");

if (themeButton) {
  themeButton.addEventListener("click", function () {
    const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    try { localStorage.setItem("panks-theme", next); } catch (error) {}
    showTheme(next);
  });
}


// ---------- MOBILE MENU ----------

const menuButton = document.querySelector(".menu-button");
const nav = document.getElementById("site-nav");

function setMenu(open) {
  nav.classList.toggle("is-open", open);
  document.body.classList.toggle("menu-open", open);
  menuButton.setAttribute("aria-expanded", String(open));
  menuButton.textContent = open ? "Close" : "Menu";
}

if (menuButton && nav) {
  menuButton.addEventListener("click", function () {
    setMenu(!nav.classList.contains("is-open"));
  });

  nav.addEventListener("click", function (event) {
    if (event.target.closest("a")) setMenu(false);
  });

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") setMenu(false);
  });

  window.addEventListener("resize", function () {
    if (window.matchMedia("(min-width: 861px)").matches) setMenu(false);
  });
}


// ---------- OPEN / CLOSED STATUS (always uses India time) ----------

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function getIndiaTime() {
  // India is UTC + 5:30 all year, so shift the clock and read the UTC values.
  const india = new Date(Date.now() + 330 * 60 * 1000);
  return {
    day: india.getUTCDay(),
    minutes: india.getUTCHours() * 60 + india.getUTCMinutes()
  };
}

function getStatus(day, minutes) {
  if (!CLOSED_DAYS.includes(day)) {
    for (const session of SESSIONS) {
      if (minutes < session.start) return { open: false, text: "Closed now. Opens at " + session.opens + "." };
      if (minutes < session.end) return { open: true, text: "Open now until " + session.closes + "." };
    }
  }

  // Finished for today, so find the next day the gym is open.
  let nextDay = (day + 1) % 7;
  let label = "tomorrow";
  while (CLOSED_DAYS.includes(nextDay)) {
    nextDay = (nextDay + 1) % 7;
    label = "on " + DAY_NAMES[nextDay];
  }
  return { open: false, text: "Closed now. Opens " + label + " at " + SESSIONS[0].opens + "." };
}

function showStatus() {
  const time = getIndiaTime();
  const status = getStatus(time.day, time.minutes);

  document.querySelectorAll("[data-status]").forEach(function (badge) {
    if (badge.textContent !== status.text) badge.textContent = status.text;
    badge.classList.toggle("is-open", status.open);
  });

  // "Now" marker on the timings strip, which runs from 6 am to 10 pm.
  const now = document.getElementById("now");
  if (!now) return;
  const position = (time.minutes - 360) / 960 * 100;
  now.hidden = position < 0 || position > 100 || CLOSED_DAYS.includes(time.day);
  now.style.left = position + "%";
}

if (document.querySelector("[data-status]") || document.getElementById("now")) {
  showStatus();
  setInterval(showStatus, 30000);
}


// ---------- PLAN PICKER (prices come from the fees table) ----------

const picker = document.getElementById("picker");
const studentBox = document.getElementById("is-student");
const PLATES = { 1: 1, 3: 2, 6: 3, 12: 4 };

function showPlan() {
  const months = picker.elements.months.value;
  const column = studentBox.checked ? ".student-fee" : ".office";
  const fee = document.querySelector("#fee-" + months + " " + column).textContent;

  document.getElementById("picker-fee").textContent = fee;
  document.getElementById("picker-text").textContent =
    "for " + months + (months === "1" ? " month" : " months") + " of strength training";

  // scene.js reads this number and loads that many plates.
  document.getElementById("stage").dataset.plates = PLATES[months];

  // booking.js opens with this plan selected.
  let plan = "Strength, " + months + " months";
  if (months === "1") plan = studentBox.checked ? "Strength, 1 month (school student)" : "Strength, 1 month (office)";
  document.getElementById("join-plan").dataset.book = plan;
}

if (picker && studentBox) {
  picker.addEventListener("change", showPlan);

  picker.addEventListener("submit", function (event) {
    event.preventDefault();
  });

  showPlan();
}


// ---------- PHOTOS ----------

const photoGrid = document.getElementById("photo-grid");
if (photoGrid) {
  if (!photoGrid.querySelector("figure")) {
    PHOTOS.forEach(function (photo) {
      const figure = document.createElement("figure");
      const image = document.createElement("img");
      const caption = document.createElement("figcaption");

      image.src = "images/" + photo.file;
      image.alt = photo.text + " at Pank's Studio, Dehradun";
      image.loading = "lazy";
      image.width = 1200;
      image.height = 900;
      caption.textContent = photo.text;

      figure.append(image, caption);
      photoGrid.append(figure);
    });
  }

  photoGrid.querySelectorAll("figure").forEach(function (figure) {
    const caption = figure.querySelector("figcaption");
    figure.tabIndex = 0;
    figure.setAttribute("role", "button");
    figure.setAttribute("aria-label", "View larger photo: " + (caption ? caption.textContent : "studio photo"));
  });

  const photos = document.getElementById("photos");
  if (photos) photos.hidden = photoGrid.querySelectorAll("figure").length === 0;

  const viewer = document.getElementById("photo-view");
  if (viewer) {
    const viewerImage = viewer.querySelector("img");
    const viewerText = viewer.querySelector("p");

    function openPhoto(figure) {
      const image = figure.querySelector("img");
      viewerImage.src = image.src;
      viewerImage.alt = image.alt;
      viewerText.textContent = figure.querySelector("figcaption").textContent;
      viewer.showModal();
    }

    photoGrid.addEventListener("click", function (event) {
      const figure = event.target.closest("figure");
      if (figure) openPhoto(figure);
    });

    photoGrid.addEventListener("keydown", function (event) {
      if (event.key !== "Enter" && event.key !== " ") return;
      const figure = event.target.closest("figure");
      if (!figure) return;
      event.preventDefault();
      openPhoto(figure);
    });

    viewer.querySelector(".photo-view-close").addEventListener("click", function () {
      viewer.close();
    });

    viewer.addEventListener("click", function (event) {
      if (event.target === viewer) viewer.close();
    });
  }
}
