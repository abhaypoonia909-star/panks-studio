// 3D scenes for the page. Uses Three.js (vendor/three.min.js).
//
// 1. Barbell: sits behind the hero and the plan picker. Scrolling moves the
//    camera from a close-up to a front view. The number of plates comes from
//    data-plates on #stage, which main.js sets when a plan is chosen.
// 2. Ribbon: moves behind the Zumba section.
//
// If 3D does not work on a device, the page shows images/barbell.webp instead.

(function () {

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const stage = document.getElementById("stage");


  // ---------- SHARED HELPERS ----------

  function createRenderer(canvas) {
    const renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    return renderer;
  }

  // A dark room with a few bright panels. Metal needs this to have something to reflect.
  function createReflections(renderer) {
    const room = new THREE.Scene();
    room.background = new THREE.Color(0x33423c);

    function addPanel(width, height, x, y, z, color, brightness) {
      const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
      material.color.set(color).multiplyScalar(brightness);
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
      panel.position.set(x, y, z);
      panel.lookAt(0, 0, 0);
      room.add(panel);
    }

    addPanel(9, 3, 0, 7, 2, 0xffffff, 7);
    addPanel(2, 7, -8, 2, 3, 0xfff0d0, 6);
    addPanel(2, 7, 8, 2, 4, 0xffffff, 4);
    addPanel(8, 1.5, 0, 1, 9, 0xffffff, 2);
    addPanel(3, 3, -8, -1, -4, 0xffffff, 2.5);

    const generator = new THREE.PMREMGenerator(renderer);
    return generator.fromScene(room, 0.03).texture;
  }

  // Runs draw(seconds) only while the element is on screen, to save battery.
  function runWhileVisible(element, draw) {
    let visible = false;
    let last = 0;

    function frame(now) {
      if (!visible) return;
      const step = Math.min((now - last) / 1000, 0.05);
      last = now;
      draw(step);
      requestAnimationFrame(frame);
    }

    new IntersectionObserver(function (entries) {
      const wasVisible = visible;
      visible = entries[entries.length - 1].isIntersecting;
      if (visible && !wasVisible) {
        last = performance.now();
        requestAnimationFrame(frame);
      }
    }).observe(element);
  }

  // Keeps the canvas the same size as its box. Returns width / height.
  function fitCanvas(renderer, camera) {
    const canvas = renderer.domElement;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const size = renderer.getSize(new THREE.Vector2());
    if (size.x !== width || size.y !== height) {
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    }
    return width / height;
  }


  // ---------- BARBELL ----------

  // From the inside to the outside, in the same colour order as competition plates.
  const PLATES = [
    { color: 0xb3121d, text: "#ffffff", radius: 1.00, thickness: 0.25 },
    { color: 0x123f8f, text: "#ffffff", radius: 0.87, thickness: 0.22 },
    { color: 0xe79d05, text: "#14241f", radius: 0.72, thickness: 0.19 },
    { color: 0x0e5a35, text: "#ffffff", radius: 0.56, thickness: 0.16 }
  ];

  // Crossed lines, like the grip on a real bar.
  function createGripTexture() {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 64;
    const pen = canvas.getContext("2d");
    pen.fillStyle = "#808080";
    pen.fillRect(0, 0, 64, 64);
    pen.strokeStyle = "#101010";
    pen.lineWidth = 7;
    for (let i = -64; i <= 128; i += 32) {
      pen.beginPath();
      pen.moveTo(i, 0); pen.lineTo(i + 64, 64);
      pen.moveTo(i + 64, 0); pen.lineTo(i, 64);
      pen.stroke();
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(8, 48);
    return texture;
  }

  // The studio name written around the face of a plate.
  function createNameTexture(color) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1024;
    const pen = canvas.getContext("2d");
    pen.translate(512, 512);
    pen.fillStyle = color;
    pen.font = "800 104px Archivo, Arial, sans-serif";
    if ("fontStretch" in pen) pen.fontStretch = "expanded";
    pen.textAlign = "center";
    pen.textBaseline = "middle";

    ["PANK'S STUDIO", "DEHRADUN"].forEach(function (text, index) {
      const radius = 385;
      const spacing = 6;
      let total = 0;
      for (const letter of text) total += pen.measureText(letter).width + spacing;

      let angle = index * Math.PI - total / radius / 2;
      for (const letter of text) {
        const size = (pen.measureText(letter).width + spacing) / radius;
        pen.save();
        pen.rotate(angle + size / 2);
        pen.fillText(letter, 0, -radius);
        pen.restore();
        angle += size;
      }
    });

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    return texture;
  }

  function createPlate(plate, steel) {
    const group = new THREE.Group();
    const r = plate.radius;
    const t = plate.thickness / 2;

    // Half of the cross-section: hub, sunken face, raised rim, rounded edge.
    const side = [
      [0.24, t * 0.55], [r * 0.5, t * 0.55], [r * 0.51, t * 0.56],
      [r * 0.55, t * 0.96], [r * 0.56, t], [r * 0.93, t], [r * 0.95, t * 0.98],
      [r * 0.985, t * 0.84], [r, t * 0.6]
    ];
    const outline = side.concat(side.slice().reverse().map(function (p) { return [p[0], -p[1]]; }));
    const points = outline.reverse().map(function (p) { return new THREE.Vector2(p[0], p[1]); });

    const rubber = new THREE.Mesh(
      new THREE.LatheGeometry(points, 96),
      new THREE.MeshStandardMaterial({ color: plate.color, roughness: 0.42, metalness: 0, side: THREE.DoubleSide })
    );
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, t * 1.5, 48), steel);
    rubber.castShadow = rubber.receiveShadow = hub.castShadow = true;
    group.add(rubber, hub);

    // Name on both faces
    const nameMaterial = new THREE.MeshStandardMaterial({
      map: createNameTexture(plate.text), transparent: true, roughness: 0.6
    });
    [1, -1].forEach(function (direction) {
      const name = new THREE.Mesh(new THREE.CircleGeometry(r, 64), nameMaterial);
      name.position.y = direction * (t + 0.003);
      name.rotation.x = -direction * Math.PI / 2;
      group.add(name);
    });

    // Lathe shapes stand upright, so turn the plate to face along the bar.
    group.rotation.z = -Math.PI / 2;

    const holder = new THREE.Group();
    holder.add(group);
    return holder;
  }

  function createBarbell() {
    const barbell = new THREE.Group();
    const steel = new THREE.MeshStandardMaterial({ color: 0xd5dadc, metalness: 1, roughness: 0.22 });
    const grip = new THREE.MeshStandardMaterial({
      color: 0xb9c0c2, metalness: 1, roughness: 0.36, bumpMap: createGripTexture(), bumpScale: 1.2
    });

    function addCylinder(radius, length, x, material) {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 48), material);
      mesh.rotation.z = Math.PI / 2;
      mesh.position.x = x;
      mesh.castShadow = true;
      barbell.add(mesh);
    }

    addCylinder(0.06, 2.7, 0, grip);
    const plates = [];

    [-1, 1].forEach(function (end) {
      addCylinder(0.17, 0.09, end * 1.36, steel);
      addCylinder(0.10, 1.25, end * 2.02, steel);
      addCylinder(0.115, 0.04, end * 2.65, steel);

      let x = 1.41;
      PLATES.forEach(function (plate, index) {
        const mesh = createPlate(plate, steel);
        x += plate.thickness / 2;
        barbell.add(mesh);
        plates.push({ mesh: mesh, end: end, x: x, index: index, amount: 0, speed: 0 });
        x += plate.thickness / 2 + 0.015;
      });
    });

    return { group: barbell, plates: plates };
  }

  function createFloor() {
    // Round patch of floor that fades out, so there is no hard edge.
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 256;
    const pen = canvas.getContext("2d");
    const fade = pen.createRadialGradient(128, 128, 10, 128, 128, 128);
    fade.addColorStop(0, "#ffffff");
    fade.addColorStop(0.45, "#777777");
    fade.addColorStop(1, "#000000");
    pen.fillStyle = fade;
    pen.fillRect(0, 0, 256, 256);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(13, 9),
      new THREE.MeshStandardMaterial({
        color: 0x28443b, roughness: 0.75, transparent: true, alphaMap: new THREE.CanvasTexture(canvas)
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -1;
    floor.receiveShadow = true;
    return floor;
  }

  function startBarbell() {
    const renderer = createRenderer(document.getElementById("barbell-canvas"));
    renderer.shadowMap.enabled = true;

    const scene = new THREE.Scene();
    scene.environment = createReflections(renderer);
    scene.environmentIntensity = 0.75;

    const light = new THREE.DirectionalLight(0xfff1da, 3.2);
    light.position.set(-3, 6, 4);
    light.castShadow = true;
    light.shadow.mapSize.set(1024, 1024);
    light.shadow.radius = 6;
    light.shadow.normalBias = 0.02;
    Object.assign(light.shadow.camera, { left: -4, right: 4, top: 3, bottom: -3, near: 1, far: 14 });
    scene.add(light, createFloor());

    const barbell = createBarbell();
    scene.add(barbell.group);

    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
    const position = new THREE.Vector3();
    const target = new THREE.Vector3();
    const pointer = { x: 0, y: 0, smoothX: 0, smoothY: 0 };
    let progress = null;
    let time = 0;
    let frames = 0;
    let frameTime = 0;

    // Camera position and target for the close-up and for the plan picker.
    const WIDE = {
      closeUp: { position: [-6.6, 1.25, 4.6], target: [-1.75, 0.0, -1.25] },
      plans: { position: [0, 0.75, 11.2], target: [0, -0.1, 0] }
    };
    const PHONE = {
      closeUp: { position: [-1.2, 3.7, 12.4], target: [0, 1.25, 0] },
      plans: { position: [-9.6, 2.2, 12.2], target: [0, -0.95, 0] }
    };

    window.addEventListener("pointermove", function (event) {
      if (event.pointerType !== "mouse") return;
      pointer.x = event.clientX / window.innerWidth - 0.5;
      pointer.y = event.clientY / window.innerHeight - 0.5;
    });

    // 0 at the top of the page, 1 when the plan picker fills the screen.
    function getScrollProgress() {
      const box = stage.getBoundingClientRect();
      const distance = box.height - renderer.domElement.clientHeight;
      const raw = Math.min(Math.max((72 - box.top) / distance, 0), 1);
      return reducedMotion ? Math.round(raw) : raw * raw * (3 - 2 * raw);
    }

    function movePlates(step) {
      const wanted = progress < 0.5 ? PLATES.length : Number(stage.dataset.plates);
      barbell.plates.forEach(function (plate) {
        const goal = plate.index < wanted ? 1 : 0;

        if (reducedMotion) {
          plate.amount = goal;
        } else {
          // Outer plates wait a moment for the inner ones.
          const inner = barbell.plates[plate.index - 1 + (plate.end > 0 ? PLATES.length : 0)];
          const blocked = goal === 1 && plate.index > 0 && inner.amount < 0.55;
          const pull = blocked ? 0 : (goal - plate.amount) * 70;
          plate.speed += (pull - plate.speed * 13) * step;
          plate.amount += plate.speed * step;
        }

        const amount = Math.min(Math.max(plate.amount, 0), 1);
        plate.mesh.visible = amount > 0.02;
        plate.mesh.position.x = plate.end * (plate.x + (1 - amount) * 1.5);
        plate.mesh.scale.setScalar(Math.max(Math.min(amount * 2, 1), 0.001));
      });
    }

    // Slow phone: draw fewer pixels so the movement stays smooth.
    function checkSpeed(step) {
      frames++;
      frameTime += step;
      if (frames === 60 && frameTime / frames > 0.03) renderer.setPixelRatio(1);
    }

    function draw(step) {
      if (frames < 60) checkSpeed(step);
      const aspect = fitCanvas(renderer, camera);
      const shots = aspect < 1 ? PHONE : WIDE;
      const scroll = getScrollProgress();
      if (progress === null || reducedMotion) progress = scroll;
      progress += (scroll - progress) * Math.min(step * 7, 1);

      position.fromArray(shots.closeUp.position).lerp(new THREE.Vector3().fromArray(shots.plans.position), progress);
      target.fromArray(shots.closeUp.target).lerp(new THREE.Vector3().fromArray(shots.plans.target), progress);

      // Short phones: move the barbell lower so it stays clear of the text.
      if (aspect < 1) {
        const lower = (0.12 + Math.max(760 - renderer.domElement.clientHeight, 0) * 0.007) * (1 - progress);
        position.y += lower;
        target.y += lower;
      }

      // Step back on narrow windows so the full 3D bar, plates, and both ends stay in view.
      const needed = aspect < 1 ? 1.08 : 1.5;
      if (aspect < needed) position.sub(target).multiplyScalar(needed / aspect).add(target);

      if (!reducedMotion) {
        time += step;
        pointer.smoothX += (pointer.x - pointer.smoothX) * Math.min(step * 4, 1);
        pointer.smoothY += (pointer.y - pointer.smoothY) * Math.min(step * 4, 1);
        position.x += pointer.smoothX * 1.6;
        position.y -= pointer.smoothY * 0.9;

        // Roll gently. The distance matches the turn, so it does not look like sliding.
        const roll = Math.sin(time * 0.55) * 0.22;
        barbell.group.rotation.x = roll;
        barbell.group.position.z = roll;
      }

      movePlates(step);
      camera.position.copy(position);
      camera.lookAt(target);
      renderer.render(scene, camera);
    }

    runWhileVisible(renderer.domElement, draw);
    stage.classList.add("has-3d");
  }


  // ---------- ZUMBA RIBBON ----------

  function startRibbon() {
    const canvas = document.getElementById("ribbon-canvas");
    const renderer = createRenderer(canvas);
    const scene = new THREE.Scene();
    scene.environment = createReflections(renderer);

    const light = new THREE.DirectionalLight(0xffffff, 2.5);
    light.position.set(2, 5, 5);
    scene.add(light);

    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
    camera.position.set(0, 0, 9);

    // A long strip, bent into a spiral on every frame.
    const LENGTH = 260;
    const WIDTH = 6;
    const geometry = new THREE.PlaneGeometry(1, 1, LENGTH, WIDTH);
    const ribbon = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
      color: 0xc4202b, roughness: 0.38, side: THREE.DoubleSide
    }));
    ribbon.rotation.z = -0.28;
    scene.add(ribbon);

    let time = 3;

    function draw(step) {
      fitCanvas(renderer, camera);
      if (!reducedMotion) time += step;

      const points = geometry.attributes.position;
      for (let row = 0; row <= WIDTH; row++) {
        for (let column = 0; column <= LENGTH; column++) {
          const along = column / LENGTH;
          const across = row / WIDTH - 0.5;
          const turn = along * 17 - time * 1.1;
          const radius = 1.25 + Math.sin(along * 7 + time * 1.7) * 0.4 + across * 0.25;
          points.setXYZ(
            row * (LENGTH + 1) + column,
            Math.sin(turn) * radius,
            (0.5 - along) * 9 + across * 0.95 + Math.sin(turn + 1) * 0.25,
            Math.cos(turn) * radius
          );
        }
      }
      points.needsUpdate = true;
      geometry.computeVertexNormals();
      renderer.render(scene, camera);
    }

    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 20);
    runWhileVisible(canvas, draw);
  }


  // ---------- START ----------

  // Wait for the font, because the plates are printed with it.
  document.fonts.load("800 104px Archivo").finally(function () {
    try {
      startBarbell();
      startRibbon();
    } catch (error) {
      stage.classList.add("no-3d");
      console.warn("3D is not available on this device.", error);
    }
  });

})();
