import {
    createHash,
    createPublicKey,
    randomBytes,
    randomUUID,
    scrypt as scryptCallback,
    timingSafeEqual
} from "node:crypto";
import {
    GetPublicKeyCommand,
    KMSClient,
    SignCommand
} from "@aws-sdk/client-kms";
import jwt from "jsonwebtoken";
import { appConfig } from "../config/app.ts";
import { prisma } from "../db/prisma.ts";

const kms = new KMSClient({ region: appConfig.AWS_REGION });
const passwordSaltBytes = 16;
const passwordKeyBytes = 64;
const passwordScryptOptions = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export type AuthUser = {
    id: string;
    username: string;
};

export type TokenPair = {
    accessToken: string;
    refreshToken: string;
    expiresIn: number;
    user: AuthUser;
};

export class InvalidRefreshTokenError extends Error {
    constructor() {
        super("Invalid or expired refresh token");
        this.name = "InvalidRefreshTokenError";
    }
}

let publicKeyPromise: Promise<string> | undefined;

function getKmsKeyId(): string {
    if (!appConfig.KMS_ID) {
        throw new Error("KMS_ID must be configured");
    }
    return appConfig.KMS_ID;
}

function getPublicKeyPem(): Promise<string> {
    if (!publicKeyPromise) {
        publicKeyPromise = kms.send(
            new GetPublicKeyCommand({ KeyId: getKmsKeyId() })
        ).then((response) => {
            if (!response.PublicKey) {
                throw new Error("KMS did not return a public key");
            }

            return createPublicKey({
                key: Buffer.from(response.PublicKey),
                format: "der",
                type: "spki"
            }).export({ format: "pem", type: "spki" }).toString();
        }).catch((error: unknown) => {
            publicKeyPromise = undefined;
            throw error;
        });
    }

    return publicKeyPromise;
}

function derivePasswordKey(password: string, salt: Buffer): Promise<Buffer> {
    return new Promise((resolve, reject) => {
        scryptCallback(
            password,
            salt,
            passwordKeyBytes,
            passwordScryptOptions,
            (error, derivedKey) => {
                if (error) {
                    reject(error);
                    return;
                }
                resolve(Buffer.from(derivedKey));
            }
        );
    });
}

export async function hashPassword(password: string): Promise<string> {
    const salt = randomBytes(passwordSaltBytes);
    const key = await derivePasswordKey(password, salt);
    return `scrypt$32768$8$1$${salt.toString("base64url")}$${key.toString("base64url")}`;
}

export async function verifyPassword(password: string, passwordHash: string): Promise<boolean> {
    const [algorithm, n, r, p, encodedSalt, encodedKey] = passwordHash.split("$");
    if (
        algorithm !== "scrypt" ||
        n !== "32768" ||
        r !== "8" ||
        p !== "1" ||
        !encodedSalt ||
        !encodedKey
    ) {
        return false;
    }

    const salt = Buffer.from(encodedSalt, "base64url");
    const expectedKey = Buffer.from(encodedKey, "base64url");
    if (salt.length !== passwordSaltBytes || expectedKey.length !== passwordKeyBytes) {
        return false;
    }

    const actualKey = await derivePasswordKey(password, salt);
    return timingSafeEqual(actualKey, expectedKey);
}

export async function generateAccessToken(user: AuthUser): Promise<string> {
    const issuedAt = Math.floor(Date.now() / 1000);
    const header = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT" })).toString("base64url");
    const payload = Buffer.from(JSON.stringify({
        sub: user.id,
        username: user.username,
        iss: appConfig.AUTH_ISSUER_NAME,
        aud: appConfig.AUDIENCE,
        iat: issuedAt,
        exp: issuedAt + appConfig.ACCESS_TOKEN_TTL_SECONDS,
        jti: randomUUID()
    })).toString("base64url");
    const signingInput = `${header}.${payload}`;
    const response = await kms.send(new SignCommand({
        KeyId: getKmsKeyId(),
        Message: Buffer.from(signingInput),
        MessageType: "RAW",
        SigningAlgorithm: "RSASSA_PKCS1_V1_5_SHA_256"
    }));

    if (!response.Signature) {
        throw new Error("KMS did not return a JWT signature");
    }

    return `${signingInput}.${Buffer.from(response.Signature).toString("base64url")}`;
}

export async function verifyAccessToken(token: string): Promise<jwt.JwtPayload | string> {
    return jwt.verify(token, await getPublicKeyPem(), {
        algorithms: ["RS256"],
        audience: appConfig.AUDIENCE,
        issuer: appConfig.AUTH_ISSUER_NAME
    });
}

function hashRefreshToken(token: string): string {
    return createHash("sha256").update(token).digest("hex");
}

function newRefreshToken(): string {
    return randomBytes(32).toString("base64url");
}

function refreshTokenExpiry(now: Date): Date {
    return new Date(now.getTime() + appConfig.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);
}

export async function issueTokenPair(user: AuthUser): Promise<TokenPair> {
    const accessToken = await generateAccessToken(user);
    const refreshToken = newRefreshToken();
    const now = new Date();

    await prisma.refreshToken.create({
        data: {
            userId: user.id,
            tokenHash: hashRefreshToken(refreshToken),
            familyId: randomUUID(),
            expiresAt: refreshTokenExpiry(now)
        }
    });

    return {
        accessToken,
        refreshToken,
        expiresIn: appConfig.ACCESS_TOKEN_TTL_SECONDS,
        user
    };
}

async function revokeFamily(familyId: string, now: Date): Promise<void> {
    await prisma.refreshToken.updateMany({
        where: { familyId, revokedAt: null },
        data: { revokedAt: now }
    });
}

export async function rotateRefreshToken(rawToken: string): Promise<TokenPair> {
    const current = await prisma.refreshToken.findUnique({
        where: { tokenHash: hashRefreshToken(rawToken) },
        include: { user: true }
    });
    if (!current) {
        throw new InvalidRefreshTokenError();
    }

    const now = new Date();
    if (current.revokedAt || current.expiresAt <= now) {
        await revokeFamily(current.familyId, now);
        throw new InvalidRefreshTokenError();
    }

    const accessToken = await generateAccessToken(current.user);
    const refreshToken = newRefreshToken();
    const rotated = await prisma.$transaction(async (transaction) => {
        const claimed = await transaction.refreshToken.updateMany({
            where: {
                id: current.id,
                revokedAt: null,
                expiresAt: { gt: now }
            },
            data: { revokedAt: now }
        });
        if (claimed.count !== 1) {
            return false;
        }

        await transaction.refreshToken.create({
            data: {
                userId: current.userId,
                tokenHash: hashRefreshToken(refreshToken),
                familyId: current.familyId,
                expiresAt: refreshTokenExpiry(now)
            }
        });
        return true;
    });

    if (!rotated) {
        await revokeFamily(current.familyId, now);
        throw new InvalidRefreshTokenError();
    }

    return {
        accessToken,
        refreshToken,
        expiresIn: appConfig.ACCESS_TOKEN_TTL_SECONDS,
        user: { id: current.user.id, username: current.user.username }
    };
}

export async function revokeRefreshToken(rawToken: string): Promise<void> {
    const current = await prisma.refreshToken.findUnique({
        where: { tokenHash: hashRefreshToken(rawToken) },
        select: { familyId: true }
    });
    if (current) {
        await revokeFamily(current.familyId, new Date());
    }
}
