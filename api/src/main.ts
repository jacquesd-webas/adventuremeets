import { NestFactory } from "@nestjs/core";
import { ValidationPipe, Logger, RequestMethod } from "@nestjs/common";
import { SwaggerModule, DocumentBuilder } from "@nestjs/swagger";
import * as express from "express";
import { AppModule } from "./app.module";
import { loadEnv } from "./config/env.loader";
import {
  ApiFailureReasonFilter,
  apiFailureLogging,
} from "./api-failure-logging";

async function bootstrap() {
  loadEnv();
  const app = await NestFactory.create(AppModule, {
    bufferLogs: false,
    rawBody: true,
  });

  const bootstrapLogger = new Logger("Bootstrap");
  app.useLogger(bootstrapLogger);
  const logger = bootstrapLogger;
  app.use(apiFailureLogging(logger));
  app.useGlobalFilters(new ApiFailureReasonFilter(app.getHttpAdapter()));

  // Prefix all routes with /api/v1 to version the public surface
  // Exclude share pages so crawlers can read OG tags from server-rendered HTML.
  app.setGlobalPrefix("api/v1", {
    exclude: [{ path: "share/:code", method: RequestMethod.GET }],
  });

  app.use(
    "/api/v1/incoming",
    express.raw({
      type: ["message/rfc822", "text/plain"],
      limit: "20mb",
    }),
  );

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidUnknownValues: true,
    }),
  );

  const config = new DocumentBuilder()
    .setTitle("AdventureMeets API")
    .setVersion("1.0")
    .addBearerAuth(
      {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
      },
      "bearer",
    )
    .build();
  const document = SwaggerModule.createDocument(app, config);
  document.security = [{ bearer: [] }];
  SwaggerModule.setup("docs", app, document, {
    swaggerOptions: {
      persistAuthorization: true,
    },
  });

  const frontendOrigin = process.env.FRONTEND_URL || "http://localhost:5173";
  app.enableCors({
    origin: frontendOrigin,
    credentials: true,
  });

  const apiBaseUrl = process.env.API_BASEURL || "";
  if (!apiBaseUrl) {
    logger?.warn?.("API_BASEURL is not set");
  }
  let host = apiBaseUrl.split("//").pop()!.split(":")[0].split("/")[0];
  if (!host) {
    logger?.warn?.(
      "Unable to determine host from API_BASEURL, defaulting to localhost",
    );
    host = "localhost";
  }
  let port = parseInt(apiBaseUrl.split(":").pop()!.split("/")[0], 10);
  if (!port || isNaN(port)) {
    logger?.warn?.(
      "Unable to determine port from API_BASEURL, defaulting to 8080",
    );
    port = 8080;
  }
  await app.listen(port);
  logger?.log?.(`API listening on ${host}:${port}`);
}

bootstrap().catch((err) => {
  Logger.error("API bootstrap failed", err);
  process.exit(1);
});
