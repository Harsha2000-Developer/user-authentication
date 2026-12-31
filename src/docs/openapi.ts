import {
    OpenAPIRegistry,
    OpenApiGeneratorV3
} from "@asteasolutions/zod-to-openapi";
import {
    errorResponseSchema,
    healthResponseSchema,
    tokenPairResponseSchema,
    validationErrorSchema,
    credentialsSchema
} from "../schemas/auth.ts";

const registry = new OpenAPIRegistry();

registry.registerComponent("securitySchemes", "refreshTokenCookie", {
    type: "apiKey",
    in: "cookie",
    name: "refreshToken",
    description: "HttpOnly refresh-token cookie issued by registration or login."
});

registry.registerPath({
    method: "get",
    path: "/health",
    operationId: "getHealth",
    summary: "Check API health",
    tags: ["System"],
    responses: {
        200: {
            description: "API is ready.",
            content: { "application/json": { schema: healthResponseSchema } }
        }
    }
});

registry.registerPath({
    method: "post",
    path: "/api/v1/auth/register",
    operationId: "registerUser",
    summary: "Register a user",
    tags: ["Authentication"],
    request: {
        body: {
            required: true,
            content: { "application/json": { schema: credentialsSchema } }
        }
    },
    responses: {
        201: {
            description: "User registered. A refresh-token cookie is set.",
            content: { "application/json": { schema: tokenPairResponseSchema } }
        },
        400: {
            description: "Request body failed validation.",
            content: { "application/json": { schema: validationErrorSchema } }
        },
        409: {
            description: "Username is already registered.",
            content: { "application/json": { schema: errorResponseSchema } }
        }
    }
});

registry.registerPath({
    method: "post",
    path: "/api/v1/auth/login",
    operationId: "loginUser",
    summary: "Log in",
    tags: ["Authentication"],
    request: {
        body: {
            required: true,
            content: { "application/json": { schema: credentialsSchema } }
        }
    },
    responses: {
        200: {
            description: "Login succeeded. A refresh-token cookie is set.",
            content: { "application/json": { schema: tokenPairResponseSchema } }
        },
        400: {
            description: "Request body failed validation.",
            content: { "application/json": { schema: validationErrorSchema } }
        },
        401: {
            description: "Username or password is invalid.",
            content: { "application/json": { schema: errorResponseSchema } }
        }
    }
});

registry.registerPath({
    method: "post",
    path: "/api/v1/auth/refresh",
    operationId: "refreshAccessToken",
    summary: "Rotate refresh token",
    description: "Uses the HttpOnly refresh-token cookie; the expired access token is not required.",
    tags: ["Authentication"],
    security: [{ refreshTokenCookie: [] }],
    responses: {
        200: {
            description: "Refresh succeeded. The refresh-token cookie is rotated.",
            content: { "application/json": { schema: tokenPairResponseSchema } }
        },
        401: {
            description: "Refresh token is missing, expired, revoked, or invalid.",
            content: { "application/json": { schema: errorResponseSchema } }
        }
    }
});

registry.registerPath({
    method: "post",
    path: "/api/v1/auth/logout",
    operationId: "logoutUser",
    summary: "Log out",
    description: "Revokes the refresh-token family and clears the refresh-token cookie.",
    tags: ["Authentication"],
    security: [{ refreshTokenCookie: [] }],
    responses: {
        204: { description: "Logged out." }
    }
});

export const openApiDocument = new OpenApiGeneratorV3(registry.definitions).generateDocument({
    openapi: "3.0.3",
    info: {
        title: "Products API",
        version: "1.0.0",
        description: "Authentication API with KMS-signed access tokens and rotating refresh tokens."
    },
    servers: [{ url: "/", description: "Current server" }]
});
