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
  let activeIndex = 0;
  const show = (index, animate) => {
    panels[index].style.setProperty("--slide-from", index > activeIndex ? "2.2%" : "-2.2%");
    activeIndex = index;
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
    if (option.getAttribute("aria-pressed") === "true") return;
    const animate = !matchMedia("(prefers-reduced-motion: reduce)").matches;
    const oldPositions = new Map(records.filter(record => !record.hidden).map(record => {
      return [record, record.getBoundingClientRect().top];
    }));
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
    if (!animate) return;
    records.filter(record => !record.hidden).forEach((record, index) => {
      const prior = oldPositions.get(record);
      const movement = prior === undefined ? 12 : prior - record.getBoundingClientRect().top;
      record.animate(
        [{opacity: prior === undefined ? .25 : 1, transform:"translateY(" + movement + "px)"},
          {opacity:1, transform:"translateY(0)"}],
        {duration:345, delay:prior === undefined ? Math.min(70,index * 18) : 0,
          easing:"cubic-bezier(.16,1,.3,1)",fill:"backwards"},
      );
    });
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
    const illustrated = link.dataset.brochure === "illustrated";
    const preview = brochure.querySelector("[data-brochure-page]");
    preview.src = illustrated ? "assets/profile-sheet.webp" : "assets/brochure.webp";
    preview.alt = illustrated ? "五洲船舶重工图文企业简介" : "五洲船舶重工企业简介原件";
    brochure.querySelector("h2").textContent = illustrated ? "图文企业手册" : "企业手册";
    brochure.querySelector("[data-open-pdf]").href = link.href;
    const download = brochure.querySelector("[data-download-pdf]");
    download.href = link.href;
    download.download = illustrated ? "五洲船舶重工图文简介.pdf" : "五洲船舶重工简介.pdf";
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

function dismissDialog(dialog) {
  if (dialog.hasAttribute("data-closing")) return;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduced || typeof dialog.animate !== "function") {
    dialog.close();
    return;
  }
  dialog.dataset.closing = "";
  const slide = dialog === brochure ? "translateX(7%)" : "translateY(7px)";
  const animation = dialog.animate(
    [{ transform:"none", opacity:1 }, { transform:slide, opacity:0 }],
    {duration:205,easing:"cubic-bezier(.22,.65,.25,1)",fill:"forwards"},
  );
  animation.finished.then(() => dialog.close(), () => {}).finally(() => {
    animation.cancel();
    delete dialog.dataset.closing;
  });
}

