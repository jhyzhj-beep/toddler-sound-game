import { handleVoiceClone, type SiliconFlowEnv } from '../../../server/siliconflowHandlers';

export const onRequestPost = (context: { request: Request; env: SiliconFlowEnv }) => {
  return handleVoiceClone(context.request, context.env);
};
