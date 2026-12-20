import { handleTestConnection, type SiliconFlowEnv } from '../../server/siliconflowHandlers';

export const onRequestPost = (context: { request: Request; env: SiliconFlowEnv }) => {
  return handleTestConnection(context.request, context.env);
};
