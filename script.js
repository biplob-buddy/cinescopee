// script.js – the behaviour of CineScope (Vanilla JavaScript + TVMaze API)

// ----- 1. Find the HTML elements we need -----
const form = document.getElementById("search-form");
const input = document.getElementById("search-input");
const suggestions = document.getElementById("suggestions");
const clearButton = document.getElementById("clear-button");
const statusMessage = document.getElementById("status");
const spinner = document.getElementById("spinner");
const toolbar = document.getElementById("toolbar");
const genreFilter = document.getElementById("genre-filter");
const sortSelect = document.getElementById("sort-select");
const resultsBox = document.getElementById("results");
const dialog = document.getElementById("details");
const detailsContent = document.getElementById("details-content");
const menuButton = document.getElementById("menu-button");
const mainNav = document.getElementById("main-nav");

let allShows = [];      // the shows returned by the API for the latest search
let typingTimer;        // used to wait until the user stops typing (suggestions)

const API_URL = "https://api.tvmaze.com/search/shows?q=";

// ----- 2. Events (things the user does) -----
form.addEventListener("submit", function (event) {
  event.preventDefault();                       // stop the page reloading
  const term = input.value.trim();
  if (term === "") { showStatus("Please type a TV show name.", true); return; }
  searchShows(term);
});

clearButton.addEventListener("click", function () {
  input.value = "";
  allShows = [];
  resultsBox.innerHTML = "";
  toolbar.hidden = true;
  showStatus("Search for a show to see results here.", false);
  input.focus();
});

// Quick-search chips: put the chip text in the box and search
document.querySelectorAll(".chip").forEach(function (chip) {
  chip.addEventListener("click", function () {
    input.value = chip.textContent;
    searchShows(chip.textContent);
  });
});

genreFilter.addEventListener("change", showResults);
sortSelect.addEventListener("change", showResults);

// Suggestions: after the user stops typing for 400ms, ask the API for matching names
input.addEventListener("input", function () {
  clearTimeout(typingTimer);
  const term = input.value.trim();
  if (term.length < 3) return;
  typingTimer = setTimeout(function () { loadSuggestions(term); }, 400);
});

// Mobile menu button
menuButton.addEventListener("click", function () {
  const isOpen = mainNav.classList.toggle("open");
  menuButton.setAttribute("aria-expanded", isOpen);
});
mainNav.addEventListener("click", function () { mainNav.classList.remove("open"); menuButton.setAttribute("aria-expanded", false); });

// Close the details pop-up
document.getElementById("close-details").addEventListener("click", function () { dialog.close(); });
dialog.addEventListener("click", function (event) { if (event.target === dialog) dialog.close(); }); // click outside

// ----- 3. Helper functions -----
function showStatus(message, isError) {
  statusMessage.textContent = message;
  statusMessage.className = isError ? "error" : "";
}

// Create an element with text (textContent is safe: it never runs HTML code)
function makeElement(tag, text, className) {
  const el = document.createElement(tag);
  el.textContent = text;
  if (className) el.className = className;
  return el;
}

// The API summary contains HTML tags, so remove them
function cleanText(html) { return html.replace(/<[^>]*>/g, ""); }

function getRating(show) { return show.rating && show.rating.average ? show.rating.average : null; }

// Make a poster <img>, or a grey box if the show has no image
function makePoster(show, size) {
  if (show.image && show.image[size]) {
    const img = document.createElement("img");
    img.src = show.image[size].replace("http://", "https://");
    img.alt = "Poster for " + show.name;
    return img;
  }
  return makeElement("div", "No poster available", "no-poster");
}

// ----- 4. Talking to the API -----
// async/await: "await" pauses this function until the internet reply arrives
async function loadSuggestions(term) {
  try {
    const response = await fetch(API_URL + encodeURIComponent(term));
    const data = await response.json();
    suggestions.innerHTML = "";
    data.slice(0, 6).forEach(function (item) {
      const option = document.createElement("option");
      option.value = item.show.name;
      suggestions.appendChild(option);
    });
  } catch (error) { /* suggestions are optional, so ignore errors */ }
}

async function searchShows(term) {
  resultsBox.innerHTML = "";
  toolbar.hidden = true;
  spinner.hidden = false;
  showStatus("Searching...", false);
  document.getElementById("results-section").scrollIntoView({ behavior: "smooth" });

  try {
    const response = await fetch(API_URL + encodeURIComponent(term));
    if (!response.ok) throw new Error("Server error " + response.status);
    const data = await response.json();           // JSON text -> JavaScript array
    allShows = data.map(function (item) { return item.show; });

    if (allShows.length === 0) {
      showStatus('No results found for "' + term + '". Try a different name.', false);
    } else {
      fillGenres();
      sortSelect.value = "match";
      toolbar.hidden = false;
      showResults();
    }
  } catch (error) {
    showStatus("Sorry, we could not load shows. Please check your internet connection and try again.", true);
    console.error(error);
  } finally {
    spinner.hidden = true;                         // always hide the spinner at the end
  }
}

