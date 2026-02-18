use crate::engine::{TetrisEngine, COLS, ROWS, NUM_PIECE_TYPES};

pub const FEATURE_SIZE: usize = 47;

pub fn extract_features(engine: &TetrisEngine) -> Vec<f32> {
    let mut features = Vec::with_capacity(FEATURE_SIZE);

    // 1. Column heights (10 values, normalized)
    let heights = engine.column_heights();
    for x in 0..COLS {
        features.push(heights[x] as f32 / ROWS as f32);
    }

    // 2. Height differences between adjacent columns (9 values)
    for x in 0..COLS - 1 {
        features.push((heights[x] - heights[x + 1]) as f32 / ROWS as f32);
    }

    // 3. Max height (1 value)
    let max_h = *heights.iter().max().unwrap();
    features.push(max_h as f32 / ROWS as f32);

    // 4. Number of holes (1 value)
    let holes = engine.count_holes();
    features.push(holes as f32 / (ROWS * COLS) as f32);

    // 5. Bumpiness (1 value)
    let mut bumpiness = 0;
    for x in 0..COLS - 1 {
        bumpiness += (heights[x] - heights[x + 1]).abs();
    }
    features.push(bumpiness as f32 / (ROWS * 9) as f32);

    // 6. Current piece type (one-hot, 7 values)
    for i in 0..NUM_PIECE_TYPES {
        features.push(if engine.current_type == i { 1.0 } else { 0.0 });
    }

    // 7. Next piece type (one-hot, 7 values)
    let next_piece = engine.next_queue[0];
    for i in 0..NUM_PIECE_TYPES {
        features.push(if next_piece == i { 1.0 } else { 0.0 });
    }

    // 8. Hold piece (one-hot 7 + empty flag, 8 values)
    if let Some(hold) = engine.hold_piece {
        for i in 0..NUM_PIECE_TYPES {
            features.push(if hold == i { 1.0 } else { 0.0 });
        }
        features.push(0.0);
    } else {
        for _ in 0..NUM_PIECE_TYPES {
            features.push(0.0);
        }
        features.push(1.0);
    }

    // 9. Level (1 value)
    features.push(engine.level.min(20) as f32 / 20.0);

    // 10. Lines cleared (1 value)
    features.push(engine.lines.min(200) as f32 / 200.0);

    // 11. Wells (1 value)
    let mut wells = 0;
    for x in 0..COLS {
        let left_h = if x > 0 { heights[x - 1] } else { ROWS as i32 };
        let right_h = if x < COLS - 1 { heights[x + 1] } else { ROWS as i32 };
        let well = left_h.min(right_h) - heights[x];
        if well > 0 {
            wells += well;
        }
    }
    features.push(wells as f32 / (ROWS * COLS) as f32);

    features
}
