const header = document.querySelector(".header");
const menu = document.querySelector(".menu-toggle");
const nav = document.querySelector("#primary");
if (header && menu && nav) {
  header.dataset.menu = "";
  menu.hidden = false;
  const setMenu = (open) => {
    nav.toggleAttribute("data-open", open);
    menu.setAttribute("aria-expanded", String(open));
  };
  menu.addEventListener("click", () => setMenu(!nav.hasAttribute("data-open")));
  nav.addEventListener("click", () => setMenu(false));
  header.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && nav.hasAttribute("data-open")) {
      setMenu(false);
      menu.focus();
    }
  });
}

for (const switcher of document.querySelectorAll("[data-switcher]")) {
  const list = switcher.querySelector("[data-switch-list]");
  const tabs = [...list.querySelectorAll("[data-switch]")];
  const panels = tabs.map((tab) => document.getElementById(tab.dataset.switch));
  list.setAttribute("role", "tablist");
  tabs.forEach((tab, index) => {
    tab.setAttribute("role", "tab");
    tab.setAttribute("aria-controls", panels[index].id);
    panels[index].setAttribute("role", "tabpanel");
    panels[index].tabIndex = 0;
  });
  const show = (index, animate) => {
    tabs.forEach((tab, i) => {
      const active = i === index;
      tab.setAttribute("aria-selected", String(active));
      tab.tabIndex = active ? 0 : -1;
      panels[i].hidden = !active;
      panels[i].classList.toggle("enter", active && animate);
    });
  };
  show(0, false);
  switcher.dataset.ready = "";
  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => {
      if (tab.getAttribute("aria-selected") !== "true") show(index, true);
    });
    tab.addEventListener("keydown", (event) => {
      const destination = {
        ArrowLeft: (index + tabs.length - 1) % tabs.length,
        ArrowRight: (index + 1) % tabs.length,
        Home: 0,
        End: tabs.length - 1,
      }[event.key];
      if (destination !== undefined) {
        event.preventDefault();
        show(destination, true);
        tabs[destination].focus();
      }
    });
  });
}

const filter = document.querySelector("[data-filter]");
if (filter) {
  filter.hidden = false;
  const options = [...filter.querySelectorAll("button")];
  const records = [...document.querySelectorAll(".record")];
  const count = document.querySelector("[data-filter-count]");
  options.forEach((option) => option.addEventListener("click", () => {
    const statuses = option.dataset.status.split(",");
    let result = 0;
    records.forEach((record) => {
      const visible = statuses[0] === "all" || statuses.includes(record.dataset.status);
      record.hidden = !visible;
      if (visible) result += 1;
      else record.open = false;
    });
    options.forEach((button) => button.setAttribute("aria-pressed", String(button === option)));
    count.textContent = "显示 " + result + " 个项目";
  }));
}

for (const button of document.querySelectorAll("[data-copy]")) {
  button.hidden = false;
  button.addEventListener("click", async () => {
    const address = document.getElementById(button.dataset.copy);
    const status = document.querySelector(".copy-status");
    try {
      await navigator.clipboard.writeText(address.textContent.trim());
      status.textContent = "生产基地地址已复制";
    } catch {
      const selection = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(address);
      selection.removeAllRanges();
      selection.addRange(range);
      status.textContent = "地址已选中，请使用复制快捷键";
    }
  });
}


const brochure = document.querySelector("#brochure-dialog");
const photo = document.querySelector("#photo-dialog");

function openReadingPanel(dialog, event, trigger) {
  if (typeof dialog.showModal !== "function") return false;
  event.preventDefault();
  dialog.showModal();
  dialog.addEventListener("close", () => trigger.focus(), { once:true });
  return true;
}

document.querySelectorAll("[data-brochure]").forEach((link) => link.addEventListener("click", (event) => {
  if (openReadingPanel(brochure, event, link)) {
    brochure.querySelector("[data-brochure-page]").src = "assets/brochure.webp";
  }
}));

document.querySelectorAll("[data-vessel-image]").forEach((link) => link.addEventListener("click", (event) => {
  if (openReadingPanel(photo, event, link)) {
    const image = photo.querySelector("[data-full-photo]");
    image.src = link.href;
    image.alt = link.dataset.vesselImage;
    photo.querySelector("h2").textContent = link.dataset.vesselImage;
  }
}));

for (const dialog of [brochure, photo]) {
  dialog?.addEventListener("click", (event) => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right ||
        event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
  });
}


document.addEventListener("keydown", event => {
  if ((event.key === " " || event.key === "Enter") && event.target instanceof HTMLButtonElement && !event.target.disabled) {
    event.target.dataset.pressed = "";
  }
});
function releaseKeys() {
  document.querySelectorAll("[data-pressed]").forEach(button => delete button.dataset.pressed);
}
document.addEventListener("keyup", releaseKeys);
window.addEventListener("blur", releaseKeys);
document.addEventListener("focusout", event => {
  if (event.target instanceof HTMLButtonElement) delete event.target.dataset.pressed;
});

