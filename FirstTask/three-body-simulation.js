/**
 * Ստուգարք 1: Երեք մարմինների խնդիր (Three-Body Problem)
 * Նպատակը՝ Ցուցադրել «Նաշնական» (Euler) և «Տարբերակային» (Verlet) մեթոդների տարբերությունը։
 */

// ============================================================================
// ԿՈՆՖԻԳՈՒՐԱՑԻԱ (Adaptive: հեշտ փոփոխվող պարամետրեր)
// ============================================================================

const Config = {
  // Ֆիզիկական հաստատուններ
  G: 6.6743e-11, // Գրավիտացիոն հաստատուն (մ³·կգ⁻¹·վ⁻²)

  // Ժամանակային քայլ (օրերով, հետո կփոխարկենք վայրկյանների)
  dt: 0.01, // օր

  // Մասշտաբ վիզուալիզացիայի համար (1 միավոր = 1 մլն կմ)
  scale: 1e9, // մետրերը վիզուալ միավորի վերածելու համար

  // Մարմինների զանգվածները (կգ)
  masses: {
    sun: 1.989e30, // Արեգակ
    earth: 5.972e24, // Երկիր
    moon: 7.342e22, // Լուսին
  },

  // Սկզբնական դիրքեր (մ)
  initialPositions: {
    sun: new THREE.Vector3(0, 0, 0),
    earth: new THREE.Vector3(1.496e11, 0, 0), // ~1 ա.մ. (AU)
    moon: new THREE.Vector3(1.496e11 + 3.844e8, 0, 0), // Երկիր + հեռավորությունը Լուսնից
  },

  // Սկզբնական արագություններ (մ/վ)
  // v = sqrt(G*M/r) բանաձևով մոտավոր հաշվարկ
  initialVelocities: {
    sun: new THREE.Vector3(0, 0, 0),
    earth: new THREE.Vector3(0, 29780, 0), // ~30 կմ/վ (Երկրի արագությունը)
    moon: new THREE.Vector3(0, 29780 + 1022, 0), // Երկրի արագություն + Լուսնի արագություն
  },

  // Վիզուալ գույներ
  colors: {
    sun: 0xffd700, // Ոսկեգույն
    earth: 0x4a90e2, // Կապույտ
    moon: 0xc0c0c0, // Արծաթագույն
  },

  sizes: {
    sun: 0.5,
    earth: 0.15,
    moon: 0.05,
  },

  // Ուղեծրի հետքերի կարգավորումներ
  trailLength: 1000, // Ավելացրել եմ երկարությունը, որ ավելի պարզ երևա շեղումը
  trailEnabled: true,
};

// ============================================================================
// ՄԱՐՄՆԻ ԿԼԱՍ (Body Class)
// ============================================================================

class Body {
  constructor(name, mass, position, velocity, color, size) {
    this.name = name;
    this.mass = mass;

    // Ֆիզիկական հատկություններ (մետր, մ/վ)
    this.position = position.clone();
    this.velocity = velocity.clone();
    this.acceleration = new THREE.Vector3(0, 0, 0);
    this.oldAcceleration = new THREE.Vector3(0, 0, 0);

    // Վիզուալիզացիա
    this.color = color;
    this.size = size;
    this.mesh = null;
    this.trail = [];
    this.trailGeometry = null;
    this.trailLine = null;
  }

  createMesh() {
    const geometry = new THREE.SphereGeometry(this.size, 32, 32);
    const material = new THREE.MeshPhongMaterial({
      color: this.color,
      emissive: this.color,
      emissiveIntensity: 0.3,
    });
    this.mesh = new THREE.Mesh(geometry, material);

    // Հետքերի ստեղծում
    if (Config.trailEnabled) {
      this.trailGeometry = new THREE.BufferGeometry();
      const positions = new Float32Array(Config.trailLength * 3);
      this.trailGeometry.setAttribute(
        "position",
        new THREE.BufferAttribute(positions, 3)
      );
      const trailMaterial = new THREE.LineBasicMaterial({
        color: this.color,
        opacity: 0.5,
        transparent: true,
      });
      this.trailLine = new THREE.Line(this.trailGeometry, trailMaterial);
    }
  }

  updateMesh() {
    if (this.mesh) {
      // Մետրերը փոխարկում ենք տեսարանի միավորների
      const visualPos = this.position.clone().divideScalar(Config.scale);
      this.mesh.position.copy(visualPos);
    }

    // Թարմացնում ենք հետքը
    if (this.trailLine && Config.trailEnabled) {
      this.trail.push(this.position.clone().divideScalar(Config.scale));

      if (this.trail.length > Config.trailLength) {
        this.trail.shift();
      }

      const positions = this.trailGeometry.attributes.position;
      // Մաքրում ենք նախորդ կետերը
      for (let i = 0; i < Config.trailLength; i++) {
        positions.setXYZ(i, 0, 0, 0);
      }

      // Լցնում ենք նոր կետերը
      for (let i = 0; i < this.trail.length; i++) {
        const pos = this.trail[i];
        positions.setXYZ(i, pos.x, pos.y, pos.z);
      }
      positions.needsUpdate = true;
    }
  }
}

