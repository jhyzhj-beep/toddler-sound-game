import { handleVoiceSpeak, type SiliconFlowEnv } from '../../../server/siliconflowHandlers';

export const onRequestPost = (context: { request: Request; env: SiliconFlowEnv }) => {
  return handleVoiceSpeak(context.request, context.env);
};
