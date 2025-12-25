/**
 * Ստուգարք 2: Թվային Տրամաբանական Սխեմաների Նմանակում
 * Digital Logic Simulator with Waveform Viewer
 */

// ============================================================================
// ԿՈՆՖԻԳՈՒՐԱՑԻԱ (Config)
// ============================================================================

const Config = {
  tickRate: 100, // Մեկ տակտի տևողությունը (ms)

  colors: {
    high: "#00ff00", // 1 (High) - Վառ կանաչ
    low: "#1a441a", // 0 (Low) - Մուգ կանաչ/գորշ
    grid: "#003300", // Ցանցի գույնը
    text: "#00ff00", // Տեքստ
    background: "#000000", // Սև ֆոն
  },

  canvas: {
    padding: 40,
    waveformHeight: 60, // Ալիքի բարձրությունը
    waveformSpacing: 30, // Ալիքների միջև հեռավորությունը
    tickWidth: 10, // Մեկ տակտի լայնությունը պիքսելներով
  },

  // Պահպանում ենք վերջին 100 տակտերը
  historyLength: 100,
};

// ============================================================================
// COMPONENT MODEL (Գեյթեր և Տրամաբանություն)
// ============================================================================

class LogicGate {
  constructor(name) {
    this.name = name;
    this.output = 0;
    this.nextOutput = 0;
    this.inputs = [];
    this.signalHistory = new Array(Config.historyLength).fill(0); // Նախնական լցնում ենք զրոներով
  }

  addInput(gate) {
    this.inputs.push(gate);
  }

  // Փուլ 1: Հաշվարկ (առանց կիրառելու)
  compute() {
    this.nextOutput = this.output;
  }

  // Փուլ 2: Թարմացում (Propagation Delay-ի սիմուլյացիա)
  update() {
    this.output = this.nextOutput;

    // Ավելացնում ենք պատմության մեջ (FIFO - First In First Out)
    this.signalHistory.push(this.output);
    this.signalHistory.shift(); // Ջնջում ենք ամենահինը
  }

  getOutput() {
    return this.output;
  }
}

class AndGate extends LogicGate {
  compute() {
    if (this.inputs.length === 0) {
      this.nextOutput = 0;
      return;
    }
    // AND: Բոլորը պետք է լինեն 1
    this.nextOutput = this.inputs.every((input) => input.getOutput() === 1)
      ? 1
      : 0;
  }
}

class OrGate extends LogicGate {
  compute() {
    if (this.inputs.length === 0) {
      this.nextOutput = 0;
      return;
    }
    // OR: Գոնե մեկը պետք է լինի 1
    this.nextOutput = this.inputs.some((input) => input.getOutput() === 1)
      ? 1
      : 0;
  }
}

class NotGate extends LogicGate {
  compute() {
    if (this.inputs.length === 0) {
      this.nextOutput = 1;
      return;
    }
    // NOT: Շրջում է մուտքը
    this.nextOutput = this.inputs[0].getOutput() === 1 ? 0 : 1;
  }
}

class Clock extends LogicGate {
  constructor(name, period = 5) {
    super(name);
    this.period = period;
    this.counter = 0;
  }

  compute() {
    this.counter++;
    if (this.counter >= this.period) {
      this.nextOutput = this.output === 1 ? 0 : 1;
      this.counter = 0;
    } else {
      this.nextOutput = this.output;
    }
  }

  reset() {
    this.counter = 0;
    this.output = 0;
    this.nextOutput = 0;
    this.signalHistory.fill(0);
  }
}

// ============================================================================
// SIMULATION ENGINE (Շարժիչ)
// ============================================================================

class Circuit {
  constructor() {
    this.gates = [];
    this.isRunning = false;
    this.tickCount = 0;
    this.intervalId = null;
  }

  addGate(gate) {
    this.gates.push(gate);
  }

  // Սա ամենակարևոր մասն է. Compute -> Update
  tick() {
    // 1. Բոլորը հաշվում են (բայց չեն փոխվում)
    for (const gate of this.gates) {
      gate.compute();
    }

    // 2. Բոլորը թարմացվում են միաժամանակ
    for (const gate of this.gates) {
      gate.update();
    }

    this.tickCount++;
  }

  start() {
    if (this.isRunning) return;
    this.isRunning = true;
    this.intervalId = setInterval(() => {
      this.tick();
      this.onTick(); // UI Update
    }, Config.tickRate);
  }

  stop() {
    if (!this.isRunning) return;
    this.isRunning = false;
    clearInterval(this.intervalId);
  }

  step() {
    this.stop(); // Step-ի ժամանակ կանգնեցնում ենք ավտոմատը
    this.tick();
    this.onTick();
  }

  reset() {
    this.stop();
    this.tickCount = 0;
    for (const gate of this.gates) {
      gate.reset ? gate.reset() : ((gate.output = 0), (gate.nextOutput = 0));
      gate.signalHistory.fill(0);
    }
    this.onTick();
  }

  onTick() {} // Կսահմանենք դրսից
}

// ============================================================================
// VISUALIZATION (Waveform Viewer / Օսցիլոգրաֆ)
// ============================================================================

class WaveformViewer {
  constructor(canvasId) {
    this.canvas = document.getElementById(canvasId);
    this.ctx = this.canvas.getContext("2d");

    // Դինամիկ չափսեր
    window.addEventListener("resize", () => this.resize());
    this.resize();
  }

