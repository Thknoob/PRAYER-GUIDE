const ADHAN_AUDIO_URL = "./azan1.mp3";
const PRAYERS = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"];

const surahList = document.getElementById("surah-list");
const hadithList = document.getElementById("hadith-list");
const nextHadithBtn = document.getElementById("nextHadithBtn");
const dateEl = document.getElementById("date");
const nextPrayerEl = document.getElementById("nextPrayer");
const countdownEl = document.getElementById("countdown");
const prayerTimeEl = document.getElementById("prayerTime");
const prayerListEl = document.getElementById("prayerList");
const cityInput = document.getElementById("cityInput");
const countryInput = document.getElementById("countryInput");
const updateLocationBtn = document.getElementById("updateLocationBtn");
const enableAudioBtn = document.getElementById("enableAudioBtn");
const testAdhanBtn = document.getElementById("testAdhanBtn");
const audioStatusEl = document.getElementById("audioStatus");
const adhanPlayer = document.getElementById("adhanPlayer");

let audioUnlocked = false;
let currentCity = localStorage.getItem("pg_city") || "Kuala Lumpur";
let currentCountry = localStorage.getItem("pg_country") || "Malaysia";
let todayTimings = null;
let lastAdhanKey = "";
let hadithOffset = 0;
let lastHadithDay = "";
const surahAudio = new Audio();
let activeSurahBtn = null;

const shortSurahs = [
  { number: 112, name: "Al-Ikhlas" },
  { number: 113, name: "Al-Falaq" },
  { number: 114, name: "An-Naas" },
  { number: 108, name: "Al-Kawthar" },
  { number: 103, name: "Al-Asr" }
];

const hadiths = [
  { text: "Actions are judged by intentions.", source: "Sahih al-Bukhari 1; Sahih Muslim 1907" },
  { text: "None of you truly believes until he loves for his brother what he loves for himself.", source: "Sahih al-Bukhari 13; Sahih Muslim 45" },
  { text: "The best among you are those who learn the Quran and teach it.", source: "Sahih al-Bukhari 5027" },
  { text: "Speak good or remain silent.", source: "Sahih al-Bukhari 6018; Sahih Muslim 47" },
  { text: "Do not become angry.", source: "Sahih al-Bukhari 6116" },
  { text: "Make things easy and do not make them difficult, and cheer people up with glad tidings and do not drive them away.", source: "Sahih al-Bukhari 6125; Sahih Muslim 1734" },
  { text: "The most beloved of deeds to Allah are those that are most consistent, even if they are small.", source: "Sahih al-Bukhari 6464; Sahih Muslim 783" }
];

const dayKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const dayOfYear = (d = new Date()) =>
  Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 86400000);

function parsePrayerDate(timeStr, dayOffset = 0) {
  const [h, m] = timeStr.split(" ")[0].split(":").map(Number);
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  d.setHours(h, m, 0, 0);
  return d;
}

function fmtDuration(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60]
    .map((v) => String(v).padStart(2, "0"))
    .join(":");
}

function getNextPrayer(timings) {
  const now = new Date();
  for (const name of PRAYERS) {
    const dt = parsePrayerDate(timings[name], 0);
    if (dt > now) return { name, dt, time: timings[name].split(" ")[0] };
  }
  return { name: "Fajr (Tomorrow)", dt: parsePrayerDate(timings.Fajr, 1), time: timings.Fajr.split(" ")[0] };
}

function playAdhan(label) {
  if (!audioUnlocked) {
    audioStatusEl.textContent = `${label} time reached. Click "Enable Adhan Audio" first.`;
    return;
  }
  adhanPlayer.src = ADHAN_AUDIO_URL;
  adhanPlayer.currentTime = 0;
  adhanPlayer.play()
    .then(() => { audioStatusEl.textContent = `Playing Adhan (${label})...`; })
    .catch(() => { audioStatusEl.textContent = 'Put "adhan.mp3" in PRAYER GUIDE folder and try again.'; });
}

function loadHadith(force = false) {
  if (!hadithList || !hadiths.length) return;
  const now = new Date();
  const today = dayKey(now);
  if (today !== lastHadithDay) { lastHadithDay = today; hadithOffset = 0; }
  else if (!force) return;

  const idx = (dayOfYear(now) + hadithOffset) % hadiths.length;
  const h = hadiths[idx];
  const tag = hadithOffset === 0 ? "Hadith of the Day" : `Preview (${idx + 1}/${hadiths.length})`;
  hadithList.innerHTML = `<div class="hadith-card"><p class="translation">"${h.text}"</p><small>${tag} — Source: ${h.source}</small></div>`;
}

