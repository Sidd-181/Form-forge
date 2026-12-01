"use strict";

const { unlink } = require("node:fs/promises");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { FormUpload, FormResponse } = require("./models");

const uploadDir = path.resolve(process.env.UPLOAD_DIR ?? "uploads");
const UPLOAD_RETENTION_MS = 24 * 60 * 60_000;
const RESERVATION_LEASE_MS = UPLOAD_RETENTION_MS;
const CLEANUP_LEASE_MS = 5 * 60_000;
const CLEANUP_BATCH_SIZE = 100;

function uploadPath(storageName, directory) {
    if (typeof storageName !== "string" || path.basename(storageName) !== storageName)
        throw new Error("Invalid upload storage name");
    return path.join(directory, storageName);
}

async function removeStoredUploads(uploads, directory = uploadDir) {
    for (const upload of uploads) {
        try {
            await unlink(uploadPath(upload.storageName, directory));
        }
        catch (error) {
            if (error.code !== "ENOENT")
                throw error;
        }
    }
}

async function deleteFormUploads(formIds) {
    if (!formIds.length)
        return;
    const uploads = await FormUpload.find({ form: { $in: formIds } }).select("_id storageName").lean();
    await removeStoredUploads(uploads);
    if (uploads.length)
        await FormUpload.deleteMany({ _id: { $in: uploads.map(upload => upload._id) } });
}

async function cleanupClaimedUpload(upload, cleanupToken, directory) {
    const cleanupFilter = { _id: upload._id, status: "cleaning", cleanupToken };
    try {
        if (!/^[A-Za-z0-9_-]{1,40}$/.test(upload.fieldId))
            throw new Error("Invalid upload field ID");
        const answerPath = `answers.${upload.fieldId}.fileId`;
        const referenced = await FormResponse.exists({
            form: upload.form,
            [answerPath]: upload.fileId,
        });
        if (referenced) {
            await FormUpload.updateOne(cleanupFilter, {
                $set: { status: "attached", cleanupCheckedAt: new Date() },
                $unset: { cleanupToken: 1, cleanupStartedAt: 1 },
            });
            return false;
        }

        await removeStoredUploads([upload], directory);
        const { deletedCount } = await FormUpload.deleteOne(cleanupFilter);
        return deletedCount === 1;
    }
    catch (error) {
        await FormUpload.updateOne(cleanupFilter, {
            $set: { status: "pending" },
            $unset: { cleanupToken: 1, cleanupStartedAt: 1, reservationToken: 1, reservationOriginalStatus: 1, reservationExpiresAt: 1 },
        });
        console.error(`Could not clean abandoned upload ${upload.fileId}:`, error);
        return false;
    }
}

async function claimAbandonedUpload(now, cutoff, processedIds) {
    const staleCleanup = new Date(now.getTime() - CLEANUP_LEASE_MS);
    const filters = [
        {
            createdAt: { $lt: cutoff },
            $or: [
                { status: "pending" },
                { status: { $exists: false } },
                {
                    status: "attached",
                    $or: [
                        { cleanupCheckedAt: { $lt: cutoff } },
                        { cleanupCheckedAt: null },
                    ],
                },
            ],
        },
        { status: "reserved", reservationExpiresAt: { $lt: now } },
        { status: "cleaning", cleanupStartedAt: { $lt: staleCleanup } },
    ];
    for (const filter of filters) {
        const cleanupToken = randomUUID();
        const claimFilter = processedIds.length ? { ...filter, _id: { $nin: processedIds } } : filter;
        const upload = await FormUpload.findOneAndUpdate(claimFilter, {
            $set: { status: "cleaning", cleanupToken, cleanupStartedAt: now },
        }, { returnDocument: "after", sort: { createdAt: 1 } }).lean();
        if (upload)
            return { upload, cleanupToken };
    }
    return null;
}

async function cleanupAbandonedUploads({
    now = new Date(),
    retentionMs = UPLOAD_RETENTION_MS,
    batchSize = CLEANUP_BATCH_SIZE,
    directory = uploadDir,
} = {}) {
    const cutoff = new Date(now.getTime() - retentionMs);
    let deleted = 0;
    let processed = 0;
    const processedIds = [];
    for (let count = 0; count < batchSize; count += 1) {
        const claimed = await claimAbandonedUpload(now, cutoff, processedIds);
        if (!claimed)
            break;
        processed += 1;
        processedIds.push(claimed.upload._id);
        if (await cleanupClaimedUpload(claimed.upload, claimed.cleanupToken, directory))
            deleted += 1;
    }
    return { processed, deleted };
}

async function deleteUnreferencedUploadsForForm(formId) {
    const references = await FormResponse.aggregate([
        { $match: { form: formId } },
        { $project: { answers: { $objectToArray: { $ifNull: ["$answers", {}] } } } },
        { $unwind: "$answers" },
        { $match: { "answers.v.fileId": { $type: "string" } } },
        { $group: { _id: "$answers.v.fileId" } },
    ]);
    const referencedFileIds = new Set(references.map(reference => reference._id));
    const uploads = await FormUpload.find({
        form: formId,
        $or: [{ status: "attached" }, { status: { $exists: false } }],
    })
        .select("_id fileId storageName status").lean();
    const unused = uploads.filter(upload => !referencedFileIds.has(upload.fileId));
    if (!unused.length)
        return;
    for (const upload of unused) {
        const cleanupToken = randomUUID();
        const statusFilter = upload.status === "attached"
            ? { status: "attached" }
            : { status: { $exists: false } };
        const claimed = await FormUpload.findOneAndUpdate({ _id: upload._id, ...statusFilter }, {
            $set: { status: "cleaning", cleanupToken, cleanupStartedAt: new Date() },
        }, { returnDocument: "after" }).lean();
        if (claimed)
            await cleanupClaimedUpload(claimed, cleanupToken, uploadDir);
    }
}

module.exports = {
    CLEANUP_BATCH_SIZE,
    RESERVATION_LEASE_MS,
    UPLOAD_RETENTION_MS,
    cleanupAbandonedUploads,
    deleteFormUploads,
    deleteUnreferencedUploadsForForm,
    removeStoredUploads,
};
