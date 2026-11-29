"use strict";

async function start() {
  let current = 0;
  const response = await fetch("script.json");
  if (!response.ok) throw Error("Could not load the script.");
  const script = await response.json();
  const previous = document.querySelector("#previous");
  const next = document.querySelector("#next");
  const format = seconds => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  function show() {
    const section = script[current];
    document.querySelector("#window").textContent = `${format(section.start)} to ${format(section.end)}`;
    document.querySelector("#slide-title").textContent = section.title;
    document.querySelector("#script").textContent = section.narration || section.editorial;
    const visual = document.querySelector("#visual");
    visual.replaceChildren(...section.visual.map((line, index) => {
      const item = document.createElement("li");
      item.textContent = line;
      item.style.setProperty("--index", index);
      return item;
    }));
    previous.disabled = current === 0;
    next.disabled = current === script.length - 1;
  }
  previous.onclick = () => { current--; show(); };
  next.onclick = () => { current++; show(); };
  show();
}
start().catch(error => { document.querySelector("#script").textContent = error.message; });
