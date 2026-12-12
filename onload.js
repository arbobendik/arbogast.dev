"use strict";

const IMAGE_FORMAT = "webp";
const TYPING_START = 400;
const TYPING_INTERVAL = 100;
// Distance from the light, as a fraction of vmin, at which shadows reach full length.
const LIGHT_RANGE = .5;
// The light is the lamp on the buoy moored beside the links. The water under it, read back by drawOcean, drags it along by
// BUOY_DRAG per second, the mooring pulls it back by BUOY_SPRING per second squared per shorter side of the window, and the
// chain lets it get at most BUOY_REACH shorter sides away.
const BUOY_DRAG = .3;
const BUOY_SPRING = .6;
const BUOY_REACH = .1;
// How far, in shorter sides, the swell sways it about on top of that, and how far in degrees it rocks it about its float, along
// sines whose periods never line up.
const BUOY_SWAY = .006;
const BUOY_ROCK = 6;
// The moon's light on the spheal at night, a pale blue.
const SPHEAL_MOONLIGHT = "#d6deff";
// Shadows only repaint when their direction crosses one of these steps per unit, too small to see.
const SHADOW_STEPS = 8;
const BLINK_DURATION = 200;
const BLINK_PAUSE_MIN = 3000;
const BLINK_PAUSE_MAX = 8000;
const SPHEAL_TRICKS = ["roll", "jump"];
// Turns it rolls away, and as many back.
const ROLL_TURNS_MIN = 2;
const ROLL_TURNS_MAX = 4;
// Pause before each idle animation, which is picked at random.
const IDLE_PAUSE_MIN = 6000;
const IDLE_PAUSE_MAX = 14000;
// How often it swings back and forth in a row, how long each swing takes and how far it leans back at most in degrees,
// just short of tipping over, leaning forward only half as far.
const SWING_COUNT = 4;
const SWING_PERIOD = 1500;
const SWING_TILT = 20;
// Keyframes per swing, linear in between.
const SWING_STEPS = 24;
// Radius of the round belly it rolls on, as a share of its width.
const BELLY_RADIUS = .38;
// How much more the tail bends up than it leans back, as leaning lowers the tail too, so it stays on the ground.
const SWING_PUSH = 1.5;
const SMILE_DURATION = 2500;
// How often it claps its flippers against its belly in a row, how long each clap takes, how far they turn up in degrees
// and how short they look then, as they swing towards the viewer onto the belly.
const CLAP_COUNT = 3;
const CLAP_DURATION = 350;
const CLAP_ANGLE = 20;
const CLAP_SCALE = .55;
// In dark mode it falls asleep this long, on entering it and as one of its idle animations, a ZzzZZ rising from it after random
// pauses.
const SLEEP_DURATION = 15000;
const SNORE_PAUSE_MIN = 2000;
const SNORE_PAUSE_MAX = 4000;
const SNORE_LETTERS = "ZzzZZ";
// Blur of content not shown yet in rem, and the longest it takes to sharpen in seconds, even right at the window edge.
const REVEAL_BLUR = 1.5;
const REVEAL_TIME = 5;
// How fast content sharpens in rem per second when it is REVEAL_LINE, a fraction of the window height, away from the nearer
// of the top and bottom window edge, exponentially faster further in and slower towards the edges.
const REVEAL_SPEED = 4;
const REVEAL_LINE = .25;
// Images sharpen at this fraction of the speed of the text beside them, still within REVEAL_TIME.
const REVEAL_IMAGE_SPEED = .75;

const PATH_SCREENSHOT = "FlexLight/static/screenshots/screen";
const PATH_GLOW = "images/glow/screen";
// The gallery moves on to its next screenshot this often in milliseconds, swelling as it does when hovered, over this long.
const GALLERY_PERIOD = 10000;
const GALLERY_SWELL = 600;

