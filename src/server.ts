import express, { type ErrorRequestHandler, type Express } from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import swaggerUi from "swagger-ui-express";
import { appConfig } from "./config/app.ts";
// import { prisma } from "./db/prisma.ts";
import { authRouter } from "./controller/authRouter.ts";
import { openApiDocument } from "./docs/openapi.ts";

const app: Express = express();

app.use(cors({
    origin: appConfig.FRONTEND_ORIGIN,
    credentials: true
}));
app.use(cookieParser());
app.use(express.json({ limit: "16kb" }));

app.get("/health", async (_req, res) => {
    // await prisma.$queryRaw`SELECT 1`;
    res.status(200).json({ status: "ok" });
});

app.get("/openapi.json", (_req, res) => {
    res.json(openApiDocument);
});
app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(openApiDocument));

app.use("/api/v1/auth", authRouter);

const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
    console.error("Unhandled API error", error);
    res.status(500).json({ message: "Internal server error" });
};
app.use(errorHandler);

app.listen(appConfig.PORT, () => {
    console.log(`server running on port ${appConfig.PORT}`);
});