// ============================================================================
// ԻՆՏԵԳՐԱՏՈՐ (Integrator Class) - Սա ամենակարևոր մասն է
// ============================================================================

class Integrator {
  // Նյուտոնի ձգողականության օրենքը
  static calculateGravitationalForce(body1, body2) {
    const r = new THREE.Vector3().subVectors(body2.position, body1.position);
    const distance = r.length();

    if (distance < 1e6) return new THREE.Vector3(0, 0, 0); // Բախման պաշտպանություն

    // F = G * m1 * m2 / r²
    const forceMagnitude =
      (Config.G * body1.mass * body2.mass) / (distance * distance);
    const forceDirection = r.normalize();

    return forceDirection.multiplyScalar(forceMagnitude);
  }

  static calculateAccelerations(bodies) {
    bodies.forEach((body) => {
      body.oldAcceleration.copy(body.acceleration);
      body.acceleration.set(0, 0, 0);
    });

    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        const body1 = bodies[i];
        const body2 = bodies[j];
        const force1 = this.calculateGravitationalForce(body1, body2);
        const force2 = force1.clone().negate();

        body1.acceleration.add(force1.divideScalar(body1.mass));
        body2.acceleration.add(force2.divideScalar(body2.mass));
      }
    }
  }

  /**
   * ՄԵԹՈԴ 1: Հանրագումարային (Նաշնական) - EXPLICIT EULER
   * * Սա դիտավորյալ օգտագործում է Explicit Euler, որպեսզի սխալանքը կուտակվի:
   * r(t+dt) = r(t) + v(t) * dt
   * v(t+dt) = v(t) + a(t) * dt
   */
  static euler(bodies, dt) {
    this.calculateAccelerations(bodies);

    bodies.forEach((body) => {
      // Պահում ենք հին արագությունը դիրքը հաշվելու համար
      const oldVelocity = body.velocity.clone();

      // r = r + v_old * dt (Սա առաջացնում է էներգիայի աճ և սպիրալաձև հեռացում)
      body.position.add(oldVelocity.multiplyScalar(dt));

      // v = v + a * dt
      body.velocity.add(body.acceleration.clone().multiplyScalar(dt));
    });
  }

  /**
   * ՄԵԹՈԴ 2: Տարբերակային (Ածանցյալ) - VELOCITY VERLET
   * * Սա սիմպլեկտիկ ինտեգրատոր է, պահպանում է էներգիան (կայուն է):
   */
  static velocityVerlet(bodies, dt) {
    bodies.forEach((body) => body.oldAcceleration.copy(body.acceleration));
    this.calculateAccelerations(bodies); // a(t)

    // 1. Դիրքի թարմացում: r(t+dt) = r(t) + v(t)dt + 0.5*a(t)dt^2
    bodies.forEach((body) => {
      const v_dt = body.velocity.clone().multiplyScalar(dt);
      const a_dt2 = body.oldAcceleration.clone().multiplyScalar(0.5 * dt * dt);
      body.position.add(v_dt).add(a_dt2);
    });

    // 2. Նոր արագացման հաշվարկ: a(t+dt)
    this.calculateAccelerations(bodies);

    // 3. Արագության թարմացում: v(t+dt) = v(t) + 0.5*(a(t) + a(t+dt))*dt
    bodies.forEach((body) => {
      const avgAcceleration = body.oldAcceleration
        .clone()
        .add(body.acceleration)
        .multiplyScalar(0.5);
      body.velocity.add(avgAcceleration.multiplyScalar(dt));
    });
  }
}

// ============================================================================
// ՍԻՄՈՒԼՅԱՑԻԱՅԻ ՀԻՄՆԱԿԱՆ ԿԼԱՍԸ
// ============================================================================

class ThreeBodySimulation {
  constructor() {
    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.bodies = [];
    this.currentMethod = "euler"; // Սկսում ենք «վատ» մեթոդից՝ ցուցադրելու համար
    this.time = 0;
    this.paused = false;
    this.gui = null;
    this.controls = null; // OrbitControls

    this.init();
  }

  init() {
    // 1. Scene Setup
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x000011);

    // 2. Camera Setup
    this.camera = new THREE.PerspectiveCamera(
      75,
      window.innerWidth / window.innerHeight,
      0.1,
      10000
    );
    this.camera.position.set(0, 2, 5); // Մի փոքր վերևից ենք նայում
    this.camera.lookAt(0, 0, 0);

    // 3. Renderer Setup
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    document
      .getElementById("canvas-container")
      .appendChild(this.renderer.domElement);

