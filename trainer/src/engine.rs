use rand::Rng;

pub const COLS: usize = 10;
pub const ROWS: usize = 20;
pub const NUM_PIECE_TYPES: usize = 7;
pub const NUM_ACTIONS: usize = 7;
pub const NUM_PLACEMENTS: usize = 40; // 4 rotations × 10 columns

// PIECES[type_idx][rotation][cell] = (col_offset, row_offset)
// Types: 0=I, 1=O, 2=T, 3=S, 4=Z, 5=J, 6=L
const PIECES: [[[(i32, i32); 4]; 4]; 7] = [
    // I
    [
        [(0,1),(1,1),(2,1),(3,1)],
        [(2,0),(2,1),(2,2),(2,3)],
        [(0,2),(1,2),(2,2),(3,2)],
        [(1,0),(1,1),(1,2),(1,3)],
    ],
    // O
    [
        [(1,0),(2,0),(1,1),(2,1)],
        [(1,0),(2,0),(1,1),(2,1)],
        [(1,0),(2,0),(1,1),(2,1)],
        [(1,0),(2,0),(1,1),(2,1)],
    ],
    // T
    [
        [(1,0),(0,1),(1,1),(2,1)],
        [(1,0),(1,1),(2,1),(1,2)],
        [(0,1),(1,1),(2,1),(1,2)],
        [(1,0),(0,1),(1,1),(1,2)],
    ],
    // S
    [
        [(1,0),(2,0),(0,1),(1,1)],
        [(1,0),(1,1),(2,1),(2,2)],
        [(1,1),(2,1),(0,2),(1,2)],
        [(0,0),(0,1),(1,1),(1,2)],
    ],
    // Z
    [
        [(0,0),(1,0),(1,1),(2,1)],
        [(2,0),(1,1),(2,1),(1,2)],
        [(0,1),(1,1),(1,2),(2,2)],
        [(1,0),(0,1),(1,1),(0,2)],
    ],
    // J
    [
        [(0,0),(0,1),(1,1),(2,1)],
        [(1,0),(2,0),(1,1),(1,2)],
        [(0,1),(1,1),(2,1),(2,2)],
        [(1,0),(1,1),(0,2),(1,2)],
    ],
    // L
    [
        [(2,0),(0,1),(1,1),(2,1)],
        [(1,0),(1,1),(1,2),(2,2)],
        [(0,1),(1,1),(2,1),(0,2)],
        [(0,0),(1,0),(1,1),(1,2)],
    ],
];

/// SRS wall kick data. Applied as (x + dx, y - dy) matching JS behavior.
fn get_wall_kicks(from: usize, to: usize, piece_type: usize) -> [(i32, i32); 5] {
    if piece_type == 0 {
        // I-piece kicks
        match (from, to) {
            (0, 1) => [(0,0),(-2,0),(1,0),(-2,1),(1,-2)],
            (1, 0) => [(0,0),(2,0),(-1,0),(2,-1),(-1,2)],
            (1, 2) => [(0,0),(-1,0),(2,0),(-1,-2),(2,1)],
            (2, 1) => [(0,0),(1,0),(-2,0),(1,2),(-2,-1)],
            (2, 3) => [(0,0),(2,0),(-1,0),(2,-1),(-1,2)],
            (3, 2) => [(0,0),(-2,0),(1,0),(-2,1),(1,-2)],
            (3, 0) => [(0,0),(1,0),(-2,0),(1,2),(-2,-1)],
            (0, 3) => [(0,0),(-1,0),(2,0),(-1,-2),(2,1)],
            _ => [(0,0);5],
        }
    } else {
        // J, L, S, T, Z kicks
        match (from, to) {
            (0, 1) => [(0,0),(-1,0),(-1,-1),(0,2),(-1,2)],
            (1, 0) => [(0,0),(1,0),(1,1),(0,-2),(1,-2)],
            (1, 2) => [(0,0),(1,0),(1,1),(0,-2),(1,-2)],
            (2, 1) => [(0,0),(-1,0),(-1,-1),(0,2),(-1,2)],
            (2, 3) => [(0,0),(1,0),(1,-1),(0,2),(1,2)],
            (3, 2) => [(0,0),(-1,0),(-1,1),(0,-2),(-1,-2)],
            (3, 0) => [(0,0),(-1,0),(-1,1),(0,-2),(-1,-2)],
            (0, 3) => [(0,0),(1,0),(1,-1),(0,2),(1,2)],
            _ => [(0,0);5],
        }
    }
}

pub struct TetrisEngine {
    pub board: [[bool; COLS]; ROWS],
    pub score: i32,
    pub lines: i32,
    pub level: i32,
    pub game_over: bool,

    bag: Vec<usize>,
    pub hold_piece: Option<usize>,
    hold_used: bool,
    pub total_pieces: i32,

    pub current_type: usize,
    pub current_rotation: usize,
    pub current_x: i32,
    pub current_y: i32,

    pub next_queue: Vec<usize>,

    pub steps: i32,
    max_steps: i32,
    steps_since_lock: i32,
    pub last_lines_cleared: i32,
}

