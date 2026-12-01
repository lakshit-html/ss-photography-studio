/**
 * VOWLENS — FIREBASE & FIRESTORE CLOUD SYNC SERVICE (OPTIONAL / FREE-TIER AWARE)
 *
 * - Lazy initialization with graceful offline fallback
 * - Multi-studio and event isolated Firestore collections
 * - Biometric privacy: Face embeddings restricted strictly to server/admin rules
 */

export interface FirestoreEvent {
  id: string;
  studioId: string;
  title: string;
  slug: string;
  brideName?: string | null;
  groomName?: string | null;
  eventDate: string;
  location?: string | null;
  coverPhoto?: string | null;
  status: string;
  isPublic: boolean;
  allowGuestDownloads: boolean;
  downloadWatermarkedOnly: boolean;
  maxStorageMB: number;
  qrCodeDataUrl?: string | null;
  createdAt: string;
  photoCount?: number;
}

let firebaseAdminModule: any = null;
let firebaseApp: any = null;
let firestoreDb: any = null;
let firebaseAuth: any = null;

export function isFirebaseConfigured(): boolean {
  return !!(
    process.env.FIREBASE_PROJECT_ID &&
    (process.env.FIREBASE_PRIVATE_KEY || process.env.GOOGLE_APPLICATION_CREDENTIALS)
  );
}

export function getFirebaseAdmin(): { app: any; db: any; auth: any } {
  if (firestoreDb) {
    return { app: firebaseApp, db: firestoreDb, auth: firebaseAuth };
  }

  if (!isFirebaseConfigured()) {
    return { app: null, db: null, auth: null };
  }

  try {
    if (!firebaseAdminModule) {
      try {
        const appMod = require('firebase-admin/app');
        const fsMod = require('firebase-admin/firestore');
        const authMod = require('firebase-admin/auth');
        firebaseAdminModule = { appMod, fsMod, authMod };
      } catch {
        return { app: null, db: null, auth: null };
      }
    }

    const { appMod, fsMod, authMod } = firebaseAdminModule;
    if (appMod.getApps().length === 0) {
      const projectId = process.env.FIREBASE_PROJECT_ID;
      const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
      const rawPrivateKey = process.env.FIREBASE_PRIVATE_KEY || '';
      const privateKey = rawPrivateKey.replace(/\\n/g, '\n');

      if (clientEmail && privateKey) {
        firebaseApp = appMod.initializeApp({
          credential: appMod.cert({ projectId, clientEmail, privateKey }),
        });
      } else {
        firebaseApp = appMod.initializeApp({ projectId });
      }
    } else {
      firebaseApp = appMod.getApps()[0];
    }

    firestoreDb = fsMod.getFirestore(firebaseApp);
    firebaseAuth = authMod.getAuth(firebaseApp);

    return { app: firebaseApp, db: firestoreDb, auth: firebaseAuth };
  } catch (err: any) {
    console.warn('[Firebase] Initialization notice:', err.message);
    return { app: null, db: null, auth: null };
  }
}

export class FirestoreService {
  public static getDb(): any {
    return getFirebaseAdmin().db;
  }

  public static async syncEvent(eventData: Record<string, any>): Promise<string | null> {
    const db = this.getDb();
    if (!db) return null;

    const studioId = eventData.studioId || 'studio_default';
    const eventRef = db
      .collection('studios')
      .doc(studioId)
      .collection('events')
      .doc(eventData.id);
    await eventRef.set(
      {
        ...eventData,
        studioId,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
    return eventData.id;
  }

  public static async syncPhoto(
    studioId: string,
    eventId: string,
    photoData: Record<string, any>
  ): Promise<string | null> {
    const db = this.getDb();
    if (!db) return null;

    const photoRef = db
      .collection('studios')
      .doc(studioId)
      .collection('events')
      .doc(eventId)
      .collection('photos')
      .doc(photoData.id);
    await photoRef.set(
      {
        ...photoData,
        studioId,
        eventId,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
    return photoData.id;
  }

  public static async syncFaceEmbeddings(
    studioId: string,
    eventId: string,
    photoId: string,
    faces: Array<{
      id: string;
      boundingBox: Record<string, any>;
      embedding: number[];
      confidence: number;
    }>
  ): Promise<number> {
    const db = this.getDb();
    if (!db || faces.length === 0) return 0;

    const batch = db.batch();
    for (const face of faces) {
      const faceRef = db
        .collection('studios')
        .doc(studioId)
        .collection('events')
        .doc(eventId)
        .collection('face_embeddings')
        .doc(face.id);

      batch.set(faceRef, {
        id: face.id,
        studioId,
        photoId,
        eventId,
        boundingBox: face.boundingBox,
        embedding: face.embedding,
        confidence: face.confidence,
        createdAt: new Date().toISOString(),
      });
    }

    await batch.commit();
    return faces.length;
  }
}
