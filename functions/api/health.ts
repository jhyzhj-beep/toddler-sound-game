import { handleHealth, type SiliconFlowEnv } from '../../server/siliconflowHandlers';

export const onRequestGet = (context: { env: SiliconFlowEnv }) => {
  return handleHealth(context.env);
};