// ----- 5. Filtering, sorting and showing cards -----
// Build the genre drop-down from the genres that really appear in the results
function fillGenres() {
  const genres = [];
  allShows.forEach(function (show) {
    show.genres.forEach(function (g) { if (!genres.includes(g)) genres.push(g); });
  });
  genres.sort();
  genreFilter.innerHTML = "";
  const all = makeElement("option", "All genres", "");
  all.value = "all";
  genreFilter.appendChild(all);
  genres.forEach(function (g) {
    const option = makeElement("option", g, "");
    option.value = g;
    genreFilter.appendChild(option);
  });
}

function showResults() {
  let list = allShows.filter(function (show) {
    return genreFilter.value === "all" || show.genres.includes(genreFilter.value);
  });

  if (sortSelect.value === "rating") {
    list.sort(function (a, b) { return (getRating(b) || 0) - (getRating(a) || 0); });
  } else if (sortSelect.value === "name") {
    list.sort(function (a, b) { return a.name.localeCompare(b.name); });
  }

  resultsBox.innerHTML = "";
  showStatus(list.length + " show(s) displayed.", false);
  list.forEach(function (show, index) {
    const card = createCard(show);
    card.style.animationDelay = (index * 60) + "ms";   // cards appear one after another
    resultsBox.appendChild(card);
  });
}

function createCard(show) {
  const card = document.createElement("article");
  card.className = "card";
  card.appendChild(makePoster(show, "medium"));

  const rating = getRating(show);
  const genres = show.genres.length > 0 ? show.genres.join(", ") : "Genres not available";
  const premiered = show.premiered ? "Premiered: " + show.premiered : "Release date not available";
  let summary = "No description available.";
  if (show.summary) {
    summary = cleanText(show.summary);
    if (summary.length > 140) summary = summary.substring(0, 140) + "...";
  }

  const body = document.createElement("div");
  body.className = "card-body";
  body.appendChild(makeElement("h3", show.name, ""));
  body.appendChild(makeElement("p", rating ? "★ " + rating + " / 10" : "Not yet rated", "rating"));
  body.appendChild(makeElement("p", genres, ""));
  body.appendChild(makeElement("p", premiered, ""));
  body.appendChild(makeElement("p", summary, "summary"));
  const button = makeElement("button", "View details", "view-btn");
  button.type = "button";
  body.appendChild(button);
  card.appendChild(body);

  card.addEventListener("click", function () { openDetails(show); });   // whole card is clickable
  return card;
}

// ----- 6. The details pop-up -----
function openDetails(show) {
  detailsContent.innerHTML = "";
  detailsContent.appendChild(makePoster(show, "original"));

  const info = document.createElement("div");
  const title = makeElement("h2", show.name, "");
  title.id = "details-title";
  info.appendChild(title);

  // Description list of facts. Only facts that exist in the API data are shown.
  const facts = document.createElement("dl");
  function addFact(label, value) {
    facts.appendChild(makeElement("dt", label, ""));
    facts.appendChild(makeElement("dd", value, ""));
  }
  const rating = getRating(show);
  addFact("Rating", rating ? "★ " + rating + " / 10" : "Not yet rated");
  addFact("Genres", show.genres.length > 0 ? show.genres.join(", ") : "Not available");
  addFact("Language", show.language || "Not available");
  addFact("Premiered", show.premiered || "Not available");
  if (show.ended) addFact("Ended", show.ended);
  addFact("Status", show.status || "Not available");
  info.appendChild(facts);

  if (show.officialSite) {
    const link = makeElement("a", "Visit official website", "");
    link.href = show.officialSite;
    link.target = "_blank";
    link.rel = "noopener";
    info.appendChild(link);
  }

  info.appendChild(makeElement("p", show.summary ? cleanText(show.summary) : "No description available.", ""));
  detailsContent.appendChild(info);
  dialog.showModal();
}

// ----- 7. Featured shows on the homepage -----
// For each name below we search the API and show the first real result as a card.
// (The names are only search words. All details shown come from the API.)
async function loadFeatured() {
  const featuredBox = document.getElementById("featured");
  const names = ["Stranger Things", "Sherlock", "Doctor Who", "The Crown"];
  for (const name of names) {
    try {
      const response = await fetch(API_URL + encodeURIComponent(name));
      const data = await response.json();
      if (data.length > 0) featuredBox.appendChild(createCard(data[0].show));
    } catch (error) {
      console.error(error);
    }
  }
  if (featuredBox.children.length === 0) {
    document.getElementById("featured-section").hidden = true;   // hide the section if nothing loaded
  }
}
loadFeatured();
