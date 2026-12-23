// Booking form. Uses PHONE, BOOKING_URL, BOOKING_EMAIL, BOOKING_FORM, CLOSED_DAYS and SESSIONS from main.js.
//
// If BOOKING_URL is set, the booking goes to the Google Sheet and the owner email.
// Otherwise the booking is emailed through FormSubmit to BOOKING_EMAIL. WhatsApp is not used.

const bookingForm = document.getElementById("booking-form");
const bookingResult = document.getElementById("booking-result");
const confirmButton = document.getElementById("confirm");
const fields = bookingForm ? bookingForm.elements : null;

const SHORT_DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const SHORT_MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const PLANS = [
  "Strength, free day",
  "Strength, 2 days",
  "Strength, 1 month (office)",
  "Strength, 1 month (school student)",
  "Strength, 3 months",
  "Strength, 6 months",
  "Strength, 12 months",
  "Zumba, 1 day",
  "Zumba, 1 month"
];

function validPlan(item) {
  return PLANS.indexOf(item) !== -1 ? item : "Strength, free day";
}

let sending = false;
let bookingId = "";


// ---------- READ AND CHECK THE FORM ----------

// Accepts 98765 43210, 098765 43210 and +91 98765 43210.
function cleanPhone(text) {
  return text.replace(/[\s-]/g, "").replace(/^(\+91|91(?=\d{10}$)|0)/, "");
}

function isZumba(item) {
  return item.indexOf("Zumba") === 0;
}

// Booking days follow India time, the same clock as the open/closed badge.
function indiaNow() {
  return new Date(Date.now() + 330 * 60 * 1000);
}

// India date as YYYY-MM-DD. Do not use toISOString(), which can change the day.
function dateKey(date) {
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return date.getUTCFullYear() + "-" + month + "-" + day;
}

function todayIndia() {
  const now = indiaNow();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

function formatDay(key) {
  const parts = key.split("-");
  const date = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])));
  return SHORT_DAY_NAMES[date.getUTCDay()] + ", " + date.getUTCDate() + " " + SHORT_MONTH_NAMES[date.getUTCMonth()];
}

function minutesNow() {
  const now = indiaNow();
  return now.getUTCHours() * 60 + now.getUTCMinutes();
}

function sessionEnded(session) {
  return minutesNow() >= session.end;
}

function bothSessionsEnded() {
  return SESSIONS.every(sessionEnded);
}

function fillDays() {
  const selected = fields.day.value;
  fields.day.replaceChildren();

  const empty = document.createElement("option");
  empty.value = "";
  empty.textContent = "Select a day";
  fields.day.appendChild(empty);

  const start = todayIndia();
  for (let i = 0; i < 7; i++) {
    const date = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate() + i));
    const option = document.createElement("option");
    option.value = dateKey(date);
    option.textContent = formatDay(option.value);
    option.disabled = CLOSED_DAYS.indexOf(date.getUTCDay()) !== -1 || (i === 0 && bothSessionsEnded());
    fields.day.appendChild(option);
  }

  const chosen = fields.day.querySelector('option[value="' + selected + '"]');
  fields.day.value = chosen && !chosen.disabled ? selected : "";
}

function updateTimes() {
  const morning = fields.time.querySelector('option[value="Morning"]');
  const evening = fields.time.querySelector('option[value="Evening"]');
  const isToday = fields.day.value === dateKey(todayIndia());
  morning.disabled = isToday && sessionEnded(SESSIONS[0]);
  evening.disabled = isToday && sessionEnded(SESSIONS[1]);
  if ((fields.time.value === "Morning" && morning.disabled) ||
      (fields.time.value === "Evening" && evening.disabled)) {
    fields.time.value = "";
  }
}

function updateVisitFields() {
  const zumba = isZumba(fields.plan.value);
  document.getElementById("day-field").hidden = zumba;
  document.getElementById("time-field").hidden = zumba;
  document.getElementById("zumba-day-note").hidden = !zumba;
  if (zumba) {
    fields.day.value = "";
    fields.time.value = "";
    return;
  }
  fillDays();
  updateTimes();
}

function getBooking() {
  const zumba = isZumba(fields.plan.value);
  return {
    id: bookingId,
    item: validPlan(fields.plan.value),
    name: fields.name.value.trim().replace(/\s+/g, " "),
    phone: cleanPhone(fields.phone.value),
    email: fields.email.value.trim(),
    day: zumba ? "" : fields.day.value,
    time: zumba ? "" : fields.time.value,
    request: fields.request.value.trim(),
    website: fields.website.value
  };
}

