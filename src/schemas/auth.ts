import { z } from "zod";

export const credentialsSchema = z.object({
    username: z.string()
        .min(3)
        .max(64)
        .regex(/^[a-zA-Z0-9._-]+$/)
        .meta({
            description: "Username; letters, numbers, period, underscore, and hyphen are allowed.",
            example: "sample-user"
        }),
    password: z.string()
        .min(12)
        .max(128)
        .meta({
            description: "Password between 12 and 128 characters.",
            example: "example-password-with-12-chars"
        })
}).strict().meta({
    id: "Credentials",
    description: "Credentials for registration or login."
});

export const tokenPairResponseSchema = z.object({
    accessToken: z.string().min(1).meta({ description: "Short-lived RS256 access token." }),
    tokenType: z.literal("Bearer"),
    expiresIn: z.number().int().positive().meta({ description: "Access-token lifetime in seconds." }),
    user: z.object({
        id: z.uuid(),
        username: z.string()
    }).strict()
}).strict().meta({
    id: "TokenPairResponse",
    description: "Access token response. The refresh token is sent as an HttpOnly cookie."
});

export const validationErrorSchema = z.object({
    message: z.string(),
    issues: z.array(z.object({
        path: z.array(z.union([z.string(), z.number()])),
        message: z.string()
    }).strict())
}).strict().meta({
    id: "ValidationError",
    description: "Request validation failed."
});

export const errorResponseSchema = z.object({
    message: z.string()
}).strict().meta({
    id: "ErrorResponse"
});

export const healthResponseSchema = z.object({
    status: z.literal("ok")
}).strict().meta({
    id: "HealthResponse"
});
