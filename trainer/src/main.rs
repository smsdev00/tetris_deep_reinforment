mod agent;
mod engine;
mod features;
mod nn;

use agent::{DQNAgent, Experience};
use engine::TetrisEngine;
use features::extract_features;
use std::collections::{HashMap, VecDeque};
use std::time::Instant;

struct Config {
    episodes: u64,
    print_every: u64,
    save_every: u64,
}

fn parse_args() -> Config {
    let args: Vec<String> = std::env::args().collect();
    let mut map: HashMap<String, String> = HashMap::new();

    let mut i = 1;
    while i < args.len() {
        if args[i] == "--help" || args[i] == "-h" {
            println!("Usage: tetris_trainer [OPTIONS]");
            println!();
            println!("Options:");
            println!("  --episodes <N>     Number of training episodes  [default: 100000]");
            println!("  --print-every <N>  Print stats every N episodes [default: 100]");
            println!("  --save-every <N>   Save model every N episodes  [default: 5000]");
            println!("  -h, --help         Show this help");
            std::process::exit(0);
        }
        if args[i].starts_with("--") && i + 1 < args.len() {
            map.insert(args[i].clone(), args[i + 1].clone());
            i += 2;
        } else {
            eprintln!("Unknown argument: {}", args[i]);
            std::process::exit(1);
        }
    }

    Config {
        episodes: map
            .get("--episodes")
            .and_then(|s| s.parse().ok())
            .unwrap_or(100_000),
        print_every: map
            .get("--print-every")
            .and_then(|s| s.parse().ok())
            .unwrap_or(100),
        save_every: map
            .get("--save-every")
            .and_then(|s| s.parse().ok())
            .unwrap_or(5_000),
    }
}

fn export_model(agent: &DQNAgent, filename: &str) {
    let mut weight_bytes: Vec<u8> = Vec::new();
    let mut weight_specs: Vec<serde_json::Value> = Vec::new();

    let layer_names = ["dense", "dense_1", "dense_2"];

    let (_, _, input_size, _) = agent.network.layer_info(0);

    for i in 0..agent.network.num_layers() {
        let (weights, biases, in_size, out_size) = agent.network.layer_info(i);

        for &val in weights.iter() {
            weight_bytes.extend_from_slice(&val.to_le_bytes());
        }
        weight_specs.push(serde_json::json!({
            "name": format!("{}/kernel", layer_names[i]),
            "shape": [in_size, out_size],
            "dtype": "float32"
        }));

        for &val in biases.iter() {
            weight_bytes.extend_from_slice(&val.to_le_bytes());
        }
        weight_specs.push(serde_json::json!({
            "name": format!("{}/bias", layer_names[i]),
            "shape": [out_size],
            "dtype": "float32"
        }));
    }

    let model_topology = serde_json::json!({
        "class_name": "Sequential",
        "config": {
            "name": "sequential",
            "layers": [
                {
                    "class_name": "Dense",
                    "config": {
                        "units": 256, "activation": "relu", "use_bias": true,
                        "name": "dense", "batch_input_shape": [null, input_size],
                        "dtype": "float32"
                    }
                },
                {
                    "class_name": "Dense",
                    "config": {
                        "units": 64, "activation": "relu", "use_bias": true,
                        "name": "dense_1", "dtype": "float32"
                    }
                },
                {
                    "class_name": "Dense",
                    "config": {
                        "units": 40, "activation": "linear", "use_bias": true,
                        "name": "dense_2", "dtype": "float32"
                    }
                }
            ]
        }
    });

    let export = serde_json::json!({
        "modelTopology": model_topology,
        "weightSpecs": weight_specs,
        "weightData": weight_bytes,
        "meta": { "epsilon": agent.epsilon }
    });

    std::fs::write(filename, serde_json::to_string(&export).unwrap()).unwrap();
}

fn main() {
    let config = parse_args();
    let num_episodes = config.episodes;
    let print_every = config.print_every;
    let save_every = config.save_every;

    let mut agent = DQNAgent::new();
    let mut engine = TetrisEngine::new();

    let mut max_lines: i32 = 0;
    let mut best_avg: f32 = 0.0;
    let mut recent_lines: VecDeque<i32> = VecDeque::new();
    let mut recent_pieces: VecDeque<i32> = VecDeque::new();
    let start = Instant::now();

    println!("=== Tetris DQN Trainer (Rust) ===");
    println!(
        "Board: 10x20 | MLP 47->256->64->40 | Episodes: {} | DoubleDQN soft_tau=0.001 LR_decay",
        num_episodes
    );
    println!(
        "{:<10} {:<8} {:<8} {:<10} {:<10} {:<10} {:<10} {:<8} {:<10}",
        "Episode", "Lines", "Max", "AvgL(100)", "AvgP(100)", "Epsilon", "LR", "Buffer", "Time"
    );
    println!("{}", "-".repeat(90));

    for episode in 1..=num_episodes {
        engine.reset();
        let mut state = extract_features(&engine);
        loop {
            let valid: Vec<usize> = (0..40)
                .filter(|&a| engine.is_valid_placement(a))
                .collect();
            let action = agent.act_masked(&state, &valid);
            let (reward, done) = engine.step_placement(action);
            let next_state = extract_features(&engine);

            agent.remember(Experience {
                state: state.clone(),
                action,
                reward,
                next_state: next_state.clone(),
                done,
            });

            agent.step_and_train();
            state = next_state;

            if done {
                break;
            }
        }

        agent.end_episode();

        let lines = engine.lines;
        let pieces = engine.total_pieces;
        if lines > max_lines {
            max_lines = lines;
        }

        recent_lines.push_back(lines);
        if recent_lines.len() > 100 {
            recent_lines.pop_front();
        }
        recent_pieces.push_back(pieces);
        if recent_pieces.len() > 100 {
            recent_pieces.pop_front();
        }

        let avg_lines = recent_lines.iter().sum::<i32>() as f32 / recent_lines.len() as f32;
        let avg_pieces = recent_pieces.iter().sum::<i32>() as f32 / recent_pieces.len() as f32;

        if recent_lines.len() >= 100 && avg_lines > best_avg {
            best_avg = avg_lines;
            export_model(&agent, "model_best.json");
        }

        if episode % print_every == 0 || episode == 1 {
            let elapsed = start.elapsed().as_secs();
            let mins = elapsed / 60;
            let secs = elapsed % 60;
            println!(
                "{:<10} {:<8} {:<8} {:<10.1} {:<10.1} {:<10.4} {:<10.6} {:<8} {:02}:{:02}",
                episode,
                lines,
                max_lines,
                avg_lines,
                avg_pieces,
                agent.epsilon,
                agent.learning_rate,
                agent.buffer_len(),
                mins,
                secs
            );
        }

        if episode % save_every == 0 {
            let filename = format!("model_ep{}.json", episode);
            export_model(&agent, &filename);
            println!(">>> Saved: {} | Best avg lines: {:.1}", filename, best_avg);
        }
    }

    export_model(&agent, "model_final.json");
    println!(
        ">>> Saved: model_final.json | Best avg lines: {:.1}",
        best_avg
    );
    println!("Done. Total time: {:?}", start.elapsed());
}