  resize() {
    const container = this.canvas.parentElement;
    this.canvas.width = container.clientWidth - 20;
    // Բարձրությունը հաշվում ենք ըստ էլեմենտների քանակի, բայց մինիմում 400
    this.canvas.height = Math.max(
      400,
      circuit
        ? circuit.gates.length *
            (Config.canvas.waveformHeight + Config.canvas.waveformSpacing) +
            100
        : 400
    );
  }

  render(gates) {
    const ctx = this.ctx;
    const width = this.canvas.width;
    const height = this.canvas.height;
    const conf = Config.canvas;

    // 1. Մաքրել էկրանը
    ctx.fillStyle = Config.colors.background;
    ctx.fillRect(0, 0, width, height);

    // 2. Նկարել յուրաքանչյուր ալիքը
    gates.forEach((gate, index) => {
      const yBase =
        conf.padding + index * (conf.waveformHeight + conf.waveformSpacing);
      this.drawSingleWave(ctx, gate, yBase, width);
    });

    // 3. Նկարել ուղղահայաց «Ներկա պահի» գիծը (Cursor)
    ctx.beginPath();
    ctx.strokeStyle = "#ff0000";
    ctx.lineWidth = 1;
    ctx.setLineDash([5, 5]);
    ctx.moveTo(width - conf.padding, 0);
    ctx.lineTo(width - conf.padding, height);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  drawSingleWave(ctx, gate, y, width) {
    const conf = Config.canvas;
    const h = conf.waveformHeight;
    const history = gate.signalHistory;

    // Ցանց (Grid)
    ctx.strokeStyle = Config.colors.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, y + h / 2); // Մեջտեղի գիծ
    ctx.lineTo(width, y + h / 2);
    ctx.stroke();

    // Անունը
    ctx.fillStyle = Config.colors.text;
    ctx.font = "bold 14px Consolas";
    ctx.textAlign = "left";
    ctx.fillText(gate.name, 10, y - 5);

    // Ընթացիկ արժեքը (աջ կողմում)
    const val = gate.getOutput();
    ctx.fillStyle = val ? Config.colors.high : "#555";
    ctx.fillText(val.toString(), width - 30, y + h / 2 + 5);

    // ԱԼԻՔԸ
    ctx.strokeStyle = val ? Config.colors.high : Config.colors.low; // Ընթացիկ գույն
    ctx.lineWidth = 2;
    ctx.beginPath();

    // Մենք նկարում ենք աջից (նոր) դեպի ձախ (հին)
    let xPos = width - conf.padding;

    // Վերջին կետից սկսած գնում ենք հետ
    for (let i = history.length - 1; i >= 0; i--) {
      const value = history[i];
      const yPos = value === 1 ? y : y + h; // 1-ը վերևում, 0-ն ներքևում

      // Եթե սա առաջին կետն է (աջ ծայրը)
      if (i === history.length - 1) {
        ctx.moveTo(xPos, yPos);
      } else {
        // Նախորդ կետի արժեքը (որը իրականում ապագան է ժամանակի մեջ)
        const nextValInTime = history[i + 1];
        const prevY = nextValInTime === 1 ? y : y + h;

        // Եթե փոփոխություն կա, նկարում ենք ուղղահայաց գիծ
        if (value !== nextValInTime) {
          ctx.lineTo(xPos, prevY);
          ctx.lineTo(xPos, yPos);
        } else {
          ctx.lineTo(xPos, yPos);
        }
      }

      xPos -= conf.tickWidth;

      // Եթե դուրս եկանք էկրանից, կանգնում ենք
      if (xPos < 0) break;
    }
    ctx.stroke();
  }
}

// ============================================================================
// MAIN (Սկզբնավորում)
// ============================================================================

let circuit, viewer;

function init() {
  // 1. Ստեղծում ենք կոմպոնենտները
  const clock = new Clock("CLOCK", 10); // 10 տակտը մեկ փոխվում է
  const inputB = new Clock("SIGNAL_B", 25); // Ավելի դանդաղ ազդանշան

  const notGate = new NotGate("NOT (Clk)");
  notGate.addInput(clock);

  const andGate = new AndGate("AND (Clk & B)");
  andGate.addInput(clock);
  andGate.addInput(inputB);

  // 2. Հավաքում ենք սխեման
  circuit = new Circuit();
  circuit.addGate(clock);
  circuit.addGate(inputB);
  circuit.addGate(notGate);
  circuit.addGate(andGate);

  // 3. Վիզուալիզացիա
  viewer = new WaveformViewer("waveformCanvas");

  circuit.onTick = () => {
    viewer.render(circuit.gates);
    updateUI();
  };

  // Առաջին նկարչություն
  viewer.render(circuit.gates);
  updateUI();
}

function updateUI() {
  document.getElementById("tickCounter").innerText = circuit.tickCount;
  document.getElementById("status").innerText = circuit.isRunning
    ? "RUNNING..."
    : "STOPPED";
  document.getElementById("status").style.color = circuit.isRunning
    ? "#0f0"
    : "#f00";
}

document.addEventListener("DOMContentLoaded", () => {
  init();

  // Կոճակների Իրադարձություններ
  document.getElementById("btnStart").onclick = () => circuit.start();
  document.getElementById("btnStop").onclick = () => circuit.stop();
  document.getElementById("btnStep").onclick = () => circuit.step();
  document.getElementById("btnReset").onclick = () => {
    circuit.reset();
    viewer.render(circuit.gates);
    updateUI();
  };
});
