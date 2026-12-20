import { handleGenerateItems, type SiliconFlowEnv } from '../../server/siliconflowHandlers';

export const onRequestPost = (context: { request: Request; env: SiliconFlowEnv }) => {
  return handleGenerateItems(context.request, context.env);
};