// Kept apart so the address only exists in the page after a click, out of reach of scrapers reading the source.
const MAIL_PARTS = ["bendik", "arbogast.dev"];
const MAIL_SUBJECT = "?subject=Inquiry%20to%20Arbogast%20Solutions";
const PATH_FLEXLIGHT = "FlexLight/loader.html?";

// Only these pages and iframe targets are loaded, any other request shows home.
const PAGES = ["datenschutzerklaerung", "impressum"];
const TARGETS = ["FlexLight/"];

const URL_PARAMS = new URLSearchParams(location.search);
const TARGET = URL_PARAMS.get("target");
const PAGE = PAGES.includes(URL_PARAMS.get("page")) ? URL_PARAMS.get("page")
  : URL_PARAMS.get("page") === "iframe" && TARGETS.includes(TARGET) ? "iframe" : "home";

let darkMode = (localStorage.getItem("darkMode") ?? String(matchMedia("(prefers-color-scheme: dark)").matches)) === "true";
// Set page and theme before the dom is loaded to avoid flashing the wrong content or colors.
document.documentElement.dataset.page = PAGE;
document.documentElement.dataset.theme = darkMode ? "dark" : "light";

async function fetchAsText(url) {
  return await (await fetch(url)).text();
}

// Type the header as soon as it is scrolled into view.
function typeHeader(element) {
  let header = element.textContent;
  element.ariaLabel = header;
  element.textContent = "";
  let observer = new IntersectionObserver((entries) => {
    if (!entries[0].isIntersecting) return;
    observer.disconnect();
    for (let i = 0; i < header.length; i++) {
      setTimeout(() => {
        element.textContent = header.slice(0, i) + "_";
      }, TYPING_START + TYPING_INTERVAL * i);
      setTimeout(() => {
        element.textContent = header.slice(0, i + 1);
      }, TYPING_START + TYPING_INTERVAL * i + 50 + Math.random() * 50);
    }
  });
  observer.observe(element);
}

// Lit text casts its two shadows from copies of itself behind it, each on a layer of its own, so a moving light only moves
// them, where it would otherwise paint the text and its wide blurred shadows again, which phones can't keep up with.
function castShadows() {
  let cast = (text) => {
    text.querySelectorAll(":scope > .echo").forEach((echo) => echo.remove());
    let nodes = Array.from(text.childNodes);
    for (let name of ["echo", "echo light"]) {
      let echo = document.createElement("div");
      echo.className = [name, ...Array.from(text.classList).filter((c) => c !== "lit")].join(" ");
      echo.inert = true;
      echo.append(...nodes.map((node) => node.cloneNode(true)));
      echo.querySelectorAll("[id]").forEach((element) => element.removeAttribute("id"));
      text.append(echo);
    }
  };

  // Text that changes, as it is typed or revealed, is copied again, changes that are only its copies are not.
  let changes = new MutationObserver((mutations) => {
    let changed = new Set();
    for (let mutation of mutations) {
      let nodes = [...mutation.addedNodes, ...mutation.removedNodes];
      if (nodes.length && nodes.every((node) => node.classList?.contains("echo"))) continue;
      let element = mutation.target.nodeType === Node.ELEMENT_NODE ? mutation.target : mutation.target.parentElement;
      if (!element.closest(".echo")) changed.add(element.closest(".lit"));
    }
    changed.forEach(cast);
  });
  document.querySelectorAll("h1, h2, p, li, #nav, #dsgvo").forEach((text) => {
    text.classList.add("lit");
    cast(text);
    changes.observe(text, { childList: true, characterData: true, subtree: true });
  });
}

