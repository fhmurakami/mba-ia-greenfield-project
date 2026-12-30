import { setupServer } from "msw/node";

import { handlers } from "./handlers";

export const server = setupServer(...handlers);

export const MSW_LISTEN_OPTIONS = { onUnhandledRequest: "error" } as const;

export const startMswServer = () => server.listen(MSW_LISTEN_OPTIONS);
export const resetMswServer = () => server.resetHandlers();
export const stopMswServer = () => server.close();
