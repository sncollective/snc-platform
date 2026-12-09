import { config } from "../config.js";
import { rootLogger } from "../logging/logger.js";

/** Log explicit development-only security degradation once at app startup. */
export const logStartupWarnings = (): void => {
  if (config.IMGPROXY_URL && !(config.IMGPROXY_KEY && config.IMGPROXY_SALT)) {
    rootLogger.warn(
      { event: "imgproxy_signing_disabled" },
      "IMGPROXY_URL is set without both signing values; generated URLs use unsigned paths outside production",
    );
  }
};
