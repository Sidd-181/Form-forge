"use strict";

const {
    CLEANUP_BATCH_SIZE,
    cleanupAbandonedUploads,
} = require("../uploadCleanup");

const CLEANUP_INTERVAL_MS = 60 * 60_000;
const MAX_BATCHES_PER_RUN = 10;

let cleanupTimer;
let cleanupRunPromise;

function runUploadCleanup() {
    if (cleanupRunPromise)
        return cleanupRunPromise;
    cleanupRunPromise = (async () => {
        let totalDeleted = 0;
        for (let batch = 0; batch < MAX_BATCHES_PER_RUN; batch += 1) {
            const result = await cleanupAbandonedUploads();
            totalDeleted += result.deleted;
            if (result.processed < CLEANUP_BATCH_SIZE)
                break;
        }
        if (totalDeleted)
            console.info(`Removed ${totalDeleted} abandoned upload(s)`);
        return totalDeleted;
    })()
        .catch(error => {
            console.error("Abandoned upload cleanup worker failed:", error);
            throw error;
        })
        .finally(() => { cleanupRunPromise = null; });
    return cleanupRunPromise;
}

function startUploadCleanupWorker() {
    if (cleanupTimer)
        return;
    cleanupTimer = setInterval(() => { void runUploadCleanup().catch(() => {}); }, CLEANUP_INTERVAL_MS);
    cleanupTimer.unref?.();
    void runUploadCleanup().catch(() => {});
}

async function stopUploadCleanupWorker() {
    if (cleanupTimer) {
        clearInterval(cleanupTimer);
        cleanupTimer = null;
    }
    if (cleanupRunPromise)
        await cleanupRunPromise;
}

module.exports = {
    runUploadCleanup,
    startUploadCleanupWorker,
    stopUploadCleanupWorker,
};
