import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

import { AppError, err, ok } from "@snc/shared";
import type { Result } from "@snc/shared";

import { config } from "../config.js";
import type { Config } from "../config.js";
import { wrapS3Error } from "./s3-error.js";

export interface MediaOriginSigner {
  signGetUrl(
    key: string,
    options?: {
      readonly expiresInSeconds?: number;
      readonly responseContentType?: string;
      readonly responseContentDisposition?: string;
    },
  ): Promise<Result<string, AppError>>;
}

/**
 * Create a presigned-GET-only S3 signer bound to the isolated public media origin.
 * Returns null for local storage or when no origin is configured; signing and response
 * override failures are returned as provider AppErrors without changing object storage.
 */
export const createMediaOriginSigner = (cfg: Config): MediaOriginSigner | null => {
  if (cfg.STORAGE_TYPE !== "s3" || !cfg.MEDIA_ORIGIN_URL) return null;
  if (!cfg.S3_BUCKET || !cfg.S3_ACCESS_KEY_ID || !cfg.S3_SECRET_ACCESS_KEY) {
    throw new AppError(
      "STORAGE_CONFIG_ERROR",
      "Media origin signing requires S3_BUCKET, S3_ACCESS_KEY_ID, and S3_SECRET_ACCESS_KEY",
      500,
    );
  }

  const client = new S3Client({
    endpoint: cfg.MEDIA_ORIGIN_URL,
    region: cfg.S3_REGION,
    credentials: {
      accessKeyId: cfg.S3_ACCESS_KEY_ID,
      secretAccessKey: cfg.S3_SECRET_ACCESS_KEY,
    },
    forcePathStyle: true,
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
  const bucket = cfg.S3_BUCKET;

  return {
    signGetUrl: async (key, options = {}) => {
      try {
        const command = new GetObjectCommand({
          Bucket: bucket,
          Key: key,
          ...(options.responseContentType !== undefined
            ? { ResponseContentType: options.responseContentType }
            : {}),
          ...(options.responseContentDisposition !== undefined
            ? { ResponseContentDisposition: options.responseContentDisposition }
            : {}),
        });
        const url = await getSignedUrl(client, command, {
          expiresIn: options.expiresInSeconds ?? cfg.MEDIA_ORIGIN_SIGNED_TTL_SECONDS,
        });
        return ok(url);
      } catch (error) {
        return err(wrapS3Error(error, "S3_ERROR"));
      }
    },
  };
};

/** Optional signing-only client for isolated-origin raw-media redirects. */
export const mediaOriginSigner = createMediaOriginSigner(config);
