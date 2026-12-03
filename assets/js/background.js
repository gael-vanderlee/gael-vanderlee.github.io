const canvas = document.getElementById("background");
const ctx = canvas.getContext("2d");

// Configurable variables
const config = {
  enableDotsAnimation: true,
  numDots: 0, // Maximum number of dots, set from the document size
  blockPadding: 24, // Margin in pixels kept free of stars around text and media
  dotMinRadius: 1, // Minimum dot radius
  dotMaxRadius: 2, // Maximum dot radius
  dotMaxSpeed: 1, // Maximum dot speed
  mouseRepellRadius: 100, // Mouse repel radius in pixels
  mouseRepellForce: 0.05, // Mouse repel force
  minTransparency: 0.7, // Minimum transparency for flickering effect
  maxTransparency: 1, // Maximum transparency for flickering effect
  transparencyChange: 0.05, // Amount of change in transparency for flickering effect
  dampingFactor: 0.99, // Damping factor for slowing down the dots
  fillDuration: 3600000, // Time from the first dot to a full sky, in ms; dots appear slowly, then faster
  dotStartDelay: 300000, // Easter egg: how long to linger on a page before the first dot shows up, in ms
};

// Debug overlay, only active with ?stars-debug in the URL: shows the area where stars
// may appear (green) and the content rects that block them (red), and spawns stars fast
const debugMode = new URLSearchParams(window.location.search).has("stars-debug");
if (debugMode) {
  config.dotStartDelay = 0;
  config.fillDuration = 5000;
}

let dots = [];
let rects = [];
let mouse = { x: 0, y: 0, moved: false };

function addDot() {
  if (dots.length < config.numDots) {
    dots.push({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      vx: 0, // Set initial x velocity to 0
      vy: 0, // Set initial y velocity to 0
      radius: Math.random() * (config.dotMaxRadius - config.dotMinRadius) + config.dotMinRadius,
      transparency: 0, // Add transparency property
    });
  }
}

// Visible parts of a viewport rect of el: empty if el is hidden or clipped away by an ancestor
function visibleRect(el, rect) {
  if (getComputedStyle(el).visibility === "hidden") return null;
  let { left, top, right, bottom } = rect;
  for (let node = el; node && node !== document.body; node = node.parentElement) {
    const style = getComputedStyle(node);
    if (style.opacity === "0") return null;
    if (style.overflowX !== "visible" || style.overflowY !== "visible") {
      const clip = node.getBoundingClientRect();
      left = Math.max(left, clip.left);
      top = Math.max(top, clip.top);
      right = Math.min(right, clip.right);
      bottom = Math.min(bottom, clip.bottom);
    }
  }
  return right > left && bottom > top ? { left, top, right, bottom } : null;
}

// Rects of visible leaf content in document coordinates: text lines and media/controls, padded
function measureRects() {
  const found = [];
  const range = document.createRange();
  const textWalker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => (node.textContent.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
  });
  while (textWalker.nextNode()) {
    range.selectNodeContents(textWalker.currentNode);
    const el = textWalker.currentNode.parentElement;
    for (const rect of range.getClientRects()) found.push(visibleRect(el, rect));
  }
  for (const el of document.body.querySelectorAll("img, svg, video, canvas:not(#background), iframe, input, button, select, textarea")) {
    found.push(visibleRect(el, el.getBoundingClientRect()));
  }
  const pad = config.blockPadding;
  return found.filter(Boolean).map((r) => ({
    left: r.left + window.scrollX - pad,
    top: r.top + window.scrollY - pad,
    right: r.right + window.scrollX + pad,
    bottom: r.bottom + window.scrollY + pad,
  }));
}

// Tint the allowed area green and outline the blocking rects in red
function drawDebugOverlay() {
  ctx.fillStyle = "rgba(0, 200, 0, 0.18)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = "rgba(255, 0, 0, 0.8)";
  for (const rect of rects) {
    ctx.clearRect(rect.left, rect.top, rect.right - rect.left, rect.bottom - rect.top);
    ctx.strokeRect(rect.left, rect.top, rect.right - rect.left, rect.bottom - rect.top);
  }
}