// A lamp on a buoy floats on the ocean, every shadow on the page is cast away from it. Returns where it and the buoy's float at
// the waterline are in the window and the float's radius, for drawOcean to light the water from and push it with, and takes the
// water's flow under the buoy and how sheets bumping it changed its speed from drawOcean, upwards in its units.
function lightScene() {
  let light = { x: 0, y: 0, foot: [0, 0], size: 0, flow: [0, 0], kick: [0, 0] };
  let elements = Array.from(document.querySelectorAll("h1, h2, p, li, #name, #nav, #dsgvo, #spheal"));
  let spheal = elements.indexOf(document.getElementById("spheal"));
  let sphealLight = document.getElementById("sphealLight");
  let sphealLighting = document.getElementById("sphealLighting");
  let sphealShading = document.getElementById("sphealShading");
  let night = null;
  let x = 0;
  let y = 0;
  let frame = 0;

  // The shadow direction last written to each element, so only changes are written.
  let shadows = elements.map(() => ({ sx: null, sy: null }));

  // Each element's middle, top and bottom relative to the page, or to the window if it or a parent is fixed. Measuring forces
  // a layout, so it only happens again once the layout changed, and for the spheal while its swing moves it, and once after.
  let places = [];
  let stale = true;
  let swung = false;
  let measure = (i) => {
    let rect = elements[i].getBoundingClientRect();
    let fixed = false;
    for (let element = elements[i]; element && !fixed; element = element.parentElement) fixed = getComputedStyle(element).position === "fixed";
    let left = fixed ? 0 : scrollX;
    let top = fixed ? 0 : scrollY;
    places[i] = { fixed, x: rect.left + rect.width / 2 + left, y: rect.top + rect.height / 2 + top, top: rect.top + top, bottom: rect.bottom + top };
  };

  let update = () => {
    frame = 0;
    let range = LIGHT_RANGE * Math.min(innerWidth, innerHeight);
    let swinging = "swing" in elements[spheal].dataset;
    // Measure before writing any style, so measuring needs no extra layout.
    if (stale) elements.forEach((element, i) => measure(i));
    else if (swinging || swung) measure(spheal);
    stale = false;
    swung = swinging;
    Object.assign(light, { x, y });
    elements.forEach((element, i) => {
      let place = places[i];
      let left = place.fixed ? 0 : scrollX;
      let top = place.fixed ? 0 : scrollY;
      if (place.bottom - top < 0 || place.top - top > innerHeight) return;
      let dx = (place.x - left - x) / range;
      let dy = (place.y - top - y) / range;
      let length = Math.max(1, Math.hypot(dx, dy));
      let sx = Math.round(dx / length * SHADOW_STEPS) / SHADOW_STEPS;
      let sy = Math.round(dy / length * SHADOW_STEPS) / SHADOW_STEPS;
      if (sx !== shadows[i].sx) element.style.setProperty("--sx", shadows[i].sx = sx);
      if (sy !== shadows[i].sy) element.style.setProperty("--sy", shadows[i].sy = sy);
    });
    // The spheal is shaded by the sun, white, or at night the moon, high over the window's top edge.
    let place = places[spheal];
    let dark = document.documentElement.dataset.theme === "dark";
    let toX = innerWidth / 2 - (place.x - scrollX);
    let toY = -innerHeight - (place.y - scrollY);
    // In steps of 5°, as each change renders its shading again.
    let azimuth = String(5 * Math.round(Math.atan2(toY, toX) * 36 / Math.PI));
    if (sphealLight.getAttribute("azimuth") !== azimuth) sphealLight.setAttribute("azimuth", azimuth);
    // By day only its sheen, without the shade, which at night darkens it by up to 45%.
    if (dark !== night) {
      night = dark;
      sphealLighting.setAttribute("lighting-color", dark ? SPHEAL_MOONLIGHT : "#fff");
      let [slope, intercept] = dark ? [.636, .55] : [0, 1];
      sphealShading.setAttribute("values", `${slope} 0 0 0 ${intercept} 0 ${slope} 0 0 ${intercept} 0 0 ${slope} 0 ${intercept} 0 0 0 1 0`);
    }
  };

  let moveLight = (newX, newY) => {
    x = newX;
    y = newY;
    if (!frame) frame = requestAnimationFrame(update);
  };

  // Where on the page the lamp and the float at the waterline are while the buoy rests at its mooring, measured on its box, which
  // it never moves, from its picture's coordinates, where the float's top is at 0 0 and its bottom at 0 8.
  let buoyBox = document.getElementById("buoy");
  let buoyPicture = buoyBox.querySelector("svg");
  let lamp = document.getElementById("buoyLamp");
  let float = buoyPicture.querySelector(".top");
  let mooring = null;
  let moor = () => {
    let rect = buoyBox.getBoundingClientRect();
    let view = buoyPicture.viewBox.baseVal;
    let at = (px, py) => [rect.left + scrollX + (px - view.x) / view.width * rect.width,
      rect.top + scrollY + (py - view.y) / view.height * rect.height];
    mooring = { foot: at(0, 8), lamp: at(lamp.cx.baseVal.value, lamp.cy.baseVal.value) };
    light.size = float.rx.baseVal.value / view.width * rect.width;
  };
  // Its lamp pulses as its light on the water does, which drawOcean times from when the page started.
  buoyBox.querySelectorAll(".beacon").forEach((beacon) => beacon.getAnimations().forEach((animation) => animation.startTime = 0));

  // The buoy drifts with the water and swings back on its mooring, where it rests a little downstream of the current, so it only
  // moves as the swell sways and rocks it, until a passing sheet or a stirring pointer sets the water under it moving.
  // Its distance from the mooring and its speed in shorter sides, downwards on the page.
  let buoy = { x: 0, y: 0, vx: 0, vy: 0 };
  let lastTime = 0;
  let wander = (t) => .6 * Math.sin(t * .9) + .4 * Math.sin(t * 2.3 + 1);
  // Held by a pointer where it was taken, as far as its chain lets it.
  let held = null;
  buoyPicture.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    let side = Math.min(innerWidth, innerHeight);
    held = { x: event.clientX, y: event.clientY, dx: buoy.x - event.clientX / side, dy: buoy.y - event.clientY / side };
  });
  window.addEventListener("pointermove", (event) => held && Object.assign(held, { x: event.clientX, y: event.clientY }));
  ["pointerup", "pointercancel"].forEach((type) => window.addEventListener(type, () => held = null));
  let bob = (time) => {
    if (stale) moor();
    let elapsed = Math.min((time - lastTime) / 1000, .1);
    lastTime = time;
    let side = Math.min(innerWidth, innerHeight);
    buoy.vx += (BUOY_DRAG * (light.flow[0] - buoy.vx) - BUOY_SPRING * buoy.x) * elapsed + light.kick[0];
    buoy.vy += (BUOY_DRAG * (-light.flow[1] - buoy.vy) - BUOY_SPRING * buoy.y) * elapsed - light.kick[1];
    light.kick = [0, 0];
    if (held) {
      buoy.vx = elapsed && (held.x / side + held.dx - buoy.x) / elapsed;
      buoy.vy = elapsed && (held.y / side + held.dy - buoy.y) / elapsed;
    }
    buoy.x += buoy.vx * elapsed;
    buoy.y += buoy.vy * elapsed;
    // The chain stops it, taking away its speed away from the mooring.
    let distance = Math.hypot(buoy.x, buoy.y);
    if (distance > BUOY_REACH) {
      let outwards = Math.max(0, (buoy.vx * buoy.x + buoy.vy * buoy.y) / distance);
      buoy.vx -= outwards * buoy.x / distance;
      buoy.vy -= outwards * buoy.y / distance;
      buoy.x *= BUOY_REACH / distance;
      buoy.y *= BUOY_REACH / distance;
    }
    let t = time / 2000;
    let dx = side * (buoy.x + BUOY_SWAY * wander(t));
    let dy = side * (buoy.y + .6 * BUOY_SWAY * wander(t + 7));
    let rock = BUOY_ROCK * wander(1.3 * t + 3);
    // The lamp turns with it about the float's bottom.
    let [footX, footY] = mooring.foot;
    let [lampX, lampY] = mooring.lamp;
    let angle = rock * Math.PI / 180;
    x = footX + (lampX - footX) * Math.cos(angle) - (lampY - footY) * Math.sin(angle) + dx - scrollX;
    y = footY + (lampX - footX) * Math.sin(angle) + (lampY - footY) * Math.cos(angle) + dy - scrollY;
    light.foot = [footX + dx - scrollX, footY + dy - scrollY];
    // This update covers any a scroll or resize queued for the same frame.
    cancelAnimationFrame(frame);
    update();
    // Moved only after, as reading the scroll after writing a style waits for it.
    buoyPicture.style.translate = `${dx}px ${dy}px`;
    buoyPicture.style.rotate = `${rock}deg`;
    requestAnimationFrame(bob);
  };

  window.addEventListener("scroll", () => moveLight(x, y));
  window.addEventListener("resize", () => {
    stale = true;
    moveLight(x, y);
  });
  // Any lit element, its section or the page changing size may move the others.
  let resizes = new ResizeObserver(() => stale = true);
  [...elements, ...document.getElementsByClassName("subsection"), document.body].forEach((element) => resizes.observe(element));
  moor();
  light.foot = [mooring.foot[0] - scrollX, mooring.foot[1] - scrollY];
  requestAnimationFrame((time) => {
    lastTime = time;
    bob(time);
  });
  return light;
}

