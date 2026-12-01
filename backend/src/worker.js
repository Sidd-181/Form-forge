"use strict";

const mongoose = require("mongoose");
const { connectToDatabase } = require("./database");
const {
    startGoogleSheetsDeliveryWorker,
    stopGoogleSheetsDeliveryWorker,
} = require("./services/googleSheetsWorker");
const {
    startUploadCleanupWorker,
    stopUploadCleanupWorker,
} = require("./services/uploadCleanupWorker");

async function startWorker() {
    await connectToDatabase();
    startGoogleSheetsDeliveryWorker();
    startUploadCleanupWorker();
    console.info("Background workers started");

    let shutdownPromise;
    const shutdown = signal => {
        if (shutdownPromise)
            return shutdownPromise;
        console.info(`Received ${signal}; stopping background workers`);
        shutdownPromise = Promise.all([
            stopGoogleSheetsDeliveryWorker(),
            stopUploadCleanupWorker(),
        ])
            .then(() => mongoose.disconnect())
            .then(() => console.info("Background workers stopped"))
            .catch(error => {
                console.error("Background worker shutdown failed:", error);
                process.exitCode = 1;
            });
        return shutdownPromise;
    };
    process.once("SIGINT", () => { void shutdown("SIGINT"); });
    process.once("SIGTERM", () => { void shutdown("SIGTERM"); });
}

if (require.main === module) {
    startWorker().catch(error => {
        console.error("Unable to start background workers:", error);
        process.exitCode = 1;
    });
}

module.exports = { startWorker };