// Fit the canvas to the document and re-measure the blocking rects
function refreshLayout() {
  canvas.width = document.body.scrollWidth;
  canvas.height = document.body.scrollHeight;
  config.numDots = debugMode ? 400 : Math.round((canvas.width * canvas.height) / 500);
  rects = measureRects();
}

window.onload = () => {
  refreshLayout();

  if (config.enableDotsAnimation) {
    // Easter egg: the sky stays empty until you have stayed on the page a while.
    // The timer is per page load, so it only rewards lingering, not browsing.
    setTimeout(() => {
      // Accelerating fill: the target count grows with the square of elapsed time,
      // so the sky starts sparse and is full after fillDuration
      const start = Date.now();
      const fill = () => {
        const progress = Math.min((Date.now() - start) / config.fillDuration, 1);
        const target = Math.max(1, Math.round(config.numDots * progress * progress));
        while (dots.length < target) addDot();
      };
      fill();
      setInterval(fill, 1000);
    }, config.dotStartDelay);
  }

  // Content size changes (window resize, expanding an abstract, late layout) trigger a debounced re-measure
  let refreshTimer;
  new ResizeObserver(() => {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(refreshLayout, 150);
  }).observe(document.body);

  animate();
};

window.onmousemove = (e) => {
  mouse.x = e.pageX;
  mouse.y = e.pageY;
  mouse.moved = true; // Set the moved flag to true
};

function animate() {
  window.requestAnimationFrame(animate);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  // Dark mode easter egg: white stars would be invisible on the light theme anyway
  if (document.documentElement.getAttribute("data-theme") !== "dark") return;
  if (debugMode) drawDebugOverlay();

  const mouseRepellRadiusSq = config.mouseRepellRadius * config.mouseRepellRadius;

  dots = dots.filter((dot) => {
    // Filter out dots that are not visible
    if (mouse.moved) {
      const dx = dot.x - mouse.x;
      const dy = dot.y - mouse.y;
      const distSq = dx * dx + dy * dy;

      if (distSq < mouseRepellRadiusSq) {
        const dist = Math.sqrt(distSq);
        const repellForce = config.mouseRepellForce * (1 - dist / config.mouseRepellRadius);

        dot.vx += (dx / dist) * repellForce;
        dot.vy += (dy / dist) * repellForce;

        const speedSq = dot.vx * dot.vx + dot.vy * dot.vy;
        if (speedSq > config.dotMaxSpeed * config.dotMaxSpeed) {
          const speed = Math.sqrt(speedSq);
          dot.vx = (dot.vx / speed) * config.dotMaxSpeed;
          dot.vy = (dot.vy / speed) * config.dotMaxSpeed;
        }
      }
    }

    // Apply damping to slow down the dots
    dot.vx *= config.dampingFactor;
    dot.vy *= config.dampingFactor;

    dot.x += dot.vx;
    dot.y += dot.vy;
    if (dot.x < 0) dot.x = canvas.width;
    if (dot.x > canvas.width) dot.x = 0;
    if (dot.y < 0) dot.y = canvas.height;
    if (dot.y > canvas.height) dot.y = 0;

    let inRect = rects.some((rect) => dot.x > rect.left && dot.x < rect.right && dot.y > rect.top && dot.y < rect.bottom);

    if (!inRect) {
      ctx.beginPath();
      ctx.arc(dot.x, dot.y, dot.radius, 0, Math.PI * 2, false);
      ctx.fillStyle = `rgba(255, 255, 255, ${dot.transparency})`; // Use dot's transparency
      ctx.fill();
    }

    // Update transparency for fade-in effect
    if (dot.transparency < config.minTransparency) {
      dot.transparency += 0.01;
    } else {
      // Update transparency for flickering effect
      dot.transparency += Math.random() * 2 * config.transparencyChange - config.transparencyChange; // Random value between -transparencyChange and transparencyChange
      dot.transparency = Math.min(Math.max(dot.transparency, config.minTransparency), config.maxTransparency); // Clamp between minTransparency and maxTransparency
    }

    // Return true if dot is not in a rectangle and within the canvas area, false otherwise
    return !inRect && dot.x >= 0 && dot.x <= canvas.width && dot.y >= 0 && dot.y <= canvas.height;
  });

  mouse.moved = false; // Reset the moved flag
}