// Blinks once or twice after random pauses, swings, smiles or claps after others, rolls or jumps when hovered,
// and smiles and blinks after a swing or a roll.
function animateSpheal() {
  let spheal = document.getElementById("spheal");
  let tail = document.getElementById("sphealTail");
  let lids = document.querySelectorAll(".lid");
  let mouth = document.getElementById("sphealMouth");
  // Each flipper with the sign that turns it down, towards the ground.
  let flippers = [[document.getElementById("sphealFlipper"), 1], [document.getElementById("sphealFlipperBack"), -1]];

  let blink = () => {
    if ("sleep" in spheal.dataset) return;
    let iterations = 1 + Math.floor(Math.random() * 2);
    lids.forEach((lid) => lid.animate({ transform: ["scaleY(0)", "scaleY(1)", "scaleY(0)"] }, { duration: BLINK_DURATION, iterations }));
  };

  let keepBlinking = () => {
    blink();
    setTimeout(keepBlinking, BLINK_PAUSE_MIN + Math.random() * (BLINK_PAUSE_MAX - BLINK_PAUSE_MIN));
  };

  // Opens the mouth quickly, keeps grinning a while and closes it again.
  let smile = () => mouth.animate([{ scale: "1 0", easing: "ease-out" }, { scale: "1 1", offset: .15 },
    { scale: "1 1", offset: .85, easing: "ease-in" }, { scale: "1 0" }], SMILE_DURATION).finished;

  // Rolls back and forth on its belly like a sine, further with every swing until it almost tips over, then calming down again.
  // Leaning back, the tail stays on the ground, as if it pushed itself off with it, bending up behind the body so it never covers it,
  // and leaning forward, the flippers press down on the ground the same way.
  let swing = () => {
    let body = [];
    let push = [];
    let paddle = [];
    for (let i = 0; i <= SWING_COUNT * SWING_STEPS; i++) {
      let t = i / (SWING_COUNT * SWING_STEPS);
      let tilt = SWING_TILT * Math.sin(Math.PI * t) * Math.sin(2 * Math.PI * SWING_COUNT * t);
      tilt = tilt < 0 ? tilt / 2 : tilt;
      body.push({ rotate: tilt + "deg", translate: BELLY_RADIUS * tilt * Math.PI / 180 * 100 + "% 0" });
      push.push({ rotate: -Math.max(0, tilt) * SWING_PUSH + "deg", zIndex: tilt > 0 ? -1 : "auto" });
      paddle.push(-Math.min(0, tilt) * SWING_PUSH);
    }
    tail.animate(push, SWING_COUNT * SWING_PERIOD);
    flippers.forEach(([flipper, down]) => flipper.animate({ rotate: paddle.map((angle) => down * angle + "deg") }, SWING_COUNT * SWING_PERIOD));
    // Marks that the swing moves the spheal, so lightScene measures where it is again every frame.
    spheal.dataset.swing = "";
    return spheal.animate(body, SWING_COUNT * SWING_PERIOD).finished.then(() => {
      delete spheal.dataset.swing;
      smile();
      blink();
    });
  };

  // Claps its flippers up against its belly a few times.
  let clap = () => Promise.all(flippers.map(([flipper, down]) => flipper.animate(
    { rotate: ["0deg", -down * CLAP_ANGLE + "deg", "0deg"], scale: ["1", CLAP_SCALE + " 1", "1"] },
    { duration: CLAP_DURATION, iterations: CLAP_COUNT, easing: "ease-in-out" }).finished));

  // A ZzzZZ rising from its head, each letter larger and higher than the last.
  let snore = () => {
    let rect = spheal.getBoundingClientRect();
    let zzz = document.createElement("span");
    zzz.className = "zzz";
    zzz.ariaHidden = "true";
    Array.from(SNORE_LETTERS, (letter, i) => {
      let bold = document.createElement("b");
      bold.textContent = letter;
      Object.assign(bold.style, { fontSize: (letter === "Z" ? 1.2 : .8) + .15 * i + "em", translate: `0 ${-.3 * i}em` });
      zzz.append(bold);
    });
    Object.assign(zzz.style, { left: rect.left + scrollX + .4 * rect.width + "px", top: rect.top + scrollY + "px" });
    zzz.addEventListener("animationend", () => zzz.remove());
    document.body.append(zzz);
  };

  // Sleeps until SLEEP_DURATION passed or wake is called, starting over if already asleep.
  let wake = () => {};
  let sleep = () => new Promise((resolve) => {
    wake();
    spheal.dataset.sleep = "";
    let pause = () => SNORE_PAUSE_MIN + Math.random() * (SNORE_PAUSE_MAX - SNORE_PAUSE_MIN);
    let keepSnoring = () => {
      snore();
      snoring = setTimeout(keepSnoring, pause());
    };
    let snoring = setTimeout(keepSnoring, pause());
    let alarm = setTimeout(() => wake(), SLEEP_DURATION);
    wake = () => {
      clearTimeout(snoring);
      clearTimeout(alarm);
      delete spheal.dataset.sleep;
      wake = () => {};
      resolve();
    };
  });

  // After every random pause does one of these, sleeping too in dark mode, unless asleep already, then waits for the next.
  let idles = [swing, smile, clap];
  let idle = () => setTimeout(async () => {
    let choices = document.documentElement.dataset.theme === "dark" ? [...idles, sleep] : idles;
    if (!("sleep" in spheal.dataset)) await choices[Math.floor(Math.random() * choices.length)]();
    idle();
  }, IDLE_PAUSE_MIN + Math.random() * (IDLE_PAUSE_MAX - IDLE_PAUSE_MIN));

  // Looks at the pointer, or on touch screens where the page was last touched, its eyes turned furthest once that is a width away
  // from them, at first at the window's top left corner.
  let gaze = { x: 0, y: 0, page: false };
  // Where its eyes are on the page, measured again only once the page changes size, so looking never waits for a layout, and
  // where they look, in steps of an eighth, as each step renders its shading again.
  let eyes = {};
  let place = () => {
    let rect = spheal.getBoundingClientRect();
    eyes = { x: rect.left + scrollX + .25 * rect.width, y: rect.top + scrollY + .18 * rect.height, width: rect.width };
  };
  let looking = [];
  let look = () => {
    let dx = gaze.x + (gaze.page ? 0 : scrollX) - eyes.x;
    let dy = gaze.y + (gaze.page ? 0 : scrollY) - eyes.y;
    let distance = Math.max(Math.hypot(dx, dy), eyes.width);
    let toward = [Math.round(8 * dx / distance) / 8, Math.round(8 * dy / distance) / 8];
    // Written with the next frame, after everything reading the scroll.
    if (toward[0] !== looking[0] || toward[1] !== looking[1]) requestAnimationFrame(() => {
      spheal.style.setProperty("--lx", toward[0]);
      spheal.style.setProperty("--ly", toward[1]);
    });
    looking = toward;
  };
  let follow = (event) => {
    let touch = event.pointerType !== "mouse";
    gaze = { x: event.clientX + (touch ? scrollX : 0), y: event.clientY + (touch ? scrollY : 0), page: touch };
    look();
  };
  window.addEventListener("pointermove", follow);
  window.addEventListener("pointerdown", follow);
  window.addEventListener("scroll", look);
  new ResizeObserver(place).observe(document.body);
  place();
  look();

  new MutationObserver(() => document.documentElement.dataset.theme === "dark" ? sleep() : wake())
    .observe(document.documentElement, { attributeFilter: ["data-theme"] });
  spheal.addEventListener("pointerenter", () => {
    wake();
    if (spheal.dataset.trick) return;
    spheal.style.setProperty("--turns", ROLL_TURNS_MIN + Math.floor(Math.random() * (ROLL_TURNS_MAX - ROLL_TURNS_MIN + 1)));
    spheal.dataset.trick = SPHEAL_TRICKS[Math.floor(Math.random() * SPHEAL_TRICKS.length)];
  });
  // A roll has more animations, it only ends once the tail is back out.
  spheal.addEventListener("animationend", (event) => {
    if (event.animationName === "untuck" || event.animationName === "jump") delete spheal.dataset.trick;
    if (event.animationName === "untuck") {
      smile();
      blink();
    }
  });
  keepBlinking();
  idle();
}

