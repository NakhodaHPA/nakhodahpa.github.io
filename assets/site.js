"use strict";

const themeButton = document.querySelector("#theme");
function theme(light) {
  document.documentElement.dataset.theme = light ? "light" : "dark";
  themeButton.dataset.icon = light ? "moon" : "sun";
  themeButton.title = light ? "Switch to dark mode" : "Switch to light mode";
  themeButton.setAttribute("aria-label", themeButton.title);
}
theme(localStorage.getItem("nakhoda-theme") === "light");
themeButton.onclick = () => {
  const light = document.documentElement.dataset.theme !== "light";
  localStorage.setItem("nakhoda-theme", light ? "light" : "dark");
  theme(light);
};

async function showResults() {
  const response = await fetch("replay/summary.json");
  if (!response.ok) throw new Error("Open the recorded run to view its results.");
  const result = await response.json();
  for (const [method, , violations, cost] of result.rows) {
    const entry = document.createElement("tr");
    const name = document.createElement("th");
    name.scope = "row";
    name.textContent = method;
    entry.append(name);
    for (const value of [violations, cost]) {
      const cell = document.createElement("td");
      cell.textContent = value;
      entry.append(cell);
    }
    document.querySelector("#results-rows").append(entry);
  }
  if (result.replica_metric === "ready") {
    document.querySelector("#replica-cost").textContent = "Ready replica-seconds";
  }
  document.querySelector("#result-conditions").textContent = result.conditions;
}
showResults().catch(error => { document.querySelector("#result-conditions").textContent = error.message; });
