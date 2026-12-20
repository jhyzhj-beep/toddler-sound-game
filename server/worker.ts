import { routeSiliconFlowApi, type SiliconFlowEnv } from './siliconflowHandlers';

interface WorkerEnv extends SiliconFlowEnv {
  ASSETS: {
    fetch: (request: Request) => Promise<Response>;
  };
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const apiResponse = await routeSiliconFlowApi(request, env);
    if (apiResponse) {
      return apiResponse;
    }
    return env.ASSETS.fetch(request);
  },
};