// Content starts blurred and sharpens once its section is in the window, the slower the closer it is to the top or bottom edge.
// A section shares one blur, so the text and the image beside it sharpen together, the image a little later.
function revealContent() {
  let items = Array.from(document.getElementsByClassName("subsection"), (section) =>
    ({ section, images: section.querySelectorAll(".glow, #sphealBody"), blur: REVEAL_BLUR, imageBlur: REVEAL_BLUR }));
  let frame = 0;
  let lastTime = 0;

  let applyBlur = (item, i) => {
    item.section.style.filter = item.blur ? "blur(" + item.blur + "rem)" : "";
    // The section's blur already blurs its images, which only add what their own blur has more.
    let extra = Math.sqrt(item.imageBlur ** 2 - item.blur ** 2);
    item.images.forEach((image) => image.style.filter = extra ? "blur(" + extra + "rem)" : "");
    item.section.style.setProperty("--below", (i + 1 < items.length ? items[i + 1].blur : 0) + "rem");
  };

  let update = (time) => {
    let seconds = (time - lastTime) / 1000;
    lastTime = time;
    // From where the sections are on the page, measured again only once it changes size, so this never waits for a layout.
    let rects = places.map(({ top, bottom }) => ({ top: top - scrollY, bottom: bottom - scrollY }));
    let settled = true;
    items.forEach((item, i) => {
      // Whatever left the window fades in again when it reappears.
      let hidden = rects[i].bottom < 0 || rects[i].top > innerHeight;
      // Distance of the middle of the visible part to the nearer window edge, as a fraction of the window height.
      let middle = (Math.max(rects[i].top, 0) + Math.min(rects[i].bottom, innerHeight)) / 2;
      let distance = Math.min(middle, innerHeight - middle) / innerHeight;
      // REVEAL_SPEED at REVEAL_LINE, none at the edge, but never slower than sharpening within REVEAL_TIME.
      let speed = REVEAL_SPEED * Math.expm1(distance / REVEAL_LINE) / Math.expm1(1);
      let slowest = REVEAL_BLUR / REVEAL_TIME;
      item.blur = hidden ? REVEAL_BLUR : Math.max(0, item.blur - Math.max(slowest, speed) * seconds);
      item.imageBlur = hidden ? REVEAL_BLUR : Math.max(0, item.imageBlur - Math.max(slowest, speed * REVEAL_IMAGE_SPEED) * seconds);
      settled = settled && (hidden || !item.imageBlur);
    });
    items.forEach(applyBlur);
    frame = settled ? 0 : requestAnimationFrame(update);
  };

  // Time starts at the first frame, so neither a slow load nor an idle wait uses up the deblurring.
  let wake = () => {
    if (frame) return;
    frame = requestAnimationFrame((time) => {
      lastTime = time;
      frame = requestAnimationFrame(update);
    });
  };

  let places = [];
  new ResizeObserver(() => places = items.map(({ section }) => {
    let rect = section.getBoundingClientRect();
    return { top: rect.top + scrollY, bottom: rect.bottom + scrollY };
  })).observe(document.body);
  items.forEach(applyBlur);
  window.addEventListener("scroll", wake);
  window.addEventListener("resize", wake);
  wake();
}