impl TetrisEngine {
    pub fn new() -> Self {
        let mut engine = TetrisEngine {
            board: [[false; COLS]; ROWS],
            score: 0,
            lines: 0,
            level: 0,
            game_over: false,
            bag: Vec::new(),
            hold_piece: None,
            hold_used: false,
            total_pieces: 0,
            current_type: 0,
            current_rotation: 0,
            current_x: 0,
            current_y: 0,
            next_queue: Vec::new(),
            steps: 0,
            max_steps: 500,
            steps_since_lock: 0,
            last_lines_cleared: 0,
        };
        engine.reset();
        engine
    }

    pub fn reset(&mut self) {
        self.board = [[false; COLS]; ROWS];
        self.score = 0;
        self.lines = 0;
        self.level = 0;
        self.game_over = false;
        self.bag.clear();
        self.hold_piece = None;
        self.hold_used = false;
        self.total_pieces = 0;
        self.steps = 0;
        self.steps_since_lock = 0;
        self.last_lines_cleared = 0;

        self.next_queue.clear();
        for _ in 0..3 {
            let piece = self.next_from_bag();
            self.next_queue.push(piece);
        }

        let first = self.next_from_bag();
        self.spawn_piece(first);
    }

    fn shuffle_bag(&mut self) {
        self.bag = vec![0, 1, 2, 3, 4, 5, 6];
        let mut rng = rand::thread_rng();
        for i in (1..7).rev() {
            let j = rng.gen_range(0..=i);
            self.bag.swap(i, j);
        }
    }

    fn next_from_bag(&mut self) -> usize {
        if self.bag.is_empty() {
            self.shuffle_bag();
        }
        self.bag.pop().unwrap()
    }

    fn spawn_piece(&mut self, piece_type: usize) {
        self.current_type = piece_type;
        self.current_rotation = 0;
        self.current_x = 3;
        self.current_y = 0;
        self.hold_used = false;
        self.total_pieces += 1;

        if !self.is_valid(self.current_x, self.current_y, self.current_rotation, self.current_type) {
            self.game_over = true;
        }
    }

    fn get_cells(&self, x: i32, y: i32, rotation: usize, piece_type: usize) -> [(i32, i32); 4] {
        let cells = PIECES[piece_type][rotation];
        [
            (x + cells[0].0, y + cells[0].1),
            (x + cells[1].0, y + cells[1].1),
            (x + cells[2].0, y + cells[2].1),
            (x + cells[3].0, y + cells[3].1),
        ]
    }

    fn is_valid(&self, x: i32, y: i32, rotation: usize, piece_type: usize) -> bool {
        let cells = self.get_cells(x, y, rotation, piece_type);
        cells.iter().all(|&(cx, cy)| {
            cx >= 0 && cx < COLS as i32 && cy >= 0 && cy < ROWS as i32
                && !self.board[cy as usize][cx as usize]
        })
    }

    fn move_left(&mut self) -> bool {
        if self.game_over { return false; }
        if self.is_valid(self.current_x - 1, self.current_y, self.current_rotation, self.current_type) {
            self.current_x -= 1;
            true
        } else {
            false
        }
    }

    fn move_right(&mut self) -> bool {
        if self.game_over { return false; }
        if self.is_valid(self.current_x + 1, self.current_y, self.current_rotation, self.current_type) {
            self.current_x += 1;
            true
        } else {
            false
        }
    }

    fn move_down(&mut self) -> bool {
        if self.game_over { return false; }
        if self.is_valid(self.current_x, self.current_y + 1, self.current_rotation, self.current_type) {
            self.current_y += 1;
            true
        } else {
            false
        }
    }

    fn rotate(&mut self, dir: i32) -> bool {
        if self.game_over { return false; }
        let new_rot = ((self.current_rotation as i32 + dir + 4) % 4) as usize;
        let kicks = get_wall_kicks(self.current_rotation, new_rot, self.current_type);

        for &(dx, dy) in &kicks {
            if self.is_valid(self.current_x + dx, self.current_y - dy, new_rot, self.current_type) {
                self.current_x += dx;
                self.current_y -= dy;
                self.current_rotation = new_rot;
                return true;
            }
        }
        false
    }

    fn hard_drop_inner(&mut self) -> i32 {
        if self.game_over { return 0; }
        let mut dropped = 0;
        while self.is_valid(self.current_x, self.current_y + 1, self.current_rotation, self.current_type) {
            self.current_y += 1;
            dropped += 1;
        }
        self.score += dropped * 2;
        self.lock_piece();
        dropped
    }

    fn hold(&mut self) -> bool {
        if self.game_over || self.hold_used { return false; }
        let prev_hold = self.hold_piece;
        self.hold_piece = Some(self.current_type);
        self.hold_used = true;

        if let Some(prev) = prev_hold {
            self.spawn_piece(prev);
        } else {
            let next = self.next_queue.remove(0);
            let from_bag = self.next_from_bag();
            self.next_queue.push(from_bag);
            self.spawn_piece(next);
        }
        self.hold_used = true;
        true
    }

