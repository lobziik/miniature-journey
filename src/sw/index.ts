/**
 * Service Worker module - public exports.
 *
 * This module encapsulates all SW and cache control logic:
 * - SW registration and update handling
 * - Version polling for remote cache invalidation
 * - Emergency cache clearing
 */

export { clearAllCachesAndReload, initServiceWorker } from "./client";
export type { SWClientMessage, SWMessage, SWMessageType, VersionInfo } from "./types";
