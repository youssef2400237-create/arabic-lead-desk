import { createDemoAi } from './demo.js';
import { createLiveAi } from './live.js';

export const createAi = ({ config, company }) => (
  config.aiMode === 'live' ? createLiveAi({ company, model: config.aiModel }) : createDemoAi({ company })
);
