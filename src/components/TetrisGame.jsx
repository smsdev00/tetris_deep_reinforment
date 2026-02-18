import { useRef, useEffect, forwardRef, useImperativeHandle, useCallback } from 'react';
import { PIECES, PIECE_COLORS } from '../engine/TetrisEngine';

const CELL = 28;
const MINI_CELL = 18;
const BOARD_W = 10;
const BOARD_H = 20;
const SIDEBAR_W = 6 * MINI_CELL + 20;

const COLORS = {
  bg: '#0a0a1a',
  grid: '#1a1a2e',
  ghost: 'rgba(255,255,255,0.15)',
  border: '#333',
  text: '#e0e0e0',
  textDim: '#666',
  panel: '#111122',
};

function drawMiniPiece(ctx, type, x, y, cellSize) {
  if (!type) return;
  const cells = PIECES[type][0];
  const color = PIECE_COLORS[type];
  ctx.fillStyle = color;
  for (const [cx, cy] of cells) {
    ctx.fillRect(x + cx * cellSize + 1, y + cy * cellSize + 1, cellSize - 2, cellSize - 2);
  }
}

const TetrisGame = forwardRef(function TetrisGame({ engine, onStateChange }, ref) {
  const canvasRef = useRef(null);
  const animFrameRef = useRef(null);
  const lastDropRef = useRef(0);
  const aiActionRef = useRef(null);
  const onStateChangeRef = useRef(onStateChange);
  onStateChangeRef.current = onStateChange;

  useImperativeHandle(ref, () => ({
    setAIAction(action) { aiActionRef.current = action; },
    clearAIAction() { aiActionRef.current = null; },
  }));

  const boardWidth = BOARD_W * CELL;
  const boardHeight = BOARD_H * CELL;
  const totalWidth = boardWidth + SIDEBAR_W + 10;
  const totalHeight = boardHeight;

  const emitState = useCallback(() => {
    const state = engine.getState();
    onStateChangeRef.current?.(state);
  }, [engine]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    canvas.width = totalWidth;
    canvas.height = totalHeight;

    function draw() {
      const state = engine.getState();
      ctx.fillStyle = COLORS.bg;
      ctx.fillRect(0, 0, totalWidth, totalHeight);

      // Draw board
      for (let y = 0; y < BOARD_H; y++) {
        for (let x = 0; x < BOARD_W; x++) {
          const cell = state.board[y][x];
          if (cell) {
            ctx.fillStyle = cell;
            ctx.fillRect(x * CELL + 1, y * CELL + 1, CELL - 2, CELL - 2);
          } else {
            ctx.fillStyle = COLORS.grid;
            ctx.fillRect(x * CELL + 1, y * CELL + 1, CELL - 2, CELL - 2);
          }
        }
      }

      // Current piece
      if (state.currentType && !state.gameOver) {
        ctx.fillStyle = PIECE_COLORS[state.currentType];
        for (const [cx, cy] of state.currentCells) {
          if (cy >= 0 && cy < BOARD_H && cx >= 0 && cx < BOARD_W) {
            ctx.fillRect(cx * CELL + 1, cy * CELL + 1, CELL - 2, CELL - 2);
          }
        }
      }

      // Board border
      ctx.strokeStyle = COLORS.border;
      ctx.lineWidth = 2;
      ctx.strokeRect(0, 0, boardWidth, boardHeight);

      // Sidebar
      const sx = boardWidth + 10;

      // Hold
      ctx.fillStyle = COLORS.text;
      ctx.font = 'bold 13px monospace';
      ctx.textAlign = 'left';
      ctx.fillText('HOLD', sx, 18);

      ctx.fillStyle = COLORS.panel;
      ctx.fillRect(sx, 24, SIDEBAR_W - 10, MINI_CELL * 3 + 10);
      ctx.strokeStyle = COLORS.border;
      ctx.strokeRect(sx, 24, SIDEBAR_W - 10, MINI_CELL * 3 + 10);
      if (state.holdPiece) {
        const alpha = state.holdUsed ? 0.3 : 1.0;
        ctx.globalAlpha = alpha;
        drawMiniPiece(ctx, state.holdPiece, sx + 10, 30, MINI_CELL);
        ctx.globalAlpha = 1.0;
      }

      // Next pieces
      let ny = 110;
      ctx.fillStyle = COLORS.text;
      ctx.fillText('NEXT', sx, ny);
      ny += 8;

      for (let i = 0; i < state.nextQueue.length; i++) {
        ctx.fillStyle = COLORS.panel;
        ctx.fillRect(sx, ny, SIDEBAR_W - 10, MINI_CELL * 3 + 6);
        ctx.strokeStyle = COLORS.border;
        ctx.strokeRect(sx, ny, SIDEBAR_W - 10, MINI_CELL * 3 + 6);
        drawMiniPiece(ctx, state.nextQueue[i], sx + 10, ny + 3, MINI_CELL);
        ny += MINI_CELL * 3 + 10;
      }

      // Stats
      ny += 10;
      ctx.fillStyle = COLORS.text;
      ctx.font = 'bold 13px monospace';
      ctx.fillText('SCORE', sx, ny); ny += 18;
      ctx.fillStyle = '#4ade80';
      ctx.font = 'bold 16px monospace';
      ctx.fillText(state.score.toLocaleString(), sx, ny); ny += 24;

      ctx.fillStyle = COLORS.text;
      ctx.font = 'bold 13px monospace';
      ctx.fillText('LINES', sx, ny); ny += 18;
      ctx.fillStyle = '#60a5fa';
      ctx.font = '14px monospace';
      ctx.fillText(state.lines.toString(), sx, ny); ny += 24;

      ctx.fillStyle = COLORS.text;
      ctx.font = 'bold 13px monospace';
      ctx.fillText('LEVEL', sx, ny); ny += 18;
      ctx.fillStyle = '#f0a000';
      ctx.font = '14px monospace';
      ctx.fillText(state.level.toString(), sx, ny);

      // Game Over overlay
      if (state.gameOver) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
        ctx.fillRect(0, 0, boardWidth, boardHeight);
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 32px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('GAME OVER', boardWidth / 2, boardHeight / 2 - 30);
        ctx.font = '18px monospace';
        ctx.fillText(`Score: ${state.score.toLocaleString()}`, boardWidth / 2, boardHeight / 2 + 10);
        ctx.font = '14px monospace';
        ctx.fillStyle = '#aaa';
        ctx.fillText('Press Space to restart', boardWidth / 2, boardHeight / 2 + 45);
        ctx.textAlign = 'left';
      }
    }

    function loop(timestamp) {
      // AI actions
      if (aiActionRef.current != null) {
        const action = aiActionRef.current;
        aiActionRef.current = null;
        executeAction(action);
      }

      // Gravity
      if (!engine.gameOver) {
        const interval = engine.getDropInterval();
        if (timestamp - lastDropRef.current >= interval) {
          engine.tick();
          emitState();
          lastDropRef.current = timestamp;
        }
      }

      draw();
      animFrameRef.current = requestAnimationFrame(loop);
    }

    function executeAction(action) {
      switch (action) {
        case 0: engine.moveLeft(); break;
        case 1: engine.moveRight(); break;
        case 2: engine.rotate(1); break;
        case 3: engine.rotate(-1); break;
        case 4: engine.moveDown(); break;
        case 5: engine.hardDrop(); break;
        case 6: engine.hold(); break;
      }
      emitState();
    }

    animFrameRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animFrameRef.current);
  }, [engine, emitState, totalWidth, totalHeight, boardWidth, boardHeight]);

  // Keyboard input
  useEffect(() => {
    const DAS_DELAY = 170;
    const DAS_RATE = 50;
    const pressed = {};
    let dasTimer = null;
    let dasKey = null;

    function doAction(key) {
      if (engine.gameOver) return;
      switch (key) {
        case 'ArrowLeft':  engine.moveLeft(); break;
        case 'ArrowRight': engine.moveRight(); break;
        case 'ArrowDown':  engine.moveDown(); engine.score += 1; break;
        case 'ArrowUp':    engine.rotate(1); break;
        case 'z':
        case 'Z':          engine.rotate(-1); break;
        case 'x':
        case 'X':          engine.rotate(1); break;
        case ' ':
          if (engine.gameOver) { engine.reset(); }
          else { engine.hardDrop(); }
          break;
        case 'c':
        case 'C':
        case 'Shift':      engine.hold(); break;
        default: return;
      }
      emitState();
    }

    function handleKeyDown(e) {
      if (aiActionRef.current != null) return;

      // Restart on game over
      if (engine.gameOver && (e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault();
        engine.reset();
        emitState();
        return;
      }

      if (['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', ' ', 'z', 'Z', 'x', 'X', 'c', 'C', 'Shift'].includes(e.key)) {
        e.preventDefault();
      }

      if (pressed[e.key]) return;
      pressed[e.key] = true;

      doAction(e.key);

      // DAS for left/right/down
      if (['ArrowLeft', 'ArrowRight', 'ArrowDown'].includes(e.key)) {
        clearInterval(dasTimer);
        dasKey = e.key;
        dasTimer = setTimeout(() => {
          dasTimer = setInterval(() => {
            if (pressed[dasKey]) doAction(dasKey);
          }, DAS_RATE);
        }, DAS_DELAY);
      }
    }

    function handleKeyUp(e) {
      delete pressed[e.key];
      if (e.key === dasKey) {
        clearTimeout(dasTimer);
        clearInterval(dasTimer);
        dasTimer = null;
        dasKey = null;
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      clearTimeout(dasTimer);
      clearInterval(dasTimer);
    };
  }, [engine, emitState]);

  return (
    <canvas
      ref={canvasRef}
      style={{ display: 'block', borderRadius: 4 }}
    />
  );
});

export default TetrisGame;
