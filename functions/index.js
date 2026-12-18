'use strict';

const { onSchedule } = require('firebase-functions/v2/scheduler');
const { defineSecret } = require('firebase-functions/params');
const { logger } = require('firebase-functions');
const admin = require('firebase-admin');
const cloudinary = require('cloudinary').v2;

admin.initializeApp();

const CLOUDINARY_CLOUD_NAME = defineSecret('CLOUDINARY_CLOUD_NAME');
const CLOUDINARY_API_KEY = defineSecret('CLOUDINARY_API_KEY');
const CLOUDINARY_API_SECRET = defineSecret('CLOUDINARY_API_SECRET');

exports.purgeExpiredPhotoTrash = onSchedule({
  schedule: 'every 15 minutes',
  timeZone: 'UTC',
  region: 'asia-south1',
  secrets: [CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET],
  maxInstances: 1
}, async () => {
  cloudinary.config({
    cloud_name: CLOUDINARY_CLOUD_NAME.value(),
    api_key: CLOUDINARY_API_KEY.value(),
    api_secret: CLOUDINARY_API_SECRET.value(),
    secure: true
  });

  const db = admin.firestore();
  const now = admin.firestore.Timestamp.now();
  const snapshot = await db.collectionGroup('photos')
    .where('status', '==', 'trash')
    .get();

  let deleted = 0;
  let deferred = 0;

  for (const doc of snapshot.docs) {
    const claimed = await db.runTransaction(async tx => {
      const fresh = await tx.get(doc.ref);
      if (!fresh.exists) return null;
      const data = fresh.data();
      if (data.status !== 'trash' || !data.purgeAt
          || data.purgeAt.toMillis() > now.toMillis()
          || typeof data.publicId !== 'string'
          || !data.publicId) return null;
      tx.update(doc.ref, {
        status: 'purging',
        purgeStartedAt: admin.firestore.FieldValue.serverTimestamp()
      });
      return { publicId: data.publicId };
    });

    if (!claimed) continue;

    try {
      const result = await cloudinary.uploader.destroy(claimed.publicId, {
        resource_type: 'raw',
        invalidate: true
      });
      if (result.result !== 'ok' && result.result !== 'not found') {
        throw new Error('Cloudinary deletion was not confirmed: ' + result.result);
      }
      await doc.ref.delete();
      deleted++;
    } catch (error) {
      logger.error('Cloudinary trash purge failed; retaining metadata for retry', {
        path: doc.ref.path,
        message: error && error.message
      });
      await doc.ref.update({
        status: 'trash',
        purgeStartedAt: admin.firestore.FieldValue.delete()
      });
      deferred++;
    }
  }

  logger.info('Photo trash purge finished', {
    scanned: snapshot.size,
    deleted,
    deferred
  });
});
