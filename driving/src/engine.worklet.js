import { EngineCore, VOICES } from './engine-core.js';

registerProcessor('engine', class extends AudioWorkletProcessor {
  static get parameterDescriptors() { return ['rpm', 'load', 'cut'].map((name) => ({ name, defaultValue: name === 'rpm' ? 800 : 0, automationRate: 'k-rate' })); }
  constructor({ processorOptions }) {
    super(); this.core = new EngineCore(VOICES[processorOptions.voice], sampleRate);
    this.port.onmessage = ({ data }) => { this.core = data === 'stop' ? null : new EngineCore(VOICES[data], sampleRate); };
  }
  process(_, [[out]], p) { if (!this.core) return false; this.core.render(out, p.rpm[0], p.load[0], p.cut[0]); return true; }
});
