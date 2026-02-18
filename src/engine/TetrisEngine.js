// Classic Tetris engine - 10x20 grid, SRS rotation, wall kicks, scoring, levels

const COLS = 10;
const ROWS = 20;

// Tetromino definitions: each has 4 rotation states
// Coordinates relative to piece origin
const PIECES = {
  I: [
    [[0,1],[1,1],[2,1],[3,1]],
    [[2,0],[2,1],[2,2],[2,3]],
    [[0,2],[1,2],[2,2],[3,2]],
    [[1,0],[1,1],[1,2],[1,3]],
  ],
  O: [
    [[1,0],[2,0],[1,1],[2,1]],
    [[1,0],[2,0],[1,1],[2,1]],
    [[1,0],[2,0],[1,1],[2,1]],
    [[1,0],[2,0],[1,1],[2,1]],
  ],
  T: [
    [[1,0],[0,1],[1,1],[2,1]],
    [[1,0],[1,1],[2,1],[1,2]],
    [[0,1],[1,1],[2,1],[1,2]],
    [[1,0],[0,1],[1,1],[1,2]],
  ],
  S: [
    [[1,0],[2,0],[0,1],[1,1]],
    [[1,0],[1,1],[2,1],[2,2]],
    [[1,1],[2,1],[0,2],[1,2]],
    [[0,0],[0,1],[1,1],[1,2]],
  ],
  Z: [
    [[0,0],[1,0],[1,1],[2,1]],
    [[2,0],[1,1],[2,1],[1,2]],
    [[0,1],[1,1],[1,2],[2,2]],
    [[1,0],[0,1],[1,1],[0,2]],
  ],
  J: [
    [[0,0],[0,1],[1,1],[2,1]],
    [[1,0],[2,0],[1,1],[1,2]],
    [[0,1],[1,1],[2,1],[2,2]],
    [[1,0],[1,1],[0,2],[1,2]],
  ],
  L: [
    [[2,0],[0,1],[1,1],[2,1]],
    [[1,0],[1,1],[1,2],[2,2]],
    [[0,1],[1,1],[2,1],[0,2]],
    [[0,0],[1,0],[1,1],[1,2]],
  ],
};

const PIECE_NAMES = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];

// SRS wall kick data
// Format: [test1, test2, test3, test4] where each test is [dx, dy]
// For J, L, S, T, Z pieces
const WALL_KICKS = {
  '0>1': [[0,0],[-1,0],[-1,-1],[0,2],[-1,2]],
  '1>0': [[0,0],[1,0],[1,1],[0,-2],[1,-2]],
  '1>2': [[0,0],[1,0],[1,1],[0,-2],[1,-2]],
  '2>1': [[0,0],[-1,0],[-1,-1],[0,2],[-1,2]],
  '2>3': [[0,0],[1,0],[1,-1],[0,2],[1,2]],
  '3>2': [[0,0],[-1,0],[-1,1],[0,-2],[-1,-2]],
  '3>0': [[0,0],[-1,0],[-1,1],[0,-2],[-1,-2]],
  '0>3': [[0,0],[1,0],[1,-1],[0,2],[1,2]],
};

// I-piece has different wall kick data
const WALL_KICKS_I = {
  '0>1': [[0,0],[-2,0],[1,0],[-2,1],[1,-2]],
  '1>0': [[0,0],[2,0],[-1,0],[2,-1],[-1,2]],
  '1>2': [[0,0],[-1,0],[2,0],[-1,-2],[2,1]],
  '2>1': [[0,0],[1,0],[-2,0],[1,2],[-2,-1]],
  '2>3': [[0,0],[2,0],[-1,0],[2,-1],[-1,2]],
  '3>2': [[0,0],[-2,0],[1,0],[-2,1],[1,-2]],
  '3>0': [[0,0],[1,0],[-2,0],[1,2],[-2,-1]],
  '0>3': [[0,0],[-1,0],[2,0],[-1,-2],[2,1]],
};

// Piece colors
const PIECE_COLORS = {
  I: '#00f0f0',
  O: '#f0f000',
  T: '#a000f0',
  S: '#00f000',
  Z: '#f00000',
  J: '#0000f0',
  L: '#f0a000',
};

// Scoring: line clears
const LINE_SCORES = [0, 100, 300, 500, 800];

// Gravity: frames per drop at each level (NES-style, approximated)
const LEVEL_SPEEDS = [
  800, 720, 630, 550, 470, 380, 300, 220, 130, 100,
  80, 80, 80, 70, 70, 70, 50, 50, 50, 30, 20,
];

export default class TetrisEngine {
  constructor() {
    this.cols = COLS;
    this.rows = ROWS;
    this.reset();
  }

  reset() {
    // Board: 2D array [row][col], 0 = empty, string = color
    this.board = Array.from({ length: ROWS }, () => Array(COLS).fill(0));
    this.score = 0;
    this.lines = 0;
    this.level = 0;
    this.gameOver = false;
    this.bag = [];
    this.holdPiece = null;
    this.holdUsed = false;
    this.totalPieces = 0;

    this.currentPiece = null;
    this.currentType = null;
    this.currentRotation = 0;
    this.currentX = 0;
    this.currentY = 0;

    this.nextQueue = [];
    for (let i = 0; i < 3; i++) {
      this.nextQueue.push(this._nextFromBag());
    }

    this._spawnPiece(this._nextFromBag());
  }

  _shuffleBag() {
    this.bag = [...PIECE_NAMES];
    for (let i = this.bag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
    }
  }

  _nextFromBag() {
    if (this.bag.length === 0) this._shuffleBag();
    return this.bag.pop();
  }

