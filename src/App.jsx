import { useMemo, useState, useCallback, useRef, useEffect } from 'react';
import TetrisEngine from './engine/TetrisEngine';
import TetrisGame from './components/TetrisGame';
import DQNAgent from './agent/DQNAgent';
import { extractFeatures } from './agent/features';
import './App.css';

const STORAGE_KEY = 'tetris-player-stats';

const DEFAULT_PLAYER_STATS = {
  human: { gamesPlayed: 0, bestScore: 0, totalScore: 0, bestLines: 0 },
  ai: { gamesPlayed: 0, bestScore: 0, totalScore: 0, bestLines: 0 },
};

function loadStats() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return { ...DEFAULT_PLAYER_STATS };
    const parsed = JSON.parse(stored);
    return {
      human: { ...DEFAULT_PLAYER_STATS.human, ...parsed.human },
      ai: { ...DEFAULT_PLAYER_STATS.ai, ...parsed.ai },
    };
  } catch { return { ...DEFAULT_PLAYER_STATS }; }
}

function saveStats(stats) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
}

export default function App() {
  const engine = useMemo(() => new TetrisEngine(), []);
  const gameRef = useRef(null);
  const agentRef = useRef(null);

  const [gameState, setGameState] = useState(() => engine.getState());
  const [aiMode, setAiMode] = useState('human');
  const [modelLoaded, setModelLoaded] = useState(false);
  const [modelName, setModelName] = useState(null);
  const [playerStats, setPlayerStats] = useState(loadStats);

  const aiPlayIntervalRef = useRef(null);

  const handleStateChange = useCallback((state) => {
    setGameState(state);
  }, []);

  const recordGame = useCallback((mode, score, lines) => {
    const key = mode === 'human' ? 'human' : 'ai';
    setPlayerStats(prev => {
      const s = { ...prev[key] };
      s.gamesPlayed++;
      s.totalScore += score;
      if (score > s.bestScore) s.bestScore = score;
      if (lines > s.bestLines) s.bestLines = lines;
      const next = { ...prev, [key]: s };
      saveStats(next);
      return next;
    });
  }, []);

  // Watch for game over in human mode
  const prevGameOverRef = useRef(false);
  useEffect(() => {
    if (gameState.gameOver && !prevGameOverRef.current && aiMode === 'human') {
      recordGame('human', gameState.score, gameState.lines);
    }
    prevGameOverRef.current = gameState.gameOver;
  }, [gameState.gameOver, gameState.score, gameState.lines, aiMode, recordGame]);

  const handleNewGame = useCallback(() => {
    engine.reset();
    setGameState(engine.getState());
  }, [engine]);

  // --- Model Import ---
  const handleImport = useCallback(() => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const text = await file.text();
        const json = JSON.parse(text);
        const agent = new DQNAgent();
        await agent.loadFromJSON(json);
        agentRef.current = agent;
        setModelLoaded(true);
        setModelName(file.name);
      } catch (err) {
        console.error('Failed to import model:', err);
        alert('Failed to import model. Check console for details.');
      }
    };
    input.click();
  }, []);

  // --- AI Playing ---
  const startPlaying = useCallback(() => {
    if (!agentRef.current || !agentRef.current.isLoaded()) {
      alert('Import a model first.');
      return;
    }
    engine.reset();
    setGameState(engine.getState());
    setAiMode('playing');

    const agent = agentRef.current;
    aiPlayIntervalRef.current = setInterval(() => {
      if (engine.gameOver) {
        recordGame('ai', engine.score, engine.lines);
        engine.reset();
        setGameState(engine.getState());
      }
      const state = engine.getState();
      const features = extractFeatures(state);
      const action = agent.actGreedy(features);
      gameRef.current?.setAIAction(action);
    }, 100);
  }, [engine, recordGame]);

  const stopPlaying = useCallback(() => {
    if (aiPlayIntervalRef.current) {
      clearInterval(aiPlayIntervalRef.current);
      aiPlayIntervalRef.current = null;
    }
    gameRef.current?.clearAIAction();
    setAiMode('human');
    engine.reset();
    setGameState(engine.getState());
  }, [engine]);

  // Cleanup
  useEffect(() => {
    return () => {
      if (aiPlayIntervalRef.current) clearInterval(aiPlayIntervalRef.current);
      if (agentRef.current) agentRef.current.dispose();
    };
  }, []);

  const handleWatch = useCallback(() => {
    if (aiMode === 'playing') stopPlaying();
    else startPlaying();
  }, [aiMode, stopPlaying, startPlaying]);

  const modeLabel = aiMode === 'human' ? 'Human' : 'AI Playing';

  const humanAvg = playerStats.human.gamesPlayed > 0
    ? (playerStats.human.totalScore / playerStats.human.gamesPlayed).toFixed(0)
    : '0';
  const aiAvg = playerStats.ai.gamesPlayed > 0
    ? (playerStats.ai.totalScore / playerStats.ai.gamesPlayed).toFixed(0)
    : '0';

  return (
    <div className="app">
      <h1>TETRIS</h1>
      <div className="toolbar">
        <button onClick={handleNewGame} disabled={aiMode !== 'human'}>
          New Game
        </button>
        <span className="mode-badge">{modeLabel}</span>
        <div className="model-controls">
          <button onClick={handleImport} disabled={aiMode === 'playing'}>
            Import Model
          </button>
          <button
            onClick={handleWatch}
            disabled={!modelLoaded && aiMode !== 'playing'}
          >
            {aiMode === 'playing' ? 'Stop AI' : 'Watch AI'}
          </button>
        </div>
      </div>

      {modelLoaded && (
        <div className="model-info">
          <span className="model-badge">Model: {modelName || 'Loaded'}</span>
        </div>
      )}

      <TetrisGame
        ref={gameRef}
        engine={engine}
        onStateChange={handleStateChange}
      />

      <div className="records-bar">
        <div className="record-group">
          <span className="record-label">Human</span>
          <span className="record-value">Best {playerStats.human.bestScore.toLocaleString()}</span>
          <span className="record-detail">{playerStats.human.gamesPlayed} games</span>
          <span className="record-detail">avg {humanAvg}</span>
          <span className="record-detail">{playerStats.human.bestLines} lines</span>
        </div>
        <div className="record-divider" />
        <div className="record-group">
          <span className="record-label">AI</span>
          <span className="record-value">Best {playerStats.ai.bestScore.toLocaleString()}</span>
          <span className="record-detail">{playerStats.ai.gamesPlayed} games</span>
          <span className="record-detail">avg {aiAvg}</span>
          <span className="record-detail">{playerStats.ai.bestLines} lines</span>
        </div>
      </div>

      <p className="hint">
        {aiMode === 'human'
          ? 'Arrows: move | Up/X: rotate CW | Z: rotate CCW | Space: hard drop | C/Shift: hold'
          : 'AI is playing...'}
      </p>
    </div>
  );
}
