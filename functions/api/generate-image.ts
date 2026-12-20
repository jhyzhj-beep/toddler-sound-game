import { handleGenerateImage, type SiliconFlowEnv } from '../../server/siliconflowHandlers';

export const onRequestPost = (context: { request: Request; env: SiliconFlowEnv }) => {
  return handleGenerateImage(context.request, context.env);
};