  _spawnPiece(type) {
    this.currentType = type;
    this.currentRotation = 0;
    this.currentX = 3;
    this.currentY = 0;
    this.holdUsed = false;
    this.totalPieces++;

    if (!this._isValid(this.currentX, this.currentY, this.currentRotation)) {
      this.gameOver = true;
    }
  }

  _getCells(x, y, rotation, type) {
    type = type || this.currentType;
    return PIECES[type][rotation].map(([cx, cy]) => [x + cx, y + cy]);
  }

  _isValid(x, y, rotation, type) {
    const cells = this._getCells(x, y, rotation, type);
    return cells.every(([cx, cy]) => {
      if (cx < 0 || cx >= COLS || cy < 0 || cy >= ROWS) return false;
      if (this.board[cy][cx] !== 0) return false;
      return true;
    });
  }

  // Get the ghost piece Y position (where piece would land)
  getGhostY() {
    let gy = this.currentY;
    while (this._isValid(this.currentX, gy + 1, this.currentRotation)) {
      gy++;
    }
    return gy;
  }

  moveLeft() {
    if (this.gameOver || !this.currentType) return false;
    if (this._isValid(this.currentX - 1, this.currentY, this.currentRotation)) {
      this.currentX--;
      return true;
    }
    return false;
  }

  moveRight() {
    if (this.gameOver || !this.currentType) return false;
    if (this._isValid(this.currentX + 1, this.currentY, this.currentRotation)) {
      this.currentX++;
      return true;
    }
    return false;
  }

  moveDown() {
    if (this.gameOver || !this.currentType) return false;
    if (this._isValid(this.currentX, this.currentY + 1, this.currentRotation)) {
      this.currentY++;
      return true;
    }
    return false;
  }

  rotate(dir = 1) {
    if (this.gameOver || !this.currentType) return false;
    const newRotation = (this.currentRotation + dir + 4) % 4;
    const kickKey = `${this.currentRotation}>${newRotation}`;
    const kicks = this.currentType === 'I' ? WALL_KICKS_I : WALL_KICKS;
    const tests = kicks[kickKey];

    if (!tests) return false;

    for (const [dx, dy] of tests) {
      if (this._isValid(this.currentX + dx, this.currentY - dy, newRotation)) {
        this.currentX += dx;
        this.currentY -= dy;
        this.currentRotation = newRotation;
        return true;
      }
    }
    return false;
  }

  hardDrop() {
    if (this.gameOver || !this.currentType) return 0;
    let dropped = 0;
    while (this._isValid(this.currentX, this.currentY + 1, this.currentRotation)) {
      this.currentY++;
      dropped++;
    }
    this.score += dropped * 2;
    this._lockPiece();
    return dropped;
  }

  hold() {
    if (this.gameOver || !this.currentType || this.holdUsed) return false;
    const prevHold = this.holdPiece;
    this.holdPiece = this.currentType;
    this.holdUsed = true;

    if (prevHold) {
      this._spawnPiece(prevHold);
    } else {
      const next = this.nextQueue.shift();
      this.nextQueue.push(this._nextFromBag());
      this._spawnPiece(next);
    }
    // Don't reset holdUsed since we just set it
    this.holdUsed = true;
    return true;
  }

  // Gravity tick - called at the appropriate interval
  tick() {
    if (this.gameOver || !this.currentType) return;
    if (!this.moveDown()) {
      this._lockPiece();
    }
  }

  getDropInterval() {
    const lvl = Math.min(this.level, LEVEL_SPEEDS.length - 1);
    return LEVEL_SPEEDS[lvl];
  }

  _lockPiece() {
    const cells = this._getCells(this.currentX, this.currentY, this.currentRotation);
    const color = PIECE_COLORS[this.currentType];

    for (const [cx, cy] of cells) {
      if (cy >= 0 && cy < ROWS && cx >= 0 && cx < COLS) {
        this.board[cy][cx] = color;
      }
    }

    const cleared = this._clearLines();
    if (cleared > 0) {
      this.lines += cleared;
      this.score += LINE_SCORES[cleared] * (this.level + 1);
      this.level = Math.floor(this.lines / 10);
    }

    // Spawn next piece
    const next = this.nextQueue.shift();
    this.nextQueue.push(this._nextFromBag());
    this._spawnPiece(next);
  }

  _clearLines() {
    let cleared = 0;
    for (let y = ROWS - 1; y >= 0; y--) {
      if (this.board[y].every(cell => cell !== 0)) {
        this.board.splice(y, 1);
        this.board.unshift(Array(COLS).fill(0));
        cleared++;
        y++; // Re-check this row since rows shifted down
      }
    }
    return cleared;
  }

  // Get a snapshot of the full state for rendering and AI
  getState() {
    return {
      board: this.board,
      currentType: this.currentType,
      currentRotation: this.currentRotation,
      currentX: this.currentX,
      currentY: this.currentY,
      currentCells: this.currentType
        ? this._getCells(this.currentX, this.currentY, this.currentRotation)
        : [],
      ghostY: this.currentType ? this.getGhostY() : 0,
      ghostCells: this.currentType
        ? this._getCells(this.currentX, this.getGhostY(), this.currentRotation)
        : [],
      nextQueue: this.nextQueue,
      holdPiece: this.holdPiece,
      holdUsed: this.holdUsed,
      score: this.score,
      lines: this.lines,
      level: this.level,
      gameOver: this.gameOver,
      totalPieces: this.totalPieces,
      cols: COLS,
      rows: ROWS,
    };
  }
}

export { PIECES, PIECE_NAMES, PIECE_COLORS, COLS, ROWS };
