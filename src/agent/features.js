import { PIECES, PIECE_NAMES, COLS, ROWS } from '../engine/TetrisEngine';

// Extract features from Tetris game state for the DQN agent
// Returns a float array representing the board state and context

export function extractFeatures(state) {
  const { board, currentType, currentRotation, currentX, currentY,
          nextQueue, holdPiece, level, lines } = state;

  const features = [];

  // 1. Column heights (10 values, normalized by ROWS)
  const heights = [];
  for (let x = 0; x < COLS; x++) {
    let h = 0;
    for (let y = 0; y < ROWS; y++) {
      if (board[y][x] !== 0) {
        h = ROWS - y;
        break;
      }
    }
    heights.push(h);
    features.push(h / ROWS);
  }

  // 2. Height differences between adjacent columns (9 values, normalized)
  for (let x = 0; x < COLS - 1; x++) {
    features.push((heights[x] - heights[x + 1]) / ROWS);
  }

  // 3. Max height (1 value)
  features.push(Math.max(...heights) / ROWS);

  // 4. Number of holes (cells with filled cell above them) (1 value, normalized)
  let holes = 0;
  for (let x = 0; x < COLS; x++) {
    let foundFilled = false;
    for (let y = 0; y < ROWS; y++) {
      if (board[y][x] !== 0) foundFilled = true;
      else if (foundFilled) holes++;
    }
  }
  features.push(holes / (ROWS * COLS));

  // 5. Complete lines ready to clear (1 value)
  let completeLines = 0;
  for (let y = 0; y < ROWS; y++) {
    if (board[y].every(c => c !== 0)) completeLines++;
  }
  features.push(completeLines / 4);

  // 6. Bumpiness (sum of height differences) (1 value, normalized)
  let bumpiness = 0;
  for (let x = 0; x < COLS - 1; x++) {
    bumpiness += Math.abs(heights[x] - heights[x + 1]);
  }
  features.push(bumpiness / (ROWS * 9));

  // 7. Current piece type (one-hot, 7 values)
  for (const name of PIECE_NAMES) {
    features.push(currentType === name ? 1 : 0);
  }

  // 8. Next piece type (one-hot, 7 values)
  const nextPiece = nextQueue[0];
  for (const name of PIECE_NAMES) {
    features.push(nextPiece === name ? 1 : 0);
  }

  // 9. Hold piece type (one-hot, 7 values + 1 for empty)
  if (holdPiece) {
    for (const name of PIECE_NAMES) {
      features.push(holdPiece === name ? 1 : 0);
    }
    features.push(0); // not empty
  } else {
    for (let i = 0; i < 7; i++) features.push(0);
    features.push(1); // empty
  }

  // 10. Current piece position (normalized)
  features.push(currentX / COLS);
  features.push(currentY / ROWS);

  // 11. Current rotation (one-hot, 4 values)
  for (let r = 0; r < 4; r++) {
    features.push(currentRotation === r ? 1 : 0);
  }

  // 12. Level (normalized)
  features.push(Math.min(level, 20) / 20);

  // 13. Lines cleared (normalized)
  features.push(Math.min(lines, 200) / 200);

  // 14. Wells - deep single-column gaps (1 value, normalized)
  let wells = 0;
  for (let x = 0; x < COLS; x++) {
    const leftH = x > 0 ? heights[x - 1] : ROWS;
    const rightH = x < COLS - 1 ? heights[x + 1] : ROWS;
    const well = Math.min(leftH, rightH) - heights[x];
    if (well > 0) wells += well;
  }
  features.push(wells / (ROWS * COLS));

  // Total: 10 + 9 + 1 + 1 + 1 + 1 + 7 + 7 + 8 + 2 + 4 + 1 + 1 + 1 = 54 features

  return features;
}

export const FEATURE_SIZE = 54;