    // 4. Controls Setup (Մկնիկով կառավարում)
    // ՈՒՇԱԴՐՈՒԹՅՈՒՆ. OrbitControls-ը պետք է միացված լինի HTML-ում
    if (THREE.OrbitControls) {
      this.controls = new THREE.OrbitControls(
        this.camera,
        this.renderer.domElement
      );
      this.controls.enableDamping = true; // Իներցիա
      this.controls.dampingFactor = 0.05;
    } else {
      console.warn(
        "OrbitControls not found. Make sure to include the script in HTML."
      );
    }

    // 5. Lighting
    const ambientLight = new THREE.AmbientLight(0x404040, 0.5);
    this.scene.add(ambientLight);
    const directionalLight = new THREE.DirectionalLight(0xffffff, 1);
    directionalLight.position.set(5, 5, 5);
    this.scene.add(directionalLight);

    // 6. Create Bodies
    this.createBodies();

    // 7. GUI Setup
    this.setupGUI();

    window.addEventListener("resize", () => this.onWindowResize());
    this.animate();
  }

  createBodies() {
    const sun = new Body(
      "Sun",
      Config.masses.sun,
      Config.initialPositions.sun,
      Config.initialVelocities.sun,
      Config.colors.sun,
      Config.sizes.sun
    );
    const earth = new Body(
      "Earth",
      Config.masses.earth,
      Config.initialPositions.earth,
      Config.initialVelocities.earth,
      Config.colors.earth,
      Config.sizes.earth
    );
    const moon = new Body(
      "Moon",
      Config.masses.moon,
      Config.initialPositions.moon,
      Config.initialVelocities.moon,
      Config.colors.moon,
      Config.sizes.moon
    );

    [sun, earth, moon].forEach((body) => {
      body.createMesh();
      this.scene.add(body.mesh);
      if (body.trailLine) this.scene.add(body.trailLine);
      this.bodies.push(body);
    });
  }

  setupGUI() {
    this.gui = new dat.GUI({ autoPlace: true });

    // Դասախոսի տերմինաբանությամբ
    const methodController = this.gui
      .add(this, "currentMethod", ["euler", "verlet"])
      .name("Հաշվարկման Եղանակ")
      .onChange((value) => {
        this.updateMethodDisplay(value);
      });

    this.gui.add(this, "paused").name("Դադար (Pause)");
    this.gui.add(this, "reset").name("Վերսկսել (Reset)");

    this.gui
      .add(Config, "dt", 0.001, 0.1)
      .name("Քայլ (dt)")
      .onChange(() => this.updateDtDisplay());

    this.gui
      .add(Config, "trailEnabled")
      .name("Հետագիծ")
      .onChange((enabled) => {
        this.bodies.forEach((b) => {
          if (b.trailLine) b.trailLine.visible = enabled;
        });
      });

    this.updateMethodDisplay(this.currentMethod);
    this.updateDtDisplay();
  }

  updateMethodDisplay(method) {
    const methodNames = {
      euler: "Հանրագումարային (Euler)",
      verlet: "Տարբերակային (Verlet)",
    };
    const el = document.getElementById("method-name");
    if (el) el.textContent = methodNames[method];
  }

  updateDtDisplay() {
    const el = document.getElementById("dt-display");
    if (el) el.textContent = Config.dt.toFixed(3);
  }

  reset() {
    this.time = 0;
    this.bodies.forEach((body, index) => {
      const keys = ["sun", "earth", "moon"];
      const key = keys[index];
      body.position.copy(Config.initialPositions[key]);
      body.velocity.copy(Config.initialVelocities[key]);
      body.acceleration.set(0, 0, 0);
      body.oldAcceleration.set(0, 0, 0);
      body.trail = [];

      // Մաքրել տեսողական հետքերը
      if (body.trailGeometry) {
        const positions = body.trailGeometry.attributes.position;
        for (let i = 0; i < positions.count; i++) positions.setXYZ(i, 0, 0, 0);
        positions.needsUpdate = true;
      }
    });
  }

  onWindowResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  updatePhysics() {
    if (this.paused) return;

    const dtSeconds = Config.dt * 24 * 3600;

    if (this.currentMethod === "euler") {
      Integrator.euler(this.bodies, dtSeconds);
    } else if (this.currentMethod === "verlet") {
      Integrator.velocityVerlet(this.bodies, dtSeconds);
    }

    this.time += Config.dt;
  }

  updateVisualization() {
    this.bodies.forEach((body) => body.updateMesh());
    const elTime = document.getElementById("time-display");
    if (elTime) elTime.textContent = Math.floor(this.time);
  }

  animate() {
    requestAnimationFrame(() => this.animate());

    // Թարմացնել ֆիզիկան
    this.updatePhysics();

    // Թարմացնել կառավարումը (եթե կա)
    if (this.controls) this.controls.update();

    // Թարմացնել վիզուալ մասը
    this.updateVisualization();

    this.renderer.render(this.scene, this.camera);
  }
}

// Start
window.addEventListener("DOMContentLoaded", () => {
  new ThreeBodySimulation();
});
