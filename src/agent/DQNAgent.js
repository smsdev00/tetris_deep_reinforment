import * as tf from '@tensorflow/tfjs';

// Actions: 0=left, 1=right, 2=rotateCW, 3=rotateCCW, 4=down, 5=hardDrop, 6=hold
const NUM_ACTIONS = 7;

export default class DQNAgent {
  constructor() {
    this.model = null;
    this.epsilon = 0;
    this.meta = {};
  }

  async loadFromJSON(jsonData) {
    const { modelTopology, weightSpecs, weightData, meta } = jsonData;

    if (this.model) {
      this.model.dispose();
    }

    // Reconstruct weight data from array
    const buf = new ArrayBuffer(weightData.length);
    const view = new Uint8Array(buf);
    for (let i = 0; i < weightData.length; i++) {
      view[i] = weightData[i];
    }

    this.model = await tf.loadLayersModel(
      tf.io.fromMemory(modelTopology, weightSpecs, buf)
    );

    this.epsilon = meta?.epsilon || 0;
    this.meta = meta || {};
  }

  actGreedy(features) {
    if (!this.model) return 5; // default: hard drop
    return tf.tidy(() => {
      const input = tf.tensor2d([features]);
      const q = this.model.predict(input);
      return q.argMax(1).dataSync()[0];
    });
  }

  isLoaded() {
    return this.model !== null;
  }

  dispose() {
    if (this.model) {
      this.model.dispose();
      this.model = null;
    }
  }
}

export { NUM_ACTIONS };
