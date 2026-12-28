import { EngineCore, TONES, VOICES } from './engine-core.js';

const make = ({ voice, tone }) => new EngineCore(VOICES[voice], sampleRate, TONES[tone]);
registerProcessor('engine', class extends AudioWorkletProcessor {
  static get parameterDescriptors() { return ['rpm', 'load', 'cut'].map((name) => ({ name, defaultValue: name === 'rpm' ? 800 : 0, automationRate: 'k-rate' })); }
  constructor({ processorOptions }) { super(); this.core = make(processorOptions); this.port.onmessage = ({ data }) => { this.core = make(data); }; }
  process(_, [[out]], p) { this.core.render(out, p.rpm[0], p.load[0], p.cut[0]); return true; }
});
