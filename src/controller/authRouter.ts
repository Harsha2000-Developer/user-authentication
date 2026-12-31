import { Prisma } from "@prisma/client";
import { Router, type Request, type Response } from "express";
import {
    hashPassword,
    InvalidRefreshTokenError,
    issueTokenPair,
    revokeRefreshToken,
    rotateRefreshToken,
    verifyPassword
} from "../utils/auth.ts";
import { prisma } from "../db/prisma.ts";
import { appConfig } from "../config/app.ts";
import { credentialsSchema } from "../schemas/auth.ts";

const authRouter = Router();
const refreshCookieName = "refreshToken";
const refreshCookiePath = "/api/v1/auth";

function setRefreshCookie(res: Response, token: string): void {
    res.cookie(refreshCookieName, token, {
        httpOnly: true,
        secure: appConfig.NODE_ENV === "production",
        sameSite: "lax",
        path: refreshCookiePath,
        maxAge: appConfig.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000
    });
}

function clearRefreshCookie(res: Response): void {
    res.clearCookie(refreshCookieName, {
        httpOnly: true,
        secure: appConfig.NODE_ENV === "production",
        sameSite: "lax",
        path: refreshCookiePath
    });
}

function sendTokenPair(res: Response, pair: Awaited<ReturnType<typeof issueTokenPair>>): void {
    setRefreshCookie(res, pair.refreshToken);
    res.json({
        accessToken: pair.accessToken,
        tokenType: "Bearer",
        expiresIn: pair.expiresIn,
        user: pair.user
    });
}

authRouter.post("/register", async (req: Request, res: Response) => {
    const parsed = credentialsSchema.safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({
            message: "Invalid request body",
            issues: parsed.error.issues.map(({ path, message }) => ({ path, message }))
        });
        return;
    }
    const credentials = { ...parsed.data, username: parsed.data.username.toLowerCase() };

    const passwordHash = await hashPassword(credentials.password);
    let user: { id: string; username: string };
    try {
        user = await prisma.user.create({
            data: {
                username: credentials.username,
                passwordHash
            },
            select: { id: true, username: true }
        });
    } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
            res.status(409).json({ message: "Username is already registered" });
            return;
        }
        throw error;
    }

    const pair = await issueTokenPair(user);
    res.status(201);
    sendTokenPair(res, pair);
});

authRouter.post("/login", async (req: Request, res: Response) => {
    const parsed = credentialsSchema.safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({
            message: "Invalid request body",
            issues: parsed.error.issues.map(({ path, message }) => ({ path, message }))
        });
        return;
    }
    const credentials = { ...parsed.data, username: parsed.data.username.toLowerCase() };

    const user = await prisma.user.findUnique({
        where: { username: credentials.username }
    });
    if (!user || !(await verifyPassword(credentials.password, user.passwordHash))) {
        res.status(401).json({ message: "Invalid username or password" });
        return;
    }

    const pair = await issueTokenPair({ id: user.id, username: user.username });
    sendTokenPair(res, pair);
});

authRouter.post("/refresh", async (req: Request, res: Response) => {
    const refreshToken: unknown = req.cookies?.[refreshCookieName];
    if (typeof refreshToken !== "string" || refreshToken.length === 0) {
        clearRefreshCookie(res);
        res.status(401).json({ message: "Refresh token is missing or invalid" });
        return;
    }

    try {
        const pair = await rotateRefreshToken(refreshToken);
        sendTokenPair(res, pair);
    } catch (error) {
        if (error instanceof InvalidRefreshTokenError) {
            clearRefreshCookie(res);
            res.status(401).json({ message: "Refresh token is missing or invalid" });
            return;
        }
        throw error;
    }
});

authRouter.post("/logout", async (req: Request, res: Response) => {
    const refreshToken: unknown = req.cookies?.[refreshCookieName];
    if (typeof refreshToken === "string" && refreshToken.length > 0) {
        await revokeRefreshToken(refreshToken);
    }
    clearRefreshCookie(res);
    res.status(204).end();
});

export { authRouter };