for (const dialog of [brochure, photo]) {
  dialog?.addEventListener("submit", event => {
    event.preventDefault();
    dismissDialog(dialog);
  });
  dialog?.addEventListener("cancel", event => {
    event.preventDefault();
    dismissDialog(dialog);
  });
  dialog?.addEventListener("click", (event) => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right ||
        event.clientY < bounds.top || event.clientY > bounds.bottom) dismissDialog(dialog);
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


const deck = document.querySelector("[data-hero-deck]");
if (deck) {
  const stack = deck.querySelector(".hero-stack");
  const sheets = [...stack.querySelectorAll(".hero-sheet")];
  const dots = [...deck.querySelectorAll("[data-deck-select]")];
  const expand = deck.querySelector("[data-deck-expand]");
  const name = deck.querySelector("[data-deck-name]");
  const kind = deck.querySelector("[data-deck-kind]");
  const motions = matchMedia("(prefers-reduced-motion: reduce)");
  let first = 0;
  let open = false;
  let touch;
  let suppressClick = false;

  function loadSheet(sheet) {
    const image = sheet.querySelector("img[data-src]");
    if (!image) return;
    image.src = image.dataset.src;
    image.removeAttribute("data-src");
  }

  function arrange() {
    deck.toggleAttribute("data-fanned", open);
    sheets.forEach((sheet, i) => {
      const delta = (i - first + sheets.length) % sheets.length;
      const slot = !delta ? 0 : delta === 1 ? 1 : delta === sheets.length - 1 ? 2 : 3;
      const shown = open || !delta;
      if (open || slot !== 3) loadSheet(sheet);
      sheet.dataset.slot = String(slot);
      sheet.style.setProperty("--fan-x", ((i - (sheets.length - 1) / 2) * 12) + "%");
      sheet.style.setProperty("--fan-angle", ((i - (sheets.length - 1) / 2) * 8) + "deg");
      sheet.style.setProperty("--fan-y", (Math.abs(i - (sheets.length - 1) / 2) * 10 - 10) + "%");
      sheet.style.setProperty("--fan-layer", i + 1);
      sheet.tabIndex = shown ? 0 : -1;
      sheet.toggleAttribute("aria-hidden", !shown);
      sheet.setAttribute("aria-label", open ? "查看" + sheet.dataset.vessel : "展开代表船舶影像");
      dots[i].setAttribute("aria-pressed", String(i === first));
    });
    expand.setAttribute("aria-expanded", String(open));
    expand.textContent = open ? "收起船照" : "展开船照";
    name.textContent = sheets[first].dataset.vessel;
    kind.textContent = sheets[first].dataset.kind;
  }

  function setOpen(next) {
    open = next;
    arrange();
  }

  function select(index) {
    const prev = first;
    const wasOpen = open;
    first = (index + sheets.length) % sheets.length;
    open = false;
    arrange();
    if (!wasOpen && prev !== first && !motions.matches && sheets[first].animate) {
      sheets[first].querySelector("img").animate(
        [{opacity:.72,transform:"scale(1.035)"},{opacity:1,transform:"scale(1)"}],
        {duration:430,easing:"cubic-bezier(.16,1,.3,1)"},
      );
    }
  }

  sheets.forEach((sheet, i) => {
    sheet.setAttribute("role", "button");
    sheet.addEventListener("click", (event) => {
      if (suppressClick) { suppressClick = false; event.preventDefault(); return; }
      if (open || i !== first) {
        select(i);
        if (event.detail === 0) sheets[first].focus({preventScroll:true});
      } else setOpen(true);
    });
    sheet.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        sheet.click();
      }
    });
  });
  deck.querySelectorAll("[data-deck-step]").forEach(control => control.addEventListener("click", () => select(first + Number(control.dataset.deckStep))));
  dots.forEach((control, i) => control.addEventListener("click", () => select(i)));
  expand.addEventListener("click", () => setOpen(!open));
  deck.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && open) {
      setOpen(false);
      expand.focus({preventScroll:true});
    }
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    const onSheet = event.target?.classList.contains("hero-sheet");
    event.preventDefault();
    select(first + (event.key === "ArrowLeft" ? -1 : 1));
    if (onSheet) sheets[first].focus({preventScroll:true});
  });
  stack.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse") return;
    suppressClick = false;
    touch = {id:event.pointerId,x:event.clientX,y:event.clientY};
  });
  stack.addEventListener("pointerup", (event) => {
    if (touch?.id !== event.pointerId) return;
    const dx = event.clientX - touch.x;
    const dy = event.clientY - touch.y;
    touch = null;
    if (open || Math.abs(dx) < 32 || Math.abs(dx) <= Math.abs(dy) * 1.3) return;
    suppressClick = true;
    setTimeout(() => { suppressClick = false; }, 375);
    select(first + (dx < 0 ? 1 : -1));
  });
  stack.addEventListener("pointercancel", () => { touch = null; });
  deck.querySelector(".deck-controls").hidden = false;
  arrange();
}

if ("IntersectionObserver" in window && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const areas = document.querySelectorAll(".tour-promo-grid figure, .section-head, .about-figure, .facilities .gantry, .about .info-table, .process-line, .vessel-strip, .profile-book");
  const appear = new IntersectionObserver((changes, observer) => {
    for (const {target,isIntersecting} of changes) {
      if (isIntersecting) {
        target.classList.add("entered-view");
        observer.unobserve(target);
      }
    }
  }, {threshold:.15});
  areas.forEach(area => appear.observe(area));
}

