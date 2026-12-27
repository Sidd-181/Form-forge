"use strict";

const app = require("./app");
const { connectToDatabase } = require("./database");

async function startServer() {
    const port = Number(process.env.PORT ?? 4000);
    if (!Number.isInteger(port) || port < 1 || port > 65535)
        throw new Error("PORT must be a valid port number");

    const server = app.listen(port, () => console.log(`API listening on :${port}`));
    connectToDatabase()
        .catch(error => console.error("Unable to connect API to MongoDB:", error.message));
    return server;
}

if (require.main === module) {
    startServer().catch(error => {
        console.error("Unable to start API server:", error.message);
        process.exitCode = 1;
    });
}

module.exports = { startServer };