    fn lock_piece(&mut self) {
        let cells = self.get_cells(self.current_x, self.current_y, self.current_rotation, self.current_type);

        for &(cx, cy) in &cells {
            if cy >= 0 && (cy as usize) < ROWS && cx >= 0 && (cx as usize) < COLS {
                self.board[cy as usize][cx as usize] = true;
            }
        }

        let cleared = self.clear_lines();
        self.last_lines_cleared = cleared;
        if cleared > 0 {
            self.lines += cleared;
            let line_scores = [0, 100, 300, 500, 800];
            self.score += line_scores[cleared as usize] * (self.level + 1);
            self.level = self.lines / 10;
        }

        let next = self.next_queue.remove(0);
        let from_bag = self.next_from_bag();
        self.next_queue.push(from_bag);
        self.spawn_piece(next);
    }

    fn clear_lines(&mut self) -> i32 {
        let mut cleared = 0;
        let mut y = ROWS as i32 - 1;
        while y >= 0 {
            if self.board[y as usize].iter().all(|&c| c) {
                for r in (1..=y as usize).rev() {
                    self.board[r] = self.board[r - 1];
                }
                self.board[0] = [false; COLS];
                cleared += 1;
            } else {
                y -= 1;
            }
        }
        cleared
    }

    // --- Board analysis ---

    pub fn column_heights(&self) -> [i32; COLS] {
        let mut heights = [0i32; COLS];
        for x in 0..COLS {
            for y in 0..ROWS {
                if self.board[y][x] {
                    heights[x] = (ROWS - y) as i32;
                    break;
                }
            }
        }
        heights
    }

    pub fn max_height(&self) -> i32 {
        *self.column_heights().iter().max().unwrap()
    }

    pub fn count_holes(&self) -> i32 {
        let mut holes = 0;
        for x in 0..COLS {
            let mut found_filled = false;
            for y in 0..ROWS {
                if self.board[y][x] {
                    found_filled = true;
                } else if found_filled {
                    holes += 1;
                }
            }
        }
        holes
    }

    /// Placement-based: action = rotation * COLS + col (0..40)
    pub fn is_valid_placement(&self, action: usize) -> bool {
        let rotation = action / COLS;
        let col = (action % COLS) as i32;
        self.is_valid(col, 0, rotation, self.current_type)
    }

    /// Placement-based step: agent picks rotation+column directly, engine hard-drops.
    pub fn step_placement(&mut self, action: usize) -> (f32, bool) {
        if self.game_over {
            return (0.0, true);
        }

        self.steps += 1;

        let rotation = action / COLS;
        let col = (action % COLS) as i32;

        // Place piece at chosen rotation and column
        self.current_rotation = rotation;
        self.current_x = col;
        self.current_y = 0;

        self.do_hard_drop()
    }

    /// Actions: 0=left, 1=right, 2=rotateCW, 3=rotateCCW, 4=down, 5=hardDrop, 6=hold
    /// Returns (reward, done, actual_action_executed)
    pub fn step(&mut self, action: usize) -> (f32, bool, usize) {
        if self.game_over {
            return (0.0, true, action);
        }

        self.steps += 1;
        self.steps_since_lock += 1;

        // Force hard drop if too many steps without placing
        let actual_action = if self.steps_since_lock > 30 { 5 } else { action };

        let (reward, done) = match actual_action {
            0 => { self.move_left(); (0.0, false) }
            1 => { self.move_right(); (0.0, false) }
            2 => { self.rotate(1); (0.0, false) }
            3 => { self.rotate(-1); (0.0, false) }
            4 => { self.move_down(); (0.0, false) }
            5 => self.do_hard_drop(),
            6 => { self.hold(); (0.0, false) }
            _ => (0.0, false)
        };

        (reward, done, actual_action)
    }

    fn do_hard_drop(&mut self) -> (f32, bool) {
        self.hard_drop_inner();
        self.steps_since_lock = 0;

        if self.game_over {
            return (-1.0, true);
        }

        let holes = self.count_holes() as f32;
        let heights = self.column_heights();
        let max_height = *heights.iter().max().unwrap() as f32;
        let bumpiness: i32 = (0..COLS - 1).map(|x| (heights[x] - heights[x + 1]).abs()).sum();

        let lines_reward = match self.last_lines_cleared {
            0 => 0.0f32,
            1 => 1.0,
            2 => 3.0,
            3 => 6.0,
            _ => 12.0,
        };

        // Keep rewards small so Q-values stay bounded (gamma=0.95 -> Q_max ~ reward/(1-0.95)=20x)
        let survival = 0.1;
        let hole_penalty = 0.03 * holes;
        let height_penalty = 0.002 * max_height;
        let bumpiness_penalty = 0.001 * bumpiness as f32;

        let reward = survival + lines_reward - hole_penalty - height_penalty - bumpiness_penalty;

        if self.steps >= self.max_steps {
            self.game_over = true;
        }

        (reward, self.game_over)
    }
}
