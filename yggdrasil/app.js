(() => {
  "use strict";

  const world = document.getElementById("world");
  const treeCanvas = document.getElementById("cosmic-tree");
  const glowCanvas = document.getElementById("branch-field");
  const readout = document.getElementById("branch-name");
  const aura = document.getElementById("cursor-aura");
  const tree = treeCanvas.getContext("2d", { alpha: false });
  const glow = glowCanvas.getContext("2d");

  const routes = [
    { name: "Sacred Timeline", color: "#73ff8f", points: [[.58,.86],[.58,.73],[.57,.59],[.56,.44],[.55,.28],[.54,.12]] },
    { name: "Earth-616", color: "#00f5ff", points: [[.57,.61],[.49,.55],[.40,.48],[.29,.38],[.16,.27]] },
    { name: "Earth-838", color: "#2aa8ff", points: [[.56,.52],[.48,.44],[.40,.34],[.31,.24],[.21,.15]] },
    { name: "Branch 13-C", color: "#bb5cff", points: [[.56,.44],[.51,.35],[.47,.25],[.43,.17],[.38,.10]] },
    { name: "Void Continuum", color: "#ff4fd8", points: [[.56,.42],[.60,.33],[.64,.23],[.69,.14],[.74,.09]] },
    { name: "Quantum Branch", color: "#00e5ff", points: [[.57,.49],[.66,.41],[.75,.33],[.84,.24],[.92,.17]] },
    { name: "Nexus Event 7", color: "#397dff", points: [[.57,.57],[.67,.52],[.77,.47],[.86,.39],[.94,.31]] },
    { name: "Temporal Variant", color: "#d64dff", points: [[.58,.65],[.68,.61],[.78,.59],[.87,.55],[.94,.49]] },
    { name: "Root Timeline 41", color: "#37eab5", points: [[.58,.72],[.49,.77],[.40,.82],[.31,.88],[.22,.92]] },
    { name: "Root Timeline 92", color: "#19cfff", points: [[.58,.72],[.66,.78],[.75,.83],[.84,.88],[.91,.91]] },
    { name: "The Far Shore", color: "#8cff70", points: [[.58,.70],[.54,.77],[.50,.84],[.47,.91]] },
    { name: "Uncatalogued Reality", color: "#ff55c8", points: [[.59,.70],[.62,.77],[.66,.84],[.70,.91]] }
  ];

  let width = 0;
  let height = 0;
  let treeScale = 1;
  let glowScale = 1;
  let active = -1;
  let frame = 0;
  let resizeTimer = 0;
  let pointerFrame = 0;
  let pendingPointer = null;
  let lastAnimationTime = 0;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  function randomFactory(seed) {
    let value = seed >>> 0;
    return () => {
      value += 0x6d2b79f5;
      let t = value;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function screenPoint(point) {
    const shift = width < 760 ? -.08 : 0;
    return { x: (point[0] + shift) * width, y: point[1] * height };
  }

  function smoothPath(context, normalizedPoints) {
    const points = normalizedPoints.map(screenPoint);
    context.beginPath();
    context.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length - 1; i += 1) {
      const x = (points[i].x + points[i + 1].x) / 2;
      const y = (points[i].y + points[i + 1].y) / 2;
      context.quadraticCurveTo(points[i].x, points[i].y, x, y);
    }
    const end = points[points.length - 1];
    context.lineTo(end.x, end.y);
  }

  function sampleRoute(route, t) {
    const scaled = t * (route.points.length - 1);
    const index = Math.min(route.points.length - 2, Math.floor(scaled));
    const local = scaled - index;
    const a = route.points[index];
    const b = route.points[index + 1];
    return [
      a[0] + (b[0] - a[0]) * local,
      a[1] + (b[1] - a[1]) * local
    ];
  }

  function jitteredRoute(route, random, strength, start = 0) {
    const points = [];
    const count = 13;
    const phase = random() * Math.PI * 2;
    const frequency = 2.5 + random() * 4;
    for (let i = 0; i <= count; i += 1) {
      const t = start + (1 - start) * (i / count);
      const point = sampleRoute(route, t);
      const taper = Math.sin(Math.PI * (i / count));
      const wave = Math.sin(t * frequency * Math.PI + phase);
      points.push([
        point[0] + (random() - .5) * strength * taper + wave * strength * .24,
        point[1] + (random() - .5) * strength * .45 * taper
      ]);
    }
    return points;
  }

  function drawSpace(random) {
    tree.fillStyle = "#01030b";
    tree.fillRect(0, 0, width, height);

    const cloud = tree.createRadialGradient(width * .58, height * .46, 0, width * .58, height * .46, Math.max(width, height) * .58);
    cloud.addColorStop(0, "rgba(0,220,206,.14)");
    cloud.addColorStop(.3, "rgba(27,70,142,.11)");
    cloud.addColorStop(.62, "rgba(72,17,104,.08)");
    cloud.addColorStop(1, "rgba(0,0,0,0)");
    tree.fillStyle = cloud;
    tree.fillRect(0, 0, width, height);

    const starCount = Math.floor(width * height / 4100);
    for (let i = 0; i < starCount; i += 1) {
      const x = random() * width;
      const y = random() * height;
      const radius = random() < .025 ? 1.25 : .25 + random() * .55;
      const tint = random();
      tree.fillStyle = tint > .82
        ? `rgba(68,224,255,${.14 + random() * .34})`
        : `rgba(189,207,255,${.08 + random() * .26})`;
      tree.beginPath();
      tree.arc(x, y, radius, 0, Math.PI * 2);
      tree.fill();
    }
  }

  function drawTrunk(random) {
    const trunk = routes[0];
    tree.save();
    tree.globalCompositeOperation = "screen";

    const aura = tree.createRadialGradient(width * .58, height * .54, 0, width * .58, height * .54, Math.min(width, height) * .25);
    aura.addColorStop(0, "rgba(81,255,125,.19)");
    aura.addColorStop(.38, "rgba(0,218,193,.07)");
    aura.addColorStop(1, "rgba(0,0,0,0)");
    tree.fillStyle = aura;
    tree.fillRect(0, 0, width, height);

    const density = width < 760 ? 58 : 84;
    for (let i = 0; i < density; i += 1) {
      const spread = .008 + random() * .025;
      const points = jitteredRoute(trunk, random, spread);
      const bright = random() > .91;
      smoothPath(tree, points);
      tree.lineCap = "round";
      tree.lineWidth = bright ? .7 + random() * .65 : .25 + random() * .45;
      tree.strokeStyle = bright
        ? `rgba(218,255,203,${.28 + random() * .34})`
        : `rgba(${36 + random() * 38},${160 + random() * 80},${103 + random() * 58},${.1 + random() * .2})`;
      tree.shadowColor = bright ? "#8dffac" : "transparent";
      tree.shadowBlur = bright ? 5 : 0;
      tree.stroke();
    }
    tree.restore();
  }

  function drawRouteFibers(route, index, random) {
    tree.save();
    tree.globalCompositeOperation = "screen";
    const density = width < 760 ? 22 : (index < 8 ? 34 : 26);

    for (let i = 0; i < density; i += 1) {
      const spread = .003 + random() * .016;
      const start = random() * .1;
      const points = jitteredRoute(route, random, spread, start);
      const bright = random() > .9;
      smoothPath(tree, points);
      tree.lineCap = "round";
      tree.lineWidth = bright ? .55 + random() * .65 : .2 + random() * .38;
      tree.strokeStyle = route.color;
      tree.globalAlpha = bright ? .42 + random() * .28 : .08 + random() * .18;
      tree.shadowColor = bright ? route.color : "transparent";
      tree.shadowBlur = bright ? 5 : 0;
      tree.stroke();
    }

    const end = screenPoint(route.points[route.points.length - 1]);
    for (let i = 0; i < 14; i += 1) {
      const angle = (index < 8 ? -Math.PI / 2 : Math.PI / 2) + (random() - .5) * 2.8;
      const length = (18 + random() * 95) * Math.min(width / 1200, 1.15);
      const bend = (random() - .5) * 34;
      tree.beginPath();
      tree.moveTo(end.x + (random() - .5) * 10, end.y + (random() - .5) * 9);
      tree.quadraticCurveTo(
        end.x + Math.cos(angle) * length * .48 + bend,
        end.y + Math.sin(angle) * length * .48,
        end.x + Math.cos(angle) * length,
        end.y + Math.sin(angle) * length
      );
      tree.lineWidth = .18 + random() * .38;
      tree.strokeStyle = route.color;
      tree.globalAlpha = .04 + random() * .12;
      tree.shadowBlur = 0;
      tree.stroke();
    }
    tree.restore();
  }

  function drawNeuralMesh(random) {
    tree.save();
    tree.globalCompositeOperation = "screen";

    for (let i = 1; i < 8; i += 1) {
      const a = screenPoint(sampleRoute(routes[i], .58 + random() * .3));
      const partner = 1 + ((i + (random() > .5 ? 1 : 2)) % 7);
      const b = screenPoint(sampleRoute(routes[partner], .58 + random() * .3));
      tree.beginPath();
      tree.moveTo(a.x, a.y);
      tree.quadraticCurveTo((a.x + b.x) / 2, Math.min(a.y, b.y) - 10 - random() * 24, b.x, b.y);
      tree.strokeStyle = i % 3 === 0 ? "#ff4fd8" : "#27dfff";
      tree.globalAlpha = .08;
      tree.lineWidth = .55;
      tree.stroke();
    }

    routes.forEach((route, routeIndex) => {
      const nodeCount = routeIndex === 0 ? 7 : 5;
      for (let i = 1; i <= nodeCount; i += 1) {
        const point = screenPoint(sampleRoute(route, i / (nodeCount + 1)));
        const radius = routeIndex === 0 ? 2.2 : 1.5;
        tree.beginPath();
        tree.arc(point.x, point.y, radius, 0, Math.PI * 2);
        tree.fillStyle = route.color;
        tree.globalAlpha = .78;
        tree.shadowColor = route.color;
        tree.shadowBlur = 5;
        tree.fill();
      }
    });
    tree.restore();
  }

  function drawDust(random) {
    tree.save();
    tree.globalCompositeOperation = "screen";
    for (let i = 0; i < 140; i += 1) {
      const angle = random() * Math.PI * 2;
      const distance = Math.pow(random(), .62) * Math.min(width, height) * .47;
      const x = width * .58 + Math.cos(angle) * distance;
      const y = height * .52 + Math.sin(angle) * distance;
      const radius = .25 + random() * 1.15;
      tree.fillStyle = `rgba(${135 + random() * 75},${194 + random() * 51},${128 + random() * 55},${.025 + random() * .19})`;
      tree.beginPath();
      tree.arc(x, y, radius, 0, Math.PI * 2);
      tree.fill();
    }
    tree.restore();
  }

  function renderTree() {
    const random = randomFactory(19831017);
    tree.setTransform(treeScale, 0, 0, treeScale, 0, 0);
    drawSpace(random);
    drawTrunk(random);
    routes.slice(1).forEach((route, index) => drawRouteFibers(route, index + 1, random));
    drawNeuralMesh(random);
    drawDust(random);

    const vignette = tree.createRadialGradient(width * .58, height * .5, Math.min(width, height) * .1, width * .58, height * .5, Math.max(width, height) * .72);
    vignette.addColorStop(.35, "rgba(0,0,0,0)");
    vignette.addColorStop(1, "rgba(0,2,1,.62)");
    tree.fillStyle = vignette;
    tree.fillRect(0, 0, width, height);
  }

  function distanceToSegment(point, start, end) {
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const lengthSquared = dx * dx + dy * dy;
    if (!lengthSquared) return Math.hypot(point.x - start.x, point.y - start.y);
    let t = ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(point.x - start.x - t * dx, point.y - start.y - t * dy);
  }

  function nearestRoute(point) {
    let nearest = -1;
    let minimum = width < 760 ? 34 : 27;
    routes.forEach((route, index) => {
      const points = route.points.map(screenPoint);
      for (let i = 0; i < points.length - 1; i += 1) {
        const distance = distanceToSegment(point, points[i], points[i + 1]);
        if (distance < minimum) {
          minimum = distance;
          nearest = index;
        }
      }
    });
    return nearest;
  }

  function drawActive(time) {
    glow.setTransform(glowScale, 0, 0, glowScale, 0, 0);
    glow.clearRect(0, 0, width, height);
    if (active < 0) return;

    const route = routes[active];
    glow.save();
    glow.globalCompositeOperation = "screen";

    smoothPath(glow, route.points);
    glow.lineCap = "round";
    glow.lineWidth = 17;
    glow.globalAlpha = .1;
    glow.strokeStyle = route.color;
    glow.shadowColor = route.color;
    glow.shadowBlur = 25 + Math.sin(time * .0024) * 5;
    glow.stroke();

    for (let i = 0; i < 4; i += 1) {
      const random = randomFactory(active * 100 + i);
      smoothPath(glow, jitteredRoute(route, random, .0045));
      glow.lineWidth = .45 + (i % 3) * .34;
      glow.globalAlpha = i % 3 === 0 ? .9 : .56;
      glow.strokeStyle = i % 3 === 0 ? "#eaffff" : route.color;
      glow.shadowColor = route.color;
      glow.shadowBlur = i % 3 === 0 ? 9 : 5;
      glow.stroke();
    }

    smoothPath(glow, route.points);
    glow.lineWidth = 1.35;
    glow.setLineDash([4, 19]);
    glow.lineDashOffset = -time * .024;
    glow.globalAlpha = .95;
    glow.strokeStyle = "#ffffff";
    glow.shadowColor = route.color;
    glow.shadowBlur = 10;
    glow.stroke();

    glow.setLineDash([]);
    for (let i = 0; i < 3; i += 1) {
      const progress = ((time * .00012) + i / 3) % 1;
      const signal = screenPoint(sampleRoute(route, progress));
      glow.beginPath();
      glow.arc(signal.x, signal.y, i === 0 ? 3.2 : 2.2, 0, Math.PI * 2);
      glow.fillStyle = i === 0 ? "#ffffff" : route.color;
      glow.globalAlpha = .95;
      glow.shadowColor = route.color;
      glow.shadowBlur = 14;
      glow.fill();
    }
    glow.restore();
  }

  function animate(time) {
    if (document.hidden || active < 0) {
      frame = 0;
      return;
    }
    if (!reducedMotion.matches && time - lastAnimationTime < 32) {
      frame = requestAnimationFrame(animate);
      return;
    }
    lastAnimationTime = time;
    drawActive(time);
    if (!reducedMotion.matches) frame = requestAnimationFrame(animate);
    else frame = 0;
  }

  function setActive(index) {
    if (active === index) return;
    active = index;
    world.classList.toggle("has-signal", active >= 0);
    readout.textContent = active >= 0 ? routes[active].name : "Awaiting contact";
    if (active < 0) {
      cancelAnimationFrame(frame);
      frame = 0;
      glow.setTransform(1, 0, 0, 1, 0, 0);
      glow.clearRect(0, 0, glowCanvas.width, glowCanvas.height);
    } else if (!frame) {
      frame = requestAnimationFrame(animate);
    }
  }

  function updatePointer(event) {
    pendingPointer = { x: event.clientX, y: event.clientY };
    if (pointerFrame) return;
    pointerFrame = requestAnimationFrame(() => {
      pointerFrame = 0;
      if (!pendingPointer) return;
      const rect = world.getBoundingClientRect();
      const point = {
        x: pendingPointer.x - rect.left,
        y: pendingPointer.y - rect.top
      };
      pendingPointer = null;
      aura.style.transform = `translate3d(${point.x - 115}px, ${point.y - 115}px, 0)`;
      setActive(nearestRoute(point));
    });
  }

  function resize() {
    const rect = world.getBoundingClientRect();
    width = Math.max(300, Math.round(rect.width));
    height = Math.max(420, Math.round(rect.height));
    const deviceScale = Math.min(window.devicePixelRatio || 1, 1.5);
    const pixels = width * height;
    treeScale = Math.min(deviceScale, Math.sqrt(1800000 / pixels));
    glowScale = Math.min(deviceScale, Math.sqrt(900000 / pixels));
    [[treeCanvas, treeScale], [glowCanvas, glowScale]].forEach(([canvas, scale]) => {
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    });
    renderTree();
    if (active >= 0) drawActive(performance.now());
  }

  world.addEventListener("pointermove", updatePointer);
  world.addEventListener("pointerdown", updatePointer);
  world.addEventListener("pointerleave", () => {
    pendingPointer = null;
    cancelAnimationFrame(pointerFrame);
    pointerFrame = 0;
    setActive(-1);
  });
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(resize, 180);
  });
  window.addEventListener("pagehide", () => cancelAnimationFrame(frame));
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      cancelAnimationFrame(frame);
      frame = 0;
    } else if (active >= 0 && !frame) {
      frame = requestAnimationFrame(animate);
    }
  });

  resize();
})();
