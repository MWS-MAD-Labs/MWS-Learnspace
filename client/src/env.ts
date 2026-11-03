import { defineEnvVars } from "@sveltejs/kit/env";
import { z } from "zod";

export const variables = defineEnvVars({
  PUBLIC_HUB_BASE_URL: {
    public: true,
    static: true,
    schema: z.url(),
    description: "Hub address, used by the Back to Hub button.",
  },
});
