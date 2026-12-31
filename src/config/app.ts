import dotenv from "dotenv"

dotenv.config()

const environment_variable=process.env
function positiveInteger(name: string, defaultValue: number): number {
    const rawValue = environment_variable[name];
    if (rawValue === undefined) {
        return defaultValue;
    }

    const value = Number(rawValue);
    if (!Number.isSafeInteger(value) || value <= 0) {
        throw new Error(`${name} must be a positive integer`);
    }

    return value;
}

export const appConfig = {
    LLM_KEY: environment_variable.NVIDIA_API_KEY,
    AUTH_ISSUER_NAME: environment_variable.JWT_ISSUER ?? "products-api",
    AUDIENCE: environment_variable.AUDIENCE ?? "products-api",
    KMS_ID: environment_variable.KMS_ID ?? "",
    AWS_REGION: environment_variable.AWS_REGION ?? "us-east-2",
    FRONTEND_ORIGIN: environment_variable.FRONTEND_ORIGIN ?? "http://localhost:8080",
    PORT: positiveInteger("PORT", 3000),
    ACCESS_TOKEN_TTL_SECONDS: positiveInteger("ACCESS_TOKEN_TTL_SECONDS", 900),
    REFRESH_TOKEN_TTL_DAYS: positiveInteger("REFRESH_TOKEN_TTL_DAYS", 30),
    NODE_ENV: environment_variable.NODE_ENV ?? "development"
}