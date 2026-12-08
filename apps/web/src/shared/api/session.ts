import { z } from "zod";

/** Better Auth's session payload; its routes sit outside the typed API contract. */
export const session = z.object({
  user: z.object({
    id: z.string(),
    name: z.string(),
    phoneNumber: z.string().nullable().optional(),
    image: z.string().nullable().optional(),
  }),
});

export type Session = z.output<typeof session>;
