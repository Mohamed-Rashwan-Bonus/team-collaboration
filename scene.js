/* ==========================================================================
   OrbitHub — hero scene
   A contribution-square monolith with orbital rings, built with Three.js.
   Loads the module lazily so the page still works offline or without WebGL.
   ========================================================================== */
(function () {
  'use strict';

  const canvas = document.getElementById('orbital-canvas');
  const visual = document.getElementById('hero-visual');
  if (!canvas || !visual) return;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = window.matchMedia('(pointer: fine)');

  async function loadThree() {
    const sources = [
      'https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js',
      'https://unpkg.com/three@0.160.1/build/three.module.js',
    ];
    for (const source of sources) {
      try {
        return await import(source);
      } catch (error) {
        /* try the next source */
      }
    }
    return null;
  }

  function fallback() {
    visual.classList.add('no-webgl');
  }

  function boot(THREE) {
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch (error) {
      fallback();
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
    camera.position.set(0, 0.5, 10);
    camera.lookAt(0, 0, 0);

    const group = new THREE.Group();
    group.rotation.set(0.08, -0.36, 0);
    scene.add(group);

    /* ---- contribution monolith ------------------------------------------ */
    const palette = {
      base: new THREE.Color('#0a241b'),
      mid: new THREE.Color('#08872b'),
      bright: new THREE.Color('#0fbf3e'),
      light: new THREE.Color('#5fed83'),
      blue: new THREE.Color('#3094ff'),
      lilac: new THREE.Color('#c8b6ec'),
    };

    const cols = 9;
    const rows = 11;
    const spacing = 0.56;
    const size = 0.44;
    const positions = [];

    for (let col = 0; col < cols; col += 1) {
      for (let row = 0; row < rows; row += 1) {
        const noise = Math.sin(col * 1.7 + row * 2.3) * 0.5 + 0.5;
        const depth = 1 + Math.floor(noise * 3.999);
        const accentRoll = Math.sin(col * 3.1 + row * 7.7) * 0.5 + 0.5;
        let accent = null;
        if (accentRoll > 0.975) accent = palette.lilac;
        else if (accentRoll > 0.9) accent = palette.blue;
        for (let layer = 0; layer < depth; layer += 1) {
          positions.push({ col, row, layer, depth, noise, accent });
        }
      }
    }

    const geometry = new THREE.BoxGeometry(size, size, size);
    const material = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.38,
      metalness: 0.18,
    });
    const monolith = new THREE.InstancedMesh(geometry, material, positions.length);
    monolith.instanceMatrix.setUsage(THREE.StaticDrawUsage);

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    positions.forEach((cell, index) => {
      dummy.position.set(
        (cell.col - (cols - 1) / 2) * spacing,
        (cell.row - (rows - 1) / 2) * spacing,
        (cell.layer - 1.5) * spacing
      );
      dummy.updateMatrix();
      monolith.setMatrixAt(index, dummy.matrix);

      const ratio = cell.depth <= 1 ? 1 : cell.layer / (cell.depth - 1);
      if (cell.accent && ratio > 0.72) {
        color.copy(cell.accent);
      } else if (ratio > 0.84) {
        color.copy(palette.light);
      } else {
        color.copy(palette.base).lerp(palette.bright, 0.24 + ratio * 0.72);
      }
      color.multiplyScalar(0.82 + cell.noise * 0.28);
      monolith.setColorAt(index, color);
    });

    monolith.instanceMatrix.needsUpdate = true;
    if (monolith.instanceColor) monolith.instanceColor.needsUpdate = true;
    group.add(monolith);

    /* ---- orbital rings -------------------------------------------------- */
    const rings = new THREE.Group();
    group.add(rings);

    const ringSpecs = [
      { radius: 3.15, color: 0x0fbf3e, opacity: 0.55, rotation: [1.15, 0.1, 0.18] },
      { radius: 3.72, color: 0x3094ff, opacity: 0.34, rotation: [-1.02, 0.32, -0.2] },
      { radius: 4.24, color: 0xc8b6ec, opacity: 0.28, rotation: [1.38, -0.24, 0.34] },
    ];

    const orbiters = [];
    ringSpecs.forEach((spec) => {
      const ringGeometry = new THREE.TorusGeometry(spec.radius, 0.014, 8, 180);
      const ringMaterial = new THREE.MeshBasicMaterial({
        color: spec.color,
        transparent: true,
        opacity: spec.opacity,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(ringGeometry, ringMaterial);
      ring.rotation.set(spec.rotation[0], spec.rotation[1], spec.rotation[2]);
      rings.add(ring);

      const orbGeometry = new THREE.SphereGeometry(0.052, 12, 12);
      const orbMaterial = new THREE.MeshBasicMaterial({ color: spec.color });
      const orb = new THREE.Mesh(orbGeometry, orbMaterial);
      orb.position.set(spec.radius, 0, 0);
      ring.add(orb);
      orbiters.push(orb);
    });

    /* ---- floating particles --------------------------------------------- */
    const particleCount = 100;
    const particlePositions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i += 1) {
      const radius = 2.4 + Math.random() * 3.4;
      const angle = Math.random() * Math.PI * 2;
      const height = (Math.random() - 0.5) * 6.4;
      particlePositions[i * 3] = Math.cos(angle) * radius;
      particlePositions[i * 3 + 1] = height;
      particlePositions[i * 3 + 2] = Math.sin(angle) * radius * 0.65;
    }
    const particleGeometry = new THREE.BufferGeometry();
    particleGeometry.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
    const particleMaterial = new THREE.PointsMaterial({
      color: 0x8cf2a6,
      size: 0.032,
      transparent: true,
      opacity: 0.55,
      sizeAttenuation: true,
      depthWrite: false,
    });
    const particles = new THREE.Points(particleGeometry, particleMaterial);
    scene.add(particles);

    /* ---- light ---------------------------------------------------------- */
    scene.add(new THREE.AmbientLight(0xffffff, 0.55));

    const key = new THREE.DirectionalLight(0x8cf2a6, 2.1);
    key.position.set(4.5, 6, 6.5);
    scene.add(key);

    const rim = new THREE.DirectionalLight(0x0fbf3e, 1.1);
    rim.position.set(-6, 2, -4);
    scene.add(rim);

    const blue = new THREE.PointLight(0x3094ff, 22, 20);
    blue.position.set(-5.5, -2.5, 4);
    scene.add(blue);

    const lilac = new THREE.PointLight(0xc8b6ec, 14, 18);
    lilac.position.set(5.5, -3, 2);
    scene.add(lilac);

    /* ---- sizing --------------------------------------------------------- */
    function resize() {
      const width = visual.clientWidth || 1;
      const height = visual.clientHeight || 1;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      if (reduceMotion.matches) renderer.render(scene, camera);
    }

    if ('ResizeObserver' in window) {
      new ResizeObserver(resize).observe(visual);
    } else {
      window.addEventListener('resize', resize);
    }
    resize();

    /* ---- motion --------------------------------------------------------- */
    const pointer = { x: 0, y: 0, targetX: 0, targetY: 0 };
    let visible = true;
    let running = false;
    let frame = 0;

    if (!reduceMotion.matches && finePointer.matches) {
      window.addEventListener('pointermove', (event) => {
        pointer.targetX = (event.clientX / window.innerWidth - 0.5) * 2;
        pointer.targetY = (event.clientY / window.innerHeight - 0.5) * 2;
      }, { passive: true });
    }

    if ('IntersectionObserver' in window) {
      new IntersectionObserver((entries) => {
        entries.forEach((entry) => { visible = entry.isIntersecting; });
      }, { threshold: 0.02 }).observe(visual);
    }

    function renderStatic() {
      camera.position.set(0, 0.5, 10);
      camera.lookAt(0, 0, 0);
      renderer.render(scene, camera);
    }

    if (reduceMotion.matches) {
      renderStatic();
      return;
    }

    const clock = new THREE.Clock();

    function animate() {
      frame = requestAnimationFrame(animate);
      if (!visible || document.hidden) return;

      const time = clock.getElapsedTime();
      pointer.x += (pointer.targetX - pointer.x) * 0.045;
      pointer.y += (pointer.targetY - pointer.y) * 0.045;

      const scroll = Math.min(1, window.scrollY / Math.max(1, window.innerHeight));

      group.rotation.y = -0.36 + pointer.x * 0.16 + scroll * 0.28 + Math.sin(time * 0.22) * 0.025;
      group.rotation.x = 0.08 + pointer.y * 0.09;
      group.position.y = Math.sin(time * 0.45) * 0.07;

      rings.rotation.y = time * 0.075;
      rings.rotation.z = Math.sin(time * 0.18) * 0.045;
      orbiters.forEach((orb, index) => {
        const pulse = 1 + Math.sin(time * 1.4 + index * 1.7) * 0.35;
        orb.scale.setScalar(pulse);
      });

      particles.rotation.y = -time * 0.025;
      particles.rotation.x = Math.sin(time * 0.12) * 0.04;

      camera.position.set(
        pointer.x * 0.22,
        0.5 + scroll * 1.05 - pointer.y * 0.12,
        10 - scroll * 1.35
      );
      camera.lookAt(0, -scroll * 0.25, 0);

      renderer.render(scene, camera);
    }

    function start() {
      if (running) return;
      running = true;
      clock.start();
      animate();
    }

    function stop() {
      running = false;
      cancelAnimationFrame(frame);
    }

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stop();
      else start();
    });

    start();
  }

  loadThree().then((THREE) => {
    if (!THREE) {
      fallback();
      return;
    }
    try {
      boot(THREE);
    } catch (error) {
      fallback();
    }
  });
})();