function tick() {
  const now = new Date();
  dateEl.textContent = now.toLocaleDateString(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" });
  loadHadith(false);
  if (!todayTimings) return;

  const next = getNextPrayer(todayTimings);
  nextPrayerEl.textContent = next.name;
  countdownEl.textContent = fmtDuration(next.dt - now);
  prayerTimeEl.textContent = `Prayer time: ${next.time} (${currentCity})`;

  const activeName = next.name.replace(" (Tomorrow)", "");
  prayerListEl.innerHTML = PRAYERS.map((p) => {
    const t = todayTimings[p].split(" ")[0];
    return `<div class="${p === activeName ? "prayer-item active-next" : "prayer-item"}"><span>${p}</span><span>${t}</span></div>`;
  }).join("");

  const hm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  for (const p of PRAYERS) {
    const pTime = todayTimings[p].split(" ")[0];
    const key = `${dayKey(now)}-${p}-${pTime}`;
    if (pTime === hm && lastAdhanKey !== key) { lastAdhanKey = key; playAdhan(p); break; }
  }
}

async function loadPrayerTimes() {
  if (cityInput) cityInput.value = currentCity;
  if (countryInput) countryInput.value = currentCountry;
  try {
    const res = await fetch(`https://api.aladhan.com/v1/timingsByCity?city=${encodeURIComponent(currentCity)}&country=${encodeURIComponent(currentCountry)}`);
    const data = await res.json();
    if (data.code !== 200 || !data.data?.timings) throw new Error();
    todayTimings = data.data.timings;
    tick();
  } catch {
    prayerListEl.innerHTML = '<p class="status-text">Could not load prayer times. Check location or internet.</p>';
    nextPrayerEl.textContent = "Unavailable";
  }
}

async function loadSurahs() {
  surahList.innerHTML = "<p>Loading Surahs...</p>";
  try {
    surahList.innerHTML = "";
    for (const s of shortSurahs) {
      const [arR, enR, auR] = await Promise.all([
        fetch(`https://api.alquran.cloud/v1/surah/${s.number}/quran-uthmani`),
        fetch(`https://api.alquran.cloud/v1/surah/${s.number}/en.sahih`),
        fetch(`https://api.alquran.cloud/v1/surah/${s.number}/ar.alafasy`)
      ]);
      const [ar, en, au] = await Promise.all([arR.json(), enR.json(), auR.json()]);
      const audioUrl = au.data?.ayahs?.[0]?.audio || "";
      const card = document.createElement("div");
      card.className = "surah-card";
      card.innerHTML = `
        <div class="surah-header"><h3>${s.number}. ${s.name}</h3><button type="button" class="audio-button">Play Recitation</button></div>
        <div class="arabic-text" dir="rtl">${ar.data.ayahs.map((a) => a.text).join(" ")}</div>
        ${en.data.ayahs.map((a) => `<p class="translation">${a.numberInSurah}. ${a.text}</p>`).join("")}
      `;
      const btn = card.querySelector(".audio-button");
      btn.addEventListener("click", () => {
        if (!audioUrl) return;
        if (activeSurahBtn === btn && !surahAudio.paused) {
          surahAudio.pause(); btn.textContent = "Play Recitation"; activeSurahBtn = null; return;
        }
        if (activeSurahBtn) activeSurahBtn.textContent = "Play Recitation";
        surahAudio.src = audioUrl; surahAudio.play(); btn.textContent = "Pause Recitation"; activeSurahBtn = btn;
      });
      surahList.appendChild(card);
    }
    surahAudio.addEventListener("ended", () => {
      if (activeSurahBtn) { activeSurahBtn.textContent = "Play Recitation"; activeSurahBtn = null; }
    });
  } catch {
    surahList.innerHTML = "<p>Could not load Surahs. Please check your internet connection.</p>";
  }
}

nextHadithBtn?.addEventListener("click", () => { hadithOffset = (hadithOffset + 1) % hadiths.length; loadHadith(true); });
updateLocationBtn?.addEventListener("click", () => {
  const c = cityInput.value.trim(), co = countryInput.value.trim();
  if (!c || !co) return;
  currentCity = c; currentCountry = co;
  localStorage.setItem("pg_city", c); localStorage.setItem("pg_country", co);
  loadPrayerTimes();
});
enableAudioBtn?.addEventListener("click", () => { audioUnlocked = true; audioStatusEl.textContent = "Adhan audio enabled for upcoming prayer times."; });
testAdhanBtn?.addEventListener("click", () => {
  if (!adhanPlayer.paused) { adhanPlayer.pause(); adhanPlayer.currentTime = 0; audioStatusEl.textContent = "Adhan stopped."; }
  else { audioUnlocked = true; playAdhan("Test"); }
});

loadHadith(true);
loadPrayerTimes();
loadSurahs();
tick();
setInterval(tick, 1000);

   const citySuggestionsEl = document.getElementById("citySuggestions");
let searchTimer = null;

cityInput.addEventListener("input", () => {
  const query = cityInput.value.trim();
  clearTimeout(searchTimer);

  if (query.length < 2) {
    citySuggestionsEl.style.display = "none";
    citySuggestionsEl.innerHTML = "";
    return;
  }

  searchTimer = setTimeout(async () => {
    try {
      const res = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=6&language=en&format=json`
      );
      const data = await res.json();

      if (!data.results || data.results.length === 0) {
        citySuggestionsEl.style.display = "none";
        return;
      }

      citySuggestionsEl.innerHTML = "";
      data.results.forEach((place) => {
        const item = document.createElement("div");
        item.className = "suggestion-item";
        const region = place.admin1 ? `${place.admin1}, ` : "";
        item.textContent = `${place.name} — ${region}${place.country}`;

        item.addEventListener("click", () => {
          cityInput.value = place.name;
          countryInput.value = place.country;
          citySuggestionsEl.style.display = "none";
          updateLocationBtn.click();
        });

        citySuggestionsEl.appendChild(item);
      });

      citySuggestionsEl.style.display = "block";
    } catch (err) {
      citySuggestionsEl.style.display = "none";
    }
  }, 250);
});

document.addEventListener("click", (e) => {
  if (!e.target.closest(".location-search")) {
    citySuggestionsEl.style.display = "none";
  }
}); 
