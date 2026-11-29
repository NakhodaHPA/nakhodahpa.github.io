"use strict";

const themeButton = document.querySelector("#theme");
function theme(light) {
  document.documentElement.dataset.theme = light ? "light" : "dark";
  themeButton.textContent = light ? "Dark mode" : "Light mode";
}
theme(localStorage.getItem("nakhoda-theme") === "light");
themeButton.onclick = () => {
  const light = document.documentElement.dataset.theme !== "light";
  localStorage.setItem("nakhoda-theme", light ? "light" : "dark");
  theme(light);
  document.querySelector(".feature iframe").contentWindow.postMessage({theme: light ? "light" : "dark"}, location.origin);
};
if (["127.0.0.1", "localhost"].includes(location.hostname)) {
  document.querySelector("#live-link").href = "http://127.0.0.1:17881/";
}

async function showResults() {
  const response = await fetch("replay/summary.json");
  if (!response.ok) throw new Error("The recording summary could not load.");
  const result = await response.json();
  for (const row of result.rows) {
    const entry = document.createElement("tr");
    for (const value of row) {
      const cell = document.createElement("td");
      cell.textContent = value;
      entry.append(cell);
    }
    document.querySelector("#results-rows").append(entry);
  }
  if (result.replica_metric === "ready") {
    document.querySelector("#replica-cost").textContent = "Ready replica-seconds";
    document.querySelector("#replica-peak").textContent = "Peak Ready replicas";
  }
  document.querySelector("#result-conditions").textContent = result.conditions;
}
showResults().catch(error => { document.querySelector("#result-conditions").textContent = error.message; });