window.addEventListener("DOMContentLoaded", async () => {
  let container = document.getElementById("container");
  let darkModeToggle = document.getElementById("darkMode");

  let updateStyle = () => {
    darkModeToggle.firstElementChild.src = darkMode ? "icons/sun." + IMAGE_FORMAT : "icons/moon." + IMAGE_FORMAT;
    document.documentElement.dataset.theme = darkMode ? "dark" : "light";
  };

  updateStyle();

  darkModeToggle.addEventListener("click", () => {
    darkMode = !darkMode;
    localStorage.setItem("darkMode", darkMode);
    updateStyle();
  });

  switch (PAGE) {
    case "home":
      Array.from(document.getElementsByClassName("projectLinks")).forEach((item) => {
        item.href = "?page=iframe&target=" + item.getAttribute("href");
      });

      // Runs before the browser follows the link, so this same click already opens the mail app.
      document.getElementById("mail").addEventListener("click", (event) => {
        let address = MAIL_PARTS.join("@");
        event.currentTarget.href = "mailto:" + address + MAIL_SUBJECT;
        event.currentTarget.textContent = address;
      }, { once: true });

      if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
        Array.from(document.getElementsByClassName("typed")).forEach(typeHeader);
        castShadows();
        drawOcean(lightScene());
        animateSpheal();
        revealContent();
      }

      let img = document.getElementById("originalImage");
      let shadow = document.getElementById("imageShadow");

      let screenNum = Math.floor(Math.random() * 5);

      let updateImage = () => {
        img.src = PATH_SCREENSHOT + screenNum % 5 + "." + IMAGE_FORMAT;
        shadow.src = PATH_GLOW + screenNum % 5 + "." + IMAGE_FORMAT;
        screenNum++;
      };

      img.addEventListener("pointerover", updateImage);
      updateImage();
      setInterval(() => {
        updateImage();
        if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
          img.animate([{}, { transform: "scale(1.02)" }, {}], { duration: GALLERY_SWELL, easing: "ease-in-out" });
      }, GALLERY_PERIOD);
      break;

    case "iframe":
      let iframe = document.createElement("iframe");

      switch (TARGET) {
        case 'FlexLight/':
          document.title = "Bendik Arbogast - FlexLight";
          let source = PATH_FLEXLIGHT
          for(const [key, value] of URL_PARAMS.entries()) source += key + '=' + value + '&';
          iframe.src = source;

          let ignoreInitial = true;
          iframe.addEventListener('load', () => {
            if(ignoreInitial) {
              // Pass on all search params
              ignoreInitial = false;
            } else {
              let iframeUrlParams = new URLSearchParams(iframe.contentWindow.location.search);
              for(const [key, value] of iframeUrlParams.entries()) URL_PARAMS.set(key, value);
              location.search = URL_PARAMS.toString();
            }
          });
          break;
        default:
          iframe.src = TARGET;
          break;
      }
      container.appendChild(iframe);
      // Focus iframe to directly enable event listeners
      iframe.contentWindow.focus();
      break;

    default:
      container.innerHTML = await fetchAsText(PAGE + ".html");
      document.title = "Bendik Arbogast - " + container.querySelector("strong").textContent;
      break;
  }
});
