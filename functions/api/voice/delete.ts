import { handleVoiceDelete, type SiliconFlowEnv } from '../../../server/siliconflowHandlers';

export const onRequestPost = (context: { request: Request; env: SiliconFlowEnv }) => {
  return handleVoiceDelete(context.request, context.env);
};