// Returns one message per wrong field. Code.gs checks the same rules again.
function findErrors(booking) {
  const errors = {};
  if (!/^\p{L}[\p{L}\p{M} .'-]{1,59}$/u.test(booking.name)) errors.name = "Enter your name using letters only.";
  if (!/^[6-9]\d{9}$/.test(booking.phone)) errors.phone = "Enter a 10-digit mobile number.";
  if (booking.email && !/^[A-Za-z0-9][A-Za-z0-9._%+'-]*@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(booking.email)) {
    errors.email = "Enter a valid email, like you@example.com.";
  }
  if (!fields.agree.checked) errors.agree = "Tick the box to agree to the terms.";
  return errors;
}

function showFieldError(name, message) {
  const text = document.getElementById(name + "-error");
  if (!text || !fields[name]) return;
  text.textContent = message || "";
  text.hidden = !message;
  fields[name].setAttribute("aria-invalid", String(Boolean(message)));
}

function showErrors(errors) {
  ["name", "phone", "email", "agree"].forEach(function (name) {
    showFieldError(name, errors[name]);
  });
  const first = Object.keys(errors)[0];
  if (first && fields[first]) fields[first].focus();
  return Boolean(first);
}

function showPlanLabel() {
  const label = document.getElementById("booking-plan");
  if (label) label.textContent = "Booking: " + (fields.plan.value || "Strength, free day");
}


// ---------- OPEN ----------

function newBookingId() {
  return Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
}

function openBooking(item) {
  bookingId = newBookingId();
  fields.plan.value = validPlan(item);
  showPlanLabel();
  updateVisitFields();
  showErrors({});
  bookingForm.hidden = false;
  bookingResult.hidden = true;
  const target = document.getElementById("join") || bookingForm;
  target.scrollIntoView({ behavior: "smooth", block: "start" });
  document.getElementById("booking-title").focus();
}


// ---------- SEND ----------

function setSending(on) {
  sending = on;
  confirmButton.disabled = on;
  document.getElementById("confirm-text").textContent = on ? "Sending, please wait..." : "Confirm Booking";
}

function recentLocalBookings() {
  try {
    const now = Date.now();
    return JSON.parse(sessionStorage.getItem("panks-bookings") || "[]")
      .filter(function (time) { return now - time < 10 * 60 * 1000; });
  } catch (error) {
    return [];
  }
}

function tooManyLocalBookings() {
  return recentLocalBookings().length >= 3;
}

function rememberLocalBooking() {
  try {
    const recent = recentLocalBookings();
    recent.push(Date.now());
    sessionStorage.setItem("panks-bookings", JSON.stringify(recent));
  } catch (error) {}
}

function readJson(response) {
  if (!response.ok) throw new Error("bad response");
  return response.text().then(function (text) {
    return JSON.parse(text);
  });
}

function formSubmitPayload(booking) {
  return {
    _subject: "New Pank's Studio booking: " + booking.name + " · " + booking.item,
    _template: "table",
    _captcha: "false",
    _honey: booking.website,
    Plan: booking.item,
    Name: booking.name,
    Phone: booking.phone,
    Email: booking.email || "None",
    Day: booking.day ? formatDay(booking.day) + " (" + booking.day + ")" : "None",
    Time: booking.time || "None",
    Request: booking.request || "None",
    "School ID needed": booking.item.indexOf("school student") !== -1 ? "Yes" : "No",
    "Booking ID": booking.id,
    Page: location.pathname.split("/").pop() || "index.html"
  };
}

function postFormSubmit(booking) {
  return fetch("https://formsubmit.co/ajax/" + encodeURIComponent(BOOKING_FORM), {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(formSubmitPayload(booking))
  }).then(readJson);
}

// FormSubmit can drop a request or take more than a minute. Retry before telling the customer it failed.
function postFormSubmitWithRetry(booking, attempt) {
  return postFormSubmit(booking).catch(function (error) {
    if (attempt >= 3) throw error;
    return new Promise(function (resolve) {
      setTimeout(resolve, 1200 * attempt);
    }).then(function () {
      return postFormSubmitWithRetry(booking, attempt + 1);
    });
  });
}

function sendBooking(booking) {
  // Hidden field that people never see. Only spam bots fill it in.
  if (booking.website) return showResult(booking, "saved");
  if (tooManyLocalBookings()) {
    return showResult(booking, "failed", "Too many bookings were sent. Call the studio to book.");
  }

  setSending(true);
  const request = BOOKING_URL
    ? fetch(BOOKING_URL, { method: "POST", body: JSON.stringify(booking) })
        .then(readJson)
        .then(function (result) {
          if (result && result.ok) {
            rememberLocalBooking();
            showResult(booking, "saved");
          } else showResult(booking, "failed", result && result.message);
        })
    : postFormSubmitWithRetry(booking, 1)
        .then(function (result) {
          if (result && (result.success === true || result.success === "true")) {
            rememberLocalBooking();
            showResult(booking, "saved");
          } else if (result && /activat/i.test(String(result.message || ""))) {
            showResult(booking, "failed", "The booking email is not ready yet. Call the studio to book.");
          } else showResult(booking, "failed", "The booking email could not be sent. Call the studio to book.");
        });

  request
    .catch(function () {
      showResult(booking, "failed", "The booking could not be sent. Call the studio to book.");
    })
    .finally(function () {
      setSending(false);
    });
}


// ---------- RESULT ----------

const RESULTS = {
  saved: {
    title: "Booking request received",
    text: "The studio has your details by email and will confirm your booking.",
    button: "Call the studio"
  },
  failed: {
    title: "We could not send your booking",
    text: "The internet connection may be slow. Call the studio to book.",
    button: "Call the studio"
  }
};

function showOptionalRow(rowId, valueId, value) {
  document.getElementById(rowId).hidden = !value;
  document.getElementById(valueId).textContent = value || "";
}

// message is the reason from the Google script, if there is one.
function showResult(booking, type, message) {
  const result = RESULTS[type];
  document.getElementById("result-title").textContent = result.title;
  document.getElementById("result-text").textContent = message || result.text;
  document.getElementById("result-item").textContent = booking.item;
  document.getElementById("result-name").textContent = booking.name;
  document.getElementById("result-phone").textContent = booking.phone;
  showOptionalRow("result-email-row", "result-email", booking.email);
  showOptionalRow("result-day-row", "result-day", booking.day ? formatDay(booking.day) : "");
  showOptionalRow("result-time-row", "result-time", booking.time);
  showOptionalRow("result-request-row", "result-request", booking.request);
  document.getElementById("result-id-card").hidden = !booking.item.includes("school student");

  const link = document.getElementById("result-action");
  link.textContent = result.button;
  link.href = "tel:+91" + PHONE.slice(2);

  if (type === "saved") bookingForm.reset();
  bookingForm.hidden = true;
  bookingResult.hidden = false;
  document.getElementById("result-title").focus();
}


// ---------- BUTTONS ----------

if (bookingForm) {
  bookingId = newBookingId();
  const requestedPlan = new URLSearchParams(location.search).get("plan");
  fields.plan.value = validPlan(requestedPlan || fields.plan.value);
  showPlanLabel();
  updateVisitFields();

  document.querySelectorAll("[data-book]").forEach(function (button) {
    button.addEventListener("click", function (event) {
      event.preventDefault();
      openBooking(button.dataset.book);
    });
  });

  bookingForm.addEventListener("submit", function (event) {
    event.preventDefault();
    if (sending) return;
    updateVisitFields();
    const booking = getBooking();
    if (!showErrors(findErrors(booking))) sendBooking(booking);
  });

  // Remove a field's message as soon as the visitor changes it.
  bookingForm.addEventListener("input", function (event) {
    if (document.getElementById(event.target.name + "-error")) showFieldError(event.target.name, "");
  });

  bookingForm.addEventListener("change", function (event) {
    if (event.target.name === "day") updateTimes();
    if (event.target.name === "plan") {
      fields.plan.value = validPlan(fields.plan.value);
      showPlanLabel();
      updateVisitFields();
    }
  });

  document.querySelectorAll(".booking-close").forEach(function (button) {
    button.addEventListener("click", function () {
      bookingForm.hidden = false;
      bookingResult.hidden = true;
      bookingForm.reset();
      fields.plan.value = "Strength, free day";
      showPlanLabel();
      updateVisitFields();
      bookingId = newBookingId();
    });
  });
}
