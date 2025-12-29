/**
 * Shared types for Service Worker communication.
 * Used by both SW context (sw.ts) and client context (client.ts).
 */

/**
 * Message types supported by the service worker.
 * - SKIP_WAITING: Activate new SW immediately (used during updates)
 * - FORCE_CLEAR_CACHES: Clear all caches and notify clients to reload
 */
export type SWMessageType = "SKIP_WAITING" | "FORCE_CLEAR_CACHES";

/**
 * Message sent from client to service worker.
 */
export interface SWMessage {
  type: SWMessageType;
}

/**
 * Message types sent from service worker to clients.
 * - CACHES_CLEARED: Sent after FORCE_CLEAR_CACHES completes
 */
export type SWClientMessageType = "CACHES_CLEARED";

/**
 * Message sent from service worker to client.
 */
export interface SWClientMessage {
  type: SWClientMessageType;
}

/**
 * Version info from /version.json.
 * Used for remote cache invalidation.
 */
export interface VersionInfo {
  /** ISO timestamp of build */
  version: string;
  /** When true, forces all clients to clear caches and reload */
  forceRefresh: boolean;
}
